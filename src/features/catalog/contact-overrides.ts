/**
 * Contact changes the backend can't store yet: editing a contact, turning one
 * off, and a separate mobile number. Until PUT /customers/{id}/contacts/{cid}
 * and .../active exist, those changes are kept in this browser and laid over
 * the contacts the API returns. Remove this file once the backend has them.
 */

export type ContactOverride = {
  name?: string;
  email?: string;
  phone?: string;
  /** Phone and Mobile are separate fields (client's M2 feedback, 4.6); no backend column yet. */
  mobile?: string;
  position?: string;
  active?: boolean;
};

const KEY = "rr.contact-overrides.v1";

function readAll(): Record<string, ContactOverride> {
  if (typeof window === "undefined") return {};
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "{}");
    return parsed && typeof parsed === "object" ? (parsed as Record<string, ContactOverride>) : {};
  } catch {
    return {};
  }
}

function writeAll(all: Record<string, ContactOverride>) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEY, JSON.stringify(all));
}

export function contactOverride(contactId: string): ContactOverride | undefined {
  return readAll()[contactId];
}

export function saveContactOverride(contactId: string, change: ContactOverride) {
  const all = readAll();
  all[contactId] = { ...all[contactId], ...change };
  writeAll(all);
}

export function clearContactOverride(contactId: string, fields?: (keyof ContactOverride)[]) {
  const all = readAll();
  const current = all[contactId];
  if (!current) return;
  if (fields) {
    for (const field of fields) delete current[field];
    if (Object.keys(current).length) all[contactId] = current;
    else delete all[contactId];
  } else {
    delete all[contactId];
  }
  writeAll(all);
}
