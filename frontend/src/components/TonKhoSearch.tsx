import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { useMoHoSoLinhKien } from "./HoSoLinhKienProvider";
import { tr } from "../i18n/tr";

// O "Tra tồn LK" canh o "Tra cứu ID/Serial" tren TopBar (2026-10-20): go ma HOAC ten linh kien -> danh sach ma khop
// kem ton MB / MN / KTV (GET /api/ton-kho-lk/tim), bam 1 dong -> mo "Hồ sơ linh kiện" (ton tung kho, PO, ca thieu...).
// Chi hien khi co quyen module "missing-parts" (cung dieu kien Ho so linh kien - useMoHoSoLinhKien() tra null).
interface Row { ma_hang: string; ten_hang: string | null; dvt: string | null; ton_mb: number; ton_mn: number; ton_ktv: number; co_du_lieu_ton: number }

const n = (v: number | null | undefined) => (v ? Math.round(v * 100) / 100 : 0).toLocaleString("vi-VN");

// Chip ton nho ngay sau ma LK (2026-12-07, chu he thong: "doi vi tri hien so luong ton len ngay sau ma linh kien").
// Truoc day ton MB/MN/KTV nam o 3 cot cuoi ben phai -> man hep bi cat mat. Ton 0 thi mo.
function ChipTon({ nhan, v, title }: { nhan: string; v: number; title: string }) {
  const co = (v ?? 0) > 0;
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 px-1.5 py-[1px] rounded-full text-[10.5px] leading-4 tabular-nums whitespace-nowrap ${
        co ? "bg-[#e8f0fe] text-[#0071e3] font-semibold" : "bg-slate-100 text-[var(--ink-400)] opacity-70"
      }`}
    >
      <span className="font-normal opacity-80">{nhan}</span>{n(v)}
    </span>
  );
}

export function TonKhoSearch({ className = "w-44 lg:w-56" }: { className?: string }) {
  const mo = useMoHoSoLinhKien();
  const { t } = useTranslation();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  // 2026-12-11 (chu he thong: "ten qua dai thi cho xuong dong"): khung ket qua rong co dinh 480px tran qua mep phai man hinh -> ten LK bi cat.
  // Gioi han be rong theo cho trong tu mep trai o tim toi mep phai cua so; ten LK tu xuong dong (break-words).
  const [rongToiDa, setRongToiDa] = useState<number | undefined>(undefined);
  useEffect(() => {
    if (!open) return;
    const tinh = () => {
      const left = boxRef.current?.getBoundingClientRect().left ?? 0;
      setRongToiDa(Math.max(260, window.innerWidth - left - 8));
    };
    tinh();
    window.addEventListener("resize", tinh);
    return () => window.removeEventListener("resize", tinh);
  }, [open]);

  useEffect(() => {
    const tm = setTimeout(() => setDebounced(q.trim()), 350);
    return () => clearTimeout(tm);
  }, [q]);
  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const res = useQuery({
    queryKey: ["ton-kho-lk-tim", debounced],
    queryFn: () => api.get<{ rows: Row[]; phien_ban: string | null }>(`/ton-kho-lk/tim?q=${encodeURIComponent(debounced)}`),
    enabled: !!mo && debounced.length >= 2,
    staleTime: 60_000,
  });

  if (!mo) return null;
  const rows = res.data?.rows ?? [];
  const chon = (r: Row) => {
    setOpen(false);
    mo(r.ma_hang, r.ten_hang);
  };

  return (
    <div ref={boxRef} className={`relative shrink-0 ${className}`}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (rows.length === 1) chon(rows[0]);
          else setOpen(true);
        }}
      >
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-400)] text-sm">📦</span>
        <input
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
          placeholder={t("tonKho.placeholder")}
          title={t("tonKho.title")}
          className="focus-ring w-full pl-9 pr-3 py-2 rounded-xl bg-slate-100 border border-transparent focus:bg-white focus:border-[var(--ocean-400)] text-sm"
        />
      </form>
      {open && debounced.length >= 2 && (
        <div style={{ maxWidth: rongToiDa }} className="absolute left-0 mt-1.5 w-[480px] max-w-[92vw] max-h-[60vh] overflow-auto bg-[var(--surface)] border border-[var(--line)] rounded-xl shadow-lg z-40 anim-in">
          {res.isLoading ? (
            <div className="px-3 py-3 text-sm text-[var(--ink-400)]">{t("common.searching")}</div>
          ) : res.isError ? (
            <div className="px-3 py-3 text-sm text-[var(--coral-500)]">{t("tonKho.error")}</div>
          ) : rows.length === 0 ? (
            <div className="px-3 py-3 text-sm text-[var(--ink-400)]">{t("tonKho.noMatch", { q: debounced })}</div>
          ) : (
            <table className="w-full text-xs table-fixed">
              <thead className="sticky top-0 bg-[var(--surface)] text-[var(--ink-400)]">
                <tr className="border-b border-[var(--line)]">
                  <th className="text-left py-1.5 px-2.5 w-[132px]">{t("tonKho.colMa")} · {tr("Tồn")}</th>
                  <th className="text-left py-1.5 px-2.5">{t("tonKho.colTen")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  return (
                    <tr key={r.ma_hang} onClick={() => chon(r)} className="border-b border-[var(--line)] last:border-0 cursor-pointer hover:bg-[var(--surface-100)] align-top">
                      <td className="py-1.5 px-2.5">
                        <div className="font-mono font-semibold break-all">{r.ma_hang}</div>
                        <div className="mt-0.5 flex flex-wrap gap-1">
                          <ChipTon nhan="MB" v={r.ton_mb} title={t("tonKho.colMb")} />
                          <ChipTon nhan="MN" v={r.ton_mn} title={t("tonKho.colMn")} />
                          <ChipTon nhan="KTV" v={r.ton_ktv} title={tr("Tồn KTV")} />
                        </div>
                      </td>
                      <td className="py-1.5 px-2.5 text-[var(--ink-600)] whitespace-normal break-words [overflow-wrap:anywhere]">{r.ten_hang || "—"}{r.dvt ? <span className="text-[var(--ink-400)]"> · {r.dvt}</span> : null}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {rows.length > 0 && (
            <div className="px-3 py-1.5 text-[11px] text-[var(--ink-400)] border-t border-[var(--line)]">
              {t("tonKho.hint")}{res.data?.phien_ban ? t("tonKho.updated", { v: res.data.phien_ban }) : ""}
              {rows.length >= 40 ? t("tonKho.first40") : ""}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
