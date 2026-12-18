// 2 cot PO cho MOI file Excel danh sach ca (v1.773, chu he thong 2026-12-11):
//  - "Ngày linh kiện PO về so với ngày dự kiến" = Quá hạn / Chưa về / Đúng hạn (trong = ca khong co PO).
//  - v1.811 (chu he thong 2026-12-18 "Tach thanh 2 cot" - thay cot cu "Tốc độ đặt hàng (ngày)" = ngay dat MUON NHAT giua don LK va PO
//    - tiep nhan, lan 2 khau: vd SC2611040252 dat don sau 19 phut nhung PO tao sau 38 ngay -> file ghi 38,4):
//    "Tốc độ đặt đơn LK (ngày)" = ngay dat don LK gan nhat cua ca (don_lk_ngay_dat) - thoi_gian_cskh_tiep_nhan (khau tram / giam sat);
//    "Tốc độ ra PO (ngày)" = "Ngày tạo" PO SOM NHAT gan truc tiep voi ca (nhom (a)) - moc goc (ngay dat don LK; khong co don -> tiep nhan)
//    (khau Mua hang); PO da co san truoc moc goc -> 0. So ngay 1 so le; trong = chua co don / chua co PO.
// Lay THEO LO, KHONG them truy van D1: PO = tap "po-dat-hang" dang cache tren trinh duyet (getDataset, cung nguon tab PO chi tiet ca);
// don LK = cot don_lk_ngay_dat / don_lk_id server da tra kem (bang don_lk_gan_nhat, chi Quan ly ton co).
//
// PO cua 1 ca (bo PO da huy):
//  (a) PO ghi dung ma ca ("ID CRM" = id ca) hoac "ID đặt hàng" trung ID don LK gan nhat cua ca;
//  (b) PO cung ma LK thieu gan nhat cua ca (last_ma_linh_kien_thieu, ke ca ma goc truoc khi thay ma) TAO tu ngay tiep nhan ca tro di
//      (PO cung ma tao truoc khi mo ca khong phai dat cho ca nay - khong tinh).
// Trang thai 1 PO: co "Ngày về" -> ve sau ngay du kien gan nhat = Quá hạn, con lai = Đúng hạn; chua ve -> da qua ngay du kien = Quá hạn,
// chua toi / chua co ngay du kien = Chưa về. Gop nhieu PO: co PO Quá hạn -> Quá hạn; con PO Chưa về -> Chưa về; con lai Đúng hạn.
// Ngay dat hang gan nhat = ngay muon nhat giua don LK gan nhat (don_lk_ngay_dat) va "Ngày tạo" cac PO nhom (a).
import { getDataset, type SheetRow } from "./purchaseWarrantySync";
import { sheetNgayVeDb, poTone } from "../components/PoDatHangPanel";

export const COT_PO_VE_SO_DU_KIEN = "po_ve_so_du_kien";
export const COT_TOC_DO_DAT_DON_LK = "toc_do_dat_don_lk_ngay";
export const COT_TOC_DO_RA_PO = "toc_do_ra_po_ngay";

const NHAN: Record<string, string> = {
  [COT_PO_VE_SO_DU_KIEN]: "Ngày linh kiện PO về so với ngày dự kiến",
  [COT_TOC_DO_DAT_DON_LK]: "Tốc độ đặt đơn LK (ngày)",
  [COT_TOC_DO_RA_PO]: "Tốc độ ra PO (ngày)",
};

/** "yyyy-mm-dd[ T]hh:mm[:ss]" | "dd/mm/yyyy[ hh:mm[:ss]]" -> "yyyy-mm-dd hh:mm:ss" (gio VN luu nguyen). */
function chuanNgay(v: unknown): string | null {
  if (typeof v !== "string" || !v.trim()) return null;
  const s = v.trim();
  const iso = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(s);
  if (iso) return `${iso[1]} ${iso[2] ?? "00"}:${iso[3] ?? "00"}:${iso[4] ?? "00"}`;
  const vn = sheetNgayVeDb(s);
  if (!vn) return null;
  return vn.length === 10 ? `${vn} 00:00:00` : vn;
}

const msCua = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), +s.slice(11, 13), +s.slice(14, 16), +s.slice(17, 19));
const homNay = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });

