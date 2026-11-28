# 源码整理说明（2026-11-28）

本轮按运行入口、静态导入和现有回归测试检查本仓库的应用源码、配置及测试；未修改第三方 npm 包、上游 UI 组件或同级 Windows-MCP 源码。下面区分结构重构与实际行为变化，避免把移动文件误解成增加能力。

## 正式运行中移除的实验内容

1. `long_task.py`、`interactive_task.py` 从 `src/sandbox/image` 移至 `tests/fixtures/sandbox`。Dockerfile 移除对应 COPY 和 `/opt/agent-examples`；正式镜像只准备运行环境，测试通过文件工具显式传入测试容器。
2. CLI/微信仍使用的虚拟 Bash 不再创建 `demo.txt`，相关系统说明也不再宣称存在示例文件。
3. 删除已无调用方的 `bash-worker.mjs`、`bash-worker-workspace.ts`。它们曾用来处理 Next 开发模式与 just-bash 的运行时冲突；网页已改用真正 Docker 沙箱，不需要留下第二条未使用的执行路径。
4. 删除 Electron 正式入口里的 `DESKTOP_SMOKE` 自检分支。UI 自动化保留在 `tests` 的独立 Electron 脚本中。
5. 删除聊天 HTTP 路由中已无实际清理行为的空 `dispose()` 及其调用。

新版镜像为 `local-agent-code-sandbox:2`，容器名包含新版策略摘要，防止复用仍带测试文件的旧容器。旧容器/镜像不会自动删除；已有数据库、附件、导出产物和微信凭据保持原位。旧临时容器的终端 ID 无法在新版容器中恢复，不能把新容器当成旧进程的继续。

## 职责与依赖整理

| 原位置/职责                                       | 当前位置                                                                                                                                          |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app/chat-workspace.tsx` 同时处理历史、布局和聊天 | `components/chat/workspace.tsx`（外层布局）、`panel.tsx`（对话与输入）、`hooks/use-chat-history.ts`（同步与迁移）、`transport.ts`（请求历史整理） |
| `app` 内消息、事实面板、工作进度组件              | `components/chat`、`components/work`                                                                                                              |
| `app/work-session.ts`                             | `hooks/use-work-session.ts`                                                                                                                       |
| 后端从 React 消息组件导入类型                     | `src/shared/chat-types.ts`，前后端都只引用类型契约                                                                                                |
| `app/chat-models.ts` 的服务端模型选择             | `src/agent/chat-models.ts`，模型网络逻辑不再放在路由目录                                                                                          |
| `work-tools.ts` 内目录边界与文件写入              | `src/files/workspace.ts`                                                                                                                          |
| `work-tools.ts` 内 MCP 调用和控制释放             | `src/tasks/native-tools.ts`                                                                                                                       |
| `work-tools.ts` 内文件/窗口/网页验收              | `src/tasks/verification.ts`                                                                                                                       |
| `docker.ts` 内宿主 Docker 子进程通信              | `src/sandbox/docker-client.ts`                                                                                                                    |
| `docker.ts` 内容器标识、资源策略与路径校验        | `src/sandbox/policy.ts`                                                                                                                           |
| `docker.ts` 内嵌的 Python 文件传输代码            | `src/sandbox/file-helper.py`                                                                                                                      |
| 聊天路由内供应商错误解释                          | `src/agent/model-errors.ts`                                                                                                                       |

沙箱文件导入导出原先动态导入任务工具，而任务工具又导入沙箱工具，形成反向依赖。现在两者直接依赖底层 `src/files/workspace.ts`，文件边界和拒绝覆盖规则只有一份实现。

`work-tools.ts` 现在只负责工具目录、动作路由及下载。`docker.ts` 负责容器生命周期并实现官方 Sandbox 接口；公开导出保留稳定入口。没有把 Workflow 的持久化步骤移动到新文件或改名，避免仅为排版改变已有执行步骤标识。

## 为什么这些内容保留

- **独立测试与夹具**：用于发现重构后历史覆盖、重复执行和状态误判。正式入口不导入 `tests`；删除测试本身不会改善运行结构。
- **旧历史迁移**：原 localStorage/JSON/JSONL 的一次性迁移会保护既有用户记录，不是演示代码。迁移成功有标记，不会每次重复导入。
- **事实的 test 空间**：隔离用户提出的虚构、假设和测试偏好，避免污染真实画像，属于产品数据规则。
- **SQLite 任务状态与 Workflow Local World**：前者存业务计划、证据和用户可见记录；后者存引擎恢复状态，职责不同。
- **两类 Bash**：CLI/微信当前仍使用受限的 just-bash；网页/桌面通过 Docker 运行真实程序。按入口保留，并明确能力差异，未强行合并不同执行语义。
- **`experimental_hook`**：这是所安装 Workflow API 的参数名称，参与启动幂等性，不是用来演示的测试分支。
- **官方组件**：没有因为文件长就拆改 AI Elements、基础 UI 或 node_modules 源码；它们保留原来的升级与许可证边界。

没有尝试把所有相似的 `textOf`、状态判断或错误处理强行合并：例如 MCP 内容提取与防循环归一化语义不同，错误分类也不等于用户界面文案。按“同一规则有两个实现”识别重复，而不是仅看函数名字相似。

## 可读性与后续维护

添加固定版本 Prettier、`npm run format` 和 `format:check`。应用源码展开为统一缩进，保留必要边界注释；上游组件、私有数据和生成目录不参与格式化。新增 `.env.example`、根 README、测试说明及完整逐文件结构，补上 `desktop:build`，避免每次更新共享后台都必须重新打包 Electron 壳。

此次没有扩大模型/工具权限、改变代理路由、删除用户数据库或接入新 Agent 框架。准备公开发布时仍需独立处理依赖安全审计、安装分发、授权策略及多租户隔离；源码可读性整理不等于完成这些发行工作。
