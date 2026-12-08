/**
 * "Đối tác" chuẩn của ca (2026-12-08, chủ hệ thống, migration 0193) - chốt chung toàn hệ thống:
 *  - Tự tính (frontend lib/doiTacChuan.ts): NSKX (điều kiện menu QL NSKX - DK_NSKX lib/nskxDatLoi.ts) → B2B (b2bExpr lib/phanLoaiCa.ts) → Karofi.
 *  - Admin sửa tay ở chi tiết ca (giống sửa khu vực), chọn từ danh mục (thêm được tên mới) → lựa chọn của Admin ĐƯỢC ƯU TIÊN.
 *    Lưu ở case_doi_tac_sua (1-1, không đụng case_dvbh nên import CRM không ghi đè).
 *
 *  GET    /ca/:id       ghi đè của 1 ca (null nếu không sửa tay)
 *  PUT    /ca/:id       {doi_tac, ly_do?}   Admin
 *  DELETE /ca/:id       bỏ sửa tay → quay về tự tính   Admin
 *  GET    /ghi-de       mọi ca đang sửa tay [{case_id, doi_tac}] (file "Mẫu tính lương" áp ghi đè)
 *  GET    /danh-muc     [{ten}] theo thu_tu, ten
 *  POST   /danh-muc     {ten}   Admin thêm đối tác mới
 * Không báo cáo nào đọc 2 bảng này (không cachedReport) → không bump version domain.
 */
import { Hono } from "hono";
import type { AppUser, Env } from "../types";
import { verifySessionMiddleware } from "../middleware/session";
import { loadUser } from "../middleware/loadUser";
import { requireRole } from "../middleware/requireRole";
import { nowVN } from "../lib/vnTime";

const r = new Hono<{ Bindings: Env }>();
r.use("*", verifySessionMiddleware, loadUser);

const TEN_TOI_DA = 60;
const lamSach = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");

r.get("/ca/:id", async (c) => {
  const row = await c.env.DB.prepare("SELECT doi_tac, sua_at, sua_by, ly_do FROM case_doi_tac_sua WHERE case_id = ?")
    .bind(c.req.param("id"))
    .first();
  return c.json({ ghiDe: row ?? null });
});

r.put("/ca/:id", requireRole("Admin"), async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json<{ doi_tac?: string; ly_do?: string }>().catch(() => ({}) as { doi_tac?: string; ly_do?: string });
  const doiTac = lamSach(body.doi_tac);
  if (!doiTac) return c.json({ error: "INVALID_DOI_TAC" }, 400);
  const db = c.env.DB;
  const [ca, dm] = await db.batch([
    db.prepare("SELECT id FROM case_dvbh WHERE id = ?").bind(id),
    db.prepare("SELECT ten FROM danh_muc_doi_tac WHERE ten = ?").bind(doiTac),
  ]);
  if (!ca.results.length) return c.json({ error: "NOT_FOUND" }, 404);
  if (!dm.results.length) return c.json({ error: "DOI_TAC_KHONG_CO_TRONG_DANH_MUC" }, 400);
  const user = c.get("user") as AppUser;
  await db
    .prepare(
      `INSERT INTO case_doi_tac_sua (case_id, doi_tac, sua_at, sua_by, ly_do) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(case_id) DO UPDATE SET doi_tac = excluded.doi_tac, sua_at = excluded.sua_at, sua_by = excluded.sua_by, ly_do = excluded.ly_do`,
    )
    .bind(id, doiTac, nowVN(), user.email, lamSach(body.ly_do) || null)
    .run();
  return c.json({ ok: true });
});

r.delete("/ca/:id", requireRole("Admin"), async (c) => {
  const res = await c.env.DB.prepare("DELETE FROM case_doi_tac_sua WHERE case_id = ?").bind(c.req.param("id")).run();
  if (!res.meta.changes) return c.json({ error: "KHONG_CO_SUA_TAY" }, 404);
  return c.json({ ok: true });
});

r.get("/ghi-de", async (c) => {
  const { results } = await c.env.DB.prepare("SELECT case_id, doi_tac FROM case_doi_tac_sua").all<{ case_id: string; doi_tac: string }>();
  return c.json({ rows: results });
});

r.get("/danh-muc", async (c) => {
  const { results } = await c.env.DB.prepare("SELECT ten FROM danh_muc_doi_tac ORDER BY thu_tu, ten").all<{ ten: string }>();
  return c.json({ rows: results });
});

r.post("/danh-muc", requireRole("Admin"), async (c) => {
  const body = await c.req.json<{ ten?: string }>().catch(() => ({}) as { ten?: string });
  const ten = lamSach(body.ten);
  if (!ten || ten.length > TEN_TOI_DA) return c.json({ error: "INVALID_TEN" }, 400);
  // Trùng không phân biệt hoa thường (vd "karofi") → trả tên sẵn có, không tạo bản thứ 2.
  const co = await c.env.DB.prepare("SELECT ten FROM danh_muc_doi_tac WHERE lower(ten) = lower(?)").bind(ten).first<{ ten: string }>();
  if (co) return c.json({ ok: true, ten: co.ten });
  const user = c.get("user") as AppUser;
  await c.env.DB.prepare("INSERT INTO danh_muc_doi_tac (ten, created_by, created_at) VALUES (?, ?, ?)").bind(ten, user.email, nowVN()).run();
  return c.json({ ok: true, ten });
});

export default r;
