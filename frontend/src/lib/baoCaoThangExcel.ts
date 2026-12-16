// "Báo cáo tháng" (2026-12-02): dung 2 file Excel tu JSON cua GET /bao-cao-thang/hen-lich-120 va /bao-cao-thang/kpi.
// So lieu server da tinh bang DUNG ham cua man goc (Quan ly khao sat, Bao cao theo nganh, Doanh thu, Ca lap, Ty le giai trinh);
// o day chi gop theo ma KTV / khu vuc chuan (giong cac man khac: lib/khuVucShortLabel.ts) va tinh ty le tu tong tu / mau.
// Noi dung file (tieu de, giai thich) giu tieng Viet theo mau KPI cua cong ty.
import { ktvTrienKhaiXuat } from "./ktvHienThi";
import type * as XLSXNS from "xlsx-js-style";
import { ghiFileExcel } from "./excelChung";
import { khuVucGop, shortKhuVuc, soSanhNhom, gopDongTheoKhuVuc } from "./khuVucShortLabel";
import { KHU_VUC_AN_KHOI_BAO_CAO } from "../constants";
import { apLuatNhomCa } from "./nhomCa";

type Cell = string | number | null | XLSXNS.CellObject;
type Num = Record<string, number>;

const maKtv = (s: string): string | null => /^\(([^)]+)\)/.exec(s.trim())?.[1]?.trim() ?? null;
const tenBoMa = (s: string) => s.replace(/^\([^)]*\)\s*/, "").trim();
// Ten ghep "<KTV cap 2> [ma tram]" (v1.736, backend lib/ktvHienThi.ts): tach hau to tram de gop theo (ma KTV + tram) va giu hau to khi doi ten moi nhat.
const tachTram = (s: string): { goc: string; hauTo: string } => {
  const t = s.trim();
  const m = / \[[^[\]]+\]$/.exec(t);
  return m ? { goc: t.slice(0, m.index), hauTo: m[0] } : { goc: t, hauTo: "" };
};
const tenKtvMoi = (raw: string, tenMoiNhat: Record<string, string>): string => {
  const { goc, hauTo } = tachTram(raw);
  const ma = maKtv(goc);
  return tenBoMa((ma && tenMoiNhat[ma]) || goc) + hauTo;
};
const n = (v: unknown) => Number(v) || 0;
const tyLe = (tu: number, mau: number): Cell => (mau ? { t: "n", v: tu / mau, z: "0.0%" } : null);
const nhanKv = (kv: string | null | undefined) => (kv ? shortKhuVuc(khuVucGop(kv)) : "");

/** "YYYY-MM-DD[ HH:MM[:SS]]" -> o ngay that cua Excel (khong lech mui gio: tinh theo UTC tren chuoi gio VN). */
function oNgay(v: unknown): Cell {
  if (typeof v !== "string") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(v.trim());
  if (!m) return v || null;
  const ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
  return { t: "n", v: ms / 86_400_000 + 25569, z: m[4] ? "dd/mm/yyyy hh:mm" : "dd/mm/yyyy" };
}

// ---------- Dinh dang (v1.693, chu he thong "tô màu, làm đẹp báo cáo với màu sắc và viền"): goi xlsx-js-style (SheetJS + ghi style). ----------
// Mau theo skill giao-dien-apple: tieu de nen xanh #0071E3 chu trang; dong tong nen xanh nhat; vien manh xam; ty le 120' theo nguong KPI
// (muc tieu 90%, nguong = 60% muc tieu = 54% - file mau "Bộ KPI": G20 = H20*60%).
const MAU = { xanh: "0071E3", xanhNhat: "E8F1FC", vien: "D2D2D7", chu: "1D1D1F", xam: "86868B",
  camChuDam: "C26400", laNen: "E2F6E7", laChu: "1D8A3C", camNen: "FFF1DC", camChu: "9C4F00", doNen: "FFE7E5", doChu: "D70015" };
const VIEN = { style: "thin" as const, color: { rgb: MAU.vien } };
const VIEN_4 = { top: VIEN, bottom: VIEN, left: VIEN, right: VIEN };
const FONT = "Calibri";
const NGUONG_120 = { dat: 0.9, nguong: 0.54 };

interface TuyChonSheet {
  /** Dong tieu de bang (1-based); 0 = sheet chi co van ban (huong dan). Dong truoc dong tieu de = van ban dau trang. */
  hangTieuDe?: number;
  /** So dong cuoi nam NGOAI vung loc (dong tong - sap xep khong bi xao tron). */
  boCuoi?: number;
  /** Cot ty le 120' (0-based) - to xanh / cam / do theo nguong KPI. */
  cotTyLe?: number[];
  /** Cot so ca loi (0-based) - > 0 chu do dam. */
  cotLoi?: number[];
  /** Cot "Độ khớp" (file KPI) - Khớp xanh la / Gần đúng cam / Chưa có nguồn xam. */
  cotKhop?: number;
  /** Cot "Toàn bộ" (file KPI) - nen xanh nhat, dam. */
  cotTong?: number;
  /** v1.698: cot tinh toan (khong co san tren CRM/Odoo) - tieu de nen cam dam de phan biet cot du lieu goc. */
  cotTinh?: number[];
  /** v1.698: to o theo gia tri cua 1 cot: { cot, mau: { "<gia tri>": [nen, chu] } }. */
  mauTheoGiaTri?: { cot: number; mau: Record<string, [string, string]> }[];
  /** v1.698: o chu KHONG tu xuong dong (bang du lieu dai, vd sheet DATA) - giu moi dong 1 hang. */
  khongXuongDong?: boolean;
}

type O = XLSXNS.CellObject & { s?: Record<string, unknown> };

function sheet(XLSX: typeof XLSXNS, rows: Cell[][], widths: number[], tc: TuyChonSheet = {}): XLSXNS.WorkSheet {
  const hangTieuDe = tc.hangTieuDe ?? 1;
  const boCuoi = tc.boCuoi ?? 0;
  const ws = XLSX.utils.aoa_to_sheet(rows.map((r) => r.map((c) => (c === null ? "" : c))));
  ws["!cols"] = widths.map((wch) => ({ wch }));
  const soCot = hangTieuDe ? rows[hangTieuDe - 1]?.length ?? 0 : 1;
  if (hangTieuDe && rows.length > 1 && soCot)
    ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: hangTieuDe - 1, c: 0 }, e: { r: rows.length - 1 - boCuoi, c: soCot - 1 } }) };
  const chieuCao: { hpt?: number }[] = [];
  const o = (r: number, c: number): O => {
    const k = XLSX.utils.encode_cell({ r, c });
    if (!ws[k]) ws[k] = { t: "s", v: "" };
    return ws[k] as O;
  };
  const laDongTong = (row: Cell[]) => row.some((x) => typeof x === "string" && (/^TỔNG/.test(x) || x === "Toàn bộ"));
  rows.forEach((row, r) => {
    // Van ban (dau trang / sheet huong dan): tieu de lon xanh, de muc "1. ..." dam, con lai xuong dong.
    if (!hangTieuDe || r < hangTieuDe - 1) {
      const v = row[0];
      if (v === null || v === undefined || v === "") return;
      const cell = o(r, 0);
      const laTieuDe = r === 0;
      const laMuc = typeof v === "string" && /^\d+\.\s/.test(v);
      cell.s = { font: { name: FONT, sz: laTieuDe ? 14 : 11, bold: laTieuDe || laMuc, color: { rgb: laTieuDe ? MAU.xanh : laMuc ? MAU.chu : "3A3A3C" } },
        alignment: { wrapText: true, vertical: "top" } };
      // Van ban dau trang cua sheet co bang: gop o ngang ca bang de chu khong bi don vao cot A hep.
      if (hangTieuDe) {
        (ws["!merges"] ??= []).push({ s: { r, c: 0 }, e: { r, c: soCot - 1 } });
        chieuCao[r] = { hpt: laTieuDe ? 24 : 32 };
      }
      if (!hangTieuDe) chieuCao[r] = { hpt: laTieuDe ? 24 : laMuc ? 20 : Math.max(16, Math.ceil(String(v).length / 150) * 15) };
      return;
    }
    if (!row.length) return; // dong trong ngan cach bang va dong tong
    const tieuDe = r === hangTieuDe - 1;
    const tong = !tieuDe && laDongTong(row);
    const khop = tc.cotKhop !== undefined ? row[tc.cotKhop] : null;
    for (let c = 0; c < soCot; c++) {
      const cell = o(r, c);
      const font: Record<string, unknown> = { name: FONT, sz: 11, color: { rgb: MAU.chu } };
      const s: Record<string, unknown> = { font, border: VIEN_4, alignment: { vertical: "center", wrapText: tieuDe || (cell.t === "s" && !tc.khongXuongDong) } };
      if (cell.z) s.numFmt = cell.z;
      if (tieuDe) {
        Object.assign(font, { bold: true, color: { rgb: "FFFFFF" } });
        s.fill = { fgColor: { rgb: tc.cotTinh?.includes(c) ? MAU.camChuDam : MAU.xanh } };
        s.alignment = { horizontal: "center", vertical: "center", wrapText: true };
      } else {
        if (cell.t === "n") s.alignment = { horizontal: "right", vertical: "center" };
        if (tong || c === tc.cotTong) {
          font.bold = true;
          s.fill = { fgColor: { rgb: MAU.xanhNhat } };
        }
        if (tc.cotTyLe?.includes(c) && cell.t === "n") {
          const v = Number(cell.v);
          const [nen, chu] = v >= NGUONG_120.dat ? [MAU.laNen, MAU.laChu] : v >= NGUONG_120.nguong ? [MAU.camNen, MAU.camChu] : [MAU.doNen, MAU.doChu];
          s.fill = { fgColor: { rgb: nen } };
          Object.assign(font, { bold: true, color: { rgb: chu } });
        }
        if (tc.cotLoi?.includes(c) && cell.t === "n" && Number(cell.v) > 0) Object.assign(font, { bold: true, color: { rgb: MAU.doChu } });
        if (khop === "Chưa có nguồn" && c !== tc.cotKhop) font.color = { rgb: MAU.xam };
        if (c === tc.cotKhop && typeof khop === "string") {
          const [nen, chu] = khop === "Khớp" ? [MAU.laNen, MAU.laChu] : khop === "Gần đúng" ? [MAU.camNen, MAU.camChu] : ["F5F5F7", MAU.xam];
          s.fill = { fgColor: { rgb: nen } };
          Object.assign(font, { bold: true, color: { rgb: chu } });
          s.alignment = { horizontal: "center", vertical: "center" };
        }
        for (const m of tc.mauTheoGiaTri ?? []) {
          const mau = c === m.cot && typeof cell.v === "string" ? m.mau[cell.v] : undefined;
          if (!mau) continue;
          s.fill = { fgColor: { rgb: mau[0] } };
          Object.assign(font, { bold: true, color: { rgb: mau[1] } });
        }
      }
      cell.s = s;
    }
    if (tieuDe) chieuCao[r] = { hpt: 42 };
  });
  ws["!rows"] = chieuCao;
  return ws;
}

