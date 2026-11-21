import type { NextConfig } from 'next';

export default {
  agentRules: false,
  devIndicators: false,
  poweredByHeader: false,
  typescript: { tsconfigPath: 'tsconfig.ui.json' },
} satisfies NextConfig;
