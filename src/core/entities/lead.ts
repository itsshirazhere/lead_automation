export const LEAD_STATUSES = [
  "DISCOVERED",
  "COLLECTED",
  "EXPORTED",
  "EVALUATED",
  "ACTION_SUGGESTED",
  "APPROVED",
  "REJECTED",
  "EXECUTED",
  "DONE",
  "FAILED",
] as const;

export type LeadStatus = (typeof LEAD_STATUSES)[number];

export interface Lead {
  id: string;
  postId: string;
  status: LeadStatus;
  exportBatchId: string | null;
  createdAt: Date;
  updatedAt: Date;
}
