import { envVn } from "../lib/phamViChot";
import { Hono } from "hono";
import type { Env } from "../types";
import { processImport } from "../lib/importProcessor";
import { withD1Retry } from "../lib/d1Retry";
import { nowVN } from "../lib/vnTime";
import { scheduleCaLapRefreshIfChanged } from "./importRoute";
import { warmDefaultReports } from "../lib/reportWarmup";
import { bumpVersions } from "../lib/dataVersions";

/**
 * Import tu dong cho pipeline QuickSight (Python, chay nen - xem
 * YEU_CAU_API_IMPORT_TU_DONG_QUICKSIGHT.md). KHONG dung verifySessionMiddleware/OAuth (pipeline
 * khong co nguoi ngoi truoc may de dang nhap) - xac thuc bang 1 API key tinh rieng
 * (EXTERNAL_IMPORT_API_KEY, dat qua `wrangler secret put`, KHONG trung secret nao khac).
 *
 * Mount o 1 prefix TACH BIET HOAN TOAN voi "/api/import" (xem index.ts) - tranh moi nhap nhang ve
 * viec middleware ".use('*', verifySessionMiddleware...)" cua importRoute.ts co the ap dung nham
 * len route nay neu mount chung 1 prefix voi importRoutes.
 */
const externalImport = new Hono<{ Bindings: Env }>();

// User he thong dung lam "nguoi_import" (import_history.nguoi_import co FK REFERENCES users(email)
// - xem migration 0033_system_user_for_cron.sql) - khong co session that de lay user dang goi API.
const SYSTEM_USER_EMAIL = "he-thong-tu-dong@dvbh.internal";

externalImport.use("*", async (c, next) => {
  const auth = c.req.header("Authorization");
  const key = auth?.startsWith("Bearer ") ? auth.slice("Bearer ".length) : null;
  if (!key || key !== c.env.EXTERNAL_IMPORT_API_KEY) {
    return c.json({ error: "UNAUTHORIZED" }, 401);
  }
  await next();
});

// POST /api/external-import/commit - than giong het POST /api/import/commit (dung chung
// processImport + scheduleCaLapRefreshIfChanged), chi khac nguon xac thuc va "nguoi_import"/"loai"
// ghi vao import_history.
externalImport.post("/commit", async (c) => {
  const body = await c.req.json<{ filename: string; rows: unknown[] }>();
  if (!Array.isArray(body.rows)) return c.json({ error: "INVALID_BODY" }, 400);

  const summary = await processImport(c.env.DB, body.rows, true);

  const inserted = await c.env.DB.prepare(
    `INSERT INTO import_history (ten_file, nguoi_import, ghi_moi, ghi_de, bo_qua, loi, thoi_gian, loai)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'quicksight_auto')`,
  )
    .bind(body.filename, SYSTEM_USER_EMAIL, summary.GHI_MOI, summary.GHI_DE, summary.BO_QUA, summary.LOI, nowVN())
    .run();

  // warmReports:false - pipeline nay ban nhieu file lien tiep trong 1 dot chay, moi file tu spawn 1
  // chuoi nen doc lap; bat warm o day gay dua tranh ghi de cache bao cao (xem giai thich chi tiet o
  // comment cua scheduleCaLapRefreshIfChanged trong importRoute.ts). Van bumpVersions binh thuong -
  // cache cu van het han dung, chi khong chu dong tinh lai truoc nua.
  scheduleCaLapRefreshIfChanged(c, summary, inserted.meta.last_row_id, { warmReports: false });
  return c.json({ filename: body.filename, ...summary });
});

// POST /api/external-import/refresh-reports - tin hieu "da day xong 1 dot" tu pipeline, goi DUNG 1
// LAN sau khi da thu day het cac file trong dot (bat ke tung file thanh cong hay loi - luon goi o
// buoc cuoi cung, khong dieu kien). Tinh lai dong bo toan bo cache bao cao dashboard mac dinh NGAY,
// thay vi de moi file rieng le tu warm (gay dua tranh ghi de - xem warmReports:false o /commit
// phia tren). Khong can bumpVersions lai o day - moi file da tu bump dung khi GHI_MOI/GHI_DE > 0;
// endpoint nay chi lam nhiem vu tinh sang. An toan goi lai nhieu lan (idempotent, khong tac dung phu
// len du lieu nghiep vu) - pipeline goi trung hoac retry do timeout khong sao ca.
externalImport.post("/refresh-reports", async (c) => {
  await warmDefaultReports(c.env.DB);
  // + pham vi VN (da so nguoi xem chi duoc xem VN - lib/phamVi.ts, migration 0149), cache rieng precomputed_cache_vn.
  await warmDefaultReports(envVn(c.env).DB);
  return c.json({ ok: true });
});

