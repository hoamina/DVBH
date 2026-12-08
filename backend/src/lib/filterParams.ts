import type { Context } from "hono";
import type { Env } from "../types";
import { scopeByKhuVuc, khuVucWhereClause } from "../middleware/scopeByKhuVuc";
import { nhomCaExpr } from "./phanLoaiCa";
import { ktvHienThiSql } from "./ktvHienThi";

export const QLDVBH_FILTER_VALUE = "__QLDVBH__";
export const CURRENT_MONTH_VALUE = "CURRENT";

/**
 * CHOT 2026-08-01 (chu he thong xac nhan): 2 khu_vuc nay bi AN KHOI MOI he thong bao cao/thong ke
 * (Tong quat, Doanh thu, Quan ly ton, Ca lap, Danh gia nap gas, Khao sat, Tranh chap, Ca thieu linh
 * kien - ke ca dropdown loc khu_vuc dung chung) - CHI con hien trong "Danh sach tong" (route
 * /cases/tong-hop, KHONG ap dung khuVucReportExclusionClause() o do). Khong phai xoa du lieu, chi an
 * khoi thong ke/bao cao - "(teamkdbl.krf) Kinh doanh ban le KRF" va "Quan ly DMX CSKH" la 2 don vi
 * kinh doanh KHAC, khong thuoc luong "giai trinh ton" DVBH ma Quan ly ton/cac bao cao con lai theo
 * doi. KHONG dung o: route /cases/tong-hop, cac route chi tiet/sua 1 case theo id, va cac duong ghi
 * (import) - xem chi tiet tung diem ap dung o filterParams.ts va cac file dung ham nay.
 */
// CHOT 2026-08-13: them "Bản nháp đẩy lên drive truy vấn NSKX" - gia tri khu_vuc rac (khong phai don
// vi kinh doanh that, chi la nhan/ghi chu lot vao du lieu CRM) chu he thong yeu cau an khoi danh sach
// loc khu vuc - ap dung CHUNG co che voi 2 gia tri cu (an khoi bao cao, KHONG xoa du lieu, van hien o
// "Danh sach tong").
// v1.760 (chu he thong 2026-12-08 "Data PH: ẩn khu vực "Retail""): them "Retail" (chi PH co).
export const KHU_VUC_AN_KHOI_BAO_CAO = ["(teamkdbl.krf) Kinh doanh bán lẻ KRF", "Quản lý ĐMX CSKH", "Bản nháp đẩy lên drive truy vấn NSKX", "Retail"];

/** Doan " AND <column> NOT IN (...)" + bind - ghep vao CUOI (hoac bat ky vi tri nao trong) 1 WHERE da
 * co san cua cac truy van bao cao/thong ke doc case_dvbh. AN TOAN de ghep vao outer WHERE cua truy van
 * co latestGiaiTrinhJoin()/missingPartsJoin() (khac voi dieu kien "ton theo moc 08:00" o needGiaiTrinh.ts
 * PHAI khop voi join - dieu kien nay chi THU HEP outer WHERE, khong lam no rong hon join scope, nen
 * khong pha vo tinh chat "superset" cua join). */
export function khuVucReportExclusionClause(column = "khu_vuc"): { sql: string; binds: string[] } {
  const placeholders = KHU_VUC_AN_KHOI_BAO_CAO.map(() => "?").join(", ");
  return { sql: ` AND ${column} NOT IN (${placeholders})`, binds: [...KHU_VUC_AN_KHOI_BAO_CAO] };
}

/**
 * Doc khu_vuc (ke ca gia tri ao __QLDVBH__ - gop tat ca khu vuc co chua "qldvbh")
 * va thang (thang xu ly, dua theo thoi_gian_hoan_thanh) tu query string, tra ve
 * mot doan WHERE + bind dung chung cho dashboard.ts/revenue.ts.
 *
 * prefix vd: "" khi case_dvbh khong alias, "c." khi alias la c.
 */
