# 本机助手 · Local Windows Agent

一个在 Windows 本机运行的桌面 Agent 学习项目。使用 Vercel AI SDK 连接模型，以 Windows-MCP 操作桌面，用 Docker 隔离执行生成的代码，并用 SQLite、RAG 和 Vercel Workflow 保存上下文、管理任务与验收结果。

项目的重点是：**动态规划 → 工具执行 → 独立验收 → 保存证据 → 中断后重新观察并继续**。支持浏览器与 Electron 桌面入口，二者共享本机数据；另保留功能较少的 CLI 和微信入口。

这是本地开发与学习版本，依赖项目目录和外部 Windows-MCP 环境，尚不是可独立安装到任意电脑的发行产品。

## 功能与模式

| 能力           | 实现                                                                                  |
| -------------- | ------------------------------------------------------------------------------------- |
| 聊天           | `ToolLoopAgent` 流式回复、工具调用、模型返回的推理摘要、Markdown/公式渲染             |
| 工作           | `WorkflowAgent` 动态计划、依赖关系、计划版本、暂停/继续、重启恢复                     |
| 结果验收       | 文件内容/大小/SHA-256、真实窗口、HTTP 内容或当前浏览器页面证据；未知结果不会算通过    |
| Windows 操作   | 通过 MCP 连接同级目录中的 Windows-MCP，查询窗口、获取截图、鼠标键盘及 PowerShell      |
| 隔离计算       | Docker Linux 容器运行 Python、Node.js、Bash，显式导入/导出文件                        |
| 终端会话       | 启动、增量输出、后续 stdin 输入、状态查询、重新连接、终止进程组                       |
| 历史与执行记录 | SQLite 保存会话、模型步骤、工具结果、工作任务和事件；附件保存为本机文件；可导出 JSONL |
| RAG 与事实记忆 | 本机中文 Embedding、sqlite-vec `vec0` + FTS5 混合检索；支持事实更正、失效与版本追溯   |
| 联网搜索       | Tavily Search，返回来源链接、片段与可取得的原始网页正文                               |
| 模型接入       | OpenAI Responses、OpenAI 兼容接口，可选 Vercel Gateway；支持线路切换和可用推理强度    |
| 运行控制       | 重复失败/交替循环检测、桌面观测停滞提醒、工具期限、取消与用户接管                     |
| 任务归属       | 明确指令优先、LLM 辅助区分新任务与旧任务补充，程序校验归属并隔离工作目录              |

聊天模式开放主机只读查询和隔离计算；主机桌面修改放在工作模式。工作中的内部计划修订默认自动推进，用户明确要求时等待首次确认。工具返回成功与用户目标验收通过是两个状态。

## 架构

![项目模块架构](docs/architecture.svg)

图中箭头表示主要依赖关系；模型请求、工具结果和状态更新实际包含双向往返。

<details>
<summary>查看可编辑的 Mermaid 源码</summary>

```mermaid
flowchart TB
  Entry["用户入口<br/>浏览器 / Electron 桌面"] --> API["本机 Next.js 后端<br/>消息、历史与任务 API"]
  Extra["辅助入口<br/>CLI / 微信适配器"] -.-> Chat
  API --> Chat["聊天模式<br/>ToolLoopAgent · 流式回复"]
  API --> Work["工作模式<br/>WorkflowAgent · 持久化执行"]
  Work --> Plan["任务管理<br/>动态规划 / 依赖 / 版本<br/>验收 / 暂停 / 恢复"]
  Plan --> World["Workflow Local World<br/>执行引擎检查点"]
  Chat --> Harness["共享运行支架<br/>工具调用 / 结果记录 / 防循环<br/>超时 / 用户取消 / 桌面接管"]
  Work --> Harness
  Harness --> Models["模型接入<br/>供应商切换 / 推理强度 / 代理<br/>远程 LLM API"]
  Harness --> Tools["工具执行层"]
  Harness --> Memory["上下文与记忆层"]
  Tools --> Windows["Windows-MCP<br/>窗口 / 截图 / 鼠标键盘<br/>本机 PowerShell"]
  Tools --> Sandbox["Docker Linux 沙箱<br/>Python / Node / Bash<br/>持续终端 / 文件导入导出"]
  Tools --> Search["Tavily<br/>联网搜索与网页来源"]
  Memory --> DB["SQLite<br/>会话 / 消息 / 执行记录<br/>事实更正、失效与版本"]
  Memory --> RAG["本机中文 RAG<br/>BAAI Embedding<br/>vec0 + FTS5 混合检索"]
  Memory --> Files["本机文件<br/>截图与附件 / 工作产物<br/>JSONL 导出"]
  classDef entry fill:#e7efff,stroke:#6483b3,color:#142d50
  classDef runtime fill:#edf5eb,stroke:#7d9a75,color:#1e3c20
  classDef data fill:#fff5e3,stroke:#b89959,color:#513e1c
  class Entry,API,Extra entry
  class Chat,Work,Harness,Plan runtime
  class DB,RAG,Files,World data
```

