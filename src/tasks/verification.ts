import { stat, readFile, realpath } from 'node:fs/promises';
import type { Criterion, Check } from './work-types.ts';
import { digest } from '../files/workspace.ts';
import { invokeNative, textOf } from './native-tools.ts';
import { classifyOutcome } from '../agent/run-guard.ts';
import { browserAddressCommand } from './browser-address.ts';
export async function checkCriterion(c: Criterion): Promise<Check> {
  const observedAt = new Date().toISOString();
  try {
    if (c.kind === 'file') {
      const info = await stat(c.path),
        correctType = c.type === 'directory' ? info.isDirectory() : info.isFile();
      let passed = correctType;
      let sha256: string | undefined, contains: boolean | undefined;
      if (c.minBytes !== undefined) passed &&= info.size >= c.minBytes;
      if (info.isFile() && info.size <= 64 * 1024 * 1024) {
        const bytes = await readFile(c.path);
        sha256 = digest(bytes);
        if (c.sha256) passed &&= sha256 === c.sha256.toLowerCase();
        if (c.contains) {
          contains = bytes.toString('utf8').includes(c.contains);
          passed &&= contains;
        }
      } else if (c.sha256 || c.contains)
        return {
          criterion: c,
          status: 'unknown',
          observedAt,
          evidence: '文本/哈希检查仅支持不超过 64 MB 的文件',
        };
      return {
        criterion: c,
        status: passed ? 'passed' : 'failed',
        observedAt,
        evidence: {
          path: await realpath(c.path),
          size: info.size,
          sha256,
          contains,
          type: info.isDirectory() ? 'directory' : 'file',
        },
      };
    }
    if (c.kind === 'window') {
      const prefix = c.focused
        ? 'Add-Type -TypeDefinition \'using System;using System.Runtime.InteropServices;public class VerifyForeground{[DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();}\'; $workHandle=[VerifyForeground]::GetForegroundWindow().ToInt64(); '
        : '';
      const result = await invokeNative(
        'windows_PowerShell',
        {
          command:
            prefix +
            'Get-Process | Where-Object { $_.MainWindowTitle' +
            (c.focused ? ' -and $_.MainWindowHandle.ToInt64() -eq $workHandle' : '') +
            ' } | Select-Object ProcessName,MainWindowTitle | ConvertTo-Json -Compress',
          timeout: 15,
        },
        'verify-window',
      );
      if (classifyOutcome(result, false, 'windows_PowerShell') !== 'returned')
        return { criterion: c, status: 'unknown', observedAt, evidence: result };
      const raw = textOf(result),
        start = raw.search(/[\[{]/),
        end = Math.max(raw.lastIndexOf(']'), raw.lastIndexOf('}'));
      let rows = JSON.parse(raw.slice(start, end + 1));
      if (!Array.isArray(rows)) rows = [rows];
      const match = rows.filter(
        (r: { ProcessName: string; MainWindowTitle: string }) =>
          r.MainWindowTitle?.includes(c.titleIncludes) &&
          (!c.process || r.ProcessName.toLowerCase() === c.process.toLowerCase()),
      );
      return {
        criterion: c,
        status: match.length ? 'passed' : 'failed',
        observedAt,
        evidence: match,
      };
    }
    if (c.mode === 'http') {
      const response = await fetch(c.url, { signal: AbortSignal.timeout(20000) });
      const body = (await response.text()).slice(0, 2_000_000);
      return {
        criterion: c,
        status: response.ok && body.includes(c.textIncludes) ? 'passed' : 'failed',
        observedAt,
        evidence: {
          source: 'fresh-http',
          url: response.url,
          httpStatus: response.status,
          textPresent: body.includes(c.textIncludes),
        },
      };
    }
    const address = async () => {
      const output = await invokeNative(
        'windows_PowerShell',
        { command: browserAddressCommand, timeout: 15 },
        'verify-browser-address',
      );
      const text = textOf(output);
      return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as {
        url: string | null;
        handle: number;
        title: string;
      };
    };
    const before = await address();
    if (!before.url)
      return {
        criterion: c,
        status: 'unknown',
        observedAt,
        evidence: {
          reason: '无法从前台浏览器地址栏读取 URL；不能把请求 URL 或页面内链接当作已打开页面',
        },
      };
    const observed = new URL(before.url.startsWith('http') ? before.url : 'https://' + before.url),
      expected = new URL(c.url);
    if (
      observed.origin !== expected.origin ||
      observed.pathname !== expected.pathname ||
      (expected.search && observed.search !== expected.search)
    )
      return {
        criterion: c,
        status: 'failed',
        observedAt,
        evidence: { observedUrl: observed.href },
      };
    const body = textOf(
      await invokeNative(
        'windows_Scrape',
        { url: c.url, use_dom: true, use_sampling: false },
        'verify-dom',
      ),
    );
    const after = await address();
    if (after.handle !== before.handle || after.url !== before.url)
      return {
        criterion: c,
        status: 'unknown',
        observedAt,
        evidence: '读取 DOM 期间前台窗口或地址改变，需要重新检查',
      };
    return {
      criterion: c,
      status: body.includes(c.textIncludes) ? 'passed' : 'failed',
      observedAt,
      evidence: {
        source: 'active-tab',
        observedUrl: observed.href,
        windowHandle: before.handle,
        textPresent: body.includes(c.textIncludes),
        excerpt: body.slice(0, 12000),
      },
    };
  } catch (error) {
    return {
      criterion: c,
      status: (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'failed' : 'unknown',
      observedAt,
      evidence: (error as Error).message,
    };
  }
}
export async function checkAll(criteria: Criterion[]) {
  const results: Check[] = [];
  for (const c of criteria) results.push(await checkCriterion(c));
  return results;
}
