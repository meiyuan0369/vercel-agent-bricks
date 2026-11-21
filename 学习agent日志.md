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

# 项目结构

日常使用 `npm run ui`，由一个 Next.js 进程在 `127.0.0.1:3000` 提供网页和同源 `/api/chat`。Agent 在处理请求时由后端创建，网页和 Agent 之间无需再启动单独的服务。`npm run chat` 保留为独立的终端入口，可用来学习 `agent.stream()`、验证模型连接和排查工具问题。

微信首次使用时运行 `npm run weixin:login` 并扫码，之后用 `npm run weixin` 启动本机监听。微信会话中的 `/ping` 用于验证连接，普通文字交给共享 Agent。每轮用户和助手的原文写入 `.weixin/history.json`，监听重启后载入。

为好友绑定时运行 `npm run weixin:login -- friend-1`，把终端显示的临时二维码交给对应好友。扫码确认后在独立终端运行 `npm run weixin -- friend-1`。每位好友使用不同别名，各监听进程只处理对应扫码账号的私聊。好友可用时间和公开搜索工具。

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
│   │   ├── local-agent.ts            [AI 编写] 装配官方 ToolLoopAgent，微信好友入口使用公共工具
│   │   ├── model-routing.ts          [AI 编写] 用官方适配器连接 OpenAI、中转站和 AI Gateway，配置推理强度
│   │   ├── model-transport.ts        [AI 编写] 为模型请求提供直连或指定代理的网络连接
│   │   ├── read-text-file.ts         [AI 编写] 注册受项目路径和文件大小限制的文本读取工具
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
├── next.config.ts                    [AI 编写] Next.js 运行配置及网页 TypeScript 配置入口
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
