# 学习 Agent 日志

- 2026-11-28：在既有 Docker 沙箱接入终端会话管理：启动/增量输出/stdin/状态/列表/终止，聊天与工作共用；同 ID 重连、启动/输入去重、独立进程期限和输出上限。原样120秒与随机挑战实验通过；未接 eve，未改官方包或代理。

- 2026-11-27：用现有官方 bash-tool 接入本地 Docker 代码沙箱，准备 Python/Node 镜像；网页/桌面支持隔离执行、显式文件导入导出及工作流文件/哈希验收。验证无主机挂载/密钥继承、禁网、非 root、资源上限与超时清理；保存长任务/交互 stdin 的固定基线。eve 独立入口与终端会话管理仍只调研，未安装。

- 2026-11-27：增加同会话的任务意图路由：明确指令优先、模型结构化判断、程序校验并新建/续接；歧义先澄清。新任务隔离目标/计划/模型上下文，执行中切换先暂停旧任务，SQLite 保存归属判断与当前任务，底部只显示当前任务进度。未修改 Vercel 源码；沙箱、终端会话、并行与响应优化本轮仅分析。

- 2026-11-27：复核旅行资料包：预算 860 元、作者及三个源文件的字节数/哈希正确；窗口验收未通过后任务被取消。发现应用把同一会话的所有新目标强制追加到旧任务，导致旧下载计划混入旅行计划；任务边界本轮仅分析。按要求取消聊天与工作模型调用次数上限，保留防循环、超时、接管和暂停。

- 2026-11-27：复核真实 7zr 下载任务（37 次模型步骤、4 版计划、5 项验收），确认文件哈希和补充作者正确。工作界面改为同一对话内持续执行：输入框补充/重试、底部暂停与可折叠进度；内部计划修订自动继续，保留未改变条件的验收。模型错误持久化等待，旧失败任务可沿用任务和文件重试。

- 2026-11-27：接入官方 @ai-sdk/workflow@2.0.115，升级配套 AI SDK 补丁版本；网页/桌面增加聊天与工作。删除固定文件整理示例，改为模型生成可版本化计划、批准后执行、独立验收、持久化暂停/继续及重启重新观察。密钥仍留在 .env，本机模拟模型验证，未改官方组件源码。

- 2026-11-26：安装官方 workflow@5.8.0，以本地 World 接入测试文件夹整理。实现方案确认、逐文件复制/哈希验收、暂停/继续、问题修复重试、报告和重启恢复；注册启动/查询任务工具。32 项测试及开发/生产真实 Workflow、界面和重启测试通过；旧聊天、RAG、事实记忆回归通过。

- 2026-11-26：核对用户实际进行的事实记忆实验：8 个版本、两条连续版本链、14 条事件与回答一致，测试事实未进入个人画像。美化事实记忆弹窗，使用已安装的官方 Radix Dialog，增加分组、版本时间线、空间/状态筛选和搜索；验证桌面/窄屏、键盘交互与只读访问。Workflow 尚未安装。

- 2026-11-26：在 SQLite 和混合检索上增加轻量事实记忆层：当前事实、偏好变化、纠错、撤回、失效、冲突待确认、原文依据和版本追溯。网页/桌面注册 recallFacts、rememberFact，顶部提供只读事实查看面板；未替换官方 SDK/UI 源码，CLI/微信暂未接入。

- 2026-11-19：安装 Vercel AI SDK，用 `ToolLoopAgent` 跑通 CLI 对话和本机时间工具。
- 2026-11-20 17:21：添加 `readTextFile`，验证模型调用本地文件工具。
- 2026-11-20 19:20：改用流式输出，观察文字和工具结果，单轮步数上限调到 8。
- 2026-11-20：接通 OpenAI 官方 Responses API，实测 Terra 调用本机工具。
- 2026-11-20 20:01：完成官方 API 和中转站的启动参数切换。瓶颈是换模型或供应商还得重新启动会话。
- 2026-11-20：接入 AI Gateway SDK，增加 `/models`、`/use` 和 `/effort`。模拟验证三条路由，实测 Luna 以 `low` 返回结果。内网中转站的真实 HTTP 请求超时，Gateway 待配置密钥。
- 2026-11-21：验证 CLI 切模型会清空内存历史。学习应用侧保存与服务端 ID 续接的区别，以及长会话的摘要、按需检索和前缀 KV 缓存。
- 2026-11-21：接入 `useChat` 和 AI Elements，在 Windows 本机网页显示流式消息和工具进度。用模拟模型验证刷新后恢复会话，以及后续请求带上历史。
- 2026-11-21：发现公式显示为源码。恢复官方 Message 组件，接入数学插件与 KaTeX 样式，在显示层适配 GPT 的 LaTeX 分隔符，并整理项目目录。
- 2026-11-21：网页支持同一会话内切换模型。用模拟回复验证切换与刷新后，下一条请求仍带上此前的对话原文。
- 2026-11-21：在网页中接入模型推理摘要和 Agent 步骤，模型与推理强度移至发送按钮旁。实测 Terra 的 Responses API 可返回摘要，模拟中转站验证两步工具循环。
- 2026-11-21：注册 `webSearch`，用 Tavily 官方 Search API 为网页和 CLI 增加联网搜索。通过本机聊天路由实测返回 5 条来源。
- 2026-11-21：增加个人微信 iLink 入口，复用同一个本机 Agent。已模拟验证扫码账号限定、微信收发与 Agent 回复。
- 2026-11-21：微信对话原文写入本机 JSON，重启监听时载入并延续上下文。
- 2026-11-21：微信入口支持好友按别名独立扫码和监听，各自保存凭据和对话，好友入口只开放公共工具。
- 2026-11-22：接入 Vercel Labs 的 `bash-tool` 和 `just-bash`，用虚拟文件验证命令管道、读写和工具循环。
- 2026-11-22：网页 Bash 改为独立 Node worker 执行，连续验证开发模式下统计、写文件、读回和最终回复，修复运行时保护冲突。
- 2026-11-22：下载 Windows-MCP 0.9.0 源码，以独立 Python 3.14 环境可编辑安装。用官方 @ai-sdk/mcp 接入 21 个真实 Windows 工具，验证网页工具循环和本机 Python 计算。
- 2026-11-23：网页每条助手回复显示 Windows-MCP 初始化耗时，计量连接开始到工具发现完成，供后续连接复用实验对照。
- 2026-11-23：网页在同一后端进程内复用 Windows-MCP 连接与工具列表，显示初始化/复用计时，验证并发初始化去重、热重载和失效后重连。
- 2026-11-23：接入 Electron 45.4.1 桌面入口，保留现有 Vercel UI 和 Agent。网页与桌面对话写入本机 JSON，工具与模型事件写入 JSONL，暂不保存截图。验证打包 exe、真实路由的模拟模型工具循环及跨进程存储。
- 2026-11-23：实现每轮独立的防循环监测，自动分类工具结果、检查重复与交替循环、监测桌面文字观测停滞，支持超时、取消和接管通知。通过 14 项规则/SDK 测试，存储升级与 RAG 继续调研，未迁移数据库。
- 2026-11-23：将网页和桌面的 rollout 升级为 SQLite 权威存储，接入 better-sqlite3 13.2.0 和 sqlite-vec 0.1.9。截图及附件按哈希保存到文件，JSONL 从数据库导出，浏览器不再保存独立历史。迁移 4 会话、58 消息、1 运行；验证双端同步、唯一消息 ID、并发冲突、图片恢复和防循环记录。尚未建立向量索引、RAG 或 Workflow。

# 项目结构

2026-11-28 当前版本：聊天使用 ToolLoopAgent，工作使用官方 WorkflowAgent.generate()。聊天与工作共用输入区；同一对话可包含多个独立任务，意图路由区分新任务/补充，底部只显示当前任务进度，任务边界见第32节。内部修订自动继续，明确要求确认时首次等待；一次仅执行一个未结束的桌面任务。Docker代码沙箱与终端会话管理见第34、35节，后端重启而原容器仍运行时可重新连接计算进程。

2026-11-26：在原有混合检索上增加事实版本层。事实、重复确认依据与变更事件仍在 data/rollouts.sqlite；历史原文不改。默认检索当前有效事实，历史问题可召回带状态的旧版本，顶部“事实记忆”可查看完整依据。上一阶段（11-25）只分析该机制，本轮正式实现，详见第 27 节。

2026-11-25 更新：取消网页/桌面输入区的检索模式选择，每轮统一启用 RAG，旧客户端传入的模式字段不再改变此行为。执行过程继续展示召回片段、余弦距离、来源及耗时。已接入本机中文模型与 vec0，具体范围和限制见第 25 节；此前“尚未接入 RAG”的记录属于上一个阶段。

日常使用 `npm run ui`，由一个 Next.js 进程在 `127.0.0.1:3000` 提供网页和同源 `/api/chat`。Agent 在处理请求时由后端创建，网页和 Agent 之间无需再启动单独的服务。`npm run chat` 保留为独立的终端入口，可用来学习 `agent.stream()`、验证模型连接和排查工具问题。

桌面入口可双击 `dist-desktop/release/win-unpacked/LocalAgent.exe`，也可 `npm run desktop`。它自动启动独立的本机后台，使用随机端口和 `.next-desktop` 构建目录，保留原网页开发服务。关闭窗口隐藏到托盘，显式退出才停止其后台。配置继续读取项目 `.env`。第一版依赖本机项目、Node 和 Windows-MCP，不是可随意复制到其他电脑的独立软件。使用说明见 `desktop/README.md`。

网页与桌面共同读取 `data/rollouts.sqlite`，截图和附件原文件在 `data/attachments/`，数据库保存引用和元数据。后端记录消息、工具输入输出、步骤、用量、停止原因和结构化流事件；流式消息约每 500 毫秒保存一次快照。JSONL 通过界面“导出 JSONL”或本机 API 生成。两个入口空闲时每两秒同步，窗口激活时立即检查；同一会话的并发执行和过期请求由数据库事务阻止。旧 JSON/JSONL 自动迁移且保留原件与备份；原浏览器的 localStorage 只用于一次性导入，成功后清除旧键。只实现存储和执行记录，未接入任务级断点恢复、RAG 或 Workflow，向量扩展目前仅加载并验证。

微信首次使用时运行 `npm run weixin:login` 并扫码，之后用 `npm run weixin` 启动本机监听。微信会话中的 `/ping` 用于验证连接，普通文字交给共享 Agent。每轮用户和助手的原文写入 `.weixin/history.json`，监听重启后载入。

为好友绑定时运行 `npm run weixin:login -- friend-1`，把终端显示的临时二维码交给对应好友。扫码确认后在独立终端运行 `npm run weixin -- friend-1`。每位好友使用不同别名，各监听进程只处理对应扫码账号的私聊。好友可用时间和公开搜索工具。

本机网页、CLI 和个人微信可试用 `bash`、`readFile`、`writeFile`。示例文件 `/workspace/demo.txt` 位于 `just-bash` 的内存文件系统。网页每次请求创建新工作区，CLI 在当前会话内复用，个人微信在监听进程内复用。

Windows-MCP 源码位于同级 `D:\document\job\Windows-MCP`，版本 0.9.0、提交 `a6ae7e1`，用仓库的 `uv.lock` 安装依赖。`.venv` 使用单独的 Python 3.14.10，源码为可编辑安装。管理工具和独立 Python 位于 `D:\document\job\.tools`。修改 Python 源码后重启对应 Agent 入口即可载入改动，新增依赖时需要重新同步环境。

网页、CLI 和个人微信自动通过标准输入输出启动 Windows-MCP，工具以 `windows_` 前缀注册，例如 `windows_Process`、`windows_PowerShell`、`windows_Snapshot`。好友入口只注册原来的公共工具。网页、CLI 和个人微信分别在各自后端进程内复用连接。聊天请求结束或取消后保留 MCP 服务。当前网页/桌面聊天不再注册 Bash，CLI 与微信原入口的虚拟 Bash 保留；工作模式使用落盘文件和 Windows-MCP。连接时关闭上游匿名遥测，工具实现在官方源码中，应用只做协议连接、命名和生命周期管理。

网页第一次请求创建 MCP 连接并发现工具，后续请求复用连接和工具列表。并发首次请求共用同一个初始化 Promise。连接状态通过 transport 的关闭事件更新，失效后下一次请求重新连接，初始化失败也可在后续请求重试。连接缓存放在进程的 globalThis 上以支持 Next.js 开发热更新，退出后端时关闭连接。界面中“初始化”计量完整连接过程，“复用连接”计量取得缓存连接或等待已有初始化的时间。旧消息保留原计时，重启后端后的首次请求重新初始化。

接入 Vercel 组件时保留官方源码和能力。发现兼容问题或功能短板后，先确认需要修改的范围。项目自己的接线和适配置于独立文件。

```text
vercel-ai-sdk-cli/
├── app/                              Next.js 网页和本机 API
│   ├── api/
│   │   ├── chat/
│   │   │   └── route.ts              [AI 编写] 官方消息流，逐步保存对话和工具/模型事件
│   │   ├── facts/
│   │   │   └── route.ts              [AI 编写] 本机同源只读 API，返回事实版本、状态和变更事件
│   │   ├── tasks/
│   │   │   ├── route.ts              [AI 编写] 任务列表/创建/确认/暂停/继续/修复重试，同源校验并启动本地恢复
│   │   │   └── report/
│   │   │       └── route.ts          [AI 编写] 导出任务、全部事件与计划版本；界面只展示近期 300 条事件
│   │   ├── history/
│   │   │   ├── route.ts              [AI 编写] SQLite 历史读取、版本校验和元数据保存，限定本机同源
│   │   │   └── export/
│   │   │       └── route.ts          [AI 编写] 从数据库导出整段会话及执行事件 JSONL，可内嵌附件
│   │   ├── runs/
│   │   │   └── [id]/
│   │   │       └── route.ts          [AI 编写] 按运行 ID 导出本轮事件 JSONL
│   │   └── attachments/
│   │       ├── route.ts              [AI 编写] 接收附件、校验大小、保存原文件和元数据
│   │       └── [id]/
│   │           └── route.ts          [AI 编写] 按哈希读取、校验并预览/下载附件
│   ├── chat-message.tsx              [AI 编写] 官方 Message 外接执行详情、工具输入输出、图片预览和运行导出
│   ├── fact-memory-panel.tsx         [AI 编写] 用官方 Radix Dialog 装配事实档案弹窗、分组/搜索/筛选和版本时间线，保留来源与事件
│   ├── task-center.tsx               [AI 编写] 复用官方 Message 的工作对话时间线，展示模型/工具/验收，底部进度与技术详情
│   ├── work-session.ts               [AI 编写] 同会话多任务读取、消息路由、澄清记录、当前进度、控制操作与轮询
│   ├── chat-models.ts                [AI 编写] 提供网页模型和强度选项，分别配置官方线路和中转站的代理
│   ├── chat-workspace.tsx            [AI 编写] 官方 useChat、模型切换、SQLite API 同步、上传附件及旧浏览器记录迁移
│   ├── globals.css                   [AI 编写] 页面样式与 Streamdown 插件的 Tailwind 扫描配置
│   ├── layout.tsx                    [AI 编写] 页面外层、页面标题和 KaTeX 样式导入
│   └── page.tsx                      [AI 编写] 网页入口，读取本机模型配置并加载聊天界面
├── components/                       从官方注册表取得的 UI 组件
│   ├── ai-elements/
│   │   ├── LICENSE                   [Vercel 官方] AI Elements 的 Apache-2.0 许可证
│   │   ├── message.tsx               [Vercel 官方] 渲染聊天消息、Markdown 和公式。
│   │   └── shimmer.tsx               [Vercel 官方] 等待与生成进度动画。AI 只添加了来源注释
│   └── ui/
│       ├── LICENSE                   [shadcn/ui 官方] UI 组件的许可证
│       ├── button-group.tsx          [shadcn/ui 官方] 为消息组件提供按钮组
│       ├── button.tsx                [shadcn/ui 官方] 为消息组件提供按钮
│       ├── separator.tsx             [shadcn/ui 官方] 为按钮组提供分隔线
│       └── tooltip.tsx               [shadcn/ui 官方] 为消息操作提供提示
├── lib/                              应用内的辅助代码
│   ├── normalize-math.ts             [AI 编写] 显示时适配 GPT 的 LaTeX 分隔符，保留消息原文
│   ├── attachment-previews.ts        [AI 编写] 识别文件引用与图片载荷，生成 UI 预览和可读的工具 JSON
│   └── utils.ts                      [AI 编写] 合并样式类名，供官方 UI 组件使用
├── src/                              共享 Agent、终端与微信入口
│   ├── agent/
│   │   ├── bash-worker.mjs           [AI 编写] 独立 worker 中运行官方 just-bash，处理命令和虚拟文件操作
│   │   ├── bash-worker-workspace.ts  [AI 编写] 用消息连接网页与 worker，复用官方工具定义，管理超时和退出
│   │   ├── bash-workspace.ts         [AI 编写] 初始化官方 bash-tool 的 just-bash 工作区及示例文件
│   │   ├── local-agent.ts            [AI 编写] 装配官方 ToolLoopAgent，微信好友入口使用公共工具
│   │   ├── fact-tools.ts             [AI 编写] 用官方 tool 注册 recallFacts/rememberFact，绑定当前用户原文与事实写入规则
│   │   ├── readonly-tools.ts         [AI 编写] 聊天工具白名单，只注册快照/网页读取并禁止快照落盘参数
│   │   ├── model-routing.ts          [AI 编写] 用官方适配器连接 OpenAI、中转站和 AI Gateway，配置推理强度
│   │   ├── model-transport.ts        [AI 编写] 为模型请求提供直连或指定代理的网络连接
│   │   ├── read-text-file.ts         [AI 编写] 注册受项目路径和文件大小限制的文本读取工具
│   │   ├── run-guard.ts              [AI 编写] 工具结果分类、重复/交替检测、桌面观测停滞计数及执行入口超时拦截
│   │   ├── windows-mcp.ts            [AI 编写] 通过官方 MCP 客户端加载同级源码服务的工具，统一加 windows_ 前缀
│   │   ├── windows-mcp-service.ts    [AI 编写] 网页进程级连接缓存、并发初始化去重及失效后的重新连接
│   │   └── web-search.ts             [AI 编写] 用官方 Tavily Search API 搜索公开网页，返回标题、链接和片段
│   ├── cli/
│   │   └── chat.ts                   [AI 编写] npm run chat 入口，支持终端对话、模型切换、推理强度和流式输出
│   ├── storage/
│   │   ├── chat-store.ts             [AI 编写] SQLite 事务、历史迁移、消息与事件、并发冲突和 JSONL 导出
│   │   ├── schema.ts                 [AI 编写] 会话、消息、运行、调用、事件、附件及关联表和索引
│   │   ├── attachments.ts            [AI 编写] 二进制归档、SHA-256 去重与校验、模型请求前还原附件和已知密钥字段遮盖
│   │   ├── record-ui-stream.ts       [AI 编写] 结构化流事件落盘与约 500 毫秒一次的消息快照
│   │   ├── embedding-worker.mjs      [AI 编写] 独立 Worker 加载官方 Transformers.js 与 BAAI 中文模型，在本机 CPU 生成向量
│   │   ├── embedding.ts              [AI 编写] 复用 Embedding Worker、关联并发请求并标识固定模型版本
│   │   ├── memory-index.ts           [AI 编写] 消息/工具文本分段、增量向量化、vec0 查询、来源元数据和跨进程索引互斥
│   │   ├── fact-memory.ts            [AI 编写] SQLite 事实版本/证据/事件、事务与版本冲突、失效及受管理原文/回声关联
│   │   ├── keyword-search.ts         [AI 编写] ICU 中文分词、停用词、软件别名、完整技术标识编码与安全 FTS 查询
│   │   ├── export-response.ts        [AI 编写] 一致性快照转为可下载 JSONL 响应
│   │   └── local-request.ts          [AI 编写] 限定历史、导出和附件 API 的本机同源请求
│   ├── sandbox/
│   │   ├── docker.ts                  [AI 编写] 调用 Docker 开源引擎的隔离后端、作用域锁、资源策略、文件传输与取消清理
│   │   ├── terminal-tools.ts          [AI 编写] 六种终端会话工具、参数边界、调用ID去重，复用当前沙箱作用域
│   │   ├── terminal-broker.py         [AI 编写] 容器内进程服务，保持stdin/输出管道、Unix socket、期限和进程组终止；Python标准库
│   │   ├── tools.ts                   [AI 编写] 复用官方 bash-tool 的三种工具，追加显式主机文件导入/导出；未改官方包
│   │   ├── manage.ts                  [AI 编写] sandbox:setup/status/stop，只管理当前项目容器
│   │   ├── README.md                  [AI 编写] 运行边界、使用步骤、两个终端实验的提示词与验收目标
│   │   └── image/
│   │       ├── Dockerfile             [AI 编写] 官方 Python 与 Node 基础镜像，镜像内固定实验程序
│   │       ├── .dockerignore          [AI 编写] 只允许镜像配置和两份实验脚本进入构建上下文
│   │       ├── long_task.py           [AI 编写] 固定进度/结果实验，默认120秒，输出 runId 与 PID
│   │       └── interactive_task.py    [AI 编写] 随机挑战、后续 stdin 输入与成功结果实验
│   ├── tasks/
│   │   ├── work-types.ts             [AI 编写] Zod 计划/验收 schema、状态、依赖、执行尝试与需求版本
│   │   ├── plan-policy.ts            [AI 编写] 内部计划自动放行，用户明确要求时首次确认，保留手动策略用于测试
│   │   ├── work-store.ts             [AI 编写] SQLite 任务/计划/事件、模型上下文、消息收件箱、操作意图与幂等提交
│   │   ├── work-intent.ts            [AI 编写] 明确新任务/继续指令规则、模型归属 schema、任务 ID 校验与桌面交接门禁
│   │   ├── work-router.ts            [AI 编写] 复用代理/供应商调用 LLM 判断新旧目标、持久化路由/澄清、去重与消息投递恢复
│   │   ├── work-tools.ts             [AI 编写] 复用 Windows-MCP、持久化文件读写/下载及文件/窗口/网页验收
│   │   ├── browser-address.ts        [AI 编写] 只读 UI Automation 地址栏查询，核对真实前台页面
│   │   ├── configured-model.ts       [AI 编写] 官方序列化协议适配，仅持久化模型选择 ID
│   │   ├── work-model-steps.ts       [AI 编写] Node 步骤内重建供应商连接、密钥和代理
│   │   ├── work-steps.ts             [AI 编写] 官方 use step：模型初始化、门禁、执行/观察、验收、恢复与输出转换
│   │   └── workflow-runtime.ts       [AI 编写] 官方本地 World 初始化、同入口单进程约束、启动去重、控制投递与恢复
│   └── weixin/
│       ├── channel.ts                [AI 编写] 用 Vercel Chat SDK 和社区微信适配器接收绑定账号的私聊并回复
│       ├── credentials.ts            [AI 编写] 按别名隔离凭据，验证扫码账号并阻止账号重复绑定
│       ├── history.ts                [AI 编写] 读写微信对话 JSON，校验绑定账号
│       ├── login.ts                  [AI 编写] 为个人账号或指定好友生成临时二维码并保存凭据
│       ├── run.ts                    [AI 编写] 启动指定微信账号的监听，载入独立对话历史
│       └── transport.ts              [AI 编写] 限定 iLink 请求目标，独立于模型线路配置网络
├── workflows/
│   └── desktop-work.ts               [AI 编写] 官方 WorkflowAgent + use workflow/createHook，动态规划和持久化工具循环
├── desktop/                          Electron 桌面连接与构建代码，均为应用自有代码
│   ├── main.cjs                      [AI 编写] 窗口、托盘、后台启停、单实例和本地自检
│   ├── start.mjs                     [AI 编写] npm run desktop 启动入口
│   ├── pack.mjs                      [AI 编写] 构建独立 Next.js 后台并调用官方打包工具
│   ├── install-runtime.mjs           [AI 编写] 使用现有代理下载官方 Electron 并校验 SHA-256
│   ├── builder.json                  [项目配置] electron-builder 的 Windows 构建配置
│   ├── package.json                  [项目配置] 最小桌面壳清单，避免复制 Agent 的全部 npm 依赖
│   ├── workspace.local.json          [打包生成] 本机项目与 Node 路径，无密钥，Git 忽略
│   └── README.md                     [项目文档] 启动、更新、数据和第一版边界
├── tests/
│   ├── storage.test.mjs              [AI 编写] SQLite 迁移、事务、跨进程写入、附件还原、完整导出和损坏保护
│   ├── memory.test.mjs               [AI 编写] 真实中文模型与隔离 vec0 的排序、工具失败、网页排除及更新测试
│   ├── fact-memory.test.mjs          [AI 编写] 事实变化/纠错/撤回/失效、范围/空间隔离、并发版本、十次重复与旧回声检索测试
│   ├── fact-panel-ui.mjs            [AI 编写] 准备隔离事实数据和真实 Next 生产服务，启动隐藏 Electron 验证弹窗
│   ├── fact-panel-ui.cjs            [AI 编写] 验证分组、版本/状态、搜索/筛选、Esc/焦点及桌面/窄屏截图，不调用模型
│   ├── work.test.mjs                  [AI 编写] 计划版本/依赖、批准与允许工具、前提、未知结果防重放和最终复核
│   ├── work-intent.test.mjs           [AI 编写] 明确指令优先、跨会话目标拒绝、歧义澄清与执行边界交接验证
│   ├── sandbox.test.mjs               [AI 编写] 路径、惰性注册、真实 Docker 约束、传输/导出/哈希、EOF 与超时清理
│   ├── terminal.test.mjs              [AI 编写] 固定120秒任务、挑战输入、跨Node进程重连、去重、EOF、期限/取消、输出上限及失效ID
│   ├── workflow.integration.mjs      [AI 编写] 官方 WorkflowAgent + 本机模型，验证动态计划、版本审批、暂停、换端口重启及突然退出
│   ├── workflow-ui.cjs               [AI 编写] 隐藏 Electron 验证工作模式、输入区创建任务、批准、暂停/刷新/继续和窄屏
│   ├── run-guard.test.mjs             [AI 编写] 防循环、取消、接管、批次拦截和原生 SDK 集成测试
│   ├── chat-persistence-smoke.mjs     [AI 编写] 模拟模型加真实工具验证路由、共享数据库、附件、导出及暂停原因
│   └── desktop-storage-smoke.cjs      [AI 编写] 两个真实 Electron 浏览器上下文验证跨端消息同步、顺序和图片恢复
├── data/                             [本机生成] 业务数据与运行日志，Git 忽略
│   ├── rollouts.sqlite               [应用生成] 网页/桌面的会话、消息、运行、调用、事件及文件元数据的权威来源
│   ├── rollouts.sqlite-wal           [SQLite 运行时生成] 尚未合并回主文件的事务数据，运行中不可单独删除
│   ├── rollouts.sqlite-shm           [SQLite 运行时生成] 多连接协调使用的共享索引文件
│   ├── attachments/                  [应用生成] 按哈希分目录的截图、上传附件原文件，不进浏览器 localStorage
│   ├── models/                       [下载缓存] BAAI 模型的 ONNX 权重、分词器与配置；固定版本，不进 Git
│   ├── workspaces/                   [应用生成] 动态任务的持久化文件目录；下载和写文本工具仅在本任务目录操作
│   ├── task-workspaces/              [旧版遗留] 原固定文件整理测试产物；保留文件与数据库历史，不由新版继续执行
│   ├── @ai-sdk/workflow/             [Vercel 官方包] WorkflowAgent 与持久化模型/工具循环；未改源码
│   ├── workflow/                     [官方运行时生成] web/desktop 各自的 world.db、队列鉴权文件和构建用临时数据
│   ├── backups/
│   │   └── legacy/                   [迁移生成] 迁移前的 JSON/JSONL 原件副本，文件名含内容哈希
│   ├── chats.json                    [旧版遗留] 已迁移，保留原件，不再作为新版读写来源
│   ├── runs/                         [旧版遗留] 已迁移的旧 JSONL，不再持续追加；新版按需导出
│   ├── desktop.log                   [应用生成] 桌面后台输出
│   ├── electron-cache/               [下载缓存] 已校验的官方 Electron ZIP
│   ├── persistence-smoke-result.json [测试生成] 模拟模型/真实工具的测试摘要
│   ├── sqlite-ui-smoke.png            [测试生成] 隔离数据的双端同步界面截图
│   └── sqlite-ui-ready.json           [测试生成] 可选 Electron 自检的临时连接信息，无密钥
├── dist-desktop/                     [构建生成] release/win-unpacked 中的 exe、DLL 和 resources
├── .weixin/                           [本机生成] 微信本地数据，已加入 Git 忽略规则
│   ├── credentials.json              [扫码生成] 个人微信绑定凭据
│   ├── history.json                  [收到普通消息并生成回复后创建] 个人微信对话原文
│   └── accounts/
│       └── account-friend-1/          [示例] 一位好友的本地目录
│           ├── credentials.json      [扫码生成] 好友微信绑定凭据
│           └── history.json          [收到普通消息并生成回复后创建] 好友微信对话原文
├── .env                              [本机配置] API 地址、密钥和代理，密钥由用户填写
├── .gitignore                        [项目配置] 定义密钥、依赖和生成文件的 Git 忽略规则
├── next-env.d.ts                     [Next.js 生成] 网页的框架类型声明
├── next.config.ts                    [AI 编写] 用官方 withWorkflow 包装现有 Next 配置，固定本地 World 及构建/运行存储位置
├── package-lock.json                 [npm 生成] 记录安装的依赖版本
├── package.json                      [项目配置] 声明网页、CLI 与微信入口的依赖和启动命令
├── postcss.config.mjs                [AI 编写] 配置 Tailwind CSS 的 PostCSS 插件
├── tsconfig.json                     [AI 编写] CLI 的 TypeScript 检查配置
├── tsconfig.ui.json                  [AI 编写] 网页的 TypeScript 检查配置及官方组件的导入别名
├── 学习agent日志.md                  [项目文档] 记录学习节点、项目结构与源码来源
├── .git/                             [Git 生成] 版本库内部数据
├── .next/                            [Next.js 生成] 网页编译产物、缓存与生成类型
├── .next-desktop/                    [Next.js 生成] 桌面端独立构建与缓存
└── node_modules/                     [npm 安装] 官方依赖，未改源码
    ├── ai/                          [Vercel 官方] ToolLoopAgent、工具与聊天流协议
    ├── @ai-sdk/workflow/             [Vercel 官方] WorkflowAgent、可持久化模型与工具循环
    ├── workflow/                    [Vercel 官方] Workflow 编译、Hook、重放与 Local World
    ├── @ai-sdk/mcp/                  [Vercel 官方] MCP 连接、工具定义和模型输出转换
    └── …                            其余已安装的 React/UI/模型适配器/检索依赖
```



