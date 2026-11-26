# Windows 桌面入口

第一版本保留现有 React、AI Elements、useChat 和 AI SDK。Electron 45.4.1 提供窗口、菜单、托盘和进程管理，electron-builder 26.18.0 生成 Windows x64 应用目录。desktop 中的连接代码由 AI 编写，未裁剪官方 UI 组件。

## 使用

- 日常双击 `dist-desktop/release/win-unpacked/LocalAgent.exe`。该目录内的 resources、DLL 等文件必须保留，exe 不能单独搬走。
- 开发启动 `npm run desktop`。已有 `.next-desktop/BUILD_ID` 时使用生产构建，否则启动开发服务器。强制开发模式可在 PowerShell 设置 `$env:DESKTOP_DEV='1'` 后运行，结束后用 `Remove-Item Env:DESKTOP_DEV` 恢复。
- 修改网页或后台后运行 `npm run desktop:pack`，完成独立生产构建并重新打包。构建前先退出桌面助手。
- 不需要另开 `npm run ui` 或 `npm run chat`。网页入口仍可独立使用。
- 关闭窗口会隐藏到托盘，当前任务可以继续。双击托盘图标恢复窗口。菜单或托盘里的“退出并停止后台”才会结束该桌面实例启动的后台进程树。

桌面后端绑定随机的 127.0.0.1 端口，并使用 `.next-desktop` 构建目录，避免占用原网页的 3000 端口和 `.next/dev`。桌面与网页的 MCP 连接仍属于各自进程，不能同时抢占同一桌面。

## 配置和数据

- 模型地址、密钥、代理继续读取项目 `.env`，无需配置第二套。
- `desktop/workspace.local.json` 由打包脚本生成，记录当前项目和 Node.exe 的绝对路径，不包含密钥，已被 Git 忽略。第一版依赖当前项目、Node 和同级 Windows-MCP，未做跨电脑分发。
- `data/rollouts.sqlite` 保存网页和桌面的会话、消息、模型设置、运行、工具调用、事件和停止原因。两个后台共享数据库，空闲时每两秒同步，窗口激活时也检查更新；同一会话并发任务和过时提交会被拒绝。
- `data/attachments/` 保存截图和附件原文件，SQLite 保存内容哈希与引用。上传每个附件最多 25 MB；模型是否能理解文件取决于所用模型线路。
- 界面可展开工具输入输出和截图，右上角导出完整会话 JSONL，每轮执行过程也可单独导出。JSONL 从数据库生成，不再持续写入旧 `data/runs`。
- `data/desktop.log` 保存桌面后台启动和错误输出。菜单可直接打开 data 目录。
- Electron 的浏览器配置与缓存位于 `%APPDATA%/LocalAgentDesktop`，它与上述业务数据分开。

旧 JSON/JSONL 自动迁移并保留原件与 `data/backups/legacy` 副本。原浏览器 localStorage 独有记录需在原地址打开新版页面一次，导入成功后旧键移除，之后长期历史全部从 SQLite 读取。没有成功保存的旧历史无法凭空恢复。

旧版剔除的截图无法恢复；新版保存实际收到的截图与上传附件。模型切换的文字历史策略保留，但不会覆盖存储中的完整记录。网页/桌面每轮使用本机 BAAI 中文 Embedding、sqlite-vec vec0 与 FTS5 混合 RAG；事实记忆保存到同一个 SQLite，顶部“事实记忆”可查看更正、失效、范围及版本来源。原始聊天记录保留，事实写入通过 recallFacts/rememberFact 工具完成。更新细节与测试对话见项目学习日志第 27 节。

SQLite 使用事务、WAL 和锁等待。流事件逐条保存，累计消息约每 500 毫秒保存快照。后台退出后未完成运行会标为 interrupted，未返回调用为 unknown，不自动恢复或重放外部操作。关闭窗口后的继续运行依靠后台仍存活，不是跨重启的 Durable Execution；记录接口完成也不等于已验收用户目标。日志遮盖已知结构化密钥字段，自然语言与截图仍可能含私人内容。

备份前退出桌面后台和网页服务，复制整个 data 目录。不要运行中只复制 rollouts.sqlite 或删除其 -wal/-shm 文件。完整实现与边界见学习日志第 24 节。

## 验证

`node --test tests/storage.test.mjs` 验证 SQLite 迁移、事务、跨进程写入、附件去重/还原及损坏保护。`node tests/chat-persistence-smoke.mjs` 使用两个隔离后台、本机模拟模型和真实时间/Bash 工具验证聊天路由、附件、导出与来源校验，不消耗模型额度。设置 `SMOKE_DEV=1` 可验证开发模式。测试会发现 Windows-MCP 工具，不执行鼠标键盘操作。

`$env:DESKTOP_SMOKE='1'; npm run desktop` 运行桌面自检后自动退出，随后用 `Remove-Item Env:DESKTOP_SMOKE` 恢复正常使用。

## 运行监测

共享 Agent 已加入每轮独立的重复/交替检测和桌面文字观测停滞计数。网页/桌面显示明确提醒和停止原因，CLI 与微信也会报告暂停。默认同参失败三次、相同调用与结果五次、无新桌面/页面文字观测十四次时暂停；软提醒先于暂停。单工具默认等待 60 秒，整轮 30 分钟，既有 40 步上限保留。微信还受原来的 55 秒入口时限约束。

阈值与实现说明见学习日志第 22 节，配置变量为 AGENT_REPEAT_WARN、AGENT_REPEAT_STOP、AGENT_FAILURE_STOP、AGENT_CYCLE_REPEATS、AGENT_STALE_WARN、AGENT_STALE_STOP、AGENT_TOOL_TIMEOUT_MS、AGENT_RUN_TIMEOUT_MS。修改 .env 后重启对应入口。

监测器没有额外调用模型，短提醒通过下一次现有模型请求传递。停止不等于撤销，超时或取消后原生程序是否实际停止仍需核实。新文字观测也不代表目标成功；子任务验收与 Workflow 尚未接入。

`node --test tests/run-guard.test.mjs` 运行监测规则及真实 SDK 配合本机模拟模型的测试。桌面生产构建更新后，退出并重新打开现有 exe 即可加载，不必再次打包未变更的 Electron 壳。
