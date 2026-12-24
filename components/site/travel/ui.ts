/** Form styles shared by the travel pages. */
export const FIELD = 'w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 dark:border-slate-700 dark:bg-slate-950 dark:text-white';
export const LABEL = 'mb-1 block text-sm font-semibold text-slate-700 dark:text-slate-200';
export const PRIMARY = 'inline-flex items-center justify-center rounded-xl bg-indigo-600 px-6 py-3 font-bold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60';
export const SECONDARY = 'inline-flex items-center justify-center rounded-xl border border-slate-300 px-6 py-3 font-bold text-slate-900 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:text-white dark:hover:bg-slate-800';
export const CARD = 'rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 sm:p-8';
export const ERROR = 'rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300';

/** Calls one of the store's APIs and gives back its answer, or an error worth showing. */
export async function send<T = any>(url: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new Error('We could not reach the server. Check your connection and try again.');
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) throw new Error(json?.message || 'Something went wrong. Please try again.');
  return json;
}
