import { createHash } from 'node:crypto';
import type { ToolSet } from 'ai';

export type GuardReason =
  | 'repeat'
  | 'repeated-failure'
  | 'cycle'
  | 'no-progress'
  | 'tool-timeout'
  | 'user-control'
  | 'cancelled'
  | 'run-timeout'
  | 'step-limit';
export type GuardSummary = {
  status: 'running' | 'warning' | 'paused' | 'cancelled';
  reason?: GuardReason;
  message: string;
  calls: number;
  staleObservations: number;
};
export type GuardPolicy = {
  repeatWarn: number;
  repeatStop: number;
  failureStop: number;
  cycleRepeats: number;
  staleWarn: number;
  staleStop: number;
  toolTimeoutMs: number;
  runTimeoutMs: number;
};

export const defaultGuardPolicy: GuardPolicy = {
  repeatWarn: 3,
  repeatStop: 5,
  failureStop: 3,
  cycleRepeats: 3,
  staleWarn: 8,
  staleStop: 14,
  toolTimeoutMs: 60_000,
  runTimeoutMs: 30 * 60_000,
};

export function guardPolicyFromEnv(): GuardPolicy {
  const read = (name: string, fallback: number, minimum = 1, maximum = Number.MAX_SAFE_INTEGER) => {
    const value = Number(process.env[name]);
    return Number.isSafeInteger(value) && value >= minimum ? Math.min(value, maximum) : fallback;
  };
  const repeatWarn = read('AGENT_REPEAT_WARN', defaultGuardPolicy.repeatWarn, 2, 32);
  const staleWarn = read('AGENT_STALE_WARN', defaultGuardPolicy.staleWarn, 2);
  return {
    repeatWarn,
    repeatStop: Math.max(
      repeatWarn + 1,
      read('AGENT_REPEAT_STOP', defaultGuardPolicy.repeatStop, 3, 64),
    ),
    failureStop: read('AGENT_FAILURE_STOP', defaultGuardPolicy.failureStop, 2, 64),
    cycleRepeats: read('AGENT_CYCLE_REPEATS', defaultGuardPolicy.cycleRepeats, 3, 16),
    staleWarn,
    staleStop: Math.max(staleWarn + 1, read('AGENT_STALE_STOP', defaultGuardPolicy.staleStop, 3)),
    toolTimeoutMs: read('AGENT_TOOL_TIMEOUT_MS', defaultGuardPolicy.toolTimeoutMs, 100),
    runTimeoutMs: read('AGENT_RUN_TIMEOUT_MS', defaultGuardPolicy.runTimeoutMs, 1000),
  };
}

// Preserve user arguments (including meaningful timestamps and coordinates).
// Only results from known observation tools have volatile presentation removed.
export function stableValue(value: unknown, observation = false): unknown {
  if (value instanceof Error) return { name: value.name, message: value.message };
  if (typeof value === 'string') {
    if (value.startsWith('data:image/')) return '[image]';
    return observation
      ? value
          .split('\n')
          .filter(
            (line) =>
              !/^\s*(?:cursor position|mouse position|capture time|elapsed|timestamp|screenshot taken at)\s*:/i.test(
                line,
              ),
          )
          .join('\n')
      : value;
  }
  if (Array.isArray(value)) return value.map((item) => stableValue(item, observation));
  if (!value || typeof value !== 'object') return value;
  const item = value as Record<string, unknown>;
  if (
    item.type === 'image' ||
    item.type === 'image_url' ||
    String(item.mimeType ?? item.mediaType ?? '').startsWith('image/')
  )
    return '[image]';
  return Object.fromEntries(
    Object.keys(item)
      .sort()
      .filter(
        (key) =>
          !observation ||
          !['cursorPosition', 'mousePosition', 'timestamp', 'elapsedMs', 'captureTime'].includes(
            key,
          ),
      )
      .map((key) => [key, stableValue(item[key], observation)]),
  );
}

function fingerprint(value: unknown) {
  return createHash('sha256')
    .update(JSON.stringify(value) ?? 'undefined')
    .digest('hex');
}
function textOf(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value instanceof Error) return value.message;
  if (Array.isArray(value)) return value.map(textOf).join('\n');
  if (!value || typeof value !== 'object') return '';
  const item = value as Record<string, unknown>;
  return [item.text, item.message, item.error, item.content]
    .filter((item) => item !== undefined)
    .map(textOf)
    .join('\n');
}

