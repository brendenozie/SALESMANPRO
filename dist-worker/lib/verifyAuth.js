"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.verifyAuth = verifyAuth;
const jwt_1 = require("next-auth/jwt");
const secret_1 = require("@/lib/auth/secret");
/**
 * Verifies the user's session from the incoming request cookie using NextAuth's getToken helper.
 * This is the canonical way to verify a NextAuth JWT session in API routes.
 * @param request The incoming Request or NextRequest object.
 * @returns An AuthResult object with success status and user payload or an error.
 */
async function verifyAuth(request) {
    try {
        const secret = (0, secret_1.getAuthSecret)();
        // 0. Check Authorization: Bearer <NextAuth JWE> header (Mobile & Desktop clients)
        const authHeader = request.headers.get("authorization");
        if (authHeader && authHeader.startsWith("Bearer ")) {
            const rawToken = authHeader.substring(7).trim();
            if (rawToken) {
                try {
                    const decoded = await (0, jwt_1.decode)({ token: rawToken, secret });
                    if (decoded && (decoded.id || decoded.sub)) {
                        const bearerUser = decoded;
                        if (!bearerUser.id && decoded.sub) {
                            bearerUser.id = decoded.sub;
                        }
                        return { success: true, authorized: true, user: bearerUser };
                    }
                }
                catch {
                    // Invalid Bearer token — fall through to cookie verification
                }
            }
        }
        // Primary attempt: try with standard environment-based cookie name
        let token = await (0, jwt_1.getToken)({
            req: request,
            secret,
            cookieName: process.env.NODE_ENV === "production"
                ? "__Secure-next-auth.session-token"
                : "next-auth.session-token",
        });
        // Fallback 1: try alternative cookie name in case production environment received non-prefixed cookie
        if (!token) {
            token = await (0, jwt_1.getToken)({
                req: request,
                secret,
                cookieName: process.env.NODE_ENV === "production"
                    ? "next-auth.session-token"
                    : "__Secure-next-auth.session-token",
            });
        }
        // Fallback 2: default getToken auto-resolution
        if (!token) {
            token = await (0, jwt_1.getToken)({
                req: request,
                secret,
            });
        }
        if (!token) {
            return { success: false, authorized: false, error: "Unauthorized: No valid session found" };
        }
        // The 'token' object is the decoded JWT payload.
        // We can cast it to our VerifiedUser interface for type safety.
        const user = token;
        if (!user.id && token.sub) {
            user.id = token.sub;
        }
        return { success: true, authorized: true, user: user };
    }
    catch (error) {
        console.error("Authentication verification failed:", error);
        return { success: false, authorized: false, error: "Internal Server Error during authentication" };
    }
}
