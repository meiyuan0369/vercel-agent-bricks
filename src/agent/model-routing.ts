import { createGateway } from '@ai-sdk/gateway';
import { createOpenAI } from '@ai-sdk/openai';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import type { LanguageModel } from 'ai';

const openAIModels = ['gpt-6.1-terra', 'gpt-6.2-sol', 'gpt-6-luna'];

export const modelChoices = {
  openai: openAIModels,
  relay: ['deepseek-v4.1-flash', 'glm-5.3-flash', 'minimax-m3.1-flash'],
  gateway: openAIModels.map((id) => `openai/${id}`),
};

export type ModelProfile = keyof typeof modelChoices;

export const profileLabels: Record<ModelProfile, string> = {
  openai: 'OpenAI 官方',
  relay: '中转站',
  gateway: 'Vercel AI Gateway',
};

export interface ModelConnection {
  profile: ModelProfile;
  modelId: string;
  model: LanguageModel;
  proxy: string | undefined;
}

export function isModelProfile(value: string): value is ModelProfile {
  return Object.hasOwn(modelChoices, value);
}

export function connectModel(
  profile?: ModelProfile,
  selectedModelId?: string,
  fetchForProxy?: (proxy: string | undefined) => typeof fetch | undefined,
): ModelConnection {
  if (profile === 'gateway') {
    const apiKey = process.env.AI_GATEWAY_API_KEY?.trim();
    if (!apiKey) throw new Error('请在 .env 中填写 AI_GATEWAY_API_KEY。');

    const modelId =
      selectedModelId ?? (process.env.AI_GATEWAY_MODEL?.trim() || modelChoices.gateway[0]);
    const proxy = process.env.HTTPS_PROXY;
    return {
      profile,
      modelId,
      model: createGateway({ apiKey, fetch: fetchForProxy?.(proxy) })(modelId),
      proxy,
    };
  }

  const prefix = profile === 'relay' ? 'RELAY' : 'LLM';
  const baseURL = process.env[`${prefix}_BASE_URL`]?.trim().replace(/\/+$/, '');
  const apiKey = process.env[`${prefix}_API_KEY`]?.trim();
  const modelId = selectedModelId ?? process.env[`${prefix}_MODEL`]?.trim();
  if (!baseURL || !apiKey || !modelId) {
    throw new Error(
      `请在 .env 中填写 ${prefix}_BASE_URL、${prefix}_API_KEY 和 ${prefix}_MODEL，或通过 /use 指定模型。`,
    );
  }

  const endpoint = URL.parse(baseURL);
  if (
    !endpoint ||
    !['http:', 'https:'].includes(endpoint.protocol) ||
    /\/(?:chat\/completions|responses)$/.test(endpoint.pathname)
  ) {
    throw new Error(
      `${prefix}_BASE_URL 应为 HTTP(S) 基础地址，结尾无需 /chat/completions 或 /responses。`,
    );
  }

  const official = endpoint.origin === 'https://api.openai.com';
  if ((profile === 'openai' && !official) || (profile === 'relay' && official)) {
    throw new Error('连接模式与 API 地址不匹配。openai 用于官方 API，relay 用于中转站。');
  }

  const proxy = prefix === 'RELAY' ? process.env.RELAY_HTTPS_PROXY : process.env.HTTPS_PROXY;
  const providerOptions = { apiKey, baseURL, fetch: fetchForProxy?.(proxy) };
  const model = official
    ? createOpenAI(providerOptions).responses(modelId)
    : createOpenAICompatible({ name: 'configured-provider', ...providerOptions }).chatModel(
        modelId,
      );

  return {
    profile: official ? 'openai' : 'relay',
    modelId,
    model,
    proxy,
  };
}

const reasoningEfforts = ['none', 'low', 'medium', 'high', 'xhigh', 'max'] as const;
export type ReasoningEffort = (typeof reasoningEfforts)[number];

export function supportedEfforts(connection: ModelConnection): readonly ReasoningEffort[] {
  const gatewayPrefix = 'openai/';
  if (
    connection.profile === 'relay' ||
    (connection.profile === 'gateway' && !connection.modelId.startsWith(gatewayPrefix))
  )
    return [];
  const modelId =
    connection.profile === 'gateway'
      ? connection.modelId.slice(gatewayPrefix.length)
      : connection.modelId;
  if (modelId === 'gpt-6.2-sol') return reasoningEfforts.slice(1);
  return openAIModels.includes(modelId) ? reasoningEfforts : [];
}
