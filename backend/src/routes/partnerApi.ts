import { Hono, type Context } from "hono";
import { ghiTomTatGuiBhCa, type TomTatGuiBhCa } from "../lib/guiBhCa";
import type { Env } from "../types";
import { CASE_FILTER_TON } from "../lib/needGiaiTrinh";
import {
  findActivePartnerKey,
  checkRateLimit,
  DAILY_LIMIT,
  logPartnerApiCall,
  isIpBadAuthBlocked,
  recordBadAuth,
  checkPerKeyRateLimit,
  hashApiKey,
} from "../lib/partnerApiAuth";
import {
  buildPartnerExcel,
  parseLoaiKhaoSat,
  viPhamTrangThai,
  type PartnerCaseRow,
  type GiaiTrinhHistoryRow,
  type KhaoSatHistoryRow,
  type ViPhamHistoryRow,
  type ViPhamGiaiTrinhHistoryRow,
} from "../lib/partnerExcel";
import { processKtvImportRows, type KtvImportRow } from "./settings";
import { computeAndStoreHash } from "../lib/contentHash";
import { bumpVersions } from "../lib/dataVersions";
import { nowVN } from "../lib/vnTime";
import { parseHinhAnhUrls } from "../lib/hinhAnhUrls";
import { buildDanhSachTon, DANH_SACH_TON_LOAI, type DanhSachTonLoai } from "../lib/partnerDanhSachTon";
import { allInChunks } from "../lib/d1InChunks";
import { baseJoin as thieuLinhKienJoin } from "./missingParts";
import { ageExpr, ageFilterClause } from "../lib/ageCalc";
import { khuVucAdHocClause, dimAdHocClause } from "../lib/filterParams";
import { getThongKeKtv } from "../lib/thongKeKtv";
import { ktvHienThiSql } from "../lib/ktvHienThi";
import { capNhatPoHangVe } from "../lib/poHangVeMien";
import { ghiDonHoaDon, DON_HOA_DON_TOI_DA, type DonHoaDonVao } from "../lib/hoaDonLk";
import { ghiKhieuNai, KHIEU_NAI_TOI_DA_MOI_LAN, type KhieuNaiVao } from "../lib/khieuNaiCa";

/**
 * API cho doi tac ben ngoai quet dinh ky lay du lieu CRM (xem PARTNER_API_GUIDE.md) - khong dung
 * session/OAuth (khong co nguoi ngoi truoc may), xac thuc bang X-API-Key rieng cho tung doi tac
 * (partner_api_keys, xem lib/partnerApiAuth.ts), KHAC voi EXTERNAL_IMPORT_API_KEY (1 secret tinh
 * dung chung cho pipeline QuickSight noi bo, xem routes/externalImport.ts) vi day la nhieu doi tac
 * ben ngoai, moi ben can 1 key rieng co the thu hoi doc lap.
 *
 * Mount o prefix rieng "/api/partner" (xem index.ts), tach biet hoan toan middleware session cua cac
 * route con lai.
 *
 * CO Y KHONG ap KHU_VUC_AN_KHOI_BAO_CAO (filterParams.ts khuVucReportExclusionClause) o day - danh
 * sach do chi dung de an 2 don vi kinh doanh khoi THONG KE/BAO CAO NOI BO (xem giai thich o
 * filterParams.ts), khong phai "case khong ton tai". API nay la xuat du lieu CRM tho cho doi tac
 * ngoai, an di se lam mat that su ca sự co trong file ho nhan duoc - khac ban chat voi 1 bao cao
 * tong hop noi bo.
 *
 * SUA 2026-08-28: file nay KHONG CON 100% chi doc nua - them "/sync/ktv" + "/sync/linh-kien" (dong
 * bo tu he doc lap "Dat mua linh kien", xem CLAUDE.md cua he do muc "Nguon goc tach he thong") de
 * he do CHU DONG DAY danh ba KTV/danh muc linh kien moi nhat sang day dinh ky (cron 1h/lan) hoac
 * khi Admin ben do bam "Đồng bộ ngay". Day la NGOAI LE DAU TIEN pha vo bat bien "chi doc" cua router
 * nay - can biet khi doc lai comment o tren.
 */
const partnerApi = new Hono<{ Bindings: Env }>();

// Khong con gioi han "N request/phut/IP" ap dung CHUNG cho moi request nua (xem giai thich
// 2026-09-13 o dau lib/partnerApiAuth.ts) - cac he doc lap goi sang tu Worker khac dung chung IP
// egress xoay vong cua Cloudflare, gioi han theo IP kieu do vua khong dung muc tieu vua de bop nham
// ~300-400 tai khoan dung chung. Chi con chan theo IP khi request THIEU/SAI key (isIpBadAuthBlocked)
// - dung muc tieu that su la chan flood key rac gay ton D1, khong anh huong key hop le.
partnerApi.use("*", async (c, next) => {
  const ip = c.req.header("CF-Connecting-IP") || "local-ip";
  if (await isIpBadAuthBlocked(ip)) {
    return c.json({ error: "TOO_MANY_REQUESTS_IP" }, 429);
  }

  // Kiểm tra nhanh trong cache xem API Key này đã từng bị xác định là sai trước đó không
  const apiKey = c.req.header("X-API-Key") || "";
  if (!apiKey) {
    c.executionCtx.waitUntil(recordBadAuth(ip));
    return c.json({ error: "MISSING_API_KEY" }, 401);
  }

  const keyCacheKey = new Request(`https://internal-cache.dvbh-suite/partner-key-valid/${encodeURIComponent(apiKey)}`);
  const cachedKey = await caches.default.match(keyCacheKey);
  if (cachedKey) {
    const keyData = (await cachedKey.json()) as { valid: boolean };
    if (!keyData.valid) {
      c.executionCtx.waitUntil(recordBadAuth(ip));
      return c.json({ error: "INVALID_API_KEY" }, 401);
    }
  }

  await next();
});

// Danh dau 1 key la sai (cache 5 phut, tranh spam lam can quota D1) + tang bo dem "key sai/thieu"
// theo IP (xem isIpBadAuthBlocked) - dung chung cho ca 3 diem tu choi INVALID_API_KEY ben duoi.
async function rejectInvalidKey(c: Context<{ Bindings: Env }>, apiKey: string): Promise<void> {
  const keyCacheKey = new Request(`https://internal-cache.dvbh-suite/partner-key-valid/${encodeURIComponent(apiKey)}`);
  c.executionCtx.waitUntil(
    caches.default.put(
      keyCacheKey,
      new Response(JSON.stringify({ valid: false }), {
        headers: { "Content-Type": "application/json", "Cache-Control": "max-age=300" },
      })
    )
  );
  const ip = c.req.header("CF-Connecting-IP") || "local-ip";
  c.executionCtx.waitUntil(recordBadAuth(ip));
}

const MAX_ROWS = 20_000;
const MAX_RANGE_DAYS = 31;
const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

// Mo rong 2026-09-20: doi tac bao thieu cot khi export theo khoang ngay (vd "Cach thuc xu ly")
// - dong bo bo cot voi CASE_LOOKUP_COLUMNS ben duoi (da duoc doi tac chot 2026-08-26, xem
// PARTNER_API_GUIDE.md muc 3.4) de ca 2 endpoint /cases va /case-lookup tra ve cung 1 bo du lieu
// nhat quan tren case_dvbh, thay vi duy tri 2 danh sach lech nhau. Giu "id" o dau (bat buoc de doi
// tac phan biet dong trong file export hang loat - /case-lookup khong can vi ID da la tham so vao).
const CASE_COLUMNS =
  "id, ky_thuat_vien, khach_hang, seri_san_pham, khu_vuc, tinh, quan_huyen, hang, " +
  "san_pham_bao_hanh, tien_do_hoan_thanh, mo_ta_loi, nhom_san_pham, nhom_yeu_cau, loai_yeu_cau, " +
  "hinh_thuc_bao_hanh, ngay_mua, thoi_gian_cskh_tiep_nhan, thoi_gian_hen_xu_ly, " +
  "thoi_gian_hoan_thanh, doi_tac, link_crm, noi_dung_xu_ly, luu_y_loi_linh_kien, cach_thuc_xu_ly, " +
  "nganh, loai_nganh, nhom_kh, dt_san_pham, dt_linh_kien, dt_dich_vu, ly_do_qua_han, ngay_import, " +
  "ngay_cap_nhat_gan_nhat, dung_han, xu_ly_24h_bucket, ly_do_huy, link_hinh_anh";

// "YYYY-MM-DD" -> Date (UTC-neutral, chi dung de tinh khoang cach ngay/cong 1 ngay - khong lien quan
// gio VN thuc te cua thoi_gian_hoan_thanh, cot do van la text so sanh truc tiep).
function parseDateOnly(s: string): Date | null {
  if (!DATE_ONLY_RE.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) return null;
  return d;
}

