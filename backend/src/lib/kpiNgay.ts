/**
 * KPI chot theo ngay x khu vuc x nhom ca cho he thong Giam doc (2026-12-05) - bang kpi_ngay_khu_vuc + kpi_chot_thang (migration 0189).
 * Chu he thong chot: "tôi cần 1 API để bên hệ thống của giám đốc gọi và kéo tất cả các thông tin báo cáo này"; ky = luy ke thang + so tung
 * ngay; chot 0 gio moi ngay; chi so lieu theo khu vuc (khong danh sach chi tiet); ton CEO / ton >= 7 ngay = so chot 08:00 gan nhat.
 *
 * chotKpiThang(): tinh lai CA THANG (tu ngay 1 den het hom qua), xoa + ghi lai cac dong cua thang. Cron 0h VN goi cho thang cua hom qua
 * (ngay 1 thi la thang truoc) va 3 ngay dau thang tinh them thang truoc (du lieu ve muon). Pipeline import chay 7h/9h/13h/15h nen luc 0h
 * chua co ca dong sau 15h hom qua - dem sau tinh lai ca thang nen so hom qua duoc bu du.
 * Cong thuc GIONG man goc: 24h / SLA / RTAT = "Báo cáo theo ngành" (dashboardCompute.ts computeBaoCaoNganh, ca dong theo ngay hoan thanh);
 * hen 120' = Quan ly khao sat (survey.ts khoi 1 + 3, ca theo ngay CSKH tiep nhan); khieu nai 48h = tab Khieu nai (lib/khieuNaiCa.ts).
 * Doc D1: 3 cau GROUP BY / thang (~vai chuc nghin dong quet) 1 lan / dem - trong ngan sach (CLAUDE.md luat 8).
 */
import { nowVN } from "./vnTime";
import { khuVucReportExclusionClause } from "./filterParams";
import { nhomCaExpr } from "./phanLoaiCa";
import { DUNG_HAN_MOI_EXPR, GIO_HOP_LE_MOI, GIO_XU_LY_MOI_EXPR } from "./dashboardCompute";

export const KHU_VUC_CHUA_LIEN_KET = "(Chưa liên kết ca DVBH)";

const COT_SO = [
  "ca_dong", "d24_cu", "m24_cu", "d24_moi", "m24_moi", "sla_ok_cu", "sla_tinh_cu", "sla_ok_moi", "sla_tinh_moi",
  "gio_cu", "co_gio_cu", "gio_moi", "co_gio_moi", "tiep_nhan", "nghi_ngo_120p", "goi_hen_120p", "kn_ket_thuc", "kn_xong_48h",
] as const;
export type CotSo = (typeof COT_SO)[number];
export type BoSo = Record<CotSo, number>;
const boSoRong = (): BoSo => Object.fromEntries(COT_SO.map((k) => [k, 0])) as BoSo;

/** "YYYY-MM" -> [ngay 1, ngay 1 thang sau) dang "YYYY-MM-DD". */
function bienThang(thang: string): { dau: string; sau: string } {
  const [y, m] = thang.split("-").map(Number);
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  return { dau: `${thang}-01`, sau: `${ny}-${String(nm).padStart(2, "0")}-01` };
}

