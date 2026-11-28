import { connectWindowsMCP } from './windows-mcp.ts';

type Connection = Awaited<ReturnType<typeof connectWindowsMCP>>;
type ServiceState = {
  connection?: Connection;
  pending?: Promise<Connection>;
  handlersRegistered?: boolean;
};

// 开发热更新会重新加载模块，连接保存在当前 Node.js 进程的 globalThis 上。
const runtime = globalThis as typeof globalThis & { windowsMcpWebService?: ServiceState };
const service = (runtime.windowsMcpWebService ??= {});

if (!service.handlersRegistered) {
  // 只在第一次加载时注册关闭处理，后续热更新复用同一个状态对象。
  const stop = () => {
    void service.connection?.close().catch(() => {});
  };
  process.once('exit', stop);
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  service.handlersRegistered = true;
}

export async function getWindowsMCPService() {
  if (service.connection?.isConnected()) {
    return { ...service.connection, reused: true };
  }
  const reused = service.pending !== undefined;
  if (!service.pending) {
    service.pending = connectWindowsMCP().then((connection) => {
      service.connection = connection;
      return connection;
    });
  }
  const pending = service.pending;
  try {
    const connection = await pending;
    return { ...connection, reused };
  } finally {
    if (service.pending === pending) service.pending = undefined;
  }
}
