import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stagePlan, takeApprovedPlan } from '../server/plan-approval.mjs';
import { createApprovalTickets } from '../server/approval-tickets.mjs';
import { stageProfilePlan, takeProfilePlan } from '../server/profile-approval.mjs';

const prior = { summary: 'Strength three days', suggestions: 'Rest between days', days: [1], calorieTarget: 2000, proteinGrams: 100, waterMl: 2000, stepsTarget: 6000 };
const proposed = { ...prior, summary: 'Strength two days', generatedAt: 'later' };

test('plan preview is a separate, single-use, account-bound approval', () => {
  assert.equal(stagePlan('user-a', prior, { ...prior, generatedAt: 'later' }), null);
  const ticket = stagePlan('user-a', prior, proposed);
  assert.ok(ticket);
  assert.throws(() => takeApprovedPlan('user-b', prior, ticket), /expired or your plan changed/);
  assert.throws(() => takeApprovedPlan('user-a', proposed, ticket), /expired or your plan changed/);
  assert.deepEqual(takeApprovedPlan('user-a', prior, ticket), proposed);
  assert.throws(() => takeApprovedPlan('user-a', prior, ticket), /expired or your plan changed/);
  const profileTicket = stagePlan('user-a', prior, proposed, { goal: 'maintain' });
  assert.throws(() => takeApprovedPlan('user-a', prior, profileTicket, { goal: 'gain' }), /expired or your plan changed/);
});

test('approval tickets expire, keep the newest previews, and preserve a ticket after a scope mismatch', () => {
  let time = 0;
  const tickets = createApprovalTickets({ capacity: 2, now: () => time });
  const first = tickets.stage('first');
  const second = tickets.stage('second');
  const third = tickets.stage('third');
  assert.equal(tickets.take(first, () => true), null);
  assert.equal(tickets.take(second, () => false), null);
  assert.equal(tickets.take(second, () => true), 'second');
  assert.equal(tickets.take(second, () => true), null);
  time = 10 * 60_000;
  assert.equal(tickets.take(third, () => true), null);
});

test('profile and revision approvals cannot consume one another', () => {
  const account = { user: { id: 'scope-test' }, profile: { goal: 'maintain' }, plan: prior };
  const profileTicket = stageProfilePlan(account, account.profile, proposed, '2026-10-14', 'profile');
  const revisionTicket = stagePlan(account.user.id, prior, proposed, account.profile);
  assert.throws(() => takeApprovedPlan(account.user.id, prior, profileTicket, account.profile), /expired/);
  assert.throws(() => takeProfilePlan(account, revisionTicket, 'profile'), /expired/);
  assert.deepEqual(takeProfilePlan(account, profileTicket, 'profile').plan, proposed);
  assert.deepEqual(takeApprovedPlan(account.user.id, prior, revisionTicket, account.profile), proposed);
});
