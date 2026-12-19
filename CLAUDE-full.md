# CLAUDE-full.md — DVBH (bản CHI TIẾT ĐẦY ĐỦ)

> Bản rút gọn (luật chính, < 10 KB, app chủ trên đám mây đọc) nằm ở [`CLAUDE.md`](CLAUDE.md). File này KHÔNG tự nạp vào phiên — mở khi cần chi tiết.
> Từ 24/11/2026 mọi tính năng / quyết định mới ghi chi tiết TẠI ĐÂY; CLAUDE.md chỉ giữ luật chung.

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Internal web app for managing DVBH (warranty service) case workflows: SLA tracking, backlog
explanations (`giai_trinh`), violation review (`vi_pham`), CSKH customer surveys, revenue, and
several related sub-workflows (duplicate-case review, gas-refill review, disputes). UI text, DB
columns, and code comments are in Vietnamese (no diacritics in code/DB, diacritics in UI strings).
Read `HANDOFF.md` first in any new session — it has business-logic context (ratchet rule, 4-branch
import logic, role permissions, archive policy) that isn't repeated here. `SRS_tong_hop.md` and
`nhat_ky_lam_viec.md` (Vietnamese) hold the fuller design history and session log — update them
instead of creating new summary docs. `KE_HOACH_TOI_UU_D1.md` documents the D1 read-cost
optimization plan (still partially open, see "D1 read-budget discipline" below).

## Commands

Run from repo root (npm workspaces: `backend`, `frontend`).

```bash
npm run dev:worker      # wrangler dev (backend), port 8787, local D1 via --persist-to .wrangler/state
npm run dev:frontend    # vite dev server (frontend), port 5173
npm run build           # tsc -b + vite build (frontend only — this is what deploy scripts build)
```

Typecheck (no test suite exists in this repo):
```bash
npm run typecheck --workspace backend
npm run typecheck --workspace frontend
```

Migrations — local (safe, uses `.wrangler/state` SQLite emulation, never touches remote):
```bash
npm run db:migrate:local
```

Migrations/deploy — remote (**always target `smarttrade`, not the default config** — see below):
```bash
npx wrangler d1 migrations list dvbh-db-smarttrade --remote --config wrangler.smarttrade.jsonc
npm run db:migrate:smarttrade
npm run deploy:smarttrade
```

### Deploy target: always `smarttrade`

The repo has **two parallel wrangler configs** pointing at two different Workers/D1 databases:

| | `wrangler.jsonc` (default) | `wrangler.smarttrade.jsonc` (**actually used**) |
|---|---|---|
| Worker | `dvbh-suite` @ ongtho.workers.dev | `dvbh` @ dichvu3t.workers.dev |
| D1 | `dvbh-db` | `dvbh-db-smarttrade` |
| R2 | `dvbh-reports` | `dvbh-reports-smarttrade` |
| npm script | `npm run deploy` / `db:migrate:remote` | `npm run deploy:smarttrade` / `db:migrate:smarttrade` |

`npm run dev:worker` / `dev:frontend` / `db:migrate:local` go through the default `wrangler.jsonc`
but always with `--local`, so they're safe regardless. **Never run `npm run deploy` or
`db:migrate:remote`** (the un-suffixed scripts) — those hit the unused legacy target. When asked to
"deploy" with no target specified, use `deploy:smarttrade` directly.

