/**
 * Bao cao "dong bang" 08:00 sang VN + delta trong ngay - migration 0039 (bang daily_snapshot). Khac
 * cachedReport (lib/reportCache.ts, invalidate moi khi domain lien quan bump version), co che nay
 * CHU DICH khong doi trong ngay: 1 snapshot duoc tinh 1 lan (cron 08:00 VN, xem index.ts
 * DAILY_SNAPSHOT_CRON) hoac khi Admin bam "Lam moi bao cao" trong Import data (POST
 * /api/import/refresh-reports, xem routes/importRoute.ts - dung CHUNG nut voi warmDefaultReports()).
 *
 * Payload gom 2 nhom du lieu khac ban chat:
 * - 4 "bucket" (tonCanGiaiTrinh/thieuLinhKien/caLap/canKhaoSat) cho banner "Bao cao nhanh van de
 *   trong ngay" (Tong quat) - luu DANH SACH case id (khong chi so dem). Luc xem bao cao, doi chieu
 *   cac id do voi log MOI HON moc generated_at cua snapshot de tinh ra "da xu ly trong ngay" (xem
 *   getDailyReportWithDelta) - tu dong bao phu MOI luong ghi log lien quan (giai trinh, giai trinh
 *   lap, vi pham...) ma khong can cai +1/-1 thu cong vao tung route.
 * - KPI/pivot/doanh thu (kpis/pivotByDim/revenue*) cho khoi so lieu con lai cua Tong quat + toan bo
 *   module Bao cao doanh thu (CHOT 2026-08-01) - day la so TONG HOP (khong gan voi 1 danh sach case
 *   id cu the) nen KHONG co delta, chi dong bang nguyen si cho toi lan generate ke tiep. Chi ap dung
 *   cho bo loc MAC DINH (khong khu_vuc/hang, thang hien tai) - xem isDefaultReportParams(); bo loc
 *   khac mac dinh van tinh song qua reportCache nhu truoc (khong dong bang truoc duoc MOI to hop
 *   filter co the co, se bung no chi phi).
 */
import { boSungCap2VaoSnapshotHomNay } from "./canhBaoCap2GiaiTrinh";
import { tinhPayloadMotScope, tinhBacklogMotKhuVuc, duocLuuSoTuTinh, layCaDaGiaiTrinhSau, demDaGiaiTrinh } from "./chotTon";
import type { AppUser } from "../types";
import { getVnDateStr } from "./reportCache";
import { nowVN } from "./vnTime";
import { CURRENT_MONTH_VALUE, QLDVBH_FILTER_VALUE } from "./filterParams";
import { hasModule } from "./moduleAccess";
import type { DashboardKpisPayload, TrendRow } from "./dashboardCompute";
import { buildBaocaoTonRows, renderBaocaoTonImage } from "./reportImage";
import { nhomTelegramCuaPhamVi, sendTelegramPhoto, TELEGRAM_BOT_ID } from "./telegram";
import { QUOC_GIA_MAC_DINH, locLoaiTruTheoNuoc } from "./quocGia";
import { layKhuVucQldvbh } from "./khuVucQldvbh";
import { dbGoc, hauToPhamVi, phamViCua, quocGiaCua } from "./phamVi";

export type RoleVariant = "giam_sat" | "qc" | "khac";

export interface SnapshotBucket {
  ids: string[];
  count: number;
  // Chi bucket nguon NGOAI D1 (luong doi tra, lib/canhBaoTon.ts) - ma loi khi khong lay duoc luc chot.
  loi?: string;
}

// Quan ly ton (CHOT 2026-08-01) - cac bucket rieng cho khoi "Tong ton"/"Can giai trinh" cua trang nay
// (khac tonCanGiaiTrinh don thuan la 1 bucket NEED_TONG dung cho banner Tong quat, o day di kem ban
// gom theo khu_vuc). Tach rieng khoi DailySnapshotPayload (thay vi khai bao thang trong do) de dung
// LAI duoc cho snapshot "loc theo 1 khu_vuc cu the" (xem computeBacklogBuckets/
// generateKhuVucBacklogSnapshots ben duoi, phuc vu khi nguoi dung Quan ly ton loc dung 1 khu_vuc) ma
// KHONG phai tinh lai ca kpis/pivot/revenue (qua ton kem, khong ai doc toi voi tung khu_vuc rieng).
// backlogTongTon = TOAN BO ca dang ton (khong dieu kien NEED_*). backlogTren3/5/7/14 la so tinh
// (khong ID-list, khong delta - yeu cau khong can breakdown rieng cho cac moc tuoi nay).
// Dong bang tinh (khong ID-list, khong delta) cho 1 dong cua bang "Bao cao ton theo khu vuc" (Quan ly
// ton, CHI khi nhom theo Khu vuc - xem showDailyCols o frontend) - khop dung shape KhuVucRow da co san
// o frontend, tru "nhom" (khoa Record) va "can_giai_trinh_tong" (da co san qua tonCanGiaiTrinhByKhuVuc
// nen khong luu trung).
export interface KhuVucReportRow {
  tong_ton: number;
  tren_3: number;
  tren_5: number;
  tren_7: number;
  tren_14: number;
  da_giai_trinh: number;
  lo_ke_hoach: number;
  cho_giai_trinh_lai: number;
  dmx_chua_gt_3_ngay: number;
  chua_gt_5_ngay: number;
  dieu_hoa_1_ngay: number;
  b2b_1_ngay: number;
  nskx_2_ngay: number;
  thieu_linh_kien: number;
}

export interface BacklogBuckets {
  tonCanGiaiTrinh: SnapshotBucket;
  // Cung tap id voi tonCanGiaiTrinh (NEED_TONG), gom theo khu_vuc - dung cho 3 cot "...trong ngay"
  // cua bang "Bao cao ton theo khu vuc" (Quan ly ton) va cho chotGiaiTrinhDailyLog() (log 17h30).
  tonCanGiaiTrinhByKhuVuc: Record<string, SnapshotBucket>;
  // CHOT 2026-10-21: ca Canh bao ton cap 2 (CEO) trong pham vi snapshot - tap con cua tonCanGiaiTrinh (xem
  // lib/canhBaoCap2GiaiTrinh.ts), cho the "CEO cần giải trình". Optional: snapshot cu chua co -> coi nhu rong.
  canhBaoCap2?: SnapshotBucket;
  backlogTongTon: SnapshotBucket;
  backlogTren3: number;
  backlogTren5: number;
  backlogTren7: number;
  backlogTren14: number;
  backlogLoKeHoach: SnapshotBucket;
  backlogTaiGiaiTrinh: SnapshotBucket;
  backlogChuaGt3NgayDmx: SnapshotBucket;
  backlogChuaGt5Ngay: SnapshotBucket;
  backlogDieuHoa1Ngay: SnapshotBucket;
  backlogLoKeHoachDmx5: SnapshotBucket;
  backlogLoKeHoach14: SnapshotBucket;
  backlogTaiGiaiTrinhDmx5: SnapshotBucket;
  backlogTaiGiaiTrinh14: SnapshotBucket;
  // CHOT 2026-08-01: them de "2 chi tieu phu" B2B/NSKX cung dong bang/co delta nhat quan voi phan
  // con lai cua trang (truoc do 2 the nay doc song qua /cases/counts du dang o nhanh dong bang).
  backlogB2b: SnapshotBucket;
  backlogNskx: SnapshotBucket;
  // CHOT 2026-08-12: "chi tieu phu" moi - the canh bao "Loc tong, BCN >1 ngay" trong "Can giai
  // trinh" cua Quan ly ton, cung kieu B2B/NSKX (dong bang/co delta, KHONG cong vao NEED_TONG).
  backlogLocTongBcn: SnapshotBucket;
  // CHOT 2026-08-16 (lan 2): the "VIP/S.VIP chua GT >=24h" - KHAC B2B/NSKX/locTongBcn, nhanh nay
  // CO cong vao NEED_TONG (xem needGiaiTrinh.ts) nen tap id o day la TAP CON cua tonCanGiaiTrinh.
  // Field MOI NHAT cua BacklogBuckets - xem 3 diem tu-heal dung field nay lam co hieu o duoi.
  backlogVip24h: SnapshotBucket;
  // Nguon "chot cung" cho CAC COT TINH (khong delta) cua bang "Bao cao ton theo khu vuc" khi nhom
  // theo Khu vuc - xem KhuVucReportRow. Chi tinh cho khu_vuc (khong tinh cho tinh/doi_tac/hang/...,
  // giu dung tien le da chot voi chu he thong: "chi can ty le theo Khu vuc").
  khuVucReportRows: Record<string, KhuVucReportRow>;
}

