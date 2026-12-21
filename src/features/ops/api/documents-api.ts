import { request } from "@/features/super-admin/api/http/client";

/**
 * Files kept in the organisation's SharePoint library (backend /documents).
 *   POST   /documents  multipart: docTypeCode, entityType, entityId, file
 *   GET    /documents?entityType=&entityId=   newest first
 *   DELETE /documents/{id}
 *
 * Document types (document_types table) and what they attach to:
 *   INSTRUMENT_CERTIFICATE → INSTRUMENT   (pdf / jpg / png, 10 MB)
 *   QUOTE_TNC_PROOF        → QUOTE        (pdf / jpg / png, 10 MB)
 *   DISPATCH_PHOTO         → ORDER        (images, 4 MB)
 *   RETURN_PHOTO           → ORDER_ASSET  (images, 4 MB)
 *   GENERIC                → anything     (20 MB)
 */

export type DocTypeCode =
  | "INSTRUMENT_CERTIFICATE"
  | "QUOTE_TNC_PROOF"
  | "DISPATCH_PHOTO"
  | "RETURN_PHOTO"
  | "GENERIC";

export type DocEntityType = "INSTRUMENT" | "QUOTE" | "ORDER" | "ORDER_ASSET";

export type DocumentRow = {
  id: string;
  docTypeCode: DocTypeCode | string;
  entityType: string;
  entityId: string;
  fileName: string;
  mimeType: string | null;
  sizeBytes: number | null;
  /** Where to open the file in SharePoint. */
  webUrl: string | null;
  /** pending, stored, failed, deleted. */
  storageStatus: string | null;
};

export const DOC_TYPE_LABEL: Record<string, string> = {
  INSTRUMENT_CERTIFICATE: "Certificate",
  QUOTE_TNC_PROOF: "T&C proof",
  DISPATCH_PHOTO: "Dispatch photo",
  RETURN_PHOTO: "Return photo",
  GENERIC: "Other",
};

export function uploadDocument(
  docTypeCode: DocTypeCode,
  entityType: DocEntityType,
  entityId: string,
  file: File,
): Promise<DocumentRow> {
  const form = new FormData();
  form.set("docTypeCode", docTypeCode);
  form.set("entityType", entityType);
  form.set("entityId", entityId);
  form.set("file", file);
  return request<DocumentRow>("POST", "/documents", { body: form });
}

export function listDocuments(entityType: DocEntityType, entityId: string): Promise<DocumentRow[]> {
  return request<DocumentRow[]>("GET", "/documents", { query: { entityType, entityId } });
}

export async function deleteDocument(id: string): Promise<void> {
  await request("DELETE", `/documents/${encodeURIComponent(id)}`);
}

/** File size for lists: "820 KB", "2.4 MB". */
export function fileSize(bytes: number | null | undefined): string {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
