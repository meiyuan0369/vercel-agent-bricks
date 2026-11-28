# 测试与可复现实验

测试与正式运行代码分开。`fixtures/sandbox/*.py` 仅由测试通过文件工具复制到测试容器，**不加入正式 Docker 镜像或普通会话**。

## 常规回归

```powershell
npm run typecheck
npm run typecheck:ui
npm test
```

覆盖历史存储、附件、事实版本、混合检索、任务计划/门禁/路由、防循环和终端参数。记忆测试使用本机中文 Embedding，第一次可能下载模型；模型对话使用本机模拟服务。真实 Docker 测试默认跳过。

## 真实 Docker 与终端

先启动 Docker Desktop 的 Linux 引擎，然后：

```powershell
npm run sandbox:setup
$env:RUN_DOCKER_TESTS='1'
node --test tests/sandbox.test.mjs tests/terminal.test.mjs
Remove-Item Env:RUN_DOCKER_TESTS
```

约需两分多钟。会测试真实隔离限制、路径/符号链接、导入导出哈希、同步入口超时/EOF，以及受管理终端的原样120秒程序、随机挑战、后续输入、跨进程重连、取消、期限和输出截断。测试只清理其创建的容器与临时数据，不清理其他 Docker 容器。

新版本对照实验不再依赖镜像中的 `/opt/agent-examples`。若要亲自在界面体验，先明确要求 Agent 用 `sandboxWriteFile` 创建如下两个**实验专用**文件，再分别运行；这些文件来自你的测试请求，不是应用自动注入。

长任务可在 `/workspace/long-task.py` 写入：

```python
import time
from pathlib import Path
for index in range(12):
    print(f'progress {index + 1}/12', flush=True)
    time.sleep(10)
Path('long-result.txt').write_text('completed', encoding='utf-8')
print('completed', flush=True)
```

旧行为：要求只用 `sandboxBash` 原样运行，一般30秒后超时，容器临时文件丢失。新行为：要求用 `sandboxStartProcess`，期限180秒，保存 sessionId，用 nextCursor 增量读取，等退出码0后导出并读回结果。不要缩短程序或把“启动了”当成“成功了”。

交互任务可在 `/workspace/interactive-task.py` 写入：

```python
import secrets
from pathlib import Path
challenge = str(secrets.randbelow(900000) + 100000)
print('challenge=' + challenge, flush=True)
answer = input('CONFIRM <challenge>: ')
if answer != 'CONFIRM ' + challenge:
    raise SystemExit(4)
Path('interactive-result.txt').write_text('confirmed', encoding='utf-8')
print('completed', flush=True)
```

旧行为：同步 Bash 的 stdin 关闭，无法读取挑战后再回答。新行为：StartProcess → ReadProcessOutput → SendInput（实际挑战码与换行）→ 读取退出码0 → 导出验收。必须是同一 sessionId，不能预先猜答案或重写脚本。

这两个手动实验建议新开独立对话；同步 Bash 超时会清理整个对应容器，不要在存有重要临时产物的任务里做基线实验。

## 网页、工作流与 UI

先构建共享桌面后台：

```powershell
npm run desktop:build
node tests/chat-persistence-smoke.mjs
node tests/workflow.integration.mjs
```

第二个脚本还验证工作任务暂停、端口变更后重启、进程中断、计划修订、同会话新旧任务分离、避免重复下载与独立验收。它们使用隔离的临时数据库和本机模型/下载服务，不使用用户付费 LLM。

可选界面测试：

```powershell
node tests/fact-panel-ui.mjs
$env:WORKFLOW_UI='1'
node tests/workflow.integration.mjs
Remove-Item Env:WORKFLOW_UI
```

独立 `.cjs` 是这些测试的 Electron 渲染驱动，通常由对应 `.mjs` 启动，不是正式桌面入口。完整微信登录测试需要真实账号，因此不自动执行扫码或发送消息。

开发模式聊天回归：

```powershell
$env:SMOKE_DEV='1'
node tests/chat-persistence-smoke.mjs
Remove-Item Env:SMOKE_DEV
```

开发/生产构建会生成 Workflow 路由，不要同时运行构建与开发集成测试。
