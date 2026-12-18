/* Manufacturer batches: progress is worked out from timestamps, so every tab agrees and a reload carries on. */
import { S } from './store.js';

/* Rows refused while running, by position. Fixed, so the demo tells the same story every time. */
export const REFUSE_AT = [411, 822, 1233];
export const IN_FLIGHT = 16;

export function progress(b, now = Date.now()) {
  if (b.status === 'done') {
    const refused = b.refusedRunning || 0;
    return { processed: b.toWrite, written: b.toWrite - refused, refused, inFlight: 0, left: 0 };
  }
  if (!['running', 'paused'].includes(b.status)) return { processed: 0, written: 0, refused: 0, inFlight: 0, left: b.toWrite };
  const t = (b.status === 'paused' ? b.pausedAt : now) - b.startedAt - (b.pausedMs || 0);
  const processed = Math.max(0, Math.min(b.toWrite, Math.floor(t / b.perRowMs)));
  const refused = REFUSE_AT.filter((r) => r <= processed).length;
  const rest = b.toWrite - processed;
  const inFlight = b.status === 'running' ? Math.min(IN_FLIGHT, rest) : 0;
  return { processed, written: processed - refused, refused, inFlight, left: rest - inFlight };
}

export const runningBatches = () => (S().batches || []).filter((b) => b.status === 'running');

/* Finish any batch whose last row is through. True when something changed, so the screen redraws. */
export function batchTick(now = Date.now()) {
  let changed = false;
  for (const b of runningBatches()) {
    const p = progress(b, now);
    if (p.processed >= b.toWrite) {
      b.status = 'done';
      b.refusedRunning = p.refused;
      b.finishedAt = new Date(b.startedAt + (b.pausedMs || 0) + b.toWrite * b.perRowMs).toISOString();
      changed = true;
    }
  }
  return changed;
}
