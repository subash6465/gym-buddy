import { approvalTickets } from './approval-tickets.mjs';
const snapshot = (account) => JSON.stringify({ profile: account.profile, plan: account.plan });

export function stageProfilePlan(account, profile, plan, startDay, kind) {
  return approvalTickets.stage({ userId: account.user.id, prior: snapshot(account),
    profile: structuredClone(profile), plan: structuredClone(plan), startDay, kind });
}

export function takeProfilePlan(account, ticket, kind) {
  const item = approvalTickets.take(ticket, (entry) => entry.kind === kind &&
    entry.userId === account.user.id && entry.prior === snapshot(account));
  if (!item) throw Object.assign(new Error('This nutrition preview expired or your account changed. Generate a fresh preview.'), { status: 409 });
  return item;
}