/** xlsx-js-style la goi CommonJS (UMD): import dong co the chi co "default" (Node, mot so ban dong goi) - lay ca 2 kieu. */
async function napXlsx(): Promise<typeof XLSXNS> {
  const m = (await import("xlsx-js-style")) as typeof XLSXNS & { default?: typeof XLSXNS };
  return m.utils ? m : m.default!;
}

const KV_DVBH = ["MB1", "MB2", "MB3", "MN1", "MN2", "MN3"];
const thangVn = (thang: string) => `${thang.slice(5, 7)}/${thang.slice(0, 4)}`;

// ======================================= FILE 1: HEN LICH 120' =======================================
type DongKtv = Num & { nhom: string; loai_tru?: string };
export interface HenLichPayload {
  thang: string;
  /** v1.694: 1 lan tinh khu vuc x KTV (nhom = "<khu_vuc>\u001f<ky_thuat_vien>", KTV rong = ca chua gan KTV). 3 tap duoi cong ra tu day. */
  ktvKv: DongKtv[];
  tinh_luc?: string;
  viTri: { ktv: string; khu_vuc: string | null; tinh: string | null; so_ca: number }[];
  loi: Record<string, unknown>[];
  tenMoiNhat: Record<string, string>;
  mocLoaiTru?: string;
}

const COT_SO_120 = ["tong_tiep_nhan", "nghi_ngo_120p", "da_goi_120p", "bo_qua_120p", "thanh_cong_120p", "da_goi_120p_hen_thanh_cong", "vi_pham_120p"] as const;
const KQ_CAP_1: Record<string, string> = { "Loi khong lien he": "Lỗi không liên hệ", "Loi sai bao cao": "Lỗi sai báo cáo", "Loi khac": "Lỗi khác", "Khong loi": "Không lỗi" };
const DA_HEN: Record<string, string> = { "Da hen KH": "Đã hẹn KH", "Chua hen KH": "Chưa hẹn KH", "Khong xac dinh": "Không xác định" };

/** Cong dong khu vuc x KTV ra: ktv (moi KTV, bo ca chua gan KTV - nhu nhom theo KTV o Quan ly khao sat), khuVuc (gom ca chua gan KTV - nhu
 * nhom theo khu vuc), ktvTheoKhuVuc (chi 6 khu vuc DVBH, theo nhan rut gon de tai khoan CTV ghi nham khu vuc gop dung khu vuc chuan). */
function tachKtvKv(rows: DongKtv[]) {
  const cong = (m: Map<string, DongKtv>, k: string, r: DongKtv) => {
    const o = m.get(k) ?? ({ nhom: k } as DongKtv);
    for (const c of COT_SO_120) o[c] = (o[c] ?? 0) + n(r[c]);
    if (r.loai_tru && !o.loai_tru) o.loai_tru = r.loai_tru;
    m.set(k, o);
  };
  const ktv = new Map<string, DongKtv>();
  const khuVuc = new Map<string, DongKtv>();
  const theoKv = new Map<string, Map<string, DongKtv>>();
  for (const r of rows) {
    const [kv, tenKtv = ""] = r.nhom.split("\u001f");
    cong(khuVuc, kv, r);
    if (tenKtv) cong(ktv, tenKtv, r);
    const nhan = nhanKv(kv);
    if (!KV_DVBH.includes(nhan)) continue;
    const m = theoKv.get(nhan) ?? new Map<string, DongKtv>();
    cong(m, tenKtv, r);
    theoKv.set(nhan, m);
  }
  return {
    ktv: [...ktv.values()],
    khuVuc: [...khuVuc.values()],
    ktvTheoKhuVuc: [...theoKv.entries()].map(([khu_vuc, m]) => ({ khu_vuc, rows: [...m.values()] })),
  };
}

