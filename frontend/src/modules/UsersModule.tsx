import { KHUNG_MOI } from "../lib/giaoDienKhung";
import { LocTren } from "../components/LocTren";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Tabs } from "../components/ui/Tabs";
import { Btn } from "../components/ui/Btn";
import { Badge } from "../components/ui/Badge";
import { Modal } from "../components/ui/Modal";
import { Select } from "../components/ui/Select";
import { PaginatedTable, type Column } from "../components/ui/PaginatedTable";
import { api, buildQuery } from "../api/client";
import { useToast } from "../components/ui/Toast";
import { fmtDateTime, type UserRow } from "../types";
import { ROLES } from "../constants";
import { exportRowsToExcel } from "../lib/exportExcel";
import { ROLE_MODULES, MODULE_TITLES } from "../layout/navConfig";
import { shortKhuVuc } from "../lib/khuVucShortLabel";
import { useAuth, type VaiTro } from "../auth/AuthContext";
import { tr } from "../i18n/tr";
import { PhamViQuocGiaEditor } from "../components/PhamViQuocGiaEditor";

const PAGE_SIZE = 20;

const MH_FLAGS = ["la_ktv_dvbh", "la_ve_tinh", "la_kho", "la_ke_toan", "la_tac_nghiep", "la_tp_dvbh"] as const;
const BC_MODULE_KEYS = ["dashboard", "revenue", "luy-ke", "backlog", "missing-parts", "tranh-chap", "nap-gas", "survey", "bao-cao-vi-pham", "bao-cao-thang", "ca-lap", "danh-sach-tong", "ql-nskx", "import", "settings", "users", "giao-dien"];
const MH_MODULE_KEYS = ["dat-mua-lk", "tra-hang"];

function computeEffectiveMods(u: UserRow): string[] {
  if (u.vai_tro === "Admin") return ROLE_MODULES["Admin"];
  let base: string[] = u.modules ?? (u.vai_tro ? (ROLE_MODULES[u.vai_tro as VaiTro] ?? []) : []);
  if (MH_FLAGS.some((f) => !!(u as unknown as Record<string, unknown>)[f])) {
    base = [...new Set([...base, ...MH_MODULE_KEYS])];
  }
  if (u.xem_danh_muc_lk || u.quan_ly_danh_muc_lk) {
    base = [...new Set([...base, "danh-muc-lk"])];
  }
  return base;
}

function getUserSystems(u: UserRow): ("BC" | "MH")[] {
  const mods = computeEffectiveMods(u);
  const result: ("BC" | "MH")[] = [];
  if (MH_FLAGS.some((f) => !!(u as unknown as Record<string, unknown>)[f]) || MH_MODULE_KEYS.some((m) => mods.includes(m))) {
    result.push("MH");
  }
  if (BC_MODULE_KEYS.some((m) => mods.includes(m))) result.push("BC");
  return result;
}

// CHOT 2026-08-01: danh sach module co the tuy chinh RIENG theo tung tai khoan (users.modules,
// migration 0042) - chi gom nhom "Tong quan"/"Van hanh" cua NAV_GROUPS (navConfig.ts). "He thong"
// (import/settings/users) LUON gan cung vai_tro=Admin, khong dua vao day; "giao-dien" (Ca nhan)
// luon co san cho moi tai khoan, cung khong can tick.
const CUSTOMIZABLE_MODULE_KEYS = ["dashboard", "revenue", "luy-ke", "backlog", "missing-parts", "tranh-chap", "nap-gas", "survey", "bao-cao-vi-pham", "bao-cao-thang", "ca-lap", "danh-sach-tong", "ql-nskx"];

// Khop dung cot hien tren PaginatedTable "columns" ben duoi.
const USER_EXPORT_LABELS: Record<string, string> = {
  email: "Email",
  ten: "Tên",
  vai_tro: "Vai trò",
  khu_vuc_phu_trach: "Khu vực phụ trách",
  khu_vuc_duoc_xem: "Khu vực được nhìn thấy (chỉ xem)",
  trang_thai_duyet: "Trạng thái",
  la_ksnb_doi_tac: "KSNB Đối tác",
  modules: "Module tùy chỉnh",
  bi_khoa: "Khóa tài khoản",
  co_the_import_tranh_chap: "Được import tranh chấp",
};

interface LoginLogRow {
  id: number;
  email: string;
  thoi_gian: string;
  ip: string | null;
  user_agent: string | null;
}