export type ToolOutcome = 'failed' | 'blocked' | 'returned' | 'timed-out';
export function classifyOutcome(value: unknown, threw = false, toolName = ''): ToolOutcome {
  const text = textOf(value);
  // These are Windows-MCP's explicit control-gate codes, not arbitrary words
  // like "error" that may be legitimate document or search-result content.
  if (
    /"code"\s*:\s*"(?:USER_CONTROL|TAKEOVER_PENDING|CONTROL_DENIED|CONTROL_UNAVAILABLE)"/.test(text)
  )
    return 'blocked';
  if (toolName === 'windows_PowerShell') {
    const status = text.match(/\nStatus Code:\s*(timed out|-?\d+)\s*$/i)?.[1];
    if (status?.toLowerCase() === 'timed out') return 'timed-out';
    if (status !== undefined && Number(status) !== 0) return 'failed';
  }
  if (value && typeof value === 'object') {
    const item = value as Record<string, unknown>;
    if (item.timedOut === true) return 'timed-out';
    if (
      ['USER_CONTROL', 'TAKEOVER_PENDING', 'CONTROL_DENIED', 'CONTROL_UNAVAILABLE'].includes(
        String(item.code),
      )
    )
      return 'blocked';
    if (
      item.isError === true ||
      item.success === false ||
      (typeof item.exitCode === 'number' && item.exitCode !== 0)
    )
      return 'failed';
  }
  return threw ? 'failed' : 'returned';
}

const desktopAction = /^windows_(?:Click|Type|Scroll|Drag|Move|Shortcut|Key|App|Window|Launch)/i;
const desktopObservation = /^windows_(?:Snapshot|Screenshot|Scrape|ControlStatus)$/;
const observationTool =
  /^(?:readFile|readTextFile|webSearch|windows_(?:Snapshot|Scrape|Process|FileSystem))$/;
type Entry = {
  name: string;
  callKey: string;
  signature: string;
  outcome: ToolOutcome;
  novel: boolean;
};

export class GuardStoppedError extends Error {
  readonly reason: GuardReason;
  constructor(reason: GuardReason, message: string) {
    super(message);
    this.name = 'GuardStoppedError';
    this.reason = reason;
  }
}

export class RunGuard {
  readonly policy: GuardPolicy;
  private entries: Entry[] = [];
  private seen = new Set<string>();
  private calls = 0;
  private stale = 0;
  private desktopSeen = false;
  private warning = '';
  private stopped?: { reason: GuardReason; message: string };
  private emit?: (summary: GuardSummary) => void;
  usedWindows = false;
  constructor(policy: Partial<GuardPolicy> = {}, emit?: (summary: GuardSummary) => void) {
    this.policy = { ...defaultGuardPolicy, ...policy };
    this.emit = emit;
  }
  get halted() {
    return !!this.stopped;
  }
  summary(): GuardSummary {
    return {
      status: this.stopped
        ? this.stopped.reason === 'cancelled'
          ? 'cancelled'
          : 'paused'
        : this.warning
          ? 'warning'
          : 'running',
      ...this.stopped,
      message: this.stopped?.message ?? this.warning,
      calls: this.calls,
      staleObservations: this.stale,
    };
  }
  halt(reason: GuardReason, message: string) {
    if (!this.stopped) {
      this.stopped = { reason, message };
      this.emit?.(this.summary());
    }
  }
  before(name?: string) {
    if (this.stopped) throw new GuardStoppedError(this.stopped.reason, this.stopped.message);
    if (name?.startsWith('windows_')) this.usedWindows = true;
  }
  record(name: string, input: unknown, output: unknown, threw = false) {
    if (this.halted) return;
    const outcome = classifyOutcome(output, threw, name);
    if (outcome === 'blocked') {
      this.halt(
        'user-control',
        '桌面控制权被用户或控制机制接管，已停止后续操作。请核实现场后再继续。',
      );
      return;
    }
    if (outcome === 'timed-out') {
      this.halt(
        'tool-timeout',
        `${name} 已报告超时，停止后续调用。请查看工具的清理结果并核实状态，不能直接重放。`,
      );
      return;
    }
    // Releasing control is cleanup, not evidence of task progress.
    if (name === 'windows_ControlStatus') return;
    this.calls++;
    // Managed terminal reads can legitimately return the same running state.
    // Their service owns a hard process deadline; don't confuse waiting with
    // a failed desktop action. Finished/lost/error results retain normal guards.
    const job = output as Record<string, unknown> | null;
    if (
      ['sandboxReadProcessOutput', 'sandboxProcessStatus'].includes(name) &&
      !threw &&
      job?.managedTerminal === true &&
      job.status === 'running' &&
      job.pending === true &&
      typeof job.createdAt === 'number' &&
      typeof job.deadlineAt === 'number' &&
      job.deadlineAt > job.createdAt &&
      job.deadlineAt - job.createdAt <= 600
    )
      return;
    const normalized = stableValue(
      output,
      name === 'windows_Snapshot' || name === 'windows_Screenshot',
    );
    const resultHash = fingerprint(normalized);
    const callKey = fingerprint([name, stableValue(input)]);
    const signature = fingerprint([name, stableValue(input), resultHash, outcome]);
    let novel = false;
    if (outcome === 'returned' && observationTool.test(name) && textOf(normalized).trim()) {
      const key = fingerprint([name, normalized]);
      novel = !this.seen.has(key);
      this.seen.add(key);
      if (this.seen.size > 128) this.seen.delete(this.seen.values().next().value!);
    }
    if (desktopAction.test(name) || desktopObservation.test(name)) this.desktopSeen = true;
    if (this.desktopSeen) {
      // New read evidence gives a progress opportunity. An acknowledgement like
      // "Clicked" or an LLM's own statement never resets this counter.
      this.stale = novel && desktopObservation.test(name) ? 0 : this.stale + 1;
    }
    this.entries.push({ name, callKey, signature, outcome, novel });
    if (
      this.entries.length >
      Math.max(16, this.policy.repeatStop, this.policy.failureStop, 4 * this.policy.cycleRepeats)
    )
      this.entries.shift();
    const lastNovel = this.entries.findLastIndex((entry) => entry.novel);
    const repeatWindow =
      outcome === 'failed' ? this.entries : this.entries.slice(Math.max(0, lastNovel));
    const lastSuccess = this.entries.findLastIndex(
      (entry) => entry.callKey === callKey && entry.outcome === 'returned',
    );
    const repeated =
      outcome === 'failed'
        ? this.entries
            .slice(lastSuccess + 1)
            .filter((entry) => entry.callKey === callKey && entry.outcome === 'failed').length
        : repeatWindow.filter((entry) => entry.signature === signature).length;
    if (outcome === 'failed' && repeated >= this.policy.failureStop) {
      this.halt(
        'repeated-failure',
        `同一工具和参数已重复失败 ${repeated} 次，已暂停。需要检查失败原因或改变执行方式。`,
      );
    } else if (repeated >= this.policy.repeatStop) {
      this.halt('repeat', `相同调用与结果已重复 ${repeated} 次，未获得新证据，已暂停。`);
    } else if (this.hasCycle()) {
      this.halt('cycle', '检测到工具序列反复交替，最近几个循环没有新观测证据，已暂停。');
    } else if (this.stale >= this.policy.staleStop) {
      this.halt(
        'no-progress',
        `桌面任务连续 ${this.stale} 次工具调用未获得新的桌面或页面文字观测证据，已暂停。此判断不代表任务一定失败。`,
      );
    } else {
      const warning =
        repeated >= this.policy.repeatWarn ||
        this.stale >= this.policy.staleWarn ||
        (outcome === 'failed' && repeated >= 2)
          ? '近期操作重复或没有新证据。请先观察现场、检查结果或改变策略；不要重复点击，也不要在结果未知时重复发送。'
          : '';
      if (warning !== this.warning) {
        this.warning = warning;
        this.emit?.(this.summary());
      }
    }
  }
  private hasCycle() {
    for (const period of [2, 3, 4]) {
      const tail = this.entries.slice(-period * this.policy.cycleRepeats);
      if (tail.length !== period * this.policy.cycleRepeats || tail.some((entry) => entry.novel))
        continue;
      if (tail.every((entry, index) => entry.signature === tail[index % period].signature))
        return true;
    }
    return false;
  }
  hint() {
    return this.warning;
  }
}

