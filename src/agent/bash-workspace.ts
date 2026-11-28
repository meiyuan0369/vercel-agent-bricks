import { createBashTool } from 'bash-tool';

export type BashWorkspace = Awaited<ReturnType<typeof createBashTool>>['tools'];

export async function createBashWorkspace(): Promise<BashWorkspace> {
  const { tools } = await createBashTool({
    destination: '/workspace',
  });
  return tools;
}
