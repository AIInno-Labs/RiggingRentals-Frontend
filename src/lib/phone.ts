/** Australian landline, mobile, 13xx, 1300/1800 numbers — accepts +61, (0X) or plain local formats. */

function normalizeAu(raw: string): string {
  let digits = raw.trim().replace(/[^\d+]/g, "");
  if (digits.startsWith("+61")) digits = `0${digits.slice(3)}`;
  else if (digits.startsWith("61") && digits.length > 9) digits = `0${digits.slice(2)}`;
  return digits;
}

export function isAustralianPhone(raw: string): boolean {
  const digits = normalizeAu(raw);
  if (/^04\d{8}$/.test(digits)) return true; // mobile
  if (/^0[2378]\d{8}$/.test(digits)) return true; // landline
  if (/^1(300|800)\d{6}$/.test(digits)) return true; // 1300 / 1800
  if (/^13\d{4}$/.test(digits)) return true; // 13 xx xx
  return false;
}

export const AU_PHONE_HINT = "Enter a valid Australian number, e.g. 04XX XXX XXX or (02) XXXX XXXX.";