export async function chotKpiThang(db: D1Database, thang: string): Promise<{ so_dong: number }> {
  const { dau, sau } = bienThang(thang);
  // Chi tinh toi het hom qua (gio VN) - moc chot 0h.
  const homNay = nowVN().slice(0, 10);
  const den = sau < homNay ? sau : homNay;
  const loaiKv = khuVucReportExclusionClause("khu_vuc");
  const loaiKvC = khuVucReportExclusionClause("c.khu_vuc");
  const gioHopLeCu = "tinh_vao_kpi = 1 AND thoi_gian_hoan_thanh IS NOT NULL AND so_gio_xu_ly >= 0 AND so_gio_xu_ly < 8760";

  const bo = new Map<string, BoSo>();
  const cong = (ngay: string, kv: string, nhom: string, so: Record<string, unknown>) => {
    const k = `${ngay}\u001f${kv}\u001f${nhom}`;
    const o = bo.get(k) ?? boSoRong();
    for (const c of COT_SO) if (c in so) o[c] += Number(so[c]) || 0;
    bo.set(k, o);
  };

  // (1) Ca dong trong ngay (theo ngay hoan thanh) - cung bieu thuc computeBaoCaoNganh.
  const { results: dong } = await db
    .prepare(
      `SELECT substr(thoi_gian_hoan_thanh, 1, 10) AS ngay, khu_vuc, ${nhomCaExpr()} AS nhom_ca,
         SUM(CASE WHEN tinh_vao_kpi = 1 THEN 1 ELSE 0 END) AS ca_dong,
         SUM(CASE WHEN tinh_vao_kpi = 1 AND xu_ly_24h_bucket = '0. Dưới 24h' THEN 1 ELSE 0 END) AS d24_cu,
         SUM(CASE WHEN tinh_vao_kpi = 1 AND xu_ly_24h_bucket IS NOT NULL THEN 1 ELSE 0 END) AS m24_cu,
         SUM(CASE WHEN ${GIO_HOP_LE_MOI} AND ${GIO_XU_LY_MOI_EXPR} < 24 THEN 1 ELSE 0 END) AS d24_moi,
         SUM(CASE WHEN ${GIO_HOP_LE_MOI} THEN 1 ELSE 0 END) AS m24_moi,
         SUM(CASE WHEN tinh_vao_kpi = 1 AND dung_han = 'Đúng hạn' THEN 1 ELSE 0 END) AS sla_ok_cu,
         SUM(CASE WHEN tinh_vao_kpi = 1 AND dung_han IS NOT NULL THEN 1 ELSE 0 END) AS sla_tinh_cu,
         SUM(CASE WHEN tinh_vao_kpi = 1 AND ${DUNG_HAN_MOI_EXPR} = 'Đúng hạn' THEN 1 ELSE 0 END) AS sla_ok_moi,
         SUM(CASE WHEN tinh_vao_kpi = 1 AND ${DUNG_HAN_MOI_EXPR} IS NOT NULL THEN 1 ELSE 0 END) AS sla_tinh_moi,
         SUM(CASE WHEN ${gioHopLeCu} THEN so_gio_xu_ly ELSE 0 END) AS gio_cu,
         SUM(CASE WHEN ${gioHopLeCu} THEN 1 ELSE 0 END) AS co_gio_cu,
         SUM(CASE WHEN ${GIO_HOP_LE_MOI} THEN ${GIO_XU_LY_MOI_EXPR} ELSE 0 END) AS gio_moi,
         SUM(CASE WHEN ${GIO_HOP_LE_MOI} THEN 1 ELSE 0 END) AS co_gio_moi
       FROM case_hieu_luc
       WHERE archived_at IS NULL AND huy_bo_at IS NULL AND khu_vuc IS NOT NULL
         AND thoi_gian_hoan_thanh >= ? AND thoi_gian_hoan_thanh < ?${loaiKv.sql}
       GROUP BY 1, 2, 3`,
    )
    .bind(dau, den, ...loaiKv.binds)
    .all<{ ngay: string; khu_vuc: string; nhom_ca: string } & Record<string, number>>();
  for (const r of dong) cong(r.ngay, r.khu_vuc, r.nhom_ca, r);

  // (2) Ca tiep nhan trong ngay - hen 120' (cung dinh nghia Quan ly khao sat: nghi ngo 120' = co loi_120p; goi hen thanh cong = dong vi_pham
  // "Loi 120 phut" moi nhat cua ca co cuoc goi "Liên hệ thành công" + "Da hen KH").
  const { results: tiepNhan } = await db
    .prepare(
      `SELECT substr(c.thoi_gian_cskh_tiep_nhan, 1, 10) AS ngay, c.khu_vuc AS khu_vuc, ${nhomCaExpr("c.")} AS nhom_ca,
         COUNT(*) AS tiep_nhan,
         SUM(CASE WHEN c.loi_120p = 1 THEN 1 ELSE 0 END) AS nghi_ngo_120p,
         SUM(CASE WHEN c.loi_120p = 1 AND v120.id IS NOT NULL AND kq120.ket_qua_cuoc_goi = 'Liên hệ thành công' AND kq120.da_hen_kh = 'Da hen KH' THEN 1 ELSE 0 END) AS goi_hen_120p
       FROM case_hieu_luc c
       LEFT JOIN vi_pham v120 ON v120.id = (
         SELECT v.id FROM vi_pham v WHERE v.case_id = c.id AND v.loai_loi = 'Loi 120 phut' ORDER BY v.ngay_ghi_nhan DESC, v.id DESC LIMIT 1
       )
       LEFT JOIN ket_qua_goi kq120 ON kq120.id = v120.ket_qua_goi_id
       WHERE c.archived_at IS NULL AND c.huy_bo_at IS NULL AND c.khu_vuc IS NOT NULL
         AND c.thoi_gian_cskh_tiep_nhan >= ? AND c.thoi_gian_cskh_tiep_nhan < ?${loaiKvC.sql}
       GROUP BY 1, 2, 3`,
    )
    .bind(dau, den, ...loaiKvC.binds)
    .all<{ ngay: string; khu_vuc: string; nhom_ca: string } & Record<string, number>>();
  for (const r of tiepNhan) cong(r.ngay, r.khu_vuc, r.nhom_ca, r);

  // (3) Khieu nai ket thuc trong ngay (bang khieu_nai_ca - App Khieu nai day sang).
  const { results: kn } = await db
    .prepare(
      `SELECT substr(k.ngay_ket_thuc, 1, 10) AS ngay, COALESCE(c.khu_vuc, '${KHU_VUC_CHUA_LIEN_KET}') AS khu_vuc,
         CASE WHEN c.id IS NOT NULL THEN ${nhomCaExpr("c.")} ELSE '—' END AS nhom_ca,
         COUNT(*) AS kn_ket_thuc,
         SUM(CASE WHEN julianday(k.ngay_ket_thuc) - julianday(k.ngay_tiep_nhan) <= 2 THEN 1 ELSE 0 END) AS kn_xong_48h
       FROM khieu_nai_ca k LEFT JOIN case_dvbh c ON c.id = k.case_id
       WHERE k.trang_thai = 'Da ket thuc' AND k.ngay_ket_thuc >= ? AND k.ngay_ket_thuc < ?
       GROUP BY 1, 2, 3`,
    )
    .bind(dau, den)
    .all<{ ngay: string; khu_vuc: string; nhom_ca: string } & Record<string, number>>();
  for (const r of kn) cong(r.ngay, r.khu_vuc, r.nhom_ca, r);

  const ghi = db.prepare(
    `INSERT INTO kpi_ngay_khu_vuc (ngay, khu_vuc, nhom_ca, ${COT_SO.join(", ")}) VALUES (?, ?, ?, ${COT_SO.map(() => "?").join(", ")})`,
  );
  const lenh: D1PreparedStatement[] = [db.prepare("DELETE FROM kpi_ngay_khu_vuc WHERE ngay >= ? AND ngay < ?").bind(dau, sau)];
  for (const [k, o] of bo) {
    const [ngay, kv, nhom] = k.split("\u001f");
    lenh.push(ghi.bind(ngay, kv, nhom, ...COT_SO.map((c) => o[c])));
  }
  // Xoa + ghi trong CUNG 1 batch dau (giao dich) - lo sau chi ghi them; that bai giua chung -> lan chot sau ghi lai ca thang.
  for (let i = 0; i < lenh.length; i += 100) await db.batch(lenh.slice(i, i + 100));

  const ton = await docTonChot0800(db);
  await db
    .prepare(
      `INSERT INTO kpi_chot_thang (thang, chot_luc, den_ngay, ton_json) VALUES (?, ?, ?, ?)
       ON CONFLICT(thang) DO UPDATE SET chot_luc = excluded.chot_luc, den_ngay = excluded.den_ngay, ton_json = excluded.ton_json`,
    )
    .bind(thang, nowVN(), den, JSON.stringify(ton))
    .run();
  return { so_dong: bo.size };
}

