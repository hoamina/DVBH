/**
 * Danh sach ca ton cho DOI TAC keo qua API (GET /api/partner/v1/danh-sach-ton, routes/partnerApi.ts) -
 * yeu cau chu he thong 2026-10-02. 2 danh sach:
 *
 * 1. "canh-bao-ceo" - CHINH XAC danh sach the "Canh bao ton · Cap 2 (CEO)" o module Quan ly ton: doc
 *    snapshot dong bang 08:00 VN (getCanhBaoTonSnapshot, lib/canhBaoTon.ts - cung nguon voi UI + anh
 *    Telegram), KHONG tinh lai song, de doi tac va CEO nhin cung 1 con so trong ngay. 4 nhom (ton20 /
 *    vipSvip7 / locTong5 / tranhChap5); 1 ca co the thuoc nhieu nhom -> tra 1 dong/ca + mang "nhom".
 *    Ca da dong/huy SAU 08:00 van nam trong danh sach (dong bang) - co co "con_ton" + "da_huy" de doi tac
 *    biet. Vi vay loadCasesByIds/loadExtras doc BANG GOC case_dvbh, khong qua view case_hieu_luc (CHOT
 *    2026-10-12: bo ca huy khoi danh sach se lech so tong_hop da chot, nguoi giai trinh bi roi).
 * 2. "nskx-ton-3-ngay" - ca DANG TON (CASE_FILTER_TON) cua doi_tac = 'NSKX' co tuoi ton >= 3 ngay (cung
 *    nghia "Ton tren 3 ngay" = tuoiTu 3 cua bo loc Quan ly ton), tinh SONG tai thoi diem goi. Loc
 *    doi_tac dan dau, dung idx_case_doi_tac (xem bai hoc INDEXED BY o nskxBaoCao.ts). Nhan ca '[NSKX]'
 *    (dang CRM cu con trong du lieu import truoc 07/2026) cho chac.
 *
 * Khong tra cac cot doanh thu (dt_*) - danh sach canh bao khong can, giam du lieu tai chinh ra ngoai.
 */
import { ageExpr } from "./ageCalc";
import { getCanhBaoTonSnapshot, type CanhBaoTonMetricKey } from "./canhBaoTon";
import { CASE_TRANH_CHAP_STATUS_EXPR, LATEST_TIEN_TRINH_ID_OF_CASE, TRANH_CHAP_TRANG_THAI_DONG, TUOI_TIEN_TRINH_EXPR } from "./tranhChapTienTrinh";
import { computeLuongDoiTraTon } from "./luongDoiTraTon";
import { nowVN } from "./vnTime";
import { ktvHienThiSql } from "./ktvHienThi";
import type { Env } from "../types";

export const DANH_SACH_TON_LOAI = {
  "canh-bao-ceo": "Cảnh báo tồn cấp 2 (CEO) — chốt 08:00 hằng ngày",
  "nskx-ton-3-ngay": "Ca tồn đối tác NSKX có tuổi tồn ≥ 3 ngày — tính tại thời điểm gọi",
} as const;
export type DanhSachTonLoai = keyof typeof DANH_SACH_TON_LOAI;

// Ma nhom on dinh (hop dong API) <-> key noi bo canhBaoTon.ts + nhan giong UI (BacklogModule
// CANH_BAO_TON_METRICS).
const NHOM_CEO: { key: CanhBaoTonMetricKey; ma: string; ten: string }[] = [
  { key: "ton20", ma: "ton_tren_20_ngay", ten: "Tồn >20 ngày" },
  { key: "vipSvip7", ma: "vip_svip_tu_4_ngay", ten: "VIP/S.VIP tồn ≥4 ngày" },
  { key: "locTong5", ma: "loc_tong_tu_5_ngay", ten: "Lọc tổng tồn ≥5 ngày" },
  { key: "tranhChap5", ma: "tranh_chap_tu_5_ngay", ten: "Tranh chấp/KN ≥5 ngày" },
  { key: "luongDoiTra10", ma: "luong_doi_tra_tu_10_ngay", ten: "Luồng đổi trả tồn ≥10 ngày" },
];

