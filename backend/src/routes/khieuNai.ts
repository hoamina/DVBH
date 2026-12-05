// Khieu nai tu App Khieu nai (2026-12-05) - xem lib/khieuNaiCa.ts.
//   GET  /api/khieu-nai/ca/:id            - khieu nai cua 1 ca (doc D1, khong goi App Khieu nai) - chi tiet ca hien khoi neu co.
//   POST /api/khieu-nai/ca/:id/dong-bo    - keo ket qua hien tai tu App Khieu nai theo ID CRM (mo chi tiet ca co khieu nai); <60 giay thi bo qua.
//   GET  /api/khieu-nai/bao-cao?thang=    - tab "Khiếu nại" o Bao cao thang (quyen module bao-cao-thang).
//   POST /api/khieu-nai/kiem-tra?thang=   - nut "Kiểm tra với App Khiếu nại": keo lai ca thang (quyen module bao-cao-thang).
import { Hono } from "hono";
import type { Env } from "../types";
import { verifySessionMiddleware } from "../middleware/session";
import { loadUser } from "../middleware/loadUser";
import { scopeByKhuVuc } from "../middleware/scopeByKhuVuc";
import { hasModule } from "../lib/moduleAccess";
import { cachedReport, buildReportKey } from "../lib/reportCache";
import { nowVN } from "../lib/vnTime";
import { baoCaoKhieuNaiThang, docKhieuNaiTheoCa, keoTuAppKhieuNai } from "../lib/khieuNaiCa";

const khieuNai = new Hono<{ Bindings: Env }>();
khieuNai.use("*", verifySessionMiddleware, loadUser);

const THANG_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DONG_BO_CA_TOI_THIEU_MS = 60_000;
const tenNguoi = (c: { get: (k: "user") => { email?: string } | undefined }) => c.get("user")?.email ?? "?";

khieuNai.get("/ca/:id", async (c) => {
  const rows = await docKhieuNaiTheoCa(c.env.DB, c.req.param("id"));
  return c.json({ rows, configured: !!(c.env.KHIEU_NAI_APP_URL && c.env.KHIEU_NAI_APP_API_KEY) });
});

khieuNai.post("/ca/:id/dong-bo", async (c) => {
  const caseId = c.req.param("id");
  const truoc = await docKhieuNaiTheoCa(c.env.DB, caseId);
  // Chan bam / mo lien: lan dong bo gan nhat cua ca < 60 giay thi tra luon ban dang co.
  const ganNhat = truoc.reduce((m, r) => (r.dong_bo_luc > m ? r.dong_bo_luc : m), "");
  const vuaDongBo = ganNhat && Date.parse(`${nowVN().replace(" ", "T")}Z`) - Date.parse(`${ganNhat.replace(" ", "T")}Z`) < DONG_BO_CA_TOI_THIEU_MS;
  if (vuaDongBo) return c.json({ rows: truoc, dong_bo: "bo_qua" });
  try {
    const kq = await keoTuAppKhieuNai(c.env, { id_crm: caseId }, `mo-ca:${tenNguoi(c)}`);
    return c.json({ rows: await docKhieuNaiTheoCa(c.env.DB, caseId), dong_bo: kq.configured ? "ok" : "chua_cau_hinh" });
  } catch (e) {
    // App Khieu nai loi / cham -> van tra ban dang luu, kem bao loi nho.
    return c.json({ rows: truoc, dong_bo: "loi", loi: e instanceof Error ? e.message : String(e) });
  }
});

khieuNai.get("/bao-cao", async (c) => {
  if (!hasModule(c.get("user"), "bao-cao-thang")) return c.json({ error: "FORBIDDEN_ROLE" }, 403);
  const thang = c.req.query("thang") ?? "";
  if (!THANG_RE.test(thang)) return c.json({ error: "INVALID_THANG" }, 400);
  const scope = scopeByKhuVuc(c);
  // Thang hien tai doi theo gio (ca dang mo) -> khoa kem ngay de khong giu so cu qua ngay; domain khieu_nai bump moi lan ghi.
  const key = buildReportKey("khieu-nai/bao-cao-v1", { thang, ngay: thang === nowVN().slice(0, 7) ? nowVN().slice(0, 10) : "" }, scope);
  return c.json(await cachedReport(c.env.DB, key, ["khieu_nai", "cases"], () => baoCaoKhieuNaiThang(c.env.DB, thang, scope)));
});

khieuNai.post("/kiem-tra", async (c) => {
  if (!hasModule(c.get("user"), "bao-cao-thang")) return c.json({ error: "FORBIDDEN_ROLE" }, 403);
  const thang = c.req.query("thang") ?? "";
  if (!THANG_RE.test(thang)) return c.json({ error: "INVALID_THANG" }, 400);
  try {
    const kq = await keoTuAppKhieuNai(c.env, { thang }, `kiem-tra:${tenNguoi(c)}`);
    if (!kq.configured) return c.json({ error: "CHUA_CAU_HINH", message: "Chưa cấu hình kết nối App Khiếu nại" }, 503);
    return c.json({ ok: true, so_dong: kq.so_dong });
  } catch (e) {
    return c.json({ error: "KHIEU_NAI_APP_LOI", message: e instanceof Error ? e.message : String(e) }, 502);
  }
});

export default khieuNai;
