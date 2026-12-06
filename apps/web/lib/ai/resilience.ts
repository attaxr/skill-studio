// Retry and circuit-breaker rules for calls to an AI provider. Pure, so they can be tested without a network.

export const MAX_ATTEMPTS = 3;
const BASE_DELAY_MS = 1_000;
const MAX_DELAY_MS = 20_000;

/** Statuses that usually clear on their own: timeouts, rate limits, overloads and gateway errors. */
const RETRYABLE_STATUSES = new Set([408, 429, 500, 502, 503, 504, 529]);

export const isRetryableStatus = (status: number) => RETRYABLE_STATUSES.has(status);

function retryAfterMs(header: string | null, now: number): number | null {
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1_000);
  const date = Date.parse(header);
  return Number.isNaN(date) ? null : Math.max(0, date - now);
}

/**
 * How long to wait before attempt `attempt + 1`: the server's Retry-After when it sends one, otherwise
 * exponential backoff with full jitter. Null when the server asks for a longer wait than we will give it.
 */
export function retryDelay(attempt: number, retryAfter: string | null, now = Date.now(), random = Math.random): number | null {
  const asked = retryAfterMs(retryAfter, now);
  if (asked !== null) return asked > MAX_DELAY_MS ? null : asked;
  return Math.round(random() * Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** (attempt - 1)));
}

export const FAILURE_THRESHOLD = 3;
export const COOL_OFF_MS = 30_000;
/** How long one half-open probe holds the gate before another caller may probe. */
export const PROBE_LEASE_MS = 60_000;

export interface CircuitState {
  failures: number;
  openUntil: number;
  probeUntil: number;
}

export const CLOSED_CIRCUIT: CircuitState = { failures: 0, openUntil: 0, probeUntil: 0 };

export type Admission = { admitted: true; next: CircuitState } | { admitted: false; retryInMs: number };

/** Closed lets every call through. Open refuses until the cool-off ends, then lets one probe through. */
export function admit(state: CircuitState, now: number): Admission {
  if (state.failures < FAILURE_THRESHOLD) return { admitted: true, next: state };
  if (now < state.openUntil) return { admitted: false, retryInMs: state.openUntil - now };
  if (now < state.probeUntil) return { admitted: false, retryInMs: state.probeUntil - now };
  return { admitted: true, next: { ...state, probeUntil: now + PROBE_LEASE_MS } };
}

/** A provider that answered closes the circuit. Enough failures in a row, or a failed probe, open it again. */
export function recordOutcome(state: CircuitState, ok: boolean, now: number): CircuitState {
  if (ok) return CLOSED_CIRCUIT;
  const failures = state.failures + 1;
  return failures >= FAILURE_THRESHOLD ? { failures, openUntil: now + COOL_OFF_MS, probeUntil: 0 } : { ...state, failures };
}

export const CIRCUIT_OPEN_PREFIX = 'The AI provider is unavailable';

export const circuitOpenMessage = (label: string, retryInMs: number) =>
  `${CIRCUIT_OPEN_PREFIX}: ${label} failed several times in a row. Try again in ${Math.max(1, Math.ceil(retryInMs / 1_000))} seconds.`;
