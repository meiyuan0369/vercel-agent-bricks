# 本地 Docker 执行与终端会话

运行入口、整体架构和安装步骤见 [根 README](../../README.md)。本模块使用现有 bash-tool 的公开 Sandbox 接口连接本机 Docker，不需要 Vercel 云 Sandbox 账户。

## 源码职责

- policy.ts：镜像版本、作用域标识、路径和隔离策略校验。
- docker-client.ts：宿主端 Docker CLI 通信、输出预算和同容器请求锁；不使用宿主 shell 解释模型命令。
- docker.ts：容器生命周期、短命令、文件传输和终端 RPC。
- file-helper.py：容器内受限文件读写/哈希协议，避免把 Python 代码混在 TypeScript 字符串中。
- tools.ts：官方 Bash/读写适配，显式导入导出；terminal-tools.ts：六种会话工具的 schema 与 execute。
- terminal-broker.py：容器内持有 stdin/stdout、进程组、输出游标、去重键和期限；Node 后端退出后可重新连接。
- image/Dockerfile：Python3.14、Node24、Bash 的纯运行镜像，不包含实验文件、项目代码或模型密钥。
- manage.ts：setup/status/stop 命令，只管理匹配当前项目标签的容器。

## 使用

```powershell
npm run sandbox:setup
npm run sandbox:status
npm run sandbox:stop
```

setup 构建 local-agent-code-sandbox:2，新容器 /workspace 初始为空；旧 v1 容器/镜像不会自动删除。容器名含策略版本摘要，新旧环境不混用。停止会删除相应临时文件；先暂停任务并导出需要的产物，再清理。

## 工具与作用域

- sandboxBash / sandboxReadFile / sandboxWriteFile：官方 bash-tool 适配，短命令默认30秒。
- sandboxImportFile：把当前任务/导出目录内的明确文件复制进 /workspace，最大2MB。
- sandboxExportFile：把最大2MB的沙箱文件导出到 sandbox-artifacts，内容哈希命名，不覆盖不同文件；返回主机路径、大小及SHA-256。
- sandboxStartProcess：启动持续进程并返回 sessionId，默认300秒、最多600秒。
- sandboxReadProcessOutput：携带上次 nextCursor 增量读取，每次最多16KB，waitMs 最多10000；有输出提前返回。
- sandboxSendInput：向同一进程输入，换行表示回车，最多4096 UTF-8字节；closeStdin 发送EOF。
- sandboxProcessStatus / sandboxListProcesses：查询或重新发现原有会话，不自动创建替代进程。
- sandboxStopProcess：向对应进程组先TERM、0.5秒后KILL；回查 terminationConfirmed。

网页/桌面聊天按 sessionId 隔离，导出到 data/sandbox-exports/<sessionId>；工作按任务目录隔离，经 performAction/observe 调用，导出到 data/workspaces/<taskId>。工作产物导出后仍需文件验收；CLI/微信继续使用受限内存 Bash，未切换到本模块。

## 状态与恢复

running/exitCode=null 仅说明仍在运行，不能自动区分计算、等待输入或卡死。exited+exitCode=0 说明正常退出，仍需验收产物；hasMore=true 时继续读剩余输出。取消、超时、输出超预算、会话丢失分别返回 cancelled/timed-out/output-limit/lost；取消刚发出时进程可能尚未退出。

ID 绑定真实容器 ID 和作业 ID，跨聊天或旧容器 ID 不会接到新程序。启动/输入通过工具调用ID去重，启动前保存意图；服务重启后不盲目重放旧意图。未知状态先 List/Status 回查，不声称完成，也不自动重新执行。

后端重启且原容器仍活着，可以找到原会话；容器/引擎重启、到期或手动清理后，进程内存与 tmpfs 不可恢复。Workflow 保存的是逻辑任务，不是进程快照。暂停助手/Workflow 不冻结已启动的计算，需 StopProcess 显式终止。

## 资源与权限边界

禁网、非root、根文件系统只读、无主机目录/socket/密钥挂载、禁止提权；默认1CPU/512MB/64进程，workspace128MB、tmp64MB。每项目最多4个活跃容器，容器从创建起寿命30分钟；每容器最多4个活跃终端、32个记录。每进程保留最近1MB合并输出，droppedBytes 明示丢失部分，累计超过8MB则终止。

同步 Bash 默认30秒，可由操作员 SANDBOX_COMMAND_TIMEOUT_MS 配置1–45秒；超时/取消仍会清理整个容器，影响所有终端。受管理终端的取消/超时只处理相应进程组，保留文件。服务负责进程期限；服务自身故障时容器30分钟寿命提供最终边界。临近到期启动的任务可能提前丢失。

这不是整个 Windows 桌面的权限隔离，Windows-MCP 保留主机权限。管道会话不是 Windows ConPTY 或完整PTY；全屏编辑器/TTY专用程序可能不兼容。工具结果沿现有 SQLite 事件保存；未读取的原始输出不自动全量备份。主机需要的文件必须及时显式导出。

回归测试与人工对照实验见 [tests/README.md](../../tests/README.md)，实验夹具仅在测试时显式导入，不再混入正式镜像。