</details>

模型在远程生成文本或工具调用；真正执行工具、读取本机数据和保存历史的进程在本机。Docker 只隔离代码执行通道，**没有隔离整个 Windows-MCP 桌面权限**。CLI/微信复用部分 Agent 能力，但没有网页/桌面的完整 RAG 与 Workflow 链路。

## 技术栈与源码来源

- **语言与界面**：TypeScript、React 19、Next.js 16、Tailwind CSS 4、Electron 45。
- **模型与 Agent**：AI SDK 7、`@ai-sdk/react`、`@ai-sdk/mcp`、`@ai-sdk/workflow`、`workflow`，Zod 定义结构化工具和计划。
- **界面组件**：AI Elements、Radix UI、Streamdown，保留数学、代码、CJK、Mermaid 插件和 KaTeX 样式。
- **存储与检索**：better-sqlite3、SQLite WAL/FTS5、sqlite-vec；Transformers.js/ONNX 在 CPU 上运行 Embedding。
- **中文模型**：北京智源 **BAAI/bge-small-zh-v1.5**，使用 Xenova 的固定版本 ONNX q8 转换，512 维、CLS pooling、归一化；查询附加检索指令前缀。
- **执行**：开源 Docker 引擎，官方 Python 3.14 / Node.js 24 基础镜像；Vercel Labs `bash-tool` 的公开 Sandbox 接口；自有终端会话适配代码。
- **其他入口**：Chat SDK、社区 `chat-adapter-weixin`，个人微信 iLink 扫码与长轮询。

具体版本由 [package.json](package.json) 与 lockfile 固定。Vercel 等第三方库通过 npm 安装，`node_modules` 不属于本项目编写的代码；`components/ai-elements` 与 `components/ui` 保留上游组件及许可证。应用界面、工具适配、数据存储、计划/验收和终端管理是本项目在 AI 协助下编写的代码，不应当成 Vercel 官方成品客户端。未安装 eve 或 Vercel 云 Sandbox，Gateway 为可选线路。

## 环境准备

1. Windows 10/11、Node.js **24 或以上**、npm。
2. 项目放在可写目录，以项目根目录作为当前工作目录。
3. 同级准备 `Windows-MCP` 源码及其 Python 环境。本项目固定启动 `../Windows-MCP/.venv/Scripts/python.exe -m windows_mcp serve`；当前使用的 Windows-MCP 需要 Python **3.14+**。请按该项目的说明安装依赖；本仓库不自动下载安装 Windows-MCP。
4. 使用代码执行工具时，需要 Docker Desktop 的 **Linux containers** 引擎保持运行。
5. 一条可用的模型 API 线路；需要搜索时再配置 Tavily 密钥。首次 Embedding 加载会下载模型，之后使用 `data/models` 缓存。

如果已有相邻的 Windows-MCP 源码，并使用 uv 管理 Python，可在其目录按依赖文件准备环境，例如：

```powershell
cd ..\Windows-MCP
uv venv --python 3.14
uv pip install --python .venv\Scripts\python.exe -e .
cd ..\vercel-ai-sdk-cli
```

