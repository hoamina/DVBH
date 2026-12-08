import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { KHUNG_MOI } from "../../lib/giaoDienKhung";
import { useMayTinh } from "../../gd/ThanhTren";
export interface TabItem {
  key: string;
  label: string;
  count?: number;
  /** Nhan NGAN khi tab len thanh tren (khung moi) - man nhieu tab (vd Tranh chap 7 tab) de vua 1 hang; re chuot hien nhan day du. */
  ngan?: string;
}

/** Hang tab tren thanh tren (2026-12-08, loi "QL khieu nai: cac tab ben tren khong hien het"): .tabs cuon ngang an thanh cuon -> man hep
 * khong biet con tab. Tran thi hien nut ‹ › (cuon 1 doan) o mep tuong ung; tab dang chon tu cuon vao tam nhin. */
function HangTabTren({ tabs, active, onChange }: { tabs: TabItem[]; active: string; onChange: (key: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [tran, setTran] = useState({ trai: false, phai: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const tinh = () => setTran({ trai: el.scrollLeft > 2, phai: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 });
    tinh();
    el.addEventListener("scroll", tinh, { passive: true });
    const ro = new ResizeObserver(tinh);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", tinh);
      ro.disconnect();
    };
  }, [tabs.length]);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("button.on")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active]);
  const cuon = (huong: number) => ref.current?.scrollBy({ left: huong * Math.max(120, (ref.current?.clientWidth ?? 0) * 0.7), behavior: "smooth" });
  return (
    <div className={`tabs-cuon${tran.trai ? " tran-trai" : ""}${tran.phai ? " tran-phai" : ""}`}>
      {tran.trai && (
        <button type="button" className="tabs-mui trai" aria-label="‹" onClick={() => cuon(-1)}>
          ‹
        </button>
      )}
      <div className="tabs" ref={ref}>
        {tabs.map((t) => (
          <button key={t.key} type="button" className={active === t.key ? "on" : ""} title={t.ngan ? t.label : undefined} onClick={() => onChange(t.key)}>
            {t.ngan ?? t.label}
            {!!t.count && <span className="c red">{t.count > 99 ? "99+" : t.count}</span>}
          </button>
        ))}
      </div>
      {tran.phai && (
        <button type="button" className="tabs-mui phai" aria-label="›" onClick={() => cuon(1)}>
          ›
        </button>
      )}
    </div>
  );
}

/** extra (2026-11-13): noi dung phu nam CUNG HANG ben phai thanh tab (vd "Xem thêm N tab trống") - khong ton 1 hang rieng. */
/** O #side-con cuoi cot 2 (layout/KhungMoi.tsx) - chi khi khung moi, may tinh, cot 2 dang mo (theo doi class c2off). Dung chung MucCon.tsx. */
export function useOSideCon(bat: boolean): HTMLElement | null {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!bat) {
      setEl(null);
      return;
    }
    const app = document.querySelector<HTMLElement>("#gd-goc > .app");
    const capNhat = () => setEl(app && !app.classList.contains("c2off") ? document.getElementById("side-con") : null);
    capNhat();
    if (!app) return;
    const mo = new MutationObserver(capNhat);
    mo.observe(app, { attributes: true, attributeFilter: ["class"] });
    return () => mo.disconnect();
  }, [bat]);
  return el;
}

/** Menu nhanh (v1.757, chu he thong 2026-12-08 "thêm danh sách menu nhánh ở bên dưới" - anh cot 2 Quan ly ton chi co 1 dong): cac tab cua man
 * hien them thanh muc con thut vao duoi module o cot 2; tab tren thanh tren van giu. */
function MenuNhanh({ tabs, active, onChange }: { tabs: TabItem[]; active: string; onChange: (key: string) => void }) {
  const mayTinh = useMayTinh();
  const o = useOSideCon(KHUNG_MOI && mayTinh);
  if (!o) return null;
  return createPortal(
    <div className="menu-nhanh" role="tablist">
      {tabs.map((t) => (
        <button key={t.key} type="button" role="tab" aria-selected={t.key === active} className={`it con${t.key === active ? " on" : ""}`} onClick={() => onChange(t.key)}>
          <span className="l" title={t.label}>{t.label}</span>
          {!!t.count && <span className="n">{t.count}</span>}
        </button>
      ))}
    </div>,
    o,
  );
}

