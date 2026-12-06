import { PerformanceObserver } from 'node:perf_hooks';
import v8 from 'node:v8';
import vm from 'node:vm';

// Turns on gc() without a --expose-gc flag, so `pnpm bench` needs no extra setup.
v8.setFlagsFromString('--expose-gc');
const gc = vm.runInNewContext('gc') as () => void;

export interface GcReport {
  /** Heap still held after the run and a full GC, per call. Above 0 means a leak or a cache. */
  retainedBytesPerOp: number;
  /** GC runs while the loop ran. Fewer means fewer short-lived allocations. */
  gcCount: number;
  gcPauseMs: number;
}

/** Runs fn `iterations` times and reports what it cost the garbage collector. */
export async function measureGc(fn: () => unknown, iterations = 1_000): Promise<GcReport> {
  let gcCount = 0;
  let gcPauseMs = 0;
  const observer = new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      gcCount += 1;
      gcPauseMs += entry.duration;
    }
  });

  gc();
  const before = process.memoryUsage().heapUsed;
  observer.observe({ entryTypes: ['gc'] });
  for (let i = 0; i < iterations; i += 1) fn();
  // GC entries arrive on a later tick.
  await new Promise((resolve) => setTimeout(resolve, 0));
  observer.disconnect();
  gc();
  const after = process.memoryUsage().heapUsed;

  return { retainedBytesPerOp: Math.max(0, after - before) / iterations, gcCount, gcPauseMs };
}
