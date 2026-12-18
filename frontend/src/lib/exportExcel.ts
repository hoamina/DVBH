import { api } from "../api/client";
import { veTiengViet } from "../i18n/tr";
import type { LinhKienLoiItem } from "../types";
import { pickExportColumns } from "../components/ExportColumnPicker";
import { exportTemplateKey } from "./exportTemplate";
import { taoSheetMauTinhLuong } from "./exportMauTinhLuong";
import { taiGhiDeDoiTac } from "./doiTacChuan";
import { taoSheetMauTinhBaoCao } from "./exportMauTinhBaoCao";
import { COT_DG_1, COT_DG_2, cotFormTon } from "./exportMauFormTon";
import { ghiFileExcel, napXlsxGhi, taoSheetTuDong } from "./excelChung";
import { tr } from "../i18n/tr";
import { ktvTrienKhaiXuat } from "./ktvHienThi";
import { DiaGioiIndex, NHAN_CAP_1, NHAN_CAP_2, coTienTo, diaGioiModeHienTai, khoaTen, type QuyDoiRow } from "./diaGioi";

/**
 * Xuat mang du lieu ra file .xlsx that (thay the stub exportExcel() cua mockup).
 * Import dong (dynamic import) de xlsx (~1MB) chi tai khi nguoi dung thuc su xuat file,
 * khong lam nang bundle chinh cua ung dung.
 *
 * headerLabels (tuy chon): map "field key -> nhan tieng Viet" de doi ten cot tren Excel giong het
 * cot hien thi tren man hinh (thay vi khoa noi bo nhu "khach_hang", "thoi_gian_cskh_tiep_nhan").
 * Key khong co trong map van giu nguyen ten khoa goc (khong am tham mat cot nao).
 */
// Truong KHONG duoc xuat ra Excel o bat ky dau trong app theo mac dinh (url anh tho, khong phai du
// lieu bao cao) - loai bo ngay tai day (1 diem duy nhat) thay vi phai sua tung noi goi
// exportRowsToExcel. CHOT 2026-08-03: rieng "Danh sach tong" cho Admin van duoc xuat cot nay (can
// tra cuu anh khi xu ly khieu nai/doi soat) - noi goi truyen includeFields: ["link_hinh_anh"] de bo
// qua loai tru CHI cho lan xuat do, khong doi mac dinh cho moi noi khac.
// "_dg" = khoa noi bo cua dong bao cao gom theo dia gioi (lib/diaGioi.ts gopBangTheoTinh), khong xuat.
const EXCLUDED_EXPORT_FIELDS = ["link_hinh_anh", "_dg"];