export async function taiFileHenLich120(goc: HenLichPayload) {
  const XLSX = await napXlsx();
  const d = { ...goc, ...tachKtvKv(goc.ktvKv) };
  // Gop dong theo MA KTV (1 KTV co the co nhieu chuoi ten cu/moi) - giong cac bao cao KTV khac (lib/ktvTen.ts phia server).
  const gop = new Map<string, { khoa: string; ma: string; ten: string; so: Num; loaiTru: string; kv: Map<string, number>; tinh: Map<string, number> }>();
  const khoaCua = (raw: string) => {
    const { goc, hauTo } = tachTram(raw.normalize("NFC"));
    return (maKtv(goc) ?? goc) + hauTo;
  };
  for (const r of d.ktv) {
    const k = khoaCua(r.nhom);
    let g = gop.get(k);
    if (!g) {
      const ma = maKtv(tachTram(r.nhom).goc);
      g = { khoa: k, ma: ma ?? "", ten: tenKtvMoi(r.nhom, d.tenMoiNhat), so: {}, loaiTru: "", kv: new Map(), tinh: new Map() };
      gop.set(k, g);
    }
    for (const c of COT_SO_120) g.so[c] = (g.so[c] ?? 0) + n(r[c]);
    if (r.loai_tru && !g.loaiTru) g.loaiTru = r.loai_tru;
  }
  for (const v of d.viTri) {
    const g = gop.get(khoaCua(v.ktv));
    if (!g) continue;
    if (v.khu_vuc) g.kv.set(khuVucGop(v.khu_vuc), (g.kv.get(khuVucGop(v.khu_vuc)) ?? 0) + n(v.so_ca));
    if (v.tinh) g.tinh.set(v.tinh, (g.tinh.get(v.tinh) ?? 0) + n(v.so_ca));
  }
  const nhieuNhat = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  const ds = [...gop.values()]
    .map((g) => ({ ...g, kvChinh: nhieuNhat(g.kv), tinhChinh: nhieuNhat(g.tinh) }))
    .sort((a, b) => soSanhNhom(a.kvChinh, b.kvChinh) || n(b.so.tong_tiep_nhan) - n(a.so.tong_tiep_nhan));

  const chuDong = (s: Num) => tyLe(n(s.tong_tiep_nhan) - n(s.nghi_ngo_120p), n(s.tong_tiep_nhan));
  const daGoiHen = (s: Num) => tyLe(n(s.tong_tiep_nhan) - (n(s.nghi_ngo_120p) - n(s.da_goi_120p_hen_thanh_cong)), n(s.tong_tiep_nhan));
  const dong = (ma: string, ten: string, kv: string, tinh: string, s: Num, lt: string): Cell[] => [
    ma, ten, kv, tinh, n(s.tong_tiep_nhan), chuDong(s), daGoiHen(s), n(s.nghi_ngo_120p), n(s.da_goi_120p), n(s.da_goi_120p_hen_thanh_cong), n(s.vi_pham_120p), lt,
  ];
  const tong: Num = {};
  for (const g of ds) for (const c of COT_SO_120) tong[c] = (tong[c] ?? 0) + n(g.so[c]);

  // --- 2 sheet dau (v1.692, chu he thong 2026-12-03): chi 6 khu vuc DVBH MB1..MN3 + 1 dong tong. ---
  const TIEU_DE_CHI_SO = ["Số ca tiếp nhận trong tháng", "% KTV chủ động 120'", "Tỷ lệ % đã gọi hẹn 120'", "SL ca KTV không hẹn trong 120' (nghi ngờ)",
    "SL ca đã gọi khảo sát 120'", "SL ca gọi được & KH xác nhận đã hẹn", "Số ca bị tính lỗi 120'"];
  const chiSo = (s: Num): Cell[] => [n(s.tong_tiep_nhan), chuDong(s), daGoiHen(s), n(s.nghi_ngo_120p), n(s.da_goi_120p), n(s.da_goi_120p_hen_thanh_cong), n(s.vi_pham_120p)];
  const congVao = (dich: Num, r: Num) => { for (const c of COT_SO_120) dich[c] = (dich[c] ?? 0) + n(r[c]); };
  const kvTheoNhan = new Map<string, Num>();
  for (const r of d.khuVuc ?? []) {
    const nhan = nhanKv(r.nhom);
    if (!KV_DVBH.includes(nhan)) continue;
    const o = kvTheoNhan.get(nhan) ?? {};
    congVao(o, r);
    kvTheoNhan.set(nhan, o);
  }
  const tongKv: Num = {};
  const sKv: Cell[][] = [["Khu vực", ...TIEU_DE_CHI_SO]];
  for (const nhan of KV_DVBH) {
    const o = kvTheoNhan.get(nhan);
    if (!o) continue;
    congVao(tongKv, o);
    sKv.push([nhan, ...chiSo(o)]);
  }
  sKv.push([], ["TỔNG DVBH", ...chiSo(tongKv)]);

  const tongKtvKv: Num = {};
  const sKtvKv: Cell[][] = [["Khu vực", "ID KTV", "Tên KTV / Trạm", ...TIEU_DE_CHI_SO, "Đang loại trừ khảo sát"]];
  const dsKtvKv = [...(d.ktvTheoKhuVuc ?? [])].sort((a, b) => KV_DVBH.indexOf(nhanKv(a.khu_vuc)) - KV_DVBH.indexOf(nhanKv(b.khu_vuc)));
  for (const nhom of dsKtvKv) {
    const g = new Map<string, { ma: string; ten: string; so: Num; loaiTru: string }>();
    for (const r of nhom.rows) {
      const k = khoaCua(r.nhom);
      const ma = maKtv(tachTram(r.nhom).goc);
      const o = g.get(k) ?? { ma: ma ?? "", ten: r.nhom ? tenKtvMoi(r.nhom, d.tenMoiNhat) : "(Ca chưa gán KTV)", so: {}, loaiTru: "" };
      congVao(o.so, r);
      if (r.loai_tru && !o.loaiTru) o.loaiTru = r.loai_tru;
      g.set(k, o);
    }
    for (const o of [...g.values()].sort((a, b) => n(b.so.tong_tiep_nhan) - n(a.so.tong_tiep_nhan))) {
      congVao(tongKtvKv, o.so);
      sKtvKv.push([nhanKv(nhom.khu_vuc), o.ma, o.ten, ...chiSo(o.so), o.loaiTru]);
    }
  }
  sKtvKv.push([], ["TỔNG DVBH", "", "", ...chiSo(tongKtvKv), ""]);

  const s1: Cell[][] = [
    ["ID KTV", "Tên KTV / Trạm", "Khu vực", "Tỉnh", "Số ca tiếp nhận trong tháng", "% KTV chủ động 120'", "Tỷ lệ % đã gọi hẹn 120'",
      "SL ca KTV không hẹn trong 120' (nghi ngờ)", "SL ca đã gọi khảo sát 120'", "SL ca gọi được & KH xác nhận đã hẹn", "Số ca bị tính lỗi 120'", "Đang loại trừ khảo sát"],
    ...ds.map((g) => dong(g.ma, g.ten, nhanKv(g.kvChinh), g.tinhChinh, g.so, g.loaiTru)),
    [],
    dong("", "TỔNG CÁC KTV", "", "", tong, ""),
  ];

  const s2: Cell[][] = [
    ["ID case", "Tên KH", "Tỉnh", "Khu vực", "Trạm xử lý", "KTV tiếp nhận", "Ngày tiếp nhận", "Ngày hẹn", "Ngày tạo log hẹn đầu tiên", "Lỗi",
      "Kết luận CSKH (cấp 1)", "Trạng thái chốt", "KH xác nhận đã hẹn?", "Người ghi nhận", "Ngày ghi nhận", "Người chốt (QC)", "Ngày chốt", "Ghi chú cuộc gọi"],
    ...d.loi.map((r) => [
      String(r.id ?? ""), String(r.khach_hang ?? ""), String(r.tinh ?? r.tinh_moi ?? ""), nhanKv(r.khu_vuc as string), String(r.ky_thuat_vien ?? ""),
      String(r.ktv_hien_thi ?? r.ktv_trien_khai ?? r.ky_thuat_vien ?? ""), oNgay(r.thoi_gian_cskh_tiep_nhan), oNgay(r.thoi_gian_hen_xu_ly), oNgay(r.ngay_tao_hen_dau_tien),
      "Lỗi 120 phút (KTV không hẹn lịch KH trong 120')", KQ_CAP_1[String(r.ket_qua_cap_1)] ?? String(r.ket_qua_cap_1 ?? ""),
      r.chot_bo_cap_2 === 1 ? "QC đã chốt lỗi" : "Chờ QC chốt (tính theo kết luận CSKH)", DA_HEN[String(r.da_hen_kh)] ?? String(r.da_hen_kh ?? ""),
      String(r.ten_nguoi_ghi_nhan ?? ""), oNgay(r.ngay_ghi_nhan), r.ten_nguoi_chot ? String(r.ten_nguoi_chot) : "", oNgay(r.ngay_chot), String(r.ghi_chu ?? ""),
    ]),
  ];

  const tv = thangVn(d.thang);
  const lucTinh = d.tinh_luc ? `${d.tinh_luc.slice(11, 16)} ngày ${d.tinh_luc.slice(8, 10)}/${d.tinh_luc.slice(5, 7)}/${d.tinh_luc.slice(0, 4)}` : "";
  const s3: Cell[][] = [
    [`HƯỚNG DẪN ĐỌC BÁO CÁO TỶ LỆ KTV HẸN LỊCH VỚI KHÁCH HÀNG TRONG 120' — THÁNG ${tv}`],
    [""],
    ["1. Báo cáo này là gì?"],
    ["Đo việc KTV/CTV/Trạm có gọi hẹn lịch với khách hàng trong vòng 120 phút (2 giờ) kể từ khi nhận ca hay không. Số liệu lấy từ menu Quản lý khảo sát › Báo cáo (nhóm theo KTV), cùng công thức, cùng dữ liệu."],
    [`Số liệu tính lúc ${lucTinh}. Tháng hiện tại: mỗi ngày tính 1 lần (lần tải đầu tiên), cả ngày giữ cố định. Tháng đã qua: giữ cố định, chỉ tính lại khi có người bấm "Tính lại" trên app.`],
    [`Kỳ báo cáo: các ca có "Thời gian CSKH tiếp nhận" trong tháng ${tv} (theo giờ Việt Nam), không tính ca đã huỷ / lưu trữ và các khu vực ẩn khỏi báo cáo (KRF bán lẻ, ĐMX CSKH...).`],
    [""],
    ["2. Ghi nhận ra sao?"],
    ["B1. Dữ liệu ca nhập từ CRM/Odoo có cờ \"Lỗi 120 phút\" (do hệ thống nguồn tính: KTV không tạo lịch hẹn trong 120' sau khi nhận ca) → ca vào danh sách NGHI NGỜ."],
    ["B2. CSKH gọi khảo sát khách hàng (Quản lý khảo sát): hỏi KH \"KTV đã hẹn lịch chưa?\" → chọn Đã hẹn KH / Chưa hẹn KH / Không xác định, và kết luận cấp 1 (Không lỗi / Lỗi không liên hệ / Lỗi sai báo cáo / Lỗi khác)."],
    ["B3. QC (KSNB) xét cấp 2: chốt lỗi hoặc bỏ lỗi. Kết quả cuối = cấp 2 nếu QC đã xét, chưa xét thì theo kết luận cấp 1 của CSKH."],
    ["Mỗi ca chỉ lấy lần ghi nhận \"Lỗi 120 phút\" MỚI NHẤT (gọi lại nhiều lần không đếm trùng)."],
    [""],
    ["3. Các sheet số liệu"],
    ["• Theo khu vực: 6 khu vực DVBH (MB1, MB2, MB3, MN1, MN2, MN3) — mỗi ca tính vào khu vực của CA (cột Khu vực trên CRM/Odoo), đúng như Quản lý khảo sát › Báo cáo nhóm theo khu vực. Dòng TỔNG DVBH = cộng 6 khu vực."],
    ["• Theo KTV: KTV trong từng khu vực DVBH (giống chọn 1 khu vực + nhóm theo KTV ở Quản lý khảo sát). KTV nhận ca ở 2 khu vực sẽ có 2 dòng. Dòng TỔNG DVBH luôn bằng dòng tổng sheet Theo khu vực."],
    ["• Cả 3 sheet cộng ra từ CÙNG 1 lần tính (khu vực × KTV) nên luôn khớp nhau. Ca chưa gán KTV vẫn tính vào khu vực (dòng \"(Ca chưa gán KTV)\" ở sheet Theo KTV), không có ở sheet Số liệu."],
    ["• Số liệu: toàn bộ KTV mọi khu vực (kể cả B2B, KDDV, SCVP...), mỗi KTV 1 dòng, khu vực / tỉnh = nơi KTV nhận nhiều ca nhất."],
    [""],
    ["4. Giải thích từng cột"],
    ["• ID KTV / Tên KTV / Trạm: mã tài khoản trong ngoặc của trường \"Kỹ thuật viên\" (Đội ngũ/Trạm) trên CRM/Odoo; tên lấy theo ca mới nhất (KTV đổi tên vẫn gộp 1 dòng)."],
    ["• Khu vực / Tỉnh: khu vực, tỉnh xuất hiện NHIỀU NHẤT trong các ca KTV tiếp nhận tháng này."],
    ["• Số ca tiếp nhận trong tháng (A): số ca giao cho KTV có giờ CSKH tiếp nhận trong tháng."],
    ["• SL ca KTV không hẹn trong 120' (B): số ca có cờ Lỗi 120 phút (nghi ngờ, CHƯA chắc là lỗi)."],
    ["• SL ca gọi được & KH xác nhận đã hẹn (C): trong B, CSKH liên hệ thành công và KH xác nhận \"Đã hẹn KH\" (KTV có hẹn nhưng hệ thống không ghi nhận)."],
    ["• % KTV chủ động 120' = (A − B) / A: tỷ lệ ca KTV tự tạo lịch hẹn trên hệ thống trong 120'."],
    ["• Tỷ lệ % đã gọi hẹn 120' = (A − (B − C)) / A: như trên nhưng cộng thêm các ca KH xác nhận đã được hẹn → tỷ lệ ca KH thực sự được KTV hẹn lịch. Luôn ≥ % KTV chủ động."],
    ["• SL ca đã gọi khảo sát 120': số ca trong B đã có kết luận cuộc gọi (không tính \"Không cần khảo sát\")."],
    ["• Số ca bị tính lỗi 120' (D): trong B, lỗi đã xác nhận = QC chốt lỗi, hoặc QC chưa xét mà CSKH kết luận khác \"Không lỗi\" (đúng cột \"Vi phạm 120'\" ở Quản lý khảo sát). Danh sách từng ca ở sheet \"Chi tiết ca bị tính lỗi\"."],
    [`• Đang loại trừ khảo sát: KTV đang nằm trong danh sách loại trừ khảo sát tại ngày cuối kỳ (${d.mocLoaiTru ?? ""}) — ca của KTV này không bị gọi khảo sát lỗi tương ứng.`],
    ["• Dòng TỔNG CÁC KTV (cuối sheet, nằm ngoài vùng lọc): cộng các dòng KTV rồi tính lại tỷ lệ từ tổng (không lấy trung bình các tỷ lệ)."],
    [""],
    ["5. Sheet \"Chi tiết ca bị tính lỗi\""],
    ["• Trạm xử lý = \"Kỹ thuật viên\" (Đội ngũ/Trạm); KTV tiếp nhận = \"KTV triển khai\" Odoo (người thực sự nhận ca, ca CRM cũ = trạm)."],
    ["• Ngày hẹn = \"Thời gian hẹn xử lý\" hiện tại (lần hẹn gần nhất). Ngày tạo log hẹn đầu tiên = thời điểm tạo lần hẹn đầu tiên trong lịch sử lịch hẹn Odoo — trống nếu ca không có lịch hẹn Odoo (ca CRM cũ) → so với Ngày tiếp nhận để thấy KTV hẹn chậm bao lâu."],
    ["• Người ghi nhận / Ngày ghi nhận = CSKH gọi khảo sát và lúc lưu kết luận; Người chốt / Ngày chốt = QC chốt cấp 2 (trống = chưa chốt)."],
    [""],
    ["6. Lưu ý"],
    ["• Số liệu thay đổi khi CSKH gọi thêm / QC chốt thêm: sau khi chốt tháng bấm \"Tính lại\" trên app để có số cuối."],
    ["• Giám sát chỉ thấy khu vực mình phụ trách; Admin / TBP / Viewer thấy toàn bộ theo quốc gia + phạm vi báo cáo đang chọn trên app."],
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheet(XLSX, sKv, [14, 14, 14, 14, 16, 14, 16, 12], { boCuoi: 2, cotTyLe: [2, 3], cotLoi: [7] }), "Theo khu vực");
  XLSX.utils.book_append_sheet(wb, sheet(XLSX, sKtvKv, [10, 16, 44, 14, 14, 14, 16, 14, 16, 12, 34], { boCuoi: 2, cotTyLe: [4, 5], cotLoi: [9] }), "Theo KTV");
  XLSX.utils.book_append_sheet(wb, sheet(XLSX, s1, [16, 44, 10, 18, 14, 14, 14, 16, 14, 16, 12, 34], { boCuoi: 2, cotTyLe: [5, 6], cotLoi: [10] }), "Số liệu");
  XLSX.utils.book_append_sheet(wb, sheet(XLSX, s2, [12, 28, 16, 10, 36, 36, 17, 17, 17, 22, 18, 26, 16, 22, 17, 22, 17, 40]), "Chi tiết ca bị tính lỗi");
  XLSX.utils.book_append_sheet(wb, sheet(XLSX, s3, [160], { hangTieuDe: 0 }), "Hướng dẫn");
  ghiFileExcel(XLSX as unknown as Parameters<typeof ghiFileExcel>[0], wb as unknown as Parameters<typeof ghiFileExcel>[1], `bao_cao_hen_lich_120_${d.thang}.xlsx`);
}