`.venv` 是 Python 依赖环境，不限制 Windows-MCP 访问本机的权限；Docker 是独立的执行隔离环境。

## 安装与配置

```powershell
npm ci
Copy-Item .env.example .env
```

已有 `.env` 时继续使用原文件，不要覆盖。按照 [.env.example](.env.example) 填写：

```dotenv
LLM_BASE_URL=https://api.openai.com/v1
LLM_API_KEY=填写自己的密钥
LLM_MODEL=供应商实际支持的模型ID
HTTPS_PROXY=http://127.0.0.1:你的代理端口
```

兼容接口可作为默认线路填写 `LLM_*`；另配置 `RELAY_*` 可作为独立中转线路。`HTTPS_PROXY` 用于默认/官方线路，`RELAY_HTTPS_PROXY` 独立控制中转线路；留空为直连。`LLM_BASE_URL` 使用基础地址，不要附加 `/responses` 或 `/chat/completions`。

可选项：`TAVILY_API_KEY` 用于搜索，`HF_HTTPS_PROXY` 用于模型下载，`AI_GATEWAY_API_KEY` 仅在使用 Vercel Gateway 时需要。模型快捷候选在 `src/agent/model-routing.ts`，它们不代表供应商保证可用；默认 `LLM_MODEL` 可使用自己的实际模型 ID。

密钥仅供后端读取，不使用 `NEXT_PUBLIC_*`。`.env`、微信凭据、数据库及附件均被 Git 忽略。

准备无实验脚本的 Docker 运行镜像：

```powershell
npm run sandbox:setup
```

镜像为 `local-agent-code-sandbox:2`。新建容器的 `/workspace` 初始为空，不自动加入实验文件。旧版容器不会被偷偷替换或删除；本次重构后旧终端 ID 不再续接，需要先导出旧临时产物或重新执行允许重跑的任务。

## 运行

**浏览器入口：**

```powershell
npm run ui
```

打开 <http://127.0.0.1:3000>。这一个命令同时提供网页和本机 Agent API；无需再开 CLI。当前终端按 Ctrl+C 停止服务。

**桌面入口：**

```powershell
npm run desktop
```

桌面自动启动随机本机端口的后台。存在 `.next-desktop` 生产构建时优先使用它；修改源码后更新构建：

```powershell
npm run desktop:build
npm run desktop
```

构建前先从托盘选择“退出并停止后台”。只点窗口 X 会隐藏到托盘。强制开发模式可先设置 `$env:DESKTOP_DEV='1'`，完成后 `Remove-Item Env:DESKTOP_DEV`。`npm run desktop:pack` 可打包当前电脑使用的壳，仍依赖原项目和 Python 环境；更多见 [desktop/README.md](desktop/README.md)。

**辅助入口：**

```powershell
npm run chat
npm run weixin:login
npm run weixin
```

微信好友入口按别名绑定与启动，例如 `npm run weixin:login -- friend-1`、`npm run weixin -- friend-1`。已有有效凭据可直接启动监听；失效后才重新扫码。个人与好友入口权限不同，历史保存在各自 `.weixin` 目录。

如果 Electron 运行时下载失败，可执行 `node desktop/install-runtime.mjs`，使用已配置的代理重新下载并校验官方运行时。

## 目录与源码阅读路线