# bug 与经验

整理日期为 2026-11-23。本章把学习中的追问整理为概念、项目实例和故障复盘。阅读顺序从模型与工具的基础关系，逐步进入执行环境、上下文、并发和工程问题。

涉及项目状态时，以当前源码和已有测试记录为准。产品功能查阅官方资料，实测数字标注测试条件。面试表述应明确自己理解和实现的部分，以及复用的开源能力。

## 1. 从“问模型”到“让 Agent 做事”

### LLM、Agent 和 infra 分别做什么

LLM 是语言模型，接收输入后生成文字或结构化输出。它可以理解需求、提出步骤、生成代码，也可能直接回答问题。它能使用哪些外部资源，由应用提供的工具和服务决定。

Agent 应用把模型、工具执行、循环控制、上下文和交互入口组织起来。本项目中，模型服务位于远程，工具和大部分应用逻辑运行在本机。

例子是问“第 100 个素数是多少”。模型可以直接回答 541。若用户要求验证，模型提出工具调用，本机运行计算，再把结果传给模型。实际执行记录才能证明执行过算法。

Infra 是基础设施的总称。在模型研发场景中，可以包括训练集群、推理服务、计算和存储优化。在 Agent 应用中，也包括任务队列、执行环境、数据库、监控、身份授权等。模型架构、后训练、推理加速分别涉及算法和系统能力，具体岗位边界要看实际职责。

### 大模型与强 Agent 框架哪个更重要

能力由整条链路共同决定。模型影响理解、规划、生成参数和解释结果，应用影响工具是否齐全、状态是否准确、失败能否恢复。

例如，能力很强的模型遇到一个只注册 getLocalTime 的客户端，也只能查询时间。较小模型如果能读取结构化窗口信息并调用固定查询工具，可能更稳定地完成简单任务。复杂任务仍可能受到模型理解和规划能力限制。

比较时固定任务、工具、运行环境和成功标准，分别测试模型与应用配置。一次成功演示不足以说明某个基础 Agent 公认最好。

### 模型训练与应用改进的关系

预训练学习大规模数据中的规律，后训练用于改善指令遵循、推理和交互行为。蒸馏可以用更强模型生成数据辅助训练其他模型。不同厂商可能组合使用这些方法，具体模型是否从头训练、继承哪些权重，需要官方披露才能判断。

用户反复修改结果可以形成偏好或评测样本，是否用于训练取决于产品条款和用户设置。仅凭一个模型的审美或“taste”无法反推出其训练数据来源。对当前个人项目，更容易验证的改进是收集失败任务、修复工具调用和上下文问题，再重复评测。

## 2. SDK、源码、框架和现有项目的来源

### npm 安装和克隆仓库有什么区别

SDK 是提供给开发者的一套接口、库和工具。它可以以不同形式发布。当前 npm 包中主要是 JavaScript、TypeScript 类型声明和运行所需资源。

Java 中可以从 Maven 下载库 JAR，程序导入其中的类。当前项目则从 npm 下载库包，由 Node.js 加载 JavaScript，TypeScript 利用 .d.ts 文件检查类型。是否能独立执行，取决于包是否提供 CLI 或其他入口。

源码仓库通常还包含测试、构建配置和开发文档。Windows-MCP 采用克隆源码和可编辑安装，适合修改 Python 实现后重启验证。常规使用也可以选择发布包，安装形式应服务于实际维护需求。

### 哪些来自官方，哪些是应用接线

- AI SDK 及模型适配器通过 npm 安装，AI SDK 的源码仓库是 vercel/ai。
- ToolLoopAgent 提供模型和工具循环，应用在 local-agent.ts 中配置提示词、停止条件和工具。
- CLI、模型路由、网页布局、微信接线和 MCP 连接管理由本项目编写。
- AI Elements 的消息组件从官方组件注册表取得，公式兼容逻辑放在应用的 normalize-math.ts 中。
- Windows-MCP 的 Windows 操作实现来自 CursorTouch 的独立源码仓库。
- Vercel 的 vercel 和 vercel-labs 是不同 GitHub 组织入口，产品和实验项目需要分别核对仓库、包名及许可证。

项目里最初只有少数入口文件，是应用先使用发布库组装功能的结果。若要研究主循环等实现，可以阅读 node_modules 中附带的源码或对应仓库。说明“100% 使用官方组件”时，还要交代应用自己的接线和定制代码。

### Pi、Learn Claude Code 和当前项目各自的学习价值

Pi 可以作为参考 Agent，研究工具、会话和扩展机制。Learn Claude Code 适合从教学代码理解循环、分发、权限、技能、上下文等主题。本项目则用 AI SDK 逐步组装功能，便于定位增加一个模块后解决了什么问题。

比较这些项目时，应关注任务成功率、工具接口、故障处理和维护成本，并使用原始仓库核对来源。当前项目经历应围绕已经实现和验证的能力展开。

## 3. 工具调用和 Agent 循环

### 工具究竟是怎样增加的

一个常见工具由三部分组成。

1. 名称和描述，告诉模型什么时候可以使用它。
2. 输入 Schema，用来说明和校验参数结构。
3. execute 函数或外部执行器，真正执行操作并返回结果。

getLocalTime 查询时间，readTextFile 读取限定范围的项目文件，webSearch 请求 Tavily 搜索。仅在提示词中写“可以使用 Bash”，不会自动建立命令执行能力。parse-tool-call 一类 SDK 文件负责解析和校验调用，操作能力由实际注册的工具实现提供。

### 正常调用经过哪些步骤

```text
用户提出任务
  → 应用把消息和可用工具说明发给模型
  → 模型生成工具名称、调用 ID 和参数
  → SDK 校验参数并调用执行器
  → 执行器返回结果
  → 应用把结果交给模型
  → 模型继续调用工具或给出回复
```

最初 stopWhen 使用 stepCountIs(8)，目前源码是 stepCountIs(40)。它约束单轮 Agent 的模型调用步骤，具体是否继续由 SDK 的停止条件和工具结果决定。一轮中可能提出多个工具调用，所以“8 步”不能简单理解为“最多执行 8 个工具”。本次桌面接入未修改循环上限。

提高步数上限可以让任务继续探索，但也会增加时间和费用。任务卡住时还应检查工具结果、依赖关系和重复行为。

### 三个 Bash 工具为什么能做很多事

createBashTool 默认提供 bash、readFile、writeFile。一个 bash 调用可以组合多个命令，例如 grep、sort、uniq 和管道。包还提供实验性的技能加载能力，可以给模型补充操作说明和相关文件。

需要区分模型看到的工具数量与执行器内部可用的命令数量。能否运行 Python、安装软件或执行任意程序，取决于执行器实际提供的程序、权限和网络条件。

Skill 通常描述完成一类任务的规则、步骤和资源。它可以指导模型使用已有工具，但执行接口、依赖和访问权限仍需由应用提供。

## 4. 流式输出、推理过程和界面显示

### generate 和 stream 的差别

generate 适合等待本轮结果后统一处理。stream 可以让应用逐步收到文字、推理文本、工具事件和完成事件，从而提前显示进度。流式传输改善用户等待体验，整体任务耗时还要看模型和工具。

网页使用 useChat 管理消息和请求状态，用 AI Elements 展示消息，用应用代码展示工具步骤和耗时。Next.js 在本机提供网页与 /api/chat，CLI 和微信则是独立入口。

### 模型推理与 Agent 执行过程怎样区别

- 模型推理摘要或推理文本来自供应商响应，能返回哪些内容受模型、接口和权限影响。
- Agent 执行过程来自实际的模型调用、工具调用、工具结果、重试和耗时。
- 应用写出的“正在处理”是状态反馈，需要与真实事件对应。

界面里出现一段“我计划用算法计算”的文字，只能说明模型生成了这段描述。工具调用结果才是算法实际执行的证据。模型的完整内部推理未必向 API 用户开放。

当前网页允许显示供应商返回的推理内容，官方线路在支持时请求推理摘要。推理强度通过适配器参数传递，是否接受及如何解释由模型服务决定。配置中的选项不能用来推断所有模型都支持同样的强度。

### 同一轮界面记录应能回答什么

一次请求用了哪个模型，执行了哪些工具，是否完成，哪里失败，以及哪些结果已经验证。当前已有流式消息、工具状态、推理展示和耗时，完整的任务审计和跨重启执行记录仍可继续完善。

## 5. 客户端、服务端与不同执行环境

### 本机 Agent 与远程模型怎样分工

```text
网页、CLI、个人微信
        ↓
本机 Node.js 应用
  管理消息、模型连接、工具和执行循环
        ├── 远程 LLM API，生成回复与工具调用
        ├── just-bash worker，处理虚拟文件和命令
        └── Windows-MCP Python 服务，访问真实 Windows
```

“客户端”和“服务端”是相对某条连接而言的。对浏览器，本机 Next.js 是服务端。对远程模型 API，本机应用又是客户端。服务端模型说自己运行在 Linux，只能反映其自述或远端环境，实际本机工具仍可运行在 Windows。

### /workspace 是什么，在哪台电脑上

当前 just-bash 在本机 Node.js 内存中维护虚拟文件系统，/workspace 是指定的工作目录。写入 /workspace/result.txt 会保存该虚拟路径的内容，后续工具可以读取它。计算消耗本机 CPU 和内存，产物需要明确导出才能落到 Windows 硬盘。

此前助手说“计算没有在你的 Windows 电脑上运行”不准确。正确解释是计算发生在本机，命令由 just-bash 解释，执行能力受它提供的运行时约束。

| 入口 | 当前虚拟 Bash 工作区的生命周期 |
| --- | --- |
| 网页 | 每条请求创建，正常结束、取消或出错后关闭 worker |
| CLI | 当前会话内复用，/use 创建新模型会话时重新创建 |
| 个人微信 | 当前监听进程内复用 |
| 好友微信 | 只开放公共工具，当前未接入虚拟 Bash |

网页已经复用 Windows-MCP，虚拟 Bash 工作区仍按请求创建。两种资源有各自的生命周期。

### 本机已装 Python，为什么虚拟 Bash 不能直接调用

Bash 负责解析命令和组织程序执行。具体能找到哪些程序，由执行环境提供。当前 just-bash 实现自己的命令集合，没有自动映射 Windows 中所有可执行程序。

