import { approvalTickets } from './approval-tickets.mjs';

const comparable = (plan) => plan ? JSON.stringify({ summary: plan.summary, suggestions: plan.suggestions, days: plan.days,
  calorieTarget: plan.calorieTarget, proteinGrams: plan.proteinGrams, waterMl: plan.waterMl, stepsTarget: plan.stepsTarget, nutrition: plan.nutrition || null }) : '';

export function stagePlan(userId, prior, plan, profile = null) {
  if (comparable(prior) === comparable(plan)) return null;
  return approvalTickets.stage({ kind: 'revision', userId, prior: comparable(prior), profile: JSON.stringify(profile), plan });
}

export function takeApprovedPlan(userId, current, ticket, profile = null) {
  const value = approvalTickets.take(ticket, (entry) => entry.kind === 'revision' && entry.userId === userId &&
    entry.prior === comparable(current) && entry.profile === JSON.stringify(profile));
  if (!value) {
    throw Object.assign(new Error('This plan preview has expired or your plan changed. Generate a fresh preview.'), { status: 409 });
  }
  return value.plan;
}
