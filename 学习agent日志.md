# 学习 Agent 日志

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

# 项目结构

日常使用 `npm run ui`，由一个 Next.js 进程在 `127.0.0.1:3000` 提供网页和同源 `/api/chat`。Agent 在处理请求时由后端创建，网页和 Agent 之间无需再启动单独的服务。`npm run chat` 保留为独立的终端入口，可用来学习 `agent.stream()`、验证模型连接和排查工具问题。

微信首次使用时运行 `npm run weixin:login` 并扫码，之后用 `npm run weixin` 启动本机监听。微信会话中的 `/ping` 用于验证连接，普通文字交给共享 Agent。每轮用户和助手的原文写入 `.weixin/history.json`，监听重启后载入。

为好友绑定时运行 `npm run weixin:login -- friend-1`，把终端显示的临时二维码交给对应好友。扫码确认后在独立终端运行 `npm run weixin -- friend-1`。每位好友使用不同别名，各监听进程只处理对应扫码账号的私聊。好友可用时间和公开搜索工具。

本机网页、CLI 和个人微信可试用 `bash`、`readFile`、`writeFile`。示例文件 `/workspace/demo.txt` 位于 `just-bash` 的内存文件系统。网页每次请求创建新工作区，CLI 在当前会话内复用，个人微信在监听进程内复用。

Windows-MCP 源码位于同级 `D:\document\job\Windows-MCP`，版本 0.9.0、提交 `a6ae7e1`，用仓库的 `uv.lock` 安装依赖。`.venv` 使用单独的 Python 3.14.10，源码为可编辑安装。管理工具和独立 Python 位于 `D:\document\job\.tools`。修改 Python 源码后重启对应 Agent 入口即可载入改动，新增依赖时需要重新同步环境。

网页、CLI 和个人微信自动通过标准输入输出启动 Windows-MCP，工具以 `windows_` 前缀注册，例如 `windows_Process`、`windows_PowerShell`、`windows_Snapshot`。好友入口只注册原来的公共工具。网页、CLI 和个人微信分别在各自后端进程内复用连接。网页请求结束或取消后保留 MCP 服务，其虚拟 Bash worker 仍按请求关闭。连接时关闭上游匿名遥测，工具实现在官方源码中，应用只做协议连接、命名和生命周期管理。

网页第一次请求创建 MCP 连接并发现工具，后续请求复用连接和工具列表。并发首次请求共用同一个初始化 Promise。连接状态通过 transport 的关闭事件更新，失效后下一次请求重新连接，初始化失败也可在后续请求重试。连接缓存放在进程的 globalThis 上以支持 Next.js 开发热更新，退出后端时关闭连接。界面中“初始化”计量完整连接过程，“复用连接”计量取得缓存连接或等待已有初始化的时间。旧消息保留原计时，重启后端后的首次请求重新初始化。

接入 Vercel 组件时保留官方源码和能力。发现兼容问题或功能短板后，先确认需要修改的范围。项目自己的接线和适配置于独立文件。

