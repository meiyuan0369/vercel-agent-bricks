import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile, access } from 'node:fs/promises';
import { resolve, dirname, relative, sep } from 'node:path';
import ts from 'typescript';

const root = resolve(import.meta.dirname, '..');
async function sources(directory) {
  const files = [];
  for (const item of await readdir(resolve(root, directory), { withFileTypes: true })) {
    if (item.name.startsWith('.')) continue;
    const path = directory + '/' + item.name;
    if (item.isDirectory()) files.push(...(await sources(path)));
    else if (/\.(tsx?|mjs|cjs)$/.test(path)) files.push(path);
  }
  return files;
}

test('runtime imports resolve and do not depend on test fixtures or React view modules from src', async () => {
  const files = (
    await Promise.all(
      ['app', 'components', 'hooks', 'lib', 'src', 'workflows', 'desktop'].map(sources),
    )
  ).flat();
  for (const file of files) {
    const ast = ts.createSourceFile(
      file,
      await readFile(resolve(root, file), 'utf8'),
      ts.ScriptTarget.Latest,
      true,
    );
    const imports = [];
    function visit(node) {
      if (
        (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
        node.moduleSpecifier &&
        ts.isStringLiteralLike(node.moduleSpecifier)
      )
        imports.push(node.moduleSpecifier.text);
      if (
        ts.isCallExpression(node) &&
        (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
          node.expression.getText(ast) === 'require') &&
        node.arguments[0] &&
        ts.isStringLiteralLike(node.arguments[0])
      )
        imports.push(node.arguments[0].text);
      ts.forEachChild(node, visit);
    }
    visit(ast);
    for (const spec of imports.filter((s) => s.startsWith('.') || s.startsWith('@/'))) {
      const base = spec.startsWith('@/registry/')
        ? resolve(root, 'components/ui', spec.split('/').at(-1))
        : spec.startsWith('@/')
          ? resolve(root, spec.slice(2))
          : resolve(root, dirname(file), spec);
      const target = relative(root, base).split(sep).join('/');
      assert.ok(!target.startsWith('tests/'), `${file} imports test content: ${spec}`);
      if (file.startsWith('src/'))
        assert.ok(
          !/^(app|components|hooks)\//.test(target),
          `${file} depends on a UI module: ${spec}`,
        );
      let exists = false;
      for (const suffix of ['', '.ts', '.tsx', '.mjs', '.cjs']) {
        try {
          await access(base + suffix);
          exists = true;
          break;
        } catch {}
      }
      assert.ok(exists, `${file} has an unresolved relative import: ${spec}`);
    }
  }
});
