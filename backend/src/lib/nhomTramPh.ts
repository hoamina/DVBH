/**
 * "Nhóm trạm PH" (2026-12-08, chủ hệ thống): tách khu vực PH "MM" thành các khu vực con theo KTV, cấu hình ở Settings, áp dụng cho MỌI người
 * (trước đây chỉ lưu trên trình duyệt). Nguyên văn: "Data PH: ẩn khu vực "Retail", chỉ hiện khu vực MM, tách khu vực MM thành 2 khu vực:
 * MM-KRF = …, MM-Brills = …, còn lại là Sales team => việc tách khu vực này cho phép khai báo ở mục settings: "Nhóm trạm PH" nhưng áp dụng
 * cho tất cả mọi người. và khu vực này sẽ hiện thay cho khu vực MM cũ ở tất cả các báo cáo. cột Khu vực cũng sẽ hiện theo khu vực mới".
 *
 * Cách áp: GHI THẲNG vào case_dvbh.khu_vuc (mọi báo cáo / bộ lọc / cột Khu vực / phân quyền đều đọc cột này, không sửa từng báo cáo):
 *   - Lúc import (importProcessor.ts, cùng chỗ khuVucTheoKtv): dòng có khu vực "MM" (chỉ PH có) -> khu vực con theo KTV.
 *   - Lúc Admin lưu cấu hình: áp lại cho ca cũ có khu vực thuộc "họ MM" (MM + tên nhóm cũ / mới + nhóm còn lại), bỏ qua ca Admin sửa tay khu vực.
 *   - Người dùng đang phụ trách / được xem 1 khu vực họ MM -> được cộng đủ các khu vực họ MM mới (giữ nguyên phạm vi như khi còn "MM").
 * So khớp KTV: tên "Trạm / KTV" (ky_thuat_vien) HOẶC "KTV triển khai", bỏ tiền tố "(mã)", không phân biệt hoa thường / khoảng trắng thừa.
 * "Retail" ẩn khỏi báo cáo qua KHU_VUC_AN_KHOI_BAO_CAO (filterParams.ts).
 * Chunk R2 "Ca đã đóng" đã ghi giữ khu vực cũ tới lần import kế tiếp ghi lại ngày đó (không thêm đường ghi R2); số chốt các ngày đã qua giữ nguyên.
 */
import { nowVN } from "./vnTime";

export const KHOA_NHOM_TRAM_PH = "nhom_tram_ph";
// v1.769: phien ban cach khop ten KTV da ap cho ca cu (doi khopKtv -> tang de cron ap lai 1 lan).
const KHOA_PHIEN_BAN_KHOP = "nhom_tram_ph_khop";
const PHIEN_BAN_KHOP = "v2-ten-hoac-email";
export const NGUON_SUA_NHOM_PH = "Quy tắc hệ thống: Nhóm trạm PH";

export interface NhomTramPh {
  ten: string;
  tram: string[];
}
export interface CauHinhNhomPh {
  khuVucGoc: string;
  nhom: NhomTramPh[];
  conLai: string;
}

export const CAU_HINH_MAC_DINH: CauHinhNhomPh = {
  khuVucGoc: "MM",
  nhom: [
    {
      ten: "MM-KRF",
      tram: [
        "Allan D. Mesina",
        "Antonio V. Dayag Jr",
        "Carlito B. Pacayra JR",
        "Jodwin T. Villamayor",
        "Louie H. Marbebe",
        "Melvin S. Montemayor",
        "Micheal Dan B. Sese",
        "Patrick Angelo C. Gonito",
        "Reagan B. Diego",
        "Rodolfo E. Caberio JR",
      ],
    },
    {
      ten: "MM-Brills",
      tram: [
        "Michael dela Pena Abulencia",
        "Norberto Escarcha Lim",
        "Bryant Velasco Yasay",
        "Leo Anthnoy Fermin Paltoub",
        "Armando del Rosario Hernandez",
        "Renel Rafael Oquendo Rebenito",
      ],
    },
  ],
  conLai: "Sales team",
};

