import { APICallError, RetryError } from 'ai';
import type { ModelConnection } from './model-routing.ts';
import { GuardStoppedError } from './run-guard.ts';
export function describeModelError(error: unknown, connection: ModelConnection): string {
  if (error instanceof GuardStoppedError) return error.message;
  const cause = RetryError.isInstance(error) ? error.lastError : error;
  if (APICallError.isInstance(cause)) {
    const status = cause.statusCode;
    if (
      (status === 400 || status === 403) &&
      /reasoning\.summary|reasoning summar/i.test(cause.message)
    ) {
      return `模型服务拒绝返回推理摘要（HTTP ${status}）。请检查所选模型的摘要支持和 API 账户权限。`;
    }
    if (status === 401 || status === 403)
      return `模型服务拒绝请求（HTTP ${status}）。请检查 API 密钥和访问权限。`;
    if (status === 429) return '模型服务限制请求（HTTP 429）。请检查额度或稍后重试。';
    if (status === 404)
      return `模型服务返回 HTTP 404（请求模型：${connection.modelId}）。请检查此模型与 API 地址是否可用；也可能是供应商路由暂时不可用。`;
    if (status !== undefined)
      return `模型服务返回 HTTP ${status}。请检查模型、API 地址或服务状态。`;
    return connection.proxy?.trim()
      ? '未通过配置的代理连接到模型服务。请检查代理是否运行及代理地址。'
      : '未能直连模型服务。请检查 API 地址和网络；官方线路使用 .env 中的 HTTPS_PROXY。';
  }
  return '模型请求未完成，请重试。';
}
