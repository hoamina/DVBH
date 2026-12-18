# TỔNG HỢP SRS — HỆ THỐNG QUẢN LÝ GIẢI TRÌNH TỒN DVBH

## 1. Bối cảnh & mục tiêu
Xem chi tiết: `ban-yeu-cau-he-thong-giai-trinh-ton-DVBH_260715-v2.md`

## 2. Nền tảng kỹ thuật (đã chốt — chuyển sang Cloudflare 2026-07-16)
- Frontend: React + Vite, build tĩnh phục vụ qua Cloudflare Workers Static Assets (cùng 1 Worker với API)
- Auth: Google OAuth 2.0 tự triển khai trong Worker (KHÔNG dùng Firebase Auth nữa), session
  bằng JWT ký HS256 trong cookie HttpOnly
- Database: Cloudflare D1 (SQLite serverless) — nguồn dữ liệu duy nhất, thay Cloud SQL/Postgres
- Backend: Cloudflare Workers (Hono router)
- Job archive định kỳ: Cloudflare Cron Triggers
- Không dùng R2 (Cloudflare yêu cầu thêm thẻ thanh toán để bật R2 dù free tier — quyết định
  2026-07-16: không lưu ảnh demo linh kiện nữa, chỉ quản lý mã/tên/giá bán)
- Báo cáo: truy vấn SQL trực tiếp trên D1 (aggregation/pivot tính trong Worker route), không dùng BigQuery

Xem chi tiết kiến trúc, API, migrations trong mã nguồn thư mục `backend/` và `frontend/`.

### 2.1. Tài khoản Cloudflare (cập nhật 2026-07-22)
Dự án ban đầu chạy trên tài khoản tài khoản Cloudflare cũ (cá nhân) (Worker `dvbh-suite`, D1 `dvbh-db`) —
**tài khoản này đã DỪNG sử dụng**, không còn thao tác gì thêm lên đó. Toàn bộ công việc từ
2026-07-22 chuyển hẳn sang tài khoản tài khoản vận hành smarttrade:
- Worker: `dvbh` — domain `https://dvbh.dichvu3t.workers.dev`
- D1: `dvbh-db-smarttrade` (cùng schema/migrations với D1 cũ, không copy data thật)
- Config riêng: `wrangler.smarttrade.jsonc` (khác `wrangler.jsonc` cũ, KHÔNG dùng chung)
- Deploy: `npm run deploy:smarttrade` (build frontend + `wrangler deploy --config wrangler.smarttrade.jsonc`)
- Google OAuth Client riêng (không dùng chung Client ID/Secret với tài khoản cũ)

## 3. Sơ đồ dữ liệu (7 bảng + 2 bảng bổ sung)
`schema.sql` là bản Postgres gốc (tham chiếu lịch sử). Bản chạy thật là D1/SQLite trong
`migrations/0001_init.sql` (7 bảng, chuyển TEXT[]→JSON text, UUID→crypto.randomUUID(),
BOOLEAN→INTEGER 0/1) và `migrations/0002_gaps.sql` (bổ sung `case_dvbh.assigned_to`,
`case_dvbh.archived_at`, bảng `settings_audit_log`, bảng `import_history`).

- `users` — tài khoản, vai trò, khu vực phụ trách, trạng thái duyệt
- `settings_ly_do` — danh mục lý do chậm; cột `quoc_gia` (v1.786) = các nước được dùng lý do (VN/ID dùng bộ cũ, PH dùng 26 lý do LDQH riêng; phân loại Chủ quan / Khách quan theo bảng "Phân loại lý do (updated)" 12/12/2026)
- `linh_kien` — danh mục linh kiện dùng khi giải trình (thêm/sửa/tắt-bật hiển thị; cột `anh_demo` còn giữ trong schema nhưng không dùng vì đã bỏ R2)
- `case_dvbh` — bảng trung tâm, ~41 cột từ CRM + cột hệ thống + `assigned_to` (phân công khảo sát) + `archived_at` (chính sách lưu trữ). **`id` kiểu TEXT** (không phải số) — xác nhận 2026-07-16: ID thật từ CRM có thể chứa ký tự chữ/gạch nối (vd "CASE-2026-001"), khác với `schema.sql` gốc dùng `BIGINT`. `giai_trinh.case_id`/`ket_qua_goi.case_id`/`vi_pham.case_id` cũng đổi theo thành TEXT.
- `giai_trinh` — log giải trình ca tồn, 1-nhiều với case_dvbh
- `ket_qua_goi` — kết quả cuộc gọi khảo sát, loai_khao_sat là mảng (1 cuộc gọi khảo sát nhiều loại lỗi)
- `vi_pham` — 1 dòng/loại lỗi/cuộc gọi, gộp cấp 1 (ket_qua_cap_1, nguoi_ghi_nhan) và cấp 2 (chot_bo_cap_2, nguoi_chot)
- `settings_audit_log` — nhật ký thay đổi settings_ly_do/linh_kien (ai/khi nào/đổi gì)
- `import_history` — lịch sử các lần import (hiển thị trong module Import data)

## 4. Logic nghiệp vụ đã chốt (khác/bổ sung so với bản yêu cầu gốc)

### 4.1. Nguồn tính "nghi ngờ vi phạm"
CRM nguồn tự tính và trả về sẵn 4 cột true/false (`loi_120p`, `loi_qua_han_24h`, `loi_lo_ke_hoach`, `loi_kh_hen_lai`) trong file import hàng ngày — app KHÔNG tự tính công thức từ timestamp nữa (khác với thiết kế ban đầu ở mục 4.1 bản yêu cầu gốc).

### 4.2. Quy tắc ghi nhận 1 chiều (ratchet)
```
if (DB hiện tại == true)          → giữ nguyên true, bỏ qua giá trị import
else if (import == true)          → cập nhật thành true
else                                → giữ false
```
NaN/rỗng trong file import coi như `false`.

### 4.3. Các cột không thuộc logic vi phạm
`ĐÚNG HẠN` (`dung_han`), `XỬ LÝ 24h` (`xu_ly_24h_bucket`) — chỉ phục vụ báo cáo SLA (module Tổng quát), không liên quan đến logic khảo sát/vi phạm.

### 4.4. Cột "TBP" trong file nguồn
Thực chất là cột **Khu vực** (không phải Trưởng bộ phận DVBH) — map vào `case_dvbh.khu_vuc`, dùng để phân quyền xem theo khu vực.

### 4.5. Danh mục linh kiện
`giai_trinh.linh_kien_thieu` là lựa chọn từ bảng `linh_kien` (không phải text tự do). Bảng `linh_kien` có Admin CRUD + tắt/bật hiển thị khi chọn trong giải trình; linh kiện bị tắt vẫn giữ nguyên trong các giải trình cũ (không xóa lịch sử).

### 4.6. GIAI TRINH / KET QUA GOI / LOI GHI NHAN
3 bảng này do app tự sinh dữ liệu qua thao tác người dùng — không có nguồn dữ liệu cũ cần migrate.

### 4.7. Cột "Link hình ảnh" (thêm 2026-07-22)
Cột mới trong file import hàng ngày, nằm ngay sau cột "TBP" — nhiều URL ảnh báo cáo công việc
cách nhau bởi dấu phẩy, giới hạn tối đa 30 ảnh/ca. Backend (`ratchet.ts`) tách chuỗi và tự đổi
domain rút gọn `key.com/` thành domain S3 thật (`srt-iotp-prod-storage.s3.ap-southeast-1.amazonaws.com/`)
NGAY LÚC IMPORT — client không bao giờ nhận giá trị thô, chỉ nhận mảng URL đã xử lý xong (lưu
`case_dvbh.link_hinh_anh` dạng JSON array string, theo đúng quy ước `TEXT[]→JSON text` của D1).
Hiển thị dạng gallery ảnh (grid + lightbox) trong Chi tiết ca, mục "Thông tin xử lý".

### 4.8. Múi giờ hiển thị (CẬP NHẬT 2026-08-27 — quy ước đã đổi từ mô tả gốc 2026-07-22 bên dưới)

**Quy ước HIỆN TẠI (chốt, áp dụng cho MỌI cột thời gian trong toàn hệ thống — không phân biệt
nguồn gốc):** lưu giờ **VN địa phương (UTC+7)** dạng chuỗi `"YYYY-MM-DD HH:MM:SS"`, hiển thị/so
sánh trực tiếp KHÔNG quy đổi timezone. Áp dụng cho cả 2 nhóm:
- Cột hệ thống tự sinh khi ghi từ code JS (`created_at`, `ngay_giai_trinh`, `ngay_chot`,
  `ngay_import`...): dùng `nowVN()` (`backend/src/lib/vnTime.ts`) thay vì `new Date().toISOString()`
  (hàm đó trả UTC thật — KHÔNG được dùng cho các cột này).
- Cột dữ liệu nhập từ Excel/Sheet/CRM (`thoi_gian_cskh_tiep_nhan`...): giữ nguyên giờ VN như import,
  không quy đổi (xem `ratchet.ts businessFieldValue`, `ageCalc.ts AGE_ANCHOR`).

Frontend đọc bằng `parseDbDateTime()`/`fmtDateTime()` (`frontend/src/types.ts`) — hàm này giả định
chuỗi đầu vào ĐÃ LÀ giờ VN (thêm hậu tố `+07:00` nếu chuỗi chưa có timezone), KHÔNG cộng thêm +7.

**Ngoại lệ có chủ đích, PHẢI biết trước khi thêm cột mới:** `tranh_chap_log.created_at` (migration
0098, cột audit nội bộ, ghi qua `nowUtcSqlite()`) là UTC THẬT — dùng riêng để so sánh trực tiếp với
`datetime('now')` trong SQL (tính "quá hạn cập nhật"), KHÔNG dùng `parseDbDateTime()` khi hiển thị
(xem cách xử lý thủ công ở `TranhChapModule.tsx` — parse thẳng bằng hậu tố `"Z"`, không qua hàm
chung). Đây là NGOẠI LỆ DUY NHẤT đã biết — mọi cột khác đều theo quy ước VN-local ở trên.

**Bug thực tế đã gặp (sửa 2026-08-27):** `tranh_chap_log_con.created_at` (migration 0092, "log con"
trong luồng tranh chấp) có `DEFAULT (datetime('now'))` trong schema nhưng câu INSERT ban đầu KHÔNG
truyền cột này tường minh, nên rơi vào DEFAULT = UTC thật — lệch với quy ước VN-local dùng cho mọi
cột khác, khiến "log con" hiển thị sớm hơn thực tế 7 tiếng và sắp xếp sai trong tab "Tiến trình
chung" (`CaseDetail.tsx`). Đã sửa: INSERT giờ truyền tường minh `nowVN()`
(`backend/src/routes/tranhChap.ts`), và backfill dữ liệu cũ qua
`migrations/0099_fix_tranh_chap_log_con_utc.sql` (`+7 hours` cho các dòng đã ghi trước khi sửa).
**Bài học: khi thêm cột `TEXT DEFAULT (datetime('now'))` mới, PHẢI luôn set tường minh qua `nowVN()`
trong câu INSERT — không được dựa vào DEFAULT của schema, vì DEFAULT đó là UTC thật, sai quy ước.**

---

Mô tả gốc (2026-07-22, ĐÃ LỖI THỜI — giữ lại để biết lịch sử, không áp dụng): trước đây quy ước là
lưu UTC + cộng +7 ở frontend. Quy ước đó đã đổi sang lưu thẳng giờ VN-local như mô tả ở trên; nếu
gặp code/tài liệu cũ còn nhắc "lưu UTC, cộng +7 khi hiển thị" cho cột hệ thống tự sinh thì đó là
mô tả CŨ, không còn đúng — trừ ngoại lệ `tranh_chap_log.created_at` đã nêu.

## 5. Việc còn cần xác nhận / mở
- Vai trò quản lý bảng `linh_kien`: tạm mặc định Admin only, cần xác nhận có mở thêm vai trò khác không
- Đã hoàn thành (2026-07-16): API backend đầy đủ (Hono trên Cloudflare Workers), luồng import
  thật (so khớp ID + ratchet, chạy trên D1), UI/UX 8 module + CaseDetail (React + Vite, port
  từ mockup), job archive >3 tháng (Cron Trigger), D1 database thật đã tạo và áp migrations
- Đã bỏ: lưu ảnh linh kiện qua R2 (Cloudflare yêu cầu thẻ thanh toán để bật R2, user quyết định
  không cần tính năng này)
- Còn cần làm ngoài repo trước khi dùng thật: tạo OAuth Client ID/Secret thật trên Google Cloud
  Console, xem `secrets.md`

## 6. Tab "Tiến trình chung" (CaseDetail) — nguồn dữ liệu ngoài (Google Sheet), chốt 2026-08-22

Bảng dưới liệt kê TOÀN BỘ mốc thời gian mà tab "Tiến trình chung" (`CaseDetail.tsx`, hàm
`tienTrinhChungEvents`) lấy từ 5 tập dữ liệu Google Sheet đồng bộ qua `lib/purchaseWarrantySync.ts`
(KHÔNG lưu D1, chỉ cache IndexedDB trình duyệt — xem đầu file đó). Mục đích: khi các luồng này sau
này được thay bằng API thật kết nối trực tiếp từ hệ thống Mua hàng/Bảo hành/Thiếu hàng/QC/PO, chỉ
cần đối chiếu lại đúng cột tương ứng theo bảng này khi viết lại phần tạo 18 mốc bên dưới — không đổi
phần còn lại (merge/sort theo `sortMs`, hiển thị, khoảng cách ngày, tiêu đề tóm tắt).

Cột "Trạng thái" ghi rõ nguồn: **[cột]** = lấy nguyên giá trị 1 cột trên sheet (đổi theo dữ liệu thật
từng dòng), **[cố định]** = chuỗi nhãn cố định do yêu cầu nghiệp vụ đặt tên cho mốc đó (không đọc từ
cột nào, luôn hiện y nguyên).

| Nguồn | Mốc # | Cột "Thời gian" (tên thật trên sheet) | Trạng thái hiển thị | Loại |
|---|---|---|---|---|
| Mua hàng | 1 | `NGÀY TẠO` | giá trị cột `LOẠI ĐỀ XUẤT` | [cột] |
| Mua hàng | 2 | `NGÀY XÁC NHẬN` | "Tác nghiệp tiếp nhận" + nếu `TRẠNG THÁI DUYỆT` ≠ "ĐỒNG Ý" thì thêm "Trạng thái duyệt: <giá trị>" | [cố định] + [cột] phụ có điều kiện |
| Mua hàng | 3 | `NGÀY ADMIN TẠO ĐƠN XUẤT` | "Tác nghiệp tạo phiếu" | [cố định] |
| Mua hàng | 4 | `NGÀY KẾ TOÁN DUYỆT` | "Kế toán duyệt phiếu" | [cố định] |
| Mua hàng | 5 | `NGÀY KHO XÁC NHẬN` | "Kho duyệt xuất hàng" | [cố định] |
| Bảo hành | 1 | `THỜI GIAN TẠO` | "Tạo đơn bảo hành" | [cố định] |
| Bảo hành | 2 | `NGÀY GỬI` | "KTV gửi đơn bảo hành" | [cố định] |
| Bảo hành | 3 | `NGÀY KHO NHẬN HÀNG` | "Kho nhận hàng" | [cố định] |
| Bảo hành | 4 | `NGÀY GIỜ ADMIN NHẬN TỪ KHO` | "Admin nhận được linh kiện" | [cố định] |
| Bảo hành | 5 | `NGÀY GIỜ SỬA XONG` (KHÁC `NGÀY GIỜ TRẢ XONG` — 2 cột thật riêng biệt, đã xác nhận với chủ hệ thống 2026-08-22, không được gộp) | "Đã sửa xong" | [cố định] |
| Bảo hành | 6 | `NGÀY KHO NHẬN HÀNG TỪ ADMIN` | "Kế toán duyệt phiếu" | [cố định] |
| Bảo hành | 7 | `NGÀY KHO GỬI HÀNG CHO KTV` | "Kho gửi linh kiện cho KTV" | [cố định] |
| Bảo hành | 8 | `NGÀY KTV NHẬN HÀNG` | "KTV đã nhận được linh kiện" | [cố định] |
| Thiếu hàng | 1 | `Ngày tạo` | giá trị cột `Lý do lựa chọn` | [cột] |
| Thiếu hàng | 2 | `Ngày tiếp nhận` | "Kho đã tiếp nhận" | [cố định] |
| Thiếu hàng | 3 | `Ngày kho xác nhận hàng về` | "Kho xác nhận hàng về" | [cố định] |
| Thiếu hàng | 4 | `Ngày Admin xử lý` | "Admin kết thúc" | [cố định] |
| QC thực tế | 1 | `NGÀY ĐÁNH GIÁ` | giá trị cột `KẾT QUẢ` | [cột] |
| PO đặt hàng | 1 (chỉ lấy dòng có `ID CRM` = ID ca đang xem) | `Ngày tạo` | giá trị cột `Tất cả` | [cột] |

