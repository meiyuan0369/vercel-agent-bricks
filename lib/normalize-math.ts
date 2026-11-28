// Streamdown's math plugin uses $$ for both forms. Preserve Markdown code and existing math.
const inlineTokens =
  /(?<![\\`])(?<ticks>`+)(?!`)[\s\S]*?(?<!`)\k<ticks>(?!`)|(?<!\\)\$\$[\s\S]*?\$\$|(?<!\\)\\\[(?<block>[\s\S]*?)(?<!\\)\\\]|(?<!\\)\\\((?<inline>[^\r\n]*?)(?<!\\)\\\)/g;

function normalizeText(text: string): string {
  return text.replace(inlineTokens, (match, _ticks, block?: string, inline?: string) => {
    if (block?.trim()) return `\n\n$$\n${block.trim()}\n$$\n\n`;
    if (inline?.trim()) return `$$${inline.trim()}$$`;
    return match;
  });
}

export function normalizeMathDelimiters(markdown: string): string {
  if (!markdown.includes('\\(') && !markdown.includes('\\[')) return markdown;

  const opener = /^ {0,3}(`{3,}|~{3,})[^\r\n]*(?:\r?\n|$)/gm;
  let result = '';
  let cursor = 0;

  for (let fence = opener.exec(markdown); fence; fence = opener.exec(markdown)) {
    const marker = fence[1][0];
    const closer = new RegExp(`^ {0,3}${marker}{${fence[1].length},}[ \\t]*(?:\\r?\\n|$)`, 'gm');
    closer.lastIndex = opener.lastIndex;
    const end = closer.test(markdown) ? closer.lastIndex : markdown.length;
    result += normalizeText(markdown.slice(cursor, fence.index)) + markdown.slice(fence.index, end);
    cursor = end;
    opener.lastIndex = end;
  }

  return result + normalizeText(markdown.slice(cursor));
}
