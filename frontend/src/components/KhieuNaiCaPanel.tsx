// Khoi "Khiếu nại" trong chi tiet ca (2026-12-05): chi hien khi ca co khieu nai ben App Khieu nai (bang khieu_nai_ca). Mo ca -> doc ban dang
// luu (nhanh), roi tu dong "xin ket qua hien tai" tu App Khieu nai (POST /khieu-nai/ca/:id/dong-bo, server bo qua neu vua dong bo < 60 giay).
// Luat UI chi tiet: luong ngang (Tiep nhan -> Dang xu ly -> Cho chot -> Da ket thuc) + "▾ Xem chi tiết" xo ket qua day du.
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client";
import { Badge, type BadgeTone } from "./ui/Badge";
import { LuongNgang } from "./SuaChuaPanel";
import type { SuaChuaMoc } from "../lib/suaChuaTimeline";
import { NHAN_TRANG_THAI_KN, nhanDanhGiaKn, soNgayKhieuNai, type KhieuNaiCaRow } from "../lib/khieuNai";
import { tr } from "../i18n/tr";

interface Payload {
  rows: KhieuNaiCaRow[];
  configured?: boolean;
  dong_bo?: "ok" | "bo_qua" | "loi" | "chua_cau_hinh";
}

const THU_TU = ["Cho tiep nhan", "Dang xu ly", "Cho chot ket thuc", "Da ket thuc"];
const TONE: Record<string, BadgeTone> = { "Cho tiep nhan": "gray", "Dang xu ly": "amber", "Cho chot ket thuc": "ocean", "Da ket thuc": "teal", Huy: "coral" };

function mocKhieuNai(r: KhieuNaiCaRow): SuaChuaMoc[] {
  if (r.trang_thai === "Huy") {
    return [
      { key: "tiep-nhan", label: "Tiếp nhận", trang_thai: "xong", at: r.ngay_tiep_nhan, nguoi: null, ghi_chu: null },
      { key: "huy", label: "Đã huỷ", trang_thai: "loi", at: r.ngay_huy, nguoi: null, ghi_chu: null },
    ];
  }
  const viTri = Math.max(0, THU_TU.indexOf(r.trang_thai));
  const nhan = ["Tiếp nhận", "Đang xử lý", "Chờ chốt kết thúc", "Đã kết thúc"];
  return nhan.map((label, i) => ({
    key: `kn-${i}`,
    label,
    // Moc truoc trang thai hien tai = da qua; moc hien tai = dang (rieng "Da ket thuc" la xong); sau = chua toi.
    trang_thai: i < viTri || (i === viTri && i === THU_TU.length - 1) ? "xong" : i === viTri ? "dang" : "chua",
    at: i === 0 ? r.ngay_tiep_nhan : i === 2 || i === 3 ? (i <= viTri ? r.ngay_ket_thuc : null) : null,
    nguoi: null,
    ghi_chu: null,
  }));
}