Ghi chú kỹ thuật:
- Đối chiếu ca hiện tại với từng nguồn dùng lại nguyên các hàm `matchMuaHang`/`matchBaoHanh`/
  `matchThieuHang`/`matchQcThucTe`/`matchPoDatHang` đã có sẵn (`lib/purchaseWarrantyMatch.ts`) — tab
  "Tiến trình chung" KHÔNG có logic đối chiếu riêng, dùng đúng danh sách đã lọc sẵn ở các tab
  Mua hàng/Bảo hành/Thiếu hàng/QC thực tế/PO đặt hàng hiện có trong `CaseDetail.tsx`. Riêng PO đặt
  hàng: tab riêng dùng `poDatHangMatched` (khớp rộng hơn, gồm cả khớp qua mã linh kiện thiếu), còn
  "Tiến trình chung" LỌC HẸP hơn — chỉ lấy dòng `idCrm === id ca đang xem`, đúng theo yêu cầu gốc.
- Định dạng ngày trên cả 5 sheet là `DD/MM/YYYY H:MM:SS` (không phải `YYYY-MM-DD...` như D1) — parse
  bằng `parseSheetDateTime()` (`lib/purchaseWarrantyMatch.ts`), trả về 0 nếu rỗng/không parse được;
  mốc có `sortMs === 0` bị loại khỏi timeline (không hiện dòng trống ngày).
- Tên cột (tiếng Việt, có dấu, viết hoa/thường đúng như trên sheet) khai báo tại
  `FIELD_ALIASES` trong `lib/purchaseWarrantySync.ts` — đã đối chiếu trực tiếp với header thật của
  từng sheet (cả 2 miền MB/MN với mua-hang/bao-hanh) qua `curl` ngày 2026-08-22 trước khi thêm, không
  suy đoán tên cột.
- 3 mốc "Thời gian xử lý đặt hàng/sửa chữa bảo hành/thiếu hàng" trong tiêu đề tóm tắt tính theo kiểu
  "bao trùm" (mốc sớm nhất → mốc muộn nhất TRONG SỐ các mốc đã ghi nhận được của chính nhóm đó) vì 3
  nhóm sheet này không có tín hiệu "còn mở/đã đóng" đáng tin cậy để suy ra mốc kết thúc như tranh
  chấp — đây là lựa chọn diễn giải của lập trình, KHÔNG phải yêu cầu tường minh, cần nêu rõ nếu chủ hệ
  thống muốn đổi quy tắc này sau.
- **Bổ sung 2026-09-30 — nguồn thứ 2 song song: hệ "Đặt mua linh kiện" (linh-kien-app).** Ngoài 2 sheet
  Mua hàng/Thiếu hàng ở trên (vẫn giữ), "Tiến trình chung" + tab Mua hàng/Thiếu hàng còn ghép log của
  linh-kien-app, kéo theo yêu cầu khi mở ca qua `GET /api/cases/:id/linh-kien-timeline` (backend gọi
  `GET /api/partner/v1/case-timeline` của linh-kien-app qua Service Binding `LINHKIEN_APP`, không lưu D1).
  Mỗi dòng log (đơn/ticket thiếu LK/phiếu xuất kho/trả hàng) = 1 mốc, nhãn trạng thái map từ enum sự kiện
  cố định của API (`frontend/src/lib/linhKienTimeline.ts`); người thực hiện = `actor_name (email)`.

## 7. Quản lý tồn > Báo cáo: "Số ca tồn theo KTV" (chốt 2026-10-03)

- **Mẫu báo cáo**: dòng = (KTV, Khu vực), cột ngang = ngày 1 → ngày cuối tháng (chọn tháng), mỗi ô = số
  ca tồn chốt 08:00 ngày đó. Thẻ mới nằm ngay dưới bảng "Số ca tồn theo mốc thời gian", dùng chung bộ lọc
  khu vực của module.
- **Lọc tuổi tồn**: nút nhanh Tất cả / ≥3 / ≥5 / ≥7 / ≥14 ngày + "Tùy chọn" từ X đến Y ngày (bao gồm 2 đầu,
  bỏ trống Y = không giới hạn). Tuổi tồn tính như cột ≥3/5/7/14 của bảng mốc thời gian (mốc 00:00 VN).
- **Chỉ số phụ** (tính trên cùng ma trận): Lũy kế (tổng ca-ngày tồn), TB tồn/ngày (lũy kế ÷ số ngày có
  dữ liệu), Đầu kỳ, Cuối kỳ, Biến động (cuối − đầu); chế độ "Biến động so với ngày trước" (mỗi ô = tăng/giảm
  so với ngày có dữ liệu trước đó, ngày 1 so với ngày cuối tháng trước; tăng = đỏ, giảm = xanh); "Theo dõi
  tồn nhanh": tồn ngày mới nhất + chênh lệch, lũy kế tháng, TB/ngày, số KTV có tồn, top 10 KTV tồn cao
  nhất, top 10 KTV tăng tồn nhiều nhất. Xuất Excel theo chế độ đang xem (kèm dòng TỔNG CỘNG).
- **Lưu chết 08:00** (so sánh với phương án "tính lúc xem", chủ hệ thống chọn lưu chết): bảng
  `ton_ktv_daily` (migration 0121), 1 dòng JSON/ngày = histogram tuổi tồn theo (KTV, khu vực), cùng tập ca
  với `backlogTongTon` của báo cáo 08:00 nên tổng khớp bảng mốc thời gian. Gán KTV **tại thời điểm chốt**.
  Không bổ sung ngày cũ — có dữ liệu từ ngày deploy (v1.408). Ghi bởi cron 08:00 + nút "Làm mới báo cáo"
  (Import data). Giám sát chỉ thấy khu vực phụ trách (lọc lúc đọc).

## 8. Ca thiếu linh kiện: tồn kho linh kiện từ linh-kien-app (chốt 2026-10-08)

**Nguồn:** file MISA "tồn kho công nợ" Kế toán import hằng ngày bên linh-kien-app (kho công ty + kho KTV). DVBH kéo về qua
API đối tác `GET /api/partner/v1/ton-kho(/meta)`, lưu `ton_kho_lk` — **chỉ 1 phiên bản**, có bản mới thì ghi đè toàn bộ.
**Lịch:** hỏi mỗi giờ 8h–18h (giờ VN), thứ 2–thứ 7; đã kéo được bản của hôm nay thì dừng hỏi tới hết ngày; nút "Đồng bộ tồn
kho" cho kéo thủ công (ép kéo lại cùng phiên bản: Admin/TBP DVBH).
**Số tồn** = tồn cuối kỳ MISA (KHÔNG trừ đơn đã đặt sau lúc import).

| Hạng mục | Nội dung |
|---|---|
| Cột "Tồn kho MB/MN" (tab Linh kiện thiếu) | Cộng tồn các kho gán MB/MN ở tab **Cấu hình kho** (mặc định theo linh-kien-app: MB = 6804-MB, GLMB, SNKMB, VGMB, MMMB; MN = 6803, VGMN). Kèm cột "Tồn KTV" (tổng mọi kho KTV) và "Ca lâu nhất". |
| Tình trạng từng mã (loại trừ nhau, theo thứ tự) | **Kho có hàng** (MB+MN > 0 → điều chuyển) → **Chỉ KTV đang giữ** → **Hết hàng, chưa có PO** → **Hết hàng, PO trễ** (quá ngày dự kiến hàng về của PO gần nhất) → **Hết hàng, chờ PO**. Cờ riêng **Lệch tồn giữa miền**: ca thiếu ở miền này (khu vực qldvbh.mb*/mn*) mà kho miền này hết, kho miền kia còn. |
| Menu phụ (v1.797) | Nhóm Linh kiện: **Ca thiếu linh kiện** (chỉ còn tab Báo cáo + Danh sách chi tiết) · **Linh kiện thiếu** · **Tồn trên tay KTV** · **Cấu hình kho** · Danh mục linh kiện. 3 mục giữa là mục menu riêng (đường dẫn `/linh-kien-thieu`, `/ton-ktv`, `/cau-hinh-kho`), ai có quyền "Ca thiếu linh kiện" thì thấy; thẻ "Mã LK thiếu" ở Danh sách chi tiết mở mục Linh kiện thiếu. |
| "Tồn trên tay KTV" (v1.796) | Bảng Excel KTV × mã đang giữ (tồn cuối kỳ > 0): KTV (tên · mã, kho chưa khớp KTV ghi rõ), khu vực, mã kho, mã / tên LK, ĐVT, SL đang giữ, **Ca đang thiếu mã** (theo bộ lọc khu vực / Model / Đối tác, sắp giảm dần mặc định). Ô "Chỉ mã có ca đang thiếu"; bấm dòng mở Hồ sơ linh kiện. Không kéo API tồn kho 3T mới (cùng file Excel Kế toán — chủ hệ thống chốt 14/12/2026 dùng dữ liệu sẵn có). |
| Thẻ báo cáo | 6 thẻ trên đầu tab (số mã + số ca đang chờ), bấm = lọc bảng; sắp xếp "nhiều ca / ưu tiên theo tổng ngày chờ / ca chờ lâu nhất"; Xuất Excel. |
| Hồ sơ linh kiện (bấm 1 mã) | Nhận định nhanh + ca đang thiếu + tồn từng kho công ty + KTV đang giữ (ưu tiên cùng khu vực ca thiếu) + ticket thiếu hàng (kho xử lý tới đâu) + 200 đơn đặt hàng gần nhất (linh-kien-app, gọi lúc mở) + PO (app EO Mua hàng). Cột "PO cho ca này" (v1.648) ghép PO về ca qua mã ca, mã đơn `DDH-…` hoặc mã ticket `TLK-…` ghi trong "ID CRM" / "ID đặt hàng" của PO, ghi rõ đường ghép. |


## 9. Quản lý khảo sát: "Danh sách loại trừ" (chốt 2026-10-09)

- Người quản lý: TN CSKH, TBP CSKH (+ Admin). Tab chỉ hiện với các vai trò này; backend `requireRole` cùng danh sách.
- Mỗi dòng = 1 KTV + 1 nhóm lỗi (120 phút / Hẹn quá 24h / Lỡ kế hoạch / KH hẹn lại) + khoảng ngày [từ, đến], so với
  **ngày CSKH tiếp nhận ca**. KTV khớp theo mã `(ma)` đầu chuỗi `ky_thuat_vien` (ổn định qua các lần đổi tên).
- Hiệu lực: nghi ngờ thuộc loại trừ không còn tính "cần khảo sát" (`NEED_SURVEY_CONDITION`). Ca chỉ có nghi ngờ bị
  loại trừ → tự rời danh sách cần gọi; ca còn nghi ngờ khác → vẫn cần gọi, nghi ngờ bị loại trừ hiện mờ + gạch ngang +
  cảnh báo "không cần gọi" (danh sách + màn hình gọi); CSKH vẫn có thể kết luận nếu muốn, nhưng ca không bị giữ lại
  hàng đợi vì nghi ngờ đó.
- Tạo: thủ công (chọn KTV từ danh sách, chọn nhiều nhóm lỗi → mỗi nhóm 1 dòng) hoặc import Excel (cột KTV — mã hoặc
  chuỗi CRM, Nhóm lỗi — nhiều nhóm cách dấu phẩy / "Tất cả", Từ ngày, Đến ngày dd/mm/yyyy, Ghi chú; có file mẫu, xem
  trước dòng lỗi trước khi import). Sửa = xóa + tạo lại. Mỗi lần thêm/xóa tính lại `can_khao_sat` ngay cho ca bị ảnh hưởng.
- Chưa áp dụng cho các chỉ số báo cáo khảo sát (tỷ lệ nghi ngờ/vi phạm vẫn đếm theo cờ lỗi gốc).
- **Chỉ áp cho ca nguồn CRM KRF** (chốt 2026-11-07): ca CRM 3T (ID bắt đầu bằng "T") không bao giờ bị loại trừ, vẫn cần
  khảo sát bình thường dù KTV có trong danh sách — chỉ tính cho ca tiếp nhận **từ 07/11/2026**; ca 3T tiếp nhận trước đó
  giữ nguyên loại trừ cũ (không đẩy lại vào danh sách gọi). Tab "Theo dõi KTV loại trừ" vẫn đếm mọi nguồn như cũ.

## 10. Địa giới cũ / mới — tỉnh, huyện, xã (chốt 2026-10-10)

- **Dữ liệu:** ca QuickSight (cũ) chỉ có `tinh`/`quan_huyen` theo địa giới CŨ (tên lúc có lúc không tiền tố, vd "Hà Nội" /
  "Thành phố Hà Nội"). Ca Odoo (từ 1/10) luôn có `tinh_moi`/`xa_moi` (địa giới MỚI, có tiền tố) và có thêm `tinh`/`quan_huyen`
  (= `tinh_cu`/`huyen_cu`) khi ca đã đóng, chưa đóng thì để trống.
- **Nút chung "Địa giới: Cũ | Mới"** trên thanh đầu trang (lưu trên máy người dùng), áp dụng cho mọi báo cáo/bộ lọc tỉnh:
  - Cũ: nhóm/lọc theo tỉnh cũ → cấp 2 = Quận/Huyện. Ca chưa có tỉnh cũ → nhóm "(Chưa có tỉnh cũ)".
  - Mới: ca có `tinh_moi` dùng thẳng; ca chưa có (toàn bộ ca cũ) → quy đổi tỉnh cũ → tỉnh mới theo bảng **Cài đặt → Quy đổi
    tỉnh** (`tinh_quy_doi`, migration 0130, nạp sẵn 63 → 34 theo nghị quyết sáp nhập 2025, Admin/TBP DVBH sửa/thêm tên biến
    thể). Cấp 2 = Xã/Phường mới; ca cũ không có → "(Chưa có xã mới)" (không quy đổi huyện → xã vì cấp huyện đã bỏ).
- **Chuẩn hoá tên ở client** (`frontend/src/lib/diaGioi.ts`), server không phân tích: khoá so khớp = bỏ tiền tố (Tỉnh/Thành
  phố/TP/Quận/Huyện/Thị xã/Xã/Phường…) + bỏ dấu + chữ thường ("Hoà Bình" = "Hòa Bình", "Thừa Thiên Huế" → Huế); tên hiển thị
  chuẩn có tiền tố ("Thành phố Hà Nội"). Cấp 2: ưu tiên bản có tiền tố nếu dữ liệu chỉ có 1 kiểu.
- **Lọc:** client khai triển lựa chọn về các giá trị THÔ có trong DB (danh sách tổ hợp `GET /api/dia-gioi/to-hop`, cache theo
  domain `cases`) rồi gửi `dg_loc` (JSON, 1 bind + `json_each`) — `filterParams.ts diaGioiLoc`. Đã áp dụng: Khảo sát (lọc
  tỉnh → huyện/xã, phễu vi phạm, báo cáo theo khu vực), Tranh chấp (6 tab), Doanh thu (bảng theo tỉnh + lọc tỉnh bảng KTV).