export function UsersModule() {
  const auth = useAuth();
  const currentEmail = auth.status === "authenticated" ? auth.user.email : null;
  const [tab, setTab] = useState("cho-duyet");
  const [page, setPage] = useState(1);
  const [logEmailFilter, setLogEmailFilter] = useState("");
  const [searchText, setSearchText] = useState("");
  const [filterVaiTro, setFilterVaiTro] = useState("");
  const [filterModule, setFilterModule] = useState("");
  const addToast = useToast();
  const qc = useQueryClient();
  const [editUser, setEditUser] = useState<UserRow | null>(null);

  const { data } = useQuery({
    queryKey: ["users", tab, searchText, filterVaiTro],
    queryFn: () => {
      const p = new URLSearchParams({ tab });
      if (searchText) p.set("search", searchText);
      if (filterVaiTro) p.set("vai_tro", filterVaiTro);
      return api.get<{ rows: UserRow[] }>(`/users?${p}`);
    },
    enabled: tab !== "login-log",
  });

  const { data: loginLog } = useQuery({
    queryKey: ["users-login-log", logEmailFilter, page],
    queryFn: () =>
      api.get<{ rows: LoginLogRow[]; page: number; pageSize: number; total: number }>(
        `/users/login-log${buildQuery({ email: logEmailFilter, page, pageSize: PAGE_SIZE })}`,
      ),
    enabled: tab === "login-log",
  });

  const visibleRows = useMemo(() => {
    const rows = data?.rows ?? [];
    if (!filterModule) return rows;
    return rows.filter((u) => computeEffectiveMods(u).includes(filterModule));
  }, [data?.rows, filterModule]);

  const decide = useMutation({
    mutationFn: ({ email, ok }: { email: string; ok: boolean }) => api.patch(`/users/${encodeURIComponent(email)}`, { trang_thai_duyet: ok ? "Da duyet" : "Tu choi" }),
    onSuccess: (_d, vars) => {
      addToast(vars.ok ? tr("Đã duyệt tài khoản") : tr("Đã từ chối tài khoản"));
      qc.invalidateQueries({ queryKey: ["users"] });
    },
  });

  const toggleLock = useMutation({
    mutationFn: ({ email, bi_khoa }: { email: string; bi_khoa: boolean }) => api.patch(`/users/${encodeURIComponent(email)}`, { bi_khoa }),
    onSuccess: (_d, vars) => {
      addToast(vars.bi_khoa ? tr("Đã khóa tài khoản") : tr("Đã mở khóa tài khoản"));
      qc.invalidateQueries({ queryKey: ["users"] });
    },
  });

  const saveEdit = useMutation({
    mutationFn: ({
      email,
      vai_tro,
      khu_vuc,
      khu_vuc_duoc_xem,
      la_ksnb_doi_tac,
      modules,
      co_the_import_tranh_chap,
      la_ktv_dvbh,
      la_ve_tinh,
      la_kho,
      la_ke_toan,
      la_tac_nghiep,
      la_tp_dvbh,
      quan_ly_danh_muc_lk,
      xem_danh_muc_lk,
      tram_cha,
      giam_sat_quan_ly,
    }: {
      email: string;
      vai_tro: string | null;
      khu_vuc: string[];
      khu_vuc_duoc_xem: string[];
      la_ksnb_doi_tac: boolean;
      modules: string[] | null;
      co_the_import_tranh_chap: boolean;
      la_ktv_dvbh: boolean;
      la_ve_tinh: boolean;
      la_kho: boolean;
      la_ke_toan: boolean;
      la_tac_nghiep: boolean;
      la_tp_dvbh: boolean;
      quan_ly_danh_muc_lk: boolean;
      xem_danh_muc_lk: boolean;
      tram_cha: string | null;
      giam_sat_quan_ly: string | null;
    }) =>
      api.patch(`/users/${encodeURIComponent(email)}`, {
        vai_tro,
        khu_vuc_phu_trach: khu_vuc,
        khu_vuc_duoc_xem,
        la_ksnb_doi_tac,
        modules,
        co_the_import_tranh_chap,
        la_ktv_dvbh,
        la_ve_tinh,
        la_kho,
        la_ke_toan,
        la_tac_nghiep,
        la_tp_dvbh,
        quan_ly_danh_muc_lk,
        xem_danh_muc_lk,
        tram_cha: tram_cha || null,
        giam_sat_quan_ly: giam_sat_quan_ly || null,
      }),
    onSuccess: () => {
      addToast(tr("Đã cập nhật phân quyền"));
      setEditUser(null);
      qc.invalidateQueries({ queryKey: ["users"] });
    },
  });

  const columns: Column<UserRow>[] = [
    {
      key: "user",
      header: tr("Người dùng"),
      render: (u) => (
        <>
          <div className="font-semibold">{u.ten ?? tr("(chưa cập nhật tên)")}</div>
          <div className="text-xs text-[var(--ink-400)] font-mono">{u.email}</div>
          {u.pham_vi_quoc_gia && (
            <div className="mt-0.5" title={tr("Quốc gia được xem")}>
              <Badge tone="ocean">{u.pham_vi_quoc_gia.join(", ")}</Badge>
            </div>
          )}
        </>
      ),
    },
    {
      key: "vai_tro",
      header: tr("Vai trò"),
      render: (u) => {
        const systems = getUserSystems(u);
        return (
          <div className="flex flex-wrap gap-1 items-center">
            {u.vai_tro ? <Badge tone="ocean">{u.vai_tro}</Badge> : <span className="text-xs text-[var(--ink-400)] italic">{tr("Chưa gán")}</span>}
            {!!u.la_ksnb_doi_tac && <Badge tone="amber">{tr("KSNB Đối tác")}</Badge>}
            {!!u.co_the_import_tranh_chap && <Badge tone="gray">{tr("Được import tranh chấp")}</Badge>}
            {u.modules !== null && <Badge tone="teal">{tr("Module tùy chỉnh (")}{u.modules.length})</Badge>}
            {systems.includes("BC") && <Badge tone="ocean">BC</Badge>}
            {systems.includes("MH") && <Badge tone="coral">MH</Badge>}
          </div>
        );
      },
    },
    {
      key: "khu_vuc_phu_trach",
      header: tr("Khu vực phụ trách"),
      render: (u) =>
        u.khu_vuc_phu_trach.length || u.khu_vuc_duoc_xem.length ? (
          <div className="flex flex-wrap gap-1 max-w-xs">
            {u.khu_vuc_phu_trach.map((kv) => (
              <span key={kv} title={kv}>
                <Badge tone="gray">{shortKhuVuc(kv)}</Badge>
              </span>
            ))}
            {u.khu_vuc_duoc_xem.map((kv) => (
              <span key={kv} title={tr("{0} (chỉ xem, không tính vào báo cáo)", kv)}>
                <Badge tone="amber">{shortKhuVuc(kv)} (xem)</Badge>
              </span>
            ))}
          </div>
        ) : (
          <span className="text-xs text-[var(--ink-400)]">—</span>
        ),
    },
    ...(tab === "mua-hang"
      ? ([
          {
            key: "he_thong_flags",
            header: tr("Vai trò hệ thống"),
            render: (u: UserRow) => (
              <div className="flex flex-wrap gap-1">
                {!!u.la_ktv_dvbh && <Badge tone="ocean">KTV DVBH</Badge>}
                {!!u.la_ve_tinh && <Badge tone="teal">{tr("Vệ tinh")}</Badge>}
                {!!u.la_kho && <Badge tone="amber">Kho</Badge>}
                {!!u.la_ke_toan && <Badge tone="coral">{tr("Kế toán")}</Badge>}
                {!!u.la_tac_nghiep && <Badge tone="ocean">{tr("Tác nghiệp")}</Badge>}
                {!!u.la_tp_dvbh && <Badge tone="amber">TP DVBH</Badge>}
                {!!u.quan_ly_danh_muc_lk && <Badge tone="gray">{tr("Danh mục LK (sửa)")}</Badge>}
                {u.tram_cha && <span className="text-xs text-[var(--ink-400)]">{tr("Trạm:")} {u.tram_cha}</span>}
              </div>
            ),
          },
        ] as Column<UserRow>[])
      : []),
    {
      key: "trang_thai_duyet",
      header: tr("Trạng thái"),
      render: (u) => (
        <div className="flex flex-wrap gap-1 items-center">
          <Badge tone={u.trang_thai_duyet === "Da duyet" ? "teal" : u.trang_thai_duyet === "Cho duyet" ? "amber" : "coral"}>{u.trang_thai_duyet}</Badge>
          {!!u.bi_khoa && <Badge tone="coral">{tr("Đã khóa")}</Badge>}
        </div>
      ),
    },
    {
      key: "action",
      header: "",
      className: "text-right",
      render: (u) =>
        u.trang_thai_duyet === "Cho duyet" ? (
          <div className="flex gap-1.5 justify-end">
            <Btn size="sm" variant="success" onClick={() => decide.mutate({ email: u.email, ok: true })}>
              {tr("Duyệt")}</Btn>
            <Btn size="sm" variant="danger" onClick={() => decide.mutate({ email: u.email, ok: false })}>
              {tr("Từ chối")}</Btn>
          </div>
        ) : (
          <div className="flex gap-1.5 justify-end">
            <Btn size="sm" variant="ghost" onClick={() => setEditUser(u)}>
              {tr("Phân quyền")}</Btn>
            <Btn
              size="sm"
              variant={u.bi_khoa ? "success" : "danger"}
              disabled={u.email === currentEmail}
              title={u.email === currentEmail ? tr("Không thể tự khóa tài khoản đang đăng nhập") : undefined}
              onClick={() => toggleLock.mutate({ email: u.email, bi_khoa: !u.bi_khoa })}
            >
              {u.bi_khoa ? tr("Mở khóa") : tr("Khóa")}
            </Btn>
          </div>
        ),
    },
  ];

  const loginLogColumns: Column<LoginLogRow>[] = [
    { key: "email", header: "Email", render: (r) => <span className="font-mono text-sm">{r.email}</span> },
    { key: "thoi_gian", header: tr("Thời gian đăng nhập"), render: (r) => fmtDateTime(r.thoi_gian) },
    { key: "ip", header: tr("Địa chỉ IP"), render: (r) => <span className="font-mono text-xs">{r.ip ?? "—"}</span> },
    { key: "user_agent", header: tr("Trình duyệt / thiết bị"), render: (r) => <span className="text-xs text-[var(--ink-400)] break-all">{r.user_agent ?? "—"}</span> },
  ];

  return (
    <div className="anim-in">
      {/* GĐ3 (v1.716, khung mới): tab lên thanh trên; ô tìm + vai trò + màn hình + Xuất Excel lên dải công cụ bảng */}
      {!KHUNG_MOI && (
      <div className="flex items-center justify-between mb-1">
        <div />
        {tab !== "login-log" && (
          <Btn variant="ghost" size="sm" onClick={() => exportRowsToExcel(visibleRows, "quan_ly_user.xlsx", "Data", USER_EXPORT_LABELS)}>
            {tr("⬇ Xuất Excel")}</Btn>
        )}
      </div>
      )}
      {!KHUNG_MOI && tab !== "login-log" && (
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <input
            value={searchText}
            onChange={(e) => {
              setSearchText(e.target.value);
              setPage(1);
            }}
            placeholder={tr("Tìm theo email hoặc tên…")}
            className="focus-ring border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm w-64"
          />
          <Select
            value={filterVaiTro}
            onChange={(v) => {
              setFilterVaiTro(v);
              setPage(1);
            }}
            options={[{ value: "", label: tr("Tất cả vai trò") }, ...ROLES.map((r) => ({ value: r, label: r }))]}
          />
          <Select
            value={filterModule}
            onChange={(v) => {
              setFilterModule(v);
              setPage(1);
            }}
            options={[{ value: "", label: tr("Tất cả màn hình") }, ...Object.entries(MODULE_TITLES).map(([k, v]) => ({ value: k, label: v }))]}
          />
        </div>
      )}
      <Tabs
        active={tab}
        onChange={(k) => {
          setTab(k);
          setPage(1);
          setSearchText("");
          setFilterVaiTro("");
          setFilterModule("");
        }}
        lenTren
        tabs={[
          { key: "cho-duyet", label: tr("Chờ duyệt") },
          { key: "da-duyet", label: tr("Đã duyệt / khác") },
          { key: "da-duyet-chua-vai-tro", label: tr("Đã duyệt chưa vai trò") },
          { key: "mua-hang", label: tr("Hệ thống mua hàng") },
          { key: "login-log", label: tr("Lịch sử đăng nhập") },
        ]}
      />
      {tab === "login-log" ? (
        <>
          <LocTren className="flex items-center gap-2 mt-3 mb-1">
            <input
              value={logEmailFilter}
              onChange={(e) => {
                setLogEmailFilter(e.target.value);
                setPage(1);
              }}
              placeholder={tr("Lọc theo email…")}
              className="focus-ring border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm w-64"
            />
          </LocTren>
          <PaginatedTable
            columns={loginLogColumns}
            rows={loginLog?.rows ?? []}
            isLoading={false}
            isError={false}
            page={page}
            pageSize={PAGE_SIZE}
            total={loginLog?.total ?? 0}
            onPageChange={setPage}
            rowKey={(r) => r.id}
            emptyText={tr("Chưa có lượt đăng nhập nào.")}
            storageKey="users-login-log"
          />
        </>
      ) : (
        <PaginatedTable
          columns={columns}
          rows={visibleRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)}
          isLoading={false}
          isError={false}
          page={page}
          pageSize={PAGE_SIZE}
          total={visibleRows.length}
          onPageChange={setPage}
          rowKey={(u) => u.email}
          emptyText={tr("Không có người dùng nào.")}
          storageKey="users-list"
          tieuDe={tr("Người dùng")}
          locTren={KHUNG_MOI ? (
            <>
              <input value={searchText} onChange={(e) => { setSearchText(e.target.value); setPage(1); }} placeholder={tr("Tìm theo email hoặc tên…")} className="focus-ring border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm w-56" />
              <Select value={filterVaiTro} onChange={(v) => { setFilterVaiTro(v); setPage(1); }} options={[{ value: "", label: tr("Tất cả vai trò") }, ...ROLES.map((r) => ({ value: r, label: r }))]} />
              <Select value={filterModule} onChange={(v) => { setFilterModule(v); setPage(1); }} options={[{ value: "", label: tr("Tất cả màn hình") }, ...Object.entries(MODULE_TITLES).map(([k, v]) => ({ value: k, label: v }))]} />
            </>
          ) : undefined}
          congCuTren={KHUNG_MOI ? <Btn variant="ghost" size="sm" onClick={() => exportRowsToExcel(visibleRows, "quan_ly_user.xlsx", "Data", USER_EXPORT_LABELS)}>{tr("⬇ Xuất Excel")}</Btn> : undefined}
        />
      )}
      {editUser && (
        <EditUserModal
          user={editUser}
          onClose={() => setEditUser(null)}
          onSave={(vai_tro, khu_vuc, khu_vuc_duoc_xem, la_ksnb_doi_tac, modules, co_the_import_tranh_chap, la_ktv_dvbh, la_ve_tinh, la_kho, la_ke_toan, la_tac_nghiep, la_tp_dvbh, quan_ly_danh_muc_lk, xem_danh_muc_lk, tram_cha, giam_sat_quan_ly) =>
            saveEdit.mutate({ email: editUser.email, vai_tro, khu_vuc, khu_vuc_duoc_xem, la_ksnb_doi_tac, modules, co_the_import_tranh_chap, la_ktv_dvbh, la_ve_tinh, la_kho, la_ke_toan, la_tac_nghiep, la_tp_dvbh, quan_ly_danh_muc_lk, xem_danh_muc_lk, tram_cha, giam_sat_quan_ly })
          }
        />
      )}
    </div>
  );
}

