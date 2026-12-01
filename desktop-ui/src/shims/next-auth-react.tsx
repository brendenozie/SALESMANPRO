import React, { createContext, useContext } from "react";

export interface LocalAuthSession {
  user?: {
    id?: string;
    name?: string | null;
    email?: string | null;
    role?: string;
    companyId?: string;
    image?: string | null;
    permissions?: string[];
    accessScope?: string;
    assignedLocationIds?: string[];
  };
  expires?: string;
}

const SessionCtx = createContext<{ data: LocalAuthSession | null; status: "authenticated" | "loading" | "unauthenticated" }>({
  data: null,
  status: "loading",
});

export function SessionProvider({
  session,
  children,
}: {
  session?: LocalAuthSession | null;
  children: React.ReactNode;
}) {
  return (
    <SessionCtx.Provider
      value={{
        data: session || null,
        status: session ? "authenticated" : "unauthenticated",
      }}
    >
      {children}
    </SessionCtx.Provider>
  );
}

export function useSession() {
  const ctx = useContext(SessionCtx);
  return {
    data: ctx.data,
    status: ctx.status,
    update: async () => ctx.data,
  };
}

export async function signOut() {
  window.chrome?.webview?.postMessage({ type: "LOGOUT" });
}

export async function signIn() {
  window.chrome?.webview?.postMessage({ type: "SHOW_LOGIN" });
}