export function parseFilterParams(c: Context<{ Bindings: Env }>, prefix = "") {
  const scope = scopeByKhuVuc(c);
  const scopeClause = khuVucWhereClause(scope, `${prefix}khu_vuc`);
  const binds: unknown[] = [...scopeClause.binds];
  let sql = ` AND ${prefix}archived_at IS NULL${scopeClause.sql}`;

  const khuVucClause = khuVucAdHocClause(`${prefix}khu_vuc`, c.req.query("khu_vuc"));
  sql += khuVucClause.sql;
  binds.push(...khuVucClause.binds);

  const exclusionClause = khuVucReportExclusionClause(`${prefix}khu_vuc`);
  sql += exclusionClause.sql;
  binds.push(...exclusionClause.binds);

  const hang = c.req.query("hang");
  if (hang) {
    sql += ` AND ${prefix}hang = ?`;
    binds.push(hang);
  }

  // Doi strftime('%Y-%m', cot) = ... sang dang RANGE (>=, <) de planner dung duoc index tren
  // thoi_gian_hoan_thanh thay vi phai quet toan bo case_dvbh (strftime la expression tren cot nen
  // khong dung duoc index - xem migration 0007 idx_case_hoan_thanh_not_null va migration 0001
  // idx_case_ton). So sanh chuoi ISO 'YYYY-MM-DD HH:MM:SS' >= 'YYYY-MM-01' va < 'YYYY-MM-01' (thang
  // ke tiep) tuong duong so thang, giu nguyen ngu nghia. 'now' trong SQLite la UTC nen range cung
  // tinh theo UTC, khop voi ban goc strftime('%Y-%m','now').
  // Chot 2026-07-24: BAT BUOC luon gioi han theo 1 thang - "thang" rong/thieu mac dinh ve
  // CURRENT_MONTH_VALUE, khong con nhanh "khong chon = toan thoi gian".
  const thang = c.req.query("thang") || CURRENT_MONTH_VALUE;
  if (thang === CURRENT_MONTH_VALUE) {
    sql += ` AND ((${prefix}thoi_gian_hoan_thanh >= date('now','start of month') AND ${prefix}thoi_gian_hoan_thanh < date('now','start of month','+1 month')) OR ${prefix}thoi_gian_hoan_thanh IS NULL)`;
  } else {
    sql += ` AND ${prefix}thoi_gian_hoan_thanh >= ? || '-01' AND ${prefix}thoi_gian_hoan_thanh < date(? || '-01', '+1 month')`;
    binds.push(thang, thang);
  }

  return { sql, binds };
}

/**
 * Ad-hoc khu_vuc filter (nguoi dung tu chon tren UI, khac voi scopeByKhuVuc la pham vi duoc PHEP
 * xem theo vai tro - 2 tang loc doc lap, luon AND lai voi nhau nen KHONG the dung ad-hoc filter de
 * "mo rong" ra ngoai pham vi da bi scopeByKhuVuc gioi han). Ho tro ca gia tri ao __QLDVBH__, va
 * NHIEU khu vuc cung luc (nguoi dung phu trach nhieu khu vuc, chon 1 phan trong so do - xem
 * KhuVucFilterControl.tsx o frontend) - cac gia tri phan cach boi dau phay, vd "Ha Noi,Da Nang".
 * Dung cho cac route khong dung chung whole-clause shape cua parseFilterParams (cases.ts,
 * missingParts.ts, survey.ts, caLap.ts - moi route co WHERE goc khac nhau, chi can rieng doan
 * khu_vuc nay).
 */
export function khuVucAdHocClause(column: string, khuVucFilter: string | undefined): { sql: string; binds: unknown[] } {
  if (!khuVucFilter) return { sql: "", binds: [] };
  if (khuVucFilter === QLDVBH_FILTER_VALUE) return { sql: ` AND ${column} LIKE '%qldvbh%'`, binds: [] };
  const values = khuVucFilter
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
  if (values.length === 0) return { sql: "", binds: [] };
  if (values.length === 1) return { sql: ` AND ${column} = ?`, binds: values };
  const placeholders = values.map(() => "?").join(", ");
  return { sql: ` AND ${column} IN (${placeholders})`, binds: values };
}

/**
 * Ad-hoc filter da-tri cho 1 cot BAT KY (khac khuVucAdHocClause - KHONG ho tro gia tri ao __QLDVBH__,
 * dung khi can 1 dim khac ngoai khu_vuc cho phep chon NHIEU gia tri cung luc, vd "tinh" trong module
 * Tranh chap/KN - CHOT 2026-08-20, "nhom_kh" trong Quan ly ton). Cac gia tri phan cach boi "|" (KHONG
 * phai dau phay) - mot so gia tri GOC tren CRM (vd nhom_kh "01. KH le, 03. KH DMX") da chua san dau
 * phay TRONG CHINH GIA TRI, dung dau phay lam delimiter se cat nham 1 gia tri thanh nhieu (bug thuc
 * te 2026-08-20, xem MultiSelectFilter.tsx phia frontend - PHAI dung CHUNG delimiter voi component
 * do). "|" khong xuat hien trong du lieu nghiep vu tieng Viet hien co nen an toan hon.
 */
