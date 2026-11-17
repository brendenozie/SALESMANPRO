import { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getAuthSession } from "@/lib/auth";

  export default async function PatientLayout({ children }: { children: ReactNode }) {
    const session = await getAuthSession();
    if (!session?.user) {
      redirect("/signin");
    }
    return <>{children}</>;
  }
