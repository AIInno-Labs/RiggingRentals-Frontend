/** Small value helpers for loosely typed API rows. */

export function asNumber(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "string") return Number(value);
  return 0;
}

export function asString(value: unknown): string {
  return typeof value === "string" ? value : String(value ?? "");
}

/** A related row may arrive as one object or a one-item array; normalize to one row. */
export function unwrapOne<T>(value: T | T[] | null | undefined): T | null {
  if (value == null) return null;
  if (Array.isArray(value)) return value[0] ?? null;
  return value;
}

export function catalogLabel(
  value:
    | { sku?: string; name?: string }
    | { sku?: string; name?: string }[]
    | null
    | undefined,
): string {
  const row = unwrapOne(value);
  if (!row) return "—";
  const sku = row.sku ?? "";
  const name = row.name ?? "";
  const label = `${sku} ${name}`.trim();
  return label || "—";
}
