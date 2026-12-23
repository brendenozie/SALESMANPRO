import { NextResponse } from "next/server";
import { hasAnyPermission } from "@/lib/rbac";
import { formatResponse } from "@/lib/formatResponse";
import { operatorName, setCheckIn } from "@/lib/events/checkIn";

/** Undoing a check-in lets the same ticket in again, so it takes a manager. */
export const mayUndoCheckIn = (context: any) => hasAnyPermission(context.authContext, ["services.manage"]);

export async function answerCheckIn(context: any, attendeeId: string, checkIn: boolean) {
  if (!checkIn && !mayUndoCheckIn(context)) {
    return formatResponse(false, null, "Undoing a check-in needs a manager.", 403);
  }
  const result = await setCheckIn({ attendeeId, companyId: context.companyId, checkIn, operator: operatorName(context.user) });
  if (!result.ok) return formatResponse(false, null, result.message, result.status);
  const { attendee } = result;
  return NextResponse.json({
    success: true,
    message: checkIn ? `Checked in ${attendee.fullName}. Welcome!` : `Check-in undone for ${attendee.fullName}.`,
    attendee: { ...attendee, checkedIn: attendee.checkInStatus === "CHECKED_IN" },
  });
}
