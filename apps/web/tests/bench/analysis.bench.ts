import { expect, test } from 'vitest';
import { analyzeSkill } from '@/lib/analysis';
import { autoFixSkill } from '@/lib/skills/fix-all';
import { SAMPLE_SKILLS } from '@/lib/skills/samples';
import { measureGc } from './gc';

const [sample] = SAMPLE_SKILLS;
// A long skill: the sample body repeated, the size that trips the long-document rules.
const body = sample.content.slice(sample.content.indexOf('\n---', 3) + 4);
const longSkill = sample.content + body.repeat(8);
const NONE: ReadonlySet<string> = new Set();

test('analyzeSkill ops/s', async ({ bench }) => {
  await bench('analyzeSkill', () => {
    analyzeSkill(sample.content, sample.id);
  }).run();
});

test('analyzeSkill long skill ops/s', async ({ bench }) => {
  await bench('analyzeSkill long', () => {
    analyzeSkill(longSkill, sample.id);
  }).run();
});

test('autoFixSkill ops/s', async ({ bench }) => {
  await bench('autoFixSkill', () => {
    autoFixSkill(longSkill, sample.id, NONE);
  }).run();
});

test('analyzeSkill GC pressure', async () => {
  const report = await measureGc(() => analyzeSkill(sample.content, sample.id));
  console.log('analyzeSkill GC', report);
  // Analysis holds no state between calls, so nothing should survive a full GC.
  expect(report.retainedBytesPerOp).toBeLessThan(1_024);
});

test('analyzeSkill long skill GC pressure', async () => {
  const report = await measureGc(() => analyzeSkill(longSkill, sample.id), 200);
  console.log('analyzeSkill long GC', report);
  expect(report.retainedBytesPerOp).toBeLessThan(4_096);
});
