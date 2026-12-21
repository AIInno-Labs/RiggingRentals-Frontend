/**
 * Australian address parts. The backend keeps one address string, so the form
 * splits it into Street / Suburb / State / Postcode and joins it back as
 * "12 Smith St, Welshpool WA 6106".
 */

export const AU_STATES = ["WA", "NSW", "VIC", "QLD", "SA", "TAS", "ACT", "NT"] as const;

export type AuAddress = { street: string; suburb: string; state: string; postcode: string };

const PATTERN = new RegExp(`^(.*?),\\s*([^,]+?)\\s+(${AU_STATES.join("|")})\\s+(\\d{4})$`, "i");

export function parseAuAddress(value: string | null | undefined): AuAddress {
  const text = (value ?? "").replace(/\s*\n\s*/g, ", ").trim();
  const match = PATTERN.exec(text);
  if (!match) return { street: text, suburb: "", state: "", postcode: "" };
  return { street: match[1].trim(), suburb: match[2].trim(), state: match[3].toUpperCase(), postcode: match[4] };
}

export function formatAuAddress({ street, suburb, state, postcode }: AuAddress): string {
  const place = [suburb.trim(), state.trim(), postcode.trim()].filter(Boolean).join(" ");
  return [street.trim(), place].filter(Boolean).join(", ");
}

/** Empty, or "Postcode is 4 digits." */
export function postcodeError(postcode: string): string {
  return postcode.trim() && !/^\d{4}$/.test(postcode.trim()) ? "Postcode is 4 digits." : "";
}
