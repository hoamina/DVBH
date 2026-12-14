import { tr } from "../i18n/tr";
import type { I } from "../lib/icons";

/**
 * MENU KHUNG APPLE (giai đoạn 1, 04/12/2026 — mẫu duyệt docs/demo/dvbh-apple/dvbh-khung-apple.html).
 * Cột 1 = nhóm gốc (icon), cột 2 = module của nhóm. CHỈ sắp xếp lại module sẵn có (khoá module giữ nguyên = khoá
 * navConfig.ts / moduleAccess.ts) — quyền xem module vẫn do allowedModules của App.tsx quyết định, nhóm không có module
 * nào được phép thì ẩn. Mọi khoá trong NAV_GROUPS (navConfig.ts) PHẢI có mặt đúng 1 lần ở đây (kiểm trong KhungMoi).
 */
export interface NhomMoi {
  id: string;
  label: string;
  icon: keyof typeof I;
  /** module của nhóm, theo thứ tự hiện ở cột 2; "nhom" = nhãn chia nhóm nhỏ (viết hoa) */
  muc: { key: string; nhom?: string }[];
  /** ghim đáy cột 1 (Hệ thống) */
  day?: boolean;
}

export const NHOM_MOI: NhomMoi[] = [
  {
    id: "tong-quan", label: tr("Tổng quan"), icon: "home",
    muc: [{ key: "dashboard" }, { key: "revenue", nhom: tr("Báo cáo") }, { key: "luy-ke", nhom: tr("Báo cáo") }, { key: "bao-cao-vi-pham", nhom: tr("Báo cáo") }, { key: "bao-cao-thang", nhom: tr("Báo cáo") }, { key: "bao-cao-nganh", nhom: tr("Báo cáo") }, { key: "bao-cao-hai-long", nhom: tr("Báo cáo") }],
  },
  { id: "ton", label: tr("Quản lý tồn"), icon: "clock", muc: [{ key: "backlog" }] },
  { id: "tranh-chap", label: tr("Tranh chấp"), icon: "shield", muc: [{ key: "tranh-chap" }] },
  { id: "khao-sat", label: tr("Khảo sát"), icon: "users", muc: [{ key: "survey" }] },
  {
    id: "linh-kien", label: tr("Linh kiện"), icon: "tag",
    muc: [{ key: "missing-parts" }, { key: "linh-kien-thieu" }, { key: "ton-ktv" }, { key: "cau-hinh-kho" }, { key: "dat-mua-lk" }, { key: "tra-hang" }, { key: "danh-muc-lk" }],
  },
  {
    id: "van-hanh", label: tr("Vận hành"), icon: "grid",
    muc: [{ key: "nap-gas" }, { key: "ca-lap" }, { key: "ql-nskx" }, { key: "danh-sach-tong" }, { key: "sua-doanh-thu" }],
  },
  {
    id: "he-thong", label: tr("Hệ thống"), icon: "gear", day: true,
    muc: [{ key: "import", nhom: tr("Chỉ Admin") }, { key: "settings", nhom: tr("Chỉ Admin") }, { key: "users", nhom: tr("Chỉ Admin") }, { key: "giao-dien", nhom: tr("Cá nhân") }],
  },
];

export const nhomCuaModule = (key: string) => NHOM_MOI.find((n) => n.muc.some((m) => m.key === key));