export interface DailySnapshotPayload extends BacklogBuckets {
  thieuLinhKien: SnapshotBucket;
  caLap: SnapshotBucket;
  canKhaoSat: SnapshotBucket;
  doanhThuThang: number;
  // Tu 2026-11-08 (lib/chotTon.ts) so chot KHONG con kpis/pivot/revenue (khong phai so "ton") - route /kpis /pivot /revenue
  // thay vang thi tinh qua cachedReport. Snapshot cu van co.
  kpis?: DashboardKpisPayload;
  pivotByDim?: Record<string, TrendRow[]>;
  // true = pivotByDim.ky_thuat_vien da nhom theo KTV trien khai (2026-10-22). Snapshot cu (thieu) -> route /pivot tinh song
  // rieng dim KTV, tranh hien so theo tram cu toi het ngay.
  pivotKtvTrienKhai?: boolean;
  revenueByKhuVuc?: { totals: unknown; byDim: unknown[] };
  revenueByHang?: { totals: unknown; byDim: unknown[] };
  revenueByKtv?: { totals: unknown; byDim: unknown[] };
}

/** Suy role_variant tu vai_tro thuc te - "Giam sat" va "QC" co nhanh caLapWhere rieng (xem duoi), moi
 * vai_tro con lai (Admin/Viewer/TBP DVBH/TBP CSKH/CSKH/TN CSKH/KSNB Doi tac) dung chung 1 payload
 * "khac" (deu scope=null, deu thay ca_lap theo nhanh "ca hai") - chi khac o quyen xem doanh thu, cai
 * do gate rieng o read-side (getDailyReportWithDelta), khong can tach them scope_key. */
export function roleVariantOf(vaiTro: string | null | undefined): RoleVariant {
  if (vaiTro === "Giam sat") return "giam_sat";
  if (vaiTro === "QC") return "qc";
  return "khac";
}

/** scope_key on dinh cho 1 role_variant + khu vuc (chi co y nghia voi "giam_sat") - dung lam khoa
 * UNIQUE(ngay, scope_key) cua bang daily_snapshot. */
export function buildSnapshotScopeKey(roleVariant: RoleVariant, khuVucList: string[]): string {
  if (roleVariant === "giam_sat") return `giam_sat|${[...khuVucList].sort().join(",")}`;
  return `${roleVariant}|all`;
}

/** true neu bo loc dung ("khu_vuc"/"hang"/"thang"/"nhom_san_pham") la dung to hop MAC DINH ma
 * banner/Tong quat/Bao cao doanh thu hien khi moi mo trang (khong chon gi, thang hien tai) - CHI to
 * hop nay duoc phep doc tat qua daily_snapshot; moi to hop khac (nguoi dung tu doi filter, ke ca bo
 * loc Model moi CHOT 2026-08-12) van tinh song qua reportCache. */
export function isDefaultReportParams(params: { khu_vuc?: string; hang?: string; thang?: string; nhom_san_pham?: string; nganh?: string; tu_ngay?: string; den_ngay?: string }): boolean {
  return !params.tu_ngay && !params.den_ngay && !params.khu_vuc && !params.hang && !params.nhom_san_pham && !params.nganh && (!params.thang || params.thang === CURRENT_MONTH_VALUE);
}

/** Snapshot hom nay chua co bucket "canhBaoCap2" (the "CEO cần giải trình") - vd chot TRUOC khi Canh bao ton chot xong, hoac
 * truoc ban 2026-10-21 - thi bo sung ngay luc doc (boSungCap2VaoSnapshotHomNay ghi cho moi snapshot hom nay, chi 1 lan)
 * roi doc lai, thay vi cho cron gio. Chi chay khi da co snapshot Canh bao ton hom nay. */
async function damBaoBucketCeo<R extends { payload: string }>(db: D1Database, ngay: string, scopeKey: string, row: R | null): Promise<R | null> {
  if (!row || (JSON.parse(row.payload) as Partial<BacklogBuckets>).canhBaoCap2) return row;
  const coCanhBao = await db.prepare("SELECT 1 AS c FROM daily_snapshot WHERE ngay = ? AND scope_key = 'canh_bao_ton|all'").bind(ngay).first();
  if (!coCanhBao) return row;
  try {
    await boSungCap2VaoSnapshotHomNay(db);
  } catch (err) {
    console.error("damBaoBucketCeo: bo sung loi", err);
    return row;
  }
  return (
    (await db
      .prepare("SELECT generated_at, generated_by, payload FROM daily_snapshot WHERE ngay = ? AND scope_key = ?")
      .bind(ngay, scopeKey)
      .first<R>()) ?? row
  );
}

// Dung chung cho ca DailySnapshotPayload (scope theo vai_tro) LAN BacklogBuckets (scope theo 1
// khu_vuc bat ky, xem generateKhuVucBacklogSnapshots) - bang daily_snapshot chi luu JSON text, khong
// rang buoc shape theo scope_key namespace nao.
export async function upsertSnapshot(db: D1Database, ngay: string, scopeKey: string, generatedAt: string, generatedBy: string, payload: unknown): Promise<void> {
  await db
    .prepare(
      `INSERT INTO daily_snapshot (ngay, scope_key, generated_at, generated_by, payload) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(ngay, scope_key) DO UPDATE SET generated_at = excluded.generated_at, generated_by = excluded.generated_by, payload = excluded.payload`,
    )
    .bind(ngay, scopeKey, generatedAt, generatedBy, JSON.stringify(payload))
    .run();
}

export interface SnapshotForUser {
  generatedAt: string;
  generatedBy: string;
  payload: DailySnapshotPayload;
}

/** Doc snapshot 08:00 cua NGAY HOM NAY cho dung scope cua "user" - tu-heal (tinh+luu ngay tai cho)
 * neu chua co dong nao (lan dau trien khai, hoac Giam sat moi duoc gan khu vuc giua ngay) HOAC neu
 * dong da co nhung THIEU field moi (xem isStalePayload duoi day - phong khi 1 dong duoc sinh ra
 * TRUOC 1 lan deploy them field vao DailySnapshotPayload, vd them backlogXxx/tonCanGiaiTrinhByKhuVuc
 * cho Quan ly ton 2026-08-01: dong cu doc len thieu field, cac route doc thang field do se throw khi
 * gap object undefined - coi nhu CHUA CO snapshot hop le va tinh lai NGAY, tranh phai doi cron hom
 * sau hoac nguoi dung tu bam "Lam moi bao cao" moi het loi sau MOI lan deploy them field). Tra null
 * cho Giam sat CHUA duoc gan khu_vuc_phu_trach nao (khong co snapshot y nghia). Dung CHUNG cho ca
 * getDailyReportWithDelta (banner) lan cac route /kpis, /pivot, /revenue*, /cases/backlog-daily (bo
 * loc mac dinh). */
