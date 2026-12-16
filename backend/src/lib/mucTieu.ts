/**
 * Cong tra so cho App Muc tieu (2026-12-06) - mau "LUOT 3" cua tro ly Giam doc: "lam them phan tra so cho app Muc tieu, de moi sang app tu lay
 * so vao muc tieu va bao cao, thoi tra tay. App Muc tieu chi doc". GET /api/partner/muc-tieu/bao-hanh?tu=&den= (routes/mucTieu.ts).
 *
 * Pham vi giong "Chi so KPI thang theo khu vuc": chi VN, bo ca luu tru / huy, bo 3 khu vuc an khoi (KRF ban le, ĐMX CSKH, Ban nhap NSKX).
 * Cach tinh MOI (SLA / 24h / RTAT khong loai tru - dashboardCompute.ts *_MOI_EXPR). Chi tra so dem (tu so / mau so), khong tra %.
 * Nhan (chu he thong chot 2026-12-06): B2B = ca do B2B mo (ma ca co chu "T") + ca doi tac co "B2B" (lib/phanLoaiCa.ts b2bExpr); con lai KRF
 * (ke ca ĐMX, hang khac - deu do KRF mo ca).
 * Nganh: Loc tong (nhom_san_pham = 'Lọc tổng', TACH khoi Loc nuoc) · Loc nuoc · Dien lanh · Gia dung lon · Gia dung nho · Nang luong · Khac.
 *
 * Chot dem (cron 0h VN): tinh lai CA THANG cua hom qua (pipeline import 7h/9h/13h/15h -> so hom qua bu du o dem sau); thang truoc tinh them
 * trong 3 ngay dau thang hoac khi chua chot. Moi thang / moi bang boc rieng - 1 phan loi khong chan phan khac.
 * 2026-12-06 sua loi: dem 06/12 ban v1.731 chi chot duoc thang 11 - cau hen 120' JOIN vi_pham moi nhat cho MOI ca (cham); nay chi tra
 * vi_pham cho ca co nghi ngo 120' (CASE ... THEN (subquery)).
 */
import { nowVN } from "./vnTime";
import { khuVucReportExclusionClause } from "./filterParams";
import { b2bExpr } from "./phanLoaiCa";
import { DUNG_HAN_MOI_EXPR, GIO_HOP_LE_MOI, GIO_XU_LY_MOI_EXPR } from "./dashboardCompute";
import { extractMaKtv } from "./ktvCode";
import { ktvHienThiSql, tachHauToTram } from "./ktvHienThi";
import { DK_NSKX, SVIP_EXPR } from "./nskxDatLoi";

/** Phien ban cach chot thang (mt_chot_thang.ban). 2 = co khoi svip_nskx (v1.803) - thang chot ban cu duoc chotThangThieu() tinh lai 1 lan. */
const BAN_CHOT = 2;
// Khoi svip_nskx (chi so NSKX-MK2027-23, Giam doc chot 16/12/2026): gio xu ly = gio lich LIEN TUC CSKH tiep nhan -> hoan thanh (ca ngoai gio, khong tru gi).
const GIO_NSKX = "((julianday(c.thoi_gian_hoan_thanh) - julianday(c.thoi_gian_cskh_tiep_nhan)) * 24)";
const LOAI_NSKX = `(CASE WHEN ${SVIP_EXPR} = 'co' THEN 'svip' WHEN COALESCE(c.nhom_kh, '') LIKE '%VIP%' THEN 'vip' END)`;
const MOC_NSKX: [string, number, number][] = [["g_duoi_4", 0, 4], ["g_4_6", 4, 6], ["g_6_8", 6, 8], ["g_8_12", 8, 12], ["g_12_24", 12, 24], ["g_tren_24", 24, 8760]];
const COT_SVIP_NSKX = ["ngay", "khu_vuc", "tinh", "ktv", "loai", "khung_tiep_nhan", "tong", "dat", ...MOC_NSKX.map(([k]) => k), "tong_gio"];

const nhanExpr = (p = "") => `(CASE WHEN ${b2bExpr(p)} THEN 'B2B' ELSE 'KRF' END)`;
const nganhExpr = (p = "") => `(CASE
  WHEN ${p}nhom_san_pham = 'Lọc tổng' THEN 'Lọc tổng'
  WHEN ${p}nganh LIKE 'Ngành 1%' THEN 'Lọc nước'
  WHEN ${p}nganh LIKE 'Ngành 4%' THEN 'Điện lạnh'
  WHEN ${p}nganh LIKE 'Ngành 2%' THEN 'Gia dụng lớn'
  WHEN ${p}nganh LIKE 'Ngành 3%' THEN 'Gia dụng nhỏ'
  WHEN ${p}nganh LIKE 'Ngành 7%' THEN 'Năng lượng'
  ELSE 'Khác' END)`;
/** Cot co "DA GOI HEN 120'" cua 1 ca nghi ngo: dong vi_pham "Loi 120 phut" moi nhat co cuoc goi Lien he thanh cong + Da hen KH (survey.ts khoi 3). */
const GOI_HEN_TC = `(SELECT CASE WHEN kq.ket_qua_cuoc_goi = 'Liên hệ thành công' AND kq.da_hen_kh = 'Da hen KH' THEN 1 ELSE 0 END
  FROM vi_pham v LEFT JOIN ket_qua_goi kq ON kq.id = v.ket_qua_goi_id
  WHERE v.case_id = c.id AND v.loai_loi = 'Loi 120 phut' ORDER BY v.ngay_ghi_nhan DESC, v.id DESC LIMIT 1)`;