export async function exportRowsToExcel<T extends object>(
  rows: T[],
  filename: string,
  sheetName = "Data",
  headerLabels?: Record<string, string>,
  options?: { includeFields?: string[]; skipColumnPicker?: boolean },
) {
  // Ghi bang xlsx-js-style (giu kieu o) - moi file qua ghiFileExcel: to mau + vien + dich theo ngon ngu (excelChung.ts, 2026-12-05).
  const XLSX = await napXlsxGhi();
  // "Mẫu tính lương" (2026-10-28) doc tu dong THO (truoc khi loai cot/doi nhan) - chi danh sach CA moi co.
  const laDanhSachCa = laDongCa(rows[0] as Record<string, unknown> | undefined);
  let cleanedRows = rows.map((row) => omitExcludedFields(row, options?.includeFields ?? []));
  // 2026-12-16 (chu he thong): "KTV triển khai" trong -> ten tai khoan tram (ky_thuat_vien). Chi ap dong CO cot ktv_trien_khai.
  cleanedRows = cleanedRows.map((r) => ("ktv_trien_khai" in r ? { ...r, ktv_trien_khai: ktvTrienKhaiXuat(r) } : r));
  let labels = headerLabels;
  // Danh sach CA (dong co id + tinh + quan_huyen): them 2 cot dia gioi theo nut Cũ/Mới (lib/diaGioi.ts), dat ten
  // tieng Viet cho cac cot dia chi tho - 1 diem chung cho moi file xuat danh sach ca.
  if (laDanhSachCa) {
    const dg = await themCotDiaGioi(cleanedRows);
    cleanedRows = dg.rows;
    labels = { ...(headerLabels ?? {}), ...dg.labels };
    // v1.773: 3 cot PO (PO ve so du kien + Toc do dat don LK + Toc do ra PO, v1.811) - lay theo lo tu cache PO tren trinh duyet, khong goi D1 (lib/exportCotPoCa.ts).
    const { themCotPoCa } = await import("./exportCotPoCa");
    const po = await themCotPoCa(cleanedRows);
    cleanedRows = po.rows;
    labels = { ...labels, ...po.labels };
  }
  // Ke ca khi moi dong deu NULL (file chi co ca khong phai Odoo) -> van doi nhan "Số linh kiện lỗi", khong lo ten cot tho.
  if (cleanedRows.some((r) => "linh_kien_loi" in r)) {
    const lk = tachLinhKienLoi(cleanedRows);
    cleanedRows = lk.rows;
    labels = { ...(labels ?? {}), ...lk.labels };
  }
  // Cot NOI BO luon la nhan tieng Viet (nhan lay tu cot tren man hinh co the da duoc dich - doi nguoc) de "mau tai file"
  // da luu khong lech khi doi ngon ngu; tieu de that tren Excel dich theo ngon ngu dang chon LUC GHI FILE (taoSheetTuDong
  // -> tieuDeExcel, CHOT 2026-11-03 - thay quyet dinh cu "Excel luon tieng Viet"). Rieng "Mẫu tính lương" giu tieng Viet.
  if (labels) labels = Object.fromEntries(Object.entries(labels).map(([k, v]) => [k, veTiengViet(v)]));
  const exportRows = cleanedRows.map((row) => remapKeys(row, labels ?? {}));
  // "Mau tai file" ca nhan (2026-10-23): hien bang chon cot (bat/tat, keo doi vi tri, luu localStorage) truoc khi tai -
  // components/ExportColumnPicker.tsx + lib/exportTemplate.ts. Cot = hop tieu de theo thu tu xuat hien (nhu json_to_sheet).
  const allCols: string[] = [];
  const seen = new Set<string>();
  for (const r of exportRows) for (const k of Object.keys(r)) if (!seen.has(k)) (seen.add(k), allCols.push(k));
  let header = allCols;
  if (allCols.length > 0 && !options?.skipColumnPicker) {
    const tplKey = exportTemplateKey(filename);
    const presets = laDanhSachCa
      ? [
          { key: "tinh-luong", label: tr("Mẫu tính lương"), moTa: tr("Tải ngay theo đúng cột, thứ tự, tiêu đề file mẫu tính lương") },
          { key: "tinh-bao-cao", label: tr("Mẫu tính báo cáo"), moTa: tr("Tải ngay theo đúng 67 cột, thứ tự, tiêu đề file mẫu tính báo cáo (cột app không lưu để trống)") },
          // "Form tồn" (2026-12-03, chu he thong: "bo sung nut tai form ton o tat ca cac ui tai excel"): moi danh sach ca, khong con
          // rieng quan_ly_ton. Cot Quan ly ton ma file khac khong co (tuoi ton, giai trinh, PO, don LK...) de trong.
          { key: "form-ton", label: tr("Form tồn"), moTa: tr("Tải theo cột, thứ tự, tiêu đề file Form tồn; các cột khác đang tích nối tiếp phía sau (không tích cột nào = nối tất cả)") },
        ]
      : [];
    const picked = await pickExportColumns(filename, allCols, tplKey, presets);
    if (!picked) return; // nguoi dung huy - khong tai
    if ("preset" in picked && picked.preset === "form-ton") {
      // "Form tồn" (2026-11-20): 52 cot mau truoc, roi NOI cac cot he thong khong nam trong mau theo thu tu + tich chon cua bang
      // chon cot; khong tich cot nao -> noi tat ca. Cot he thong da duoc mau thay the (cung truong tho / cung tieu de) khong lap lai.
      const mau = cotFormTon();
      const nhanCua = (k: string) => labels?.[k] ?? veTiengViet(k);
      const daCo = new Set<string>([...mau.flatMap((c) => c.nguon).map(nhanCua), ...mau.map((c) => c.tieuDe)]);
      const noiThem = (picked.cols.length ? picked.cols : picked.order).filter((c) => !daCo.has(c));
      const tieuDeMau = mau.map((c) => c.tieuDe);
      const dong = cleanedRows.map((r, i) => {
        const o: Record<string, unknown> = {};
        for (const c of mau) o[c.tieuDe] = c.lay(r);
        for (const c of noiThem) o[c] = exportRows[i][c];
        return o;
      });
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, taoSheetTuDong(XLSX, dong, [...tieuDeMau, ...noiThem], new Set(tieuDeMau)), sheetName);
      ghiFileExcel(XLSX, wb, filename.replace(/(\.xlsx)?$/i, "_form_ton.xlsx"));
      return;
    }
    if ("preset" in picked && picked.preset === "tinh-bao-cao") {
      // "Mẫu tính báo cáo" (2026-11-21): 67 cot co dinh cua file mau, doc tu dong ca THO nhu Mẫu tính lương.
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, taoSheetMauTinhBaoCao(XLSX, rows as Record<string, unknown>[]), "Sheet1");
      ghiFileExcel(XLSX, wb, filename.replace(/(\.xlsx)?$/i, "_mau_tinh_bao_cao.xlsx"), { khongDich: true });
      return;
    }
    if ("preset" in picked) {
      const wb = XLSX.utils.book_new();
      // Cot "Đối tác": lua chon Admin sua tay duoc uu tien (lib/doiTacChuan.ts); loi mang -> van xuat theo tu tinh.
      const ghiDe = await taiGhiDeDoiTac().catch(() => undefined);
      XLSX.utils.book_append_sheet(wb, taoSheetMauTinhLuong(XLSX, rows as Record<string, unknown>[], ghiDe), "Sheet1");
      ghiFileExcel(XLSX, wb, filename.replace(/(\.xlsx)?$/i, "_mau_tinh_luong.xlsx"), { khongDich: true });
      return;
    }
    header = picked.cols;
  }
  const worksheet = taoSheetTuDong(XLSX, exportRows, header);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
  ghiFileExcel(XLSX, workbook, filename);
}