export interface TonKhuVuc {
  tong_ton: number;
  ton_7_ngay: number;
  ceo_ton_20_ngay: number;
  ceo_vip_svip_7_ngay: number;
  ceo_loc_tong_5_ngay: number;
  ceo_tranh_chap_5_ngay: number;
  ceo_luong_doi_tra_10_ngay: number;
}
export interface TonChot {
  ngay_chot_ton: string | null;
  ngay_chot_ceo: string | null;
  theo_khu_vuc: Record<string, TonKhuVuc>;
}

/** So ton chot 08:00 gan nhat: ton >= 7 ngay tu so chot "khac|all" (lib/chotTon.ts khuVucReportRows), 5 chi tieu Cap 2 (CEO) tu
 * canh_bao_ton_daily_log. 2 dong / 1 bang, doc theo PK. */
export async function docTonChot0800(db: D1Database): Promise<TonChot> {
  const out: TonChot = { ngay_chot_ton: null, ngay_chot_ceo: null, theo_khu_vuc: {} };
  const rong = (): TonKhuVuc => ({ tong_ton: 0, ton_7_ngay: 0, ceo_ton_20_ngay: 0, ceo_vip_svip_7_ngay: 0, ceo_loc_tong_5_ngay: 0, ceo_tranh_chap_5_ngay: 0, ceo_luong_doi_tra_10_ngay: 0 });
  const snap = await db
    .prepare(
      `SELECT ngay, json_extract(payload, '$.khuVucReportRows') AS kv FROM daily_snapshot
       WHERE scope_key = 'khac|all' AND json_extract(payload, '$.khuVucReportRows') IS NOT NULL ORDER BY ngay DESC LIMIT 1`,
    )
    .first<{ ngay: string; kv: string }>();
  if (snap) {
    out.ngay_chot_ton = snap.ngay;
    const kv = JSON.parse(snap.kv) as Record<string, { tong_ton?: number; tren_7?: number }>;
    for (const [k, v] of Object.entries(kv)) {
      const o = (out.theo_khu_vuc[k] ??= rong());
      o.tong_ton += v.tong_ton ?? 0;
      o.ton_7_ngay += v.tren_7 ?? 0;
    }
  }
  const { results } = await db
    .prepare(
      `SELECT ngay, khu_vuc, ton_20_ngay, vip_svip_7_ngay, loc_tong_5_ngay, tranh_chap_5_ngay, luong_doi_tra_10_ngay
       FROM canh_bao_ton_daily_log WHERE ngay = (SELECT MAX(ngay) FROM canh_bao_ton_daily_log)`,
    )
    .all<{ ngay: string; khu_vuc: string } & Record<string, number | null>>();
  for (const r of results) {
    out.ngay_chot_ceo = r.ngay;
    const o = (out.theo_khu_vuc[r.khu_vuc] ??= rong());
    o.ceo_ton_20_ngay += r.ton_20_ngay ?? 0;
    o.ceo_vip_svip_7_ngay += r.vip_svip_7_ngay ?? 0;
    o.ceo_loc_tong_5_ngay += r.loc_tong_5_ngay ?? 0;
    o.ceo_tranh_chap_5_ngay += r.tranh_chap_5_ngay ?? 0;
    o.ceo_luong_doi_tra_10_ngay += r.luong_doi_tra_10_ngay ?? 0;
  }
  return out;
}