/** GĐ3 (khung mới): ô #tabs-tren trên thanh trên (layout/KhungMoi.tsx) - tìm sau khi gắn DOM (lần vẽ đầu chưa có) */
function useOTabTren(bat: boolean): HTMLElement | null {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (bat) setEl(document.getElementById("tabs-tren"));
  }, [bat]);
  return el;
}

/**
 * lenTren (GĐ3 chuyển giao diện, 04/12/2026): tab CHÍNH của màn - ở khung Apple mới đưa lên thanh trên dạng tab chữ (kit: tab chọn chữ xanh +
 * gạch dưới, số đếm = viên đỏ). Bản cũ / không có ô trên thanh trên -> vẽ như cũ. extra vẫn vẽ tại chỗ (ngay dưới).
 */
export function Tabs({ tabs, active, onChange, extra, lenTren, menuNhanh }: { tabs: TabItem[]; active: string; onChange: (key: string) => void; extra?: ReactNode; lenTren?: boolean; menuNhanh?: boolean }) {
  const oTren = useOTabTren(KHUNG_MOI && !!lenTren);
  if (oTren)
    return (
      <>
        {createPortal(<HangTabTren tabs={tabs} active={active} onChange={onChange} />, oTren)}
        {menuNhanh && <MenuNhanh tabs={tabs} active={active} onChange={onChange} />}
        {extra && <div className="flex justify-end mb-2">{extra}</div>}
      </>
    );
  // Đợt A (v1.718): khung mới + tab con trong trang -> viên thuốc kiểu kit (tab chọn nền đen), xuống dòng thay vì cắt / cuộn ngang.
  if (KHUNG_MOI) {
    const hang = (
      <div className="tab-vien" role="tablist">
        {tabs.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={active === t.key} className={active === t.key ? "on" : ""} onClick={() => onChange(t.key)}>
            {t.label}
            {!!t.count && <span className="c">{t.count > 99 ? "99+" : t.count}</span>}
          </button>
        ))}
      </div>
    );
    return extra ? (
      <div className="tab-vien-hang">
        {hang}
        <div className="shrink-0 pt-1">{extra}</div>
      </div>
    ) : (
      hang
    );
  }
  if (extra)
    return (
      <div className="flex items-end gap-2 border-b border-[var(--line)] mb-4">
        <div className="flex-1 min-w-0 [&>div]:border-b-0 [&>div]:mb-0">
          <Tabs tabs={tabs} active={active} onChange={onChange} />
        </div>
        <div className="shrink-0 pb-2">{extra}</div>
      </div>
    );
  return (
    // Dien thoai (<768px, 2026-11-07): tab XUONG DONG thay vi cuon ngang (Settings ~2400px, Import ~1200px phai vuot
    // ngang moi thay tab cuoi); tu md tro len giu 1 hang cuon ngang nhu cu.
    <div className="flex flex-wrap md:flex-nowrap items-center gap-x-0.5 md:gap-1 border-b border-[var(--line)] mb-4 md:overflow-x-auto">
      {tabs.map((t) => {
        const isActive = active === t.key;
        // Chi hien badge khi count > 0 - tab "rong" (0) khong can hien "(0)" gay roi mat, vua giup
        // hang tab gon hon vua lam tab co du lieu THUC SU noi bat (giong bao hieu "co tin nhan moi").
        const hasCount = !!t.count;
        return (
          <button
            key={t.key}
            onClick={() => onChange(t.key)}
            className={`focus-ring px-2 md:px-3 py-2 md:py-2.5 text-sm font-semibold whitespace-nowrap border-b-2 -mb-px transition-colors flex items-center gap-1.5 ${
              isActive
                ? "border-[var(--ocean-500)] text-[var(--ocean-600)]"
                : hasCount
                  ? "border-transparent text-[var(--ink-700)] hover:text-[var(--ink-900)]"
                  : "border-transparent text-[var(--ink-400)] hover:text-[var(--ink-600)]"
            }`}
          >
            {t.label}
            {hasCount && (
              <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--coral-500)] text-white text-[10px] font-bold leading-none">
                {t.count! > 99 ? "99+" : t.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
