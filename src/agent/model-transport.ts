import { Agent, fetch as undiciFetch, ProxyAgent } from 'undici';

let directAgent: Agent | undefined;
const proxyAgents = new Map<string, ProxyAgent>();
// Use the fetch implementation and dispatcher from the same Undici version.
const fetchWithDispatcher = undiciFetch as unknown as (
  input: Parameters<typeof fetch>[0],
  init: RequestInit & { dispatcher: Agent | ProxyAgent },
) => ReturnType<typeof fetch>;

export function fetchForProxy(proxy: string | undefined): typeof fetch {
  const url = proxy?.trim();
  let dispatcher: Agent | ProxyAgent = (directAgent ??= new Agent());
  if (url) {
    dispatcher = proxyAgents.get(url) ?? new ProxyAgent(url);
    proxyAgents.set(url, dispatcher);
  }
  return (input, init) => fetchWithDispatcher(input, { ...init, dispatcher });
}
