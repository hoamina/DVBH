export const VAI_TRO_VALUES = ["Admin", "Viewer", "QC", "Giam sat", "TBP DVBH", "CSKH", "TN CSKH", "TBP CSKH", "KSNB Doi tac"] as const;
export type VaiTro = (typeof VAI_TRO_VALUES)[number];

export type TrangThaiDuyet = "Cho duyet" | "Da duyet" | "Tu choi";
export type GioiTinh = "nam" | "nu";

export interface AppUser {
  email: string;
  ten: string | null;
  ten_goi: string | null;
  gioi_tinh: GioiTinh | null;
  vai_tro: VaiTro | null;
  khu_vuc_phu_trach: string[];
  // Khu vuc CHI XEM (khong tinh vao bao cao/attribution) - CHOT 2026-08-20, xem migration
  // 0095_khu_vuc_duoc_xem.sql. Hien chi co y nghia voi vai_tro="Giam sat": scopeByKhuVuc.ts hop
  // nhat truong nay voi khu_vuc_phu_trach de mo rong pham vi XEM, nhung cac truy van tinh "thẻ
  // khảo sát"/leaderboard vi pham theo giam sat phu trach (routes/viPham.ts, lib/dailyReport.ts,
  // lib/dailySnapshot.ts) tiep tuc chi doc khu_vuc_phu_trach - KHONG duoc doc truong nay o do.
  khu_vuc_duoc_xem: string[];
  trang_thai_duyet: TrangThaiDuyet;
  // Danh dau "KSNB Doi tac" cho tinh nang tranh chap - TACH KHOI vai_tro vi users.vai_tro CHECK
  // chua ho tro gia tri nay (xem migration 0035_tranh_chap_tien_trinh.sql). Nguoi dung van giu 1
  // vai_tro hop le (vd Viewer) de vao duoc module, co nay chi quyet dinh quyen GHI tranh chap.
  la_ksnb_doi_tac: boolean;
  // Danh sach module (sidebar) duoc tuy chinh rieng - CHOT 2026-08-01, xem migration
  // 0042_users_module_permissions.sql + lib/moduleAccess.ts. NULL = chua tuy chinh (dung mac dinh
  // theo vai_tro). Dung effectiveModules()/hasModule() (lib/moduleAccess.ts) de doc, KHONG doc
  // truc tiep field nay (Admin can bypass qua vai_tro).
  modules: string[] | null;
  // Khoa tai khoan - CHOT 2026-08-02, xem migration 0043_users_bi_khoa.sql. Tach khoi
  // trang_thai_duyet (khong tai su dung "Tu choi"): tu choi = chua tung duoc cap quyen, khoa = da
  // duoc cap quyen roi bi tam ngung. Chan tai loadUser.ts, khong lien quan hasModule()/vai_tro.
  bi_khoa: boolean;
  // Quyen import hang loat tranh chap theo ID (module "Tranh chap, KN") - CHOT 2026-08-12, xem
  // migration 0052_users_import_tranh_chap.sql. Tach khoi vai_tro (giong la_ksnb_doi_tac) - Admin
  // luon duoc phep (bypass co nay), cap tung tai khoan qua UsersModule.tsx.
  co_the_import_tranh_chap: boolean;
  // Cac co module "Dat mua linh kien" - CHOT 2026-08-13, xem migration
  // 0053_dat_mua_lk_users.sql. Tach khoi vai_tro (khong the mo rong CHECK vi users bi ~10 bang
  // FK tham chieu). Cap qua UsersModule.tsx.
  la_ktv_dvbh: boolean;        // KTV / CTV / Tram
  la_ve_tinh: boolean;         // Ve tinh (nhan vien noi bo Tram)
  la_kho: boolean;             // Nhan vien Kho
  la_ke_toan: boolean;         // Ke toan
  // Nguoi duyet don mua/PXK/tra hang ("TN") - CHOT 2026-08-16, xem migration
  // 0081_dat_mua_lk_tac_nghiep.sql. Tach doc lap khoi vai_tro="TBP DVBH" (giong pattern la_kho/
  // la_ke_toan o tren), KHONG con tu dong suy tu vai_tro nua - Admin luon bypass qua vai_tro,
  // con lai phai duoc tick rieng qua UsersModule.tsx.
  la_tac_nghiep: boolean;
  // Xac nhan "linh kien dac thu" truoc buoc Tac nghiep (TN) trong luong dat mua linh kien - CHOT
  // 2026-08-17, xem migration 0082_linh_kien_dac_thu_tp_dvbh.sql. DOC LAP khoi vai_tro="TBP DVBH"
  // (dung pattern la_tac_nghiep o tren) - day la 1 vai tro tac nghiep RIENG cho dung buoc nay,
  // khong phai vai tro phong ban chinh.
  la_tp_dvbh: boolean;
  // Quyen SUA module "Danh muc linh kien" (them/sua linh kien, dong bo Sheet...) - CHOT 2026-08-17,
  // xem migration 0082. Thay the requireRole("Admin","TBP DVBH","Giam sat") cu (da lech sau khi
  // tach la_tac_nghiep khoi vai_tro o migration 0081). Admin luon bypass qua vai_tro. TACH KHOI
  // xem_danh_muc_lk (quyen XEM) tu migration 0084 - truoc do 1 co gom ca xem lan sua.
  quan_ly_danh_muc_lk: boolean;
  // Quyen XEM module "Danh muc linh kien" - doc lap voi quan_ly_danh_muc_lk (quyen sua). Mac dinh
  // true cho moi user TRU CSKH/TN CSKH/TBP CSKH (xem migration 0084 + auto-derive khi doi vai_tro
  // trong routes/users.ts). quan_ly_danh_muc_lk=true cung ke thua duoc xem (xem effectiveModules()).
  xem_danh_muc_lk: boolean;
  tram_cha: string | null;     // email Tram cha (chi khi la_ve_tinh=true)
  giam_sat_quan_ly: string | null; // email GS phu trach 1-1
  // Ngon ngu giao dien (migration 0146, 2026-10-28) - chi frontend dung; server van tra thong bao/xuat file tieng Viet.
  ngon_ngu: NgonNgu;
  // Bat/tat thu cung 3T Pet cho chinh minh (migration 0147); co he thong rieng o cai_dat_he_thong.
  bat_pet_3t: boolean;
  // "Đa quốc gia" (migration 0148): ma nuoc user duoc xem du lieu, null = toan bo. GĐ1 chi luu/hien thi, GĐ2 moi ep
  // loc (lib/phamVi.ts). Doc qua lib/quocGia.ts docPhamViQuocGia.
  pham_vi_quoc_gia: string[] | null;
}