function bienThang(thang: string) {
  const [y, m] = thang.split("-").map(Number);
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  return { dau: `${thang}-01`, sau: `${ny}-${String(nm).padStart(2, "0")}-01` };
}

async function ghiThayThang(db: D1Database, bang: string, cot: string[], dau: string, sau: string, rows: Record<string, unknown>[]) {
  const ins = db.prepare(`INSERT INTO ${bang} (${cot.join(", ")}) VALUES (${cot.map(() => "?").join(", ")})`);
  const lenh = [db.prepare(`DELETE FROM ${bang} WHERE ngay >= ? AND ngay < ?`).bind(dau, sau), ...rows.map((r) => ins.bind(...cot.map((c) => r[c] ?? 0)))];
  for (let i = 0; i < lenh.length; i += 100) await db.batch(lenh.slice(i, i + 100));
}

// Odoo satisfaction_code: 5 muc danh gia thuc + 2 ma "khong khao sat duoc" (ca KTV khong tiep xuc
// truc tiep / KH tu choi danh gia) - chot voi chu he thong 2026-12-11: tu so "hai_long" CHI gom 2
// muc cao nhat (hai_long + rat_hai_long, KHONG gom binh_thuong); mau so "da_khao_sat" LOAI BO 2 ma
// "khong khao sat duoc" (chi tinh ca thuc su co 1 trong 5 muc danh gia).
const MUC_HAI_LONG = ["hai_long", "rat_hai_long"];
const MUC_DA_KHAO_SAT = ["rat_khong_hai_long", "khong_hai_long", "binh_thuong", "hai_long", "rat_hai_long"];

