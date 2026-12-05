import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { tr } from "../i18n/tr";
import { exportRowsToExcel } from "../lib/exportExcel";
import type { SuaChuaMoc } from "../lib/suaChuaTimeline";
import { LuongNgang } from "./SuaChuaPanel";
import { Badge, type BadgeTone } from "./ui/Badge";
import { BangMay } from "./ui/BangMay";
import { Btn } from "./ui/Btn";
import { Modal } from "./ui/Modal";

/** 1 o (ngay x khu vuc / Tong cong) cua bang "Tỷ lệ giải trình theo ngày" duoc bam xem chi tiet. */
export interface OChiTietGiaiTrinh {
  ngay: string;
  nhan: string;
  /** Ma goc khu vuc (da gop B2B cu/moi). Rong = moi khu vuc trong quyen. */
  maGoc: string[];
  /** So dang hien tren o (so chot / so da sua tay) de doi chieu. */
  can: number | null;
  da: number | null;
}

type DanhGia = "dung_han" | "muon" | "chua";
interface DongChiTiet {
  case_id: string;
  khu_vuc: string;
  khach_hang: string | null;
  ktv: string | null;
  hang: string | null;
  nhom_san_pham: string | null;
  tien_do: string | null;
  tiep_nhan: string | null;
  danh_gia: DanhGia;
  gt_luc: string | null;
  gt_nguoi: string | null;
  gt_email: string | null;
  gt_ly_do: string | null;
  gt_noi_dung: string | null;
  so_lan_trong_ngay: number;
  lich_su: { luc: string; nguoi: string; ly_do: string | null; noi_dung: string | null }[];
}
interface KetQua {
  ngay: string;
  nguon: "chot" | "snapshot" | "tam_tinh" | null;
  khongCoDs: boolean;
  moc_luc: string | null;
  chot_luc: string | null;
  soChot: { khu_vuc: string; can_giai_trinh: number; da_giai_trinh: number }[];
  rows: DongChiTiet[];
}

const NHAN_DANH_GIA: Record<DanhGia, string> = { dung_han: "Đã giải trình", muon: "Giải trình muộn", chua: "Chưa giải trình" };
const MAU_DANH_GIA: Record<DanhGia, BadgeTone> = { dung_han: "teal", muon: "orange", chua: "coral" };

