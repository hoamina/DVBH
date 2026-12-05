/**
 * Chi tieu "NSKX tồn ≥1 ngày" cua Cảnh báo tồn Cấp 1 · TP DVBH (2026-12-05, v1.722). Chu he thong:
 *   "1. Báo cáo tồn cấp Trưởng phòng bổ sung giải trình tồn NSKX 2 lần 1 ngày từ 12h và 17h30
 *    2. Gửi báo cáo bổ sung tự động trên nhóm Telegram 12h + 17h về tồn NSKX"
 * Da chot khi hoi lai: tap ca = CHI ca NSKX (dieu kien menu QL NSKX - DK_NSKX) ton ≥1 ngay luc chot sang; tach so VIP / SVIP (SVIP = SVIP_EXPR
 * cua QL NSKX, VIP = nhom KH co "VIP" ma khong phai SVIP); "2 lan" = CHI CHOT SO 2 lan (giai trinh 1 lan/ngay la du, 17h30 cong don tu sang);
 * Telegram vao nhom VN hien co: 12h00 chi gui bao cao NSKX + VIP/S.VIP; 17h30 gui day du nhu cu + them bao cao NSKX + VIP/S.VIP.
 *
 * Tap ca = bucket nskx1 cua snapshot "canh_bao_ton|all" hom nay (dong bang luc chot sang, lib/canhBaoTon.ts). Moi moc tinh tren DUNG tap do:
 *   KT = hoan thanh / huy bo trong hom nay; GT = co giai_trinh trong hom nay ma chua KT; Con = can - GT - KT (giong so GT/KT/Con cua the).
 * Ghi canh_bao_nskx_chot (migration 0187, 1 bang chung, cot pham_vi) qua dbGoc. Moc '08h00' = baseline (lich su theo ngay cua the);
 * '12h00' / '17h30' ghi 1 lan (ON CONFLICT DO NOTHING) - chi gui Telegram khi vua ghi (cron chay lai khong gui trung).
 * File nay KHONG import chotTon / canhBaoTon (tranh vong import) - vong lap theo nhom nuoc o lib/phamViChot.ts.
 */
import { dbGoc, hauToPhamVi, phamViCua, quocGiaCua } from "./phamVi";
import { getVnDateStr } from "./reportCache";
import { nowVN } from "./vnTime";
import { SVIP_EXPR } from "./nskxDatLoi";
import { QLDVBH_FILTER_VALUE } from "./filterParams";

const SCOPE_CANH_BAO_TON = "canh_bao_ton|all";
export type MocNskx = "08h00" | "12h00" | "17h30";
export interface SoKvNskx {
  can: number;
  gt: number;
  kt: number;
  con: number;
}
export interface CaNskx {
  id: string;
  khu_vuc: string;
  loai: "SVIP" | "VIP" | "";
  tuoi: number | null;
}
export interface KetQuaNskx {
  ngay: string;
  moc: MocNskx;
  can: number;
  vip: number;
  svip: number;
  da_gt: number;
  ket_thuc: number;
  con: number;
  theo_kv: Record<string, SoKvNskx>;
  /** Ca con lai (chua GT, chua KT) - chi dung soan tin, khong luu. */
  chua: CaNskx[];
  chot_luc: string;
}

const phamViKey = (db: D1Database) => hauToPhamVi({ qg: quocGiaCua(db), pv: phamViCua(db) });

