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
 * Chunk R2 "Ca đã đóng" đã ghi giữ khu vực cũ tới lần import kế tiếp ghi lại ngày đó (không thêm đường ghi R2). Số chốt giải trình các ngày đã qua:
 * Admin tách lại bằng tachSoChotLichSuPh (v1.791, cuối file).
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


/**
 * v1.791–1.792 (chủ hệ thống 12/12: "Chạy lại báo cáo tồn theo khu vực mới setup"): chia lại SỐ CHỐT 17h30 LỊCH SỬ của cả HỌ MM
 * (MM + các khu vực con + "còn lại") trong giai_trinh_daily_log (+ bản sao theo phạm vi) theo khu vực HIỆN TẠI của từng ca (case_dvbh.khu_vuc)
 * - dùng cho cả ngày trước khi tách (chỉ có "MM") lẫn ngày chốt theo cấu hình cũ (vd "Sales team" trước khi Admin thêm KTV vào nhóm).
 * - Danh sách ca cần GT của ngày: gộp giai_trinh_ds_id_ngay mọi khu vực họ MM (1 phạm vi, ưu tiên "ph" - ca họ MM là ca PH không NSKX nên
 *   mọi phạm vi cùng 1 danh sách). Ngày chưa lưu danh sách (trước migration 0186, snapshot 08:00 đã xoá): chỉ dựng lại được khi ngày đạt 100%
 *   -> danh sách = ca PH họ MM có giải trình trong khung 07:40–17:41 ngày đó, NHẬN khi đếm đúng bằng số cần GT đã chốt.
 * - Đã GT = ca có giải trình sau mốc 08:00 (moc_luc) tới lúc chốt (chot_luc) - đúng cách chotGiaiTrinhDailyLog đếm.
 * - Tổng (cần / đã) cả họ mỗi ngày phải khớp số đã chốt; lệch (vd Admin đã sửa tay, giải trình bị xoá) -> KHÔNG ghi ngày đó, báo lại.
 *   Chia ra giống hệt hiện tại -> bỏ qua. Ca không còn trong case_dvbh / khu vực ngoài họ MM -> tính vào khu vực gốc.
 * - Ghi: xoá các dòng họ MM của ngày + thêm dòng theo khu vực mới (giai_trinh_daily_log của từng phạm vi) + giai_trinh_ds_id_ngay tương ứng;
 *   lưu bản trước khi ghi vào cai_dat_he_thong (khoá tach_so_chot_ph:<lúc chạy>) để khôi phục được. Người gọi bump "giai_trinh".
 */
export interface KetQuaTachNgay {
  pham_vi: string;
  ngay: string;
  nguon: "ds_id" | "dung_lai" | "khong_co_ds";
  cu: Record<string, { can: number; da: number }>;
  moi: Record<string, { can: number; da: number }>;
  khop: boolean;
  doi: boolean;
  da_ghi: boolean;
  ghi_chu?: string;
}

