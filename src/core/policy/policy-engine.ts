import { readFileSync } from "node:fs";
import path from "node:path";
import { ACTION_TYPES, type ActionType } from "../entities/action.js";
import type { PolicyConfig, PolicyDecision } from "./types.js";

/**
 * Loads config/policy.json (D7, D10) and answers the single question every
 * suggested action must go through before executeAction is ever called:
 * AUTO or MANUAL for this action type. This is the one gate — server/web code
 * must never call a PlatformPort.executeAction directly, only through here.
 */
export class PolicyEngine {
  private readonly config: PolicyConfig;

  constructor(config: PolicyConfig) {
    this.config = config;
  }

  static loadFromFile(filePath = path.join(process.cwd(), "config", "policy.json")): PolicyEngine {
    const raw = JSON.parse(readFileSync(filePath, "utf-8"));
    for (const type of ACTION_TYPES) {
      if (raw[type] !== "AUTO" && raw[type] !== "MANUAL") {
        throw new Error(`config/policy.json is missing a valid AUTO|MANUAL value for "${type}"`);
      }
    }
    return new PolicyEngine(raw as PolicyConfig);
  }

  decide(actionType: ActionType): PolicyDecision {
    return this.config[actionType];
  }

  /** Read-only snapshot for display (e.g. a settings page) — policy itself is
   * only ever changed by hand-editing config/policy.json (D10), never via the UI. */
  getAll(): PolicyConfig {
    return { ...this.config };
  }
}
