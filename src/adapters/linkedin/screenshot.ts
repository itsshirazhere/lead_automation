import { mkdirSync } from "node:fs";
import path from "node:path";
import type { Page } from "playwright";
import { SCREENSHOT_DIR } from "./config.js";

/** Captures a screenshot on failure, per D16 — every failure record includes one. */
export async function captureFailureScreenshot(page: Page, label: string): Promise<string> {
  mkdirSync(SCREENSHOT_DIR, { recursive: true });
  const filename = `${new Date().toISOString().replace(/[:.]/g, "-")}_${label}.png`;
  const filePath = path.join(SCREENSHOT_DIR, filename);
  await page.screenshot({ path: filePath, fullPage: false });
  return filePath;
}
