import { Agent, fetch as undiciFetch, ProxyAgent } from 'undici';

const directAgent = new Agent();
const proxyAgents = new Map<string, ProxyAgent>();

// The provider adapters use the standard fetch interface for URL-based requests.
const fetchWithDispatcher = undiciFetch as unknown as (
  input: Parameters<typeof fetch>[0],
  init: RequestInit & { dispatcher: Agent | ProxyAgent },
) => ReturnType<typeof fetch>;

export function fetchForProxy(proxy: string | undefined): typeof fetch {
  const url = proxy?.trim();
  let dispatcher: Agent | ProxyAgent = directAgent;
  if (url) {
    dispatcher = proxyAgents.get(url) ?? new ProxyAgent(url);
    proxyAgents.set(url, dispatcher);
  }
  // Keep fetch and its dispatcher on the same version of Undici.
  return (input, init) => fetchWithDispatcher(input, { ...init, dispatcher });
}
