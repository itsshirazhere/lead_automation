import { mkdirSync } from "node:fs";
import path from "node:path";
import pino from "pino";

const LOG_DIR = path.join(process.cwd(), "logs");
mkdirSync(LOG_DIR, { recursive: true });

// Operational/debug log file (D11) — separate from the AuditLog DB table, which
// holds business-meaningful history instead. This is for stack traces, retries,
// navigation steps: things you'd tail, not things you'd want in the UI timeline.
export const logger = pino(
  { level: "info" },
  pino.destination(path.join(LOG_DIR, "app.log")),
);