export async function getSnapshotForUser(db: D1Database, user: AppUser): Promise<SnapshotForUser | null> {
  const roleVariant = roleVariantOf(user.vai_tro);
  const isGiamSat = roleVariant === "giam_sat";
  const khuVucList = isGiamSat ? user.khu_vuc_phu_trach : [];
  if (isGiamSat && khuVucList.length === 0) return null;

  const ngay = getVnDateStr();
  const scopeKey = buildSnapshotScopeKey(roleVariant, khuVucList);

  let row = await db
    .prepare("SELECT generated_at, generated_by, payload FROM daily_snapshot WHERE ngay = ? AND scope_key = ?")
    .bind(ngay, scopeKey)
    .first<{ generated_at: string; generated_by: string; payload: string }>();
  row = await damBaoBucketCeo(db, ngay, scopeKey, row);

  // "backlogVip24h" la field moi nhat duoc them (the "VIP/S.VIP chua GT >=24h", 2026-08-16) - dung
  // lam co hieu "payload du field hien tai chua". Chi can kiem tra field MOI NHAT vi payload luon
  // duoc GHI DE nguyen khoi (khong merge tung phan) moi lan generate, nen field cu hon chac chan co
  // mat neu field moi nhat co mat. QUAN TRONG: MOI lan them field moi vao BacklogBuckets/
  // DailySnapshotPayload, PHAI cap nhat lai ten field o CA 3 cho kiem tra nay (xem
  // getBacklogBucketsForKhuVuc/getBacklogDailyForKhuVuc ben duoi) - neu quen, snapshot cu (sinh TRUOC
  // luc them field) se bi coi la "du field" oan, lam cac ham doc field moi (vd resolvedOf() trong
  // computeBacklogDeltaPayload) nem loi "Cannot read properties of undefined" khi doc phai field
  // khong ton tai trong payload cu - da xay ra thuc te 2026-08-12 (backlogLocTongBcn) lam "Bao cao ton
  // theo khu vuc" hien trong khong 1 dong nao (khuVucStats bi disable khi showDailyCols nhung
  // backlogDaily lai loi ngam, khong co du lieu nao thay the).
  if (row && !(JSON.parse(row.payload) as Partial<DailySnapshotPayload>).backlogVip24h) {
    row = null;
  }

  if (!row) {
    const generatedAt = nowVN();
    // 1 lan doc (lib/chotTon.ts). Truoc 07:30 chi tinh, KHONG luu (du lieu chua qua dot import sang - cron 07:30 se chot).
    const payload = await tinhPayloadMotScope(db, roleVariant, khuVucList);
    if (duocLuuSoTuTinh()) await upsertSnapshot(db, ngay, scopeKey, generatedAt, "auto", payload);
    row = { generated_at: generatedAt, generated_by: "auto", payload: JSON.stringify(payload) };
  }

  return { generatedAt: row.generated_at, generatedBy: row.generated_by, payload: JSON.parse(row.payload) };
}

const SNAPSHOT_DOC_TOI_DA_MS = 8000;

/** Ban "an toan" cua getSnapshotForUser cho cac GET bao cao mac dinh (Tong quat /kpis + /pivot, Bao cao doanh thu) - sua
 * 2026-11-06 "Tong quat chon Thang hien tai khong load": khi hom nay chua co so chot cua pham vi nguoi xem (vd cron 08:00
 * dinh "D1 DB is overloaded" - buoc chot da boc try/catch nen loi bi nuot), getSnapshotForUser tinh lai CA payload ngay
 * trong request; buoc nang do loi/treo thi ca trang hien 0. Gio: loi hoac qua SNAPSHOT_DOC_TOI_DA_MS -> tra null de route
 * tinh song qua cachedReport (dung duong cua bo loc thang cu the). Lan tinh dang chay van duoc giu qua waitUntil de ghi
 * xong so chot cho lan sau. */