// POST /api/external-import/don-bao-hanh-odoo - "Danh sach don bao hanh tu Odoo" (model
// technical.service.warranty), pipeline auto qs gui cac don co "Cap nhat lan cuoi" trong cua so
// -3/+1 ngay. UPSERT theo odoo_id; dong co ngay_cap_nhat_odoo KHONG doi -> bo qua (khong ghi).
// Body: { rows: [{ odoo_id, ma_don, case_id, ma_linh_kien, ten_linh_kien, so_luong, don_gia,
// thanh_tien, trang_thai, tinh_trang_loi, ghi_chu, ngay_tao, ngay_hoan_thanh, nguoi_tao,
// ngay_cap_nhat_odoo, con_hieu_luc, ma_import_odoo }] } - gio deu la gio VN "YYYY-MM-DD HH:MM:SS".
// ma_import_odoo (migration 0129) = External ID de import nguoc Odoo; doi gia tri cung tinh la "doi".
// D1 tra ve "D1_ERROR: D1 DB is overloaded. Too many resources consumed within a 10 second window" khi
// CA TAI KHOAN dung D1 do (khong rieng request nay - thay ca o cac job nen khac chay song song luc
// import) vuot quota tuc thoi cua Cloudflare. Xac nhan qua wrangler tail 2026-11-05: tinh trang nay
// keo dai LIEN TUC suot ca cua so import (vai phut), KHONG phai 1 cơn ngan vai giay - can ngan sach
// retry du dai (toi da ~1 phut cho ca chuoi, backoff tang dan + jitter) moi du de "cho qua".
// -> dung chung lib/d1Retry.ts withD1Retry (2026-11-05, tach ra de bo snapshot R2 "ca da dong" cung dung).

const DON_BH_FIELDS = [
  "ma_don", "case_id", "ma_linh_kien", "ten_linh_kien", "so_luong", "don_gia", "thanh_tien", "trang_thai",
  "tinh_trang_loi", "ghi_chu", "ngay_tao", "ngay_hoan_thanh", "nguoi_tao", "ngay_cap_nhat_odoo", "con_hieu_luc",
  "ma_import_odoo",
] as const;

