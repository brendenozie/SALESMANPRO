/**
 * lib/services/jobCardLifecycle.ts
 *
 * Moves a booking along with its job card, in one transaction. The other direction, booking to job
 * card, is `syncJobCardsFromBooking`.
 */
import prisma from "../../server/db/prismadb";
import { withBookingDays } from "./dayGuard";
import { bookingStatusForStage, hasOtherOpenJobCards, type Actor } from "./jobCardSync";
import { getVerticalProfile } from "./verticalProfiles";
import { afterTransition, ALLOWED_BOOKING_TRANSITIONS, applyTransition, type TransitionChange } from "./serviceLifecycle";

/** Runs a job card change alone with its booking's day, then sends the notices it caused. */
export async function withJobBooking<T>(
  card: { companyId: string; bookingId?: string | null },
  actor: Actor,
  work: (tx: any, changes: TransitionChange[]) => Promise<T>
): Promise<T> {
  const booking = card.bookingId
    ? await prisma.serviceBooking.findFirst({ where: { id: card.bookingId, companyId: card.companyId }, select: { bookingDate: true } })
    : null;
  let changes: TransitionChange[] = [];
  const result = await withBookingDays(
    card.companyId,
    booking ? [new Date(booking.bookingDate).toISOString().slice(0, 10)] : [],
    async (tx) => {
      changes = []; // The transaction may run again after a conflict.
      return work(tx, changes);
    }
  );
  // One notice per booking: the customer cares where it ended up.
  const last = changes[changes.length - 1];
  if (last) await afterTransition({ ...last, before: changes[0].before }, { actorRole: actor.role });
  return result;
}

/** Applies what a job stage means for the booking. Does nothing when the booking is already there or closed. */
export async function moveBookingWithJob(
  tx: any,
  changes: TransitionChange[],
  card: { id: string; companyId: string; bookingId?: string | null; jobNumber: string },
  stage: string,
  actor: Actor
): Promise<void> {
  const target = bookingStatusForStage(stage);
  if (!target || !card.bookingId) return;
  const booking = await tx.serviceBooking.findFirst({ where: { id: card.bookingId, companyId: card.companyId } });
  if (!booking || booking.status === target || (ALLOWED_BOOKING_TRANSITIONS[booking.status] || []).length === 0) return;
  // A booking with several jobs ends with the last of them.
  if (target !== "IN_PROGRESS" && (await hasOtherOpenJobCards(tx, booking, card.id))) return;

  const reason = `Job ${card.jobNumber}: ${stage.toLowerCase().replace(/_/g, " ")}`;
  const direct = ALLOWED_BOOKING_TRANSITIONS[booking.status].includes(target);
  // Starting work on a booking nobody approved yet approves it. Both steps are kept in the history.
  for (const toStatus of direct ? [target] : ["CONFIRMED", target]) {
    changes.push(
      await applyTransition(tx, {
        bookingId: booking.id,
        companyId: card.companyId,
        toStatus,
        actorId: actor.id,
        actorRole: actor.role,
        reason,
        skipJobCards: true,
      })
    );
  }
}

/** The stage work starts in once the customer accepts the quote. */
export function stageAfterApproval(vertical?: string | null): string {
  const { allowedJobStages } = getVerticalProfile(vertical);
  return (
    ["WASHING", "CLEANING_IN_PROGRESS", "IN_REPAIR", "DISPATCHED", "SUPERVISOR_REVIEW", "QUALITY_CONTROL"].find((s) =>
      allowedJobStages.includes(s)
    ) || "INTAKE"
  );
}
