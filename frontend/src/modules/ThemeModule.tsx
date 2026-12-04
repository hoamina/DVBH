import { Card } from "../components/ui/Card";
import { PersonalInfoPanel } from "../components/PersonalInfoPanel";
import { ThemeSettingsPanel } from "../components/ThemeSettingsPanel";
import { PetSettingsPanel } from "../components/PetSettingsPanel";
import { tr } from "../i18n/tr";

import { docKieuKhung, doiKieuKhung } from "../lib/giaoDienKhung";

export function ThemeModule() {
  const khungMoi = docKieuKhung() === "moi";
  return (
    <div className="anim-in space-y-4">
      <Card className="p-4 max-w-2xl">
        <div className="font-display font-bold text-sm mb-1">{tr("Thông tin cá nhân")}</div>
        <div className="text-sm text-[var(--ink-600)] mb-4">{tr("Tên gọi và giới tính chỉ dùng để cá nhân hóa lời chào ở đầu trang — không ảnh hưởng tên hiển thị ở nơi khác.")}</div>
        <PersonalInfoPanel />
      </Card>
      <Card className="p-4 max-w-2xl">
        <div className="font-display font-bold text-sm mb-1">{tr("Giao diện")}</div>
        <div className="text-sm text-[var(--ink-600)] mb-4">{tr("Chọn gam màu và phông chữ — chỉ lưu trên máy/trình duyệt này (không đồng bộ sang máy khác, không ảnh hưởng người dùng khác).")}</div>
        {/* 04/12/2026: gam mau / phong ca nhan chi ap cho giao dien cu (lib/giaoDienKhung.ts) */}
        <div className="mb-4 rounded-xl bg-[var(--ocean-100)] text-[var(--ocean-700)] text-sm px-3 py-2 flex items-center gap-3 flex-wrap">
          <span className="flex-1 min-w-[200px]">
            {khungMoi
              ? tr("Bạn đang dùng giao diện mới (chuẩn Apple) — gam màu và phông chữ dưới đây chỉ áp dụng khi chuyển về giao diện cũ.")
              : tr("Bạn đang dùng giao diện cũ — gam màu và phông chữ dưới đây đang áp dụng.")}
          </span>
          <button className="font-semibold underline" onClick={() => doiKieuKhung(khungMoi ? "cu" : "moi")}>
            {khungMoi ? tr("Chuyển về giao diện cũ") : tr("✨ Dùng giao diện mới")}
          </button>
        </div>
        <ThemeSettingsPanel />
      </Card>
      <Card className="p-4 max-w-2xl">
        <div className="font-display font-bold text-sm mb-1">{tr("Thú cưng 3T Pet")}</div>
        <div className="text-sm text-[var(--ink-600)] mb-4">{tr("Tắt thì game không tải và không chạy trên máy bạn. Lưu theo tài khoản.")}</div>
        <PetSettingsPanel />
      </Card>
    </div>
  );
}