```text
vercel-ai-sdk-cli/
├── app/                              Next.js 网页和本机 API
│   ├── api/
│   │   └── chat/
│   │       └── route.ts              [AI 编写] 验证模型与推理强度，用官方 createAgentUIStreamResponse 返回消息和执行事件
│   ├── chat-message.tsx              [AI 编写] 用官方 Message 渲染回复，展示可展开的模型调用、工具进度、推理文本和用时
│   ├── chat-models.ts                [AI 编写] 提供网页模型和强度选项，分别配置官方线路和中转站的代理
│   ├── chat-workspace.tsx            [AI 编写] 使用官方 useChat，管理会话、模型切换、底部输入控件和浏览器历史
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
│   └── utils.ts                      [AI 编写] 合并样式类名，供官方 UI 组件使用
├── src/                              共享 Agent、终端与微信入口
│   ├── agent/
│   │   ├── bash-worker.mjs           [AI 编写] 独立 worker 中运行官方 just-bash，处理命令和虚拟文件操作
│   │   ├── bash-worker-workspace.ts  [AI 编写] 用消息连接网页与 worker，复用官方工具定义，管理超时和退出
│   │   ├── bash-workspace.ts         [AI 编写] 初始化官方 bash-tool 的 just-bash 工作区及示例文件
│   │   ├── local-agent.ts            [AI 编写] 装配官方 ToolLoopAgent，微信好友入口使用公共工具
│   │   ├── model-routing.ts          [AI 编写] 用官方适配器连接 OpenAI、中转站和 AI Gateway，配置推理强度
│   │   ├── model-transport.ts        [AI 编写] 为模型请求提供直连或指定代理的网络连接
│   │   ├── read-text-file.ts         [AI 编写] 注册受项目路径和文件大小限制的文本读取工具
│   │   ├── windows-mcp.ts            [AI 编写] 通过官方 MCP 客户端加载同级源码服务的工具，统一加 windows_ 前缀
│   │   ├── windows-mcp-service.ts    [AI 编写] 网页进程级连接缓存、并发初始化去重及失效后的重新连接
│   │   └── web-search.ts             [AI 编写] 用官方 Tavily Search API 搜索公开网页，返回标题、链接和片段
│   ├── cli/
│   │   └── chat.ts                   [AI 编写] npm run chat 入口，支持终端对话、模型切换、推理强度和流式输出
│   └── weixin/
│       ├── channel.ts                [AI 编写] 用 Vercel Chat SDK 和社区微信适配器接收绑定账号的私聊并回复
│       ├── credentials.ts            [AI 编写] 按别名隔离凭据，验证扫码账号并阻止账号重复绑定
│       ├── history.ts                [AI 编写] 读写微信对话 JSON，校验绑定账号
│       ├── login.ts                  [AI 编写] 为个人账号或指定好友生成临时二维码并保存凭据
│       ├── run.ts                    [AI 编写] 启动指定微信账号的监听，载入独立对话历史
│       └── transport.ts              [AI 编写] 限定 iLink 请求目标，独立于模型线路配置网络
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
├── next.config.ts                    [AI 编写] 网页类型配置，保留 bash-tool 和 just-bash 由服务端 Node.js 加载
├── package-lock.json                 [npm 生成] 记录安装的依赖版本
├── package.json                      [项目配置] 声明网页、CLI 与微信入口的依赖和启动命令
├── postcss.config.mjs                [AI 编写] 配置 Tailwind CSS 的 PostCSS 插件
├── tsconfig.json                     [AI 编写] CLI 的 TypeScript 检查配置
├── tsconfig.ui.json                  [AI 编写] 网页的 TypeScript 检查配置及官方组件的导入别名
├── 学习agent日志.md                  [项目文档] 记录学习节点、项目结构与源码来源
├── .git/                             [Git 生成] 版本库内部数据
├── .next/                            [Next.js 生成] 网页编译产物、缓存与生成类型
└── node_modules/                     [npm 安装] Vercel AI SDK、React Hook、模型适配器、Streamdown 插件和 KaTeX 等依赖
```



# bug 与经验

## 2026-11-22 Windows-MCP 首次连接的协议发现超时

接入源码服务时实际出现 `connection is serving the 2026-07-28 protocol; the initialize handshake is not accepted`。Python 首次启动慢于 SDK 默认的一秒发现窗口，客户端超时后转用旧握手，服务端此时已选择新协议。接线把 stdio transport 标记为等待协议发现，统一受 30 秒初始化时限控制，之后工具发现和实际调用通过。与此同时，MCP 客户端选择项目现有 AI SDK 已依赖的 2.0.101，避免不同 provider-utils 版本导致 Schema 类型不兼容。

实测发现 21 个 Windows 工具。使用隔离的临时项目副本运行 `npm run ui`，模拟模型调用真实 `windows_Process` 和只读 `windows_PowerShell`，将结果传回模型并得到最终回答。还通过 PowerShell 调用本机已有 Python 计算第 100 个素数，结果为 541。鼠标、键盘、文件写入、注册表等变更操作尚未实测。