export async function chotMucTieuThang(db: D1Database, thang: string): Promise<{ kpi: number; hen120: number; ktv: number; svip_nskx: number }> {
  const { dau, sau } = bienThang(thang);
  const homNay = nowVN().slice(0, 10);
  const den = sau < homNay ? sau : homNay; // chi toi het hom qua
  const loai = khuVucReportExclusionClause("c.khu_vuc");
  const phamVi = `c.quoc_gia = 'VN' AND c.archived_at IS NULL AND c.huy_bo_at IS NULL AND c.khu_vuc IS NOT NULL${loai.sql}`;
  const gioMoi = GIO_XU_LY_MOI_EXPR.replace(/so_gio/g, "c.so_gio");
  const gioHopLeMoi = GIO_HOP_LE_MOI.replace(/tinh_vao_kpi/g, "c.tinh_vao_kpi").replace(/thoi_gian_hoan_thanh/g, "c.thoi_gian_hoan_thanh").replace(/so_gio/g, "c.so_gio");
  const dungHanMoi = DUNG_HAN_MOI_EXPR.replace(/dung_han/g, "c.dung_han").replace(/c\.c\./g, "c.");

  const { results: kpi } = await db
    .prepare(
      `SELECT substr(c.thoi_gian_hoan_thanh, 1, 10) AS ngay, c.khu_vuc AS khu_vuc, ${nganhExpr("c.")} AS nganh, ${nhanExpr("c.")} AS nhan,
         SUM(CASE WHEN c.tinh_vao_kpi = 1 THEN 1 ELSE 0 END) AS ca_dong,
         SUM(CASE WHEN c.tinh_vao_kpi = 1 AND ${dungHanMoi} = 'Đúng hạn' THEN 1 ELSE 0 END) AS sla_dat,
         SUM(CASE WHEN c.tinh_vao_kpi = 1 AND ${dungHanMoi} IS NOT NULL THEN 1 ELSE 0 END) AS sla_tinh,
         SUM(CASE WHEN ${gioHopLeMoi} AND ${gioMoi} < 24 THEN 1 ELSE 0 END) AS d24_dat,
         SUM(CASE WHEN ${gioHopLeMoi} THEN 1 ELSE 0 END) AS d24_tinh,
         SUM(CASE WHEN ${gioHopLeMoi} THEN ${gioMoi} ELSE 0 END) AS rtat_tong_gio,
         SUM(CASE WHEN ${gioHopLeMoi} THEN 1 ELSE 0 END) AS rtat_so_ca
       FROM case_hieu_luc c
       WHERE ${phamVi} AND c.thoi_gian_hoan_thanh >= ? AND c.thoi_gian_hoan_thanh < ?
       GROUP BY 1, 2, 3, 4`,
    )
    .bind(...loai.binds, dau, den)
    .all<Record<string, unknown>>();
  await ghiThayThang(db, "mt_kpi_ngay", ["ngay", "khu_vuc", "nganh", "nhan", "ca_dong", "sla_dat", "sla_tinh", "d24_dat", "d24_tinh", "rtat_tong_gio", "rtat_so_ca"], dau, sau, kpi);

  // "Hai long" KRF tai nha (muc 1 yeu cau "chi Hoa" 05/12 + bo sung 11/12) - theo NGAY DONG CA, GIONG
  // KHOI KPI tren (cung dieu kien khoang ngay) - KHONG phai ngay khao sat (da lam nham ban dau, sua
  // lai 2026-12-11 theo dung trang yeu cau goc). Chu he thong chot 2026-12-11 (lan 2): doc TRUC TIEP
  // case_khao_sat_hai_long_odoo bang cot pipeline da gui kem - "ngay_dong_ca" (migration 0196),
  // "vung", "nhan" (migration 0194) - KHONG JOIN case_hieu_luc/case_dvbh nua (tranh phai hoi them du
  // lieu tu bang/nguon khac). Danh doi: khong loc duoc phamVi (VN/luu tru/huy/3 khu vuc an) nhu khoi
  // kpi vi khong con truy cap case_dvbh o day - chap nhan duoc, pipeline Odoo da tu gioi han dung ca
  // KRF trong nuoc can khao sat truoc khi gui.
  const { results: haiLong } = await db
    .prepare(
      `SELECT substr(ngay_dong_ca, 1, 10) AS ngay, vung, nhan,
         SUM(CASE WHEN hai_long IN (${MUC_HAI_LONG.map(() => "?").join(", ")}) THEN 1 ELSE 0 END) AS hai_long,
         SUM(CASE WHEN hai_long IN (${MUC_DA_KHAO_SAT.map(() => "?").join(", ")}) THEN 1 ELSE 0 END) AS da_khao_sat
       FROM case_khao_sat_hai_long_odoo
       WHERE ngay_dong_ca >= ? AND ngay_dong_ca < ?
       GROUP BY 1, 2, 3`,
    )
    .bind(...MUC_HAI_LONG, ...MUC_DA_KHAO_SAT, dau, den)
    .all<Record<string, unknown>>();
  await ghiThayThang(db, "mt_hai_long_ngay", ["ngay", "khu_vuc", "nhan", "hai_long", "da_khao_sat"], dau, sau, haiLong.map((r) => ({ ...r, khu_vuc: r.vung })));

  // Hen 120' theo ca tiep nhan, gop theo (ngay, KTV, vung, nhan) 1 lan roi cong ra bang vung - 1 lan quet.
  const { results: tn } = await db
    .prepare(
      `SELECT substr(c.thoi_gian_cskh_tiep_nhan, 1, 10) AS ngay, COALESCE(${ktvHienThiSql("c.")}, '') AS ky_thuat_vien, c.khu_vuc AS khu_vuc, ${nhanExpr("c.")} AS nhan,
         COUNT(*) AS tiep_nhan,
         SUM(CASE WHEN c.loi_120p = 1 THEN 1 ELSE 0 END) AS nghi_ngo,
         SUM(CASE WHEN c.loi_120p = 1 THEN COALESCE(${GOI_HEN_TC}, 0) ELSE 0 END) AS goi_hen_tc
       FROM case_hieu_luc c
       WHERE ${phamVi} AND c.thoi_gian_cskh_tiep_nhan >= ? AND c.thoi_gian_cskh_tiep_nhan < ?
       GROUP BY 1, 2, 3, 4`,
    )
    .bind(...loai.binds, dau, den)
    .all<{ ngay: string; ky_thuat_vien: string; khu_vuc: string; nhan: string; tiep_nhan: number; nghi_ngo: number; goi_hen_tc: number }>();
  const vung = new Map<string, { ngay: string; khu_vuc: string; nhan: string; tiep_nhan: number; ktv_chu_dong: number; da_goi_hen: number }>();
  const ktv: Record<string, unknown>[] = [];
  for (const r of tn) {
    const chuDong = r.tiep_nhan - r.nghi_ngo;
    const k = `${r.ngay}\u001f${r.khu_vuc}\u001f${r.nhan}`;
    const v = vung.get(k) ?? { ngay: r.ngay, khu_vuc: r.khu_vuc, nhan: r.nhan, tiep_nhan: 0, ktv_chu_dong: 0, da_goi_hen: 0 };
    v.tiep_nhan += r.tiep_nhan;
    v.ktv_chu_dong += chuDong;
    v.da_goi_hen += chuDong + (Number(r.goi_hen_tc) || 0);
    vung.set(k, v);
    if (r.ky_thuat_vien) ktv.push({ ngay: r.ngay, ky_thuat_vien: r.ky_thuat_vien, khu_vuc: r.khu_vuc, nhan: r.nhan, tiep_nhan: r.tiep_nhan, ktv_chu_dong: chuDong });
  }
  await ghiThayThang(db, "mt_hen120_ngay", ["ngay", "khu_vuc", "nhan", "tiep_nhan", "ktv_chu_dong", "da_goi_hen"], dau, sau, [...vung.values()]);
  await ghiThayThang(db, "mt_ktv_ngay", ["ngay", "ky_thuat_vien", "khu_vuc", "nhan", "tiep_nhan", "ktv_chu_dong"], dau, sau, ktv);

  // svip_nskx (v1.803): ca NSKX (DK_NSKX cua QL NSKX, chi VN) tinh KPI, da hoan thanh, khong luu tru / huy, gio 0..8760 - theo NGAY HOAN THANH.
  // KHONG bo 3 khu vuc an khoi bao cao (giu dung pham vi QL NSKX - so mau cua Tro ly May tinh tren pham vi nay).
  // SVIP dat < 6h, VIP dat < 24h. Khung tiep nhan theo gio CSKH tiep nhan (truoc 16h / tu 16h).
  const { results: svip } = await db
    .prepare(
      `SELECT ngay, khu_vuc, tinh, ktv, loai, khung_tiep_nhan, COUNT(*) AS tong,
         SUM(CASE WHEN g < (CASE loai WHEN 'svip' THEN 6 ELSE 24 END) THEN 1 ELSE 0 END) AS dat,
         ${MOC_NSKX.map(([k, tu, toi]) => `SUM(CASE WHEN g >= ${tu} AND g < ${toi} THEN 1 ELSE 0 END) AS ${k}`).join(", ")},
         ROUND(SUM(g), 4) AS tong_gio
       FROM (SELECT substr(c.thoi_gian_hoan_thanh, 1, 10) AS ngay, COALESCE(c.khu_vuc, '') AS khu_vuc,
               COALESCE(NULLIF(TRIM(c.tinh_moi), ''), NULLIF(TRIM(c.tinh), ''), '') AS tinh, COALESCE(${ktvHienThiSql("c.")}, '') AS ktv,
               ${LOAI_NSKX} AS loai, CASE WHEN substr(c.thoi_gian_cskh_tiep_nhan, 12, 2) < '16' THEN 'truoc_16h' ELSE 'tu_16h' END AS khung_tiep_nhan,
               ${GIO_NSKX} AS g
             FROM case_hieu_luc c
             WHERE ${DK_NSKX} AND c.archived_at IS NULL AND c.huy_bo_at IS NULL AND c.tinh_vao_kpi = 1
               AND c.thoi_gian_hoan_thanh >= ? AND c.thoi_gian_hoan_thanh < ? AND c.thoi_gian_cskh_tiep_nhan IS NOT NULL)
       WHERE loai IS NOT NULL AND g >= 0 AND g < 8760
       GROUP BY 1, 2, 3, 4, 5, 6`,
    )
    .bind(dau, den)
    .all<Record<string, unknown>>();
  await ghiThayThang(db, "mt_svip_nskx_ngay", COT_SVIP_NSKX, dau, sau, svip);

  await db
    .prepare(
      `INSERT INTO mt_chot_thang (thang, chot_luc, den_ngay, ban) VALUES (?, ?, ?, ?)
       ON CONFLICT(thang) DO UPDATE SET chot_luc = excluded.chot_luc, den_ngay = excluded.den_ngay, ban = excluded.ban`,
    )
    .bind(thang, nowVN(), den, BAN_CHOT)
    .run();
  return { kpi: kpi.length, hen120: vung.size, ktv: ktv.length, svip_nskx: svip.length };
}

