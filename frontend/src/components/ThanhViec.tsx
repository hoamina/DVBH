// Chep tu skill khung-giao-dien-3t (kit/components/ThanhViec.tsx) 04/12/2026; chuoi giao dien boc tr().
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { TamTruot, gocGd, useDangKyDock } from "../gd/ThanhTren";
import { tr } from "../i18n/tr";
import { iconNut } from "../lib/iconNut";

/**
 * THANH VIEC GHIM DAY - v0.177 DUNG markup .dock cua demo (updDock): trai = buoc (.stepp den) + vai tro (.role cam) + mo ta 1 dong (.msg);
 * 1 nut chinh vang (.btn.pri.sm); phai = toi da 3 thao tac phu (.dact) + "⋯" (tam truot phai: moi thao tac phu);
 * dien thoai: chi nut chinh + nut ⋯ tron (.more) -> tam day danh sach thao tac (.sheet .alist) + "Huỷ".
 * position fixed (CSS demo), left = var(--dl) cua .app. Trang co thanh viec: .main bo class nodock (khung tu chua day 110px).
 */
export interface ViecPhu { label: ReactNode; onClick: () => void; nguyHiem?: boolean; title?: string }
/**
 * Đợt E (v1.727): VIỆC THÊM do component con đăng ký vào thanh việc của màn (nút tác động nằm sâu trong 1 tab / thẻ con không với tới
 * ThanhViec của màn — vd "Đặt lõi hàng loạt", "Thêm HĐ thủ công", "Đồng bộ tồn kho"). Thanh việc ghim đáy (không `trong`) gộp các việc
 * này vào cuối phần thao tác phụ. onClick giữ qua ref (không cũ). Chỉ dùng ở khung mới; bản cũ component con tự vẽ nút như trước.
 */
const viecThem = new Map<string, { v: ViecPhu; t: number }>();
const ngheViecThem = new Set<() => void>();
let demViecThem = 0;
export function useViecThem(id: string, viec: ViecPhu | null) {
  const ref = useRef(viec);
  ref.current = viec;
  const coViec = !!viec;
  const nhan = typeof viec?.label === "string" ? viec.label : id;
  useEffect(() => {
    if (!coViec) return;
    viecThem.set(id, { v: { label: nhan, title: ref.current?.title, nguyHiem: ref.current?.nguyHiem, onClick: () => ref.current?.onClick() }, t: ++demViecThem });
    ngheViecThem.forEach((f) => f());
    return () => {
      viecThem.delete(id);
      ngheViecThem.forEach((f) => f());
    };
  }, [id, coViec, nhan]);
}
function useDsViecThem(bat: boolean): ViecPhu[] {
  const [, ve] = useState(0);
  useEffect(() => {
    if (!bat) return;
    const f = () => ve((x) => x + 1);
    ngheViecThem.add(f);
    return () => {
      ngheViecThem.delete(f);
    };
  }, [bat]);
  return bat ? [...viecThem.values()].sort((a, b) => a.t - b.t).map((x) => x.v) : [];
}

export function ThanhViec({ buoc, vaiTro, moTa, chinh, phu: phuGoc = [], hienPhu = 3, buocXanh, trong, z }: {
  buoc: ReactNode; vaiTro?: ReactNode; moTa?: ReactNode;
  chinh?: { label: ReactNode; onClick: () => void; title?: string; tat?: boolean } | null;
  phu?: ViecPhu[];
  /** so thao tac phu hien thang tren may tinh (con lai vao ⋯) - demo 3 */
  hienPhu?: number;
  /** buoc dang chon nhieu dong (demo stepCls 'blue': nen muc chu vang) */
  buocXanh?: boolean;
  /** DVBH GĐ3: thanh nằm TRONG khung chứa (vd đáy popup Chi tiết ca) thay vì cố định đáy màn hình */
  trong?: boolean;
  /** DVBH GĐ3: lớp (z-index) cho tấm ⋯ khi thanh nằm trong popup lớp cao */
  z?: number;
}) {
  useDangKyDock();
  const them = useDsViecThem(!trong);
  const phu = them.length ? [...phuGoc, ...them] : phuGoc;
  const [mo, setMo] = useState<null | "may" | "dt">(null);
  const chay = (x: ViecPhu) => { setMo(null); x.onClick(); };
  // Đợt A (v1.718): thanh cố định đáy màn hình -> gắn thẳng vào khung .app (portal), KHÔNG nằm trong khối nội dung module có hiệu ứng
  // (transform của .anim-in làm position:fixed bám theo khối đó, thanh nháy sai chỗ khi mở màn). Thanh "trong" (đáy popup) giữ tại chỗ.
  const [goc, setGoc] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!trong) setGoc(document.querySelector<HTMLElement>("#gd-goc > .app"));
  }, [trong]);
  if (!trong && !goc) return null;
  const thanh = (
    <div className={`dock gd-p${trong ? " dock-trong" : ""}`} role="region" aria-label={tr("Việc cần làm")}>
      <div className="dinfo">
        <div className="drow"><span className={`stepp${buocXanh ? " blue" : ""}`}>{buoc}</span>{vaiTro && <span className="role">{vaiTro}</span>}</div>
        {moTa && <span className="msg">{moTa}</span>}
      </div>
      {chinh && <button className="btn pri sm" disabled={chinh.tat} onClick={chinh.onClick} title={chinh.title}>{iconNut(chinh.label)}</button>}
      <div className="sp" />
      <div className="dact">
        {phu.slice(0, hienPhu).map((x, i) => <button key={i} className={`btn sm${x.nguyHiem ? " warn-o" : ""}`} title={x.title} onClick={x.onClick}>{iconNut(x.label)}</button>)}
        {phu.length > hienPhu && <button className="btn sm" onClick={() => setMo("may")}>⋯</button>}
      </div>
      {phu.length > 0 && <button className="more" aria-label={tr("Thao tác khác")} onClick={() => setMo("dt")}>⋯</button>}
      {mo === "may" && (
        <TamTruot tieuDe={<>{buoc} — {tr("thao tác khác")}</>} onClose={() => setMo(null)} z={z}>
          <div className="alist">{phu.map((x, i) => <button key={i} className={`btn${x.nguyHiem ? " warn-o" : ""}`} onClick={() => chay(x)}>{iconNut(x.label)}</button>)}</div>
        </TamTruot>
      )}
      {mo === "dt" && createPortal(<>
        <div className="scrim open" onClick={() => setMo(null)} style={z ? { zIndex: z - 1 } : undefined} />
        <div className="sheet gd-p open" style={z ? { zIndex: z } : undefined} role="dialog" aria-label={tr("Thao tác khác")}><div className="grab" /><h5>{buoc} — {tr("thao tác khác")}</h5>
          <div className="alist">
            {phu.map((x, i) => <button key={i} className={`btn${x.nguyHiem ? " warn-o" : ""}`} onClick={() => chay(x)}>{iconNut(x.label)}</button>)}
            <button className="btn" style={{ fontWeight: 600, marginTop: 4 }} onClick={() => setMo(null)}>{tr("Huỷ")}</button>
          </div>
        </div>
      </>, gocGd())}
    </div>
  );
  return trong || !goc ? thanh : createPortal(thanh, goc);
}