export function multiValueAdHocClause(column: string, rawValue: string | undefined): { sql: string; binds: unknown[] } {
  if (!rawValue) return { sql: "", binds: [] };
  const values = rawValue
    .split("|")
    .map((v) => v.trim())
    .filter(Boolean);
  if (values.length === 0) return { sql: "", binds: [] };
  if (values.length === 1) return { sql: ` AND ${column} = ?`, binds: values };
  const placeholders = values.map(() => "?").join(", ");
  return { sql: ` AND ${column} IN (${placeholders})`, binds: values };
}

/**
 * Bo loc "Dia gioi cu / moi" (2026-10-10) - query param "dg_loc" = JSON do frontend (lib/diaGioi.ts buildDgLoc) dung:
 *   {m:"cu"|"moi", t:[tinh tho], tm:[tinh_moi tho], h:[quan_huyen tho], x:[xa_moi tho]}
 * Frontend chuan hoa ten + quy doi tinh cu -> moi roi KHAI TRIEN lua chon cua nguoi dung ve dung cac gia tri THO dang co
 * trong case_dvbh (vd "Thanh pho Ha Noi" -> ["Ha Noi","Thanh pho Ha Noi"]) - server chi so khop chuoi, khong chuan hoa.
 * Gia tri "" = nhom trong (ca chua co tinh cu / chua co xa moi...). Mang truyen qua 1 bind JSON + json_each (khong vuong
 * gioi han 100 bind cua D1 du chon nhieu tinh).
 * - m="cu":  tinh IN t [AND quan_huyen IN h]
 * - m="moi": ca CO tinh_moi -> tinh_moi IN tm; ca CHUA co tinh_moi (moi ca QuickSight cu) -> tinh (cu) IN t (frontend
 *            da gom san cac tinh cu quy doi ve tinh moi dang chon) [AND xa_moi IN x]
 * Mang rong/vang mat = khong loc cap do. "prefix" = alias bang ("c." mac dinh, "" khi khong alias).
 */
export function diaGioiLoc(raw: string | undefined, prefix = "c."): { sql: string; binds: unknown[] } {
  if (!raw) return { sql: "", binds: [] };
  let loc: { m?: string; t?: unknown; tm?: unknown; h?: unknown; x?: unknown };
  try {
    loc = JSON.parse(raw);
  } catch {
    return { sql: "", binds: [] };
  }
  const arr = (v: unknown): string[] | null => (Array.isArray(v) && v.length > 0 ? v.map((x) => String(x ?? "")) : null);
  const inJson = (expr: string) => `${expr} IN (SELECT value FROM json_each(?))`;
  const t = arr(loc.t);
  const tm = arr(loc.tm);
  let sql = "";
  const binds: unknown[] = [];
  if (loc.m === "moi") {
    if (t || tm) {
      sql += ` AND (CASE WHEN COALESCE(${prefix}tinh_moi,'') <> '' THEN ${inJson(`${prefix}tinh_moi`)} ELSE ${inJson(`COALESCE(${prefix}tinh,'')`)} END)`;
      binds.push(JSON.stringify(tm ?? []), JSON.stringify(t ?? []));
    }
    const x = arr(loc.x);
    if (x) {
      sql += ` AND ${inJson(`COALESCE(${prefix}xa_moi,'')`)}`;
      binds.push(JSON.stringify(x));
    }
  } else {
    if (t) {
      sql += ` AND ${inJson(`COALESCE(${prefix}tinh,'')`)}`;
      binds.push(JSON.stringify(t));
    }
    const h = arr(loc.h);
    if (h) {
      sql += ` AND ${inJson(`COALESCE(${prefix}quan_huyen,'')`)}`;
      binds.push(JSON.stringify(h));
    }
  }
  return { sql, binds };
}

/**
 * Bieu thuc "nhom theo" cho 1 dim (2026-10-10, "Dia gioi cu / moi"): dim "tinh" -> cap THO (tinh cu, tinh_moi) noi
 * bang ky tu ; "quan_huyen" -> (tinh, tinh_moi, quan_huyen, xa_moi). Frontend (lib/diaGioi.ts gomTheoDiaGioi)
 * tach + chuan hoa ten + gom theo che do cu/moi dang chon - server KHONG chuan hoa. Ca chua co tinh cu nhung co tinh
 * moi (Odoo chua dong) van co nhom rieng thay vi bi loai nhu "tinh IS NOT NULL" truoc day. Dim khac: cot thuan.
 * "dimColRaw" PHAI da qua whitelist (REPORT_DIMS/...). "prefix" = alias bang ("c." hoac "").
 */