/** Cron 0h VN: chot thang cua hom qua; thang truoc thi chot them trong 3 ngay dau thang (du lieu ve muon) HOAC khi chua tung chot
 * (lan chay dau tien sau deploy -> co luon so thang truoc). */
export async function chotKpiDem(db: D1Database): Promise<void> {
  const homNay = nowVN().slice(0, 10);
  const homQua = new Date(Date.parse(`${homNay}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  const thangQua = homQua.slice(0, 7);
  const ds = new Set([thangQua]);
  const thangTruoc = new Date(Date.parse(`${thangQua}-01T00:00:00Z`) - 86_400_000).toISOString().slice(0, 7);
  const chuaChot = !(await db.prepare("SELECT 1 AS c FROM kpi_chot_thang WHERE thang = ?").bind(thangTruoc).first());
  if (Number(homNay.slice(8, 10)) <= 3 || chuaChot) ds.add(thangTruoc);
  for (const thang of [...ds].sort()) {
    const kq = await chotKpiThang(db, thang);
    console.log(`[kpi-0h] chot ${thang}: ${kq.so_dong} dong`);
  }
}

// ---------------------------------------- doc cho API ----------------------------------------
// Gop 2 ma B2B cu / moi ve 1 (giong frontend lib/khuVucShortLabel.ts KHU_VUC_GOP) + ten ngan hien thi.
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
const THU_TU = ["MB1", "MB2", "MB3", "MN1", "MN2", "MN3", "B2B MB", "B2B MN", "KDDV", "SCVP MB", "SCVP MN"];
const gop = (kv: string) => KHU_VUC_GOP[kv] ?? kv;
const tenNgan = (kv: string) => TEN_NGAN[kv] ?? kv;

const tyLe = (tu: number, mau: number) => (mau ? Math.round((tu / mau) * 10000) / 100 : null);
const tb = (tong: number, so: number) => (so ? Math.round((tong / so) * 100) / 100 : null);

/** Bo chi so (tu so / mau so / ty le %) tu 1 bo so cong don. */
export function chiSo(o: BoSo) {
  return {
    so_ca_dong_tinh_kpi: o.ca_dong,
    ty_le_24h: {
      cu: { tu_so: o.d24_cu, mau_so: o.m24_cu, ty_le: tyLe(o.d24_cu, o.m24_cu) },
      moi: { tu_so: o.d24_moi, mau_so: o.m24_moi, ty_le: tyLe(o.d24_moi, o.m24_moi) },
    },
    ty_le_sla: {
      cu: { tu_so: o.sla_ok_cu, mau_so: o.sla_tinh_cu, ty_le: tyLe(o.sla_ok_cu, o.sla_tinh_cu) },
      moi: { tu_so: o.sla_ok_moi, mau_so: o.sla_tinh_moi, ty_le: tyLe(o.sla_ok_moi, o.sla_tinh_moi) },
    },
    rtat_gio: {
      cu: { tong_gio: Math.round(o.gio_cu * 100) / 100, so_ca: o.co_gio_cu, trung_binh: tb(o.gio_cu, o.co_gio_cu) },
      moi: { tong_gio: Math.round(o.gio_moi * 100) / 100, so_ca: o.co_gio_moi, trung_binh: tb(o.gio_moi, o.co_gio_moi) },
    },
    hen_120_phut: {
      so_ca_tiep_nhan: o.tiep_nhan,
      ktv_chu_dong: { tu_so: o.tiep_nhan - o.nghi_ngo_120p, mau_so: o.tiep_nhan, ty_le: tyLe(o.tiep_nhan - o.nghi_ngo_120p, o.tiep_nhan) },
      da_goi_hen: {
        tu_so: o.tiep_nhan - (o.nghi_ngo_120p - o.goi_hen_120p),
        mau_so: o.tiep_nhan,
        ty_le: tyLe(o.tiep_nhan - (o.nghi_ngo_120p - o.goi_hen_120p), o.tiep_nhan),
      },
    },
    khieu_nai_xong_48h: { tu_so: o.kn_xong_48h, mau_so: o.kn_ket_thuc, ty_le: tyLe(o.kn_xong_48h, o.kn_ket_thuc) },
    hai_long: null as null,
  };
}

const congBo = (a: BoSo, b: BoSo) => {
  for (const c of COT_SO) a[c] += b[c];
};

export interface KpiThangApi {
  thang: string;
  da_chot: boolean;
  chot_luc: string | null;
  so_lieu_den_ngay: string | null;
  dinh_nghia: Record<string, string>;
  toan_bo: ReturnType<typeof tongKhuVuc>;
  khu_vuc: ReturnType<typeof tongKhuVuc>[];
}

function tongKhuVuc(ma: string, ten: string, theoNgay: Map<string, Map<string, BoSo>>, ton: TonKhuVuc | null) {
  const thang = boSoRong();
  const theoNhom = new Map<string, BoSo>();
  const ngay: { ngay: string; chi_so: ReturnType<typeof chiSo>; theo_nhom_ca: Record<string, ReturnType<typeof chiSo>> }[] = [];
  for (const [d, nhoms] of [...theoNgay].sort(([a], [b]) => a.localeCompare(b))) {
    const ngayTong = boSoRong();
    const ngayNhom: Record<string, ReturnType<typeof chiSo>> = {};
    for (const [nhom, o] of nhoms) {
      congBo(ngayTong, o);
      ngayNhom[nhom] = chiSo(o);
      const n = theoNhom.get(nhom) ?? boSoRong();
      congBo(n, o);
      theoNhom.set(nhom, n);
    }
    congBo(thang, ngayTong);
    ngay.push({ ngay: d, chi_so: chiSo(ngayTong), theo_nhom_ca: ngayNhom });
  }
  return {
    khu_vuc: ma,
    ten_ngan: ten,
    luy_ke_thang: chiSo(thang),
    luy_ke_thang_theo_nhom_ca: Object.fromEntries([...theoNhom].map(([k, v]) => [k, chiSo(v)])),
    ton_chot_0800: ton
      ? {
          tong_ton: ton.tong_ton,
          ton_tu_7_ngay: ton.ton_7_ngay,
          canh_bao_cap_2_ceo: {
            ton_tren_20_ngay: ton.ceo_ton_20_ngay,
            vip_svip_tu_7_ngay: ton.ceo_vip_svip_7_ngay,
            loc_tong_tu_5_ngay: ton.ceo_loc_tong_5_ngay,
            tranh_chap_tu_5_ngay: ton.ceo_tranh_chap_5_ngay,
            luong_doi_tra_tu_10_ngay: ton.ceo_luong_doi_tra_10_ngay,
          },
        }
      : null,
    theo_ngay: ngay,
  };
}

export const DINH_NGHIA_KPI: Record<string, string> = {
  ky: "luy_ke_thang = cong tu so / mau so cac ngay trong thang roi chia (khong lay trung binh ty le). Chot 0h moi ngay, tinh lai ca thang moi dem.",
  nhom_ca: "B2B = ca VN co ma ca chua chu T hoac doi tac chua B2B; ĐMX = Nhom KH / Nhom yeu cau ĐMX hoac ten KH / mo ta loi / loai yeu cau chua dmx; KRF = ca VN con lai; Nước khác = ngoai VN. '—' = khieu nai chua lien ket ca DVBH.",
  ty_le_24h: "Ca dong (theo ngay hoan thanh) tinh KPI. cu = nhom CRM '0. Dưới 24h' (co loai tru); moi = gio tu tiep nhan -> dong ca lien 24/7 < 24 (gio lich, khong tru gio lam viec).",
  ty_le_sla: "cu = co Dung han tu pipeline (co loai tru); moi = gio lien 24/7 so voi moc SLA Odoo 18/30/42/90h, ca khong co moc dung SLA cu. Mau so = ca tinh KPI co ket qua SLA.",
  rtat_gio: "Gio xu ly trung binh = tong gio / so ca tinh KPI co gio hop le (0-8760h).",
  hen_120_phut: "Theo ngay CSKH tiep nhan. ktv_chu_dong = (tiep nhan - nghi ngo loi 120') / tiep nhan; da_goi_hen = (tiep nhan - (nghi ngo 120' - goi duoc & KH xac nhan da hen)) / tiep nhan.",
  khieu_nai_xong_48h: "Theo ngay ket thuc khieu nai (App Khieu nai). Mau so = khieu nai 'Da ket thuc'; tu so = ket thuc trong <= 2 ngay (48 gio lich) tu tiep nhan.",
  ton_chot_0800: "So chot 08:00 gan nhat (khong theo thang): tong ton, ton >= 7 ngay; 5 chi tieu Canh bao ton Cap 2 (CEO) - 1 ca co the nam o nhieu chi tieu.",
  hai_long: "Chua co - cho du lieu khao sat Odoo.",
};

/** coTheoNgay=false: bo mang theo_ngay (chi luy ke thang) - goi nhe khi he ben ngoai chi can so thang. */
export async function docKpiThangApi(db: D1Database, thang: string, coTheoNgay = true): Promise<KpiThangApi> {
  const { dau, sau } = bienThang(thang);
  const chot = await db.prepare("SELECT chot_luc, den_ngay, ton_json FROM kpi_chot_thang WHERE thang = ?").bind(thang).first<{ chot_luc: string; den_ngay: string; ton_json: string | null }>();
  const { results } = await db
    .prepare(`SELECT * FROM kpi_ngay_khu_vuc WHERE ngay >= ? AND ngay < ?`)
    .bind(dau, sau)
    .all<{ ngay: string; khu_vuc: string; nhom_ca: string } & BoSo>();
  const ton: TonChot = chot?.ton_json ? (JSON.parse(chot.ton_json) as TonChot) : { ngay_chot_ton: null, ngay_chot_ceo: null, theo_khu_vuc: {} };

  // khu vuc -> ngay -> nhom ca -> bo so (da gop 2 ma B2B)
  const cay = new Map<string, Map<string, Map<string, BoSo>>>();
  const toanBo = new Map<string, Map<string, BoSo>>();
  const them = (m: Map<string, Map<string, BoSo>>, ngay: string, nhom: string, o: BoSo) => {
    const d = m.get(ngay) ?? new Map<string, BoSo>();
    const b = d.get(nhom) ?? boSoRong();
    congBo(b, o);
    d.set(nhom, b);
    m.set(ngay, d);
  };
  for (const r of results) {
    const kv = gop(r.khu_vuc);
    const o = Object.fromEntries(COT_SO.map((c) => [c, Number(r[c]) || 0])) as BoSo;
    if (!cay.has(kv)) cay.set(kv, new Map());
    them(cay.get(kv)!, r.ngay, r.nhom_ca, o);
    them(toanBo, r.ngay, r.nhom_ca, o);
  }
  const boNgay = <T extends { theo_ngay: unknown[] }>(x: T): T => (coTheoNgay ? x : { ...x, theo_ngay: [] });
  const tonGop = new Map<string, TonKhuVuc>();
  for (const [kv, v] of Object.entries(ton.theo_khu_vuc)) {
    const k = gop(kv);
    const o = tonGop.get(k);
    if (!o) tonGop.set(k, { ...v });
    else for (const f of Object.keys(v) as (keyof TonKhuVuc)[]) o[f] += v[f];
  }
  const tonTong = [...tonGop.values()].reduce<TonKhuVuc | null>((a, v) => {
    if (!a) return { ...v };
    for (const f of Object.keys(v) as (keyof TonKhuVuc)[]) a[f] += v[f];
    return a;
  }, null);
  const dsKv = [...new Set([...cay.keys(), ...tonGop.keys()])].sort((a, b) => {
    const ia = THU_TU.indexOf(tenNgan(a));
    const ib = THU_TU.indexOf(tenNgan(b));
    return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib) || tenNgan(a).localeCompare(tenNgan(b), "vi");
  });
  return {
    thang,
    da_chot: !!chot,
    chot_luc: chot?.chot_luc ?? null,
    so_lieu_den_ngay: chot ? new Date(Date.parse(`${chot.den_ngay}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10) : null,
    dinh_nghia: { ...DINH_NGHIA_KPI, ngay_chot_ton: ton.ngay_chot_ton ?? "", ngay_chot_ceo: ton.ngay_chot_ceo ?? "" },
    toan_bo: boNgay(tongKhuVuc("Toàn bộ", "Toàn bộ", toanBo, tonTong)),
    khu_vuc: dsKv.map((kv) => boNgay(tongKhuVuc(kv, tenNgan(kv), cay.get(kv) ?? new Map(), tonGop.get(kv) ?? null))),
  };
}
