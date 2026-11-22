import type { NextConfig } from 'next';

export default {
  agentRules: false,
  devIndicators: false,
  poweredByHeader: false,
  serverExternalPackages: ['bash-tool', 'just-bash'],
  typescript: { tsconfigPath: 'tsconfig.ui.json' },
} satisfies NextConfig;