// ======================================= FILE 2: CHI SO KPI =======================================
export interface KpiPayload {
  thang: string;
  tinh_luc?: string;
  nganh: (Num & { khu_vuc: string; krf: number; nhom_ca?: string })[];
  doanhThu: (Num & { khu_vuc: string })[];
  caLap: (Num & { nhom: string })[];
  survey: (Num & { nhom: string })[];
  giaiTrinh: { rows: { ngay: string; khu_vuc: string; can_giai_trinh: number; da_giai_trinh: number }[]; excludedNgay: { ngay: string; khu_vuc: string }[] };
}

type DonVi = "%" | "VNĐ" | "giờ" | "ca";
interface ChiSo {
  stt: string;
  nhom: string;
  ten: string;
  dv: DonVi;
  khop: "Khớp" | "Gần đúng" | "Chưa có nguồn";
  tu?: string; // khoa bo dem tu so (hoac gia tri neu khong co mau)
  mau?: string;
  congThucMau: string;
  cachTinh: string;
  tuSo?: string;
  mauSo?: string;
  ky: string;
  nguon: string;
  luuY?: string;
}

const KY_HT = "Ca hoàn thành (đóng) trong tháng, theo ngày hoàn thành";
const KY_TN = "Ca có giờ CSKH tiếp nhận trong tháng";
const SLA_CU = "SLA cũ = cờ Đúng hạn/Quá hạn từ pipeline (có loại trừ: QuickSight tra ma trận, tính từ giờ hẹn khi KH hẹn lại; Odoo theo cờ Trễ SLA khi đóng ca)";
const SLA_MOI = "SLA mới (không loại trừ, từ 11/2026) = giờ liền 24/7 từ tiếp nhận → đóng ca so với mốc SLA Odoo 18/30/42/90h; ca không có mốc dùng SLA cũ";
const H24_CU = "24h cũ = nhóm thời gian xử lý CRM \"0. Dưới 24h\"";
const H24_MOI = "24h mới = giờ xử lý không loại trừ < 24";
const KRF_CU = "KRF = đối tác Karofi / Korihome / Livotec / NSKX / Purastar / Simple Home; B2B = mọi đối tác còn lại (Hãng khác) — chủ hệ thống chốt 02/12/2026";
const KRF_MOI = "Nhóm ca (từ 12/2026, chủ hệ thống chốt 05/12/2026): B2B = ca VN có mã ca chứa chữ T hoặc đối tác chứa B2B; ĐMX = Nhóm KH / Nhóm yêu cầu ĐMX hoặc tên KH / mô tả lỗi / loại yêu cầu chứa ĐMX; KRF = ca VN còn lại";
type NhomKpi = "krf" | "b2b" | "dmx" | "all";
const TEN_NHOM_CU: Record<NhomKpi, string> = { krf: "KH KRF", b2b: "KH B2B (ngoài KRF)", dmx: "KH ĐMX", all: "toàn bộ" };
const TEN_NHOM_MOI: Record<NhomKpi, string> = { krf: "ca KRF", b2b: "ca B2B", dmx: "ca ĐMX", all: "toàn bộ" };
const STT_NHOM: Record<NhomKpi, string> = { b2b: "a", krf: "b", dmx: "c", all: "" };
/** Ten nhom ca cua server (backend lib/phanLoaiCa.ts) -> khoa nhom KPI. "Nước khác" chi cong vao Toàn bộ. */
const KHOA_NHOM_CA: Record<string, NhomKpi | undefined> = { B2B: "b2b", "ĐMX": "dmx", KRF: "krf" };

