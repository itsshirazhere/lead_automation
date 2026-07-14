import { manualAIAdapter } from "../adapters/ai-manual/index.js";
import { PrismaStorage } from "../adapters/storage/prisma-storage.js";
import { LeadEngine } from "../core/engine/lead-engine.js";
import { PolicyEngine } from "../core/policy/policy-engine.js";

// Single-user local app (D8, D9) — module-level singletons are sufficient,
// no per-request DI container needed.
export const storage = new PrismaStorage();
export const policy = PolicyEngine.loadFromFile();
export const engine = new LeadEngine(storage, policy);
export const aiAdapter = manualAIAdapter;

export { getPlatform, platforms } from "./platform-registry.js";