type TrangThai = "Quá hạn" | "Chưa về" | "Đúng hạn";

function trangThaiPo(r: SheetRow, hn: string): TrangThai {
  const duKien = chuanNgay(r.ngayDuKienGanNhat)?.slice(0, 10) ?? null;
  const ve = chuanNgay(r.ngayVeThucTe)?.slice(0, 10) ?? null;
  if (ve) return duKien && ve > duKien ? "Quá hạn" : "Đúng hạn";
  return duKien && duKien < hn ? "Quá hạn" : "Chưa về";
}

function themVao(m: Map<string, SheetRow[]>, k: string | undefined, r: SheetRow) {
  const key = (k ?? "").trim().toUpperCase();
  if (!key) return;
  const ds = m.get(key);
  if (ds) ds.push(r);
  else m.set(key, [r]);
}

/** Them 2 cot PO vao cac dong ca (khoa tho: id, thoi_gian_cskh_tiep_nhan, last_ma_linh_kien_thieu?, don_lk_id?, don_lk_ngay_dat?).
 * Loi tai PO -> 2 cot PO de trong, Tốc độ đặt đơn LK van tinh theo don LK (khong chan viec tai file). */
export async function themCotPoCa(rows: Record<string, unknown>[]): Promise<{ rows: Record<string, unknown>[]; labels: Record<string, string> }> {
  let po: SheetRow[] = [];
  try {
    po = (await getDataset("po-dat-hang")).rows;
  } catch {
    po = [];
  }
  const theoCa = new Map<string, SheetRow[]>();
  const theoDon = new Map<string, SheetRow[]>();
  const theoMa = new Map<string, SheetRow[]>();
  for (const r of po) {
    if (poTone(r.trangThai ?? "") === "coral") continue; // PO da huy / tu choi
    themVao(theoCa, r.idCrm, r);
    for (const tok of (r.idDatHang ?? "").split(/[^A-Za-z0-9-]+/)) themVao(theoDon, tok, r);
    themVao(theoMa, r.maLinhKienDeXuat, r);
    if (r.maLinhKienGoc && r.maLinhKienGoc !== r.maLinhKienDeXuat) themVao(theoMa, r.maLinhKienGoc, r);
  }
  const hn = homNay();
  const out = rows.map((row) => {
    const tiepNhan = chuanNgay(row.thoi_gian_cskh_tiep_nhan);
    const truc = new Set<SheetRow>([
      ...(theoCa.get(String(row.id ?? "").toUpperCase()) ?? []),
      ...(typeof row.don_lk_id === "string" ? (theoDon.get(row.don_lk_id.trim().toUpperCase()) ?? []) : []),
    ]);
    const tatCa = new Set(truc);
    const ma = row.last_ma_linh_kien_thieu;
    if (typeof ma === "string" && ma && tiepNhan) {
      for (const r of theoMa.get(ma.trim().toUpperCase()) ?? []) {
        const tao = chuanNgay(r.ngayTao);
        if (tao && tao.slice(0, 10) >= tiepNhan.slice(0, 10)) tatCa.add(r);
      }
    }
    let ve: TrangThai | null = null;
    if (tatCa.size) {
      const tt = [...tatCa].map((r) => trangThaiPo(r, hn));
      ve = tt.includes("Quá hạn") ? "Quá hạn" : tt.includes("Chưa về") ? "Chưa về" : "Đúng hạn";
    }
    const soNgay = (tu: string, den: string) => Math.max(0, Math.round(((msCua(den) - msCua(tu)) / 86_400_000) * 10) / 10);
    const ngayDon = chuanNgay(row.don_lk_ngay_dat);
    const tocDoDon = ngayDon && tiepNhan ? soNgay(tiepNhan, ngayDon) : null;
    const ngayPo = [...truc].map((r) => chuanNgay(r.ngayTao)).filter((v): v is string => !!v).sort()[0];
    const mocGoc = ngayDon ?? tiepNhan;
    const tocDoPo = ngayPo && mocGoc ? soNgay(mocGoc, ngayPo) : null;
    return { ...row, [COT_PO_VE_SO_DU_KIEN]: ve, [COT_TOC_DO_DAT_DON_LK]: tocDoDon, [COT_TOC_DO_RA_PO]: tocDoPo };
  });
  return { rows: out, labels: NHAN };
}