/** "(ma) Allan  D. Mesina" -> "allan d. mesina". */
export function chuanTenKtv(v: unknown): string {
  if (typeof v !== "string") return "";
  return v
    .normalize("NFC")
    .replace(/^\s*\([^)]*\)\s*/, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function hoKhuVuc(cfg: CauHinhNhomPh): string[] {
  return [...new Set([cfg.khuVucGoc, ...cfg.nhom.map((n) => n.ten), cfg.conLai].filter(Boolean))];
}

/**
 * v1.769 (chủ hệ thống 10/12: "tôi đổi tên người sao báo cáo không thay đổi"): trước so NGUYÊN chuỗi "Tên (email)" -> dòng cấu hình thiếu 1 dấu ")"
 * ("Renel Rafael Oquendo Rebenito (renel…@gmail.com") là không khớp, 26 ca rơi vào "Sales team". Nay tách {tên, email}: bỏ "(mã)" đầu, email trong
 * "(…@…)" cuối (thiếu ")" vẫn nhận; dòng chỉ có email cũng được), tên không phân biệt hoa thường / khoảng trắng. Khớp khi CÙNG TÊN hoặc CÙNG EMAIL.
 * BẢN SAO ở frontend/src/lib/phReportGroups.ts (khoaKtv / khopKtv) - đổi 1 bên phải đổi bên kia.
 */
export function khoaKtv(v: unknown): { ten: string; email: string } {
  if (typeof v !== "string") return { ten: "", email: "" };
  let s = v.normalize("NFC").replace(/^\s*\([^)]*\)\s*/, "").trim();
  if (/^[^\s()@]+@[^\s()@]+$/.test(s)) return { ten: "", email: s.toLowerCase() };
  const m = /\(\s*([^()\s]+@[^()\s]+?)\s*\)?\s*$/.exec(s);
  const email = m ? m[1].toLowerCase() : "";
  if (m) s = s.slice(0, m.index);
  return { ten: s.toLowerCase().replace(/\s+/g, " ").trim(), email };
}

export function khopKtv(cauHinh: unknown, giaTriCa: unknown): boolean {
  const a = khoaKtv(cauHinh);
  const b = khoaKtv(giaTriCa);
  return (!!a.ten && a.ten === b.ten) || (!!a.email && a.email === b.email);
}

/** Khu vực con của 1 ca thuộc họ MM. */
export function khuVucConPh(cfg: CauHinhNhomPh, kyThuatVien: unknown, ktvTrienKhai: unknown): string {
  for (const n of cfg.nhom) {
    for (const t of n.tram) {
      if (khopKtv(t, kyThuatVien) || khopKtv(t, ktvTrienKhai)) return n.ten;
    }
  }
  return cfg.conLai;
}

function hopLe(v: unknown): CauHinhNhomPh | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Partial<CauHinhNhomPh>;
  const ten = (x: unknown) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, 60) : "");
  const khuVucGoc = ten(o.khuVucGoc) || "MM";
  const conLai = ten(o.conLai);
  if (!conLai) return null;
  const nhom = (Array.isArray(o.nhom) ? o.nhom : [])
    .map((n) => ({ ten: ten(n?.ten), tram: [...new Set((Array.isArray(n?.tram) ? n.tram : []).map(ten).filter(Boolean))] }))
    .filter((n) => n.ten);
  const tenDaDung = new Set<string>();
  for (const t of [khuVucGoc, conLai, ...nhom.map((n) => n.ten)]) {
    const k = t.toLowerCase();
    if (tenDaDung.has(k)) return null;
    tenDaDung.add(k);
  }
  return { khuVucGoc, nhom, conLai };
}
export const kiemTraCauHinh = hopLe;

let cache: { luc: number; cfg: CauHinhNhomPh } | null = null;
export async function docCauHinhNhomPh(db: D1Database): Promise<CauHinhNhomPh> {
  if (cache && Date.now() - cache.luc < 5 * 60_000) return cache.cfg;
  const row = await db.prepare("SELECT gia_tri FROM cai_dat_he_thong WHERE khoa = ?").bind(KHOA_NHOM_TRAM_PH).first<{ gia_tri: string }>();
  let cfg = CAU_HINH_MAC_DINH;
  if (row) {
    try {
      cfg = hopLe(JSON.parse(row.gia_tri)) ?? CAU_HINH_MAC_DINH;
    } catch {
      /* giu mac dinh */
    }
  }
  cache = { luc: Date.now(), cfg };
  return cfg;
}

