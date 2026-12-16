/** PostgREST max_rows: a single select never returns more than this. */
export const PAGE = 1000;

/**
 * Reads every row a query matches, page by page with .range(from, to). The query must
 * have a deterministic order (end with a unique column such as id) or pages can overlap.
 */
export async function readAll<T>(
  query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  label = "read",
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query(from, from + PAGE - 1);
    if (error) throw new Error(`${label}: ${error.message}`);
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) return out;
  }
}
