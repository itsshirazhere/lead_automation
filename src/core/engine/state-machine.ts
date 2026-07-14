import type { LeadStatus } from "../entities/lead.js";

/**
 * The transition table from D2. This is the single source of truth for which
 * LeadStatus moves are legal — the engine must route every status change
 * through assertTransition, never set `status` directly.
 */
export const LEAD_TRANSITIONS: Record<LeadStatus, LeadStatus[]> = {
  DISCOVERED: ["COLLECTED"],
  COLLECTED: ["EXPORTED"],
  EXPORTED: ["EVALUATED"],
  // EVALUATED -> DONE directly covers the case where Claude suggested no action (NONE).
  EVALUATED: ["ACTION_SUGGESTED", "DONE"],
  ACTION_SUGGESTED: ["APPROVED", "REJECTED"],
  APPROVED: ["EXECUTED", "FAILED"],
  REJECTED: [],
  EXECUTED: ["DONE"],
  DONE: [],
  // A failed execution can be retried by a human re-approving/re-triggering (D12).
  FAILED: ["APPROVED"],
};

export class IllegalTransitionError extends Error {
  constructor(from: LeadStatus, to: LeadStatus) {
    super(`Illegal lead state transition: ${from} -> ${to}`);
    this.name = "IllegalTransitionError";
  }
}

export function canTransition(from: LeadStatus, to: LeadStatus): boolean {
  return LEAD_TRANSITIONS[from].includes(to);
}

export function assertTransition(from: LeadStatus, to: LeadStatus): void {
  if (!canTransition(from, to)) {
    throw new IllegalTransitionError(from, to);
  }
}
