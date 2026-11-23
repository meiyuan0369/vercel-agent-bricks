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
- `data/chats.json` 保存网页和桌面的会话、模型选项、消息与可展示步骤。后端每步更新，UI 元数据写入不会覆盖已有服务器消息。
- `data/runs/<运行ID>.jsonl` 逐条保存运行开始、工具开始/返回、模型步骤、用量和流结束事件。记录接口完成不等于已验证用户目标。
- `data/desktop.log` 保存桌面后台启动和错误输出。菜单可直接打开 data 目录。
- Electron 的浏览器配置与缓存位于 `%APPDATA%/LocalAgentDesktop`，它与上述业务数据分开。

旧网页的 localStorage 不会自动跨到 Electron 的浏览器配置。请先在原浏览器打开原助手地址并刷新一次，页面会将浏览器独有会话合并到本机文件，保留原 localStorage 备份。然后重开桌面窗口读取。没有成功存进浏览器的历史无法凭空恢复。

第一版不保存图片，截图载荷以文字占位。重新打开的旧消息以文字提供上下文，避免把省略了图片的工具结果误当成完整现场。当前进程中的新消息仍保留完整工具上下文。日志按已知字段做密钥遮盖，但自然语言和工具文本仍可能包含私人信息，分享前应检查。

文件存储使用临时文件替换、进程内队列和跨进程锁，适合本机实验，不是数据库事务或任务恢复引擎。突然退出时只能保留已写入的步骤；重开可以续聊，但未完成任务不会自动恢复或重放。关闭窗口后的继续运行依靠后台仍存活，不是跨重启的 Durable Execution。

## 验证

`node --test tests/storage.test.mjs` 验证写入、元数据合并、损坏保护和图片剔除。`node tests/chat-persistence-smoke.mjs` 使用本机模拟模型和真实时间工具验证聊天路由、逐步落盘及来源校验，不消耗模型额度。后者会启动真实 Windows-MCP 以发现工具，不执行鼠标键盘操作。

`$env:DESKTOP_SMOKE='1'; npm run desktop` 运行桌面自检后自动退出，随后用 `Remove-Item Env:DESKTOP_SMOKE` 恢复正常使用。

## 运行监测

共享 Agent 已加入每轮独立的重复/交替检测和桌面文字观测停滞计数。网页/桌面显示明确提醒和停止原因，CLI 与微信也会报告暂停。默认同参失败三次、相同调用与结果五次、无新桌面/页面文字观测十四次时暂停；软提醒先于暂停。单工具默认等待 60 秒，整轮 30 分钟，既有 40 步上限保留。微信还受原来的 55 秒入口时限约束。

阈值与实现说明见学习日志第 22 节，配置变量为 AGENT_REPEAT_WARN、AGENT_REPEAT_STOP、AGENT_FAILURE_STOP、AGENT_CYCLE_REPEATS、AGENT_STALE_WARN、AGENT_STALE_STOP、AGENT_TOOL_TIMEOUT_MS、AGENT_RUN_TIMEOUT_MS。修改 .env 后重启对应入口。

监测器没有额外调用模型，短提醒通过下一次现有模型请求传递。停止不等于撤销，超时或取消后原生程序是否实际停止仍需核实。新文字观测也不代表目标成功；子任务验收与 Workflow 尚未接入。

`node --test tests/run-guard.test.mjs` 运行监测规则及真实 SDK 配合本机模拟模型的测试。桌面生产构建更新后，退出并重新打开现有 exe 即可加载，不必再次打包未变更的 Electron 壳。