const ngayGio = (s: string | null) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)} ${s.slice(11, 16)}` : "—");

function DongKhieuNai({ r }: { r: KhieuNaiCaRow }) {
  const [mo, setMo] = useState(false);
  const soNgay = soNgayKhieuNai(r);
  const xong = r.trang_thai === "Da ket thuc";
  const tre = soNgay !== null && soNgay > 2;
  const truong: [string, string | number | null][] = [
    [tr("Nguồn"), r.nguon],
    [tr("Nhóm yêu cầu"), r.nhom_yeu_cau],
    [tr("Nhóm vấn đề"), r.nhom_van_de],
    [tr("Vấn đề đầu vào"), r.van_de_dau_vao],
    [tr("Mức độ"), r.muc_do],
    [tr("Kết luận khiếu nại"), nhanDanhGiaKn(r.ket_luan)],
    [tr("Lỗi nhà sản xuất"), nhanDanhGiaKn(r.loi_nha_san_xuat)],
    [tr("Lỗi lắp đặt"), nhanDanhGiaKn(r.loi_lap_dat)],
    [tr("Lỗi thái độ KTV"), nhanDanhGiaKn(r.loi_thai_do_ktv)],
    [tr("Lỗi quy trình NSKX"), nhanDanhGiaKn(r.loi_quy_trinh_nskx)],
    [tr("Đánh giá QL"), r.danh_gia_ql],
    [tr("Giờ xử lý hệ thống"), r.gio_xu_ly_he_thong],
    [tr("Tiếp nhận"), ngayGio(r.ngay_tiep_nhan)],
    [tr("Kết thúc"), ngayGio(r.ngay_ket_thuc)],
    [tr("Đồng bộ lúc"), ngayGio(r.dong_bo_luc)],
  ];
  return (
    <div className="rounded-2xl bg-[var(--surface-100)] p-3">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="font-mono text-xs text-[var(--ink-600)]">{r.kn_id}</span>
        <Badge tone={TONE[r.trang_thai] ?? "gray"}>{NHAN_TRANG_THAI_KN[r.trang_thai] ?? r.trang_thai}</Badge>
        {soNgay !== null && r.trang_thai !== "Huy" && (
          <Badge tone={tre ? "coral" : "teal"}>
            {xong ? tr("Xử lý {0} ngày", Math.round(soNgay * 10) / 10) : tr("Tồn {0} ngày", Math.round(soNgay * 10) / 10)}
            {xong ? (tre ? ` · ${tr("quá 48h")}` : ` · ${tr("trong 48h")}`) : ""}
          </Badge>
        )}
        {r.ket_luan && xong && <span className="text-xs text-[var(--ink-600)]">{tr("Kết luận")}: {nhanDanhGiaKn(r.ket_luan)}</span>}
        <button type="button" className="ml-auto text-xs font-semibold text-[var(--ocean-600)] hover:underline" onClick={() => setMo((v) => !v)}>
          {mo ? tr("▴ Thu gọn") : tr("▾ Xem chi tiết")}
        </button>
      </div>
      <div className="mt-2">
        <LuongNgang moc={mocKhieuNai(r)} anGhiChu />
      </div>
      {mo && (
        <dl className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs">
          {truong.map(([nhan, v]) => (
            <div key={nhan} className="flex justify-between gap-3 border-b border-[#f0f0f3] py-1">
              <dt className="text-[var(--ink-500)]">{nhan}</dt>
              <dd className="font-medium text-[var(--ink-900)] text-right">{v === null || v === "" ? "—" : v}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

/** className: vo ngoai khi co khieu nai (vd the trang o ban v2) - khong co khieu nai thi khong ve gi ca. */
export function KhieuNaiCaPanel({ caseId, className = "" }: { caseId: string; className?: string }) {
  const qc = useQueryClient();
  const khoa = ["khieu-nai-ca", caseId];
  const q = useQuery({ queryKey: khoa, queryFn: () => api.get<Payload>(`/khieu-nai/ca/${encodeURIComponent(caseId)}`) });
  const [dongBo, setDongBo] = useState<Payload["dong_bo"] | "dang" | null>(null);
  const coKhieuNai = (q.data?.rows.length ?? 0) > 0;
  // Ca co khieu nai -> xin ket qua hien tai tu App Khieu nai 1 lan moi lan mo ca.
  useEffect(() => {
    if (!coKhieuNai || dongBo) return;
    setDongBo("dang");
    api
      .post<Payload>(`/khieu-nai/ca/${encodeURIComponent(caseId)}/dong-bo`, {})
      .then((kq) => {
        qc.setQueryData(khoa, (cu: Payload | undefined) => ({ ...(cu ?? { rows: [] }), rows: kq.rows }));
        setDongBo(kq.dong_bo ?? "ok");
      })
      .catch(() => setDongBo("loi"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coKhieuNai, caseId]);
  if (!coKhieuNai) return null;
  return (
    <div className={`space-y-2 ${className}`}>
      <div className="flex items-center gap-2">
        <div className="text-[12.5px] font-bold uppercase tracking-[0.06em] text-[var(--ocean-600)]">{tr("Khiếu nại")}</div>
        <span className="text-[11.5px] text-[var(--ink-400)]">
          {dongBo === "dang"
            ? tr("Đang lấy kết quả mới nhất từ App Khiếu nại…")
            : dongBo === "loi"
              ? tr("Không lấy được kết quả mới từ App Khiếu nại — đang hiện bản đã lưu")
              : tr("Kết quả theo App Khiếu nại")}
        </span>
      </div>
      {q.data!.rows.map((r) => (
        <DongKhieuNai key={r.kn_id} r={r} />
      ))}
    </div>
  );
}
