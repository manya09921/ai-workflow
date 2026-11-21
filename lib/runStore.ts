import type { LogEntry, RunState } from "./types";

/**
 * In-memory run store shared between the Inngest function and the polling API.
 * Works because Inngest's dev server calls back into the SAME Next.js process.
 * Production note: replace with Postgres/Redis (see README).
 */
const g = globalThis as unknown as { __runs?: Map<string, RunState> };
const runs = (g.__runs ??= new Map<string, RunState>());

export function createRun(id: string, input: string): RunState {
  const run: RunState = { id, status: "queued", input, startedAt: Date.now(), order: [], steps: [], logs: [] };
  runs.set(id, run);
  return run;
}
export function getRun(id: string): RunState | undefined {
  return runs.get(id);
}
export function updateRun(id: string, fn: (r: RunState) => void) {
  const r = runs.get(id);
  if (r) fn(r);
}
export function log(id: string, message: string, level: LogEntry["level"] = "info", nodeId?: string) {
  updateRun(id, (r) => r.logs.push({ ts: Date.now(), level, message, nodeId }));
}
