/**
 * "KTV hien thi" cua 1 ca (chu he thong 2026-12-06, v1.736): "cac tram co ktv cap 2 => tren he thong doi ten tram thanh ktv + tram".
 *
 * Ca co 2 cot KTV chep tu CRM/Odoo (KHONG sua du lieu goc):
 *   - ky_thuat_vien  = Tram / tai khoan nhan ca, dang CRM "(ma) Ten" (vd "(bhptdv.mn) Trạm Hồ Chí Minh - BH PTDV Miền Nam")
 *   - ktv_trien_khai = KTV cap 2 that su di lam (migration 0135, chi ca Odoo), dang Odoo "[(ma)] Ten (email)" - NHIEU dong KHONG co "(ma)"
 *     (vd "VT Trạm DV Hồ Chí Minh-Trương Xuân Hiếu (truongxuanhieu0@gmail.com)").
 * Chot 1(b) + 2(b): MOI ca co KTV cap 2 KHAC tram (khac ma)
 *   -> "<ten chuan KTV cap 2> [<ma trong ngoac cua ky_thuat_vien>]"  (ky_thuat_vien khong co "(ma)" -> ca chuoi trong ngoac vuong)
 *   vd "(hieutx.vthcm) VT Trạm DV Hồ Chí Minh-Trương Xuân Hiếu [bhptdv.mn]". Khong co ktv_trien_khai / cung ma -> giu ky_thuat_vien.
 * Ten chuan KTV cap 2: ma = "(ma)" dau chuoi, khong co thi tra email trong "(...)" cuoi chuoi qua danh ba ktv_lien_he.gmail (index
 *   migration 0192) -> ten moi nhat cua ma (ktv_ten_moi_nhat, dang CRM "(ma) Ten"); khong co ten -> "(ma) <ten bo email>"; khong ra ma ->
 *   ten bo email. Chi tra cuu (theo index / khoa chinh) cho dong co KTV cap 2 khac tram - dong thuong khong doc them gi.
 * Ap o MOI cho hien thi ten KTV cua ca VA moi bao cao gom theo KTV (1 dong tram tach thanh nhieu dong KTV, tong khong doi).
 * KHONG ap cho: khop theo ma de phan quyen / loai tru khao sat / API tra cuu ca cho app khac (/case-lookup, /cases, thong-ke-ktv) /
 * du lieu day sang he thong ngoai / mau tinh luong.
 *
 * Ten ghep van bat dau bang "(ma KTV cap 2)" -> tenKtvChuan() (ktvTen.ts) doi phan dau ve ten moi nhat va GIU hau to " [..]".
 */

function maSql(x: string): string {
  return `(CASE WHEN substr(${x}, 1, 1) = '(' AND instr(${x}, ')') > 2 THEN TRIM(substr(${x}, 2, instr(${x}, ')') - 2)) END)`;
}

/** Bieu thuc SQL "KTV hien thi" - p = tien to bang ("c.", "" ...). Ket qua NULL khi ca khong co KTV nao. */
export function ktvHienThiSql(p = "c."): string {
  const kv = `${p}ky_thuat_vien`;
  const kvT = `TRIM(${kv})`;
  const tk = `TRIM(${p}ktv_trien_khai)`;
  // Phan truoc dau "(" cuoi cung (rtrim bo moi ky tu khong phai "(" o cuoi) - chi dung khi chuoi ket thuc bang "(...@...)".
  const truocNgoac = `rtrim(${tk}, replace(${tk}, '(', ''))`;
  const coEmail = `(${tk} LIKE '%(%@%)')`;
  const email = `lower(TRIM(substr(${tk}, length(${truocNgoac}) + 1, length(${tk}) - length(${truocNgoac}) - 1)))`;
  const tenBoEmail = `(CASE WHEN ${coEmail} THEN TRIM(substr(${truocNgoac}, 1, length(${truocNgoac}) - 1)) ELSE ${tk} END)`;
  const maTk = `COALESCE(${maSql(tk)}, CASE WHEN ${coEmail} THEN (SELECT kl_.ma_ktv FROM ktv_lien_he kl_ WHERE lower(TRIM(kl_.gmail)) = ${email} ORDER BY kl_.ma_ktv LIMIT 1) END)`;
  const tenTk = `COALESCE((SELECT kt_.ten FROM ktv_ten_moi_nhat kt_ WHERE kt_.ma = ${maTk}),
    CASE WHEN ${maSql(tk)} IS NULL AND ${maTk} IS NOT NULL THEN '(' || ${maTk} || ') ' || ${tenBoEmail} ELSE ${tenBoEmail} END)`;
  return `(CASE
    WHEN NULLIF(${tk}, '') IS NULL THEN ${kv}
    WHEN NULLIF(${kvT}, '') IS NULL THEN ${tenTk}
    WHEN ${tk} = ${kvT} OR COALESCE(${maTk} = ${maSql(kvT)}, 0) THEN ${kv}
    ELSE ${tenTk} || ' [' || COALESCE(${maSql(kvT)}, ${kvT}) || ']' END)`;
}

/** Tach hau to tram " [..]" cua ten ghep: { goc, hauTo } (hauTo = "" neu khong co). */
export function tachHauToTram(ten: string): { goc: string; hauTo: string } {
  const m = / \[([^[\]]+)\]$/.exec(ten);
  return m ? { goc: ten.slice(0, m.index), hauTo: m[0] } : { goc: ten, hauTo: "" };
}

/** "ktv_hien_thi" cho cac man nhan NGUYEN dong ca (SELECT * - khong them cot vao cau do vi gioi han 100 cot/ket qua cua D1): 1 cau theo
 * khoa chinh, chi cac ca co ktv_trien_khai. Ca khong co trong Map -> ten hien thi = ky_thuat_vien. */
export async function layKtvHienThi(db: D1Database, ids: unknown[]): Promise<Map<string, string | null>> {
  if (!ids.length) return new Map();
  const { results } = await db
    .prepare(
      `SELECT CAST(c.id AS TEXT) AS id, ${ktvHienThiSql("c.")} AS v FROM case_dvbh c
       WHERE c.id IN (SELECT value FROM json_each(?)) AND NULLIF(TRIM(c.ktv_trien_khai), '') IS NOT NULL`,
    )
    .bind(JSON.stringify(ids))
    .all<{ id: string; v: string | null }>();
  return new Map(results.map((r) => [r.id, r.v]));
}

/** Gan "ktv_hien_thi" vao tung dong ca (dong co ky_thuat_vien goc + id). */
export async function ganKtvHienThi<T extends Record<string, unknown>>(db: D1Database, dong: T[]): Promise<(T & { ktv_hien_thi: unknown })[]> {
  const m = await layKtvHienThi(db, dong.filter((r) => typeof r.ktv_trien_khai === "string" && r.ktv_trien_khai.trim() !== "").map((r) => r.id));
  return dong.map((r) => ({ ...r, ktv_hien_thi: m.has(String(r.id)) ? m.get(String(r.id)) : (r.ky_thuat_vien ?? null) }));
}
