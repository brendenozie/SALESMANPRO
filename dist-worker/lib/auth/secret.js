"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAuthSecret = getAuthSecret;
const node_crypto_1 = __importDefault(require("node:crypto"));
/**
 * Resolves the authoritative JWT signing/verification secret.
 * Fails closed in production if NEXTAUTH_SECRET / AUTH_SECRET is missing.
 * In development/test, or during Next.js build / page data collection phase,
 * generates a per-process random ephemeral secret.
 */
function getAuthSecret() {
    const configured = process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET;
    if (configured && configured.trim().length > 0) {
        return configured;
    }
    const isBuildPhase = process.env.NEXT_IS_BUILD_PHASE === "true" ||
        process.env.NEXT_PHASE === "phase-production-build" ||
        process.env.BUILDING === "true" ||
        (typeof process.env.npm_lifecycle_event === "string" && process.env.npm_lifecycle_event.includes("build")) ||
        (typeof process.argv !== "undefined" &&
            process.argv.some((arg) => typeof arg === "string" && (arg === "build" || arg.endsWith("next") || arg.includes("next"))));
    if (process.env.NODE_ENV === "production" && !isBuildPhase) {
        throw new Error("[AUTH_CONFIG_ERROR] NEXTAUTH_SECRET or AUTH_SECRET must be configured in production.");
    }
    if (!globalThis.__salesmanproEphemeralAuthSecret) {
        globalThis.__salesmanproEphemeralAuthSecret = node_crypto_1.default
            .randomBytes(32)
            .toString("hex");
    }
    return globalThis.__salesmanproEphemeralAuthSecret;
}