- Kiểm tra trên tên thật production: 67 biến thể tên QuickSight → 63 tỉnh cũ, Odoo 63 tỉnh cũ + 34 tỉnh mới, không còn tên lọt
  bảng. Bảng quy đổi khớp 63/63 cặp (tỉnh cũ, tỉnh mới) Odoo ghi thật (2 ca lệch là lỗi nhập địa chỉ).
- **Đợt 2 (v1.444):** các bảng "nhóm theo Tỉnh" — server nhóm theo cặp thô `(tinh, tinh_moi)` (cấp 2: thêm `quan_huyen`,
  `xa_moi`) nối bằng ký tự `` (`filterParams.ts dimGroupExpr`), client gộp theo chế độ (`lib/diaGioi.ts gomTheoDiaGioi`) rồi
  cộng cột đếm / tính lại cột %: Tổng quát (pivot), Quản lý tồn (báo cáo tồn + Tuổi tồn TB), Ca thiếu LK ("Số mã linh kiện" để
  trống khi 1 nhóm gộp nhiều tên — COUNT DISTINCT không cộng được), Nạp gas, Khảo sát (theo Tỉnh, theo Quận/Huyện ↔ Xã/Phường
  mới). Bấm 1 dòng tỉnh để xem danh sách → lọc qua `dg_loc`. Cột Tỉnh / Quận-Huyện trong Danh sách chi tiết Quản lý tồn đổi
  theo chế độ; chi tiết ca cũ hiện thêm "tỉnh mới (quy đổi)". Dữ liệu cache/snapshot cũ chỉ có tỉnh cũ vẫn đọc được (client tự
  quy đổi).

- (v1.724, 2026-12-05) Mọi file Excel tải về: tô màu tiêu đề, viền ô, dòng xen kẽ, dòng tổng in đậm, độ rộng cột tự động, lọc trên tiêu đề;
  tiêu đề + giá trị lựa chọn theo ngôn ngữ đang chọn (VI/EN/ID). File mẫu để tải lên lại và Mẫu tính lương / báo cáo / Form tồn giữ tiếng Việt.
- Xuất Excel (2026-10-14): bảng báo cáo gộp theo tỉnh xuất đúng như màn hình; file danh sách ca có thêm 2 cột theo chế độ
  đang chọn (Cũ: "Tỉnh cũ" + "Quận/Huyện"; Mới: "Tỉnh mới" + "Xã/Phường mới", đã chuẩn hóa + quy đổi), cột địa chỉ thô giữ
  lại với tên "(gốc)" / "(Odoo)".
- (v1.773, 2026-12-11) File danh sách ca thêm 2 cột: "Ngày linh kiện PO về so với ngày dự kiến" (Quá hạn / Chưa về / Đúng hạn) và "Tốc độ đặt hàng (ngày)". Quy tắc gộp PO + ngày đặt hàng bên dưới: chủ hệ thống xác nhận 11/12/2026 ("Đúng, giữ nguyên").
  Ngày linh kiện PO về so với ngày dự kiến: PO của ca (bỏ PO huỷ) = PO ghi đúng mã ca (ID CRM) hoặc "ID đặt hàng" trùng ID đơn LK gần nhất của ca, cộng PO cùng mã LK
  thiếu gần nhất (kể cả mã gốc trước khi thay mã) TẠO từ ngày tiếp nhận ca trở đi. Mỗi PO: đã về (có "Ngày về") sau ngày dự kiến gần nhất = Quá hạn, còn lại Đúng hạn;
  chưa về mà đã qua ngày dự kiến = Quá hạn; chưa về, chưa tới / chưa có dự kiến = Chưa về. Nhiều PO: có PO Quá hạn → Quá hạn; còn PO Chưa về → Chưa về; còn lại
  Đúng hạn; ca không có PO để trống. (v1.811 tách thành 2 cột, thay cột "Tốc độ đặt hàng") Tốc độ đặt đơn LK (ngày) = ngày đặt đơn LK gần nhất của ca − Thời gian tiếp nhận; Tốc độ ra PO (ngày) = "Ngày tạo" PO SỚM NHẤT ghi đúng mã ca / ID đơn − ngày đặt đơn LK (không có đơn → tiếp nhận), PO có sẵn trước đó = 0; số ngày 1 số lẻ, trống = chưa có. Cũ: Tốc độ đặt hàng (ngày, 1 số lẻ) = ngày đặt hàng gần nhất (muộn nhất giữa đơn LK gần nhất "Ngày đặt hàng" và "Ngày tạo" các PO
  ghi đúng mã ca / ID đơn) − Thời gian tiếp nhận; chưa đặt để trống. Lấy theo lô: PO từ cache trình duyệt (cùng nguồn tab PO), đơn LK từ cột server đã trả kèm
  (bảng don_lk_gan_nhat — chỉ Quản lý tồn có; danh sách khác chỉ tính theo PO) — không thêm truy vấn D1.
- (v1.773, 2026-12-11) Chi tiết ca: tên Trạm triển khai và tên KTV triển khai có nút "⧉" copy nhanh tên (cạnh nút copy SĐT), toast "Đã copy: <tên>";
  bản v2 có nút copy ở ô "Kỹ thuật viên" trên đầu + dòng "Trạm:" khi KTV triển khai khác Trạm.
- (v1.790, 2026-12-12) Chi tiết ca mở từ 1 danh sách: nút ‹ › + "vị trí/tổng" trên thanh tiêu đề (cạnh v1|v2), phím ← / → — xem ca trước / sau theo
  thứ tự đang hiển thị của danh sách, giữ tab và chế độ xem; nút mờ ở đầu / cuối danh sách.

## 11. Phạm vi báo cáo: Tất cả / NSKX / Không NSKX (chốt 2026-10-13)

- Nút 3 lựa chọn trên thanh đầu trang, mọi vai trò đều chọn được, lưu trên máy người dùng.
- CHỈ ảnh hưởng việc xem: mọi báo cáo và danh sách (kể cả danh sách làm việc) lọc theo tập ca của phạm vi. Logic từng báo
  cáo giữ nguyên. Không đổi: nghiệp vụ (giải trình, khảo sát, duyệt…), badge số trên menu, ảnh Telegram, API đối tác.
- NSKX = đối tác `NSKX` (gồm cách ghi CRM cũ `[NSKX]`). Không NSKX = mọi ca còn lại (kể cả ca chưa có đối tác).
- Báo cáo cố định (số chốt 08:00, tỷ lệ giải trình 17:30, tuổi tồn, tồn theo KTV, Cảnh báo tồn) có số riêng từng phạm vi
  từ 13/10/2026; trước ngày này chỉ có số "Tất cả".
- Báo cáo lũy kế: nhóm NSKX = cột "KH VIPs" chứa "NSKX" (kể cả ghi nhầm "NSXK", vd "NSXK - hết 1 năm"); tháng hệ thống tự
  tính ghi "NSKX" cho ca NSKX. Tab Tốc độ theo miền: RTAT và tốc độ cuối tuần không phân chia theo NSKX (có ghi chú).
- Module "Báo cáo NSKX" riêng đã gỡ.

## 12. Đa quốc gia: VN, ID (INDO), sau này PLP… (kế hoạch duyệt 2026-10-29)

> **Bổ sung 2026-12-11 (v1.785)**: (1) Data PH: 100% ca còn tồn lúc chốt sáng đều cần giải trình (VD chốt 30 ca tồn → cần giải trình cả 30).
> **Bổ sung 2026-12-17 (v1.804)**: Ca VIP/S.VIP (nhóm KH chứa "VIP") phải giải trình HẰNG NGÀY từ khi mở ca: mỗi ngày chốt sáng, ca VIP/S.VIP còn tồn đều thuộc "Tổng cần giải trình" (thay luật cũ: chỉ bắt khi chưa GT ≥24h, rồi chu kỳ tái GT 3 ngày tới khi đủ cấp 2 ≥4 ngày).
> **Bổ sung 2026-12-17 (v1.805)**: Thẻ / bộ lọc "VIP/S.VIP chưa GT ≥24h" đổi thành "VIP/S.VIP cần GT hôm nay" (mọi ca VIP/S.VIP còn tồn lúc chốt sáng); tin Telegram 12:00 / 17:30 đổi theo; bỏ lượt bổ sung 13:30.
> (2) Thanh trên luôn hiện chip **cờ + tên nước đang xem** (màu riêng mỗi nước; điện thoại: cờ + mã), bấm mở Bộ lọc chung để đổi nước; nút chọn quốc gia có cờ,
> nút đang chọn tô màu nước + tên đầy đủ; người chỉ được 1 nước vẫn thấy chip.

Mục tiêu: mỗi người được phân quyền xem dữ liệu VN, ID hoặc toàn bộ; mọi báo cáo/danh sách/Excel/badge/số chốt/cache
tính theo đúng phần được xem; thêm nước mới không cần sửa code. Khác "Phạm vi NSKX" (§11, chỉ là nút xem): quốc gia là
**quyền**, server phải ép.

**Giai đoạn**
1. **GĐ1 – Nền dữ liệu (xong, v1.499, migration 0148)** — chưa đổi hành vi, mọi người vẫn thấy như cũ.
   - Bảng `quoc_gia` (VN, ID) + `quoc_gia_mau_id` (mẫu ID dạng GLOB → quốc gia + nguồn, có độ ưu tiên). Mẫu sẵn:
     `SC[0-9]*` = Odoo VN, `T[0-9]*` = CRM 3T, `[0-9]*` = CRM cũ (ID toàn số — dữ liệu thật có dạng này).
   - `case_dvbh.quoc_gia` (mặc định VN, không cần cập nhật lại dữ liệu cũ). Import (Excel + QuickSight/Odoo) gán nước cho
     ca **tạo mới** theo mẫu; ca đã có giữ nguyên nước. ID không khớp mẫu nào → VN (tạm, chờ chốt Q4).
   - `users.pham_vi_quoc_gia` (NULL = toàn bộ): chọn trong Quản lý User → Phân quyền → "Quốc gia được xem" (nút lưu riêng).
   - Cài đặt → "Quốc gia": thêm/tắt nước, thêm/xóa mẫu ID, thử 1 ID xem xếp vào đâu (Admin).
2. **GĐ2 + GĐ3 (xong, v1.502, migration 0149)** — đã ép quyền, chi tiết bên dưới. Kế hoạch gốc:
   **GĐ2 – Ép quyền phía server**: mở rộng proxy đổi tên bảng của §11 thêm chiều quốc gia (view `case_hieu_luc_<nước>`,
   bản sao bảng số chốt/cache theo nước tạo động khi kích hoạt nước, không cần migration); kiểm tra 1 ca theo nước
   (`FORBIDDEN_QUOC_GIA`); rà các truy vấn bảng con (vi phạm, khảo sát, giải trình…) chưa đi qua `case_hieu_luc`; badge theo nước.
3. **GĐ3 – Số chốt 08:00/17:30 theo nước, nút chọn nước trên TopBar** (chỉ hiện nước được phép; NSKX chỉ ở VN), chép lịch
   sử số chốt cũ sang bản VN.
4. **GĐ4 – R2 (ca đã đóng, lũy kế) + API đối tác theo nước** (cần chủ hệ thống duyệt).
5. **GĐ5 – Đón nguồn Odoo INDO thật.**

**Chủ hệ thống đã chốt (2026-10-29)**
- Q1: mẫu ID của INDO/PLP bổ sung sau (thêm ở Cài đặt → "Quốc gia" khi có).
- Q4: ca không khớp mẫu nào → xếp VN.
- Q8: nhân viên hiện tại mặc định VN (Admin giữ toàn bộ để quản trị); tài khoản mới đăng nhập cũng mặc định VN.
- Q2: người được xem nhiều nước chọn xem từng nước một (nút chọn nước trên thanh đầu trang).

**Chủ hệ thống chốt tiếp (2026-10-29)**
- Q3: INDO dùng chung danh mục; các lựa chọn trong Cài đặt có thêm cột bản dịch, hiển thị theo ngôn ngữ người dùng
  (lựa chọn đang có: AI dịch sẵn; thêm mới: Admin tự nhập). Hiện ở mọi nơi trên giao diện; Excel và ảnh Telegram vẫn tiếng Việt.
- Q5: tách dữ liệu ca đã đóng (R2) theo nước.
- Q6: ảnh Telegram gửi riêng từng nước.
- Q7: API đối tác trả toàn bộ (không giới hạn nước).

**Đã triển khai GĐ2 + GĐ3 (v1.502, 2026-10-29)**
- Nhân viên hiện có + tài khoản mới: chỉ xem VN. Admin: toàn bộ. Đổi ở Quản lý User → Phân quyền → "Quốc gia được xem".
- Người chỉ có 1 nước: không thấy nút chọn nước, mọi báo cáo/danh sách/Excel/badge/chi tiết ca chỉ gồm nước đó; mở ca của
  nước khác (gõ ID, tìm kiếm) → không tìm thấy; thao tác ghi lên ca nước khác → không tìm thấy.
- Người nhiều nước / toàn bộ: nút "Quốc gia" trên thanh đầu trang, xem từng nước một (toàn bộ có thêm "Tất cả").
  Nút NSKX chỉ hiện khi xem VN hoặc Tất cả.
- Số chốt 08:00 / 17:30 / Cảnh báo tồn / tuổi tồn / tồn theo KTV có bản riêng từng nước; lịch sử trước 29/10/2026 đã
  chép sang bản VN. Ảnh Telegram vẫn là số "Tất cả".
- Thêm nước mới: Cài đặt → "Quốc gia" → thêm mã + bật → hệ thống tự tạo bảng riêng, thêm mẫu ID cho nguồn của nước đó.
- Chưa tách theo nước (chờ Q3/Q5/Q7): Đặt mua linh kiện / Trả hàng / Phiếu xuất kho, API đối tác, file R2 tải về (đang lọc
  ở trình duyệt).

**Đã triển khai GĐ4 (v1.505, migration 0150, 2026-10-29)**
- Q5: file R2 ca đã đóng vẫn là 1 file/ngày (không thêm lần ghi R2), nhưng máy chủ chỉ trả dòng của nước người dùng
  đang xem → trình duyệt không bao giờ nhận dữ liệu nước khác. Bộ nhớ đệm trình duyệt tách theo nước.
- (v1.722, 2026-12-05) Cảnh báo tồn Cấp 1 thêm thẻ "NSKX tồn ≥1 ngày" (điều kiện NSKX của QL NSKX), kèm 2 dòng số chốt 12h00 / 17h30 (GT · KT · Còn);
  Telegram 12:00 gửi thêm tin NSKX (giữ tin VIP/S.VIP), 17:30 gửi như cũ + tin NSKX + tin VIP/S.VIP. Admin xem trước tin: GET /api/settings/nskx-ton-preview.
- Q6: ảnh 08:00 (Cảnh báo tồn) và 17:30 (tỷ lệ giải trình) gửi theo từng nước vào nhóm Telegram của nước đó (Cài đặt →
  Quốc gia → cột "Nhóm Telegram"). VN giữ nhóm cũ; ID chưa có nhóm → chưa gửi. "Tất cả" không gửi nữa (hiện chỉ có dữ liệu
  VN nên ảnh VN giống hệt trước).
- Q3: 11 danh mục (lý do chậm, lý do chậm đặt mua LK, loại lỗi + nhóm lỗi vi phạm, phân loại / kết quả / lý do tồn tranh chấp,
  loại yêu cầu bỏ qua lặp / đổi trả, lưu ý lỗi linh kiện, loại đề xuất + nhóm) có cột "Bản dịch (EN / ID)"; 121 giá trị
  hiện có đã dịch sẵn. Áp dụng ở ô chọn, danh sách, chi tiết ca, tiến trình tranh chấp, đặt mua LK.
