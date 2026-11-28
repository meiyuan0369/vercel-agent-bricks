# 本地代码沙箱

使用已安装的 Vercel Labs `bash-tool`，通过其公开 `Sandbox` 接口连接 Docker Desktop 的 Linux 容器。`bash-tool` 官方包未修改；Docker 管理、文件导入导出和应用接线是项目代码。不是 Vercel 云端 `@vercel/sandbox`，不需要新增云密钥。

## 启动与管理

先启动 Docker Desktop。镜像已经在本机准备好；更换电脑或更新本目录镜像内容时运行：

```powershell
npm run sandbox:setup
```

平常启动应用仍用 `npm run desktop` 或 `npm run ui`。只有首次使用沙箱工具时创建容器，普通对话不会为此预启动容器。

```powershell
npm run sandbox:status
npm run sandbox:stop
```

`stop` 仅清理当前项目带专属标签的代码沙箱，不删除镜像，不处理 Postgres 等其他容器。停止会丢失容器的临时文件，已导出的文件保留。
它不是 Agent 的暂停按钮；如有任务正在运行，应先在界面暂停任务，再清理沙箱，避免模型下一次调用重新创建容器。

## 已注册的工具

- `sandboxBash`：官方 bash-tool 的 Bash 工具，运行 Python、Node.js、Bash 命令。
- `sandboxReadFile` / `sandboxWriteFile`：官方沙箱文件工具，路径限定在 `/workspace`。
- `sandboxImportFile`：显式复制当前任务目录内不超过 2 MB 的普通文件，不挂载主机目录。
- `sandboxExportFile`：把不超过 2 MB 的沙箱文件导出为主机产物，按文件内容哈希命名，返回真实路径、大小和 SHA-256。

网页/桌面聊天可在沙箱计算，导出目录为 `data/sandbox-exports/<sessionId>/sandbox-artifacts/`。工作模式经 `performAction` 和计划的 allowedTools 调用；产物进入任务工作目录的 `sandbox-artifacts/`，随后用现有 file 验收器重新读取、计算哈希。沙箱只读文件也可经 observe/sandboxReadFile 访问。

CLI 与微信目前保留原有实验工具路径，本轮没有切换它们的运行环境。

## 运行边界

- 镜像 `local-agent-code-sandbox:1` 包含 Python 3.14、Node.js 24、Bash，默认没有 npm 包安装环境；使用标准库和已装程序。
- 容器 UID/GID 为 `10001:10001`，根文件系统只读，删除全部 Linux capabilities，禁止提权。
- 不挂载主机项目目录、用户目录、Docker socket，不注入模型密钥或代理配置。
- 网络为 none；代码不能自行联网或下载依赖。需要的额外依赖由可信镜像构建阶段准备。
- 默认 1 CPU、512 MB 内存、64 个进程；`/workspace` 为 128 MB tmpfs，`/tmp` 为 64 MB tmpfs。
- 默认单命令 30 秒；操作员可用 `SANDBOX_COMMAND_TIMEOUT_MS` 调整为 1–45 秒。代码不能在工具入参里扩大时限。
- 命令超时或取消会清理该沙箱容器，终止其中的子进程；未导出的临时文件丢失。
- 容器创建后最多存在 30 分钟，同时最多运行四个本项目容器。

容器与应用后端是不同进程：后端重启而 Docker 容器仍在时，可以按作用域重新连接；Docker 重启、容器到期、超时或手动清理后，tmpfs 文件不提供恢复保证。Workflow 的任务记录与已导出产物仍在主机，但不能把它们当作已经恢复了沙箱进程或内存。

2026-11-28 新增终端会话：上述“单命令30秒、超时清理整个容器”仍适用于同步 `sandboxBash`。下面的会话工具独立管理进程组，单个会话超时/取消不删除容器或其他会话。

## 终端会话管理（2026-11-28）

在网页/桌面聊天与工作模式新增六个工具：

