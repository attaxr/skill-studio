import { describe, expect, it } from 'vitest';
import {
  admit,
  CLOSED_CIRCUIT,
  COOL_OFF_MS,
  FAILURE_THRESHOLD,
  isRetryableStatus,
  PROBE_LEASE_MS,
  recordOutcome,
  retryDelay,
  type CircuitState,
} from '@/lib/ai/resilience';

const fail = (state: CircuitState, now = 0) => recordOutcome(state, false, now);

describe('retry rules', () => {
  it('retries overloads and rate limits, never caller errors', () => {
    for (const status of [408, 429, 500, 502, 503, 504, 529]) expect(isRetryableStatus(status)).toBe(true);
    for (const status of [400, 401, 403, 404, 422]) expect(isRetryableStatus(status)).toBe(false);
  });

  it('honours Retry-After in seconds or as a date, and gives up on long waits', () => {
    expect(retryDelay(1, '2', 0)).toBe(2_000);
    expect(retryDelay(1, new Date(5_000).toUTCString(), 0)).toBe(5_000);
    expect(retryDelay(1, '120', 0)).toBeNull();
  });

  it('backs off exponentially with jitter when the server says nothing', () => {
    expect(retryDelay(1, null, 0, () => 1)).toBe(1_000);
    expect(retryDelay(2, null, 0, () => 1)).toBe(2_000);
    expect(retryDelay(2, null, 0, () => 0.5)).toBe(1_000);
  });
});

describe('circuit breaker', () => {
  it('stays closed until enough failures in a row', () => {
    let state = CLOSED_CIRCUIT;
    for (let i = 1; i < FAILURE_THRESHOLD; i++) state = fail(state);
    expect(admit(state, 0).admitted).toBe(true);
    expect(recordOutcome(state, true, 0)).toEqual(CLOSED_CIRCUIT);
  });

  it('opens, refuses calls during the cool-off, then admits one probe', () => {
    let state = CLOSED_CIRCUIT;
    for (let i = 0; i < FAILURE_THRESHOLD; i++) state = fail(state, 1_000);
    expect(admit(state, 1_000 + COOL_OFF_MS - 1)).toEqual({ admitted: false, retryInMs: 1 });

    const probe = admit(state, 1_000 + COOL_OFF_MS);
    expect(probe.admitted).toBe(true);
    const probing = probe.admitted ? probe.next : state;
    expect(admit(probing, 1_000 + COOL_OFF_MS + 1).admitted).toBe(false);
    expect(admit(probing, 1_000 + COOL_OFF_MS + PROBE_LEASE_MS).admitted).toBe(true);
  });

  it('closes when the probe succeeds and reopens when it fails', () => {
    let state = CLOSED_CIRCUIT;
    for (let i = 0; i < FAILURE_THRESHOLD; i++) state = fail(state);
    expect(recordOutcome(state, true, COOL_OFF_MS)).toEqual(CLOSED_CIRCUIT);
    expect(fail(state, COOL_OFF_MS).openUntil).toBe(2 * COOL_OFF_MS);
  });
});