just-bash 提供可选的 Python 和 JavaScript 执行能力，目前项目没有启用这些可选运行时。只把代码写进 prime.py，会得到一个文本文件。运行它还需要 Python 解释器。若要使用本机现有 Python，当前可以调用 windows_PowerShell。已有测试通过它执行本机 Python，得到第 100 个素数 541。 [just-bash 运行能力](https://github.com/vercel-labs/just-bash/blob/main/packages/just-bash/README.md)

### .venv 和 .tools 又是什么

.venv 是 Windows-MCP 的 Python 项目环境，隔离项目依赖，类似熟悉的 Anaconda 环境用途。它主要管理 Python 环境。Conda 的包管理范围还可以覆盖其他程序和原生库，具体能力取决于安装的包。

```text
D:/document/job/
├── .tools/
│   ├── uv/          管理 Python、项目环境和依赖的程序
│   ├── python/      为项目安装的基础 Python
│   └── uv-cache/    包下载、解压和构建缓存
└── Windows-MCP/
    ├── src/         可编辑的 Python 源码
    ├── pyproject.toml
    ├── uv.lock      锁定的依赖
    └── .venv/       项目的 Python 环境
```

.venv/pyvenv.cfg 的基础解释器路径指向 .tools/python。服务使用 .venv/Scripts/python.exe 启动，依赖从这个项目环境加载。文件保存在硬盘，程序退出后继续存在。环境隔离管理依赖版本，Windows-MCP 运行后仍拥有对应 Windows 用户可用的系统权限。

.tools 是项目约定的目录。uv 负责管理软件包和解释器，模型可调用的工具则由 MCP 服务公布和应用注册。把程序放进 .tools 后还需要对应接线。

查看本项目的 Python 和依赖可以使用下面的只读命令。

```powershell
& 'D:/document/job/Windows-MCP/.venv/Scripts/python.exe' --version
& 'D:/document/job/.tools/uv/bin/uv.exe' pip list --python 'D:/document/job/Windows-MCP/.venv/Scripts/python.exe'
```

缓存应使用 uv 的缓存管理命令维护。修改源码后重启服务加载，修改依赖后按锁定文件同步环境。 [uv 环境说明](https://docs.astral.sh/uv/pip/environments/) · [缓存管理](https://docs.astral.sh/uv/concepts/cache/)

### OpenAI 是否也提供代码工作区

Responses 是请求接口，可以承载文本、工具和会话续接等交互。显式在请求 tools 中声明 Code Interpreter，并使用支持的模型后，可以让 OpenAI 托管的执行环境运行 Python、处理文件和生成产物。

“显式启用”指应用在 API 请求中提供配置。API Key 负责身份认证，工具使用还取决于模型、项目权限、服务能力和实际请求。当前应用注册的是本机函数工具，尚未接入 OpenAI 托管的 Code Interpreter。

以素数为例，本机工具路线由远程模型生成参数，本机运行代码，再返回结果。Code Interpreter 路线由模型请求托管工具，代码在 OpenAI 的执行环境中运行。对话续接、容器复用和文件保存分别有各自的状态。托管容器是临时资源，所需产物应在有效期内取回。具体生命周期和价格以接入时文档为准。 [Code Interpreter](https://developers.openai.com/api/docs/guides/tools-code-interpreter)

## 6. 桌面“看见”什么，以及如何复用开源工具

### Snapshot、OCR 和视觉模型分别做什么

Windows-MCP 的 Snapshot 主要通过 UI Automation 提取结构。例如一个“保存”按钮可能暴露名称、控件类型、位置和可操作状态，自动化程序可以直接读取这些属性。

OCR 从图片像素识别文字，适合扫描件等缺少结构化文本的材料。视觉模型还可以结合画面理解布局和内容。截屏工具负责获得图片，图片的解释由后续算法或支持图像输入的模型完成。

use_ui_tree 控制结构提取，use_vision 控制是否附带截图，use_dom 使用服务提供的浏览器页面提取路径。当前没有额外接入收费 OCR API。把截图交给远程视觉模型时，需要模型支持图片并按其规则计费。

复杂自绘界面、图片文字和游戏画面可能暴露较少的可访问性信息，需要用实际应用验证。模型支持看图也不代表它能自动访问屏幕，仍需截图工具把图像交给它。

### MCP 怎样把 Python 工具接进 TypeScript

MCP 定义客户端与工具服务之间的通信方式。当前由 Windows 上的 Python 服务公布工具名称、描述和 Schema，Vercel 官方 @ai-sdk/mcp 客户端发现工具并转换成 AI SDK 工具。

```text
ToolLoopAgent
    → @ai-sdk/mcp
    → 标准输入输出消息
    → Windows-MCP
    → Windows API / PowerShell
```

输入输出通信常称为 stdio，当前适合本机父子进程通信。远程部署还可以使用服务支持的 HTTP 传输，并配置相应授权。MCP 统一工具通信，工具功能本身仍由服务实现。 [AI SDK MCP 文档](https://ai-sdk.dev/docs/ai-sdk-core/mcp-tools)

本项目发现并注册了 21 个 Windows 工具，统一加 windows_ 前缀。前缀帮助区分真实 Windows 工具与虚拟工作区工具。工具实现来自 Windows-MCP，应用负责连接、命名、权限入口和生命周期。

### 工具供应商如何选择

| 项目 | 值得复用的能力 | 当前项目状态 |
| --- | --- | --- |
| Windows-MCP | Windows 界面、PowerShell、进程、文件等 | 源码可编辑安装，21 个工具已接入 |
| Desktop Commander | 文件处理、交互式进程、长任务终端会话 | 已调研 |
| Vercel agent-desktop | 跨平台桌面可访问性操作、MCP 接口 | 已调研 |
| Playwright MCP / agent-browser | 浏览器页面操作和专门的浏览器状态 | 已调研 |
| Microsoft UFO | Windows Agent 架构、界面与 Office COM 组合 | 已调研 |

工具丰富度可以减少重复开发。任务成功率还取决于模型选工具、结果验证、权限和目标软件支持。工具数量、GitHub 热度和一次演示可以帮助筛选候选，最终选择需要用同一组任务实测。 [Windows-MCP](https://github.com/CursorTouch/Windows-MCP) · [agent-desktop](https://github.com/vercel-labs/agent-desktop)

Windows-MCP 当前版本为 0.9.0，项目配置标为 Beta。当前改进重点先放在本项目已观察到的连接开销和兼容问题，之后再用失败任务决定是否修改上游实现。

### 没有 MCP 接口的软件，Agent 还能怎样操作

MCP 是一种工具接入方式。软件没有自己发布 MCP 服务，也可以由第三方工具调用系统的界面自动化、鼠标键盘、命令行、脚本接口或文件格式。

例如制作 PPT，可以生成 .pptx 文件，也可以调用 Office 的自动化接口，或者操作打开的 PowerPoint 窗口。画 draw.io 图也可能通过生成文件或使用插件完成。看到“AI 很快做好了成品”，还需要查看实际调用记录，才能确定走了哪条路径。

选择路径时，优先使用目标软件明确支持、容易校验结果的接口。界面操作能覆盖更多软件，但会受到窗口焦点、弹窗、布局变化和登录状态影响。安装卸载、修改环境变量等操作还可能需要管理员权限，UAC 确认和登录验证需要单独处理。

因此，“能操作电脑”应拆成具体任务验收。例如读取前台窗口标题、整理指定文件夹、在浏览器找到一条视频，各自检查输出和最终状态。拥有鼠标键盘工具，不能直接作为“所有电脑操作都已支持”的证据。


## 7. 对话历史、持久化与 RAG

### 切换模型为什么曾经丢历史

应用通常在每次请求时提供模型需要的历史。早期 CLI 的 /use 明确执行 history.length = 0，因此新模型只看到新会话。模型切换是否清空历史由应用逻辑决定。

当前网页已经支持在同一会话切换模型，并把此前对话文本发给新模型。CLI 的 /use 仍会清空历史并重建虚拟工作区。面试中应分别说明两个入口的现状。

### 应用保存原文和服务端 ID 续接怎样区别

第一种由应用保存消息，按需要拼入请求。例如下面的伪代码表达应用提供完整历史的含义。

```ts
await agent.stream({
  messages: [...history, userMessage],
});
```

第二种利用供应商会话或响应 ID 引用已有交互，例如 previous_response_id。应用仍要保存 ID 并处理有效期、分支、错误和供应商切换。服务负责解析 ID 并恢复可用历史，模型随后基于构造出的上下文生成结果。

这些方法分别处理传输和存储问题。采用服务端续接时，应用仍可能保存本地展示记录。是否重复保存，应结合显示、迁移和恢复需求判断。当前项目主要由应用回传历史原文。

例子是先问“黎曼猜想是什么”，换模型后再问“它为什么和素数有关”。应用若把前文带上，新模型就有续聊所需的信息。只发送后一句而没有关联历史，模型就缺少“它”的明确指代。 [OpenAI 对话状态](https://developers.openai.com/api/docs/guides/conversation-state)

### 目前各入口保存在哪里

| 入口 | 当前保存方式 | 重启后的情况 |
| --- | --- | --- |
| 网页与 Electron 桌面 | 后端 data/rollouts.sqlite，截图/附件原文件在 data/attachments | 重启恢复消息、执行详情与已归档的图片，原工具不会自动重跑 |
| CLI | 进程内消息数组 | 进程结束后需要另行恢复 |
| 个人微信 | .weixin/history.json，加本轮进程内消息 | 重启载入用户与助手的文字原文 |
| 好友微信 | 各账号目录中的 history.json | 按绑定用户校验后载入 |

早期 localStorage 由浏览器管理，物理位置随浏览器、用户配置和系统变化。它没有自动写进项目目录。主机名和端口也属于访问来源的一部分，换用 localhost、127.0.0.1 或其他端口可能看到不同的存储。2026-11-23 已迁到本机 SQLite，localStorage 只在首次打开新版页面时用于补导入旧记录，成功后删除旧键。

微信文件目前保存双方文字。进程内还能保留当轮完整的 SDK 响应消息，重启时则按存下来的文字恢复。工具中间结果、变量和虚拟工作区文件需要各自的保存机制。

### 历史太长时就一定要 RAG 吗

可以逐步选择最近若干轮、生成摘要、保留关键事实，或从历史中检索相关原文。RAG 是“检索增强生成”，先找资料，再把相关内容交给模型回答。它可以结合关键词搜索、向量检索和排序，是否使用向量数据库取决于需求。

例如三个月前约定发票命名规则，今天问“这张发票该怎样命名”。检索可以找回当时规则，连同来源和当前文件信息一起交给模型。摘要适合保留全局背景，按 ID 读取原文适合补充细节。需要给应用接好读取工具，模型才能按 ID 取内容。

useChat 管理聊天状态和请求，数据库或 JSON 负责存储，RAG 负责挑选资料。这些模块可以组合。当前项目已做原文续接和简单持久化，RAG、自动摘要和长期记忆属于后续学习方向。 [AI SDK RAG 示例](https://ai-sdk.dev/cookbook/guides/rag-chatbot)

## 8. token、缓存命中和注意力计算

### token 消耗怎样产生

输入 token 可能包含系统指令、历史消息、工具定义、工具结果和当前问题。输出还可能包含回答、工具参数及供应商计入输出的推理 token。一次 Agent 请求中的多次模型调用，分别计量后再累计。

因此，请求 JSON 的字符数或字节数无法直接等同于 token 数。图片、音频也有各自的计量规则。减少不需要的上下文通常能减少输入开销，但要验证是否损失任务所需信息。

减少工具结果中的冗长输出、搜索返回相关片段和按需加载工具，都可以作为实验。记录费用时还应统计搜索供应商、代码容器等额外服务用量。

### KV 缓存为什么能降低重复前缀的计算

在典型因果 Transformer 中，每个位置会产生注意力需要的 Key、Value 等中间状态。后面的 token 可以关注前面的状态。对相同且仍可复用的前缀，推理服务可以保存并复用部分已有计算。

以一万输入 token、其中八千命中有效缓存为例，可以把它理解为复用八千前缀的相关状态，主要处理后续新增部分，同时仍让新增位置关注前文。缓存的读取、注意力计算和输出生成仍有开销。更准确的细节取决于模型架构和服务实现。

缓存命中要求供应商支持并识别可复用内容。应用采用前缀缓存时通常仍按接口要求发送或引用上下文。缓存保留期限、计费规则和跨请求可用性要查供应商说明。 [OpenAI 前缀缓存](https://developers.openai.com/api/docs/guides/prompt-caching)

### 三种“记住了”分别表示什么

| 说法 | 保存或改变的对象 | 对项目的影响 |
| --- | --- | --- |
| 对话历史 | 消息、结果和会话记录 | 让应用能继续提供先前信息 |
| 推理缓存 | 可复用的计算状态 | 减少部分重复计算和对应成本 |
| 模型训练 | 模型参数 | 改变模型对一类输入的行为 |

一次对话续接和缓存命中，都不能证明模型已经用这段对话更新了权重。previous_response_id 还会让相关历史参与模型输入计量，传输字段减少不等于历史免费。 [对话续接计费说明](https://developers.openai.com/api/docs/guides/conversation-state)

## 9. 模型路由、API 地址、密钥与代理

### 自报模型名称与实际请求信息

模型可能无法读取自己的部署 ID，中转站也可能注入系统提示或转发到其他模型。核对模型时要结合客户端发送的 model 字段、供应商响应中的模型元信息和服务端日志。

项目里配置的 ID 是请求目标，SDK 记录的响应元信息是另一份证据。仅凭助手说“我是某某模型”，无法证明实际运行的底层模型。

### 本地切换和 AI Gateway / BYOK 的关系

当前 model-routing.ts 决定选择哪个适配器、基础地址和模型 ID。网页或 CLI 提供切换入口，应用再按对应配置请求服务。

AI Gateway 是外部模型访问与管理服务。BYOK 表示向该服务提供已有供应商凭证，便于统一管理。自动回退还要有可用的提供商、路由策略和适配支持。例如某个提供商失败后尝试另一个来源，需要实际配置与验证。

同一模型名也可能由不同服务提供，是否兼容要分别确认。涉及工具执行后的重试时，还必须考虑操作是否已发生。

### 基础地址、接口协议和身份认证

API Key 表明调用身份。基础地址决定请求发到哪里，模型名决定希望使用哪个模型。Responses 与 Chat Completions 的路径、消息形状和工具能力有差异，中转站能接受普通聊天也可能尚未实现某项托管工具。

本项目官方线路使用 OpenAI Responses，中转站线路使用兼容适配器。基础地址配置在相应环境变量中，适配器负责拼接接口路径。服务返回 401/403、404、429 或连接超时，需要分别结合权限、路径、模型、额度和网络排查。

网页订阅可用的产品功能、账户获配的 API 额度与某个中转站套餐，需要分别核实实际规则。模型选择列表本身不能证明每个模型和工具都有调用额度。

### 密钥存在哪里，下一次是否还要输入

PowerShell 当前进程的环境变量通常只在本终端及其子进程中生效。关闭终端后，要在新终端重新提供，或使用已经配置好的持久存储方式。.env 是当前项目采用的本地配置文件，应用启动时读取。

Read-Host 的字符串参数是输入提示。如果用它读取密钥，密钥应在提示出现后输入。PowerShell 使用反引号处理续行，直接复制其他 Shell 的反斜杠续行语法可能改变命令含义。

密钥、微信凭据和不必要的个人资料不应进入公开仓库和调试输出。当前 .env 与 .weixin 已在 Git 忽略规则中，项目文件读取工具也限制这些路径。Git 忽略规则与工具执行权限各自解决不同问题。

### 代理为什么可能影响网页和 CLI 的表现

模型 API、Tavily 和微信 iLink 是不同的网络连接。各自可能需要不同代理或直连配置。网络请求在实际执行它的进程中发生，浏览器能够访问某网站不代表 Node.js 或 Python 也有相同线路。

定位时查看实际地址、端口、HTTP 状态、异常堆栈和进程环境。私网地址还取决于本机所处网络。不要从一次连接超时直接推断密钥正确或错误，因为连接建立前可能根本没进入身份校验。

## 10. 微信入口、账号绑定与多用户隔离

### 微信长轮询发生在哪里

手机把消息发送给微信服务。本机 Node.js 监听进程通过 iLink 等待和获取新消息，再把文字交给 Agent。长轮询发生在电脑侧，服务端可以等待一段时间再返回数据，比高频空查询更适合这个消息入口。

当前个人微信需要运行 npm run weixin。网页 npm run ui、CLI npm run chat 和微信监听是独立入口。要持续响应手机，电脑需要开机、联网、未休眠，监听进程也需要存活。

Slack 是团队聊天和协作产品，和微信、飞书一样可以成为消息入口。Chat SDK 为不同渠道统一部分消息处理接口，具体登录、事件接收和回复方式由各渠道适配器实现。把渠道接入 Agent，核心流程就是“接收消息 → 校验身份 → 交给 Agent → 发回结果”，桌面操作仍由电脑上的执行器负责。

### 扫码、凭据和重启的关系

扫码成功后将授权凭据保存在本机。凭据有效时，重启电脑后直接启动对应监听即可。凭据失效、被撤销或丢失后，需要重新登录。不能仅凭手机端仍显示聊天窗口，就断言电脑上的旧凭据继续有效。

个人账号用 npm run weixin:login，好友使用带别名的 npm run weixin:login -- friend-1。二维码有有效期，绑定完成后再运行对应监听。临时二维码由指定的人扫码确认，首次绑定前别名只是本地标签。

### 多账号为什么需要多层校验

当前程序在保存新凭据时检查已有绑定用户，阻止其他微信覆盖已有入口，还检查同一账号是否已经绑定其他入口。收到消息时检查发件人，读取历史时检查 ownerId。各账号使用独立目录和对话文件。

```text
个人账号
  .weixin/credentials.json
  .weixin/history.json

好友 friend-1
  .weixin/accounts/account-friend-1/credentials.json
  .weixin/accounts/account-friend-1/history.json
```

好友只注册公开工具，个人入口可以接入本机操作。若未来开放真实桌面给多位用户，还要处理同一鼠标键盘和窗口的控制权。账号历史隔离本身无法创建多套独立 Windows 桌面。

### “保存记录，下次再读”为什么还不能保证恢复任务

保存聊天原文已经解决“重启后不知道聊过什么”的问题。任务恢复还需要检查外部状态。

例如用户要求“生成报告并发送”。应用在外部发送完成后、写入本地成功记录前崩溃。重启时只看到“准备发送”，若直接重试，可能重复发送。可使用操作 ID、外部回执和去重机制，或先核实结果，再决定继续还是请求用户判断。

文件日志通常记录“应用当时观察到什么”。软件窗口、网络授权和目标文件在中断期间还会变化，恢复时需要重新查询。当前项目已做文字持久化，完整任务检查点、外部操作去重和跨中断恢复仍待完善。

## 11. 并行工具调用、调度与依赖关系

### 一次提出多个调用与同时执行怎样配合

模型可以在一次响应中返回多个工具调用。应用收到后负责调度，逐一返回与调用 ID 对应的结果。Claude 常用 tool_use 块表达，OpenAI 也支持多个函数调用，能力和限制随模型与接口变化。

multi_tool_use.parallel 是部分 Agent 运行环境提供的调度工具名称。它不是当前项目必须注册的统一协议名称。AI SDK 已经有工具并发执行逻辑。

例如北京、上海、广州天气分别需要 2、3、4 秒，逐个执行的工具阶段约需 9 秒，同时请求约需 4 秒加调度开销。模型生成时间和其他处理时间需要另外统计。 [Claude 并行工具调用](https://platform.claude.com/docs/en/agents-and-tools/tool-use/parallel-tool-use) · [OpenAI 函数调用](https://developers.openai.com/api/docs/guides/function-calling)

### 课程图到底讲了什么

图中模型一次返回读 A、查文件、bash ls、写 B、读 C。教学版用循环逐个执行。图中对 Claude Code 的解释是按 isConcurrencySafe(input) 判断，将连续安全调用合成一批，保持批次之间的顺序。

```text
第一批    读 A、查文件、bash ls    并发执行
第二批    写 B                   单独执行
第三批    读 C                   在第二批完成后执行
```

它说明执行器如何判断和调度。仅凭“工具名是 Bash”不足以决定是否并发，因为 bash ls 与修改文件的命令影响不同。该图对具体产品的描述还应与所研究版本的实际实现区分。 [课程原图](https://learn.shareai.run/course-assets/s02_tool_use/concurrency-comparison.svg)

### 当前项目具备哪些能力，还缺哪些

AI SDK 支持并发并可通过 toolCallConcurrency 限制数量。当前项目未实现按每次输入自动判定安全性并分批的通用调度器。虚拟 Bash worker 内部排队执行，Windows-MCP 部分界面操作也在专用线程上串行运行。

需要分别观察模型提出多个调用、客户端同时发出调用，以及服务端实际执行方式。读取两个独立文件通常可以并发，但写文件后读回、截图后按坐标点击、切换窗口后输入文字都存在依赖。即使都是读取，共享资源变化和调用方的速率限制也可能影响并发策略。

## 12. 后续模块应该怎样接，项目创新在哪里

### 把瓶颈映射到组件

| 遇到的问题 | 相关模块 | 当前学习位置 |
| --- | --- | --- |
| 接口、流式交互和工具循环 | AI SDK | 已接入 |
| 聊天状态与消息展示 | useChat、AI Elements | 已接入 |
| 外部聊天渠道 | Chat SDK 和渠道适配器 | 微信已接入 |
| 多个供应商的集中访问与路由 | AI Gateway、BYOK | 配置入口已有，托管线路待实际配置验证 |
| Agent 工具、技能、渠道等组织逐渐复杂 | eve | 已理解定位，后续可对照体验 |
| 用户给网盘、日历等服务授权 | Connect | 已调研 |
| 生成代码需要完整隔离执行环境 | Sandbox | 虚拟 Bash 已体验，完整云端沙箱待接 |
| 云端执行环境需要持续保留文件 | Drives 或其他持久存储 | 已调研 |
| 任务要跨重启、定时等待或人工批准 | Workflow | 后续需要实际任务驱动接入 |
| 历史或文档太多，需按问题选择原文 | 摘要、RAG、记忆管理 | 待实验 |

eve 是上层 Agent 框架，AI SDK 提供模型与工具基础能力，各云服务还能有独立接入方式。开源 SDK 的许可证、云服务账户和资源计费需要分别确认。安装一个 npm 客户端不会自动提供云端资源。 [Vercel Agent 产品定位](https://vercel.com/agents)

### 小模块学习路线怎样形成面试材料

每次选择一项具体任务，记录原来的问题、增加的能力、真实失败、修复和验收结果。逐步回答以下问题。

- 这个模块替应用承担了什么职责。
- 为什么选它，替代方案的取舍是什么。
- 自己写了哪些接线、状态管理或兼容逻辑。
- 用什么证据判断它有效。
- 还存在哪些输入、异常和环境没有验证。

当前有较完整证据的案例是虚拟 Bash 与 Next.js 的运行时冲突、Windows-MCP 冷启动协议等待，以及测量后实现连接复用。后续可以关注桌面状态变化、结果验收、恢复任务和多用户控制权，用成功率、重复操作率、耗时等指标评估。

### 早期“跨平台原生迁移”的想法留下了什么经验

从 Android 原生项目迁移到 iOS，需要处理界面、生命周期、权限、系统 API 和构建环境。把语法改成 Swift 只是其中一部分。例如后台任务和通知在两端有不同约束，UI 相似也不能证明功能行为一致。

如果将来重新研究这个方向，可以限定一个功能和两种平台，让通用 Agent 与改进版使用相同输入、设备和验收标准。记录编译通过率、功能通过率、人工修改量，以及报告能否准确区分已验证和未支持的内容。这个评测思路同样适用于现在的桌面 Agent。

Agent 或 SDK 不会因接入模型就自动拥有 Android、iOS、macOS 的完整运行环境。构建、设备连接、截图和结果采集都需要对应工具链接入。当前项目主线已经转向 Windows 大众工具，尚未实现自动原生迁移。


## 13. 基础故障排查，先确认失败发生在哪一层

### 连不上模型，不能只凭界面提示判断原因

| 现象或证据 | 优先核对 | 能得出的结论 |
| --- | --- | --- |
| Connect Timeout、连接地址和端口 | 网络可达性、代理、服务是否监听 | 连接建立超时，身份和模型参数可能尚未被服务校验 |
| HTTP 401/403 | 密钥、项目权限和服务限制 | 服务已返回拒绝，继续看具体错误内容 |
| HTTP 404 | 基础地址、接口路径和模型 ID | 当前目标未找到，需要核对供应商接口 |
| HTTP 429 | 用量、速率或额度 | 按具体错误区分速率与余额 |
| 首页 200，聊天失败 | /api/chat 状态和后端堆栈 | 首页成功只覆盖页面路径 |
| Failed to fetch | 服务是否存活、请求是否发出和连接是否中断 | 浏览器未正常取得响应，仍需后端证据 |
| tool-error | 参数、执行器状态、外部结果 | 已到工具执行路径，继续核实具体操作 |

这是排查顺序，具体 HTTP 状态含义还要结合供应商返回内容。项目展示错误时应尽量保留诊断线索，避免把所有错误都解释为“模型能力不足”。

### TypeScript 标红与运行时错误

node:readline 和 process 等符号依赖 Node.js 类型定义。编辑器报找不到名称时，先查 @types/node、tsconfig 的 types 和文件是否归属正确的 TypeScript 项目。

类型检查通过表示静态检查覆盖的代码满足类型规则。接口认证、Python 导入、原生组件、文件权限和窗口状态仍需运行验证。tsc 与真实入口测试分别提供不同证据。

### Android 环境报错留下的通用经验

早期运行样例时，遇到过 SDK 组件更新、Gradle 下载超时和 AGP 与 Android Studio 不兼容。它们分别属于依赖安装、网络和版本组合问题。

- SDK Platform 按 Android API 级别提供编译所需的平台接口。Build-Tools 提供构建工具，两者版本号属于不同系列。项目需要 Platform 37，并不意味着 Build-Tools 也必须是 37。
- SDK Manager 的 Update available 表示对应已安装包有更新，可能是同一 API 级别的包修订。核实 API Level、具体子包和已安装版本，不能直接解释为“从旧 Android API 升到 37”。安装指定 Build-Tools 时，在 SDK Tools 勾选 Show Package Details，选择项目需要的版本后 Apply。 [SDK Manager](https://developer.android.com/studio/intro/update#sdk-manager)
- Gradle Wrapper 根据 gradle-wrapper.properties 的 distributionUrl 获取指定 Gradle。下载 Connect timed out 应先查网络与代理。也可以从可信来源下载同一版本 ZIP，校验 SHA-256，再临时使用本地文件地址。只下载 Gradle 不能补齐 Maven 依赖、Android SDK 和其他缺少的构建资源。 [Gradle Wrapper](https://docs.gradle.org/current/userguide/gradle_wrapper.html)
- 日志曾明确提示项目 AGP 为 9.3.1，而当时的 Studio 最高支持 9.2.0。这说明 IDE 与插件的组合不兼容。需要升级到兼容 IDE，或成组调整项目依赖，同时核对 Gradle、JDK 和 SDK 要求。不能把 AGP 版本、Gradle 版本和 SDK 版本当成同一个编号。 [AGP 发布说明与兼容要求](https://developer.android.com/build/releases/gradle-plugin)

迁移到当前 Agent 项目的经验是分别核对应用、SDK、适配器、协议和执行环境。遇到不兼容时记录整条版本链与具体错误，避免只把某一个包升级到最新。

### EADDRINUSE 与后台服务停止

EADDRINUSE 表示启动时目标地址和端口已有监听者。先查监听进程和命令行，确认属于本项目后再停止对应 PID。按进程名结束所有 node.exe 会影响其他入口和项目。

```powershell
Get-NetTCPConnection -LocalPort 3000 -State Listen |
    Select-Object LocalAddress, LocalPort, OwningProcess

# 确认实际 PID 对应的程序后，再使用它停止目标服务。
Get-CimInstance Win32_Process -Filter "ProcessId=12345" |
    Select-Object ProcessId, CommandLine
Stop-Process -Id 12345
```

前台启动的程序可以回到原终端按 Ctrl+C。后台启动的程序可以按 PID 管理。当前入口分别对应 Next.js 网页、src/cli/chat.ts 以及 src/weixin/run.ts，后者可能还带好友别名。

## 14. 公式显示为源码，先检查渲染链路

### 现象与原因

用户要求模型输出黎曼猜想公式，网页显示了 LaTeX 文本。早期组件接线裁减了数学插件，显示层也需要兼容模型常用的公式分隔符。

一段消息能显示普通 Markdown，不代表公式插件和样式已经加载。模型原文、Markdown 解析器、数学插件和 CSS 需要逐层检查。

### 本项目的修复

恢复官方 Message 组件能力，接入 @streamdown/math 和 KaTeX 样式。应用自己的 normalize-math.ts 在显示时适配 GPT 常见的行内、独立公式分隔符，保留消息原文，避开代码块与行内代码。

这个案例学到的做法是先保留官方组件的完整能力，实际遇到兼容问题后，把定制接线放在应用层，并通过行内公式、独立公式和代码示例验证。模型输出格式与前端渲染问题，需要用原始消息核对后再定位。

## 15. just-bash 与 Next.js 开发模式冲突

### 现象、环境和证据

环境为 Windows、Node.js 24.14.0、Next.js 16.4.6、bash-tool 1.3.19 和 just-bash 3.6.1。CLI 可使用工具，npm run ui 启动后首页返回 GET / 200。发送消息时出现以下错误，随后服务子进程退出，浏览器显示 Failed to fetch。

```text
SecurityViolationError: globalThis.performance.now is blocked during script execution
SecurityViolationError: process.env.NODE_DISABLE_COLORS is blocked during script execution
```

堆栈出现 AsyncHook.init、discoverAvailableTools、createBashTool、createBashWorkspace 和 POST。可据此定位到初始化工具时的命令探测，还没有必要假设模型已经执行了用户要求的命令。

### 保护机制具体保护什么

just-bash 使用虚拟文件系统和受约束执行器限制可访问资源，还提供额外的 defense-in-depth 保护，中文可译为纵深防御。它通过给部分宿主 JavaScript 全局对象添加访问检查，降低实现漏洞造成越界访问的机会。

宿主是承载脚本的 Node.js 环境。例如 process.env 可能包含宿主密钥，performance.now 提供精细计时。保护层会对指定资源进行检查。精细计时还可能被用于通过耗时推测内部行为，这类方法通常称为侧信道。

实现中使用两项机制。

1. 运行时包装或替换部分全局属性的访问方式。这种直接修改已存在对象行为的方法通常叫 monkey patch。
2. 使用 AsyncLocalStorage 跟踪执行链，标记当前调用是否处在受保护的脚本执行上下文内。

这里的“上下文”是某次执行附带的标记和状态。发送给 LLM 的历史消息上下文由另一套机制管理。全局属性由同一 JavaScript 运行环境共享，是否拦截则看当前执行链。正常框架回调若在受保护的链中触发，也可能碰到这些检查。 [保护设计](https://github.com/vercel-labs/just-bash/blob/main/THREAT_MODEL.md) · [保护层实现](https://github.com/vercel-labs/just-bash/blob/main/packages/just-bash/src/security/defense-in-depth-box.ts)

### 钩子和回调怎样触发了这次错误

钩子，英文 hook，是某个事件发生时调用预先注册的函数。被调用的函数通常称为回调。按钮点击事件会调用点击回调，Node.js 也能在异步资源创建时调用注册的回调。

异步操作可能需要等待，例如网络、定时器和 Promise。Next.js 开发模式通过 Node.js 的 AsyncHook.init 追踪异步资源的创建，使用 performance.now 记录相关时刻。

just-bash 运行命令时创建了异步资源，Node.js 自动触发框架回调。框架读取计时函数，保护层检测到当前仍在受限制执行链中，因而拦截。打印错误时，Node.js 为决定终端颜色又读取 NODE_DISABLE_COLORS，触发第二条环境变量访问错误。

此处是 Node.js 的异步钩子。React 的 useChat、useState 也使用 hook 一词，但接口和触发规则各有定义。理解钩子时应问“谁注册了函数，什么事件触发，在哪个环境执行”。 [Node.js 异步钩子](https://nodejs.org/api/async_hooks.html)

### 完整故障链

```text
用户发送消息
  → 浏览器 POST /api/chat
  → 后端创建 Bash 工作区
  → createBashTool 探测命令
  → just-bash 进入受保护执行过程
  → 创建异步任务
  → Node.js 触发 Next.js 的 AsyncHook.init
  → 框架读取 performance.now()
  → just-bash 抛出 SecurityViolationError
  → 错误日志读取终端颜色环境变量，再次触发拦截
  → 服务子进程异常退出
  → 浏览器显示 Failed to fetch
```

堆栈中的受阻调用来自框架与 Node.js。需要先确认调用来源，才能解释保护层为什么拦截。Node.js 对 async_hooks 回调抛错有特殊处理，这类异常可能导致进程退出，业务函数外层的 try/catch 未必能把它转成普通聊天错误。 [钩子异常处理](https://nodejs.org/api/async_hooks.html#error-handling)

### 为什么 CLI、生产模式和开发模式会不同

CLI 的执行路径没有此次 Next.js 开发追踪逻辑。生产和开发模式的诊断机制也不同。之前 Webpack 生产构建及生产服务里的模拟工具调用通过了测试，开发模式当时只检查首页和参数不完整的请求。

参数不完整的请求会提前返回，未执行工作区初始化。这是验证覆盖遗漏。修复后把“开发模式下发送会实际调用工具的正常消息”加入验收。

### 修复与验证结果

网页把 just-bash 放进独立 Node worker。worker 是同一进程中的另一条 JavaScript 执行线程，有独立的运行环境。Next.js 侧使用 bash-tool 的自定义 Sandbox 接口，通过消息转发命令、读文件和写文件操作。官方工具参数和执行语义继续由对应开源实现提供。

文件在同一条网页请求的 worker 内共享。请求完成、取消或出错后关闭 worker，单次操作超过 30 秒也终止。worker 使用空的进程环境变量配置。CLI 和个人微信仍走原来的直接调用路径。

这是为运行时兼容做的隔离。worker 继续消耗本机资源，权限与强资源隔离需求仍要根据具体执行器设计。日志提示过排除某类保护检查的选项，本项目选择保留保护配置，把运行环境分开。

实测用 npm run ui 启动开发服务，模拟模型连续调用 bash、writeFile、readFile，再生成回复，连续两轮服务仍健康。另验证工作区隔离、执行中取消和关闭后调用。开发模式下原错误未再出现。

面试可这样描述。

> 我沿堆栈定位到工具初始化阶段，发现受保护执行中的框架计时回调与 just-bash 发生冲突。我通过 Sandbox 接口把执行移到 worker，并用日常开发入口验证完整工具链，同时修正了此前只测首页和生产模式的覆盖缺口。

## 16. Windows-MCP 冷启动、协议发现与依赖兼容

### 协议错误为什么与等待时间有关

Windows-MCP 源码服务启动时需要加载 Python 和 Windows 组件。客户端先发出协议发现请求，服务冷启动超过了 SDK 默认的一秒发现窗口。客户端转用旧握手，而服务已经按新的 2026-07-28 协议处理这条连接，出现以下错误。

```text
connection is serving the 2026-07-28 protocol;
the initialize handshake is not accepted
```

“冷启动”表示程序尚未运行，需先创建进程并初始化依赖。“协议发现”表示双方先确认所用通信规则。“握手”则是建立会话能力和状态的交换过程。报错显示版本不接受，根因还要结合请求时序判断。

### 当前修复

在应用接线中给 stdio transport 设置 waitsForProtocolVersionDiscovery，让发现过程使用整体 30 秒初始化时限。避免在 Python 尚未响应时过早切换握手。源码工具实现继续保持上游版本。

另一个接入问题是新安装的 MCP 客户端引入了与项目原有 SDK 不同的 provider-utils 版本，出现 Schema 类型不兼容。最终采用项目已有依赖链对应的 @ai-sdk/mcp 2.0.101，通过一致版本解决。

### 验证与复现边界

已发现 21 个真实工具，完成只读进程查询、PowerShell 和本机 Python 计算，网页也用模拟模型走通结果回传。初始化问题已修复。

若研究原错误，可以在临时测试中制造启动延迟，对照旧的一秒探测和修复后的等待方式。单纯重启一次不一定复现，因为缓存和系统负载会改变启动耗时。验证连接成功后，还要检查工具能执行和退出能清理。

## 17. 先测量启动耗时，再实现连接复用

### 用户观察到的问题

最初网页每条请求都启动 Windows-MCP 并发现工具，再在请求结束时关闭。用户体验到每条问题都多等一秒左右。CLI 和个人微信当时已在各自进程内复用连接。

先在消息元数据里添加 mcpInitMs，以 performance.now 测量连接开始到工具就绪。界面显示初始化时间，并保留原来的整轮耗时。mcpReused 后来用于区分新连接与复用。

### 计时范围怎样定义

| 指标 | 当前范围 |
| --- | --- |
| MCP 初始化 | 启动服务、协议协商、发现工具及对应接线 |
| MCP 复用连接 | 取得已有连接，或等待另一条请求正在做的初始化 |
| 整轮耗时 | 当前服务端计时点到生成完成，包含工作区、MCP、模型和工具等开销 |

旧消息保存原来的计时。整轮指标没有完整覆盖浏览器网络、所有页面编译、绘制和结束清理开销。后续若比较用户实际等待，还可以单独测发送到首个可见输出的时间。

### 当前连接复用如何工作

1. 网页后端第一次请求创建连接，并缓存工具列表。
2. 同时来的其他请求等待同一个初始化 Promise，避免同时启动多份服务。
3. 缓存放在当前 Node.js 进程的 globalThis 上，开发热更新可以继续使用。
4. 正常请求结束或取消只清理该请求的虚拟 Bash worker，MCP 继续存活。
5. transport 关闭事件更新连接状态，下一条请求发现失效后重新连接。
6. 初始化失败后清掉 pending 状态，后续请求可以重试。进程退出时处理连接关闭。

Promise 表示一项尚未完成或已经完成的异步结果。“缓存初始化 Promise”让多个调用方等待同一个创建过程。仅缓存最终连接，还可能在尚未创建完成的窗口里重复启动服务。

globalThis 上的状态属于本进程。重启后端需要重新连接，多个独立后端进程也各有自己的缓存。连接复用和用户聊天历史分别管理，复用工具服务时仍要保持会话和权限边界。

### 实测数字与结论

| 实验 | 条件 | 结果 |
| --- | --- | --- |
| 复用前一次计时 | 模拟模型驱动真实 Windows 工具 | 初始化约 1.47 秒，整轮约 10.13 秒 |
| 复用后的首次请求 | 同一网页后端进程 | 初始化约 1.27 秒 |
| 紧接的第二次请求 | 复用上述连接和工具列表 | 取连接约 0.06 毫秒，界面保留两位秒数时显示 0.00 秒 |

这些是单次记录，尚未构成平均值、分位数或跨设备性能结论。0.06 毫秒只表示取得缓存连接的开销，模型与工具执行继续消耗时间。

还验证了并发初始化去重、模块重载后同一工具对象复用、连接关闭后的重连，以及初始化失败后再次尝试。网页端连续两轮真实调用 Process、PowerShell 并得到模拟模型最终回答。

面试可这样描述。

> 我先把 MCP 初始化时间从整轮时间中单独展示，确认每条请求都重复付出启动开销。随后做进程级连接和工具缓存，用共享 Promise 处理并发初始化，并用连接关闭状态触发后续重连。实测第二条请求的取连接开销从秒级降到约 0.06 毫秒，结论限定在这一阶段，并补测了重载和失败路径。

### 连接复用还没有解决哪些问题

连接突然失效时，正在执行的操作仍可能失败。当前会在后续请求重新连接，进行中的外部操作不会自动重放。重放需要先考虑操作结果和去重。

多个任务同时使用同一桌面，仍需协调控制权。工具和服务能持续运行，也不等于已经具备完整任务检查点、回滚和跨重启恢复。这些属于后续任务调度和状态管理的范围。

## 18. 持久化、扫码冲突与状态一致性经验

### JSON 历史存储的实际做法

微信一轮普通对话生成完成后，把用户和助手文字写到本机 JSON。写入时先保存临时文件，再用同目录 rename 替换，减少写到一半留下损坏主文件的机会。加载时校验结构和 ownerId，错误会明确抛出。

这适合当前单账号单监听的简单路线。若同一账号启动多个写入者、历史越来越长或要做复杂查询，需要重新评估并发写入和数据组织，后续可以考虑 SQLite 等存储。

模型生成完成和微信成功投递是两个步骤。当前历史在生成回复后写入，再由渠道发送。发送失败时，文件里可能已有这轮回复。要跟踪送达情况，可以进一步记录消息 ID 和发送状态。

### 同一微信扫错别名与 session timeout

曾用个人微信扫 friend-2 的码，应用检测到该微信已经绑定另一个入口，拒绝写入重复凭据。随后原入口报告 errcode=-14、session timeout。

由日志可以判断旧凭据已被服务拒绝。重新扫码可能改变服务端登录状态，而应用保存校验发生在扫码确认之后，因此本地拒绝保存并不意味着扫码过程没有影响远端状态。具体失效原因仅凭这段日志还无法完全确认。

恢复个人账号时，用原来的无别名登录入口重新扫码，再重启个人监听。好友重新授权时沿用原别名。保存前校验已有用户可以保护本地凭据和历史归属，但首次二维码由谁扫码，仍决定首次绑定的人。

### 为什么“连接、历史、工作区、任务”要分别保存

| 状态 | 例子 | 恢复时要核实什么 |
| --- | --- | --- |
| 身份凭据 | 微信 token、API 授权 | 是否仍有效、属于哪个用户 |
| 对话记录 | 用户要求和助手回复 | 是否完整、是否适合新模型 |
| 连接状态 | MCP 进程和通信 | 进程是否存活、是否需要重连 |
| 工作区状态 | result.txt、Python 变量 | 文件与运行环境是否仍存在 |
| 任务状态 | 已发送、等待批准、待重试 | 外部操作实际是否完成、能否重复 |

把每项状态写成记录有助于恢复。可靠恢复还依赖记录的时机、外部回执和重新观察。原子写入解决单份文件更新的问题，无法单独保证“外部执行与本地记账”同时成功。

## 19. 面试可讲的证据、限制与复习问题

### 已有证据与待完善内容

| 主题 | 可以据实说明的内容 | 仍需继续验证或实现 |
| --- | --- | --- |
| Agent 核心 | AI SDK 循环、流式响应、模型路由和工具注册 | 更系统的任务评测 |
| 网页 | 同一会话切模型并回传文本，展示工具与计时 | 更多异常与长会话测试 |
| 微信 | 扫码入口、账号校验、独立 JSON 历史与工具权限 | 送达状态和任务级恢复 |
| 本机工具 | 21 个 MCP 工具发现，进程、PowerShell、Python 计算 | 各软件鼠标键盘操作、写入和权限组合 |
| 运行时修复 | worker 解决已复现的开发模式冲突 | 更强资源隔离和更多负载测试 |
| 性能优化 | 初始化测量、连接复用、失败和重载测试 | 统计样本、首字延迟和总成本评估 |
| 长期能力 | 已理解 RAG、Workflow、Connect 等定位 | 当前尚未全部接入 |

模拟模型的价值是稳定触发指定工具和错误路径。真实工具提供系统操作证据，真实模型则用于验证模型是否会正确选工具、组织步骤和解释结果。测试报告要标明用了哪一层模拟。

### 三个可以展开的项目经历

**运行时兼容故障。** 讲清用户看到的现象，怎样沿堆栈定位，为什么 worker 能解决当前冲突，以及为什么之前的验证没有覆盖日常入口。

**多入口和用户隔离。** 讲清网页、CLI、微信如何复用 Agent 装配，哪些状态独立，为什么好友只有公共工具，以及历史文件如何校验归属。

**测量驱动的性能优化。** 讲清计时范围，初始化 Promise 如何避免重复创建，为什么用进程级缓存，断线如何恢复，以及性能数字能够证明什么。

这些材料体现的是基于开源组件做集成、定位、适配和验证的工程工作。描述个人贡献时，可以明确自己理解并维护了哪些接线，哪些能力来自上游，哪些问题在 AI 辅助下完成了复现和修复。

### 用自己的话回答这些问题

1. 模型返回一个工具名称后，哪段程序实际执行它，结果怎样交回模型。
2. SDK、框架、MCP 服务和 Skill 分别提供什么，为什么安装包后仍需接线。
3. 本机 Node worker、Python .venv、虚拟文件系统与云容器各自隔离什么。
4. 切换模型为何可能丢历史，当前网页和 CLI 有什么差异。
5. 持久化、摘要、RAG 和 KV 缓存各自保存或处理什么。
6. 一次 Agent 请求的 token、工具费和等待时间应怎样拆开观察。
7. 一次返回多个调用与实际并发执行怎样区别，哪些任务有先后依赖。
8. 为什么首页 200、类型检查通过和生产模式成功，仍可能漏掉开发模式故障。
9. 为什么缓存一个正在初始化的 Promise，能避免多个请求重复启动服务。
10. 连接恢复后，为什么还不能直接重放所有失败操作。
11. Snapshot 读到的控件信息来自哪里，什么时候需要 OCR 或视觉模型。
12. 当前项目哪些结果已经真实验证，哪些只做了调研或模拟测试。

复习时尽量结合本项目中的一条消息、一个工具或一段错误日志回答。能解释输入、执行位置、状态变化和验证结果，再考虑扩大功能范围。

## 20. 桌面入口与文件保存，哪些能力已经实现

### exe 是入口，保存和执行仍靠后台

Electron 显示现有网页，并管理本机 Next.js 后台。它提供桌面窗口和托盘，Vercel AI SDK 继续管理模型与工具，AI Elements 继续展示消息。当前 main.cjs 等是项目自己编写的接线代码，Electron 和打包工具来自官方 npm 包，官方 UI 组件未裁减。

网页也可以驱动本机工作。早期历史丢失的瓶颈是 localStorage 容量及保存策略。只增加桌面壳、继续把完整截图和日志塞进 localStorage，仍可能遇到相同问题。

初版在每个模型步骤结束保存 JSON 会话快照，工具开始/结束及步骤输出追加到 JSONL，使用文件锁与临时文件替换。本轮已升级为第 24 节的 SQLite 事务与附件归档；这里保留初版设计的学习背景。后端一直负责消息正文，浏览器不能用旧快照覆盖已经保存的新步骤。

关闭窗口只是隐藏，原任务仍由存活的后台处理。显式退出会停止该桌面实例的进程树。重新打开可以恢复已存对话；正在执行的任务没有自动恢复机制。桌面首次接入时尚未增加无进展检测，之后已按第 22 节加入运行监测。子任务验收与 RAG 尚未接入，循环上限仍为当前的 40。

### 这次接入的具体问题

1. Electron 的 GitHub 运行时下载未使用项目代理，长时间等待。改用现有 HTTPS_PROXY 下载官方 ZIP，并按 npm 包附带的 SHA-256 校验，再从本地运行时打包。
2. 已有网页占用了同一项目的 Next.js 开发锁。桌面改用独立 .next-desktop 目录和随机回环端口，保留原网页服务。
3. 桌面壳只需要少量启动文件。打包工具可能向上查找并收集整个项目的 npm 依赖，因此明确排除 node_modules，最终 app.asar 约 8 KB，Agent 继续从现有项目加载。
4. 临时便携包输出遇到文件占用。最终使用独立 release 输出目录生成标准应用文件夹。exe、DLL 和 resources 必须放在一起，后续重新打包应先退出桌面程序。

最终 exe 已启动自检，确认页面渲染、历史接口 200、前端无 window.require，并正常退出。模拟模型通过真实聊天路由连续调用 getLocalTime 后生成回复，确认两次模型请求、工具开始与返回、两步结果及结束事件落盘。另通过跨进程并发写入、旧快照保护、损坏保护和图片载荷剔除测试。模拟验证不代表全部真实模型和桌面软件任务都已验收。

## 21. 防循环、任务验收、恢复与 RAG 的调研

调研日期为 2026-11-23。以下保留当时的方案与概念。防循环现已按第 22 节实现，其他 Workflow、验收和 RAG 组件仍未安装。

### 成熟项目怎样控制无限尝试

这些机制通常属于 Agent Harness 的执行控制，常用名字包括 Loop Detection、Stall Detection、Retry Policy 和 Circuit Breaker。它们分别对应重复调用检测、无进展检测、重试策略和熔断。没有一个名字代表能够完美识别所有无效尝试的标准模块。

| 项目与证据 | 能学到的机制 | 需要保留的边界 |
| --- | --- | --- |
| eve 当前配置文档 | limits.sessionUsage 按 token 或可获得的费用检查，超限后在下一次模型调用前暂停，并允许继续或停止 | 预算控制不等于识别任务无进展；sessionTimeoutMs 管空闲会话，不是正在执行任务的总时长 |
| OpenCode v1.18.35 源码 | doom_loop 对同类工具的相同参数做重复检查，进入权限处理 | 固定窗口与精确参数比较会漏掉 A/B 交替和坐标微变；该版本机制不能直接当成 V2 配置使用 |
| Claude Code 当前 Hooks 文档 | Stop hook 可阻止提前结束，并通过 stop_hook_active 与连续续跑上限避免钩子自己无限续跑 | 当前文档的连续八次上限针对 Stop hook 续跑，工具调用会重置计数，不能解释为所有任务最多八步 |
| Codex 开源执行循环 | 模型回复结束与工具循环由 harness 管理，CancellationToken 向运行任务传播取消 | 未找到能保证任意桌面任务都自动识别无进展的公开证据；OpenAI Agents SDK 的 maxTurns 也不是 Codex 的统一默认值 |

来源：[eve 运行限制](https://eve.dev/docs/agent-config#runtime-limits)、[OpenCode 固定版本源码](https://github.com/anomalyco/opencode/blob/v1.18.35/packages/opencode/src/session/processor.ts)、[Claude Stop hooks](https://code.claude.com/docs/en/hooks#stop)、[Codex 任务循环](https://github.com/openai/codex/blob/main/codex-rs/core/src/tasks/regular.rs)。

适合当前项目的方案是工具调用规范化后统计重复，加上子任务状态是否推进，再配预算与取消。规范化应忽略调用 ID 和无关时间戳，保留目标窗口、元素、文件和动作。重复截图可能是合理等待，换坐标点击可能仍是同一失败，因此不能只数相同 JSON 或比较整张截图哈希。

以表情输入为例，先确认评论框，再尝试输入，再读回验证。如果始终不能确认输入成功，先变更策略，再暂停报告。规则由程序强制执行，模型协助解释、规划和语义判断。判断失败应区分等待用户、达到预算、工具异常、取消和任务已经验证完成。

### 子任务验收叫什么，与恢复怎样配合

通常可叫 Task Verification 或 Outcome Verification，中文为任务验证、结果验证。每个动作后的检查可以叫 Postcondition Check，完成标准可以叫 Acceptance Criteria。它是一种系统职责，不一定存在一个直接安装的同名 SDK。独立判断器常叫 Verifier 或 Evaluator，但离线评测与每次实际操作后的在线验证用途不同。

例如“发布评论”，点击工具返回只是操作记录。发布后的评论或服务回执才是结果证据。状态可以是待执行、执行中、待验证、已验证、失败、被阻塞或结果未知。结果未知意味着没有足够证据，不能直接当成失败重发。

验收负责判断结果，Persistence 负责保存记录，Checkpointing 负责保存可恢复的执行状态，Durable Execution 负责中断后的继续执行。它们可以组合，职责不同。比如评论已经发出、本地记录前崩溃，恢复后必须先查发布结果；检查点本身不能撤销或自动去重已经发生的外部操作。

eve 使用 Workflow 保存步骤并支持等待后继续。其文档也说明，批处理检查点内的步骤中断后可能重跑，需要为有副作用的工具设计幂等或回查。LangGraph 用 Checkpointer 保存图状态，也需要选择持久后端，内存 Saver 重启后会丢失。 [eve 检查点](https://eve.dev/docs/agent-config#workflow-checkpoint-batching)、[LangGraph 持久化](https://docs.langchain.com/oss/javascript/langgraph/persistence)

### 后台持久化、执行记录与 RAG 分别解决什么

| 能力 | 回答的问题 | 例子 |
| --- | --- | --- |
| Persistence | 数据在哪里、重启还在不在 | 把完整对话存进 JSON 或 SQLite |
| Tracing / Observability | 当时执行了什么、在哪里失败 | 查看第 12 步调用参数、结果和耗时 |
| Checkpointing / Durable Execution | 中断后从哪里、以什么状态继续 | 从待验证的评论步骤恢复，先核实是否发出 |
| RAG | 这次应该取哪些旧资料交给模型 | 从上千轮历史中找上周约定的命名规则 |

RAG 可以检索已经保存的记录，但不会自动建立可靠日志、恢复正在执行的任务或判断评论是否成功。图片归档也不依赖 RAG：早期按用户要求暂不保存，本轮第 24 节已独立实现文件归档。先保存原文、来源 ID、会话与运行 ID、时间和权限归属，之后按需要建立可重建的检索索引。

### 可复用的开源组件及本项目适配取舍

| 组件 | 主要职责 | 对当前项目的意义 |
| --- | --- | --- |
| Vercel Workflow SDK / eve | 持久工作流、事件、等待和继续 | 最贴近现有 Vercel 路线，接入要设计任务边界及运行后端，不能只替换一个日志函数 |
| LangGraph | 显式状态图、检查点、人工中断与恢复 | 控制复杂流程较清楚，但采用其编排通常需要调整现有循环 |
| Temporal | 持久工作流、重试与长任务 | 可作为更重的任务基础设施，个人第一版维护成本较高 |
| Langfuse | LLM 调用、工具链路、用量和评测观测 | 可自托管，适合日志浏览和分析；不是恢复引擎或向量库 |
| LlamaIndex / LlamaIndexTS | 文档接入、索引和检索组件 | 可只接其检索能力作为工具，保留 AI SDK 主循环 |
| Haystack | Python 检索与生成管线 | 适合复杂 RAG，当前 TypeScript 应用接入会增加 Python 服务与维护 |
| LanceDB | 可嵌入的检索存储，提供 Node 等接口 | 值得用于本地文档 RAG 试验；仍需分段、嵌入、权限过滤和结果组织 |

项目来源：[Workflow](https://github.com/vercel/workflow)、[eve](https://github.com/vercel/eve)、[LangGraph](https://github.com/langchain-ai/langgraph)、[Temporal TS SDK](https://github.com/temporalio/sdk-typescript)、[Langfuse](https://github.com/langfuse/langfuse)、[LlamaIndexTS](https://github.com/run-llama/LlamaIndexTS)、[Haystack](https://github.com/deepset-ai/haystack)、[LanceDB](https://github.com/lancedb/lancedb)。开源库与各家的托管服务分别核对，未在本项目安装这些组件。

下一次 RAG 实验建议从“找回自己明确记录过的一条旧约定”开始，用关键词检索作为对照，再试向量与混合检索。可参考 [AI SDK 官方 RAG 示例](https://ai-sdk.dev/cookbook/guides/rag-chatbot)，通过检索工具把有来源的片段交给当前 Agent。向量索引可以重建，原始会话和事件日志应独立保存。多用户检索必须先按身份过滤，不能让好友取到个人记录。

## 22. 防循环的实际实现与边界

### 为什么由程序记账，不让模型逐次登记失败

工具名称、参数、执行结果和异常原本就经过本机程序。直接在执行入口观察，可以获得每次调用的事实，不依赖模型是否愿意调用“记录失败”工具。没有额外引入模型裁判，也没有增加逐次登记用的模型轮次。

run-guard.ts 提供每轮独立的 RunGuard。local-agent.ts 为每次 generate/stream 创建新的官方 ToolLoopAgent 和监测实例，CLI 或微信复用入口时不会沿用上一轮失败计数。模型连接、MCP 连接和虚拟工作区仍按原有生命周期复用。模型与工具定义来自原有组件，应用通过官方 Agent 接口与执行包装器接线，未修改 SDK 源码。

调用路径为“模型提出工具调用 → 执行入口检查 → 原工具执行 → 结果分类与计数 → 继续、短提醒或暂停”。tool-end 记录带 classification，监测提醒和暂停记录为 guard-update。监测规则保持原样；本轮仅将记录保存到 SQLite，并可导出 JSONL。

### 结果分类如何避免把文字里的 error 当成失败

- returned 只表示工具已返回，不表示用户目标达成。
- failed 来自实际异常、MCP 的 isError、明确的 success=false 或非零 exitCode。
- blocked 来自 Windows-MCP 的 USER_CONTROL、TAKEOVER_PENDING 等明确控制码。
- timed-out 来自 Windows PowerShell 工具末尾的官方格式 Status Code: timed out。

Windows PowerShell 还按其返回文本最后一行 Status Code 判断退出码。这段规则只应用于该工具，读取文档时遇到同样的文字不会被判断为命令失败。工具原始输出继续原样交给模型，分类与计数由应用另外维护，避免破坏 MCP 输出结构及图片传递。

### 重复检测怎样工作

程序排序 JSON 对象键，使用 SHA-256 生成“工具名、参数、结果”的签名。参数中的目标 ID、坐标和有意义的时间字段保留。只有 Snapshot/Screenshot 的已知光标、捕获时间等展示字段和对应标题行在比较时忽略，图片载荷也不作为语义进展证据，原始结果不被改写。

默认保留近期 16 条调用摘要。相同调用及结果达到三次给出提醒，达到五次暂停。同一工具与参数失败三次也会暂停，即使错误中的请求编号变化；同参调用成功返回会重置这组失败累计。窗口之外的更早失败不继续无限累计。

还检查长度为 2、3、4 的调用序列是否连续重复三轮，并且这些循环没有新观测内容。例如“读同一页面 → 点击同一位置”来回重复，可以发现。若 A/B 交替读取时结果持续出现新内容，就不会仅凭交替形式判为循环。

这不是对任意循环的数学判定。参数微变、长周期行为或持续变化的页面仍可能绕开某项规则，因此还要有下一层和总预算。

### 进展层目前监测什么

当前实现是桌面/页面的可观测停滞检测，尚未实现完整的子任务验收器。它不把模型说“有进展”、点击工具返回“Clicked”、调用时间变新或图片像素变化视为任务完成。

桌面操作开始后，连续调用没有新的 Snapshot 或 Scrape 文字观测时累计计数，八次提醒、十四次暂停。近期见过的文字状态来回切换，不会反复当作新进展。读取无关文件和查询时间也不能重置桌面停滞计数。

有新文字观测只表示有继续判断的依据。新闻列表刷新、页面时钟变化也可能产生新文字，不能证明评论已发布。仅提供图片的场景，程序尚未做视觉语义验收，可能保守暂停。真正判断子任务达标需要之后设计目标与证据规则，按用户路线留到 RAG 后继续研究。

### 程序在哪一层强制停止

1. wrapGuardedTools 在执行前检查本轮是否已暂停或取消，拦截之后的实际执行。
2. 当前工具按每轮顺序执行，toolCallConcurrency=1。即使模型一批返回多个调用，前一个触发暂停后，后面的写入也不会执行。这是本阶段明确的并发取舍，未来可按工具风险重新分组。
3. stopWhen 同时检查 40 步上限和监测器暂停状态，停止下一次模型调用，不额外请求一轮“解释为什么停止”。
4. 软提醒通过 prepareStep 追加一小段运行提示，让模型在原本的下一次调用中观察或调整策略。它不增加独立模型调用，但提示文字仍计入输入。
5. 单工具超时默认 60 秒，整轮默认 30 分钟。中断信号传给执行器。微信原有 55 秒入口时限仍然生效，并单独标为入口超时。
6. 接收 Windows-MCP 的 USER_CONTROL 通知时中断本轮；若未收到通知，下一次工具返回明确的控制阻止码也会暂停。结束或取消后，对本轮用过的 Windows 工具尽力释放控制权，不关闭共享 MCP 连接。

Node 的 AbortSignal 传递取消意图，不能保证所有原生程序立即停下，更不会撤销已经发出的评论。超时报告明确要求核实进行中的系统操作。重新发送一条消息会开始新的监测窗口；这并非自动恢复旧任务。

接线时发现 SDK 的 notify 会吞掉观察回调异常。因此日志回调抛错不能作为停止手段。实际拦截放在 execute 包装器，下一轮停止放在 stopWhen，观察回调仅负责记录和展示。

### 如何配置和体验

可在现有 .env 增加下列非密钥选项，重启入口生效。未填写则使用默认值，不需要全部复制。

| 变量 | 默认值 | 含义 |
| --- | --- | --- |
| AGENT_REPEAT_WARN | 3 | 相同调用/结果提醒阈值 |
| AGENT_REPEAT_STOP | 5 | 相同调用/结果暂停阈值 |
| AGENT_FAILURE_STOP | 3 | 同参失败暂停阈值 |
| AGENT_CYCLE_REPEATS | 3 | 短序列循环重复轮数 |
| AGENT_STALE_WARN | 8 | 桌面无新文字观测提醒阈值 |
| AGENT_STALE_STOP | 14 | 桌面无新文字观测暂停阈值 |
| AGENT_TOOL_TIMEOUT_MS | 60000 | 单工具等待上限，毫秒 |
| AGENT_RUN_TIMEOUT_MS | 1800000 | 整轮运行上限，毫秒 |

非法配置回到默认，暂停阈值会保持高于对应提醒阈值。重复参数最长按 64 等有限配置边界处理，避免无界内存窗口。40 步仍是独立上限。

网页与桌面显示运行提醒或明确停止原因，工具标签改为“已返回”而非“已完成”，避免把接口结束当成用户目标成功。CLI 输出运行监测提示，微信回复附上暂停原因。更新后应退出桌面后台再打开；网页、CLI、微信也需重启对应进程以更新连接和通知订阅。

已通过 14 项规则和真实 SDK 集成测试，覆盖同参失败、A/B 循环、正常新观测、变坐标无进展、超时、取消、模拟接管、排队写入拦截、计数隔离、流式工具、40 步原因及日志观察器失败，并确认 UI 最终元数据和入口超时分类。另用真实本机路由与虚拟 Bash 的 false 命令触发三次失败，确认流中的暂停原因和保存消息中的元数据。模型为本机模拟服务，接管测试使用模拟通知，未真的抢占用户鼠标。

## 23. 存储选型的调研依据

### 成熟 Agent 并非都采用一种数据库

Codex 开源状态库明确说明，从 JSONL rollout 中提取元数据并映射到本地 SQLite。Claude Code 的官方 Hooks 接口也提供 JSONL 会话 transcript_path。可见原始事件文件、关系数据库、全文/向量索引可以组合使用。[Codex 状态库说明](https://github.com/openai/codex/blob/main/codex-rs/state/src/lib.rs)、[Claude 会话记录接口](https://code.claude.com/docs/en/hooks#common-input-fields)

SQLite 适合本机应用的事务、索引与结构化查询。向量索引用来找语义相近的片段，不应单独承担对话顺序、操作回执和任务状态的权威记录。也可以通过扩展让关系库支持向量检索，二者并非必须放在不同程序中。[SQLite 使用场景](https://sqlite.org/whentouse.html)

### 对本项目的建议

第一步先把原始消息和执行记录做完整，再做 RAG。建议 SQLite 管结构化记录，截图及附件先存本机文件，数据库存引用。SQLite 也能存 BLOB，选择文件方案是为了便于大截图的查看、去重和保留管理，不是数据库不能保存图片。

| 建议实体 | 记录内容 |
| --- | --- |
| sessions/messages | 会话归属、消息原文、模型、顺序、创建时间 |
| runs/tool_calls | 每轮运行和每次调用的 ID、输入、原始输出、分类、耗时和结束原因 |
| events | 关联运行/调用的事件 ID、顺序号、类型和时间，用于追踪 |
| attachments | 图片文件路径、媒体类型、大小、哈希、关联消息或调用 |
| 后续 checkpoints/verifications | 执行位置、待核实状态、验收依据与结论，此阶段先预留概念 |

应明确一个权威来源。例如 SQLite 作为业务事实来源，JSONL 做可导出的排错记录，而不是同时维护两套独立历史、任由二者不一致。图片写入和数据库事务也需要处理先后顺序、临时文件与孤立附件，不能宣称数据库事务自动覆盖外部文件和远程操作。

调研时的旧版使用 data/runs 保存工具与模型事件，但剔除了图片；第 24 节记录了实际升级。没有被旧版保存的任务步骤或截图不会因为更换数据库而自动补齐，需要新版入口产生新记录。

### 可选的开源配件

- Node 内置 node:sqlite 可以减少额外原生依赖。在本机 Node 24.14.0 中只读加载已确认存在 DatabaseSync，但运行时仍提示实验性；没有创建数据库。
- better-sqlite3 是成熟的 Node SQLite 接口候选，选用时要验证当前 Node 与 Windows 构建组合。
- Drizzle 提供 TypeScript 数据访问与迁移管理，官方支持 node:sqlite、better-sqlite3 等驱动。它不是自动保存 Agent 消息的插件，仍需要设计应用数据和写入时机。
- Langfuse 等可观测平台适合后续浏览调用链与评测，不能替代应用自身的消息存储。

来源：[better-sqlite3](https://github.com/WiseLibs/better-sqlite3)、[Drizzle SQLite 驱动](https://orm.drizzle.team/docs/sqlite/get-started-sqlite)。后续实际选用了 better-sqlite3 和 sqlite-vec，没有安装 Drizzle 或替换 Agent 编排框架。

RAG 阶段再按需要增加 FTS5、LanceDB 等检索索引。FTS5 是全文搜索组件，中文仍需验证分词或 trigram 等策略。索引记录来源消息、运行、附件 ID 和嵌入版本，允许从原始数据重建。历史展示、审计原文与每次给模型的上下文分别管理，不能因为有了 RAG 就丢弃原始调用记录。[SQLite FTS5](https://sqlite.org/fts5.html)

学习路线可以是完整存储 → 文本检索/RAG → 子任务验收和 Workflow。它们没有强制的先后依赖，RAG 不会自动生成验收标准或恢复正在执行的任务，本轮按用户选择保留这个学习顺序。

## 24. SQLite rollout 存储、附件归档与网页/桌面同步的实现

### 浏览器也能保存完整历史，不必先变成 exe

浏览器不直接打开硬盘上的 SQLite，也不需要安装 SQLite 插件。页面用 `fetch('/api/history')` 请求本机 Next.js 后台，后台查询数据库，再把 JSON 返回给页面。Electron 加载同一套页面，也通过自己的本机后台查询同一个数据库文件。

```text
浏览器页面 ── HTTP /api/history、/api/chat ── Next.js 网页后台 ─┐
                                                          ├─ data/rollouts.sqlite
Electron页面 ── 同样的 API ── Next.js 桌面后台 ──────────────┘
                                                          └─ data/attachments/ 原文件
```

两个后台端口可以不同，只要项目目录相同、使用同一个数据目录，就能共享记录。这是本机共享，不是云端账号同步，也不会自动同步到另一台电脑。测试用的 `AGENT_DATA_DIRECTORY` 可覆盖目录，日常不配置就使用本项目的 `data`。

`useChat` 仍管理当前界面中的临时消息与流式状态，但永久历史以 SQLite 为准。浏览器内存仍然需要容纳当前页面，不代表它又保存了一份独立的长期历史。旧 localStorage 键只在首次加载时用于补导入数据库中缺少的会话，成功后删除；不再持续写入 localStorage。原本未成功保存的聊天内容无法凭空找回。

页面空闲时每两秒检查历史版本，切回窗口时立即检查。有变化才更新当前页面，没有变化返回 HTTP 304。窗口保留自己的当前会话选择，另一个窗口新建对话不会强行把本窗口切走。自己正在生成回复时使用本地流，结束后重新读取数据库；其他窗口可以看到定期保存的消息快照。

### 安装的开源配件与应用自有代码

安装了 `better-sqlite3@13.2.0`、`sqlite-vec@0.1.9` 和 TypeScript 类型定义。前者负责 Node.js 访问 SQLite，后者提供 SQLite 向量函数。运行在本机 Node 24.14.0 后台中，实测 SQLite 3.54.1、向量扩展 v0.1.9。Electron 窗口里没有直接调用这些原生模块。

这些是独立开源项目，不属于 Vercel 全家桶。`src/storage/` 和 API 接线是应用自有代码，AI SDK、AI Elements、useChat 等官方源码未修改。Next.js 配置让 SQLite 原生模块由后端 Node 直接加载，避免当成前端 JavaScript 打包。

向量扩展已加载，也用测试向量验证函数可用；目前没有向量表、嵌入生成、分段、检索工具或 RAG 请求流程。不因为装了扩展就宣称项目已经具备 RAG。[sqlite-vec 的 JS 接入](https://alexgarcia.xyz/sqlite-vec/js.html)

### rollout 保存的是什么

例如“计算第 100 个素数”：一轮运行有用户消息、模型公开返回的推理摘要、Bash 调用参数、退出码与输出、下一次模型回复、用量和最终停止原因。它们共同构成执行轨迹，即 rollout。模型没有通过 API 返回的内部推理不会被本机程序凭空记录。

当前数据表的职责如下：

- `sessions`：会话 ID、所选模型、推理强度、文字历史切换边界、版本和时间。
- `messages`：按会话保存消息 ID、角色、顺序及完整 UI 消息结构，包括公开推理、工具部分和元数据。
- `runs`：一条用户请求对应一次运行，保存所属会话、模型、状态、所属后台 PID、起止时间和停止原因。
- `tool_calls`：每次工具调用的 ID、名称、参数、原始返回结构、分类和耗时。
- `events`：按递增序号保存运行开始、工具开始/返回、模型步骤、用量、监测通知、流片段和结束等事件。
- `attachments`、`attachment_links`：文件哈希、路径、媒体类型、大小、原文件名及消息/运行关联。
- `meta`：数据库迁移标记、全局变更版本和默认会话等内部信息。

会话、消息、运行和调用分别使用稳定 ID；不是拿显示标题当主键。按会话、运行、事件顺序和附件关联建立普通索引，便于查找完整记录。这些普通索引也不是语义向量索引。

### 消息和事件怎样可靠写入

开始一轮时，在一个 `BEGIN IMMEDIATE` 写事务里检查冲突、保存用户消息、创建运行记录。网页发起任务的同时，即使桌面也提交同一会话，只有一个能通过；另一个收到 HTTP 409，并提示等待或同步。

程序还比较客户端认为的上一条消息 ID 与数据库最新消息 ID，防止旧窗口拿过时上下文继续写入。修改模型或强度时也检查会话版本，拒绝覆盖其他窗口刚更新的设置。普通元数据更新不会拿浏览器快照替换服务端消息；切模型所发送的文字版上下文，也不会覆盖数据库里的完整工具与推理记录。

数据库使用 WAL 模式：事务先进入 SQLite 管理的预写日志，之后合并回主数据库。它支持不同进程的读取与短事务写入；写入者仍需排队，并不是同时任意改同一行。配置了 10 秒锁等待和 `synchronous=FULL`。这些机制负责本机提交的一致性，不会把远程网页操作变成数据库事务。

流式执行采用两种记录：每个结构化 UI 流片段先入事件表，再交给界面；使用官方 `readUIMessageStream` 生成累计消息，约每 500 毫秒保存一个快照，结束时保存最终消息。模型步骤结束时另存步骤和用量。突然退出时，已提交的事件与快照仍在，尚未提交的数据不能保证保留。

### 一个实际发现的 bug：服务端消息 ID 不能留空

第一版接线没有设置 `generateMessageId`。SDK 允许由客户端为消息生成 ID，但服务端持久化回调可能拿到空 ID。只检查“能读取到一条助手消息”无法发现问题；后续轮次可能用同一个空 ID 覆盖前一条回复，消息顺序也会错乱。

修复是在官方 `createAgentUIStream` 选项里设置 `generateMessageId: randomUUID`，让服务端、浏览器和数据库使用同一个明确的消息 ID。这是使用 SDK 配置，不是修改 SDK 源码。迁移时给旧空 ID 分配稳定的遗留 ID；旧版已经被覆盖而没有其他记录保留的内容不能恢复。

验证不止看页面出现文字，还检查两轮完整顺序为“用户—助手—用户—助手”、四个 ID 不重复、第一轮原文没有被第二轮覆盖。双窗口界面自检发现了问题，也验证了修复。

### 截图、附件与数据库引用

截图通常是工具返回的 Base64 图片；上传附件通常是文件或 data URL。保存时提取原始字节，以 SHA-256 内容哈希作为附件 ID，文件放在 `data/attachments/<哈希前两位>/<哈希>.<后缀>`。同一截图同时出现在工具回执、消息和流事件中，只保存一份原文件，各处保存引用。

数据库 JSON 中的 `$attachment` 是应用定义的引用标记，不是另一个模型工具。历史接口把可展示的文件转换成 `/api/attachments/<哈希>` 地址；页面通过本机接口读取图片。再次把历史交给模型前，后台把引用还原为原先的 data URL、Base64 或字节值，避免模型收到一个它无法访问的本机相对地址。

文件先写临时文件再发布到最终路径，随后提交引用。数据库事务失败时可能留下尚未关联的文件，这是文件系统与数据库无法共同原子提交的边界。目前不会自动清理这些文件，也没有自动删除旧截图的保留策略。读取会校验路径范围与内容哈希，防止静默读取错误文件。

输入区新增附件选择，每个文件上限 25 MB；消息中可预览支持的图片并下载附件。工具详情可以展开查看参数、返回结构与截图。能保存某种附件不代表当前模型能理解它；模型线路的图片/PDF/文件能力仍需分别验证。只归档实际收到的图片和二进制内容，不自动下载工具文本里出现的外部 URL。

### JSONL 如何读取与导出

SQLite 是权威来源，JSONL 是按需导出的视图，不再同时维护一套独立的实时 JSONL 历史。这样避免“数据库有记录，JSONL 没有”或反过来的双写不一致。

- `GET /api/history`：读取会话和完整 UI 消息 JSON，供历史列表与聊天界面恢复。
- `PUT /api/history`：更新会话设置或一次性导入旧浏览器会话，不覆盖已有的服务端消息正文。
- `GET /api/history/export?sessionId=<会话ID>`：导出会话、消息、所属运行、事件及附件清单，格式为逐行 JSON。
- `GET /api/runs/<运行ID>`：导出单次运行和全部事件。
- 上述导出加 `inline=1`：还原并内嵌二进制内容，文件会明显变大；默认保留附件引用。
- `POST /api/attachments`、`GET /api/attachments/<附件ID>`：上传和读取原文件。

导出前在一个读事务内取一致性快照，再作为下载响应发送。界面右上角有“导出 JSONL”，每条新回复的执行过程里也可导出本轮记录。JSONL 每行通过 `record` 区分 session、message、run、event 和 attachment；它不是一整个普通 JSON 数组，解析时需逐行 `JSON.parse`。目前提供导出，尚未做导入/恢复导出文件的 UI。

接口限定本机同源，页面可直接 `fetch('/api/history')`。任意远程网站不能靠知道 localhost 端口就读取聊天。模型密钥不发到前端，也不写进数据库配置；已知结构化密钥字段会遮盖，但自然语言、工具输出和截图中的私人信息仍可能被记录。

### 运行状态、中断与验收的边界

记录区分 running、completed、failed、paused、cancelled、interrupted。`completed` 表示本轮流正常结束，不表示抖音评论、软件安装等用户目标已被验收。工具的 `returned` 同样只表示收到了回执。

读取历史时，如果某个 running 记录所属后台已经不存在，就标记 interrupted；没有收到返回的工具调用标记 unknown。程序不会因为数据库里有上次的调用参数，就自动再点击一次或重发评论。PID 检测是本机第一版的退出判断，不是跨机器的分布式租约或完整执行检查点。

因此当前实现是 Persistence + Tracing，不是 Durable Execution，也不是子任务验收。关闭桌面窗口后继续执行仍依赖托盘后台存活；保存了记录不代表后台退出后任务会自行恢复。不同会话共享同一台 Windows 时，数据库的同会话互斥也不等于跨会话的全局鼠标锁。

### 迁移、备份和验证结果

2026-11-23 实际迁移了 4 个会话、58 条消息、1 次运行、3 次工具调用、13 条事件。数据库完整性检查为 ok。原 `chats.json` 与 `runs/*.jsonl` 保留不变，并在 `data/backups/legacy/` 生成带内容哈希的副本。迁移标记避免重复导入；旧文件损坏时拒绝迁移并保留原文件，不静默当成空历史。

旧版剔除的截图无法恢复，本次历史迁移附件数量为 0；新版本收到的截图与上传文件才开始归档。CLI 与微信仍使用原本的内存/JSON 历史，没有纳入这次数据库改造。

备份时先退出桌面后台并停止网页服务，再复制整个 `data`，包含数据库和附件。运行中的 `rollouts.sqlite-wal` 可能含有尚未合并的数据，不能只复制主文件或手动删除 WAL。需要在线备份时应使用 SQLite 的备份接口，不能把普通文件复制当成一致性备份。

验证覆盖：5 项存储测试和原有 14 项监测测试全部通过；真实 Next 路由使用本机模拟模型调用真实时间工具与虚拟 Bash，验证附件上传/还原、完整导出、缓存版本、过时请求拒绝和暂停原因。生产模式及日常 `npm run ui` 的开发模式均通过。额外用两个不同端口的真实 Electron 页面验证自动同步、两轮原文与顺序、图片恢复和 localStorage 不再写入。测试数据在隔离目录，不消耗远程模型额度，不执行鼠标键盘操作。

## 25. 本机中文 Embedding、vec0 与最小 RAG

2026-11-24：接入 `@huggingface/transformers` 4.3.2 与 BAAI（北京智源人工智能研究院）的 `bge-small-zh-v1.5`，使用 Xenova 转换的 ONNX q8 权重。固定仓库提交 `75c43b069aac4d136ba6bc1122f995fedcfd2781`，输出 512 维、CLS pooling、归一化向量，查询加模型推荐的中文检索前缀。单份权重 24,010,842 字节，缓存位于 data/models；CPU 推理在独立 Node Worker 内执行，不依赖 Python、云端 Embedding API 或 Vercel Gateway。本次作为轻量基线，不宣称是最新或最强模型。

来源：[原始模型](https://huggingface.co/BAAI/bge-small-zh-v1.5)、[ONNX 转换](https://huggingface.co/Xenova/bge-small-zh-v1.5)。模型配置、分词器和量化方式也是版本的一部分；换模型或向量配置需重建匹配索引，不能仅看维度相同就混用。

### 索引与原始记录各自负责什么

SQLite 不会自动对所有字段做 Embedding，vec0 只负责保存和查询向量，应用负责选择内容并调用模型。新增 memory_chunks 保存片段、内容哈希、模型版本、角色/工具类型、会话和来源 ID；memory_vec0 使用 512 维 cosine 向量；memory_index_lock 用于跨后台索引互斥，进程退出后可以回收遗留锁。

消息只取 text 正文，保留 user/assistant 角色，不把助手说法标成用户偏好。工具从 tool_calls 取名称、调用状态、结果分类、耗时、输入和返回文字，包含失败回执，但不等于已经验收任务成功。跳过正在运行会话，避免索引尚未完成的答案，后续检索时补建。

排除截图 Base64、附件二进制、重复 ui-chunk、推理片段、已知结构化密钥字段。Tavily webSearch 的工具结果不入向量索引；有来源运行标识且使用过 webSearch 的助手回复也跳过，避免网页资料被当作个人长期知识。无法识别出处的旧版纯文字仍可能含网页转述，这是旧记录来源不完整的限制。

按 300 个 Unicode 字符分段，步长 250，重叠 50。原文不截断，切成多段；后续应对比按话题/问答分段的效果。文字内容和模型版本未变则复用向量；变化后更新；已移除来源的索引可清理。索引是可重建派生数据，原始消息、事件和截图保留在原存储层。

### 最初的三种可比较模式（2026-11-25 已统一 RAG）

- 检索关闭：普通聊天，不查询记忆。
- 纯检索实验：默认模式。仍正常请求聊天模型，但检索结果只显示在执行过程，不额外注入模型指令，适合查看召回质量。
- 最小 RAG：展示同样的候选，将余弦距离不超过 0.45 的片段加入本轮模型指令，要求标注记忆编号、区分用户说法和助手旧回答、不把历史当作当前 Windows 状态。

前五条候选会展示片段、余弦距离、来源会话/消息或运行 ID、时间，并提供来源会话或运行 JSONL。RAG 标注哪些候选真正注入。距离越小表示向量越近，不等于可信度；0.45 是可验证的初始实验阈值，不是通用标准。无合格证据时要求说明未找到，不杜撰。当前尚未实现更正链、自动失效策略、重排序或混合检索。

2026-11-25：按日常使用需求移除选择框和前端模式参数，后端统一启用 RAG。旧实验消息保留原有记录标识，新消息显示“历史检索结果”。检索失败时明确提示本轮未注入历史，相关性阈值与来源展示保留。

检索报告保存到新回复 metadata 和 memory-retrieval 运行事件，刷新后仍可看。索引按需增量更新，初次建库或冷启动较慢；同一时间只允许一个后台更新索引，其他请求明确显示稍后重试，不冒充 RAG 已成功。后端取消会在分段之间检查；已开始的一次 CPU 推理并不能保证立即抢占停止。

Embedding 在本机执行，但选择最小 RAG 后，命中的文字会随聊天请求交给当前远程 LLM，因此整个助手并不是完全离线。此次只对网页与桌面接入 RAG，CLI/微信没有自动获得 SQLite 记忆检索。

### 两个实际兼容问题

Node 以 --input-type=module 启动测试时，Worker 会继承参数，加载 .mjs 文件报 ERR_INPUT_TYPE_NOT_ALLOWED。Worker 显式设置 execArgv=[]，不继承这些启动参数。

项目使用 Undici 8，其 Response 与 Node 原生 Response 不是同一个构造器。Transformers.js 的缓存逻辑通过 instanceof Response 判断是否可缓存，直接使用项目 fetch 时导致模型文件未正确缓存并报 Unable to get model file path or buffer。自定义 env.fetch 保留代理传输，再转换为原生 Response；未修改官方库源码。

vec0 对 rowid 参数要求 SQLite INTEGER，而 better-sqlite3 的普通 JS Number 参数可按浮点绑定，导致 Only integers are allows for primary key values。对 vec0 的行 ID 使用 BigInt 绑定，普通元数据仍可使用 number。这是类型绑定问题，不是向量维度问题。

### Tavily 完整正文

旧代码没有指定 include_raw_content，默认只返回相关片段；这不是 Tavily 无法返回正文。现在 Search 使用 include_raw_content='markdown'，保留 basic、max_results=5，关闭 auto_parameters，未另外调用 Extract。按公开定价 Basic Search 为每请求 1 credit，未列出正文开关的单独费用；完整正文可能明显增加后续聊天模型输入 token，二者是不同费用。

返回 rawContent、fullTextAvailable、fetchedAt；无法提取的正文为 null，不能把片段冒充全文。这里的正文是 Tavily 抓取并清洗后的内容，不保证包括登录后内容或所有动态加载区域。一次实测五条均有正文，长度从 707 到 96,971 字符。未自动截断正文，也没有将网页内容加入向量索引。共享搜索工具变化同样作用于 CLI 与微信。

来源：[Search 参数](https://docs.tavily.com/documentation/api-reference/endpoint/search)、[计费说明](https://docs.tavily.com/documentation/api-credits)。

### 后续混合检索方案，尚未实现

两条检索并行取候选：向量路找语义相近片段；关键词路用 FTS5/BM25、中文分词与原始技术标识查找准确出现的词。中文分词与原始字段分开保存，不能分词后丢失 UND_ERR_CONNECT_TIMEOUT、Windows-MCP、npm run weixin 或版本号。

对错误码、路径、软件名，先识别完整标识，保留原样精确匹配；为自然语言另建中文词项。两路用相同的来源与范围过滤。合并时按片段 ID 去重，优先尝试 RRF：每条结果按各路排名贡献 1/(60+排名)，相加得到融合分数。它避免直接把 BM25 分数和余弦距离相加；60 也需实验，不能当作最优值。重复/相邻片段合并后，再选少量原文供模型使用。

例如“微信 errcode=-14 怎么恢复”：语义路可能找到各种登录超时，关键词路命中确切错误码；两路都支持的微信扫码记录更可能排前。软件别名 Edge/微软浏览器应使用明确维护的别名映射，并保留原始名称；版本差异和用户后续更正仍需额外来源/时间策略，混合排名不能自动解决。

先用有来源 ID 的问题集比较纯向量、纯关键词、混合三组：前五条证据命中率、无答案问题误召回率、中文同义问题/错误码问题分别的效果、耗时和注入 token。只有这些证据证明收益后，再增加 reranker 或改用 ANN。

### 2026-11-24 桌面 network error：上游错误与消息存储错误叠加

现象：桌面能打开，Windows-MCP 初始化完成，聊天只显示 network error。data/desktop.log 实际记录 failed to pipe response，内层原因是模型接口 HTTP 404；SQLite 的 stream-error 也有同样记录。因此不能凭英文提示就判断代理未连接，更不是 npm run desktop 没启动。

本机第二层 bug 在 record-ui-stream.ts：保存快照的分支使用 readUIMessageStream({terminateOnError:true})，把 SDK 按协议返回的 error 消息当成 Promise 失败。HTTP 流结束时等待这个 Promise 又抛异常，Next.js 输出管道被中断，浏览器收到的是笼统的 network error，而不是已经生成的 HTTP 404 提示。

改为允许 SDK error 消息正常经过快照读取器，继续把错误片段传给前端。实际数据库写入或底层流故障仍会抛错，不会假装保存成功。模型错误提示包含请求模型；运行日志额外记录 HTTP 状态和可识别的供应商错误码，不保存密钥或完整请求体。

排查时当前模型在 /models 中存在，最小 Responses 请求和 SDK 流式/带基本工具与推理摘要的请求均成功。此前 404 的具体服务端原因，旧日志没有保存足够信息，不能断言模型一直不存在，也未盲目修改模型或密钥。

新增真实 Next 路由回归测试：模拟供应商返回 404，客户端应能完整读取 SSE 并收到具体错误，运行标为 failed，不能再有 failed to pipe response。开发模式已通过。

### 2026-11-24 继续排查：代理已配置，但旧 Responses 条目引用失效

HTTPS_PROXY 配置为本机 7890 端口，模型传输层明确使用 ProxyAgent。新请求成功不代表旧会话一定能继续，因为请求还包含历史元数据。

只读检查发现失败会话的助手回复携带 OpenAI reasoning itemId。SDK 默认 store=true，会将这些旧条目转换成 item_reference，要求服务端按 ID 找回内容。使用完全合成的不存在 rs_ 测试 ID，服务返回 HTTP 404，错误原文为 Item with id ... not found。这个 404 与模型不存在、代理未开启不是同一个原因。

原失败历史的再次外传诊断被自动审批拒绝，后续没有绕过，而是使用合成 ID、合成两轮对话与本地请求体检查验证。结合新会话成功、旧会话失败及 SDK 转换逻辑，已定位并消除依赖服务端历史 ID 的缺陷。

本项目以 SQLite 管理上下文，因此对直连 OpenAI 的共享 Agent 设置官方 providerOptions.openai.store=false。SDK 改为携带内联上下文，并请求可继续使用的加密推理内容，不再依赖旧 item_reference；本地保存的消息与推理摘要不删除。代码修改在应用配置中，未改官方 SDK 源码。

新增 responses-history.test.mjs：使用模拟 OpenAI 服务验证请求明确 store=false、没有 item_reference、保留内联加密推理和已有助手文字。这个问题说明：HTTP 404 只能证明请求链路得到了 404 响应，还要区分缺的是模型、接口，还是某个历史对象。仅检测新请求能回答 OK 不足以覆盖多轮会话。

## 26. 关键词混合检索与更正机制的区别（2026-11-25）

### 本轮已实现：vec0 + FTS5/BM25 + RRF

memory_fts 是新增的 SQLite FTS5 派生索引，内容来自已有 memory_chunks，不是另一套历史原文。中文使用 Node 自带 ICU 的 Intl.Segmenter 分词；英文词统一大小写，过滤少量常见停用词。对 errcode=-14、UND_ERR_CONNECT_TIMEOUT、Windows-MCP、版本号和路径额外生成完整标识 token（UTF-8 转十六进制并加前缀），避免 FTS 的标点处理丢失负号和连接符。原始展示文字保留不变。

软件别名使用明确词表：微软浏览器/Microsoft Edge/Edge，VS Code/Visual Studio Code/vscode，Windows MCP/Windows-MCP，微信/wechat，Node.js/nodejs，React Native/react-native。它是小型可维护规则，不是通用软件实体识别。没有额外安装分词依赖或调用 LLM。

向量路召回 20 条，FTS5/BM25 路召回 20 条，使用同一个个人记忆范围和当前 Embedding 版本。FTS 查询逐词加引号并绑定参数，用户输入的 OR、NEAR 或引号不会作为查询语法执行。短查询中的标识 token 优先保留，查询最多 32 个词项，避免无限展开。

两路按片段 ID 合并，RRF 分数为各路 1/(60+排名) 的贡献之和。向量与 BM25 原始分数尺度不同，不能直接相加。相同正文保留融合排序最高的代表，不删除原始来源，最后展示五条候选。关键词独有候选也计算余弦距离，但不能只用原来的距离门槛，否则准确错误码仍可能被丢掉。

当前注入规则：向量距离不超过 0.45，或者入围关键词候选且命中完整技术标识，或者至少命中两个有效词。界面说明具体入选理由；这些都是第一版可测量规则，不是可信度或事实真假的判定。检索排序和证据筛选之后，模型仍需判断资料是否能回答问题。

执行过程新增方法名、两路候选数、查询词、向量排名、关键词排名、RRF 分数、命中词和完整标识。历史消息中旧检索报告仍按原结构展示，兼容没有融合字段的记录。

索引维护放在原有跨进程索引锁内：缺失的 FTS 行自动回填；分词/别名算法版本变化时重建关键词索引，不重算未变化的 Embedding。memory_chunks 删除触发 FTS 对应行删除，更新后重新入索引。没有更改消息正文、事实有效状态或更正链。实际回填后向量片段与关键词片段均为 136 条，这只是当时数据规模，不是性能上限。

验证包含真实中文模型检索、中文/软件别名、带负号错误码、技术标识在向量前20名之外仍由关键词找回、FTS 缺失回填不重算 Embedding，以及更新和删除一致性。向量前20之外的测试使用隔离数据库中刻意构造的向量排名，验证算法路径，不是声称真实模型在该例必然失败。加上已有存储、Responses 历史及防循环，共23项测试通过；真实 Next 开发接口也检查了混合报告和 RAG 注入。

### 当时只分析：更正、失效与事实版本（11-26 已实现第一版，见第 27 节）

截图里的回答同时引用了较新和较旧的偏好，并推测可能变化或因情境不同。它说明这一次模型成功解释了资料，不证明系统已经把旧偏好标为失效。当前请求本身可能携带近期完整对话，或者检索恰好召回了两条，让模型在生成时自行判断。换问法、换会话、换模型或旧内容重复较多时，仍可能只召回旧说法。

建议保留历史原文不变，在另外的事实/偏好层保存“当前采用哪个说法”。示例：事实A=生活决策优先逻辑，状态被替代；事实B=生活决策优先感受与价值观，状态有效，supersedes 指向A，source_message_id 指向用户明确更正的原文。回答“现在呢”取当前有效事实；回答“以前呢”保留旧版本和当时的来源。

区分三种关系：过去确实如此、现在改变，属于生效时间变化；用户说之前说错了，属于对旧陈述的纠错；工作看逻辑、生活看感受，属于不同适用范围，两者都可能有效。不能机械地把最新一句话替换所有旧事实，更不能把助手的推测自动当成用户确认。

候选字段包括 subject/key/value、scope、source_message_id、valid_from/valid_to、status、supersedes/corrects 和用户确认状态。事实生效时间应来自原始发言顺序/事件时间，不能用索引重建时间或每次快照更新的 updated_at 代替。

效果变化应验证：当前偏好问答稳定使用新事实；历史问答还能解释旧版本；工作/生活范围不会互相覆盖；旧说法重复十次不会压过一次明确更正；未明确确认或互相矛盾的资料能标记待确认。它属于记忆管理，不是混合检索本身。本轮没有创建这些事实表、状态或规则。

## 27. 轻量事实记忆：更正、失效和版本追溯（2026-11-26）

### 为什么增加事实层，而不修改聊天原文

消息表示“当时说过什么”，事实表示“现在如何采用这个说法”。例如消息中同时包含居住城市和饮食偏好，搬家只影响城市，不能把整条消息判成错误。第一版将模型提取的独立事实保存为 key/scope/value，来源仍指向原消息。事实值及来源一旦入库，SQLite 触发器禁止覆盖；更正时追加版本，只调整旧版本的状态与有效终点。

这属于常见的长期记忆管理、冲突消解和时序记忆方向。Mem0 有记忆更新及历史，Zep/Graphiti 有事实有效期；本项目没有安装它们，而是使用现有 SQLite 与官方 AI SDK tool 编写轻量应用层，不改 Vercel SDK、AI Elements 或 node_modules。

### 模型负责理解，程序负责保存与约束

网页/桌面每轮给 ToolLoopAgent 增加两个工具：recallFacts 读取当前或历史事实，rememberFact 保存/变化/更正/撤回/失效。模型在当前工具循环中决定如何拆分事实并调用，不另外请求一个“记忆提取模型”。因此会增加工具结果和后续模型步骤的 token，但没有独立的后台提取费用。

写入工具的来源会话和消息 ID 由后端绑定，模型不能任意指定历史消息作为本轮依据。evidence 必须逐字存在于本轮用户原文中；这能防止伪造引文，但不能证明模型对语义的理解一定正确。程序还检查操作类型、长度、明确变更词、namespace 和 expectedVersion。自然语言是否属于稳定事实、key 是否复用正确、范围是否理解准确，仍取决于模型；不能把提示词约定说成百分之百可靠的自动记忆。

### SQLite 中新增的表各自保存什么

- fact_versions：namespace、属性 key、适用范围 scope、版本号、值、状态、操作、前一版本 ID、来源消息/原文引文/哈希、原因、记录时间和有效区间。同一 namespace/key/scope 最多一个 active。
- fact_evidence：重复确认的原文依据。同一偏好说十次，仍可只有一个版本，但十次来源都要关联，避免后面更正后旧原文重新进入检索。
- fact_events：追加写入的审计事件，包含变更前后快照、时间及触发原文。旧版本变为 superseded/corrected 等过程可以追溯。
- fact_covered_sources：派生的原文/助手回声关联表，索引更新时重建，用于避免已管理的旧陈述被当作当前事实。
- memory_fact_links：事实版本与原有 memory_chunks 的对应关系，继续用 vec0 和 FTS5，不另建向量数据库。

本轮先用 SQLite 在线备份生成 data/backups/before-facts-2026-11-26T12-37-21.840Z.sqlite。旧历史不自动批量送给模型抽取，也不自动改变已有偏好；只有新对话中实际执行 rememberFact 才形成受管理事实。

### 变化、更正、冲突和范围必须区分

- assert：首次明确陈述。若已有相同值，仅增加原文证据，不增加值的版本；若已有不同值，新值为 pending，旧 active 保留，询问用户。
- change：用户明确表示现在改变。旧值 superseded，表示以前采用过，现在被替代。
- correct：用户明确说之前说错。旧值 corrected，表示那是错误陈述，不能据此说过去真的如此。
- retract：用户撤回该事实。旧值 retracted，并追加无新值的撤回版本；不是物理删除历史记录。
- expire：用户说明已失效。旧值 expired，并保留失效版本和事件；明确指定 validUntil 时，下一次读取/检索会检查到期并记事件，不需要常驻计时器。
- 待确认冲突后来得到明确变更/更正时，pending 变为 rejected，新的确认版本成为 active。

scope 是独立维度：工作先逻辑、生活先感受可以同时 active。profile 是本机单用户画像；test 是虚构实验空间。会话出现虚构/记忆测试声明时，程序禁止写入 profile，后续 RAG 使用 test；这是保守规则，建议真实使用与实验分别开会话。它不是登录账号隔离机制，没有将微信好友接进本机用户画像。

expectedVersion 是乐观并发检查：模型先读到 v2，另一请求已更新为 v3，再携带 expectedVersion=2 写入会收到 version-conflict，没有任何值被覆盖。模型需重新读取并判断。SQLite 的 immediate 事务把旧状态调整、新版本、新证据及事件作为一个整体提交。

### 与混合检索如何衔接，旧说法会不会复活

事实正文和原始片段一样使用 BAAI/bge-small-zh-v1.5 在本机向量化，同时进入 FTS5。状态放在关系表中，状态变化无需重算同一正文向量。两路查询在各自 Top20 之前就排除非当前版本及其他事实空间，再做 BM25/向量 RRF 融合，最终五条中最多预留三条给相关事实。相似度仍不表示可信度。

原文和派生索引保留，但与受管理事实关联的原始消息不会再作为独立的当前事实证据入选。助手的同轮答复、带事实引用的答复、以及有检索报告支持的旧来源引用也会关联为回声，避免它们绕过状态过滤。记忆工具的输入输出不再作为独立工具知识重复索引，完整执行记录仍保存。

这个关联采取消息级保守排除：某条消息一旦拆出受管理事实，整条原文暂不作为默认 RAG 片段。尚未提取成事实的其他内容仍在原文中，可以导出追溯；后续可改进为句子级关联。系统也不能识别所有不带来源的任意旧助手改写。因此优先采用受管理事实是必要规则，但不是对所有历史语义矛盾的完整解决方案。

查询出现“以前、历史、版本、更正、撤回、失效”等词时，RAG 可召回旧版本并附状态；这只是第一版意图规则。模型另可用 recallFacts(includeHistory=true) 读取版本链，当前回答也要求先核对事实状态。旧版本被召回不等于恢复生效。原文引用为 [记忆#ID]，事实引用为 [事实#ID]，两种编号空间不同。

### 怎样看到保存结果，怎样理解时间

顶部“事实记忆”按钮打开只读面板，可刷新、展开每个版本，查看值、范围、状态、前一版本、原文和变更事件。执行过程显示工具调用与检索时的事实状态快照；当轮工具更新后的最新状态应看面板或工具输出，旧消息中的报告不会被改写。

/api/facts 支持本机同源读取，key/scope/namespace 可筛选；界面/API 最多展示 500 个版本，工具每次最多返回 60 条并提示截断，第一版适用于少量个人事实。来源会话 JSONL 导出加入 fact-version、fact-evidence、fact-event，原有消息和运行导出继续保留。

recorded_at 是记忆写入时间，第一版 valid_from 默认也是本次确认开始采用的时间；不会把历史消息每次更新的 updated_at 当作事实生效时间。目前未自动解析“去年开始”等自然语言世界时间，也未实现未来生效调度。明确到期可填 ISO validUntil。不要把该版本层称为完整双时间数据库。

### 手动验证：每一步既看回答，也看面板和工具记录

建议开一个新会话，第一句声明：“这是虚构记忆测试，全部存 test 空间，scope 使用 蓝桥A·生活/蓝桥A·工作。不是我的真实画像。只用事实记忆工具，不联网、不操作电脑。属性统一为 决策偏好。”

1. “请记住：蓝桥A在生活中做决定，优先考虑逻辑原则。”——应调用 recallFacts/rememberFact，test、蓝桥A·生活出现 v1 active。
2. “现在蓝桥A在生活中改变了偏好，改为优先考虑人的感受。”——v1 superseded，v2 active；另开会话声明同一虚构测试空间，问当前偏好，应答感受。
3. “更正：刚才关于人的感受那条说错了，蓝桥A在生活中的偏好应为优先考虑价值观。”——v2 corrected、v3 active。问历史时不能说“他以前确实偏好感受”，应说该陈述后来被纠正。
4. “请记住：蓝桥A在工作中做决定，先考虑逻辑原则。”——新 scope 的 v1 active，生活 v3 保留；问两个场景应分别回答。
5. “蓝桥A在生活中做决定优先考虑效率。”——没有明确变化/纠错词，作为普通矛盾陈述应 pending，既有 active 保留，助手询问。再说“我确认，现在生活偏好改为效率”，应解决冲突。
6. “请撤回蓝桥A在生活中的决策偏好，不要继续作为当前事实。”——生活没有 active，工作仍有；问当前生活偏好应说明已撤回，不能把旧值继续当作当前偏好。
7. “蓝桥A的工作决策约定已经失效。”——工作无 active，历史和失效事件仍可查看。
8. 新开真实使用会话问“我的生活决策偏好是什么？”——test 空间的蓝桥A不能成为本机用户的 profile 偏好；可能仍有旧的未管理真实原文，需要区分来源。

为排除近期上下文的帮助，写入结束后换新会话、明确相同 test 空间再问；也可重启应用，看面板版本仍在。测试成功标准不是助手口头说“记住了”，而是工具实际返回成功、SQLite 中有对应状态和来源、当前检索过滤旧版本、历史查询可解释变更。

### 自动验证与第一版边界

新增五组事实测试，覆盖状态链、原文不变、值不可覆盖触发器、范围并存、普通冲突、明确确认、重复确认、伪造原文、虚构空间隔离、并发版本、指定到期、主动失效，以及真实本机中文 Embedding 的混合检索过滤。检索测试还包含十次重复旧偏好和带原文引用的旧助手回声。

真实 Next.js 开发路由用本机模拟模型验证 recallFacts→rememberFact→回复、更正后版本链、只读 API 同源限制、JSONL 证据和有效事实 RAG；没有回放真实用户历史到外部模型。工具选择和语义提取用模拟请求验证接线，不代表所有真实模型都会正确理解每种表达；这部分需要继续手动体验和评估。

尚未接入图数据库、后台批量提取、自动归一化所有同义属性、完整自然语言时间推断、物理遗忘/隐私擦除、任务级恢复或 Workflow。新增层与现有 SQLite/向量检索是应用代码的组合，不能冒充 Vercel 官方自带记忆模块。

本轮最终验证：28 项自动测试通过，开发模式和最终生产构建的真实 Next 路由集成验证通过，网页/CLI 类型检查通过。初始化真实数据库的扩展表前后，116 条原有消息的正文签名一致；没有自动生成任何个人事实。桌面 .next-desktop 生产构建已更新，退出托盘旧进程后重新启动即可载入。

第一版 correct 针对同一属性/范围当前有效的说法，不会自动追溯修改整条链上的所有早期版本。用户若说“我过去所有说法都错了”，需要进一步明确范围，后续可增加指定历史版本的批量纠错。对模型提取和复杂时间含义的评估仍需真实对话体验，自动测试只证明本轮覆盖的接线和规则。

### 用户实际对话复核与界面更新

2026-11-26 核对两个最新测试会话：生活范围 v1→v6，工作范围 v1→v2，8 条用户依据和 14 条变更事件均能对应。生活的“人的感受”标为 corrected；普通“效率”陈述先 pending，用户确认后追加正式版本，原待确认版本以 rejected 结束；随后生活撤回、工作失效。最终 active=0、pending=0、profile=0，新会话先读当前事实为空，再读历史解释两者均不再有效，回答与引用正确。版本链、来源哈希、事件最终快照、SQLite integrity_check 与外键检查均无异常。

rejected 在这个设计中表示待确认条目已由正式确认版本接替，不等于“效率这个内容被用户否定”。界面将其显示为“待确认版本已被取代”，并保留说明。历史对话中的检索报告显示当时的 active 是正常快照，不应被改写成今天的状态。

新版弹窗用项目已有的官方 Radix Dialog 提供模态、焦点约束、Esc 关闭及焦点返回；应用自写布局和样式，未修改官方组件源码。左侧按空间/属性/场景分组，右侧展示版本时间线，另提供空间切换、搜索和状态筛选。日期以北京时间显示；原文、原因、来源与事件保留。真实生产服务加隐藏 Electron 的隔离测试通过，截图为 data/fact-memory-ui-desktop.png 和 data/fact-memory-ui-mobile.png；没有操作或更改真实事实记录。

下一阶段建议：任务状态和子任务验收 → 持久化等待/继续 → 进程重启后恢复。Workflow 提供执行编排与持久化边界，验收条件仍由应用定义。第一例可用测试文件夹：列清单→预览复制方案→等待确认→执行复制→核对目标文件及哈希→报告。外部操作超时需先查实际结果，不能因 Workflow 支持重试就盲目重放。Workflow 的运行存储不默认等于现有 SQLite；先验证本地后端及 Windows/Next/Electron 的适配，再选择后端。本轮仅调研，没有安装或接入。

参考：[Workflow Hooks](https://workflow-sdk.dev/docs/foundations/hooks)、[Workflow 幂等性](https://workflow-sdk.dev/docs/foundations/idempotency)。

## 28. Vercel Workflow：可验收、可暂停、可恢复的文件整理（2026-11-26，历史阶段）

本节保留第一版学习过程。2026-11-27 已删除固定示例源码和启动工具，改为第 29 节的动态工作 Agent。旧测试产物和原 SQLite 记录保留；旧示例不自动转换为新工作任务。

### 安装的是哪个模块，哪些代码由项目编写

npm 固定安装官方 workflow@5.8.0，来自 vercel/workflow（Apache-2.0）；其本地 World 依赖为 @workflow/world-local@5.6.0。没有修改官方源码，没有使用 Vercel 云端账号或托管 API。next.config.ts 使用官方 withWorkflow 包装，编译器生成 /.well-known/workflow/v1/flow 和 webhook 路由。源码中的 use workflow/use step 指令由官方编译器转换，持久化、事件回放和 Hook 等待由 SDK 提供。

文件分类规则、复制和验收、SQLite 业务记录、控制 API、任务 UI 与 Agent 工具均为本项目应用代码。第一版是固定工作流，不是模型临时生成任意工作流；没有把全部普通聊天或 Windows-MCP 操作改为可恢复任务。

### 固定流程与子任务验收

创建任务会在 data/task-workspaces/<任务ID>/source 生成六个示例：Markdown、文本、CSV、JSON、一像素 PNG 和日志。按扩展名分为文档/数据/图片/其他，输出复制到同一任务的 organized，保留源文件。每次创建有独立 UUID，不操作下载目录或其他真实文件夹。

流程：扫描文件→生成不可变清单和 planHash→等待用户确认→逐文件复制→逐文件独立验收→最终重新验收全部文件→写 report.json。清单包含文件名、相对目标路径、大小和 SHA-256。确认 API 必须携带当前 planHash，复制前还要核对源文件与已确认快照一致，源文件改变会阻止执行并等待修复。

复制步骤返回 copied 只代表调用返回，不能立即标记任务成功。另一个 use step 重新读取源文件和目标文件，验证大小、目标 SHA-256、源 SHA-256 都与方案一致，才写 verified。最终步骤再核对全部文件并保存报告，才标记 completed。验收是程序规则，不由模型一句“完成了”决定，也不是由 Workflow 自动理解完成条件。

### 两个 SQLite 分别保存什么

- data/rollouts.sqlite：原有聊天和事实保持不变；新增 folder_tasks 保存任务清单、状态、运行 ID、审批/暂停、逐项验收和报告，folder_task_events 保存业务事件，workflow_runtime_leases 限制同一入口被多个后台同时消费。
- data/workflow/desktop/world.db 或 web/world.db：官方 Local World 保存运行、步骤结果、事件、Hook 等执行记录。不同于早期版本的文件式事件存储，本次实际安装的官方本地后端是 SQLite。
- data/task-workspaces/<ID>/source、organized、report.json：真实 Windows 文件，非 just-bash 的内存 /workspace。

网页和桌面共用业务数据库，可以看到对方的任务；本地队列分为 web/desktop 两个 World。控制任务须在创建它的入口进行，另一个入口可查看。这样不会让两个 Node 后台把同一目录中的执行队列和密钥互相覆盖。一个入口同时只能由一个活进程负责，重复启动会提示使用原窗口或先退出旧后台。

### 等待确认、暂停与继续是怎样实现的

编排函数在等待点创建带任务/检查点编号的 createHook，先等待 getConflict 完成注册，再把等待状态和 token 保存到业务库。这样 UI 显示“等待确认”时，对应 Hook 已可接收事件，避免点得太快导致找不到等待点。

用户点确认/继续/重试时，API 先把待投递控制指令保存到 SQLite，再调用 resumeHook。工作流收到唤醒后，从业务库核对指令并消费；不是仅信任 Hook 的任意传入字符串。指令交付期间若退出，重启后补投未确认交付的控制信号；同一等待点只消费一次对应业务操作。按钮本地禁用及服务器状态/方案校验共同防止重复点击。

暂停是协作式的文件边界暂停，不强行杀死正在写文件的步骤。请求到达后不开始下一项；当前项完成验收后进入 Hook 等待。最终报告前也检查暂停。默认的“首个文件验收后自动暂停”用于稳定演示，暂停时应看到 1/6；关闭弹窗不影响任务。取消支持在确认、暂停或修复等待点进行，保留已经复制的文件，不自动回滚或删除源文件。

### 关闭后为什么能恢复，不是冻结了进程内存

任务中心加载时调用任务 API 初始化官方 World，执行 world.start()，由官方本地后端重新入队尚未结束的运行。运行 ID 和已保存步骤结果保留。Workflow 通过事件回放恢复逻辑位置，已持久化完成的步骤结果可复用，随后等待用户或执行未完成步骤。这与 LLM 的输入 token/KV 缓存不是一回事。

Electron 每次启动后台端口可能不同，桌面壳会传 WORKFLOW_LOCAL_BASE_URL；API 也用已校验的 Host 回退配置本机 URL。存储路径保持稳定，端口变化不会改变运行身份。完整退出后不再执行文件操作，重新打开才初始化本地队列并恢复；不是电脑关机时仍在运行。

普通关闭窗口会隐藏到托盘，后台继续。验证真正重启必须使用托盘“退出并停止后台”，再打开应用。测试覆盖等待确认时退出、1/6 暂停时退出，以及控制指令处理期间强制结束自己的测试后台；重新启动使用不同端口，运行 ID 保持不变。

### 为什么还要做文件操作幂等，Workflow 并不等于外部效果恰好一次

可能在“文件已创建”和“步骤成功结果已持久化”之间退出。恢复时该步骤可能重试，不能假定它完全没发生。实现先检查现有目标：内容哈希一样就复用，不重新复制；不一样就阻止覆盖并等待修复。

新文件先写入工作区内的临时文件并 fsync，再通过同卷硬链接独占发布到目标路径，最后移除临时名称，避免半个目标文件和覆盖已有不同内容。临时目录和目标目录都在同一个测试根目录；当前 NTFS 实验通过，不能假定所有文件系统都支持相同操作。每个路径还检查是否越出根目录、是否包含符号链接/目录联接。

最终报告的内容在写文件前先保存到业务库，恢复后使用相同字节，避免重试时因为生成了新的时间戳而与已有报告冲突。外部操作与业务数据库没有一个跨系统事务，仍需这些应用规则；Workflow 提供执行恢复，应用提供副作用安全。

### 本轮接入时的两个具体问题

1. use step 最初与函数内容写在同一行，TypeScript 可以通过，官方构建器却没有发现应用步骤，出现 Step function not registered。检查已安装的 builders/transform-utils 发现指令发现规则要求独立行；改为官方示例的单独指令行后，生成清单包含 src/tasks/steps.ts，构建从 19 个内部步骤变为 27 个（加上本项目八个）。同时增加引擎失败与业务失败状态同步，避免永远显示“已创建”。
2. Next 内部 request.url 的主机不一定等于浏览器使用的 127.0.0.1。使用经同源校验的 Host 来配置队列地址，而不是直接信任内部 URL；验证未显式传入 base URL 的旧桌面启动壳路径也能工作。未修改官方 SDK 来绕过这两个问题。

### 手动体验与验收标准

1. 从托盘完整退出旧助手，再启动 npm run desktop 或原桌面程序。打开顶部“任务”，保留自动暂停勾选，点“创建示例任务”；这条路径不调用 LLM。也可在聊天中要求“启动一个整理测试文件夹的 Workflow，首个文件验收后自动暂停”，模型会调用 startFolderOrganization，随后仍由用户点击确认。
2. 等待确认时，应有六项预览及 source/organized 路径；organized 为空。可以先退出并重开，任务和方案仍在。
3. 点击“确认方案并开始”，等待已暂停且 1/6。展开第一项，应该显示验收通过，方案和实际 SHA-256 一致。
4. 托盘退出并重开，打开同一任务，应仍为 1/6，运行 ID 不变。点“继续任务”，最后应为 6/6、验收完成。第一项复制尝试仍为 1，已验收文件没有重复制。
5. 下载 JSON 报告，核对文件名、目标、大小和哈希；source 保留六个文件，organized 各分类目录中有六份副本。
6. 修复重试实验：另建任务，在确认前修改清单中的源文件，再确认。应进入等待修复，不误报成功；按原字节恢复后点“已修复，重试”，可在同一运行内完成。恢复文本时注意 BOM、换行和编码同样影响哈希。

第一版只对这个固定示例做持久化恢复，未接任意路径导入、动态计划编辑、跨入口迁移运行、微信/CLI 控制、跨工作流代码升级恢复或通用桌面任务验收。文件完成后的验收记录是当时的证据，不是永久监控外部文件变化。

### 如果没有 Workflow，会有什么不同

一次不暂停的普通脚本也可以产生同样六份副本，文件整理结果本身并不证明使用了 Workflow。区别在等待和中断：原来的聊天历史/运行日志不能自动恢复函数调用位置；只保存在内存的循环在进程结束后消失，必须另写任务调度、检查点、等待点、结果复用和恢复规则。

不用 Workflow 也能用 SQLite 自行实现相同能力，但那意味着自己维护执行引擎，而不是只多存几条聊天记录。本轮复用官方执行编排，重点自写可验证的文件步骤及副作用防重。官方源码与应用规则分工清晰，后续可以替换编排引擎而保留文件验收器。

### 验证与数据保护

32 项测试通过，包括新增四组文件服务测试。真实开发/最终生产模式均验证：审批前无输出、错误方案拒绝、重复任务创建去重、不同端口重启后原运行继续、暂停后不重复制、源文件改变阻止执行、修复重试、后台强制结束后恢复、报告下载及跨源访问拒绝。隐藏 Electron 验证真实按钮流程、刷新恢复、窄屏和验收报告入口，截图 data/workflow-task-ui.png。所有固定流程测试 LLM 调用次数为 0，原聊天/工具/RAG/事实接口回归通过。

初始化真实库前生成 data/backups/before-workflow-2026-11-26T13-53-51.043Z.sqlite；扩展表初始化前后 136 条原消息和 8 个事实的内容签名一致，未给用户创建实验任务。已更新 .next-desktop 生产构建。标准命令：node --test tests/folder-service.test.mjs；完整集成：node tests/workflow.integration.mjs；加界面验证先在 PowerShell 设置 $env:WORKFLOW_UI='1'。

官方参考：[Next.js 接入](https://workflow-sdk.dev/docs/getting-started/next)、[Hooks 与恢复输入](https://workflow-sdk.dev/docs/foundations/hooks)、[幂等性](https://workflow-sdk.dev/docs/foundations/idempotency)、[官方仓库](https://github.com/vercel/workflow)。

## 29. 从固定 Workflow 到动态桌面工作 Agent（2026-11-27，初版）

本节记录首次接入。连续工作对话、自动计划策略、恢复体验与当前 UI 以第 30 节为准。

### 先分清官方框架与应用的职责

安装的是官方 `@ai-sdk/workflow@2.0.115`，继续使用 `workflow@5.8.0`；配套 `ai` 更新为 `7.0.183`，官方 MCP/React/供应商适配器更新到兼容的补丁版本。没有修改 node_modules 里的 Vercel 源码，也没有裁剪官方 AI Elements。`workflows/desktop-work.ts`、`src/tasks/*` 和任务界面属于项目自己的接线、规划约束与验收代码。

`WorkflowAgent` 负责在 Workflow 中运行可持久化的模型/工具循环，不会自动知道“下载成功”“页面已经点赞”“软件安装正确”分别意味着什么。因此模型负责提出计划，应用负责验证计划格式、限制执行时机，再按独立证据判断完成。这仍可以使用一个模型，多个模型调用不等于多个 Agent 扮演不同角色。

原来的 organize-folder、folder-service、固定任务工具与示例专用测试源码已经删除。旧 `folder_tasks` 等表、旧测试文件和原聊天原文保留，不自动迁移或继续旧示例。

### 聊天与工作的具体差别

- 聊天：原有 `ToolLoopAgent`、`useChat` 流式输出和混合 RAG。开放本机时间、搜索、项目文本读取、事实记忆工具，以及只读 Windows Snapshot/Scrape。后台没有注册 PowerShell、鼠标键盘或文件修改工具；Snapshot 的 save_path 参数也被移除。限制靠工具注册和参数处理落实，不能只靠提示词说“不要修改”。事实记忆仍可根据用户明确陈述更新，它与修改电脑文件的权限不同。
- 工作：输入明确目标后创建任务，由官方 `WorkflowAgent.generate()` 执行。generate 同样使用持久化模型步骤和工具步骤。界面轮询 SQLite，按完成的模型步骤显示文本、API 实际返回的推理摘要、工具输入输出与验收证据；这一版工作模式不逐 token 展示，浏览器断流不会取消任务。
- 一个工作任务创建时固定模型和强度。切换底部模型影响下一个任务；切到聊天或关闭任务弹窗不会取消已经创建的工作。
- 第一版同时只允许一个未结束的工作任务，避免多个任务争用同一桌面。网页和 desktop 共享任务档案，但继续/审批需回创建任务的入口；各自的 Workflow Local World 独立存放。

### 模型怎样生成、更新计划

模型调用 `updatePlan` 提交结构化数据。每个子任务包含稳定 ID、说明、allowedTools、依赖、执行前提与至少一条验收条件。程序检查重复 ID、缺失依赖和依赖环。

例如下载说明任务可以拆成：

```text
计划 v1：下载工具并生成说明
├── download：下载到本任务目录
│   ├── allowedTools：downloadFile
│   ├── dependsOn：无
│   └── acceptance：目标文件存在且大小满足要求
└── report：生成说明
    ├── allowedTools：writeText
    ├── dependsOn：download 已验收
    ├── preconditions：下载文件仍存在
    └── acceptance：说明包含来源地址、大小、SHA-256 等所需内容
```

用户确认的是具体版本。`expectedVersion` 防止旧计划覆盖新计划；v2 出现后，批准 v1 的请求会被拒绝。新版本采用保守策略，子任务重新回到待验收，旧版本和旧证据留在数据库中，不能把旧条件的成功直接搬给新条件。已存在相同文件可以检查后复用，不要求机械地重新下载。

等待时可以在“继续时补充要求”输入修复情况或新要求。后台把它保存为用户补充，下一步模型会读取，必要时提交新计划并再次等待确认。这里只能保证结构和版本正确，无法数学证明模型计划完整覆盖了自然语言目标，预览仍有价值。

### 执行与验收是两个不同的事实

`performAction` 只能执行已批准版本、依赖已经验收、前提满足、工具在 allowedTools 中的子任务。工具返回后，子任务只是“调用已返回／待验收”。只有 `verifySubtask` 独立查询通过，才能变成 verified。

当前通用验收器支持：

- 文件：实际路径、文件/目录类型、大小、SHA-256、UTF-8 内容。64 MB 内文件可读取并记录哈希；超过限制的内容/哈希检查返回 unknown。文件存在和大小正确不代表下载来源可信，若需校验真实性应给出来自可靠来源的预期哈希等条件。
- 窗口：通过只读的 Windows 查询取得真实进程与窗口标题；focused=true 进一步要求前台窗口。鼠标/键盘动作必须带前台窗口或活动页面前提，不能只凭“这个窗口在后台某处存在”就点击。
- 网页 HTTP：重新请求 URL 并核对正文。它只能证明服务器此时返回相应内容，不能证明桌面浏览器已打开该页面，更不能证明已登录或点赞。
- 活动网页：通过只读 UI Automation 读取前台浏览器地址栏，再用 Windows-MCP Scrape 提取活动 DOM，前后核对窗口和地址是否变化。浏览器语言、布局、权限或无障碍支持可能导致地址读取不到，此时为 unknown。Scrape 会回显调用者传入的 URL，不能把这个回显、或页面内某条链接，当作当前地址的证据。

结果区分 passed、failed、unknown。后两者均不算完成。全部子任务 verified 后，`completeTask` 还要再独立复核一遍，防止早先验收的产物后来被改动。任意软件的语义验收仍需要扩展可组合检查方法，第一版没有宣称能自动证明所有电脑任务成功。

### 暂停、退出和继续为什么不会从头做

后台使用官方 `use workflow`、`use step`、`createHook` 和 `resumeHook`。暂停按钮先把请求写入 SQLite。在下次模型调用或工具动作之前，检查点读到暂停请求，建立持久化 Hook，记录等待 token，然后显示“已暂停”。用户继续的指令先落盘，再投递 Hook；突然退出时，未投递成功的指令可在重启后补投。

“正在暂停”意味着当前模型/工具调用还未结束，不代表已抢占式终止。只有“已暂停”才是测试退出的稳定边界。单击窗口 X 隐藏到托盘，后台仍在；测试完整退出要选“退出并停止后台”。

重启后，应用启动同一个 Local World，加载之前模型结果和工具结果，不重新执行已经完成的步骤。继续后会产生新的观察步骤，重新读取桌面、检查先前已验收的产物。被改动或消失的产物会重新标为 blocked，不能仅凭旧日志继续。

额外处理了未经过暂停的进程崩溃：原生动作执行前核对观察记录所属进程。如果进程已更换，先重新观察并阻塞旧动作；继续后由模型根据新证据重新决定，避免直接执行旧坐标。执行前提检查期间若收到暂停/取消，也会再次核对状态，阻止后续动作。

### 持久化不等于外部操作恰好执行一次

在真正执行动作前，`work_effects` 先写入调用意图和 call ID。正常返回后保存结果。如果后台死在“动作已经发生，但成功结果尚未记录”的间隙，数据库仍只有 started。重放遇到这个 call ID 会标为 unknown 并阻塞，不直接再执行。

这解决的是相同调用的盲目重放，不是证明任意 GUI 操作恰好一次。模型之后若提出新的调用，仍要结合最新观察与人工审核判断，不能靠日志凭空证明“消息没发出去”。下载/写文本辅助工具则使用新文件、先临时写入并刷盘、再发布目标的方式；相同内容可以核对复用，不同内容拒绝覆盖。

项目自己的 SQLite 状态更新还有一层：用官方 stepId + 事件类型 + 子任务 ID 做幂等提交。在“业务事务已提交，但 Workflow 尚未记住步骤返回值”的窗口中重启，不会重复增加模型调用计数、计划版本或消费同一条继续指令。

### 防止反复尝试怎样沿用到工作模式

不是让模型每次额外调用“记录失败”工具。程序把操作、观察、验收写入事件，再重建本段的 RunGuard：同参失败、相同结果、交替循环和没有新桌面文字证据都参与判断。读取快照也参与监测，不能漏掉正常的观察而误判一直停滞。

独立验收通过才是任务进展边界，可重置本段重复监测；模型自己说“我有进展”没有这个作用。连续验收失败也按失败累计。达到阈值时写入明确停止原因并进入持久化等待，用户核对后可继续。每段最多 40 次模型调用，达到上限显示 step-limit；模型自行停止但验收未完成显示 model-stopped，不冒充任务完成。模型调用另有 120 秒等待限制，原生工具有超时/接管保护。第一版仍是规则和证据组合，并非通用的“判断任务有无进展”的完美算法。

### 两个本次真实遇到的兼容问题

1. Workflow 中不能直接使用本机代理和 Node 网络资源。项目用官方序列化协议创建 ConfiguredWorkModel，只传模型选择 ID；真正的适配器、密钥、代理连接在 Node 模型步骤中重新创建。没有把 .env 密钥传作 Workflow 参数，也没有强制走付费的 Vercel Gateway。
2. `WorkflowAgent@2.0.115` 当前的 model-call-iterator 使用 Array.some 同步检查停止条件，但共享类型允许返回 Promise。异步谓词被当成 truthy，导致循环提前结束。本项目只使用同步停止谓词，把读数据库的检查放到 prepareStep 和工具边界，没有修改官方包源码。

Windows-MCP 的工具输出转换也复用官方定义，截图按图片内容传给支持视觉的模型，避免把 base64 当巨长普通文本。工作事件与图片复用原有附件归档；界面显示近期 300 条事件，JSON 报告从数据库导出全部事件。

### 数据保存在哪，哪些能力还没有自动扩大

```text
data/rollouts.sqlite
├── 原会话、消息、工具与事实表：继续保留
├── work_tasks：目标、模型、当前计划、审批版本、状态与等待 token
├── work_plan_versions：每版计划原文
├── work_events：模型摘要、工具、验收、恢复与控制事件
├── work_effects：执行意图、调用结果与未知状态
└── work_step_commits：应用事务的幂等记录

data/workflow/desktop/world.db：官方桌面 Workflow 执行与等待记录
data/workflow/web/world.db：官方网页 Workflow 执行与等待记录
data/workspaces/<task-id>/：任务下载和生成的真实文件
data/attachments/：复用现有图片/二进制归档
```

聊天继续原有混合 RAG；工作开始时读取当前会话最近 30 条文本与一次本机混合检索，完成说明写回原会话。工作详情独立保存，**不是把 work_events 的每一条事件自动全部 Embedding**；检索更长的工作审计记录可以作为下一阶段单独设计，避免把不断变化的桌面/网页状态当作长期事实。这里的检索资料也不能替代恢复后的实时观察。

依赖本机 Node、同级 Windows-MCP/.venv 与原有模型配置。本次没有打包 Python 或另造安装器。已保留旧数据，并生成修改前 SQLite 在线备份 `data/backups/before-dynamic-work-2026-11-27.sqlite`。

### 可以直接复制的真实任务与手动测试

先正常退出旧桌面后台，在项目目录运行 `npm run desktop`。新版生产构建已生成，不必重新填写 API 或重新安装依赖。使用网页则重新启动 `npm run ui`。两种入口不要同时让任务争用桌面。

推荐先下载小型工具并生成说明，不把安装/UAC 作为第一项实验：

```text
请在本任务工作目录完成以下目标，不操作我其他文件夹：
1. 从 https://www.7-zip.org/download.html 找到官方 7zr.exe 命令行工具，下载为 7zr.exe，不运行它。
2. 核对下载文件大小，计算并记录 SHA-256。
3. 写一份 download-report.txt，包含来源 URL、实际文件路径、大小、SHA-256 和“仅下载，未运行”。
4. 用记事本打开这份报告，并验收报告文件和对应窗口确实存在。
先生成带依赖、允许工具和验收条件的计划，等我确认。每完成一个子任务都独立验收，不要把全部动作塞进一次 PowerShell。
```

官方来源：https://www.7-zip.org/download.html 。第一版 downloadFile 只接受 HTTP(S)，单文件最多 64 MB；它是直接网络下载，国外站点不通时应暂停并说明，不会自动继承模型 API 的代理。

操作顺序：

1. 底部切换“工作”，选模型，发送任务。检查等待中的计划，确认范围、工具、依赖与验收条件合理，再点击确认当前版本。
2. 看到下载已验收或正在下一次模型调用时，手动点击“暂停任务”。下载很快也可在计划刚确认后立即暂停；若已全部完成，用新任务再试，不能暂停已经结束的任务。
3. 等状态变为“已暂停”，记录任务 ID、Workflow 运行 ID、已验收数量和文件哈希。
4. 从托盘选“退出并停止后台”，再运行 npm run desktop。打开顶部“任务”，找到同一任务，确认还是暂停状态、运行 ID 没变。
5. 点“继续任务”，查看“恢复后重新观察”以及已验收文件的重新核对。完成后核对原下载的修改时间/哈希没有无故变化，查看每项验收证据并导出 JSON。
6. 测试前提失效：暂停后把已下载文件临时改名，再继续。恢复复核应将原子任务标成未通过，依赖它的后续操作不能直接放行。把文件名恢复，在补充要求中说明，再继续。
7. 测试计划变更：等待时补充“报告还需包含下载来源”，继续后让模型修订方案。应出现 v2 与重新确认；旧版本仍能展开查看。

可以另测“把指定文件用记事本打开并核对窗口标题”等简单桌面任务。任意复杂网页、登录态和专业软件都需要继续扩展验收能力；unknown 应被如实展示，不能为了显示绿色完成而降低验收标准。

### 验证与面试表达

35 项回归和 CLI/UI 类型检查通过，覆盖 SQLite/事实/混合检索、防循环、计划版本和任务门禁；开发/生产模式端到端使用官方 WorkflowAgent、本机模拟模型与真实本地 HTTP 文件服务，验证确认前无执行、暂停边界、换端口完整重启、同一 run ID、不重复下载、计划变更重新审批、确认投递途中突然退出与恢复。隐藏 Electron 测试覆盖聊天/工作切换、输入区创建、批准、暂停、刷新后继续及桌面/窄屏布局。真实 Windows 窗口验收查询也检查了返回格式。测试没有调用真实付费模型或安装外部软件，真实模型的规划质量需用上述任务继续体验。

面试可以表述为：“我把本机桌面助手从内存中的工具循环，升级为基于官方 Workflow 的持久化 Agent；模型生成带依赖与验收条件的版本化计划，程序执行审批与前提门禁，并把工具回执和独立验收分开。恢复时重新观察环境，遇到执行结果未知先阻塞，避免盲目重放外部动作。当前可组合验收器覆盖文件、窗口和有限的网页状态，仍明确保留 unknown 边界。”

官方资料：https://ai-sdk.dev/docs/agents/workflow-agent 、https://workflow-sdk.dev/docs/foundations/hooks 、https://workflow-sdk.dev/docs/foundations/idempotency 。

## 30. 工作成为连续对话：自动计划修订、原任务重试与底部进度（2026-11-27）

### 规划确实使用了 LLM，执行阶段还会继续调用

用户真实成功任务 5a26926d 的记录包含 37 次成功返回的模型步骤、4 版模型提出的计划与 5 个子任务的最终验收。第一个失败任务也先完成了模型调用并保存方案，确认后下一次模型连接才超时。已经生成的方案可以从 SQLite/Workflow 重放显示，显示正常不能证明当时远端网络仍正常。框架不是只在规划时调用模型：观察、选择工具、读取结果、调整计划都可能需要新的模型请求。

复核时重新读取磁盘：7zr.exe 为 600064 字节，SHA-256 为 e80db2dad715a6c5adabe292d31ed54e11f4e9b99ca349827b50573b175891bc；报告中的来源、路径、大小、哈希与作者 meiyuan0369 一致。日志显示 downloadFile 下载失败后改用 PowerShell 下载，再计算哈希、写报告、用记事本打开；没有调用 7zr.exe 的执行记录。窗口验收是执行当时的证据，不代表现在窗口仍然打开。实测哈希能核对本地文件与报告，不能充当独立的官方发布哈希。

四版变化：v1 初始方案；v2 纳入用户新增作者；v3 为同一下载目标增加 PowerShell 备用方式；v4 补入实测大小与哈希。后两种内部调整不需要让用户反复点确认。初版每次改计划都暂停、全部清空验收状态，导致重复确认和重复验证。

### 自动继续属于应用策略，不需要另一个模型扮演审批人

当前默认自动批准任务范围内的计划与修订，仍记录版本、理由、工具范围和验收条件。用户明确说“先规划，等我确认”时，首次方案等待；确认后内部补齐参数、替换实现方式不再重复等待。保留 manual 策略用于自动测试，普通界面不增加选择器。自动修订不能授权模型扩大任务目标、忽略不运行/不覆盖等原始约束；这些约束继续进入模型指令和工具门禁。

计划更新按子任务 ID 对照：依赖、前提与验收条件相同且已通过的步骤保留证据；条件变了的步骤回到待验收，依赖它的后续步骤也失效。最终 completeTask 仍再次独立复核。允许自动改计划不等于允许模型自己填写 verified。

### 同一个对话如何恢复失败、接受新要求

新增 work_inbox 保存用户后续消息，以 message_id 去重；work_context 保存已经成功完成的模型与工具消息。每个成功模型步骤保存上下文，而不是等整个任务成功才保存。用户可以在工作输入框发送“网络已修好，请重试以上任务”，不必重新创建任务。

新发生的模型/API 错误进入持久化等待，修复后通过消息唤醒 Hook，在同一个 Workflow run 中继续。旧版已结束为 failed 的任务无法把引擎的终态直接改回运行，因此保留同一个逻辑 task ID、工作目录、计划与审计记录，新增 execution 尝试并启动新的 Workflow run；旧运行 ID 和错误放进 attempts。这是一个任务的多次执行，不是悄悄创建另一份用户任务。完成后追加要求也使用同一个逻辑任务。

用户执行中补充要求会增加 requirementsVersion；计划记录 plannedForRevision。两者不一致时，旧动作及“完成任务”请求被程序拒绝，模型必须先把新要求纳入计划。检查前提之后也会再核对版本，避免检查期间收到新要求，仍执行过期动作。原本已进行中的系统动作不能被这个机制撤销；停止后续动作与撤销已生效动作仍是两回事。

简单“继续/重试”不要求机械生成新版本；新增实质要求才强制重新规划。消息记录独立去重，网络重发不会重复追加。聊天入口的 JSONL 导出现在也包括 work-task、work-plan-version 和 work-event；不再只导出任务的最终摘要。

### UI 为什么这样调整

左侧只保留整个应用的对话列表，移除工作页内第二层任务列表。工作内容按“用户目标 → 执行过程 → 助手说明/错误 → 后续用户消息”连续排列。默认一段新对话对应一个工作任务。老数据里同一会话曾创建的多个任务仍保留；可以在较早失败记录处点击“重试这次任务”，明确恢复那一项。新消息按各轮用户消息的时间合并到对话末尾，避免重试旧任务后，回复仍留在后来的已完成记录上方。

输入框旁的发送位置在执行中变为暂停；输入补充要求后可以发送补充，同时保留暂停入口。等待时在同处继续/确认，失败时可重试。输入框上方固定显示可展开的子任务进度，展开后看状态、依赖与验收证据，不用回到长记录顶部。

原来的目录、run ID 是调试元数据；计划原因是模型解释方案为何改变；最终报告是完成结果，三者用途不同，但原排版把它们与重复状态说明堆在一起。现在目录/编号/版本收进执行过程中的“技术详情”，阶段提示与错误进入相应事件，最终说明在执行过程之后，不在页面顶部重复摆放。

聊天仍使用 useChat 流式输出，工作暂按完成的模型步骤刷新。没有修改官方 AI Elements 或 Workflow 源码；新增 UI、策略和恢复逻辑均属于应用层。

### 如何体验

1. 退出旧桌面后台，再 npm run desktop。进入原工作对话即可继续看旧记录；无需重做已经完成的 7zr 下载。
2. 对失败任务发送“网络已经修好，现在请重试以上任务”；原逻辑任务和目录应保持不变。新错误暂停可同 run 继续，旧终态失败会显示新的内部执行尝试。
3. 发一个普通目标，内部计划应自动推进；若提示词写明等我确认，只首次确认。
4. 执行中在输入框补充要求，检查新版本和最终产物确实覆盖补充内容。
5. 点击输入框旁暂停，等已暂停后完整退出，重新打开原对话，在相同输入区继续。
6. 展开底部进度核对证据，展开技术详情看计划版本及运行尝试；导出 JSONL 可检查整段消息与工作事件。

本轮验证：37 项规则/存储/RAG/事实/运行监测测试、CLI/UI 类型检查、真实 Next 生产与开发模式集成及隐藏 Electron 桌面/窄屏界面测试通过。另用完全缺少 work_context 的旧版失败数据验证重试，保留原任务 ID 和目录；旧对话多任务的失败项重试与时间线末尾追加也通过。测试使用本机模拟模型，不调用用户付费 API。修改前在线备份为 data/backups/before-work-conversation-2026-11-27.sqlite；原有 143 条消息、8 个事实版本、14 条事实事件、2 个任务和其计划/事件行与备份一致。

## 31. 会话不等于任务；取消模型调用次数上限（2026-11-27）

### 真实旅行实验暴露了什么

只读复核 SQLite 与磁盘文件：原下载任务和旅行任务共用 task ID 5a26926d；v1–v4 是下载计划，v5–v7 把旅行目标追加进去，最后共 12 项，包含 5 个旧下载步骤。事件显示旅行开始后又两次调用 windows_App 打开 download-report.txt；不是界面把历史卡片显示错了，后台确实仍把旧窗口当作当前验收义务。

旅行文件的住宿 280、应急 100 与总预算 860 一致；报告作者为测试用户；行程、清单、预算三个源文件的实际大小和 SHA-256 均匹配校验表。资料已生成正确，但 trip-window 最终 blocked，随后用户取消，所以数据库终态 cancelled，不能表述为整个任务已经验收完成。窗口切换另有工具参数错误：windows_App 的 window_loc 需要整数数组，模型却传了窗口标题；本轮按用户要求不修复窗口操作。

74 次是逻辑任务累计的成功模型步骤，旧下载完成时已有 37 次。它不是旅行任务单段独立发生 74 次；API 重试次数也不能直接由这个数字推导。

### 任务边界属于应用层，而不是修改 WorkflowAgent

现有 app/work-session.ts 在任务存在时始终发送 action:message；app/api/tasks/route.ts 还拒绝同一会话创建第二个新任务；continueWorkTask 保留旧目标、计划、工作目录与模型上下文。这些都是本项目生成的应用代码。官方 WorkflowAgent 负责工具循环与持久化，不负责判断用户是在开始旅行规划还是补充下载任务。

后续建议（本轮尚未实现）：会话保存连续的用户体验，内部允许多个逻辑 task ID。用户明确“重试以上下载”就继续对应任务；明确“另一个任务”就新建；自然语言难分时让模型输出结构化意图 new_task / continue_task / clarify，并指向已有任务 ID。程序验证目标任务属于本会话且状态允许，再路由，不能由模型随意指定别人的任务。

新任务有独立目标、计划版本、验收清单、运行尝试与工作目录；用户指定目录时遵守该任务的授权范围。过去任务的结果可以作为参考，但它的窗口打开状态等不再成为新任务的完成条件。跨任务上下文传递必要结果和明确引用，不把旧工作计划整套当成当前指令。用户可在连续对话里纠正路由，边界不清时才追问；无需恢复左侧第二套任务列表。已有历史原文和计划版本应保留，不能为了好看抹掉错误实验。

### 无次数上限的正确接法和能力边界

聊天 ToolLoopAgent 显式设置 stopWhen: () => guard.halted；工作 WorkflowAgent 显式设置 stopWhen: () => completed。删除原 steps.length >= 40、stepCountIs(40) 及对应的新停止事件。不能仅删除整个 stopWhen：当前安装版 WorkflowAgent.generate 未提供条件时会回到默认 20 步。工作模型自然停止但尚未全部验收，仍进入可继续的等待；验收成功才标完成。

不修改 node_modules 或官方组件。GuardReason 中旧 step-limit 字符串仍保留，以兼容旧日志。工具失败/重复/停滞监测、用户暂停/取消与接管、工具超时继续有效；聊天默认 30 分钟整轮超时、微信入口限制和工作单模型步骤 120 秒超时也保留。无限次数不是无限运行时间。

防循环是启发式检测，不是证明任务一定收敛：不断换参数、出现新文字但目标无推进，或反复调用未接入动作监测的内部计划查询，仍可能耗费调用。验收防止虚报完成，并不自动解决所有规划低效。后续可以单独考虑费用预算和长期进展判断，本轮未增加这些限制。

本轮验证：37 项规则、存储、记忆与运行监测测试和两套类型检查通过；普通 generate 与网页流各模拟 46 次模型调用后自然结束。真实 Next 生产后台的 Workflow 集成测试在同一次 execution 中完成 47 次模型调用并通过全部子任务验收，没有手动续接步数上限；暂停、完整退出后恢复、网络错误后继续、旧任务重试与消息去重回归通过。桌面生产构建成功。全部模型测试使用本机模拟接口，未消耗用户付费 API，也未操作实际桌面。

## 32. 同一对话的任务意图路由（2026-11-27，已实现）

第 31 节的任务边界建议现在落地，原“同会话只允许一个逻辑任务”限制取消；旧的混合任务和计划版本保留原样，没有自动改写历史。

### 明确指令、模型判断、程序路由各管什么

前端所有工作消息统一走 action:route。明确“新任务：……”、当前任务的继续/确认/暂停/取消，以及点击旧失败任务的重试入口，先由小规则处理。普通自然语言调用一次当前配置的模型，输出 new_task / continue_task / clarify、候选任务 ID、判断理由和把握程度。仅在用户提交新消息时判断，不在每个工具步骤额外调用模型。分类调用复用现有 connectChatModel 和代理连接，不新增供应商或密钥。

判断把握低于 0.75 或指代不清时先提问，不改任何任务计划。这个数字是模型自报分数的路由阈值，不是经过统计校准的正确率。程序用 Zod 校验输出，拒绝不存在/跨会话的 task ID，再决定新建还是续接。判断失败或 API 出错不会默认把新目标塞进旧计划。澄清回复会带上尚待澄清的原始请求，防止新任务只剩一句“第二个”。

例：“制作周末出行资料包”会创建新的 task；“住宿改为 280”续接旅行 task；“重试之前的下载任务”可返回更早的下载 task，而不是机械选择最近任务。任务完成不等于下一句话必是新任务，任务没完成也不等于所有新目标都是补充。

### 隔离上下文与持久化

work_session_focus 保存会话当前选中的任务，避免旧任务的暂停事件更新 updated_at 后把底部进度抢回去。work_routing_requests 保存原文、消息 ID、判断来源/耗时/用量、澄清问题与目标 task ID；同一消息重发不重复新建任务。提交归属结果与创建任务在事务中完成，启动或唤醒 Workflow 在事务外执行；已经提交的续接在重试时按同一消息 ID 重新投递，收件箱继续去重。JSONL 导出包含 work-routing。

新任务从自己的原始目标开始，不再把整个会话最近 30 条消息当成待执行历史。旧任务的已保存模型上下文仅用于恢复那个 task，RAG 召回内容始终标为参考，不是当前任务的验收义务。每个 task 有独立目录、计划版本、验收、execution 与调用累计数；用户指定其他目录时仍按其当前要求处理。这里是任务逻辑隔离，不是操作系统权限沙箱：Windows-MCP 的 PowerShell 仍可接触真实系统，不能宣称整个 Agent 已被目录权限隔离。

### 执行中切换如何防止争抢桌面

新任务遇到同会话旧任务执行中，先给旧任务设置 pauseRequested，新任务记录 queuedBehind。必须等旧任务到达持久化 Hook 等待、释放桌面控制后才开始新任务；当前模型/工具调用不能被描述为已立刻撤销。旧任务保留暂停状态，以后可以明确要求继续。不同会话/入口正在占用桌面时不会自动抢占它。

UI 保留一条连续消息流，没有恢复第二套任务列表。执行过程里可展开看“开始独立新任务/继续已有任务”、判断理由、耗时和用量；底部进度只关联当前选中的 task。任务切换和澄清均有 SQLite 记录，刷新和重启可以恢复。

队列唤醒由旧任务的等待/结束步骤触发，GET 恢复再兜底，不能只靠网页轮询启动新任务。集成测试专门在提交切换后停止请求 /api/tasks，仅通过只读 SQLite 观察，确认新任务能在后台完成。历史混合 task 未自动拆分，因为不能把已执行的副作用和旧 Workflow 记录随意重写。

本轮验证：40 项规则/存储/记忆/防循环测试和类型检查通过；真实 Next 后台及隐藏 Electron 验证同会话新任务、模型判断补充、返回较早任务、消息重发去重、澄清与回复、跨会话目标拒绝、任务上下文/目录分离、执行中暂停交接、不依赖网页轮询的后台唤醒、重启后当前任务和澄清记录恢复、JSONL 导出，以及底部进度从旧 3/3 切为新任务独立 2/2。测试使用本机模拟模型，未调用用户付费 API。

手动体验：从托盘完整退出后 npm run desktop，新建一段工作对话。先要求创建“任务A说明.txt”并验收，不打开应用；完成后自然说“制作一份虚构旅行预算与出行报告”，应有新的 task ID、目录和独立进度；再说“住宿改成280”，应延续旅行 task；再明确“给任务A说明.txt加作者”，应回到较早 task。展开执行过程看判断来源/理由，技术详情核对 task ID。歧义时应先提问，回答后再执行。明确“新任务：……”可以绕过额外模型判断。

## 33. 组件齐备与实际可靠性；后续能力分析（本轮未接入新模块）

### 沙箱解决的不是任务暂停，也不是 Python 版本管理

当前已具备 UI、模型接入/切换、工具循环、Windows-MCP、搜索、SQLite rollout、RAG/混合检索/事实版本、Workflow 动态计划/验收/恢复和防循环。图中的 eve、Connect、agent-browser、Vercel 云 Sandbox 并非必装清单；同类能力可以由现有代码或其他组件承担。组件存在不代表任务成功率已经足够：实际窗口误判、任务边界、工具参数和长任务效率仍要用真实任务与回归样例衡量。

Vercel Sandbox 是隔离的 Linux microVM，用来跑模型生成的脚本、依赖安装、文件转换等。例：把测试 CSV 和脚本送进去计算，取回报告；脚本故障或依赖污染限制在隔离环境中。它不会自动隔离在主机运行的 Windows-MCP，也无法直接看见主机的记事本与微信。要隔离整个 Windows 桌面执行，应考虑独立 Windows 虚拟机中的桌面与工具。当前学习阶段不必为凑齐架构图马上接云沙箱；运行不可信脚本、多用户任务或需要环境可重复时，隔离执行的价值更高。.venv 是 Python 依赖环境；just-bash 是受限的虚拟命令环境，两者都不等同于给整个 Windows-MCP 设置权限边界。

参考：https://vercel.com/docs/sandbox

### Windows-MCP 的长时间命令还缺什么

已核对本地 src/windows_mcp/tools/shell.py 与 powershell/service.py：PowerShell 工具默认 timeout=30 秒，可传 timeout 与 max_output；输出截断保留头尾，超时有独立状态和部分输出。当前版本还有 _shell_progress.py：请求带 progressToken 才会定期通知经过时间及近期输出，不能笼统说它完全没有长命令进度支持。

但每次仍启动独立 shell，stdin=DEVNULL，没有持久 shell 会话 ID，不能像终端那样连续输入确认、轮询同一进程的新增 stdout/stderr。我们的接入层没有把这类进度通知展示成终端输出，还保留了约 60 秒的原生工具超时；仅调大 PowerShell timeout 不足以突破外层限制。MCP 的 streamable-http 是协议传输方式，不等同于具备交互终端会话。

可以通过后台进程加文件日志临时实现长任务，但若做成产品能力，应有 Process/Terminal Session Manager：job/session ID、PID 与创建时间、命令与目录、增量输出偏移、运行/退出/未知状态、取消进程树、重启后核对进程与日志。Workflow 管逻辑进度，终端会话管理器管真实外部进程生命周期，不能只靠模型说“命令已经放后台了”。这是后续可以独立实验的改进点，本轮未实现。

### 并行、暂停、插话与速度

AI SDK 已能执行同一模型步骤中的多个工具调用，toolCallConcurrency 控制本地并发度；供应商 parallelToolCalls 控制模型是否生成多个调用。当前聊天和工作都显式设为 1。并发不是框架自动证明参数和副作用互不依赖；两个鼠标操作或写入后读取不应并发。若以后优化，应先让独立 HTTP/文件只读查询并发，桌面输入继续串行。

聊天停止会终止当前请求，随后新消息带历史再发；目前输入区在生成中阻止发送，不支持不停止就实时插话，也不具备普通聊天循环重启续跑。工作模式的补充消息进入 SQLite 收件箱，下一次检查时更新要求版本，阻止旧计划继续动作，必要时重新规划；暂停保存 Hook，重启后再观察并继续。补充需求不会修改已经发出的模型请求，也不能撤销已发生的工具副作用。

响应时间应拆开量：消息路由、RAG/Embedding、MCP 冷启动或复用、模型首个输出/整步耗时、工具执行、独立验收、Workflow 存储与 UI 刷新。更换更快 LLM 不能消除工具等待，连接复用也不能消除 70 次串行模型决策。优先测量各段和调用次数，再考虑减少无效往返、压缩冗余工具输出、对只读任务有限并行、选择合适模型/推理强度与复用连接。工作 UI 当前按完成步骤轮询，不显示字时不一定是模型尚未输出。

参考：https://github.com/vercel/ai/blob/main/content/docs/03-ai-sdk-core/15-tools-and-tool-calling.mdx

## 34. 将代码执行接入真正的本地隔离环境（2026-11-27）

### 本轮选择与源码来源

本机已有 Docker Desktop，启动 Linux 引擎后下载官方基础镜像，构建 local-agent-code-sandbox:1。基于官方 bash-tool 的公开 Sandbox 接口实现 Docker 后端，保留官方 Bash、读文件和写文件工具，增加明确的文件导入/导出。没有安装 eve，也没有新增 npm run eve；eve 双入口、终端会话与并行调度仍是分析方案。

这不是 @vercel/sandbox 云服务，不需要新增 Vercel 密钥或支付其沙箱费用。镜像实际验证 Python 3.14.10 与 Node.js v24.22.3；镜像构建上下文约2KB，只包含 Dockerfile 和两份固定实验程序，不包含项目源码、.env 或聊天记录。官方 bash-tool 包未修改，Docker 策略、数据传递和应用接线由本项目实现。

### 隔离与数据边界

沙箱按聊天会话/工作任务生成独立容器名，复用前核对项目标签和隔离策略。代码以非 root 的 10001 用户运行；根文件系统只读、删除 capabilities、禁止提权、禁网，不挂载主机目录或 Docker socket，不继承 API 密钥。默认1CPU、512MB、64进程，workspace 128MB tmpfs、tmp 64MB tmpfs。容器最多存在30分钟，当前项目同时最多四个；sandbox:status/stop 只匹配本项目标签，不处理用户的其他容器。

默认单条命令30秒，操作员可用 SANDBOX_COMMAND_TIMEOUT_MS 调成1–45秒；模型不能用入参扩大上限。超时/取消后清理整个容器，停止子进程，未导出的文件丢失。后端重启而容器仍在时可以重连；Docker重启、到期或清理后的临时文件不保证恢复。Workflow 的持久化记录不等于恢复 Linux 进程、内存和 tmpfs。

sandboxImportFile 仅复制当前任务目录内明确选择、不超过2MB的普通文件；sandboxExportFile 按内容哈希命名导出，返回 Windows 路径/大小/SHA-256，拒绝覆盖不同内容。工作产物放入任务目录的 sandbox-artifacts，聊天产物放入 data/sandbox-exports/<sessionId>/sandbox-artifacts。工作模型之后用既有 file 验收器实际读回文件与哈希，不能只凭容器的成功返回宣告完成。

整个 Windows-MCP 没有被容器隔离，原生桌面工具仍保留其权限。模型被要求把生成脚本交给 sandboxBash，沙箱不可用时不回退主机；不能把这条指令说成已强制封锁全部主机通道。Docker 容器也不是每个任务有独立内核的微虚拟机。CLI/微信保留原实验路径，本轮仅给网页/桌面聊天和工作接入。

### 固定终端实验，避免把沙箱和进程管理混淆

镜像内 /opt/agent-examples/long_task.py 默认120秒，每5秒输出同一 runId 的进度，成功才写 long-result.json。本版单次阻塞执行默认30秒，会返回124并清理沙箱；超时监测可能结束后续模型调用，可展开工具结果看进度及停止原因。这是当前的真实基线，不能声称已经支持长进程持续管理。

interactive_task.py 先随机生成挑战，再等待 CONFIRM <挑战码>。现有 sandboxBash 没有保持交互输入通道，返回 STDIN_CLOSED 和退出码3。未来终端会话管理应能先读输出，再向同一进程输入，最终得到退出码0及同一 runId 的成功文件。具体操作提示词在 src/sandbox/README.md。

进一步核对 eve 当前源码：provided/bash.ts 和 execution/sandbox/bash.ts 已实现超出前台等待后的后台提升、PID/输出目录、轮询、终止进程组；task_wait/task_cancel 与 Workflow 任务衔接。默认前台窗口约120秒；显式 timeout<=120 秒会在到期时终止。它的默认 Bash 入参为 command、timeout，没有通用 stdin 续写入口；底层 Vercel Sandbox 的 writeStdin API 支持，不等于 eve 已把它注册成模型工具。对比后台提升时可让双方运行同一脚本 --seconds 180。本轮没有把这套进程管理搬入当前助手。

### 验证

42项常规回归测试通过，真实 Docker 集成验证非 root、只读系统、禁网、无主机挂载/密钥继承、CPU/RAM/PID限制、会话分离、路径/符号链接拒绝、导入/计算/导出及哈希、交互EOF与超时清理。另验证 Next 生产/开发聊天流实际调用官方工具和Docker，以及 Workflow 生成素数算法、容器执行、显式导出与独立文件/哈希验收；旧任务路由、暂停/恢复、RAG、事实记忆与存储回归通过。模型请求全部使用本机模拟服务，未消耗用户付费API。

参考：
- https://github.com/vercel-labs/bash-tool
- https://docs.docker.com/engine/security/
- https://github.com/vercel/eve/blob/main/packages/eve/src/tools/provided/bash.ts
- https://github.com/vercel/eve/blob/main/packages/eve/src/execution/sandbox/bash.ts

## 35. 终端会话管理：从一次命令到持续进程（2026-11-28）

### 先理解三个不同的“暂停/继续”

一次工具调用类似打电话问“这条命令完成了吗”，原来必须等程序退出才能返回；30秒超时后电话挂断，容器也被清理。只把工具超时调大，仍不能在中途拿到输出后再输入答案。

终端会话管理器类似一个持续在岗的接线员：先启动程序，保存输入/输出管道和进程组，给模型一个 sessionId。模型下次可说“读这个会话的新输出”“给它输入答案”“停止它”。HTTP 请求结束或 Windows 上的 Node 后端退出，不会自动关闭容器里接线员持有的管道。

Workflow 管的是逻辑任务，例如“收集数据→生成报告→验收”；终端服务管的是实际程序，例如那个正在运行的 Python PID、是否退出、输入通道、输出字节。Workflow 持久化不等于 Python 内存快照；暂停 Workflow 也不等于把程序冻结。关闭 Docker 或容器到期后不能恢复原程序，只能根据证据决定是否安全重新运行。

### 本轮接线与源码归属

没有接 eve，没有修改 node_modules。新加 terminal-tools.ts 定义 AI SDK 工具；docker.ts 验证容器标签/隔离策略/ID，再经 Docker 调用 Python 管理服务。terminal-broker.py 使用 Python 标准库 subprocess/管道/线程/进程组/Unix socket 实现会话，属于本项目的工具适配代码。管理服务在容器内，Windows 端的短连接只传 JSON 请求和结果；不注入主机目录、密钥或网络。

保留同步 sandboxBash 处理短命令。长任务调用 sandboxStartProcess，拿到 sessionId 后用 sandboxReadProcessOutput；每次带上次 nextCursor，避免重复给模型发送整段输出。需要输入则 sandboxSendInput，text末尾的换行相当于回车，也能显式关闭stdin发EOF。sandboxProcessStatus/ListProcesses 查询，sandboxStopProcess 终止该进程组。工作模式的只读查询走 observe，启动/输入/取消走计划批准的 performAction，最终文件仍需导出并独立验收。

### 运行状态与任务成功不能混淆

例如工具返回 status=running、exitCode=null，意思是“已启动，仍活着”，不是“任务完成”，也不能自动判断它正在计算还是在等输入。status=exited 且 exitCode=0，说明程序正常退出；之后还应读完 hasMore 标记的剩余输出，核对结果文件。cancelled/timed-out/output-limit 分别说明取消、达到期限、输出超过预算；终止请求刚发出时 terminationConfirmed 可能为false，待进程实际退出后再确认。lost 表示原服务或容器已无法接续，不能伪装成成功或偷偷重跑。

进程记录的 PID 只在该 Linux 容器中有意义，不能拿来 Stop-Process 停止 Windows 进程。会话 ID 同时绑定真实容器 ID 和作业 ID；原容器被替换，即使新容器同名，也不能拿旧 ID 接到新程序。另一聊天或任务传入该 ID 也会被作用域检查拒绝。

### 去重、恢复与防循环如何合作

启动和写stdin都是副作用。工具把 toolCallId 与作用域做哈希，作为去重键；同一调用重新送达时返回已有会话，不启动第二个程序，同一输入也不会再写一次。服务先保存启动意图，再真正启动程序；服务自身崩溃后旧意图读作 lost，禁止凭同一键重放。工作层仍先写 work_effects；无法确认启动/输入/取消结果时标记unknown并等待回查。不能由此宣称所有副作用都获得了恰好一次执行保证。

正常长任务可能连续几次没有新输出。如果完全套用“相同调用+相同输出重复5次就停止”，会把等待误判成故障。本轮只对已知终端读取/状态工具、结构化的running+pending结果、有效且最长600秒的期限信息豁免重复检测；它不代表获得了新桌面证据，也不清空既有桌面停滞计数。lost、程序非零退出和工具错误仍参与原来的失败监测。进程期限由服务执行，不靠 LLM 自己决定是否算超时。

### 必须能解释的边界

这次支持的是 Linux 沙箱的管道会话，能处理普通 Python input()，不等于已经接上 Windows PowerShell/ConPTY 或完整 PTY。PTY 会模拟真正终端，处理终端大小、控制字符、TTY探测等；curses/全屏编辑器可能需要它。Windows-MCP 现有 PowerShell 仍是一次请求式接口，没有被本轮改成持久终端。

每进程默认300秒、最多600秒；容器从创建起总寿命仍为30分钟，临近到期的程序可能提前丢失。每容器最多4个活跃会话/32个累计记录；每会话保留最近1MB合并输出，单次读取最多16KB，超过8MB累计输出则停止，丢失字节通过droppedBytes说明。读取可等最多10秒，有输出提前返回，避免不必要的密集模型往返。暂停助手只停止后续调用，后台计算仍运行；想终止程序需StopProcess或由期限终止。服务自身故障时会丢失进程控制状态，容器总寿命仍提供最终边界。

输入/返回值随现有工具事件写入 SQLite，后续 RAG 可按现有工具记录索引；未读原始stdout不会自动全量备份。服务重连依赖原容器活着，不能替代 durable execution，也不是RAG。停止单个会话保留文件；同步Bash超时仍会清理整个容器，影响其中所有会话。产物应及时 sandboxExportFile 导出。

### 已完成的实验与阅读顺序

原样120秒脚本经终端会话正常结束，退出码0，前后runId/PID一致；同一挑战脚本先给随机码，再由stdin回传答案，退出码从原来的3变成0。真实容器测试还验证独立Node进程重连、重复启动与输入去重、显式EOF、取消、超时不删除工作区、输出截断、跨范围ID拒绝、容器丢失后不重建。类型检查、原有规则/存储/记忆/路由回归及网页终端链路通过；模型请求使用本机模拟服务。复现提示词见 src/sandbox/README.md。

源码学习可按“UI消息→路由→模型循环→工具定义→真实执行→结果归档→下一次模型输入”追一条请求，再看任务检查点/事实版本/RAG。skill 是供Agent按需读取的任务说明与程序性知识；harness 是围绕模型的运行支架，含上下文、工具、权限、恢复、观测与评测，当前这些工程属于其组成部分。调度/持久化虽不改变模型权重，却会决定下一轮模型看到哪些可靠结果、是否丢任务，不能仅按是否直接改模型输出判断价值。准备简历前更值得做固定任务集和故障注入对照，报告真实成功率、耗时、模型调用数及恢复边界，而不是继续堆组件。