/** Tinh so cua 1 moc tren tap id da chot sang (db da boc pham vi). */
export async function tinhNskx(db: D1Database, ids: string[], moc: MocNskx): Promise<KetQuaNskx> {
  const ngay = getVnDateStr();
  const kq: KetQuaNskx = { ngay, moc, can: 0, vip: 0, svip: 0, da_gt: 0, ket_thuc: 0, con: 0, theo_kv: {}, chua: [], chot_luc: nowVN() };
  const ds = [...new Set(ids.map(String))];
  if (ds.length === 0) return kq;
  const json = JSON.stringify(ds);
  const [{ results: caRows }, { results: gtRows }] = await Promise.all([
    db
      .prepare(
        // Bang goc (khong qua view case_hieu_luc): ca huy bo sau luc chot van thuoc tap da chot (tinh "Đã kết thúc"), giong canhBaoTon.
        `SELECT CAST(c.id AS TEXT) AS id, COALESCE(c.khu_vuc, '(Không khu vực)') AS khu_vuc, ${SVIP_EXPR} AS svip,
                CASE WHEN COALESCE(c.nhom_kh, '') LIKE '%VIP%' THEN 1 ELSE 0 END AS vip,
                CASE WHEN (c.thoi_gian_hoan_thanh >= ?1 AND c.thoi_gian_hoan_thanh < date(?1, '+1 day')) OR (c.huy_bo_at >= ?1 AND c.huy_bo_at < date(?1, '+1 day'))
                     THEN 1 ELSE 0 END AS kt,
                CAST(julianday(datetime('now', '+7 hours')) - julianday(c.thoi_gian_cskh_tiep_nhan) AS INTEGER) AS tuoi
         FROM case_dvbh c WHERE c.id IN (SELECT value FROM json_each(?2))`,
      )
      .bind(ngay, json)
      .all<{ id: string; khu_vuc: string; svip: string; vip: number; kt: number; tuoi: number | null }>(),
    db
      .prepare(
        `SELECT DISTINCT CAST(case_id AS TEXT) AS case_id FROM giai_trinh
         WHERE case_id IN (SELECT value FROM json_each(?1)) AND ngay_giai_trinh >= ?2 AND ngay_giai_trinh < date(?2, '+1 day')`,
      )
      .bind(json, ngay)
      .all<{ case_id: string }>(),
  ]);
  const daGt = new Set(gtRows.map((r) => r.case_id));
  for (const r of caRows) {
    const kv = (kq.theo_kv[r.khu_vuc] ??= { can: 0, gt: 0, kt: 0, con: 0 });
    kv.can++;
    kq.can++;
    const laSvip = r.svip === "co";
    if (laSvip) kq.svip++;
    else if (r.vip) kq.vip++;
    if (r.kt) {
      kv.kt++;
      kq.ket_thuc++;
    } else if (daGt.has(r.id)) {
      kv.gt++;
      kq.da_gt++;
    } else {
      kv.con++;
      kq.con++;
      kq.chua.push({ id: r.id, khu_vuc: r.khu_vuc, loai: laSvip ? "SVIP" : r.vip ? "VIP" : "", tuoi: r.tuoi });
    }
  }
  return kq;
}

/** Tinh + ghi 1 moc cho tap id (bucket nskx1). '08h00' ghi de (snapshot sang co the tinh lai); moc khac chi ghi lan dau.
 * Tra ket qua + "moi" = vua ghi dong moi. Bucket loi / khong co -> null. */
export async function ghiMocNskx(
  db: D1Database,
  moc: MocNskx,
  bucket: { ids: string[]; loi?: string } | undefined,
  ghiDe = false,
): Promise<{ kq: KetQuaNskx; moi: boolean } | null> {
  if (!bucket || bucket.loi) return null;
  try {
    const kq = await tinhNskx(db, bucket.ids, moc);
    const res = await dbGoc(db)
      .prepare(
        `INSERT INTO canh_bao_nskx_chot (pham_vi, ngay, moc, can, vip, svip, da_gt, ket_thuc, con, theo_kv, chot_luc) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(pham_vi, ngay, moc) DO ${ghiDe
           ? "UPDATE SET can = excluded.can, vip = excluded.vip, svip = excluded.svip, da_gt = excluded.da_gt, ket_thuc = excluded.ket_thuc, con = excluded.con, theo_kv = excluded.theo_kv, chot_luc = excluded.chot_luc"
           : "NOTHING"}`,
      )
      .bind(phamViKey(db), kq.ngay, moc, kq.can, kq.vip, kq.svip, kq.da_gt, kq.ket_thuc, kq.con, JSON.stringify(kq.theo_kv), kq.chot_luc)
      .run();
    return { kq, moi: (res.meta?.changes ?? 0) > 0 };
  } catch (err) {
    console.error(`ghiMocNskx ${moc} loi:`, err instanceof Error ? err.message : String(err));
    return null;
  }
}

