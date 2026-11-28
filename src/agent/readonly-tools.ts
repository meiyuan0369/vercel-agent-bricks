import type { ToolSet } from 'ai';

// Capability enforcement, not a prompt convention. No PowerShell, input,
// filesystem mutation, launch, or browser navigation tool is registered here.
export function readonlyWindowsTools(tools: ToolSet): ToolSet {
  return Object.fromEntries(
    ['windows_Snapshot', 'windows_Scrape']
      .filter((name) => tools[name])
      .map((name) => {
        const original = tools[name];
        return [
          name,
          {
            ...original,
            execute: async (
              input: Record<string, unknown>,
              options: Parameters<NonNullable<typeof original.execute>>[1],
            ) => {
              const safe = { ...input };
              delete safe.save_path;
              if (name === 'windows_Scrape') safe.use_sampling = false;
              return original.execute!(safe, options);
            },
          },
        ];
      }),
  );
}