- Q7: API đối tác giữ nguyên (toàn bộ).

**Bổ sung 2026-11-11 (v1.563)**
- **Quốc gia gửi kèm từ API**: pipeline auto qs gửi trường `quoc_gia` (theo nguồn tải: QuickSight/ocrm = VN,
  g.karofi = PH; bật `SEND_QUOC_GIA` bên pipeline). Có trường → dùng luôn (để trống = VN), cả khi tạo ca mới lẫn khi
  ca đã có mà nước khác giá trị đang lưu (sửa ca bị mẫu ID gán nhầm; tính như ghi đè). Mã chưa có trong danh mục
  Quốc gia → báo lỗi trong kết quả import, tạm gán theo mẫu ID. Không có trường (import Excel tay) → giữ cách cũ (mẫu
  ID, chỉ khi tạo mới). Không nằm trong `crm_hash`. Chi phí D1 gần như không đổi (cách cũ cũng chỉ đọc vài dòng mẫu
  ID/lần import); lợi ích là gán đúng nước.
- **Bỏ lựa chọn "Tất cả quốc gia"** trên TopBar: người được xem toàn bộ cũng chỉ xem từng nước (mặc định VN, nút chọn
  các nước đang bật). Server (`chonQuocGia`) không còn trả "mọi nước" cho request GET của người dùng. Số chốt cron
  của phạm vi gộp vẫn chạy (Cảnh báo tồn / log chuyển cấp dùng phạm vi gốc).

## 13. Menu "QL NSKX" — báo cáo riêng ca đối tác NSKX (chốt 2026-11-11)

- Phạm vi: mọi ca `doi_tac` = NSKX / [NSKX] **hoặc tên KH / mô tả có chữ "NSKX"** (v1.701 tên KH, v1.704 mô tả; không phân biệt hoa thường), chỉ VN, chia theo **tháng tiếp nhận CSKH**; tôn trọng khu vực phụ trách của người xem.
  Không phụ thuộc nút "Phạm vi báo cáo". Quyền mặc định: Admin, Viewer, QC, Giám sát, TBP DVBH (tài khoản đã tuỳ chỉnh module phải tick thêm).
- Tab **Danh sách**: lọc/sắp xếp kiểu Excel trên tiêu đề cột + thanh "Bộ lọc" (trạng thái ca, đánh giá lõi, đơn lõi lọc, đề xuất lõi,
  tỉnh, KTV, model, loại yêu cầu, SLA, 24h, ngày tiếp nhận/hoàn thành), xuất Excel.
  (v1.756, 2026-12-08) Thêm cột gửi bảo hành giống Quản lý tồn (cùng dữ liệu app Gửi bảo hành): hiện sẵn "Số LK thực tế đã gửi BH" +
  "Trạng thái đổi trả BH"; tuỳ chọn Hạn bảo hành, Số LK Odoo báo gửi BH, Diễn giải đổi trả BH, Tốc độ tồn đổi trả; lọc / sắp xếp server, có trong Excel.
- Tab **Đánh giá lõi lọc**: hệ thống đề xuất lõi từ linh kiện sửa chữa trên ca (báo cáo linh kiện xử lý Odoo, tên/nhóm có chữ "lõi").
  Giám sát (khu vực mình) / TBP DVBH / Admin xác nhận **Có thay / Không thay**; nếu thay thì chọn lõi + SL, chỉ được chọn mã có trong
  danh mục linh kiện (đồng bộ từ linh-kien-app). Lưu ở bảng `nskx_loi_loc` (người + giờ xác nhận), sửa lại được.
- Nút **Đồng bộ đơn lõi lọc** (thủ công): **chỉ ca NSKX tiếp nhận từ 01/11/2026** (chốt chủ hệ thống 2026-11-11); gửi ds ca NSKX (trừ ca đã xác nhận không thay) sang linh-kien-app, nhận lại ca nào đã có đơn loại
  đề xuất "HỖ TRỢ NGOÀI BẢO HÀNH TG12…" còn hiệu lực (bỏ đơn huỷ / từ chối; khớp theo mã ca và cả ID Lada). Trạng thái đơn:
  **Đã đặt lõi** (có đơn) > **Không cần** (GS xác nhận không thay) > **Không áp dụng** (ca tiếp nhận trước 01/11/2026) > **Chưa đặt lõi** (còn lại). Báo cáo có thêm cột "Không áp dụng". Gồm cả ca đã lên đơn để phát hiện đơn bị huỷ sau.
- Bổ sung 2026-11-11 (lần 2): chi tiết ca NSKX có tab **"NSKX"** (mở mặc định khi bấm ca từ menu QL NSKX): luồng ngang Tiếp nhận →
  Hoàn thành → Đánh giá lõi → Đặt lõi; chọn **Có thay / Không thay / Không áp dụng** (+ lõi đã thay); "▾ Xem chi tiết" = lịch sử xác
  nhận, đơn đặt lõi từ API linh-kien-app (cùng dữ liệu tab Mua hàng), linh kiện sửa chữa. Tab Đánh giá lõi lọc mặc định lọc ca
  **đã hoàn thành** + chưa đánh giá; ca đã hoàn thành mà linh kiện sửa chữa không có lõi tự tính **"Không thay lõi (tự động)"**.
- v1.568: tab NSKX đứng sau "Tiến trình chung"; ô chọn lõi thu gọn, chỉ mở khi bấm nhập; cạnh mỗi lõi hiện "Đã đặt: <trạng thái>" /
  "Chưa có đơn đặt mã này" theo đơn linh-kien-app của chính ca đó, kèm gợi ý lõi đã đặt mà chưa chọn (tính trên trình duyệt, không ghi D1).
- v1.571: **Đặt lõi** sang linh-kien-app ngay trong hệ (lẻ ở tab NSKX, hàng loạt ở menu): đơn loại "HỖ TRỢ NGOÀI BẢO HÀNH TG12-NSKX",
  người đặt = người bấm, người nhận = KTV triển khai (không có thì Trạm), chỉ lõi đã xác nhận (dây / cút đặt ngoài), lõi đã có đơn không đặt lại.
- v1.572: đặt hàng loạt theo bộ lọc danh sách đang xem; GS có ca ngoài khu vực phụ trách được hỏi có đặt cả khu vực khác không (Không =
  chỉ khu vực mình); bảng lõi dự kiến đặt nhóm theo KTV (mã, số ca, tổng SL, dự kiến tự duyệt / thiếu hàng / bị chặn).
- **SVIP** (v1.705, chủ hệ thống 03/12/2026): KH mua trong 2 tháng (tháng lịch) tính đến ngày tiếp nhận ca, cộng thêm nhóm KH có "SVIP" (hoặc "S.VIP", v1.803) từ CRM/Odoo; không
  có ngày mua → không SVIP. Tab Danh sách: cột SVIP + Ngày mua, lọc kiểu Excel + nút lọc nhanh. Tab Báo cáo: ô chọn Tất cả KH / SVIP / Không SVIP, cột "Ca SVIP".
- (v1.723, 2026-12-05) Tab Báo cáo thêm cột: 1. Dưới 4h · 2. Từ 4–6h · 3. Từ 6–8h · 4. Từ 8–12h · 5. Từ 12–24h · 6. Trên 24h · Trong 6h · Tỷ lệ trong 6h
  (mẫu sheet Excel "10.Tỷ lệ SVIP"); theo công tắc SLA cũ / mới; có trong file Xuất Excel.
- (v1.755, 2026-12-08) Thêm 2 cột cuối: Đóng ≥96h · Tỷ lệ đóng ≥96h (cùng mẫu số + công tắc SLA như Tỷ lệ trong 6h); có trong Xuất Excel.
- Tab **Báo cáo**: theo khu vực / KTV (`ky_thuat_vien`): tổng ca, đã hoàn thành, tỷ lệ 24h, tỷ lệ SLA (cùng công thức Tổng quát — trên ca
  tính KPI), đã đặt lõi, không thay lõi, chưa đặt lõi, chưa đánh giá lõi; bấm số → mở Danh sách đã lọc đúng nhóm.



### Bổ sung 16/11/2026 — Tổng quát và báo cáo giải trình tháng

**Khảo sát và phương án chốt**

- Tổng quát dùng `/dashboard/man-tong-quat` và truy vấn pivot theo bộ lọc, có cache phiên bản dữ liệu. Chiều KTV là **tên KTV hiển thị** (v1.736: ca có KTV cấp 2 khác trạm → "<KTV cấp 2> [mã trạm]", xem mục "Tên KTV hiển thị" dưới); không được đổi ngầm trở lại trạm. Phân nhóm PH cần lấy thêm trạm bên cạnh KTV trước khi cộng trên trình duyệt.
- `so_gio_xu_ly` đã lưu giờ, không phải ngày. Bucket CRM ≤24h độc lập và đôi lúc có dữ liệu trước cột giờ. Vì vậy giữ tỷ lệ ≤24h cũ và thêm SLA giờ riêng; không ước lượng mốc 8h từ bucket 24h. SLA dùng ca tính KPI đã hoàn thành, có `0 <= so_gio_xu_ly < 8760`; tử số là số ca có giờ <= mốc, mẫu số chung là số ca có giờ hợp lệ. Không có mẫu số hiển thị “—”. Tổng/nhóm cộng tử số và mẫu số rồi tính lại tỷ lệ.
- Báo cáo giải trình cũ xem 14 ngày nhưng chọn tháng chỉ ảnh hưởng tải file. Chốt đổi bảng sang tháng đang chọn để tiêu đề lũy kế, bảng và Excel cùng một nguồn. Nguồn là log chốt ngày, không tính lại từ dữ liệu sống.

**Tự phản biện và cách xử lý**

1. Tuần đầu/cuối năm có ngày thuộc năm khác: dùng tuần ISO (thứ Hai–Chủ nhật), tuần 1 chứa ngày 04/01; năm có 52/53 tuần. Tuần thay phạm vi tháng theo ngày hoàn thành, không giao cắt với tháng khiến mất ngày. Chuyển tháng khác sẽ bỏ chọn tuần; lựa chọn “Theo tháng” khôi phục bộ lọc tháng. Backend kiểm tra khoảng ngày hợp lệ tối đa 7 ngày và tách cache theo khoảng ngày.
2. Một KTV làm nhiều trạm: khi thu gọn PH, API trả KTV × trạm; frontend gán theo trạm rồi cộng. Bảng top 10 vẫn dùng KTV triển khai như trước. Không bình quân các tỷ lệ nhóm.
3. Trạm bị gán hai nhóm: giao diện chuyển trạm khỏi nhóm cũ khi gán nhóm mới. KRF là nhóm phần dư, không sửa trực tiếp; xóa nhóm trả trạm về KRF. Tên nhóm không trống/trùng/KRF. Brills có sẵn nhưng chưa gán trạm, không tự suy đoán thành viên.
4. Một ngày chỉ loại trừ vài khu vực: bỏ các khu vực đó khỏi tổng ngày và lũy kế; ô khu vực ghi “Loại trừ”; chỉ khi toàn bộ khu vực bị loại trừ thì tổng ngày cũng ghi “Loại trừ”. Chủ nhật tự loại trừ. Excel áp dụng cùng quy tắc cho cả hai cột đã/cần.
5. Một ca giải trình nhiều lần hoặc có thêm giải trình tháng sau: báo cáo lý do lấy đúng một dòng cuối **trong tháng**, theo `ngay_giai_trinh DESC, id DESC`, không lấy lý do mới nhất toàn thời gian. Báo cáo gồm ca đang tồn/đã đóng có giải trình trong tháng, bỏ hủy/lưu trữ; ngày loại trừ của báo cáo tỷ lệ không áp dụng ở báo cáo phân loại lý do.
6. Báo cáo tháng cũ không phải ảnh chụp bất biến của cơ cấu: khu vực/trạm lấy từ ca hiện tại, nhóm PH từ cấu hình cục bộ hiện tại; không có lịch sử thay đổi cơ cấu để phục hồi. Chỉnh lịch sử giải trình hoặc hủy/lưu trữ ca cũng có thể làm số thay đổi. Không tuyên bố đây là snapshot phân nhóm lịch sử.

**Sáu yêu cầu đã triển khai trong mã nguồn**

1. Tổng quát: chọn năm và tuần ISO, có ngày đầu/cuối tuần; áp dụng KPI, pivot và bảng top 10. Banner vấn đề trong ngày vẫn phản ánh ngày hiện tại.
2. Pivot: thêm SLA ≤8h, ≤24h, ≤48h, ≤72h và ≤168h (= 7×24h, v1.767; tiêu đề "SLA ≤168h" từ v1.768) cạnh tỷ lệ ≤24h cũ, trên từng dòng/tổng cộng và Excel, theo công tắc SLA cũ / mới, có lọc / sắp xếp như cột khác; thêm mẫu số giờ hợp lệ vào Excel.
3. Settings khi xem PH: “Nhóm trạm PH (cục bộ)”, tạo/xóa nhóm và chọn nhiều trạm; lưu localStorage `reports:PH:station-groups:v1`. Pivot KTV có “Thu gọn theo nhóm PH”. Không thêm cột/bảng/migration D1; tên và thành viên nhóm không gửi server.
4. Pivot: thêm chiều “Nhóm yêu cầu” (`nhom_yeu_cau`) vào lựa chọn “Nhóm theo”.
5. Quản lý tồn: xem bảng theo tháng được chọn, tiêu đề `Lũy kế YYYY-MM: xx/yy (zz%)` từ tổng ca-ngày đã/cần giải trình sau loại trừ. Áp dụng bộ lọc khu vực chung cùng quyền xem; file tháng ghi “Loại trừ” đúng ô, tổng chỉ cộng số không loại trừ. Có trạng thái tải/lỗi và khóa tải file khi chưa xong.
6. Quản lý tồn: tab “Lý do giải trình theo tháng”, nhóm theo khu vực/trạm hoặc nhóm PH; lọc nhóm PH, số ca, tỷ trọng tổng, tổng cộng, Excel. Endpoint `/cases/giai-trinh-ly-do-thang?thang=YYYY-MM&khu_vuc=...` dùng cache theo tháng/phạm vi và versions cases/giai_trinh. Bảo toàn proxy quốc gia/NSKX và quyền khu vực.

**Kiểm chứng**

`node scripts/check-report-enhancements.cjs`: thực thi SQL thật trên SQLite in-memory với dữ liệu thử; kiểm tra tuần giao năm/53 tuần, đúng biên SLA/giờ thiếu/giờ sai, nhóm KTV nhiều trạm, quyền nước/khu vực, lý do cuối trong tháng và tie-break, Excel loại trừ một phần/toàn bộ/Chủ nhật. EXPLAIN xác nhận khoảng hoàn thành dùng `idx_case_hoan_thanh_not_null`, lý do dùng `idx_giai_trinh_ngay`, tra lần cuối dùng `idx_giai_trinh_case_ngay`. Không đo rows_read production và không truy cập dữ liệu production cho kiểm thử này. Có bổ sung bản dịch EN/ID cho giao diện mới.

## 14. Tab "Tiến trình chung" — giao diện thu gọn (chốt 2026-11-18, v1.623)

- Đầu tab: **luồng xử lý ca dạng ngang** (dùng lại `LuongNgang` của tab Bảo hành): Tiếp nhận → GT tồn → Đặt LK → Giao LK → Bảo hành →
  Đổi trả → Khảo sát → Vi phạm → Tranh chấp → Đóng ca; chỉ hiện nhánh có phát sinh; bước đang chờ tô nổi. Ca chưa đóng và không nhánh
  nào đang chờ → "Đóng ca" là bước đang chờ.
- Danh sách chia theo **ngày** (tiêu đề ngày + thứ, khoảng cách tới ngày trước), trong dòng chỉ giờ:phút; người làm chỉ hiện tên
  (rê chuột xem đầy đủ).
