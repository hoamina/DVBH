import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Modal } from "./ui/Modal";
import { Btn } from "./ui/Btn";
import { api } from "../api/client";
import { useToast } from "./ui/Toast";
import { extractMaKtv, useKtvPhoneMap, KTV_PHONE_QUERY_KEY } from "../lib/ktvPhone";
import type { VaiTro } from "../auth/AuthContext";
import { usePersonDirectory, formatPersonDisplay } from "../lib/personDisplay";
import { tr } from "../i18n/tr";

/** Vai tro duoc them/sua/xoa SDT KTV qua bam ten (CHOT 2026-08-06) - khop dung nhom ktvWriteRoles o
 * backend/src/routes/settings.ts, giu 2 noi nay dong bo neu doi quyen. */
export const KTV_PHONE_EDIT_ROLES: VaiTro[] = ["Admin", "CSKH", "TN CSKH", "TBP CSKH"];

/** Nut "⧉" sao chep nhanh 1 ten (Tram / KTV) - v1.773 (chu he thong: "Tên trạm và tên KTV triển khai thêm nút copy nhanh tên"),
 * cung kieu nut copy SDT ben duoi; toast "Đã copy". */
export function NutCopyTen({ ten }: { ten: string | null | undefined }) {
  const addToast = useToast();
  if (!ten) return null;
  async function copy(e: React.MouseEvent) {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(ten!);
      addToast(tr("Đã copy: {0}", ten!));
    } catch {
      addToast(tr("Không thể sao chép, thử lại sau."));
    }
  }
  return (
    <button
      type="button"
      onClick={copy}
      title={tr("Bấm để copy tên")}
      aria-label={tr("Bấm để copy tên")}
      className="focus-ring shrink-0 inline-flex items-center justify-center w-5 h-5 rounded-full text-xs leading-none text-[var(--ocean-600)] hover:text-[var(--ocean-700)] hover:bg-slate-100"
    >
      ⧉
    </button>
  );
}

export function KtvNameWithPhone({ kyThuatVien, canEdit, phoneBelow = false, copyTen = false }: {
  kyThuatVien: string | null | undefined;
  canEdit: boolean;
  phoneBelow?: boolean;
  /** Hien them nut "⧉" copy nhanh ten (chi tiet ca). */
  copyTen?: boolean;
}) {
  const maKtv = extractMaKtv(kyThuatVien);
  const map = useKtvPhoneMap();
  const [open, setOpen] = useState(false);
  const addToast = useToast();

  if (!kyThuatVien) return <span>—</span>;
  if (!maKtv)
    return copyTen ? (
      <span className="inline-flex items-center gap-1 max-w-full">
        <span className="min-w-0 truncate" title={kyThuatVien}>{kyThuatVien}</span>
        <NutCopyTen ten={kyThuatVien} />
      </span>
    ) : (
      <span className={phoneBelow ? "block truncate" : undefined} title={phoneBelow ? kyThuatVien : undefined}>{kyThuatVien}</span>
    );

  const entry = map.get(maKtv);
  const stackPhone = phoneBelow && !!entry?.sdt;

  async function copyPhone(e: React.MouseEvent) {
    e.stopPropagation();
    if (!entry?.sdt) return;
    try {
      await navigator.clipboard.writeText(entry.sdt);
      addToast(tr("Đã sao chép số điện thoại"));
    } catch {
      addToast(tr("Không thể sao chép, thử lại sau."));
    }
  }

  return (
    <>
      {/* Tach 2 huong bam (phan hoi 2026-08-22): bam SDT chi sao chep nhanh (khong mo popup nua,
          tranh nham lan voi popup chi tiet); bam ten/icon "i" moi mo popup xem/sua day du. Dung
          inline-flex + min-w-0 + truncate cho ten de khong bi tran ra ngoai o bang khi ten dai
          (bug cu: button gop chung ten+sdt dai khong wrap duoc trong <td> "white-space: nowrap"). */}
      <span className={stackPhone ? "flex flex-wrap items-center gap-x-1" : "inline-flex items-center gap-1 max-w-full"}>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setOpen(true);
          }}
          title={kyThuatVien}
          className={`focus-ring min-w-0 truncate text-left hover:underline decoration-dotted underline-offset-2 ${stackPhone ? (copyTen ? "max-w-[calc(100%-1.75rem)]" : "w-full") : ""}`}
        >
          {kyThuatVien}
        </button>
        {copyTen && <NutCopyTen ten={kyThuatVien} />}
        {copyTen && stackPhone && <span aria-hidden className="basis-full h-0" />}
        {entry?.sdt && (
          <button
            type="button"
            onClick={copyPhone}
            title={tr("Bấm để sao chép số điện thoại")}
            className={`focus-ring shrink-0 inline-flex items-center gap-0.5 text-[var(--ocean-600)] hover:text-[var(--ocean-700)] ${stackPhone ? "text-xs" : ""}`}
          >
            📞 {entry.sdt}
            <span aria-hidden className="text-xs">⧉</span>
          </button>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setOpen(true);
          }}
          title={tr("Xem / sửa thông tin kỹ thuật viên")}
          className="focus-ring shrink-0 inline-flex items-center justify-center w-4 h-4 rounded-full text-[10px] leading-none text-[var(--ink-400)] hover:text-[var(--ocean-600)] hover:bg-slate-100"
        >
          ⓘ
        </button>
      </span>
      {open && (
        // Modal.tsx khong dung React portal - vi tri "fixed" chi anh huong hien thi, DOM van la con
        // cua <tr>, nen click ben trong (Luu, dong...) se bubble len toi onRowClick cua bang chua no
        // (vd DanhSachTongModule mo lai CaseDetail ngoai y muon) neu khong chan o day.
        <div onClick={(e) => e.stopPropagation()}>
          <KtvPhoneModal maKtv={maKtv} kyThuatVien={kyThuatVien} canEdit={canEdit} onClose={() => setOpen(false)} />
        </div>
      )}
    </>
  );
}

