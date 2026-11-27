"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.client = void 0;
const client_1 = require("@prisma/client");
const requestTiming_1 = require("@/lib/observability/requestTiming");
const prismaSyncMiddleware_1 = require("@/lib/sync/prismaSyncMiddleware");
exports.client = (globalThis.prisma ||
    new client_1.PrismaClient({
        log: process.env.NODE_ENV === "development"
            ? ["query", "error", "warn"]
            : ["error"],
    }));
if (!globalThis.prisma && typeof exports.client.$use === "function") {
    try {
        exports.client.$use(async (params, next) => {
            const start = Date.now();
            try {
                return await next(params);
            }
            finally {
                (0, requestTiming_1.addDbDuration)(Date.now() - start);
            }
        });
        (0, prismaSyncMiddleware_1.registerPrismaSyncChangeLogHook)(exports.client);
    }
    catch {
        // Ignore if middleware registration is unsupported
    }
}
globalThis.prisma = exports.client;
exports.default = exports.client;
