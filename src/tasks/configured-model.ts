import type { LanguageModel } from 'ai';
import { WORKFLOW_SERIALIZE, WORKFLOW_DESERIALIZE } from '@ai-sdk/provider-utils';
import { generateConfiguredModelStep, streamConfiguredModelStep } from './work-model-steps.ts';

type NativeModel = Extract<LanguageModel, { specificationVersion: 'v4' }>;
// Only an application model-selection ID crosses the durable boundary. Secrets,
// proxy dispatchers and provider clients are recreated in the Node model step.
export class ConfiguredWorkModel implements NativeModel {
  readonly specificationVersion = 'v4';
  readonly provider = 'configured-work';
  readonly supportedUrls = {};
  readonly selection: string;
  readonly modelId: string;
  constructor(selection: string) {
    this.selection = selection;
    this.modelId = selection.split('/').slice(2).join('/');
  }
  static [WORKFLOW_SERIALIZE](model: ConfiguredWorkModel) {
    return { selection: model.selection };
  }
  static [WORKFLOW_DESERIALIZE](data: { selection: string }) {
    return new ConfiguredWorkModel(data.selection);
  }
  async doGenerate(options: Parameters<NativeModel['doGenerate']>[0]) {
    return generateConfiguredModelStep(this.selection, options);
  }
  async doStream(options: Parameters<NativeModel['doStream']>[0]) {
    return streamConfiguredModelStep(this.selection, options);
  }
}