- **Gộp theo đối tượng**: các mốc LIỀN NHAU cùng đối tượng = 1 thẻ — đơn linh kiện (đặt + thiếu LK + phiếu xuất kho của đơn), đơn bảo
  hành (Odoo / app), luồng đổi trả, tiến trình tranh chấp, ca lặp, GT tồn cùng lý do, mở/đóng ca; khảo sát + vi phạm ghi nhận cùng
  người lệch ≤ 5 phút = "Cuộc gọi khảo sát". Thẻ ≤ 2 mốc hiện đủ từng dòng; thẻ lớn hơn hiện luồng ngang mini (nếu có) + bước mới
  nhất + "▸ Xem N log".
- **Log phụ** = log chỉ ghi dữ liệu của phiếu xuất kho (sự kiện `pxk_*` ngoài danh sách bước quy trình: lưu mã đơn hàng, lưu mã MISA,
  tải ảnh biên bản, thêm đơn vào phiếu…): ẩn mặc định, thông tin rút thành chip trên thẻ (mỗi loại giữ giá trị mới nhất), vẫn xem
  được khi mở "Xem N log" hoặc tick "Hiện log phụ".
- Chip lọc theo nguồn: Ca · GT tồn · Vi phạm/Khảo sát · Mua hàng/Xuất kho · Bảo hành · Đổi trả · Tranh chấp · Khác; lựa chọn lọc và
  "Hiện log phụ" nhớ theo trình duyệt. Bấm thẻ = mở tab chi tiết nguồn (như cũ).

## 15. Quản lý tồn › "Lý do giải trình cuối cùng theo tháng" — biểu đồ (chốt 2026-11-18, v1.625)

- Trên bảng có 2 biểu đồ, dùng cùng tháng / bộ lọc khu vực / nhóm PH với bảng (mỗi ca tính 1 lần theo giải trình cuối cùng trong tháng).
- (2026-11-26, v1.664) Lý do "Case đã được kết thúc" do hệ thống tự sinh không tính là lý do giải trình: bỏ qua, lấy giải trình cuối cùng do người
  ghi trong tháng; ca chỉ có dòng tự sinh thì không vào báo cáo.
- Biểu đồ 1 "Tỷ lệ lý do tồn trong tháng": % mỗi lý do trên tổng số ca, thanh ngang giảm dần; quá 13 lý do thì gộp phần đuôi thành "Khác".
- Biểu đồ 2 "Lý do theo khu vực": top 12 lý do, mỗi lý do chồng theo khu vực (MB1, MB2…), xem theo Số ca hoặc % trong lý do; chọn 1 lý do
  → cột số ca theo từng khu vực (giảm dần), rê chuột xem % trong lý do. PH xem "Theo nhóm PH" thì chia theo nhóm PH.

## 16. Quản lý tồn › Danh sách chi tiết — cột gửi bảo hành (chốt 2026-11-18, v1.626)

- 6 cột tuỳ chọn (bật qua "⚙ Tùy chỉnh cột"), có trong Excel, mỗi cột lọc + sắp xếp kiểu Excel (lọc phía server):
  1. Hạn bảo hành: Còn / Hết / Chưa đủ dữ liệu / Không tính (trước 11/2026) — cùng quy tắc tab Hạn BH của "Sửa DT · HĐ · BH", sửa tay thắng.
  2. Số LK Odoo báo gửi BH: tổng số lượng các đơn bảo hành Odoo KTV tạo cho ca (bỏ đơn huỷ / từ chối / lưu trữ).
  3. Số LK thực tế đã gửi BH: theo app Gửi bảo hành ở mọi trạng thái, trừ đơn bị huỷ / từ chối (thùng huỷ, đơn vị huỷ bảo hành).
  4. Trạng thái đổi trả BH = trạng thái THẤP NHẤT của các LK; cột "Diễn giải đổi trả BH" liệt kê số LK theo từng trạng thái.
  5. Tốc độ tồn đổi trả (ngày) = 0h hôm nay − lần KTV bấm gửi xe cuối (đơn chưa gửi xe không tính mốc); khi mọi LK đã kết thúc (KTV đã nhận /
     kết thúc không gửi / chuyển kho) = thời gian xử lý lâu nhất trong các đơn (gửi xe → kết thúc), hiện kèm ✓.
- Phi chức năng (chủ hệ thống): tận dụng API sẵn có, không kéo riêng cho từng báo cáo; xử lý được trên máy người dùng thì không xử lý trên
  server → app Gửi bảo hành đẩy tóm tắt theo ca cùng request 15 phút đã có, DVBH lưu 1 bảng dùng chung (`gui_bh_ca`); nhãn, diễn giải, số
  ngày, hạn BH tính trên trình duyệt; server chỉ tính khi lọc / sắp xếp.

## 17. SLA mới (không loại trừ) — nút chuyển SLA cũ / mới + báo cáo so sánh (chốt 2026-11-20, v1.635)

- **SLA cũ (có loại trừ)**: giữ nguyên như hiện tại (QuickSight + Odoo), là toàn bộ dữ liệu `dung_han` đang có.
- **SLA mới (không loại trừ)**: giờ xử lý = đóng ca − mở ca (Odoo "Thời điểm tiếp nhận", QuickSight "Thời gian NV CSKH tiếp nhận"), tính
  liền cả lễ / Chủ nhật; ca chưa đóng tính tới 00:00 ngày chạy pipeline và không vào báo cáo. So với mốc "SLA (giờ)" Odoo (18/30/42/90h theo
  địa chỉ mới, không đổi): giờ < mốc = Đúng hạn, còn lại Quá hạn. Ca không có mốc → dùng luôn kết quả SLA cũ.
- Pipeline auto qs tính và gửi (`so_gio_xu_ly_klt`, `dung_han_klt`); dvbh không tự tính.
- Mẫu số: ca có thời gian đóng ca và Tính vào KPI = 1 (giống SLA cũ). Một công thức chung toàn hệ thống, không chỉnh riêng khu vực.
- Báo cáo SLA mới chỉ từ tháng 11/2026 (kỳ trước công tắc khoá ở "SLA cũ").
- Giao diện: công tắc "SLA cũ (có loại trừ) / SLA mới (không loại trừ)" ở Tổng quát (thẻ Tỷ lệ SLA, ≤24h, Top 10 KTV, bảng pivot + Excel) và
  QL NSKX › Báo cáo; lựa chọn nhớ trên máy. Bảng "So sánh SLA cũ / SLA mới" ở Tổng quát: cùng nhóm + bộ lọc với pivot, cột số ca tính, SLA cũ,
  SLA mới, chênh lệch (điểm %), ca có mốc Odoo, cũ ĐH → mới QH, cũ QH → mới ĐH, ≤24h cũ / mới, giờ TB cũ / mới; sắp xếp, lọc nhóm, Excel.
- Chưa làm: Báo cáo lũy kế (chỉ SLA cũ).

## 18. Mẫu tải "Form tồn" + thứ tự khu vực cố định (chốt 2026-11-20, v1.637)

- Bảng chọn cột khi tải Quản lý tồn › Danh sách chi tiết có thêm mẫu cố định **"Form tồn"** (52 cột theo file mẫu, tiêu đề tiếng Việt). Các cột hệ
  thống không có trong mẫu được nối tiếp sau cột 52 theo thứ tự và tích chọn trong bảng chọn cột; không tích cột nào thì nối tất cả.
- Mẫu cá nhân đã lưu: cột mới tự nối cuối (bật sẵn). "Mẫu tính lương": tải đúng cột của mẫu (không nối).
- "Mẫu tính báo cáo" (chốt 2026-11-21, v1.651): mẫu cố định thứ 3 cho MỌI danh sách ca, đúng 67 cột / thứ tự / tiêu đề hàng 1 của file
  "Mẫu tính báo cáo.xlsx" (không nối cột). Cột app không lưu để trống; cột Odoo dạng danh sách (linh kiện lỗi) gộp thành 1 ô.
- Mở rộng (chốt 2026-12-03, v1.699 — "bổ sung nút tải form tồn ở tất cả các ui tải excel"): nút **"Form tồn"** hiện ở bảng chọn cột của MỌI file
  danh sách ca (Ca thiếu LK, Danh sách tổng, Ca lặp, QL NSKX…), cạnh "Mẫu tính lương" / "Mẫu tính báo cáo". Cột Quản lý tồn mà file đó không có để trống.
  File không phải danh sách ca (báo cáo tổng hợp, linh kiện…) không có mẫu cố định.
- Mọi bảng báo cáo / ô chọn theo khu vực xếp cố định: MB1, MB2, MB3, MN1, MN2, MN3, B2B MB, B2B MN, KDDV, SCVP MB, SCVP MN, rồi các nhóm khác A-Z.

## 18b. Tỷ lệ giải trình theo ngày — khoảng ngày + cột Tổng (chốt 2026-11-25, v1.654)

- Cạnh ô chọn tháng có "Từ … đến …" ngày: có đủ 2 ngày hợp lệ thì bảng, lũy kế và file tải theo khoảng đó (tối đa 93 ngày), nút × xoá về tháng.
- Cột "Tổng" khoá cứng ngay sau cột Khu vực: đã giải trình / cần giải trình cộng cả kỳ đang xem → tỷ lệ, bỏ ngày loại trừ.
- Dòng tài khoản CTV/TEST ghi nhầm vào cột khu vực bị ẩn khỏi bảng số chốt theo ngày (không cộng vào Tổng cộng), khớp ảnh Telegram 17:30.
- (v1.655) Ô tỷ lệ < 100% tô màu cảnh báo 3 mức khác nhau: 95–<100% vàng nhạt, 80–<95% cam, <80% đỏ; có chú thích màu trên bảng.
- (v1.721, 2026-12-05) Bấm 1 ô ngày (khu vực / Tổng cộng) → "Chi tiết giải trình": luồng ngang (Chốt DS 08:00 → GT trong ngày → Chốt 17:30 → GT muộn → Chưa GT),
  bảng từng ca (Mã ca · Khu vực · Đánh giá Đã giải trình / Giải trình muộn / Chưa giải trình · Giờ GT (+trễ) · Người GT · Lý do · Nội dung · Lần GT · KTV · Khách hàng
  · Tiến độ), lọc / sắp xếp trên tiêu đề cột, bấm dòng mở chi tiết ca, Xuất Excel. Admin sửa số bằng nút "✎ Sửa số" trong popup. Ngày trước 28/11/2026 không còn
  danh sách ID → báo không còn dữ liệu.
- (v1.661) Popup sửa số có nút "Loại trừ ngày này" (bắt buộc lý do, hỏi xác nhận): loại trừ khu vực đó ngày đó ngay trên bảng; bỏ loại trừ ở Cài đặt.
- (v1.660) Ô đã sửa tay tô xanh dương nhạt + hiện lý do dưới số; Chủ nhật xám đậm, khác các ngày loại trừ khác (xám nhạt kẻ sọc).
- (v1.659) Admin bấm vào ô (khu vực × ngày) để sửa số đã giải trình (vd 27/28 → 28/28 khi GS xin đánh giá muộn): nhập số 0..cần + lý do bắt buộc;
  chỉ sửa phạm vi đang xem; có nhật ký sửa, ô đã sửa có dấu ✎. Không sửa ô "Loại trừ", dòng Tổng cộng, ô chưa có số chốt.
- (v1.658) Màu dịu hơn (nền nhạt, chữ đậm cùng tông); ngày đủ 100% tô xanh nhạt; cột "Tổng" và dòng "Tổng cộng" có viền tím riêng.
- (v1.657) Ô "Loại trừ" đổi sang xám kẻ sọc chéo cho khác hẳn màu cảnh báo ngày thiếu.
- (v1.667, 2026-11-27) Ngày lễ PH tự động vào "Ngày loại trừ giải trình" (Tất cả khu vực của PH), cập nhật mỗi ngày 03:00 cho năm nay + năm sau; Admin xoá ngày nào thì giữ xoá; nút "↻ Cập nhật ngày lễ PH" (Admin, đang xem PH). VN vẫn khai tay.
- (v1.656) Cài đặt › "Ngày loại trừ giải trình": thêm cột "Ngày tạo", mặc định sắp xếp theo ngày tạo mới nhất trước; sắp xếp được theo Ngày / Ngày tạo.

## 19. Báo cáo đúng hạn theo ngành — tuần / tháng (chốt 2026-11-20, v1.638)

- Màn Tổng quát (v1.644, chủ hệ thống 2026-11-20 "làm gọn, filter/tab chỉ 2-3 dòng, báo cáo/biểu đồ chiếm diện tích chính"): bỏ tiêu đề trang
  (hàng tab đã ghi), Báo cáo nhanh thành 1 dải "Hôm nay" (không theo bộ lọc), mọi bộ lọc + kỳ trên 1 dòng (dính khi cuộn từ tablet trở lên),
  bỏ ô "Đang xem" (kỳ ghi trong ô chọn), thẻ KPI cỡ gọn. Màn 1366×768 thấy biểu đồ đầu tiên không cần cuộn.
  v1.645: Hãng và Model là ô chọn nhiều (có tìm, chọn tất cả / bỏ chọn); Hãng ở Báo cáo doanh thu cũng chọn nhiều. Nhiều giá trị = HOẶC.
- Vị trí (v1.642): tab "Báo cáo theo ngành" trong menu Tổng quát (tab thứ 2 sau "Tổng quát", tab đang mở nhớ trên máy); v1.640 từng là menu riêng.
  Ô chọn Theo tuần (◀ ▶, Tuần này) / Theo tháng (13 tháng gần nhất) + nút SLA cũ/mới ngay trên báo cáo; kỳ + bộ lọc lưu trên máy (mặc định tuần hiện tại). Bộ lọc Khu vực + Ngành (cột Ngành) + Hãng, chọn nhiều
  (v1.639 thêm Khu vực; Giám sát xem tồn bình quân theo khu vực phụ trách).
- Chỉ số mỗi ngành + Tổng cộng (ca đóng trong kỳ theo ngày hoàn thành, tính KPI): Số ca đóng; Tỷ lệ 24h đối tác KRF (Đối tác Karofi,
  Korihome, Livotec, NSKX, Purastar, Simple Home); Tỷ lệ 24h Hãng khác (đối tác còn lại); Tỷ lệ SLA; RTAT = giờ xử lý trung bình;
  Tồn bình quân / ngày = tổng số ca tồn lúc 08:00 các ngày trong kỳ / số ngày có số chốt (tuần = 7 ngày).
- 24h / SLA / RTAT theo nút SLA cũ / SLA mới. Menu: "Báo cáo vi phạm" nằm ở nhóm Tổng quan (v1.639).
- Số chốt tồn theo Ngành × Hãng ghi mỗi sáng từ 21/11/2026; tháng 11 ghi bù từ thời gian tiếp nhận / đóng ca.
- **Vị trí (v1.789):** mục riêng "Báo cáo theo ngành" ở menu Tổng quan › Báo cáo (sau BC KPIs tháng, trước Báo cáo hài lòng); Tổng quát không còn thanh tab.

## 19c. Tổng quan › Báo cáo hài lòng (chốt 2026-12-11, v1.787)

- **Vị trí (v1.788):** menu Tổng quan › nhóm Báo cáo, mục cuối "Báo cáo hài lòng" (dưới BC KPIs tháng) — không còn là tab của Tổng quát.
- **Vai trò:** người có menu Tổng quan; số liệu theo nước đang xem + khu vực được xem.
- **Nguồn:** khảo sát hài lòng Odoo của ca đóng trong kỳ (theo ngày đóng ca). Tỷ lệ hài lòng = (Hài lòng + Rất hài lòng) / ca có 1 trong 5 mức đánh giá.
- **Màn hình:** kỳ tuần / tháng; lọc chọn nhiều Khu vực / Nhãn / Trạm; thẻ số (tỷ lệ, đã khảo sát, hài lòng, không hài lòng, không khảo sát được); xu hướng theo ngày
  + 6 tháng; bảng theo vùng (có dòng tổng, Excel); bảng theo KTV / theo trạm; lý do không hài lòng (biểu đồ + bảng); danh sách ca không hài lòng bấm mở chi tiết ca.

