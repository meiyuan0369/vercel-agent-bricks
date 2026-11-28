import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  explicitWorkIntent,
  validateWorkIntent,
  canYieldDesktop,
  occupiesDesktop,
  normalizeWorkControl,
} from '../src/tasks/work-intent.ts';
const tasks = [
  { id: 'download', state: 'completed' },
  { id: 'travel', state: 'running' },
];
test('explicit task controls and selected old task take priority over model inference', () => {
  assert.equal(explicitWorkIntent('继续', tasks, 'travel').targetTaskId, 'travel');
  assert.equal(explicitWorkIntent('暂停。', tasks, 'travel').targetTaskId, 'travel');
  assert.equal(normalizeWorkControl(' 暂停。 '), '暂停');
  assert.equal(normalizeWorkControl('确认并继续！'), '确认并继续');
  assert.equal(normalizeWorkControl('继续，把住宿改成280。'), '继续，把住宿改成280');
  assert.equal(
    explicitWorkIntent('重试当前任务', tasks, 'travel', 'download').targetTaskId,
    'download',
  );
  assert.equal(explicitWorkIntent('新任务：制作出行资料包', tasks, 'travel').intent, 'new_task');
  assert.equal(explicitWorkIntent('请开始一个新任务：写报告', tasks, 'travel').intent, 'new_task');
  assert.equal(explicitWorkIntent('在报告里写下“新任务：旅行”', tasks, 'travel'), undefined);
  assert.equal(explicitWorkIntent('把住宿改成280元', tasks, 'travel'), undefined);
  assert.equal(explicitWorkIntent('重试之前的下载任务', tasks, 'travel'), undefined);
  assert.equal(explicitWorkIntent('继续', []).intent, 'clarify');
  assert.equal(explicitWorkIntent('制作报告', []).intent, 'new_task');
  assert.throws(() => explicitWorkIntent('继续', tasks, 'travel', 'foreign'), /不属于/);
});
test('LLM cannot route to foreign task IDs; uncertain routing asks instead of modifying a plan', () => {
  const base = {
    intent: 'continue_task',
    targetTaskId: 'download',
    confidence: 0.95,
    reason: '引用下载',
    question: null,
  };
  assert.equal(validateWorkIntent(base, tasks).targetTaskId, 'download');
  assert.throws(() => validateWorkIntent({ ...base, targetTaskId: 'foreign' }, tasks), /不属于/);
  assert.throws(() => validateWorkIntent({ ...base, intent: 'new_task' }, tasks), /不应绑定/);
  assert.equal(validateWorkIntent({ ...base, confidence: 0.4 }, tasks).intent, 'clarify');
  assert.equal(
    validateWorkIntent({ ...base, intent: 'new_task', targetTaskId: null }, tasks).intent,
    'new_task',
  );
});
test('desktop handoff waits for the old tool/model to reach a durable waiting boundary', () => {
  assert.equal(canYieldDesktop({ state: 'pause_requested' }), false);
  assert.equal(canYieldDesktop({ state: 'paused' }), false);
  assert.equal(canYieldDesktop({ state: 'paused', waitingToken: 'hook' }), true);
  assert.equal(
    canYieldDesktop({ state: 'paused', waitingToken: 'hook', pendingAction: {} }),
    false,
  );
  assert.equal(canYieldDesktop({ state: 'completed' }), true);
  assert.equal(occupiesDesktop({ state: 'created', queuedBehind: 'old' }), false);
  assert.equal(occupiesDesktop({ state: 'running' }), true);
});
