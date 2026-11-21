import { Agent, fetch as undiciFetch, ProxyAgent } from 'undici';
import { connectModel, isModelProfile, modelChoices, profileLabels, supportedEfforts, type ModelConnection, type ReasoningEffort } from '../src/agent/model-routing.ts';

export type ChatModelOption = { id: string; label: string; efforts: readonly ReasoningEffort[] };

const proxyAgents = new Map<string, ProxyAgent>();
const directAgent = new Agent();
// Provider adapters use the standard fetch interface for URL-based API requests.
const fetchWithDispatcher = undiciFetch as unknown as (
  input: Parameters<typeof fetch>[0],
  init: RequestInit & { dispatcher: Agent | ProxyAgent },
) => ReturnType<typeof fetch>;

function proxyAgent(url: string): ProxyAgent {
  let dispatcher = proxyAgents.get(url);
  if (!dispatcher) {
    dispatcher = new ProxyAgent(url);
    proxyAgents.set(url, dispatcher);
  }
  return dispatcher;
}

function fetchForProxy(proxy: string | undefined): typeof fetch {
  const url = proxy?.trim();
  const dispatcher = url ? proxyAgent(url) : directAgent;
  // Use the same Undici version for fetch and its dispatcher.
  return (input, init) => fetchWithDispatcher(input, { ...init, dispatcher });
}

function modelOption(connection: ModelConnection, source: string): ChatModelOption {
  return {
    id: `${source}/${connection.profile}/${connection.modelId}`,
    label: `${profileLabels[connection.profile]} · ${connection.modelId}`,
    efforts: supportedEfforts(connection),
  };
}

export function chatModelOptions(): ChatModelOption[] {
  const models = new Map<string, ChatModelOption>();
  try {
    const model = modelOption(connectModel(), 'default');
    models.set(model.label, model);
  } catch {
    // A named profile can still be configured independently.
  }

  for (const profile of Object.keys(modelChoices).filter(isModelProfile)) {
    for (const modelId of modelChoices[profile]) {
      try {
        const model = modelOption(connectModel(profile, modelId), 'profile');
        if (!models.has(model.label)) models.set(model.label, model);
      } catch {
        break;
      }
    }
  }
  return [...models.values()];
}

export function connectChatModel(id: string): ModelConnection {
  const [source, profile, ...model] = id.split('/');
  if (source === 'default') {
    const connection = connectModel(undefined, undefined, fetchForProxy);
    if (modelOption(connection, source).id === id) return connection;
  }
  if (source === 'profile' && isModelProfile(profile) && modelChoices[profile].includes(model.join('/'))) {
    return connectModel(profile, model.join('/'), fetchForProxy);
  }
  throw new Error('当前会话的模型不可用。');
}
