/** Where a cleaning order has got to, in the customer's words. Read from the booking and its garment ticket. */
export interface Progress { steps: string[]; at: number; closed: string | null }

export function garmentProgress(booking: any, jobCard: any): Progress {
  const collect = booking?.serviceLocationType === 'CUSTOMER_LOCATION';
  const steps = ['Order placed', collect ? 'Collected' : 'Received', 'Cleaning', 'Pressing and checks', 'Ready', ...(collect || ['DISPATCHED', 'DELIVERED'].includes(jobCard?.stage) ? ['On its way back'] : []), 'With you'];
  const status = String(booking?.status || '');
  if (['CANCELLED', 'REJECTED', 'EXPIRED', 'NO_SHOW'].includes(status) || jobCard?.stage === 'CANCELLED') return { steps, at: 0, closed: status === 'NO_SHOW' ? 'We missed each other' : status === 'EXPIRED' ? 'Payment was not completed' : 'This order was cancelled' };
  const last = steps.length - 1;
  const stage: Record<string, number> = { INTAKE: 1, WASHING: 2, DRYING: 2, CLEANING_IN_PROGRESS: 2, PRESSING: 3, QUALITY_CONTROL: 3, READY_FOR_COLLECTION: 4, DISPATCHED: 5, DELIVERED: last, COMPLETED: last };
  const at = status === 'COMPLETED' ? last : jobCard ? stage[jobCard.stage] ?? 1 : { CHECKED_IN: 1, IN_PROGRESS: 2 }[status] ?? 0;
  return { steps, at, closed: null };
}
