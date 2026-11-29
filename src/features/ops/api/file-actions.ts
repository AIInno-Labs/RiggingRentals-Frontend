import type { ActionResult } from "@/lib/actions/result";
import { notAvailable } from "@/features/ops/api/not-available";

/**
 * File storage for certificates, job photos and signed paperwork.
 *
 * The Rigg Rental API has a `documents` table (V3 migration) but no upload
 * endpoint yet. Components send a FormData with:
 *   - `file`   the File
 *   - `folder` "certificates" | "evidence"
 *   - `path`   suggested storage path, e.g. "<orderId>/dispatch/<time>-<name>"
 * and get back the stored path to save on the record.
 *
 * TODO(backend): POST /documents (multipart) → { path }.
 */
export async function uploadFileAction(form: FormData): Promise<ActionResult<{ path: string }>> {
  void form;
  return notAvailable("Uploading files");
}

/** TODO(backend): DELETE /documents?path={path} */
export async function removeFileAction(path: string): Promise<ActionResult<{ path: string }>> {
  void path;
  return notAvailable("Removing files");
}
