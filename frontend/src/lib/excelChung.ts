import type * as XLSXNS from "xlsx";
import { NGON_NGU_TRANG, tr } from "../i18n/tr";
import { gt } from "./banDichDuLieu";

/**
 * Dung chung cho MOI file Excel tai ve (CHOT 2026-11-03, chu he thong): "cot ngay thang dinh dang dd/mm/yyyy hh:mm:ss,
 * khong co gio thi dd/mm/yyyy; tieu de theo ngon ngu nguoi dung". Tach file rieng (khong de trong exportExcel.ts) vi
 * ExportColumnPicker.tsx cung dung ma exportExcel.ts lai import file do.
 */

const EXCEL_EPOCH = Date.UTC(1899, 11, 30);
export const DINH_DANG_NGAY = "dd/mm/yyyy";
export const DINH_DANG_NGAY_GIO = "dd/mm/yyyy hh:mm:ss";

/** Tieu de cot tren Excel theo ngon ngu dang chon. Cot noi bo luon la nhan tieng Viet (mau chon cot luu theo nhan nay,
 * doi ngon ngu khong mat mau) - chi dich luc ghi file / hien bang chon cot. Nhan ghep "A - B" (vd "03/10 - Đã GT",
 * "LK lỗi 2 - Mã linh kiện") dich tung phan. Chua co trong tu dien -> giu tieng Viet. */
export function tieuDeExcel(col: string): string {
  const d = tr(col);
  if (d !== col || NGON_NGU_TRANG === "vi") return d;
  // Nhan danh so "1. Dưới 4h" (cot theo mau Excel co so thu tu) -> giu so, dich phan sau (2026-12-05).
  const so = /^(\d+[.)]\s*)(.+)$/.exec(col);
  if (so) {
    const sau = tieuDeExcel(so[2]);
    if (sau !== so[2]) return so[1] + sau;
  }
  if (!col.includes(" - ")) return d;
  return col
    .split(" - ")
    .map((p) => {
      const lk = /^LK lỗi (\d+)$/.exec(p);
      return lk ? tr("LK lỗi {0}", lk[1]) : tr(p);
    })
    .join(" - ");
}

// Cot NGAY GIO cua file tai ve (CHOT 2026-11-04, chu he thong sua lai): CHI cot dang ghi "yyyy-mm-dd hh:mm[:ss]" moi doi
// dinh dang; cot chi co ngay (yyyy-mm-dd), cot da la dd/mm/yyyy, ISO "T…Z" va moi cot khac giu NGUYEN nhu truoc.
const RE_NGAY_GIO = /^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}):(\d{2})(?::(\d{2}))?)?$/;

/** "yyyy-mm-dd[ hh:mm[:ss]]" (gio VN luu nguyen, khong doi mui gio) -> o ngay that: co gio = dd/mm/yyyy hh:mm:ss, dong
 * khong co gio trong cot ngay gio = dd/mm/yyyy. Khong khop / ngay khong ton tai -> null. */
function oNgayGioExport(v: unknown): XLSXNS.CellObject | null {
  if (typeof v !== "string") return null;
  const m = RE_NGAY_GIO.exec(v.trim());
  if (!m) return null;
  const [y, mo, d, h, mi, se] = [+m[1], +m[2], +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0)];
  if (y < 1900 || mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || se > 59) return null;
  const ms = Date.UTC(y, mo - 1, d, h, mi, se);
  if (new Date(ms).getUTCDate() !== d) return null;
  return { t: "n", v: Math.round((ms - EXCEL_EPOCH) / 1000) / 86400, z: m[4] != null ? DINH_DANG_NGAY_GIO : DINH_DANG_NGAY };
}

/** Dung sheet tu cac dong (khoa = cot noi bo): dong 1 = tieu de da dich. Cot ngay gio = MOI gia tri khac rong deu dang
 * "yyyy-mm-dd[ hh:mm[:ss]]" VA co it nhat 1 gia tri co gio -> o ngay that. Cac o khac giu kieu nhu json_to_sheet truoc
 * day (so/bool/chuoi, khong doi gia tri). */
/** GIA TRI o chuoi theo ngon ngu dang chon (CHOT 2026-11-30, chu he thong: "file tai ve chon EN/ID van hien tieng Viet o cac lua
 * chon he thong nhu ly do ton, ly do qua han..."): dung gt() nhu man hinh (ban dich lua chon Cai dat -> tu dien gia tri CRM/Odoo).
 * Khop nguyen o truoc; khong khop thi thu tach "A; B" / "A, B" (nhieu lua chon ghep) - chi dung khi co it nhat 1 phan duoc dich.
 * Chu tu do / ten / ma khong co trong ban dich -> giu nguyen. Thay quyet dinh cu "gia tri Excel giu tieng Viet". */
export function giaTriExcel(v: string): string {
  if (NGON_NGU_TRANG === "vi" || !v) return v;
  const d = gt(v);
  if (d !== v) return d;
  for (const sep of ["; ", ", "]) {
    if (!v.includes(sep)) continue;
    const parts = v.split(sep);
    const dich = parts.map((p) => gt(p));
    if (dich.some((x, i) => x !== parts[i])) return dich.join(sep);
  }
  return v;
}