export async function tachSoChotLichSuPh(
  db: D1Database,
  opts: { tuNgay: string; denNgay: string; chay: boolean; phamVi: { ten: string; hauTo: string }[] },
): Promise<{ cau_hinh: string; ngay: KetQuaTachNgay[]; sao_luu: string | null }> {
  const cfg = await docCauHinhNhomPh(db);
  const goc = cfg.khuVucGoc;
  const ho = hoKhuVuc(cfg);
  const hoJson = JSON.stringify(ho);
  const kq: KetQuaTachNgay[] = [];
  const saoLuu: Record<string, unknown>[] = [];
  const stmts: D1PreparedStatement[] = [];

  // Danh sach ID da luu cua ho MM: moi ngay lay 1 pham vi (uu tien "ph"), gop moi khu vuc cua ho trong pham vi do.
  const { results: dsRows } = await db
    .prepare(
      `SELECT pham_vi, ngay, ids, moc_luc, chot_luc FROM giai_trinh_ds_id_ngay
       WHERE khu_vuc IN (SELECT value FROM json_each(?)) AND ngay >= ? AND ngay <= ? ORDER BY ngay, (pham_vi = 'ph') DESC, pham_vi`,
    )
    .bind(hoJson, opts.tuNgay, opts.denNgay)
    .all<{ pham_vi: string; ngay: string; ids: string; moc_luc: string; chot_luc: string }>();
  const dsTheoNgay = new Map<string, { pv: string; ids: Set<string>; moc: string; chot: string }>();
  for (const r of dsRows) {
    const cur = dsTheoNgay.get(r.ngay);
    if (cur && cur.pv !== r.pham_vi) continue;
    const o = cur ?? { pv: r.pham_vi, ids: new Set<string>(), moc: r.moc_luc, chot: r.chot_luc };
    for (const id of JSON.parse(r.ids) as unknown[]) o.ids.add(String(id));
    if (r.moc_luc < o.moc) o.moc = r.moc_luc;
    if (r.chot_luc > o.chot) o.chot = r.chot_luc;
    dsTheoNgay.set(r.ngay, o);
  }

  type Tinh = { moi: Record<string, { can: number; da: number; ids: string[] }>; nguon: KetQuaTachNgay["nguon"]; moc: string; chot: string };
  const tinhCache = new Map<string, Tinh | null>();
  async function tinhNgay(ngay: string, canGoc: number, daGoc: number): Promise<Tinh | null> {
    const khoa = `${ngay}|${canGoc}|${daGoc}`;
    if (tinhCache.has(khoa)) return tinhCache.get(khoa)!;
    const luu = dsTheoNgay.get(ngay);
    let ds = luu ? { ids: [...luu.ids], moc: luu.moc, chot: luu.chot } : undefined;
    let nguon: KetQuaTachNgay["nguon"] = "ds_id";
    let daTatCa = false;
    if (!ds && canGoc > 0 && canGoc === daGoc) {
      const moc = `${ngay} 07:40:00`;
      const chot = `${ngay} 17:41:00`;
      const { results } = await db
        .prepare(
          `SELECT DISTINCT CAST(g.case_id AS TEXT) AS id FROM giai_trinh g JOIN case_dvbh c ON c.id = g.case_id
           WHERE c.quoc_gia = 'PH' AND c.khu_vuc IN (SELECT value FROM json_each(?)) AND g.ngay_giai_trinh > ? AND g.ngay_giai_trinh <= ?`,
        )
        .bind(hoJson, moc, chot)
        .all<{ id: string }>();
      if (results.length === canGoc) {
        ds = { ids: results.map((r) => r.id), moc, chot };
        nguon = "dung_lai";
        daTatCa = true;
      }
    }
    if (!ds) {
      tinhCache.set(khoa, null);
      return null;
    }
    const json = JSON.stringify(ds.ids);
    const [caRes, gtRes] = await db.batch([
      db.prepare("SELECT CAST(id AS TEXT) AS id, khu_vuc FROM case_dvbh WHERE id IN (SELECT value FROM json_each(?))").bind(json),
      db
        .prepare("SELECT DISTINCT CAST(case_id AS TEXT) AS id FROM giai_trinh WHERE case_id IN (SELECT value FROM json_each(?)) AND ngay_giai_trinh > ? AND ngay_giai_trinh <= ?")
        .bind(json, ds.moc, ds.chot),
    ]);
    const kvCuaCa = new Map((caRes.results as { id: string; khu_vuc: string | null }[]).map((r) => [r.id, r.khu_vuc ?? goc]));
    const daGt = new Set((gtRes.results as { id: string }[]).map((r) => r.id));
    const moi: Tinh["moi"] = {};
    for (const id of ds.ids) {
      const kvCa = kvCuaCa.get(id);
      const kv = kvCa && ho.includes(kvCa) ? kvCa : goc;
      const o = (moi[kv] ??= { can: 0, da: 0, ids: [] });
      o.can++;
      o.ids.push(id);
      if (daTatCa || daGt.has(id)) o.da++;
    }
    const v: Tinh = { moi, nguon, moc: ds.moc, chot: ds.chot };
    tinhCache.set(khoa, v);
    return v;
  }

  for (const pv of opts.phamVi) {
    const bang = pv.hauTo ? `giai_trinh_daily_log_${pv.hauTo}` : "giai_trinh_daily_log";
    let dong: { ngay: string; khu_vuc: string; can_giai_trinh: number; da_giai_trinh: number }[];
    try {
      dong = (
        await db
          .prepare(
            `SELECT ngay, khu_vuc, can_giai_trinh, da_giai_trinh FROM ${bang}
             WHERE khu_vuc IN (SELECT value FROM json_each(?)) AND ngay >= ? AND ngay <= ? ORDER BY ngay`,
          )
          .bind(hoJson, opts.tuNgay, opts.denNgay)
          .all<{ ngay: string; khu_vuc: string; can_giai_trinh: number; da_giai_trinh: number }>()
      ).results;
    } catch {
      continue; // pham vi chua co bang
    }
    const theoNgay = new Map<string, typeof dong>();
    for (const d of dong) theoNgay.set(d.ngay, [...(theoNgay.get(d.ngay) ?? []), d]);
    for (const [ngay, ds] of theoNgay) {
      const cu: KetQuaTachNgay["cu"] = {};
      let canCu = 0;
      let daCu = 0;
      for (const d of ds) {
        cu[d.khu_vuc] = { can: d.can_giai_trinh, da: d.da_giai_trinh };
        canCu += d.can_giai_trinh;
        daCu += d.da_giai_trinh;
      }
      const t = await tinhNgay(ngay, canCu, daCu);
      const dongKq: KetQuaTachNgay = { pham_vi: pv.ten, ngay, nguon: t?.nguon ?? "khong_co_ds", cu, moi: {}, khop: false, doi: false, da_ghi: false };
      if (!t) {
        dongKq.ghi_chu = "Không còn danh sách ca của ngày này và ngày không đạt 100% -> không chia lại được, giữ nguyên.";
        kq.push(dongKq);
        continue;
      }
      let can = 0;
      let da = 0;
      for (const [kv, o] of Object.entries(t.moi)) {
        dongKq.moi[kv] = { can: o.can, da: o.da };
        can += o.can;
        da += o.da;
      }
      dongKq.khop = can === canCu && da === daCu;
      const khoaSo = (x: KetQuaTachNgay["cu"]) => JSON.stringify(Object.entries(x).filter(([, v]) => v.can > 0).sort());
      dongKq.doi = khoaSo(dongKq.moi) !== khoaSo(cu);
      if (!dongKq.khop) dongKq.ghi_chu = `Tính lại ${da}/${can} khác số đã chốt ${daCu}/${canCu} -> giữ nguyên.`;
      else if (!dongKq.doi) dongKq.ghi_chu = "Đã đúng khu vực hiện tại -> không đổi.";
      if (opts.chay && dongKq.khop && dongKq.doi) {
        for (const d of ds) saoLuu.push({ bang, ...d });
        stmts.push(db.prepare(`DELETE FROM ${bang} WHERE ngay = ? AND khu_vuc IN (SELECT value FROM json_each(?))`).bind(ngay, hoJson));
        stmts.push(db.prepare("DELETE FROM giai_trinh_ds_id_ngay WHERE pham_vi = ? AND ngay = ? AND khu_vuc IN (SELECT value FROM json_each(?))").bind(pv.hauTo, ngay, hoJson));
        for (const [kv, o] of Object.entries(t.moi)) {
          stmts.push(db.prepare(`INSERT INTO ${bang} (ngay, khu_vuc, can_giai_trinh, da_giai_trinh) VALUES (?, ?, ?, ?)`).bind(ngay, kv, o.can, o.da));
          stmts.push(
            db
              .prepare(`INSERT INTO giai_trinh_ds_id_ngay (pham_vi, ngay, khu_vuc, ids, moc_luc, chot_luc, nguon) VALUES (?, ?, ?, ?, ?, ?, 'tach_ph')`)
              .bind(pv.hauTo, ngay, kv, JSON.stringify(o.ids), t.moc, t.chot),
          );
        }
        dongKq.da_ghi = true;
      }
      kq.push(dongKq);
    }
  }

  let khoaSaoLuu: string | null = null;
  if (opts.chay && stmts.length) {
    khoaSaoLuu = `tach_so_chot_ph:${nowVN()}`;
    stmts.unshift(
      db
        .prepare("INSERT INTO cai_dat_he_thong (khoa, gia_tri, updated_at, updated_by) VALUES (?, ?, ?, ?)")
        .bind(khoaSaoLuu, JSON.stringify(saoLuu), nowVN(), "Tách số chốt lịch sử PH"),
    );
    // 1 batch = 1 giao dich: hoac ghi het hoac khong ghi gi.
    await db.batch(stmts);
  }
  return { cau_hinh: `${goc} -> ${ho.filter((k) => k !== goc).join(" / ")}`, ngay: kq, sao_luu: khoaSaoLuu };
}