function EditUserModal({
  user,
  onClose,
  onSave,
}: {
  user: UserRow;
  onClose: () => void;
  onSave: (
    vaiTro: string | null,
    khuVuc: string[],
    khuVucDuocXem: string[],
    laKsnbDoiTac: boolean,
    modules: string[] | null,
    coTheImportTranhChap: boolean,
    laKtvDvbh: boolean,
    laVeTinh: boolean,
    laKho: boolean,
    laKeToan: boolean,
    laTacNghiep: boolean,
    laTpDvbh: boolean,
    quanLyDanhMucLk: boolean,
    xemDanhMucLk: boolean,
    tramCha: string | null,
    giamSatQuanLy: string | null,
  ) => void;
}) {
  const addToast = useToast();
  // CHOT: KHONG duoc mac dinh ve ROLES[0] ("Admin") khi user.vai_tro dang rong - do la tai khoan
  // "chi Dat mua linh kien" (KTV/CTV/Tram/Ve tinh...) co chu dich khong co vai_tro, khong phai
  // "chua chon". Truoc day mac dinh ve "Admin" khien Admin bam Luu ma khong dung toi dropdown se
  // VO TINH thang cap tai khoan do len Admin - da sua 2026-08-14.
  const [role, setRole] = useState(user.vai_tro ?? "");
  const [kv, setKv] = useState<Set<string>>(new Set(user.khu_vuc_phu_trach));
  // "Khu vuc duoc xem" (chi xem, KHONG tinh vao bao cao) - CHOT 2026-08-20, xem migration
  // 0095_khu_vuc_duoc_xem.sql. Hien chi hien UI cho vai_tro="Giam sat" (xem showKvDuocXem ben
  // duoi), nhung luu chung nut "Luu" chinh cua modal (khac voi phuTrachGs - bang/route rieng).
  const [kvXem, setKvXem] = useState<Set<string>>(new Set(user.khu_vuc_duoc_xem));
  const [laKsnb, setLaKsnb] = useState(!!user.la_ksnb_doi_tac);
  const [coTheImportTranhChap, setCoTheImportTranhChap] = useState(!!user.co_the_import_tranh_chap);
  const [laKtvDvbh, setLaKtvDvbh] = useState(!!user.la_ktv_dvbh);
  const [laVeTinh, setLaVeTinh] = useState(!!user.la_ve_tinh);
  const [laKho, setLaKho] = useState(!!user.la_kho);
  const [laKeToan, setLaKeToan] = useState(!!user.la_ke_toan);
  const [laTacNghiep, setLaTacNghiep] = useState(!!user.la_tac_nghiep);
  const [laTpDvbh, setLaTpDvbh] = useState(!!user.la_tp_dvbh);
  const [quanLyDanhMucLk, setQuanLyDanhMucLk] = useState(!!user.quan_ly_danh_muc_lk);
  const [xemDanhMucLk, setXemDanhMucLk] = useState(!!user.xem_danh_muc_lk);
  const [tramCha, setTramCha] = useState(user.tram_cha ?? "");
  const [giamSatQuanLy, setGiamSatQuanLy] = useState(user.giam_sat_quan_ly ?? "");
  // "Khu vuc phu trach" (Giam sat) - phan hoi UX muc 6, 2026-08-15: Admin gan 1/nhieu Giam sat cho
  // TN/Kho/Ke toan de scope MEM badge + the bao cao tong the (xem migration 0073, scopeDatMua.ts).
  // Doc/ghi qua 2 route RIENG (khac bang users), luu doc lap voi nut "Luu" chinh cua modal.
  // CHOT 2026-08-16: "TN" gio la laTacNghiep (doc lap khoi vai_tro, xem migration 0081) thay vi
  // role === "TBP DVBH" nhu truoc. CHOT 2026-08-17: them laTpDvbh (bucket "Cho TBP xac nhan" cung
  // scope theo GS phu trach, xem migration 0082).
  const showPhuTrachGs = laKho || laKeToan || laTacNghiep || laTpDvbh || role === "Admin";
  const { data: giamSatListData } = useQuery({
    queryKey: ["users", "giam-sat-list"],
    queryFn: () => api.get<{ rows: UserRow[] }>(`/users?tab=da-duyet&vai_tro=${encodeURIComponent("Giam sat")}`),
    enabled: showPhuTrachGs,
  });
  const { data: phuTrachGsData } = useQuery({
    queryKey: ["dat-mua-lk-phu-trach-gs", user.email],
    queryFn: () => api.get<{ emails: string[] }>(`/dat-mua-lk/phu-trach-gs?nguoi_phu_trach=${encodeURIComponent(user.email)}`),
    enabled: showPhuTrachGs,
  });
  const [phuTrachGs, setPhuTrachGs] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (phuTrachGsData) setPhuTrachGs(new Set(phuTrachGsData.emails));
  }, [phuTrachGsData]);
  function togglePhuTrachGs(email: string) {
    setPhuTrachGs((s) => {
      const next = new Set(s);
      next.has(email) ? next.delete(email) : next.add(email);
      return next;
    });
  }
  const savePhuTrachGs = useMutation({
    mutationFn: () => api.put("/dat-mua-lk/phu-trach-gs", { nguoi_phu_trach: user.email, giam_sat_emails: [...phuTrachGs] }),
    onSuccess: () => addToast(tr("Đã lưu khu vực phụ trách")),
    onError: (err) => addToast(tr("Lỗi:") + " " + (err instanceof Error ? err.message : String(err))),
  });
  // Khoi tao 1 LAN tu du lieu hien co (user.modules neu da tuy chinh, khong thi mac dinh theo
  // vai_tro hien tai cua user) - KHONG tu dong reset lai khi doi Vai tro trong modal (tranh mat du
  // lieu da tick neu Admin lo doi qua lai vai tro truoc khi Luu).
  const [moduleSet, setModuleSet] = useState<Set<string>>(
    () => new Set((user.modules ?? (user.vai_tro ? ROLE_MODULES[user.vai_tro as VaiTro] : [])).filter((m) => CUSTOMIZABLE_MODULE_KEYS.includes(m))),
  );
  // Danh sach khu vuc lay truc tiep tu du lieu case_dvbh that (khong hardcode) vi gia tri
  // thuc te la ma doi nhom CRM (vd "(qldvbh.mb2) Quan ly khu vuc MB2"), khong phai ten tinh/thanh.
  // "full_khu_vuc=true" - Admin van can gan duoc khu_vuc_phu_trach cho 2 khu_vuc "an khoi bao cao"
  // (van la don vi kinh doanh that, chi khong hien trong thong ke tong hop), khac bo loc bao cao.
  // "Đa quốc gia" (2026-11-12): /dashboard/filters chi tra khu vuc cua nuoc DANG XEM -> ep qg=VN (tham so dau tien thang, api/client
  // noi qg hien tai phia sau) cho nhom VN, + khu vuc tung nuoc khac (/users/khu-vuc-theo-nuoc) de gan quyen cho Giam sat PH...
  const { data: filters } = useQuery({
    queryKey: ["dashboard-filters", "full", "VN"],
    queryFn: () => api.get<{ khuVuc: string[]; hang: string[] }>("/dashboard/filters?full_khu_vuc=true&qg=VN"),
  });
  const { data: kvNuocKhac } = useQuery({
    queryKey: ["users-khu-vuc-theo-nuoc"],
    queryFn: () => api.get<{ nuoc: Record<string, string[]> }>("/users/khu-vuc-theo-nuoc"),
  });
  const nhomKhuVuc = useMemo(() => {
    const khac = Object.entries(kvNuocKhac?.nuoc ?? {}).filter(([, ds]) => ds.length);
    const daCo = new Set(khac.flatMap(([, ds]) => ds));
    const vn = (filters?.khuVuc ?? []).filter((k): k is string => !!k && !daCo.has(k));
    // Khu vuc da gan nhung khong con trong du lieu nuoc nao -> van hien de bo chon duoc.
    const tatCa = new Set([...vn, ...daCo]);
    const mo = [...new Set([...user.khu_vuc_phu_trach, ...user.khu_vuc_duoc_xem])].filter((k) => !tatCa.has(k));
    return [
      { nuoc: "VN", ds: vn },
      ...khac.map(([nuoc, ds]) => ({ nuoc, ds })),
      ...(mo.length ? [{ nuoc: tr("Khác"), ds: mo }] : []),
    ].filter((g) => g.ds.length);
  }, [filters, kvNuocKhac, user.khu_vuc_phu_trach, user.khu_vuc_duoc_xem]);
  const khuVucOptions = nhomKhuVuc.flatMap((g) => g.ds);
  const nhieuNuoc = nhomKhuVuc.length > 1;
  const chipNhom = (chon: Set<string>, bat: (k: string) => void, mauBat: string) => (
    <div className="space-y-1.5">
      {nhomKhuVuc.map((g) => (
        <div key={g.nuoc} className="flex flex-wrap items-center gap-1.5">
          {nhieuNuoc && <span className="w-9 shrink-0 text-[11px] font-bold text-[var(--ink-500)]">{g.nuoc}</span>}
          {g.ds.map((k) => (
            <button
              key={k}
              onClick={() => bat(k)}
              className={`focus-ring px-2.5 py-1 rounded-lg text-xs font-semibold border ${chon.has(k) ? `${mauBat} text-white` : "border-[var(--line)] text-[var(--ink-600)]"}`}
              title={k}
            >
              {shortKhuVuc(k)}
            </button>
          ))}
        </div>
      ))}
      {khuVucOptions.length === 0 && <span className="text-xs text-[var(--ink-400)] italic">{tr("Chưa có dữ liệu khu vực (chưa import case nào).")}</span>}
    </div>
  );

  function toggle(k: string) {
    const s = new Set(kv);
    s.has(k) ? s.delete(k) : s.add(k);
    setKv(new Set(s));
  }

  function toggleXem(k: string) {
    const s = new Set(kvXem);
    s.has(k) ? s.delete(k) : s.add(k);
    setKvXem(new Set(s));
  }

  function toggleModule(m: string) {
    const s = new Set(moduleSet);
    s.has(m) ? s.delete(m) : s.add(m);
    setModuleSet(new Set(s));
  }

  return (
    <Modal open onClose={onClose} title={tr("Phân quyền — {0}", user.ten ?? user.email)}>
      <div className="space-y-4">
        <div>
          <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Vai trò")}</label>
          <Select
            value={role}
            onChange={setRole}
            options={[{ value: "", label: tr("(Chưa gán — chỉ Đặt mua linh kiện)") }, ...ROLES]}
            className="w-full mt-1"
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-[var(--ink-400)] block mb-1.5">
            {role === "Giam sat" ? tr("Khu vực phụ trách báo cáo (Giám sát)") : tr("Khu vực được xem / quản lý")}
          </label>
          {chipNhom(kv, toggle, "bg-[var(--ocean-500)] border-[var(--ocean-500)]")}
          {role === "Giam sat" && (
            <div className="text-xs text-[var(--ink-400)] mt-1">
              {tr("Quyết định phạm vi xem VÀ được tính vào thẻ báo cáo/khảo sát vi phạm cá nhân của Giám sát này.")}</div>
          )}
        </div>
        {role === "Giam sat" && (
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)] block mb-1.5">{tr("Khu vực được nhìn thấy (chỉ xem)")}</label>
            {chipNhom(kvXem, toggleXem, "bg-[var(--amber-500)] border-[var(--amber-500)]")}
            <div className="text-xs text-[var(--ink-400)] mt-1">
              {tr("Mở rộng quyền xem danh sách/ca ở các khu vực này, nhưng KHÔNG tính vào thẻ báo cáo/khảo sát vi phạm cá nhân của Giám sát này (chỉ khu vực phụ trách báo cáo ở trên mới được tính).")}</div>
          </div>
        )}
        <div>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={laKsnb} onChange={(e) => setLaKsnb(e.target.checked)} className="w-4 h-4" />
            <span className="font-semibold">{tr("Là KSNB Đối tác")}</span>
          </label>
          <div className="text-xs text-[var(--ink-400)] mt-1">
            {tr("Được xem toàn bộ + ghi log xử lý tranh chấp (module \"Tranh chấp, KN\"), độc lập với vai trò ở trên.")}</div>
        </div>
        <div>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={coTheImportTranhChap} onChange={(e) => setCoTheImportTranhChap(e.target.checked)} className="w-4 h-4" />
            <span className="font-semibold">{tr("Được import tranh chấp theo ID")}</span>
          </label>
          <div className="text-xs text-[var(--ink-400)] mt-1">{tr("Cho phép tải file Excel/CSV để tạo hàng loạt tiến trình tranh chấp (module \"Tranh chấp, KN\"), thay vì tạo tay từng ca.")}</div>
        </div>
        <div>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={xemDanhMucLk} onChange={(e) => setXemDanhMucLk(e.target.checked)} className="w-4 h-4" />
            <span className="font-semibold">{tr("Được xem module Danh mục linh kiện")}</span>
          </label>
          <div className="text-xs text-[var(--ink-400)] mt-1">{tr("Mặc định bật cho mọi tài khoản, trừ CSKH/TN CSKH/TBP CSKH. Độc lập với vai trò ở trên.")}</div>
        </div>
        <div>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={quanLyDanhMucLk} onChange={(e) => setQuanLyDanhMucLk(e.target.checked)} className="w-4 h-4" />
            <span className="font-semibold">{tr("Được quản lý (thêm/sửa) Danh mục linh kiện")}</span>
          </label>
          <div className="text-xs text-[var(--ink-400)] mt-1">{tr("Thêm/sửa linh kiện, đồng bộ Google Sheet (dùng chung cho giải trình thiếu linh kiện và đặt mua linh kiện). Tự động kèm quyền xem dù không tick ô trên.")}</div>
        </div>
        <div className="border-t border-[var(--line)] pt-3">
          <div className="text-xs font-semibold text-[var(--ink-400)] mb-2">{tr("Module đặt mua linh kiện")}</div>
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={laKtvDvbh} onChange={(e) => setLaKtvDvbh(e.target.checked)} className="w-4 h-4" />
              <span>{tr("Là KTV DVBH (tạo phiếu đặt)")}</span>
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={laVeTinh} onChange={(e) => setLaVeTinh(e.target.checked)} className="w-4 h-4" />
              <span>{tr("Là Vệ tinh (tạo phiếu đặt, thuộc trạm cha)")}</span>
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={laKho} onChange={(e) => setLaKho(e.target.checked)} className="w-4 h-4" />
              <span>{tr("Là Kho (xử lý phiếu xuất kho, thiếu LK)")}</span>
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={laKeToan} onChange={(e) => setLaKeToan(e.target.checked)} className="w-4 h-4" />
              <span>{tr("Là Kế toán (xử lý phiếu số tiền)")}</span>
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={laTacNghiep} onChange={(e) => setLaTacNghiep(e.target.checked)} className="w-4 h-4" />
              <span>{tr("Là Tác nghiệp (duyệt phiếu đặt, PXK, trả hàng — \"TN\")")}</span>
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={laTpDvbh} onChange={(e) => setLaTpDvbh(e.target.checked)} className="w-4 h-4" />
              <span>{tr("Là TP DVBH (xác nhận linh kiện đặc thù, trước Tác nghiệp)")}</span>
            </label>
          </div>
          <div className="mt-3 space-y-2">
            <div>
              <label className="block text-xs font-semibold text-[var(--ink-400)] mb-1">{tr("Trạm cha (email — dành cho Vệ tinh)")}</label>
              <input
                value={tramCha}
                onChange={(e) => setTramCha(e.target.value)}
                placeholder="email@example.com"
                className="focus-ring w-full bg-white border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--ink-400)] mb-1">{tr("Giám sát quản lý (email)")}</label>
              <input
                value={giamSatQuanLy}
                onChange={(e) => setGiamSatQuanLy(e.target.value)}
                placeholder="email@example.com"
                className="focus-ring w-full bg-white border border-[var(--line)] rounded-lg px-2.5 py-1.5 text-sm"
              />
            </div>
          </div>
          {/* Khu vuc phu trach (Giam sat) - phan hoi UX muc 6, 2026-08-15: chi anh huong badge/the
              bao cao (scope MEM), KHONG gioi han danh sach/tim kiem cua nguoi nay. Luu doc lap
              (khac bang users) - bam "Lưu khu vực" ngay, khong doi nut "Lưu" chinh cua modal. */}
          {showPhuTrachGs && (
            <div className="mt-3 border-t border-[var(--line)] pt-3">
              <label className="block text-xs font-semibold text-[var(--ink-400)] mb-1">
                {tr("Khu vực phụ trách (Giám sát) — chỉ tính đơn của các Giám sát này vào \"cần xử lý\"")}</label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {(giamSatListData?.rows ?? []).map((g) => (
                  <button
                    key={g.email}
                    onClick={() => togglePhuTrachGs(g.email)}
                    className={`focus-ring px-2.5 py-1 rounded-lg text-xs font-semibold border ${phuTrachGs.has(g.email) ? "bg-[var(--ocean-500)] text-white border-[var(--ocean-500)]" : "border-[var(--line)] text-[var(--ink-600)]"}`}
                    title={g.email}
                  >
                    {g.ten || g.email}
                  </button>
                ))}
                {(giamSatListData?.rows ?? []).length === 0 && <span className="text-xs text-[var(--ink-400)] italic">{tr("Chưa có tài khoản vai trò Giám sát.")}</span>}
              </div>
              <div className="text-xs text-[var(--ink-400)] mb-2">
                {tr("Bỏ trống = không giới hạn (xem toàn bộ hàng đợi, hành vi mặc định). Chọn Giám sát để chỉ tính đơn thuộc các Giám sát đó vào badge/thẻ báo cáo \"cần xử lý\".")}</div>
              <Btn size="sm" variant="ghost" onClick={() => savePhuTrachGs.mutate()} disabled={savePhuTrachGs.isPending}>
                {tr("Lưu khu vực phụ trách")}</Btn>
            </div>
          )}
        </div>
        <PhamViQuocGiaEditor email={user.email} giaTri={user.pham_vi_quoc_gia ?? null} />
        {role === "Admin" ? (
          <div className="text-xs text-[var(--ink-400)] italic">{tr("Vai trò Admin luôn xem được toàn bộ module - không cần tùy chỉnh riêng.")}</div>
        ) : (
          <div>
            <label className="text-xs font-semibold text-[var(--ink-400)] block mb-1.5">{tr("Module được xem (thẻ trong sidebar)")}</label>
            <div className="flex flex-wrap gap-1.5">
              {CUSTOMIZABLE_MODULE_KEYS.map((m) => (
                <button
                  key={m}
                  onClick={() => toggleModule(m)}
                  className={`focus-ring px-2.5 py-1 rounded-lg text-xs font-semibold border ${moduleSet.has(m) ? "bg-[var(--teal-500)] text-white border-[var(--teal-500)]" : "border-[var(--line)] text-[var(--ink-600)]"}`}
                >
                  {MODULE_TITLES[m]}
                </button>
              ))}
            </div>
            <div className="text-xs text-[var(--ink-400)] mt-1">
              {tr("\"Import data\"/\"Settings\"/\"Quản lý User\" luôn chỉ dành cho Admin, không tùy chỉnh được ở đây. \"Cài đặt cá nhân\" luôn có sẵn cho mọi tài khoản.")}</div>
          </div>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <Btn variant="ghost" onClick={onClose}>
            {tr("Hủy")}</Btn>
          <Btn
            onClick={() =>
              onSave(
                role || null,
                Array.from(kv),
                Array.from(kvXem),
                laKsnb,
                role === "Admin" ? null : Array.from(moduleSet),
                coTheImportTranhChap,
                laKtvDvbh,
                laVeTinh,
                laKho,
                laKeToan,
                laTacNghiep,
                laTpDvbh,
                quanLyDanhMucLk,
                xemDanhMucLk,
                tramCha || null,
                giamSatQuanLy || null,
              )
            }
          >
            {tr("Lưu")}</Btn>
        </div>
      </div>
    </Modal>
  );
}