/** giuTieuDe: cot cua mau co dinh giu nguyen tieu de VA gia tri tieng Viet. giuGiaTri: ca sheet giu gia tri tieng Viet (file MAU de
 * nguoi dung dien roi tai len lai - parser doc gia tri tieng Viet). */
export function taoSheetTuDong(
  XLSX: typeof XLSXNS,
  rows: Record<string, unknown>[],
  cols: string[],
  giuTieuDe?: Set<string>,
  giuGiaTri = false,
): XLSXNS.WorkSheet {
  const ws: XLSXNS.WorkSheet = {};
  const laCotNgay = cols.map((c) => {
    let coGio = false;
    for (const r of rows) {
      const v = r[c];
      if (v == null || v === "") continue;
      const o = oNgayGioExport(v);
      if (!o) return false;
      if (o.z === DINH_DANG_NGAY_GIO) coGio = true;
    }
    return coGio;
  });
  cols.forEach((c, ci) => {
    // giuTieuDe: cot cua mau co dinh (vd "Form tồn") giu nguyen tieu de tieng Viet o moi ngon ngu.
    ws[XLSX.utils.encode_cell({ r: 0, c: ci })] = { t: "s", v: giuTieuDe?.has(c) ? c : tieuDeExcel(c) };
  });
  rows.forEach((r, ri) => {
    cols.forEach((c, ci) => {
      const v = r[c];
      if (v == null || v === "") return;
      let o: XLSXNS.CellObject | null = null;
      if (laCotNgay[ci]) o = oNgayGioExport(v);
      else if (typeof v === "number") o = Number.isFinite(v) ? { t: "n", v } : { t: "s", v: String(v) };
      else if (typeof v === "boolean") o = { t: "b", v };
      else if (typeof v === "object") o = { t: "s", v: JSON.stringify(v) };
      else o = { t: "s", v: giuGiaTri || giuTieuDe?.has(c) ? String(v) : giaTriExcel(String(v)) };
      if (o) ws[XLSX.utils.encode_cell({ r: ri + 1, c: ci })] = o;
    });
  });
  ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length, c: Math.max(0, cols.length - 1) } });
  // Mang THUA: chi dat do rong cho cot ngay gio. Phan tu {} (khong co width) bi SheetJS ghi thanh cot rong 0 -> Excel hien
  // nhu cot bi an (loi v1.518-1.520); o trong mang thua thi SheetJS bo qua, cot giu do rong mac dinh.
  const doRong: XLSXNS.ColInfo[] = [];
  laCotNgay.forEach((la, ci) => {
    if (la) doRong[ci] = { wch: 19 };
  });
  ws["!cols"] = doRong;
  return ws;
}

// ====================== GHI FILE: TO MAU + VIEN + DICH (CHOT 2026-12-05, chu he thong) ======================
// "Các file excel tải về đều tô màu và tạo viền báo cáo cho đẹp. ngôn ngữ tải về đúng theo ngôn ngữ đang lựa chọn."
// MOI duong ghi file .xlsx cua app di qua ghiFileExcel(): (1) dich o chu theo ngon ngu dang chon (tieu de / gia tri co trong tu dien hoac
// ban dich lua chon - chu tu do, ten, ma giu nguyen) tru khi khongDich (file MAU de tai len lai, mau co dinh tieng Viet); (2) sheet CHUA co
// kieu (khong o nao co .s) duoc to: dong tieu de nen xanh chu trang dam, vien moi o, dong xen ke xam nhat, dong "Tổng" dam nen xanh nhat,
// do rong cot theo noi dung, loc tren tieu de. Sheet da tu to (bao cao thang - baoCaoThangExcel.ts) giu nguyen kieu, chi dich.
// Ghi bang xlsx-js-style (ban SheetJS co ghi kieu o; doc file van dung "xlsx").

/** xlsx-js-style la goi CommonJS (UMD): import dong co the chi co "default" - lay ca 2 kieu. Kieu tra ve = kieu "xlsx" (API giong het). */
export async function napXlsxGhi(): Promise<typeof XLSXNS> {
  const m = (await import("xlsx-js-style")) as unknown as typeof XLSXNS & { default?: typeof XLSXNS };
  return m.utils ? m : m.default!;
}

type OKieu = XLSXNS.CellObject & { s?: Record<string, unknown> };
const VIEN_NHAT = { style: "thin", color: { rgb: "D0D5DD" } };
const VIEN_DAU = { style: "thin", color: { rgb: "8FB8F0" } };
const VIEN = { top: VIEN_NHAT, bottom: VIEN_NHAT, left: VIEN_NHAT, right: VIEN_NHAT };
const KIEU_DAU = {
  font: { bold: true, color: { rgb: "FFFFFF" }, sz: 11 },
  fill: { patternType: "solid", fgColor: { rgb: "0071E3" } },
  alignment: { horizontal: "center", vertical: "center", wrapText: true },
  border: { top: VIEN_DAU, bottom: VIEN_DAU, left: VIEN_DAU, right: VIEN_DAU },
};
const KIEU_THUONG = { border: VIEN, alignment: { vertical: "center" } };
const KIEU_XEN = { border: VIEN, alignment: { vertical: "center" }, fill: { patternType: "solid", fgColor: { rgb: "F5F5F7" } } };
const KIEU_TONG = { border: VIEN, alignment: { vertical: "center" }, font: { bold: true }, fill: { patternType: "solid", fgColor: { rgb: "E3EEFD" } } };
/** Tren nguong nay (so o) chi to dong tieu de + do rong cot - file rat lon (Danh sach tong) to tung o lam trinh duyet cham / het bo nho. */
const NGUONG_TO_TUNG_O = 400_000;
const RE_TONG = /^(tổng|total|jumlah|grand total)/i;