```text
vercel-ai-sdk-cli/
├── app/                 Next 路由、页面入口、布局与全局样式
│   └── api/             chat / tasks / history / facts / attachments / runs
├── components/
│   ├── chat/            会话列表、聊天面板、消息和事实记忆界面、请求传输
│   ├── work/            工作时间线与底部子任务进度
│   ├── ai-elements/     上游 AI Elements 组件及许可证
│   └── ui/              上游基础组件及许可证
├── hooks/               浏览器历史同步、工作任务轮询与控制
├── src/
│   ├── agent/           模型选择/代理、ToolLoopAgent、防循环、MCP与公共工具
│   ├── shared/          前后端共享的消息类型契约
│   ├── files/           任务目录边界、文件哈希、拒绝覆盖的文件写入
│   ├── storage/         SQLite、附件、Embedding、混合检索、事实版本、流记录
│   ├── tasks/           任务路由、计划/状态、原生调用、验收、Workflow持久化步骤
│   ├── sandbox/         Docker 策略/通信/运行、文件传输、终端会话
│   │   └── image/       纯运行镜像 Dockerfile，不含实验脚本
│   ├── cli/             独立命令行入口
│   └── weixin/          登录、凭据、消息渠道与微信历史
├── workflows/           官方 WorkflowAgent 的工作循环入口
├── desktop/             Electron 壳、后台生命周期与构建/打包
├── lib/                 浏览器侧格式与附件展示辅助函数
├── tests/               独立回归/集成/UI测试，不由正式入口自动运行
│   └── fixtures/        仅测试加载的脚本
├── data/                自动生成的本机数据，不纳入源码版本控制
├── .env.example         无密钥的配置模板
├── README.md            项目与运行导航
└── 学习agent日志.md       学习历程、当前逐文件结构与问题复盘
```

建议按下列顺序追踪真实数据，而不是从 `node_modules` 第一行开始读：

1. **一轮聊天**：[panel.tsx](components/chat/panel.tsx) → [transport.ts](components/chat/transport.ts) → [聊天 API](app/api/chat/route.ts) → [local-agent.ts](src/agent/local-agent.ts)。观察历史、工具结果如何进入下一轮模型输入。
2. **模型连接**：[chat-models.ts](src/agent/chat-models.ts) → [model-routing.ts](src/agent/model-routing.ts) → [model-transport.ts](src/agent/model-transport.ts)。聊天、任务规划与执行共用这条代理连接路径。
3. **工具闭环**：[windows-mcp-service.ts](src/agent/windows-mcp-service.ts)、[run-guard.ts](src/agent/run-guard.ts)、[沙箱工具](src/sandbox/tools.ts)。先读 schema/execute，再看实际执行环境。
4. **记录与记忆**：[chat-store.ts](src/storage/chat-store.ts) → [record-ui-stream.ts](src/storage/record-ui-stream.ts) → [memory-index.ts](src/storage/memory-index.ts) → [fact-memory.ts](src/storage/fact-memory.ts)。原文、语义检索和当前有效事实是不同层次。
5. **持久化工作**：[任务 API](app/api/tasks/route.ts) → [work-router.ts](src/tasks/work-router.ts) → [desktop-work.ts](workflows/desktop-work.ts) → [work-steps.ts](src/tasks/work-steps.ts) → [verification.ts](src/tasks/verification.ts)。区分模型规划、程序门禁、真实执行和独立验收。
6. **持续进程**：[terminal-tools.ts](src/sandbox/terminal-tools.ts) → [docker.ts](src/sandbox/docker.ts) → [terminal-broker.py](src/sandbox/terminal-broker.py)。Workflow 恢复逻辑任务，终端服务维持实际进程和输入输出，二者不能互相替代。

完整逐文件说明见 [学习agent日志.md](学习agent日志.md) 的“项目结构”。本次整理依据及保留项见 [重构说明](docs/refactoring.md)。

## 数据与运行边界

- `data/rollouts.sqlite`：网页/桌面的消息、运行、事件、事实版本、向量/关键词索引和任务应用状态。
- `data/attachments`：截图、附件原文件；`data/workspaces/<taskId>`：工作产物；`data/sandbox-exports/<sessionId>`：聊天沙箱导出文件。
- `data/workflow/web` 与 `data/workflow/desktop`：两个入口各自的执行引擎状态。历史可共享，仍应在创建任务的入口继续对应 Workflow。
- `data/models`：中文 Embedding 模型缓存；`.weixin`：微信凭据及其独立历史。数据库删除后不会从 RAG 索引自动还原历史。
- Docker 不挂载主机目录、Docker socket 或密钥，禁网、非 root，默认1 CPU/512MB/64进程；文件需显式导入/导出。
- 容器总寿命30分钟，同步 Bash 默认30秒；终端进程默认300秒、最多600秒。终端支持管道输入输出，尚不是 Windows ConPTY 或完整 PTY。
- 暂停助手不会冻结已启动的沙箱计算；需要 `sandboxStopProcess` 显式停止。容器消失后不能恢复进程内存或 tmpfs 文件。
- 已取消模型调用次数上限；期限、防循环和验收门禁仍生效。未知外部副作用应回查，不能直接重放。当前工具串行执行。

