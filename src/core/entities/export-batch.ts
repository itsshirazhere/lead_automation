export const EXPORT_BATCH_STATUSES = ["EXPORTED", "IMPORTED"] as const;
export type ExportBatchStatus = (typeof EXPORT_BATCH_STATUSES)[number];

export interface ExportBatch {
  id: string;
  promptVersion: string;
  status: ExportBatchStatus;
  exportedAt: Date;
  importedAt: Date | null;
}