externalImport.post("/don-bao-hanh-odoo", async (c) => {
  const body = await c.req.json<{ rows: Record<string, unknown>[] }>();
  if (!Array.isArray(body.rows)) return c.json({ error: "INVALID_BODY" }, 400);

  const errors: string[] = [];
  const byId = new Map<number, Record<string, unknown>>();
  for (const [i, r] of body.rows.entries()) {
    const id = Number(r?.odoo_id);
    if (!Number.isInteger(id) || id <= 0) {
      errors.push(`Dong ${i + 1}: thieu/sai odoo_id`);
      continue;
    }
    byId.set(id, r);
  }

  // 2026-11-05: BO vong SELECT dò "đã có/đã đổi" theo lô 100 ID (truoc day ~29 cau tuan tu cho
  // ~2900 don) - chinh no la nguyen nhan chinh gay qua tai D1 "Too many resources consumed within
  // a 10 second window" (xac nhan qua wrangler tail, loi keo dai suot ca cua so import ~vai phut,
  // khong phai cơn ngan de retry vuot qua). Thay bang "ON CONFLICT ... WHERE" de chinh SQLite so
  // sanh va bo qua dong khong doi NGAY TRONG 1 cau UPSERT (khong can doc truoc), giu nguyen dung 3
  // truong dung de phat hien "doi" nhu truoc (ngay_cap_nhat_odoo/con_hieu_luc/ma_import_odoo).
  // Danh doi: khong con phan biet chinh xac "ghi moi" vs "cap nhat" (gop chung "da ghi"); pipeline
  // cu khong gui ma_import_odoo (undefined) se ghi NULL thay vi giu gia tri cu (chap nhan duoc vi
  // pipeline hien tai luon gui truong nay, xem ocrm/warranty.py).
  const now = nowVN();
  const val = (r: Record<string, unknown>, f: string) => {
    if (f === "con_hieu_luc") return r[f] === false || r[f] === 0 || r[f] === "0" ? 0 : 1;
    const v = r[f];
    return v === undefined || v === "" ? null : v;
  };
  const cols = ["odoo_id", ...DON_BH_FIELDS, "ngay_dong_bo"];
  const sql =
    `INSERT INTO don_bao_hanh_odoo (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})
     ON CONFLICT(odoo_id) DO UPDATE SET ${[...DON_BH_FIELDS, "ngay_dong_bo"].map((f) => `${f} = excluded.${f}`).join(", ")}
     WHERE don_bao_hanh_odoo.ngay_cap_nhat_odoo IS NOT excluded.ngay_cap_nhat_odoo
        OR don_bao_hanh_odoo.con_hieu_luc IS NOT excluded.con_hieu_luc
        OR don_bao_hanh_odoo.ma_import_odoo IS NOT excluded.ma_import_odoo`;
  const statements: D1PreparedStatement[] = [...byId.entries()].map(([id, r]) =>
    c.env.DB.prepare(sql).bind(
      id,
      ...DON_BH_FIELDS.map((f) => val(r, f)),
      now,
    ),
  );
  let daGhi = 0;
  for (let i = 0; i < statements.length; i += 500) {
    const slice = statements.slice(i, i + 500);
    const results = await withD1Retry(() => c.env.DB.batch(slice));
    daGhi += results.reduce((sum, r) => sum + (r.meta?.changes ?? 0), 0);
  }
  if (daGhi > 0) await withD1Retry(() => bumpVersions(c.env.DB, ["don_bao_hanh_odoo"]));

  return c.json({ ghi_moi: 0, cap_nhat: daGhi, bo_qua: byId.size - daGhi, loi: errors.length, errors });
});