## 19b. Menu "BC KPIs tháng" (trước v1.696 tên "Báo cáo tháng") — tải Excel (chốt 2026-12-02, v1.691)

- Vai trò: Admin, TBP DVBH, Giám sát (chỉ khu vực phụ trách), Viewer; người khác Admin cấp ở Quản lý User.
- Màn hình: chọn tháng (mặc định tháng trước) + 2 thẻ, mỗi thẻ 1 nút "Tải Excel". File tính tại lúc tải, theo quốc gia + phạm vi báo cáo đang chọn.
- File 1 "Báo cáo tỷ lệ KTV hẹn lịch 120'" (v1.692): 2 sheet đầu chỉ 6 khu vực DVBH MB1..MN3 — Theo khu vực (Khu vực + chỉ số + dòng tổng),
  Theo KTV (Khu vực, ID KTV, tên + chỉ số + dòng tổng; KTV tính theo khu vực của ca); rồi sheet Số liệu (ID KTV, tên, khu vực, tỉnh, ca tiếp nhận, % KTV chủ động 120', tỷ lệ % đã gọi hẹn 120',
  SL nghi ngờ, SL đã gọi, SL KH xác nhận đã hẹn, số ca bị tính lỗi, đang loại trừ; dòng tổng cuối sheet) · Chi tiết ca bị tính lỗi (ID, KH, tỉnh, khu vực,
  trạm xử lý, KTV tiếp nhận, ngày tiếp nhận, ngày hẹn, ngày tạo log hẹn đầu tiên, lỗi, kết luận cấp 1, trạng thái chốt, người / ngày ghi nhận, người / ngày
  chốt) · Hướng dẫn. Số khớp Quản lý khảo sát › Báo cáo.
- File 2 "Chỉ số KPI tháng": KPI theo khu vực (thứ tự như mẫu Bộ KPI TBP / TNGS, cột Độ khớp: Khớp / Gần đúng / Chưa có nguồn) · Tử số – mẫu số ·
  Giải thích cách tính (công thức mẫu, cách app tính, kỳ, nơi lấy, khác biệt).
- File 3 "BC chất lượng kênh trả góp" (v1.714 thêm 2 cột sau "Lưu ý thông tin lỗi linh kiện": LK sửa — mọi LK lỗi KTV khai trên Odoo "Mã - Tên"; Linh kiện gửi BH —
  mọi đơn bảo hành Odoo "Mã - Tên ×SL (trạng thái)"; Hình thức bảo hành đã có sẵn) (v1.698, mẫu "261130 - BC chất lượng kênh TG.xlsx"): DATA 43 cột (thông tin ca + lõi đã thay / tình trạng đặt lõi +
  cột tính: Nguồn, phân loại thời gian, tháng, phân loại KH, tuần, tại nhà / tại kho, ĐH/LN, lỗi sản xuất / lắp đặt / khách quan, tổng lỗi, nguồn chịu phí) ·
  Tổng hợp · Hướng dẫn. Chốt: ca NSKX + Minh Thành hoàn thành trong tháng; gộp nguồn gốc lỗi Odoo theo nghĩa; mốc 1 năm = ngày CSKH tiếp nhận.
- Quyết định đã chốt: ca bị tính lỗi = vi phạm đã xác nhận; KH B2B = ngoài nhóm đối tác KRF (kỳ trước 12/2026); SLA / 24h / RTAT có cả bản cũ và mới.
- **Luật nhóm ca chung toàn app (chốt 05/12/2026, áp dụng từ kỳ 12/2026, dữ liệu kỳ cũ giữ nguyên):**
  - B2B = ca quốc gia VN có mã ca chứa chữ "T" hoặc Đối tác chứa "B2B". Xét trước ĐMX.
  - ĐMX (đổi tên từ "KHO ĐMX") = điều kiện cũ (Nhóm KH / Nhóm yêu cầu ĐMX) gộp thêm Tên KH / Mô tả lỗi / Loại yêu cầu chứa "đmx".
  - KRF = ca VN còn lại.
  - Báo cáo tháng (Chỉ số KPI): SLA, 24h, RTAT, % KTV chủ động 120', % đã gọi hẹn 120' tách B2B / KRF / ĐMX theo khu vực.
    Báo cáo theo ngành: 24h tách KRF / B2B / ĐMX. Quản lý khảo sát › Báo cáo: nhóm theo "Nhóm ca", "Khu vực × Nhóm ca".
    Lũy kế: Phân loại B2B / ĐMX / SỰ CỐ. Quản lý tồn: "B2B ≥1 ngày" dùng luật B2B mới.
- Số liệu (v1.694, chủ hệ thống: "2 báo cáo này là số cố định, chỉ cần tính 1 lần 1 ngày, tính lại nếu bấm tính lại"): mỗi ngày tính 1 lần, giữ
  cố định cả ngày; mỗi thẻ có nút "↻ Tính lại"; file ghi thời điểm tính.
- v1.697 (nguyên văn "Các tháng cũ không tính lại tự động, chỉ tính lại tháng cũ nếu có người bấm"): tháng đã qua giữ số đã tính, không tự tính lại
  khi sang ngày mới; chỉ "↻ Tính lại" mới tính lại. Tháng hiện tại vẫn 1 lần / ngày.
- v1.695 (nguyên văn "thêm thời gian tạo báo cáo gần nhất để người dùng hạn chế bấm lại"): mỗi thẻ luôn hiện "Báo cáo gần nhất: giờ ngày · người
  tạo" (xanh lá = của hôm nay, tải sẽ dùng lại; xám = ngày trước / chưa có). Bấm Tính lại khi đã có số hôm nay → hộp xác nhận "Vẫn tính lại" / "Huỷ".
- Định dạng file (v1.693): tiêu đề bảng xanh chữ trắng, viền mọi ô, dòng tổng nền xanh nhạt; tỷ lệ 120' tô theo mục tiêu 90% (≥ 90% xanh lá,
  54% – < 90% cam, < 54% đỏ); số ca lỗi > 0 chữ đỏ; cột Độ khớp: Khớp xanh lá, Gần đúng cam, Chưa có nguồn xám.

## 20. Ca VIP/S.VIP tồn ≥24h — tin Telegram 12:00 + bổ sung 13:30 (chốt 2026-11-27, v1.669)

- Yêu cầu: (1) gửi Telegram kết quả giải trình riêng ca SVIP tồn ≥1 ngày khoảng 12h trưa hằng ngày lên nhóm; (2) bộ đếm phụ: ca mở hôm trước
  trước 12h trưa, lúc chốt tồn chưa tính là tồn ≥24h, đến 13:30 vẫn chưa hoàn thành → đẩy vào danh sách cần giải trình tồn qua 24h SVIP.
- Nhóm khách: giữ quy ước đã chốt của chỉ tiêu "VIP/SVIP ≥24h" — `nhom_kh` chứa "VIP" (gồm cả SVIP, GT Vip 1/2).
- 12:00: tin nhắn chữ (không phải ảnh) vào nhóm Telegram của nước (Cài đặt → Quốc gia); nước chưa có nhóm / chưa có số chốt sáng → không gửi.
- 13:30: ca bổ sung cộng vào "VIP/SVIP ≥24h" và "Tổng cần giải trình" của ngày (thẻ Quản lý tồn, danh sách chi tiết, badge, log + ảnh 17:30).
  Không thêm Cron Trigger mới (gắn vào trigger chốt sẵn có, giờ UTC 6).

## 20b. Giải trình thiếu linh kiện — bắt buộc mã đơn DDH- (chốt 2026-11-28, v1.677)

- **Ai**: Giám sát / TBP DVBH / Admin khi thêm giải trình có lý do thuộc nhóm thiếu linh kiện.
- **Ở đâu**: Chi tiết ca › "+ Thêm giải trình" › ô "Mã đơn đặt hàng (DDH-) của linh kiện thiếu" (thay ô gõ tự do "Mã xuất hàng liên quan").
- **Quy tắc**: bắt buộc chọn 1 đơn trong danh sách đơn đặt linh kiện của ca (kéo API app Đặt linh kiện, bỏ đơn trả hàng); đơn đúng mã LK thiếu
  xếp lên đầu. Đơn đã nhận hàng → không chọn được, hiện rõ "KTV đã nhận hàng" / "Hệ thống tự xác nhận đã nhận" / "Kho đã kết thúc / trừ kho"
  + người + giờ. Ca chưa có đơn nào → không lưu được (phải đặt đơn trước). Server kiểm lại khi lưu. App linh kiện lỗi → cho nhập tay đúng dạng DDH-xxxxxx.
- **v1.680 (30/11/2026)** — nguyên văn: "phát sinh thêm trường hợp thiếu linh kiện do đơn bảo hành gửi trả ktv chưa có linh kiện để tra" · chốt: "Có cả 2 nguồn,
  + cho phép nhập thủ công nếu không có trong ds" · ca chưa có đơn ở cả 2 app: "Cho nhập tay mã DH-/DDH-". → danh sách gộp DDH- (Đặt LK) + DH- (gửi bảo hành)
  của ca, luôn có ô nhập tay; server kiểm mã tồn tại trên app tương ứng + chưa nhận hàng (thay cho luật "phải thuộc ca" của v1.677).
- **v1.681 (30/11/2026)** — nguyên văn: "danh sách DDH- và DH- đề xuất hiện thêm cả các đơn cùng mã linh kiện của chính ktv đang xử lý (ví dụ bơm 24h-s mã xxxxxx)
  thì load cả các mã DH- của ktv đó đang chưa xong)." → gợi ý thêm đơn chưa xong cùng mã LK của KTV xử lý ca (cả DDH- và DH-), nhãn "cùng KTV · ca X".
- **v1.700 (03/12/2026)** — nguyên văn: "khi giải trình tồn, danh sách mã ID khi giải trình: DDH- va DH- bỏ không hiện mã hủy, chưa bị từ chối." →
  danh sách chọn mã đơn không hiện đơn đã huỷ / bị từ chối (DDH-: Đã huỷ, Kế toán huỷ, TN từ chối, Từ chối; DH-: thùng huỷ, Từ chối / huỷ bảo hành).
  Nhập tay vẫn theo luật cũ.

## 21. Chi tiết ca v2 — "8 bước quy trình" (chốt 2026-11-27, v1.673)

- Yêu cầu (nguyên văn): "UI chi tiết tôi gửi là giao diện UI chi tiết sẽ xây dựng thay cho UI chi tiết case hiện tại. các nội dung đề được hiện thị
  đầy đủ. chỉ là thay đổi về giao diện và cách hiện thị" · "giao diện V2 sẽ là ưu tiên. lưu cache theo lựa chọn người dùng. đảm bảo đủ thông tin
  cần hiện thị. thông tin nào bên v2 có v1 chưa có thì bổ sung thêm vào bản v1 ở bước tiến trình chung. Bước 7, 8 lấy thông tin trả xác từ app đổi trả bảo hành."
- Giao diện mẫu: `chi-tiet-ca-8-buoc_v5_apple.html` (phong cách Apple, skill `giao-dien-apple`).
- Mặc định v2; người dùng chọn v1 / v2 trên thanh tiêu đề popup, lưu theo máy. Mọi vai trò thấy như nhau (quyền thao tác giữ như v1).
- Bố cục v2: thẻ tóm tắt (bước đang xử lý + thời gian chờ, tổng thời gian, khách hàng / sản phẩm · serial / KTV / khu vực, nút "+ Thêm giải trình",
  "+ Tạo vi phạm thủ công") → dải 8 ô → lưới thẻ 8 bước ("▾ Xem đầy đủ" mở toàn bộ nội dung của bước, ghi "cũ: tab …") → "Thông tin ngoài 8 bước"
  (Tiến trình chung, Vi phạm, Khảo sát, Ca lặp, Nạp gas, Tranh chấp, Đổi trả, NSKX; mục trống gom "+N mục trống"). Bố cục theo bề rộng popup:
  ≥ 960px 8 ô thẳng hàng + 3 cột thẻ; hẹp hơn cuộn ngang + 2 / 1 cột.
- Ánh xạ nội dung v1 → bước: Thông tin case + Xin hủy → 1 · Lịch hẹn → 2 · Mua hàng (đơn LK) + Lỗi LK → 3 · Thiếu hàng + PO → 4 · Phiếu xuất kho → 5 ·
  GT tồn + Biên bản họp + QC thực tế → 6 · Bảo hành (App Bảo hành đổi trả) → 7, 8 · Gửi BH (Odoo) → 8.
