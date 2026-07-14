export const ACTION_TYPES = ["CONNECT", "MESSAGE", "FOLLOW", "LIKE", "COMMENT"] as const;
export type ActionType = (typeof ACTION_TYPES)[number];

export const ACTION_STATUSES = [
  "PENDING_APPROVAL",
  "APPROVED",
  "REJECTED",
  "EXECUTED",
  "FAILED",
] as const;
export type ActionStatus = (typeof ACTION_STATUSES)[number];

export interface ActionResult {
  success: boolean;
  detail?: string;
}

export interface SuggestedAction {
  id: string;
  leadId: string;
  evaluationId: string;
  type: ActionType;
  status: ActionStatus;
  policyDecision: "AUTO" | "MANUAL";
  messageContent: string | null;
  approvedAt: Date | null;
  executedAt: Date | null;
  result: ActionResult | null;
  createdAt: Date;
}

/** What the engine hands to PlatformPort.executeAction — deliberately minimal,
 * carries no decision-making, only what the adapter needs to perform the action. */
export interface Action {
  suggestedActionId: string;
  type: ActionType;
  authorProfileUrl: string;
  postSourceUrl: string;
  messageContent: string | null;
}