备份时先停止桌面和网页后台，再复制整个 `data` 目录。不要运行中只拷贝 SQLite 主文件或删除 WAL 文件。服务面向本机使用；当前无面向公网/多租户的认证、隔离和发行保障。

## GitHub 发布与私有数据

源码、测试、`package.json` / `package-lock.json`、无密钥的 `.env.example`、架构图、学习日志 Markdown 和第三方许可证可以纳入仓库。`tests/fixtures` 中的程序是可重复验证的测试输入，不是运行产生的用户数据。

以下本机内容已由 `.gitignore` 排除：

| 内容                                                        | 原因                                                                                    |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `.env` 及其变体、授权 JSON、私钥/证书、个人 `.npmrc`        | 可能包含 API 密钥、登录令牌或私有仓库凭据；只保留空密钥配置模板                         |
| `.weixin/`                                                  | 包含扫码授权、账号标识及个人/好友的独立聊天历史                                         |
| `data/`                                                     | 包含 SQLite 消息与事实、工具参数/回执、截图和附件、任务产物、沙箱导出、备份、模型缓存等 |
| `.workflow-data/`、生成的 Workflow 路由                     | 执行检查点或构建生成物，不属于手写源码                                                  |
| 数据库副本及 WAL/SHM、JSONL、HAR、日志、备份                | 即使被复制到 `data/` 外也不应直接提交，可能带有对话、网页和授权信息                     |
| `desktop/workspace.local.json`                              | 记录本机绝对路径，由脚本重新生成                                                        |
| `node_modules/`、`.next*/`、`dist-desktop/`、缓存和测试输出 | 可由依赖和构建脚本重新生成；部分输出也可能包含本机配置                                  |
| ONNX 等模型权重、导出的学习日志 PDF、IDE/系统临时文件       | 保留源码与下载逻辑，避免把本机缓存或重复产物纳入仓库                                    |

截图、附件和录屏应放在被忽略的数据目录。用于 README 的架构图及人工脱敏的演示图可以放在 `docs/`；没有全局忽略图片或所有 JSON，以免隐藏必要素材、配置和测试输入。`AGENT_DATA_DIRECTORY` / `EMBEDDING_CACHE_DIRECTORY` 若改到仓库里的其他目录，也需同步增加对应忽略规则。

发布前检查 `git status --short` 和待提交差异；使用 `git check-ignore -v <文件路径>` 可以查看命中的规则。`.gitignore` 不会取消已有文件的追踪，也不会清除旧提交中的内容；敏感文件如曾提交，需要另外处理历史并更换泄露凭据。不要用 `git add -f` 强制加入真实凭据或运行数据。

目前源码含有依赖上游组件的部分，发布时保留相应许可证和来源说明；项目自身的许可证需另行确定。学习日志中的示例、路径和实验记录也应在新增内容后继续人工检查，忽略规则不会识别正文中的敏感信息。

## 验证与格式化

```powershell
npm run typecheck
npm run typecheck:ui
npm test
npm run format:check
```

`npm test` 默认跳过需要真实 Docker 的测试；部分记忆测试使用本地 Embedding，首次可能下载模型。运行真实沙箱/终端测试：

```powershell
$env:RUN_DOCKER_TESTS='1'
node --test tests/sandbox.test.mjs tests/terminal.test.mjs
Remove-Item Env:RUN_DOCKER_TESTS
```

网页/工作集成测试需要先 `npm run desktop:build`，详细命令和人工实验步骤见 [tests/README.md](tests/README.md)。这些测试使用隔离数据、本机模拟模型；不会调用用户的付费 LLM。测试脚本只在测试期间显式复制到测试容器，正式镜像和普通会话不包含它们。

`npm run format` 用 Prettier 统一格式；忽略上游组件、生成目录、私有数据和历史学习日志，避免把格式化误当作修改第三方源码。
