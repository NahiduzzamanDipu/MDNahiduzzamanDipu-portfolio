/**
 * Retired: freelancing is managed in the main admin panel at /admin/ (API: /api/admin/freelance/*, handlers in
 * functions-lib/freelance-admin.js) with its own password sign-in, roles and audit log.
 * The old email-link sign-in is off.
 */
import { json } from "../../../../functions-lib/freelance.js";

export async function onRequest() {
  return json(410, { ok: false, moved: "/admin/", message: "The freelancing dashboard has moved to /admin/." });
}
