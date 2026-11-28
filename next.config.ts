import type { NextConfig } from 'next';
import { withWorkflow } from 'workflow/next';
import { resolve } from 'node:path';

const config = {
  distDir:
    process.env.NEXT_TEST_DIST === '1'
      ? '.next-test'
      : process.env.DESKTOP_RUNTIME === '1'
        ? '.next-desktop'
        : '.next',
  agentRules: false,
  devIndicators: false,
  poweredByHeader: false,
  serverExternalPackages: [
    'bash-tool',
    'just-bash',
    'better-sqlite3',
    'sqlite-vec',
    '@huggingface/transformers',
    'onnxruntime-node',
  ],
  typescript: { tsconfigPath: 'tsconfig.ui.json' },
} satisfies NextConfig;

export default withWorkflow(async (phase) => {
  process.env.WORKFLOW_TARGET_WORLD = 'local';
  const data = resolve(process.env.AGENT_DATA_DIRECTORY || 'data');
  process.env.WORKFLOW_LOCAL_DATA_DIR =
    phase === 'phase-production-build'
      ? resolve(data, 'workflow', 'build', process.env.DESKTOP_RUNTIME === '1' ? 'desktop' : 'web')
      : resolve(data, 'workflow', process.env.DESKTOP_RUNTIME === '1' ? 'desktop' : 'web');
  return config;
});