/** "YYYY-MM-DD HH:MM:SS" -> ms (gio VN local, chi de tru nhau). */
const ms = (s: string) => Date.parse(s.replace(" ", "T") + "Z");
function khoangTre(tu: string, den: string): string {
  const phut = Math.max(0, Math.round((ms(den) - ms(tu)) / 60000));
  if (phut < 60) return `${phut}p`;
  const gio = Math.floor(phut / 60);
  if (gio < 24) return `${gio}g${String(phut % 60).padStart(2, "0")}`;
  return `${Math.floor(gio / 24)}n${gio % 24}g`;
}
const gioNgan = (s: string | null) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)} ${s.slice(11, 16)}` : "");

/**
 * Chi tiet lich su giai trinh theo ID cua 1 o ngay (2026-12-05, chu he thong: "giải thích chi tiết lịch sử giải trình theo id khi click vào
 * 1 ngày bất kỳ ... xác định danh sách các case đã được giải trình, thời gian giải trình, người giải trình ... đánh giá đã giải trình, chưa
 * giải trình, giải trình muộn"). GET /api/cases/giai-trinh-chi-tiet-ngay - danh sach ID baseline 08:00 da luu + log giai_trinh.
 */
export function ChiTietGiaiTrinhNgayModal({
  o,
  onClose,
  onOpenCase,
  onSuaSo,
}: {
  o: OChiTietGiaiTrinh | null;
  onClose: () => void;
  onOpenCase: (id: string) => void;
  /** Chi Admin + o 1 khu vuc: mo popup sua so da GT. */
  onSuaSo?: () => void;
}) {
  const q = useQuery({
    queryKey: ["giai-trinh-chi-tiet-ngay", o?.ngay, o?.maGoc.join(",")],
    queryFn: () => api.get<KetQua>(`/cases/giai-trinh-chi-tiet-ngay?ngay=${o!.ngay}${o!.maGoc.length ? `&ds_khu_vuc=${encodeURIComponent(o!.maGoc.join(","))}` : ""}`),
    enabled: !!o,
    staleTime: 60_000,
  });
  const d = q.data;
  const THU_TU: Record<DanhGia, number> = { chua: 0, muon: 1, dung_han: 2 };
  const dongSap = useMemo(() => [...(d?.rows ?? [])].sort((a, b) => THU_TU[a.danh_gia] - THU_TU[b.danh_gia] || (a.gt_luc ?? "").localeCompare(b.gt_luc ?? "")), [d]);
  const dem = useMemo(() => {
    const t = { dung_han: 0, muon: 0, chua: 0 };
    for (const r of d?.rows ?? []) t[r.danh_gia]++;
    return t;
  }, [d]);
  if (!o) return null;
  const [y, m, dd] = o.ngay.split("-");
  const tong = d?.rows.length ?? 0;
  const soChot = d?.soChot.reduce((a, r) => ({ can: a.can + r.can_giai_trinh, da: a.da + r.da_giai_trinh }), { can: 0, da: 0 });
  const tamTinh = d?.nguon === "tam_tinh";
  const moc: SuaChuaMoc[] = d && !d.khongCoDs
    ? [
        { key: "moc_08", label: tr("Chốt DS cần GT ({0} ca)", tong), trang_thai: "xong", at: d.moc_luc, nguoi: null, ghi_chu: null },
        {
          key: "gt_ngay",
          label: tr("GT trong ngày {0}/{1}", dem.dung_han, tong),
          trang_thai: dem.dung_han === tong ? "xong" : tamTinh ? "dang" : "loi",
          at: null,
          nguoi: null,
          ghi_chu: null,
        },
        { key: "chot_1730", label: tamTinh ? tr("Chốt 17:30 (chưa tới)") : tr("Chốt số 17:30"), trang_thai: tamTinh ? "chua" : "xong", at: tamTinh ? null : d.chot_luc, nguoi: null, ghi_chu: null },
        { key: "gt_muon", label: tr("GT muộn {0}", dem.muon), trang_thai: dem.muon > 0 ? "dang" : "chua", at: null, nguoi: null, ghi_chu: null },
        { key: "chua_gt", label: tr("Chưa GT {0}", dem.chua), trang_thai: dem.chua > 0 ? "loi" : "chua", at: null, nguoi: null, ghi_chu: null },
      ]
    : [];
  const xuatExcel = () =>
    void exportRowsToExcel(
      (d?.rows ?? []).map((r) => ({
        case_id: r.case_id,
        khu_vuc: r.khu_vuc,
        danh_gia: tr(NHAN_DANH_GIA[r.danh_gia]),
        gt_luc: r.gt_luc ?? "",
        tre: r.danh_gia === "muon" && r.gt_luc && d?.chot_luc ? khoangTre(d.chot_luc, r.gt_luc) : "",
        gt_nguoi: r.gt_nguoi ?? "",
        gt_email: r.gt_email ?? "",
        gt_ly_do: r.gt_ly_do ?? "",
        gt_noi_dung: r.gt_noi_dung ?? "",
        so_lan_trong_ngay: r.so_lan_trong_ngay,
        ktv: r.ktv ?? "",
        khach_hang: r.khach_hang ?? "",
        tien_do: r.tien_do ?? "",
      })),
      `chi_tiet_giai_trinh_${o.ngay}_${o.nhan.replace(/[^\p{L}\p{N}]+/gu, "_")}.xlsx`,
      "Data",
      {
        case_id: "Mã ca",
        khu_vuc: "Khu vực",
        danh_gia: "Đánh giá",
        gt_luc: "Giờ giải trình (lần đầu sau 08:00)",
        tre: "Trễ so với 17:30",
        gt_nguoi: "Người giải trình",
        gt_email: "Email người giải trình",
        gt_ly_do: "Lý do",
        gt_noi_dung: "Nội dung",
        so_lan_trong_ngay: "Số lần GT trong ngày",
        ktv: "KTV",
        khach_hang: "Khách hàng",
        tien_do: "Tiến độ",
      },
      { skipColumnPicker: true },
    );
  return (
    <Modal
      open
      onClose={onClose}
      title={tr("Chi tiết giải trình · {0} · {1}", o.nhan, `${dd}/${m}/${y}`)}
      width="max-w-6xl"
      footer={
        <div className="flex items-center justify-end gap-2 flex-wrap">
          {onSuaSo && (
            <Btn variant="ghost" size="sm" className="mr-auto" onClick={onSuaSo} title={tr("Sửa số đã giải trình của ô này (Admin)")}>
              {tr("✎ Sửa số")}
            </Btn>
          )}
          <Btn variant="ghost" size="sm" onClick={xuatExcel} disabled={!tong}>
            {tr("⬇ Xuất Excel")}
          </Btn>
          <Btn size="sm" onClick={onClose}>
            {tr("Đóng")}
          </Btn>
        </div>
      }
    >
      {q.isPending && <p className="text-sm">{tr("Đang tải…")}</p>}
      {q.isError && (
        <p role="alert" className="text-sm">
          {tr("Không tải được chi tiết.")} <button onClick={() => void q.refetch()}>{tr("Thử lại")}</button>
        </p>
      )}
      {d?.khongCoDs && <p className="text-sm text-[var(--ink-500)]">{tr("Ngày này không còn lưu danh sách ID ca cần giải trình (danh sách chỉ được lưu lâu dài từ 05/12/2026; trước đó hệ thống chỉ giữ 7 ngày).")}</p>}
      {d && !d.khongCoDs && (
        <div className="space-y-3">
          <LuongNgang moc={moc} anGhiChu />
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Badge tone="teal">{tr("Đã giải trình")}: {dem.dung_han}</Badge>
            <Badge tone="orange">{tr("Giải trình muộn")}: {dem.muon}</Badge>
            <Badge tone="coral">{tr("Chưa giải trình")}: {dem.chua}</Badge>
            <span className="text-[var(--ink-500)]">
              · {tr("Tính lại từ log: {0}/{1}", dem.dung_han, tong)}
              {o.can !== null && o.da !== null && <> · {tr("Số trên bảng: {0}/{1}", o.da, o.can)}</>}
              {soChot && soChot.can > 0 && (soChot.can !== o.can || soChot.da !== o.da) && <> · {tr("Số chốt gốc: {0}/{1}", soChot.da, soChot.can)}</>}
            </span>
          </div>
          <p className="text-xs text-[var(--ink-500)]">
            {tr("Danh sách = các ca cần giải trình lúc chốt {0}. Đã giải trình = có log giải trình sau mốc đó đến {1}; sau {1} = muộn; không có log = chưa.", gioNgan(d.moc_luc), tamTinh ? tr("17:30 (hôm nay, đang tạm tính)") : gioNgan(d.chot_luc))}
            {o.can !== null && o.da !== null && dem.dung_han !== o.da && <> {tr("Số tính lại khác số trên bảng khi Admin đã sửa tay, log giải trình bị xoá, hoặc ca đổi khu vực.")}</>}
            {d.nguon === "snapshot" && <> {tr("(Danh sách lấy từ báo cáo 08:00 còn lưu và đã được lưu lâu dài.)")}</>}
          </p>
          <BangMay<DongChiTiet>
            rows={dongSap}
            rowKey={(r) => r.case_id}
            storageKey="chi-tiet-giai-trinh-ngay"
            tieuDe={tr("Danh sách ca cần giải trình")}
            soDongTrang={50}
            onRowClick={(r) => onOpenCase(r.case_id)}
            rowClassName={(r) => (r.danh_gia === "chua" ? "bg-red-50/60" : r.danh_gia === "muon" ? "bg-orange-50/60" : "")}
            emptyText={tr("Không có ca nào cần giải trình.")}
            cot={[
              { key: "case_id", header: tr("Mã ca"), kieu: "text", render: (r) => <span className="font-mono text-[var(--accent-700,#1d4ed8)] underline">{r.case_id}</span> },
              ...(o.maGoc.length !== 1 ? [{ key: "khu_vuc", header: tr("Khu vực"), kieu: "list" as const, render: (r: DongChiTiet) => <span className="text-xs">{r.khu_vuc}</span> }] : []),
              {
                key: "danh_gia",
                header: tr("Đánh giá"),
                kieu: "list",
                lay: (r) => tr(NHAN_DANH_GIA[r.danh_gia]),
                render: (r) => <Badge tone={MAU_DANH_GIA[r.danh_gia]}>{tr(NHAN_DANH_GIA[r.danh_gia])}</Badge>,
              },
              {
                key: "gt_luc",
                header: tr("Giờ giải trình"),
                kieu: "date",
                render: (r) =>
                  r.gt_luc ? (
                    <span className="whitespace-nowrap font-mono text-xs">
                      {gioNgan(r.gt_luc)}
                      {r.danh_gia === "muon" && d.chot_luc && <span className="text-orange-700"> (+{khoangTre(d.chot_luc, r.gt_luc)})</span>}
                    </span>
                  ) : (
                    "—"
                  ),
              },
              { key: "gt_nguoi", header: tr("Người giải trình"), kieu: "list", render: (r) => <span className="text-xs" title={r.gt_email ?? undefined}>{r.gt_nguoi ?? "—"}</span> },
              { key: "gt_ly_do", header: tr("Lý do"), kieu: "list", render: (r) => <span className="text-xs">{r.gt_ly_do ?? "—"}</span> },
              {
                key: "gt_noi_dung",
                header: tr("Nội dung"),
                kieu: "text",
                render: (r) => (
                  <span
                    className="text-xs line-clamp-2 max-w-[18rem]"
                    title={r.lich_su.map((l) => `${gioNgan(l.luc)} · ${l.nguoi} · ${l.ly_do ?? ""}${l.noi_dung ? ` · ${l.noi_dung}` : ""}`).join("\n") || undefined}
                  >
                    {r.gt_noi_dung ?? "—"}
                  </span>
                ),
              },
              { key: "so_lan_trong_ngay", header: tr("Lần GT"), kieu: "number", className: "text-center", render: (r) => <span className="font-mono">{r.so_lan_trong_ngay}</span> },
              { key: "ktv", header: tr("KTV"), kieu: "list", render: (r) => <span className="text-xs">{r.ktv ?? "—"}</span> },
              { key: "khach_hang", header: tr("Khách hàng"), kieu: "text", render: (r) => <span className="text-xs">{r.khach_hang ?? "—"}</span> },
              { key: "tien_do", header: tr("Tiến độ"), kieu: "list", render: (r) => <span className="text-xs">{r.tien_do ?? "—"}</span> },
            ]}
          />
        </div>
      )}
    </Modal>
  );
}