- v1.674 (nguyên văn): "1. 2 phiên bản chỉ là giao diện khác nhau, thông tin vẫn giống nhau 2. Bước 7 và 8 là tiến độ trả xác linh kiện từ app đổi trả bảo hành.
  (trường hợp có gửi bh mới có trả xác - chưa có thì hiện chưa có linh kiện bảo hành gửi nên chưa có xác - nếu có link kiện gửi về đổi trả thì mới chuyển sang
  dạng trạng thái chờ xử lý xác." → v1 / v2 dùng chung bộ tính + câu tóm tắt; bước 7 = xử lý xác (chờ xử lý xác → có kết quả), bước 8 = thùng trả xác
  đối tác (chờ kế toán → kế toán duyệt), xem TONG_HOP_LOGIC.
- v1.676 (nguyên văn): "\"Trả xác\" tích hợp chính là đơn gửi đổi trả (bước 7) - bước 8 là xác nhận trả xác thành công (hoặc tiến độ trả xác)" →
  bước 7 = đơn gửi đổi trả tới Admin BH nhận; bước 8 = tiến độ trả xác tới kế toán duyệt thùng (xem TONG_HOP_LOGIC).
- v1.686 (nguyên văn, 2026-12-02): "2 logic này đang bị nhầm rồi: 1. Trả xác: là quá trình gửi sửa đổi mới bảo hành 2. XN xác: là quá trình xác linh kiện trả
  đối tác hoặc tiêu hủy/không trả..." → thay chốt v1.676: bước 7 = toàn bộ quá trình gửi sửa / đổi mới bảo hành (tới KTV nhận lại / kết thúc); bước 8 = xử lý
  xác (trả đối tác / tiêu huỷ / không trả), xem TONG_HOP_LOGIC.
- v1.678 (nguyên văn): "1. bản v2 đang bị hiện lặp 2 lần luồng quy trình này, bên trên có, bên dưới lại hiện lại 2. Hoàn thiện lại giao diện UI chi tiết
  cho bản mobile" → v2: tab "Tiến trình chung" (Thông tin ngoài 8 bước) KHÔNG hiện lại luồng 8 bước (v1 vẫn giữ ở đầu tab). Điện thoại / popup hẹp
  (≤ 700px): tiêu đề + nút đóng 1 dòng; thông tin ca dạng danh sách iOS (nhãn trái – giá trị phải); dải 8 ô nhỏ cuộn ngang, tự cuộn tới bước đang
  xử lý; thẻ bước chưa tới thu gọn; nút "+ Thêm giải trình" / "+ Tạo vi phạm thủ công" ghim thanh kính mờ dưới đáy; mọi popup (Modal dùng chung) mở dạng
  bottom-sheet trên điện thoại (< 640px).
- v1.679 (nguyên văn): "1. giao diện V2: thêm nút mặc định là rút gọn. tất cả các log thu gọn lại chỉ hiện ngày và tiêu đề. 2. Tận dụng diện tích màn hình rộng
  để thể hiện thông tin, bên phải đang thừa khá nhiều. tăng kích thước phông chữ, làm rõ chữ hơn." → tab Tiến trình chung có nút **Rút gọn | Đầy đủ**
  (v2 mặc định Rút gọn, v1 mặc định Đầy đủ, nhớ theo máy): Rút gọn = mỗi mốc 1 dòng (ngày · giờ · loại · tiêu đề · người), bấm dòng mở riêng mốc đó.
  v2 chữ to + đậm hơn; popup ≥ 960px: ngày thành cột trái (dính khi cuộn), thẻ có luồng mini (đơn LK, bảo hành…) chia 2 cột nội dung trái – luồng phải.
- SLA từng bước (v1.679, nguyên văn): "\"quá SLA từng bước\" (tính theo giờ làm việc 8h các việc liên quan đến ktv thì không loại trừ nửa thứ 7 và chủ nhật = 12h).
  Các mức đề xuất trong mẫu: hẹn 2h (ktv hẹn sau 2h nhận ca)· đặt LK 8h (sau khi ktv đặt BO xác nhận trong giờ làm việc) · mua hàng 8h (từ thời điểm báo thiếu) ·
  giao LK (8h sau khi tiếp nhận đơn từ KTV - hoặc hàng về nếu thiếu) · đóng ca sau 3 ngày làm việc · trả xác 7 ngày · xác nhận xác 30 ngày." Chốt thêm qua hỏi đáp:
  giờ hành chính 8:00–12:00 + 13:30–17:30 (T7 sáng), giờ KTV 7:00–19:00 mọi ngày, ngày loại trừ giải trình trừ cho cả hai; mua hàng kết thúc khi Mua hàng phản hồi;
  đóng ca / trả xác / xác nhận xác tính từ bước liền trước. Chi tiết mốc: TONG_HOP_LOGIC.
- Giai đoạn sau (chưa làm, chờ Giám đốc chốt): mã lỗi theo bước, Quản lý tồn theo bước.

## 22. Khung giao diện Apple 3 cột — giai đoạn 1 (chốt 2026-12-04, v1.706)

- Nguồn: chủ hệ thống "tôi cần chuyển toàn bộ giao diện web dvbh sang giao diện skill apple đang có"; chốt 4 điểm: cột icon **xanh Apple sáng**,
  **thêm router**, **có cờ Giao diện mới / cũ**, gam màu cá nhân **chỉ áp cho bản cũ**; Giám đốc duyệt demo `docs/demo/dvbh-apple/dvbh-khung-apple.html`.
- Yêu cầu: chuyển xong phải còn **100% chức năng** đang có — bảng kiểm `docs/chuyen-doi-giao-dien/BANG_KIEM_CHUC_NANG.md` + máy kiểm
  `node frontend/scripts/kiem-ke-chuc-nang.mjs --so-sanh` (phải "Đủ 100%"). Chức năng bỏ / đổi phải được duyệt riêng (mục 6 bảng kiểm).
- Giai đoạn 1 (v1.706): chỉ thay vỏ (3 cột, thanh trên, tấm trượt, điện thoại) + router + cờ mới / cũ; nội dung module giữ nguyên.
- Giai đoạn 2 (v1.707): bảng phân trang chung kiểu Apple (lọc / sắp xếp / phân trang vẫn phía server, giữ cấu hình cột đã lưu), công cụ bảng chính lên dải
  dưới thanh trên, điện thoại dạng thẻ + nút xem dạng bảng (không mất cột nào). Bảng tự viết riêng trong từng màn (`<table>` thô) chuyển ở GĐ3 cùng màn đó.
- Giai đoạn 3 (từ v1.708, từng màn 1 lần lên bản thật): tab chính lên thanh trên, bộ lọc + Excel lên dải 2, thao tác (đồng bộ, tạm tính, duyệt…) xuống thanh việc đáy.
  Đã chuyển: Quản lý tồn (v1.708), Chi tiết ca (v1.709 — giữ dạng popup, thao tác gom xuống thanh việc đáy popup). Quản lý khảo sát (v1.710). Tranh chấp, KN (v1.711). Ca thiếu linh kiện, Danh mục linh kiện (v1.712). Nạp gas, Ca lặp, QL NSKX, Danh sách tổng, Sửa DT · HĐ · BH (v1.713). Tổng quát, BC lũy kế, BC vi phạm (v1.715; BC doanh thu, BC KPIs tháng giữ bố cục thẻ). Import data, Quản lý User (v1.716; Settings, Cài đặt cá nhân giữ bố cục). GĐ3 xong cho mọi màn đang bật; còn Đặt mua LK / Trả hàng (đang ẩn).
- Sau đánh giá theo skill (05/12/2026): Đợt A da chung (v1.718). Đợt B (v1.719): bộ lọc theo danh sách còn chọn 1 → chọn nhiều có checkbox (Danh sách tổng: Hãng;
  Ca thiếu LK: Model, Đối tác; BC vi phạm: KTV, Nhóm KH, Trạng thái; Theo dõi loại trừ: Loại lỗi; Lý do giải trình PH: Nhóm PH) — nhiều giá trị = HOẶC, lọc phía server
  với bảng phân trang server; giữ chọn 1 cho kỳ, cách xem / nhóm theo / sắp xếp, có / không, ngưỡng tuổi tồn, "Nhóm" của Quản lý tồn, Tỉnh → Huyện lồng nhau.
  Settings khung mới: nút "+ Thêm …" xuống thanh việc đáy. Đợt C (v1.720): 24 bảng danh sách / báo cáo tự viết → bảng dùng chung (lọc / sắp xếp trên
  tiêu đề cột, thẻ trên điện thoại, dòng Tổng cộng tính lại theo phần đang lọc); giữ tự viết: ma trận theo ngày, tiêu đề 2 tầng, bảng nhập liệu cấu hình,
  bảng xem trước trong popup, bảng phụ trong hồ sơ / chi tiết ca.
  Đánh giá lần 2 (05/12/2026) ra 20 điểm, kế hoạch 5 đợt D–H. Đợt D (v1.726): nút / huy hiệu viên thuốc, icon nét thay emoji trên nút, ô chọn iOS cho mọi chọn
  chế độ 2–4 lựa chọn, màu biểu đồ hệ thống iOS + "Chưa có dữ liệu", thẻ số bỏ vạch màu trái. Còn: E (công cụ lên trên / tác động xuống thanh việc từng màn),
  F (6 bộ lọc chọn 1 còn sót ở Tranh chấp, Khảo sát). Đợt E (v1.727): bộ lọc của màn lên dải 2 (chính) + "≡ Lọc thêm" (phụ), bảng chính
  của tab báo cáo lên dải trên, nút tác động của tab con xuống thanh việc, Settings chuyển mục cấu hình sang cột 2. Còn, G (gom 18 thẻ số Quản lý tồn — chờ duyệt demo), H (bảng ma trận theo ngày / tiêu đề 2 tầng).
- Giai đoạn 4 (chưa làm): kiểm tay đủ bảng kiểm rồi mới gỡ giao diện cũ + cờ Mới / Cũ + gam màu cá nhân.
- Giai đoạn sau: bảng dùng chung kiểu kit (vẫn phân trang / lọc phía server), rồi chuyển từng module (Quản lý tồn → Chi tiết ca → Khảo sát → Tranh chấp …),
  cuối cùng gỡ bản cũ + cờ khi bảng kiểm đạt 100%.

## 23. Ảnh xem trước Odoo trong chi tiết ca (chốt 2026-12-05, v1.717)

- Yêu cầu (nguyên văn): "khi người dùng mở UI lên, sẽ load thử ảnh share (trong 2 tháng), nếu quá 2 tháng sẽ show ảnh ts/media (bt sẽ ẩn- nhưng vẫn cho hiện nếu ấn vào)".
- Mục "Hình ảnh báo cáo công việc": ô ảnh Odoo có link công khai → hiện ảnh thật; bấm mở ảnh gốc ở tab mới (không cần đăng nhập OCRM).
- Link hết hạn / không có link → hình minh hoạ theo loại như trước, bấm mở link OCRM `/ts/media/` (cần đăng nhập OCRM). Không tự tính "quá 2 tháng": trình duyệt
  thử tải, lỗi thì quay về.
- Video không tải trước (nặng); bấm mở link công khai nếu ảnh cùng ca còn hạn.
- Dòng chú thích đổi theo trạng thái: "bấm để xem ảnh gốc ở tab mới" / "bấm để mở ở tab mới (cần đăng nhập OCRM)".

## 24. Huy hiệu Thông báo tự xoá khi đã xem (chốt 2026-12-05, v1.725)

- Yêu cầu (nguyên văn): "sao thông báo lúc nào cũng +999. thông báo này tự clear đi".
- Nguyên nhân: huy hiệu = tổng tồn đọng (cần giải trình + chờ QC chốt) trong phạm vi xem — Admin ~1.400 → luôn "999+", không giảm khi đã xem.
- Chốt: huy hiệu chỉ hiện **số tăng thêm** kể từ lần mở bảng Thông báo gần nhất ("+N", tối đa "+999+"); mở bảng = đã xem → mất số. Tổng giảm thì mốc hạ
  theo. Lưu theo tài khoản trên từng máy. Áp cho nút Thông báo + nút lưới điện thoại (giao diện mới) và chấm đỏ chuông (giao diện cũ). Nội dung bảng không đổi.

## 25. Điểm thẻ vi phạm — quy đổi + mốc tháng (chốt 2026-12-05, v1.728)

- Yêu cầu (nguyên văn): "sao 2 điểm thẻ này lại khác nhau? => trong settings 0.5 điểm là điểm thẻ hồng. 2 lần 0.5 = 1 thẻ hồng".
- Nguyên nhân: tab Điểm thẻ neo **ngày QC chốt**, tab Đa chiều neo **ngày ghi nhận** → cùng tháng 11 cộng 2 tập vi phạm khác nhau (tuyenlh.mb: 14 vi phạm ghi nhận
  T10 chốt T11 = 7 điểm vs 42 vi phạm ghi nhận T11 chốt T12 = 21 điểm). Quy đổi cũ 4 điểm = 1 thẻ hồng (chốt 2026-09-20).
- Chốt: "1 điểm = 1 hồng, 4 hồng = 1 vàng, 4 vàng = 1 đỏ" · "Cả 2 theo ngày ghi nhận" (thay luật 2026-09-20).

## Khiếu nại 48h từ App Khiếu nại (chốt 05/12/2026)

- Nguyên văn: "App khiếu nại tự động bắn API nếu ghi nhận 1 khiếu nại liên quan đến 1 ID CRM => bên dvbh báo cáo khiếu nại thêm nút bấm kiểm tra thủ công
  với app khiếu nại. Khi mở UI chi tiết ca bị khiếu nại thì sẽ đồng bộ để xin kết quả hiện tại và thời gian tồn." · "khiếu nại có ID CRM liên kết thành công
  đóng thì phản hồi kết quả về app dvbh. để app dvbh luôn có kết quả khiếu nại mới nhất => sau này chúng ta sẽ bắn api sang cho giám đốc".
- Màn: BC KPIs tháng › tab "Khiếu nại" (quyền module bao-cao-thang): thẻ tỷ lệ xong ≤ 48h (tử / mẫu) + số đang xử lý; bảng khu vực × nhóm ca; danh sách
  khiếu nại trong tháng; Xuất Excel; thanh việc "↻ Kiểm tra với App Khiếu nại". Chi tiết ca: khối Khiếu nại (chỉ khi có), tự lấy kết quả mới khi mở.
- Cách tính 48h giữ đúng số App Khiếu nại đang hiện (giờ lịch, không trừ Chủ nhật / lễ).
- Khoá: tạo bằng `dat-khoa` (kho `etx87-khoa` trước, Cloudflare sau); không ghi giá trị khoá vào tài liệu / git / chat.
- Để sau: bắn kết quả khiếu nại sang hệ của Giám đốc.

## API số liệu báo cáo cho hệ thống Giám đốc (chốt 05/12/2026)

- Nguyên văn: "tôi cần 1 API để bên hệ thống của giám đốc gọi và kéo tất cả các thông tin báo cáo này"; chủ hệ thống chọn: thêm số từng ngày; tồn CEO /
  tồn ≥ 7 ngày = số chốt 08:00 gần nhất; "chỉ cần theo khu vực và chốt vào 0 giờ sáng hàng ngày"; "không cần chi tiết chỉ cần số liệu".
- Chỉ số: tỷ lệ 24h, SLA (cũ / mới), RTAT, % KTV chủ động 120', % đã gọi hẹn 120', khiếu nại xong 48h — tử số / mẫu số / tỷ lệ, theo khu vực × nhóm ca,
  lũy kế tháng + từng ngày; tồn, tồn ≥ 7 ngày, 5 chỉ tiêu tồn cấp CEO; hài lòng để trống chờ Odoo. Khoá tạo bằng `dat-khoa`.

## Cổng trả số App Mục tiêu (chốt 06/12/2026 — thay mục "API số liệu báo cáo cho hệ thống Giám đốc")

- Theo mẫu "LƯỢT 3" của trợ lý Giám đốc: `GET /api/partner/muc-tieu/bao-hanh` (DVBH) + `GET /api/partner/muc-tieu/phan-anh` (App Tiếp nhận), cùng khoá
  "App Mục tiêu", chỉ số đếm, chốt 0h. Nhãn B2B / KRF: B2B = mã ca chứa "T" hoặc đối tác chứa "B2B", còn lại KRF. Giao việc 30' = tạo → CSKH bấm Tiếp nhận.
  SVIP được khảo sát: chưa có dữ liệu → trả null.
- Bổ sung 11/12/2026 (trang `yeu-cau-bo-sung-cong-bao-hanh`): cổng bao-hanh thêm `ton` (tồn ≥ 7 ngày, tồn cấp CEO, đang mở — vùng × KRF/B2B,
  v1.781), cùng `hai_long` (KRF) và `plp` (PLP = ca Philippines) làm ở v1.776–1.780.
- **Đồng nhất web ↔ API** (chủ hệ thống 11/12/2026: "tôi muốn nó phải đồng nhất hiện thị trên app và api kéo ra phải giống nhau"; chốt 3 điểm):
  (1) mốc tồn = chốt 08:00 như web; (2) "tồn cấp CEO" = gộp đủ 5 chỉ tiêu Cảnh báo tồn Cấp 2 (= "CEO cần giải trình"); (3) web thêm tách KRF / B2B →
  Quản lý tồn › Báo cáo có thẻ "Tồn theo nhãn KRF / B2B (chốt 08:00)", API và thẻ đọc chung bảng `mt_ton_ngay`.
  PLP 24h điều chỉnh = Tổng quát, phạm vi PH, chế độ SLA "Cũ" (cùng phạm vi: bỏ lưu trữ + khu vực ẩn như "Retail") — v1.782.

### Tên KTV hiển thị khi trạm có KTV cấp 2 (v1.736, chốt 06/12/2026)
- Yêu cầu (nguyên văn): "các trạm có ktv cấp 2 => trên hệ thống đổi tên trạm thành ktv + trạm ví dụ: Trạm: "(bhptdv.mn) Trạm Hồ Chí Minh - BH PTDV Miền Nam"
  có ktv triển khai "(hieutx.vthcm) VT Trạm DV Hồ Chí Minh-Trương Xuân Hiếu" => "(hieutx.vthcm) VT Trạm DV Hồ Chí Minh-Trương Xuân Hiếu [bhptdv.mn]"".
- Chốt phạm vi "1. b / 2. b": áp cho MỌI ca có KTV triển khai khác trạm / tài khoản nhận ca (không chỉ trạm); áp cả chỗ hiển thị tên KTV của ca lẫn
  các báo cáo đang gom theo trạm (1 dòng trạm tách thành nhiều dòng KTV, tổng không đổi). Chỉ đổi lúc hiển thị / gom số, không sửa dữ liệu import CRM.
- Quy tắc tên: xem TONG_HOP_LOGIC mục 3 "Tên KTV hiển thị của ca".
- Khối `svip_nskx` (Trợ lý Mây theo lệnh Giám đốc 16/12/2026, chỉ số NSKX-MK2027-23, chỉ tiêu 80%): ca NSKX (định nghĩa QL NSKX, chỉ VN), tính KPI, đã hoàn
  thành, gom theo ngày hoàn thành. SVIP đạt khi giờ xử lý < 6 giờ, VIP < 24 giờ; giờ xử lý = giờ đồng hồ liên tục CSKH tiếp nhận → hoàn thành (tính cả ngoài giờ).
  Mỗi dòng: ngày, khu vực, tỉnh, KTV, loại, khung tiếp nhận trước / từ 16h, số ca, số đạt, 6 mốc giờ, tổng giờ.

## Popup chúc mừng Giám sát giải trình xong (chốt 2026-12-07, v1.743)

- **Ai**: vai trò Giám sát (theo khu vực phụ trách). **Khi nào**: ngay sau khi gửi giải trình ca cuối cùng làm "Tổng cần giải trình" về 0 (số chốt 08:00 trong
  ngày > 0); tối đa 1 lần / người / ngày. **Ở đâu**: popup phủ 100% màn hình (v1.745), trên mọi màn.
- **Nội dung**: chạy nguyên file hiệu ứng chủ hệ thống cung cấp (HTML có video); tự chạy, tự tắt khi xong; Esc / nút "Đóng" tắt sớm.
- **Lưu trữ**: file trên R2; trình duyệt tải 1 lần vào máy (IndexedDB), lần sau chạy từ máy, chỉ tải lại khi trên server có bản mới hơn (so etag).

## 26. Danh sách tổng — lọc theo Tuần / Từ ngày – Đến ngày (chốt 2026-12-07, v1.747)

- **Ai**: mọi vai trò có màn Danh sách tổng (Viewer, QC, Giám sát, TBP DVBH, Admin…), phạm vi khu vực như cũ.
- **Ở đâu**: Vận hành › Danh sách tổng › tab "Theo tháng", thanh trên: ô chọn kỳ "Tháng | Tuần | Từ – Đến".
- **Quy tắc**: cả 3 kỳ lọc theo ngày hoàn thành ca. Tuần = tuần ISO (thứ 2 → CN), chọn trong năm nay + năm trước, không chọn tuần chưa tới.
  Từ – Đến tính cả 2 đầu, tối đa 2 tháng lịch (v1.756; trước 31 ngày) — Đến ≤ Từ + 2 tháng − 1 ngày (01/10 → 30/11, 15/10 → 14/12); ô Đến ngày không
  cho chọn quá mốc đó, dài hơn (bộ lọc đã lưu) tự cắt và báo; không chọn ngày tương lai, Từ > Đến tự đổi chỗ.
- **Kết quả**: bảng, số dòng và Xuất Excel theo đúng kỳ + Khu vực / Hãng / ID đang lọc. Kỳ và ngày đã chọn lưu trên máy; máy đã lưu bộ lọc tháng cũ vẫn mở ở Tháng.
- **Phi chức năng**: không đọc thêm D1 (dùng file ngày đã đóng trên R2 + cache máy như chế độ Tháng).
- **Giao diện (v1.748)**: dải lọc chính = kỳ xem + ô kỳ + tìm ID/Serial; Khu vực + Hãng nằm trong "≡ Lọc thêm (số đang bật)"; màn ≥1500px giữ 1 hàng cùng tiêu đề bảng / số dòng / Excel / Cột.

## Chi tiết ca — đang dừng ở bước nào, chờ vai trò nào (chốt 2026-12-08, v1.752)

- Yêu cầu (nguyên văn): "trong giao diện UI chi tiết case. tôi cần người xem vào 1 cái là biết đơn đó bị dừng ở bước nào + dừng ở vai trò nào? ví dụ thiếu lk
  (chờ kho xác nhận) hoặc (chờ mua hàng)".
- Bước đang dừng ghi "Chờ <vai trò> <việc>" ở câu tóm tắt đầu popup, ô bước, thẻ bước và thanh việc đáy (bảng ánh xạ trạng thái → vai trò: xem TONG_HOP_LOGIC).
- Kèm (cùng đợt): "ưu tiên hiện nút tìm kiếm case ra" → ô tìm ca luôn hiện trên thanh trên (máy tính); "bộ lọc này cho chung lên chức năng bộ lọc chung theo
  từng màn hình" → chip lọc riêng của màn vào tấm "≡ BỘ LỌC" (mục "Bộ lọc của màn này"), nút có số bộ lọc đang bật.

## Đối tác chuẩn của ca — Admin sửa tay (chốt 2026-12-08, v1.754)

- **Luật** (chung toàn hệ thống): Admin sửa tay → NSKX (điều kiện menu QL NSKX) → B2B (luật nhóm ca) → còn lại Karofi (cả ca nước ngoài).
- **Ở đâu**: Chi tiết ca › Phân loại & nguồn gốc › "Đối tác" — giống sửa khu vực: Admin bấm ✎ chọn đối tác từ danh mục hoặc gõ tên mới (tự thêm vào danh mục),
  lý do không bắt buộc; dòng phụ ghi Sửa tay (người · giờ · lý do · giá trị tự tính) hoặc Tự tính, kèm đối tác CRM gốc; nút "Bỏ sửa tay" quay về tự tính.
- **Áp dụng**: chỉ đúng ca được sửa; import CRM không ghi đè. File Mẫu tính lương cột "Đối tác" dùng đối tác chuẩn (ưu tiên lựa chọn của Admin).
- Chủ hệ thống chọn: hiện ở chi tiết ca (không thay luật nút Phạm vi NSKX / nhóm ca báo cáo); danh mục đối tác mở rộng được.

## Tranh chấp, KN — tab trên thanh trên + thẻ số gọn (chốt 2026-12-08, v1.756)

- Lỗi: trên màn laptop (vd 1366px) 2 tab cuối ("Quản lý tiến trình", "Tranh chấp bỏ qua") bị khuất, thanh cuộn ẩn nên không biết còn tab.
- Sửa: tab trên thanh trên dùng nhãn ngắn (Chờ xử lý · Đổi máy · Chờ AI · Đổi trả · Luồng đổi trả · Tiến trình · Bỏ qua; rê chuột thấy nhãn đầy đủ).
  Chung mọi màn có tab trên thanh trên: tab tràn thì hiện nút ‹ › + mép mờ để cuộn, tab đang chọn tự cuộn vào tầm nhìn; không thêm dòng thứ 2.
- Thẻ số (Tổng ca chờ xử lý, Chờ ≥3/7/10/14 ngày… — mọi thẻ trong màn) dùng kiểu thẻ gọn như Quản lý tồn, bấm vẫn lọc như cũ.

## Tranh chấp, KN › Tiến trình — làm lại bộ lọc + bảng; menu nhánh cột 2 (chốt 2026-12-08, v1.757)

- **Vấn đề** (ảnh chủ hệ thống): bộ lọc trạng thái lưu trên máy ("CSKH chưa tiếp nhận") làm bảng 0 dòng trong khi thẻ ghi "Đang mở 23", không thẻ nào
  sáng, không có dấu hiệu đang lọc; các ô lọc chọn 1 giá trị; bảng không lọc / sắp xếp được trên tiêu đề; dải lọc 2 dòng.
- **Chủ hệ thống chọn cả 4**: (1) rõ đang lọc gì — dòng "Đang lọc:" chip × + "N dòng khớp (đang mở: M)" + "Xoá tất cả lọc"; (2) bộ lọc chọn nhiều —
  Phân loại / Mức độ / Trạng thái / Người xử lý gần nhất / Đang chờ ai / Khu vực / Lý do tồn lọc chọn nhiều trên tiêu đề, Hạn xử lý chọn nhiều trong Lọc thêm;
  (3) bảng kiểu Excel — lọc (chữ không dấu, danh sách có số đếm, ngày từ–đến, số từ–đến) + sắp xếp trên tiêu đề, phía server; (4) dải lọc gọn —
  ngoài: Khu vực, Của tôi, Tìm ID; Tỉnh / Nhóm KH / Hạn vào "Lọc thêm".
- Thẻ số: bấm = đặt lọc trạng thái / hạn tương ứng (giữ lọc cột khác), "Đang mở" = bỏ lọc trạng thái / hạn / người; thẻ đang bật tô viền.
- Lọc cột Trạng thái: chọn được cả trạng thái đã đóng (mặc định chỉ đang mở). Bộ lọc cũ 1 giá trị lưu trên máy không còn áp.
- **Menu nhánh** (chủ hệ thống: "thêm danh sách menu nhánh ở bên dưới", ảnh cột 2 Quản lý tồn chỉ 1 dòng): cột 2 hiện 6 mục con của Quản lý tồn
  (Báo cáo · Lý do giải trình theo tháng · Tuổi tồn TB · Cảnh báo tồn Cấp 1 · Cấp 2 · Danh sách chi tiết) thụt vào dưới "Quản lý tồn", mục đang mở tô xanh.
  v1.758 ("tương tự tạo menu nhánh cho khảo sát và tranh chấp"): Quản lý khảo sát (5 mục) và Tranh chấp, KN (7 mục, nhãn đầy đủ, có số đếm) cùng kiểu.

## Tranh chấp — "Đang chờ người xử lý" khi gửi GQKN + gợi ý theo tỉnh + tự điền (chốt 2026-12-08, v1.759)

- **Yêu cầu**: "thêm nút "Đang chờ người xử lý" vào hiện đề xuất GQKN theo tỉnh thường được chọn"; "tự điền bổ sung các đơn gửi GQKN chưa set ai xử lý".
- **Ở đâu**: Chi tiết ca › tab Tranh chấp › "+ Thêm log xử lý" › Trạng thái "Giám sát chuyển CSKH" → hiện ô "Đang chờ người xử lý" (không bắt buộc) + dòng
  "GQKN thường được chọn ở <tỉnh>: A · n lần, B · m lần…" (bấm chip để chọn); tự chọn sẵn người đứng đầu. Danh sách người ghi rõ "GQKN".
- **Quy tắc gợi ý**: đếm số lần mỗi GQKN được chọn "Đang chờ" ở log tranh chấp của ca cùng tỉnh; tỉnh chưa có thì cùng khu vực; không có thì để trống.
- **Tự điền**: đơn đang mở ở "Giám sát chuyển CSKH" chưa có người chờ → hệ thống điền người đứng đầu gợi ý (mỗi giờ 8h–18h + ngay khi lưu log chuyển CSKH để trống).
  Không đổi người đã được chọn tay.

## Tranh chấp — log CSKH bắt buộc chọn người xử lý + gán lại (chốt 2026-12-09, v1.763)

- **Yêu cầu** (nguyên văn): "khi thêm log xử lý CSKH bắt buộc phải chọn ai là người xử lý, ưu tiên hiện người xử lý đề xuất dựa theo tỉnh + CSKH" ·
  "ví dụ ca Khu vực Nam Định thuộc Hương" · "Cho phép gán lại người xử lý (nếu chọn người xử lý sai)".
- **Bắt buộc**: trạng thái "Giám sát chuyển CSKH", "CSKH chưa tiếp nhận", "CSKH đang xử lý" → ô "Đang chờ người xử lý *"; chưa chọn thì nút "Thêm log" mờ,
  gọi API trực tiếp bị từ chối. "CSKH xử lý xong" / "CSKH không cần xử lý" (đóng) không cần. Thay thế mục "không bắt buộc" của v1.759.
- **Gợi ý**: GQKN hay được chọn ở ca cùng **tỉnh cũ** trước (sau sáp nhập, Ninh Bình mới gộp Nam Định + Hà Nam + Ninh Bình nhưng GQKN vẫn chia theo tỉnh cũ),
  rồi tỉnh mới, rồi khu vực; tự chọn sẵn người đứng đầu, bấm chip để đổi.
- **Gán lại**: dòng "→ Đang chờ: …" ở log mới nhất (tiến trình chưa đóng) có nút "✎ Gán lại" (chưa có người thì "+ Gán người xử lý") → popup chọn người + chip gợi ý
  → "Gán lại". Không giới hạn 24h, không đổi trạng thái; lịch sử thêm log con "Gán lại người xử lý: A → B". Ai bấm được: người ghi được log chính ở giai đoạn đó,
  tác giả log, người đang được gán.

## PH — tách khu vực MM (Nhóm trạm PH dùng chung) + ẩn Retail (chốt 2026-12-08, v1.760)

- **Yêu cầu** (nguyên văn): "Data PH: ẩn khu vực "Retail", chỉ hiện khu vực MM, tách khu vực MM thành 2 khu vực: 1. MM-KRF = (10 KTV) 2. MM-Brills = (6 KTV)
  3. Còn lại là Sales team => việc tách khu vực này cho phép khai báo ở mục settings: "Nhóm trạm PH" nhưng áp dụng cho tất cả mọi người. và khu vực này sẽ
  hiện thay cho khu vực MM cũ ở tất cả các báo cáo. cột Khu vực cũng sẽ hiện theo khu vực mới setup này".
- **Ở đâu**: Hệ thống › Settings › Nhóm trạm PH (hiện khi đang xem PH). Mỗi khu vực con: tên + danh sách KTV (mỗi dòng 1 người, dán được); ô "Khu vực cho KTV
  còn lại"; "＋ Thêm khu vực"; "Lưu và áp dụng" (Admin). Kèm số ca PH theo khu vực và bảng KTV có ca thuộc MM với khu vực tính ra (lọc / sắp xếp kiểu Excel)
  để thấy tên chưa khớp (tên gõ sai → rơi vào "Sales team").
- **Quy tắc**: xem TONG_HOP_LOGIC "Khu vực PH — Nhóm trạm PH". Ca Admin sửa tay khu vực giữ nguyên.
- **Chạy lại số chốt giải trình theo khu vực mới** (v1.793, 2026-12-13, nguyên văn: "thêm nút chạy lại trên giao diện Settings"): khối ngay dưới "Lưu và áp dụng",
  chỉ Admin thấy. Chọn Từ ngày – Đến ngày (mặc định đầu tháng → hôm nay) → "Xem trước" (không ghi) ra bảng từng ngày × phạm vi: Trạng thái (Sẽ đổi / Đã đúng /
  Lệch số — giữ nguyên / Không còn danh sách ca / Đã ghi), Trước, Sau (đã / cần theo khu vực) → "Chạy lại (n dòng)" + hộp xác nhận → ghi các dòng "Sẽ đổi".
  Đổi ngày thì phải xem trước lại.

## Quản lý tồn — ưu tiên số cần giải trình, số phụ tải lần lượt (chốt 2026-12-08, v1.761)

- Nguyên văn: "chỉ cần ưu tiên số lượng còn cần giải trình, các số phụ khác có thể load lần lượt" · "Thêm nút chưa tải được + thêm nút tải lại" · "các tab đang không
  xem thì cần gì load cùng lúc?".
- Số chính tải trước; số phụ tải sau; khối nào lỗi báo riêng "Chưa tải được" + nút "Tải lại" (không hiện 0 giả); có nút "↻ Tải lại số" chung; tab không xem không tải.


## Chi tiết ca › GT tồn — ngày cần giải trình nhưng không giải trình (v1.785, 2026-12-11)

- Nguyên văn: "trong UI chi tiết case. đường tiến trình giải trình, thêm vòng tròn hiện thị ngày cần giải trình nhưng không giải trình (vòng tròn trắng có X đỏ):
  nếu có giải trình ngày đó tại sao không giải trình cũng ghi log vào."
- Ngày ca nằm trong danh sách "cần giải trình" của số chốt sáng mà không có giải trình → vòng trắng X đỏ (rê chuột: giờ chốt + lý do nếu có). Badge "N ngày cần GT bị bỏ".
- Nút "▾ Xem chi tiết ngày cần GT bị bỏ" liệt kê từng ngày; Giám sát / TBP DVBH / Admin bấm "Ghi lý do" (hoặc bấm vòng X) để ghi vì sao không giải trình
  (sửa / xoá được; lưu người + giờ). Lý do chỉ là log, không tính là đã giải trình. Dữ liệu ngày bắt buộc có từ các số chốt còn lưu (~7 ngày trước 11/12/2026) trở đi.