function danhSachChiSo(luatMoi: boolean): ChiSo[] {
  const KRF = luatMoi ? KRF_MOI : KRF_CU;
  const TEN = luatMoi ? TEN_NHOM_MOI : TEN_NHOM_CU;
  const dsNhom: NhomKpi[] = luatMoi ? ["b2b", "krf", "dmx", "all"] : ["b2b", "krf", "all"];
  const sla = (nhom: NhomKpi, moi: boolean): ChiSo => {
    const ten = TEN[nhom];
    return {
      stt: luatMoi ? (nhom === "all" ? "3 (tổng)" : `3${STT_NHOM[nhom]}`) : nhom === "b2b" ? "3a" : nhom === "krf" ? "3b" : "3 (tổng)", nhom: "Nâng cao năng lực điều phối xử lý",
      ten: `Tỷ lệ xử lý yêu cầu ${ten} đúng cam kết SLA — SLA ${moi ? "mới" : "cũ"}`, dv: "%", khop: "Khớp",
      tu: `sla_ok_${moi ? "moi" : "cu"}_${nhom}`, mau: `sla_tinh_${moi ? "moi" : "cu"}_${nhom}`,
      congThucMau: `Số yêu cầu ${ten} xử lý đúng cam kết SLA / Tổng số yêu cầu ${ten} phát sinh`,
      cachTinh: `${moi ? SLA_MOI : SLA_CU}. ${KRF}.`, tuSo: "Số ca đúng hạn (ca tính KPI)", mauSo: "Số ca tính KPI có kết quả SLA", ky: KY_HT,
      nguon: "Tổng quát › Báo cáo theo ngành (công tắc SLA cũ/mới)",
    };
  };
  const h24 = (nhom: NhomKpi, moi: boolean): ChiSo => {
    const ten = TEN[nhom];
    return {
      stt: luatMoi ? (nhom === "all" ? "3 (tổng)" : `3d${STT_NHOM[nhom]}`) : nhom === "b2b" ? "3c" : nhom === "krf" ? "3d" : "3 (tổng)", nhom: "Nâng cao năng lực điều phối xử lý",
      ten: `Tỷ lệ xử lý yêu cầu ${ten} trong vòng 24h — ${moi ? "mới" : "cũ"}`, dv: "%", khop: "Khớp",
      tu: `d24_${moi ? "moi" : "cu"}_${nhom}`, mau: `m24_${moi ? "moi" : "cu"}_${nhom}`,
      congThucMau: `Số yêu cầu ${ten} xử lý trong vòng 24h / Tổng số yêu cầu ${ten} phát sinh`,
      cachTinh: `${moi ? H24_MOI : H24_CU}. ${KRF}.`, tuSo: "Số ca xử lý dưới 24h", mauSo: "Số ca tính KPI có thời gian xử lý", ky: KY_HT,
      nguon: "Tổng quát › Báo cáo theo ngành",
    };
  };
  return [
    { stt: "0", nhom: "Quy mô", ten: "Số ca hoàn thành tính KPI", dv: "ca", khop: "Khớp", tu: "ca_dong", congThucMau: "Mẫu số của SLA / 24h; dùng để tính chỉ tiêu doanh thu (Số ca hoàn thành × TB doanh thu/ca)", cachTinh: "Ca đóng trong tháng có cờ tính KPI = 1 (Hoàn thành / Không hoàn thành XLSC, không huỷ)", ky: KY_HT, nguon: "Tổng quát › Báo cáo theo ngành" },
    { stt: "1", nhom: "Tối ưu chi phí / 1 sự vụ", ten: "Chi phí lương / ca sự vụ", dv: "VNĐ", khop: "Chưa có nguồn", congThucMau: "Tổng chi phí lương KTV, CTV, trạm / Tổng ca sự vụ của khu vực", cachTinh: "App DVBH không lưu chi phí lương KTV/CTV/trạm.", ky: "—", nguon: "Ngoài app (Báo cáo BSC / Kế toán)", luuY: "Mẫu số \"tổng ca sự vụ\" có thể lấy ở dòng Số ca hoàn thành tính KPI." },
    { stt: "2", nhom: "Nâng cao sự hài lòng khách hàng", ten: "Tỷ lệ KH end-user hài lòng sau phục vụ", dv: "%", khop: "Chưa có nguồn", congThucMau: "KH hài lòng & không ý kiến thêm / Tổng KH end-user khảo sát", cachTinh: "Khảo sát hài lòng (chốt thẻ) do CSKH làm ngoài app; app chỉ khảo sát ca nghi ngờ lỗi.", ky: "—", nguon: "Ngoài app (file chốt thẻ CSKH)" },
    { stt: "2b", nhom: "Nâng cao sự hài lòng khách hàng", ten: "Tỷ lệ ca khiếu nại KH xử lý đúng hạn", dv: "%", khop: "Chưa có nguồn", congThucMau: "Ca khiếu nại xử lý thành công đúng hạn / Tổng khiếu nại (liên quan DVBH)", cachTinh: "App có \"Tranh chấp, KN\" nhưng là ca tồn có lý do tranh chấp, không có hạn xử lý khiếu nại.", ky: "—", nguon: "Ngoài app (BC khiếu nại tháng CSKH)" },
    ...dsNhom.flatMap((g) => [sla(g, false), sla(g, true)]),
    ...dsNhom.flatMap((g) => [h24(g, false), h24(g, true)]),
    // Tu 12/2026: RTAT tach theo nhom ca (Giam doc: "Tách RTAT riêng ca B2B, theo vùng").
    ...(luatMoi
      ? (["b2b", "krf", "dmx"] as const).flatMap((g): ChiSo[] => [
          { stt: `3e${STT_NHOM[g]}`, nhom: "Nâng cao năng lực điều phối xử lý", ten: `RTAT ${TEN[g]} (giờ) — cũ`, dv: "giờ", khop: "Khớp", tu: `gio_cu_${g}`, mau: `co_gio_cu_${g}`, congThucMau: "Trung bình thời gian từ khi CSKH tiếp nhận đến khi hoàn thành", cachTinh: `Tổng số giờ xử lý / số ca tính KPI có giờ hợp lệ (0–8760h), giờ pipeline có loại trừ. ${KRF}.`, tuSo: "Tổng giờ xử lý", mauSo: "Số ca có giờ hợp lệ", ky: KY_HT, nguon: "Tổng quát › Báo cáo theo ngành" },
          { stt: `3f${STT_NHOM[g]}`, nhom: "Nâng cao năng lực điều phối xử lý", ten: `RTAT ${TEN[g]} (giờ) — mới`, dv: "giờ", khop: "Khớp", tu: `gio_moi_${g}`, mau: `co_gio_moi_${g}`, congThucMau: "Như trên", cachTinh: `Như trên nhưng giờ không loại trừ (liền 24/7). ${KRF}.`, tuSo: "Tổng giờ xử lý", mauSo: "Số ca có giờ hợp lệ", ky: KY_HT, nguon: "Tổng quát › Báo cáo theo ngành" },
        ])
      : []),
    { stt: "3e", nhom: "Nâng cao năng lực điều phối xử lý", ten: "RTAT — thời gian xử lý trung bình (giờ) — cũ", dv: "giờ", khop: "Khớp", tu: "gio_cu", mau: "co_gio_cu", congThucMau: "Trung bình thời gian từ khi CSKH tiếp nhận đến khi hoàn thành (chỉ tiêu TBP)", cachTinh: "Tổng số giờ xử lý / số ca tính KPI có giờ hợp lệ (0–8760h). Giờ cũ = số giờ xử lý pipeline (có loại trừ)", tuSo: "Tổng giờ xử lý", mauSo: "Số ca có giờ hợp lệ", ky: KY_HT, nguon: "Tổng quát › Báo cáo theo ngành" },
    { stt: "3f", nhom: "Nâng cao năng lực điều phối xử lý", ten: "RTAT — thời gian xử lý trung bình (giờ) — mới", dv: "giờ", khop: "Khớp", tu: "gio_moi", mau: "co_gio_moi", congThucMau: "Như trên", cachTinh: "Như trên nhưng giờ không loại trừ (liền 24/7)", tuSo: "Tổng giờ xử lý", mauSo: "Số ca có giờ hợp lệ", ky: KY_HT, nguon: "Tổng quát › Báo cáo theo ngành" },
    { stt: "3g", nhom: "Nâng cao năng lực điều phối xử lý", ten: "Tỷ lệ ca giải trình tồn (đã giải trình / cần giải trình)", dv: "%", khop: "Gần đúng", tu: "gt_da", mau: "gt_can", congThucMau: "Số ca được giải trình kịp thời và không thiếu linh kiện / tổng ca quá hạn trong tháng (mẫu chấm điểm đúng ngày / chậm 1–4 ngày)", cachTinh: "Cộng số chốt 17:30 mỗi ngày trong tháng: đã giải trình / cần giải trình (Tổng cần giải trình 7 nhánh), bỏ Chủ nhật và ngày loại trừ của khu vực; đã gồm sửa tay của Admin. Dòng tài khoản CTV/TEST ghi nhầm khu vực bị ẩn (khớp Telegram).", tuSo: "Lũy kế lượt ca đã giải trình", mauSo: "Lũy kế lượt ca cần giải trình", ky: "Các ngày chốt trong tháng", nguon: "Quản lý tồn › Tỷ lệ giải trình theo ngày (cột Tổng)", luuY: "KHÁC mẫu: app chấm theo ngày (đã/cần), không chấm điểm trừ theo số ngày chậm, không tách riêng ca thiếu linh kiện." },
    { stt: "4", nhom: "Nâng cao năng lực đội ngũ", ten: "Tỷ lệ vi phạm KTV đã xác nhận (khảo sát nghi ngờ) / ca tiếp nhận — tham khảo", dv: "%", khop: "Gần đúng", tu: "tong_vi_pham", mau: "tong_tiep_nhan", congThucMau: "Số lượng lỗi đã chốt / Tổng số ca KH đồng ý trả lời khảo sát (khảo sát hài lòng)", cachTinh: "Tổng vi phạm đã xác nhận 4 loại (120', hẹn quá 24h, lỡ kế hoạch, KH hẹn lại) / số ca tiếp nhận. Vi phạm xác nhận = QC chốt lỗi, hoặc QC chưa xét mà CSKH kết luận có lỗi.", tuSo: "Vi phạm đã xác nhận", mauSo: "Ca tiếp nhận trong tháng", ky: KY_TN, nguon: "Quản lý khảo sát › Báo cáo", luuY: "KHÁC mẫu: mẫu dùng khảo sát hài lòng (chốt thẻ) ngoài app. Dùng tham khảo; xem thêm 2 dòng dưới." },
    { stt: "4a", nhom: "Nâng cao năng lực đội ngũ", ten: "Số vi phạm KSNB (QC) đã chốt lỗi", dv: "ca", khop: "Gần đúng", tu: "ksnb_chot", congThucMau: "Tử số \"số lượng lỗi đã chốt\"", cachTinh: "Số dòng vi phạm QC chốt lỗi cấp 2 của ca tiếp nhận trong tháng", ky: KY_TN, nguon: "Quản lý khảo sát › Báo cáo (cột KSNB chốt)" },
    { stt: "4b", nhom: "Nâng cao năng lực đội ngũ", ten: "Số cuộc gọi khảo sát liên hệ thành công", dv: "ca", khop: "Gần đúng", tu: "goi_thanh_cong", congThucMau: "Gần với mẫu số \"KH đồng ý trả lời khảo sát\"", cachTinh: "Cuộc gọi khảo sát kết quả \"Liên hệ thành công\", theo NGÀY GỌI trong tháng (khác mốc tiếp nhận)", ky: "Cuộc gọi thực hiện trong tháng", nguon: "Quản lý khảo sát › Báo cáo (cột Gọi thành công)" },
    { stt: "4c", nhom: "Tăng tỷ lệ xử lý yêu cầu đạt chuẩn dịch vụ", ten: "Tỷ lệ lỗi lặp", dv: "%", khop: "Khớp", tu: "loi_lap", mau: "ra_soat", congThucMau: "Số ca lỗi lặp (do lỗi nghiệp vụ bảo hành) / tổng số ca của khu vực phụ trách", cachTinh: "Ca lặp đã chốt lỗi (QC chốt, chưa có thì theo Giám sát; nhóm lỗi nghiệp vụ) / số ca cần rà soát lặp (ca hoàn thành hợp lệ) của khu vực", tuSo: "Lỗi lặp đã chốt", mauSo: "Ca cần rà soát", ky: KY_HT, nguon: "Ca lặp › Báo cáo tổng quan (Tỷ lệ lỗi lặp)" },
    { stt: "5", nhom: "Tăng doanh thu linh kiện", ten: "Doanh thu linh kiện + phí dịch vụ thực đạt", dv: "VNĐ", khop: "Khớp", tu: "dt_lk_dv", congThucMau: "Doanh thu linh kiện và phí dịch vụ thực đạt (mẫu: FIX-XLSC Doanh thu linh kiện + dịch vụ)", cachTinh: "Cộng DT linh kiện + DT dịch vụ (số SAU sửa tay) của ca Hoàn thành XLSC tính KPI, hoàn thành trong tháng", ky: KY_HT, nguon: "Báo cáo doanh thu (tách cột LK / DV)" },
    { stt: "5a", nhom: "Tăng doanh thu linh kiện", ten: "  Trong đó: Doanh thu linh kiện", dv: "VNĐ", khop: "Khớp", tu: "dt_lk", congThucMau: "", cachTinh: "Tổng DT linh kiện", ky: KY_HT, nguon: "Báo cáo doanh thu" },
    { stt: "5b", nhom: "Tăng doanh thu linh kiện", ten: "  Trong đó: Doanh thu dịch vụ", dv: "VNĐ", khop: "Khớp", tu: "dt_dv", congThucMau: "", cachTinh: "Tổng DT dịch vụ", ky: KY_HT, nguon: "Báo cáo doanh thu" },
    { stt: "5c", nhom: "Tăng doanh thu linh kiện", ten: "  Số ca Hoàn thành XLSC tính KPI (mẫu số TB doanh thu / ca)", dv: "ca", khop: "Khớp", tu: "dt_so_ca", congThucMau: "Số ca hoàn thành (để tính chỉ tiêu M2 = số ca × TB doanh thu/ca theo PL 01)", cachTinh: "Số ca Hoàn thành XLSC tính KPI (dòng này); số ca có DT LK+DV > 0 xem sheet Tử số – mẫu số", ky: KY_HT, nguon: "Báo cáo doanh thu" },
    { stt: "6", nhom: "Tăng chất lượng dịch vụ", ten: "Tỷ lệ hẹn lịch KH của KTV — % KTV chủ động 120'", dv: "%", khop: "Khớp", tu: "chu_dong", mau: "tong_tiep_nhan", congThucMau: "Số KH được KTV/CTV/Trạm hẹn lịch / tổng số KH", cachTinh: "(Ca tiếp nhận − ca nghi ngờ lỗi 120') / ca tiếp nhận", tuSo: "Ca KTV tự hẹn trong 120'", mauSo: "Ca tiếp nhận", ky: KY_TN, nguon: "Quản lý khảo sát › Báo cáo (% KTV chủ động 120')", luuY: "Chi tiết theo KTV: file Báo cáo hẹn lịch 120'." },
    { stt: "6a", nhom: "Tăng chất lượng dịch vụ", ten: "Tỷ lệ hẹn lịch KH của KTV — Tỷ lệ % đã gọi hẹn 120'", dv: "%", khop: "Khớp", tu: "da_goi_hen", mau: "tong_tiep_nhan", congThucMau: "Số KH được KTV/CTV/Trạm hẹn lịch / tổng số KH", cachTinh: "(Ca tiếp nhận − (ca nghi ngờ 120' − ca gọi được & KH xác nhận đã hẹn)) / ca tiếp nhận", tuSo: "Ca KH thực sự được hẹn", mauSo: "Ca tiếp nhận", ky: KY_TN, nguon: "Quản lý khảo sát › Báo cáo (Tỷ lệ % đã gọi hẹn 120')" },
    // Tu 12/2026: hen 120' + KTV chu dong goi hen tach theo nhom ca (Giam doc: "Tách tỷ lệ hẹn 120 phút riêng ca KRF và ca B2B", "Tách tỷ lệ KTV chủ động gọi hẹn").
    ...(luatMoi
      ? (["b2b", "krf", "dmx"] as const).flatMap((g): ChiSo[] => [
          { stt: `6${STT_NHOM[g]}1`, nhom: "Tăng chất lượng dịch vụ", ten: `% KTV chủ động 120' — ${TEN[g]}`, dv: "%", khop: "Khớp", tu: `chu_dong_${g}`, mau: `tong_tiep_nhan_${g}`, congThucMau: "Số KH được KTV/CTV/Trạm hẹn lịch / tổng số KH", cachTinh: `(Ca tiếp nhận − ca nghi ngờ lỗi 120') / ca tiếp nhận. ${KRF}.`, tuSo: "Ca KTV tự hẹn trong 120'", mauSo: "Ca tiếp nhận", ky: KY_TN, nguon: "Quản lý khảo sát › Báo cáo (nhóm theo Nhóm ca)" },
          { stt: `6${STT_NHOM[g]}2`, nhom: "Tăng chất lượng dịch vụ", ten: `Tỷ lệ % đã gọi hẹn 120' — ${TEN[g]}`, dv: "%", khop: "Khớp", tu: `da_goi_hen_${g}`, mau: `tong_tiep_nhan_${g}`, congThucMau: "Số KH được KTV/CTV/Trạm hẹn lịch / tổng số KH", cachTinh: `(Ca tiếp nhận − (ca nghi ngờ 120' − ca gọi được & KH xác nhận đã hẹn)) / ca tiếp nhận. ${KRF}.`, tuSo: "Ca KH thực sự được hẹn", mauSo: "Ca tiếp nhận", ky: KY_TN, nguon: "Quản lý khảo sát › Báo cáo (nhóm theo Nhóm ca)" },
        ])
      : []),
    { stt: "7", nhom: "Nâng cao tỷ lệ hoàn thành công việc (TBP)", ten: "Tỷ lệ hoàn thành công việc theo kế hoạch tháng", dv: "%", khop: "Chưa có nguồn", congThucMau: "Số công việc hoàn thành / Tổng công việc được giao", cachTinh: "App DVBH không quản lý kế hoạch công việc.", ky: "—", nguon: "Ngoài app" },
  ];
}