/** To 1 sheet "tu do" (tieu de o dong 1). */
export function lamDepSheet(XLSX: typeof XLSXNS, ws: XLSXNS.WorkSheet): void {
  if (!ws["!ref"]) return;
  const rg = XLSX.utils.decode_range(ws["!ref"]);
  const soDong = rg.e.r - rg.s.r + 1;
  const soCot = rg.e.c - rg.s.c + 1;
  const toHet = soDong * soCot <= NGUONG_TO_TUNG_O;
  const doDai: number[] = new Array(soCot).fill(0);
  for (let r = rg.s.r; r <= rg.e.r; r++) {
    const dau = r === rg.s.r;
    if (!dau && !toHet) {
      // file lon: chi do do rong (100 dong dau du dai dien)
      if (r - rg.s.r > 100) break;
    }
    const o0 = ws[XLSX.utils.encode_cell({ r, c: rg.s.c })] as OKieu | undefined;
    const laTong = !dau && typeof o0?.v === "string" && RE_TONG.test(o0.v.trim());
    const kieu = dau ? KIEU_DAU : laTong ? KIEU_TONG : (r - rg.s.r) % 2 === 0 ? KIEU_XEN : KIEU_THUONG;
    for (let c = rg.s.c; c <= rg.e.c; c++) {
      const k = XLSX.utils.encode_cell({ r, c });
      let o = ws[k] as OKieu | undefined;
      const text = o?.w ?? (o?.v == null ? "" : String(o.v));
      const dai = o?.z && String(o.z).includes("h") ? 19 : Math.min(60, text.length + 2);
      if (dai > doDai[c - rg.s.c]) doDai[c - rg.s.c] = dai;
      if (!dau && !toHet) continue;
      if (!o) {
        o = { t: "s", v: "" };
        ws[k] = o;
      }
      // v1.770 (loi 10/12 "file tai ve bi sai format": cot tien / so dem hien "00/01/1900 00:00:00"): PHAI la ban sao - xlsx-js-style khi ghi o
      // ngay (co .z) chep numFmt vao CHINH object kieu cua o -> object dung chung lam moi o so phia sau cung thanh dinh dang ngay gio.
      o.s = { ...kieu };
    }
  }
  // Do rong: tieu de duoc xuong dong (wrapText) nen khong de tieu de dai keo rong qua 30; giu do rong san co neu lon hon.
  const cu = (ws["!cols"] ?? []) as XLSXNS.ColInfo[];
  ws["!cols"] = doDai.map((d, i) => ({ wch: Math.max(8, Math.min(60, d), cu[i]?.wch ?? 0) }));
  ws["!rows"] = [{ hpt: 32 }];
  if (soDong > 1) ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: rg.s, e: { r: rg.e.r, c: rg.e.c } }) };
}

function daCoKieu(ws: XLSXNS.WorkSheet): boolean {
  for (const k of Object.keys(ws)) if (k[0] !== "!" && (ws[k] as OKieu).s) return true;
  return false;
}

/** Dich moi o chu cua sheet theo ngon ngu dang chon: cau co trong tu dien giao dien (tieuDeExcel) -> lua chon / gia tri (giaTriExcel). */
function dichSheet(ws: XLSXNS.WorkSheet): void {
  if (NGON_NGU_TRANG === "vi") return;
  for (const k of Object.keys(ws)) {
    if (k[0] === "!") continue;
    const o = ws[k] as OKieu;
    if (o.t !== "s" || typeof o.v !== "string" || !o.v) continue;
    const goc = o.v;
    let d = tieuDeExcel(goc);
    if (d === goc) d = giaTriExcel(goc);
    if (d !== goc) {
      o.v = d;
      delete o.w;
    }
  }
}

/** Ghi workbook ra file (diem ghi DUY NHAT cua app): dich + to mau roi tai ve. XLSX nen la ban napXlsxGhi() de giu kieu o. */
export function ghiFileExcel(XLSX: typeof XLSXNS, wb: XLSXNS.WorkBook, filename: string, opts?: { khongDich?: boolean }): void {
  for (const ten of wb.SheetNames) {
    const ws = wb.Sheets[ten];
    if (!opts?.khongDich) dichSheet(ws);
    if (!daCoKieu(ws)) lamDepSheet(XLSX, ws);
  }
  XLSX.writeFile(wb, filename, { cellStyles: true });
}
