import { readFileSync } from "node:fs";
import path from "node:path";

export interface RateLimits {
  maxActionsPerSession: number;
  actionDelayMsRange: [number, number];
  navigationDelayMsRange: [number, number];
}

export function loadRateLimits(
  filePath = path.join(process.cwd(), "config", "rate-limits.json"),
): RateLimits {
  const raw = JSON.parse(readFileSync(filePath, "utf-8"));
  return raw as RateLimits;
}

export const LINKEDIN_BASE_URL = "https://www.linkedin.com";
export const USER_DATA_DIR = path.join(process.cwd(), "data", "linkedin-session");
export const SCREENSHOT_DIR = path.join(process.cwd(), "data", "screenshots");
