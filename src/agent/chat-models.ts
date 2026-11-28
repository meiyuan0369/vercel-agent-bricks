import {
  connectModel,
  isModelProfile,
  modelChoices,
  profileLabels,
  supportedEfforts,
  type ModelConnection,
  type ReasoningEffort,
} from './model-routing.ts';
import { fetchForProxy } from './model-transport.ts';

export type ChatModelOption = { id: string; label: string; efforts: readonly ReasoningEffort[] };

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
  if (
    source === 'profile' &&
    isModelProfile(profile) &&
    modelChoices[profile].includes(model.join('/'))
  ) {
    return connectModel(profile, model.join('/'), fetchForProxy);
  }
  throw new Error('当前会话的模型不可用。');
}
