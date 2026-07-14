import type { ActionType } from "../entities/action.js";

export type PolicyDecision = "AUTO" | "MANUAL";

export type PolicyConfig = Record<ActionType, PolicyDecision>;