const AGE_C = ageExpr("c.thoi_gian_cskh_tiep_nhan");
const CASE_COLS =
  `c.id, c.khu_vuc, c.tinh, c.quan_huyen, ${ktvHienThiSql("c.")} AS ky_thuat_vien, c.khach_hang, c.nhom_kh, c.doi_tac, c.hang, ` +
  "c.nhom_san_pham, c.san_pham_bao_hanh, c.seri_san_pham, c.mo_ta_loi, c.nhom_yeu_cau, c.loai_yeu_cau, " +
  "c.tien_do_hoan_thanh, c.thoi_gian_cskh_tiep_nhan, c.thoi_gian_hen_xu_ly, c.thoi_gian_hoan_thanh, " +
  "c.noi_dung_xu_ly, c.link_crm, " +
  `${AGE_C} AS tuoi_ton, ` +
  "CASE WHEN c.thoi_gian_hoan_thanh IS NULL AND c.huy_bo_at IS NULL AND c.archived_at IS NULL THEN 1 ELSE 0 END AS con_ton, " +
  "CASE WHEN c.huy_bo_at IS NOT NULL THEN 1 ELSE 0 END AS da_huy";

type CaseRowRaw = Record<string, string | number | null> & { id: string; con_ton: number; da_huy: number; tuoi_ton: number };
const ID_CHUNK = 90; // D1 gioi han ~100 tham so / cau

async function inChunks<T>(ids: string[], run: (chunk: string[]) => Promise<T[]>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < ids.length; i += ID_CHUNK) out.push(...(await run(ids.slice(i, i + ID_CHUNK))));
  return out;
}
const ph = (n: number) => Array(n).fill("?").join(", ");

async function loadCasesByIds(db: D1Database, ids: string[]): Promise<CaseRowRaw[]> {
  return inChunks(ids, async (chunk) =>
    (await db.prepare(`SELECT ${CASE_COLS} FROM case_dvbh c WHERE c.id IN (${ph(chunk.length)})`).bind(...chunk).all<CaseRowRaw>()).results,
  );
}

/** Giai trinh gan nhat + tranh chap (tien trinh moi nhat) cho tap ca - 2 nhom query IN theo chunk. */
async function loadExtras(db: D1Database, ids: string[]) {
  const gt = await inChunks(ids, async (chunk) =>
    (
      await db
        .prepare(
          `SELECT case_id, ly_do_cham, noi_dung, nguoi_giai_trinh, ngay_giai_trinh FROM giai_trinh
           WHERE case_id IN (${ph(chunk.length)}) ORDER BY case_id, ngay_giai_trinh DESC`,
        )
        .bind(...chunk)
        .all<{ case_id: string; ly_do_cham: string; noi_dung: string | null; nguoi_giai_trinh: string | null; ngay_giai_trinh: string }>()
    ).results,
  );
  const gtByCase = new Map<string, (typeof gt)[number]>();
  for (const r of gt) if (!gtByCase.has(r.case_id)) gtByCase.set(r.case_id, r);

  const tc = await inChunks(ids, async (chunk) =>
    (
      await db
        .prepare(
          `SELECT c.id AS case_id, tt.ngay_tao, ${CASE_TRANH_CHAP_STATUS_EXPR} AS trang_thai, ${TUOI_TIEN_TRINH_EXPR} AS tuoi_ngay
           FROM case_dvbh c JOIN tranh_chap_tien_trinh tt ON tt.id = ${LATEST_TIEN_TRINH_ID_OF_CASE}
           WHERE c.id IN (${ph(chunk.length)})`,
        )
        .bind(...chunk)
        .all<{ case_id: string; ngay_tao: string; trang_thai: string; tuoi_ngay: number }>()
    ).results,
  );
  const tcByCase = new Map(tc.map((r) => [r.case_id, r]));
  return { gtByCase, tcByCase };
}

function shapeCase(r: CaseRowRaw, extras: Awaited<ReturnType<typeof loadExtras>>) {
  const gt = extras.gtByCase.get(r.id);
  const tc = extras.tcByCase.get(r.id);
  return {
    ...r,
    con_ton: r.con_ton === 1,
    da_huy: r.da_huy === 1,
    giai_trinh_gan_nhat: gt
      ? { ly_do_cham: gt.ly_do_cham, noi_dung: gt.noi_dung, nguoi_giai_trinh: gt.nguoi_giai_trinh, ngay_giai_trinh: gt.ngay_giai_trinh }
      : null,
    tranh_chap: tc ? { trang_thai: tc.trang_thai, ngay_tao: tc.ngay_tao, tuoi_ngay: tc.tuoi_ngay } : null,
  };
}