/**
 * v1.763 (lỗi 09/12: Giám sát PH thấy "Tỷ lệ giải trình theo ngày" trống cả tháng): số chốt LỊCH SỬ theo khu vực (giai_trinh_daily_log…)
 * trước khi tách vẫn mang tên khu vực gốc "MM", nhưng phạm vi người dùng giờ chỉ còn khu vực con (MM-KRF / MM-Brills / Sales team) và
 * "MM" không còn ca nào -> lọc khu_vuc IN (con) ra rỗng. Đọc LỊCH SỬ thì phạm vi có khu vực con nào của họ MM -> cộng thêm khu vực gốc.
 * Chỉ dùng cho bảng lịch sử (không dùng cho số sống / danh sách ca). scope null (xem toàn bộ) giữ nguyên.
 */
export async function phamViLichSuCoKhuVucGoc(db: D1Database, scope: string[] | null): Promise<string[] | null> {
  if (scope === null || !scope.length) return scope;
  const cfg = await docCauHinhNhomPh(db);
  const con = hoKhuVuc(cfg).filter((k) => k !== cfg.khuVucGoc);
  if (scope.includes(cfg.khuVucGoc) || !scope.some((k) => con.includes(k))) return scope;
  return [...scope, cfg.khuVucGoc];
}

/** v1.766: danh sách khu vực TRƯỚC khi tách của 1 danh sách phụ trách hiện tại (khoá số chốt cũ `giam_sat|…` các ngày trước khi tách):
 * bỏ mọi khu vực họ MM, cộng khu vực gốc. null = danh sách không có khu vực con nào (không đổi). */
export async function danhSachKhuVucTruocKhiTach(db: D1Database, ds: string[]): Promise<string[] | null> {
  if (!ds.length) return null;
  const cfg = await docCauHinhNhomPh(db);
  const ho = hoKhuVuc(cfg);
  const con = ho.filter((k) => k !== cfg.khuVucGoc);
  if (!ds.some((k) => con.includes(k))) return null;
  return [...new Set([...ds.filter((k) => !ho.includes(k)), cfg.khuVucGoc])];
}

/** Áp cấu hình cho ca cũ + phạm vi người dùng. hoCu = tên họ MM trước khi đổi (để ca đã gán nhóm cũ được gán lại). */
export async function apDungNhomPh(
  db: D1Database,
  cfg: CauHinhNhomPh,
  hoCu: string[] = [],
): Promise<{ xet: number; doi: number; theoKhuVuc: Record<string, number>; nguoiDung: number }> {
  const ho = [...new Set([...hoKhuVuc(cfg), ...hoCu])];
  const { results } = await db
    .prepare(
      `SELECT id, khu_vuc, ky_thuat_vien, ktv_trien_khai FROM case_dvbh
       WHERE quoc_gia = 'PH' AND khu_vuc IN (SELECT value FROM json_each(?))
         AND (khu_vuc_sua_at IS NULL OR khu_vuc_sua_by LIKE 'Quy tắc hệ thống%')`,
    )
    .bind(JSON.stringify(ho))
    .all<{ id: string; khu_vuc: string; ky_thuat_vien: string | null; ktv_trien_khai: string | null }>();
  const theoMoi = new Map<string, string[]>();
  const theoKhuVuc: Record<string, number> = {};
  for (const r of results) {
    const moi = khuVucConPh(cfg, r.ky_thuat_vien, r.ktv_trien_khai);
    theoKhuVuc[moi] = (theoKhuVuc[moi] ?? 0) + 1;
    if (moi === r.khu_vuc) continue;
    const ds = theoMoi.get(moi) ?? [];
    ds.push(String(r.id));
    theoMoi.set(moi, ds);
  }
  const now = nowVN();
  const stmts: D1PreparedStatement[] = [];
  let doi = 0;
  for (const [moi, ids] of theoMoi) {
    doi += ids.length;
    for (let i = 0; i < ids.length; i += 500) {
      stmts.push(
        db
          .prepare("UPDATE case_dvbh SET khu_vuc = ?, updated_at = ? WHERE id IN (SELECT value FROM json_each(?))")
          .bind(moi, now, JSON.stringify(ids.slice(i, i + 500))),
      );
    }
  }

  // Pham vi nguoi dung: ai co 1 khu vuc ho MM (moi hoac cu) -> bo ho cu, cong du ho moi.
  // "MM" goc khong con ca nao sau khi tach -> chi cong cac khu vuc con.
  const hoMoi = hoKhuVuc(cfg).filter((k) => k !== cfg.khuVucGoc);
  const { results: users } = await db
    .prepare("SELECT email, khu_vuc_phu_trach, khu_vuc_duoc_xem FROM users WHERE khu_vuc_phu_trach LIKE '%\"%' OR khu_vuc_duoc_xem LIKE '%\"%'")
    .all<{ email: string; khu_vuc_phu_trach: string | null; khu_vuc_duoc_xem: string | null }>();
  const docMang = (v: string | null): string[] => {
    try {
      const a = v ? JSON.parse(v) : [];
      return Array.isArray(a) ? a.map(String) : [];
    } catch {
      return [];
    }
  };
  const boSung = (ds: string[]): string[] | null => {
    if (!ds.some((k) => ho.includes(k))) return null;
    const giu = ds.filter((k) => !ho.includes(k));
    const moi = [...giu, ...hoMoi];
    return moi.length === ds.length && moi.every((k) => ds.includes(k)) ? null : moi;
  };
  let nguoiDung = 0;
  for (const u of users) {
    const pt = boSung(docMang(u.khu_vuc_phu_trach));
    const dx = boSung(docMang(u.khu_vuc_duoc_xem));
    if (!pt && !dx) continue;
    nguoiDung++;
    stmts.push(
      db
        .prepare("UPDATE users SET khu_vuc_phu_trach = COALESCE(?, khu_vuc_phu_trach), khu_vuc_duoc_xem = COALESCE(?, khu_vuc_duoc_xem) WHERE email = ?")
        .bind(pt ? JSON.stringify(pt) : null, dx ? JSON.stringify(dx) : null, u.email),
    );
  }
  for (let i = 0; i < stmts.length; i += 50) await db.batch(stmts.slice(i, i + 50));
  return { xet: results.length, doi, theoKhuVuc, nguoiDung };
}

