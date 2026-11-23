import type { NextConfig } from 'next';

export default {
  distDir: process.env.DESKTOP_RUNTIME === '1' ? '.next-desktop' : '.next',
  agentRules: false,
  devIndicators: false,
  poweredByHeader: false,
  serverExternalPackages: ['bash-tool', 'just-bash', 'better-sqlite3', 'sqlite-vec'],
  typescript: { tsconfigPath: 'tsconfig.ui.json' },
} satisfies NextConfig;