export function wrapGuardedTools(tools: ToolSet, guard: RunGuard): ToolSet {
  return Object.fromEntries(
    Object.entries(tools).map(([name, definition]) => {
      if (!definition.execute) return [name, definition];
      const execute = definition.execute;
      return [
        name,
        {
          ...definition,
          execute: async function* (input: unknown, options: Parameters<typeof execute>[1]) {
            guard.before(name);
            options.abortSignal?.throwIfAborted();
            const timeout = new AbortController();
            const signal = options.abortSignal
              ? AbortSignal.any([options.abortSignal, timeout.signal])
              : timeout.signal;
            let timer: ReturnType<typeof setTimeout> | undefined;
            let rejectAbort: ((reason: unknown) => void) | undefined;
            const abort = () => rejectAbort?.(signal.reason);
            try {
              const interrupted = new Promise<never>((_, reject) => {
                rejectAbort = reject;
                signal.addEventListener('abort', abort, { once: true });
              });
              timer = setTimeout(() => {
                guard.halt(
                  'tool-timeout',
                  `${name} 超过 ${guard.policy.toolTimeoutMs / 1000} 秒未返回，已停止后续调用。进行中的系统操作是否结束需要核实。`,
                );
                timeout.abort(new GuardStoppedError('tool-timeout', guard.summary().message));
              }, guard.policy.toolTimeoutMs);
              const result = execute(input, { ...options, abortSignal: signal });
              if (result != null && typeof result === 'object' && Symbol.asyncIterator in result) {
                const iterator = (result as AsyncIterable<unknown>)[Symbol.asyncIterator]();
                let output: unknown;
                try {
                  while (true) {
                    const next = await Promise.race([iterator.next(), interrupted]);
                    if (next.done) break;
                    output = next.value;
                    yield output;
                  }
                  guard.record(name, input, output);
                } finally {
                  // Do not wait forever on a non-cooperative iterator's cleanup.
                  void Promise.resolve(iterator.return?.()).catch(() => {});
                }
              } else {
                const output = await Promise.race([Promise.resolve(result), interrupted]);
                guard.record(name, input, output);
                yield output;
              }
            } catch (error) {
              if (!guard.halted) {
                if (options.abortSignal?.aborted)
                  guard.halt('cancelled', '本轮已取消，已停止后续工具调用。');
                else guard.record(name, input, error, true);
              }
              throw error;
            } finally {
              clearTimeout(timer);
              signal.removeEventListener('abort', abort);
            }
          },
        },
      ];
    }),
  );
}