/** Chot moc 12h00 / 17h30 cho 1 pham vi (db da boc): doc bucket nskx1 cua snapshot Canh bao ton hom nay. */
export async function chotMocNskx(db: D1Database, moc: "12h00" | "17h30"): Promise<{ kq: KetQuaNskx; moi: boolean } | null> {
  const row = await db
    .prepare("SELECT payload FROM daily_snapshot WHERE ngay = ? AND scope_key = ?")
    .bind(getVnDateStr(), SCOPE_CANH_BAO_TON)
    .first<{ payload: string }>();
  if (!row) return null;
  const bucket = (JSON.parse(row.payload) as { nskx1?: { ids: string[]; loi?: string } }).nskx1;
  return ghiMocNskx(db, moc, bucket);
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const DS_TOI_DA = 40;

/** Tin Telegram (HTML) cua 1 moc. */
export function soanTinNskx(kq: KetQuaNskx): string {
  const [y, m, d] = kq.ngay.split("-");
  const gio = kq.moc === "12h00" ? "12:00" : kq.moc === "17h30" ? "17:30" : "08:00";
  const tieuDe = `🟠 <b>TỒN NSKX ≥1 NGÀY (CẤP 1 · TP DVBH)</b> — chốt ${gio} ${d}/${m}/${y}`;
  if (kq.can === 0) return `${tieuDe}\nKhông có ca NSKX tồn ≥1 ngày trong số chốt sáng.`;
  const xong = kq.da_gt + kq.ket_thuc;
  const dong: string[] = [
    tieuDe,
    `Cần xử lý (chốt sáng): <b>${kq.can}</b> (VIP ${kq.vip} · SVIP ${kq.svip})`,
    `Đã giải trình hôm nay: <b>${kq.da_gt}</b> · Đã kết thúc: <b>${kq.ket_thuc}</b> · Còn lại: <b>${kq.con}</b> (${Math.round((xong / kq.can) * 100)}% đã xử lý)`,
    "",
    "<b>Theo khu vực</b> (GT · KT · còn / cần):",
    ...Object.entries(kq.theo_kv)
      .sort((a, b) => b[1].con - a[1].con || a[0].localeCompare(b[0]))
      .map(([k, e]) => `${e.con === 0 ? "✅" : "🔴"} ${esc(k)}: GT ${e.gt} · KT ${e.kt} · còn ${e.con}/${e.can}`),
  ];
  if (kq.chua.length > 0) {
    const ds = [...kq.chua].sort((a, b) => (a.loai === b.loai ? 0 : a.loai === "SVIP" ? -1 : b.loai === "SVIP" ? 1 : a.loai === "VIP" ? -1 : 1) || (b.tuoi ?? 0) - (a.tuoi ?? 0));
    dong.push("", "<b>Ca chưa giải trình:</b>");
    for (const r of ds.slice(0, DS_TOI_DA)) {
      dong.push(`• ${esc(r.id)} — ${esc(r.khu_vuc)}${r.loai ? ` — ${r.loai}` : ""}${r.tuoi !== null ? ` — ${r.tuoi} ngày` : ""}`);
    }
    if (ds.length > DS_TOI_DA) dong.push(`… và ${ds.length - DS_TOI_DA} ca khác`);
  }
  return dong.join("\n");
}

/** So da chot hom nay (12h00 / 17h30) cua pham vi dang xem, loc theo bo loc khu vuc (khop = ham so ten khu vuc). Cho the tren man Quan ly ton. */
export async function docChotNskxHomNay(
  db: D1Database,
  khop: ((kv: string) => boolean) | null,
): Promise<{ moc: MocNskx; can: number; da_gt: number; ket_thuc: number; con: number; chot_luc: string }[]> {
  try {
    const { results } = await dbGoc(db)
      .prepare("SELECT moc, can, da_gt, ket_thuc, con, theo_kv, chot_luc FROM canh_bao_nskx_chot WHERE pham_vi = ? AND ngay = ? AND moc <> '08h00' ORDER BY moc")
      .bind(phamViKey(db), getVnDateStr())
      .all<{ moc: MocNskx; can: number; da_gt: number; ket_thuc: number; con: number; theo_kv: string; chot_luc: string }>();
    return results.map((r) => {
      if (!khop) return { moc: r.moc, can: r.can, da_gt: r.da_gt, ket_thuc: r.ket_thuc, con: r.con, chot_luc: r.chot_luc };
      const t = { can: 0, da_gt: 0, ket_thuc: 0, con: 0 };
      for (const [kv, e] of Object.entries(JSON.parse(r.theo_kv) as Record<string, SoKvNskx>)) {
        if (!khop(kv)) continue;
        t.can += e.can;
        t.da_gt += e.gt;
        t.ket_thuc += e.kt;
        t.con += e.con;
      }
      return { moc: r.moc, ...t, chot_luc: r.chot_luc };
    });
  } catch (err) {
    console.error("docChotNskxHomNay loi:", err instanceof Error ? err.message : String(err));
    return [];
  }
}

/** Lich su so ca (moc '08h00') theo tung khu vuc tu ngay "tuNgay" - bo vao cot "nskx_1_ngay" cua bang Cảnh báo tồn theo ngày. */
export async function lichSuNskx08TheoKv(db: D1Database, tuNgay: string): Promise<{ ngay: string; khu_vuc: string; can: number }[]> {
  try {
    const { results } = await dbGoc(db)
      .prepare("SELECT ngay, theo_kv FROM canh_bao_nskx_chot WHERE pham_vi = ? AND moc = '08h00' AND ngay >= ?")
      .bind(phamViKey(db), tuNgay)
      .all<{ ngay: string; theo_kv: string }>();
    const out: { ngay: string; khu_vuc: string; can: number }[] = [];
    for (const r of results) for (const [kv, e] of Object.entries(JSON.parse(r.theo_kv) as Record<string, SoKvNskx>)) out.push({ ngay: r.ngay, khu_vuc: kv, can: e.can });
    return out;
  } catch (err) {
    console.error("lichSuNskx08TheoKv loi:", err instanceof Error ? err.message : String(err));
    return [];
  }
}

/** So ca moc '08h00' cua cac ngay cho truoc (so sanh hom qua / 7 / 30 ngay), loc theo bo loc khu vuc dang chon (gia tri khu_vuc cua UI). */
export async function lichSuNskx08(db: D1Database, ngays: string[], khuVucFilter?: string): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  try {
    const { results } = await dbGoc(db)
      .prepare("SELECT ngay, can, theo_kv FROM canh_bao_nskx_chot WHERE pham_vi = ? AND moc = '08h00' AND ngay IN (SELECT value FROM json_each(?))")
      .bind(phamViKey(db), JSON.stringify(ngays))
      .all<{ ngay: string; can: number; theo_kv: string }>();
    const ds = khuVucFilter ? khuVucFilter.split(",").map((v) => v.trim()).filter(Boolean) : [];
    const khop = (kv: string) => ds.some((v) => (v === QLDVBH_FILTER_VALUE ? kv.includes("qldvbh") : v === kv));
    for (const r of results) {
      if (!ds.length) out[r.ngay] = r.can;
      else out[r.ngay] = Object.entries(JSON.parse(r.theo_kv) as Record<string, SoKvNskx>).reduce((t, [kv, e]) => t + (khop(kv) ? e.can : 0), 0);
    }
  } catch (err) {
    console.error("lichSuNskx08 loi:", err instanceof Error ? err.message : String(err));
  }
  return out;
}
