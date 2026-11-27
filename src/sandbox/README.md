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

当前预期：显示随机挑战，随后 stderr 为 STDIN_CLOSED，退出码 3，没有成功结果文件。未来会话管理工具应能先读挑战、再写入同一进程的 stdin、最后得到退出码 0。沙箱隔离与持续终端管理是不同功能，本轮未增加终端服务。

## 验证

`RUN_DOCKER_TESTS=1` 的 `tests/sandbox.test.mjs` 验证真实 Python/Node、容器限制、断网和密钥不继承、作用域隔离、主机路径/符号链接拒绝、官方工具导入/计算/导出哈希、交互 EOF 及超时清理。集成测试另外覆盖网页聊天流和持久化工作流里的实际沙箱工具调用。模型请求使用本机模拟服务。

参考：

- https://github.com/vercel-labs/bash-tool#custom-sandbox-implementation
- https://docs.docker.com/engine/security/
- https://docs.docker.com/engine/containers/run/
