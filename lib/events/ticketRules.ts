/** Why a ticket type's per-order limits make no sense, or null. */
export function orderLimitProblem(limits: { minPerOrder?: unknown; maxPerOrder?: unknown }): string | null {
  const min = limits.minPerOrder ?? 1;
  const max = limits.maxPerOrder ?? null;
  if (!Number.isInteger(min) || (min as number) < 1) return "The minimum per order must be 1 or more.";
  if (max !== null && (!Number.isInteger(max) || (max as number) < (min as number))) {
    return "The maximum per order must be a whole number, not below the minimum.";
  }
  return null;
}

/** Validates the parts of a ticket update that decide what is sold and when. */
export function ticketUpdateProblem(
  body: any,
  current: { minPerOrder: number; maxPerOrder: number | null; salesStartDate: Date | null; salesEndDate: Date | null },
): string | null {
  const limits = orderLimitProblem({
    minPerOrder: body.minPerOrder ?? current.minPerOrder,
    maxPerOrder: body.maxPerOrder === undefined ? current.maxPerOrder : body.maxPerOrder,
  });
  if (limits) return limits;
  if (body.quantityTotal !== undefined && !Number.isInteger(body.quantityTotal)) return "The number of tickets must be a whole number.";
  const date = (value: unknown, now: Date | null) => (value === undefined ? now : value ? new Date(value as string) : null);
  const start = date(body.salesStartDate, current.salesStartDate);
  const end = date(body.salesEndDate, current.salesEndDate);
  if ((start && isNaN(start.getTime())) || (end && isNaN(end.getTime()))) return "Enter valid sales dates.";
  if (start && end && end <= start) return "Ticket sales must end after they start.";
  return null;
}
