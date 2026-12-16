import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

const PAGE = 1000;

/** Every object path under `folder` (recursing into sub-folders), listed page by page. */
export async function listAllObjects(admin: SupabaseClient, bucket: string, folder: string): Promise<string[]> {
  const paths: string[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await admin.storage
      .from(bucket)
      .list(folder, { limit: PAGE, offset, sortBy: { column: "name", order: "asc" } });
    if (error) throw new Error(`list ${bucket}/${folder}: ${error.message}`);
    for (const entry of data ?? []) {
      const path = `${folder}/${entry.name}`;
      // folders come back as entries without an id
      if (entry.id === null) paths.push(...(await listAllObjects(admin, bucket, path)));
      else paths.push(path);
    }
    if (!data || data.length < PAGE) return paths;
  }
}

/** Removes the given objects, at most PAGE per request. */
export async function removeObjects(admin: SupabaseClient, bucket: string, paths: string[]): Promise<void> {
  for (let i = 0; i < paths.length; i += PAGE) {
    const { error } = await admin.storage.from(bucket).remove(paths.slice(i, i + PAGE));
    if (error) throw new Error(`remove from ${bucket}: ${error.message}`);
  }
}