export async function getSnapshotForUserAnToan(
  db: D1Database,
  user: AppUser,
  waitUntil?: (p: Promise<unknown>) => void,
): Promise<SnapshotForUser | null> {
  const p = getSnapshotForUser(db, user);
  const daBat = p.catch((err) => {
    console.error("getSnapshotForUserAnToan: doc so chot loi, tinh song", err instanceof Error ? err.message : String(err));
    return null;
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const hetGio = new Promise<"het_gio">((resolve) => {
    timer = setTimeout(() => resolve("het_gio"), SNAPSHOT_DOC_TOI_DA_MS);
  });
  const kq = await Promise.race([daBat, hetGio]);
  if (timer) clearTimeout(timer);
  if (kq === "het_gio") {
    console.error("getSnapshotForUserAnToan: doc so chot qua", SNAPSHOT_DOC_TOI_DA_MS, "ms, tinh song");
    waitUntil?.(daBat);
    return null;
  }
  return kq;
}

// D1 gioi han DUNG 100 tham so bind/cau lenh (xem developers.cloudflare.com/d1/platform/limits/,
// giong chu thich CHUNK_SIZE_SERI o lib/caLapRefresh.ts - loi that da gap production 2026-07-29).
// Chunk id can chua them 1-2 bind "since" (caLap nhanh "khac" can ca ngay_giai_trinh LAN ngay_qc) nen
// de 98 (khong phai 100) cho chac chan khong vuot, du o nhanh nao.
const ID_CHUNK_SIZE = 98;

/** Dem so case_id (trong "ids") co dong log moi hon "since" trong 1 bang - dung lam "da xu ly trong
 * ngay" cho 1 bucket. "tsCondSql" la dieu kien tren cot ngay (vd "ngay_giai_trinh > ?"), co the la
 * OR nhieu cot (vd ca_lap nhanh "khac" phai xet ca ngay_giai_trinh LAN ngay_qc - xem caLap.ts 2 route
 * /gs va /qc ghi 2 cot thoi gian khac nhau) nen nhan "sinceBinds" rieng thay vi co dinh 1 gia tri.
 * Chia "ids" thanh nhieu chunk ID_CHUNK_SIZE roi cong don - moi chunk la 1 tap con case_id RIENG
 * BIET cua "ids" (von da khong trung lap, la case_dvbh.id) nen cong tong cac COUNT(DISTINCT) tung
 * chunk khong bi dem trung. */
async function countResolved(db: D1Database, table: string, tsCondSql: string, ids: string[], sinceBinds: string[]): Promise<number> {
  let total = 0;
  for (let i = 0; i < ids.length; i += ID_CHUNK_SIZE) {
    const chunk = ids.slice(i, i + ID_CHUNK_SIZE);
    const placeholders = chunk.map(() => "?").join(", ");
    const row = await db
      .prepare(`SELECT COUNT(DISTINCT case_id) as n FROM ${table} WHERE case_id IN (${placeholders}) AND (${tsCondSql})`)
      .bind(...chunk, ...sinceBinds)
      .first<{ n: number }>();
    total += row?.n ?? 0;
  }
  return total;
}

export interface DailyReportBucketResult {
  baseline: number;
  resolved: number;
  remaining: number;
}

export interface DailyReportWithDeltaPayload {
  scope: "khu_vuc" | "toan_he_thong";
  khuVucList: string[];
  generatedAt: string;
  generatedBy: string;
  tonCanGiaiTrinh: DailyReportBucketResult;
  thieuLinhKien: DailyReportBucketResult;
  caLap: DailyReportBucketResult;
  canKhaoSat: DailyReportBucketResult;
  doanhThuThang: number | null;
}

const EMPTY_BUCKET: DailyReportBucketResult = { baseline: 0, resolved: 0, remaining: 0 };

function toResult(base: SnapshotBucket, resolved: number): DailyReportBucketResult {
  return { baseline: base.count, resolved, remaining: base.count - resolved };
}

/** Ham GOI TU dashboard.ts (route GET /api/dashboard/daily-report) - doc snapshot qua
 * getSnapshotForUser() (tu-heal san), roi doi chieu voi log MOI HON moc snapshot de ra "da xu ly
 * trong ngay" cho 4 bucket. Doanh thu KHONG co delta (chi doi qua import, khong doi qua thao tac
 * nguoi dung trong ngay) - dong bang nguyen so, chi gate hien/an theo canViewRevenue cua NGUOI DANG
 * XEM (khac scope_key luu san, vi 1 snapshot "khac" co the duoc doc boi ca vai tro thay duoc doanh
 * thu lan khong). */
export async function getDailyReportWithDelta(db: D1Database, user: AppUser): Promise<DailyReportWithDeltaPayload> {
  const roleVariant = roleVariantOf(user.vai_tro);
  const isGiamSat = roleVariant === "giam_sat";
  const khuVucList = isGiamSat ? user.khu_vuc_phu_trach : [];
  // CHOT 2026-08-01: doi tu ROLES_XEM_TOAN_BO sang hasModule() de khop dung quyen vao module "Bao
  // cao doanh thu" (truoc day thieu "Giam sat" o day du revenue.ts van cho Giam sat vao module -
  // hasModule() gom dung ca 2 phia tu 1 nguon).
  const canViewRevenue = hasModule(user, "revenue");

  const snap = await getSnapshotForUser(db, user);
  if (!snap) {
    return {
      scope: "khu_vuc",
      khuVucList: [],
      generatedAt: nowVN(),
      generatedBy: "auto",
      tonCanGiaiTrinh: EMPTY_BUCKET,
      thieuLinhKien: EMPTY_BUCKET,
      caLap: EMPTY_BUCKET,
      canKhaoSat: EMPTY_BUCKET,
      doanhThuThang: canViewRevenue ? 0 : null,
    };
  }

  const { payload: snapshot, generatedAt, generatedBy } = snap;
  const since = generatedAt;

  const caLapTsCond = roleVariant === "giam_sat" ? "ngay_giai_trinh > ?" : roleVariant === "qc" ? "ngay_qc > ?" : "(ngay_giai_trinh > ? OR ngay_qc > ?)";
  const caLapBinds = roleVariant === "khac" ? [since, since] : [since];

  const [daGt, caLapResolved, khaoSatResolved] = await Promise.all([
    layCaDaGiaiTrinhSau(db, since),
    countResolved(db, "giai_trinh_lap", caLapTsCond, snapshot.caLap.ids, caLapBinds),
    countResolved(db, "vi_pham", "ngay_ghi_nhan > ?", snapshot.canKhaoSat.ids, [since]),
  ]);

  const tonResolved = demDaGiaiTrinh(daGt, snapshot.tonCanGiaiTrinh.ids);
  const linhKienResolved = demDaGiaiTrinh(daGt, snapshot.thieuLinhKien.ids);

  return {
    scope: isGiamSat ? "khu_vuc" : "toan_he_thong",
    khuVucList,
    generatedAt,
    generatedBy,
    tonCanGiaiTrinh: toResult(snapshot.tonCanGiaiTrinh, tonResolved),
    thieuLinhKien: toResult(snapshot.thieuLinhKien, linhKienResolved),
    caLap: toResult(snapshot.caLap, caLapResolved),
    canKhaoSat: toResult(snapshot.canKhaoSat, khaoSatResolved),
    doanhThuThang: canViewRevenue ? snapshot.doanhThuThang : null,
  };
}

export interface BacklogDailyPayload {
  generatedAt: string;
  generatedBy: string;
  tongTon: DailyReportBucketResult;
  tren3: number;
  tren5: number;
  tren7: number;
  tren14: number;
  canGiaiTrinh: {
    tong: DailyReportBucketResult;
    loKeHoach: DailyReportBucketResult;
    taiGiaiTrinh: DailyReportBucketResult;
    chuaGt3NgayDmx: DailyReportBucketResult;
    chuaGt5Ngay: DailyReportBucketResult;
    dieuHoa: DailyReportBucketResult;
    loKeHoachDmx5: DailyReportBucketResult;
    loKeHoach14: DailyReportBucketResult;
    taiGiaiTrinhDmx5: DailyReportBucketResult;
    taiGiaiTrinh14: DailyReportBucketResult;
    // CHOT 2026-08-01: "2 chi tieu phu" - khong cong vao "tong" (xem NEED_TONG), nhung van dong bang/
    // co delta nhu cac nhanh con lai thay vi doc song qua /cases/counts nhu truoc.
    b2b: DailyReportBucketResult;
    nskx: DailyReportBucketResult;
    // CHOT 2026-08-12: chi tieu phu moi "Loc tong, BCN >1 ngay" - cung kieu b2b/nskx.
    locTongBcn: DailyReportBucketResult;
    // CHOT 2026-08-16 (lan 2): "VIP/S.VIP chua GT >=24h" - KHAC b2b/nskx/locTongBcn, nhanh nay CO
    // cong vao "tong" o tren (xem NEED_TONG), van dong bang/co delta rieng nhu cac nhanh khac de
    // hien duoc StatCard rieng + click-drill-down dung tap id da chot.
    vip24h: DailyReportBucketResult;
    // CHOT 2026-10-21: "CEO cần giải trình" - ca Canh bao ton cap 2 (da gop vao "tong"), giai trinh moi ngay.
    ceo: DailyReportBucketResult;
  };
  byKhuVuc: Record<string, DailyReportBucketResult>;
  // Cot tinh (khong delta) cho bang "Bao cao ton theo khu vuc" khi nhom theo Khu vuc - xem
  // KhuVucReportRow trong computeBacklogBuckets().
  khuVucRows: Record<string, KhuVucReportRow>;
  // CHOT 2026-08-03: "Can giai trinh (tong luy ke)" / "Da giai trinh (trong thang)" - cong don SUM
  // theo TUNG NGAY tu giai_trinh_daily_log (chot 17h30, migration 0040) tu ngay 01 thang nay den hom
  // nay, theo khu_vuc. MOI ngay la 1 baseline rieng nen 1 ca con ton nhieu ngay lien tiep se duoc dem
  // NHIEU LAN (dung y "tong khoi luong phat sinh moi ngay cong don", KHONG phai "so ca khac nhau
  // trong thang" - da xac nhan voi chu he thong). Chi co y nghia khi nhom theo Khu vuc (log KHONG luu
  // theo Tinh/Doi tac/Hang/...).
  byKhuVucMonthly: Record<string, { canGiaiTrinhLuyKe: number; daGiaiTrinhThang: number }>;
}

// "Ngay loai tru" khoi luy ke/ty le giai trinh thang (CHOT 2026-08-03, xem migration
// 0046_giai_trinh_exclude_ngay.sql) - 2 nguon: (1) MOI Chu nhat, quy tac cung khong luu DB, tinh qua
// getUTCDay() tren "YYYY-MM-DD" (an toan vi day la ngay lich thuan, khong gio - khong lech mui gio);
// (2) danh sach settings_giai_trinh_exclude_ngay do Admin them tay, khu_vuc = '__ALL__' nghia la loai
// tru CA HE THONG ngay do. Dung chung cho ca vong lap cong SUM tu giai_trinh_daily_log LAN nhanh
// "hom nay chua chot, cong gia tri song" trong computeBacklogDeltaPayload ben duoi.
function buildNgayExcludedChecker(exclusionRows: { ngay: string; khu_vuc: string }[]): (ngay: string, khuVuc: string) => boolean {
  const manualSet = new Set(exclusionRows.map((r) => `${r.ngay}|${r.khu_vuc}`));
  const allSet = new Set(exclusionRows.filter((r) => r.khu_vuc === "__ALL__").map((r) => r.ngay));
  return (ngay: string, khuVuc: string) => {
    const isSunday = new Date(`${ngay}T00:00:00Z`).getUTCDay() === 0;
    return isSunday || allSet.has(ngay) || manualSet.has(`${ngay}|${khuVuc}`);
  };
}

/** Dung chung boi getBacklogDailyWithDelta (scope theo vai_tro) LAN getBacklogDailyForKhuVuc (scope
 * theo 1 khu_vuc bat ky nguoi dung tu loc) - tinh delta "da xu ly trong ngay" cho tat ca bucket cua
 * Quan ly ton tu 1 "BacklogBuckets" baseline + moc "generatedAt" da co san (khong quan tam baseline
 * do lay tu dau). */
async function computeBacklogDeltaPayload(
  db: D1Database,
  s: BacklogBuckets,
  generatedAt: string,
  generatedBy: string,
  // BAT BUOC truyen dung 1 khu_vuc khi ham nay duoc goi RIENG cho 1 khu_vuc (getBacklogDailyForKhuVuc)
  // roi merge nhieu payload lai (mergeBacklogDailyPayloads, Object.assign theo khoa khu_vuc) - neu
  // khong loc, moi lan goi se doc + tra ve ca "byKhuVucMonthly" cua TAT CA khu_vuc (khong chi khu_vuc
  // dang xu ly), khien lan goi SAU GHI DE mat phan "cong them hom nay" cua khu_vuc TRUOC do (da xay ra
  // thuc te, chu he thong phat hien qua so "Da giai trinh (trong thang)" thap bat thuong hon ca
  // "Da giai trinh (trong ngay)" cung dong). undefined = khong loc (dung cho getBacklogDailyWithDelta,
  // "s" da la toan he thong nen khong co nguy co ghi de cheo).
  khuVucFilter?: string,
): Promise<BacklogDailyPayload> {
  const since = generatedAt;
  // 1 cau lay tap ca co giai trinh sau moc (truoc day ~17 bucket x lo 98 id, moi lan mo man hang chuc cau).
  const daGt = await layCaDaGiaiTrinhSau(db, since);
  const resolvedOf = async (bucket: SnapshotBucket) => demDaGiaiTrinh(daGt, bucket.ids);

  const khuVucEntries = Object.entries(s.tonCanGiaiTrinhByKhuVuc);

  const [
    tongResolved,
    tonCanGiaiTrinhResolved,
    loKeHoachResolved,
    taiGiaiTrinhResolved,
    chuaGt3Resolved,
    chuaGt5Resolved,
    dieuHoaResolved,
    loKeHoachDmx5Resolved,
    loKeHoach14Resolved,
    taiGiaiTrinhDmx5Resolved,
    taiGiaiTrinh14Resolved,
    b2bResolved,
    nskxResolved,
    locTongBcnResolved,
    vip24hResolved,
    ceoResolved,
    khuVucResolvedList,
  ] = await Promise.all([
    resolvedOf(s.backlogTongTon),
    resolvedOf(s.tonCanGiaiTrinh),
    resolvedOf(s.backlogLoKeHoach),
    resolvedOf(s.backlogTaiGiaiTrinh),
    resolvedOf(s.backlogChuaGt3NgayDmx),
    resolvedOf(s.backlogChuaGt5Ngay),
    resolvedOf(s.backlogDieuHoa1Ngay),
    resolvedOf(s.backlogLoKeHoachDmx5),
    resolvedOf(s.backlogLoKeHoach14),
    resolvedOf(s.backlogTaiGiaiTrinhDmx5),
    resolvedOf(s.backlogTaiGiaiTrinh14),
    resolvedOf(s.backlogB2b),
    resolvedOf(s.backlogNskx),
    resolvedOf(s.backlogLocTongBcn),
    resolvedOf(s.backlogVip24h),
    resolvedOf(s.canhBaoCap2 ?? { ids: [], count: 0 }),
    Promise.all(khuVucEntries.map(([, bucket]) => resolvedOf(bucket))),
  ]);

  // "Can giai trinh (tong luy ke)" / "Da giai trinh (trong thang)" - doc giai_trinh_daily_log tu ngay
  // 01 thang nay den hom nay (xem giai thich o BacklogDailyPayload.byKhuVucMonthly). Hom nay CHUA co
  // dong log (truoc 17h30, hoac cron 17h30 chua chay) thi cong them baseline/resolved TINH SONG cua
  // hom nay vao 2 tong luy ke - da xac nhan voi chu he thong: truoc 17h30 "Da giai trinh (trong ngay)"
  // van tinh song nhu cu, sau 17h30 moi khop dung so da chot (khong doi nua).
  const today = getVnDateStr();
  const monthStart = `${today.slice(0, 7)}-01`;
  const [{ results: monthLogRows }, { results: exclusionRows }] = await Promise.all([
    db
      .prepare(
        `SELECT ngay, khu_vuc, can_giai_trinh, da_giai_trinh FROM giai_trinh_daily_log WHERE ngay >= ? AND ngay <= ?${
          khuVucFilter ? " AND khu_vuc = ?" : ""
        }`,
      )
      .bind(monthStart, today, ...(khuVucFilter ? [khuVucFilter] : []))
      .all<{ ngay: string; khu_vuc: string; can_giai_trinh: number; da_giai_trinh: number }>(),
    db
      .prepare(`SELECT ngay, khu_vuc FROM settings_giai_trinh_exclude_ngay WHERE ngay >= ? AND ngay <= ?`)
      .bind(monthStart, today)
      .all<{ ngay: string; khu_vuc: string }>(),
  ]);
  // Dong "Tất cả khu vực" chi ap cho nuoc dang chot / xem (2026-11-25) - giai_trinh_daily_log da la ban sao theo nuoc.
  const isNgayExcluded = buildNgayExcludedChecker(locLoaiTruTheoNuoc(exclusionRows, quocGiaCua(db)));

  const byKhuVucMonthly: Record<string, { canGiaiTrinhLuyKe: number; daGiaiTrinhThang: number }> = {};
  const todayFrozenResolved = new Map<string, number>(); // khu_vuc -> da_giai_trinh DA CHOT cua hom nay (neu co)
  for (const r of monthLogRows) {
    if (isNgayExcluded(r.ngay, r.khu_vuc)) {
      if (r.ngay === today) todayFrozenResolved.set(r.khu_vuc, r.da_giai_trinh);
      continue;
    }
    const acc = byKhuVucMonthly[r.khu_vuc] ?? { canGiaiTrinhLuyKe: 0, daGiaiTrinhThang: 0 };
    acc.canGiaiTrinhLuyKe += r.can_giai_trinh;
    acc.daGiaiTrinhThang += r.da_giai_trinh;
    byKhuVucMonthly[r.khu_vuc] = acc;
    if (r.ngay === today) todayFrozenResolved.set(r.khu_vuc, r.da_giai_trinh);
  }

  const byKhuVuc: Record<string, DailyReportBucketResult> = {};
  khuVucEntries.forEach(([kv, bucket], i) => {
    const liveResolved = khuVucResolvedList[i];
    const frozenResolved = todayFrozenResolved.get(kv);
    byKhuVuc[kv] = toResult(bucket, frozenResolved ?? liveResolved);

    if (frozenResolved === undefined && !isNgayExcluded(today, kv)) {
      const acc = byKhuVucMonthly[kv] ?? { canGiaiTrinhLuyKe: 0, daGiaiTrinhThang: 0 };
      acc.canGiaiTrinhLuyKe += bucket.count;
      acc.daGiaiTrinhThang += liveResolved;
      byKhuVucMonthly[kv] = acc;
    }
  });

  return {
    generatedAt,
    generatedBy,
    tongTon: toResult(s.backlogTongTon, tongResolved),
    tren3: s.backlogTren3,
    tren5: s.backlogTren5,
    tren7: s.backlogTren7,
    tren14: s.backlogTren14,
    canGiaiTrinh: {
      tong: toResult(s.tonCanGiaiTrinh, tonCanGiaiTrinhResolved),
      loKeHoach: toResult(s.backlogLoKeHoach, loKeHoachResolved),
      taiGiaiTrinh: toResult(s.backlogTaiGiaiTrinh, taiGiaiTrinhResolved),
      chuaGt3NgayDmx: toResult(s.backlogChuaGt3NgayDmx, chuaGt3Resolved),
      chuaGt5Ngay: toResult(s.backlogChuaGt5Ngay, chuaGt5Resolved),
      dieuHoa: toResult(s.backlogDieuHoa1Ngay, dieuHoaResolved),
      loKeHoachDmx5: toResult(s.backlogLoKeHoachDmx5, loKeHoachDmx5Resolved),
      loKeHoach14: toResult(s.backlogLoKeHoach14, loKeHoach14Resolved),
      taiGiaiTrinhDmx5: toResult(s.backlogTaiGiaiTrinhDmx5, taiGiaiTrinhDmx5Resolved),
      taiGiaiTrinh14: toResult(s.backlogTaiGiaiTrinh14, taiGiaiTrinh14Resolved),
      b2b: toResult(s.backlogB2b, b2bResolved),
      nskx: toResult(s.backlogNskx, nskxResolved),
      locTongBcn: toResult(s.backlogLocTongBcn, locTongBcnResolved),
      vip24h: toResult(s.backlogVip24h, vip24hResolved),
      ceo: toResult(s.canhBaoCap2 ?? { ids: [], count: 0 }, ceoResolved),
    },
    byKhuVuc,
    khuVucRows: s.khuVucReportRows,
    byKhuVucMonthly,
  };
}

/** Ham GOI TU cases.ts (route GET /api/cases/backlog-daily, KHONG kem "khu_vuc") - CHI dung khi
 * Quan ly ton KHONG co bo loc phu nao dang bat (xem isFrozenEligible o frontend) - doc CUNG 1
 * snapshot 08:00 voi banner Tong quat (tai dung getSnapshotForUser(), khong tinh rieng). Tra null
 * neu khong co snapshot y nghia (Giam sat chua gan khu vuc). */
export async function getBacklogDailyWithDelta(db: D1Database, user: AppUser): Promise<BacklogDailyPayload | null> {
  const snap = await getSnapshotForUser(db, user);
  if (!snap) return null;
  return computeBacklogDeltaPayload(db, snap.payload, snap.generatedAt, snap.generatedBy);
}

// Tra ca "generatedAt" cung buckets (khac ban truoc chi tra BacklogBuckets) - getBacklogSnapshotIds
// BAT BUOC dung dung "generatedAt" nay lam "since" khi loc theo khu_vuc, khong duoc dung generatedAt
// cua snapshot theo vai_tro (getSnapshotForUser) - 2 snapshot nay tinh o 2 nhanh cron khac nhau
// (generateDailySnapshot vs generateKhuVucBacklogSnapshots), generated_at co the lech nhau vai giay
// toi vai chuc giay. Neu dung lech "since", cases.ts GET "/" (drill-down "Danh sach chi tiet") se dem
// case "da giai trinh" khac voi so "remaining" hien tren StatCard (bug: chu he thong bao "Tong can
// giai trinh" 1 nhung danh sach hien 2 dong) - moi giai trinh duoc ghi trong khoang lech giua 2 moc
// generated_at se bi tinh KHONG NHAT QUAN giua 2 noi.
export async function getBacklogBucketsForKhuVuc(db: D1Database, khuVuc: string): Promise<{ buckets: BacklogBuckets; generatedAt: string }> {
  const ngay = getVnDateStr();
  const scopeKey = buildKhuVucFilterScopeKey(khuVuc);

  let row = await db
    .prepare("SELECT generated_at, generated_by, payload FROM daily_snapshot WHERE ngay = ? AND scope_key = ?")
    .bind(ngay, scopeKey)
    .first<{ generated_at: string; generated_by: string; payload: string }>();
  row = await damBaoBucketCeo(db, ngay, scopeKey, row);

  // "backlogVip24h" - field MOI NHAT cua BacklogBuckets, xem chu thich day du o getSnapshotForUser().
  if (row && !(JSON.parse(row.payload) as Partial<BacklogBuckets>).backlogVip24h) {
    row = null;
  }

  if (row) {
    return { buckets: JSON.parse(row.payload), generatedAt: row.generated_at };
  } else {
    const generatedAt = nowVN();
    const buckets = await tinhBacklogMotKhuVuc(db, khuVuc);
    if (duocLuuSoTuTinh()) await upsertSnapshot(db, ngay, scopeKey, generatedAt, "auto", buckets);
    return { buckets, generatedAt };
  }
}

/** Tra dung tap ID da chot luc 08:00 cho drill-down cua Quan ly ton, KEM "since" (generatedAt cua
 * DUNG snapshot da sinh ra tap ID do) - cases.ts GET "/" phai dung "since" nay (khong phai
 * getSnapshotForUser rieng) de loc "da giai trinh sau moc dong bang", neu khong 2 con so (StatCard
 * "remaining" vs so dong danh sach) se lech nhau xem chu thich o getBacklogBucketsForKhuVuc().
 * Ho tro ca khi loc theo khu vuc, nhom khu vuc QLDVBH, hoac mac dinh.
 *
 * "sinceByKhuVuc" (CHOT 2026-08-12, fix tiep bug so lieu lech khi loc "Tat ca DVBH"): nhom
 * QLDVBH gom NHIEU snapshot rieng (1 snapshot/khu_vuc, xem getBacklogBucketsForKhuVuc) - BINH
 * THUONG deu chung 1 generatedAt (cung 1 lan chay generateKhuVucBacklogSnapshots), nhung KHONG
 * PHAI luon dung: 1 khu_vuc MOI xuat hien lan dau trong ngay (import moi thang do) se chua co dong
 * snapshot hom nay, tu-heal rieng le tai thoi diem request DAU TIEN cham toi no - generatedAt cua
 * rieng khu_vuc do co the SAU nhieu gio so voi cac khu_vuc con lai trong nhom. Truoc day ham nay
 * chi tra 1 "since" DUY NHAT (lay tu khu_vuc DAU TIEN doc duoc, thu tu SELECT DISTINCT khong dam
 * bao on dinh) va dung CHUNG cho toan bo ID cua ca nhom - neu khu_vuc tu-heal rieng khong phai la
 * khu_vuc dau tien, cac ca THUOC KHU_VUC DO trong danh sach drill-down se bi loc theo since SAI
 * (cua khu_vuc khac), lam so dong danh sach lech voi StatCard "remaining" (von tinh dung tung
 * khu_vuc qua getBacklogDailyForKhuVucGroup). Tra them map "sinceByKhuVuc" (rong tru nhanh QLDVBH)
 * de cases.ts loc CHINH XAC tung dong theo DUNG since cua khu_vuc dong do. */
export async function getBacklogSnapshotIds(
  db: D1Database,
  user: AppUser,
  khuVucFilter: string | undefined,
  category: string,
  scope: string[] | null,
): Promise<{ ids: string[]; since: string; sinceByKhuVuc: Record<string, string>; perKhuVuc: boolean } | null> {
  let bucketsList: BacklogBuckets[] = [];
  let since: string | null = null;
  const sinceByKhuVuc: Record<string, string> = {};

  const laNhieuKhuVuc = !!khuVucFilter && khuVucFilter !== QLDVBH_FILTER_VALUE && khuVucFilter.includes(",");
  if (khuVucFilter === QLDVBH_FILTER_VALUE || laNhieuKhuVuc) {
    // Nhóm các khu vực QLDVBH, hoặc (CHOT 2026-10-20) nhiều khu vực lẻ người dùng tự chọn - cùng cách cộng snapshot
    // riêng từng khu vực như GET /cases/backlog-daily.
    let list: string[];
    if (laNhieuKhuVuc) {
      list = [...new Set(khuVucFilter.split(",").map((v) => v.trim()).filter(Boolean))];
    } else {
      list = await layKhuVucQldvbh(db);
    }
    // Loc theo DUNG scopeByKhuVuc nhu route /backlog-daily (StatCard) - truoc day chi loc Giam sat theo
    // khu_vuc_phu_trach, lech voi StatCard khi co khu_vuc_duoc_xem hoac vai tro khac co pham vi.
    if (scope !== null) list = list.filter((kv) => scope.includes(kv));
    for (const kv of list) {
      const { buckets, generatedAt } = await getBacklogBucketsForKhuVuc(db, kv);
      bucketsList.push(buckets);
      sinceByKhuVuc[kv] = generatedAt;
      if (since === null) since = generatedAt;
    }
  } else if (khuVucFilter && khuVucFilter !== QLDVBH_FILTER_VALUE && !khuVucFilter.includes(",")) {
    // Một khu vực đơn lẻ
    const { buckets, generatedAt } = await getBacklogBucketsForKhuVuc(db, khuVucFilter);
    bucketsList.push(buckets);
    since = generatedAt;
  } else {
    // Snapshot mặc định theo phạm vi phân quyền của user - 1 dong snapshot DUY NHAT (du co the gom
    // nhieu khu_vuc thuc te trong "khuVucList" cua no), nen KHONG can granularity theo tung
    // khu_vuc - moi ID deu dung chung dung 1 "since" nay.
    const snap = await getSnapshotForUser(db, user);
    if (!snap) return null;
    bucketsList.push(snap.payload);
    since = snap.generatedAt;
  }

  // Gom và lọc trùng tất cả case_id từ các buckets
  const allIds = new Set<string>();
  for (const b of bucketsList) {
    const buckets: Record<string, SnapshotBucket> = {
      tong: b.tonCanGiaiTrinh,
      // v1.808: the "Đã giải trình hôm nay" (o Tong ton hien tai) dem tren backlogTongTon - danh sach phai lay dung tap nay.
      tong_ton: b.backlogTongTon,
      lo_ke_hoach: b.backlogLoKeHoach,
      tai_giai_trinh: b.backlogTaiGiaiTrinh,
      dmx_chua_gt_3_ngay: b.backlogChuaGt3NgayDmx,
      chua_gt_5_ngay: b.backlogChuaGt5Ngay,
      dieu_hoa: b.backlogDieuHoa1Ngay,
      lo_ke_hoach_dmx_5: b.backlogLoKeHoachDmx5,
      lo_ke_hoach_14: b.backlogLoKeHoach14,
      tai_giai_trinh_dmx_5: b.backlogTaiGiaiTrinhDmx5,
      tai_giai_trinh_14: b.backlogTaiGiaiTrinh14,
      b2b: b.backlogB2b,
      nskx: b.backlogNskx,
      loc_tong_bcn: b.backlogLocTongBcn,
      vip_24h: b.backlogVip24h,
      ceo: b.canhBaoCap2 ?? { ids: [], count: 0 },
    };
    const bucket = buckets[category];
    if (bucket && bucket.ids) {
      for (const id of bucket.ids) {
        allIds.add(id);
      }
    }
  }

  // perKhuVuc: tap ID lay tu snapshot RIENG theo khu_vuc (1 khu_vuc hoac nhom QLDVBH) - da gioi han
  // dung khu_vuc TAI THOI DIEM 08:00, route khong duoc loc lai theo khu_vuc HIEN TAI (xem cases.ts).
  return { ids: Array.from(allIds), since: since as string, sinceByKhuVuc, perKhuVuc: !!khuVucFilter };
}

/** scope_key on dinh cho snapshot Quan ly ton loc theo DUNG 1 khu_vuc bat ky (khong gan voi
 * vai_tro/khu_vuc_phu_trach nhu buildSnapshotScopeKey - day la khi nguoi dung TU CHON 1 khu_vuc o bo
 * loc, xem BacklogModule.tsx isSingleKhuVucOnly). Namespace rieng "khu-vuc-loc|" de khong dung do voi
 * "giam_sat|"/"khac|all"/"qc|all" da co. */
export function buildKhuVucFilterScopeKey(khuVuc: string): string {
  return `khu-vuc-loc|${khuVuc}`;
}

/** Ham GOI TU cases.ts (route GET /api/cases/backlog-daily?khu_vuc=...) - doc/tu-heal snapshot Quan
 * ly ton cho DUNG 1 khu_vuc (nguoi dung loc dung 1 khu_vuc, khong loc gi khac them - xem
 * isSingleKhuVucOnly o frontend). KHONG kiem tra quyen xem o day (ham nay khong biet gi ve user) -
 * route PHAI tu kiem tra qua scopeByKhuVuc TRUOC khi goi ham nay. */
export async function getBacklogDailyForKhuVuc(db: D1Database, khuVuc: string): Promise<BacklogDailyPayload> {
  const ngay = getVnDateStr();
  const scopeKey = buildKhuVucFilterScopeKey(khuVuc);

  let row = await db
    .prepare("SELECT generated_at, generated_by, payload FROM daily_snapshot WHERE ngay = ? AND scope_key = ?")
    .bind(ngay, scopeKey)
    .first<{ generated_at: string; generated_by: string; payload: string }>();
  row = await damBaoBucketCeo(db, ngay, scopeKey, row);

  // "backlogVip24h" - field MOI NHAT cua BacklogBuckets, xem chu thich day du o getSnapshotForUser().
  if (row && !(JSON.parse(row.payload) as Partial<BacklogBuckets>).backlogVip24h) {
    row = null;
  }

  let buckets: BacklogBuckets;
  let generatedAt: string;
  let generatedBy: string;
  if (row) {
    buckets = JSON.parse(row.payload);
    generatedAt = row.generated_at;
    generatedBy = row.generated_by;
  } else {
    generatedAt = nowVN();
    generatedBy = "auto";
    buckets = await tinhBacklogMotKhuVuc(db, khuVuc);
    if (duocLuuSoTuTinh()) await upsertSnapshot(db, ngay, scopeKey, generatedAt, generatedBy, buckets);
  }

  return computeBacklogDeltaPayload(db, buckets, generatedAt, generatedBy, khuVuc);
}

function sumDailyReportBucket(list: DailyReportBucketResult[]): DailyReportBucketResult {
  return list.reduce(
    (acc, b) => ({ baseline: acc.baseline + b.baseline, resolved: acc.resolved + b.resolved, remaining: acc.remaining + b.remaining }),
    { baseline: 0, resolved: 0, remaining: 0 },
  );
}

/** Cong don nhieu BacklogDailyPayload (moi cai ung voi DUNG 1 khu_vuc rieng le, tu
 * getBacklogDailyForKhuVuc) thanh 1 payload GOP - dung khi nguoi dung loc theo gia tri ao
 * QLDVBH_FILTER_VALUE ("Tat ca DVBH") thay vi 1 khu_vuc don le (CHOT 2026-08-01, chu he thong phat
 * hien "Tat ca DVBH" truoc do bi roi ve so song vi khong khop dieu kien isSingleKhuVucOnly). Tai su
 * dung snapshot da co san cho TUNG khu_vuc thanh vien (khong tinh song) - "Dau ngay/Da xu ly" cua ca
 * nhom = TONG cua tung khu_vuc thanh vien (khong phai tinh lai tu dau). generatedAt/By lay tu payload
 * DAU TIEN trong danh sach (thuong giong het nhau giua cac khu_vuc vi generateKhuVucBacklogSnapshots()
 * tinh CA LOAT khu_vuc trong CUNG 1 lan chay, dung chung 1 nowVN()). */
function mergeBacklogDailyPayloads(payloads: BacklogDailyPayload[]): BacklogDailyPayload | null {
  if (payloads.length === 0) return null;
  const byKhuVuc: Record<string, DailyReportBucketResult> = {};
  const khuVucRows: Record<string, KhuVucReportRow> = {};
  const byKhuVucMonthly: Record<string, { canGiaiTrinhLuyKe: number; daGiaiTrinhThang: number }> = {};
  for (const p of payloads) {
    Object.assign(byKhuVuc, p.byKhuVuc);
    Object.assign(khuVucRows, p.khuVucRows);
    Object.assign(byKhuVucMonthly, p.byKhuVucMonthly);
  }
  return {
    generatedAt: payloads[0].generatedAt,
    generatedBy: payloads[0].generatedBy,
    tongTon: sumDailyReportBucket(payloads.map((p) => p.tongTon)),
    tren3: payloads.reduce((acc, p) => acc + p.tren3, 0),
    tren5: payloads.reduce((acc, p) => acc + p.tren5, 0),
    tren7: payloads.reduce((acc, p) => acc + p.tren7, 0),
    tren14: payloads.reduce((acc, p) => acc + p.tren14, 0),
    canGiaiTrinh: {
      tong: sumDailyReportBucket(payloads.map((p) => p.canGiaiTrinh.tong)),
      loKeHoach: sumDailyReportBucket(payloads.map((p) => p.canGiaiTrinh.loKeHoach)),
      taiGiaiTrinh: sumDailyReportBucket(payloads.map((p) => p.canGiaiTrinh.taiGiaiTrinh)),
      chuaGt3NgayDmx: sumDailyReportBucket(payloads.map((p) => p.canGiaiTrinh.chuaGt3NgayDmx)),
      chuaGt5Ngay: sumDailyReportBucket(payloads.map((p) => p.canGiaiTrinh.chuaGt5Ngay)),
      dieuHoa: sumDailyReportBucket(payloads.map((p) => p.canGiaiTrinh.dieuHoa)),
      loKeHoachDmx5: sumDailyReportBucket(payloads.map((p) => p.canGiaiTrinh.loKeHoachDmx5)),
      loKeHoach14: sumDailyReportBucket(payloads.map((p) => p.canGiaiTrinh.loKeHoach14)),
      taiGiaiTrinhDmx5: sumDailyReportBucket(payloads.map((p) => p.canGiaiTrinh.taiGiaiTrinhDmx5)),
      taiGiaiTrinh14: sumDailyReportBucket(payloads.map((p) => p.canGiaiTrinh.taiGiaiTrinh14)),
      b2b: sumDailyReportBucket(payloads.map((p) => p.canGiaiTrinh.b2b)),
      nskx: sumDailyReportBucket(payloads.map((p) => p.canGiaiTrinh.nskx)),
      locTongBcn: sumDailyReportBucket(payloads.map((p) => p.canGiaiTrinh.locTongBcn)),
      vip24h: sumDailyReportBucket(payloads.map((p) => p.canGiaiTrinh.vip24h)),
      ceo: sumDailyReportBucket(payloads.map((p) => p.canGiaiTrinh.ceo)),
    },
    byKhuVuc,
    khuVucRows,
    byKhuVucMonthly,
  };
}

/** Ham GOI TU cases.ts (route GET /api/cases/backlog-daily?khu_vuc=__QLDVBH__) - doc/tu-heal snapshot
 * rieng cho TUNG khu_vuc trong "khuVucList" (qua getBacklogDailyForKhuVuc, tai su dung nguyen ven) roi
 * cong don thanh 1 payload GOP. KHONG kiem tra quyen xem o day - route PHAI tu loc "khuVucList" theo
 * scopeByKhuVuc TRUOC khi goi ham nay (giong dung nguyen tac cua getBacklogDailyForKhuVuc). Tra null
 * neu danh sach rong (vd Giam sat khong phu trach khu_vuc nao thuoc nhom dang loc). */
export async function getBacklogDailyForKhuVucGroup(db: D1Database, khuVucList: string[]): Promise<BacklogDailyPayload | null> {
  if (khuVucList.length === 0) return null;
  // 2026-11-06: truoc day Promise.all ca ~15 khu vuc QLDVBH cung luc, moi khu vuc lai ~17 nhom x lo 98 ID dem song song ->
  // hang tram truy van D1 dong thoi moi lan mo Quan ly ton -> "D1 DB is overloaded" keo ca tim kiem / menu loi theo. Nay
  // chay toi da 3 khu vuc 1 luc (route con boc cachedReport nen chi chay khi du lieu doi).
  const payloads: BacklogDailyPayload[] = new Array(khuVucList.length);
  let next = 0;
  const worker = async () => {
    while (next < khuVucList.length) {
      const i = next++;
      payloads[i] = await getBacklogDailyForKhuVuc(db, khuVucList[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, khuVucList.length) }, worker));
  return mergeBacklogDailyPayloads(payloads);
}

/** Doc snapshot "khac|all" (08:00 VN) CUA NGAY HOM NAY + tinh so ca da giai trinh tu do den luc goi -
 * dung chung giua chotGiaiTrinhDailyLog (cron 17h30) va route xem truoc anh Telegram cho Admin (xem
 * routes/settings.ts). Tra null neu snapshot 08:00 chua chay (KHONG tu-heal - xem chu thich
 * chotGiaiTrinhDailyLog ve ly do). */
export async function computeTonDailyEntries(
  db: D1Database,
): Promise<{ ngay: string; since: string; entries: [string, SnapshotBucket][]; resolvedList: number[] } | null> {
  const ngay = getVnDateStr();
  const scopeKey = buildSnapshotScopeKey("khac", []);

  const row = await db
    .prepare("SELECT generated_at, payload FROM daily_snapshot WHERE ngay = ? AND scope_key = ?")
    .bind(ngay, scopeKey)
    .first<{ generated_at: string; payload: string }>();
  if (!row) return null;

  const payload: DailySnapshotPayload = JSON.parse(row.payload);
  const since = row.generated_at;
  const entries = Object.entries(payload.tonCanGiaiTrinhByKhuVuc) as [string, SnapshotBucket][];

  // Log lich su nay do ty le GIAI TRINH, nen chi tinh log giai_trinh moi; viec dong ca khong
  // thay the mot luot giai trinh trong chi tieu nay (khac voi StatCard Quan ly ton o tren).
  const daGt = await layCaDaGiaiTrinhSau(db, since);
  const resolvedList = entries.map(([, bucket]) => demDaGiaiTrinh(daGt, bucket.ids));

  return { ngay, since, entries, resolvedList };
}

/** Chay o cron 17h30 VN (index.ts DAILY_LOG_1730_CRON) - "chot" ty le giai trinh trong ngay theo
 * khu vuc vao bang giai_trinh_daily_log (migration 0040), LICH SU VINH VIEN (khong ghi de, khong co
 * duong sua tay - xem chu thich bang), roi gui anh PNG tom tat 7 nhom QLDVBH/KDDV qua Telegram (CHOT
 * 2026-08-06 - truoc gui text liet ke toan bo khu_vuc, bi phan nan "qua xau, qua nhieu thong tin";
 * xem lib/reportImage.ts va lib/telegram.ts). Neu chua co snapshot 08:00 (vd cron loi/chua chay) thi
 * bo qua, KHONG tu-heal (tu-heal se tinh baseline SAI moc gio, lam sai lech y nghia "baseline 08:00"
 * cua log). */
export async function chotGiaiTrinhDailyLog(db: D1Database): Promise<void> {
  const computed = await computeTonDailyEntries(db);
  if (!computed) {
    console.error("chotGiaiTrinhDailyLog: chua co snapshot 08:00 hom nay (scope khac|all) - bo qua chot 17h30");
    return;
  }
  const { ngay, since, entries, resolvedList } = computed;
  const chotLuc = nowVN();

  for (let i = 0; i < entries.length; i++) {
    const [khuVuc, bucket] = entries[i];
    try {
      await db
        .prepare(
          `INSERT INTO giai_trinh_daily_log (ngay, khu_vuc, can_giai_trinh, da_giai_trinh) VALUES (?, ?, ?, ?)
           ON CONFLICT(ngay, khu_vuc) DO NOTHING`,
        )
        .bind(ngay, khuVuc, bucket.count, resolvedList[i])
        .run();
    } catch (err) {
      console.error(`chotGiaiTrinhDailyLog: loi khi ghi khu vuc ${khuVuc}`, err);
    }
  }

  // Luu VINH VIEN danh sach ID baseline 08:00 cua tung khu vuc (migration 0186, 2026-12-05) - phuc vu bam xem chi tiet giai trinh
  // ngay bat ky (daily_snapshot chi giu 7 ngay). Loi o day KHONG chan chot so / Telegram.
  try {
    const pv = hauToPhamVi({ qg: quocGiaCua(db), pv: phamViCua(db) });
    const goc = dbGoc(db);
    const stmts = entries.map(([khuVuc, bucket]) =>
      goc
        .prepare(
          `INSERT INTO giai_trinh_ds_id_ngay (pham_vi, ngay, khu_vuc, ids, moc_luc, chot_luc, nguon) VALUES (?, ?, ?, ?, ?, ?, 'chot')
           ON CONFLICT(pham_vi, ngay, khu_vuc) DO NOTHING`,
        )
        .bind(pv, ngay, khuVuc, JSON.stringify([...new Set(bucket.ids.map(String))]), since, chotLuc),
    );
    for (let i = 0; i < stmts.length; i += 50) await goc.batch(stmts.slice(i, i + 50));
  } catch (err) {
    console.error("chotGiaiTrinhDailyLog: loi luu danh sach ID (giai_trinh_ds_id_ngay)", err);
  }

  // GUI ANH TOM TAT QUA TELEGRAM SAU KHI CHOT XONG (CHOT 2026-08-06 - xem lib/reportImage.ts)
  // Telegram gui rieng TUNG NUOC (lan chot cua pham vi 1 nuoc, vao nhom cua nuoc do) - "Tất cả" / NSKX chi chot so.
  try {
    const nhom = await nhomTelegramCuaPhamVi(db);
    if (!nhom) return;
    const { mb, mn, kddv } = buildBaocaoTonRows(entries, resolvedList);
    const dateParts = ngay.split("-");
    const ngayFormatted = `${dateParts[2]}/${dateParts[1]}/${dateParts[0]}`;

    const png = await renderBaocaoTonImage(mb, mn, kddv, ngayFormatted);
    await sendTelegramPhoto(TELEGRAM_BOT_ID, nhom.chatId, png, nhom.qg === QUOC_GIA_MAC_DINH ? undefined : nhom.qg);
  } catch (err) {
    console.error("[Telegram] Loi tien trinh gui anh bao cao:", err instanceof Error ? err.message : String(err));
  }
}