export async function buildDanhSachTon(env: Env, loai: DanhSachTonLoai) {
  const db = env.DB;
  const thoiDiemLay = nowVN();

  if (loai === "canh-bao-ceo") {
    const snap = await getCanhBaoTonSnapshot(env);
    const nhomByCase = new Map<string, string[]>();
    for (const n of NHOM_CEO) {
      for (const id of snap.buckets[n.key]?.ids ?? []) {
        if (!nhomByCase.has(id)) nhomByCase.set(id, []);
        nhomByCase.get(id)!.push(n.ma);
      }
    }
    const ids = [...nhomByCase.keys()];
    const [rows, extras] = await Promise.all([loadCasesByIds(db, ids), loadExtras(db, ids)]);
    // SUA 2026-10-22 (doi tac bao khong hien nhom Tranh chap/KN + Luong doi tra): 2 nhom nay ban chat la ca DA
    // hoan thanh (tranh chap / luong doi may phat sinh SAU khi dong ca) nen "con_ton" tinh theo ca goc luon = false
    // -> doi tac loc "con ton" la mat ca 2 nhom. Gio "con_ton" = con can xu ly THEO NHOM ca thuoc ve: ca goc con mo,
    // HOAC (nhom tranh chap) tranh chap chua dong, HOAC (nhom luong) luong con ton. "ca_con_ton" giu nghia cu.
    const luongIds = new Set(snap.buckets.luongDoiTra10?.ids ?? []);
    const luong = luongIds.size ? await computeLuongDoiTraTon(env) : null;
    const luongByUpper = new Map((luong?.rows ?? []).map((l) => [l.case_id.toUpperCase(), l]));
    const tcDong = TRANH_CHAP_TRANG_THAI_DONG as readonly string[];
    const cases = rows
      .map((r) => {
        const base = shapeCase(r, extras);
        const nhom = nhomByCase.get(r.id) ?? [];
        const tcConMo = nhom.includes("tranh_chap_tu_5_ngay") && !!base.tranh_chap && !tcDong.includes(base.tranh_chap.trang_thai);
        let luongDoiTra: { con_ton: boolean | null; trang_thai?: string; tuoi_ngay?: number; phat_sinh_luc?: string | null; mail_gan_nhat?: string | null; loi?: string | null } | null = null;
        if (luongIds.has(r.id)) {
          if (!luong?.ok) luongDoiTra = { con_ton: null, loi: luong?.error ?? "LOI" };
          else {
            const l = luongByUpper.get(String(r.id).toUpperCase());
            luongDoiTra = l
              ? { con_ton: true, trang_thai: l.trang_thai, tuoi_ngay: l.tuoi, phat_sinh_luc: l.origin_at, mail_gan_nhat: l.last_at }
              : { con_ton: false };
          }
        }
        // Khong lay duoc he theodoidoimay -> giu ca luong la "con ton" (dung voi luc chot 08:00).
        const luongConTon = !!luongDoiTra && luongDoiTra.con_ton !== false;
        return {
          ...base,
          ca_con_ton: base.con_ton,
          con_ton: base.con_ton || tcConMo || luongConTon,
          luong_doi_tra: luongDoiTra,
          nhom,
        };
      })
      .sort((a, b) => b.tuoi_ton - a.tuoi_ton);
    return {
      loai,
      mo_ta: DANH_SACH_TON_LOAI[loai],
      thoi_diem_lay: thoiDiemLay,
      chot_luc: snap.generatedAt,
      tong_hop: NHOM_CEO.map((n) => ({ ma: n.ma, ten: n.ten, so_ca: snap.buckets[n.key]?.count ?? 0 })),
      so_ca: cases.length,
      cases,
    };
  }

  const { results: rows } = await db
    .prepare(
      `SELECT ${CASE_COLS} FROM case_hieu_luc c
       WHERE c.doi_tac IN ('NSKX', '[NSKX]') AND c.thoi_gian_hoan_thanh IS NULL AND c.archived_at IS NULL AND c.huy_bo_at IS NULL
         AND ${AGE_C} >= 3
       ORDER BY tuoi_ton DESC, c.id`,
    )
    .all<CaseRowRaw>();
  const extras = await loadExtras(db, rows.map((r) => r.id));
  const cases = rows.map((r) => shapeCase(r, extras));
  return {
    loai,
    mo_ta: DANH_SACH_TON_LOAI[loai],
    thoi_diem_lay: thoiDiemLay,
    chot_luc: null,
    tong_hop: [{ ma: "nskx_ton_tu_3_ngay", ten: "NSKX tồn ≥3 ngày", so_ca: cases.length }],
    so_ca: cases.length,
    cases,
  };
}