export function dimGroupExpr(dimColRaw: string, prefix = "c."): string {
  const cot = (x: string) => `COALESCE(${prefix}${x},'')`;
  if (dimColRaw === "tinh") return `(${cot("tinh")} || char(31) || ${cot("tinh_moi")})`;
  // "khu_vuc_ktv" (Báo cáo tháng v1.694, chi survey.ts SURVEY_REPORT_DIMS): khu vuc x KTV. Ca chua co KTV van giu (chuoi rong) de cong
  // theo khu vuc = dung nhom theo khu vuc; khu_vuc NULL -> ca bieu thuc NULL -> bi loai giong dim khu_vuc.
  if (dimColRaw === "khu_vuc_ktv") return `(${prefix}khu_vuc || char(31) || COALESCE(${ktvHienThiSql(prefix)}, ''))`;
  // "ky_thuat_vien" (v1.736): KTV hien thi - ca co KTV cap 2 nhom theo "<KTV cap 2> [ma tram]" (lib/ktvHienThi.ts).
  if (dimColRaw === "ky_thuat_vien") return ktvHienThiSql(prefix);
  // "nhom_ca" / "khu_vuc_nhom_ca" (2026-12-05, chi survey.ts SURVEY_REPORT_DIMS): nhom ca B2B / ĐMX / KRF / Nước khác - luat chung lib/phanLoaiCa.ts.
  if (dimColRaw === "nhom_ca") return nhomCaExpr(prefix);
  if (dimColRaw === "khu_vuc_nhom_ca") return `(${prefix}khu_vuc || char(31) || ${nhomCaExpr(prefix)})`;
  if (dimColRaw === "quan_huyen") return `(${cot("tinh")} || char(31) || ${cot("tinh_moi")} || char(31) || ${cot("quan_huyen")} || char(31) || ${cot("xa_moi")})`;
  return `${prefix}${dimColRaw}`;
}

/** Gop nhieu clause {sql, binds} thanh 1 (giu thu tu). */
export function gopClause(...clauses: { sql: string; binds: unknown[] }[]): { sql: string; binds: unknown[] } {
  return { sql: clauses.map((x) => x.sql).join(""), binds: clauses.flatMap((x) => x.binds) };
}

/**
 * Cac cot duoc phep dung lam "nhom theo" trong cac bao cao dang GROUP BY 1 chieu tuy chon
 * (missingParts.ts /by-khu-vuc, cases.ts /backlog-by-khu-vuc) - whitelist chong SQL injection ten
 * cot (khong the bind ten cot nhu gia tri thuong). Gia tri la ten cot THUAN (khong alias) - noi
 * goi tu ghep them alias bang (vd "c.") neu can.
 */
export const REPORT_DIMS: Record<string, string> = {
  khu_vuc: "khu_vuc",
  tinh: "tinh",
  doi_tac: "doi_tac",
  hang: "hang",
  nhom_san_pham: "nhom_san_pham",
  nhom_kh: "nhom_kh",
  nganh: "nganh",
};

/**
 * Ad-hoc filter cho dim KHAC khu_vuc (khu_vuc da co rieng khuVucAdHocClause voi ho tro gia tri ao
 * __QLDVBH__) - dung khi drill-down tu 1 dong bao cao duoc nhom theo dim khac. "column" da bao gom
 * alias neu can (vd "c.hang").
 */
export function dimAdHocClause(column: string, dimKey: string | undefined, value: string | undefined): { sql: string; binds: unknown[] } {
  if (!dimKey || !value || dimKey === "khu_vuc" || !(dimKey in REPORT_DIMS)) return { sql: "", binds: [] };
  // Đợt B (v1.719): nhận NHIỀU giá trị nối "|" (bộ lọc chọn nhiều) - 1 giá trị vẫn ra "= ?" như cũ.
  return multiValueAdHocClause(column, value);
}

