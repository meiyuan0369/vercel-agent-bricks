// Node's ICU word segmenter handles Chinese; keep technical identifiers as
// separate encoded tokens so FTS punctuation cannot turn -14 into 14.
export const keywordVersion = 'icu-zh-identifiers-aliases-v1';
const segmenter = new Intl.Segmenter('zh-CN', { granularity: 'word' });
const stop = new Set(
  '的 了 是 我 你 他 它 在 和 与 或 吗 呢 啊 吧 请 帮 帮我 一下 怎么 如何 什么 哪些 是否 这个 那个 一个 之前 现在 进行 可以 能够 需要 the a an is are how what to of in for'.split(
    ' ',
  ),
);
const aliases = [
  ['edge', '微软浏览器', 'microsoft edge'],
  ['vscode', 'vs code', 'visual studio code'],
  ['windows-mcp', 'windows mcp'],
  ['wechat', '微信'],
  ['nodejs', 'node.js'],
  ['react-native', 'react native'],
];
const normalize = (text: string) => text.normalize('NFKC').toLowerCase();
const encode = (term: string) => `identifier${Buffer.from(term).toString('hex')}`;
export function keywordTerms(text: string) {
  const normalized = normalize(text);
  const terms = new Set(
    [...segmenter.segment(normalized)]
      .filter((s) => s.isWordLike && !stop.has(s.segment))
      .map((s) => s.segment),
  );
  const identifiers = new Set(
    normalized.match(
      /\b[a-z][a-z0-9]*(?:[_./\\:=+\-]+[a-z0-9]+)+\b|\bv?\d+(?:\.\d+){1,3}\b|(?<![\w])-\d+\b/g,
    ) ?? [],
  );
  for (const group of aliases)
    if (
      group.some((alias) =>
        /^[a-z]/.test(alias)
          ? new RegExp(
              `(^|[^a-z0-9])${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`,
            ).test(normalized)
          : normalized.includes(alias),
      )
    )
      terms.add(group[0]);
  const exactTokens = [...identifiers].map(encode);
  return {
    terms: [...terms],
    identifiers: [...identifiers],
    exactTokens,
    tokens: [...terms, ...exactTokens].join(' '),
  };
}
export function keywordQuery(text: string) {
  const data = keywordTerms(text);
  const searchTerms = [...new Set([...data.exactTokens, ...data.terms])].slice(0, 32);
  // Quote every token; user input is never interpreted as FTS operators.
  return {
    ...data,
    expression: searchTerms.map((term) => `"${term.replace(/"/g, '""')}"`).join(' OR '),
  };
}
