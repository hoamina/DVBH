// Chep tu skill khung-giao-dien-3t (kit/gd/ThanhTren.tsx) 04/12/2026 cho khung Apple DVBH; chuoi giao dien boc tr().
/**
 * v0.177 THANH TREN + TAM TRUOT + THONG BAO NHANH dung chung cho khung moi (dot 1 "giong 100% demo").
 * Trang da chuyen goi useThanhTren({...}) de day tieu de / tab chu / o tim / bo loc len thanh tren cua khung (giong demo: tabs nam tren thanh tren).
 * Tim kiem: o tim tren thanh tren -> useTimKiem() tra chuoi dang go (BangDemo tu loc theo chuoi nay).
 */
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { tr } from "../i18n/tr";

export interface TabTren { k: string; l: ReactNode; c?: number | string | null; red?: boolean }
export interface CauHinhTren {
  tieuDe?: string; phu?: string;
  tabs?: TabTren[]; tab?: string; onTab?: (k: string) => void;
  /** nut quay lai (trang chi tiet) */
  back?: () => void;
  /** nut them giua tieu de va nut tai lai (vd ‹ › chuyen PO, ☰ Nhat ky) */
  truoc?: ReactNode;
  /** bam ≡ BO LOC -> mo tam truot bo loc cua trang; khong co = an nut */
  boLoc?: () => void;
  /** go o tim + Enter khi trang khong tu loc (mac dinh: tim PO o Don PO) */
  timEnter?: (q: string) => void;
  /** to dam muc menu nay (duong dan menu) thay cho duong dan that - trang thu / trang con khong co tren menu */
  dangO?: string;
  /** nut sau khoang trong (truoc ↻), vd "☰ Nhat ky" */
  sau?: ReactNode;
  /** trang chi tiet: man < 1600px tu thu cot 2 (demo autoC2) - roi trang thi tra lai nhu nguoi dung chon */
  thuC2?: boolean;
}

interface KhungCtx {
  datTren: (c: CauHinhTren | null) => void;
  q: string; datQ: (s: string) => void;
  datDock: (d: number) => void;
  toast: (s: string) => void;
  /** v1.752: o chua "Bo loc cua man nay" trong tam ≡ BO LOC (components/BoLocMan.tsx) - chi khung moi co. */
  hostBoLoc?: HTMLElement;
  datBoLocMan?: (v: { co: boolean; so: number }) => void;
}
export const KhungCtx = createContext<KhungCtx>({ datTren: () => {}, q: "", datQ: () => {}, datDock: () => {}, toast: () => {} });

/** trang dang ky thanh tren; deps = gia tri lam doi cau hinh (tab dang chon, so dem...) */
export function useThanhTren(cfg: CauHinhTren, deps: unknown[]) {
  const { datTren } = useContext(KhungCtx);
  const ref = useRef(cfg); ref.current = cfg;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { datTren({ ...ref.current }); }, deps);
  useEffect(() => () => datTren(null), [datTren]);
}
export const useTimKiem = () => useContext(KhungCtx).q;
export const useToast = () => useContext(KhungCtx).toast;

/** dem so ThanhViec dang hien -> .main.nodock khi khong co (scroll chua day 30px thay 110px nhu demo) */
export function useDangKyDock() {
  const { datDock } = useContext(KhungCtx);
  useEffect(() => { datDock(1); return () => datDock(-1); }, [datDock]);
}

/** goc portal = div.gd (de tam truot / popover ve ngoai .scroll ma van an CSS khung) */
export const gocGd = () => document.getElementById("gd-goc") ?? document.body;

/** TAM TRUOT (demo sheet(): phai tren may tinh, day tren dien thoai) - markup .rsheet + .scrim cua demo */
export function TamTruot({ tieuDe, onClose, children, chan, nutOk, onOk, okCls = "pri", huy = tr("Đóng"), ft, rong, z }: {
  tieuDe: ReactNode; onClose: () => void; children: ReactNode;
  /** noi dung chan trai (truoc nut Dong) */ chan?: ReactNode;
  nutOk?: ReactNode; onOk?: () => void; okCls?: string; huy?: string;
  /** thay toan bo chan tam (nut tu dat) */ ft?: ReactNode;
  /** be ngang toi da (px) khi noi dung rong (mac dinh 560 nhu demo) */ rong?: number;
  /** lop (z-index) khi mo chong len tam khac */ z?: number;
}) {
  const [mo, setMo] = useState(false);
  useEffect(() => { const t = requestAnimationFrame(() => setMo(true)); return () => cancelAnimationFrame(t); }, []);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  return createPortal(<>
    <div className="scrim open" onClick={onClose} style={z ? { zIndex: z - 1 } : undefined} />
    <div className={`rsheet gd-p${mo ? " open" : ""}`} role="dialog" aria-label={typeof tieuDe === "string" ? tieuDe : undefined}
      style={{ ...(z ? { zIndex: z } : {}), ...(rong && rong > 560 ? { width: `min(${rong}px, calc(100vw - 24px))` } : {}) }}>
      <div className="hd" style={{ position: "relative" }}><b>{tieuDe}</b><button className="xb" onClick={onClose} aria-label={tr("Đóng")}>×</button></div>
      <div className="bd">{children}</div>
      {ft !== undefined ? (ft ? <div className="ft">{ft}</div> : null) : <div className="ft">{chan}<button className="btn" onClick={onClose}>{huy}</button><span style={{ flex: 1 }} />
        {nutOk && <button className={`btn ${okCls}`} onClick={onOk}>{nutOk}</button>}</div>}
    </div>
  </>, gocGd());
}

/**
 * v0.195 (chu he thong 03/12 "cac cong cu tim kiem, filter dang hien o giua giao dien, day len header tren cung - cong cu tac dong / xac nhan o bottom,
 * cong cu tim kiem / loc o top banner"): O "tb-tren" tren thanh tren. Bang CHINH (bang dau tien dang ky) cua trang dua ten bang + so dong + ☆ Bo loc + Cot + Excel len do.
 * Chi may tinh (>= 980px); dien thoai giu tren bang.
 */
const tbChu: string[] = [];
const tbNghe = new Set<() => void>();
export function useMayTinh() {
  const mq = typeof window !== "undefined" ? window.matchMedia("(min-width:980px)") : null;
  const [ok, setOk] = useState(!!mq?.matches);
  useEffect(() => { if (!mq) return; const h = () => setOk(mq.matches); mq.addEventListener("change", h); return () => mq.removeEventListener("change", h); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return ok;
}
export function useChiemTb(id: string, bat: boolean): HTMLElement | null {
  const [, ve] = useState(0);
  useEffect(() => {
    if (!bat) return;
    const ping = () => ve((x) => x + 1);
    tbChu.push(id); tbNghe.add(ping); tbNghe.forEach((g) => g());
    return () => { const i = tbChu.indexOf(id); if (i >= 0) tbChu.splice(i, 1); tbNghe.delete(ping); tbNghe.forEach((g) => g()); };
  }, [id, bat]);
  return bat && tbChu[0] === id ? document.getElementById("tb-tren") : null;
}