/** 2026-11-11 (chu he thong: "data tai ve khong tach danh sach linh kien ra nua"): cot JSON "linh_kien_loi" ghi thanh 1 cot
 * "Linh kiện lỗi" duy nhat - moi linh kien "Mã - Tên", cach nhau "; ". Thay ban 2026-10-22 tach 12 cot "LK lỗi N - <trường>" cho
 * moi linh kien (file rat rong). Chi tiet tung truong xem tab "Lỗi linh kiện" trong chi tiet ca. */
function tachLinhKienLoi(rows: Record<string, unknown>[]): { rows: Record<string, unknown>[]; labels: Record<string, string> } {
  const out = rows.map((r) => {
    let items: LinhKienLoiItem[] = [];
    if (typeof r.linh_kien_loi === "string" && r.linh_kien_loi) {
      try {
        const arr = JSON.parse(r.linh_kien_loi);
        if (Array.isArray(arr)) items = arr as LinhKienLoiItem[];
      } catch {
        /* JSON hong - de trong */
      }
    }
    const text = items
      .map((it) => [it.ma_linh_kien, it.ten_linh_kien].filter((x) => x != null && String(x).trim() !== "").join(" - "))
      .filter(Boolean)
      .join("; ");
    return { ...r, linh_kien_loi: text };
  });
  return { rows: out, labels: { linh_kien_loi: "Linh kiện lỗi" } };
}

function laDongCa(row: Record<string, unknown> | undefined): boolean {
  return !!row && "id" in row && "tinh" in row && "quan_huyen" in row;
}

// Cot dia chi THO giu lai de doi chieu (ten khac 2 cot theo che do de khong trung tieu de).
const NHAN_COT_THO: Record<string, string> = {
  tinh: "Tỉnh (gốc)",
  quan_huyen: "Quận/Huyện (gốc)",
  tinh_moi: "Tỉnh mới (Odoo)",
  xa_moi: "Xã mới (Odoo)",
  tinh_cu: "Tỉnh cũ (Odoo)",
  huyen_cu: "Huyện cũ (Odoo)",
  xa_cu: "Xã cũ (Odoo)",
};

/** Them "Tỉnh cũ" + "Quận/Huyện" (che do Cũ) hoac "Tỉnh mới" + "Xã/Phường mới" (che do Mới) - CUNG cach chuan hoa + quy
 * doi voi bang bao cao (DiaGioiIndex, bang "Quy đổi tỉnh"). Chen ngay truoc cot "tinh". */
export async function themCotDiaGioi(rows: Record<string, unknown>[]): Promise<{ rows: Record<string, unknown>[]; labels: Record<string, string> }> {
  const mode = diaGioiModeHienTai();
  let quyDoi: QuyDoiRow[] = [];
  try {
    quyDoi = (await api.get<{ rows: QuyDoiRow[] }>("/dia-gioi/quy-doi")).rows;
  } catch {
    /* khong tai duoc bang quy doi -> van xuat, tinh cu chua quy doi se ghi "(chưa quy đổi)" */
  }
  const idx = new DiaGioiIndex(quyDoi);
  const s = (v: unknown) => (typeof v === "string" ? v : v == null ? null : String(v));
  // Cap 2: gop bien the co/khong tien to ("Huyện X" / "X") ve 1 ten - uu tien ten co tien to xuat hien trong file.
  const tenCap2 = new Map<string, string>();
  for (const r of rows) {
    const raw = s(mode === "moi" ? r.xa_moi : r.quan_huyen)?.trim();
    if (!raw) continue;
    const k = khoaTen(raw);
    const co = tenCap2.get(k);
    if (!co || (!coTienTo(co) && coTienTo(raw))) tenCap2.set(k, raw.replace(/\s+/g, " "));
  }
  const out = rows.map((r) => {
    const cap1 = idx.tinh(mode, { tinh: s(r.tinh), tinh_moi: s(r.tinh_moi) });
    const raw2 = s(mode === "moi" ? r.xa_moi : r.quan_huyen)?.trim();
    const cap2 = raw2 ? (tenCap2.get(khoaTen(raw2)) ?? raw2) : "";
    const o: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(r)) {
      if (k === "tinh") {
        o[COT_DG_1] = cap1;
        o[COT_DG_2] = cap2;
      }
      o[k] = v;
    }
    return o;
  });
  return { rows: out, labels: { ...NHAN_COT_THO, [COT_DG_1]: NHAN_CAP_1[mode], [COT_DG_2]: NHAN_CAP_2[mode] } };
}

function omitExcludedFields<T extends object>(row: T, includeFields: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = { ...(row as unknown as Record<string, unknown>) };
  for (const field of EXCLUDED_EXPORT_FIELDS) {
    if (!includeFields.includes(field)) delete out[field];
  }
  return out;
}

function remapKeys(row: Record<string, unknown>, headerLabels: Record<string, string>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    out[headerLabels[key] ?? veTiengViet(key)] = value;
  }
  return out;
}
