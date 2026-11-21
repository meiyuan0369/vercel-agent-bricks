# 学习 Agent 日志

- 2026-11-19：安装 Vercel AI SDK，用 `ToolLoopAgent` 跑通 CLI 对话和本机时间工具。
- 2026-11-20 17:21：添加 `readTextFile`，验证模型调用本地文件工具。
- 2026-11-20 19:20：改用流式输出，观察文字和工具结果，单轮步数上限调到 8。
- 2026-11-20：接通 OpenAI 官方 Responses API，实测 Terra 调用本机工具。
- 2026-11-20 20:01：完成官方 API 和中转站的启动参数切换。瓶颈是换模型或供应商还得重新启动会话。
- 2026-11-20：接入 AI Gateway SDK，增加 `/models`、`/use` 和 `/effort`。模拟验证三条路由，实测 Luna 以 `low` 返回结果。内网中转站的真实 HTTP 请求超时，Gateway 待配置密钥。
