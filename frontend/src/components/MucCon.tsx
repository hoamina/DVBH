import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { KHUNG_MOI } from "../lib/giaoDienKhung";
import { useMayTinh } from "../gd/ThanhTren";
import { Tabs, type TabItem } from "./ui/Tabs";

/**
 * Đợt E chuẩn hoá giao diện (v1.727): màn có NHIỀU mục con (Settings 21 mục) — khung mới, máy tính, cột 2 đang mở -> đưa danh sách mục vào
 * CỘT 2 (dưới các module của nhóm, nhãn nhóm viết hoa nhỏ, mục chọn kiểu `.it.on` như menu) thay hàng tab viên thuốc 3 dòng chiếm đầu trang
 * (skill giao-dien-apple: cột 2 = danh sách nhóm). Cột 2 đang thu gọn / điện thoại / bản cũ -> vẽ Tabs như cũ.
 */
function useOSideCon(bat: boolean): HTMLElement | null {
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

export function MucConHoacTab({ tabs, active, onChange, tieuDe }: { tabs: TabItem[]; active: string; onChange: (k: string) => void; tieuDe: string }) {
  const mayTinh = useMayTinh();
  const o = useOSideCon(KHUNG_MOI && mayTinh);
  if (!o) return <Tabs tabs={tabs} active={active} onChange={onChange} />;
  return createPortal(
    <>
      <div className="grp">{tieuDe}</div>
      {tabs.map((t) => (
        <button key={t.key} type="button" className={`it${t.key === active ? " on" : ""}`} onClick={() => onChange(t.key)}>
          <span className="l">{t.label}</span>
          {!!t.count && <span className="n">{t.count}</span>}
        </button>
      ))}
    </>,
    o,
  );
}