export const NGON_NGU_VALUES = ["vi", "en", "id"] as const;
export type NgonNgu = (typeof NGON_NGU_VALUES)[number];

export interface Env {
  // Ma khoa API "Cua so thong tin" eOffice (popup Giam doc) - lib/cuaSoThongTin.ts. Chua dat -> khong hien popup.
  CUA_SO_KHOA?: string;
  DB: D1Database;
  REPORTS: R2Bucket;
  ASSETS: Fetcher;
  BOOTSTRAP_ADMIN_EMAIL: string;
  GOOGLE_REDIRECT_URI: string;
  FRONTEND_URL: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  SESSION_SECRET: string;
  GEMINI_API_KEY: string;
  EXTERNAL_IMPORT_API_KEY: string;
  // Upload "anh bien ban tiep nhan" cho luong Phieu xuat kho (Dot 2, muc F) - Service Account rieng,
  // KHONG dung chung voi GOOGLE_CLIENT_ID/SECRET (do la OAuth cho dang nhap nguoi dung).
  GOOGLE_DRIVE_SA_EMAIL: string;
  GOOGLE_DRIVE_SA_PRIVATE_KEY: string;
  GOOGLE_DRIVE_FOLDER_ID: string;
  // Cua sau dang nhap CHI danh cho local dev (xem routes/auth.ts GET /dev-login) - bo qua Google
  // OAuth that vi .dev.vars dung GOOGLE_CLIENT_ID gia (xem secrets.md muc 1). KHONG duoc dat bien nay
  // trong wrangler.jsonc/wrangler.smarttrade.jsonc (production) - optional nen mac dinh undefined ==
  // route tra 404, an toan tuyet doi voi production du co vo tinh deploy nham code nay.
  LOCAL_DEV_BYPASS_AUTH?: string;
  // He ngoai "vipham.dichvu3t.workers.dev" (KTV tu giai trinh vi pham, xem lib/viPhamBenNgoai.ts) - ca
  // 2 bien deu optional/de trong cho toi khi he do san sang - luc thieu thi ham day tin ra ngoai tu im
  // lang bo qua, khong pha luong chinh. VIPHAM_APP (Service Binding, them 2026-09-11 - fetch() thang
  // bi chan loi 1042 vi cung tai khoan Cloudflare) cung optional vi local dev/preview co the chua co
  // Worker "vipham" nao chay de bind toi.
  VIPHAM_APP_URL?: string;
  VIPHAM_APP_API_KEY?: string;
  VIPHAM_APP?: Fetcher;
  // He "Dat mua linh kien" (linhkien.dichvu3t.workers.dev) - keo log mua hang/thieu LK theo ca qua
  // GET /api/partner/v1/case-timeline (xem lib/linhKienTimeline.ts). Ca 3 optional: thieu URL/KEY thi
  // endpoint tra configured=false; thieu binding (local dev) thi fetch() thang URL (vd wrangler dev
  // cua linh-kien-app o cong 8788).
  LINHKIEN_APP_URL?: string;
  LINHKIEN_APP_API_KEY?: string;
  LINHKIEN_APP?: Fetcher;
  // He "Theo doi doi may" (theodoidoimay.dichvu3t.workers.dev) - keo luong mail doi tra cua 1 ca qua
  // GET /api/partner/case (xem lib/mailTimeline.ts). Optional nhu LINHKIEN_APP_*.
  THEODOI_APP_URL?: string;
  THEODOI_APP_API_KEY?: string;
  THEODOI_APP?: Fetcher;
  // He "Gui bao hanh linh kien" (suachua.dichvu3t.workers.dev) - keo luong gui bao hanh cua 1 ca qua
  // GET /api/partner/v1/case-timeline (xem lib/suaChuaTimeline.ts, 2026-11-06). Optional nhu LINHKIEN_APP_*.
  SUACHUA_APP_URL?: string;
  SUACHUA_APP_API_KEY?: string;
  SUACHUA_APP?: Fetcher;
  // App Khieu nai (tiepnhan.dichvu3t.workers.dev, 2026-12-05) - keo khieu nai theo ID CRM / thang qua GET /api/ngoai/khieu-nai
  // (lib/khieuNaiCa.ts). Optional: thieu thi nut "Kiem tra" / dong bo khi mo ca tra configured=false.
  KHIEU_NAI_APP_URL?: string;
  KHIEU_NAI_APP_API_KEY?: string;
  KHIEU_NAI_APP?: Fetcher;
  // API so lieu cho he thong Giam doc (routes/mucTieu.ts, 2026-12-05) - dat bang "dat-khoa dvbh MUC_TIEU_API_KEY". Thieu -> 503.
  MUC_TIEU_API_KEY?: string;
  // Cong chi doc cho app "Mua doanh thu DVBH" (routes/muaLk.ts, 2026-12-14) - dat bang "dat-khoa dvbh MUA_LK_API_KEY". Thieu -> 503.
  MUA_LK_API_KEY?: string;
  // Khoa "pham vi toan bo" cua API doi tac ETX (doc duoc nhat ky giai trinh ton cua MOI doi tac B2B,
  // xem lib/etxGiaiTrinhSync.ts + "API_B2B_giaitrinh v2.md") - optional vi local dev khong can goi
  // API that; thieu bien nay thi cron tu bo qua (xem syncGiaiTrinhTonB2B "MISSING_API_KEY").
  ETX_GIAI_TRINH_API_KEY?: string;
  // 2 API chi doc Tro ly May cap 13/12/2026 (dat bang dat-khoa, ban goc etx87-khoa). CHUA co code dung - xem CLAUDE-full.md muc tonKhoLk.
  //   ODOO_CA_API_KEY: krf-baohanh.web.app/api/v1 (ca BH Odoo KRF + 3T) · TONKHO_3T_API_KEY: du-lieu-kho-ktv.web.app/api/doi-tac/v1
  ODOO_CA_API_KEY?: string;
  TONKHO_3T_API_KEY?: string;
}