**Always bump `APP_VERSION` in `frontend/src/version.ts` by `+0.001` before every `deploy:smarttrade`**
(e.g. `"1.055"` → `"1.056"`) — this is the version string shown in the UI footer ("Hệ thống nội bộ
không chia sẻ dưới mọi hình thức. Phiên bản vX.XXX") and the only way anyone can tell a deploy
actually landed. Bump by hand, not by decimal arithmetic (`0.1 + 0.001` floating-point-rounds badly
in JS) — read the current string, increment the integer suffix, write it back as a string.

## Architecture

**Stack**: Cloudflare Workers (Hono) serving both the API and the built frontend as static assets
from one Worker; Cloudflare D1 (SQLite) as the only database; Cloudflare R2 for large read-mostly
JSON snapshots (see below); Cron Triggers for scheduled jobs. No BigQuery, no Firebase — an earlier
GCP/Firebase design in `HANDOFF.md` was abandoned in favor of this all-Cloudflare stack.

**Critical wrangler setting**: `assets.run_worker_first: ["/api/*"]` in both wrangler configs is
load-bearing. Without it, real browser navigation requests (which send `Sec-Fetch-Mode: navigate`)
get intercepted by Workers Static Assets' SPA fallback and never reach the Worker — `curl` won't
reproduce this bug since it doesn't send that header. Don't remove this setting.

### Backend (`backend/src/`)

- `index.ts` — Hono app, mounts one router per domain under `/api/*`, `app.get("*")` falls through
  to `ASSETS.fetch` for the SPA. **Cron schedule (2026-11-08, still 4 triggers — Cloudflare silently drops extra ones):** 07:05
  QuickSight import (external) → chốt "Báo cáo ngày 08:00" PER COUNTRY GROUP via `"30,40 0,10 * * *"` (`lib/chotTon.ts nhomTheoPhut`):
  minute 30 = VN (+VN×NSKX/Không NSKX), minute 40 = other countries + Admin's mixed "Tất cả quốc gia" scopes; same split for the
  17:30/17:40 tỷ lệ giải trình log (`phamViChot.ts chotGiaiTrinhNhom`) → 08:00–18:00 hourly safety nets (`"0 1-11 * * *"`; first
  `chotBuNeuThieu`: any scope without today's `chot_xong|all` marker row is re-chốt; 18:00 re-runs a missing 17:30 log) → 12:00
  `viecNangBuoiTrua` (preceded by the 12:00 VIP/S.VIP ≥24h Telegram text, `lib/vipTon24h.ts guiKetQuaVip24hTelegram`). 13:30 VN = UTC hour 6 added
  to the chốt trigger (`"30,40 0,6,10 * * *"`, v1.669, still 4 triggers): `chayBoSungVip1330` appends VIP cases opened yesterday before 12:00 that
  were <24h at chốt but still open at 13:30 into `backlogVip24h` + `tonCanGiaiTrinh(+ByKhuVuc)` of every snapshot today (keeps `generated_at`),
  marker row `bo_sung_vip_1330|all` (payload = added ids) makes it idempotent; hourly 14:00–17:00 retries if the marker is missing (never after the 17:30 log). **`lib/chotTon.ts` = ONE read per country group** (~1.700 open cases with every NEED_* flag computed in the same
  SQL, + 4 small banner reads, ~8 queries, ~2.5s) then every scope (role / giám sát / each khu vực / NSKX subset) is filtered in memory
  and written with `db.batch`. The old per-scope SQL (~6.000 queries per chốt, `Promise.all` fan-out) overloaded D1 by itself and
  broke the chốt 04–08/11 (verified 08/11: identical results, 0 diffs on 3 scopes). Snapshots no longer hold kpis/pivot/revenue
  (routes fall back to `cachedReport`). Read-time self-heal (`getSnapshotForUser`, `getBacklogDailyForKhuVuc`, `getCanhBaoTonSnapshot`)
  uses the same one-read engine and does NOT persist before 07:30 (`vnTime.ts duocLuuSoTuTinh`). "Đã xử lý trong ngày" = one
  `layCaDaGiaiTrinhSau` query + set intersection (not 98-id chunks per bucket). Never reintroduce `Promise.all` fan-outs in chốt code
  (`gioiHanDongThoi` caps the remaining generators at 2 concurrent queries). Workers Logs enabled. `scheduled()` handles three cron triggers (see `wrangler*.jsonc`
  `triggers.crons`): the hourly one (`CA_LAP_REFRESH_CRON`) is now a safety net for three
  independent, try/catch-isolated jobs (self-heal of R2 "đã đóng" chunks now runs on EVERY `DAILY_SNAPSHOT_CRON` fire
  8h–18h VN, first, wrapped in `withD1Retry` — fixed 2026-11-05 after it had silently drifted to 08:00-only) — it refreshes the "ca lặp" (duplicate case) precompute — since 2026-11-11 only the
  SERIALS of cases whose `updated_at` passed the marker (`refreshCaLapTheoThayDoi`, noon job; full LAG recompute only on Sundays,
  blacklist / "loại yêu cầu bỏ qua lặp" changes, or no marker yet), and every write path only rewrites rows whose prior actually changed
  (the *real* refresh trigger is the import path calling `refreshCaLapPrecompute(db, affectedSerials)` directly, plus case huỷ/bỏ huỷ;
  an empty serial list is a no-op, not a full recompute). Month lists read `idx_case_lap_ht` (migration 0159), self-heals R2 "đã đóng"
  day-chunk snapshots (`selfHealDaDongDayChunks`), and re-warms the dashboard report cache
  (`warmDefaultReports`, itself a fallback for the QuickSight pipeline's own
  `POST /api/external-import/refresh-reports` call); a 3x/day one (`SHEET_SYNC_CRON`, 2h/6h/9h UTC =
  9h/13h/16h VN) auto-syncs the 4 legacy AppSheet-fed Google Sheets (`giai_trinh`/`giai_trinh_lap`/
  `khao_sat`/`nap_gas_danh_gia`, NOT the main CRM) under a fixed system actor email (migration 0033),
  sequentially so one failing sync doesn't block the rest; the daily one archives completed cases
  older than 3 months.
- `routes/*.ts` — one file per feature area, matches the sidebar modules in `frontend/src/modules/`.
  Notable routes not covered elsewhere:
  - `notifications.ts` — `GET /api/notifications/count` returns `NotificationsCountPayload` (badge
    counts for every sidebar module). Cached via `cachedReport`. The `datMuaLk` badge is personalized
    per user role/flags (Tram scope is per-person; TN/Kho/Ke toan/QC see system-wide queues).
  - `datMuaLinhKien.ts` — purchase order workflow for spare parts. Header (`phieu_dat`) + per-row
    (`dat_don_hang`) design with per-row state machine (see `dat_don_hang_log`). Scoped by
    `scopeDatMua.ts`, NOT by `scopeByKhuVuc`. Access flags `la_ktv_dvbh`/`la_ve_tinh`/`la_kho`/
    `la_ke_toan` determine which queue each user sees. GS watches but doesn't approve.
  - `traHang.ts` — return-goods flow, shares `dat_don_hang` with a `loai_don='tra_hang'` flag and
    uses `tra_hang_log` for its 6-step state machine (migration 0064).
  - `phieuXuatKho.ts` — warehouse exit slips (`phieu_xuat_kho`, migration 0058), managed by `la_kho`
    users.
  - `lkSettings.ts` — CRUD for `lk_danh_muc` (parts catalog) and `loai_de_xuat` groups/options;
    fronted by `SettingsModule.tsx` (Admin/TBP DVBH).
  - `partnerApi.ts` — external partner-facing API, authenticated via `X-API-Key` header checked
    against `partner_api_keys` (SHA-256 hashed at rest, `partnerApiAuth.ts`, migration 0047) — a
    plain key comparison, not HMAC-signed requests. Separate from the main UI auth flow. Was
    100% read-only until 2026-08-28, when `POST /sync/ktv` + `POST /sync/linh-kien` were added so
    the independent "Đặt mua linh kiện" system (`linh-kien-app` repo — see that repo's `CLAUDE.md`
    "Nguồn gốc tách hệ thống") can push its `ktv_lien_he`/`linh_kien` updates back here on an hourly
    cron + manual trigger — that system is now the source of truth for those 2 tables, so these 2
    routes overwrite unconditionally (no merge/preserve logic) and Admin's own Settings screens for
    them here are effectively legacy for hand-editing.
  - `missingParts.ts` — tracks `thieu_lk` (missing parts) per order line; closed by `la_kho` users
    when parts arrive, which resumes the parent `dat_don_hang` row.
  - `cases.ts` `GET /:id/mail-timeline` — same pattern for the independent "Theo dõi đổi máy" Worker (`theodoidoimay`,
    repo "thu ky mail doi may"): proxies its `GET /api/partner/case?id=` via Service Binding `THEODOI_APP` + secret
    `THEODOI_APP_API_KEY` (`lib/mailTimeline.ts`), on demand, nothing stored in D1. Shown as CaseDetail tab "Luồng mail"
    (`components/LuongMailPanel.tsx`): exchange-approval milestones parsed from CC'd emails.
  - `cases.ts` `GET /:id/sua-chua-timeline` (2026-11-06) — same pattern for the "Gửi bảo hành linh kiện" Worker (`suachua`,
    repo `../gui-bao-hanh-linh-kien`): proxies its `GET /api/partner/v1/case-timeline?id=` via Service Binding `SUACHUA_APP` +
    secret `SUACHUA_APP_API_KEY` (= `DVBH_PARTNER_API_KEY` there) (`lib/suaChuaTimeline.ts`), on demand, nothing stored. Shown at
    its own CaseDetail tab "Bảo hành" (key `bao-hanh-app`, next to "Mua hàng", same card layout; `components/SuaChuaPanel.tsx`:
    per-order card + per-unit process flow `luong` computed by suachua `lib/partnerCaseFlow.ts`, filtered log) + log rows in
    "Tiến trình chung". Shared box / return-slip logs are filtered suachua-side to transitions + lines naming this order. Covers app-created orders without an Odoo order too; the `sc_*` badge on `don_bao_hanh_odoo` stays for lists.
  - `cases.ts` `GET /:id/linh-kien-timeline` — proxies linh-kien-app's `GET /api/partner/v1/case-timeline` (+ `&ma_don=` = mã DDH-xxxxxx tách từ `giai_trinh.ma_xuat_hang_lien_quan` của ca, ≤20, v1.665 — đơn không gắn mã ca vẫn hiện; FE `GiaiTrinhLichSu.tsx` khớp chip theo mã DDH tách ra). **v1.666**: `case-timeline` + `linh-kien/lich-su` kèm `trang_thai_pxk` (linh-kien-app v1.568); FE `linhKienTrangThaiLabel(don, pxk)` (lib/linhKienTimeline.ts) = bản sao `nhanTrangThai` + `TRANG_THAI_PXK` của `lib/donLkGanNhat.ts` — đổi 1 bên phải đổi bên kia
    (purchase/missing-part/PXK/return logs for one case) via Service Binding `LINHKIEN_APP` + secret
    `LINHKIEN_APP_API_KEY` (`lib/linhKienTimeline.ts`); called on demand when a case is opened, nothing
    stored in D1. Merged into CaseDetail "Tiến trình chung" alongside the AppSheet Google Sheet source
    (was kept in parallel with the AppSheet sheets 2026-09-30; since 2026-11-12, v1.581, CaseDetail no longer shows the 3 AppSheet sources — mua hàng / bảo hành / thiếu hàng — anywhere: tabs, "Gửi BH", Tiến trình chung, badges. Since 2026-11-14 the mua hàng / bảo hành / thiếu hàng / PO Google Sheets are NOT loaded at all (`purchaseWarrantySync.ts DATASET_DA_BO`); only the QC thực tế sheet remains; PO = app EO only).
  - `externalImport.ts` `POST /don-bao-hanh-odoo` — "danh sách đơn bảo hành từ Odoo" (OCRM model
    `technical.service.warranty`) pushed by the auto qs pipeline (`ocrm/warranty.py`), upserted into
    `don_bao_hanh_odoo` by Odoo id (skips rows whose `ngay_cap_nhat_odoo` didn't change), bumps domain
    `don_bao_hanh_odoo` (part of `CASE_DETAIL_DOMAINS`). Odoo cases also carry `OPTIONAL_FIELDS`
    (`ratchet.ts`: `tinh_cu`/`huyen_cu`/`xa_cu`/`linh_kien_loi`, migration 0122) — written only when the
    key is present in the row, hashed only when non-empty, deliberately NOT in `COLUMN_MAP` (manual Excel
    import would null them). CaseDetail tab "Lỗi linh kiện" (`components/LoiLinhKienPanel.tsx`) joins
    `linh_kien_loi` items with `don_bao_hanh_odoo` rows by `ma_linh_kien`.
    `so_gio_xu_ly_klt` (REAL) / `dung_han_klt` (migration 0163, v1.573) = SLA WITHOUT the "KH hẹn lại lịch" exclusion
    (both sources, sent only when the pipeline sets `SEND_SLA_KHONG_LOAI_TRU`); optional fields like the rest — the
    existing `so_gio_xu_ly` / `dung_han` are unchanged. Shown in CaseDetail next to "Đúng hạn" only when present.
  - `partnerApi.ts` `GET /don-bao-hanh-odoo` + `POST /sync/sua-chua-trang-thai` (2026-10-04, migration
    0123) — the "Sửa chữa bảo hành" Worker (`suachua`) PULLS Odoo warranty orders every 15 min with a
    `(ngay_dong_bo, odoo_id)` cursor (+ `?ids=` re-fetch for orders whose case arrived later; LEFT JOIN
    `case_dvbh.ky_thuat_vien` so suachua can match the KTV) and PUSHES back its repair status in batches.
    Repair status lives in separate `sc_*` columns — never overwrites Odoo's `trang_thai`, never touches
    `ngay_dong_bo` (would re-trigger the pull). Pull chosen over push: read/write cost is ~equal (a few
    hundred rows/day vs. 4-5 pipeline runs/day) but pull self-heals and adds no risk to external-import.
    Neither endpoint calls `logPartnerApiCall` (would write 1 D1 row per 15-min poll). `LoiLinhKienPanel`
    shows the `sc_*` status as a second badge.
  - `partnerApi.ts` `GET /thieu-linh-kien` (2026-10-16, PARTNER_API_GUIDE §12) — open "Ca thiếu linh kiện" list as JSON,
    same definition as the menu (reuses `missingParts.ts` exported `baseJoin`), live, paginated (≤1000), 30 req/min/key,
    no `logPartnerApiCall`, does NOT hide `KHU_VUC_AN_KHOI_BAO_CAO` (partner-API convention).
  - `partnerApi.ts` `GET /thong-ke-ktv` (2026-10-26, PARTNER_API_GUIDE §14, `lib/thongKeKtv.ts`) — per-KTV monthly work
    counts for the vipham Worker's "Báo cáo nhanh" (it reuses its case-lookup key). Same KPI definitions as the dashboard
    (KPI month = completion date; `tong_ca_tiep_nhan` = CSKH-received date), KTV = `(ma)` prefix of `ky_thuat_vien`. All KTVs
    of a month computed once via `cachedReport` key `partner/thong-ke-ktv/<thang>`, domain `cases` only (reads `vi_pham`
    but deliberately not declared — that domain bumps on every survey result). 30 req/min/key, no `logPartnerApiCall`.
  - `partnerApi.ts` `POST /sync/po-dat-hang` + `routes/poDatHang.ts` `GET /api/po-dat-hang` (2026-10-20, migration 0139,
    PARTNER_API_GUIDE §13) — the "EO Mua hàng" Worker (`muahang`, repo `../EO MUA HANG/eomua`) PUSHES every EO line
    (PO) it changed, upserted into `po_dat_hang_eo` by `id_dat_lk` (`LK-…` legacy / `EOI-<id>` new), skipping
    rows whose `row_hash` is unchanged; changed rows get `phien_ban` = new version and the version bump runs IN THE SAME
    batch only when some row carries it (migration 0168, 2026-11-14). The client (`lib/poDatHangEo.ts`, cache key
    `po-dat-hang-eo-v2`) always sends `?v=<version>`: unchanged → 1 row read; older → ONLY rows with `phien_ban > v`
    (`"delta":true`, merged by `id_dat_lk`); no/invalid v → full. No row is ever deleted (delta has no tombstones — add
    them before adding a delete path). The legacy Google Sheet PO source was dropped 2026-11-14 (app EO only). Mapped to the sheet's field names/date format so CaseDetail / Linh kiện thiếu / Hồ sơ LK are
    unchanged; `maLinhKienGoc` (equivalent-part swap) also matches.
  - `auth.ts` 3T Pet toggles (2026-10-29, migration 0147) — the "3T Pet" widget (Worker `3t-pet`) is NOT in `index.html`;
    `frontend/src/lib/pet3t.ts` injects its script only when system flag (`cai_dat_he_thong` key `bat_pet_3t`, returned as
    `pet_3t_he_thong` by `GET /api/auth/me`, Admin sets via `PATCH /api/auth/pet-3t-he-thong`) AND personal `users.bat_pet_3t`
    (`PATCH /api/auth/me`) are on. UI: `components/PetSettingsPanel.tsx` in Cài đặt cá nhân. `cai_dat_he_thong` is a generic
    key/value table for future system flags (no FK to `users` on purpose).
  - `partnerApi.ts` `GET /google-sheet-ca` (2026-10-29, PARTNER_API_GUIDE §15) — a Google Sheet PULLS open cases + cases
    completed in the last `so_ngay` (default 3) days, filtered by `khu_vuc`, as the 28 CRM-export columns of the owner's
    template ("Kỹ thuật viên" = `COALESCE(ktv_trien_khai, ky_thuat_vien)`, owner 2026-11-05); the Apps Script lives in `scripts/google-sheet-ca.gs` (daily trigger + manual menu, upsert by ID, key in
    Script Properties). Two UNION ALL branches so each hits a partial index. Pull chosen over push (no Google creds/cron
    in the Worker, self-heals). Live (not cached), no `logPartnerApiCall`, 30 req/min/key.
  - `cases.ts` `GET /:id/lada/:orderId` + table `case_lada` (2026-11-03, migration 0153) — "ID Lada" = `order_id` of the ETX/Lada
    "Giải trình tồn B2B" API (`lib/etxGiaiTrinhSync.ts`; `id_truy_xuat` = `case_dvbh.id`). The sync upserts one row per Lada
    order (1 case can have several) via `ghiLienKetLada`, writing only when a column changed; domain `lada` (in
    `CASE_DETAIL_DOMAINS`). CaseDetail field "ID Lada" (`components/LadaPanel.tsx`) → popup that proxies the ETX API by
    `order_id` + stored `ma_doi_tac` on demand (60-day retention, not stored, staff emails stripped).
    Older orders: Settings ETX tab button "Lấy ID Lada 60 ngày" (`chi_lien_ket_lada`) writes only `case_lada`, never `giai_trinh`/sync log.
  - `qlNskx.ts` (2026-11-11, migration 0160, module `ql-nskx`, `modules/QlNskxModule.tsx`) — menu "QL NSKX": every NSKX case
    (VN, `doi_tac IN ('NSKX','[NSKX]')`) by CSKH-received month, Excel-style column filters reusing `lib/locCot.ts` with its own
    column map (`locCotClause(..., cotMap)`); frontend skips `?pv=` for `/ql-nskx`. Tab "Đánh giá lõi lọc": GS (own khu vực) / TBP
    DVBH / Admin confirm thay/không thay + which cores (`nskx_loi_loc`, codes must exist in `linh_kien` OR in the case's own Odoo `linh_kien_loi` (owner 2026-11-11, name taken from that report); suggestion = `linh_kien_loi`
    items whose name contains "lõi" — accent-sensitive, "lỗi" is not a core). Manual button `POST /dong-bo-don` sends NSKX cases
    received from 2026-11-01 (`NSKX_DONG_BO_TU_NGAY`, owner decision)
    not marked "không thay" (+ their `case_lada` IDs) to linh-kien-app `POST /api/partner/v1/don-loi-loc`, which returns live orders of
    type "HỖ TRỢ NGOÀI BẢO HÀNH TG12…" (cancelled/rejected excluded) → `nskx_don_lk` (only changed rows written; summary in
    `cai_dat_he_thong` key `nskx_dong_bo_don`). Order status = đã lên đơn > không cần (không thay) > không áp dụng (received before 2026-11-01) > chưa lên đơn.
    Migration 0161: `thay_loi` 2 = không áp dụng + `nskx_loi_loc_log` (history). An unconfirmed COMPLETED case with no "lõi" part counts
    as `tu_dong_khong_thay`. CaseDetail tab "nskx" (`components/NskxPanel.tsx`, prop `coNskx`, in App `VALID_TABS`) = flow + confirm
    form + history + TG12 orders from the SAME `useLinhKienTimeline` data as tab "Mua hàng"; QL NSKX rows open the case on this tab. Live reads, no cache.
    **Đặt lõi** (v1.571, migration 0162, `lib/nskxDatLoi.ts`, `components/DatLoiNskxModal.tsx`): `POST /dat-loi/xem-truoc` + `/dat-loi/tao`
    call linh-kien-app `POST /api/partner/v1/dat-hang(/kiem-tra)` (v1.470+) AS THE CLICKING USER (`email_nguoi_dat`; the DVBH key needs
    "đặt thay đúng người bấm" turned on there, v1.473), recipient = `(ma)` of `ktv_trien_khai` else `ky_thuat_vien`, type
    "HỖ TRỢ NGOÀI BẢO HÀNH TG12-NSKX", `ma_yeu_cau_su_co` = case id; only confirmed cores (`thay_loi = 1`), cases from 2026-11-01.
    Anti-duplicate: live TG12 read right before ordering, per-case lock `nskx_dat_loi_khoa` (5 min), deterministic `ma_yeu_cau`
    (re-send returns the old slip). One slip per recipient ≤30 lines, created SEQUENTIALLY; blocked lines are dropped after kiem-tra.
    Every call logged in `nskx_dat_loi_log`. Single (tab NSKX) and bulk (v1.572: button in the list toolbar, `GET /dat-loi/ung-vien` takes the SAME filters as `/danh-sach`
    via shared `whereTheoLoc`, ≤500 cases; a Giám sát whose list includes cases outside `khu_vuc_phu_trach` is asked whether to include
    them; the preview always runs kiem-tra (≤20 slips) and groups lines per KTV with a per-core summary).
  - **v1.677 (2026-11-28) — giải trình thiếu LK bắt buộc DDH-**: `POST /cases/:id/giai-trinh` với lý do `thuoc_thieu_linh_kien` →
    `ma_xuat_hang_lien_quan` phải khớp `MA_DDH_DUNG` (`^DDH-\d{3,}$`, viết hoa) + nằm trong `fetchLinhKienTimeline()` của ca (không phải `tra_hang`)
    + `donLkNhanHang(order)` = null (chưa nhận). Lỗi: `INVALID_MA_DDH` / `DDH_KHONG_THUOC_CA` / `DDH_DA_NHAN_HANG` (kèm `message` tiếng Việt, FE toast
    `err.detail`). Timeline lỗi (`ok:false`) → chỉ kiểm dạng. `donLkNhanHang`: `trang_thai_pxk` ∈ {ktv_da_nhan, hang_tru_kho, kho_da_ket_thuc}; log
    `pxk_ktv_da_nhan` có note bắt đầu "Hệ thống tự xác nhận" (cron `nhanThieu.ts` linh-kien-app) = `he_thong`, còn lại `ktv`; trừ kho / kho kết thúc
    = `kho`. Bản sao FE ở `frontend/src/lib/linhKienTimeline.ts` — đổi 1 bên phải đổi bên kia. FE form ở `CaseDetail.tsx` (modal giải trình) dùng
    `useLinhKienTimeline` sẵn có (không gọi thêm API).
  - **v1.680 (2026-11-30)**: also accepts `DH-…` (suachua warranty shipment). `MA_DON_LK_DUNG = /^(DDH|DH)-\d{3,}$/`. DDH → `fetchLinhKienTimeline(env, id, [ma])`
    (extra `ma_don`), DH → `fetchSuaChuaTimeline(env, id, [ma])` (suachua v1.178 `&ma_don=`; NOT passed by `/:id/sua-chua-timeline` so foreign orders never
    reach the Bảo hành tab / steps 7–8). Not found → `DON_KHONG_TON_TAI` (no longer "must belong to case" — manual entry allowed). `donBhNhanHang(don)` in
    `lib/suaChuaTimeline.ts` (BE + FE copy): every `don_vi[].phieu_tra.trang_thai === "ktv_da_nhan"`; last phieu_tra log `nguoi === "Hệ thống"` → he_thong.
    FE picker merges `lkOrders` + `scDonList` (badge Đặt LK / Gửi bảo hành) + always-visible manual input.
  - **v1.681**: `GET /cases/:id/don-lk-goi-y?ma_lk=` → `{ ktv, lk, sc }` = `fetchLinhKienTimeline(env,id,[],goiY)` + `fetchSuaChuaTimeline(env,id,[],goiY)` with
    `goiY = { ktv: [code in "(...)" of ktv_trien_khai ?? ky_thuat_vien], maLk }` (linh-kien-app v1.583 / suachua v1.179 `&ktv=&ma_lk=`: ≤ 30 unfinished orders of
    that KTV for that LK, 180 days). FE `useDonLkGoiY` (lib/linhKienTimeline.ts) only when the form is open + LK chosen; picker prefers its lists, dedupes by
    code, `cuaCa` = code in the case's own lkOrders/scDonList; others labelled "cùng KTV · ca X" (`ma_yeu_cau_su_co` / `case_id`). Validation unchanged.
  - `lib/donLkGanNhat.ts` (2026-11-12, migration 0164 `don_lk_gan_nhat`, v1.577) — Quản lý tồn > Danh sách chi tiết cột "ID đặt hàng
    gần nhất" + trạng thái / ngày đặt / duyệt / xuất hàng cho ca đang tồn có "Mã linh kiện thiếu" ở giải trình gần nhất. Kéo từ linh-kien-app
    `POST /api/partner/v1/don-gan-nhat-theo-ca` (bên đó chọn 1 đơn/ca: bỏ trả hàng/từ chối/huỷ, ưu tiên đúng mã LK thiếu kể cả mã thay thế,
    rồi mới nhất; khớp mã ca > ID Lada > mã `DDH-…` trong "Mã xuất hàng liên quan"). Mỗi giờ 8h–18h (piggyback `DAILY_SNAPSHOT_CRON`) chỉ hỏi
    ca chưa có dòng / đơn chưa kết thúc / đổi mã LK; 08:00 hỏi lại tất cả + xoá dòng ca hết là ứng viên; mở chi tiết ca (`/:id/linh-kien-timeline`)
    làm mới ca đó. Chỉ ghi dòng có cột đổi; lỗi giữ dữ liệu cũ (tóm tắt ở `cai_dat_he_thong` `don_lk_gan_nhat_dong_bo`). List đọc bảng theo khoá
    chính cho đúng các ca của trang (`layDuCotCa`), lọc/sắp xếp qua `COT_LOC` `don_lk_*` (subquery). Ca chưa có đơn trên app mà mã trong giải trình
    trùng ID Google Sheet mua hàng cũ → frontend hiện tạm từ sheet (nghiêng, không lọc server).
  - `suaDoanhThu.ts` (2026-11-14, migration 0170, module `sua-doanh-thu` "Sửa DT · HĐ · BH", `modules/SuaDoanhThuModule.tsx`,
    CaseDetail block `components/DtHdBhPanel.tsx` in the "Doanh thu" section). Editors: GS (own `khu_vuc_phu_trach` only) / CSKH /
    TN CSKH / TBP DVBH / TBP CSKH / Admin, no approval, every change logged in `case_sua_log`. (1) **Doanh thu chuẩn**: the 3 `dt_*`
    columns are OVERWRITTEN with the corrected values (owner: corrected revenue replaces CRM revenue in every report), CRM originals
    + who/when/why live in side table `case_dt_sua` (migration 0172, v1.619 — moved out of `case_dvbh`; a row = case has a
    manual revenue, "Khôi phục theo CRM" deletes it); `importProcessor buildFullOverwrite` keeps `dt_*` when that row EXISTS and
    updates its `dt_*_crm` with a separate statement; edits bump domain `doanh_thu`, NOT `cases` (v1.613 — `cases` would expire 31 cached reports system-wide per edit;
    only `revenue.ts` + `dailyReport.ts` declare `doanh_thu`). R2 "đã đóng" chunks / the frozen 08:00 snapshot keep old numbers until rewritten. (2) **Xuất
    hóa đơn**: linh-kien-app PUSHES invoice-requested order lines when Kế toán chốt a PXK (`POST /api/partner/sync/don-hoa-don`, its
    `lib/hoaDonDvbh.ts`) + manual pull button (`GET {LINHKIEN_APP_URL}/api/partner/v1/don-hoa-don?tu_ngay=`), both via
    `lib/hoaDonLk.ts ghiDonHoaDon` → `don_hoa_don_lk` (matched by case id on the order > `case_lada`, only changed rows written).
    Case = "có HĐ" automatically when it has a non-cancelled line; manual override in `case_hd_bh.xuat_hoa_don`. (3) **Hạn bảo hành**
    (`lib/hanBaoHanh.ts`, frontend copy `lib/hanBaoHanh.ts`): hạn = min(ngày mua +24T, ngày SX +36T); tiếp nhận > hạn → hết BH; only
    cases received from 2026-11-01; computed at read time, manual override `case_hd_bh.con_bao_hanh`. Excel import
    `POST /import?commit=0|1`. Domain `hd_bh` (in `CASE_DETAIL_DOMAINS`). Live reads (no cachedReport) but the 3 list GETs return a weak ETag
    over (user, scope, URL, domain versions) → 304 when unchanged (`kiemTraEtag`); every write in the module bumps with `await`, not `waitUntil`.
    Tab Hạn bảo hành lists ONLY manually-fixed cases (`case_hd_bh.con_bao_hanh IS NOT NULL`, partial index `idx_case_hd_bh_bh`,
    migration 0171, owner 2026-11-16) — auto-computed ones are only shown in CaseDetail. Tables paginate 20 rows client-side.
    All 3 list GETs require `?thang=YYYY-MM` (sửa month / Kế toán chốt month, range on their indexes, cap 10k + `vuotTran`) so cost
    stays one month's rows forever. "Đồng bộ" pulls INCREMENTALLY from MAX(chot_ke_toan_luc) − 7 days (linh-kien-app returns only the
    newest 2.000 rows; `co_the_thieu` when it hits that); Admin `?tat_ca=1` pulls from 01/11/2026.
    Rows with `yeu_cau_hoa_don` "…xuất cho Trạm", or with BOTH no case id and no Lada id, are skipped on ingest (and deleted if an
    already-stored order becomes so). v1.614: the list
    tables have quick-edit buttons (`SuaNhanhModal` by case ID, inline `ChonNhanh` Có/Không/Tự động) calling the same `PUT /ca/:id/*`;
    `GET /ca/:id` also returns `ca` (summary + computed hạn BH).
  - `cases.ts` `GET /giai-trinh-tam-tinh` (2026-11-17, v1.622) — "🔄 Kiểm tra hôm nay" button on Quản lý tồn's "Tỷ lệ giải trình
    theo ngày" table: today's column is only filled by the 17:30 chốt (`giai_trinh_daily_log`), so before that it shows "—". The
    button computes a PROVISIONAL figure with the same `computeTonDailyEntries` as the chốt, writes nothing to D1, 60 s in-isolate
    cache per (country, NSKX scope, day). Shown with a dashed/italic "tạm HH:MM" style and not added to the month total; the query is
    `enabled:false` (runs only on click).
  - `lib/guiBhCa.ts` + table `gui_bh_ca` (2026-11-18, migration 0176, v1.626) — per-case warranty-shipment summary for Quản lý tồn >
    Danh sách chi tiết (6 optional columns: hạn BH, số LK Odoo báo gửi BH, số LK thực tế đã gửi, lowest return stage + breakdown, days pending).
    NOT pulled: suachua (`lib/tomTatCa.ts`) PUSHES only changed cases as field `ca` of the existing `POST /sync/sua-chua-trang-thai` every
    15 min; raw numbers only — labels / breakdown / days / hạn BH are computed client-side (`frontend/src/lib/guiBhCa.ts`), SQL in `COT_LOC`
    only runs when filtering / sorting (owner rule: reuse existing APIs, process on the client when possible).
  - `greeting.ts` — one-time greeting popup system (`greeting` table, migration 0044).
  - `survey.ts` `/loai-tru` (2026-10-09, migration 0128 `khao_sat_loai_tru`) — "Danh sách loại trừ" khảo sát: KTV
    (`ma_ktv`, matched as the `(ma)` prefix of `case_dvbh.ky_thuat_vien`) + loai_loi + `[tu_ngay, den_ngay]` vs the
    case's CSKH-received date. Wired into `NEED_SURVEY_CONDITION` (`lib/surveyConditions.ts` `loaiTruExistsSql`), so
    an excluded suspicion no longer makes `can_khao_sat = 1`; candidates also return `loai_tru_*` flags so the UI fades
    an excluded suspicion on cases that still need a call for other reasons. Add/delete recompute `can_khao_sat` for
    the affected cases with one `UPDATE … WHERE can_khao_sat IS NOT <new>` (no-op rows not written).
  - `diaGioi.ts` (2026-10-10, migration 0130 `tinh_quy_doi`) — "Địa giới cũ / mới": global toggle on TopBar, name
    normalization + old→new province mapping done CLIENT-side (`frontend/src/lib/diaGioi.ts`); server only serves the raw
    mapping table + raw `(tinh, quan_huyen, tinh_moi, xa_moi)` combos (`/to-hop`). Filters arrive as `dg_loc` (JSON of raw
    values, one bind via `json_each`) → `lib/filterParams.ts diaGioiLoc`. Old address = `tinh`/`quan_huyen` for every source
    (Odoo copies `tinh_cu` into it when closed), new = `tinh_moi`/`xa_moi` (Odoo only). New report endpoints grouping by
    province should return the raw `(tinh, tinh_moi)` pair and let the client group, not a server-normalized name.
  - `tonKhoLk.ts` (2026-10-08, migration 0125, `lib/tonKhoLk.ts`) — spare-part stock pulled from linh-kien-app's
    `GET /api/partner/v1/ton-kho(/meta)` (the MISA stock file Kế toán imports daily there; Service Binding
    `LINHKIEN_APP`). Only ONE version kept: a new `phien_ban` (linh-kien-app import time) → DELETE + re-insert all
    of `ton_kho_lk` (~8.7k rows) in one batch, bump domain `ton_kho`. Auto-checked hourly 8h–18h VN Mon–Sat
    (stops for the day once today's version is in) by piggybacking on `DAILY_SNAPSHOT_CRON`, now `"0 1-11 * * *"`
    — (since 2026-11-07 the morning "08:00" chốt runs at 07:30 from `CHOT_0730_1730_CRON`, heavy tails at 12:00 = UTC hour 5); this avoids a 5th Cron
    Trigger (see the ETX_SYNC_CRON note on the silently dropped triggers). `ton_kho_nhom_kho` = which `ma_kho`
    sum into "Tồn kho MB"/"Tồn kho MN" (tab "Cấu hình kho", Admin/TBP DVBH edit). UI: `components/TonKhoLk.tsx`.
    "Linh kiện tương đương" (2026-11-12, v1.579, migration 0165 `lk_thay_the`, `lib/lkThayThe.ts`): nhóm thay thế kéo từ linh-kien-app
    `GET /v1/lk-thay-the` mỗi lần fire `DAILY_SNAPSHOT_CRON` (chỉ ghi khi `phien_ban` đổi; trạng thái ở `cai_dat_he_thong` `lk_thay_the_dong_bo`;
    `POST /api/ton-kho-lk/lk-thay-the/sync` ép kéo). `GET /ma/:ma/tuong-duong` = các nhóm chứa mã + tồn MB/MN/kho khác/KTV theo khu vực của
    từng mã (đọc `ton_kho_lk`). UI: tab "Linh kiện tương đương" + dải tóm tắt trong Hồ sơ (`components/LkTuongDuong.tsx`); bấm mã mở hồ sơ mã
    đó, `HoSoLinhKienProvider` giữ ngăn xếp (← Quay lại / ⤒ Hồ sơ gốc).
    Tab "Tồn trên tay KTV" (2026-12-14, v1.796): `GET /api/ton-kho-lk/ktv` = mọi dòng `nguon='ktv' AND cuoi_ky > 0` (cachedReport
    `ton-kho-lk/ktv`, domain `ton_kho`; tên hàng lấy từ file tồn, không join `linh_kien` để khỏi phụ thuộc domain khác). UI
    `components/TonKhoKtvTab.tsx` (BangMay), cột "Ca đang thiếu mã" ghép phía trình duyệt từ query `/missing-parts/linh-kien-thieu` của module
    (bật thêm khi view = `ton-ktv`). API tồn kho 3T `du-lieu-kho-ktv.web.app/api/doi-tac/v1` (Mây cấp 13/12/2026) đọc CÙNG file Excel Kế toán →
    chủ hệ thống chốt KHÔNG kéo thêm nguồn.
    v1.797 (chủ hệ thống: "đẩy riêng các table trong linh kiện thành các menu phụ"): tab Linh kiện thiếu / Tồn trên tay KTV / Cấu hình kho
    thành khoá module frontend riêng `linh-kien-thieu` / `ton-ktv` / `cau-hinh-kho` (navConfig + navMoi + MODULE_TITLES); App.tsx cộng 3 khoá
    khi có `missing-parts` (KHÔNG có trong ROLE_MODULES / moduleAccess — API vẫn gate `missing-parts`) và render `MissingPartsModule forceView`.
    Module gốc chỉ còn VIEWS bao-cao / danh-sach; view cũ lưu trên máy không hợp lệ → "bao-cao". Khoá đã đặt 14/12/2026 bằng `dat-khoa dvbh ODOO_CA_API_KEY` / `TONKHO_3T_API_KEY`
    (bản gốc `dvbh__…` ở kho etx87-khoa, rồi Cloudflare); khai báo optional ở `types.ts`, chưa có code gọi.
    GĐ2 "Hồ sơ linh kiện" (`components/HoSoLinhKien.tsx`): per-part stock `GET /ma/:ma`, order history + shortage
    tickets proxied on demand from linh-kien-app `GET /ma/:ma/lich-su` (not stored), cases via `/api/missing-parts?ma_lk=`.
    TopBar box "Tra tồn LK" (`components/TonKhoSearch.tsx`, 2026-10-20): `GET /tim?q=` accent-insensitive search on code+name
    (`lib/tonKhoTim.ts`: in-isolate index keyed by version ton_kho+settings, 10-min max age), returns MB/MN/KTV + catalog-only codes.
    Dropdown layout (v1.750, 2026-12-07): 2 columns only — "Mã LK · Tồn" (bold mono code, under it pill chips MB / MN / KTV,
    blue when >0, faded grey when 0) and "Tên linh kiện · ĐVT". Old 3 right-hand stock columns removed (were cut off on narrow screens).
    Display-only change: same API/fields, no extra D1 reads.
- `middleware/` — `session.ts` verifies the `dvbh_session` JWT cookie and sets `email`; a route then
  loads the full `AppUser` (role, `khu_vuc_phu_trach` assigned regions, approval status) via
  `loadUser.ts` and sets `user`; `requireRole.ts` gates by role; `scopeByKhuVuc.ts` builds the
  region-scoping `WHERE` clause every list/report query needs — roles in `ROLES_XEM_TOAN_BO`
  (`types.ts`: `Admin, Viewer, TBP DVBH, TBP CSKH, QC` — QC added 2026-07-29, "xem như Viewer" per
  `HANDOFF.md`) see everything, everyone else is restricted to their assigned `khu_vuc_phu_trach`.
  This same constant also gates `requireRole` on `routes/revenue.ts` — adding a role here grants it
  both unrestricted region scope *and* Revenue API access, two different things bundled in one flag;
  keep that in mind before adding another role to the list. `revenue.ts` needed a role
  (`Giam sat`) that should see Revenue but *not* get unrestricted region scope, so it's appended as a
  separate `requireRole(...ROLES_XEM_TOAN_BO, "Giam sat")` arg instead of being added to the constant
  — the pattern to follow if another role needs Revenue access without full region visibility.
- **"KTV triển khai" (`case_dvbh.ktv_trien_khai`, migration 0135, Odoo only)**: the account that actually handled the case
  when the "Đội ngũ/Trạm" station account (`ky_thuat_vien` = "Trạm triển khai") has several people; NULL = same as
  `ky_thuat_vien`. Computed in the auto qs pipeline (`ocrm/transform_odoo.py ktv_trien_khai()`), sent only with
  `ODOO_SEND_KTV_TRIEN_KHAI=true`. Read it as `COALESCE(ktv_trien_khai, ky_thuat_vien)`; reports still group by
  `ky_thuat_vien` until the owner decides otherwise — exception (owner, 2026-10-22): Tổng quát pivot dim KTV
  (`dashboardCompute.ts PIVOT_KTV_TRIEN_KHAI_EXPR`, snapshot flag `pivotKtvTrienKhai`, cache key `dashboard/pivot-v2`).
- **KTV reports group by KTV CODE, show the LATEST name (owner, 2026-11-17, v1.621, migration 0174, `lib/ktvTen.ts`)**: `ky_thuat_vien`
  strings change when stations are renamed in Odoo (only re-sent cases get the new name), plus NFD/NFC and "(hủy)" variants → the same
  `(ma)` had several rows. Table `ktv_ten_moi_nhat` (ma → name of the most recently CSKH-received case; updated at the end of every
  committed `processImport` via `capNhatTenKtvTuImport`, ≤1 write/code/day unless the name changes). Report routes keep their SQL and
  snapshots unchanged and merge rows AT READ TIME with `gopDongTheoKtv` (rename via `tenKtvChuan`, sum numeric columns): Tổng quát pivot
  KTV (+theo_tram), Doanh thu KTV (+KTV×tỉnh), Tuổi tồn TB dim KTV (manifest hash carries the name-table version), Tồn KTV theo ngày,
  Lý do giải trình theo trạm, Báo cáo vi phạm (đa chiều KTV / điểm thẻ / danh sách / leaderboard), partner `thong-ke-ktv` name, and
  the `/dashboard/filters` KTV dropdown (one entry per code). Every `ky_thuat_vien = ?` filter uses `ktvLocClause` (matches every name
  of the code). New KTV report → apply the same helpers. Case LISTS still show each case's own stored string.
- **"Phạm vi báo cáo" Tất cả / NSKX / Không NSKX (`lib/phamVi.ts`, migration 0136, 2026-10-13)**: TopBar toggle that
  only affects VIEWING reports/lists. The frontend `api/client.ts` appends `?pv=nskx|khong_nskx` to every GET (except
  `/notifications`, `/auth`); `phamViMiddleware` then swaps `c.env.DB` for a wrapper that **rewrites table names in
  every SQL statement**: `case_hieu_luc` → view `case_hieu_luc_<pv>`, `case_dvbh [alias] INDEXED BY idx` → filtered
  view/subquery, and the snapshot/cache tables (`precomputed_cache`, `daily_snapshot`, `giai_trinh_daily_log`,
  `backlog_age_daily`, `backlog_age_month_manifest`, `ton_ktv_daily`, `canh_bao_ton_daily_log`) → `<table>_<pv>`
  copies. So all report/snapshot/self-heal code runs unchanged but reads and writes the scope's own data, and can never
  overwrite the "Tất cả" numbers. NSKX = `doi_tac IN ('NSKX','[NSKX]')` (`[NSKX]` = old CRM label, pre-07/2026).
  Rules: (1) a **new snapshot/cache table** fed from case reads must get `_nskx`/`_khong_nskx` copies (+ per-country copies:
  add it to `BANG_THEO_PHAM_VI` and create `_vn`/`_vn_nskx`/`_vn_khong_nskx`/`_id` in its migration) or scoped modes silently
  show/write "Tất cả" data; (2) code reachable from a GET that writes
  **shared** derived data (e.g. `refreshCaLapPrecompute`) must use `dbGoc(db)`; (3) anything sent outside (Telegram)
  must not send from a non-country scope (Telegram: `nhomTelegramCuaPhamVi`); (4) cron/refresh-reports chot both scopes via `lib/phamViChot.ts` (history
  starts 2026-10-13). R2 data (closed-case chunks, lũy kế) is filtered client-side (`frontend/src/lib/phamVi.ts`;
  lũy kế NSKX = column "KH VIPs" containing NSKX/NSXK, auto months write "NSKX"). The old "Báo cáo NSKX" module was removed.
- **"Đa quốc gia" (multi-country, SRS §12, migrations 0148/0149, 2026-10-29) — ENFORCED**: `case_dvbh.quoc_gia` is set on
  INSERT only (GHI_MOI) from GLOB ID patterns in `quoc_gia_mau_id` (`lib/quocGia.ts`; real IDs: all-digits = old CRM,
  `T…` = CRM 3T, `SC…` = Odoo VN; unmatched → VN). `users.pham_vi_quoc_gia` (NULL = all; staff + new accounts default
  `["VN"]`, Admin = all) is a **permission**, applied in `loadUser` via `apPhamViQuocGia` (`lib/phamVi.ts`) on top of the
  NSKX proxy: GET → same table-rename proxy with a country dimension (suffix `vn`, `vn_nskx`, `vn_khong_nskx`, `id`, …;
  NSKX only exists for VN) **plus** every plain `FROM/JOIN case_dvbh [alias]` becomes a `quoc_gia`-filtered subquery
  (so a case of another country is "not found", child-table joins are filtered too); non-GET → only that case_dvbh filter
  over ALL the user's countries (`bocGhiTheoNuoc`). Skipped: `/auth`, `/partner`, `/external-import`, `/import`.
  **Khu vực phụ trách ở nước khác VN** (2026-11-12, v1.582, `lib/phamVi.ts khuVucTheoNuocDangXem`): GET của nước ≠ VN chỉ giữ khu vực đã gán
  (`khu_vuc_phu_trach`/`khu_vuc_duoc_xem`) có trong dữ liệu nước đó; không còn khu vực nào → thay bằng mọi khu vực của nước (xem toàn bộ nước,
  quyền vào nước = `pham_vi_quoc_gia`). Áp ngay trong `apPhamViQuocGia` (`c.set("user")`) nên mọi `scopeByKhuVuc` + chốt/snapshot Giám sát theo;
  danh sách khu vực mỗi nước cache 10 phút trong isolate. Frontend: `KhuVucFilterControl` bỏ chip khu vực đã gán không có trong options của nước
  đang xem; `api/client.ts` (`boKhuVucDaGanKhoiPath`) bỏ `khu_vuc=` chỉ gồm khu vực đã gán khỏi request của nước khác.
  Gán khu vực cho Giám sát nước khác (v1.583): màn Phân quyền (`UsersModule.tsx`) nhóm chip theo nước — VN từ `/dashboard/filters?qg=VN`
  (ép `qg` đứng đầu, client nối `qg` hiện tại phía sau, Hono lấy giá trị đầu), nước khác từ `GET /api/users/khu-vuc-theo-nuoc` (Admin, DISTINCT
  khu_vuc mỗi nước đang bật qua index riêng). GS PH: gán khu vực PH + `pham_vi_quoc_gia` có PH.
  **"Mốc tồn cần giải trình" theo nước** (2026-11-13, v1.591, migration 0167 `quoc_gia.moc_ton_giai_trinh`, VN 5 / PH 1): nhánh "Chưa GT >N ngày"
  (`needGiaiTrinh.ts NEED_CHUA_GT_5_NGAY`, tên giữ nguyên) = `AGE >= MOC_TON_GIAI_TRINH_EXPR` (subquery `quoc_gia` theo `c.quoc_gia`, mặc định 5) →
  NEED_TONG, thẻ, cột nhóm tồn, chốt số đều theo. Mọi nơi dùng NEED_* phải có alias `c` là case_dvbh/case_hieu_luc (cần cột `quoc_gia`).
  Admin sửa ở Cài đặt > Quốc gia (PUT /api/quoc-gia/nuoc `moc_ton_giai_trinh`, bump settings/cases/giai_trinh). UI đổi nhãn qua `nhanTheoMoc`.
  Every user views ONE country at a time — the "Tất cả quốc gia" option was removed 2026-11-11 (owner); a full-scope user
  without/with an invalid `?qg=` gets VN (`chonQuocGia`), the mixed base scope is now only for cron/partner/import.
  Since 2026-11-11 the import also accepts an explicit `quoc_gia` field per row (auto qs `SEND_QUOC_GIA`, by download
  source; empty = VN, unknown code → error + ID-pattern fallback): used on INSERT and re-written on an existing case whose
  stored country differs (counted as GHI_DE); not part of `crm_hash`. Rows without the key keep the ID-pattern rule.
  Per-country views/table copies: VN+ID in migration 0149 (history copied from the base tables), new countries created at
  runtime from the base DDL (`lib/quocGiaKichHoat.ts`, on Admin enable + every cron chốt). Cron chốt/17:30/retry loop all
  scopes (`lib/phamViChot.ts`), `warmDefaultReports` also warms VN. Telegram/`xoaBanPhamVi` check `laPhamViGoc(db)`.
  R2 "đã đóng" chunks stay ONE shared file per day (no extra R2 writes) but `POST /api/cases/da-dong-chunks` only returns
  rows of the request's country (`chonQuocGia`, rows without `quoc_gia` = VN); client IndexedDB keys carry the country.
  Lũy kế = VN only. Telegram 08:00/17:30 images are sent per COUNTRY scope to `quoc_gia.telegram_chat_id` (migration 0150,
  `lib/telegram.ts nhomTelegramCuaPhamVi`; "Tất cả"/NSKX scopes send nothing) and NEVER from local dev
  (`danhDauMoiTruongLocal`, `LOCAL_DEV_BYPASS_AUTH=true`). Partner API = all countries (owner decision). Catalogs
  (khu vực, KTV, settings lists, Đặt mua LK) are shared by all countries. No index on `quoc_gia` on purpose (low
  selectivity would mislead the planner).
- **Settings option translations (migration 0150, owner decision 2026-10-29)**: the 11 option tables in Settings (`ban_dich_en`/
  `ban_dich_id`, + `nhom_loi_en/id` on `settings_loai_vi_pham`; list in `routes/banDich.ts BANG_LUA_CHON`) have EN/ID
  translations — existing ones AI-translated in the migration, new ones typed by Admin in the "Bản dịch (EN / ID)" column
  (`components/BanDichCell.tsx`, `PUT /api/ban-dich`). Stored/sent values stay Vietnamese; the UI shows `dl(value)`
  (`frontend/src/lib/banDichDuLieu.ts`, dictionary from `GET /api/ban-dich` loaded after login when language ≠ vi). Wrap
  `dl()` only at render sites of these values (never compared/sent/Excel values). This is the one exception to "business
  data stays Vietnamese" in the i18n section below.
- **Cancelled cases (`huy_bo_at`) are excluded everywhere via VIEW `case_hieu_luc`** (migration 0133,
  2026-10-11): every report/list/dropdown READ query uses `case_hieu_luc`, not `case_dvbh`. Keep `case_dvbh`
  only for writes, single-case lookups by id (Admin can still open a cancelled case), and queries with
  `INDEXED BY` (not allowed on a view — add `huy_bo_at IS NULL` by hand there). New report queries must
  read the view. Column qualifiers must match: `case_hieu_luc.col`, never `case_dvbh.col`, when FROM is the view.
- `lib/` — shared business logic, not framework code. Notable ones:
  - `ratchet.ts` — column mapping (Vietnamese Excel headers → DB columns) and the one-way "ratchet"
    rule for the 4 violation-flag columns: once `true` in DB, an import can never flip it back to
    `false`. This is a direct port of the original Node/pg `import.js` (kept in repo root for
    reference, not used at runtime).
  - `importProcessor.ts` — the 3-branch decision per imported row (`GHI_MOI` new / `BO_QUA` no-op /
    `GHI_DE` real overwrite). Change detection compares `crm_hash` (SHA-256 of `BUSINESS_FIELDS`,
    see `ratchet.ts computeCrmHash`) instead of `SELECT *` + field-by-field diff — a 4th branch that
    used to fire a no-op "seen today" write for open cases with zero data change (`CAP_NHAT_MOC_
    THOI_GIAN`) was removed 2026-07-28 (business decision: not needed). Legacy rows with `crm_hash
    IS NULL` self-heal on next touch; run `POST /api/import/backfill-crm-hash` (Admin, paginated,
    loop until `remaining: 0`) once after deploying this feature to a DB that predates it, or the
    next import will treat every untouched row as "changed" in one batch.
  - `ageCalc.ts` — case age is computed against a fixed "00:00 Vietnam time" anchor
    (`AGE_ANCHOR`), not `datetime('now')` directly — D1's `datetime('now')` is UTC and must be
    shifted `+7 hours` first. All `thoi_gian_*` columns are stored as Vietnam **local** wall-clock
    time as imported (not UTC) — never apply a timezone conversion to them.
  - `dataVersions.ts` / `reportCache.ts` — the report-caching system (see below).
  - `precomputedCache.ts` — separate, simpler "compute-on-miss + explicit recompute-after-write"
    cache for dashboard filter/month dropdowns, keyed directly (no version-tag comparison).
  - `caLapRefresh.ts` — incremental recompute of the "ca lặp" (duplicate case) precompute table,
    keyed by affected `seri_san_pham` when possible, full recompute as a fallback safety net.
  - `daDongDayChunks.ts` — the R2 JSON-snapshot mechanism (see "R2 usage rules" below).
  - `moduleAccess.ts` — per-user module visibility logic (migration 0042). `effectiveModules(user)`
    is the single source of truth: Admin always gets everything; otherwise uses `user.modules` (JSON
    array from DB) if non-null, else falls back to `DEFAULT_MODULES_BY_ROLE[vai_tro]`. The flags
    `la_ktv_dvbh`/`la_ve_tinh`/`la_kho`/`la_ke_toan` auto-add `dat-mua-lk` and `tra-hang` to any
    base list. The 3 system modules (import/settings/users) are NOT in this system — they stay
    hardcoded to `requireRole("Admin")` in their routes.
  - `scopeDatMua.ts` — scope middleware for the "Đặt mua linh kiện" module. Uses user
    relationships (creator / Tram parent / GS assignment), not `khu_vuc_phu_trach`.
  - `dailySnapshot.ts` — runs at the daily cron: snapshots giai_trinh counts, pushes a PNG report
    image via Telegram (`telegram.ts` + `reportImage.ts`).
  - `canhBaoTon.ts` + `luongDoiTraTon.ts` — "Cảnh báo tồn" card (Quản lý tồn), frozen at 08:00. Since 2026-10-12 it
    has 5 metrics per level; `luongDoiTra7`/`luongDoiTra10` come from the external theodoidoimay Worker (open flow,
    exchange case not completed, age from mail `origin_at`), not D1 — so their bucket can carry `loi` when that Worker
    was unreachable at 08:00, and every hourly `DAILY_SNAPSHOT_CRON` fire retries (`retryLuongDoiTraSnapshot`).
    `getCanhBaoTonSnapshot`/`computeCanhBaoTonBuckets` take `Env` (need the Service Binding), not `D1Database`.
    **nskx1 (v1.722, 2026-12-05, migration 0187)**: Cấp 1 metric "NSKX tồn ≥1 ngày" = `NEED_NSKX_1_NGAY` (`DK_NSKX` of QL NSKX, moved shared
    consts `DK_NSKX`/`SVIP_EXPR` to `lib/nskxDatLoi.ts`). In `CAP1_KEYS`. No column in `canh_bao_ton_daily_log` (per-scope copies, dynamic countries →
    ALTER impossible in 1 migration): history + trend from `canh_bao_nskx_chot` (pham_vi, ngay, moc 08h00/12h00/17h30, theo_kv JSON) via `lib/nskxTon.ts`
    (`dbGoc`, no import of chotTon/canhBaoTon — loop lives in `phamViChot.ts`: `chotNskx12h` at gio===5 in DAILY_SNAPSHOT_CRON; 17h30 inside
    `chotGiaiTrinhNhom`). NSKX texts + VIP/S.VIP ≥24h texts (12:00 `guiKetQuaVip24hTelegram`, 17:30 `chotVaGuiNskx`) go to the separate NSKX group
    `quoc_gia.telegram_chat_id_nskx` (migration 0191, v1.734, `lib/telegram.ts nhomTelegramNskxCuaPhamVi`; empty → falls back to `telegram_chat_id`;
    VN = group "Báo cáo NSKX 3T"; owner 2026-12-06: tách khỏi nhóm kết quả giải trình, VIP gửi nhóm NSKX luôn). Telegram only when the moc row is newly inserted (ON CONFLICT DO NOTHING) → retries never double-send. Snapshot without nskx1
    (deploy day) is patched hourly by `boSungNskxNeuThieu` (called first in `retryLuongDoiTraSnapshot`); `getCanhBaoTonSnapshot` fills `loi: CHUA_CHOT`.
    `/cases/canh-bao-ton` returns `nskxChot`; `/canh-bao-ton-daily-trend` merges `nskx_1_ngay`. Admin preview `GET /api/settings/nskx-ton-preview?moc=`.
    **"Tồn TBP / Tồn CEO" log** (2026-10-29, migration 0151): every time the base-scope ("Tất cả") Cảnh báo tồn snapshot of
    today is written (08:00 chốt, self-heal, luồng đổi trả retry), `ghiLogChuyenCapCanhBao` diffs each level (Cấp 1 = TBP/TP
    DVBH, Cấp 2 = CEO) against the most recent earlier snapshot and inserts one row per case that newly entered it into
    `canh_bao_ton_chuyen_cap_log` (UNIQUE case+cap+ngay → idempotent; bumps domain `canh_bao_ton_log`, in
    `CASE_DETAIL_DOMAINS`). Shown in CaseDetail tab "GT tồn" as "Nhật ký hệ thống" — owner rule: log only, it is **NOT** a
    giải trình, so it lives in its own table and is returned as `chuyenCapLog`, never merged into `giai_trinh`/`giaiTrinh`.
  - `telegram.ts` — sends PNG images via Telegram Bot API (`sendTelegramPhoto`); used only by
    `dailySnapshot.ts` for the 17:30 VN daily report push.

#### Report caching: version-tag system (`dataVersions.ts` + `reportCache.ts`)

Read-heavy report/stat endpoints don't query source tables live on every request. Instead:
1. `data_versions` table holds one integer version per data **domain** (`blacklist`, `cases`,
   `dat_mua_lk`, `giai_trinh`, `giai_trinh_lap`, `ket_qua_goi`, `nap_gas_danh_gia`, `settings`,
   `tranh_chap`, `users`, `vi_pham`). Every write path calls `bumpVersions(db, [...domains])` right
   after (or in the same batch as) its actual write. `tranh_chap` was added 2026-07-29 (bumped by
   every write to `tranh_chap_tien_trinh`/`tranh_chap_log`); `dat_mua_lk` was added 2026-08-14
   for the "Đặt mua linh kiện" badge in `notifications/count` — bumped by every write in
   `datMuaLinhKien.ts`, `phieuXuatKho.ts`, `traHang.ts` (previously those writes bumped `cases`
   by mistake, causing unnecessary dashboard invalidation).
2. Report endpoints wrap their compute function in `cachedReport(db, key, domains, compute)`: it
   builds a version-tag from the declared domains (plus the current Vietnam-time date, since
   age-bucketed reports can change at midnight with zero writes), compares it to the tag stored in
   the cached envelope, and only re-runs `compute()` on a mismatch.
3. `YEU_CAU_BAO_CAO_TINH_SAN.md` is the spec for this system — it lists every wrapped endpoint and
   its declared domains. **When adding a new report endpoint or changing what tables an existing one
   reads, update the domain list there and in the corresponding `cachedReport()` call** — an
   endpoint that reads a table not in its domain list will silently serve stale cached data forever.
4. Domain `cases` is deliberately narrow: it only bumps on an actual CRM import
   (commit/sync-sheet with `GHI_MOI + GHI_DE > 0`), not on every write to `case_dvbh` — see the
   comment block at the top of `dataVersions.ts` before adding a new bump site.

This system exists because of a real production incident: live-computed stats were reading ~5.7M
rows/hour before caching. D1 has a 5M-rows-read/day soft budget on the Free plan — see
`KE_HOACH_TOI_UU_D1.md` for the full cost audit and remaining optimization stages if query costs
come up again.

#### D1 read-budget discipline: how "rows read/written" are actually counted

Before proposing a D1 query optimization, know what actually moves the billed number
([source](https://developers.cloudflare.com/d1/platform/pricing/)):

- **Billing is per row scanned, not per column, and not per byte.** `SELECT *` vs `SELECT id` on
  the same matched rows costs the *same* `rows_read` — column count/row size never affects the
  count. Narrowing a `SELECT` list only saves bytes transferred (Worker↔D1 latency/CPU), not the
  metered `rows_read` figure. Don't justify a `SELECT *` → narrow-projection change by "fewer rows
  read" — it isn't; justify it by "less to transfer" or "simpler comparison logic" if that's the
  real reason.
- **`rows_read` counts rows *scanned* to answer the query, not rows returned.** A `WHERE` on an
  unindexed column still has to scan every candidate row to decide which to keep, even if the
  result set is tiny — e.g. `computeDashboardFilters()`'s 7 `SELECT DISTINCT` calls
  (`routes/dashboard.ts`) each scan the full `case_dvbh` table because most of those dims aren't
  indexed, regardless of how few distinct values come back. A `WHERE id IN (...)` lookup (primary
  key) is the opposite case: it's a direct index seek, one row read per matched `id`, and narrowing
  the column list changes nothing about that count.
- **`rows_written` counts one row for the base table plus one more per index that the write's
  changed columns touch.** Updating an indexed column costs 2+ "rows written" (table + each index),
  not 1 — this is why `KE_HOACH_TOI_UU_D1.md` Giai đoạn 4 treats adding new dim indexes as a
  tradeoff to measure, not a free win, and it's real leverage for reducing writes: cutting an
  unnecessary `UPDATE` (e.g. the removed `CAP_NHAT_MOC_THOI_GIAN` branch, see `importProcessor.ts`
  above) saves more than trimming that same write's column list ever would.
- **Practical implication:** the actual lever for cutting `rows_read` is reducing *rows scanned*
  (a matching index, or a narrower `WHERE`/`IN` set) — not reducing columns selected. The lever for
  cutting `rows_written` is reducing *how many rows get written at all* (skip no-op writes) and
  *how many indexes a hot column touches* — not the payload size of the write.
- **"D1 DB is overloaded" (account-wide, lasts minutes during the pipeline import window, 2026-11-05)**: background/import
  writes that must not be lost go through `lib/d1Retry.ts withD1Retry` (only retries that error). It silently stopped the
  R2 "đã đóng" snapshot 03–05/11 (bg_error write failed too) → Danh sách tổng missed cases.
- **Latency = D1 queue time, not rows (audit 2026-11-07)**: one D1 DB runs ONE query at a time, so a 1 ms case search waits
  behind every 1–5 s report query, and "overloaded" = this DB's own queue passing ~10 s. Rank optimizations by
  `wrangler d1 insights … --sort-by=time` (total ms held), not only by rows read. Each sequential D1 round trip per request
  also queues separately — batch independent reads with `db.batch` (done in `loadUser` + `cachedReport`, v1.536). Before a
  recreate-table migration, re-create EVERY index of the old table: migration 0022 silently lost `idx_ket_qua_goi_ngay`
  (restored in 0154) and call-history-by-month scanned the whole table at ~5.5 s for months.
- **Max 100 COLUMNS per result set** (D1, "too many columns in result set") — and D1 also caps a TABLE at 100 columns.
  `case_dvbh` has **99 columns**: the 6 "sửa DT" columns (`dt_*_crm`, `dt_sua_*`) moved to `case_dt_sua` (0172, v1.619) and are
  UNUSED by code, but still physically there — dropping them is pending (see step 4 below). `c.*` /
  `SELECT *` from it (or `case_hieu_luc`) + computed columns must stay ≤ 100: at 99 columns a 2nd extra column silently broke the
  08:00 chốt (via the `CA_LAP_CTE`), Ca lặp, Ca thiếu LK and Nạp gas lists on 15–16/11 (fixed v1.608). List queries select `c.id`
  + their own columns, then `lib/ghepCotCa.ts ghepDuCotCa()` fetches the full case row by id; never `SELECT *` inside a CTE that
  adds computed columns. Adding a column to `case_dvbh` → grep for `c.*` / `SELECT *,` first.
- **RULE — column budget of `case_dvbh` (owner, 2026-11-17): IMPORTED values first, system-generated data in side tables.**
  The auto QuickSight/Odoo pipeline will add many new fields; `case_dvbh` slots are reserved for them.
  1. **Imported values** (CRM / Odoo / QuickSight source data) → columns of `case_dvbh`, OPTIONAL_FIELDS pattern (`ratchet.ts`:
     written only when the row has the key, hashed only when non-empty, NOT in `COLUMN_MAP`), while the table stays **≤ 95
     columns** (keep ≥ 5 free so `c.*` + a few computed columns fit in one result set). Until declared, unknown row keys are
     silently ignored by import, so the pipeline may start sending a field first, behind an env flag (pattern
     `SEND_SLA_KHONG_LOAI_TRU` / `SEND_QUOC_GIA`). Turning a new hashed field on rewrites every case that has a value ONCE (hash
     changes) — expected, same as earlier optional fields.
  2. **Data generated by the system/app** (manual edits + the CRM original they replace, who/when/why, confirmations, sync
     status, precomputes) → **1-1 side table keyed by case id**, pattern `case_dt_sua` (0172) / `case_hd_bh` / `case_lada`: NO FK
     to `case_dvbh` (keeps recreate-table possible), a row only when there is data, deleting the row = back to default.
     **Exception:** keep it in `case_dvbh` only when a side table would really hurt analysis/computation — filtered/grouped over
     ALL cases in hot report / `NEED_*` / chốt SQL, or needed by import per row — e.g. `huy_bo_at` (view `case_hieu_luc`),
     `nghi_ngo_tranh_chap`, `can_khao_sat`, `theo_doi_doi_tra`, `ca_lap_prior_*`, `khu_vuc` itself.
  **Side table now EXISTS (v1.620, migration 0173):** `case_dvbh_mo_rong` (`case_id` PK, `hash_mo_rong`, `updated_at` + one column per
  field; first field `trang_thai_odoo` = raw Odoo sub-status). New import field there = add a column (new migration) + its name in
  `ratchet.ts MO_RONG_FIELDS`; import writes it via `importProcessor.ts stmtGhiMoRong` (own hash, independent of crm_hash/BO_QUA),
  case detail merges the row into `case`, lists read it with a correlated PK lookup (`locCot.ts COT_LOC.trang_thai_odoo`) — never
  `JOIN`/`c.*` it into `case_dvbh` result sets.
  3. **Budget full (> 95):** first move more system columns out (candidates: `khu_vuc_crm`/`khu_vuc_sua_by`/`khu_vuc_sua_at`,
     `huy_bo_by`/`huy_bo_ly_do`, `nghi_ngo_tranh_chap_xac_nhan_*`, `theo_doi_doi_tra_xac_nhan_*`, `assigned_to`). Only if still
     full, new import fields go to a side table `case_dvbh_mo_rong` with its own `hash_mo_rong` (never folded into `crm_hash`),
     domain `case_mo_rong` (in `CASE_DETAIL_DOMAINS`), `LEFT JOIN` where shown.
  4. **How to move columns out** (done for `dt_*_crm`/`dt_sua_*`, v1.619): migration A creates the side table + copies (old code
     still works) → deploy code that reads/writes the side table → migration B re-copies with `INSERT OR IGNORE` (edits made in
     between) then `DROP INDEX` on the column + `ALTER TABLE case_dvbh DROP COLUMN` (the `SELECT *` views `case_hieu_luc*`
     survive it — verified locally). Never put migration B in `migrations/` before the deploy: `db:migrate:smarttrade` applies
     every pending file. **`DROP COLUMN` rewrites the WHOLE table** (~160k rows, DB ~900 MB): 6 drops in one migration failed on
     production 2026-11-17 with D1 "internal error" (7500) and rolled back cleanly — so drop ONE column per migration, off-hours
     (it holds the D1 queue while running), and check `pragma_table_info` after each. Import keeps manual values via `EXISTS (SELECT 1 FROM <side> WHERE …)` in `buildFullOverwrite` + a separate
     statement for the side table, flagged per row in `fetchExistingRows` (see `co_dt_sua`).
  Live column list: `SELECT name, type FROM pragma_table_info('case_dvbh')` on the smarttrade DB.
- **Max 100 bound parameters per statement** (D1-specific; plain SQLite allows ~32k). A dynamic
  `IN (?, ?, ...)` built from a data-driven list (ids, emails) fails with "too many SQL variables" once
  the list + other binds pass 100 — the Ca lặp Excel export did exactly this with ~3-4k prior ids
  (fixed 2026-10-09). Use `lib/d1InChunks.ts` `allInChunks()` (chunks into one `db.batch`) or a SQL
  subquery instead of passing the list; small fixed lists (khu vực, status constants) are fine.
- **Free vs Paid plan, for scale context:** Free = 5M rows-read/day hard cap (queries fail past it),
  100k rows-written/day hard cap. Workers Paid ($5/mo base, a specific dashboard subscription
  distinct from just having a card on file for R2 pay-as-you-go) = 25 **billion** rows-read/month
  included (≈833M/day-equivalent) + $0.001/million overage, 50 million rows-written/month included
  + $1/million overage — no hard cap, metered instead. Check current plan status in the Cloudflare
  dashboard (Workers & Pages → Plans) before treating the 5M/day figure as the live constraint.

#### R2 usage rules (important — ask before changing)

R2 (`REPORTS` binding) currently has exactly **one** legitimate write path: `recomputeDaDongDayChunks()`
in `daDongDayChunks.ts`, called only from the import commit/sync-sheet flow when
`GHI_MOI + GHI_DE > 0`. It snapshots completed ("đã đóng") cases as one JSON blob per calendar day
under `da-dong/day/<YYYY-MM-DD>.json`, with a SHA-256 hash per day tracked in
`da_dong_chunk_manifest` (migration 0029) so clients can diff-check which days need re-download, and
a per-file rate limiter (`r2DownloadRateLimit.ts`) applied at the call site in `routes/cases.ts`.
**Do not add a new R2 write trigger (compute-on-miss on read, a new cron, a new business action)
without asking the system owner first** — this was an explicit decision to keep R2 writes
predictable and infrequent. Note that `secrets.md` still says "not using R2" — that's stale; R2 was
reintroduced later specifically for this snapshot mechanism, and the wrangler configs' `r2_buckets`
blocks are current.

#### D1 migration constraint: FK-referenced tables can't use the "recreate table" pattern

D1 wraps each migration in an implicit transaction, so `PRAGMA foreign_keys=OFF` is a no-op mid
migration and explicit `BEGIN`/`COMMIT` is rejected outright. The repo's established pattern for
changing a `CHECK`/`UNIQUE` constraint (`CREATE x_new` → copy rows → `DROP x` → `RENAME`) only works
if **no other table currently holds a live FK-referencing row** into the table being recreated —
`DROP TABLE` does an implicit referential-integrity check against every child table. `users` in
particular is now referenced by ~10 other tables, so this pattern can no longer be used to alter
`users.vai_tro`'s CHECK constraint (worked for `vi_pham`/`giai_trinh` earlier only because they had
no live FK children at the time). Plain `ALTER TABLE ADD COLUMN` is unaffected and always safe.
Before proposing a recreate-table migration, `grep -rn "REFERENCES <table>" migrations/` first.

Migration files are numbered sequentially, applied in filename order — check `migrations/` for the
current max number before adding a new one (currently `0180`). **`0030` is intentionally used by two
files** (`0030_r2_snapshot_manifest.sql` and `0030_revert_thoi_gian_wallclock_utc.sql`) — this looks
like a bug but isn't fixable: wrangler tracks applied migrations by exact filename in the remote
`d1_migrations` table, and `0030_r2_snapshot_manifest.sql` was already applied to the `smarttrade`
production DB (2026-07-25) before the duplicate was noticed. Renaming it to `0031` to "fix" the
numbering breaks production (wrangler no longer recognizes the file as applied, re-runs `CREATE
TABLE`, fails with "already exists") — confirmed by hitting exactly this in production on
2026-07-28. Leave it as-is; never rename an already-applied migration file.

### Frontend (`frontend/src/`)

- `App.tsx` — top-level auth-state switch (loading/anonymous/pending/rejected/authenticated), then
  `MainApp` renders the sidebar + active module + a `CaseDetail` popup. Active module persists to
  `localStorage`. `caseStack` is a navigation stack (not a single case id) so the case-detail popup
  supports drilling into a related case (e.g. duplicate-case history) and returning via "back"
  without losing the original view mode/tab.
- `modules/` — one file per sidebar module, mirrors `backend/src/routes/`.
- `layout/navConfig.ts` — `ROLE_MODULES` defines the **default** module list per role; since
  migration 0042, per-user overrides are stored in `users.modules` and applied by the backend
  `moduleAccess.ts`. Both must stay in sync: `ROLE_MODULES` in `navConfig.ts` must match
  `DEFAULT_MODULES_BY_ROLE` in `backend/src/lib/moduleAccess.ts` — there is no shared/generated
  source, sync manually when changing either. The frontend uses the effective list returned by
  `GET /api/users/me` (field `modules_effectif`) to render the sidebar.
- `api/client.ts` — thin fetch wrapper (`api.get/post/patch/delete/postForm`); a 401 response
  redirects the whole page to `/api/auth/login` (session cookie expired), everything else surfaces
  as `ApiError` with the backend's `{error, message}` body.
- `theme/` — user-customizable theme (colors/fonts), separate from role-based module access.
  Preset **"apple"** (v1.671, 2026-11-27, boss-approved style, skill `giao-dien-apple`): `ThemeCustomColors.uiStyle = "apple"` makes
  `applyThemeColors()` set `html[data-ui-style="apple"]` (removed for every other preset); `applyFont()` sets `html[data-font]`
  (`customFont.ts` sets "custom"). The style layer lives at the end of `styles/tokens.css`: iOS palette vars, SF font stack only when
  `data-font="inter"`, `.rounded-lg/xl/2xl` → 12/16/20px, white `.rounded-xl|2xl.border` cards → transparent border + soft shadow,
  primary `button.bg-[var(--ocean-500|600)]` → pill, `header.bg-[var(--topbar-bg)]` → frosted glass. Light sidebar comes from
  `sidebarFrom/To` (#f6f6f8/#ececf0) → `deriveSidebarInk` switches to dark ink. Input violet ring rule untouched. Since v1.672 the DEFAULT is "apple" (`DEFAULT_LOCAL_THEME_CONFIG`, `DEFAULT_THEME`) — only
  devices with no saved `theme-config` get it; saved choices (incl. "ocean") are kept.
- `lib/closedDataCache.ts` — client-side IndexedDB cache paired with the R2 day-chunk system above;
  compares content hash from the manifest before re-fetching a day's chunk from R2.
- `i18n/` — UI language VI/EN/ID (i18next + react-i18next, 2026-10-28). Stored per account in
  `users.ngon_ngu` (migration 0146, `PATCH /api/auth/me {ngon_ngu}`), mirrored in localStorage
  `dvbh_ngon_ngu` for the login screen/boot; switcher `components/NgonNguSwitcher.tsx` (TopBar + login).
  **Only UI chrome is translated** — business data (khu vực, CRM/Odoo statuses, reasons, KTV names,
  notes), Excel cell values, Telegram images and server error messages stay Vietnamese (owner decision).
  Two mechanisms side by side: (1) frame (sidebar/topbar/login, v1.492) uses i18next keys `t("topbar.x")` in
  `i18n/locales/*.json`; nav labels use `nav.<moduleKey>`; (2) everything else (all modules, v1.494) uses
  `tr("<câu tiếng Việt>", ...args)` from `i18n/tr.ts` — the Vietnamese sentence IS the key, translations live in
  `i18n/tu-dien.json` (`{"<vi>": ["<en>", "<id>"]}`, `{0}` = params), missing key = stays Vietnamese. Language is
  fixed per page load (switching reloads); the dictionary loads in `main.tsx` BEFORE `bootstrap.tsx` so module-level
  constants get translated too. **Excel downloads (owner decision 2026-11-03, replaces "Excel stays Vietnamese")**:
  column HEADERS follow the user's language, cell values stay Vietnamese, file/sheet names unchanged. Internally
  `exportExcel.ts` still turns labels back into Vietnamese (`veTiengViet`) so saved column-picker templates survive a
  language switch; `lib/excelChung.ts` translates them only when writing the sheet / showing the picker (`tieuDeExcel`,
  "A - B" labels translated per part). Exception: the fixed "Mẫu tính lương" preset keeps its Vietnamese CRM headers.
  App-generated import templates (Khảo sát loại trừ, Gán CSKH hàng loạt) are translated too, so their parsers accept the
  VI/EN/ID header of each expected column (`napCacBanDichTieuDe`). New export header → add it to `tu-dien.json`.
  Dates (owner correction 2026-11-04, v1.520): ONLY date-time columns change — `taoSheetTuDong` turns a column into real
  Excel date cells only when every non-empty value is `yyyy-mm-dd[ hh:mm[:ss]]` AND at least one has a time; cells with
  time → `dd/mm/yyyy hh:mm:ss`, cells without → `dd/mm/yyyy` (wall-clock VN, no timezone shift). Date-only columns
  (`yyyy-mm-dd`), `dd/mm/yyyy` strings, ISO `T…Z` values and every other column stay exactly as before.
  New UI string: wrap in `tr("...")`, then `node frontend/scripts/i18n-kiem-tra.mjs` (lists untranslated keys;
  `--con-lai` lists unwrapped Vietnamese strings — most remaining ones are intentionally data/Excel/comparison
  values). Never wrap a value that is compared, sent to the server, or used as a key — wrap at the render site.
- `lib/loaiDeXuatCache.ts` — IndexedDB cache for `loai_de_xuat` options (spare-part proposal types),
  incremental sync pattern identical to the linh kien cache. `getOptionsForUser()` filters by the
  user's role flags (`la_ktv_dvbh`, `la_ve_tinh`, `vai_tro:…`) stored in `vai_tro_json` per entry,
  so the client can filter without an extra API call.

### Auth & roles

Google OAuth 2.0 implemented directly in the Worker (no Firebase/Auth0), session is a JWT in an
HttpOnly cookie (`dvbh_session`, see `middleware/session.ts` + `lib/jwt.ts`). New Google logins land
in `trang_thai_duyet = "Cho duyet"` (pending) until an Admin approves and assigns a role +
`khu_vuc_phu_trach`. `BOOTSTRAP_ADMIN_EMAIL` (in `wrangler*.jsonc` vars) auto-promotes its first
login to Admin — see `secrets.md` for the rotation/cleanup note on that value.

Nine roles (`VAI_TRO_VALUES` in `types.ts`): Admin, Viewer, QC, Giám sát, TBP DVBH, CSKH, TN CSKH,
TBP CSKH, KSNB Đối tác — each with a different module/region scope, see `navConfig.ts` and
`HANDOFF.md` "Vai trò & phân quyền" for the business rules behind each.

## Nhận việc từ Trợ lý Mây (tự sửa)
- Issue gắn nhãn `may:tu-sua` là việc do Trợ lý Mây chuyển sang, mã `MAY-xxxxx` ở tiêu đề. Sửa ĐÚNG phạm vi mô tả.
- Kiểm tra bắt buộc trước khi mở PR: `npm run build` (eslint chạy trước; đỏ = dừng). Flutter: `flutter analyze && flutter build web`.
- Nhánh `may/may-xxxxx`, PR vào `main`, tiêu đề bắt đầu bằng mã, mô tả tiếng Việt (nguyên nhân · cách sửa · cách thử), ghi `Closes #<issue>`.
- KHÔNG BAO GIỜ: sửa `firestore.rules`/`storage.rules`/hàm `hrLink`/secrets; chạy `firebase deploy` trần; đổi tính năng ngoài issue; xoá dữ liệu.
- Không chắc / cần người quyết: bình luận `MÂY: CẦN NGƯỜI` + lý do rồi dừng.
- Deploy do workflow `may-deploy` làm sau khi được duyệt — KHÔNG tự deploy trong lúc sửa.

<!-- may-ba-lan -->
## Ba làn xử lý của Trợ lý Mây (Giám đốc chốt 18/11/2026 — áp dụng VĨNH VIỄN cho app này)
Mỗi việc Mây giao thuộc MỘT trong ba làn. Khi viết ý tưởng / BRD, dòng đầu ghi `**Làn:** nhanh | thường | đầy đủ — <lý do 1 câu>`.
Mây xếp sai thì app ghi đúng làn: app ghi **nhanh** → Mây chuyển ngay sang làn nhanh (không đợi duyệt).
- **Làn nhanh** — xử lý trọn, KHÔNG qua duyệt, vài phút là xong (như Giám đốc chat trực tiếp với phiên này):
  lệnh của Giám đốc · cấp / sửa / thu hồi quyền cho người cụ thể · dữ liệu sai / trùng / kẹt (huỷ mềm, mở lại, đẩy lại, sửa trường có bằng chứng) ·
  thêm / sửa danh mục, cấu hình · lỗi rõ ràng sửa nhỏ không đổi luật · hỏi cách dùng (app đã làm được → hướng dẫn Cách 1 / Cách 2) · lấy số liệu.
  Cách làm: tra dữ liệu thật → ghi dữ liệu qua khối `may-thao-tac` (Mây tự ghi, lưu trước/sau) → sửa luôn nguyên nhân nếu là lỗi mã →
  kiểm → `## BÁO CÁO KẾT QUẢ` (Đã làm · Vì sao bị · Đã sửa · Không đụng tới). Cấp quyền: khai `cap_quyen` { nguoi, vai, vai_cao }.
- **Làn thường** — cải tiến nhỏ (thêm cột / bộ lọc / nút, đổi hiển thị, sắp xếp): ý tưởng + cách làm MỘT bản cụ thể, Giám đốc duyệt 1 lần là làm luôn.
- **Làn đầy đủ** — đổi luật / cách tính, tính năng lớn, đụng tiền / lương / thưởng / công nợ, phân quyền cả nhóm / chức danh, xoá thật,
  hồ sơ nhân sự, Upload Lada: đủ các bước ý tưởng → BRD → thẩm định → Giám đốc duyệt.
Phân vân giữa hai làn → chọn làn CAO hơn (an toàn hơn).

<!-- may-loi-du-lieu -->
## Máy chạy sai luật đã chốt = LỖI, sửa luôn (Giám đốc chốt 22/11/2026 — áp dụng VĨNH VIỄN)
- Dữ liệu / kết quả máy tạo ra sai so với luật Giám đốc đã chốt (đếm sai, chia sai người, lọc sai nhóm…) là **lỗi** → **làn nhanh**:
  sửa cho đúng luật đã chốt, chạy lại hoặc đếm số bản ghi bị sai, báo NGẮN (lỗi gì · vì sao · đã sửa · bao nhiêu bản ghi). Không đụng dữ liệu
  đã đẩy sang hệ thống ngoài (Lada…) — chỉ liệt kê để người điều phối xử lý.
- KHÔNG biến lỗi thành đề xuất đổi luật, KHÔNG hỏi lại Giám đốc điều luật đã chốt, KHÔNG viết dài theo khuôn làn đầy đủ.
- Người báo hỏi thêm việc khác trong cùng báo cáo → ghi 1 dòng "Tách việc riêng: …", không gộp vào bản sửa lỗi.

- **Tỷ lệ giải trình theo ngày (v1.654, 2026-11-25)**: dòng CTV/TEST (`KHONG_GOP_SO_CHOT`) bị ẩn trong `gopDongTheoKhuVuc` (Tổng cộng cộng từ các dòng
  trên trình duyệt nên cũng không tính). Kỳ xem tháng hoặc "Từ – đến" (`daysInRangeList`, ≤93 ngày, API `tu_ngay/den_ngay` sẵn có); cột "Tổng" sticky
  `left-[9rem]` (cột Khu vực cố định 9rem) — đổi bề rộng cột Khu vực phải đổi cả offset này.
  v1.655: màu cảnh báo `mauTyLe` (yellow-100 / orange-300 / red-500) — ô "Loại trừ" = `MAU_LOAI_TRU` xám kẻ sọc (v1.657) — giữ khác hẳn màu cảnh báo.
  v1.658: `mauTyLe` nền nhạt (emerald/yellow/orange/red -50..100), viền tím `VIEN_*` = box-shadow inset (tên class viết nguyên văn — Tailwind JIT không đọc chuỗi ghép).
  v1.659: Admin sửa tay `da_giai_trinh` (PUT /api/cases/giai-trinh-daily-log, nhật ký `giai_trinh_daily_log_sua` migration 0180, 1 bảng chung có cột
  `pham_vi` = hauToPhamVi) — request ghi phải tự `bocPhamVi(dbGoc(db), {qg, pv})` từ thân (middleware chỉ bọc phạm vi cho GET).
- **Chi tiết giải trình theo ngày (v1.721, 2026-12-05, migration 0186)**: chủ hệ thống: "giải thích chi tiết lịch sử giải trình theo id khi click vào 1 ngày bất kỳ".
  `chotGiaiTrinhDailyLog` (17:30) ghi thêm `giai_trinh_ds_id_ngay` (pham_vi = hauToPhamVi, ngay, khu_vuc, ids JSON, moc_luc = generated_at snapshot 08:00, chot_luc,
  nguon) qua `dbGoc`, ON CONFLICT DO NOTHING, lỗi không chặn chốt / Telegram. `computeTonDailyEntries` trả thêm `since`. API `GET /api/cases/giai-trinh-chi-tiet-ngay?ngay=&ds_khu_vuc=a,b`
  (rỗng = mọi khu vực trong quyền): đọc 0186 → không có thì `daily_snapshot` "khac|all" ngày đó (ngày đã qua: ghi bù nguon='snapshot'; hôm nay: nguon='tam_tinh',
  chot_luc giả định 17:30) → log `giai_trinh` theo `case_id IN json_each` + `ngay_giai_trinh > moc_luc` (< ngày+32) + `case_dvbh` theo PK + tên KTV chuẩn.
  Không cachedReport (chỉ chạy khi bấm, đọc theo khoá). Frontend `components/ChiTietGiaiTrinhNgayModal.tsx` (LuongNgang của SuaChuaPanel + BangMay); ô bảng
  BacklogModule mở popup này cho mọi vai trò, `sua` (OSuaGiaiTrinh) chỉ gắn khi Admin → nút "✎ Sửa số" mở SuaSoGiaiTrinhModal như cũ.
- **Ngày loại trừ giải trình theo nước (v1.662, migration 0181)**: `settings_giai_trinh_exclude_ngay.khu_vuc` dòng "toàn bộ" = `__ALL__:<mã nước>`
  (`lib/quocGia.ts` `khuVucLoaiTruToanBo` / `nuocCuaLoaiTruToanBo` / `locLoaiTruTheoNuoc`; `__ALL__` trần = VN). Mọi chỗ đọc bảng này phải lọc qua
  `locLoaiTruTheoNuoc(rows, quocGiaCua(db))`. POST Cài đặt nhận `quocGia` (request ghi không có `?qg`). UNIQUE(ngay, khu_vuc) giữ nguyên — VN và PH
  khai cùng ngày không đụng nhau.
- **Tháng nhớ localStorage theo nước (v1.662)**: màn tự quản tháng (`useLocalStorageState("filters:…-thang")`) phải gọi `useThangHopLe(thang, setThang,
  months)` (`lib/thangHopLe.ts`) — đã gắn CaLap / NapGas / Survey; FilterBar tự xử lý riêng.
- **Báo cáo lý do giải trình theo tháng (v1.663)**: tên lý do hiển thị qua `gt()` (bản dịch `settings_ly_do`); khoá nhóm / Excel vẫn tiếng Việt.
- **Báo cáo lý do giải trình theo tháng (v1.664)**: `lib/explanationReasonReport.ts` chọn dòng giai_trinh cuối trong tháng với điều kiện `ly_do_cham <> LY_DO_CA_KET_THUC` (dòng tự sinh của `autoLogCaKetThuc.ts`); khoá cache đổi `giai-trinh-ly-do-thang-v2` để bỏ số cũ.
- **Ngày lễ PH tự động (v1.667)**: `lib/ngayLeTuDong.ts tuDongThemNgayLe(db)` — `NUOC_TU_DONG_NGAY_LE = ["PH"]`, fetch `https://date.nager.at/api/v3/PublicHolidays/<năm>/PH` (năm nay + năm sau, chỉ `global`), INSERT `settings_giai_trinh_exclude_ngay` `__ALL__:PH` ON CONFLICT DO NOTHING, `nguoi_tao` = user hệ thống; ngày đã thêm nhớ ở `cai_dat_he_thong` khoá `ngay_le_tu_dong_PH` (JSON) để Admin xoá không bị thêm lại. Gọi ở cron `0 20 * * *` (VI_PHAM_SHEET_SYNC_CRON) + `POST /api/settings/giai-trinh-exclude-ngay/ngay-le-tu-dong` (Admin). Không bump domain (bảng này dùng dấu vân tay riêng ở cases.ts).
- **Khu vực = tài khoản KTV PH (v1.668, migration 0182)**: CRM PH ghi `(denverym.svph) Denver Y. Maniclang` (KTV) vào cột khu vực → 7 ca thành dòng lạ ở
  "Báo cáo tồn theo khu vực". Chủ hệ thống chọn "Gộp vào MM": `MA_KHU_VUC_TAI_KHOAN["denverym.svph"] = "MM"` (`lib/khuVucTheoKtv.ts`, áp lúc import),
  `KHU_VUC_GOP` (frontend, gộp hiển thị báo cáo ca hiện tại; bảng số chốt theo ngày vẫn ẩn dòng này như CTV/TEST), migration 0182 chuyển ca cũ + bump `cases`.

## Chi tiết ca v2 "8 bước" (v1.673, 2026-11-27)

- `lib/buocQuyTrinh.ts` — `tinhBuocQuyTrinh({ca, lichHen, lkOrders, soPo, scDon, daTaiLk, daTaiSc})` → 8 `BuocQuyTrinh` (xong / dang / chua / bo_qua,
  luc, nguoi, cachTruocMs, chiSo, ghiChu). Pure, reads only data CaseDetail already fetched (no extra API / D1). `lucToMs` accepts "YYYY-MM-DD HH:MM:SS"
  (VN), ISO with offset, and date-only (→ 00:00 VN). Steps 7–8 come from suachua `case-timeline` phieu_gui (`gui_xe_luc` / `kho_nhan_luc` / `admin_nhan_luc`).
  `daTaiLk/daTaiSc=false` (API loading / error) never yields "bo_qua".
- `modules/chiTietCaV2/ChiTietCaV2.tsx` + `chiTietCaV2.css` (plain CSS, container query `cdv2` on `.cdv2-root`). CaseDetail computes `ketQuaBuoc` once
  (also feeds v1 `quyTrinh8Buoc`), builds `khoiTheoBuoc` from the SAME v1 content nodes (infoContent, muaHangContent, giaiTrinhContent…), so permissions /
  dialogs are unchanged. `giaoDienCt` state ← localStorage `case-detail-ui` (default "v2"). Old tab keys (prop `tab` from `openCase(id, tab)` /
  `onTabChange`) are mapped to a step (`TAB_BUOC`) or a side tab via `v2YeuCauMo`; the default first tab (giai-trinh / info) on open does not auto-open a step.
- v1: `components/LuongTamBuoc.tsx` (horizontal 8-step line + "Xem chi tiết") at the top of `TienTrinhChung` (prop `quyTrinh`), events carry `buocQt`
  ("B3 Đặt LK"…), plus Odoo appointment events (B2) and suachua phieu-gui milestones when the suachua flow lacks them.
- Built with 2 parallel sessions (v1 Tiến trình chung on branch `claude/v1-tien-trinh-8-buoc-176db3`, read-only inventory `docs/kiem-ke-chi-tiet-ca-v1-v2.md`).
- v1.674: steps 7–8 = part-return ("xác") progress from suachua v1.169 field `don_vi[].xac` (`SuaChuaXac` in `lib/suaChuaTimeline.ts`): no shipment →
  both "chua" with note "Chưa có linh kiện bảo hành gửi nên chưa có xác"; shipment without xác yet → 7 "dang" (luc = first shipment tao_luc); all xác have `tt` →
  7 "xong" (max `xl_luc`); 8 from box (`thung.trang_thai` / `kt_luc`), ended outside box → 8 "bo_qua". Old API without `xac` → 7 "dang". `KetQuaBuocQuyTrinh`
  now carries `choMs`, `tongMs`, `tomTat`, `tomTatTong` shown identically by v2 (`ChiTietCaV2`) and v1 (`LuongTamBuoc`); v1 tiles show `ghiChu` for any state.
- v1.675: steps 7–8 count repair xác too (`don_vi[].xac_sua_chua[]`, suachua v1.170) together with unit xác (SL summed); a repair unit not finished
  (no phieu_tra, trang_thai not `ket_thuc*`) keeps step 7 "dang" ("Đang sửa chữa — chờ xác định xác") instead of "no xác". Expanded popup (v1 and v2):
  outer wrapper has no padding, box `w-[98vw] h-[98dvh]` (was 95vw × 92vh for v1; v2 was clamped to ~97% by the outer `sm:p-6`).
- v1.676 (2026-11-28): step 7 = return shipment (`phieu_gui`: done when every phieu has `admin_nhan_luc`; dang notes from gui_xe / kho_nhan; đơn without
  phieu counts as received once it has units); step 8 = xác progress, only after 7 is done (pending xác → "Chờ xử lý xác (n/m)", `trong_thung` → "Chờ trả xác
  cho đối tác", all final → xong: `da_tra` at thung `kt_luc` "Trả xác thành công", others at `xl_luc` with result label). No-xác hướng → 8 bo_qua.
- v1.686 (2026-12-02): steps 7–8 re-defined by owner. 7 "Trả xác" = whole warranty repair / replace process: done when EVERY unit `luong` (suachua
  `partnerCaseFlow.tinhLuong`, đơn not yet split → `don.luong`) is all "xong" (time = max last milestone `at`); otherwise dang "Đang chờ: <labels of first
  non-xong / loi milestone>". Old API without `luong` → done when every unit is `ket_thuc*` or phieu_tra `ktv_da_nhan` / `ket_thuc_khong_gui`. 8 "XN xác" = xác
  handling only (pending → in box → final); xong only after 7 xong; no xác after 7 xong → bo_qua. SLA 7 end = warranty done; SLA 8 start = warranty done.
- v1.687: step 7 is never done while any đơn has no units (`trang_thai_cha` ≠ `huy_thung`) or no unit exists — parent `luong` stops at xac_nhan_sl and
  could be all "xong" when there is no phieu_gui.
- v1.688: Tiến trình chung timeline — every suachua `luong` milestone (incl. phieu_tra / kho gửi trả / KTV nhận) gets badge B7; new cluster
  `xac|<don>` "Trả xác đối tác" (B8) from `don_vi[].xac` + `xac_sua_chua[]`: box created / sent to KT / KT approved (once per box) or `xl_luc` for
  outside-box results. Step 8 = return xác to PARTNER, never return to KTV.
- v1.678 (2026-11-28): v2 side tab "Tiến trình chung" renders `<TienTrinhChung>` WITHOUT `quyTrinh` (`noiDungTabPhuV2`), so the 8-step line is not
  shown twice; v1 keeps `tienTrinhChungContent` with it. Mobile: `chiTietCaV2.css` block `@container cdv2 (max-width: 700px)` (meta grouped list, 84px
  tiles, compact `chua` cards, `.cdv2-bar` = sticky glass bottom bar rendering `hanhDong` a 2nd time while `.cdv2-sum .cdv2-acts` is hidden; `:empty` hides
  it); strip auto-scrolls horizontally to `.cdv2-tile.dang` (scrollLeft only). Header: right controls `max-md:absolute` top-right, title `max-md:w-full`.
  `components/ui/Modal.tsx`: < sm = bottom-sheet (items-end, rounded-t-[22px], grab bar, safe-area padding, max-h 92dvh) — app-wide.
- v1.679 (2026-11-28): `TienTrinhChung` prop `v2` (passed only by `noiDungTabPhuV2`). Segmented `.ttc-seg` Rút gọn | Đầy đủ, localStorage
  `dvbh_ttc_rut_gon_v2` (default true) / `dvbh_ttc_rut_gon` (v1, default false); compact row = `ttc-rg` button toggling per-card `moRg`; "cách mốc trước"
  hidden in compact. Styling hooks `ttc-*` (ttc-time, ttc-nd, ttc-dong, ttc-tieude, ttc-ngay/-h/-b, ttc-the.co-luong, ttc-chinh, ttc-luong, ttc-chips, ttc-log)
  styled in `chiTietCaV2.css` under `.ttc-v2` (+ `@container cdv2 (min-width: 960px)` 2-column day / card layout). `.cdv2-bar` z-index 30 (LuongNgang dots are z-10).
- v1.679 (2026-11-28): per-step SLA. `lib/gioLamViec.ts` `phutLamViec(tu, den, "vp"|"ktv"|"lich", ngayNghi)` (VN time; vp = Mon–Fri 8–12 + 13:30–17:30,
  Sat 8–12; ktv = 7–19 every day; both skip `ngayNghi`). `SLA_BUOC` + `mocSla` in `buocQuyTrinh.ts` (start/end per step, LK events `tn_da_duyet`,
  `thieu_lk_kho_da_cap_nhat`/`thieu_lk_kho_xac_nhan_hang_ve`, `pxk_ktv_da_nhan`); `BuocQuyTrinh.sla` {hanPhut, daDungPhut, quaHan, nhan}; running steps use now.
  CaseDetail loads `/settings/giai-trinh-exclude-ngay` (staleTime 1h) and keeps rows for `__ALL__[:<nuoc>]` or the case's khu_vuc as `ngayNghi`.
  Shown in v2 tiles (chip Đạt / Trong hạn / Quá SLA) + card line "⏱ …", v1 LuongTamBuoc (red "Quá SLA" chip, tooltip, detail list), summary "N bước quá SLA".

## Ticket thiếu hàng "Kết thúc" (v1.680, 2026-11-30)

- Ticket thiếu hàng (`thieu_lk` của đơn từ app Đặt linh kiện) coi là ĐÃ XONG khi có `ngay_hang_ve_thuc_te` HOẶC sự kiện cuối của ticket là `thieu_lk_ket_thuc`
  (helper `ticketKetThuc()` ở `frontend/src/lib/linhKienTimeline.ts`, sự kiện chia theo ticket bằng `suKienCuaTicket()` — chuyển từ `ThieuHangPanel.tsx`).
- Dùng ở: `MuaHangPanel` (ThieuHangBox), `ThieuHangPanel` (nhãn + luồng dừng ở mốc "Kết thúc", bỏ chặng giao KTV), `GiaiTrinhLichSu` (chip), `buocQuyTrinh` bước 4.
- Ca vẫn tồn tới khi CRM có thời gian hoàn thành — ticket/đơn không đóng ca.

- **Excel dịch giá trị (v1.682, 2026-11-30)**: `lib/excelChung.ts` `giaTriExcel()` dịch ô chuỗi qua `gt()` khi ngôn ngữ ≠ vi (ô ghép "; " / ", " dịch từng phần).
  `taoSheetTuDong(..., giuTieuDe, giuGiaTri)`: cột trong `giuTieuDe` (mẫu Form tồn) giữ cả giá trị; `giuGiaTri=true` cho file MẪU sẽ được tải lên lại
  (KhaoSatLoaiTru). File mẫu mới để nhập lại phải truyền `giuGiaTri=true`. Mẫu tính lương / báo cáo không qua hàm này nên giữ tiếng Việt.
- **Excel tô màu + dịch toàn app (v1.724, 2026-12-05)**: KHÔNG gọi `XLSX.writeFile` trực tiếp nữa — dùng `ghiFileExcel(XLSX, wb, ten, { khongDich? })`
  (`lib/excelChung.ts`) với `XLSX = await napXlsxGhi()` (xlsx-js-style; đọc file vẫn dùng "xlsx"). Hàm: `dichSheet` (tieuDeExcel → giaTriExcel mọi ô chuỗi,
  bỏ khi vi / khongDich) + `lamDepSheet` nếu sheet chưa có ô nào mang `.s` (sheet tự tô như baoCaoThangExcel giữ nguyên). File mẫu tải lên lại / Mẫu tính
  lương / báo cáo truyền `khongDich: true`. `NGUONG_TO_TUNG_O = 400k` ô. `tieuDeExcel` nay dịch nhãn đánh số "N. …".

- **Giải trình thiếu LK bỏ đơn huỷ / từ chối (v1.700, 2026-12-03)**: `CaseDetail.tsx` danh sách chọn mã đơn lọc `donLkHuyTuChoi` (`lib/linhKienTimeline.ts`,
  trạng thái đơn linh-kien-app chuẩn hoá: da_huy / ke_toan_huy / tn_tu_choi / tu_choi / thieu_lk_huy_bo) + `donBhHuyTuChoi` (`lib/suaChuaTimeline.ts`: trang_thai_cha
  huy_thung, hoặc mọi đơn vị ket_thuc_tu_choi; đơn chưa tách xét giai_doan ket_thuc_tu_choi / thung_da_huy). Chỉ lọc danh sách, server không đổi.

- **Form tồn cho mọi danh sách ca (v1.699, 2026-12-03)**: `lib/exportExcel.ts` — 3 mẫu cố định (Mẫu tính lương · Mẫu tính báo cáo · Form tồn) hiện
  cho mọi file `laDongCa`, không còn khoá theo tên file `quan_ly_ton` (hằng `FILE_CO_FORM_TON` đã bỏ). Cột Quản lý tồn file khác không có → trống.

- **Cache dashboard months / filters hết hạn theo ngày (v1.683, 2026-12-01)**: `getOrComputeTrongNgay` trong `lib/precomputedCache.ts` (so `date(updated_at,'+7 hours')`
  với hôm nay VN). Lý do: `recomputeDashboardCaches` (waitUntil sau import) không còn ghi được từ 03/11 mà không có `bg_error` → bản theo phạm vi
  (`precomputed_cache_<qg>`) kẹt vĩnh viễn (PH months = [] từ 10/11). Cache nào chỉ dựa vào tác vụ nền sau import thì nên có hạn tự thân như vậy.

- **SỰ CỐ v1.683 → v1.684 (2026-12-01)**: `getOrComputeTrongNgay` (tính lại ĐỒNG BỘ khi bản lưu cũ hơn hôm nay) áp cho `/dashboard/filters` → mỗi request quét 9 lượt,
  D1 overloaded toàn app ~4 giờ (log out, đếm 0). Đã rollback + bỏ hàm đó. Thay bằng `docCacheKemHan` + `nhanLamMoiTrongNgay` (UPDATE có điều kiện = khoá
  1 request / ngày / phạm vi) + làm mới ở `waitUntil`, CHỈ cho `/dashboard/months` (đọc tăng dần qua index). Mẫu này là cách duy nhất được phép để làm mới cache nặng.

## Log hẹn lịch sang app Vi phạm (v1.685, 2026-12-02)

- `routes/partnerApi.ts`: `CASE_LOOKUP_COLUMNS` thêm `lich_hen`; `chuanHoaLichHen()` đổi chuỗi JSON Odoo (migration 0142) thành mảng
  `{stt, ngay_tao, thoi_gian_hen, nguoi_hen_lich, ly_do, trang_thai, trang_thai_label, ghi_chu, anh_bang_chung: string[]}`, sắp `ngay_tao` tăng dần.
  Không thêm truy vấn D1. Trường bổ sung → các đối tác khác dùng case-lookup bỏ qua được.
- Odoo không có "lý do" riêng: `ly_do` = nhãn từ `nguoi_hen_lich` (technician → "KTV hẹn lịch", customer → "Khách hàng hẹn lại lịch").
- Phía app vi phạm (repo `vi pham app`): `CaseLookupPanel.tsx` khối "Lịch sử hẹn lịch"; cache cũ thiếu trường này → tự đồng bộ lại 1 lần (im lặng).

- **Phân loại lý do giải trình (v1.689, 2026-12-02, migration 0183)**: `settings_ly_do.phan_loai` ∈ {"Chủ quan","Khách quan", NULL}; hằng số `PHAN_LOAI_LY_DO`
  ở `routes/settings.ts` + `SettingsModule.tsx` (đồng bộ tay). Lý do tự động (ETX, Case đã được kết thúc, Giải trình qua tranh chấp) để `bat_tat = 0`: ẩn khỏi
  dropdown GS (`CaseDetail` lọc `bat_tat`, POST giải trình kiểm `bat_tat = 1`) nhưng luồng tự động ghi thẳng tên nên vẫn chạy.
- **Lý do tồn theo quốc gia (v1.786, 2026-12-11, migration 0199)** — chủ hệ thống: *"thêm và sửa các lý do này trong danh sách lý do tồn của PH"* (file
  "Copy of 3. Reasons 09122026.xlsx", sheet Overdue reason, 26 lý do LDQH + Reason Group). `settings_ly_do.quoc_gia` TEXT = mã nước nối dấu phẩy, NULL/'' = mọi nước.
  Migration: lý do cũ = mọi nước trừ PH (`group_concat` bảng `quoc_gia`); 26 lý do PH upsert theo `ten_ly_do` (trùng tên → thêm ",PH", ghi đè ban_dich_en theo
  file + ban_dich_id tự dịch + phan_loai theo Reason Group, bật lại `bat_tat`). "Thiếu linh kiện do Hãng" / "…do KTV/CTV/Trạm" = thuộc thiếu LK; "Thuộc diện
  tranh chấp cần xử lý" giữ thuộc tranh chấp. Lọc ở `frontend/src/lib/lyDoQuocGia.ts` (`lyDoApDungChoNuoc`) → `CaseDetail` `lyDoChonDuoc` (ô chọn + điền lại lần
  trước); `activeLyDo` (mọi nước) vẫn dùng cho thẻ cảnh báo. Backend POST/PATCH `/settings/ly-do` nhận `quoc_gia` (`chuanHoaQuocGiaLyDo`); POST giải trình
  CHƯA kiểm nước (chỉ lọc ở giao diện). Báo cáo lý do vẫn gom theo tên — dòng dùng chung cho cả VN và PH.
- **Cập nhật phân loại lý do PH (2026-12-12, migration 0200)** — chủ hệ thống: *"fix lại lý do quá hạn theo bảng mới"* (file "Phân loại lý do (updated).xlsx",
  26 dòng Name / Name (vi_VN) / Reason Group). So với 0199 chỉ khác 3 dòng, đều chỉ PH: "Lý do khác" Khách quan → Chủ quan; EN "Due to continuously unable to reach
  the customer", "Due to Karofi Technical Service app faulty". Migration xoá hash `content_versions` settings_ly_do + bump domain `settings`. Chỉ đổi dữ liệu, không đổi code.

## Báo cáo tháng — tải Excel (v1.691, 2026-12-02; tên menu "BC KPIs tháng" từ v1.696, module key vẫn `bao-cao-thang`)

- Module key `bao-cao-thang` (moduleAccess `DEFAULT_MODULES_BY_ROLE` Admin/Viewer/Giam sat/TBP DVBH ↔ navConfig `ROLE_MODULES`; UsersModule BC_MODULE_KEYS +
  CUSTOMIZABLE_MODULE_KEYS). Route `backend/src/routes/baoCaoThang.ts` mount `/api/bao-cao-thang`.
- `GET /hen-lich-120?thang=YYYY-MM` → `{ ktv (SurveyKhuVucRow dim ky_thuat_vien), khuVuc (dim khu_vuc), ktvTheoKhuVuc [{khu_vuc, rows}] (v1.692: 6 lần
  `docSurveyBaoCaoThang(..., khuVuc)` tuần tự cho MB1..MN3, bỏ khu vực ngoài scope), viTri, loi, tenMoiNhat, mocLoaiTru }`. `ktv` qua `docSurveyBaoCaoThang`
  (survey.ts — CÙNG khoá `survey/bao-cao-khu-vuc-v9` với tab Báo cáo khi chỉ chọn tháng). `loi` = case_hieu_luc tiếp nhận trong tháng, loi_120p=1, JOIN
  vi_pham "Loi 120 phut" mới nhất (ORDER BY ngay_ghi_nhan DESC, id DESC) đã xác nhận = đúng tập đếm `vi_pham_120p`; `lich_hen` được rút thành
  `ngay_tao_hen_dau_tien` trên server (không gửi JSON thô).
- `GET /kpi?thang=` → `{ nganh (computeBaoCaoNganh, khoá dashboard/bao-cao-nganh-v2), doanhThu (buildRevenueFilterClause + kpiEligibleClause gộp khu_vuc),
  caLap (computeCaLapTongQuan.khuVuc: loi_chot / raSoat), survey (dim khu_vuc), giaiTrinh { rows giai_trinh_daily_log, excludedNgay locLoaiTruTheoNuoc } }`.
  Các bước gọi TUẦN TỰ (ngân sách D1, tránh Promise.all).
- Frontend: `modules/BaoCaoThangModule.tsx` (chọn tháng, 2 thẻ), `lib/baoCaoThangExcel.ts` (xlsx import động; gộp khu vực qua khuVucGop /
  gopDongTheoKhuVuc, bỏ KHU_VUC_AN_KHOI_BAO_CAO; % = ô số định dạng 0.0%, ngày = serial Excel tính từ chuỗi giờ VN). Nội dung file tiếng Việt (theo mẫu KPI).
- v1.694: `/hen-lich-120` trả `{ ktvKv (dim khu_vuc_ktv, chỉ 7 cột 120' + nhom + loai_tru), viTri, loi, tenMoiNhat, mocLoaiTru, tinh_luc }` — bỏ
  ktv / khuVuc / ktvTheoKhuVuc riêng (8 lần tính → "D1 DB is overloaded"); frontend `tachKtvKv()` cộng ra. Cả 2 route bọc `soTrongNgay()`
  (precomputed_cache, khoá `rpt:bao-cao-thang/file-*`, ngày VN, `?tinh_lai=1`, chặn 2 phút) và `thuLaiKhiQuaTai()` (overloaded → 3s/6s).
- v1.695: `GET /trang-thai?thang=` → `{ "hen-lich-120" | "kpi": { tinh_luc, tinh_boi, la_hom_nay } | null }` (json_extract 2 dòng cache theo khoá
  `khoaFile()`); `soTrongNgay(..., nguoi, ...)` lưu `tinh_boi`. Màn: query `bao-cao-thang-trang-thai`, refetch sau mỗi lần tải; hộp xác nhận Tính lại.
- v1.697: khoá bản lưu `bct:bao-cao-thang/file-<loại>|thang=…|scope=…` (không "rpt:" để khỏi bị `donRacCacheBaoCao` xoá sau 7 ngày); `laThangCu()` →
  tháng đã qua dùng lại bản lưu bất kể ngày, chỉ `?tinh_lai=1` tính lại; `/trang-thai` thêm `thang_cu`, `dung_lai`.
- v1.698: `GET /chat-luong-tg?thang=` → `{ thang, rows }` (DK_TG = NSKX + Minh Thành VN, Hoàn thành XLSC, theo ngày HT, KHÔNG lọc archived_at; JOIN
  nskx_loi_loc / nskx_don_lk + `TT_LOI_LOC_EXPR` / `TT_DON_EXPR` export từ qlNskx.ts); `tinhDongTg()` tính cột thay hàm Excel (BANG_CHIU_PHI = sheet Note
  file mẫu, `tuanExcel15` = WEEKNUM type 15). `soTrongNgay` chia bản lưu > 300k ký tự thành `<key>|p<i>` (ghi 1 batch, dòng chính giữ `phan`).
  Frontend `taiFileChatLuongTg` (COT_TG 43 cột, `sheet()` thêm `cotTinh` / `mauTheoGiaTri` / `khongXuongDong`).
- v1.701: ca NSKX = `DK_NSKX` (lib/nskxDatLoi.ts, nơi duy nhất): doi_tac NSKX/[NSKX] OR khach_hang LIKE '%nskx%', VN — QL NSKX, đặt lõi, BC chất lượng
  kênh TG, tab NSKX chi tiết ca (`laCaQlNskx`). Migration 0184 partial index `idx_case_kh_nskx`; truy vấn KHÔNG có khoảng ngày phải tách UNION 2 nhánh
  (xem GET /ql-nskx/thang). lib/phamVi.ts (nút Phạm vi NSKX) giữ theo đối tác.
- v1.703: `PHIEN_BAN_FILE` (khoá bản lưu từng file, tăng khi sửa lỗi cách tính để bản tháng cũ cố định bị bỏ) — chat-luong-tg "-v2"; `khongDau()` so chữ
  không dấu (ĐHKK: "dieu hoa" trừ "quat dieu hoa"); "hết 1 năm" ≥ 365 ngày. Đối chiếu file NSKX T10+T11: T11 khớp 100% cột so được.
- v1.704: `DK_NSKX` thêm `c.mo_ta_loi LIKE '%nskx%'`; migration 0185 partial index `idx_case_mota_nskx`; /ql-nskx/thang 3 nhánh UNION ALL (mỗi nhánh loại
  ca của nhánh trước); `laCaQlNskx` xét mo_ta_loi; PHIEN_BAN_FILE chat-luong-tg "-v3".
- v1.705 (QL NSKX): `SVIP_EXPR` export ở routes/qlNskx.ts — ngày mua ≥ date(tiếp nhận, '-2 months') OR nhom_kh LIKE '%SVIP%'; COT_NSKX `svip` (list) +
  `ngay_mua` (date); /bao-cao `?svip=` + cột `ca_svip`; frontend QlNskxModule cột SVIP, lọc nhanh, BaoCaoTab ô chọn SVIP + drill mang lọc svip.
  (v1.723: `SVIP_EXPR`/`DK_NSKX` nay định nghĩa ở lib/nskxDatLoi.ts, qlNskx.ts re-export.)
- v1.723 (QL NSKX › Báo cáo): `MOC_GIO_SQL` trong qlNskx.ts thêm `gio_lt4, gio_4_6, gio_6_8, gio_8_12, gio_12_24, gio_tren24, gio_co` (so_gio_xu_ly) + bản `_moi`
  (COALESCE(so_gio_xu_ly_klt, so_gio_xu_ly)); điều kiện tinh_vao_kpi=1, đã hoàn thành, 0 ≤ giờ < 8760. Frontend BaoCaoTab: rowsTheoSla thay bộ `_moi`
  khi SLA mới, `trong6h = lt4 + 4_6`, `ty_6h = trong6h / gio_co`; cột giờ không drill.
- v1.714: chat-luong-tg đọc `don_bh` = json_group_array đơn `don_bao_hanh_odoo` theo case_id (mọi đơn, kể cả huỷ / lưu trữ); `lk_sua`, `lk_gui_bh`
  (TT_DON_BH = nhãn DON_BH_TRANG_THAI frontend); PHIEN_BAN_FILE chat-luong-tg "-v4".
- Định dạng (v1.693): file Báo cáo tháng dùng `xlsx-js-style` (import động qua `napXlsx()` — gói CommonJS, lấy `default` khi cần), cell `.s` style;
  `sheet(XLSX, rows, widths, { hangTieuDe, boCuoi, cotTyLe, cotLoi, cotKhop, cotTong })` tô màu chung. Các file xuất khác vẫn `xlsx` (không style).
- Đổi công thức ở màn gốc → file tự theo (dùng chung hàm). Thêm chỉ số KPI: thêm 1 phần tử vào `danhSachChiSo()` + bộ đếm trong `taiFileKpi`.

## Chuyển giao diện Apple — kiểm kê chức năng (2026-12-04, chưa đổi mã app)

- Trước khi chuyển bất kỳ màn nào sang khung Apple 3 cột (skill `giao-dien-apple` + `khung-giao-dien-3t`): đọc `docs/chuyen-doi-giao-dien/BANG_KIEM_CHUC_NANG.md`.
- Gốc kiểm kê máy: `docs/chuyen-doi-giao-dien/kiem-ke-goc.json` (chụp ở v1.705). Sau mỗi đợt chuyển chạy `node frontend/scripts/kiem-ke-chuc-nang.mjs --so-sanh`
  → phải "Đủ 100%"; mục cố ý bỏ / đổi tên ghi mục 6 của bảng kiểm. KHÔNG chạy lại chế độ không tham số (ghi đè gốc) trừ khi chủ ý chụp gốc mới.
- Script nhận module từ `App.tsx` (`active === "<key>" && <Comp`) + `navConfig.ts`; gắn file con theo đồ thị import (cả `lazy(import())`), dừng ở file module khác.
- Giữ nguyên tên khoá localStorage `filters:*`, `col-config:*`, `col-widths:*` khi đổi bảng / bộ lọc (người dùng mất bộ lọc đã lưu nếu đổi khoá).
- **Quyết định 04/12/2026**: cột icon xanh Apple sáng `#4aa0f6 → #2275d6`; thêm `react-router-dom`; cờ Giao diện mới / cũ lưu theo máy; gam màu cá nhân chỉ cho bản cũ.
- **Demo duyệt**: `docs/demo/dvbh-apple/dvbh-khung-apple.html` — SINH bởi `node docs/demo/dvbh-apple/tao-demo.mjs` (đọc demo EO gốc trong skill `giao-dien-apple`
  theo số dòng, có kiểm mốc dòng; sửa nội dung ở `noi-dung-dvbh.js`, không sửa tay file html). Công cụ bảng chính: ≥ 1400px chung hàng tiêu đề, < 1400px dải 2 dưới thanh trên.
- **GĐ1 (v1.706)**: `layout/KhungMoi.tsx` + `layout/navMoi.ts` (mọi khoá module trong `navConfig.ts` phải có đúng 1 lần — dev console cảnh báo nếu thiếu);
  CSS kit nạp bằng `?inline` chỉ khi khung mới (không import CSS kit kiểu thường — sẽ rò sang bản cũ). Router: `App.tsx` lấy module từ `location.pathname`,
  ca từ `?ca=` (effect dựng `caseStack` theo `location.key`; `openCase` đẩy state `{caMo, moi, tab}`, `pushCase` `{caMo}`; đóng / quay lại = lùi đúng số mục
  lịch sử app đã đẩy). Module mới thêm: khai báo ở `navConfig.ts` + `navMoi.ts`. `BangThongBao` / `GlobalSearch` (TopBar.tsx) dùng chung 2 khung.
- **GĐ2 (v1.707)**: `PaginatedTable` có 2 nhánh vẽ theo hằng `KHUNG_MOI` (đọc cờ 1 lần lúc tải trang): bản mới markup kit + `useChiemTb` (bảng chính → `#tb-tren`
  dải 2 trong `KhungMoi`), bản cũ JSX cũ. Hook của nhánh mới gọi KHÔNG điều kiện trước `if (KHUNG_MOI)`. Sửa logic cột / lọc / sắp → sửa phần dùng chung phía trên,
  không nhân đôi. Muốn tên bảng trên dải 2: truyền `tieuDe`.
- **GĐ3 (từ v1.708)**: chuyển 1 màn = (1) `<Tabs … lenTren />` cho tab chính; (2) bộ lọc / ⬇ Excel của bảng chính → `PaginatedTable locTren / congCuTren` (chỉ khi
  `KHUNG_MOI`; bản cũ giữ JSX cũ); (3) thao tác → `<ThanhViec buoc vaiTro moTa chinh phu />` khi `KHUNG_MOI`, ẩn nút trùng tại chỗ; (4) câu mới →
  `node frontend/scripts/i18n-them.mjs file.json`; (5) tick bảng kiểm + `--so-sanh`. headerExtra của module tự nằm ở dải 2.
- **Chi tiết ca GĐ3 (v1.709)**: popup giữ nguyên; khung mới thêm lớp `.gd` vào gốc popup + `ThanhViec trong z={70}` ở đáy (lớp > popup z-50 để tấm ⋯ nổi trên).
  Thêm nút thao tác mới cho chi tiết ca → thêm vào `phu` của ThanhViec này (chỉ khi `KHUNG_MOI`) và giữ bản cũ ở chỗ cũ.
- **Đợt A (v1.718)**: da chung khung mới nằm ở `gd/xanh-dvbh.css` (ô nhập không viền, `.tab-vien`, `.gd-modal*`); `Tabs` không `lenTren` = viên thuốc;
  `ThanhViec` (không `trong`) portal vào `#gd-goc > .app`.
- **Đợt B (v1.719)**: bộ lọc danh sách dùng `MultiSelectFilter` (giá trị nối `|`, có `nhanTatCa`); server dùng `multiValueAdHocClause` / `dimAdHocClause`
  (đã nhận nhiều giá trị) / `ktvLocClause` (nhiều KTV, ≤25). Không dùng `<Select>` 1 giá trị cho lọc mới. Settings: nút thêm mới viết
  `<NutThem label={tr("+ Thêm …")} onClick={…} />` (khung mới tự xuống thanh việc; máy kiểm kê nhận mẫu này).
- **Đợt E (v1.727)**: bộ lọc mới của màn -> bọc `<LocTren className="<class cũ>">…</LocTren>` (bộ lọc phụ bọc `<LocPhu dangLoc={…}>`); không đặt khối lọc giữa
  trang. Bảng chính của tab: `<BangMay chinh …>`. Nút tác động ở component con: `useViecThem("id-duy-nhat", KHUNG_MOI ? { label, onClick } : null)` + ẩn nút tại chỗ
  ở khung mới (màn phải có `ThanhViec`). Màn nhiều mục con: `<MucConHoacTab>` (cột 2).
- **Đợt D (v1.726)**: nút dùng `Btn` (khung mới tự thành viên thuốc; nhãn bắt đầu bằng emoji quen dùng tự thành icon nét — thêm emoji mới vào bảng
  `lib/iconNut.tsx`). Chọn chế độ 2–4 lựa chọn: `<ONhom value onChange options />` hoặc `<Select seg …/>` — KHÔNG tự viết nhóm nút nền xanh. Lọc theo danh
  sách vẫn dùng `MultiSelectFilter`. Màu biểu đồ: truyền màu cũ cũng được (`ChartCanvas` tự đổi sang màu iOS ở khung mới), màu mới nên dùng thẳng màu iOS.
- **Đợt C (v1.720)**: bảng mới có dữ liệu đã tải hết về máy → `<BangMay rows cot={[{ key, header, kieu, lay?, render }]} rowKey storageKey tieuDe dongTong? chinh? />`
  (`components/ui/BangMay.tsx`); bảng phân trang server → `PaginatedTable`. Không viết `<table>` tay cho danh sách / báo cáo. Dòng tổng: `dongTong={(dsSauLoc) => …}`
  (đánh dấu dòng tổng bằng 1 cờ riêng — đừng dùng tên trùng cột dữ liệu, vd Nạp gas có cột `tong`). Bảng trong thẻ / tab phụ để mặc định (không `chinh`) —
  `chinh` chiếm dải công cụ thanh trên. Còn giữ tự viết: bảng ma trận theo ngày (Quản lý tồn: tồn theo khu vực × ngày, tỷ lệ giải trình theo ngày; Tồn theo KTV; Lũy kế tốc độ miền), bảng tiêu đề
  2 tầng của Khảo sát, bảng nhập liệu cấu hình (Quốc gia, Quy đổi tỉnh, option Mua hàng trong Settings), bảng xem trước trong popup (Đặt lõi NSKX),
  kết quả ô tìm tồn kho, bảng phân tầng Khu vực / Nhóm / Trạm của Lý do giải trình, các bảng phụ trong Hồ sơ linh kiện / LK tương đương / NSKX của chi tiết ca.

## Odoo public media links in case detail (v1.717, 2026-12-05)

`anh_video_odoo` items may carry `share_url` (auto-qs `ODOO_SEND_MEDIA_SHARE`): `https://ocrm.happinno.com/share/media/<code>/<token>.<ts>.<sig>`, opens without
OCRM login (303 -> prodktv signed ~15 min -> file). Signature is server-side, re-signed on every Odoo read, cannot be built from `/ts/media/<token>`. Lifetime: partner
says ~2 months; a case closed 2026-09-30 still opened on 2026-12-05, so likely counted from signing. Frontend only (`ratchet.ts` stores the array verbatim via
`normalizeLichHen`): `parseAnhVideoOdoo` keeps `share_url` only if https (it goes into href/src); `OdooMediaTile` renders `<img loading=lazy referrerPolicy=no-referrer>`
from `share_url` for images, `onError` -> illustration + href `/ts/media`; `OdooMediaLinks` keeps one `TrangThaiShare` per case ("chua_ro"/"con_han"/"het_han", any
image loaded => con_han) so videos (never preloaded) link to `share_url` only when con_han. Caption switches by state (1 new i18n key).

## Notification badge clears once seen (v1.725, 2026-12-05)

- `lib/thongBaoDaXem.ts useThongBaoChuaXem(email, tong)` → `{ soMoi, danhDauDaXem }`; `tong` = `/notifications/count` canGiaiTrinh + choQc. localStorage
  `dvbh_tb_da_xem:<email>`: first load / total drops below → baseline = total; badge = max(0, total − baseline); opening the panel sets baseline = total.
  Used by `layout/KhungMoi.tsx` (bell "+N", mobile grid button) and `layout/TopBar.tsx` (red dot). Server count / panel content unchanged.

## Điểm thẻ vi phạm: 1 point = 1 pink card, month by ngay_ghi_nhan (v1.728, 2026-12-05)

- `lib/viPhamBaoCao.ts computeViPhamDiemThe`: both branches (`vi_pham`, `vi_pham_ktv`) filter `ngay_ghi_nhan` (was `ngay_chot`). Cache key renamed
  `bao-cao-vi-pham/diem-the-ghi-nhan` so old cached numbers are not served (cache is not busted by code deploys).
- `BaoCaoViPhamModule.tsx tinhThe`: `hongUnits = floor(diem)` (was `floor(diem / 4)`), base-4 to vàng / đỏ unchanged.

## Luật nhóm ca B2B / ĐMX / KRF toàn app (v1.729, 2026-12-05)

- Yêu cầu (nguyên văn): "Chốt logic chung cho toàn app từ tháng 12 (data cũ thì thôi): B2B = quốc gia VN và Mã ca có chữ T hoặc đối tác có chữ B2B.
  Kho đmx đổi tên thành ca "ĐMX" và lấy tất cả các trường hợp tên KH hoặc "Mô tả lỗi" hoặc loại yêu cầu có chứa đmx." Chủ hệ thống chọn thêm:
  ĐMX = gộp điều kiện cũ + mới; B2B xét trước ĐMX; KRF = ca VN còn lại; báo cáo khiếu nại (đợt 2) là tab trong Báo cáo tháng.
- Nơi định nghĩa duy nhất `backend/src/lib/phanLoaiCa.ts`: `b2bExpr(prefix)`, `dmxExpr(prefix)`, `nhomCaExpr(prefix)` ('B2B' | 'ĐMX' | 'KRF' |
  'Nước khác'), bản JS `phanLoaiCa()` (Lũy kế tính trong Worker — giữ khớp từng điều kiện với bản SQL), `apLuatNhomCa(ky)` + mốc `2026-12`.
  ĐMX so "dmx" sau khi đổi Đ/đ → d (LIKE của SQLite chỉ bỏ hoa thường với chữ ASCII). Frontend: `lib/nhomCa.ts` (mốc kỳ + thứ tự nhóm).
- Kiểm dữ liệu thật (SELECT, 05/12): mã Odoo thường "SC…" không có chữ T; mọi ca mã T+số / TSC… đều có đối tác B2B. Ca tiếp nhận 11+12/2026:
  B2B 485, ĐMX 5.894 (5.648 theo điều kiện cũ + 246 nhờ tên KH "[API ĐMX]" / mô tả lỗi), KRF 18.646, Nước khác 735.
- Áp dụng:
  - Lũy kế (`luyKeCompute.ts`): tháng ≥ 12/2026 phân loại B2B / ĐMX / SỰ CỐ theo luật chung (SELECT thêm quoc_gia, khach_hang, mo_ta_loi,
    loai_yeu_cau); tháng cũ giữ luật cũ (KHO ĐMX > đối tác B2B > SỰ CỐ). `useLuyKeChunked` đổi "KHO ĐMX" → "ĐMX" khi tải chunk (1 giá trị lọc);
    "Tốc độ theo miền" bỏ cả "ĐMX" lẫn "KHO ĐMX". Cron 08:00 chỉ tính lại tháng đang chạy → tháng cũ trên R2 không đổi.
  - Báo cáo theo ngành (`computeBaoCaoNganh`): thêm cột `nhom_ca` vào GROUP BY, khoá cache `BAO_CAO_NGANH_KEY` = "dashboard/bao-cao-nganh-v3".
    `BaoCaoNganhCard`: kỳ bắt đầu từ 12/2026 → cột 24h KRF / B2B / ĐMX (+ Nước khác nếu có ca); kỳ cũ giữ "đối tác KRF / Hãng khác" (cờ `krf`).
  - Chỉ số KPI tháng (`/bao-cao-thang/kpi`, file `-v2`): tháng ≥ 12/2026 khảo sát lấy dim `khu_vuc_nhom_ca` (nhom = "<khu vực>\u001f<nhóm ca>");
    Excel (`taiFileKpi`) thêm SLA / 24h nhóm ĐMX, RTAT cũ/mới (3e/3f a-b-c) và % KTV chủ động / % đã gọi hẹn 120' (6a1…6c2) theo nhóm ca.
  - Quản lý khảo sát › Báo cáo: `SURVEY_REPORT_DIMS` + `dimGroupExpr` thêm `nhom_ca`, `khu_vuc_nhom_ca`; UI chọn "Nhóm ca (B2B / ĐMX / KRF)",
    "Khu vực × Nhóm ca" (gộp mã khu vực lạ trong từng nhóm, nhãn "MB1 · B2B"); bấm số không mở danh sách (danh sách chưa có lọc nhóm ca).
  - Quản lý tồn: `NEED_B2B_1_NGAY` dùng `b2bExpr("c.")` (áp ngay, mọi kỳ).
- Chưa đổi (cần chủ hệ thống nói riêng): hàng đợi khảo sát loại ca ĐMX theo tên KH (`surveyConditions.ts`), `NEED_DMX_CUSTOMER` (tổng cần giải trình),
  tên nhóm "SỰ CỐ" của Lũy kế, bộ lọc Lũy kế đã lưu trên máy có giá trị "KHO ĐMX" (cần chọn lại "ĐMX").
- Đợt 2 (chưa làm): khiếu nại 48h — App Khiếu nại bắn API khi ghi nhận khiếu nại có ID CRM, DVBH thêm tab Khiếu nại ở Báo cáo tháng + nút kiểm tra
  thủ công + đồng bộ khi mở chi tiết ca.

## Khiếu nại 48h từ App Khiếu nại (v1.730, 2026-12-05) — đợt 2

- Yêu cầu: xem SRS mục "Khiếu nại 48h từ App Khiếu nại". Chi tiết logic: TONG_HOP_LOGIC mục "Khiếu nại từ App Khiếu nại".
- Mã: migration `0188_khieu_nai_ca.sql`; `lib/khieuNaiCa.ts` (`ghiKhieuNai` upsert + chặn bản cũ, `keoTuAppKhieuNai`, `docKhieuNaiTheoCa`,
  `baoCaoKhieuNaiThang`); `routes/khieuNai.ts` (`/api/khieu-nai/ca/:id`, `/ca/:id/dong-bo`, `/bao-cao`, `/kiem-tra`); `partnerApi.ts`
  `POST /khieu-nai` (giới hạn riêng 120 lần/phút/khoá, bucket `partner-khieu-nai-key-limit`); domain cache mới `khieu_nai`.
  Frontend: `components/KhieuNaiBaoCao.tsx` (tab), `components/KhieuNaiCaPanel.tsx` (chi tiết ca v1 + v2), `lib/khieuNai.ts` (nhãn trạng thái,
  nhãn "Co / Khong / Chua danh gia", số ngày tồn).
- Cấu hình: `wrangler.smarttrade.jsonc` thêm Service Binding `KHIEU_NAI_APP` → `tiepnhan` + var `KHIEU_NAI_APP_URL`; secret
  `KHIEU_NAI_APP_API_KEY` (`dat-khoa dvbh KHIEU_NAI_APP_API_KEY --dung-chung=dvbh_tiepnhan`; bên App Khiếu nại cùng giá trị ở `DVBH_DOC_API_KEY`).
  Chiều App Khiếu nại → DVBH dùng khoá đối tác sẵn có (`tiepnhan__DVBH_PARTNER_API_KEY` trong kho, dòng trong bảng khoá đối tác DVBH).
- Kiểm thử local (wrangler dev 2 app, khoá thử chỉ trên máy): API chỉ đọc App Khiếu nại thiếu / sai khoá → 401, thiếu tham số → 400, theo tháng trả đúng cột;
  DVBH "Kiểm tra" kéo 16 khiếu nại; bắn sang: khoá sai 401, thân sai 400, ghi 2, bản cũ không đè; báo cáo 2 đã kết thúc / 1 xong ≤ 48h;
  đồng bộ khi mở ca lần 2 trong 60 giây → bỏ qua; giao diện tab + khối chi tiết ca (1440px, 390px không tràn ngang).

## API số liệu cho hệ thống Giám đốc (v1.731, 2026-12-05)

- Mã: migration `0189_kpi_ngay_khu_vuc.sql`; `lib/kpiNgay.ts` (`chotKpiThang` 3 câu GROUP BY ngày × khu vực × nhóm ca rồi xoá + ghi lại cả tháng;
  `docTonChot0800`; `chotKpiDem` cho cron; `docKpiThangApi` gộp 2 mã B2B cũ / mới, tên ngắn, thứ tự khu vực cố định, `DINH_NGHIA_KPI`);
  `routes/mucTieu.ts` (`/api/muc-tieu/kpi`, `/thang` khoá `MUC_TIEU_API_KEY` so khớp thời gian hằng số, đệm Cache API 5 phút; `/chot-lai` Admin).
  Mount TRƯỚC `phamViMiddleware`. Cron: `VI_PHAM_SHEET_SYNC_CRON` = "0 17,20 * * *" ở CẢ 2 wrangler config; nhánh giờ 17 UTC chỉ chốt KPI rồi return
  (tránh archive ngày 1 chạy 2 lần).
- Kiểm thử local (khoá thử chỉ trên máy): chốt lại không đăng nhập 401, Admin chốt tháng 07/2026 = 228 dòng; không khoá 401; tháng sai 400; kết quả có
  đủ khu vực / nhóm ca / từng ngày / tồn; `theo_ngay=0` ~26 KB so với ~250 KB.

## Cổng trả số App Mục tiêu (v1.732, 2026-12-06) — thay /api/muc-tieu/kpi (v1.731)

- v1.733 (yêu cầu "Việc nhờ anh Thái", muctieu.web.app/thiet-ke/viec-nho-anh-thai.html việc 5–9): cổng bao-hanh MẶC ĐỊNH trả đúng mẫu trang
  `yeu-cau-cong-so-cho-muc-tieu.html` (App Mục tiêu đã code sẵn theo mẫu, gọi URL trần): `tinh_luc` ISO +07:00, ngành mã `loc_tong…khac`,
  vùng `B2B-MB` / `B2B-MN`, vùng ngoài danh mục (SCVP…) gộp `KHAC` TRƯỚC khi cộng, `h24_dat/h24_tinh`, `chu_dong`, loại KTV `Tram`.
  `dinh_dang=day_du` = mẫu chi tiết v1.732; giá trị khác → 400. Cache key `v3/<dinh_dang>/tu/den`. Ngày kiểm bằng đối chiếu ISO (2026-02-30 → 400).
  `tinh_luc` = MAX(chot_luc) chỉ của các tháng trong [tu, den]. App Khiếu nại v1.101 thêm khoá đúng mẫu `tinh_luc`, `giao_viec_30p`, `svip_khao_sat`
  (giữ khoá v1.100). Kiểm local (khoá thử): 401 / 400 ngày sai / 400 dinh_dang sai; T07 2 mẫu tổng khớp (933 ca đóng, 1.617 chủ động = tổng KTV).

- v1.803 (2026-12-16, Trợ lý Mây theo lệnh Giám đốc — chỉ số NSKX-MK2027-23): khối `svip_nskx`. Migration `0201_mt_svip_nskx_ngay.sql` (bảng
  `mt_svip_nskx_ngay` + `mt_chot_thang.ban` INTEGER DEFAULT 1). `chotMucTieuThang` thêm 1 câu: subquery theo ca (`DK_NSKX`, `tinh_vao_kpi = 1`, giờ =
  `(julianday(hoan_thanh) − julianday(cskh_tiep_nhan)) × 24`, loại `SVIP_EXPR`/VIP), ngoài lọc 0 ≤ g < 8760 rồi GROUP BY 6 chiều; ghi `ban = 2`.
  `chotThangThieu` coi tháng `ban < 2` là chưa chốt (tính lại 1 lần). `docMucTieuBaoHanh` trả từng dòng theo ngày, `khu_vuc` qua `vungCua` (cả 2 dạng),
  `tong_gio` làm tròn 2 số; cache key `v9`. `SVIP_EXPR` (lib/nskxDatLoi.ts) thêm `nhom_kh LIKE '%S.VIP%'` → đổi theo cả QL NSKX + thẻ "NSKX tồn ≥1 ngày".
  Câu DK_NSKX dạng OR quét ~22 nghìn dòng / tháng (1–2 lần / đêm, chấp nhận). Đối chiếu số mẫu của Mây trên D1 thật (SELECT chỉ đọc, đúng câu SQL code sinh ra):
  T11 SVIP 134 / 31 đạt, khu vực MB2 5/3 · MB3 51/8 · MN1 1/0 · MN2 50/8 · MN3 27/12, trước 16h 93/29 · từ 16h 41/2, mốc 20/11/8/5/39/51, VIP 0; T10 SVIP 94/29,
  VIP 2/2; T12 tới 16/12 SVIP 65/18 (Mây 64 — thêm ca hoàn thành trong ngày), VIP 6/4.
- v1.783 (2026-12-11, đồng nhất tồn web ↔ API, chủ hệ thống chọn: chốt 08:00 · CEO gộp 5 chỉ tiêu · web tách KRF/B2B): migration `0197_mt_ton_ngay.sql`;
  `chotTon.ts ghiTonTheoNhan()` gọi trong `chotNhom` (phạm vi VN `tat_ca`, sau khi ghi snapshot) từ CÙNG `d.ton` (tuổi ≥ 7) + `cap2` (`layCap2` nay trả thêm
  `doi_tac` để gán nhãn ca đã đóng); `giu` (chốt bù) không ghi đè. `mucTieu.ts` khối `ton` bỏ câu tính sống v1.781, đọc `mt_ton_ngay WHERE ngay = den`
  (rỗng → null); cache `v8`. Route `GET /api/cases/ton-theo-nhan?ngay=&khu_vuc=` (scopeByKhuVuc, phạm vi nước khác VN → rỗng + `chiCoVn`);
  web `modules/TonTheoNhanCard.tsx` (BangMay, gộp mã khu vực bằng `khuVucGop` như API) đặt dưới "Số ca tồn theo mốc thời gian". Chưa có backfill: số đầu tiên
  là chốt sáng 12/12/2026. Kiểm local: dòng mẫu trong `mt_ton_ngay` → API và thẻ web ra cùng số (B2B MN 15/4, MB1 22/7, MN1 262/51); ngày chưa chốt → null.
- v1.782 (2026-12-11, chủ hệ thống: "app và api kéo ra phải giống nhau"): câu `plp` thêm `archived_at IS NULL` + `khuVucReportExclusionClause`
  (giống `buildDashboardFilterClause`) — trước đó đếm cả khu vực "Retail" mà web đã ẩn từ v1.760. T11: 169/460 → 165/451; 01–10/12: 114/276 → 114/274. Cache key `v7`.
- v1.781 (2026-12-11, trang muctieu.web.app/thiet-ke/yeu-cau-bo-sung-cong-bao-hanh.html mục 2): `docMucTieuBaoHanh` thêm câu `ton` vào cùng `db.batch`
  — UNION ALL 2 nhánh (`thoi_gian_hoan_thanh IS NULL` dùng `idx_case_ton`, `>= mốc` dùng `idx_case_hoan_thanh_not_null`; mốc = `den`+1 00:00:00); điều kiện CEO
  lấy lại `NEED_TON_20_NGAY` / `NEED_VIP_SVIP_7_NGAY` / `NEED_LOC_TONG_5_NGAY` của `canhBaoTon.ts`, thay biểu thức tuổi theo giờ hiện tại bằng tuổi theo mốc
  (đổi ngưỡng Cảnh báo tồn là cổng theo). Không thêm bảng / migration / cron. Cache key `v6`. Phiên này làm song song với phiên hai_long / plp (v1.775–1.780)
  — bản đầu (cả ton + plp) bỏ, giữ plp của phiên kia, chỉ áp `ton`. Kiểm local (khoá thử): 2 dạng đủ khoá `ton`, `dinh_nghia.ton`.
- Yêu cầu "LƯỢT 3" của trợ lý Giám đốc; chủ hệ thống chốt nhãn: "các ca do b2b mở => Mã sự cố có chứa "T" + các ca đối tác mở có chứa b2b => ca b2b …
  Còn lại là ca KRF (cả hãng khác vì đều do KRF mở ca)"; giao việc 30' = đến lúc CSKH bấm Tiếp nhận; gỡ cổng v1.731.
- Mã: migration `0190_muc_tieu_bao_hanh.sql` (DROP 2 bảng v1.731, tạo `mt_*`); `lib/mucTieu.ts` (chốt + đọc); `routes/mucTieu.ts` mount
  `/api/partner/muc-tieu` TRƯỚC `/api/partner`. Gỡ `lib/kpiNgay.ts`.
- Lỗi đêm 06/12 (v1.731 chỉ chốt được tháng 11): câu hẹn 120' JOIN dòng vi_pham mới nhất cho MỌI ca → chạy hàng phút trên D1 thật. Nay subquery chỉ chạy
  cho ca `loi_120p = 1` (CASE ... THEN): tháng 11 mất 0,2 giây. Mỗi tháng bọc try/catch riêng, tháng của hôm qua chốt trước.
- Kiểm: local (khoá thử) Admin chốt 07/2026; thiếu khoá 401; tu > den 400; `/api/partner/cases` vẫn 401 (router partner không bị ảnh hưởng); 3 bảng đủ
  ngành / nhãn / loại KTV. Nghiệm thu T11 trên D1 thật khớp (xem TONG_HOP_LOGIC).

## Tên KTV hiển thị "<KTV cấp 2> [mã trạm]" (v1.736, 06/12/2026, `lib/ktvHienThi.ts`)
- Chủ hệ thống chốt "1. b / 2. b": mọi ca có `ktv_trien_khai` khác `ky_thuat_vien` (khác mã) → tên hiển thị = tên chuẩn KTV cấp 2 + " [<mã trạm>]"
  (trạm không mã → cả chuỗi trạm). Áp ở hiển thị VÀ mọi báo cáo gom theo KTV. Dữ liệu import không đổi.
- `ktvHienThiSql(p)` = biểu thức SQL duy nhất; frontend `lib/ktvHienThi.ts` chỉ là dự phòng (ưu tiên trường `ktv_hien_thi` server trả). Danh sách nguyên
  dòng (`SELECT *`, 99 cột — không thêm cột được) lấy `ktv_hien_thi` bằng câu riêng theo khoá chính: `ganKtvHienThi()` trong `ghepDuCotCa`, `layDuCotCa`
  (Quản lý tồn), GET `/cases/:id`.
- Tên chuẩn KTV cấp 2: mã "(ma)" đầu chuỗi; không có thì email "(…@…)" cuối chuỗi (`rtrim(x, replace(x,'(',''))` = phần trước "(" cuối) → `ktv_lien_he`
  theo `lower(TRIM(gmail))` (index `idx_ktv_lien_he_gmail_lower`, migration 0192 — biểu thức phải khớp đúng) → `ktv_ten_moi_nhat`. Chỉ dòng có KTV
  cấp 2 khác trạm mới tra (vài lần đọc theo index / dòng); dòng thường không đọc thêm.
- Lọc: `ktvLocClause(ktvHienThiSql(...), giá trị)` — giá trị có hậu tố "[..]" khớp đúng hậu tố; không hậu tố thì loại dòng có hậu tố.
  `tenKtvChuan` đổi phần đầu theo mã, giữ hậu tố. `dimGroupExpr("ky_thuat_vien")` trả biểu thức này (survey, …).
- Cố ý KHÔNG áp: `surveyConditions`/loại trừ (theo mã trạm — danh sách khảo sát chọn thêm `ky_thuat_vien_goc` cho `tinhCoLoaiTru`), `thongKeKtv`
  (khoá theo mã cho hệ vipham), `/case-lookup` + `/cases` đối tác, `viPhamSheetSync`/push vipham, `luyKeCompute`, `datMuaLinhKien`, mẫu tính lương.
- Khoá cache đã đổi: `dashboard/pivot-v5` (bỏ đọc số chốt cũ cho dim KTV), revenue `rv:4` (dim KTV không đọc snapshot), `survey/bao-cao-khu-vuc-v10`,
  `vi-pham/funnel-v6`, `vi-pham/leaderboard-v3`, `bao-cao-vi-pham/*-v2|v4`, `ca-lap/tong-quan-a|b-v2`, `cases/giai-trinh-ly-do-thang-v3`,
  `bao-cao-thang/ktv-vi-tri-v2`, `loi-120-v2`, file `hen-lich-120 -v2`, `dashboard-filters-by-kv-v2`. Số chốt tồn KTV / tuổi tồn cũ giữ tên trạm
  (từ lần chốt sau mới tách). App Mục tiêu: `mt_ktv_ngay` chốt lại 0h (tháng hiện tại); tháng cũ cần POST `/api/muc-tieu/chot-lai` (Admin).
- Bảng xếp hạng vi phạm theo KTV: `tong_ca` tính bằng 1 câu GROUP BY riêng (biểu thức không dùng được index như subquery tương quan cũ).

- **v1.740 (sửa lỗi 2026-12-07)**: `computeDashboardFiltersByKhuVuc` (bảng `dashboard-filters-by-kv-v2`, nguồn bộ lọc của MỌI người có phạm vi khu vực)
  chạy 9 câu TUẦN TỰ (trước `Promise.all` → D1 quá tải, compute lỗi, không bao giờ ghi cache → Giám sát INTERNAL_ERROR / 0 dữ liệu); KTV gom
  `(khu_vuc, ky_thuat_vien, ktv_trien_khai)` trước rồi mới `ktvHienThiSql("t.")`. Đổi khoá cache bảng này → phải chắc compute chạy được khi cache trống.

- **v1.741**: 2 khoá bộ lọc (`dashboard-filters`, `dashboard-filters-by-kv-v2`) đọc qua `getOrComputeDungBanCu()` — import không xoá bản sao theo phạm vi
  mà đánh dấu cũ (`updated_at` lùi 100 năm); 1 lượt giành quyền tính lại (`updated_at` = lúc giành − 50 năm, hết hạn 3 phút), lượt khác trả bản cũ.
  Thêm khoá vào `KEY_DUNG_BAN_CU` chỉ khi mọi chỗ đọc khoá đó dùng `getOrComputeDungBanCu` (`readCache` thường không biết cờ "cũ").

- **v1.749: `getOrComputeDungBanCu` lượt thua không có bản cũ / bản gốc → chờ tối đa 8 s rồi trả `rong` (tham số), KHÔNG compute — bản gốc khoá `-v2` chưa từng được ghi vì tác vụ nền sau import không xong từ 03/11.
- **v1.751 (nguyên nhân gốc, 2026-12-07)**: `recomputeDashboardCaches` (importRoute.ts, waitUntil sau import) KHÔNG tính bảng bộ lọc nữa — chỉ ghi dấu
  `DASHBOARD_FILTERS_CAN_TINH_KEY` + sync-status + months (tuần tự, bỏ `Promise.all`). Bằng chứng: `import_history.bg_error` NULL mọi lần import, `dashboard-months`
  /`sync-status` vẫn ghi đúng giờ import, còn `dashboard-filters-by-kv*` gốc đứng ở 03/11; đo 1 câu GROUP BY quét 340 nghìn dòng mất 7,5 s → 9 câu > 30 s giới hạn
  waitUntil sau response → bị huỷ, `catch` không chạy. Cron `DAILY_SNAPSHOT_CRON` (giới hạn 15 phút) gọi `lamMoiBoLocNeuCan()` (routes/dashboard.ts): có dấu hoặc
  gốc chưa hợp lệ → `tinhLaiBoLocMoiPhamVi()` = 9 câu tuần tự trên bảng gốc, GROUP BY thêm `quoc_gia` + cờ NSKX, ghép trong bộ nhớ ra bảng cho gốc + mọi
  `phamViTheoNuoc(...)` (cùng điều kiện view `case_hieu_luc_<hậu tố>`), ghi cả `dashboard-filters-by-kv-v2` và `dashboard-filters` vào từng bảng sao. Xoá dấu
  `WHERE updated_at <= dấu đã đọc` (import mới trong lúc tính giữ lại dấu). Ngân sách: ~3 triệu dòng / lần (9 × ~340 nghìn), ≤ 1 lần / giờ.
  Đổi khoá bảng bộ lọc → cron tự tính lại ở giờ kế tiếp (gốc chưa có = tính).
- **v1.742**: `getOrComputeDungBanCu` khi chưa có dòng → `INSERT OR IGNORE` dòng giữ chỗ (payload `null`, `updated_at` = −50 năm), 1 lượt tính;
  lượt khác đọc tạm bản GỐC cùng khoá (gồm mọi nước — Admin xem VN có thể thấy lẫn giá trị PH vài giây). Tính qua `waitUntil` (tham số `nen`).

## Popup chúc mừng "Giải trình xong" (v1.743, 2026-12-07)

- File HTML hiệu ứng (chủ hệ thống gửi, chạy nguyên bản) trên R2 khoá `hieu-ung/chuc-mung-giai-trinh.html` — TẢI LÊN TAY (không có đường ghi R2 trong code):
  `npx wrangler r2 object put dvbh-reports-smarttrade/hieu-ung/chuc-mung-giai-trinh.html --file <f> --content-type "text/html; charset=utf-8" --remote --config wrangler.smarttrade.jsonc`.
- `routes/hieuUng.ts`: `/api/hieu-ung/chuc-mung-giai-trinh/meta` (R2 head, etag) + nội dung. Frontend `lib/hieuUngChucMung.ts` (IndexedDB `dvbh-hieu-ung`,
  tải lại khi etag đổi) + `components/ChucMungGiaiTrinhPopup.tsx` (chỉ vai trò Giám sát, gắn ở `App.tsx popupChung`).
- Kích hoạt: `CaseDetail` gửi giải trình OK → `kiemTraChucMungGiaiTrinh(email)` → `GET /cases/backlog-daily` (phạm vi mặc định), `tong.baseline > 0 &&
  tong.remaining === 0` → sự kiện `dvbh:chuc-mung-giai-trinh`; localStorage `chuc-mung-gt:<email>:<ngày VN>` = 1 lần / ngày.
- Popup điều khiển file qua iframe blob cùng gốc (`sandbox="allow-scripts allow-same-origin"`): bấm `#play`, theo dõi `#esc` (hiện = đang chạy, ẩn lại = xong → đóng).
  File mới phải giữ 2 id `#play` / `#esc` (hoặc sửa `khiTai()`); không có thì popup chỉ hiện trang tĩnh và tự đóng sau 20 giây.
- `POST /cases/:id/giai-trinh` await `bumpVersions(["giai_trinh"])` (trước waitUntil) để số đọc ngay sau là số mới.
- v1.746: file trên R2 = bản "tự chạy" (bỏ thẻ "Giải trình hoàn tất", nền tối, `playBtn.onclick()` khi mở); popup chỉ bấm `#play` khi `#esc` còn ẩn.
- v1.745: popup phủ 100% cửa sổ (`fixed inset-0`, không viền / bo góc); nút Đóng góc trên trái, nút Esc của file góc trên phải.
- v1.744: Cài đặt › "Popup giải trình xong" (Admin) — nút "▶ Chạy thử" (`chayThuChucMungGiaiTrinh()`), hiện bản server / máy; popup gắn cho Giám sát + Admin.
  Máy lưu `phienBan` = `phien_ban` của `/meta` (KHÔNG dùng header ETag của lần tải — Cloudflare có thể đổi thành weak `W/` khi nén).

## Ca lặp — Xuất Excel 1 dòng / ID (v1.738, 2026-12-07)

- `GET /api/ca-lap/danh-sach?export=true`: `lapRows` (ca lặp, `ghepDuCotCa`) + `originRows` (ca gốc cùng tháng qua subquery trên CTE `lap`, `ganKtvHienThi`).
  Ca có trong cả 2 tập chỉ giữ dòng ca lặp, `loai_dong` = "Ca lặp + Ca gốc"; còn lại "Ca lặp" / "Ca gốc".
- Sắp xếp trong JS: khoá serial = UPPER(TRIM(seri_san_pham)); serial có VIP trước → serial có `thoi_gian_hoan_thanh` lớn nhất giảm dần → trong serial tăng dần theo
  thời gian rồi id. Lý do: báo "tải file bị lặp ID, danh sách ca trùng sai" — chuỗi A→B→C trước ra B 2 lần và ca gốc nằm rời ca lặp.
- v1.739: tab "Tất cả" (FE `filteredRows`) và export không có `trang_thai` thêm `lap.gap_days <= NGUONG_NGAY_LAP` — ca Quá hạn lặp chỉ ở tab riêng
  (chủ hệ thống chốt 07/12 sau khi hỏi ca SC2611080117 có ca trước 29/06).

## Danh sách tổng — Tuần / Từ – Đến (v1.747, 2026-12-07)

- `useDaDongChunked(thang, enabled, khoang?)`: có `khoang {tu, den}` (YYYY-MM-DD, tính cả 2 đầu) → `thangTrongKhoang()` liệt kê tháng phủ khoảng, gọi
  `GET /cases/da-dong-manifest?thang=` từng tháng (tuần tự), gộp `chunks` + `reasons`, lọc ngày ngoài khoảng rồi đi tiếp luồng cũ (hash IndexedDB, `taiChunkTheoDot`).
  Không đổi backend; middleware giới hạn `tu_ngay`/`den_ngay` 7 ngày không liên quan (không gửi 2 tham số này).
- `DanhSachTongModule.tsx`: `KHOANG_TOI_DA_NGAY = 31`; `kyXem` lưu `filters:danh-sach-tong-ky` (giá trị lạ → "thang"), tuần `filters:danh-sach-tong-tuan` ("YYYY-W",
  hỏng → tuần này), `filters:danh-sach-tong-tu-ngay` / `-den-ngay`. Tuần dùng `lib/isoWeek.ts` như Tổng quát (`den_ngay` của `isoWeekRange` là ngày SAU tuần → trừ 1).
  Tab "Ca đang tồn" không đổi (vẫn `/cases/tong-hop` phân trang server).
- v1.748 (thu gọn, skill giao-dien-apple): Khu vực + Hãng bọc `LocPhu` (khung mới → "≡ Lọc thêm"); ô ngày `w-[128px] text-[13px]`; ô ID `w-40`;
  nhãn tuần `Tuần {0} · dd–dd/mm` (năm trước `Tuần {0}/{1}`); `tieuDe` bảng = "Ca đã đóng"; mô tả 1 dòng 12.5px.

## Chi tiết ca "đang chờ ai" + ô tìm ca + bộ lọc màn vào ≡ BỘ LỌC (v1.752, 2026-12-08)

- `lib/buocQuyTrinh.ts`: `BuocQuyTrinh.choAi` + `KetQuaBuocQuyTrinh.choAi`; hàm `choAiThieuLk` (sự kiện cuối ticket qua `suKienCuaTicket`), `choAiGiaoLk`
  (`trang_thai_hien_tai` chờ duyệt → `NHAN_CHO_DUYET`; `trang_thai_pxk` / sự kiện `pxk_*` → `NHAN_CHO_PXK`; `PXK_XONG` = đã tới tay KTV / kết thúc).
  Đổi trạng thái: bước 3 "dang" khi mọi đơn sống còn chờ duyệt; bước 5 "dang" khi có phiếu nhưng chưa `PXK_XONG` (SLA 5 kết thúc = `pxkMs5`, không đổi luật).
  `daTaiLk === false` + chưa có đơn → choAi = "chưa rõ đang chờ ai". Hiển thị: `ChiTietCaV2` (`.cdv2-choai`, `.cdv2-choai-line`), `LuongTamBuoc`, `CaseDetail` ThanhViec `vaiTro`.
- `gd/xanh-dvbh.css`: màn có tab — `.cong-cu-cu` vẫn hiện, ẩn mọi con trừ `.tim-ca` khi chưa bấm 🔍 (`KhungMoi` gắn class `tim-ca` / `tim-lk`).
- `components/BoLocMan.tsx` + `KhungCtx.hostBoLoc` / `datBoLocMan` (gd/ThanhTren.tsx): KhungMoi tạo 1 div host cố định, tấm ≡ BỘ LỌC `appendChild` host khi mở;
  màn portal chip vào host (giữ state khi tấm đóng). Khung cũ: `taiCho`. Đang dùng: `BacklogModule` (`chipLocMan`), `QlNskxModule`. Màn khác có dải chip riêng → bọc `BoLocMan` y vậy.


- **Mẫu tính lương — cột cuối "Đối tác" (v1.753, 2026-12-08)**: `lib/exportMauTinhLuong.ts` `doiTacTinhLuong()` — ưu tiên NSKX (`laCaQlNskx` =
  `DK_NSKX` backend `lib/nskxDatLoi.ts`) → B2B (khớp `b2bExpr` ở `backend/src/lib/phanLoaiCa.ts`: `quoc_gia = 'VN'` và mã ca có chữ T không phân biệt
  hoa thường hoặc đối tác có "B2B") → "Karofi". Đổi luật NSKX / B2B ở backend thì sửa theo ở đây. Nguyên văn: "file excel tải data mẫu tính lương, bổ sung
  cột cuối cùng là "Đối tác" (đối tác này thứ tự ưu tiên NSKX (logic tính ca NSKX) => B2B (logic tính b2b)=> còn lại là Karofi)".

- **Đối tác chuẩn + Admin sửa tay (v1.754, 2026-12-08)**: migration 0193 (`case_doi_tac_sua` 1-1 không FK, `danh_muc_doi_tac` seed NSKX/B2B/Karofi);
  `routes/doiTac.ts` mount `/api/doi-tac` (GET/PUT/DELETE `/ca/:id`, GET `/ghi-de`, GET/POST `/danh-muc`; ghi chỉ Admin; không bảng báo cáo nào đọc → không
  bump domain). Frontend: `lib/doiTacChuan.ts` (`doiTacTuTinh`, `doiTacChuan`, `taiGhiDeDoiTac`) là nơi định nghĩa duy nhất; `CaseDetail.tsx` `DoiTacField`
  thay Field "Đối tác" ở mục Phân loại (đọc riêng `/doi-tac/ca/:id`, không vào batch chi tiết ca nên không đụng cache version-tag); `exportExcel.ts` tải
  `/doi-tac/ghi-de` trước khi tạo sheet Mẫu tính lương (lỗi mạng → vẫn xuất theo tự tính). Nguyên văn: "logic tính đối tác này chốt chung cho toàn hệ thống.
  cho phép admin sửa đối tác thủ công, và ưu tiên theo lựa chọn đối tác của admin"; chủ hệ thống chọn: "hiện ở UI case chi tiết giống thay khu vực",
  ca nước ngoài = Karofi, "Danh mục đối tác mở rộng".

- **QL NSKX › Báo cáo — cột "Đóng ≥96h" + tỷ lệ (v1.755, 2026-12-08)**: `routes/qlNskx.ts` thêm `["gio_tu96", 96, 8760]` vào `MOC_GIO` (sinh `gio_tu96` +
  `gio_tu96_moi`; không phải mốc loại trừ nhau, chỉ thêm 1 cột đếm); `QlNskxModule.tsx` 2 cột cuối `gio_tu96`, `ty_96h` = gio_tu96 / gio_co, có trong Xuất
  Excel. Nguyên văn: "thêm cột cuối cùng: số ca đóng >= 96h + tỷ lệ đóng >= 96h".

- **QL NSKX › Danh sách — cột gửi bảo hành (v1.756, 2026-12-08)**: 6 cột của Quản lý tồn tách ra `frontend/src/components/cotGuiBh.tsx`
  (`cotGuiBh<T>()`, `xuatGuiBh`, `NHAN_XUAT_GUI_BH`) — BacklogModule + QlNskxModule cùng gọi. Backend `routes/qlNskx.ts`: `COT_NSKX` thêm han_bh /
  so_lk_odoo_bh / gui_bh_so_lk / gui_bh_trang_thai / gui_bh_ton_ngay (biểu thức `lib/guiBhCa.ts`), `ganGuiBh()` ghép `layGuiBhTheoCa` cho trang + export
  (lô 1000), `COT_DS` thêm `c.ngay_san_xuat` (hạn BH). Nguyên văn: "trong danh sách đã có cột thực tế gửi về bảo hành (theo api app đổi trả linh kiện) hay chưa?" → "Thêm vào QL NSKX".

- **v1.756 (2026-12-08) — Danh sách tổng 2 tháng · tab thanh trên tràn · thẻ số Tranh chấp gọn**:
  - `DanhSachTongModule.tsx`: `KHOANG_TOI_DA_THANG = 2`, `denToiDa(tu)` (cùng ngày sau 2 tháng, vượt cuối tháng lùi về cuối tháng, trừ 1 ngày); ô Đến ngày
    `max = min(denToiDa(Từ), hôm nay)`. `useDaDongChunked` đã gọi manifest từng tháng phủ khoảng (có thể 3 tháng) — không đổi.
    Nguyên văn: "kiểm tra lại phần danh sách tổng data (cho chọn tối đa khoảng cách 2 tháng từ ngày - đến ngày)".
  - `components/ui/Tabs.tsx` `HangTabTren`: tab `lenTren` bọc `.tabs-cuon` + nút `.tabs-mui` ‹ › khi tràn (ResizeObserver + scroll), mask mép mờ, tab đang
    chọn `scrollIntoView`; `TabItem.ngan` = nhãn ngắn trên thanh trên (title = nhãn đầy đủ). CSS ở `gd/bo-sung.css` (điện thoại: `.tabs-cuon` order 5 full width,
    `.top.searching` ẩn). TranhChapModule VIEWS có `ngan`. Nguyên văn: "bug giao diện QL khiếu nại, các tab bên trên không hiện hết trên web người dùng".
  - TranhChapModule: mọi `StatCard` `size="sm"`, hàng thẻ `gap-2 mb-3`. Nguyên văn: "thu gọn các ô này trong mục quản lý khiếu nại, tranh chấp".

- **v1.757 (2026-12-08) — Tranh chấp › Tiến trình làm lại + menu nhánh cột 2**:
  - Backend `routes/tranhChap.ts` GET `/tien-trinh`: `COT_TT` (id, case_id, khach_hang, khu_vuc, phan_loai, muc_do, trang_thai, nguoi_xu_ly,
    ly_do_ton_tranh_chap_gan_nhat, dang_cho_nguoi_xu_ly, han, so_ngay_ton, ngay_tao) + `loc_cot` (locCotClause, "q" không dấu qua qIds theo c.id) +
    `gia_tri_cot` + `sortBy/sortDir` + `total_chua_loc`; `phan_loai` (tách "|"), `muc_do`, `han` (tách "|" hoặc ",", HOẶC) chọn nhiều — 1 giá trị cũ vẫn chạy
    (tab Đổi máy dùng chung API không đổi). Lọc cột trang_thai / lấy giá trị cột trang_thai → bỏ điều kiện mặc định "chỉ đang mở".
  - Frontend `TranhChapModule.tsx`: state `ttLocCot` (localStorage `filters:tranh-chap-tt-loc-cot`), `ttHan` (`…-han-v2`, "|"), `ttSort`; bỏ Select
    Phân loại / Mức độ / Trạng thái / Người đang xử lý (+loại); cột có `sortKey` + `filter`; `TtDangLoc` (chip lọc ngoài cột — chip lọc cột do PaginatedTable
    tự vẽ). `handleAccountCountClick` (bấm số ở bảng tài khoản tồn) vẫn đặt nguoi_dang_xu_ly + loai, hiện chip "Người đang xử lý".
  - `components/ui/Tabs.tsx`: `useOSideCon` (chuyển từ MucCon.tsx, MucCon import lại) + `MenuNhanh` + prop `menuNhanh`; BacklogModule bật. CSS `gd/bo-sung.css`
    `.menu-nhanh`, `.it.con`. Nguyên văn: "xử lý lại màn hình này" (chọn cả 4 hướng) · "thêm danh sách menu nhánh ở bên dưới".
- **v1.758 (2026-12-08)**: `menuNhanh` bật thêm ở SurveyModule + TranhChapModule (Tabs lenTren). Nguyên văn: "tương tự tạo menu nhánh cho khảo sát và tranh chấp".

- **v1.759 (2026-12-08) — GQKN theo tỉnh**: `backend/src/lib/goiYGqkn.ts` (`goiYGqknTheoCa`, `tuDienGqknChoDonChuaCoNguoi`); route GET `/tranh-chap/goi-y-gqkn?case_id=`;
  POST log: `Giam sat chuyen CSKH` + trống dang_cho → tự điền ngay; cron `DAILY_SNAPSHOT_CRON` (index.ts) gọi tự điền mỗi lần fire, có điền thì bump `tranh_chap`.
  `/handling-users` trả thêm `la_ksnb_doi_tac`. Frontend `TienTrinhPanel.tsx` LogFormModal: `caseId` prop, `laChuyenGqkn`, chip gợi ý. Tỉnh = COALESCE(tinh_moi, tinh).
  Nguyên văn: "thêm nút "Đang chờ người xử lý" vào hiện đề xuất GQKN theo tỉnh thường được chọn" · "tự điền bổ sung các đơn gửi GQKN chưa set ai xử lý".

- **v1.763 (2026-12-09) — Log CSKH bắt buộc người xử lý + gán lại**: `TRANG_THAI_CAN_NGUOI_XU_LY_CSKH` (= Giam sat chuyen CSKH, CSKH chua tiep nhan,
  CSKH dang xu ly) khai báo ở CẢ `routes/tranhChap.ts` và `frontend/src/lib/tranhChapShared.ts` (đồng bộ tay); POST log trống → 400 `MISSING_DANG_CHO_NGUOI_XU_LY_CSKH`
  (bỏ nhánh tự điền ngay trong POST log của v1.759, cron tự điền giữ nguyên). `lib/goiYGqkn.ts`: thứ tự tỉnh CŨ (`c.tinh`) → tỉnh mới (`c.tinh_moi`) → khu vực
  (cả gợi ý theo ca lẫn cron). Route mới `POST /tranh-chap/log/:id/gan-lai` { dang_cho_nguoi_xu_ly }: log mới nhất, tiến trình chưa đóng, người mới phải thuộc
  danh sách `/handling-users`, cập nhật log + `tranh_chap_tien_trinh.dang_cho_nguoi_xu_ly_hien_tai` + chèn `tranh_chap_log_con`, bump `tranh_chap`.
  Frontend `TienTrinhPanel.tsx`: `GanLaiModal`, nút ở dòng "→ Đang chờ"; LogFormModal sửa log cũng nhận `caseId`.
  Nguyên văn: "khi thêm log xử lý CSKH bắt buộc phải chọn ai là người xử lý, ưu tiên hiện người xử lý đề xuất dựa theo tỉnh + CSKH" · "ví dụ ca Khu vực Nam Định
  thuộc Hương" · "Cho phép gán lại người xử lý (nếu chọn người xử lý sai)".

- **v1.760 (2026-12-08) — Nhóm trạm PH dùng chung + ẩn Retail**: `backend/src/lib/nhomTramPh.ts` (CAU_HINH_MAC_DINH = 2 danh sách chủ hệ thống gửi, `khuVucConPh`,
  `apDungNhomPh` (ca họ MM + users.khu_vuc_phu_trach / khu_vuc_duoc_xem), `apDungNhomPhLanDau` gọi ở cron DAILY_SNAPSHOT_CRON, bump `cases`);
  importProcessor ánh xạ "MM" → khu vực con sau quy tắc khuVucTheoKtv (cấu hình chỉ đọc khi file có dòng "MM"); importRoute update-column khu_vuc = "MM" → apDungNhomPh;
  routes/settings.ts GET/PUT `/nhom-tram-ph` (dbGoc). "Retail" thêm vào KHU_VUC_AN_KHOI_BAO_CAO (backend filterParams.ts + frontend constants.ts).
  Frontend: `lib/phReportGroups.ts` đọc server (bỏ localStorage `reports:PH:station-groups:v1`), `components/PhReportGroupSettings.tsx` viết lại.

## Quản lý tồn tải theo thứ tự ưu tiên + request không tự quét bộ lọc (v1.761, 2026-12-08)

- `lib/precomputedCache.ts docCacheTinhSan(db, key, rong)`: đọc bản phạm vi → bản gốc → `rong`; `routes/dashboard.ts` `/filters` + `computeDashboardFilters` dùng hàm này.
  `getOrComputeDungBanCu` không còn chỗ gọi (để lại cho lịch sử). Bảng bộ lọc CHỈ do cron `lamMoiBoLocNeuCan` tính — đừng thêm lại đường tính trong request.
- `BacklogModule.tsx`: `dailyQ` (`/cases/backlog-daily`, enabled tab bao-cao | danh-sach + đóng băng) → `countsQ` (`/cases/counts`, enabled bao-cao && (không đóng băng ||
  dailyQ.isFetched)) → `statsQ` (`/cases/backlog-stats`, sau countsQ). `qCanGt` / `qTonHt` = khối chính; `soChinhXong` chặn monthlyTrendQ, tonTrend, `TonTheoKtvCard choTai`.
  `KhoiTaiSo` / `TrangThaiPhu` (cuối file) = hộp đang tải / chưa tải được + Tải lại. Route gộp `/cases/man-quan-ly-ton` giữ cho client cũ, frontend không gọi nữa.

## D1 "overloaded … 10 second window" (v1.762, 2026-12-09)

- Lỗi `D1 DB is overloaded. Too many resources consumed within a 10 second window` = vượt hạn mức tài nguyên / 10 s của 1 DB (không phải số dòng / ngày). Thủ phạm điển hình:
  câu quét cả bảng chạy lặp (badge / đếm) hoặc nhiều câu quét liền nhau trong cron. Sau khi vượt, MỌI câu của DB đó bị từ chối vài giây (cron + người dùng).
- Badge "Chờ xác nhận AI" (`routes/tranhChap.ts` `NGUON_AI_CHO_XAC_NHAN`): đọc `case_dvbh INDEXED BY idx_case_nghi_ngo_tranh_chap_2` — qua view `case_hieu_luc_<nước>` bản thật
  không dùng index (thống kê khác local). Câu đếm theo cờ hiếm (=1 / =2) nên ép INDEXED BY index riêng (mẫu `idx_case_nghi_ngo_nap_gas`).
- Cron bộ lọc (`tinhLaiBoLocMoiPhamVi`) nghỉ 3 s giữa các câu quét. Kiểm D1 analytics `d1QueriesAdaptiveGroups` theo `sum_queryDurationMs_DESC` để tìm câu ăn hạn mức.


- **v1.764 (2026-12-09) — Bộ lọc khu vực tự bỏ giá trị không còn tồn tại**: `KhuVucFilterControl.tsx` — options đã tải (có ≥1 khu vực thật ngoài "Tất cả"/QLDVBH) mà `value`
  chứa khu vực không có trong options → `onChange` giá trị đã lọc (rỗng → allValue). Lỗi gốc: localStorage `filters:backlog-khu-vuc` = "MM" sau tách v1.760 → 403.

## Lịch sử theo khu vực sau khi tách khu vực PH (v1.765, 2026-12-09)

- Bảng lịch sử chốt theo khu vực (vd `giai_trinh_daily_log_<pv>`) KHÔNG được đổi tên khi tách "MM" → khu vực con (v1.760). Đọc lịch sử theo phạm vi người dùng phải
  qua `phamViLichSuCoKhuVucGoc(db, scope)` (lib/nhomTramPh.ts) để thấy cả ngày cũ "MM". Đang áp: `docGiaiTrinhTrend`, `/giai-trinh-chi-tiet-ngay`.
- v1.766 áp thêm: `/cases/ton-ktv`, `/cases/canh-bao-ton-daily-trend`, `baoCaoThang.ts` (giai_trinh_daily_log), `/dashboard/bao-cao-nganh` (backlog_age_daily).
  `daily_snapshot` của Giám sát khoá theo danh sách khu vực → `/cases/ton-trend` đọc kèm khoá cũ `danhSachKhuVucTruocKhiTach(db, ds)` (bỏ họ MM, cộng "MM"), ưu tiên khoá mới
  cùng ngày. Thêm bảng / route lịch sử mới lọc theo khu vực phụ trách → dùng 2 hàm này.


## Tổng quát — cột "Tỷ lệ ≤7×24h" trong bảng pivot (v1.767, 2026-12-10)

- Nguyên văn chủ hệ thống: "báo cáo tổng quát => thêm cột tỷ lệ <= 7*24h".
- Backend `lib/dashboardCompute.ts computeDashboardPivot`: mảng giờ SLA thêm 168 → cột `sla_168h` (SLA cũ, `so_gio_xu_ly <= 168`, mẫu số `co_tinh_gio`) và
  `sla_168h_moi` (SLA mới, `GIO_XU_LY_MOI_EXPR <= 168`, mẫu số `co_tinh_gio_moi`). Chỉ thêm biểu thức SUM vào câu pivot sẵn có — không thêm truy vấn.
- Số chốt 08:00 (`dailySnapshot.ts` gọi chung `computeDashboardPivot`) tự có cột từ lần chốt sau; `routes/dashboard.ts docPivotTho` chỉ dùng số chốt khi mọi dòng có
  `sla_168h_moi` (bản chốt cũ → tính lại). Khoá cache `dashboard/pivot-v5` → `dashboard/pivot-v6`.
- Frontend `DashboardModule.tsx`: cột `sla_168` (tiêu đề `SLA ≤168h` cùng kiểu SLA ≤Xh — v1.768 đổi từ "Tỷ lệ ≤7×24h" theo chủ hệ thống; rê chuột
  "7×24 giờ"), sau SLA ≤72h; `theoSla()` map `sla_168h_moi`; Excel cột `ty_le_sla_168h` "Tỷ lệ SLA ≤168h". Bảng So sánh SLA cũ / mới không có cột ≤Xh nên không đổi; dòng tổng (`congDong`) / gộp KTV (`gopDongTheoKtv`) cộng chung mọi cột số.

## Nhóm trạm PH — khớp tên KTV theo tên hoặc email (v1.769, 2026-12-10)

- `lib/nhomTramPh.ts khoaKtv(v)` → {ten, email}; `khopKtv(cauHinh, giaTriCa)` = cùng tên hoặc cùng email; `khuVucConPh` so mỗi dòng cấu hình với `ky_thuat_vien` VÀ
  `ktv_trien_khai`. Bản sao `frontend/src/lib/phReportGroups.ts` (khoaKtv / khopKtv / phGroupForStation).
- Đổi cách khớp → tăng `PHIEN_BAN_KHOP` (khoá `nhom_tram_ph_khop` trong cai_dat_he_thong): cron `apDungNhomPhLanDau` thấy khác thì `apDungNhomPh(db, cfg, hoKhuVuc(cfg))` 1 lần.

## Excel: không dùng chung object kiểu ô (v1.770, 2026-12-10)

- xlsx-js-style khi ghi ô có `.z` (ngày giờ) GHI `numFmt` vào object `cell.s` → nếu nhiều ô cùng trỏ 1 object kiểu thì ô số phía sau thành định dạng ngày.
  `lamDepSheet` (lib/excelChung.ts) gán `o.s = { ...kieu }`. Viết chỗ tô kiểu mới → luôn tạo object kiểu riêng cho từng ô.


## Ca thiếu linh kiện — lựa chọn tuổi tồn "Tồn trên 14 ngày" (v1.771, 2026-12-10)

- Nguyên văn chủ hệ thống: "thêm lựa chọn trên 14 ngày". `MissingPartsModule.tsx AGE_BUCKETS` thêm `gt-14` (`tuoiTu: "14"`); backend `/missing-parts` đã nhận
  `tuoi_tu` bất kỳ nên không đổi. Bấm số cột "Trên 14 ngày" ở bảng khu vực giờ khớp lựa chọn có sẵn thay vì "Tùy chỉnh…".

## Quản lý khảo sát › Báo cáo — 4 request nối đuôi (v1.772, 2026-12-10)

- `SurveyModule.tsx`: `baoCaoQ` (`/survey/bao-cao-khu-vuc`) → `funnelQ` (`/vi-pham/funnel`) → `ktvBoardQ` / `giamSatBoardQ` (`/vi-pham/leaderboard?by=`), cùng chuỗi tham số
  `qsBaoCao`; `enabled: false`, retry 3 (2/4/8 s); `refreshReport()` await lần lượt, chỉ ghi "Cập nhật lần cuối" khi bảng chính OK. Route gộp `/survey/man-bao-cao` giữ cho client cũ.
- Mẫu chung (Quản lý tồn v1.761, Khảo sát v1.772): KHÔNG gộp nhiều phần báo cáo nặng vào 1 request `Promise.all` — 1 phần lỗi (D1 quá tải) làm cả màn trống.


## Copy nhanh tên Trạm / KTV + 2 cột PO trong Excel danh sách ca (v1.773, 2026-12-11)
- `components/KtvNameWithPhone.tsx`: `NutCopyTen` (nút ⧉, toast "Đã copy: {0}") + prop `copyTen`; dùng ở CaseDetail (Trạm triển khai, KTV triển khai) và ChiTietCaV2 (ô Kỹ thuật viên, dòng Trạm, class `cdv2-copyrow`).
- `lib/exportCotPoCa.ts` (import động trong `exportExcel.ts`, chỉ khi `laDongCa`): khoá `po_ve_so_du_kien`, `toc_do_dat_hang_ngay`. PO = `getDataset("po-dat-hang")`
  (cache IndexedDB / version EO, không quét D1); lỗi tải PO → cột PO trống, không chặn tải file. Đọc khoá thô `id`, `thoi_gian_cskh_tiep_nhan`, `last_ma_linh_kien_thieu`,
  `don_lk_id`, `don_lk_ngay_dat` — danh sách nào lọc bỏ các khoá này trước khi gọi `exportRowsToExcel` thì cột tương ứng trống. Luật gộp: TONG_HOP_LOGIC mục File Excel.

## Ô tra tồn LK (TopBar) — tên dài xuống dòng (v1.774, 2026-12-11)

- `TonKhoSearch.tsx`: popup `w-[480px]` + `style.maxWidth = innerWidth - left(ô tìm) - 8` (≥ 260, tính lại khi resize); bảng `table-fixed`, cột mã 132px `break-all`,
  cột tên `whitespace-normal break-words [overflow-wrap:anywhere]`. Lý do: chủ hệ thống "tên quá dài thì cho xuống dòng" — popup tràn mép phải bị cắt.

## PH: 100% ca tồn cần giải trình · chip quốc gia · ngày cần GT bị bỏ (v1.785, 2026-12-11)

- `lib/needGiaiTrinh.ts`: `QUOC_GIA_GT_MOI_CA_TON = ["PH"]`, `NEED_MOI_CA_TON_THEO_NUOC = (c.quoc_gia IN ('PH'))` là nhánh đầu của `NEED_TONG` → mọi nơi dùng
  NEED_TONG (chotTon số chốt, cases.ts thẻ / danh sách / badge, dailyReport) tự theo. So cột trực tiếp, không subquery `quoc_gia` (không tốn dòng đọc D1).
  Cache báo cáo / số chốt đã chốt hôm nay không tự đổi — áp từ lần chốt sáng kế tiếp (hoặc Admin "Làm mới báo cáo").
- Migration `0198_gt_can_ngay`: (case_id, ngay) PK, quoc_gia, chot_luc, ly_do_khong_gt, nguoi_ghi, ghi_luc; index (ngay, quoc_gia); không FK. Lấp từ `daily_snapshot`
  dòng `khac|all` còn giữ (7 ngày). Ghi: `chotTon.ts ghiGtCanNgay()` trong `chotNhom`, phạm vi `qg != null && pv = tat_ca`, 1 câu INSERT…SELECT json_each trên
  `daily_snapshot` (bọc phạm vi → bảng của nước); không giữ thì xoá dòng chưa có lý do trước. ~1 dòng ghi / ca cần GT / ngày.
- API `GET /api/cases/:id/gt-can-ngay` → { ngay[], tuNgay (MIN ngay toàn bảng), canGhi }; `PUT /api/cases/:id/gt-can-ngay/:ngay` { ly_do } (rỗng = xoá), quyền
  Giam sat / TBP DVBH / Admin + `scopeByKhuVuc`; ngày không có dòng → 400 `KHONG_PHAI_NGAY_CAN_GT`. Không bump domain cache (không báo cáo nào đọc).
- `GiaiTrinhLichSu.tsx` `LinhKienTomTat` (v1.809, 2026-12-18 — chủ hệ thống: "các thông tin hiện nhanh như này, cần ưu tiên hiện theo các ID liên kết liên quan
  trực tiếp đến ca đó (gián tiếp hoặc trực tiếp), các ID link khác chỉ là mở rộng tra cứu nếu cần"): CaseDetail truyền `poRows={poTabPo}` +
  `lienQuanPo = lyDoPoLienQuan(r, c.id, maDatHangCuaCa)`. Chip PO của ca = `lienQuanPo` khác rỗng VÀ (cùng mã LK thẻ hoặc `idDatHang` chứa mã đơn của thẻ);
  PO chỉ cùng mã → `poKhac`, ẩn sau nút "▾ +N ID khác cùng mã LK" (state `moRongKhac`, xổ tối đa 12). Đơn DDH / TLK / mã xuất hàng vốn đã là của ca
  (`/linh-kien-timeline` lọc theo mã ca + DDH trong giải trình) nên luôn hiện.
- `GiaiTrinhLichSu.tsx` (`caseId` từ CaseDetail): luồng bắt đầu từ min(GT đầu, ngày cần GT đầu) — ca chưa GT lần nào vẫn có luồng; `VongBoGt` vòng trắng X đỏ
  (+ chấm cam khi đã ghi lý do); chi tiết xổ xuống + ô nhập lý do. Ngày có giải trình theo NGÀY LỊCH (không so `chot_luc`).
- Chip quốc gia: `components/CoQuocGia.tsx` (`CoQuocGia` cờ SVG tự vẽ VN / PH / ID — Windows không có emoji cờ; `mauQuocGia`; `ChipQuocGiaDangXem`).
  `KhungMoi.tsx` đặt chip trước tiêu đề (class `chip-qg`, CSS `gd/xanh-dvbh.css`: ≥1600px có nút chọn thì ẩn chip; <980px chỉ cờ + mã). `QuocGiaToggle`
  có cờ, nút chọn màu nước + tên; ≤1 lựa chọn → hiện chip thay vì ẩn.

## Tổng quan › "Báo cáo hài lòng" (v1.787, 2026-12-11)

- Chủ hệ thống: *"thêm bc hài lòng"* → chốt qua câu hỏi: tab mới "Báo cáo hài lòng" trong Tổng quan; nội dung tỷ lệ theo vùng, theo KTV / trạm, lý do không hài lòng,
  xu hướng ngày / tháng; mọi nước theo nước đang xem.
- Backend `GET /api/dashboard/hai-long?tu=&den=` (≤31 ngày, den không tính) → `lib/haiLongReport.ts computeHaiLongReport`: 3 câu tuần tự, `FROM case_dvbh c` (qua
  `buildDashboardFilterClause(..., "c.")`: archived/huỷ/khu vực ẩn/scope/khoảng `thoi_gian_hoan_thanh`) `JOIN case_khao_sat_hai_long_odoo s ON s.case_id = c.id`.
  (1) gom ngày × khu vực × nhãn × trạm (`c.ky_thuat_vien`) × KTV (`ktvHienThiSql`) × mức × lý do; (2) ca không hài lòng (LIMIT 2000); (3) 6 tháng gần nhất gom
  tháng × khu vực × nhãn × mức. `cachedReport` key `dashboard/hai-long`, domain `cases` + `khao_sat_hai_long_odoo` (đã ghi `YEU_CAU_BAO_CAO_TINH_SAN.md`).
  Nhãn KRF/B2B lấy `s.nhan` (pipeline, migration 0194) — dòng cũ chưa có nhãn hiện "(Trống)".
- Frontend `modules/BaoCaoHaiLongModule.tsx` (DashboardModule tab `hai-long`, nhận `openCase` từ App): kỳ + bộ lọc lưu `filters:hai-long-*`; mã mức / lý do dịch qua
  `lib/odooBoSung.ts` (`hienHaiLong`, `nhanLyDoDanhGia`); bảng `BangMay`, lọc `MultiSelectFilter` trong `LocTren`.
- Kiểm thử local: 400 dòng khảo sát giả (đã xoá) tháng 07/2026 → thẻ / biểu đồ / 4 bảng đúng, lọc Nhãn B2B tính lại, bấm ca mở chi tiết ca, 390px không tràn ngang.
- **v1.788 (chủ hệ thống: "đẩy báo cáo hài lòng xuống dưới")**: bỏ tab trong Tổng quát, thành module menu `bao-cao-hai-long` (navMoi nhóm Báo cáo, sau
  `bao-cao-thang`; `navConfig` NAV_GROUPS + MODULE_TITLES; App route). Quyền: KHÔNG thêm vào ROLE_MODULES / moduleAccess — `App.tsx` tự cộng
  `bao-cao-hai-long` vào allowedModules khi có `dashboard` (API ở `/api/dashboard/hai-long`, router dashboard không chặn theo module).
- **v1.789 (chủ hệ thống: "Báo cáo theo ngành cũng tách ra")**: module menu `bao-cao-nganh` (navMoi nhóm Báo cáo: … BC KPIs tháng → Báo cáo theo ngành →
  Báo cáo hài lòng), quyền cùng cơ chế `bao-cao-hai-long` (App.tsx cộng khi có `dashboard`). `DashboardModule` chỉ còn render `DashboardTongQuat`
  (bỏ Tabs + khoá localStorage `dashboard:tab` không dùng nữa).

## Chi tiết ca: ‹ › ca trước / ca sau trong danh sách (v1.790, 2026-12-12)

- `frontend/src/lib/danhSachCaMo.ts`: `ghiDongBam(rows, row)` gọi trong `PaginatedTable` ngay trước `onRowClick` (3 chỗ: bảng khung mới, thẻ điện thoại,
  bảng cũ); `layDanhSachCa(id)` (App.openCase) tìm trường của dòng bấm có giá trị = id (ưu tiên id / case_id / caseId / ma_ca) → map toàn bộ dòng
  đang hiển thị, bỏ trùng; ghi quá 2 giây hoặc < 2 ca → null. Không phải sửa từng module (mọi `onRowClick={(r) => openCase(r.xxx)}` tự có).
- `App.tsx`: state `danhSachCa`; `sangCa(±1)` = `navigate(?ca=, { replace: true, state: { moi, tab, vm } })` — state `vm` mới để giữ Ngắn gọn / Mở rộng.
  Chỉ khi `caseStack.length === 1` (đi sang ca liên quan rồi thì ẩn, tránh lệch số mục lịch sử của luiCa).
- `CaseDetail.tsx` prop `dieuHuongDs { viTri, tong, onTruoc, onSau }`: cụm nút trước v1|v2; phím ← / → (bỏ qua khi đang gõ ô nhập / giữ phím phụ).

## Tách số chốt giải trình lịch sử PH "MM" (v1.791, 2026-12-12)

- `lib/nhomTramPh.ts` `tachSoChotLichSuPh(db, { tuNgay, denNgay, chay, phamVi[] })` + `POST /api/settings/nhom-tram-ph/tach-so-chot` (Admin, mặc định chỉ xem trước).
- Nguồn ID: `giai_trinh_ds_id_ngay` khu vực gốc (lấy 1 bản bất kỳ phạm vi - ca họ MM là ca PH không NSKX). Thiếu danh sách + ngày đạt 100% → dựng lại
  = ca PH họ MM có giải trình trong (ngày 07:40, ngày 17:41], chỉ nhận khi đếm = can đã chốt.
- Đã GT = giải trình trong (moc_luc, chot_luc] (giống `layCaDaGiaiTrinhSau` lúc chốt). Lệch tổng (sửa tay `giai_trinh_daily_log_sua`, giải trình bị xoá) → bỏ ngày đó.
- Ghi 1 `db.batch` (1 giao dịch): bản lưu `cai_dat_he_thong` khoá `tach_so_chot_ph:<nowVN>` → DELETE dòng gốc → upsert dòng con (cộng dồn nếu đã có)
  + `giai_trinh_ds_id_ngay` nguồn `tach_ph`. Bảng theo phạm vi gọi thẳng tên (`giai_trinh_daily_log_<hậu tố>`), phạm vi chưa có bảng thì bỏ qua.
- Không đụng `canh_bao_ton_daily_log*` (không có danh sách ID), không ghi R2.

- v1.792: hàm chia lại CẢ HỌ MM (dòng MM + khu vực con + "còn lại") mỗi ngày: gộp ID mọi khu vực họ MM của 1 phạm vi `giai_trinh_ds_id_ngay`
  (ưu tiên "ph"), so tổng cả họ với số chốt, chỉ ghi khi chia ra khác hiện tại. Kết quả trả `cu` / `moi` / `khop` / `doi`.
- 13/12: 7 ca PH bị ghi lại "MM" do bản deploy nhầm nhánh 11/12 14:22–14:38 → áp lại cấu hình (PUT /api/settings/nhom-tram-ph cùng cấu hình) là đủ.

- v1.793: giao diện ở `frontend/src/components/PhReportGroupSettings.tsx` (`ChayLaiSoChot`, chỉ Admin): Xem trước (chay=false) → bảng BangMay → nút Chạy lại
  (chỉ bật khi có dòng khop && doi) + Modal xác nhận → chay=true → `qc.invalidateQueries()`. Đổi khoảng ngày xoá kết quả xem trước.

## Cổng ca cho app "Mua doanh thu DVBH" (v1.794, 2026-12-14)

- `backend/src/routes/muaLk.ts`: `GET /ca` — khoá `MUA_LK_API_KEY` (trim 2 đầu, SHA-256 + `timingSafeEqual`, giống mucTieu.ts); `tu`/`den` bắt buộc, kiểm ngày có thật,
  < 31 ngày; 1 `db.batch` gồm COUNT + SELECT (LIMIT/OFFSET, ORDER BY id) trên `case_dvbh` theo `idx_case_hoan_thanh_not_null`, `huy_bo_at IS NULL AND archived_at IS NULL`.
- Cột: `thoi_gian_cskh_tiep_nhan AS thoi_gian_tiep_nhan`; `ktv` = `ky_thuat_vien` (ktvHienThi.ts ghi rõ không áp cho dữ liệu đẩy sang hệ ngoài) + `ktv_hien_thi`;
  `nhom_ca` = `nhomCaExpr("c.")`; `xuat_hoa_don` = LEFT JOIN `case_hd_bh` + EXISTS `don_hoa_don_lk` (`da_huy = 0`).
- Mount `app.route("/api/partner/mua-lk", …)` ngay sau muc-tieu, TRƯỚC `phamViMiddleware` và router `/api/partner` (middleware khoá đối tác của router đó không chạy).
- Không cache (số phải mới sau khi GS sửa DT / HĐ); không ghi partner_api_log. Client phía app kia: `backend/src/lib/dvbh.ts` repo `muadoanhthudvbh` (secret `DVBH_MUA_LK_API_KEY`
  bên đó = cùng giá trị khoá).
- Bổ sung cùng ngày (chưa deploy, vẫn v1.794): thêm `NULLIF(TRIM(c.mo_ta_loi|nhom_yeu_cau|loai_yeu_cau), '')` vào SELECT — app mua LK đọc 3 khoá này.
- 2026-12-19 (chưa deploy): `POST /sua-dt` nhận DS sửa DT từ app Mua LK, ghi thẳng `dt_*`. Dùng lại `SELECT_CA_GOC`, `soTien`, `stmtSuaDt`, `stmtLog`
  (export từ `routes/suaDoanhThu.ts`); kiểm khoá tách thành `kiemKhoa()` dùng chung cho GET + POST. Mỗi ca 3 lệnh (case_dt_sua, case_dvbh, case_sua_log),
  batch 99; bump `doanh_thu` 1 lần. Trả `{da_ghi, khong_doi, khong_tim_thay, lech_goc:[{id, hien_tai}], loi:[{id, loi}]}`. Nhãn nguồn `mua-lk` →
  "App Mua LK" ở `DtHdBhPanel.tsx` NGUON (+ dịch). Thử local: khoá sai 401; ghi 1 ca đúng (CRM gốc 1.390.000 giữ ở case_dt_sua, mask 7, log nguồn mua-lk);
  ca số đã trùng → khong_doi; goc sai → lech_goc không ghi; gửi lại → khong_doi; số âm → loi; nối từ app Mua LK qua service binding chạy được.
- v1.795: thêm `AND c.quoc_gia = 'VN'` vào điều kiện (đếm + danh sách). Kỳ 12/2026 trước đó có 459 ca PH (DT linh kiện tính bằng peso) lọt vào số cần mua VND của app mua LK; D1 thật kỳ đó chỉ có PH + VN, không có quoc_gia NULL.

## Chi tiết ca: PO hủy / SL 0 + bước 4 khi mọi PO đã đóng (v1.798, 2026-12-16)

- App EO gửi `trang_thai_gon = "Kết thúc"` cho cả dòng `trang_thai = "Đơn trên EO bị hủy"` (SL 0) → KHÔNG được nhận hủy chỉ bằng `trangThai` (gọn).
  Mọi chỗ nhận PO hủy dùng `poBiHuy()` (`lib/ngayHangVeTheoKv.ts`): trạng thái EO / gọn / đầy đủ (`tatCa`) có hủy|từ chối, hoặc SL đặt = 0.
- `components/PoDatHangPanel.tsx`: `tinhTrangPo` (giờ export) dùng `poBiHuy`; `nhanHuy(r)` = nhãn đỏ (ưu tiên trạng thái đầy đủ) cho badge + mốc dừng của luồng ngang.
- `lib/buocQuyTrinh.ts`: `DauVaoBuocQuyTrinh.soPoMo` (PO không hủy, chưa đủ) + `poDuLuc` (ngày về muộn nhất của PO đủ; "" = đủ mà không rõ ngày; null = không PO nào đủ).
  Không có ticket / sự kiện thiếu LK và `soPo > 0`, `soPoMo = 0` → bước 4 xong (có PO đủ) hoặc bỏ qua "PO đã hủy / SL 0". Không truyền `soPoMo` → giữ hành vi cũ.
  `CaseDetail.tsx` tính `poTomTat` từ `poTabPo`.

## Hồ sơ linh kiện: nút xem PO hủy / SL 0 (v1.799, 2026-12-16)

- `components/HoSoLinhKien.tsx` `HoSoChinh`: state `xemHuy` (mặc định false); `poHien = xemHuy ? [...po, ...poHuy] : po` (`poHuy = poTatCa.filter(poBiHuy)`).
  Nút ở phần `right` của Section (hiện cả khi mục đang rỗng). `PoTable` nhận `huy = poBiHuy(r)` → nền / viền đỏ, badge = `tatCa` nếu có hủy|từ chối, không thì "Đã hủy / SL 0".
  `count` của Section + "N chờ hàng / N đã xong" vẫn chỉ tính PO không hủy.

## Linh kiện thiếu: bỏ PO hủy mặc định + nút xem (v1.800, 2026-12-16)

- `modules/MissingPartsModule.tsx` (bảng "Linh kiện đang thiếu"): state `xemPoHuy` (mặc định false). `enriched`: `poTatCa = matchPoDatHangByLinhKien(...)`,
  `soPoHuy = poTatCa.filter(poBiHuy).length`, `po` = bỏ PO hủy trừ khi `xemPoHuy`. `latestPo` / `tinhTrang` / cột PO / Excel / thẻ đếm đều đi theo `po`.
  Nút ở `LocTren` cạnh ô tìm, chỉ hiện khi `soMaCoPoHuy > 0`.

- **Xuất file: KTV triển khai trống → tài khoản trạm (v1.801, 2026-12-16)**: `ktvTrienKhaiXuat` ở `lib/ktvHienThi.ts`, gọi trong `exportRowsToExcel` (dòng có khoá
  `ktv_trien_khai`) và `taiFileChatLuongTg`. File mới tự dựng cột KTV triển khai phải gọi hàm này.

## Ca thiếu linh kiện: cột PO (v1.802, 2026-12-16)

- `MissingPartsModule.tsx` (component chính, tab Danh sách chi tiết › Đang tồn, `PaginatedTable` server): `poTheoMa` = Map mã → { hieuLuc, cho, huy } chỉ cho
  các mã trên trang hiện tại (`data.rows`), từ `usePurchaseWarrantyData().poDatHang` (khớp `maLinhKienDeXuat` hoặc `maLinhKienGoc`, 1 PO đếm 1 lần).
  State `xemPoHuyCa`; nút ở `congCuTren` (thanh trên). Ô PO `stopPropagation` + mở Hồ sơ linh kiện. Không có `sortKey` / `filter` vì dữ liệu PO chỉ có ở trình duyệt.
  `handleExport` thêm `so_po` / `so_po_huy`.

## VIP/S.VIP giải trình hằng ngày từ khi mở ca (v1.804, 2026-12-17)

- Yêu cầu (nguyên văn chủ hệ thống): "fix lại luật cho VP/SVIP là phải giải trình hàng ngày từ khi mở ca." Phát hiện qua ca SC2612060489 ("GT VIP2", mở 06/12
  16:52): luật cũ không bắt ngày 07/12 (lúc chốt mới ~15h, lượt bổ sung 13:30 chỉ nhặt ca mở trước 12:00 hôm trước), 09–10/12 (đã GT 08/12 → chu kỳ tái GT
  3 ngày; VIP ≥3 ngày chỉ cảnh báo cấp 1), chỉ từ 11/12 mới bắt hằng ngày qua cấp 2 (VIP ≥4 ngày).
- `lib/needGiaiTrinh.ts`: `NEED_VIP_GT_HANG_NGAY = (c.nhom_kh LIKE '%VIP%')` nối HOẶC vào `NEED_TONG` (cùng kiểu nhánh PH v1.785). Mọi nơi dùng NEED_TONG
  (số chốt sáng, thẻ, danh sách cần GT, tỷ lệ GT theo ngày, gt_can_ngay, badge, báo cáo ngày) tự theo. "Đã giải trình trong ngày" = có dòng giai_trinh sau
  mốc chốt như cũ. Danh sách "đang mở" (không theo mốc chốt) sẽ luôn liệt ca VIP còn tồn (như PH).
- `NEED_VIP_CHUA_GT_24H` + thẻ / tin Telegram 12:00 / bổ sung 13:30 giữ nguyên (chỉ tiêu con). Số chốt các ngày trước không tính lại; áp từ lần chốt sáng kế tiếp.

## Thẻ / tin "VIP/S.VIP cần GT hôm nay" (v1.805, 2026-12-17)

- Yêu cầu: chủ hệ thống "Đổi luôn" (đổi thẻ + tin Telegram VIP ≥24h cho khớp luật v1.804).
- `NEED_GIAI_TRINH_CATEGORIES.vip_24h` và `chotTon` `f_vip` (bucket `backlogVip24h`) → `NEED_VIP_GT_HANG_NGAY`. Giữ nguyên khoá `vip_24h` / `need_vip_24h` /
  `backlogVip24h` (snapshot, link lọc cũ không vỡ). `NEED_VIP_CHUA_GT_24H` vẫn export, không còn dùng cho thẻ.
- Nhãn UI (BacklogModule thẻ số chốt + thẻ đang mở, bộ lọc "— VIP/S.VIP cần GT hôm nay", cột Excel "VIP/SVIP cần GT hôm nay"), QuocGiaSettings, i18n.
- `vipTon24h.ts` tin 12:00 / 17:30 tiêu đề "GIẢI TRÌNH CA VIP/S.VIP HÔM NAY". `index.ts`: bỏ gọi `chayBoSungVip1330` (13:30 + lưới an toàn 14–17h) — giờ UTC 6
  vẫn trong biểu thức cron (không đổi trigger) nhưng không làm gì. Hàm `boSungVip1330` còn trong file, không gọi.

## Sửa: ca VIP đã giải trình trong ngày không rời danh sách "đang mở" (v1.806, 2026-12-18)

- Báo lỗi (nguyên văn chủ hệ thống): "sao ca này giải trình rồi lại không biến mất khỏi ds cần giải trình trong ngày" — SC2612130172 GT 10:07 + 10:58 ngày
  18/12 vẫn nằm ở lọc "— VIP/S.VIP cần GT hôm nay" (danh sách đang mở). Nguyên nhân: v1.804/805 đặt `NEED_VIP_GT_HANG_NGAY = nhom_kh LIKE '%VIP%'`, không xét
  giải trình trong ngày (danh sách theo số chốt thì đã trừ theo mốc chốt, danh sách đang mở thì không).
- Sửa: `NEED_VIP_GT_HANG_NGAY` thêm `(lg.case_id IS NULL OR lg.ngay_giai_trinh < 0h hôm nay)` (AGE_ANCHOR). Chạy trên D1 thật 18/12 11:00: 9 ca VIP tồn → 7 cần GT
  (SC2612130172, SC2612020573 đã GT sáng nay bị loại). Hệ quả: ca GT từ 0h tới lúc chốt sáng không vào số chốt ngày đó. Nhánh PH (`NEED_MOI_CA_TON_THEO_NUOC`) chưa đổi.

## Danh sách "cần giải trình" luôn khớp thẻ tab Báo cáo (v1.807, 2026-12-18)

- Yêu cầu (nguyên văn chủ hệ thống): "đảm bảo đúng logic, số ca cần giải trình đang đếm ở tab báo cáo. hiện còn 1 ca thì khi filter phải hiện đúng 1 ca đó."
- Nguyên nhân lệch: `BacklogModule.tsx` chỉ bật `snapshot_0800` cho danh sách khi BẤM THẺ (goToDanhSach). Chọn nhóm ở ô "Nhóm" → `setListFromSnapshot0800(false)`
  (trừ CEO / Cảnh báo tồn); tải lại trang khi đang ở Danh sách → state mặc định false → danh sách đọc điều kiện ĐANG MỞ (NEED_* sống), thẻ đọc số chốt − đã GT
  sau mốc chốt → khác số (vd SC2612130172 GT 10:07 vẫn nằm trong danh sách VIP).
- Sửa: state mặc định true, mọi lối vào (thẻ, ô Nhóm) đặt true; `snapshot_0800` của tab `can-giai-trinh` = `listFromSnapshot0800 && isFrozenEligible && !dailyQ.isError`
  (đúng điều kiện thẻ dùng số chốt). Drill-down pivot theo dim khác khu vực vẫn tắt (bảng đó là số sống). Tab "Đã giải trình trong ngày" không đổi (thẻ đếm theo
  bucket tongTon, danh sách snapshot lại theo "tong" — chưa đồng bộ, để nguyên).
- Đối chiếu D1 thật 18/12 (chốt 07:41): tổng 357 / đã GT 110; VIP 7 / đã GT 2; không ca nào còn lại mà bị danh sách loại (huỷ / lưu trữ). Ca chốt rồi bị huỷ /
  lưu trữ trong ngày vẫn được thẻ đếm "còn lại" nhưng danh sách bỏ — chưa xử lý (hôm nay 0 ca).

## Khớp tuyệt đối thẻ ↔ danh sách: "Đã GT hôm nay" + ca huỷ / lưu trữ sau chốt (v1.808, 2026-12-18)

- Yêu cầu: chủ hệ thống "Sửa luôn 2 chỗ" (2 chỗ còn lệch nêu ở v1.807).
- "Đã giải trình hôm nay" (thẻ Tổng tồn hiện tại, bucket `backlogTongTon`): `getBacklogSnapshotIds` thêm khoá `tong_ton`; `cases.ts` tab `da-giai-trinh-trong-ngay`
  dạng chốt dùng `tong_ton` (trước `tong` = tonCanGiaiTrinh); `BacklogModule` gửi `snapshot_0800` cho tab này như tab can-giai-trinh.
- Ca huỷ / lưu trữ sau mốc chốt: `isGiaiTrinhFrozen` (can-giai-trinh / da-giai-trinh-trong-ngay + có tập ID chốt) → đọc `case_dvbh` (không qua view case_hieu_luc),
  bỏ điều kiện `archived_at/huy_bo_at IS NULL` — cùng cách Cảnh báo tồn (2026-10-12). Cột ID hiện nhãn "🚫 Đã hủy" (đã có) + "🗄 Đã lưu trữ" (mới).

## Excel danh sách ca: tách "Tốc độ đặt hàng" thành 2 cột (v1.811, 2026-12-18)

- Hỏi (nguyên văn): "SC2611040252, SC2611290068 sao 2 ca này thời gian đặt hàng lại xa vậy" → tra: đơn LK đặt sau 19 phút / 2,9 ngày, nhưng cả 2 đơn vào chung PO
  MH-000119 (3TDO-000896) tạo 12/12 21:33 → cột cũ (mốc MUỘN NHẤT giữa đơn LK và PO) ra 38,4 / 13,5 ngày, lẫn khâu trạm với khâu Mua hàng. Chủ hệ thống: "Tách thành 2 cột".
- `lib/exportCotPoCa.ts`: bỏ `toc_do_dat_hang_ngay`; thêm `toc_do_dat_don_lk_ngay` "Tốc độ đặt đơn LK (ngày)" = `don_lk_ngay_dat` − tiếp nhận; `toc_do_ra_po_ngay`
  "Tốc độ ra PO (ngày)" = Ngày tạo PO sớm nhất nhóm (a) (ID CRM = mã ca hoặc ID đặt hàng = ID đơn LK gần nhất, bỏ PO huỷ) − ngày đặt đơn (không có đơn → tiếp nhận); âm → 0.
  2 ca trên: 0,0 + 38,4 và 2,9 + 10,6. Đơn LK chỉ có ở Quản lý tồn (bảng `don_lk_gan_nhat`) → danh sách khác cột đơn LK trống, ra PO tính từ tiếp nhận.

## Import Excel sửa DT: ô trống không khoá doanh thu theo CRM (v1.812, 2026-12-18, migration 0202)

- Yêu cầu (nguyên văn): "khi import ca sửa doanh thu. nếu người dùng để trống => thì ko sửa để dữ liệu theo mặc định của ca đó. Ví dụ dt sp ="" thì giữ nguyên. Hạn bảo
  hành = "" thì không để nguyên" (hiểu: bảo hành trống cũng giữ nguyên).
- Hiện trạng đã đúng 1 nửa: ô trống không ghi đè số hiện tại; Xuất HĐ / Bảo hành trống = không đổi. Lỗ hổng: có dòng `case_dt_sua` là `importProcessor`
  khoá CẢ 3 cột dt_* trước import CRM → ô người dùng để trống bị "đóng băng" ở số lúc import, không theo CRM nữa.
- Sửa: migration 0202 `case_dt_sua.sua_mask INTEGER NOT NULL DEFAULT 7` (dòng cũ = 7, giữ hành vi). `suaDoanhThu.ts` `stmtSuaDt(..., mask)`: sửa tay = 7; import Excel
  = mask cũ OR ô có số; ghi lại khi mask đổi dù số không đổi. `importProcessor.buildFullOverwrite`: `CASE WHEN EXISTS(... AND (s.sua_mask & bit) <> 0)`.
  Hướng dẫn trong popup Import ghi rõ "Ô để trống = không sửa".

## Import Excel sửa DT: mã ca tự viết hoa (v1.813, 2026-12-18)

- Yêu cầu (nguyên văn): "file impor tự động chuyển mã sc thành SC cho chuẩn". `suaDoanhThu.ts` POST /import + `SuaDoanhThuModule.tsx` docFile: id = bỏ mọi khoảng
  trắng + `toUpperCase()`. Kiểm D1 18/12: 0 / 183.976 mã ca có chữ thường, 0 mã trùng khi viết hoa → không ghép nhầm.