/**
 * Bo loc chung cho ca the "Bao cao ton can giai trinh" (BacklogModule) - ap dung DONG THOI nhieu
 * dim cung luc (khac dimAdHocClause chi loc 1 dim tai 1 thoi diem, dung cho drill-down tu 1 dong
 * bao cao). Doc tat ca REPORT_DIMS TRU khu_vuc (khu_vuc da co rieng khuVucAdHocClause voi ho tro gia
 * tri ao __QLDVBH__, khong lap lai o day) tu query string, AND lai nhung dim nao co gia tri. Moi dim
 * ho tro chon NHIEU gia tri cung luc (chuoi cach nhau dau phay, dung multiValueAdHocClause) - CHOT
 * (yeu cau tich chon nhieu Nhom KH trong "Danh sach chi tiet"): 1 gia tri don van hoat dong dung nhu
 * cu (IN voi 1 phan tu tuong duong =).
 */
export function sharedReportFilters(c: Context<{ Bindings: Env }>, prefix = ""): { sql: string; binds: unknown[] } {
  let sql = "";
  const binds: unknown[] = [];
  for (const [dimKey, col] of Object.entries(REPORT_DIMS)) {
    if (dimKey === "khu_vuc") continue;
    const clause = multiValueAdHocClause(`${prefix}${col}`, c.req.query(dimKey));
    sql += clause.sql;
    binds.push(...clause.binds);
  }
  const dg = diaGioiLoc(c.req.query("dg_loc"), prefix);
  return { sql: sql + dg.sql, binds: [...binds, ...dg.binds] };
}

// Chuyen tu routes/survey.ts (2026-08-22) de routes/viPham.ts dung lai duoc (funnel/leaderboard can
// thong nhat cach loc voi /survey/bao-cao-khu-vuc - xem CHOT 2026-08-22 trong viPham.ts). Noi dung
// khong doi.
export function dayBounds(ngay: string): { start: string; end: string } {
  const m = ngay.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return { start: ngay, end: ngay };
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const start = ngay;
  const date = new Date(Date.UTC(y, mo - 1, d));
  date.setUTCDate(date.getUTCDate() + 1);
  const nextY = date.getUTCFullYear();
  const nextMo = date.getUTCMonth() + 1;
  const nextD = date.getUTCDate();
  const end = `${String(nextY).padStart(4, "0")}-${String(nextMo).padStart(2, "0")}-${String(nextD).padStart(2, "0")}`;
  return { start, end };
}

// Khoang ngay [tu, den] (theo dayBounds - "den" la ngay cuoi CO tinh, khong phai exclusive) - dung
// cho cac bo loc ngay_goi_tu/ngay_goi_den. Thieu 1 trong 2 thi lay ben con lai lam ca 2 dau (tuong
// duong loc 1 ngay don nhu truoc).
export function dayRangeBounds(tu?: string, den?: string): { start: string; end: string } | null {
  if (!tu && !den) return null;
  const start = tu || den!;
  const end = dayBounds(den || tu!).end;
  return { start, end };
}

// Loc "Nguon CRM" (CHOT 2026-08-06, chu he thong yeu cau) - suy tu ky tu dau cua ID ca: CRM 3T = ID
// bat dau bang "T" (vd T12345), CRM KRF = con lai. Dung SUBSTR + so sanh chu hoa/thuong CHINH XAC
// (khong dung LIKE - SQLite LIKE mac dinh khong phan biet hoa/thuong tren ky tu ASCII, se lam ID bat
// dau bang "t" thuong bi tinh nham vao CRM 3T neu co).
export function nguonCrmClause(nguonCrm?: string): { sql: string; binds: unknown[] } {
  if (nguonCrm === "crm_3t") return { sql: " AND SUBSTR(c.id, 1, 1) = 'T'", binds: [] };
  if (nguonCrm === "crm_krf") return { sql: " AND SUBSTR(c.id, 1, 1) != 'T'", binds: [] };
  return { sql: "", binds: [] };
}

// Doc tat ca dim con lai TRU khu_vuc/tinh (2 dim da co rieng khuVucAdHocClause/dimAdHocClause ben
// duoi) tu REPORT_DIMS dung chung - dong nhat voi sharedReportFiltersFromParams trong cases.ts.
export function extraDimFiltersFromParams(params: Record<string, string | undefined>): { sql: string; binds: unknown[] } {
  let sql = "";
  const binds: unknown[] = [];
  for (const [dimKey, col] of Object.entries(REPORT_DIMS)) {
    if (dimKey === "khu_vuc" || dimKey === "tinh") continue;
    const value = params[dimKey];
    if (value) {
      sql += ` AND c.${col} = ?`;
      binds.push(value);
    }
  }
  return { sql, binds };
}