// QC them vao 2026-07-29: HANDOFF.md ghi "QC (nhu Viewer + chot/bo vi pham cap 2)" - truoc do QC
// khong nam trong danh sach nay nen moi bao cao/danh sach co scope (dashboard, backlog...) bi gioi
// han theo khu_vuc_phu_trach cua QC, TRONG KHI 2 endpoint ghi cua QC (vi-pham/:id/cap2,
// ca-lap/:caseId/qc) lai khong kiem tra scope gi ca - mau thuan doc/ghi. Chot voi chu he thong: QC
// xem toan bo, khong gioi han khu vuc, dung nghia "nhu Viewer".
export const ROLES_XEM_TOAN_BO: VaiTro[] = ["Admin", "Viewer", "TBP DVBH", "TBP CSKH", "QC"];

export const LOAI_LOI_KEYS = [
  "Loi 120 phut",
  "Hen qua 24h",
  "Loi lo ke hoach",
  "KH hen lai",
] as const;
export type LoaiLoi = (typeof LOAI_LOI_KEYS)[number];

export const CA_LAP_LOAI_KEYS = [
  "Bo qua",
  "Lap do nghiep vu KTV",
  "Lap do tay nghe KTV",
  "Lap do chat luong linh kien",
  "Lap do sai bao cao",
  "Lap do trung su vu",
] as const;
export type CaLapLoai = (typeof CA_LAP_LOAI_KEYS)[number];

export const HINH_THUC_XU_LY_KEYS = [
  "Khong tinh lap khong tinh luong",
  "Tinh lap khong tinh luong",
  "Tinh luong",
  "Tinh luong loi bao cao",
  "Khong tinh luong loi bao cao",
  "Tinh luong kiem tra loi bao cao",
] as const;
export type HinhThucXuLy = (typeof HINH_THUC_XU_LY_KEYS)[number];

export const NAP_GAS_DANH_GIA_KEYS = [
  "Tu nap gas",
  "Khong nap gas",
  "Gui ve Hang nap gas",
  "Tu nap gas thay Block",
  "Sua chua khac",
  "Kiem tra",
] as const;
export type NapGasDanhGia = (typeof NAP_GAS_DANH_GIA_KEYS)[number];

export const NAP_GAS_PHI_DICH_VU_KEYS = [
  "Khong thu phi DV",
  "Khong nap gas",
  "Da thu phi DV",
  "Loi khong thu phi DV",
] as const;
export type NapGasPhiDichVu = (typeof NAP_GAS_PHI_DICH_VU_KEYS)[number];

declare module "hono" {
  interface ContextVariableMap {
    email: string;
    user: AppUser;
  }
}
