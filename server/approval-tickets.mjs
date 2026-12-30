import { randomUUID } from 'node:crypto';

const TTL_MS = 10 * 60_000;

export function createApprovalTickets({ capacity = 512, now = Date.now } = {}) {
  const pending = new Map();
  return {
    stage(value) {
      const createdAt = now();
      for (const [ticket, entry] of pending) {
        if (entry.expires <= createdAt) pending.delete(ticket);
      }
      if (pending.size >= capacity) pending.delete(pending.keys().next().value);
      const ticket = randomUUID();
      pending.set(ticket, { value, expires: createdAt + TTL_MS });
      return ticket;
    },
    take(ticket, matches) {
      const entry = pending.get(ticket);
      if (!entry) return null;
      if (entry.expires <= now()) {
        pending.delete(ticket);
        return null;
      }
      if (!matches(entry.value)) return null;
      pending.delete(ticket);
      return entry.value;
    },
  };
}

export const approvalTickets = createApprovalTickets();
