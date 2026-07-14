import type { PlatformPort } from "../core/ports/platform-port.js";
import { linkedInAdapter } from "../adapters/linkedin/index.js";

/**
 * Static registry (D14) — this is the composition root: the one place allowed
 * to import both core ports and concrete adapters and wire them together.
 * It deliberately lives outside src/core (core must never import an adapter —
 * D1) and outside src/adapters (an adapter must not know about its siblings).
 * Adding a platform means writing the adapter and adding one line here —
 * type-checked at compile time against PlatformPort, no dynamic plugin loading.
 */
export const platforms: Record<string, PlatformPort> = {
  linkedin: linkedInAdapter,
};

export function getPlatform(key: string): PlatformPort {
  const platform = platforms[key];
  if (!platform) {
    throw new Error(`Unknown platform "${key}". Registered: ${Object.keys(platforms).join(", ")}`);
  }
  return platform;
}