function KtvPhoneModal({ maKtv, kyThuatVien, canEdit, onClose }: { maKtv: string; kyThuatVien: string; canEdit: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const addToast = useToast();
  const personDir = usePersonDirectory();
  const map = useKtvPhoneMap();
  const entry = map.get(maKtv);

  const [tenHienThi, setTenHienThi] = useState(entry?.ten_hien_thi ?? kyThuatVien);
  const [sdt, setSdt] = useState(entry?.sdt ?? "");
  const [ghiChu, setGhiChu] = useState(entry?.ghi_chu ?? "");

  async function invalidate() {
    await qc.invalidateQueries({ queryKey: KTV_PHONE_QUERY_KEY });
  }

  const save = useMutation({
    mutationFn: () => api.post("/settings/ktv-lien-he", { ma_ktv: maKtv, ten_hien_thi: tenHienThi || undefined, sdt, ghi_chu: ghiChu || undefined }),
    onSuccess: async () => {
      addToast(tr("Đã lưu số điện thoại KTV"));
      await invalidate();
      onClose();
    },
    onError: () => addToast(tr("Không thể lưu, thử lại sau.")),
  });

  const remove = useMutation({
    mutationFn: () => api.delete(`/settings/ktv-lien-he/${encodeURIComponent(maKtv)}`),
    onSuccess: async () => {
      addToast(tr("Đã xóa số điện thoại KTV"));
      await invalidate();
      onClose();
    },
    onError: () => addToast(tr("Không thể xóa, thử lại sau.")),
  });

  return (
    <Modal open onClose={onClose} title={tr("Số điện thoại kỹ thuật viên")} width="max-w-sm">
      <div className="space-y-3 text-sm">
        <div>
          <div className="text-xs font-semibold text-[var(--ink-400)] mb-1">{tr("Mã KTV")}</div>
          <div className="font-mono text-xs text-[var(--ink-600)]">{maKtv}</div>
        </div>
        {canEdit ? (
          <>
            <div>
              <label className="block text-xs font-semibold text-[var(--ink-400)]">{tr("Tên hiển thị")}</label>
              <input value={tenHienThi} onChange={(e) => setTenHienThi(e.target.value)} className="focus-ring block w-full min-w-0 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm mt-1" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--ink-400)]">{tr("Số điện thoại")}</label>
              <input value={sdt} onChange={(e) => setSdt(e.target.value)} placeholder="09xxxxxxxx" className="focus-ring block w-full min-w-0 border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm mt-1" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--ink-400)]">{tr("Ghi chú")}</label>
              <textarea value={ghiChu} onChange={(e) => setGhiChu(e.target.value)} rows={2} className="focus-ring block w-full min-w-0 resize-none border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm mt-1" />
            </div>
            <div className="flex items-center gap-2 pt-1">
              <Btn size="sm" onClick={() => save.mutate()} disabled={!sdt.trim() || save.isPending}>
                {save.isPending ? tr("Đang lưu…") : tr("Lưu")}
              </Btn>
              {entry && (
                <Btn size="sm" variant="danger" onClick={() => remove.mutate()} disabled={remove.isPending}>
                  {remove.isPending ? tr("Đang xóa…") : tr("Xóa")}
                </Btn>
              )}
            </div>
            {entry?.nguoi_cap_nhat && (
              <div className="text-xs text-[var(--ink-400)]">
                {tr("Cập nhật gần nhất:")} {formatPersonDisplay(entry.nguoi_cap_nhat, personDir)} · {entry.ngay_cap_nhat}
              </div>
            )}
          </>
        ) : entry ? (
          <>
            <div>
              <div className="text-xs font-semibold text-[var(--ink-400)] mb-1">{tr("Số điện thoại")}</div>
              <div className="text-[var(--ocean-600)] font-semibold">📞 {entry.sdt ?? tr("Chưa có SĐT")}</div>
            </div>
            {entry.ghi_chu && (
              <div>
                <div className="text-xs font-semibold text-[var(--ink-400)] mb-1">{tr("Ghi chú")}</div>
                <div>{entry.ghi_chu}</div>
              </div>
            )}
          </>
        ) : (
          <div className="text-[var(--ink-400)] italic">{tr("Chưa có số điện thoại được ghi nhận.")}</div>
        )}
      </div>
    </Modal>
  );
}
