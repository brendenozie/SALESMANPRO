/** Runs a transaction again when another write touched the same record at the same moment. */
export async function retryOnConflict<T>(run: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await run();
    } catch (e: any) {
      const conflict = e?.code === "P2034" || e?.code === "P2002" || /WriteConflict|write conflict|has been aborted/i.test(String(e?.message));
      if (i >= 4 || !conflict) throw e;
      await new Promise((r) => setTimeout(r, 30 * (i + 1) + Math.random() * 40));
    }
  }
}
