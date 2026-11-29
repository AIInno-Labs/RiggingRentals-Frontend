import { request } from "@/features/super-admin/api/http/client";

/** Spring `PageResponse<T>`. */
export type Page<T> = {
  content: T[];
  totalPages: number;
};

/** Reads every page of a paged list endpoint (`?page=&size=`), up to `maxPages`. */
export async function listAllPages<T>(
  path: string,
  query: Record<string, string> = {},
  { size = 200, maxPages = 10 }: { size?: number; maxPages?: number } = {},
): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 0; page < maxPages; page += 1) {
    const result = await request<Page<T>>("GET", path, {
      query: { page, size, ...query },
    });
    rows.push(...(result.content ?? []));
    if (page + 1 >= (result.totalPages ?? 1)) break;
  }
  return rows;
}