function addDays(d: Date, days: number): string {
  return new Date(d.getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

function todayVN(): string {
  return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

partnerApi.get("/cases", async (c) => {
  const apiKey = c.req.header("X-API-Key")!;
  const keyRow = await findActivePartnerKey(c.env.DB, apiKey);
  if (!keyRow) {
    await rejectInvalidKey(c, apiKey);
    return c.json({ error: "INVALID_API_KEY" }, 401);
  }

  const mode = c.req.query("mode");
  if (mode !== "da-dong" && mode !== "dang-ton") return c.json({ error: "INVALID_MODE" }, 400);

  let whereSql: string;
  let whereBinds: unknown[];
  let filenameSuffix: string;

  if (mode === "dang-ton") {
    whereSql = CASE_FILTER_TON;
    whereBinds = [];
    filenameSuffix = `dang_ton_${todayVN()}`;
  } else {
    const tuNgay = c.req.query("tu_ngay") ?? "";
    const denNgay = c.req.query("den_ngay") ?? "";
    const tuDate = parseDateOnly(tuNgay);
    const denDate = parseDateOnly(denNgay);
    if (!tuDate || !denDate || tuDate.getTime() > denDate.getTime()) {
      return c.json({ error: "INVALID_DATE_RANGE" }, 400);
    }
    const rangeDays = Math.round((denDate.getTime() - tuDate.getTime()) / 86_400_000) + 1;
    if (rangeDays > MAX_RANGE_DAYS) return c.json({ error: "RANGE_TOO_LARGE" }, 400);

    whereSql = "thoi_gian_hoan_thanh >= ? AND thoi_gian_hoan_thanh < ?";
    whereBinds = [`${tuNgay} 00:00:00`, `${addDays(denDate, 1)} 00:00:00`];
    filenameSuffix = `da_dong_${tuNgay}_${denNgay}`;
  }

  // Tải trước số dòng kết quả từ D1
  const countRow = await c.env.DB.prepare(`SELECT COUNT(*) as cnt FROM case_hieu_luc WHERE ${whereSql}`)
    .bind(...whereBinds)
    .first<{ cnt: number }>();
  const totalCount = countRow?.cnt ?? 0;

  if (totalCount > MAX_ROWS) return c.json({ error: "TOO_MANY_ROWS" }, 400);

  // Ghi log và đồng thời kiểm tra rate limit trong 1 câu truy vấn nguyên tử (chống Race Condition TOCTOU)
  const insertLog = await c.env.DB.prepare(`
    INSERT INTO partner_api_call_log (api_key_id, mode, so_dong)
    SELECT ?1, ?2, ?3
    WHERE (
      SELECT COUNT(*) FROM partner_api_call_log
      WHERE api_key_id = ?1 AND called_at >= date('now', '+7 hours')
    ) < ?4
    AND (
      NOT EXISTS (SELECT 1 FROM partner_api_call_log WHERE api_key_id = ?1)
      OR
      (
        SELECT (strftime('%s', datetime('now', '+7 hours')) - strftime('%s', called_at))
        FROM partner_api_call_log
        WHERE api_key_id = ?1
        ORDER BY called_at DESC LIMIT 1
      ) >= 60
    )
  `)
    .bind(keyRow.id, mode, totalCount, DAILY_LIMIT)
    .run();

  if ((insertLog.meta.changes ?? 0) === 0) {
    // Nếu chèn thất bại tức là đã vượt qua giới hạn rate limit. Kiểm tra xem lỗi nào để phản hồi đúng
    const todayCount = await c.env.DB.prepare(
      "SELECT COUNT(*) as cnt FROM partner_api_call_log WHERE api_key_id = ? AND called_at >= date('now', '+7 hours')"
    )
      .bind(keyRow.id)
      .first<{ cnt: number }>();
    if ((todayCount?.cnt ?? 0) >= DAILY_LIMIT) {
      return c.json({ error: "DAILY_LIMIT_EXCEEDED" }, 429);
    }
    return c.json({ error: "MIN_INTERVAL_NOT_MET" }, 429);
  }

  const { results: caseRows } = await c.env.DB.prepare(
    `SELECT ${CASE_COLUMNS} FROM case_hieu_luc WHERE ${whereSql} ORDER BY id`,
  )
    .bind(...whereBinds)
    .all<PartnerCaseRow>();

  // Giai trinh + khao sat + vi pham (+ giai trinh vi pham) cua tap case - cung kieu subquery IN, cac bang
  // deu co index theo case_id; gom 1 db.batch. Khao sat/vi pham them 2026-10-12.
  const caseIdsSql = `SELECT id FROM case_hieu_luc WHERE ${whereSql}`;
  const [gtRes, ksRes, vpRes, vpGtRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT case_id, ly_do_cham, noi_dung, ngay_giai_trinh FROM giai_trinh
       WHERE case_id IN (${caseIdsSql}) ORDER BY case_id, ngay_giai_trinh ASC`,
    ).bind(...whereBinds),
    c.env.DB.prepare(
      `SELECT case_id, loai_khao_sat, ket_qua_cuoc_goi, dien_giai, ngay_gio_thuc_hien FROM ket_qua_goi
       WHERE case_id IN (${caseIdsSql}) ORDER BY case_id, ngay_gio_thuc_hien ASC`,
    ).bind(...whereBinds),
    c.env.DB.prepare(
      `SELECT id, case_id, loai_loi, ket_qua_cap_1, chot_bo_cap_2, ngay_ghi_nhan FROM vi_pham
       WHERE case_id IN (${caseIdsSql}) ORDER BY case_id, ngay_ghi_nhan ASC`,
    ).bind(...whereBinds),
    c.env.DB.prepare(
      `SELECT vi_pham_id, noi_dung_giai_trinh, ngay_giai_trinh FROM vi_pham_giai_trinh
       WHERE case_id IN (${caseIdsSql}) ORDER BY ngay_giai_trinh ASC`,
    ).bind(...whereBinds),
  ]);

  const buffer = buildPartnerExcel(
    caseRows,
    gtRes.results as unknown as GiaiTrinhHistoryRow[],
    ksRes.results as unknown as KhaoSatHistoryRow[],
    vpRes.results as unknown as ViPhamHistoryRow[],
    vpGtRes.results as unknown as ViPhamGiaiTrinhHistoryRow[],
  );
  // Ep kieu ArrayBuffer - xlsx tra ve Uint8Array<ArrayBufferLike> (TS lib khong biet chac khong phai
  // SharedArrayBuffer), trong khi day thuc su la Uint8Array thuong tu XLSX.write({type:"array"}).
  return c.body(buffer as unknown as ArrayBuffer, 200, {
    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": `attachment; filename="dvbh_${filenameSuffix}.xlsx"`,
  });
});

// Tap field tra ve cho /case-lookup - chot cung doi tac "Dat mua linh kien" 2026-08-26, xem
// DANH_SACH_FIELD_UNG_VIEN_API_DOI_TAC.md (doi tac da tu chon giu ca dt_san_pham/dt_linh_kien/
// dt_dich_vu va ly_do_qua_han sau khi duoc canh bao day la du lieu tai chinh/noi bo - quyet dinh
// nghiep vu, khong phai bo sot).
// MO RONG 2026-09-11: endpoint nay gio dung CHUNG cho nhieu he doc lap (khong chi "Dat mua linh
// kien" nua) - vd he "vipham" se goi case-lookup de lay đủ thong tin case sau khi nhan ban tin
// "nghi ngo vi pham" 9-field don gian tu pushViPhamToVipham() (xem lib/viPhamBenNgoai.ts). Them 6
// field CHI lay TRUC TIEP tren case_dvbh (khong query bang phu nhu giai_trinh/ca_lap_blacklist -
// gioi han co y, xem thao luan field "last_ngay_du_kien_hoan_thanh" va "blacklist" bi loai vi can
// query them bang khac): ngay_import, ngay_cap_nhat_gan_nhat, dung_han, xu_ly_24h_bucket,
// ly_do_huy, link_hinh_anh (parse thanh mang URL truoc khi tra ve, xem parseHinhAnhUrls()).
const CASE_LOOKUP_COLUMNS = [
  "ky_thuat_vien", "khach_hang", "seri_san_pham", "khu_vuc", "tinh", "quan_huyen", "hang",
  "san_pham_bao_hanh", "tien_do_hoan_thanh", "mo_ta_loi", "nhom_san_pham", "nhom_yeu_cau",
  "loai_yeu_cau", "hinh_thuc_bao_hanh", "ngay_mua", "thoi_gian_cskh_tiep_nhan",
  "thoi_gian_hen_xu_ly", "thoi_gian_hoan_thanh", "doi_tac", "link_crm", "noi_dung_xu_ly",
  "luu_y_loi_linh_kien", "cach_thuc_xu_ly", "nganh", "loai_nganh", "nhom_kh",
  "dt_san_pham", "dt_linh_kien", "dt_dich_vu", "ly_do_qua_han",
  "ngay_import", "ngay_cap_nhat_gan_nhat", "dung_han", "xu_ly_24h_bucket", "ly_do_huy",
  "link_hinh_anh",
  // 02/11/2026: app sua chua (suachua) can "Ngay san xuat" (migration 0145) de hien o danh sach don nhom theo KTV / linh kien.
  "ngay_san_xuat",
  // 05/11/2026: app sua chua xac dinh nguoi duoc tao don bao hanh = Tram (ky_thuat_vien) HOAC KTV trien khai (migration 0135).
  "ktv_trien_khai",
  // 02/12/2026: app vi pham hien "Lịch sử hẹn lịch" cho KTV khi giai trinh (JSON Odoo, migration 0142) - tra ve
  // dang MANG da chuan hoa (xem chuanHoaLichHen) chu khong phai chuoi JSON tho.
  "lich_hen",
] as const;

// Nhan "ly do" hen lich - Odoo KHONG co truong ly do rieng, chi co nguoi_hen_lich (KTV hen / KH hen lai) + ghi_chu.
const LY_DO_HEN_LICH: Record<string, string> = {
  technician: "KTV hẹn lịch",
  customer: "Khách hàng hẹn lại lịch",
};
const TRANG_THAI_HEN_LICH: Record<string, string> = {
  active: "Đang hiệu lực",
  moved: "Đã dời lịch",
  cancelled: "Đã hủy",
};

// case_dvbh.lich_hen (chuoi JSON) -> mang log hen lich theo thu tu TAO (cu -> moi): tao luc / hen luc / ly do / ghi chu.
function chuanHoaLichHen(raw: unknown) {
  if (typeof raw !== "string" || !raw.trim()) return [];
  let arr: unknown;
  try {
    arr = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(arr)) return [];
  type Raw = { stt?: unknown; thoi_gian_hen?: unknown; nguoi_hen_lich?: unknown; trang_thai?: unknown; ghi_chu?: unknown; ngay_tao?: unknown; anh_bang_chung?: unknown };
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  return (arr as Raw[])
    .filter((p) => p && typeof p === "object")
    .map((p, i) => {
      const nguoi = str(p.nguoi_hen_lich);
      const tt = str(p.trang_thai);
      const anh = Array.isArray(p.anh_bang_chung) ? p.anh_bang_chung : [];
      return {
        stt: Number(p.stt) || i + 1,
        ngay_tao: str(p.ngay_tao),
        thoi_gian_hen: str(p.thoi_gian_hen),
        nguoi_hen_lich: nguoi,
        ly_do: nguoi ? (LY_DO_HEN_LICH[nguoi] ?? nguoi) : null,
        trang_thai: tt,
        trang_thai_label: tt ? (TRANG_THAI_HEN_LICH[tt] ?? tt) : null,
        ghi_chu: str(p.ghi_chu),
        anh_bang_chung: anh
          .map((a: { url?: unknown }) => (a && typeof a.url === "string" ? a.url : null))
          .filter((u: string | null): u is string => !!u && /^https?:\/\//i.test(u)),
      };
    })
    .sort((a, b) => (a.ngay_tao ?? "").localeCompare(b.ngay_tao ?? "") || a.stt - b.stt);
}
type CaseLookupRow = Record<(typeof CASE_LOOKUP_COLUMNS)[number], string | number | null>;

// GET /api/partner/case-lookup?id=... - tra cuu 1 case theo ID, CHI phuc vu he thong doc lap moi
// "Dat mua linh kien" (tach ra thanh 1 he Cloudflare rieng 2026-08-19 - xem
// "Luồng tạo đơn mua hàng/CLAUDE.md" muc "Nguồn gốc tách hệ thống"). Day la diem noi DUY NHAT giua 2
// he: he moi CHI goi endpoint nay (tra cuu theo ID, khong ghi gi ca). Tra ve tap field CASE_LOOKUP_
// COLUMNS o tren - dung khoa xac thuc rieng (X-API-Key thay vi session) vi ben goi la 1 he thong
// khac, khong co nguoi dang nhap. KHONG ap dung rate-limit 1000/ngay+60s cua "/cases" o tren (thiet
// ke cho export hang loat dinh ky) - endpoint nay phuc vu tra cuu TUNG BAN GHI theo thoi gian thuc
// (nguoi dung go ID, debounce 500ms). Rate-limit rieng theo tung API key (200 req/phut) qua Cache API
// (khong ghi D1 - tranh ton quota rows_written cho luu luong tra cuu tan suat cao) de gioi han thiet
// hai neu 1 key bi lo/bi do quet - KHONG con lop chan IP chung nua (xem comment o middleware "*"),
// chi con chan IP khi key sai/thieu (isIpBadAuthBlocked) nen khong anh huong 300-400 tai khoan dung
// chung 1 key/pool IP egress.
const CASE_LOOKUP_KEY_LIMIT_PER_MIN = 200;

partnerApi.get("/case-lookup", async (c) => {
  const apiKey = c.req.header("X-API-Key")!;
  const keyRow = await findActivePartnerKey(c.env.DB, apiKey);
  if (!keyRow) {
    await rejectInvalidKey(c, apiKey);
    return c.json({ error: "INVALID_API_KEY" }, 401);
  }

  const okLookup = await checkPerKeyRateLimit(
    "partner-lookup-key-limit",
    keyRow.id,
    CASE_LOOKUP_KEY_LIMIT_PER_MIN,
    (p) => c.executionCtx.waitUntil(p),
  );
  if (!okLookup) return c.json({ error: "TOO_MANY_REQUESTS_KEY" }, 429);

  const id = c.req.query("id")?.trim();
  const notFound = { found: false, preview: null, giaiTrinh: [], khaoSat: [], viPham: [] };
  if (!id) return c.json(notFound);

  const caseRow = await c.env.DB.prepare(
    `SELECT ${CASE_LOOKUP_COLUMNS.join(", ")} FROM case_dvbh WHERE id = ?`,
  )
    .bind(id)
    .first<CaseLookupRow>();
  if (!caseRow) return c.json(notFound);

  // Lich su giai_trinh cua case nay - them 2026-09-07 cho doi tac "App Khieu Nai" (can du lieu
  // nay de dien cot "Thong tin giai trinh DVBH"). Chi query khi da biet case ton tai (query truoc
  // o tren) - tranh ton D1 read cho cac luot go nham ID (xem CLAUDE.md muc "D1 read-budget
  // discipline"). idx_giai_trinh_case_ngay (migration 0106) phuc vu truc tiep query nay.
  // Them 2026-10-12: khao sat (ket_qua_goi) + vi pham (vi_pham + vi_pham_giai_trinh) cua case - ca 3
  // bang deu co index theo case_id (idx_ket_qua_goi_case / idx_vi_pham_case / idx_vi_pham_giai_trinh_case)
  // nen chi doc dung so dong cua case nay; gom 1 db.batch (1 round-trip).
  const [gtRes, ksRes, vpRes, vpGtRes] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT case_id, ly_do_cham, noi_dung, ngay_giai_trinh, nguoi_giai_trinh FROM giai_trinh
       WHERE case_id = ? ORDER BY ngay_giai_trinh DESC`,
    ).bind(id),
    c.env.DB.prepare(
      `SELECT id, loai_khao_sat, doi_tuong_lien_he, ket_qua_cuoc_goi, dien_giai, ghi_chu, ly_do_that_bai,
              can_goi_lai, da_hen_kh, nguoi_thuc_hien, ngay_gio_thuc_hien
       FROM ket_qua_goi WHERE case_id = ? ORDER BY ngay_gio_thuc_hien DESC`,
    ).bind(id),
    c.env.DB.prepare(
      `SELECT id, ket_qua_goi_id, loai_loi, loai_loi_chi_tiet, ket_qua_cap_1, ghi_chu, nguoi_ghi_nhan, ngay_ghi_nhan,
              chot_bo_cap_2, nguoi_chot, ngay_chot
       FROM vi_pham WHERE case_id = ? ORDER BY ngay_ghi_nhan DESC`,
    ).bind(id),
    c.env.DB.prepare(
      `SELECT vi_pham_id, nguon, nguoi_giai_trinh, ngay_giai_trinh, noi_dung_giai_trinh, ghi_chu, anh_urls
       FROM vi_pham_giai_trinh WHERE case_id = ? ORDER BY ngay_giai_trinh DESC`,
    ).bind(id),
  ]);
  const giaiTrinh = gtRes.results as unknown as GiaiTrinhHistoryRow[];
  type KhaoSatRow = { can_goi_lai: number | null } & Record<string, string | number | null>;
  const khaoSat = (ksRes.results as KhaoSatRow[]).map((r) => ({
    ...r,
    loai_khao_sat: parseLoaiKhaoSat(r.loai_khao_sat),
    can_goi_lai: r.can_goi_lai == null ? null : r.can_goi_lai === 1,
  }));
  type VpGtRow = { vi_pham_id: string; anh_urls: string | null } & Record<string, string | number | null>;
  const vpGtByViPham = new Map<string, Omit<VpGtRow, "vi_pham_id" | "anh_urls">[]>();
  for (const r of vpGtRes.results as VpGtRow[]) {
    const { vi_pham_id, anh_urls, ...rest } = r;
    if (!vpGtByViPham.has(vi_pham_id)) vpGtByViPham.set(vi_pham_id, []);
    vpGtByViPham.get(vi_pham_id)!.push({ ...rest, anh_urls: parseHinhAnhUrls(anh_urls) } as never);
  }
  type ViPhamRow = { id: string; ket_qua_cap_1: string | null; chot_bo_cap_2: number | null } & Record<string, string | number | null>;
  const viPham = (vpRes.results as ViPhamRow[]).map((r) => ({
    ...r,
    trang_thai: viPhamTrangThai(r),
    giai_trinh: vpGtByViPham.get(r.id) ?? [],
  }));

  const preview = { ...caseRow, link_hinh_anh: parseHinhAnhUrls(caseRow.link_hinh_anh), lich_hen: chuanHoaLichHen(caseRow.lich_hen) };
  return c.json({ found: true, preview, giaiTrinh, khaoSat, viPham });
});

// GET /api/partner/danh-sach-ton?loai=canh-bao-ceo|nskx-ton-3-ngay - 2 danh sach ca ton rieng cho doi
// tac keo ve (yeu cau 2026-10-02, xem lib/partnerDanhSachTon.ts + PARTNER_API_GUIDE.md muc 11). JSON
// (khong phai Excel nhu /cases) vi danh sach nho (vai chuc-vai tram ca). canh-bao-ceo doc snapshot dong
// bang 08:00 -> goi lai trong ngay ra cung ket qua; nskx tinh song. 30 req/phut/key (Cache API, khong
// ghi D1) - du cho doi tac quet 15-60 phut/lan va bam tay.
const DANH_SACH_TON_KEY_LIMIT_PER_MIN = 30;

partnerApi.get("/danh-sach-ton", async (c) => {
  const apiKey = c.req.header("X-API-Key")!;
  const keyRow = await findActivePartnerKey(c.env.DB, apiKey);
  if (!keyRow) {
    await rejectInvalidKey(c, apiKey);
    return c.json({ error: "INVALID_API_KEY" }, 401);
  }
  const ok = await checkPerKeyRateLimit(
    "partner-danh-sach-ton-key-limit",
    keyRow.id,
    DANH_SACH_TON_KEY_LIMIT_PER_MIN,
    (p) => c.executionCtx.waitUntil(p),
  );
  if (!ok) return c.json({ error: "TOO_MANY_REQUESTS_KEY" }, 429);

  const loai = c.req.query("loai")?.trim() ?? "";
  if (!(loai in DANH_SACH_TON_LOAI)) {
    return c.json({ error: "INVALID_LOAI", message: "loai phai la 1 trong: " + Object.keys(DANH_SACH_TON_LOAI).join(", "), loai_hop_le: DANH_SACH_TON_LOAI }, 400);
  }
  return c.json(await buildDanhSachTon(c.env, loai as DanhSachTonLoai));
});

// GET /api/partner/thieu-linh-kien (2026-10-16) - danh sach "Ca thieu linh kien" DANG TON, dung dinh nghia cua menu
// (routes/missingParts.ts GET "/" - "Danh sach chi tiet"): ca dang ton co giai trinh MOI NHAT thuoc nhom ly do "thieu
// linh kien" (settings_ly_do.thuoc_thieu_linh_kien = 1). Tinh song, JSON, phan trang. Loc: khu_vuc, doi_tac, ma_lk,
// tuoi_tu/tuoi_den, id (ID/serial). Theo quy uoc file nay KHONG an KHU_VUC_AN_KHOI_BAO_CAO (xem chu thich dau file).
// Khong ghi partner_api_log (doi tac quet dinh ky - 1 dong D1/lan goi la thua), gioi han theo key bang Cache API.
const THIEU_LK_KEY_LIMIT_PER_MIN = 30;
const THIEU_LK_MAX_PAGE_SIZE = 1000;
const THIEU_LK_AGE = ageExpr("c.thoi_gian_cskh_tiep_nhan");

partnerApi.get("/thieu-linh-kien", async (c) => {
  const apiKey = c.req.header("X-API-Key")!;
  const keyRow = await findActivePartnerKey(c.env.DB, apiKey);
  if (!keyRow) {
    await rejectInvalidKey(c, apiKey);
    return c.json({ error: "INVALID_API_KEY" }, 401);
  }
  const ok = await checkPerKeyRateLimit("partner-thieu-lk-key-limit", keyRow.id, THIEU_LK_KEY_LIMIT_PER_MIN, (p) => c.executionCtx.waitUntil(p));
  if (!ok) return c.json({ error: "TOO_MANY_REQUESTS_KEY" }, 429);

  const page = Math.max(1, Math.floor(Number(c.req.query("page") ?? 1)) || 1);
  const pageSize = Math.min(THIEU_LK_MAX_PAGE_SIZE, Math.max(1, Math.floor(Number(c.req.query("pageSize") ?? 500)) || 500));
  const id = (c.req.query("id") ?? "").trim();
  const maLk = (c.req.query("ma_lk") ?? "").trim();
  const loc = [
    ageFilterClause("c.thoi_gian_cskh_tiep_nhan", c.req.query("tuoi_tu"), c.req.query("tuoi_den")),
    khuVucAdHocClause("c.khu_vuc", c.req.query("khu_vuc")),
    dimAdHocClause("c.doi_tac", "doi_tac", c.req.query("doi_tac")),
    maLk ? { sql: " AND lg.linh_kien_thieu = ?", binds: [maLk] } : { sql: "", binds: [] },
    id ? { sql: " AND (c.id LIKE ? OR c.seri_san_pham LIKE ?)", binds: [`%${id}%`, `%${id}%`] } : { sql: "", binds: [] },
  ];
  const { results } = await c.env.DB.prepare(
    `SELECT c.id, c.khach_hang, c.seri_san_pham, c.khu_vuc, c.tinh, c.quan_huyen, c.tinh_moi, c.xa_moi,
            c.ky_thuat_vien, c.ktv_trien_khai, c.doi_tac, c.nhom_kh, c.hang, c.nhom_san_pham, c.san_pham_bao_hanh,
            c.nhom_yeu_cau, c.loai_yeu_cau, c.tien_do_hoan_thanh, c.thoi_gian_cskh_tiep_nhan, c.thoi_gian_hen_xu_ly, c.link_crm,
            ${THIEU_LK_AGE} AS tuoi_ton,
            lg.ly_do_cham, lg.linh_kien_thieu AS ma_linh_kien_thieu, lk.ten_linh_kien AS ten_linh_kien_thieu,
            lg.ngay_yeu_cau_co_hang, lg.ngay_du_kien_hoan_thanh,
            COUNT(*) OVER() AS total_count
     FROM case_hieu_luc c
     ${thieuLinhKienJoin(CASE_FILTER_TON)}
     LEFT JOIN linh_kien lk ON lk.ma_linh_kien = lg.linh_kien_thieu
     WHERE c.thoi_gian_hoan_thanh IS NULL AND c.archived_at IS NULL${loc.map((l) => l.sql).join("")}
     ORDER BY (CASE WHEN c.nhom_kh LIKE '%VIP%' THEN 0 ELSE 1 END), tuoi_ton DESC, c.id DESC
     LIMIT ? OFFSET ?`,
  )
    .bind(...loc.flatMap((l) => l.binds), pageSize, (page - 1) * pageSize)
    .all<Record<string, unknown> & { total_count: number }>();
  const total = results.length ? Number(results[0].total_count) : 0;
  return c.json({
    generated_at: nowVN(),
    page,
    pageSize,
    total,
    rows: results.map(({ total_count: _t, ...r }) => r),
  });
});

// GET /api/partner/google-sheet-ca (2026-10-29, PARTNER_API_GUIDE.md muc 15) - nguon cho Google Sheet (Apps Script
// scripts/google-sheet-ca.gs) tu KEO du lieu ve 1 lan/ngay + nut bam tay, Sheet cap nhat theo ID. Tap ca = DANG TON
// + DA HOAN THANH tu (hom nay VN - so_ngay) tro di (mac dinh 3), loc khu_vuc (danh sach cach dau phay, Sheet tu cau
// hinh). Tra "columns" (dung 28 tieu de/thu tu file mau "mẫu google sheet lấy dữ liệu.xlsx" = tieu de file xuat CRM)
// + "rows" dang mang de Sheet ghi thang. 2 nhanh UNION ALL de moi nhanh di dung partial index cua no (idx_case_ton /
// idx_case_hoan_thanh_not_null) thay vi OR quet ca bang. Khong ghi partner_api_log; 30 req/phut/key.
const GOOGLE_SHEET_KEY_LIMIT_PER_MIN = 30;
const GOOGLE_SHEET_MAX_PAGE_SIZE = 5000;
const GOOGLE_SHEET_COT: [tieuDe: string, cot: string | null][] = [
  ["ID", "id"],
  ["Khách hàng", "khach_hang"],
  ["Link CRM", "link_crm"],
  ["Seri sản phẩm", "seri_san_pham"],
  ["Cách thức xử lý", "cach_thuc_xu_ly"],
  ["Tỉnh", "tinh"],
  ["Quận/ huyện", "quan_huyen"],
  ["Thời gian CSKH tiếp nhận", "thoi_gian_cskh_tiep_nhan"],
  ["Mô tả tình trạng lỗi của sản phẩm", "mo_ta_loi"],
  ["Thời gian hẹn xử lý", "thoi_gian_hen_xu_ly"],
  ["Nhóm yêu cầu", "nhom_yeu_cau"],
  ["Loại yêu cầu", "loai_yeu_cau"],
  ["Độ ưu tiên", "muc_do"],
  ["Sản phẩm bảo hành", "san_pham_bao_hanh"],
  ["Hình thức bảo hành", "hinh_thuc_bao_hanh"],
  ["Kỹ thuật viên", "ky_thuat_vien"],
  ["Tiến độ hoàn thành", "tien_do_hoan_thanh"],
  ["Thời gian hoàn thành", "thoi_gian_hoan_thanh"],
  ["Lưu ý thông tin lỗi linh kiện", "luu_y_loi_linh_kien"],
  ["Lý do hủy", "ly_do_huy"],
  ["Nội dung xử lý chi tiết", "noi_dung_xu_ly"],
  ["XLSC Lý do quá hạn", "ly_do_qua_han"],
  ["XLSC Doanh thu sản phẩm", "dt_san_pham"],
  ["XLSC Doanh thu linh kiện", "dt_linh_kien"],
  ["XLSC Doanh thu dịch vụ", "dt_dich_vu"],
  ["TBP", "khu_vuc"],
  ["Bỏ trống", null],
  ["ĐÚNG SLA", "dung_han"],
];
// Cot "Kỹ thuật viên" (chu he thong 2026-11-05): uu tien KTV phu trach (ktv_trien_khai - Odoo, tram nhieu nguoi), trong
// thi lay Tram phu trach (ky_thuat_vien) - giu ten cot ky_thuat_vien de mapping ben duoi khong doi.
const GOOGLE_SHEET_BIEU_THUC: Record<string, string> = {
  // v1.736: "<KTV cap 2> [ma tram]" khi KTV trien khai khac tram (lib/ktvHienThi.ts).
  ky_thuat_vien: `${ktvHienThiSql("c.")} AS ky_thuat_vien`,
};
const GOOGLE_SHEET_SELECT = GOOGLE_SHEET_COT.filter(([, cot]) => cot)
  .map(([, cot]) => GOOGLE_SHEET_BIEU_THUC[cot!] ?? `c.${cot}`)
  .join(", ");

partnerApi.get("/google-sheet-ca", async (c) => {
  const apiKey = c.req.header("X-API-Key")!;
  const keyRow = await findActivePartnerKey(c.env.DB, apiKey);
  if (!keyRow) {
    await rejectInvalidKey(c, apiKey);
    return c.json({ error: "INVALID_API_KEY" }, 401);
  }
  const ok = await checkPerKeyRateLimit("partner-google-sheet-key-limit", keyRow.id, GOOGLE_SHEET_KEY_LIMIT_PER_MIN, (p) => c.executionCtx.waitUntil(p));
  if (!ok) return c.json({ error: "TOO_MANY_REQUESTS_KEY" }, 429);

  const page = Math.max(1, Math.floor(Number(c.req.query("page") ?? 1)) || 1);
  const pageSize = Math.min(GOOGLE_SHEET_MAX_PAGE_SIZE, Math.max(1, Math.floor(Number(c.req.query("pageSize") ?? 2000)) || 2000));
  const soNgay = Math.min(31, Math.max(0, Math.floor(Number(c.req.query("so_ngay") ?? 3)) || 0));
  const tuNgay = addDays(parseDateOnly(todayVN())!, -soNgay);
  const kv = khuVucAdHocClause("c.khu_vuc", c.req.query("khu_vuc"));
  const { results } = await c.env.DB.prepare(
    `SELECT *, COUNT(*) OVER() AS total_count FROM (
       SELECT ${GOOGLE_SHEET_SELECT} FROM case_hieu_luc c
       WHERE c.thoi_gian_hoan_thanh IS NULL AND c.archived_at IS NULL${kv.sql}
       UNION ALL
       SELECT ${GOOGLE_SHEET_SELECT} FROM case_hieu_luc c
       WHERE c.thoi_gian_hoan_thanh IS NOT NULL AND c.thoi_gian_hoan_thanh >= ? AND c.archived_at IS NULL${kv.sql}
     ) ORDER BY id LIMIT ? OFFSET ?`,
  )
    .bind(...kv.binds, tuNgay, ...kv.binds, pageSize, (page - 1) * pageSize)
    .all<Record<string, unknown> & { total_count: number }>();
  const total = results.length ? Number(results[0].total_count) : 0;
  return c.json({
    generated_at: nowVN(),
    tu_ngay_hoan_thanh: tuNgay,
    page,
    pageSize,
    total,
    columns: GOOGLE_SHEET_COT.map(([tieuDe]) => tieuDe),
    rows: results.map((r) => GOOGLE_SHEET_COT.map(([, cot]) => (cot ? r[cot] ?? "" : ""))),
  });
});

// GET /api/partner/thong-ke-ktv?thang=YYYY-MM[&ma_ktv=] (2026-10-26, PARTNER_API_GUIDE.md muc 14) - so lieu cong viec
// theo KTV cho he "Giai trinh vi pham" (vipham) hien tab "Bao cao nhanh". Chi tra SO DEM (khong co du lieu khach hang).
// Tinh 1 lan cho ca thang roi cache (lib/thongKeKtv.ts, domain "cases"), "ma_ktv" chi loc tren ket qua da cache. Khong
// ghi partner_api_log; 30 req/phut/key bang Cache API (vipham tu cache 1h phia no, thuc te vai chuc lan/ngay).
const THONG_KE_KTV_KEY_LIMIT_PER_MIN = 30;
const THANG_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

partnerApi.get("/thong-ke-ktv", async (c) => {
  const apiKey = c.req.header("X-API-Key")!;
  const keyRow = await findActivePartnerKey(c.env.DB, apiKey);
  if (!keyRow) {
    await rejectInvalidKey(c, apiKey);
    return c.json({ error: "INVALID_API_KEY" }, 401);
  }
  const ok = await checkPerKeyRateLimit("partner-thong-ke-ktv-key-limit", keyRow.id, THONG_KE_KTV_KEY_LIMIT_PER_MIN, (p) => c.executionCtx.waitUntil(p));
  if (!ok) return c.json({ error: "TOO_MANY_REQUESTS_KEY" }, 429);

  const thang = (c.req.query("thang") ?? "").trim();
  if (!THANG_RE.test(thang)) return c.json({ error: "INVALID_THANG", message: "thang phai co dang YYYY-MM" }, 400);
  const maKtv = (c.req.query("ma_ktv") ?? "").trim();

  const data = await getThongKeKtv(c.env.DB, thang);
  return c.json(maKtv ? { ...data, rows: data.rows.filter((r) => r.ma_ktv === maKtv) } : data);
});

// Dung chung cho ca 2 route sync ben duoi - gioi han so dong 1 lan goi (khop dung
// CHUNK_SIZE/batch cua sync client ben "Dat mua linh kien", tranh 1 request qua lon).
const SYNC_MAX_ROWS = 200;

// Gioi han rieng theo key cho 3 route /sync/* ben duoi - truoc day cac route nay chi dua vao lop
// IP-limit chung (60/phut/IP) da bi bo (xem comment o middleware "*" o tren) de gioi han, nen can bu
// bang gioi han THEO KEY o day, neu khong 1 key bi lo se ghi D1 khong gioi han. Tan suat that su chi
// la cron 1h/lan + bam tay "Dong bo ngay" (xem comment tung route), 20/phut du rong rai cho ca
// truong hop thu cong bam lap lai nhieu lan.
const SYNC_KEY_LIMIT_PER_MIN = 20;

async function requirePartnerKey(c: Context<{ Bindings: Env }>) {
  const apiKey = c.req.header("X-API-Key")!;
  const keyRow = await findActivePartnerKey(c.env.DB, apiKey);
  if (!keyRow) {
    await rejectInvalidKey(c, apiKey);
    return null;
  }
  const okSync = await checkPerKeyRateLimit(
    "partner-sync-key-limit",
    keyRow.id,
    SYNC_KEY_LIMIT_PER_MIN,
    (p) => c.executionCtx.waitUntil(p),
  );
  if (!okSync) return "RATE_LIMITED" as const;
  return keyRow;
}

// POST /api/partner/sync/ktv - { rows: KtvImportRow[] } - dong bo danh ba KTV tu he "Dat mua linh
// kien" (nguon su that cho danh ba nay tu sau khi tach he - xem CLAUDE.md he do). Dung LAI dung ham
// processKtvImportRows() cua routes/settings.ts (Admin dung khi tu import Excel tay) - upsert theo
// ma_ktv + tu cap tai khoan placeholder cho dong co email_dang_nhap, khong nhan doi logic.
// POST /api/partner/khieu-nai - { rows: KhieuNaiVao[] } (2026-12-05) - App Khieu nai (Worker "tiepnhan") tu day sau moi thay doi cua khieu nai
// (tao / sua / tiep nhan / dong / chot / huy...), dung khoa doi tac san co cua app do. Upsert khieu_nai_ca (lib/khieuNaiCa.ts) - ban cu hon
// ban dang luu bi bo qua. Gioi han rieng 120 lan/phut/khoa (CSKH thao tac lien tuc, khong dung chung xo 20/phut cua /sync/*).
const KHIEU_NAI_KEY_LIMIT_PER_MIN = 120;
partnerApi.post("/khieu-nai", async (c) => {
  const apiKey = c.req.header("X-API-Key")!;
  const keyRow = await findActivePartnerKey(c.env.DB, apiKey);
  if (!keyRow) {
    await rejectInvalidKey(c, apiKey);
    return c.json({ error: "INVALID_API_KEY" }, 401);
  }
  const ok = await checkPerKeyRateLimit("partner-khieu-nai-key-limit", keyRow.id, KHIEU_NAI_KEY_LIMIT_PER_MIN, (p) => c.executionCtx.waitUntil(p));
  if (!ok) return c.json({ error: "TOO_MANY_REQUESTS_KEY" }, 429);
  const body = await c.req.json<{ rows?: KhieuNaiVao[] }>().catch(() => null);
  if (!body || !Array.isArray(body.rows)) return c.json({ error: "INVALID_BODY" }, 400);
  if (body.rows.length > KHIEU_NAI_TOI_DA_MOI_LAN) return c.json({ error: "TOO_MANY_ROWS", max: KHIEU_NAI_TOI_DA_MOI_LAN }, 400);
  const daGhi = await ghiKhieuNai(c.env.DB, body.rows, `day:${keyRow.ten_doi_tac}`);
  return c.json({ ok: true, da_ghi: daGhi });
});

partnerApi.post("/sync/ktv", async (c) => {
  const keyRow = await requirePartnerKey(c);
  if (keyRow === "RATE_LIMITED") return c.json({ error: "TOO_MANY_REQUESTS_KEY" }, 429);
  if (!keyRow) return c.json({ error: "INVALID_API_KEY" }, 401);

  const body = await c.req.json<{ rows: KtvImportRow[] }>();
  if (!Array.isArray(body.rows)) return c.json({ error: "INVALID_BODY" }, 400);
  if (body.rows.length > SYNC_MAX_ROWS) return c.json({ error: "TOO_MANY_ROWS" }, 400);

  // "sync:<ten doi tac>" thay vi email that - de Admin xem cot nguoi_cap_nhat biet ngay dong nao
  // do he ngoai tu dong ghi, khac voi 1 Admin that tung sua tay.
  const summary = await processKtvImportRows(c.env.DB, body.rows, `sync:${keyRow.ten_doi_tac}`, true);
  c.executionCtx.waitUntil(bumpVersions(c.env.DB, ["settings"]));
  return c.json({ upserted: summary.thanhCong, errors: summary.errors });
});

// POST /api/partner/sync/po-dat-hang - { nguon, che_do: "delta"|"full", rows: PoDatHangRow[] } - app "EO Mua
// hang" (Worker muahang) day thong tin PO (moi dong linh kien tren EO) sang sau moi thay doi (chi dong co
// hash khac lan truoc; "full" = Admin ben do bam dong bo lai toan bo). Upsert theo id_dat_lk vao
// po_dat_hang_eo, BO QUA ghi khi row_hash khong doi (tiet kiem rows_written). Dung song song voi Google
// Sheet "po-dat-hang" (frontend lib/purchaseWarrantySync.ts gop 2 nguon). Khong logPartnerApiCall (goi
// thuong xuyen, giong /sync/sua-chua-trang-thai). Moi request toi da 2000 dong; ben gui chia lo 1000.
const PO_SYNC_MAX_ROWS = 2000;
partnerApi.post("/sync/po-dat-hang", async (c) => {
  const keyRow = await requirePartnerKey(c);
  if (keyRow === "RATE_LIMITED") return c.json({ error: "TOO_MANY_REQUESTS_KEY" }, 429);
  if (!keyRow) return c.json({ error: "INVALID_API_KEY" }, 401);

  const body = await c.req.json<{ nguon?: string; rows?: Record<string, unknown>[] }>().catch(() => null);
  if (!body || !Array.isArray(body.rows)) return c.json({ error: "INVALID_BODY" }, 400);
  if (body.rows.length > PO_SYNC_MAX_ROWS) return c.json({ error: "TOO_MANY_ROWS", max: PO_SYNC_MAX_ROWS }, 400);
  const str = (v: unknown) => (v == null || v === "" ? null : String(v));
  const bad = body.rows.findIndex((r) => !r || typeof r.id_dat_lk !== "string" || !r.id_dat_lk);
  if (bad >= 0) return c.json({ error: "MISSING_ID_DAT_LK", index: bad }, 400);

  const nguon = str(body.nguon) ?? keyRow.ten_doi_tac;
  const tuples: unknown[][] = [];
  for (const r of body.rows) {
    const payload = JSON.stringify(r);
    const hash = await hashApiKey(payload); // sha256 hex - dung lai ham bam san co
    tuples.push([
      r.id_dat_lk, r.eo_item_id ?? null, r.eo_id ?? null, str(r.ma_phe_duyet), str(r.ma_lk), str(r.ma_lk_goc),
      str(r.id_crm), str(r.trang_thai), str(r.ngay_cap_nhat), payload, hash,
    ]);
  }
  // json_each(?) 1 tham so / lo 200 dong (gioi han 100 bien/statement + ~2MB/chuoi cua D1)
  const stmts = [];
  for (let i = 0; i < tuples.length; i += 200) {
    stmts.push(c.env.DB.prepare(
      `INSERT INTO po_dat_hang_eo (id_dat_lk, eo_item_id, eo_id, ma_phe_duyet, ma_lk, ma_lk_goc, id_crm, trang_thai,
         ngay_cap_nhat_nguon, payload, row_hash, nguon, synced_at, phien_ban)
       SELECT json_extract(value,'$[0]'), json_extract(value,'$[1]'), json_extract(value,'$[2]'), json_extract(value,'$[3]'),
              json_extract(value,'$[4]'), json_extract(value,'$[5]'), json_extract(value,'$[6]'), json_extract(value,'$[7]'),
              json_extract(value,'$[8]'), json_extract(value,'$[9]'), json_extract(value,'$[10]'), ?, ?,
              (SELECT version + 1 FROM data_versions WHERE domain = 'po_dat_hang')
       FROM json_each(?) WHERE 1
       ON CONFLICT(id_dat_lk) DO UPDATE SET
         eo_item_id = excluded.eo_item_id, eo_id = excluded.eo_id, ma_phe_duyet = excluded.ma_phe_duyet,
         ma_lk = excluded.ma_lk, ma_lk_goc = excluded.ma_lk_goc, id_crm = excluded.id_crm, trang_thai = excluded.trang_thai,
         ngay_cap_nhat_nguon = excluded.ngay_cap_nhat_nguon, payload = excluded.payload, row_hash = excluded.row_hash,
         nguon = excluded.nguon, synced_at = excluded.synced_at, phien_ban = excluded.phien_ban
       WHERE po_dat_hang_eo.row_hash <> excluded.row_hash`,
    ).bind(nguon, nowVN(), JSON.stringify(tuples.slice(i, i + 200))));
  }
  if (!stmts.length) return c.json({ received: 0, changed: 0 });
  // Ma LK cu cua cac dong nhan duoc (truoc khi ghi de) - de tinh lai ca ma bi doi di (po_hang_ve_mien, lib/poHangVeMien.ts).
  const { results: maCu } = await c.env.DB.prepare(
    "SELECT ma_lk, ma_lk_goc FROM po_dat_hang_eo WHERE id_dat_lk IN (SELECT value FROM json_each(?))",
  ).bind(JSON.stringify(body.rows.map((r) => r.id_dat_lk))).all<{ ma_lk: string | null; ma_lk_goc: string | null }>();
  // 2026-11-14 (GET /api/po-dat-hang chi gui dong thay doi): dong doi ghi phien_ban = version + 1, roi tang version TRONG CUNG
  // batch (1 giao dich) chi khi co dong mang phien_ban do -> client da co version N luon nhan du dong phien_ban > N, khong lot.
  const res = await c.env.DB.batch([
    c.env.DB.prepare("INSERT OR IGNORE INTO data_versions (domain, version, updated_at) VALUES ('po_dat_hang', 0, datetime('now'))"),
    ...stmts,
    c.env.DB.prepare(
      `UPDATE data_versions SET version = version + 1, updated_at = datetime('now') WHERE domain = 'po_dat_hang'
         AND EXISTS (SELECT 1 FROM po_dat_hang_eo WHERE phien_ban = data_versions.version + 1)`,
    ),
  ]);
  const changed = res.slice(1, -1).reduce((s, r) => s + (r.meta?.changes ?? 0), 0);
  if (changed > 0) {
    const maLks = new Set<string>();
    for (const r of maCu) for (const m of [r.ma_lk, r.ma_lk_goc]) if (m) maLks.add(m);
    for (const r of body.rows) for (const m of [str(r.ma_lk), str(r.ma_lk_goc)]) if (m) maLks.add(m);
    c.executionCtx.waitUntil(
      capNhatPoHangVe(c.env.DB, [...maLks]).catch((err) => console.error("[po-hang-ve-mien] loi:", err instanceof Error ? err.message : String(err))),
    );
  }
  return c.json({ received: body.rows.length, changed });
});

interface LinhKienSyncRow {
  ma_linh_kien?: string;
  ten_linh_kien?: string;
  gia_ban?: number | null;
  gia_tham_chieu?: number | null;
  don_vi?: string | null;
  ghi_chu?: string | null;
  anh_demo?: string | null;
  bat_tat?: boolean;
  dac_thu?: boolean;
  chi_sua_chua?: boolean;
}

// POST /api/partner/sync/linh-kien - { rows: LinhKienSyncRow[] } - dong bo danh muc linh kien tu he
// "Dat mua linh kien", cung ly do/nguon goc voi "/sync/ktv" o tren. KHAC voi processKtvImportRows
// (giu COALESCE cho vai truong de tuong thich Admin tu nhap thieu cot) - o day GHI DE THANG toan bo
// truong duoc gui, vi he goi sang la nguon su that DUY NHAT cho danh muc nay (da xac nhan voi nguoi
// dung), khong con ai sua tay truc tiep o Settings DVBH nua.
partnerApi.post("/sync/linh-kien", async (c) => {
  const keyRow = await requirePartnerKey(c);
  if (keyRow === "RATE_LIMITED") return c.json({ error: "TOO_MANY_REQUESTS_KEY" }, 429);
  if (!keyRow) return c.json({ error: "INVALID_API_KEY" }, 401);

  const body = await c.req.json<{ rows: LinhKienSyncRow[] }>();
  if (!Array.isArray(body.rows)) return c.json({ error: "INVALID_BODY" }, 400);
  if (body.rows.length > SYNC_MAX_ROWS) return c.json({ error: "TOO_MANY_ROWS" }, 400);

  const nguoiCapNhat = `sync:${keyRow.ten_doi_tac}`;
  const now = nowVN();
  const errors: string[] = [];
  const statements = [];
  for (const [i, row] of body.rows.entries()) {
    const ma = row.ma_linh_kien?.trim();
    const ten = row.ten_linh_kien?.trim();
    if (!ma || !ten) {
      errors.push(`Dòng ${i + 1}: thiếu ma_linh_kien/ten_linh_kien`);
      continue;
    }
    statements.push(
      c.env.DB.prepare(
        `INSERT INTO linh_kien (ma_linh_kien, ten_linh_kien, gia_ban, gia_tham_chieu, don_vi, ghi_chu, anh_demo, bat_tat, dac_thu, chi_sua_chua, nguoi_cap_nhat, ngay_cap_nhat)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(ma_linh_kien) DO UPDATE SET
           ten_linh_kien = excluded.ten_linh_kien, gia_ban = excluded.gia_ban,
           gia_tham_chieu = excluded.gia_tham_chieu, don_vi = excluded.don_vi,
           ghi_chu = excluded.ghi_chu, anh_demo = excluded.anh_demo, bat_tat = excluded.bat_tat,
           dac_thu = excluded.dac_thu, chi_sua_chua = excluded.chi_sua_chua,
           nguoi_cap_nhat = excluded.nguoi_cap_nhat, ngay_cap_nhat = excluded.ngay_cap_nhat`,
      ).bind(
        ma,
        ten,
        row.gia_ban ?? null,
        row.gia_tham_chieu ?? null,
        row.don_vi?.trim() || null,
        row.ghi_chu?.trim() || null,
        row.anh_demo?.trim() || null,
        row.bat_tat ? 1 : 0,
        row.dac_thu ? 1 : 0,
        row.chi_sua_chua ? 1 : 0,
        nguoiCapNhat,
        now,
      ),
    );
  }
  if (statements.length > 0) {
    await c.env.DB.batch(statements);
    const { results } = await c.env.DB.prepare("SELECT * FROM linh_kien ORDER BY ma_linh_kien").all();
    await computeAndStoreHash(c.env.DB, "linh_kien", results);
    c.executionCtx.waitUntil(bumpVersions(c.env.DB, ["settings"]));
  }
  return c.json({ upserted: statements.length, errors });
});

interface GiaiTrinhViPhamSyncRow {
  vi_pham_id: string;
  nguoi_giai_trinh?: string | null;
  ngay_giai_trinh: string;
  noi_dung_giai_trinh?: string | null;
  ghi_chu?: string | null;
  anh_urls?: string[];
}

// POST /api/partner/sync/giai-trinh-vi-pham - nhan giai trinh vi pham tu he "vipham.dichvu3t.workers.dev"
// (KTV tu giai trinh ben do, xem migration 0108_vi_pham_giai_trinh.sql + lib/viPhamBenNgoai.ts).
// Anh la URL (he ngoai tu luu tru anh cua ho) - DVBH chi luu chuoi URL, khong tai/luu anh thuc.
partnerApi.post("/sync/giai-trinh-vi-pham", async (c) => {
  const keyRow = await requirePartnerKey(c);
  if (keyRow === "RATE_LIMITED") return c.json({ error: "TOO_MANY_REQUESTS_KEY" }, 429);
  if (!keyRow) return c.json({ error: "INVALID_API_KEY" }, 401);

  const body = await c.req.json<{ rows: GiaiTrinhViPhamSyncRow[] }>();
  if (!Array.isArray(body.rows)) return c.json({ error: "INVALID_BODY" }, 400);
  if (body.rows.length > SYNC_MAX_ROWS) return c.json({ error: "TOO_MANY_ROWS" }, 400);

  const results: { vi_pham_id: string; ok: boolean; error?: string }[] = [];
  for (const row of body.rows) {
    if (!row.vi_pham_id || !row.ngay_giai_trinh) {
      results.push({ vi_pham_id: row.vi_pham_id ?? "", ok: false, error: "INVALID_ROW" });
      continue;
    }
    const vp = await c.env.DB.prepare("SELECT id, case_id FROM vi_pham WHERE id = ?")
      .bind(row.vi_pham_id)
      .first<{ id: string; case_id: string }>();
    if (!vp) {
      results.push({ vi_pham_id: row.vi_pham_id, ok: false, error: "VI_PHAM_NOT_FOUND" });
      continue;
    }
    const anhUrls = (row.anh_urls ?? []).slice(0, 5);
    await c.env.DB.prepare(
      `INSERT INTO vi_pham_giai_trinh (id, vi_pham_id, case_id, nguon, nguoi_giai_trinh, ngay_giai_trinh, noi_dung_giai_trinh, ghi_chu, anh_urls, nguoi_nhap)
       VALUES (?, ?, ?, 'ktv_qua_api', ?, ?, ?, ?, ?, NULL)`,
    )
      .bind(
        crypto.randomUUID(),
        row.vi_pham_id,
        vp.case_id,
        row.nguoi_giai_trinh ?? null,
        row.ngay_giai_trinh,
        row.noi_dung_giai_trinh ?? null,
        row.ghi_chu ?? null,
        JSON.stringify(anhUrls),
      )
      .run();
    results.push({ vi_pham_id: row.vi_pham_id, ok: true });
  }
  // Domain rieng "vi_pham_giai_trinh" (2026-09-15), KHONG phai "vi_pham" - xem giai thich day du o
  // lib/dataVersions.ts. Chi bump khi THUC SU co dong ghi thanh cong - he vipham co the goi dinh ky
  // (cron) voi rows rong/toan loi, bump vo dieu kien truoc day xoa cache /funnel, /leaderboard,
  // /counts, /by-khu-vuc mien phi khong can thiet.
  if (results.some((r) => r.ok)) {
    c.executionCtx.waitUntil(bumpVersions(c.env.DB, ["vi_pham_giai_trinh"]));
  }
  return c.json({ results });
});

// ===== He "Sua chua bao hanh" (suachua) <-> don bao hanh Odoo (yeu cau 04/10/2026) =====
// Chieu Odoo -> suachua: suachua TU XIN dinh ky (cron 15 phut) theo con tro tang dan (ngay_dong_bo,
// odoo_id) - chon pull thay vi dvbh day vi: chi phi doc/ghi 2 huong xap xi (vai tram dong/ngay), pull
// tu phuc hoi khi suachua loi/deploy, va khong them rui ro vao luong external-import. KHONG goi
// logPartnerApiCall (ghi D1 moi lan) - 96 lan/ngay phan lon rong. Gioi han theo key qua Cache API.
const DON_BH_ODOO_KEY_LIMIT_PER_MIN = 30;
const DON_BH_ODOO_MAX_LIMIT = 500;
const DON_BH_ODOO_COLUMNS =
  "d.odoo_id, d.ma_don, d.case_id, d.ma_linh_kien, d.ten_linh_kien, d.so_luong, d.trang_thai, d.tinh_trang_loi, d.ghi_chu, d.ngay_tao, d.ngay_hoan_thanh, d.ngay_cap_nhat_odoo, d.con_hieu_luc, d.ngay_dong_bo, d.ma_import_odoo, c.ky_thuat_vien, c.ktv_trien_khai";

// GET /api/partner/don-bao-hanh-odoo?since=<ngay_dong_bo>&after_id=<odoo_id>&limit=500
//   hoac ?ids=1,2,3 (lay lai dong cu the, vd don ve truoc case -> chua biet KTV, toi da 200 id).
// ky_thuat_vien lay tu case_dvbh (LEFT JOIN, NULL neu case chua ve).
partnerApi.get("/don-bao-hanh-odoo", async (c) => {
  const apiKey = c.req.header("X-API-Key")!;
  const keyRow = await findActivePartnerKey(c.env.DB, apiKey);
  if (!keyRow) {
    await rejectInvalidKey(c, apiKey);
    return c.json({ error: "INVALID_API_KEY" }, 401);
  }
  const ok = await checkPerKeyRateLimit("partner-don-bh-odoo-key-limit", keyRow.id, DON_BH_ODOO_KEY_LIMIT_PER_MIN, (p) => c.executionCtx.waitUntil(p));
  if (!ok) return c.json({ error: "TOO_MANY_REQUESTS_KEY" }, 429);

  const idsParam = c.req.query("ids")?.trim();
  if (idsParam) {
    const ids = idsParam.split(",").map((x) => Number(x.trim())).filter((x) => Number.isInteger(x) && x > 0).slice(0, 200);
    if (ids.length === 0) return c.json({ rows: [] });
    // Toi da 200 id ma D1 chi cho 100 bind/cau -> chia lo (truoc 2026-10-09: >100 id la loi 500).
    const results = await allInChunks(
      c.env.DB,
      ids,
      (ph) => `SELECT ${DON_BH_ODOO_COLUMNS} FROM don_bao_hanh_odoo d LEFT JOIN case_dvbh c ON c.id = d.case_id WHERE d.odoo_id IN (${ph})`,
    );
    return c.json({ rows: results });
  }

  const since = c.req.query("since")?.trim() || "";
  const afterId = Number(c.req.query("after_id") || 0) || 0;
  const limit = Math.min(Math.max(Number(c.req.query("limit") || DON_BH_ODOO_MAX_LIMIT) || DON_BH_ODOO_MAX_LIMIT, 1), DON_BH_ODOO_MAX_LIMIT);
  const { results } = await c.env.DB.prepare(
    `SELECT ${DON_BH_ODOO_COLUMNS} FROM don_bao_hanh_odoo d LEFT JOIN case_dvbh c ON c.id = d.case_id
     WHERE d.ngay_dong_bo > ? OR (d.ngay_dong_bo = ? AND d.odoo_id > ?)
     ORDER BY d.ngay_dong_bo, d.odoo_id LIMIT ?`,
  )
    .bind(since, since, afterId, limit)
    .all<{ odoo_id: number; ngay_dong_bo: string }>();
  const last = results[results.length - 1];
  return c.json({ rows: results, has_more: results.length === limit, next: last ? { since: last.ngay_dong_bo, after_id: last.odoo_id } : null });
});

interface SuaChuaTrangThaiRow {
  odoo_id: number;
  trang_thai: string | null;
  ma_phieu?: string | null;
  chi_tiet?: string | null;
  thoi_diem: string;
}

// POST /api/partner/sync/sua-chua-trang-thai - { rows: SuaChuaTrangThaiRow[] } - suachua gom day theo lo
// (toi da 1 request/15 phut). Ghi vao cot rieng sc_*, bo qua ban tin cu den muon (sc_cap_nhat >= thoi_diem).
// trang_thai = null nghia la don da bi go khoi thung ben suachua -> xoa trang thai gui sua.
partnerApi.post("/sync/sua-chua-trang-thai", async (c) => {
  const keyRow = await requirePartnerKey(c);
  if (keyRow === "RATE_LIMITED") return c.json({ error: "TOO_MANY_REQUESTS_KEY" }, 429);
  if (!keyRow) return c.json({ error: "INVALID_API_KEY" }, 401);

  const body = await c.req
    .json<{ rows: SuaChuaTrangThaiRow[]; ca?: TomTatGuiBhCa[] }>()
    .catch(() => ({ rows: null as unknown as SuaChuaTrangThaiRow[], ca: undefined }));
  if (!Array.isArray(body.rows)) return c.json({ error: "INVALID_BODY" }, 400);
  if (body.rows.length > SYNC_MAX_ROWS) return c.json({ error: "TOO_MANY_ROWS" }, 400);
  if (body.ca !== undefined && (!Array.isArray(body.ca) || body.ca.length > SYNC_MAX_ROWS)) return c.json({ error: "INVALID_CA" }, 400);

  const now = nowVN();
  const stmts: D1PreparedStatement[] = [];
  let loi = 0;
  for (const r of body.rows) {
    const id = Number(r?.odoo_id);
    if (!Number.isInteger(id) || id <= 0 || !r.thoi_diem) {
      loi++;
      continue;
    }
    stmts.push(
      c.env.DB.prepare(
        `UPDATE don_bao_hanh_odoo SET sc_trang_thai = ?, sc_ma_phieu = ?, sc_chi_tiet = ?, sc_cap_nhat = ?, sc_ngay_nhan = ?
         WHERE odoo_id = ? AND (sc_cap_nhat IS NULL OR sc_cap_nhat <= ?)`,
      ).bind(r.trang_thai ?? null, r.ma_phieu ?? null, r.chi_tiet ?? null, r.thoi_diem, now, id, r.thoi_diem),
    );
  }
  let capNhat = 0;
  if (stmts.length > 0) {
    const res = await c.env.DB.batch(stmts);
    capNhat = res.reduce((s, x) => s + (x.meta?.changes ?? 0), 0);
  }
  if (capNhat > 0) c.executionCtx.waitUntil(bumpVersions(c.env.DB, ["don_bao_hanh_odoo"]));
  // 2026-11-18: tom tat gui BH theo ca (lib/guiBhCa.ts) di kem cung lan day - khong mo endpoint/luong keo moi.
  const ca = body.ca?.length ? await ghiTomTatGuiBhCa(c.env.DB, body.ca, now) : undefined;
  return c.json({ cap_nhat: capNhat, bo_qua: stmts.length - capNhat, loi, ca });
});

// POST /api/partner/sync/don-hoa-don (2026-11-14, migration 0170) - linh-kien-app DAY cac dong don co yeu cau XUAT HOA DON ngay khi
// Ke toan chot phieu xuat kho (best-effort ben do). Body {rows: DonHoaDonVao[]} - xem lib/hoaDonLk.ts. Upsert theo (don, ca khop),
// chi ghi dong doi. Khong logPartnerApiCall (moi lan chot 1 phieu goi 1 lan).
partnerApi.post("/sync/don-hoa-don", async (c) => {
  const keyRow = await requirePartnerKey(c);
  if (keyRow === "RATE_LIMITED") return c.json({ error: "TOO_MANY_REQUESTS_KEY" }, 429);
  if (!keyRow) return c.json({ error: "INVALID_API_KEY" }, 401);
  const body = await c.req.json<{ rows?: DonHoaDonVao[] }>().catch(() => null);
  if (!body || !Array.isArray(body.rows)) return c.json({ error: "INVALID_BODY" }, 400);
  if (body.rows.length > DON_HOA_DON_TOI_DA) return c.json({ error: "TOO_MANY_ROWS", max: DON_HOA_DON_TOI_DA }, 400);
  const kq = await ghiDonHoaDon(c.env.DB, body.rows, "push");
  return c.json({ ok: true, ...kq });
});

export default partnerApi;