export async function taiFileKpi(d: KpiPayload) {
  const XLSX = await napXlsx();
  const anKhoi = new Set<string>(KHU_VUC_AN_KHOI_BAO_CAO);
  const bo = new Map<string, Num>();
  const lay = (kvGoc: string | null | undefined) => {
    const k = khuVucGop(kvGoc ?? "");
    if (!k || anKhoi.has(k)) return null;
    let o = bo.get(k);
    if (!o) bo.set(k, (o = {}));
    return o;
  };
  const cong = (o: Num | null, k: string, v: unknown) => {
    if (o) o[k] = (o[k] ?? 0) + n(v);
  };
  const luatMoi = apLuatNhomCa(d.thang);
  for (const r of d.nganh) {
    const o = lay(r.khu_vuc);
    const nh = luatMoi ? KHOA_NHOM_CA[r.nhom_ca ?? ""] : r.krf ? "krf" : "b2b";
    cong(o, "ca_dong", r.ca_dong);
    if (nh && luatMoi) {
      cong(o, `gio_cu_${nh}`, r.tong_gio); cong(o, `co_gio_cu_${nh}`, r.co_gio);
      cong(o, `gio_moi_${nh}`, r.tong_gio_moi); cong(o, `co_gio_moi_${nh}`, r.co_gio_moi);
    }
    for (const t of nh ? [nh, "all"] : ["all"]) {
      cong(o, `sla_ok_cu_${t}`, r.sla_ok); cong(o, `sla_tinh_cu_${t}`, r.sla_tinh);
      cong(o, `sla_ok_moi_${t}`, r.sla_ok_moi); cong(o, `sla_tinh_moi_${t}`, r.sla_tinh_moi);
      cong(o, `d24_cu_${t}`, r.d24_cu); cong(o, `m24_cu_${t}`, r.m24_cu);
      cong(o, `d24_moi_${t}`, r.d24_moi); cong(o, `m24_moi_${t}`, r.m24_moi);
    }
    cong(o, "gio_cu", r.tong_gio); cong(o, "co_gio_cu", r.co_gio);
    cong(o, "gio_moi", r.tong_gio_moi); cong(o, "co_gio_moi", r.co_gio_moi);
  }
  for (const r of d.doanhThu) {
    const o = lay(r.khu_vuc);
    cong(o, "dt_lk", r.dt_linh_kien); cong(o, "dt_dv", r.dt_dich_vu); cong(o, "dt_lk_dv", n(r.dt_linh_kien) + n(r.dt_dich_vu));
    cong(o, "dt_so_ca", r.so_ca); cong(o, "dt_so_ca_co_dt", r.so_ca_co_dt);
  }
  for (const r of d.caLap) {
    const o = lay(r.nhom);
    cong(o, "loi_lap", r.loi_chot); cong(o, "ra_soat", r.raSoat);
  }
  for (const r of d.survey) {
    // Tu 12/2026 server tra nhom = "<khu_vuc>\u001f<nhom ca>" -> cong vao khu vuc + them khoa rieng theo nhom ca.
    const [kv, nhomCa] = String(r.nhom).split("\u001f");
    const o = lay(kv);
    const g = nhomCa !== undefined ? KHOA_NHOM_CA[nhomCa] : undefined;
    const chuDong = n(r.tong_tiep_nhan) - n(r.nghi_ngo_120p);
    const daGoiHen = n(r.tong_tiep_nhan) - (n(r.nghi_ngo_120p) - n(r.da_goi_120p_hen_thanh_cong));
    if (g) {
      cong(o, `tong_tiep_nhan_${g}`, r.tong_tiep_nhan); cong(o, `chu_dong_${g}`, chuDong); cong(o, `da_goi_hen_${g}`, daGoiHen);
    }
    cong(o, "tong_tiep_nhan", r.tong_tiep_nhan);
    cong(o, "chu_dong", chuDong);
    cong(o, "da_goi_hen", daGoiHen);
    cong(o, "tong_vi_pham", r.tong_vi_pham); cong(o, "ksnb_chot", r.ksnb_chot); cong(o, "goi_thanh_cong", r.goi_thanh_cong);
  }
  // Giai trinh: gop + an dong CTV/TEST nhu bang "Tỷ lệ giải trình theo ngày", bo Chu nhat + ngay loai tru.
  const exKeys = new Set(d.giaiTrinh.excludedNgay.map((r) => `${r.ngay}|${r.khu_vuc}`));
  const loaiTru = (ngay: string, kv: string) => new Date(`${ngay}T00:00:00Z`).getUTCDay() === 0 || exKeys.has(`${ngay}|__ALL__`) || exKeys.has(`${ngay}|${kv}`);
  const theoKv = new Map<string, { ngay: string; can_giai_trinh: number; da_giai_trinh: number }[]>();
  for (const r of d.giaiTrinh.rows) {
    const a = theoKv.get(r.khu_vuc) ?? [];
    a.push(r);
    theoKv.set(r.khu_vuc, a);
  }
  for (const row of gopDongTheoKhuVuc([...theoKv.entries()].map(([khu_vuc, days]) => ({ khu_vuc, days })))) {
    const o = lay(row.khu_vuc);
    for (const day of row.days) if (!loaiTru(day.ngay, row.khu_vuc)) { cong(o, "gt_can", day.can_giai_trinh); cong(o, "gt_da", day.da_giai_trinh); }
  }

  const dsKv = [...bo.keys()].sort(soSanhNhom);
  const tong: Num = {};
  for (const o of bo.values()) for (const [k, v] of Object.entries(o)) tong[k] = (tong[k] ?? 0) + v;
  const giaTri = (cs: ChiSo, o: Num | undefined): Cell => {
    if (!cs.tu || !o) return null;
    const tu = o[cs.tu] ?? 0;
    if (cs.mau) {
      const mau = o[cs.mau] ?? 0;
      if (!mau) return null;
      return cs.dv === "%" ? { t: "n", v: tu / mau, z: "0.0%" } : { t: "n", v: tu / mau, z: "0.0" };
    }
    return { t: "n", v: tu, z: cs.dv === "VNĐ" ? "#,##0" : "#,##0" };
  };
  const chiSo = danhSachChiSo(luatMoi);
  const tv = thangVn(d.thang);

  const s1: Cell[][] = [
    ["STT", "Mục tiêu", "Chỉ tiêu", "ĐVT", "Độ khớp mẫu", ...dsKv.map((k) => shortKhuVuc(k)), "Toàn bộ"],
    ...chiSo.map((cs) => [cs.stt, cs.nhom, cs.ten, cs.dv, cs.khop, ...(cs.tu ? [...dsKv.map((k) => giaTri(cs, bo.get(k))), giaTri(cs, tong)] : [...dsKv.map(() => "—"), "Chưa có nguồn"])]),
  ];

  const s2: Cell[][] = [["STT", "Chỉ tiêu", "Khu vực", "Tử số", "Diễn giải tử số", "Mẫu số", "Diễn giải mẫu số", "Kết quả"]];
  for (const cs of chiSo) {
    if (!cs.tu) continue;
    for (const [nhan, o] of [...dsKv.map((k) => [shortKhuVuc(k), bo.get(k)] as const), ["Toàn bộ", tong] as const]) {
      s2.push([cs.stt, cs.ten, nhan, { t: "n", v: o?.[cs.tu] ?? 0, z: "#,##0.##" }, cs.tuSo ?? cs.cachTinh, cs.mau ? { t: "n", v: o?.[cs.mau] ?? 0, z: "#,##0" } : null, cs.mauSo ?? "", giaTri(cs, o)]);
    }
  }
  // Them dong so ca co DT de tien tinh TB doanh thu / ca phat sinh DT.
  for (const [nhan, o] of [...dsKv.map((k) => [shortKhuVuc(k), bo.get(k)] as const), ["Toàn bộ", tong] as const]) {
    s2.push(["5d", "Số ca có phát sinh DT linh kiện + dịch vụ > 0", nhan, { t: "n", v: o?.dt_so_ca_co_dt ?? 0, z: "#,##0" }, "Ca Hoàn thành XLSC tính KPI có DT LK + DV > 0", null, "", null]);
  }

  const s3: Cell[][] = [
    [`GIẢI THÍCH CÁCH TÍNH CHỈ SỐ KPI — THÁNG ${tv}`],
    ["Đối chiếu file mẫu \"Bộ KPI của TBP, TNGS và doanh thu\". Mỗi khu vực (MB1…MN3, B2B, KDDV…) = 1 cột như mẫu; cột Toàn bộ = cộng tử số và mẫu số các khu vực rồi chia (không lấy trung bình tỷ lệ). Số cố định trong ngày; sau khi chốt tháng bấm Tính lại để lấy số cuối."],
    [d.tinh_luc ? `Số liệu tính lúc ${d.tinh_luc.slice(11, 16)} ngày ${d.tinh_luc.slice(8, 10)}/${d.tinh_luc.slice(5, 7)}/${d.tinh_luc.slice(0, 4)}. Tháng hiện tại: mỗi ngày tính 1 lần, cả ngày giữ cố định. Tháng đã qua: giữ cố định, chỉ tính lại khi có người bấm "Tính lại" trên app.` : ""],
    ["Độ khớp: Khớp = cùng định nghĩa với mẫu · Gần đúng = app có số gần nghĩa, xem cột Lưu ý · Chưa có nguồn = app không có dữ liệu, cần lấy ngoài app."],
    ["Khu vực gộp như mọi báo cáo của app (2 mã B2B cũ/mới gộp 1; tài khoản CTV/TEST về khu vực chuẩn); ẩn KRF bán lẻ / ĐMX CSKH. Giám sát chỉ thấy khu vực phụ trách."],
    [""],
    ["STT", "Chỉ tiêu", "Độ khớp", "ĐVT", "Công thức theo mẫu KPI", "App tính thế nào", "Tử số", "Mẫu số", "Kỳ / mốc thời gian", "Lấy ở đâu trong app", "Lưu ý / khác biệt"],
    ...chiSo.map((cs) => [cs.stt, cs.ten.trim(), cs.khop, cs.dv, cs.congThucMau, cs.cachTinh, cs.tuSo ?? (cs.tu ? "(giá trị trực tiếp)" : ""), cs.mauSo ?? "", cs.ky, cs.nguon, cs.luuY ?? ""]),
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheet(XLSX, s1, [6, 30, 62, 6, 13, ...dsKv.map(() => 12), 14], { cotKhop: 4, cotTong: 5 + dsKv.length }), "KPI theo khu vực");
  XLSX.utils.book_append_sheet(wb, sheet(XLSX, s2, [6, 60, 12, 16, 40, 14, 34, 12]), "Tử số - mẫu số");
  XLSX.utils.book_append_sheet(wb, sheet(XLSX, s3, [6, 50, 13, 6, 50, 70, 26, 26, 30, 36, 50], { hangTieuDe: 7, cotKhop: 2 }), "Giải thích cách tính");
  ghiFileExcel(XLSX as unknown as Parameters<typeof ghiFileExcel>[0], wb as unknown as Parameters<typeof ghiFileExcel>[1], `chi_so_kpi_thang_${d.thang}.xlsx`);
}

