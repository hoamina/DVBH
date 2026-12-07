import { Hono } from "hono";
import type { Env } from "../types";
import { verifySessionMiddleware } from "../middleware/session";
import { loadUser } from "../middleware/loadUser";

/**
 * Hieu ung "Giai trinh xong" (2026-12-07, v1.743, chu he thong): Giam sat giai trinh xong ca cuoi cung cua khu vuc minh ("Tong can
 * giai trinh" ve 0) -> popup chuc mung gan toan man hinh. File HTML hieu ung (chu he thong gui, chay nguyen ban) nam tren R2, TAI LEN
 * TAY bang wrangler (khong co duong ghi R2 trong code - CLAUDE.md luat 9):
 *   npx wrangler r2 object put dvbh-reports-smarttrade/hieu-ung/chuc-mung-giai-trinh.html --file <file.html> \
 *     --content-type "text/html; charset=utf-8" --remote --config wrangler.smarttrade.jsonc
 * Trinh duyet tai 1 lan vao IndexedDB (frontend/src/lib/hieuUngChucMung.ts), lan sau chi hoi /meta (R2 head, khong doc D1) - etag
 * khac (vua tai ban moi len) moi tai lai.
 */
export const KHOA_R2_CHUC_MUNG_GIAI_TRINH = "hieu-ung/chuc-mung-giai-trinh.html";

const hieuUng = new Hono<{ Bindings: Env }>();
hieuUng.use("*", verifySessionMiddleware, loadUser);

// GET /api/hieu-ung/chuc-mung-giai-trinh/meta -> { co, phien_ban (etag R2), kich_thuoc }
hieuUng.get("/chuc-mung-giai-trinh/meta", async (c) => {
  const h = await c.env.REPORTS.head(KHOA_R2_CHUC_MUNG_GIAI_TRINH);
  if (!h) return c.json({ co: false });
  return c.json({ co: true, phien_ban: h.httpEtag, kich_thuoc: h.size });
});

// GET /api/hieu-ung/chuc-mung-giai-trinh -> noi dung HTML (kem ETag = phien_ban o /meta).
hieuUng.get("/chuc-mung-giai-trinh", async (c) => {
  const o = await c.env.REPORTS.get(KHOA_R2_CHUC_MUNG_GIAI_TRINH);
  if (!o) return c.json({ error: "NOT_FOUND" }, 404);
  return new Response(o.body, {
    headers: { "Content-Type": "text/html; charset=utf-8", ETag: o.httpEtag, "Cache-Control": "private, no-store" },
  });
});

export default hieuUng;