/** Cron 0h VN: thang cua hom qua TRUOC (quan trong nhat), roi thang truoc neu 3 ngay dau thang / chua tung chot. Moi thang try/catch rieng. */
export async function chotMucTieuDem(db: D1Database): Promise<void> {
  const homNay = nowVN().slice(0, 10);
  const homQua = new Date(Date.parse(`${homNay}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  const thangQua = homQua.slice(0, 7);
  const thangTruoc = new Date(Date.parse(`${thangQua}-01T00:00:00Z`) - 86_400_000).toISOString().slice(0, 7);
  const ds = [thangQua];
  const daChot = await db.prepare("SELECT 1 AS c FROM mt_chot_thang WHERE thang = ?").bind(thangTruoc).first();
  if (Number(homNay.slice(8, 10)) <= 3 || !daChot) ds.push(thangTruoc);
  for (const thang of ds) {
    try {
      const kq = await chotMucTieuThang(db, thang);
      console.log(`[muc-tieu-0h] chot ${thang}: kpi ${kq.kpi}, hen120 ${kq.hen120}, ktv ${kq.ktv}, svip_nskx ${kq.svip_nskx}`);
    } catch (err) {
      console.error(`[muc-tieu-0h] chot ${thang} loi:`, err instanceof Error ? err.message : String(err));
    }
  }
}

/** Thang trong [tu, den] (toi thang hien tai) CHUA tung chot -> chot ngay (v1.737, 2026-12-07: cron 0h chi chot thang cua hom qua + thang truoc nen
 * thang 10 tro ve truoc tra rong + tinh_luc null mai). Moi thang chi tinh 1 lan (lan goi dau, ~vai giay / thang); toi da 13 thang / lan goi. */
export async function chotThangThieu(db: D1Database, tu: string, den: string): Promise<void> {
  const thangNay = nowVN().slice(0, 7);
  const cuoi = den.slice(0, 7) < thangNay ? den.slice(0, 7) : thangNay;
  const ds: string[] = [];
  for (let t = tu.slice(0, 7); t <= cuoi && ds.length < 13; ) {
    ds.push(t);
    const [y, m] = t.split("-").map(Number);
    t = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  }
  if (!ds.length) return;
  // v1.803: thang chot ban cu (chua co khoi svip_nskx) coi nhu chua chot -> tinh lai 1 lan.
  const { results } = await db
    .prepare("SELECT thang FROM mt_chot_thang WHERE thang IN (SELECT value FROM json_each(?)) AND ban >= ?")
    .bind(JSON.stringify(ds), BAN_CHOT)
    .all<{ thang: string }>();
  const da = new Set(results.map((r) => r.thang));
  for (const thang of ds) if (!da.has(thang)) await chotMucTieuThang(db, thang);
}

// ---------------------------------------- doc cho cong ----------------------------------------
const KHU_VUC_GOP: Record<string, string> = {
  "(qlb2b.b2b-mb) Quản lý B2B Miền Nam": "(qlb2b.b2b-mn) Quản lý B2B Miền Nam",
  "(qlb2b.b2b-mb) Quản lý B2B Miền Bắc": "(qlb2b.b2b-mn) Quản lý B2B Miền Bắc",
};
const TEN_NGAN: Record<string, string> = {
  "(qldvbh.mb1) Quản lý khu vực MB1": "MB1", "(qldvbh.mb2) Quản lý khu vực MB2": "MB2", "(qldvbh.mb3) Quản lý khu vực MB3": "MB3",
  "(qldvbh.mn1) Quản lý khu vực MN1": "MN1", "(qldvbh.mn2) Quản lý khu vực MN2": "MN2", "(qldvbh.mn3) Quản lý khu vực MN3": "MN3",
  "(qlkddv.3t) Quản lý kinh doanh dịch vụ": "KDDV", "(qlb2b.b2b-mn) Quản lý B2B Miền Bắc": "B2B MB", "(qlb2b.b2b-mn) Quản lý B2B Miền Nam": "B2B MN",
  "Phòng bảo hành 3T miền Bắc": "SCVP MB", "Phòng bảo hành 3T miền Nam": "SCVP MN",
};
/** Vung tra ra: ten ngan (MB1...MN3, B2B MB/MN, KDDV, SCVP MB/MN); khu vuc la -> nguyen chuoi. 2 ma B2B cu / moi gop 1. */
const vungCua = (kv: string) => {
  const g = KHU_VUC_GOP[kv] ?? kv;
  return TEN_NGAN[g] ?? g;
};
const LOAI_KTV: Record<string, string> = { KTV: "KTV", CTV: "CTV", Tram: "Trạm" };

export const DINH_NGHIA_MUC_TIEU: Record<string, string> = {
  pham_vi: "Ca VN, khong tinh ca luu tru / huy, bo 3 khu vuc an khoi bao cao (KRF ban le, ĐMX CSKH, Ban nhap NSKX). Gop 2 ma B2B cu / moi.",
  nhan: "B2B = ca do B2B mo (ma ca co chu T) + ca doi tac co 'B2B'; con lai la KRF (ke ca ĐMX, hang khac).",
  nganh: "Lọc tổng (nhom san pham 'Lọc tổng', tach khoi Lọc nước) · Lọc nước · Điện lạnh · Gia dụng lớn · Gia dụng nhỏ · Năng lượng · Khác (khong ghi nganh).",
  kpi: "Ca dong (theo ngay hoan thanh) tinh KPI. SLA moi: dung han so voi moc SLA Odoo, gio lien 24/7 (ca khong co moc dung SLA cu). 24h moi: gio tiep nhan -> dong ca < 24 (gio lich). RTAT = rtat_tong_gio / rtat_so_ca (ca co gio hop le 0-8760).",
  hen_120: "Theo ngay CSKH tiep nhan. ktv_chu_dong = tiep nhan - ca nghi ngo loi 120' (dong 6 \"KTV chu dong 120'\"); da_goi_hen = ktv_chu_dong + ca nghi ngo goi duoc & KH xac nhan da hen (dong 6a).",
  ktv_chu_dong: "Nhu hen_120 theo tung KTV (truong ky_thuat_vien cua ca; ca co KTV cap 2 (ktv_trien_khai) khac tram -> ten \"<KTV cap 2> [ma tram]\", ma_ktv / loai theo KTV cap 2). loai tu danh ba KTV: KTV / CTV / Trạm (khong co trong danh ba -> null).",
  hai_long: "Khao sat hai long KRF tai nha, VN (B2B co nguon khac, khong tra o day). Nguon: pipeline Odoo OCRM (ocrm/survey.py), " +
    "gom theo NGAY DONG CA (thoi_gian_hoan_thanh, giong khoi kpi) trong [tu, den] - KHONG phai ngay khao sat. Tu so 'hai_long' = so ca " +
    "co ket qua 'Hài lòng' hoac 'Rất hài lòng' (KHONG gom 'Bình thường'). Mau so 'da_khao_sat' = so ca co 1 trong 5 muc danh gia thuc " +
    "(gom ca 'Bình thường' + 2 muc khong hai long), LOAI 2 ma 'khong khao sat duoc' (KTV khong tiep xuc truc tiep / KH tu choi danh gia). " +
    "Tra tu so/mau so tho, khong tra %.",
  ton: "So CHOT 08:00 sang ngay den cua Quan ly ton (web DVBH - Quan ly ton > Bao cao > 'Tồn theo nhãn KRF / B2B (chốt 08:00)'), cung 1 bang mt_ton_ngay nen API = web. " +
    "dang_mo = ca VN con ton luc 08:00 (= 'Tổng tồn'), bo luu tru / huy + khu vuc an khoi bao cao. ton_7_ngay = tuoi >= 7 ngay (tuoi tinh tu ngay tiep nhan toi 0h ngay chot; = 'Tồn trên 7 ngày'). " +
    "ton_cap_ceo = ca Canh bao ton Cap 2 (CEO) gop 5 chi tieu, 1 ca dem 1 lan (= 'CEO cần giải trình (cảnh báo cấp 2)'): ton > 20 ngay, KH VIP/S.VIP >= 4, Lọc tổng >= 5, " +
    "tranh chap chua xong >= 5, luong doi tra >= 10 - 2 chi tieu sau gom ca ca da dong nen ton_cap_ceo co the > dang_mo. Ngay den chua co so chot -> ton = null.",
  plp: "So lieu rieng cho PH (Philippines) - khac pham vi 'Ca VN' cua cac khoi kpi/hen_120/hai_long tren. 'h24_dc' (24h dieu chinh) = " +
    "cach tinh CU tu CRM (cot xu_ly_24h_bucket), co loai tru ca cham do KH hen lai - KHAC '24h moi' (khong loai tru gi) dung cho VN. " +
    "'hai_long'/'da_khao_sat' lay tu JSON khao_sat_odoo ghi luc import case thuong (cung bo ma danh gia, dinh nghia tu so/mau so nhu " +
    "khoi hai_long tren). Cung pham vi trang Tong quat: bo ca luu tru / huy + khu vuc an khoi bao cao (Retail). Gom theo ngay dong ca (thoi_gian_hoan_thanh) trong [tu, den], 1 so chung toan PH (khong chia theo vung).",
  svip_nskx: "Chi so NSKX-MK2027-23 'Tỷ lệ đạt VIP, SVIP ca của NSKX' (Giam doc chot 16/12/2026). Ca NSKX theo dinh nghia QL NSKX (doi tac NSKX / [NSKX], " +
    "hoac ten KH / mo ta co 'nskx'), chi VN, tinh KPI, da hoan thanh, khong luu tru / huy, gio xu ly hop le 0-8760. MOI DONG = 1 ngay hoan thanh (gio VN) x khu_vuc x tinh x ktv x loai x khung_tiep_nhan. " +
    "loai: svip = ngay mua trong 2 thang lich toi ngay CSKH tiep nhan, hoac nhom KH co 'SVIP' / 'S.VIP'; vip = nhom KH co 'VIP' ma khong phai svip. " +
    "Gio xu ly = gio lich lien tuc tu 'Thoi gian CSKH tiep nhan' den 'Thoi gian hoan thanh' (ca ngoai gio, khong tru gi). dat: svip < 6 gio, vip < 24 gio. " +
    "khung_tiep_nhan: truoc_16h | tu_16h theo gio CSKH tiep nhan. g_*: so ca theo moc gio [duoi 4, 4-6, 6-8, 8-12, 12-24, tren 24). tong_gio = tong gio xu ly. " +
    "tinh = tinh moi, khong co thi tinh cu. ktv = ten KTV hien thi nhu QL NSKX.",
};

const THANG_RE = /^\d{4}-\d{2}-\d{2}$/;
export const NGAY_HOP_LE = (s: string) => {
  if (!THANG_RE.test(s)) return false;
  const ngay = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(ngay.getTime()) && ngay.toISOString().slice(0, 10) === s;
};

/** Cong so trong [tu, den] (ca 2 dau, "YYYY-MM-DD"). */
export async function docMucTieuBaoHanh(db: D1Database, tu: string, den: string, mauMucTieu = false) {
  const denSau = new Date(Date.parse(`${den}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  // PLP (v1.782): cung pham vi trang Tong quat (buildDashboardFilterClause) - bo luu tru + 4 khu vuc an khoi bao cao (ke ca "Retail" cua PH,
  // chu he thong chot 08/12) -> so 24h dieu chinh khop web (Tong quat, phạm vi PH, che do SLA "Cũ").
  const loaiPh = khuVucReportExclusionClause("khu_vuc");
  const [kpiQ, henQ, ktvQ, chotQ, danhBa, haiLongQ, plpQ, tonQ, svipQ] = await db.batch([
    db.prepare(
      `SELECT khu_vuc, nganh, nhan, SUM(ca_dong) ca_dong, SUM(sla_dat) sla_dat, SUM(sla_tinh) sla_tinh, SUM(d24_dat) d24_dat, SUM(d24_tinh) d24_tinh,
         SUM(rtat_tong_gio) rtat_tong_gio, SUM(rtat_so_ca) rtat_so_ca
       FROM mt_kpi_ngay WHERE ngay >= ? AND ngay < ? GROUP BY 1, 2, 3`,
    ).bind(tu, denSau),
    db.prepare(
      `SELECT khu_vuc, nhan, SUM(tiep_nhan) tiep_nhan, SUM(ktv_chu_dong) ktv_chu_dong, SUM(da_goi_hen) da_goi_hen
       FROM mt_hen120_ngay WHERE ngay >= ? AND ngay < ? GROUP BY 1, 2`,
    ).bind(tu, denSau),
    db.prepare(
      `SELECT ky_thuat_vien, khu_vuc, nhan, SUM(tiep_nhan) tiep_nhan, SUM(ktv_chu_dong) ktv_chu_dong
       FROM mt_ktv_ngay WHERE ngay >= ? AND ngay < ? GROUP BY 1, 2, 3`,
    ).bind(tu, denSau),
    db.prepare("SELECT MAX(chot_luc) chot_luc, MAX(den_ngay) den_ngay FROM mt_chot_thang WHERE thang BETWEEN ? AND ?")
      .bind(tu.slice(0, 7), den.slice(0, 7)),
    db.prepare("SELECT ma_ktv, vai_tro_ktv FROM ktv_lien_he"),
    // "Hai long" KRF tai nha - doc tu mt_hai_long_ngay (chot theo NGAY DONG CA, giong khoi kpi; xem
    // chotMucTieuThang) - chi can nhan='KRF' (B2B co nguon rieng, khong tra o day).
    db.prepare(
      `SELECT khu_vuc, SUM(hai_long) hai_long, SUM(da_khao_sat) da_khao_sat
       FROM mt_hai_long_ngay WHERE ngay >= ? AND ngay < ? AND nhan = 'KRF' GROUP BY khu_vuc`,
    ).bind(tu, denSau),
    // "PLP" = PH (Philippines, chu he thong chot 2026-12-11) - KHONG qua pipeline/bang rieng nhu KRF
    // VN, doc truc tiep case_hieu_luc (943 ca PH thuc te, 746 co khao_sat_odoo). "24h dieu chinh" =
    // cach tinh CU (bucket "xu_ly_24h_bucket" tu CRM, co loai tru ca KH hen lai - KHAC "24h moi" cua
    // khoi kpi VN khong loai tru gi, xem dashboardCompute.ts). "hai_long" lay tu JSON khao_sat_odoo
    // (migration 0155, cung 1 bo ma danh muc voi case_khao_sat_hai_long_odoo). 1 object, khong chia
    // theo vung (dung theo mau JSON tren trang yeu cau goc).
    db.prepare(
      `SELECT
         SUM(CASE WHEN tinh_vao_kpi = 1 AND xu_ly_24h_bucket = '0. Dưới 24h' THEN 1 ELSE 0 END) AS h24_dc_dat,
         SUM(CASE WHEN tinh_vao_kpi = 1 AND xu_ly_24h_bucket IS NOT NULL THEN 1 ELSE 0 END) AS h24_dc_tinh,
         SUM(CASE WHEN json_extract(khao_sat_odoo, '$.hai_long') IN (${MUC_HAI_LONG.map(() => "?").join(", ")}) THEN 1 ELSE 0 END) AS hai_long,
         SUM(CASE WHEN json_extract(khao_sat_odoo, '$.hai_long') IN (${MUC_DA_KHAO_SAT.map(() => "?").join(", ")}) THEN 1 ELSE 0 END) AS da_khao_sat
       FROM case_hieu_luc
       WHERE quoc_gia = 'PH' AND archived_at IS NULL AND thoi_gian_hoan_thanh >= ? AND thoi_gian_hoan_thanh < ?${loaiPh.sql}`,
    ).bind(...MUC_HAI_LONG, ...MUC_DA_KHAO_SAT, tu, denSau, ...loaiPh.binds),
    // Ton (v1.783): doc so chot 08:00 ngay den (mt_ton_ngay, ghi o lib/chotTon.ts ghiTonTheoNhan) - CUNG nguon voi web Quan ly ton.
    db.prepare("SELECT khu_vuc, nhan, dang_mo, ton_7_ngay, ton_cap_ceo FROM mt_ton_ngay WHERE ngay = ? AND quoc_gia = 'VN'").bind(den),
    // svip_nskx (v1.803): tra tung dong theo ngay (khong cong gop ngay) - App Muc tieu tu gom.
    db.prepare(`SELECT ${COT_SVIP_NSKX.join(", ")} FROM mt_svip_nskx_ngay WHERE ngay >= ? AND ngay < ? ORDER BY ngay, khu_vuc, tinh, ktv, loai, khung_tiep_nhan`).bind(tu, denSau),
  ]);
  type R = Record<string, number | string | null>;
  const congTheo = <T extends R>(rows: T[], khoa: (r: T) => string, so: string[], dau: (r: T) => R) => {
    const m = new Map<string, R>();
    for (const r of rows) {
      const k = khoa(r);
      const o = m.get(k) ?? { ...dau(r), ...Object.fromEntries(so.map((s) => [s, 0])) };
      for (const s of so) o[s] = (Number(o[s]) || 0) + (Number(r[s]) || 0);
      m.set(k, o);
    }
    return [...m.values()];
  };
  const kpiRows = kpiQ.results as R[];
  const henRows = henQ.results as R[];
  const ktvRows = ktvQ.results as R[];
  const docVung = (khuVuc: R[string]) => {
    const vung = vungCua(String(khuVuc));
    return mauMucTieu ? MA_VUNG_MUC_TIEU.get(vung) ?? "KHAC" : vung;
  };
  const loaiTheoMa = new Map((danhBa.results as { ma_ktv: string; vai_tro_ktv: string | null }[]).map((r) => [r.ma_ktv, r.vai_tro_ktv]));
  const SO_KPI = ["ca_dong", "sla_dat", "sla_tinh", "d24_dat", "d24_tinh", "rtat_tong_gio", "rtat_so_ca"];
  const kpi = congTheo(kpiRows, (r) => `${docVung(r.khu_vuc)}\u001f${r.nganh}\u001f${r.nhan}`, SO_KPI, (r) => ({ vung: docVung(r.khu_vuc), nganh: r.nganh, nhan: r.nhan }))
    .map((r): R => ({ ...r, rtat_tong_gio: Math.round(Number(r.rtat_tong_gio) * 100) / 100 }));
  const hen = congTheo(henRows, (r) => `${docVung(r.khu_vuc)}\u001f${r.nhan}`, ["tiep_nhan", "ktv_chu_dong", "da_goi_hen"], (r) => ({ vung: docVung(r.khu_vuc), nhan: r.nhan }));
  const ktv = congTheo(
    ktvRows,
    (r) => `${r.ky_thuat_vien}\u001f${docVung(r.khu_vuc)}\u001f${r.nhan}`,
    ["tiep_nhan", "ktv_chu_dong"],
    (r) => {
      // v1.736: ky_thuat_vien = ten hien thi "<KTV cap 2> [ma tram]" (lib/ktvHienThi.ts) - ma_ktv / loai theo KTV cap 2, ten giu hau to tram.
      const chuoi = String(r.ky_thuat_vien);
      const { goc, hauTo } = tachHauToTram(chuoi);
      const ma = extractMaKtv(goc);
      const vt = ma ? loaiTheoMa.get(ma) : undefined;
      return { ma_ktv: ma, ten: (goc.replace(/^\([^)]*\)\s*/, "").trim() || goc) + hauTo, loai: vt ? (LOAI_KTV[vt] ?? vt) : null, vung: docVung(r.khu_vuc), nhan: r.nhan };
    },
  );
  const chot = (chotQ.results[0] ?? {}) as { chot_luc?: string | null; den_ngay?: string | null };
  const haiLongRows = haiLongQ.results as { khu_vuc: string; hai_long: number; da_khao_sat: number }[];
  const haiLong = congTheo(haiLongRows, (r) => docVung(r.khu_vuc), ["hai_long", "da_khao_sat"], (r) => ({ vung: docVung(r.khu_vuc), nhan: "KRF" }));
  const tonRows = tonQ.results as R[];
  const ton = tonRows.length === 0 ? null : congTheo(tonRows, (r) => `${docVung(r.khu_vuc)}\u001f${r.nhan}`, ["ton_7_ngay", "ton_cap_ceo", "dang_mo"], (r) => ({ vung: docVung(r.khu_vuc), nhan: r.nhan }));
  return {
    tu,
    den,
    chot_luc: chot.chot_luc ?? null,
    so_lieu_den_het_ngay: chot.den_ngay ? new Date(Date.parse(`${chot.den_ngay}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10) : null,
    dinh_nghia: DINH_NGHIA_MUC_TIEU,
    kpi,
    hen_120: hen,
    ktv_chu_dong: ktv,
    hai_long: haiLong,
    ton,
    // Muc 3 "chi Hoa" yeu cau (PLP: 24h dieu chinh, hai long KH) - chu he thong chot 2026-12-11:
    // "PLP" = quoc_gia "PH" (Philippines, da kich hoat - migration 0148/0149, 943 ca thuc te).
    // "24h dieu chinh" = cach tinh CU (xu_ly_24h_bucket tu CRM, co loai tru KH hen lai) - xem query o tren.
    plp: (plpQ.results[0] ?? { h24_dc_dat: 0, h24_dc_tinh: 0, hai_long: 0, da_khao_sat: 0 }) as {
      h24_dc_dat: number; h24_dc_tinh: number; hai_long: number; da_khao_sat: number;
    },
    // Khu vuc tra ten ngan (MB1..MN3, KDDV, B2B MB...) o ca 2 dinh dang; khu vuc la giu nguyen chuoi. tong_gio lam tron 2 so.
    svip_nskx: (svipQ.results as R[]).map((r) => ({ ...r, khu_vuc: vungCua(String(r.khu_vuc)), tong_gio: Math.round(Number(r.tong_gio) * 100) / 100 })),
  };
}

const MA_NGANH_MUC_TIEU: Record<string, string> = {
  "Lọc tổng": "loc_tong",
  "Lọc nước": "loc_nuoc",
  "Điện lạnh": "dien_lanh",
  "Gia dụng lớn": "gia_dung_lon",
  "Gia dụng nhỏ": "gia_dung_nho",
  "Năng lượng": "nang_luong",
  Khác: "khac",
};

const MA_VUNG_MUC_TIEU = new Map([
  ...["MB1", "MB2", "MB3", "MN1", "MN2", "MN3", "KDDV"].map((ma): [string, string] => [ma, ma]),
  ["B2B MB", "B2B-MB"], ["B2B MN", "B2B-MN"],
]);

export function dinhDangMucTieuBaoHanh(so: Awaited<ReturnType<typeof docMucTieuBaoHanh>>) {
  return {
    tu: so.tu,
    den: so.den,
    tinh_luc: so.chot_luc ? `${so.chot_luc.replace(" ", "T")}+07:00` : null,
    so_lieu_den_het_ngay: so.so_lieu_den_het_ngay,
    kpi: so.kpi.map(({ nganh, d24_dat, d24_tinh, ...dem }) => ({
      ...dem, nganh: MA_NGANH_MUC_TIEU[String(nganh)] ?? "khac",
      h24_dat: d24_dat, h24_tinh: d24_tinh,
    })),
    hen_120: so.hen_120.map(({ ktv_chu_dong, ...dem }) => ({
      ...dem, chu_dong: ktv_chu_dong,
    })),
    ktv_chu_dong: so.ktv_chu_dong.map(({ loai, ktv_chu_dong, ...dem }) => ({
      ...dem, loai: loai === "Trạm" ? "Tram" : loai, chu_dong: ktv_chu_dong,
    })),
    hai_long: so.hai_long,
    ton: so.ton,
    plp: so.plp,
    svip_nskx: so.svip_nskx,
    dinh_nghia: {
      ...so.dinh_nghia,
      nganh: "loc_tong (nhom san pham 'Lọc tổng', tach khoi loc_nuoc) | loc_nuoc | dien_lanh | gia_dung_lon | gia_dung_nho | nang_luong | khac.",
      vung: "MB1 MB2 MB3 MN1 MN2 MN3, B2B-MB, B2B-MN, KDDV; khu vuc khac (vd SCVP) gop KHAC.",
    },
  };
}