// ======================================= FILE 3: BC CHAT LUONG KENH TRA GOP (v1.698) =======================================
// Mau "261130 - BC chất lượng kênh TG.xlsx" sheet DATA. Server (GET /bao-cao-thang/chat-luong-tg) tra dong ca da tinh san cot tinh toan.
export interface ChatLuongTgPayload {
  thang: string;
  tinh_luc?: string;
  rows: Record<string, unknown>[];
}

type KieuCot = "chu" | "ngay" | "so";
const COT_TG: { k: string; t: string; w: number; kieu?: KieuCot; tinh?: boolean }[] = [
  { k: "id", t: "ID", w: 13 },
  { k: "vip", t: "VIP", w: 7 },
  { k: "khach_hang", t: "Tên KH", w: 32 },
  { k: "tinh", t: "Tỉnh", w: 16 },
  { k: "xa", t: "Xã", w: 18 },
  { k: "thoi_gian_cskh_tiep_nhan", t: "Ngày tiếp nhận", w: 16, kieu: "ngay" },
  { k: "nhom_yeu_cau", t: "Nhóm yêu cầu", w: 26 },
  { k: "loai_yeu_cau", t: "Loại yêu cầu", w: 26 },
  { k: "mo_ta_loi", t: "Mô tả", w: 40 },
  { k: "san_pham_bao_hanh", t: "Sản phẩm", w: 36 },
  { k: "hang", t: "Hãng", w: 10 },
  { k: "doi_tac", t: "Đối tác", w: 14 },
  { k: "ky_thuat_vien", t: "Trạm triển khai", w: 34 },
  { k: "ktv_trien_khai", t: "Người triển khai", w: 34 },
  { k: "hinh_thuc_bao_hanh", t: "Hình thức bảo hành", w: 18 },
  { k: "tien_do_hoan_thanh", t: "Tiến độ hoàn thành", w: 16 },
  { k: "thoi_gian_hoan_thanh", t: "Ngày hoàn thành", w: 16, kieu: "ngay" },
  { k: "cach_thuc_xu_ly", t: "Cách thức xử lý", w: 40 },
  { k: "nguyen_nhan_loi", t: "Nguyên nhân lỗi (Odoo)", w: 40 },
  { k: "luu_y_loi_linh_kien", t: "Lưu ý thông tin lỗi linh kiện", w: 36 },
  { k: "lk_sua", t: "LK sửa", w: 40 },
  { k: "lk_gui_bh", t: "Linh kiện gửi BH", w: 44 },
  { k: "ly_do_qua_han", t: "Lý do quá hạn", w: 24 },
  { k: "nguon", t: "Nguồn (đối tác & thời gian)", w: 18, tinh: true },
  { k: "ngay_lap", t: "Ngày lắp / SX", w: 13, kieu: "ngay", tinh: true },
  { k: "phan_loai_tg", t: "Phân loại thời gian", w: 16, tinh: true },
  { k: "noi_dung_xu_ly", t: "Nội dung xử lý chi tiết", w: 40 },
  { k: "dt_san_pham", t: "DT sản phẩm", w: 13, kieu: "so" },
  { k: "dt_linh_kien", t: "DT linh kiện", w: 13, kieu: "so" },
  { k: "dt_dich_vu", t: "DT dịch vụ", w: 13, kieu: "so" },
  { k: "khu_vuc", t: "Khu vực", w: 10 },
  { k: "thang", t: "Tháng", w: 8, tinh: true },
  { k: "loi_da_thay", t: "Lõi đã thay", w: 32 },
  { k: "danh_gia_loi", t: "Đánh giá lõi", w: 20 },
  { k: "tinh_trang_dat_hang", t: "Tình trạng đặt hàng (lõi)", w: 16 },
  { k: "phan_loai_kh", t: "Phân loại KH", w: 12, tinh: true },
  { k: "tuan", t: "Tuần", w: 9, tinh: true },
  { k: "tai_nha_kho", t: "Tại nhà KH / Tại kho", w: 13, tinh: true },
  { k: "dh_ln", t: "ĐH/LN", w: 8, tinh: true },
  { k: "nguon_goc_loi", t: "Nguồn gốc lỗi (Odoo)", w: 22, tinh: true },
  { k: "loi_sx", t: "Lỗi sản xuất", w: 13, tinh: true },
  { k: "loi_ld", t: "Lỗi lắp đặt", w: 12, tinh: true },
  { k: "loi_kq", t: "Lỗi khách quan", w: 13, tinh: true },
  { k: "tong_loi", t: "Tổng lỗi", w: 22, tinh: true },
  { k: "nguon_chiu_phi", t: "Nguồn chịu phí", w: 15, tinh: true },
];
const MAU_CHIU_PHI: Record<string, [string, string]> = {
  "KRF chịu phí": [MAU.xanhNhat, "0058B0"],
  "NSKX chịu phí": [MAU.camNen, MAU.camChu],
  "MT chịu phí": [MAU.camNen, MAU.camChu],
  "Chưa đánh giá": ["F5F5F7", MAU.xam],
};

