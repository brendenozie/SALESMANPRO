import { NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { evaluateGlobalStorageRole } from "@/lib/auth/cloudStorageAuth";

export interface AuthorizedAdmin {
  id: string;
  email: string;
  name: string;
  role: string;
  isSuperAdmin: boolean;
}

export async function requireStoreQualityAdmin(): Promise<
  { authorized: true; admin: AuthorizedAdmin } | { authorized: false; response: NextResponse }
> {
  const session = await getAuthSession();
  const user = session?.user as any;

  if (!user?.id) {
    return {
      authorized: false,
      response: NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 }),
    };
  }

  let effectiveRole = String(user.role || "").toUpperCase();
  let isAuthorized = effectiveRole === "SUPER_ADMIN" || effectiveRole === "GHUBA_ADMIN";

  if (!isAuthorized) {
    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: { id: true, email: true, role: true, isActive: true },
    });
    if (dbUser && dbUser.isActive !== false) {
      const evaluated = await evaluateGlobalStorageRole(dbUser);
      if (evaluated === "SUPER_ADMIN" || evaluated === "GHUBA_ADMIN") {
        effectiveRole = evaluated;
        isAuthorized = true;
      }
    }
  }

  if (!isAuthorized) {
    return {
      authorized: false,
      response: NextResponse.json(
        { success: false, message: "Forbidden: Super Admin or authorized admin required" },
        { status: 403 }
      ),
    };
  }

  return {
    authorized: true,
    admin: {
      id: user.id,
      email: user.email || "",
      name: user.name || user.email || "Admin",
      role: effectiveRole,
      isSuperAdmin: effectiveRole === "SUPER_ADMIN",
    },
  };
}
