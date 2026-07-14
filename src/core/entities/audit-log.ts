import type { ErrorCategory } from "../errors/index.js";

export const AUDIT_EVENT_TYPES = [
  "DISCOVERED",
  "COLLECTED",
  "EXPORTED",
  "IMPORTED",
  "ACTION_SUGGESTED",
  "ACTION_APPROVED",
  "ACTION_REJECTED",
  "ACTION_EXECUTED",
  "JOB_FAILED",
] as const;
export type AuditEventType = (typeof AUDIT_EVENT_TYPES)[number];

export interface AuditFailureDetail {
  category: ErrorCategory;
  message: string;
  screenshotPath: string | null;
}

export interface AuditLogEntry {
  id: string;
  leadId: string | null;
  jobId: string | null;
  eventType: AuditEventType;
  detail: AuditFailureDetail | Record<string, unknown> | null;
  createdAt: Date;
}
