import { useCallback, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { useThongBaoChuaXem } from "../lib/thongBaoDaXem";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import demoCss from "../gd/demo.css?inline";
import boSungCss from "../gd/bo-sung.css?inline";
import xanhCss from "../gd/xanh-dvbh.css?inline";
import { KhungCtx, TamTruot, gocGd } from "../gd/ThanhTren";
import { I } from "../lib/icons";
import { api } from "../api/client";
import { tr } from "../i18n/tr";
import type { AppUser } from "../auth/AuthContext";
import { clearAllCache } from "../lib/closedDataCache";
import { doiKieuKhung } from "../lib/giaoDienKhung";
import { APP_VERSION } from "../version";
import { NAV_GROUPS, MODULE_TITLES } from "./navConfig";
import { NHOM_MOI, nhomCuaModule, type NhomMoi } from "./navMoi";
import { GlobalSearch, BangThongBao } from "./TopBar";
import { InstallAppButton } from "./InstallAppButton";
import { QuocGiaToggle } from "../components/QuocGiaToggle";
import { ChipQuocGiaDangXem } from "../components/CoQuocGia";
import { PhamViToggle } from "../components/PhamViToggle";
import { DiaGioiToggle } from "../components/DiaGioiToggle";
import { TonKhoSearch } from "../components/TonKhoSearch";
import { NgonNguSwitcher } from "../components/NgonNguSwitcher";
import { Greeting } from "../components/Greeting";
import i18n from "../i18n";

/**
 * KHUNG APPLE 3 CỘT — giai đoạn 1 chuyển giao diện DVBH (04/12/2026, Giám đốc duyệt demo docs/demo/dvbh-apple/dvbh-khung-apple.html).
 * Markup + CSS = kit skill khung-giao-dien-3t (gd/demo.css, gd/bo-sung.css) + màu xanh DVBH (gd/xanh-dvbh.css). CSS chỉ NẠP khi khung
 * mới đang bật (thẻ <style> riêng) để bản cũ (cờ "cu", lib/giaoDienKhung.ts) không bị ảnh hưởng.
 * Giai đoạn 1 CHỈ thay vỏ: nội dung 21 module, popup chi tiết ca và mọi công cụ chung (tìm ca, tồn kho, phạm vi, quốc gia, địa giới,
 * ngôn ngữ, thông báo, cài app, lời chào) giữ NGUYÊN component cũ — chỉ dời chỗ (bảng kiểm CHUNG-01…22).
 */

interface DatMuaLkBreakdown { total: number }
interface NotificationCounts {
  canGiaiTrinh: number; choQc: number; caThieuLinhKien: number; khaoSat: number; caLap: number; danhGiaNapGas: number; tranhChap: number;
  datMuaLk: DatMuaLkBreakdown;
}
/** số đếm trên menu — CÙNG nguồn + khoá cache với Sidebar/TopBar cũ (/notifications/count, 5 phút) */
const DEM_THEO_MODULE: Record<string, (c: NotificationCounts) => number> = {
  backlog: (c) => c.canGiaiTrinh,
  "missing-parts": (c) => c.caThieuLinhKien,
  survey: (c) => c.khaoSat,
  "ca-lap": (c) => c.caLap,
  "nap-gas": (c) => c.danhGiaNapGas,
  "tranh-chap": (c) => c.tranhChap,
  "dat-mua-lk": (c) => c.datMuaLk?.total ?? 0,
};
const so = (v: number) => (v > 999 ? "999+" : String(v));
const chuDau = (n: string) => n.trim().split(/\s+/).filter(Boolean).slice(-2).map((x) => x[0]).join("").toUpperCase() || "?";

const MOBILE_MQ = "(max-width: 979px)";
function useLaDienThoai() {
  const [m, setM] = useState(() => window.matchMedia(MOBILE_MQ).matches);
  useEffect(() => {
    const mq = window.matchMedia(MOBILE_MQ);
    const h = () => setM(mq.matches);
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, []);
  return m;
}

/** nạp CSS khung mới 1 lần (gỡ khi rời khung — chỉ xảy ra khi đổi cờ, trang tự tải lại) */
function useCssKhung() {
  useLayoutEffect(() => {
    const el = document.createElement("style");
    el.id = "css-khung-moi";
    el.textContent = `${demoCss}\n${boSungCss}\n${xanhCss}`;
    document.head.appendChild(el);
    document.documentElement.dataset.khung = "moi";
    return () => {
      el.remove();
      delete document.documentElement.dataset.khung;
    };
  }, []);
}

export function KhungMoi({
  user, vaiTro, allowedModules, active, setActive, onSearch, setHeaderExtraEl, children,
}: {
  user: AppUser;
  vaiTro: string;
  allowedModules: string[];
  active: string;
  setActive: (key: string) => void;
  onSearch: (id: string | null, thongBao?: string) => void;
  setHeaderExtraEl: (el: HTMLDivElement | null) => void;
  children: ReactNode;
}) {
  useCssKhung();
  const { t } = useTranslation();
  const laDt = useLaDienThoai();
  const [tam, setTam] = useState<null | "luoi" | "thongbao" | "taikhoan" | "boloc">(null);
  const [timMo, setTimMo] = useState(false);
  const [c2An, setC2An] = useState(() => localStorage.getItem("c2-an") === "1");
  useEffect(() => { setTam(null); setTimMo(false); }, [active]);

  const { data: counts } = useQuery({
    queryKey: ["notifications-count"],
    queryFn: () => api.get<NotificationCounts>("/notifications/count"),
    refetchInterval: 5 * 60_000,
  });
  const demModule = (k: string) => (counts && DEM_THEO_MODULE[k] ? DEM_THEO_MODULE[k](counts) : null);
  // Huy hieu Thong bao chi dem phan TANG THEM tu lan mo bang truoc (lib/thongBaoDaXem.ts, 2026-12-05) - het "999+" thuong truc.
  const { soMoi: soThongBao, danhDauDaXem } = useThongBaoChuaXem(user.email, counts ? counts.canGiaiTrinh + counts.choQc : undefined);

  // nhóm gốc chỉ giữ module được phép
  const dsNhom = useMemo(
    () => NHOM_MOI.map((n) => ({ ...n, muc: n.muc.filter((m) => allowedModules.includes(m.key)) })).filter((n) => n.muc.length > 0),
    [allowedModules],
  );
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const coTrongMoi = new Set(NHOM_MOI.flatMap((n) => n.muc.map((m) => m.key)));
    const thieu = NAV_GROUPS.flatMap((g) => g.items.map((i) => i.key)).filter((k) => !coTrongMoi.has(k));
    if (thieu.length) console.warn("[KhungMoi] module chưa có trong navMoi.ts:", thieu);
  }, []);
  const nhomDang = (nhomCuaModule(active) && dsNhom.find((n) => n.id === nhomCuaModule(active)!.id)) || dsNhom[0];
  const demNhom = (n: NhomMoi) => n.muc.reduce((s, m) => s + (demModule(m.key) ?? 0), 0);
  const tenModule = (k: string) => i18n.t(`nav.${k}`, { defaultValue: MODULE_TITLES[k] ?? k });
  const tieuDe = tenModule(active);
  const tenNguoi = user.ten || user.email;

  const moNhom = (n: NhomMoi) => {
    setTam(null);
    if (!n.muc.some((m) => m.key === active)) setActive(n.muc[0].key);
  };
  const doiC2 = () => setC2An((v) => { localStorage.setItem("c2-an", v ? "0" : "1"); return !v; });

  async function dangXuat() {
    await api.post("/auth/logout");
    await clearAllCache();
    window.location.href = "/";
  }

  // GĐ3: thanh việc đáy (components/ThanhViec) tự đăng ký -> bỏ class nodock để vùng cuộn chừa chỗ dưới đáy
  const [soDock, setSoDock] = useState(0);
  const datDock = useCallback((d: number) => setSoDock((x) => x + d), []);
  // v1.752: "Bo loc cua man nay" - man ve chip loc rieng vao hostBoLoc (components/BoLocMan.tsx), tam ≡ BO LOC gan host vao than tam.
  const [hostBoLoc] = useState(() => {
    const el = document.createElement("div");
    el.className = "noi-dung-cu boloc-man";
    return el;
  });
  const [boLocMan, setBoLocMan] = useState<{ co: boolean; so: number }>({ co: false, so: 0 });
  const datBoLocMan = useCallback((v: { co: boolean; so: number }) => setBoLocMan((cu) => (cu.co === v.co && cu.so === v.so ? cu : v)), []);
  const ctx = useMemo(() => ({ datTren: () => {}, q: "", datQ: () => {}, datDock, toast: () => {}, hostBoLoc, datBoLocMan }), [datDock, hostBoLoc, datBoLocMan]);
  const mucGoc = (n: (typeof dsNhom)[number]) => {
    const Icon = I[n.icon];
    const v = demNhom(n);
    return (
      <a key={n.id} role="button" className={n.id === nhomDang?.id ? "on" : ""} title={n.label} onClick={() => moNhom(n)}>
        <Icon />{n.label}{v > 0 && <span className="bd">{so(v)}</span>}
      </a>
    );
  };

  return (
    <KhungCtx.Provider value={ctx}>
      <div className="gd" id="gd-goc">
        <div className={`app${c2An && !laDt ? " c2off" : ""}`}>
          {/* ---------- điện thoại: thanh ứng dụng xanh ---------- */}
          <div className="mbar">
            <img className="logo" src="/icon-192.png" alt="DVBH 3T" style={{ cursor: "pointer" }} onClick={() => allowedModules.includes("dashboard") && setActive("dashboard")} />
            <b>{nhomDang?.label ?? "DVBH"}</b>
            <button className="ib" aria-label={tr("Chuyển mục")} onClick={() => setTam("luoi")}>
              <svg viewBox="0 0 24 24"><rect x="4" y="4" width="6" height="6" rx="1.5" /><rect x="14" y="4" width="6" height="6" rx="1.5" /><rect x="4" y="14" width="6" height="6" rx="1.5" /><rect x="14" y="14" width="6" height="6" rx="1.5" /></svg>
              {soThongBao > 0 && <span className="bd">+{soThongBao > 99 ? "99" : soThongBao}</span>}
            </button>
            <span className="av" role="button" onClick={() => setTam("taikhoan")}>{chuDau(tenNguoi)}</span>
          </div>

          {/* ---------- cột 1: thanh icon xanh ---------- */}
          <nav className="nav" aria-label={tr("Menu chính")}>
            <img className="logo" src="/icon-192.png" alt="DVBH 3T" title={tr("ÔNG THỢ 3T - DVBH")} style={{ cursor: "pointer" }}
              onClick={() => allowedModules.includes("dashboard") && setActive("dashboard")} />
            {dsNhom.filter((n) => !n.day).map(mucGoc)}
            <div className="sp" />
            <a role="button" title={t("topbar.notifications")} onClick={() => { danhDauDaXem(); setTam("thongbao"); }}>
              <I.bell />{tr("Thông báo")}{soThongBao > 0 && <span className="bd">+{so(soThongBao)}</span>}
            </a>
            {dsNhom.filter((n) => n.day).map(mucGoc)}
            <a role="button" title={tenNguoi} onClick={() => setTam("taikhoan")}>
              <span className="av">{chuDau(tenNguoi)}</span>{tenNguoi.trim().split(/\s+/).slice(-1)[0]}
            </a>
          </nav>

          {/* ---------- cột 2: module của nhóm ---------- */}
          <aside className="side gd-p" aria-label={nhomDang?.label}>
            <div className="shd"><b>{nhomDang?.label}</b><button className="icb c2t" onClick={doiC2} title={tr("Thu gọn cột (rộng chỗ cho bảng)")}>«</button></div>
            {nhomDang?.muc.map((m, i) => {
              const v = demModule(m.key);
              const nhomMoi = m.nhom && m.nhom !== nhomDang.muc[i - 1]?.nhom;
              const Icon = I[m.key === active ? "chevronRight" : "list"];
              return [
                nhomMoi ? <div key={`h${i}`} className="grp">{m.nhom}</div> : null,
                <button key={m.key} className={`it${m.key === active ? " on" : ""}`} onClick={() => setActive(m.key)}>
                  <Icon /><span className="l">{tenModule(m.key)}</span>{v != null && <span className={`n${v > 0 && m.key === "backlog" ? " cam" : ""}`}>{v}</span>}
                </button>,
              ];
            })}
            {/* Đợt E (v1.727): ô cho màn đưa mục con vào cột 2 (vd Settings: 21 mục cấu hình) — components/MucCon.tsx */}
            <div id="side-con" />
          </aside>

          {/* ---------- cột 3 ---------- */}
          <main className={`main${soDock > 0 ? "" : " nodock"}`}>
            <header className={`top gd-p${timMo ? " searching" : ""}`}>
              {c2An && !laDt && <button className="icb c2t" onClick={doiC2} title={tr("Mở cột menu")}>»</button>}
              {/* v1.785: chip quoc gia dang xem - luon hien (nut chon quoc gia o "cong-cu-cu" an duoi 1600px / dien thoai). Bam -> bo loc chung. */}
              <ChipQuocGiaDangXem className="chip-qg" onClick={() => setTam("boloc")} />
              <div className="ttl" title={tieuDe}>{tieuDe}</div>
              {/* GĐ3: tab chính của màn (Tabs lenTren) vẽ vào đây */}
              <div className="tabs-tren" id="tabs-tren" />
              {/* chỗ module cũ "portal" bộ lọc / nút riêng cạnh tiêu đề (headerExtra) — giữ nguyên cơ chế cũ */}
              <div className="sp" />
              <div className="cong-cu-cu">
                <span className="chi-may"><QuocGiaToggle className="flex" /></span>
                <span className="chi-may"><PhamViToggle className="flex" /></span>
                <span className="chi-may"><DiaGioiToggle className="flex" /></span>
                <GlobalSearch onFound={(id, tb) => { onSearch(id, tb); setTimMo(false); }} className="tim-ca w-44 xl:w-52" />
                <TonKhoSearch className="tim-lk w-40 xl:w-48" />
              </div>
              <button className="sbtn" aria-label={t("topbar.searchLabel")} onClick={() => setTimMo((v) => !v)}>
                <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
              </button>
              <button className={`fbtn${boLocMan.so > 0 ? " co-loc" : ""}`} aria-label={tr("Bộ lọc")} onClick={() => setTam("boloc")}>≡<span>{tr("BỘ LỌC")}</span>{boLocMan.so > 0 && <span className="fbtn-so">{boLocMan.so}</span>}</button>
            </header>
            {/* GĐ2 (v1.707): công cụ BẢNG CHÍNH của màn (tên bảng + "x / y dòng" + Cột ▾) — PaginatedTable tự đưa lên đây (useChiemTb, máy tính).
                Luôn là dải mỏng thứ 2 dưới thanh trên vì hàng 1 của DVBH đã có 2 ô tìm + bộ lọc riêng của module. Rỗng thì ẩn. */}
            {/* GĐ3 (v1.708): dải 2 = bộ lọc riêng của module (headerExtra, trước ở hàng 1) + công cụ bảng chính — hàng 1 chừa chỗ cho tab chữ */}
            <div className="dai2 gd-p">
              <div className="tb-module" ref={setHeaderExtraEl} />
              <div className="tb-tren hang2" id="tb-tren" />
            </div>
            <div className="scroll">
              <div className="noi-dung-cu">{children}</div>
            </div>
          </main>
        </div>

        {/* ---------- tấm: chuyển mục (điện thoại), thông báo, tài khoản, bộ lọc chung ---------- */}
        {tam === "luoi" && createPortal(<>
          <div className="scrim open" onClick={() => setTam(null)} />
          <div className="sheet gd-p open" role="dialog" aria-label={tr("Chuyển mục")}><div className="grab" /><h5>{tr("Chuyển mục")}</h5>
            <div className="mgrid">
              {dsNhom.map((n) => { const Icon = I[n.icon]; const v = demNhom(n); return (
                <a key={n.id} role="button" className={n.id === nhomDang?.id ? "on" : ""} onClick={() => moNhom(n)}>
                  <span className="ic"><Icon /></span>{n.label}{v > 0 && <span className="bd">{so(v)}</span>}
                </a>); })}
            </div>
          </div>
        </>, gocGd())}
        {tam === "thongbao" && (
          <TamTruot tieuDe={t("topbar.notifications")} onClose={() => setTam(null)}>
            <div className="noi-dung-cu" style={{ margin: "0 -4px" }}>
              <BangThongBao choQc={counts?.choQc ?? 0} goTo={(m) => { setTam(null); setActive(m); }} />
            </div>
          </TamTruot>
        )}
        {tam === "boloc" && (
          <TamTruot tieuDe={tr("Bộ lọc chung")} onClose={() => setTam(null)}>
            {boLocMan.co && <div className="sec" style={{ marginTop: 0 }}>{tr("Bộ lọc của màn này")}</div>}
            <div ref={(el) => { if (el && hostBoLoc.parentElement !== el) el.appendChild(hostBoLoc); }} />
            {boLocMan.co && <div className="sec">{tr("Phạm vi chung")}</div>}
            <div className="muted" style={{ fontSize: 12.5, marginBottom: 12 }}>
              {tr("Áp cho mọi màn. Lọc theo từng cột nằm trên tiêu đề bảng của từng màn.")}
            </div>
            <div className="noi-dung-cu" style={{ display: "flex", flexDirection: "column", gap: 12, alignItems: "flex-start" }}>
              <QuocGiaToggle className="flex" />
              <PhamViToggle className="flex" />
              <DiaGioiToggle className="flex" />
            </div>
          </TamTruot>
        )}
        {tam === "taikhoan" && (
          <TamTruot tieuDe={tr("Tài khoản")} onClose={() => setTam(null)} nutOk={t("topbar.logout")} okCls="warn" onOk={dangXuat}>
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <span className="av" style={{ width: 46, height: 46, fontSize: 16 }}>{chuDau(tenNguoi)}</span>
              <div><b style={{ fontSize: 16 }}>{tenNguoi}</b><div className="muted">{vaiTro}</div><div className="muted" style={{ fontSize: 12.5 }}>{user.email}</div></div>
            </div>
            <div className="noi-dung-cu" style={{ marginTop: 10 }}><Greeting /></div>
            <div className="sec">{tr("Giao diện")}</div>
            <span className="seg">
              <button className="on">{tr("Giao diện mới")}</button>
              <button onClick={() => doiKieuKhung("cu")}>{tr("Giao diện cũ")}</button>
            </span>
            <div className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>
              {tr("Lưu theo máy này. Bản cũ giữ tới khi mọi màn chuyển xong; gam màu / phông cá nhân chỉ áp cho bản cũ.")}
            </div>
            <div className="sec">{t("lang.label")}</div>
            <div className="noi-dung-cu"><NgonNguSwitcher /></div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14, alignItems: "center" }}>
              {allowedModules.includes("giao-dien") && (
                <button className="btn sm" onClick={() => { setTam(null); setActive("giao-dien"); }}><I.user width={14} height={14} /> {tenModule("giao-dien")}</button>
              )}
              <span className="noi-dung-cu nut-cai-app"><InstallAppButton onNavigateAway={() => setTam(null)} /></span>
            </div>
            <div className="muted" style={{ marginTop: 14, fontSize: 12.5 }}>{t("sidebar.version", { version: APP_VERSION })}</div>
          </TamTruot>
        )}
      </div>
    </KhungCtx.Provider>
  );
}