export async function taiFileChatLuongTg(d: ChatLuongTgPayload) {
  const XLSX = await napXlsx();
  const oCot = (c: (typeof COT_TG)[number], v: unknown): Cell => {
    if (v === null || v === undefined || v === "") return null;
    if (c.kieu === "ngay") return oNgay(v);
    if (c.kieu === "so") return { t: "n", v: n(v), z: "#,##0" };
    if (c.k === "khu_vuc") return nhanKv(String(v));
    return String(v);
  };
  const sData: Cell[][] = [COT_TG.map((c) => c.t), ...d.rows.map((r) => COT_TG.map((c) => oCot(c, c.k === "ktv_trien_khai" ? ktvTrienKhaiXuat(r) : r[c.k])))];
  const viTri = (k: string) => COT_TG.findIndex((c) => c.k === k);

  // Tong hop: so ca theo Nguon chiu phi x Nguon (doi tac & thoi gian) - doc nhanh, khong thay pivot cua file mau.
  const nguonDs = [...new Set(d.rows.map((r) => String(r.nguon ?? "")))].sort();
  const phiDs = ["KRF chịu phí", "NSKX chịu phí", "MT chịu phí", "Chưa đánh giá"].filter((p) => d.rows.some((r) => r.nguon_chiu_phi === p));
  const dem = (phi: string | null, nguon: string | null) => d.rows.filter((r) => (phi === null || r.nguon_chiu_phi === phi) && (nguon === null || r.nguon === nguon)).length;
  const sTong: Cell[][] = [
    ["Nguồn chịu phí", ...nguonDs, "Tổng"],
    ...phiDs.map((p) => [p, ...nguonDs.map((g) => dem(p, g)), dem(p, null)]),
    [],
    ["TỔNG", ...nguonDs.map((g) => dem(null, g)), d.rows.length],
  ];

  const tv = thangVn(d.thang);
  const luc = d.tinh_luc ? `${d.tinh_luc.slice(11, 16)} ngày ${d.tinh_luc.slice(8, 10)}/${d.tinh_luc.slice(5, 7)}/${d.tinh_luc.slice(0, 4)}` : "";
  const sHd: Cell[][] = [
    [`HƯỚNG DẪN — BÁO CÁO CHẤT LƯỢNG KÊNH TRẢ GÓP — THÁNG ${tv}`],
    [""],
    [`Số liệu tính lúc ${luc}. Tháng hiện tại: mỗi ngày tính 1 lần (lần tải đầu tiên), cả ngày giữ cố định. Tháng đã qua: giữ cố định, chỉ tính lại khi có người bấm "Tính lại" trên app.`],
    [""],
    ["1. Phạm vi"],
    [`• Ca NSKX lọc đúng như menu QL NSKX (đối tác NSKX / [NSKX], Việt Nam) và ca đối tác Minh Thành có Tiến độ "Hoàn thành XLSC" và thời gian hoàn thành trong tháng ${tv}; không tính ca huỷ và khu vực ẩn khỏi báo cáo (ca đã lưu trữ sau 3 tháng vẫn tính). Giám sát chỉ thấy khu vực phụ trách.`],
    ["• Sheet DATA: tiêu đề XANH = dữ liệu gốc từ CRM/Odoo; tiêu đề CAM = cột app tự tính thay cho hàm Excel của file mẫu (giải thích dưới đây)."],
    [""],
    ["2. Các cột tính toán"],
    ["• Nguồn (đối tác & thời gian): NSKX / MT (Minh Thành), thêm \" - hết 1 năm\" nếu Ngày CSKH tiếp nhận − Ngày lắp ≥ 365 ngày (tròn 1 năm, cùng ngày năm sau, đã tính là hết 1 năm)."],
    ["• Ngày lắp / SX: \"Ngày mua\" trên CRM/Odoo; không có thì \"Ngày sản xuất\". Phân loại thời gian: Trên 1 năm / Dưới 1 năm / Không có ngày lắp / SX (khi đó Nguồn không có \"hết 1 năm\")."],
    ["• Tháng: \"Y\" + năm (2 số) + tháng của ngày hoàn thành (vd Y2611)."],
    ["• Phân loại KH: tên KH có chữ \"kho\" (không phân biệt hoa thường) → Kho NSKX, còn lại KH lẻ."],
    ["• Tuần: tuần trong năm của ngày hoàn thành, như hàm WEEKNUM(ngày, 15) của file mẫu (tuần bắt đầu thứ Sáu, tuần 1 chứa 01/01)."],
    ["• Tại nhà KH / Tại kho: tên KH có \"Kho \" (chữ K hoa, có dấu cách) → Tại kho. ĐH/LN: sản phẩm là điều hòa → ĐHKK, còn lại Không."],
    ["• Nguồn gốc lỗi (Odoo): \"nguồn gốc lỗi\" của các linh kiện lỗi KTV khai trên Odoo. Gộp 3 cột: Lỗi sản xuất = Lỗi sản xuất + Lỗi nhà máy; Lỗi lắp đặt = Lỗi lắp đặt; Lỗi khách quan = Lỗi khách quan + Lỗi khách hàng + Lỗi vận chuyển (chủ hệ thống chốt 03/12/2026). Ca không khai = Chưa đánh giá."],
    ["• Tổng lỗi: nối các loại lỗi có trong ca (vd \"Lỗi sản xuấtLỗi khách quan\"), không có = Chưa đánh giá — như cột Tổng lỗi file mẫu."],
    ["• Nguồn chịu phí — như công thức file mẫu:"],
    ["   – Ca NSKX: lấy loại lỗi ưu tiên (Lỗi sản xuất > Lỗi lắp đặt > Lỗi khách quan) tra bảng: Tại nhà KH + Không: mọi lỗi KRF chịu phí · Tại nhà KH + ĐHKK: lỗi lắp đặt NSKX chịu phí, còn lại KRF · Tại kho (Không / ĐHKK): lỗi sản xuất KRF, lỗi lắp đặt + khách quan NSKX chịu phí. Chưa đánh giá lỗi → Chưa đánh giá."],
    ["   – Ca Minh Thành: Tổng lỗi đúng \"Lỗi sản xuất\" → KRF chịu phí, còn lại (kể cả chưa đánh giá) → MT chịu phí."],
    ["• LK sửa: mọi linh kiện lỗi KTV khai trên Odoo của ca, dạng \"Mã - Tên\" cách nhau \"; \". Linh kiện gửi BH: mọi đơn bảo hành Odoo của ca (kể cả huỷ / từ chối / lưu trữ), dạng \"Mã - Tên ×SL (trạng thái đơn)\"."],
    ["• Lõi đã thay / Đánh giá lõi / Tình trạng đặt hàng (lõi): từ menu QL NSKX (Giám sát xác nhận lõi, đồng bộ đơn lõi TG12 từ app Đặt linh kiện) — chỉ ca NSKX."],
    ["• VIP: S.VIP / VIP theo nhóm KH / mức độ / tên KH."],
    [""],
    ["3. Sheet Tổng hợp: số ca theo Nguồn chịu phí × Nguồn (đối tác & thời gian)."],
    [""],
    ["4. Chưa có trong app (so với file mẫu): chi phí lõi / bảo hành / công ca (file công nợ TG, Ms Hằng), đánh giá công ca bổ sung, nhập tay Lõi lọc tắc bẩn / Lỗi khác / Hút lu."],
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    sheet(XLSX, sData, COT_TG.map((c) => c.w), {
      cotTinh: COT_TG.flatMap((c, i) => (c.tinh ? [i] : [])),
      mauTheoGiaTri: [{ cot: viTri("nguon_chiu_phi"), mau: MAU_CHIU_PHI }],
      khongXuongDong: true,
    }),
    "DATA",
  );
  XLSX.utils.book_append_sheet(wb, sheet(XLSX, sTong, [18, ...nguonDs.map(() => 16), 10], { boCuoi: 2, mauTheoGiaTri: [{ cot: 0, mau: MAU_CHIU_PHI }] }), "Tổng hợp");
  XLSX.utils.book_append_sheet(wb, sheet(XLSX, sHd, [160], { hangTieuDe: 0 }), "Hướng dẫn");
  ghiFileExcel(XLSX as unknown as Parameters<typeof ghiFileExcel>[0], wb as unknown as Parameters<typeof ghiFileExcel>[1], `bc_chat_luong_kenh_tg_${d.thang}.xlsx`);
}