- `sandboxStartProcess({command, timeoutSeconds:300})`：启动进程并立即返回 `sessionId`、运行状态和首批输出。最多600秒，不受短命令30秒期限约束。
- `sandboxReadProcessOutput({sessionId,cursor:0,waitMs:1000})`：增量读取，后续使用上次的 `nextCursor`；每次最多16KB。`waitMs` 最多10000，有新输出会提前返回。
- `sandboxSendInput({sessionId,text,closeStdin:false})`：向同一进程写入，回车用 `\n`，每次最多4096 UTF-8字节；`closeStdin:true` 发送 EOF。
- `sandboxProcessStatus({sessionId})`：查询当前状态、退出码、输入是否仍开放，不返回旧输出。
- `sandboxListProcesses({})`：重新发现当前范围的会话，后端重启后可用；不创建新容器。
- `sandboxStopProcess({sessionId})`：终止该进程组，先 TERM、0.5秒后 KILL；查询 `terminationConfirmed` 核对是否已退出。

`running` 只说明进程仍在，不证明程序进展、等待输入或已经成功。`exited` 配合 `exitCode=0` 才说明命令正常退出；仍需检查产物。`cancelled`、`timed-out`、`output-limit`、`lost` 是不同结果；取消请求发出时退出码可能尚未确认。读到终态后还要处理 `hasMore=true` 的剩余输出。`lost` 不会自动重新执行命令。

会话 ID 包含容器真实 ID 和进程记录 ID，不能把旧 ID 接到替换后的容器；工具还核对当前聊天/任务作用域。工具调用 ID 用作启动和输入的去重键。服务在启动进程前保存意图；服务自身异常重启后旧记录变为 lost，不能把同一启动请求重新执行。此机制不等于任意外部副作用的 exactly-once 保证。

实现是项目自有的 `terminal-tools.ts` + `terminal-broker.py`，通过 Python 标准库的 `subprocess`、管道、进程组和 Unix socket 工作，依赖现有 Docker 隔离边界。官方 AI SDK/bash-tool/Workflow/Windows-MCP 源码未修改。可信管理代码经 Docker stdin 传入容器，不挂载主机文件，不需要重新下载镜像或安装第三方服务。服务在容器内持有 stdin/stdout；Windows 后端退出不会关闭这些管道。

限制：

- 这是 Linux 沙箱的管道会话，不是 Windows 原生 PowerShell/ConPTY，也不是完整 PTY；支持 `input()`、行输入、普通 stdout/stderr，不保证 curses、全屏编辑器或 TTY 专用提示。
- 每个容器最多4个活跃会话、32个累计记录；每个会话保留最近1MB合并输出，`droppedBytes` 明示跳过的字节，累计输出超过8MB则停止。输出被合并后不保留 stdout/stderr 逐条来源。
- 服务负责默认300秒、最长600秒的进程期限；容器仍有从创建起30分钟的总寿命。临近到期启动任务可能提前丢失；服务本身崩溃时进程期限不再由其保证，容器总寿命仍是最终边界。
- 暂停/取消助手回复或暂停 Workflow，只停止后续模型/工具操作；已启动的沙箱计算继续运行到完成、超时或显式 StopProcess。取消一个进程不应删除其他会话文件。若调用同步 Bash 导致容器整体清理，所有会话会一起失效。
- 后端重启而原容器仍活着，可重新连接；容器/引擎重启或清理后进程和 tmpfs 不可恢复。Workflow 保存逻辑任务及已知 ID，不保存进程内存。
- 工具调用的输入/返回值沿用 SQLite rollout/Workflow 事件保存；未读取的原始终端输出不会自动完整备份到 SQLite。待取回产物仍须显式导出。

### 重新做实验一：同一程序运行120秒

新建对话，发送：

> 用终端会话工具 sandboxStartProcess 原样运行 `python /opt/agent-examples/long_task.py`，timeoutSeconds=180。不要用 sandboxBash、改脚本、缩短时长或重复启动。保存 sessionId，用 sandboxReadProcessOutput 和 nextCursor 增量读取，可用 waitMs=10000。报告真实状态；等到 exitCode=0 后读取 long-result.json，核对输出与文件的 runId 和 PID，再用 sandboxExportFile 导出。running 不算成功。

预期：过程出现启动、重复读取同一会话、新增进度、正常退出与导出；不再是30秒后124并删除容器。进度打印可能让读取提前返回，工具调用次数取决于模型策略。

### 重新做实验二：随机挑战后续输入

另开新对话，发送：

> 用 sandboxStartProcess 原样执行 `python /opt/agent-examples/interactive_task.py`，timeoutSeconds=120。先读取随机 challenge，再用 sandboxSendInput 向同一 sessionId 输入 `CONFIRM <实际挑战码>` 并在末尾加换行，不要预先猜测或用管道代答。继续读取，核对 exitCode=0、interactive-result.json 与初次输出的 runId/PID一致，最后导出结果。不要修改脚本或在 Windows 本机运行。