export async function luuCauHinhNhomPh(db: D1Database, cfg: CauHinhNhomPh, nguoi: string): Promise<void> {
  await db
    .prepare(
      `INSERT INTO cai_dat_he_thong (khoa, gia_tri, updated_at, updated_by) VALUES (?, ?, ?, ?)
       ON CONFLICT(khoa) DO UPDATE SET gia_tri = excluded.gia_tri, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
    )
    .bind(KHOA_NHOM_TRAM_PH, JSON.stringify(cfg), nowVN(), nguoi)
    .run();
  cache = { luc: Date.now(), cfg };
}

/** Lần đầu sau deploy (cron mỗi giờ): chưa có cấu hình lưu -> lưu mặc định (danh sách chủ hệ thống gửi 2026-12-08) + áp cho ca cũ.
 * Đã có dòng cấu hình -> 1 câu đọc, không làm gì. Trả null nếu không áp. */
export async function apDungNhomPhLanDau(db: D1Database): Promise<Awaited<ReturnType<typeof apDungNhomPh>> | null> {
  const co = await db.prepare("SELECT 1 AS x FROM cai_dat_he_thong WHERE khoa = ?").bind(KHOA_NHOM_TRAM_PH).first();
  if (co) {
    // v1.769: doi cach khop ten (khopKtv) -> ap lai cau hinh dang luu cho ca cu DUNG 1 LAN (dau KHOA_PHIEN_BAN_KHOP).
    const pb = await db.prepare("SELECT gia_tri FROM cai_dat_he_thong WHERE khoa = ?").bind(KHOA_PHIEN_BAN_KHOP).first<{ gia_tri: string }>();
    if (pb?.gia_tri === PHIEN_BAN_KHOP) return null;
    const cfg = await docCauHinhNhomPh(db);
    const kq = await apDungNhomPh(db, cfg, hoKhuVuc(cfg));
    await db
      .prepare(
        `INSERT INTO cai_dat_he_thong (khoa, gia_tri, updated_at, updated_by) VALUES (?, ?, ?, ?)
         ON CONFLICT(khoa) DO UPDATE SET gia_tri = excluded.gia_tri, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
      )
      .bind(KHOA_PHIEN_BAN_KHOP, PHIEN_BAN_KHOP, nowVN(), "Hệ thống (đổi cách khớp tên KTV)")
      .run();
    return kq;
  }
  await luuCauHinhNhomPh(db, CAU_HINH_MAC_DINH, "Hệ thống (mặc định lần đầu)");
  return apDungNhomPh(db, CAU_HINH_MAC_DINH);
}

