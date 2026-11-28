import * as http from 'node:http';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { APICallError, RetryError, type ModelMessage } from 'ai';
import { createBashWorkspace, type BashWorkspace } from '../agent/bash-workspace.ts';
import {
  connectModel,
  isModelProfile,
  modelChoices,
  profileLabels,
  supportedEfforts,
  type ModelConnection,
  type ReasoningEffort,
} from '../agent/model-routing.ts';
import { createLocalAgent, localPlatform } from '../agent/local-agent.ts';
import { connectWindowsMCP } from '../agent/windows-mcp.ts';

const projectDirectory = resolve(import.meta.dirname, '../..');

const profile = process.argv[2];
if (profile !== undefined && !isModelProfile(profile)) {
  console.error('请运行 npm run chat，或在 -- 后指定 openai、relay 或 gateway。');
  process.exit(1);
}

let restoreProxy: (() => void) | undefined;
function applyProxy(value: string | undefined) {
  const proxy = value?.trim();
  if (proxy && !['http:', 'https:'].includes(URL.parse(proxy)?.protocol ?? '')) {
    throw new Error('代理地址须使用 HTTP(S)。');
  }
  restoreProxy?.();
  restoreProxy = proxy
    ? http.setGlobalProxyFromEnv?.({ ...process.env, HTTPS_PROXY: proxy, https_proxy: proxy })
    : undefined;
}

let runStopMessage = '';
function createAgent(
  connection: ModelConnection,
  bashWorkspace: BashWorkspace,
  effort?: ReasoningEffort,
) {
  return createLocalAgent(
    connection,
    projectDirectory,
    effort,
    undefined,
    bashWorkspace,
    windows?.tools,
    async (event, details) => {
      if (event === 'guard-update') {
        const control = details.control as { status: string; message: string };
        if (control.status === 'paused' || control.status === 'cancelled')
          runStopMessage = control.message;
        if (control.message) console.log(`\n[运行监测] ${control.message}`);
      }
    },
    windows?.onTakeover,
  );
}

let connection: ModelConnection;
let bashWorkspace: BashWorkspace;
let windows: Awaited<ReturnType<typeof connectWindowsMCP>> | undefined;
try {
  connection = connectModel(profile);
  applyProxy(connection.proxy);
  bashWorkspace = await createBashWorkspace();
  windows = await connectWindowsMCP();
} catch (error) {
  await windows?.close();
  console.error(error instanceof Error ? error.message : '无法初始化模型连接或虚拟工作区。');
  process.exit(1);
}

const history: ModelMessage[] = [];
let effort: ReasoningEffort | undefined;
let agent = createAgent(connection, bashWorkspace);
let lastResponseModelId: string | undefined;
const input = createInterface({ input: process.stdin, output: process.stdout, prompt: '你> ' });
console.log(
  `AI SDK 命令行助手（本机 ${localPlatform}）。${profileLabels[connection.profile]} · 请求模型 ${connection.modelId}。`,
);
console.log('/models 列出模型 · /use 切换 · /effort 推理强度 · /model 当前模型 · /exit 退出');
if (process.stdin.isTTY) input.prompt();

try {
  for await (const line of input) {
    const prompt = line.trim();
    if (prompt === '/exit') break;
    const command = prompt.split(/\s+/, 1)[0];

    if (prompt === '/model') {
      console.log(`${connection.profile}/${connection.modelId} · 推理强度 ${effort ?? 'default'}`);
      console.log(
        lastResponseModelId ? `上一轮 SDK 记录的模型：${lastResponseModelId}` : '暂无成功响应。',
      );
    } else if (prompt === '/models') {
      for (const [source, models] of Object.entries(modelChoices)) {
        for (const modelId of models) console.log(`  /use ${source}/${modelId}`);
      }
    } else if (command === '/use') {
      const [source, ...parts] = prompt.slice(command.length).trim().split('/');
      const modelId = parts.join('/');
      if (!isModelProfile(source) || !modelChoices[source].includes(modelId)) {
        console.log('请运行 /models，然后选择列表中的 /use 命令。');
      } else {
        try {
          const selection = connectModel(source, modelId);
          const nextWorkspace = await createBashWorkspace();
          const nextAgent = createAgent(selection, nextWorkspace);
          applyProxy(selection.proxy);
          connection = selection;
          bashWorkspace = nextWorkspace;
          agent = nextAgent;
          effort = undefined;
          history.length = 0;
          lastResponseModelId = undefined;
          console.log(`已切换到 ${source}/${modelId}，已开启新会话。`);
        } catch (error) {
          console.error(error instanceof Error ? error.message : '无法切换模型。');
        }
      }
    } else if (command === '/effort') {
      const argument = prompt.slice(command.length).trim();
      const allowed = supportedEfforts(connection);
      const requested = allowed.find((level) => level === argument);
      if (argument === 'default' || requested !== undefined) {
        effort = requested;
        agent = createAgent(connection, bashWorkspace, effort);
        console.log(`当前推理强度是 ${effort ?? 'default'}。`);
      } else {
        if (argument) console.log('当前模型的配置不接受这个推理强度。');
        console.log(
          `当前推理强度是 ${effort ?? 'default'}。可选 ${['default', ...allowed].join('、')}。`,
        );
      }
    } else if (prompt) {
      runStopMessage = '';
      const userMessage: ModelMessage = { role: 'user', content: prompt };
      let hasText = false;
      let writingText = false;

      try {
        const result = await agent.stream({ messages: [...history, userMessage] });

        for await (const part of result.stream) {
          switch (part.type) {
            case 'text-delta':
              if (!part.text) break;
              if (!writingText) process.stdout.write('助手> ');
              process.stdout.write(part.text);
              hasText = true;
              writingText = true;
              break;
            case 'tool-result':
            case 'tool-error':
              if (writingText) console.log();
              writingText = false;
              console.log(
                `${part.type === 'tool-result' ? '[工具已执行]' : '[工具执行失败]'} ${part.toolName}`,
              );
              break;
            case 'error':
              throw part.error;
            case 'abort':
              throw new Error(part.reason ?? '模型调用中断。');
          }
        }

        const [responseMessages, response] = await Promise.all([
          result.responseMessages,
          result.response,
        ]);
        history.push(userMessage, ...responseMessages);
        lastResponseModelId = response.modelId;
        if (writingText) console.log();
        if (!hasText)
          console.log(
            runStopMessage ? `助手> 本轮已停止：${runStopMessage}` : '助手> 模型本轮没有返回文字。',
          );
      } catch (error) {
        if (writingText) console.log();
        const lastError = RetryError.isInstance(error) ? error.lastError : error;
        if (runStopMessage) {
          console.error(`本轮已停止：${runStopMessage}`);
        } else if (APICallError.isInstance(lastError) && lastError.statusCode === undefined) {
          console.error('连接模型 API 失败，未收到 HTTP 响应。请检查 API 地址和网络代理。');
        } else {
          const status = APICallError.isInstance(lastError) ? lastError.statusCode : undefined;
          const detail = status === undefined ? '' : `（HTTP ${status}）`;
          console.error(`模型调用失败${detail}。请检查 API 地址、模型 ID、密钥和额度。`);
        }
      }
    }

    if (process.stdin.isTTY) input.prompt();
  }
} finally {
  input.close();
  restoreProxy?.();
  await windows?.close();
}