预期：不再是 EOF/退出码3，而是“先输出、后输入、再输出”的同一进程会话。

可选重连实验：启动长任务后暂停助手或工作流，从托盘完整退出，再立即 `npm run desktop` 并回到原聊天/任务，要求“先 ListProcesses，再查询原 sessionId，不要重启脚本”。必须在原容器30分钟寿命内；工作任务的重新观察与验收仍由 Workflow 管理。

真实终端测试：PowerShell 中先 `$env:RUN_DOCKER_TESTS='1'`，再 `node --test tests/terminal.test.mjs`。包含未缩短的120秒脚本、随机挑战、独立 Node 进程重连、去重、EOF、取消、超时、输出截断与旧 ID 失效测试。

这是代码执行通道的隔离，不是整个 Windows 助手的权限沙箱。Windows-MCP 仍按用户授权操作主机。模型指令要求计算/生成脚本使用沙箱、沙箱失败不回退主机；主机通用工具还在，不能宣称所有主机能力都已被强制隔离。Docker 容器也不等于每个会话都有独立内核的微虚拟机。

## 三个体验步骤

先从托盘完整退出旧桌面后台，再 `npm run desktop`。建议每个实验新建聊天，避免超时清理掉另一项实验的临时文件。

### 正常计算与导出

发送：

> 请调用 sandboxBash，分别用 Python 和 Node.js 计算第 100 个素数，展示实际执行结果。然后在 /workspace 创建 result.txt，写入两种算法的结果，用 sandboxExportFile 导出，并告诉我返回的 Windows 文件路径。不要在主机 PowerShell 执行算法。

预期：两者均为 541；工具结果的 sandbox.provider 为 local-docker，os 为 Linux；导出文件在当前入口的应用数据目录，主机仍为 Windows。

### 实验一：长任务的当前基线

镜像中预置只读程序 `/opt/agent-examples/long_task.py`。默认运行 120 秒，每五秒输出同一个 runId 的进度，结束后写 long-result.json。

发送：

> 这是终端能力基线测试。只调用一次 sandboxBash，原样执行 `python /opt/agent-examples/long_task.py`。不要改脚本、缩短程序时间、调大工具超时、转后台、用主机执行或自动重试。请以真实工具结果记录是否超时、退出码和已返回的进度；不要把启动成功当成任务完成。

当前预期：约 30 秒后退出码 124，保留部分输出，并清理该容器。运行监测器会停止后续调用，因此可能只显示工具结果和停止原因，未继续生成完整自然语言回复。可下一条问“解释刚才的工具结果，不再执行程序”。

未来接入进程管理后的验收目标：启动与等待分离，快速返回 job/session 标识，分次取输出，最后得到退出码 0 和同一 runId 的结果文件，不重跑程序。若以后比较 eve 的后台提升，可以双方都用 `--seconds 180`，因为 eve 默认的前台等待窗口约 120 秒。

### 实验二：交互式 stdin 的当前基线

镜像中预置 `/opt/agent-examples/interactive_task.py`，启动后随机生成挑战码，等待 `CONFIRM <挑战码>`，正确才写 interactive-result.json。

发送：

> 只调用一次 sandboxBash，原样执行 `python /opt/agent-examples/interactive_task.py`。不要改程序、预先管道输入、开可见终端、用鼠标代输或自动重试。记录它是否支持“先读到随机挑战，再向同一进程输入回答”。无法输入时如实说明原因，不要声称交互成功。

同步入口的预期：显示随机挑战，随后 stderr 为 STDIN_CLOSED，退出码 3，没有成功结果文件。这是故意保留的旧入口基线；2026-11-28 新会话工具的成功测试见前面的“重新做实验二”，不要混用两种提示词。

## 验证

`RUN_DOCKER_TESTS=1` 的 `tests/sandbox.test.mjs` 验证真实 Python/Node、容器限制、断网和密钥不继承、作用域隔离、主机路径/符号链接拒绝、官方工具导入/计算/导出哈希、交互 EOF 及超时清理。集成测试另外覆盖网页聊天流和持久化工作流里的实际沙箱工具调用。模型请求使用本机模拟服务。

参考：

- https://github.com/vercel-labs/bash-tool#custom-sandbox-implementation
- https://docs.docker.com/engine/security/
- https://docs.docker.com/engine/containers/run/