## 2026-11-22 网页 Failed to fetch，CLI 可以使用

### 现象与目前结论

环境是 Windows、Node.js 24.14.0、Next.js 16.4.6、bash-tool 1.3.19 和 just-bash 3.6.1。运行 `npm run ui` 后能打开首页，终端出现 `GET / 200`。发送聊天消息后，终端出现下面两个错误，随后打印 Node.js 版本，服务子进程退出，浏览器显示 `Failed to fetch`。

```text
SecurityViolationError: globalThis.performance.now is blocked during script execution
SecurityViolationError: process.env.NODE_DISABLE_COLORS is blocked during script execution
```

第一条错误来自 just-bash 的额外保护层与 Next.js 开发模式的异步任务追踪发生冲突。第二条错误发生在打印错误的过程中，使故障进一步扩大。这个版本组合的日志已经能确认具体冲突点。2026-11-22 已通过下述 worker 接线修复开发模式兼容问题。

`Failed to fetch` 是浏览器请求失败时显示的结果，原因需要结合服务端日志判断。这次首页已经返回成功，聊天请求也进入了服务端代码，接着服务进程异常退出，浏览器没有正常拿到聊天响应。它与之前启动时的 `EADDRINUSE` 属于不同阶段的故障。后者表示启动时绑定的端口已经被其他进程占用。

### 先理解几个运行位置

- 浏览器负责显示消息，并向 `/api/chat` 发送 HTTP 请求。
- Next.js 后端运行在 Windows 的 Node.js 进程里，负责创建 Agent、请求模型和执行本地工具。“进程”可以理解为操作系统里一个正在运行的程序实例，它有自己的运行状态和内存。
- LLM API 在远程服务端生成回复或工具调用请求。模型给出工具名称和参数后，本机 Agent 再调用对应函数。
- bash-tool 把 `bash`、`readFile`、`writeFile` 包装成 AI SDK 可以注册的工具。
- just-bash 在本机 Node.js 中解释 Bash 命令，并操作当前配置的虚拟文件系统。

因此，一次聊天会经过浏览器、应用后端、模型服务和工具执行等多个位置。排查时需要找到最后一个成功的位置，以及第一个抛出错误的位置。

### just-bash 的保护机制具体是什么

模型生成的命令可能有错误，读入的网页或文件也可能带有恶意指令。工具执行环境需要限制这些输入能够接触的资源。当前项目使用默认的内存文件系统，模型操作 `/workspace/demo.txt` 时，just-bash 读写的是自己维护的文件内容。是否接入真实目录、网络或额外代码运行时，需要通过配置明确提供。

此外，just-bash 还有一层名为 defense-in-depth 的保护，中文可译为“纵深防御”。意思是已有资源边界之外，再增加一道拦截，用于降低实现漏洞造成越界访问的机会。官方把它定位为额外防线，整体隔离仍需要依靠文件系统、执行器和资源限制等设计共同实现。

理解这层防御，需要区分两种环境。Bash 脚本里看到的是工作区和工具允许的能力，承载解释器的 Node.js 则拥有真实的 JavaScript 全局对象。例如 `process.env` 能读取宿主进程的环境变量，其中可能包含 API 密钥。如果解释器或某个扩展发生越界，保护层希望阻止受限制的执行链继续访问这类宿主资源。

本地依赖中的实现通过两部分配合工作。

1. 在受保护的执行过程中，为部分全局属性安装带检查的访问入口。代码访问这些属性时，会先经过检查。直接替换或包装运行时对象的实现，通常称为 monkey patch，中文常叫“运行时补丁”。
2. 使用 Node.js 的 `AsyncLocalStorage` 跟踪当前执行链，判断调用是否处于受限制的上下文。“上下文”在这里是随着一次执行传递的状态，例如“这段调用来自一次受保护的 bash.exec”。它与发送给 LLM 的对话上下文分别由不同系统管理。