// POST /api/external-import/khao-sat-odoo - "Khao sat hai long" rieng tu Odoo (pipeline auto qs
// ocrm/survey.py), cua so 90 ngay DOC LAP voi cua so -3/+1 ngay cua case (khao sat co the xay ra
// nhieu ngay sau khi case da dong, luc do case khong doi gi khac nua nen tach rieng khoi dong case
// chinh, khong gui lai ca case). KHAC cot "khao_sat_odoo" hien co tren case_dvbh (migration 0155,
// ghi boi import case thuong) - GIU NGUYEN cot do, ghi vao bang phu rieng case_khao_sat_hai_long_odoo
// (migration 0156 + 0194, khoa chinh case_id, KHONG FK) - case_dvbh da cham tran cot nen KHONG them
// cot moi vao bang do nua (xem case_dt_sua/case_hd_bh).
// Body: { rows: [{ odoo_id, ma_su_vu, cuoc_goi, hai_long, ly_do, ghi_chu, ngay_cap_nhat_odoo, vung, nhan, ngay_dong_ca }] }
// KHOP THEO ma_su_vu (= case_dvbh.id, vd "SC2612040627") - KHONG phai odoo_id (xac minh thuc te
// 2026-12-11 qua test ODOO_SEND_SURVEY: odoo_id la ID noi bo Odoo, khac case_dvbh.id). odoo_id CHI
// de log/debug. "vung" (ts_zone_id Odoo, "MB1".."MN3") + "nhan" ("KRF"/"B2B") + "ngay_dong_ca"
// (= thoi_gian_hoan_thanh cua case, gio VN) di kem (chu he thong chot 2026-12-11) de khoi "Hai long
// khach hang" cua POST /api/partner/muc-tieu/bao-hanh GROUP BY truc tiep tren bang nay, KHONG can
// JOIN case_dvbh/case_hieu_luc (tranh hoi them du lieu tu nguon khac). Case khong ton tai -> bo qua +
// ghi vao errors (giong quy uoc "dong loi" cua /don-bao-hanh-odoo o tren). Moi case chi giu 1 ban
// MOI NHAT, khong phai lich su - dong moi co ngay_cap_nhat_odoo <= ban dang luu thi bo qua (khong ghi).
externalImport.post("/khao-sat-odoo", async (c) => {
  const body = await c.req.json<{ rows: Record<string, unknown>[] }>();
  if (!Array.isArray(body.rows)) return c.json({ error: "INVALID_BODY" }, 400);

  const errors: string[] = [];
  const byCaseId = new Map<string, Record<string, unknown>>();
  body.rows.forEach((r, i) => {
    const caseId = String(r?.ma_su_vu ?? "").trim();
    if (!caseId) {
      errors.push(`Dong ${i + 1}: thieu/sai ma_su_vu`);
      return;
    }
    byCaseId.set(caseId, r); // trung ma_su_vu trong cung 1 lan goi -> dong sau de len (giong /don-bao-hanh-odoo)
  });

  // LEFT JOIN 1 luot: biet ca co ton tai (case_dvbh.id khong NULL) va ngay dang luu (neu da co khao sat).
  const caseIds = [...byCaseId.keys()];
  const existing = new Map<string, { ton_tai: boolean; ngay: string | null }>();
  for (let i = 0; i < caseIds.length; i += 100) {
    const chunk = caseIds.slice(i, i + 100);
    if (chunk.length === 0) continue;
    const placeholders = chunk.map(() => "?").join(", ");
    const { results } = await c.env.DB
      .prepare(
        `SELECT c.id AS id, s.ngay_cap_nhat_odoo AS ngay
         FROM case_dvbh c LEFT JOIN case_khao_sat_hai_long_odoo s ON s.case_id = c.id
         WHERE c.id IN (${placeholders})`,
      )
      .bind(...chunk)
      .all<{ id: string; ngay: string | null }>();
    for (const row of results) existing.set(row.id, { ton_tai: true, ngay: row.ngay });
  }

  let ghiMoi = 0;
  let capNhat = 0;
  let boQua = 0;
  const statements: D1PreparedStatement[] = [];
  for (const [caseId, r] of byCaseId) {
    const odooId = r.odoo_id ?? "?";
    const found = existing.get(caseId);
    if (!found?.ton_tai) {
      boQua++;
      errors.push(`Case ${caseId} (odoo_id ${odooId}): khong tim thay case trong DB dvbh`);
      continue;
    }
    const ngayMoi = String(r.ngay_cap_nhat_odoo ?? "").trim();
    if (!ngayMoi) {
      boQua++;
      errors.push(`Case ${caseId} (odoo_id ${odooId}): thieu ngay_cap_nhat_odoo`);
      continue;
    }
    const ngayCu = found.ngay;
    if (ngayCu && ngayCu >= ngayMoi) {
      boQua++;
      continue;
    }
    statements.push(
      c.env.DB
        .prepare(
          `INSERT INTO case_khao_sat_hai_long_odoo (case_id, cuoc_goi, hai_long, ly_do, ghi_chu, ngay_cap_nhat_odoo, vung, nhan, ngay_dong_ca)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(case_id) DO UPDATE SET
             cuoc_goi = excluded.cuoc_goi, hai_long = excluded.hai_long, ly_do = excluded.ly_do,
             ghi_chu = excluded.ghi_chu, ngay_cap_nhat_odoo = excluded.ngay_cap_nhat_odoo,
             vung = excluded.vung, nhan = excluded.nhan, ngay_dong_ca = excluded.ngay_dong_ca`,
        )
        .bind(
          caseId,
          r.cuoc_goi || null,
          r.hai_long || null,
          r.ly_do || null,
          r.ghi_chu || null,
          ngayMoi,
          r.vung || null,
          r.nhan || null,
          r.ngay_dong_ca || null,
        ),
    );
    if (ngayCu) capNhat++;
    else ghiMoi++;
  }

  for (let i = 0; i < statements.length; i += 500) {
    await withD1Retry(() => c.env.DB.batch(statements.slice(i, i + 500)));
  }
  if (statements.length > 0) await withD1Retry(() => bumpVersions(c.env.DB, ["khao_sat_hai_long_odoo"]));

  return c.json({ ghi_moi: ghiMoi, cap_nhat: capNhat, bo_qua: boQua, loi: errors.length, errors });
});

export default externalImport;
