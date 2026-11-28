import { readFile, rename, writeFile } from 'node:fs/promises';

export type WeixinTurn = { user: string; assistant: string };

function isTurn(value: unknown): value is WeixinTurn {
  return (
    value !== null &&
    typeof value === 'object' &&
    'user' in value &&
    typeof value.user === 'string' &&
    'assistant' in value &&
    typeof value.assistant === 'string'
  );
}

export async function loadWeixinHistory(path: string, ownerId: string): Promise<WeixinTurn[]> {
  let contents: string;
  try {
    contents = await readFile(path, 'utf8');
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
      return [];
    }
    throw error;
  }

  let saved: unknown;
  try {
    saved = JSON.parse(contents);
  } catch {
    throw new Error(`微信历史文件无法解析。请检查 ${path}。`);
  }
  if (
    !saved ||
    typeof saved !== 'object' ||
    !('ownerId' in saved) ||
    typeof saved.ownerId !== 'string' ||
    !('turns' in saved) ||
    !Array.isArray(saved.turns) ||
    !saved.turns.every(isTurn)
  ) {
    throw new Error(`微信历史文件格式无效。请检查 ${path}。`);
  }
  if (saved.ownerId !== ownerId) {
    throw new Error(`微信历史属于另一个绑定账号。请检查 ${path}。`);
  }
  return saved.turns;
}

export async function saveWeixinHistory(
  path: string,
  ownerId: string,
  turns: WeixinTurn[],
): Promise<void> {
  const pendingPath = `${path}.tmp`;
  await writeFile(pendingPath, `${JSON.stringify({ ownerId, turns }, null, 2)}\n`, { mode: 0o600 });
  await rename(pendingPath, path);
}