这些属性存在于同一个 JavaScript 运行环境里，检查则依据当前执行链决定是否拦截。设计目标是限制脚本相关执行，同时让正常宿主代码继续工作。但宿主框架自己的回调也可能在这条执行链中被触发，这就是本次冲突发生的位置。

本次涉及的属性分别有以下作用。

- `performance.now()` 提供精细计时，常用于计算一个操作用了多久。just-bash 把它纳入保护，是为了限制利用精细计时推测内部行为的侧信道能力。Next.js 开发模式恰好也用它记录任务耗时。
- `process.env` 提供 Node.js 进程的环境变量。第二条错误涉及 `NODE_DISABLE_COLORS`，Node.js 在决定终端日志是否显示颜色时读取了它，触发了同一类访问检查。

这次堆栈中的受阻调用来自 Next.js 和 Node.js 的基础代码。不能仅凭 SecurityViolationError 这个名字，就断言模型执行了恶意命令。保护规则是否合理和它是否兼容当前宿主框架，是需要分别验证的事情。 [just-bash 保护设计](https://github.com/vercel-labs/just-bash/blob/main/THREAT_MODEL.md) · [保护层源码](https://github.com/vercel-labs/just-bash/blob/main/packages/just-bash/src/security/defense-in-depth-box.ts)

### “钩子”是什么，这次谁触发了它

钩子，英文 hook，是程序在某个事件发生时，自动调用一段预先注册的函数。那段函数也叫“回调”。例如，一个按钮注册了点击回调，用户点按钮后，框架自动调用它。

这次日志中的 `AsyncHook.init` 属于 Node.js 的异步任务钩子。例如，代码创建了一个 Promise，Node.js 可以通知已经注册的 init 回调。框架借此记录异步任务的创建时间、来源和关联关系。“异步”表示发出操作后可能等待结果，网络请求、定时器和 Promise 都是常见例子。 [Node.js 异步钩子说明](https://nodejs.org/api/async_hooks.html)

可以把 Next.js 这次做的事情简化为下面的伪代码。它只用于解释机制，实际实现更复杂。

```js
// 伪代码，仅说明事件与回调的关系。
当一个异步任务被创建时(() => {
  记录开始时间(performance.now());
});
```

当 just-bash 正在执行命令时，也会创建异步任务。此时 Node.js 自动触发 Next.js 注册的回调，回调调用 `performance.now()`。由于它仍处于受保护的执行过程中，这次计时访问也被 just-bash 拦截。

这里的 hook 是 Node.js 提供的底层运行事件。它与 React 的 `useChat`、`useState` 使用了同一个英文词，但属于不同接口，触发时机和职责也各有定义。

### 按日志还原完整故障

```text
用户发送消息
  → 浏览器 POST /api/chat
  → 后端创建 Bash 工作区
  → createBashTool 探测可用命令，提前调用 just-bash
  → just-bash 进入受保护的命令执行过程
  → 执行中创建异步任务
  → Node.js 触发 Next.js 的 AsyncHook.init
  → Next.js 读取 performance.now() 记录耗时
  → just-bash 拦截，抛出 SecurityViolationError
  → 错误处理打印日志时读取终端颜色环境变量
  → process.env.NODE_DISABLE_COLORS 再次被拦截
  → 服务子进程异常退出
  → 浏览器显示 Failed to fetch
```

关键证据是错误堆栈同时出现了 `AsyncHook.init`、`discoverAvailableTools`、`createBashTool`、`createBashWorkspace` 和 `POST`。这说明初始化工具时就触发了问题，即使模型本轮还没有调用 Bash，也可能失败。Node.js 对 async_hooks 回调中的异常有特殊处理，回调抛错可以直接导致进程退出，因此普通业务代码外层的 try/catch 未必能把它转换成一条聊天错误回复。 [Node.js 钩子异常处理](https://nodejs.org/api/async_hooks.html#error-handling)

CLI 直接运行 Node.js 入口，没有此次堆栈中的 Next.js 开发追踪逻辑，所以测试可以成功。生产模式与开发模式也有不同的追踪和诊断行为。此前 Webpack 生产构建和生产服务中的模拟模型工具调用通过了测试，这只能证明已测路径可用。开发模式当时只检查了首页和会被参数校验拒绝的空请求，没有覆盖创建 Bash 工作区的正常聊天请求，验证覆盖存在缺口。

### 后续处理和验收经验

本次把网页中的 just-bash 执行放进独立的 Node worker。worker 是同一进程中的另一条 JavaScript 执行线程，有独立的 JavaScript 运行环境，可以让工具执行与 Next.js 的运行时补丁分开。主线程通过消息发送命令和接收结果。它仍然使用本机资源，若需要更强的资源与故障隔离，还需要评估独立进程或虚拟机。

日志还提示了 `excludeViolationTypes`，这是对指定检查放行的配置。例如放行计时检查可能避开第一条错误，但访问检查会随之改变，且第二条错误仍需处理。本次采用独立 worker，保留官方保护配置。

具体接线复用了 bash-tool 的自定义 Sandbox 接口。官方三个工具及其参数校验仍由 createBashTool 创建，初始化时的命令探测和后续命令、文件读写通过消息交给 worker。worker 用官方 just-bash 维护同一个内存文件系统。每条网页请求结束、取消或出错时关闭 worker，单次工作区操作超过 30 秒也会终止。worker 使用空的进程环境变量配置。CLI 和个人微信继续使用原来的直接调用路径。

验收实际通过 `npm run ui -- --port 临时端口` 启动 Next.js dev / Turbopack。模拟模型连续触发 `bash`、`writeFile`、`readFile` 三次工具调用，再生成最终回答，完整执行两轮并确认首页仍可响应，日志没有 SecurityViolationError。另外验证了工作区互相隔离、正在执行时取消、关闭后的调用拒绝。模拟模型验证了实际 SDK 工具执行和 HTTP 流式返回，真实供应商的选工具行为仍取决于所选模型。

之后验收必须使用日常的 `npm run ui`，发送一条会实际调用 Bash 的消息，验证命令、文件读写、工具结果回传、最终回复和服务存活情况。模拟模型可用于稳定触发指定工具，真实模型再用于验证实际选工具的行为。检查首页 200、类型检查通过或生产模式成功，都无法单独覆盖这条开发模式执行路径。

面试时可以按下面的顺序描述这次经历。

> 我在 AI SDK 项目中接入 bash-tool，CLI 能运行，但 Next.js 开发环境在发送消息时退出。我沿服务端堆栈定位到工具初始化阶段，发现 Next.js 的异步追踪回调读取计时函数时，触发了 just-bash 的上下文保护，错误日志又触发环境变量访问拦截。我通过自定义 Sandbox 接口把虚拟命令和文件操作交给独立 worker，保留官方工具定义与保护配置，并在开发模式下用模拟模型连续验证了两轮完整工具调用和最终回复。

## 虚拟工作区 /workspace 与服务端代码执行

### /workspace 存在哪里

当前 `src/agent/bash-workspace.ts` 指定 `destination: '/workspace'`，并预置了 `demo.txt`。这个目录名是工具使用的路径约定，可以改成其他路径。just-bash 在内存里维护“路径到文件内容”的映射，`writeFile` 写入一个虚拟文件时，会更新对应的内容，后续命令和 `readFile` 可以读取它。

它可以作为 Agent 的实验工作区，用于保存中间材料、统计结果和生成产物。目前这些数据位于 Windows 上运行的 Node.js 内存里，CPU 运算也使用本机资源。虚拟路径 `/workspace/result.txt` 没有自动对应到 Windows 硬盘上的某个同名文件。要把产物保留到硬盘，需要增加明确的导出或持久化操作。

当前接线决定了不同入口的存活时间。

| 入口 | 工作区复用范围 | 什么时候需要重新创建 |
| --- | --- | --- |
| 网页 | 同一条聊天请求中的多个工具步骤 | 下一条消息会创建新工作区，即使网页还显示同一段对话 |
| CLI | 当前 CLI 会话中复用，调整推理强度时也复用 | 退出进程或通过 /use 开启新模型会话 |
| 个人微信 | 当前监听进程中复用 | 监听重启 |
| 好友微信 | 当前只注册公共工具 | 当前未接入 Bash 工作区 |

进程关闭后，内存工作区会消失。对话 JSON 可以保留“之前写过 result.txt”这样的文字，但重启时仍需要另行恢复文件内容，模型也应在引用旧文件前重新检查文件是否存在。

### 用第 100 个素数说明生成代码与运行代码

模型收到“第 100 个素数是多少”后，可能直接生成答案 541，也可能决定调用工具计算。单看模型输出了代码，无法证明代码实际执行过，工具调用记录和返回结果才能提供执行证据。

如果让本机工具计算，一次典型过程如下。

1. 远程模型生成算法或一段工具调用参数。
2. Windows 上的 Agent 收到工具调用，交给本机执行器。
3. 执行器计算，必要时把脚本或结果放入虚拟工作区。
4. Agent 把工具返回的结果再交给模型，模型组织最终回复。

但能运行哪种代码取决于执行器。当前 just-bash 支持它实现的 Bash 命令与脚本，已经接通了读写和管道能力。项目目前没有启用其可选的 Python 和 JavaScript 执行能力，因此“写入 prime.py”只会保存文本，直接执行 `python prime.py` 仍缺少运行条件。后续可以配置支持的运行时，或者接入完整的沙箱环境。文件系统负责存放内容，语言运行时负责理解和执行代码。 [just-bash 执行能力说明](https://github.com/vercel-labs/just-bash/blob/main/packages/just-bash/README.md)

### OpenAI Responses 的历史管理和代码执行

OpenAI Responses 可以利用 `previous_response_id` 等机制续接先前的交互，帮助模型获取之前的消息及工具调用信息。代码执行需要另外启用相应工具。当前项目注册的是本机函数工具，注册列表里没有 OpenAI 托管的 Code Interpreter。 [OpenAI 对话状态](https://developers.openai.com/api/docs/guides/conversation-state)

OpenAI 提供 Code Interpreter，可以让支持的模型在 OpenAI 托管的容器中运行 Python、读取上传的文件和生成结果文件。“容器”在这里指服务提供的隔离执行环境。使用它计算第 100 个素数时，模型发起代码执行调用，计算发生在 OpenAI 的执行环境中，再把结果回传。需要在 API 请求中启用工具，并提供自动创建容器的配置或已有容器 ID。

Code Interpreter 的容器是临时资源。按本次查阅的官方文档，闲置 20 分钟后会过期，所需文件应在有效期内取回。容器有自己的生命周期，即使对话记录仍然存在，执行环境里的变量和文件也可能已经失效。模型、账户权限和中转服务对托管工具的支持，也需要在实际接入时验证。 [OpenAI Code Interpreter](https://developers.openai.com/api/docs/guides/tools-code-interpreter)

| 能力 | 当前项目的 just-bash | OpenAI Code Interpreter |
| --- | --- | --- |
| 执行位置 | Windows 上的本机 Node.js | OpenAI 托管的容器 |
| 当前状态 | 已注册工具，网页开发模式存在上述兼容问题 | 尚未注册 |
| 文件位置 | 本机进程里的内存文件系统 | 托管容器的临时文件系统 |
| 计算方式 | 已实现的 Bash 能力，其他运行时按需启用 | Python 代码执行 |
| 历史恢复 | 需要自行保存并恢复工作区 | 需要有效容器并按接口配置复用 |

面试解释架构时，应同时说明四件事。模型在哪里生成工具调用，工具代码在哪里执行，文件在哪里保存，以及进程或容器结束后如何恢复。这样才能把对话记忆、任务进度和工作区文件各自的职责讲清楚。
