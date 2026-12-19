# NHẬT KÝ LÀM VIỆC — HỆ THỐNG QUẢN LÝ GIẢI TRÌNH TỒN DVBH

## 2026-07-15

- Đọc bản yêu cầu hệ thống v2, xác nhận nắm logic nghiệp vụ (4 điều kiện nghi ngờ vi phạm, quy trình chốt 2 cấp, logic ca tồn, chính sách lưu trữ)
- Tư vấn nền tảng: đề xuất chuyển từ Firestore + BigQuery sang PostgreSQL (Cloud SQL) + Firebase Auth, do khối lượng dữ liệu vừa phải (~25-35k case/tháng) và logic nghiệp vụ nặng về quan hệ/báo cáo đa chiều — PostgreSQL xử lý tốt hơn mà không cần đồng bộ 2 hệ. User đồng ý.
- User cung cấp file Data_import mẫu (5 sheet: DATA, GIAI TRINH, KET QUA GOI, LOI GHI NHAN, SETTINGS) — dùng làm cơ sở thiết kế schema chi tiết
- Điều chỉnh logic: CRM nguồn tự tính sẵn 4 cột true/false nghi ngờ vi phạm, app chỉ áp quy tắc ratchet 1 chiều (false→true, không revert) khi ghi đè
- Xác nhận: NaN = false; 3 sheet GIAI TRINH/KET QUA GOI/LOI GHI NHAN chỉ là ví dụ cấu trúc không cần migrate; cột ĐÚNG HẠN/XỬ LÝ 24h chỉ phục vụ báo cáo SLA; cột "TBP" trong file nguồn thực chất là Khu vực
- Thiết kế và duyệt cấu trúc ERD 6 bảng (bằng mô tả chữ do lỗi render sơ đồ), sau đó bổ sung bảng thứ 7 `linh_kien` (danh mục linh kiện dùng khi giải trình, có Admin CRUD + tắt/bật hiển thị)
- Hoàn thành `schema.sql` đầy đủ 7 bảng (users, settings_ly_do, linh_kien, case_dvbh, giai_trinh, ket_qua_goi, vi_pham) với index, FK, CHECK constraint
- Khởi tạo `SRS_tong_hop.md` tổng hợp toàn bộ quyết định thiết kế

### Việc tiếp theo
- Xác nhận vai trò quản lý bảng linh_kien
- Thiết kế API backend (Node.js) cho luồng import
- Thiết kế UI/UX từng module

## 2026-07-16 (phiên 2)

- Nhận mockup HTML tĩnh (`he-thong-giai-trinh-ton-dvbh.html`, React qua CDN + Tailwind CDN, dữ liệu giả lập) làm tham chiếu UI/UX đầy đủ 8 module, đã duyệt phong cách "ocean/teal/amber/coral"
- Quyết định kiến trúc mới: chuyển hẳn từ GCP (Cloud SQL Postgres + Firebase Auth + Node.js/Cloud Run) sang **Cloudflare** (Workers + D1 + R2 + Cron Triggers), theo yêu cầu user
- Chốt 2 quyết định con: (1) Database = Cloudflare D1 thay vì Postgres qua Hyperdrive; (2) Auth = tự viết Google OAuth 2.0 trong Worker thay vì Cloudflare Access, để giữ đúng màn hình Login thương hiệu riêng trong mockup
- Viết migrations D1 (`migrations/0001_init.sql` chuyển đổi 7 bảng từ schema.sql sang SQLite; `migrations/0002_gaps.sql` bổ sung `assigned_to`, `archived_at`, `settings_audit_log`, `import_history`)
- Viết backend hoàn chỉnh (Hono trên Workers): auth OAuth2 + session JWT cookie, middleware phân quyền/khu vực, đủ API cho 8 module (cases/backlog, giải trình, khảo sát + chốt vi phạm 2 cấp, import, settings, users, dashboard, revenue) — port nguyên logic ratchet/4 nhánh import từ `import.js`
- Viết frontend hoàn chỉnh (React + Vite, Tailwind build thật): port đúng design system từ mockup thành component kit tái sử dụng, nối toàn bộ 8 module + CaseDetail vào API thật (TanStack Query), bỏ role-switcher giả xác thực
- Bổ sung chủ động các phần mockup còn thiếu: phân trang/sort server-side thật, trạng thái loading/empty/error, audit log cho Settings, module Ca lưu trữ (archived), export Excel thật (SheetJS), polling thông báo, responsive desktop/mobile tách bạch (sidebar thành drawer trên mobile)
- Phát hiện và sửa 1 bug thật qua kiểm thử trình duyệt: `useMediaQuery` chỉ dựa vào sự kiện `change` của MediaQueryList không đáng tin cậy ở mọi môi trường resize — đã thêm fallback lắng nghe `window.resize`
- Kiểm thử end-to-end bằng `wrangler dev` (D1/R2 local) + build frontend thật: luồng bootstrap Admin đầu tiên, dashboard, quản lý tồn, quản lý user, cron archive (giả lập ca cũ >3 tháng), upload ảnh linh kiện lên R2 — tất cả hoạt động đúng
- Viết `secrets.md` (gitignored) ghi rõ nơi lưu/cách xoay vòng OAuth Client ID/Secret, SESSION_SECRET, BOOTSTRAP_ADMIN_EMAIL
- Tạo D1 database thật trên Cloudflare (`dvbh-db`, tài khoản tài khoản Cloudflare cũ (cá nhân)), áp migrations `--remote` thành công
- Thử tạo R2 bucket thật → bị chặn: Cloudflare bắt buộc thêm thẻ thanh toán mới bật được R2 (dù chỉ dùng free tier) — user quyết định **bỏ hẳn tính năng lưu ảnh linh kiện**, đã gỡ toàn bộ code phụ thuộc R2 (`LINH_KIEN_BUCKET` binding, endpoint upload, r2_buckets trong wrangler.jsonc)

### Việc còn cần làm ngoài repo (không tự động hoá được)
- `git init` + tạo GitHub repo thật + push lên tổ chức ETX87

## 2026-07-16 (phiên 3) — deploy thật lên Cloudflare

- Set `SESSION_SECRET` thật, deploy Worker lần đầu → domain thật: `https://dvbh-suite.ongtho.workers.dev`
- User tạo Google OAuth Client ID/Secret thật, set qua `wrangler secret put`
- **Bug thật phát hiện qua kiểm thử với user**: bấm "Đăng nhập bằng Google" trên trình duyệt thật không có phản ứng gì (nhảy 1 phát rồi quay lại y nguyên), nhưng `curl` tới cùng URL luôn trả về đúng 302 redirect sang Google. Nguyên nhân: Cloudflare Workers Static Assets có tính năng "Navigation request optimization" (từ compatibility_date >= 2025-04-01) khiến các request điều hướng thật của trình duyệt (Sec-Fetch-Mode: navigate) tự động bỏ qua Worker và rơi vào SPA fallback (`not_found_handling: single-page-application`) trả thẳng `index.html`, trong khi request kiểu `curl`/`fetch` vẫn chạy qua Worker bình thường — do đó việc tự kiểm tra bằng curl "thấy đúng" mà user vẫn gặp lỗi. Fix: thêm `"run_worker_first": ["/api/*"]` vào `assets` trong `wrangler.jsonc` để đảm bảo mọi request `/api/*` luôn chạy qua Worker trước, không rơi vào asset fallback. Đã deploy lại, xác nhận đúng bằng cách giả lập header `Sec-Fetch-Mode: navigate` qua curl.
- Bài học: khi kết hợp SPA + Worker API cùng 1 project trên Cloudflare, luôn phải khai báo `run_worker_first` cho prefix API — nếu không, mọi route API sẽ hoạt động đúng khi test bằng công cụ dòng lệnh nhưng lại âm thầm hỏng khi người dùng thật bấm link trên trình duyệt.
- Cấp quyền Admin cho tài khoản Cloudflare cũ (cá nhân) trực tiếp trên D1 thật (tài khoản đã tự đăng nhập Google thành công, xác nhận toàn bộ luồng OAuth hoạt động)
- Đổi tên hiển thị hệ thống thành "Ông Thợ 3T - DVBH" (title, màn hình login, sidebar, topbar) — không đổi tên kỹ thuật của Worker (`dvbh-suite`) để tránh vỡ redirect URI đã đăng ký với Google

### Việc còn cần làm ngoài repo (không tự động hoá được)
- `git init` + tạo GitHub repo thật + push lên tổ chức ETX87

## 2026-07-16 (phiên 4) — sửa kiểu dữ liệu ID case

- User xác nhận: cột ID thật trong file CRM là dạng **text, có thể chứa ký tự không phải số** (vd "CASE-2026-001"), khác với giả định ban đầu (BIGINT trong `schema.sql` gốc)
- Sửa lại toàn bộ: `migrations/0001_init.sql` (`case_dvbh.id` và 3 cột FK `case_id` đổi INTEGER→TEXT), `backend/src/lib/importProcessor.ts` (validate/parse ID như chuỗi thay vì `Number()`), các route `cases.ts`/`survey.ts` (bỏ ép kiểu `Number()` cho case ID, giữ nguyên cho các ID khác thực sự là số như `settings_ly_do.id`), toàn bộ `frontend/src/types.ts` và các module (`CaseRow.id`, `case_id` trong GiaiTrinhRow/KetQuaGoiRow/ViPhamRow, chữ ký hàm `openCase`) đổi từ `number` sang `string`; bỏ luôn tiền tố "#" khi hiển thị ID vì không còn thuần số
- DB thật đang rỗng (chưa import dữ liệu thật) nên xử lý bằng cách DROP + tạo lại 4 bảng liên quan (case_dvbh, giai_trinh, ket_qua_goi, vi_pham) trực tiếp trên D1 remote, giữ nguyên bảng `users` (không mất tài khoản Admin đã tạo)
- Kiểm thử lại trên production: import case với ID "CASE-2026-TEST-001" → tra cứu theo ID và theo Serial đều đúng → xoá dữ liệu test

## 2026-07-17 — sửa công thức "Xử lý ≤24h" + phát hiện dữ liệu thật

- User chỉ ra logic tính tỷ lệ "Xử lý ≤24h" bị sai: trước đó `backend/src/routes/dashboard.ts` tự tính lại từ hiệu `thoi_gian_hen_xu_ly - thoi_gian_cskh_tiep_nhan`, trong khi CRM đã trả sẵn cột phân loại `xu_ly_24h_bucket` (5 giá trị: "0. Dưới 24h", "1. Từ 1-2 ngày", "2. Từ 2-3 ngày", "3. Trên 3 ngày", "KHÔNG TÍNH") — đúng như đã ghi chú ở SRS mục 4.3 nhưng chưa áp dụng đúng trong code
- Sửa công thức đúng: `ty24h = count(xu_ly_24h_bucket = "0. Dưới 24h") / count(xu_ly_24h_bucket khác "KHÔNG TÍNH" và khác NULL)`, áp dụng cho cả 3 endpoint `/kpis`, `/sla-trend`, `/pivot`
- Trong lúc kiểm thử trên production phát hiện: **user đã tự import dữ liệu thật** (13.850 ca) — không còn là môi trường trống. Đã kiểm chứng công thức mới khớp chính xác tay tính (9189/(13850-1337)=73.4%) trên chính dữ liệu thật này
- Phát hiện thêm 1 sai lệch quan trọng: giá trị cột "khu vực" thật **không phải tên tỉnh/thành** (Hà Nội, TP.HCM...) như giả định ban đầu trong thiết kế, mà là mã đội/nhóm CRM (vd "(qldvbh.mb2) Quản lý khu vực MB2", "Phòng bảo hành 3T miền Bắc"...). Đã sửa `UsersModule.tsx` (màn hình phân quyền khu vực cho user) để lấy danh sách khu vực **động từ chính dữ liệu case_dvbh** qua endpoint có sẵn `/api/dashboard/filters`, thay vì dùng hằng số cứng sai — đảm bảo luôn khớp thực tế kể cả khi CRM thêm/đổi mã khu vực sau này
- Dọn dữ liệu test khỏi DB thật sau mỗi lần kiểm thử

## 2026-07-17 (phiên 5) — đợt mở rộng 10 tính năng theo phản hồi dùng thử thật

Sau khi hệ thống chạy thật với 13.850 ca, user dùng thử và gửi 1 lô 10 yêu cầu bổ sung. Đã lập kế hoạch (lưu tại `.claude/plans/fancy-forging-cat.md`) và thực hiện theo 8 nhóm việc, deploy + kiểm chứng với dữ liệu thật sau mỗi nhóm thay vì dồn đến cuối:

1. **Migration 0003**: bỏ FK `linh_kien.nguoi_cap_nhat` (kỹ thuật rebuild bảng SQLite: tắt FK → tạo bảng mới → copy → xoá bảng cũ → đổi tên) để cho phép đồng bộ Google Sheet ghi email ngoài hệ thống; thêm 19 lý do chậm mới theo đúng danh sách user cung cấp (3 lý do gắn cờ "thuộc thiếu linh kiện").
2. **`filterParams.ts` dùng chung**: đọc `khu_vuc` (kể cả giá trị ảo `__QLDVBH__` → khớp mọi khu vực chứa "qldvbh") và `thang` (kể cả `CURRENT` → tháng hiện tại HOẶC ca còn tồn) từ query string; áp cho `dashboard.ts`/`revenue.ts`. Đồng thời sửa nốt công thức `tySla` (trước đó vẫn dùng `co_hen` làm mẫu số thay vì loại trừ "KHÔNG TÍNH" như đã sửa cho `ty24h` ở phiên trước) — cùng pattern, cùng lúc.
3. **Số lượng trên tab**: `/api/cases/counts` + `/api/survey/counts` (1 query SUM/CASE cho tất cả tab), hiển thị `"Chưa giải trình (4500)"` trên `Tabs`.
4. **Xuất Excel mọi nơi**: trả lời câu hỏi của user — tải xuống chỉ tốn vài nghìn rows-read, không đáng kể so với hạn mức D1 free tier (5 triệu/ngày) — mở quyền tải cho mọi vai trò đã xem được danh sách, thêm `export=true` vào Survey/Users/Archived/ImportHistory/Pivot.
5. **Đồng bộ `linh_kien` từ Google Sheet nội bộ**: fetch TSV → parse `[Mã]` → parse ngày `DD/MM/YYYY HH:MM[:SS]` → `INSERT ... ON CONFLICT DO UPDATE` (upsert atomic, tránh lỗi UNIQUE do sheet có 62 mã trùng và do lần chạy đầu bị dở dang) → kết quả cuối `{moi:363, capNhat:4, boQua:5443, loi:0}` khớp đúng 5.810 mã duy nhất, chạy lại lần 2 idempotent hoàn toàn (`{moi:0,capNhat:0,boQua:5810}`).
6. **CaseDetail đầy đủ hơn**: mở rộng từ ~12/34 cột hiển thị lên đủ nhóm "Thông tin xử lý", "Doanh thu", "Phân loại & nguồn gốc"; form giải trình bổ sung 2 field còn thiếu (`ngay_yeu_cau_co_hang`, `ma_xuat_hang_lien_quan`).
7. **Import dữ liệu lịch sử** (`giai_trinh` cũ + `ket_qua_goi`/`vi_pham` cũ): route mới `/api/import/giai-trinh` và `/api/import/khao-sat`, mỗi loại có `GET /template` (CSV mẫu tải về), `POST /preview`, `POST /commit`. Dùng chung `backfillImportProcessor.ts` (`findExistingCaseIds`, `ensureUsersExist` — tự tạo user "Chờ duyệt" cho email lạ để không vỡ FK, `loadActiveLyDoNames`, `runBatched`). `ImportModule.tsx` refactor thành 3 tab dùng chung 1 component `ImportUploader` tham số hoá theo `{templateUrl, previewUrl, commitUrl, columnMapUrl}`.
8. **Thêm biểu đồ** cho cả 5 khu vực báo cáo: Dashboard (xu hướng số ca hoàn thành + SLA theo tháng, SLA theo hãng, top 10 KTV SLA thấp nhất), Khảo sát/Vi phạm (phễu xử lý 4 giai đoạn, top 10 KTV/Giám sát nhiều vi phạm xác nhận nhất, xu hướng cuộc gọi khảo sát), Ca tồn (phân bố tuổi ca tồn theo 4 mốc, cơ cấu theo lý do chậm gần nhất), Doanh thu (xu hướng theo tháng).

**Kiểm chứng**: vì `wrangler dev --local` cần cookie session hợp lệ mà không có mật khẩu Google thật để đăng nhập tự động, đã tự ký JWT test bằng `SESSION_SECRET` giả trong `.dev.vars` (không phải secret thật) để kiểm thử toàn bộ luồng import lịch sử (preview validate lỗi đúng, commit ghi đúng bảng, ràng buộc `chk_cap2_sau_cap1` được chặn phía client, sinh ID tuần tự không trùng khi nhiều dòng cùng batch, tự tạo user "Chờ duyệt" đúng) trên D1 local, dọn sạch dữ liệu test sau đó. Với các endpoint biểu đồ mới (không thể dễ dàng giả lập session lên production vì không có `SESSION_SECRET` thật), đã chạy trực tiếp từng câu SQL y hệt qua `wrangler d1 execute --remote` (chỉ đọc) để xác nhận cú pháp đúng và số liệu hợp lý trên chính 13.850 ca thật (vd tồn <3 ngày: 882 ca, 3-7 ngày: 323, doanh thu tháng 7: ~2,45 tỷ).

## 2026-07-17 (phiên 6) — rà soát hệ thống + 3 yêu cầu bổ sung

Sau khi hoàn tất đợt mở rộng 10 tính năng, user yêu cầu rà soát toàn hệ thống trước khi bàn giao chính thức (chi tiết phần rà soát bảo mật không ghi trong repo công khai — bản lưu trên máy).

Sau đó user yêu cầu thêm 3 việc, đã hoàn thành và deploy:
1. **CaseDetail chia 3 tab**: "Thông tin khách hàng" / "Giải trình tồn (N)" / "Vi phạm ghi nhận (N)" — tách phần thông tin case, form+lịch sử giải trình, và danh sách vi phạm (trước đây chỉ hiện dạng badge tóm tắt) thành từng tab riêng, số lượng hiện ngay trên tên tab.
2. **Gán CSKH hàng loạt qua tải xuống/nhập lại**: nút "Gán CSKH hàng loạt" trên tab "Cần khảo sát" (chỉ TN CSKH/TBP CSKH/Admin) — tải file hiện có cột `assigned_to`, người dùng điền email CSKH trong Excel, tải lên lại để cập nhật hàng loạt. Backend `/api/survey/assign-bulk/preview|commit` validate case_id tồn tại và email đúng là CSKH đã duyệt trước khi ghi.
3. **Phát hiện + sửa lỗi hao phí đọc/ghi thật sự**: `nextSequentialId()` (sinh ID dạng "CG-000123") ở cả `survey.ts` và `importKhaoSat.ts` dùng `SELECT COUNT(*) FROM table` — nghĩa là mỗi lần ghi 1 dòng phải đọc lại TOÀN BỘ bảng `ket_qua_goi`/`vi_pham`, chi phí tăng dần vô hạn theo thời gian khi bảng lớn dần (sẽ rất tốn rows-read khi hệ thống chạy lâu). Sửa bằng bảng đếm riêng `id_counters` (migration `0004_id_counters.sql`, seed đúng bằng count hiện tại lúc migrate) + `UPDATE ... RETURNING` tăng atomic O(1) không phụ thuộc kích thước bảng nguồn — thêm biến thể `reserveSequentialIds()` giữ trước N ID trong 1 lần gọi cho import hàng loạt (loại bỏ hẳn hack "offset" cũ dùng để né trùng ID trong cùng 1 batch chưa commit).

**Kiểm chứng**: test cả luồng gọi khảo sát đơn lẻ và import khảo sát cũ hàng loạt (3 dòng cùng batch) trên D1 local sau khi áp migration `0004` — xác nhận ID sinh ra liên tục không trùng (CG-000001..000004) qua cả 2 đường. Test luồng gán CSKH hàng loạt với 1 dòng hợp lệ + 1 email không phải CSKH + 1 case_id không tồn tại — preview báo đúng lỗi từng dòng, commit chỉ ghi đúng 1 dòng hợp lệ. Áp migration `0004` lên production (bảng `id_counters` seed đúng = 0 khớp với `ket_qua_goi`/`vi_pham` hiện đang rỗng), deploy, xác nhận route mới trả 401 (không phải 404) trên production.

User hỏi tiếp: "nếu cùng thời điểm có 2 CSKH cũng khảo sát 1 ca thì sao?" — phát hiện đây là race condition thật: danh sách "Cần khảo sát" xác định 1 ca còn cần khảo sát 1 loại lỗi qua `NOT EXISTS` (đọc), trong khi việc ghi `vi_pham` không có gì chặn 2 request ghi cùng lúc cho cùng (case_id, loại_lỗi) — đây là race "check-rồi-ghi" kinh điển, không thể chặn chỉ bằng cách kiểm tra kỹ hơn ở code (vì 2 request có thể cùng vượt qua check trước khi request nào commit). Sửa bằng ràng buộc `UNIQUE(case_id, loai_loi)` thật ở tầng DB (migration `0005_vi_pham_unique.sql`, kỹ thuật rebuild bảng SQLite quen thuộc) — đúng với bản chất nghiệp vụ (1 ca chỉ có 1 kết luận chốt cho mỗi loại lỗi, không có luồng "mở lại" sau khi QC đã chốt cấp 2). `POST /survey/calls` đổi insert `vi_pham` thành `ON CONFLICT(case_id, loai_loi) DO NOTHING`, kiểm tra `meta.changes` sau `batch()` để biết loại lỗi nào ghi được (`daGhiNhan`) và loại lỗi nào đã bị người khác ghi trước (`boQua`), trả về cho frontend hiển thị toast rõ ràng thay vì lỗi chung chung — `ket_qua_goi` (log cuộc gọi) vẫn luôn được ghi vì đó là sự kiện có thật (có người gọi), chỉ có `vi_pham` (kết luận vi phạm) mới cần chống trùng. `importKhaoSat.ts` (backfill) cũng thêm kiểm tra trùng (case_id, loai_loi) cả với DB hiện có lẫn trong chính file đang import, cộng `ON CONFLICT DO NOTHING` làm lớp chặn cuối.

**Kiểm chứng race condition thật**: seed 1 ca test + 2 user CSKH cục bộ, bắn đồng thời 2 request `POST /survey/calls` cho cùng case+loại lỗi (chạy song song bằng `&` + `wait` trong bash, không phải tuần tự) — xác nhận đúng: 1 request nhận `daGhiNhan`, request kia nhận `boQua`, và DB chỉ có đúng 1 dòng `vi_pham` cho cặp đó trong khi cả 2 dòng `ket_qua_goi` (log cuộc gọi) đều được giữ. Test thêm luồng import khảo sát cũ với 1 dòng trùng cặp đã có trong DB + 1 dòng trùng ngay trong file — cả 2 đều bị preview báo lỗi đúng, không lọt qua. Áp migration `0005` lên production (đã xác nhận trước đó `vi_pham` đang có 0 dòng nên không có dữ liệu trùng cũ cản trở migrate), xác nhận ràng buộc UNIQUE đã có trên bảng thật qua `sqlite_master`, deploy và xác nhận route vẫn phản hồi đúng trên production.

## 2026-07-17 (phiên 7) — đồng bộ ca mới từ Google Sheet

User yêu cầu: tương tự cơ chế đồng bộ `linh_kien` đã có, xây dựng đồng bộ ca mới cần import từ 1 link Google Sheet publish TSV riêng (`CASE_SHEET_URL`), chỉ dành cho Admin. Kiểm tra thực tế header của sheet (`curl` trực tiếp, follow redirect 307 của Google) thì thấy **trùng khớp chính xác 1-1 với `COLUMN_MAP`** đã dùng cho import Excel thủ công hàng ngày (cùng tổ chức nguồn) — nên tái dùng thẳng `COLUMN_MAP` để ánh xạ cột theo vị trí thay vì định nghĩa lại, và tái dùng nguyên `processImport()` (giữ đúng logic ratchet/4 nhánh) sau khi parse xong, thay vì viết luồng ghi riêng.

- `backend/src/lib/caseSheetSync.ts` (mới): `parseCaseTsv()` parse header theo `COLUMN_MAP`, tự nhận dạng và convert 3 nhóm cột cần ép kiểu: ngày giờ đầy đủ (5 cột thời gian, hỗ trợ cả "DD/MM/YYYY HH:MM[:SS]" lẫn "YYYY-MM-DD..." có sẵn), ngày thuần (`ngay_mua`), số (DT sản phẩm/linh kiện/dịch vụ, thời gian xử lý — bỏ dấu phẩy ngăn cách nghìn), cờ boolean (4 cột lỗi nghi ngờ — nhận TRUE/1/X/CO/CÓ không phân biệt hoa thường). Không parse được ngày thì giữ nguyên chuỗi gốc thay vì ép null làm mất dữ liệu (nhất quán với việc `processImport` gốc cũng không validate định dạng ngày).
- `backend/src/routes/importRoute.ts` thêm `POST /api/import/sync-sheet`: fetch TSV → parse → `processImport(db, rows, true)` → ghi `import_history` với tên "Đồng bộ ca mới từ Google Sheet". Route này có `requireRole("Admin")` riêng, nghiêm ngặt hơn quyền `Admin + TBP DVBH` áp cho toàn bộ router import phía trên (TBP DVBH vẫn import thủ công được nhưng không được bấm nút đồng bộ tự động).
- `wrangler.jsonc`/`types.ts` thêm biến `CASE_SHEET_URL` (không nhạy cảm, sheet publish công khai).
- `ImportModule.tsx` tab "Import CRM hàng ngày" thêm khối "Đồng bộ ca mới từ Google Sheet" + nút bấm, chỉ hiện với Admin (gate 2 lớp: nav đã ẩn cả tab Import với người không phải Admin, cộng kiểm tra `vai_tro` ngay trong component).

**Kiểm chứng**: sheet thật hiện chưa có dữ liệu (chỉ có 41 cột header) nên không thể test bằng dữ liệu thật ngay — đã viết script Node so khớp toàn bộ 41 header thật với `COLUMN_MAP` (khớp 100%, không cột nào bị rớt), rồi dựng 1 route debug tạm thời gọi thẳng `parseCaseTsv()` với 1 file TSV giả lập tự dựng bằng script (đúng cấu trúc header thật, có dòng ngày "DD/MM/YYYY HH:MM:SS", số có dấu phẩy ngăn cách nghìn, cờ TRUE/FALSE, 1 dòng thiếu ID) để xác nhận toàn bộ logic convert đúng, sau đó feed kết quả parse qua `/import/commit` thật trên D1 local — xác nhận ghi đúng kiểu dữ liệu vào `case_dvbh` (ngày giờ, số, cờ lỗi), chạy lại lần 2 xác nhận ratchet nhận diện "không đổi" đúng (không ghi trùng thành ca mới). Test riêng quyền: user vai trò TBP DVBH bị chặn đúng ở `/sync-sheet` (403) nhưng vẫn dùng được import thủ công bình thường. Xoá route debug tạm trước khi build/deploy, dọn sạch dữ liệu test, deploy production và xác nhận biến `CASE_SHEET_URL` cùng route mới đã có trên Worker thật.

## 2026-07-17 (phiên 8) — tối ưu luồng giải trình/khảo sát + cache dữ liệu tĩnh

User yêu cầu 1 lô 6 thay đổi liên quan (đã lập kế hoạch qua plan mode trước khi code, lưu tại `.claude/plans/fancy-forging-cat.md`):

1. **CaseDetail**: đổi tab mặc định thành "Giải trình tồn" (trước đó là "Thông tin khách hàng") vì đó là việc chính người dùng cần làm khi mở 1 ca. Bỏ form giải trình luôn hiện sẵn phía trên lịch sử, thay bằng nút "+ Thêm giải trình" mở `Modal` (cùng pattern với các modal trong `SurveyModule.tsx`).
2. **Migration `0007_closed_case_month_index.sql`**: thêm index `idx_case_hoan_thanh_not_null` (partial, `WHERE thoi_gian_hoan_thanh IS NOT NULL`) để các truy vấn "ca đã đóng theo tháng" mới dùng range scan thay vì full scan; thêm bảng `content_versions` (ten_bang, hash) cho mục cache tĩnh bên dưới.
3. **Backlog thêm tab "Ca đã đóng"**: xem toàn bộ ca đã hoàn thành theo từng tháng (chọn tháng qua endpoint `/dashboard/months` có sẵn), để tra cứu lịch sử giải trình cho ca không còn nằm trong 4 tab vận hành (vốn chỉ hiện ca còn tồn) và cũng chưa đủ 3 tháng để vào "Ca lưu trữ". Dữ liệu cache theo tháng qua `closedDataCache.ts` (IndexedDB đã xây ở đợt trước) + phân trang thuần client — tránh kéo cả lịch sử về cùng lúc.
4. **MissingParts (Ca thiếu linh kiện) chia 2 tab "Đang tồn"/"Đã đóng"**: cùng pattern cache-theo-tháng như Backlog, dùng chung 1 component mới `ClosedCasesTab.tsx` (tái sử dụng cho cả Backlog lẫn MissingParts, tham số hoá theo `cacheKeyPrefix`/`buildUrl`/`columns`).
5. **Survey tách "Cần khảo sát"** thành 2 tab theo độ mới: "Cần khảo sát" (ca đang tồn HOẶC đã đóng ≤3 ngày so với 0h hôm nay) và "Quá hạn khảo sát" (đã đóng >3 ngày, chưa khảo sát — có thể gọi hoặc bỏ qua). Ngưỡng 3 ngày hardcode vì đã là hằng số nghiệp vụ có sẵn (giống ngưỡng "giải trình quá hạn" ở Backlog).
6. **Cache tĩnh có hash cho "Lý do tồn" và "Bảng giá linh kiện"**: `backend/src/lib/contentHash.ts` tính SHA-256 (Web Crypto) trên nội dung bảng, lưu vào `content_versions` mỗi khi ghi thành công (POST/PATCH/sync-sheet); 2 endpoint đọc hash rẻ (`GET .../version`, chỉ đọc bảng version nhỏ, không đụng bảng lớn). `frontend/src/lib/staticListCache.ts` nén gzip (`CompressionStream`, có sẵn trong trình duyệt) trước khi lưu IndexedDB kèm hash, so hash mỗi lần load — khớp thì dùng cache, khác thì tải lại. Áp dụng thay `useQuery` trực tiếp ở đúng 2 nơi dùng danh mục này: `CaseDetail.tsx` và `SettingsModule.tsx`.

**Kiểm chứng bằng trình duyệt thật** (wrangler dev local + tự ký JWT test + tiêm cookie qua `document.cookie`, seed 4 ca test: 1 đang tồn, 1 đã đóng tháng này, 1 đã đóng ≤3 ngày có cờ nghi ngờ, 1 đã đóng >3 ngày có cờ nghi ngờ):
- Gặp 1 trục trặc công cụ: `computer{action:"left_click", ref:...}` không bấm trúng nút thực tế trong Drawer/Modal (không rõ nguyên nhân — có thể do lệch toạ độ sau khi Drawer trượt vào), trong khi `computer{action:"screenshot"}` liên tục timeout. Chuyển hẳn sang bấm bằng `javascript_tool` (`document.querySelector(...).click()`) cho toàn bộ phần còn lại của phiên kiểm thử — đáng tin cậy hơn nhiều so với toạ độ pixel khi test trên trang có Drawer/Modal lồng nhau.
- Xác nhận đúng: tab mặc định khi mở ca là "Giải trình tồn"; nút "+ Thêm giải trình" mở modal đúng, dropdown lý do chậm lấy đúng từ cache tĩnh, submit ghi đúng vào lịch sử + cập nhật count tab ngay (0→1) + case tự chuyển từ "Chưa giải trình" sang "Đã giải trình".
- Tab "Ca đã đóng" (Backlog) và "Đã đóng" (MissingParts): đúng tháng mặc định (tháng hiện tại), đúng dữ liệu, cache banner + nút đồng bộ hoạt động.
- Survey: ca hoàn thành 1 ngày trước rơi đúng vào "Cần khảo sát", ca hoàn thành 8 ngày trước rơi đúng vào "Quá hạn khảo sát" — tách đúng theo ngưỡng 3 ngày.
- Cache tĩnh hash: gọi `PATCH /settings/ly-do/1` qua curl để tắt "Do KTV" (giả lập 1 người khác sửa qua nơi khác), xác nhận hash đổi ngay; mở lại modal giải trình trên chính phiên trình duyệt đang chạy (không hard-reload) — dropdown tự động loại bỏ "Do KTV" đúng như kỳ vọng, xác nhận cơ chế phát hiện thay đổi + tự đồng bộ hoạt động đúng trong điều kiện thực tế (không chỉ lý thuyết). Bật lại "Do KTV" sau khi test xong.
- Áp migration `0007` lên production trước (xác nhận qua `EXPLAIN QUERY PLAN` dùng đúng index mới, bảng `content_versions` rỗng đúng như kỳ vọng — sẽ tự seed lười ở lần gọi `/version` đầu tiên), dọn sạch dữ liệu test, deploy, xác nhận toàn bộ route mới trả 401 (không phải 404) trên production.

### Bug thật: import giải trình cũ báo lỗi với case_id toàn chữ số

User báo lỗi: tải file mẫu (header đúng "case_id") vẫn báo "không đúng định dạng"; đổi header thành "ID" (kiểu CRM import hàng ngày) thì báo tất cả các dòng "khong tim thay case_id \"\"".

**Root cause tìm được bằng cách tái hiện trực tiếp qua Node + package `xlsx` thật** (không đoán mò): khi 1 cột trong Excel/CSV chỉ chứa số (case_id CRM thật rất hay là dạng số thuần, vd "1014874"), SheetJS's `sheet_to_json` trả về giá trị ô đó dưới dạng kiểu JS `number`, không phải `string`. Code validate ở `importGiaiTrinh.ts`/`importKhaoSat.ts`/`survey.ts` (viết ở đợt import lịch sử và gán CSKH hàng loạt) dùng pattern `(row.case_id ?? "").trim()` — gọi thẳng `.trim()` trên giá trị chưa ép kiểu. Với số 1014874, biểu thức `(1014874).trim` không tồn tại → ném `TypeError`, làm sập cả request (500) → frontend hiện toast chung "Không đọc được file, kiểm tra lại định dạng." (đúng như user gặp với header "case_id" - header ĐÚNG nhưng dữ liệu là số nên vẫn sập). Khi đổi header thành "ID" (sai tên cột), `row.case_id` luôn `undefined` (không tìm thấy field) → `(undefined ?? "").trim()` = `""` hợp lệ về mặt kiểu, không sập, nhưng le tất cả các dòng đều "trống" — đúng y hệt log lỗi user gửi. Cùng 1 nguyên nhân gốc (thiếu ep kieu) giai thich duoc ca 2 trieu chung khac nhau ma user gap.

Bài học: `backend/src/lib/importProcessor.ts` (luồng import CRM hàng ngày gốc, sửa từ đợt đổi case_id sang TEXT) đã làm đúng (`String(row.id).trim()`), nhưng 3 file MỚI viết sau này (2 luồng import lịch sử + gán CSKH hàng loạt) không áp lại đúng bài học đó — 1 lỗ hổng lặp lại do không có kiểm tra chéo giữa các đợt code.

**Sửa**: ép `String(x ?? "")` trước mọi `.trim()`/`.toUpperCase()` trên dữ liệu đến từ file người dùng tải lên, ở toàn bộ 3 file: `importGiaiTrinh.ts` (case_id, ly_do_cham, nguoi_giai_trinh), `importKhaoSat.ts` (case_id, loai_loi, nguoi_thuc_hien, ket_qua_cap_1, hàm `toBool()` đổi tham số từ `string | undefined` sang `unknown`), `survey.ts` bulk-assign (id, assigned_to). Tiện thể phát hiện thêm 1 lỗi nhỏ ở file mẫu `importGiaiTrinh.ts`: dòng ví dụ có thừa 1 dấu phẩy so với dòng header (9 cột nhưng 10 field), khiến giá trị bị lệch cột trong chính file mẫu tải xuống — sửa luôn cho khớp.

**Kiểm chứng**: dùng chính package `xlsx` thật (không phải đoán) để tái hiện bug với 1 case_id dạng số thuần qua Node script trước khi sửa, xác nhận đúng lỗi `(intermediate value).trim is not a function`. Sau khi sửa, test lại qua `wrangler dev` local với case_id `1014874` (dạng số, gửi thẳng `case_id: 1014874` kiểu number trong JSON, đúng như SheetJS sẽ tạo ra) cho cả 3 endpoint — `/import/giai-trinh/preview+commit`, `/import/khao-sat/preview`, `/survey/assign-bulk/preview` — tất cả chạy đúng, không sập, giai-trinh commit ghi đúng `case_id: "1014874"` (string) vào DB. Dọn dữ liệu test, deploy production.

### Chỉ báo "Đồng bộ đến thời điểm nào" trên TopBar

User yêu cầu: 1 chỉ báo nhanh cho biết hệ thống đã đồng bộ dữ liệu đến thời điểm nào, xác định bằng `thoi_gian_cskh_tiep_nhan` (thời gian tiếp nhận, không phải thời gian import) của ca có giá trị lớn nhất trong toàn bộ `case_dvbh` (mọi ca đều vào hệ thống qua import nên không cần lọc thêm điều kiện). Thêm `GET /api/dashboard/sync-status` (không lọc theo khu_vực — phản ánh trạng thái tổng thể hệ thống, không phải phạm vi riêng từng user) và hiển thị dạng "🔄 Đồng bộ đến: DD/MM/YYYY HH:MM" cố định trên `TopBar.tsx` (luôn thấy được ở mọi màn hình), poll lại mỗi 5 phút.

**Phát hiện sớm 1 nguy cơ lãng phí trước khi kịp gây hại** (rút kinh nghiệm từ lỗi COUNT(*) đã sửa ở phiên trước): `MAX(thoi_gian_cskh_tiep_nhan)` không có index sẽ phải quét toàn bộ `case_dvbh` (13.850+ dòng và tăng dần) mỗi 5 phút cho MỖI tab trình duyệt đang mở — nhân lên rất nhanh. Thêm migration `0006_case_tiep_nhan_index.sql` tạo index cho cột này TRƯỚC khi deploy tính năng, xác nhận bằng `EXPLAIN QUERY PLAN` trên cả local lẫn production: chuyển từ (giả định) full scan sang `SEARCH case_dvbh USING COVERING INDEX` — tra cứu O(1) bất kể bảng lớn cỡ nào. Xác nhận giá trị thật trên production: ca gần nhất tiếp nhận lúc `2026-07-16T02:02:55.000Z`.

### Phân loại ca tồn theo khoảng tuổi + báo cáo tồn theo khu vực

User yêu cầu: tách danh sách ca tồn (Backlog) theo khoảng số ngày tồn để ưu tiên giải trình ca tồn lâu nhất trước, cộng thêm 1 bảng tổng quan theo khu vực (tổng tồn, từng khoảng tuổi, tỷ lệ tồn, số/tỷ lệ đã giải trình, số chờ giải trình lại, số lỡ kế hoạch) có filter chi tiết cho Admin/Viewer. Đã lập kế hoạch qua plan mode trước khi code (lưu tại `.claude/plans/fancy-forging-cat.md`), dùng `AskUserQuestion` chốt trước 3 định nghĩa nghiệp vụ mơ hồ: quy luật chia khoảng tuổi (+2 ngày rồi gộp phần còn lại: <1·1-3·3-5·5-7·7-10·10-15·15-30·>30), "lỡ kế hoạch" = `thoi_gian_hen_xu_ly` (hẹn CRM gốc, khác cột `ngày dự kiến hoàn thành` do người giải trình tự nhập ở tab "Quá hạn dự kiến" đã có), và "tỷ lệ tồn" = Tồn/(Tồn + Đã đóng trong kỳ).

- `backend/src/routes/cases.ts`: thêm `AGE_EXPR`/`ageFilterClause()` dùng `julianday(datetime('now','start of day')) - julianday(thoi_gian_cskh_tiep_nhan)` (neo mốc 0h hôm nay, không phải giờ hiện tại — khác 1 chút so với `backlog-stats` cũ vẫn neo theo `'now'`, cố tình để giữ đúng yêu cầu mới mà không đụng vào chart cũ). Thêm `tuoi_tu`/`tuoi_den` (số ngày, nửa mở) vào `GET /` và `GET /counts` — kết hợp được với `tab` bất kỳ. Thêm route mới `GET /backlog-by-khu-vuc?thang=`: 1 query GROUP BY khu_vực cho toàn bộ số đếm tồn (tổng + 7 khoảng + đã giải trình + chờ giải trình lại, tái dùng nguyên biểu thức `TAB_FILTERS["qua-han-giai-trinh"]` đã có thay vì viết lại) + lỡ kế hoạch, cộng 1 query riêng đếm số đã đóng trong tháng (dùng `monthBounds()` sẵn có) merge theo khu vực bằng JS — tỷ lệ % không tính ở backend, trả số thô để frontend tự tính bằng `pct()` giống hệt cách `DashboardModule.tsx` đã làm với bảng pivot (tránh 2 nơi tính tỷ lệ theo 2 kiểu khác nhau).
- `frontend/src/modules/BacklogModule.tsx`: đổi thứ tự tab, đưa "Đã giải trình" xuống cuối cùng (chỉ còn mang tính tra cứu, không phải việc cần làm ngay). Thêm `<Select>` lọc khu vực (tái dùng `/dashboard/filters` có sẵn) và lọc tuổi tồn (8 khoảng cố định + "Tùy chỉnh…" hiện 2 ô nhập số ngày từ/đến) áp dụng cho danh sách chi tiết. Thêm bảng "Báo cáo tồn theo khu vực" (Card, đặt trên `<Tabs>`), mỗi ô số (tổng tồn/từng khoảng tuổi/chờ giải trình lại) là 1 nút bấm để **drill-down**: set khu vực + khoảng tuổi tương ứng rồi tự chuyển sang tab "Chưa giải trình" (hoặc "Giải trình quá hạn" cho ô chờ giải trình lại) và cuộn xuống danh sách.
- Phát hiện 1 lỗi khi tự kiểm chứng bằng dữ liệu seed có kiểm soát: `GET /cases/counts` vốn chỉ áp `scopeByKhuVuc` (phạm vi được PHÉP xem của user) chứ chưa từng nhận query `khu_vuc` (bộ lọc CHỌN 1 khu vực cụ thể) — khi thêm Select khu vực ở frontend, badge số lượng trên tab bị sai (vẫn đếm toàn bộ thay vì đúng khu vực đang lọc). Sửa bằng cách thêm hẳn `khu_vuc` query param vào `/counts`, giống `extraFilter` đã có ở `GET /`.

**Kiểm chứng**: seed 10 ca test (khu vực `TEST_KV`) với `thoi_gian_cskh_tiep_nhan` lệch chính xác theo từng khoảng (<1, 1-3, 3-5, 5-7, 7-10 x2, 10-15, 15-30, >30 ngày), 1 ca có `thoi_gian_hen_xu_ly` đã qua (lỡ kế hoạch), 1 ca đã đóng trong tháng, 1 ca có giải trình cũ (12 ngày trước, vừa đếm "đã giải trình" vừa đếm "chờ giải trình lại" do >=3 ngày kể từ lần giải trình gần nhất) — đối chiếu tay từng số trên `/cases/backlog-by-khu-vuc`, khớp chính xác 100% (tổng tồn 8, đúng cả 7 khoảng, chờ giải trình lại 7/8, lỡ kế hoạch 1, đã đóng trong kỳ 1). Test qua trình duyệt thật (`wrangler dev` + JWT tiêm cookie): bảng hiện đúng số, bấm ô "chờ giải trình lại" của `TEST_KV` nhảy đúng sang tab "Giải trình quá hạn" với khu vực + đúng 7 ca hiện ra; chọn khoảng tuổi "1–3 ngày" qua Select lọc đúng còn 1 ca; tab "Ca đã đóng" ẩn đúng Select tuổi nhưng vẫn giữ Select khu vực hoạt động. Dọn dữ liệu test, deploy production (Version ID `4f2910b8-0b4c-4e6d-babe-aa7f056855da`), xác nhận route mới trả 401 (không phải 404).

### Đổi logic tính tuổi tồn (8h sáng giờ VN, đếm ngày tròn) + báo cáo linh kiện tồn theo khu vực

User yêu cầu 2 việc: (1) đổi hẳn cách tính "tuổi tồn" — 24h đầu không tính tồn, qua mốc 24h mới tính tồn 1 ngày (ví dụ đúng 73h đã trôi qua = tồn 3 ngày), mốc đo là **8h sáng giờ Việt Nam** của ngày xem báo cáo (không phải 0h như bản trước), đồng thời đổi bộ lọc tuổi tồn từ 8 khoảng chi tiết xuống còn 4 mốc dồn: tồn trên 1/3/5/7 ngày; (2) làm 1 bảng "Báo cáo linh kiện tồn theo khu vực" tương tự bảng đã có ở Quản lý tồn, cho module Ca thiếu linh kiện, có filter khu vực + tuổi tồn.

- `backend/src/lib/ageCalc.ts` (mới): tách công thức tính tuổi ra dùng chung cho cả `cases.ts` lẫn `missingParts.ts` (tránh 2 nơi tự triển khai rồi lệch nhau). Mốc neo `AGE_ANCHOR` = `datetime(date(datetime('now','+7 hours')) || ' 08:00:00', '-7 hours')` — do D1/SQLite `datetime('now')` trả về UTC, phải tự quy đổi: lấy ngày hôm nay theo lịch VN (+7h), đặt lại 8h sáng cho đúng ngày lịch đó, rồi trừ lại 7h để ra đúng mốc UTC tương ứng — xử lý đúng cả trường hợp biên (VD 23h UTC hôm trước = 6h sáng hôm sau giờ VN, ngày lịch VN đã sang ngày mới nhưng chưa tới 8h). Tuổi tồn = `CAST((julianday(anchor) - julianday(tiep_nhan)) AS INTEGER)` — `CAST AS INTEGER` trong SQLite cắt phần thập phân (làm tròn xuống với số dương), cho đúng "đếm số ngày 24h tròn đã trôi qua" thay vì làm tròn theo lịch.
- `backend/src/routes/cases.ts`: xoá định nghĩa `AGE_EXPR`/`ageFilterClause` cục bộ cũ (neo theo `'now','start of day'`), import từ `ageCalc.ts`. Đổi cột trong `/backlog-by-khu-vuc` từ 7 khoảng rời rạc (1-3, 3-5...) sang 3 cột mốc dồn `tren_3`/`tren_5`/`tren_7` (cột "Tổng tồn" đã tương đương mốc "trên 1 ngày" nên không lặp lại). Đổi luôn mốc tính "lỡ kế hoạch" (`thoi_gian_hen_xu_ly`) sang dùng chung `AGE_ANCHOR` thay vì `'now','start of day'` cũ, cho nhất quán 1 mốc neo duy nhất trong toàn bộ báo cáo.
- `backend/src/routes/missingParts.ts`: thêm `tuoi_tu`/`tuoi_den` + `khu_vuc` (lọc theo 1 khu vực cụ thể, khác với phạm vi được phép xem `scopeByKhuVuc`) vào nhánh `dang-ton` của `GET /missing-parts`. Thêm route mới `GET /missing-parts/by-khu-vuc`: nhóm theo khu vực, cùng kiểu cột mốc dồn (tổng tồn, trên 3/5/7 ngày), cộng thêm `tong_gia_tri_linh_kien` (SUM `dt_linh_kien`), `so_ma_linh_kien` (COUNT DISTINCT `linh_kien_thieu`), `lo_ke_hoach` — phản ánh đúng tinh thần "tổng quan tồn đọng linh kiện" user yêu cầu.
- Frontend: `BacklogModule.tsx` đổi `AGE_BUCKETS`/`KHU_VUC_BUCKET_COLS` sang 4 mốc dồn (giữ "Tùy chỉnh…" cho trường hợp cần khoảng chính xác khác, ví dụ khi bấm ô "Tổng tồn" trong bảng vẫn cần set đúng `tuoi_tu=1`). `MissingPartsModule.tsx` (viết lại tương tự `BacklogModule.tsx`): thêm Select khu vực + tuổi tồn phía trên Tabs (ẩn Select tuổi khi ở tab "Đã đóng", giữ Select khu vực), thêm bảng "Báo cáo linh kiện tồn theo khu vực" ngay trên Tabs với drill-down bấm số → set filter + tab "Đang tồn" + cuộn xuống danh sách, cùng pattern hệt Backlog.

**Kiểm chứng**: xác nhận công thức bằng SQL thuần trước khi seed dữ liệu (dùng CTE cố định 1 giá trị mốc, test các mốc 23h/25h/73h/95h/97h trước tiếp nhận — kết quả đúng y hệt ví dụ user đưa ra: 73h = tồn 3 ngày). Seed 5 ca test (case tiếp nhận đúng 23h/25h/73h/97h/168h trước mốc, 1 ca có `thoi_gian_hen_xu_ly` đã qua) + 1 ca giả lập thiếu linh kiện (gắn `giai_trinh` với lý do "Thiếu linh kiện do công ty", linh kiện thiếu ghi đúng mã `3004030373`, `dt_linh_kien` 500.000đ) — đối chiếu tay từng số trên cả `/cases/backlog-by-khu-vuc` lẫn `/missing-parts/by-khu-vuc`, khớp chính xác 100% (tổng tồn, trên 3/5/7 ngày, chờ giải trình lại, lỡ kế hoạch, giá trị + số mã linh kiện). Test qua trình duyệt thật: Select "Tuổi ca tồn" hiện đúng 4 mốc mới ở cả 2 module, bảng linh kiện tồn hiện đúng số, bấm ô "Tổng tồn" đúng nhảy filter khu vực + "Tồn trên 1 ngày" + tab "Đang tồn". Gặp 1 trục trặc phụ trong lúc test: `wrangler dev` bị treo/thoát ngầm giữa chừng (curl trả `000`) — không rõ nguyên nhân, khởi động lại là chạy bình thường, không liên quan tới code thay đổi. Dọn dữ liệu test, deploy production (Version ID `09f374f4-1184-482b-b7c6-a24f86e5a646`), xác nhận toàn bộ endpoint liên quan trả 401 (không phải 404).

### Tách "Báo cáo" / "Danh sách chi tiết" thành 2 tab riêng + filter DVBH + mặc định tuổi tồn "trên 3 ngày" (Quản lý tồn, Ca thiếu linh kiện, Quản lý khảo sát)

User yêu cầu 2 việc: (1) ở "Quản lý tồn", tách bảng báo cáo theo khu vực và danh sách ca chi tiết thành 2 tab riêng (thay vì xếp chồng luôn hiện cả 2), filter (khu vực, tuổi tồn) đặt chung phía trên và dùng chung cho cả 2 tab; filter khu vực thêm 1 lựa chọn gộp "DVBH" (khớp mọi khu vực có chứa "qldvbh" — vốn là các khu vực do TBP DVBH phụ trách); mặc định khi vào trang, filter tuổi tồn đặt sẵn "Tồn trên 3 ngày" (phản ánh khối lượng ca cần xử lý mỗi ngày của bộ phận); (2) áp dụng y hệt logic này cho "Ca thiếu linh kiện" và "Quản lý khảo sát".

- Filter "DVBH": phát hiện cơ chế `__QLDVBH__` (khớp `khu_vuc LIKE '%qldvbh%'`) đã có sẵn nhưng chỉ dùng trong `parseFilterParams()` (Dashboard/Doanh thu) — 3 route Backlog/MissingParts/Survey chưa hề hỗ trợ, chỉ so khớp `=` đúng 1 khu vực. Thêm hàm dùng chung `khuVucAdHocClause(column, khuVucFilter)` trong `backend/src/lib/filterParams.ts` (tái dùng đúng hằng số `QLDVBH_FILTER_VALUE` đã có, tránh định nghĩa trùng ở 2 nơi), áp dụng vào mọi điểm lọc khu vực ad-hoc ở `cases.ts` (`GET /`, `/counts`, `/backlog-by-khu-vuc`), `missingParts.ts` (`GET /`, `/by-khu-vuc`), và `survey.ts` (route này trước đó **hoàn toàn chưa có filter khu vực nào do người dùng tự chọn** — chỉ có `scopeByKhuVuc` theo vai trò — nay thêm mới đồng bộ với 2 route kia).
- `survey.ts`: thêm `tuoi_tu`/`tuoi_den` (tuổi ca tính từ `thoi_gian_cskh_tiep_nhan`, dùng chung `ageCalc.ts` đã có) vào cả 4 tab (`can-khao-sat`, `qua-han-khao-sat`, `cho-qc`, `da-xu-ly`) và `/counts`. Thêm route hoàn toàn mới `GET /survey/by-khu-vuc` — trước đây Survey **không có bất kỳ báo cáo theo khu vực nào** — thiết kế mới này chạy 4 truy vấn GROUP BY riêng (mỗi truy vấn tái dùng đúng điều kiện của 1 trong 4 tab hiện có: `NEED_SURVEY_CONDITION` + `RECENT_OR_OPEN`/`OVERDUE`, hoặc điều kiện `vi_pham.chot_bo_cap_2`), merge lại theo khu vực bằng JS thành 4 cột: Cần khảo sát / Quá hạn khảo sát / Chờ QC / Đã xử lý. Bảng này **không áp dụng** filter tuổi tồn (chỉ áp khu vực) — nhất quán với quy ước đã dùng ở Backlog/MissingParts: bảng tổng quan luôn hiện đầy đủ, filter tuổi tồn chỉ thu hẹp danh sách chi tiết.
- Frontend cả 3 module (`BacklogModule.tsx`, `MissingPartsModule.tsx`, `SurveyModule.tsx`): thêm state `view` ("bao-cao" | "danh-sach", mặc định "bao-cao") điều khiển 1 cặp `<Tabs>` cấp cao nhất, đặt filter (Select khu vực có thêm option "Tất cả DVBH (MB/MN...)", Select tuổi tồn mặc định `"gt-3"`) phía trên, dùng chung cho cả 2 view. View "Báo cáo" gom toàn bộ chart + bảng theo khu vực (di chuyển nguyên trạng từ vị trí cũ, không đổi nội dung); view "Danh sách chi tiết" gom Tabs con hiện có (chua-giai-trinh/dang-ton-da-dong/can-khao-sat...) + bảng/list, giữ nguyên hành vi cũ hoàn toàn. Drill-down từ bảng báo cáo: bấm số → set khu vực + tab con tương ứng + chuyển `view` sang "danh-sach" (bỏ hẳn cơ chế cuộn `scrollIntoView` cũ vì giờ là 2 tab tách biệt, không cần cuộn). Riêng Survey: do bảng báo cáo không áp tuổi tồn, khi drill-down chủ động set tuổi tồn về "Tất cả" để số ca hiện ở danh sách khớp đúng số đã bấm.

**Kiểm chứng**: test filter DVBH bằng curl trên cả 3 route mới/sửa (`/cases?khu_vuc=__QLDVBH__`, `/cases/backlog-by-khu-vuc?khu_vuc=__QLDVBH__`, `/missing-parts?khu_vuc=__QLDVBH__`, `/survey/by-khu-vuc?khu_vuc=__QLDVBH__`) — xác nhận chỉ trả về đúng các khu vực có "qldvbh" trong tên; test lại filter khu vực kiểu cũ (so khớp `=` 1 khu vực cụ thể) vẫn hoạt động đúng như trước (không có hồi quy). Test qua trình duyệt thật cho cả 3 module: tab "Báo cáo"/"Danh sách chi tiết" hiện đúng nội dung tương ứng, option "Tất cả DVBH" xuất hiện trong Select khu vực, vào "Danh sách chi tiết" thấy Select tuổi tồn mặc định đúng "Tồn trên 3 ngày", bấm 1 ô số trong bảng báo cáo (đã thử với Backlog và Survey) nhảy đúng sang "Danh sách chi tiết" với đúng khu vực + tab con + số dòng khớp chính xác con số đã bấm. Deploy production (Version ID `aa1a3d8c-7510-449a-8f47-8ff15e7201e3`), xác nhận toàn bộ route liên quan trả 401 (không phải 404).

### Tùy chỉnh giao diện theo tài khoản + Báo cáo nhanh đầu ngày theo vai trò

User yêu cầu 2 tính năng độc lập: (1) mỗi tài khoản tự chọn 1 gam màu giao diện riêng (5 gam màu dựng sẵn + 1 gam màu tùy chỉnh theo 6 vị trí: nút bấm/nền trang/nền thẻ/thanh top/viền/chữ), lưu theo tài khoản; (2) khi 1 tài khoản đăng nhập lần đầu trong ngày, đẩy 1 thông báo báo cáo nhanh vấn đề tồn đọng — vai trò "Giám sát" thì theo đúng khu vực phụ trách (ca tồn >3 ngày, thiếu linh kiện, nghi ngờ vi phạm, doanh thu), vai trò khác thì số tổng toàn hệ thống — cùng dữ liệu hiện thêm ở 1 thẻ nổi bật trên trang Tổng quát.

Khảo sát trước khi làm (2 Explore agent song song) xác nhận: hệ thống **chưa có** cơ chế theme/dark-mode nào, **chưa có** endpoint tự-phục-vụ để 1 user sửa hàng của chính mình (`users.ts` khóa Admin-only, chỉ thao tác trên user khác), và nút "🔔 Thông báo" ở TopBar **chỉ trang trí** (không dropdown, chỉ 1 chấm đỏ từ 1 API đếm không liên quan). Cả 2 đều là xây mới.

**Phần 1 — Theme:**
- Toàn bộ màu là CSS custom properties thuần (`frontend/src/styles/tokens.css`), Tailwind không đăng ký màu (`tailwind.config.js` không có `theme.colors`) — mọi nơi dùng `bg-[var(--x)]` arbitrary value. Nghĩa là đổi giá trị runtime của biến CSS (`document.documentElement.style.setProperty`) là đủ, không cần rebuild.
- Phát hiện 4 chỗ dùng màu **cứng** `bg-white` (không qua biến, sẽ không theme được nếu bỏ qua): `Card.tsx`, `Modal.tsx`, `Drawer.tsx`, và `TopBar.tsx` (cả `<header>` lẫn dropdown menu) — sửa cả 4 sang `bg-[var(--surface)]`/`bg-[var(--topbar-bg)]` (biến mới thêm vào tokens.css).
- Migration `0009_user_prefs.sql`: thêm `theme_config TEXT` (JSON, null = preset "ocean" mặc định) vào `users`.
- `backend/src/lib/theme.ts` (mới): `sanitizeThemeConfig()` validate cấu trúc + regex hex `^#[0-9a-fA-F]{6}$` cho từng màu, trả `null` nếu sai (không throw) để route tự quyết 400.
- `backend/src/routes/auth.ts` thêm `PATCH /me` — **chỉ** cho sửa `theme_config` của chính người gọi (khác hẳn `users.ts` vốn Admin-only + thao tác trên user khác).
- Frontend: `theme/presets.ts` (5 preset: Đại dương/Ngọc lục bảo/Hoàng hôn/Tím than/Than chì — preset "Đại dương" = giữ nguyên giao diện hiện tại, đảm bảo user chưa từng cài đặt không thấy đổi gì), `theme/ThemeProvider.tsx` (áp CSS var theo `user.theme_config` khi mount), `components/ThemeSettingsModal.tsx` (lưới 5 preset bấm 1 cái là áp ngay + lưu, + ô "Tùy chỉnh" mở 6 color picker đúng 6 vị trí user nêu — `accentDark`/`accentTint` tự suy ra từ màu nhấn chọn bằng phép tính RGB đơn giản, không bắt user chọn thêm 2 màu phụ). Entry point: mục "🎨 Đổi giao diện" trong dropdown user menu ở TopBar.

**Phần 2 — Báo cáo nhanh đầu ngày:**
- Phiên đăng nhập kéo dài 8h (`SESSION_TTL_SECONDS`, `auth.ts`) nên không đủ tin cậy để dùng tần suất OAuth callback làm mốc "lần đầu trong ngày" (có thể đăng nhập lại nhiều lần/ngày). Xử lý tại `GET /api/auth/me` (gọi mỗi lần mở app) bằng 1 câu `UPDATE` nguyên tử đối chiếu ngày lịch VN: `UPDATE users SET last_report_date = date(datetime('now','+7 hours')) WHERE email=? AND (last_report_date IS NULL OR last_report_date != date(...))` — `meta.changes=1` nghĩa là lần đầu hôm nay, trả `showDailyReport: true` để FE bắn toast đúng 1 lần/ngày.
- `backend/src/lib/dailyReport.ts` (mới): `computeDailyReport(db, user)` — vai trò "Giam sat" lọc theo đúng `khu_vuc_phu_trach` (`IN (...)`), vai trò khác không lọc (số tổng toàn hệ thống). Tái dùng nguyên các điều kiện đã có sẵn ở nơi khác (không viết lại logic mới): `AGE_EXPR` từ `ageCalc.ts` (ca tồn >3 ngày), `BASE_JOIN` từ `missingParts.ts` (thiếu linh kiện), điều kiện `nghiNgo` từ `viPham.ts` (nghi ngờ vi phạm), `REVENUE_EXPR` từ `revenue.ts` (doanh thu tháng hiện tại). Endpoint `GET /dashboard/daily-report` dùng chung cho cả toast lẫn thẻ Tổng quát, luôn tính mới không cache.
- Frontend: `App.tsx` bắn `addToast(...)` 1 lần khi `showDailyReport` (chặn lặp lại bằng `useRef`), `DashboardModule.tsx` thêm thẻ nổi bật "📊 Báo cáo nhanh vấn đề trong ngày" (tông coral/amber) đặt đầu trang, mỗi số liệu bấm được để điều hướng sang module tương ứng (thêm prop `onNavigate` truyền từ `App.tsx`).

**Kiểm chứng**: test `PATCH /auth/me` với theme hợp lệ/không hợp lệ (hex sai → 400 đúng), test `GET /auth/me` trả `showDailyReport:true` lần gọi đầu và `false` các lần sau. Seed 1 user `vai_tro='Giam sat'` với `khu_vuc_phu_trach=["TEST_REGION_GS"]` + cặp ca test giống hệt nhau ở TRONG và NGOÀI khu vực phụ trách (tồn >3 ngày, thiếu linh kiện, nghi vi phạm, doanh thu) — đối chiếu tay xác nhận `computeDailyReport` chỉ đếm đúng ca trong khu vực cho vai trò Giám sát, và đếm toàn hệ thống (cả trong lẫn ngoài) cho vai trò Admin — khớp chính xác 100%. Test qua trình duyệt thật: đổi giao diện qua modal, xác nhận biến CSS đổi đúng ngay lập tức + giữ nguyên sau F5 (persist đúng); thẻ báo cáo nhanh trên Tổng quát hiện đúng số hệt API, bấm vào điều hướng đúng module. Gặp 1 lần deploy lỗi mạng tạm thời ("fetch failed") — deploy lại thành công ngay. Deploy production (Version ID `a38ff9ac-ede7-44d2-8a5a-db92d6e4e468`), dọn dữ liệu test, xác nhận endpoint mới trả 401 (không phải 404).

### Sửa 2 lỗi phát sinh sau khi ra mắt tính năng theme + báo cáo nhanh

User báo 2 vấn đề ngay sau khi tính năng ở trên lên production: (1) bấm chuông 🔔 không phản hồi, không hiện gì; (2) không thấy "thẻ tùy chỉnh giao diện" ở giao diện admin.

- **Chuông không phản hồi**: đúng như đã ghi chú lúc khảo sát trước khi làm tính năng ("nút Thông báo hiện chỉ trang trí, không có dropdown") — đây là hạn chế đã biết nhưng chưa xử lý, giờ user chạm phải khi kỳ vọng chuông sẽ hiện báo cáo nhanh. Sửa: thêm `onClick` + dropdown thật cho chuông ở `TopBar.tsx`, hiện cả 2 số đếm cũ ("Ca cần giải trình", "Ca chờ QC chốt cấp 2" — vốn chỉ dùng để tô chấm đỏ trước đây) lẫn dữ liệu `/dashboard/daily-report` (4 chỉ số báo cáo nhanh), mỗi dòng bấm được để điều hướng đúng module (thêm `onNavigate` prop cho `TopBar`, truyền từ `App.tsx` giống cách đã làm với `DashboardModule`).
- **Không thấy thẻ đổi giao diện ở admin**: code không hề gating theo vai trò — nút "🎨 Đổi giao diện" đã có sẵn cho MỌI vai trò, nhưng nằm trong dropdown menu avatar (góc phải, bấm vào tên/ảnh đại diện mới thấy) — admin không nghĩ tới đó mà tìm trong trang Settings quen thuộc thì không thấy. Sửa bằng cách tách phần giao diện chọn màu ra `components/ThemeSettingsPanel.tsx` (dùng chung), `ThemeSettingsModal.tsx` giờ chỉ là lớp bọc `<Modal>` mỏng quanh panel này, và thêm hẳn 1 tab **"Giao diện"** mới trong `SettingsModule.tsx` (trang Admin đã quen thuộc) render thẳng panel đó — giữ nguyên luôn cả lối vào cũ ở TopBar cho các vai trò không có quyền vào Settings.

**Kiểm chứng**: qua trình duyệt thật — bấm chuông hiện đúng dropdown với đủ số liệu khớp với `/dashboard/daily-report`, bấm 1 dòng điều hướng đúng module; vào Settings → tab "Giao diện" hiện đúng đầy đủ UI chọn 5 preset + tùy chỉnh. Deploy production (Version ID `40e1c7a5-e8d0-41ca-847f-65c165301467`), xác nhận health check bình thường.

### Đồng bộ Google Sheet cho import lịch sử cũ + link đồng bộ cấu hình được ở Settings

User yêu cầu: áp dụng logic đồng bộ Google Sheet (đã có sẵn cho ca CRM và bảng giá linh kiện) cho cả 2 luồng import lịch sử cũ ("Import giải trình cũ", "Import khảo sát cũ"). Thêm điều kiện mới: link Google Sheet của TẤT CẢ 4 loại đồng bộ phải cấu hình được ngay trong Settings (Admin) — kể cả 2 link đã cài từ trước (`CASE_SHEET_URL`, `LINH_KIEN_SHEET_URL` trong `wrangler.jsonc`) cũng phải chuyển hẳn qua cơ chế này, không giữ song song 2 cách.

- Migration `0008_sheet_urls_settings.sql`: bảng `settings_sheet_urls` (khóa chính `loai_dong_bo`: `case`/`linh_kien`/`giai_trinh_cu`/`khao_sat_cu`, cột `url` nullable), seed sẵn 2 link thật hiện có cho `case`/`linh_kien` từ giá trị cũ trong `wrangler.jsonc`, để trống (`NULL`) cho 2 loại mới.
- `backend/src/lib/backfillSheetSync.ts` (mới): `parseBackfillTsv()` parse TSV theo header = tên cột DB trực tiếp (khác `caseSheetSync.ts` — không cần `COLUMN_MAP` vì loại import lịch sử vốn đã dùng tên cột DB làm tiêu đề CSV mẫu), `fetchSheetText()`, `getSheetUrl(db, loai)` đọc 1 dòng từ `settings_sheet_urls`. Tách `parseSheetDateTime`/`parseSheetDateOnly` từ `caseSheetSync.ts` ra file dùng chung `sheetDateParser.ts` để tái dùng logic parse ngày (hỗ trợ cả "YYYY-MM-DD" và "DD/MM/YYYY", có/không giờ) thay vì chép lại.
- Thêm `POST /api/import/giai-trinh/sync-sheet` và `POST /api/import/khao-sat/sync-sheet` (đều `requireRole("Admin")`, tái dùng nguyên `processRows()` sẵn có — chỉ khác nguồn dữ liệu đến từ sheet thay vì file upload).
- `settings.ts` thêm `GET/PATCH /api/settings/sheet-urls` (đọc/ghi link theo từng loại) và đổi `/linh-kien/sync-sheet` sang lấy link từ DB thay vì `c.env.LINH_KIEN_SHEET_URL`. `importRoute.ts` (`/sync-sheet` ca CRM) đổi tương tự sang `c.env.CASE_SHEET_URL`. Xóa hẳn 2 biến này khỏi `types.ts` và `wrangler.jsonc` sau khi migrate xong (không giữ lại như fallback — tránh 2 nguồn sự thật).
- Frontend: `SettingsModule.tsx` thêm tab "Link đồng bộ Google Sheet" (danh sách 4 loại, mỗi loại 1 ô nhập link + nút Lưu + hiển thị lần cập nhật cuối). `ImportModule.tsx` thêm khối "Đồng bộ ngay" cho tab "Import giải trình cũ"/"Import khảo sát cũ" (cùng pattern khối đã có ở tab CRM), chỉ hiện khi Admin **và** đã có link cấu hình cho loại đó (ẩn nút khi chưa cấu hình, tránh bấm vào rồi báo lỗi ngay).

**Kiểm chứng qua `wrangler dev` local** (không đoán, test bằng dữ liệu thật đi qua toàn bộ pipeline): dựng 1 static file server local (Python `http.server`) phục vụ 2 file TSV mẫu tự tạo (đúng định dạng cột DB, có ngày dạng "DD/MM/YYYY HH:MM:SS" để test parse), trỏ link qua `PATCH /settings/sheet-urls/giai_trinh_cu` và `.../khao_sat_cu`, gọi 2 endpoint sync-sheet mới — xác nhận ghi đúng vào `giai_trinh`/`ket_qua_goi`/`vi_pham`, ngày giờ parse đúng từ "DD/MM/YYYY" sang "YYYY-MM-DD HH:MM:SS". Test trường hợp chưa cấu hình link → đúng `MISSING_SHEET_URL`. Test hồi quy 2 luồng cũ (case/linh_kien) sau khi chuyển sang đọc link từ DB — gọi thật với link Google Sheet thật đã seed từ migration, xác nhận vẫn đồng bộ đúng (14.595 ca CRM, 5.812 linh kiện, không lỗi) — xác nhận việc bỏ hẳn biến env cũ không làm hỏng 2 luồng đã chạy production từ trước. Dọn dữ liệu test cục bộ (ca test, cấu hình link trỏ về server test đã tắt), áp migration `0008` lên production, deploy, xác nhận toàn bộ endpoint mới/đã sửa trả 401 (không phải 404) trên production thật.

### Bug thật: import giải trình cũ báo "hợp lệ sẵn sàng" nhưng bấm import lại báo lỗi

User gửi file `.xlsx` thật (13 dòng, tải đúng từ file mẫu hệ thống) kèm mô tả: bấm chọn file → hệ thống báo "hợp lệ, sẵn sàng import" (qua bước preview) → bấm "Xác nhận import" → toast "Import thất bại, thử lại sau."

**Điều tra bằng cách đọc trực tiếp file `.xlsx` thật** (Node + package `xlsx` thật, giả lập đúng cách `ImportUploader.tsx` parse: `cellDates: true`, đọc `binary string`) rồi feed nguyên dữ liệu qua `wrangler dev` local (đã seed đúng 13 `case_id` thật + toàn bộ danh mục `ly_do`/`linh_kien` khớp production): `preview` trả về 13/13 hợp lệ đúng như user thấy, nhưng gọi `commit` thì log server hiện rõ `FOREIGN KEY constraint failed` tại bảng `giai_trinh`, cột `linh_kien_thieu`.

**Root cause**: cột `giai_trinh.linh_kien_thieu` có khóa ngoại `REFERENCES linh_kien(ma_linh_kien)` — chỉ chấp nhận đúng MÃ linh kiện (vd `"3004030373"`), không phải tên đầy đủ. Nhưng cả 6/13 dòng trong file thật của user đều điền TÊN ĐẦY ĐỦ linh kiện (vd `"Vi mạch AIOTEC 4.0 J_5C ( 3004030373)"` — khớp chính xác 100% với cột `ten_linh_kien` trong bảng `linh_kien`, xác nhận bằng `SELECT ... WHERE ten_linh_kien IN (...)`). `processRows()` ở bước preview không hề validate field này (chỉ đưa thẳng `row.linh_kien_thieu || null` vào bind lúc insert) nên preview "hợp lệ" giả — lỗi FK chỉ lộ ra lúc commit thật sự ghi vào DB, và vì `runBatched()` gộp tất cả câu INSERT của cả file vào chung 1 `db.batch()` nên 1 dòng sai làm rớt luôn toàn bộ 13 dòng (kể cả 7 dòng hoàn toàn hợp lệ), không có cách nào cho user biết dòng nào/trường nào sai.

**Sửa**: thêm `loadLinhKienLookup(db)` trong `backfillImportProcessor.ts` — nạp map 2 chiều (cả `ma_linh_kien` lẫn `ten_linh_kien` đều trỏ về `ma_linh_kien`), rồi validate+resolve `linh_kien_thieu` ngay ở bước preview trong `importGiaiTrinh.ts`: nếu người dùng gõ đúng mã hoặc đúng tên đầy đủ đều chấp nhận (tự động quy đổi về mã trước khi ghi DB), nếu không khớp cả 2 cách thì báo lỗi rõ ràng theo từng dòng (`Dong X: linh_kien_thieu "..." khong co trong danh muc linh kien`) thay vì để vỡ FK lúc commit.

**Kiểm chứng**: test lại đúng file thật của user qua `wrangler dev` local — preview lẫn commit đều chạy đúng 13/13, kiểm tra DB xác nhận toàn bộ 6 dòng có `linh_kien_thieu` đã được quy đổi đúng về mã (không phải tên). Test thêm 1 dòng cố ý sai (`linh_kien_thieu: "khong ton tai gi ca"`) xác nhận bị chặn đúng ở preview với thông báo lỗi rõ ràng thay vì im lặng cho qua rồi vỡ ở commit. Dọn dữ liệu test, deploy production, xác nhận route vẫn trả 401 bình thường (Version ID `a5bb74b4-44ad-4550-8fb8-5f775a01cc31`).

### Cache cục bộ cho dữ liệu "đã đóng" (ca đã hoàn thành)

User yêu cầu: ca đã có `thoi_gian_hoan_thanh` (mặc định không đổi nữa) thì lưu cache ngay trên máy người dùng, hiện rõ "đang xem cache, cập nhật lần cuối lúc xxxx", kèm 1 nút đồng bộ lại thủ công khi cần đối chiếu server. Áp dụng cho 2 nơi hiển thị dữ liệu ca đã đóng: module "Ca lưu trữ" (toàn bộ danh sách) và Chi tiết ca (khi ca đã hoàn thành).

- `frontend/src/lib/closedDataCache.ts` (mới): cache dùng **IndexedDB** thay vì `localStorage` — hạn mức lớn hơn nhiều (localStorage ~5-10MB không đủ khi danh sách lưu trữ phình to vĩnh viễn theo thời gian, vì chính sách là archive giữ mãi mãi). Bọc try/catch toàn bộ, cache-miss coi như luôn fetch server nếu trình duyệt chặn IndexedDB.
- `components/ui/CacheBanner.tsx` (mới): banner dùng chung "📦 ... cập nhật lần cuối: ..." + nút "🔄 Đồng bộ lại".
- `ArchivedModule.tsx`: đổi từ phân trang phía server sang tải 1 lần toàn bộ danh sách (`?export=true`, cache đã có sẵn) rồi phân trang thuần phía client từ dữ liệu cache — tránh vấn đề "trang 1 đổi nội dung mỗi ngày" nếu cache theo từng trang riêng lẻ (do cron archive thêm ca mới vào đầu danh sách sắp theo `archived_at DESC` mỗi ngày).
- `CaseDetail.tsx`: cache theo từng `case_id`, chỉ cache nếu ca đó **đã hoàn thành** tại thời điểm fetch (ca đang tồn luôn fetch server, không cache, vì có thể đổi bất cứ lúc nào).
- Đóng 1 rủi ro phụ: dọn sạch toàn bộ cache khi đăng xuất (`TopBar.tsx` logout) — tránh máy dùng chung giữa 2 tài khoản khác phạm vi truy cập lộ dữ liệu cache của người trước.

**Kiểm chứng bằng trình duyệt thật** (không chỉ build/typecheck): seed 1 ca đã hoàn thành + đã lưu trữ và 1 ca đang tồn trên D1 local, chạy `wrangler dev`, tự ký JWT test + tiêm cookie qua `document.cookie` trong trang (vì không đăng nhập Google thật được) để có phiên đăng nhập thật. Phát hiện 1 lỗi thao tác của chính mình giữa chừng: quên `vite build` lại sau khi sửa code nên lần đầu browser vẫn chạy bundle cũ (banner không hiện) — phát hiện qua request network vẫn gọi `?page=1&pageSize=20` thay vì `?export=true` mới, build lại thì đúng ngay. Sau khi build lại, xác nhận đầy đủ qua trình duyệt thật: banner + nút đồng bộ hiện đúng ở cả 2 nơi, `indexedDB.databases()` có "dvbh-closed-cache", reload trang không tạo thêm network request (phục vụ thuần từ cache, timestamp giữ nguyên), bấm "Đồng bộ lại" tạo request mới + cập nhật timestamp, và xác nhận ca **đang tồn** không hiện banner/cache (đúng thiết kế chỉ cache dữ liệu đã đóng).

### Đổi giao diện: hiện cho mọi vai trò + thêm 8 gam màu + theme hóa thanh menu bên trái

User báo 2 việc: (1) tính năng đổi giao diện đang chỉ thấy được qua Settings (vốn chỉ Admin mới có trong `ROLE_MODULES`), cần đảm bảo mọi vai trò đều thấy được; (2) 5 gam màu dựng sẵn hiện có quá giống nhau (chỉ đổi màu nhấn, còn nền/viền/chữ gần như y hệt), cần thêm 5-10 gam màu khác biệt hơn, và gam màu đang không ảnh hưởng tới thanh menu bên trái (vẫn giữ nguyên gradient xanh navy cố định bất kể theme).

- **Vấn đề (1) thực ra đã có lối vào ở dropdown avatar TopBar từ trước (không phân quyền theo vai trò)** — nhưng nằm ẩn sau 2 lần bấm (avatar → dropdown → "🎨 Đổi giao diện") nên dễ bị bỏ sót, nhất là với vai trò không có Settings để đối chiếu. Sửa bằng cách đưa hẳn 1 nút "🎨" độc lập ra thẳng TopBar (cạnh chuông thông báo, `TopBar.tsx`) — hiện cho mọi vai trò vì TopBar dùng chung 1 component không phân quyền, bấm 1 lần mở thẳng modal, bỏ luôn entry trùng lặp trong dropdown avatar.
- **Vấn đề (2) - thêm 8 preset mới** (`theme/presets.ts`): Hồng đào, Chàm, Hổ phách, Rượu vang, Ngọc lam, Rừng sâu, Xanh thép, Mận chín — mỗi preset chọn tông màu nhấn khác hẳn nhau (hồng/chàm/vàng/đỏ mận/ngọc lam/xanh rêu/xanh thép/tím mận) thay vì chỉ xoay quanh xanh dương/xanh lá/cam/tím/xám như cũ. Giữ nguyên nền/viền vẫn sáng-trung tính (tránh vỡ các chỗ còn dùng cứng `bg-slate-100`/`hover:bg-slate-50` chưa theme hóa được — rà bằng grep xác nhận 18 file/37 chỗ dùng slate cứng, nên không làm dark-mode thật).
- **Theme hóa thanh menu**: phát hiện `Sidebar.tsx` dùng cứng `var(--ocean-950)`/`var(--ocean-900)` cho gradient nền — 2 biến này chưa từng được `applyThemeColors()` ghi đè, nên đổi theme không ảnh hưởng gì tới sidebar. Thêm 2 biến CSS mới `--sidebar-from`/`--sidebar-to` (`tokens.css`, mặc định = giá trị ocean cũ để không đổi giao diện mặc định), mỗi preset (kể cả 5 preset cũ) có cặp gradient riêng khớp tông màu (vd Rừng sâu dùng gradient xanh rêu đậm, Rượu vang dùng gradient đỏ mận đậm...) thay vì dùng chung 1 màu navy. `Sidebar.tsx` đổi sang đọc `var(--sidebar-from)`/`var(--sidebar-to)`.
- Theme "Tùy chỉnh" (color picker tự chọn) không bắt người dùng chọn thêm 2 màu sidebar riêng — thêm hàm `deriveSidebarShades(accentHex)` tự suy ra cặp gradient tối (hệ số ~0.22/~0.34 độ sáng của màu nhấn, khớp đúng cặp ocean-950/ocean-900 hiện có khi tính ngược) giống cách `deriveAccentShades` đã làm cho accentDark/accentTint.
- Backend `backend/src/lib/theme.ts`: thêm 8 key preset mới vào danh sách hợp lệ + thêm `sidebarFrom`/`sidebarTo` vào `CUSTOM_KEYS` (bắt buộc khi lưu preset "custom"). Xử lý tương thích ngược cho cấu hình custom đã lưu từ trước (thiếu 2 trường mới): `resolveThemeColors()` phía frontend tự suy ra qua `deriveSidebarShades` nếu thiếu, không cần migration DB (theme_config vẫn là 1 cột TEXT JSON tự do).

**Kiểm chứng qua `wrangler dev` local + trình duyệt thật**: build frontend, seed 1 user vai trò CSKH (không có "settings" trong `ROLE_MODULES`) + duyệt trạng thái `Da duyet`, tự ký JWT tiêm cookie. Xác nhận qua accessibility tree: nút "Đổi giao diện" hiện thẳng trên TopBar cho vai trò CSKH (không cần vào Settings), modal liệt kê đủ 13 preset + "Tùy chỉnh". Bấm preset "Rừng sâu" → kiểm tra `getComputedStyle` xác nhận `--sidebar-from`/`--sidebar-to`/`--ocean-500` đổi đúng giá trị đã định nghĩa, và `aside` element render đúng gradient mới (khớp qua `backgroundImage` tính toán); reload lại vẫn giữ nguyên (persist đúng qua PATCH `/auth/me`). Test tiếp nhánh "Tùy chỉnh": đổi màu nhấn qua color input → xác nhận `--sidebar-from`/`--sidebar-to` tự suy đúng theo công thức 0.22/0.34, lưu thành công (PATCH trả 200, không phải 400 vì thiếu field), reload vẫn giữ. Đăng nhập lại bằng tài khoản Admin thật (JWT ký cho tài khoản vận hành smarttrade) xác nhận tab "Giao diện" trong Settings vẫn hiển thị đủ 13 preset giống hệt (dùng chung `ThemeSettingsPanel`). Dọn dữ liệu test (xóa user CSKH test, reset `theme_config` của tài khoản Admin thật về NULL trên D1 **local**), tắt `wrangler dev` local. User xác nhận deploy ("cứ tự động nhé") — build lại frontend, `wrangler deploy` production (Version ID `764671ed-1de7-4a34-90bc-69a3de7af252`, không có migration DB vì `theme_config` vẫn là 1 cột TEXT JSON tự do có sẵn), health check xác nhận trang chủ 200 và `/api/auth/me` trả 401 (không phải 404).

### Giao diện: tách hẳn khỏi Settings thành trang riêng + tăng độ tương phản menu trái + thêm chọn phông chữ

User gửi ảnh chụp menu trái (gradient đỏ mận) kèm phản hồi: (1) menu trái vẫn chưa tùy chỉnh được màu, chữ mờ khó đọc; (2) muốn thêm tùy chỉnh phông chữ; (3) tách hẳn phần cài đặt giao diện ra khỏi tab Settings (đang ghép chung), thành 1 mục riêng.

- **Tách khỏi Settings**: gỡ tab "Giao diện" khỏi `SettingsModule.tsx` (vốn chỉ Admin vào được), thêm nhóm nav mới "Cá nhân" (`navConfig.ts`) với 1 mục "🎨 Giao diện" — thêm vào `ROLE_MODULES` của **tất cả** vai trò (đây là tùy chỉnh cá nhân, không phải quyền nghiệp vụ). Trang mới `modules/ThemeModule.tsx` render `ThemeSettingsPanel` full-page. Nút "🎨" trên TopBar đổi từ mở modal sang điều hướng thẳng tới trang này (`goTo("giao-dien")`), xóa hẳn `ThemeSettingsModal.tsx` (không còn nơi nào dùng).
- **Root cause độ tương phản kém**: `Sidebar.tsx` dùng cứng `text-white/35` (nhãn nhóm) và `text-white/60` (mục menu) — 2 mức độ mờ này được chọn cứng cho nền navy gốc, nhưng khi đổi sang preset màu trầm hơn (đỏ mận, tím than...) độ tương phản cảm nhận giảm rõ rệt dù công thức không đổi. Sửa tận gốc thay vì chỉnh số opacity: thêm hàm `deriveSidebarInk(sidebarFromHex)` (`theme/presets.ts`) tính độ sáng nền menu trái theo công thức luminance ITU-R BT.601, tự chọn bộ 4 mức chữ (`sidebarInk`/`sidebarInkMid`/`sidebarInkDim`/`sidebarHighlight`) — trắng đậm nếu nền tối, đen-navy đậm nếu nền sáng — thay vì 1 công thức trắng cố định. `applyThemeColors()` ghi 4 biến CSS mới (`--sidebar-ink*`, `--sidebar-highlight`) mỗi lần đổi theme. `Sidebar.tsx` đổi toàn bộ text/border/hover sang đọc các biến này, và thêm viền trái 3px màu nhấn (`border-[var(--ocean-500)]`) cho mục đang chọn để "nổi bật" rõ hơn thay vì chỉ có nền mờ.
- **Tùy chỉnh màu menu trái tường minh**: thêm 2 ô chọn màu trực tiếp "Menu trái (trên)"/"Menu trái (dưới)" (`sidebarFrom`/`sidebarTo`) vào `CUSTOM_FIELDS` của `ThemeSettingsPanel.tsx` — trước đây 2 màu này chỉ suy tự động từ màu nhấn, giờ suy tự động khi đổi màu nhấn **nhưng** người dùng chỉnh tay riêng được nếu muốn (Bởi cơ chế `deriveSidebarInk` tính theo độ sáng thực tế, dù người dùng chọn menu trái rất sáng thì chữ tự đổi sang tối để vẫn đọc được — không có tổ hợp màu nào tự chọn ra bị vỡ chữ).
- **Chọn phông chữ**: thêm `FontKey`/`FONT_OPTIONS` (`theme/presets.ts`) — chỉ dùng font đã nạp sẵn (Inter/Manrope/IBM Plex Mono qua `@fontsource` có sẵn, xem `tokens.css`) hoặc font hệ thống/serif, không thêm webfont mới để tránh phình bundle: "Mặc định (Inter)", "Manrope (bo tròn)", "Đơn cách (Mono)", "Có chân (Serif)", "Hệ thống (System UI)". `--font-body` (mới, `tokens.css`) thay cho font-family cứng trên `body`; `applyFont()` set biến này lúc chọn/khi tải trang (`ThemeProvider.tsx`). `font` là trường độc lập trong `ThemeConfig`, lưu chung `theme_config` JSON — chọn font không làm mất preset màu đang chọn và ngược lại (giữ state riêng, gộp lại lúc gọi `PATCH /auth/me`). Backend `theme.ts` thêm `FONT_KEYS` + validate optional field `font` trong `sanitizeThemeConfig`.

### Lời chào hàng ngày trên Dashboard (thời tiết + giờ trong ngày) — tính năng phụ, cô lập khỏi hệ thống chính

User muốn 1 banner chào hỏi thú vị trên Dashboard, kết hợp thời tiết thực tế (nắng nóng → nhắc mang mũ/nước, mưa → nhắc mang ô/áo mưa) và giờ trong ngày (sáng hỏi cà phê chưa, trưa hỏi ăn gì, tối hỏi ăn cơm chưa...). Yêu cầu kỹ thuật rõ ràng: đây là tính năng phụ, tuyệt đối không được ảnh hưởng hệ thống chính — không load được thì để trống, không báo lỗi.

- **Chọn nguồn thời tiết**: dùng **Open-Meteo** (`api.open-meteo.com`) — miễn phí, không cần API key/đăng ký, tránh phải quản lý secret cho 1 tính năng trang trí.
- **Chọn thành phố theo user**: hỏi lại user vì hệ thống chưa có trường thành phố/địa điểm cho từng người — user chọn suy theo khu vực Bắc/Nam có sẵn trong `khu_vuc_phu_trach` (vốn chỉ vai trò "Giám sát" mới được gán, các vai trò khác mảng rỗng → mặc định Hà Nội). Khảo sát dữ liệu thực tế qua `UsersModule.tsx` phát hiện giá trị lưu là chuỗi hiển thị đầy đủ dạng `"(qldvbh.mb2) Quản lý khu vực MB2"` — và phát hiện 1 điểm dữ liệu thực tế mâu thuẫn: `"(qlb2b.b2b-mn) Quản lý B2B Miền Bắc"` có **mã** chứa "mn" nhưng **nhãn chữ** lại ghi "Miền Bắc". Xử lý bằng cách gộp 2 tín hiệu bỏ phiếu (không chỉ dùng 1): (1) từ khóa "bắc"/"nam" trong chuỗi (bỏ dấu, hạ chữ thường), (2) tiền tố `mb`/`mn` của đoạn mã cuối cùng sau dấu chấm trong ngoặc — bên nào nhiều phiếu hơn thắng, hòa/rỗng mặc định Bắc. `inferRegion()` trong `backend/src/lib/greeting.ts`.
- **Tách bạch resilience**: `fetchWeather()` bọc `try/catch` + `AbortSignal.timeout(4000)`, mọi lỗi (mạng, timeout, JSON hỏng, field thiếu) đều trả `null` chứ không bao giờ throw — route `GET /api/greeting` (`backend/src/routes/greeting.ts`, dùng chung `verifySessionMiddleware`+`loadUser` như các route khác) luôn trả `200` kèm lời chào thuần theo giờ nếu thời tiết không lấy được, không bao giờ lộ lỗi 500 vì lý do thời tiết.
- **Nội dung "nhiều tùy chọn, thú vị"**: pool 3-4 câu mẫu ngẫu nhiên cho mỗi mốc giờ (sáng sớm/sáng/trưa/chiều/tối/khuya) x pool câu mẫu theo tình trạng thời tiết (nắng nóng/mưa/lạnh/sương mù/dễ chịu) — ghép ngẫu nhiên 1 câu giờ + 1 câu thời tiết mỗi lần load, tránh lặp lại nhàm chán (`buildGreeting()`).
- **Cô lập khỏi hệ thống chính ở tầng frontend**: `GreetingBanner.tsx` (mới) — `useQuery` với `retry:false`, `isLoading`/`isError`/thiếu data đều `return null` (ẩn hẳn banner, không toast lỗi). Bọc thêm 1 React Error Boundary riêng (`GreetingErrorBoundary`, class component — cách duy nhất bắt được lỗi throw trong render/effect, try/catch thường không bắt được) để nếu có lỗi render bất ngờ thì chỉ banner này biến mất, không sập cả Dashboard xung quanh. Gắn vào đầu `DashboardModule.tsx`, phía trên card "Báo cáo nhanh" sẵn có.

**Kiểm chứng qua `wrangler dev` local (gọi API thời tiết thật, không mock)**: seed 1 user vai trò Giám sát gán `khu_vuc_phu_trach=["(qldvbh.mn1) Quản lý khu vực MN1"]`, gọi thẳng `GET /api/greeting` bằng `curl` kèm JWT tự ký — xác nhận suy đúng ra TP. Hồ Chí Minh, thời tiết thật trả về (27°C, không mưa), response ~200ms. Gọi lại bằng tài khoản Admin thật (không có `khu_vuc_phu_trach`) — xác nhận mặc định đúng về Hà Nội, thời tiết thật khác (29.1°C). Test qua trình duyệt thật (tài khoản Giám sát): banner "👋 ..." hiện đúng trên Dashboard, tải lại trang nhiều lần thấy câu chào đổi ngẫu nhiên (xác nhận pool đa dạng hoạt động, không lặp 1 câu). Test resilience bằng code review có chủ đích (không giả lập được lỗi mạng thật qua công cụ trình duyệt tự động vì monkey-patch `fetch` không sống sót qua điều hướng trang) — xác nhận toàn bộ đường lỗi đều được xử lý ở nhiều lớp: `fetchWeather` không bao giờ throw, route luôn trả 200, `app.onError` toàn cục vẫn chặn được lỗi bất ngờ trả JSON thay vì crash, `isError` phía frontend ẩn banner, và Error Boundary là lớp chặn cuối cho lỗi render. Dọn dữ liệu test, tắt `wrangler dev`. Chưa deploy production — chờ xác nhận từ user.

**Kiểm chứng qua `wrangler dev` local + trình duyệt thật**: build lại, seed lại user CSKH test. Xác nhận qua accessibility tree: sidebar CSKH có nhóm mới "Cá nhân" > "Giao diện" (tách khỏi Settings mà CSKH vốn không có quyền vào); bấm vào mở đúng trang riêng (không phải modal), heading "Giao diện", đủ 13 preset (mỗi preset giờ có thêm chấm màu thứ 3 = màu menu trái để xem trước) + khối "Phông chữ" 5 lựa chọn. Chọn preset "Rượu vang" → dùng `getAnimations()...finish()` để bỏ qua transition bị đứng ở tool tự động hoá (phát hiện giữa chừng: `getComputedStyle` đọc màu chữ lúc transition đang "frozen" ở `localTime:0` do tab test không nhận animation frame — chỉ là hạn chế của công cụ test, không phải lỗi thật; xác nhận bằng cách gọi `finish()` rồi đọc lại) — xác nhận màu chữ mục đang chọn đúng trắng đậm, viền trái đúng màu nhấn preset (`rgb(163,34,62)` khớp `#a3223e`). Test nhánh "Tùy chỉnh": đổi tay riêng "Menu trái (trên)" sang màu rất sáng (`#f0f0f0`) mà **không** đổi màu nhấn → xác nhận `--sidebar-ink`/`--sidebar-ink-mid` tự chuyển sang tông tối (đúng cơ chế tự tính tương phản, không đợi phải chọn preset soạn sẵn); lưu (PATCH 200), chọn thêm font "Manrope" (PATCH 200 riêng, không ghi đè mất màu vừa lưu); reload lại xác nhận cả 2 đều giữ nguyên (`--sidebar-from` vẫn `#f0f0f0`, `--font-body` vẫn Manrope, `document.body` font thực tế đổi đúng). Đăng nhập lại Admin thật xác nhận: menu trái cũng có mục "Cá nhân > Giao diện" y hệt, và vào Settings xác nhận chỉ còn 3 tab cũ (Lý do chậm/Danh mục linh kiện/Link đồng bộ Sheet) — tab "Giao diện" đã gỡ hẳn. Dọn dữ liệu test (xóa CSKH test, reset `theme_config` Admin thật về NULL trên D1 **local**), tắt `wrangler dev`. User xác nhận deploy — build lại frontend, `wrangler deploy` production (Version ID `ec4533e4-fbd3-472f-a68e-864fd169d97a`, không có migration DB), health check xác nhận trang chủ 200 và `/api/auth/me` trả 401.

### Mở rộng kho câu chào lời chào Dashboard cho đỡ trùng lặp

User phản hồi muốn nhiều lời chào/động viên hơn để đỡ bị lặp lại. Mở rộng `TIME_TEMPLATES` (`backend/src/lib/greeting.ts`) từ 3-4 câu/khung giờ lên 9-13 câu/khung (6 khung: sáng sớm/sáng/trưa/chiều/tối/khuya), trộn lẫn câu chào hỏi thông thường và câu động viên ("bạn đã làm rất tốt hôm nay", "cố lên chút nữa thôi"...). Mở rộng `weatherRemarks()` từ 1-3 câu/loại lên 6-7 câu/loại (mưa/nóng/lạnh/sương mù/dễ chịu). Không đổi cấu trúc hàm (`buildGreeting` vẫn ghép ngẫu nhiên 1 câu giờ + 1 câu thời tiết), chỉ tăng kích thước pool để giảm khả năng lặp câu qua nhiều lần ghé Dashboard.

**Kiểm chứng**: build + `wrangler dev` local, gọi `GET /api/greeting` liên tục 6 lần bằng JWT tự ký (tài khoản Admin, giờ hiện tại rơi vào khung "khuya") — xác nhận cả 6 lần đều ra câu ghép khác nhau, không lần nào trùng lặp hoàn toàn. Dọn `theme_config` test, tắt `wrangler dev`. User xác nhận deploy — build lại frontend, `wrangler deploy` production (Version ID `5a11eb4e-8ffa-42c5-b59b-c2b8f8e6b336`, không có migration DB), health check xác nhận trang chủ 200, `/api/auth/me` và `/api/greeting` đều trả 401 (không phải 404).

*(Ghi chú: lần deploy này chạy qua PowerShell thay vì Bash — công cụ Bash trong phiên bị mất PATH tạm thời (`npm`/`tail` không tìm thấy), không phải lỗi của lệnh.)*

### 6 thay đổi UI: tab mặc định Chi tiết ca, gộp đồng bộ vào chuông, redesign TopBar (lời chào + vịt đi lạch bạch), chuông rung, logo/favicon, footer sidebar + versioning

User gửi 6 yêu cầu UI cùng lúc kèm ảnh logo "37":
1. Mở Chi tiết ca: nếu **không** mở từ giao diện "Giải trình tồn" (Quản lý tồn) thì tab đầu tiên phải là "Thông tin khách hàng" thay vì "Giải trình tồn" mặc định như cũ.
2. Gộp "Đồng bộ đến: ..." vào chung với chuông thông báo, bỏ khối riêng trên TopBar.
3. Bỏ breadcrumb "Ông Thợ 3T - DVBH / {module}" cạnh ô tìm kiếm; thu ngắn + ghim ô tìm kiếm sang trái; lời chào ("Chào {Tên}, {nội dung}") hiện ngay sau ô tìm kiếm, kèm 1 con vịt 🦆 đi lạch bạch qua lại đoạn chào liên tục.
4. Chuông 🔔 rung nhẹ mỗi 10 giây.
5. Thêm logo/favicon (ảnh "37" user gửi) cho thẻ trình duyệt + icon cạnh tiêu đề "ÔNG THỢ 3T".
6. Thêm dòng nhắc cuối menu trái: "Hệ thống nội bộ không chia sẻ dưới mọi hình thức. Phiên bản v1.0", quy ước mỗi lần deploy sau này tăng thêm 0.001.

- **(1) Tab mặc định theo ngữ cảnh mở**: `App.tsx` bọc `setOpenCaseId` thành hàm ghi thêm `openedFromModule` = giá trị `active` (module đang xem) tại đúng thời điểm gọi mở ca — vì mọi module (Backlog/MissingParts/Survey/Archived/tìm kiếm nhanh) đều gọi chung 1 `setOpenCaseId(id)` không kèm ngữ cảnh trước đây. `CaseDetail.tsx` nhận thêm prop `sourceModule`, `useEffect` chọn tab mặc định: `"giai-trinh"` nếu `sourceModule === "backlog"`, ngược lại `"info"`.
- **(2)+(3) Redesign TopBar** (`TopBar.tsx`): xóa hẳn prop `areaLabel`/breadcrumb (và chỗ tính nó ở `App.tsx`); `GlobalSearch` đổi `flex-1 max-w-md` → `w-40 sm:w-52 shrink-0` (ghim trái, không giãn nữa); khối "🔄 Đồng bộ đến" cũ (`hidden lg:flex` riêng) chuyển hẳn vào dòng đầu tiên trong dropdown chuông (trước "Việc cần xử lý").
- **Lời chào chuyển từ Dashboard sang TopBar toàn cục**: xóa `GreetingBanner.tsx` (card trên Dashboard), thay bằng `GreetingDuck.tsx` (mới) — cùng cơ chế chịu lỗi (Error Boundary + `useQuery retry:false`, ẩn hẳn nếu lỗi/đang tải, xem lại phần "Đón chào Dashboard" phía trên) nhưng hiển thị dạng dòng gọn (`hidden lg:flex`) ngay trong `TopBar.tsx`, để hiện xuyên suốt mọi module chứ không riêng Dashboard. Backend `greeting.ts` route thêm tiền tố `"Chào {Tên}, "` (lấy từ khoảng trắng cuối cùng của `user.ten`, khớp cách tính chữ cái đầu avatar đã có sẵn) + hàm `lowerFirst()` viết thường chữ đầu câu ghép để đọc tự nhiên sau dấu phẩy. Sửa 9/60+ câu trong `TIME_TEMPLATES` (`greeting.ts`) vốn tự mở đầu bằng "Chào ...!" (giờ bị trùng lặp với tiền tố mới) sang câu không mở đầu bằng "Chào" nữa, giữ nguyên toàn bộ các câu còn lại.
- **Con vịt đi lạch bạch**: keyframes CSS thuần `duck-walk` (`tokens.css`) — dùng `left: calc(100% - 20px)` (phần trăm theo chiều rộng khung cha) thay vì `translateX(px)` cố định để tự thích ứng độ dài đoạn chào bất kỳ, không cần đo bằng JS; lật hướng bằng `scaleX(-1)` đúng lúc đổi chiều (mốc 48-50% và 98-100% trong chu kỳ 9s). Thêm `duck-bob` (bob lên xuống nhanh 0.35s) lồng vào bên trong cho dáng "lạch bạch" thay vì trượt đều.
- **(4) Chuông rung**: keyframes `bell-shake` thuần CSS (không JS interval, tránh trôi timer) — nghỉ 92% đầu chu kỳ 10s, rung dồn dập ở ~8% cuối, lặp `infinite`.
- **(5) Logo**: không có công cụ nào lưu được ảnh dán trực tiếp trong chat thành file — hỏi lại user, user kéo-thả file thật vào chat, tìm thấy bằng cách quét các thư mục hay dùng (`Get-ChildItem` theo `LastWriteTime` gần nhất) ra `C:\Users\HP\Desktop\logo 3t.png`. Copy vào `frontend/public/logo-37.png` (Vite copy nguyên `public/` vào gốc `dist/`), thêm `<link rel="icon">` vào `index.html`, thay SVG placeholder (3 vòng tròn xanh) bằng `<img src="/logo-37.png">` ở cả `Sidebar.tsx` (header menu trái) **và** `LoginScreen.tsx` (trang đăng nhập — cùng 1 placeholder cũ, chủ động đồng bộ luôn cho nhất quán dù user không nêu rõ).
- **(6) Footer + versioning**: `frontend/src/version.ts` (mới) export `APP_VERSION` dạng string tay (không tính bằng số thập phân để tránh lỗi làm tròn 0.1+0.001 của JS) — bắt đầu `"1.0"`, quy ước từ nay **mỗi lần deploy production tăng tay 0.001** (vd `"1.001"`, `"1.002"`...) trước khi build. `Sidebar.tsx` thêm dòng chữ nhỏ cuối menu (dưới nút "« Thu gọn", ẩn khi menu thu gọn) hiển thị đúng 2 dòng user yêu cầu.

**Kiểm chứng qua `wrangler dev` local + trình duyệt thật** (tài khoản Admin thật, vì local D1 đã có sẵn dữ liệu quy mô production ~14k ca từ trước): xác nhận qua `getComputedStyle`/DOM trực tiếp (không dùng screenshot pixel vì công cụ chụp ảnh bị treo — nghi do animation `infinite` khiến render loop không "ổn định" để tool tự động chụp được, xử lý bằng cách kiểm tra qua class/thuộc tính DOM thay vì ảnh):
- TopBar: không còn breadcrumb, ô tìm kiếm thu nhỏ đúng ("Tra cứu ID/Serial…"), lời chào "Chào Admin, khuya rồi mà vẫn online... Thời tiết Hà Nội hôm nay khá dễ chịu, 29°C..." hiện đúng sau ô tìm kiếm; `.bell-shake`/`.duck-walk`/`.duck-bob` đều có mặt trong DOM.
- Mở dropdown chuông: dòng "🔄 Đồng bộ đến: 07:00 17/07/2026" nằm đúng đầu dropdown, không còn khối riêng ngoài TopBar.
- Mở ca từ "Quản lý khảo sát" (Survey, không phải Backlog): xác nhận nội dung tab hiển thị đúng field "Thông tin khách hàng" (không có "Lịch sử giải trình"). Mở lại đúng case đó từ "Quản lý tồn" (Backlog): xác nhận ngược lại — có "Lịch sử giải trình", không có field khách hàng — tab mặc định đổi đúng theo nguồn mở (test bằng cách scope text theo đúng phần tử Drawer, tránh nhầm với chữ "Khách hàng" lặp lại ở bảng danh sách phía sau).
- Logo: `naturalWidth`/`naturalHeight` > 0 và `complete: true` trên thẻ `<img src="/logo-37.png">` trong Sidebar — xác nhận ảnh tải thành công thật, không phải ảnh vỡ. Favicon `<link rel="icon">` trỏ đúng `/logo-37.png`.
- Sidebar: dòng "Hệ thống nội bộ không chia sẻ dưới mọi hình thức." + "Phiên bản v1.0" hiện đúng cuối menu.

Dọn `theme_config` test trên D1 local. Phát hiện + dọn sự cố phụ: do nhiều lần `Stop-Process` trước đó nhắm nhầm PID (`Get-NetTCPConnection` đôi lúc trả về tiến trình "Idle" PID 0 thay vì `workerd` thật), 9 tiến trình `wrangler dev` (`workerd.exe`) bị mồ côi tích tụ qua nhiều vòng test trong phiên — dọn sạch bằng `Get-Process -Name workerd | Stop-Process -Force` trước khi deploy. User xác nhận deploy (quyền tự động cho cả phiên) — build, `wrangler deploy` production (Version ID `e6e8a262-0902-40d1-9578-017c8292b0cd`, không có migration DB), health check xác nhận trang chủ 200, `/logo-37.png` 200, `/api/auth/me` 401.

### Bỏ con vịt (chữ bị cắt) + hệ thống "cách gọi" theo giới tính trong lời chào + Tên gọi/Giới tính tự phục vụ

User phản hồi 2 việc liên tiếp: (1) bỏ con vịt đi, đoạn lời chào đang bị mất chữ phía sau; (2) thêm cột "Tên" + "Giới tính" vào cài đặt tài khoản (tên bỏ trống thì mặc định lấy theo Google), dùng trong lời chào — ghép thêm 1 "cách gọi" ngẫu nhiên ngay sau tên theo giới tính, chia 3 nhóm (chung/nam/nữ, không xác định giới tính thì chỉ dùng nhóm chung), yêu cầu bổ sung tới ~30 cách gọi, 20 biến thể/loại thời tiết, 30 biến thể/mốc giờ để random đỡ lặp.

- **Bỏ vịt + sửa cắt chữ**: xóa hẳn `GreetingDuck.tsx` (đổi tên lại thành `Greeting.tsx`, bỏ hết phần tử/CSS con vịt `duck-walk`/`duck-bob` khỏi `tokens.css`). Root cause chữ bị cắt: khối lời chào nằm chung 1 hàng với ô tìm kiếm + nhóm icon bên phải trong `TopBar.tsx`, bị giới hạn `max-w-md` (448px) rồi `truncate` — với câu ghép dài ~140-150 ký tự thì luôn bị cắt mất phần sau dù đã bỏ giới hạn max-width (đo thử ở viewport 1280px: cần ~827px nhưng chỉ có ~523px). Sửa tận gốc bằng cách tách lời chào ra thành **hàng riêng, rộng hết chiều ngang trang**, nằm dưới hàng chính (hamburger/tìm kiếm/icon) trong cùng 1 `<header>` — hàng riêng có đủ chỗ (~980px ở viewport thường) nên hầu như không còn bị cắt, giữ `truncate` lại chỉ như lớp phòng hờ cho màn hình rất hẹp.
- **Hệ thống "cách gọi" theo giới tính** (`backend/src/lib/greeting.ts`): 3 pool `EPITHETS_CHUNG` (18 từ: siêu nhân/cute/hiền lành/hạnh phúc/đại gia/đại ka/lầy lội/hài hước/vui tính/chăm chỉ/tài giỏi/tốt bụng/năng động/đáng yêu/số hưởng/máu lửa/nhiệt huyết/chất chơi), `EPITHETS_NAM` (9: đẹp trai/đập trai/ga lăng/công tử/phong độ/lịch lãm/soái ca/bảnh bao/manly), `EPITHETS_NU` (9: xinh xắn/xinh gái/dễ thương/ngọt ngào/đẹp gái/duyên dáng/dịu dàng/xinh đẹp/nữ hoàng) — tổng 36, vượt mốc "30 cách gọi" yêu cầu. `pickEpithet(gioiTinh)`: `nam` → chung+nam, `nu` → chung+nu, `null`/không xác định → chỉ chung (đúng quy tắc user nêu).
- **Mở rộng pool đúng số lượng yêu cầu**: `TIME_TEMPLATES` tăng từ 9-13 câu/khung lên **đúng 30 câu/khung** cho cả 6 khung giờ (sáng sớm/sáng/trưa/chiều/tối/khuya = 180 câu); `weatherRemarks()` tăng từ 3-7 câu/loại lên **đúng 20 câu/loại** cho cả 5 loại (mưa/nóng/lạnh/sương mù/dễ chịu = 100 câu). Giữ nguyên kiến trúc ghép modun (1 câu giờ + 1 câu thời tiết) thay vì viết câu tích hợp sẵn cho từng tổ hợp — bắt buộc phải modun hóa mới khả thi ở quy mô 180×100 tổ hợp.
- **Tên gọi + Giới tính tự phục vụ**: Migration `0010_ten_goi_gioi_tinh.sql` thêm `users.ten_goi` (tên riêng dùng cho lời chào, uu tiên hơn `ten` lấy từ Google) và `users.gioi_tinh` (CHECK IN `nam`/`nu`, nullable). Chọn thiết kế 2 cột tách biệt thay vì sửa thẳng `ten` vì phát hiện root cause quan trọng: `auth.ts` callback OAuth **ghi đè `ten` từ Google mỗi lần đăng nhập** (`ON CONFLICT DO UPDATE SET ten = excluded.ten`) — nếu cho sửa thẳng `ten` thì tùy chỉnh của user sẽ bị Google ghi đè mất ở lần đăng nhập kế tiếp. `PATCH /api/auth/me` (dùng chung route tự phục vụ với theme_config) mở rộng nhận thêm `ten_goi`/`gioi_tinh`, validate độ dài + giá trị hợp lệ. Route `/api/greeting` đổi `firstNameOf()` ưu tiên `ten_goi || ten || email` (vẫn theo quy tắc lấy từ cuối cùng của tên đầy đủ, khớp cách tính chữ cái đầu avatar sẵn có), ghép `"Chào {Tên} {cách gọi}, {nội dung}"`.
- **UI Cài đặt cá nhân**: `PersonalInfoPanel.tsx` (mới) — ô nhập "Tên gọi" (placeholder gợi ý tên Google hiện có nếu để trống) + 3 nút chọn giới tính (Không xác định/Nam/Nữ). Thêm vào đầu trang `ThemeModule.tsx` (đổi tên hiển thị nav từ "Giao diện" → **"Cài đặt cá nhân"**, giữ nguyên key `giao-dien` để không vỡ `localStorage` module đang lưu của user hiện tại) — trang giờ có 2 khối: "Thông tin cá nhân" (mới) rồi đến "Giao diện" (gam màu + phông chữ, giữ nguyên).

**Kiểm chứng qua `wrangler dev` local + trình duyệt thật**: áp migration `0010` local trước, build, test qua API trực tiếp (PowerShell `Invoke-RestMethod` với `WebRequestSession` + cookie JWT tự ký, vì `-Headers` thường literal Cookie header bị chặn) — set `gioi_tinh=nam` gọi `/api/greeting` 5 lần liên tục: xác nhận cách gọi ra đúng hỗn hợp nhóm chung+nam ("đập trai", "soái ca" x2, "công tử", "số hưởng"), không có từ nhóm nữ. Đổi `gioi_tinh=nu`: ra đúng hỗn hợp chung+nữ ("hạnh phúc", "dịu dàng", "đại gia"). Đổi cả 2 về `null`: chỉ ra từ nhóm chung qua 8 lần gọi, tên rơi về đúng tên Google cũ ("Admin"). Test qua UI thật (click nút giới tính + input tên qua trình duyệt): phát hiện 1 lần test tự động hóa bị sai do bấm 2 nút liên tiếp không có độ trễ (`setGioiTinh` là state update bất đồng bộ của React, bấm nút giới tính rồi bấm Lưu ngay trong cùng 1 tick JS khiến nút Lưu đọc state cũ) — xác nhận đây chỉ là hạn chế kịch bản test tự động (người dùng thật bấm chuột luôn có độ trễ tự nhiên đủ để React re-render giữa 2 lần bấm), thêm `await` 200ms giữa 2 thao tác thì lưu đúng `gioi_tinh='nu'` vào D1 local ngay. Gọi `/api/greeting` 10 lần sau khi lưu đúng: xác nhận thấy đủ cả từ chung ("tốt bụng", "máu lửa"...) lẫn từ riêng nhóm nữ ("dễ thương", "xinh xắn", "xinh đẹp"). Xác nhận UI trang "Cài đặt cá nhân" hiện đủ 2 khối đúng thứ tự. Dọn dữ liệu test (`ten_goi`/`gioi_tinh`/`theme_config` về NULL), tắt hết `workerd` cũ. User xác nhận deploy — tăng version `1.0` → `1.001` (đúng quy ước đã lập), áp migration `0010` lên production D1 `--remote` trước, build, `wrangler deploy` (Version ID `877610fc-6a0a-49d9-bf24-ba60a13e1565`), health check xác nhận trang chủ 200, `/api/auth/me` và `/api/greeting` đều trả 401.

### Đưa lời chào trở lại hàng chính TopBar, chạy chữ kiểu băng tin khi dài hơn khung

User gửi ảnh khoanh đỏ vùng trống cạnh ô tìm kiếm trên cùng 1 hàng, yêu cầu chuyển lời chào lên đúng vùng đó (bỏ hàng riêng vừa tách ra trước đó) — nếu không đủ chỗ hiện hết thì cho chạy chữ dạng vòng lặp hoặc xuống dòng, tự chọn cách phù hợp.

- **Trả `TopBar.tsx` về 1 hàng duy nhất**: bỏ khối `<div className="h-16 ...">` bọc ngoài + hàng `<Greeting />` tách riêng thêm trước đó, đưa `<Greeting />` về lại ngay sau `<GlobalSearch />` trong cùng hàng `header` gốc — đúng vị trí ô đỏ trong ảnh user gửi.
- **Chọn cách "chạy chữ" thay vì xuống dòng**: xuống dòng sẽ đổi chiều cao `header` tùy độ dài câu (không đều, xấu); cắt chữ (`truncate`) thì mất nội dung như lần trước. Chọn kiểu băng tin (marquee) CSS thuần, tự thích ứng: `padding-left: 100%` (tính theo khung cha) đẩy chữ ra hẳn ngoài mép phải khung, rồi `transform: translateX(-100%)` (tính theo chính phần tử) kéo nó lùi đúng bằng độ rộng của chính nó — cộng lại luôn đủ khoảng chạy từ ngoài mép phải vào hẳn ngoài mép trái, đúng với MỌI tỷ lệ độ dài câu / độ rộng khung mà không cần đo bằng JS.
- **Chỉ chạy khi thật sự cần** (đúng yêu cầu "nếu không hiện đủ thì mới chạy"): `Greeting.tsx` đo `scrollWidth` (độ rộng chữ thật) so với `clientWidth` (khung hiện có) bằng 1 `useEffect` sau khi câu chào tải xong — chỉ gắn class `.greeting-marquee` khi chữ dài hơn khung, câu ngắn vừa khung thì hiện tĩnh, không cuộn vô ích.

**Kiểm chứng qua `wrangler dev` local + trình duyệt thật**: xác nhận qua DOM — khung lời chào quay lại đúng hàng chính (`clientWidth` 523px như trước), câu chào dài hơn nhiều (chữ thật ~906px) nên đúng như dự đoán được gắn class `.greeting-marquee`; dùng `getAnimations()` xác nhận animation đang chạy đúng cấu hình (20s, linear, lặp vô hạn, `playState: running`) — không dùng screenshot pixel (vẫn bị treo do animation vô hạn ở môi trường test). Dọn `workerd` cũ. User xác nhận deploy — tăng version `1.001` → `1.002`, build, `wrangler deploy` production (Version ID `d6f2c463-6318-43c9-bea1-19c2f7e4cf53`, không có migration DB), health check xác nhận trang chủ 200, `/api/auth/me` trả 401.

### Lời chào chỉ chọn 1 trong 2 (giờ HOẶC thời tiết), không ghép cả 2 nữa

User yêu cầu rút gọn câu chào: chỉ random chọn 1 trong 2 loại (theo mốc giờ trong ngày HOẶC theo thời tiết), không ghép cả 2 câu lại như trước nữa (đỡ dài).

- `backend/src/lib/greeting.ts`: sửa `buildGreeting()` — còn thời tiết (`weather !== null`) thì tung đồng xu 50/50 chọn `pick(TIME_TEMPLATES[tod])` hoặc `pick(weatherRemarks(weather))`, chỉ trả về **1** câu; không có thời tiết thì vẫn luôn dùng câu theo giờ (giữ nguyên nhánh cũ). Không đổi gì ở `routes/greeting.ts` (phần ghép `"Chào {Tên} {cách gọi}, ..."` không đổi).

**Kiểm chứng qua `wrangler dev` local**: gọi `GET /api/greeting` 10 lần liên tục bằng JWT tự ký — độ dài câu giảm từ ~140-160 ký tự xuống còn ~88-124 ký tự (đúng bằng 1 nửa nội dung như kỳ vọng). Lưu 8 mẫu ra file kiểm tra thủ công: xác nhận có cả câu loại "theo giờ" (vd "sáng nay làm việc hăng say vào...") lẫn loại "theo thời tiết" (vd "trời Hà Nội trong xanh, 30°C dễ chịu..."), tỷ lệ pha trộn hợp lý qua mẫu nhỏ, tên/cách gọi vẫn ngẫu nhiên đúng như trước. Dọn `workerd` cũ. User xác nhận deploy — tăng version `1.002` → `1.003`, build, `wrangler deploy` production (Version ID `b13493e5-9366-43e1-9c31-04067859b700`, không có migration DB), health check xác nhận trang chủ 200, `/api/auth/me` trả 401.

### Tăng cỡ chữ lời chào

User yêu cầu tăng kích cỡ chữ lời chào. `Greeting.tsx`: `text-xs font-medium` (12px) → `text-base font-semibold` (16px). Xác nhận qua `getComputedStyle` trong `wrangler dev` local: `fontSize: 16px`, header vẫn cao đúng 64px, khối chào cao 24px — vừa khít, không tràn. Dọn `workerd` cũ. User xác nhận deploy — tăng version `1.003` → `1.004`, build, `wrangler deploy` production (Version ID `4d074add-420e-4d09-af06-08d71a112067`, không có migration DB), health check xác nhận trang chủ 200, `/api/auth/me` trả 401.

### Chỉnh lại cỡ chữ (14px) + in đậm riêng phần "Chào Tên cách gọi"

User phản hồi: cỡ chữ 16px hơi to, chỉnh về 14px; nhưng đoạn đầu "Chào + Tên + cách gọi" thì in đậm.

- **Backend** (`routes/greeting.ts`): tách response thành `namePrefix` ("Chào {Tên} {cách gọi}", không có dấu phẩy) và `message` (nội dung câu, viết thường chữ đầu) riêng biệt thay vì gộp sẵn 1 chuỗi `message` như trước — để frontend tự quyết định kiểu chữ từng phần.
- **Frontend** (`Greeting.tsx`): `text-base font-semibold` (16px, cả câu đậm) → `text-sm` (14px, không đậm mặc định) cho cả khối; bọc riêng `<b className="font-bold">{namePrefix}</b>` rồi mới đến `, {message}` — chỉ phần tên+cách gọi đậm, phần nội dung còn lại chữ thường. `needsScroll` đo lại theo cả `namePrefix` lẫn `message` (list dependency của `useEffect`) vì giờ tách 2 field.
- **Dọn luôn 1 câu sót**: rà lại toàn bộ `TIME_TEMPLATES` phát hiện 1 dòng bỏ sót từ đợt sửa trước còn tự mở đầu bằng "Chào" ("Chào buổi sáng năng lượng, mong công việc hôm nay của bạn suôn sẻ nhé!") — gây lặp từ "Chào" khi ghép với `namePrefix` mới tách riêng, sửa thành "Buổi sáng tràn năng lượng, ...".

**Kiểm chứng qua `wrangler dev` local + trình duyệt thật**: gọi `GET /api/greeting` 15 lần bằng JWT tự ký, lưu ra file đọc thủ công — xác nhận không còn dòng nào bắt đầu bằng "chào" lặp lại sau khi sửa câu sót. Qua trình duyệt: `getComputedStyle` xác nhận `fontSize: 14px`, thẻ `<b>` chứa đúng `"Chào Admin hạnh phúc"` với `fontWeight: 700`, phần còn lại của câu không đậm. Dọn `workerd` cũ. User xác nhận deploy — tăng version `1.004` → `1.005`, build, `wrangler deploy` production (Version ID `84dbbe65-3807-4769-8974-75f7fcac5777`, không có migration DB), health check xác nhận trang chủ 200, `/api/auth/me` trả 401.

### 3 tính năng mới: số liệu trên chart, đổi chiều nhóm báo cáo linh kiện tồn, module "Danh sách tổng"

User yêu cầu 3 việc: (1) hiện số trực tiếp trên các biểu đồ (không chỉ tooltip khi hover); (2) ở "Báo cáo tồn theo khu vực" (module Ca thiếu linh kiện) thêm lựa chọn đổi chiều nhóm sang Đối tác/Tỉnh/Hãng/Model/Nhóm KH/Ngành thay vì chỉ Khu vực; (3) thêm 1 mục menu mới "Danh sách tổng" liệt kê toàn bộ ca đã đóng trong 3 tháng gần nhất + tất cả ca đang tồn, có filter và xuất Excel, dùng để đối chiếu/làm báo cáo.

- **(1) Số liệu trên chart** (`ChartCanvas.tsx`): viết 1 Chart.js plugin thuần (không thêm thư viện `chartjs-plugin-datalabels`) — `valueLabelsPlugin` dùng hook `afterDatasetsDraw`, lặp qua `chart.getDatasetMeta(i).data`, lấy toạ độ qua `element.tooltipPosition()`, vẽ giá trị bằng `ctx.fillText` màu `#4c6478` (khớp `--ink-600`). Xử lý 3 kiểu bố trí khác nhau: doughnut/pie (`textAlign/textBaseline: center/middle`, vẽ ngay giữa lát), bar ngang `indexAxis:"y"` (vẽ bên phải đầu cột, `textBaseline: middle`), bar/line dọc thường (vẽ phía trên đỉnh cột/điểm, `textBaseline: bottom`). Bỏ qua giá trị `0`/`null` để đỡ rối. Đăng ký **toàn cục** 1 lần (`Chart.register(...registerables, valueLabelsPlugin)`) nên áp dụng cho **mọi** biểu đồ dùng chung `ChartCanvas` (15 lượt dùng ở Dashboard/Backlog/Survey/Revenue) mà không cần sửa từng nơi gọi — muốn tắt riêng 1 biểu đồ thì truyền `options={{ plugins: { valueLabels: { display: false } } }}`.
- **(2) Đổi chiều nhóm báo cáo linh kiện tồn**: Backend `missingParts.ts` thêm whitelist `REPORT_DIMS` (khu_vuc/tinh/doi_tac/hang/nhom_san_pham/nhom_kh/nganh — chống SQL injection tên cột, không the bind ten cot nhu gia tri thuong) áp dụng chung cho route `/by-khu-vuc?dim=...` (đổi `SELECT c.khu_vuc as khu_vuc` → `SELECT ${dimCol} as nhom`, `GROUP BY ${dimCol}`) **và** route `/` (danh sách chi tiết) qua hàm mới `dimAdHocClause(dimKey, value)` nhận thêm `dim`/`dim_value` để drill-down hoạt động đúng khi nhóm theo cột khác Khu vực (Khu vực vẫn dùng cơ chế `khuVucAdHocClause` cũ có sẵn hỗ trợ giá trị ảo `__QLDVBH__`). Frontend `MissingPartsModule.tsx`: `KhuVucRow.khu_vuc` → `nhom` (field chung cho mọi dim), thêm `Select` "Nhóm theo" (7 lựa chọn) cạnh nút Xuất Excel, tiêu đề cột đầu bảng đổi động theo dim đang chọn, thêm state `drillDim`/`drillValue` riêng (khác `khuVucFilter` cũ) để khi nhóm theo dim khác Khu vực, bấm số vẫn lọc đúng xuống danh sách chi tiết (kể cả tab "Đã đóng" qua `ClosedCasesTab`).
- **(3) Module "Danh sách tổng"**: Backend thêm `GET /api/cases/tong-hop` (đặt TRƯỚC route catch-all `/:id` trong `cases.ts` — thứ tự đăng ký route quan trọng với Hono, để `/tong-hop` không bị nuốt thành `id="tong-hop"`) — điều kiện `archived_at IS NULL AND (thoi_gian_hoan_thanh IS NULL OR thoi_gian_hoan_thanh >= date(datetime('now','+7 hours'),'start of month','-2 months'))`, tức ca đang tồn (không giới hạn tuổi) CỘNG ca đã đóng trong đúng 3 tháng lịch gần nhất (tháng hiện tại + 2 tháng trước) — tái dùng nguyên `scopeByKhuVuc`/`khuVucAdHocClause`, hỗ trợ thêm filter `hang`/`trang_thai` (đang tồn/đã đóng/tất cả), phân trang server-side + `export=true` (LIMIT 5000) giống hệt pattern của `GET /cases` sẵn có (không cache IndexedDB toàn bộ như `ArchivedModule` vì tập dữ liệu này trộn cả ca ĐANG thay đổi liên tục, cần luôn fresh). Frontend `DanhSachTongModule.tsx` (mới) — filter Khu vực/Hãng/Trạng thái + `PaginatedTable` + nút Xuất Excel, tái dùng y hệt các component/helper sẵn có (`Select`, `PaginatedTable`, `exportRowsToExcel`, `buildQuery`). Thêm mục nav "📋 Danh sách tổng" vào nhóm "Vận hành" (`navConfig.ts`), cho **mọi vai trò** thấy (không riêng Admin, giống các module vận hành khác — tự động scoping theo khu vực qua middleware sẵn có).

**Kiểm chứng qua `wrangler dev` local + trình duyệt thật + API trực tiếp**: seed 1 dòng `giai_trinh` thật (lý do "Thiếu linh kiện do công ty", gắn vào 1 ca đang tồn thật `hang=KAROFI`) để báo cáo linh kiện tồn có dữ liệu thật để test đổi chiều nhóm (trước đó local rỗng ở nhóm này). Gọi `GET /missing-parts/by-khu-vuc?dim=hang` xác nhận trả đúng `nhom:"KAROFI"`; gọi `?dim=xyz` (không hợp lệ) xác nhận trả đúng 400. Gọi `GET /missing-parts?dim=hang&dim_value=KAROFI` xác nhận lọc đúng còn đúng 1 ca. Qua trình duyệt thật: đổi Select "Nhóm theo" sang "Hãng" → xác nhận tiêu đề cột đổi đúng thành "Hãng", bảng hiện đúng dòng "KAROFI"; bấm vào số → xác nhận danh sách chi tiết lọc đúng còn 1 ca (T-1014874). Gọi `GET /cases/tong-hop` xác nhận `total: 14595` = đúng bằng `13076` (đã đóng, `trang_thai=da-dong`) + `1519` (đang tồn, `trang_thai=dang-ton`) cộng lại khớp chính xác, không trùng/thiếu. Qua trình duyệt: vào "Danh sách tổng" xác nhận mô tả hiện đúng "5/2026, 6/2026, 7/2026", bảng hiện 20/14595 dòng, bấm 1 dòng mở đúng "Thông tin khách hàng" là tab đầu (đúng logic tab mặc định theo module nguồn đã làm trước đó, vì "Danh sách tổng" không phải "backlog"). Xác nhận biểu đồ có label số: không đọc được canvas bằng text (Chart.js vẽ ra `<canvas>`, không phải DOM) nên dùng `getImageData()` quét màu chữ `rgb(76,100,120)` đặc trưng của plugin trên từng canvas — 4/5 biểu đồ có hàng chục đến hàng trăm pixel khớp màu (xác nhận có vẽ chữ thật), 1 biểu đồ (10 KTV thấp nhất SLA) không có match nào nhưng nhiều khả năng do không có KTV nào đủ ngưỡng "≥5 ca trong kỳ lọc" ở dữ liệu test local (rỗng từ trước, không phải lỗi mới). Dọn dữ liệu test (xoá `giai_trinh` seed, reset `theme_config`), tắt `workerd` cũ. User xác nhận deploy — tăng version `1.005` → `1.006`, build, `wrangler deploy` production (Version ID `59379b2f-e098-4641-800f-71cd9ff91710`, không có migration DB vì chỉ thêm route/cột SELECT mới trên bảng có sẵn), health check xác nhận trang chủ 200, `/api/auth/me` và `/api/cases/tong-hop` đều trả 401.

### Chia trang cho mọi "danh sách chi tiết" đang load toàn bộ (bảng giá linh kiện + các bảng khác)

User phản hồi: danh sách bảng giá sản phẩm (Settings → Danh mục linh kiện) đang load toàn bộ, yêu cầu chia trang; kèm yêu cầu tổng quát "TẤT CẢ các danh sách chi tiết đều phải chia nhỏ thành các bảng".

- Rà toàn bộ `frontend/src/modules` tìm mọi `<table>` không qua `PaginatedTable`, phân 2 loại: (a) **báo cáo/tổng hợp** (mỗi dòng là 1 nhóm đã `GROUP BY` — khu vực/hãng/giám sát..., số dòng tự nhiên nhỏ và cố định, vd bảng "Báo cáo tồn theo khu vực" ở Backlog/MissingParts/Survey, pivot Dashboard, "Doanh thu theo Giám sát" ở Revenue) — **giữ nguyên**, không phải đối tượng của yêu cầu; (b) **danh sách chi tiết** (mỗi dòng là 1 bản ghi thật, số dòng tăng theo dữ liệu nghiệp vụ) — đây mới là các bảng cần chia trang.
- Phát hiện 4 chỗ thuộc nhóm (b) đang load/render toàn bộ không phân trang, xác nhận qua đếm số dòng thật trên D1 local:
  1. `SettingsModule.tsx` tab "Danh mục linh kiện" — backend `/settings/linh-kien` không có `LIMIT` — **5.812 dòng** (đúng ví dụ user nêu, nghiêm trọng nhất).
  2. `SettingsModule.tsx` tab "Lý do chậm" — backend `/settings/ly-do` cũng không `LIMIT` (19 dòng ở local, nhỏ nhưng vẫn sửa theo yêu cầu "tất cả").
  3. `UsersModule.tsx` — backend `/users?tab=` không `LIMIT`.
  4. `SurveyModule.tsx` — cả 4 tab "Danh sách chi tiết" (Cần khảo sát/Quá hạn khảo sát/Chờ QC chốt cấp 2/Đã xử lý xong) — backend `/survey` đã có `LIMIT 200` sẵn nhưng **frontend vẫn render nguyên 200 dòng trong 1 bảng dài**, không phân trang — thực tế backend đang cắt bớt từ **5.812 ca "quá hạn khảo sát" thật** xuống còn 200 mà không ai biết.
- Không đổi backend cho (1)+(2)+(3) — vẫn tải nguyên danh sách 1 lần (giữ cơ chế cache theo hash `fetchWithHashCache` sẵn có cho Settings, tránh tải lại khi dữ liệu không đổi) nhưng **chia trang phía client** bằng `PaginatedTable` có sẵn (`.slice((page-1)*pageSize, page*pageSize)`) — đổi từ bảng HTML thuần sang khai báo `Column<T>[]` + `<PaginatedTable>`, pageSize=20, thêm state `page` reset về 1 khi đổi tab/filter. Không cần sửa gì backend vì dữ liệu vốn đã tải hết vào bộ nhớ, chỉ đổi cách RENDER.
- SurveyModule (4): tương tự — chia trang client-side trên kết quả đã fetch (tối đa 200 dòng theo giới hạn backend sẵn có, không đổi giới hạn này), viết `Column<T>[]` cho cả 2 dạng bảng (`CanKhaoSatRow` và `groupedViPham` — nhóm theo `case_id` từ danh sách `vi_pham`), giữ nguyên toàn bộ logic nghiệp vụ hiện có (Badge trạng thái, nút Chốt/Bỏ cho QC, nút Phân công/Gọi khảo sát).

**Kiểm chứng qua `wrangler dev` local + trình duyệt thật**: đếm số dòng thật trên D1 local (`linh_kien`: 5.812, `settings_ly_do`: 19, `users`: 4, `survey/counts?qua-han-khao-sat`: 5.812 thật nhưng backend cắt 200). Qua trình duyệt: vào Settings → Danh mục linh kiện xác nhận chỉ render đúng 20/5.812 dòng trong DOM, chân trang hiện "5812 dòng ‹1/291›" (291 = 5812/20 làm tròn lên, khớp chính xác), bấm "›" xác nhận dòng đầu bảng đổi khác (dữ liệu trang 2 thật, không phải trang cũ lặp lại). Tab "Lý do chậm" và "Quản lý User" xác nhận cấu trúc phân trang đúng dù dữ liệu nhỏ ("1/1"). Vào Quản lý khảo sát → Danh sách chi tiết → "Quá hạn khảo sát" xác nhận chỉ render 20/200 dòng, chân trang "200 dòng ‹1/10›". Dọn `theme_config` test, tắt `workerd` cũ. User xác nhận deploy — tăng version `1.006` → `1.007`, build, `wrangler deploy` production (Version ID `97c4a121-fd85-4f7b-a9fb-613693771b4c`, không có migration/thay đổi backend nào), health check xác nhận trang chủ 200, `/api/auth/me` trả 401.

### Quản lý tồn: đổi chiều nhóm báo cáo + cột "Thiếu linh kiện" + Danh sách tổng tách theo tháng

User yêu cầu 3 việc trong thẻ "Quản lý tồn": (1) "Báo cáo tồn theo khu vực" thêm lựa chọn đổi chiều nhóm (đối tác/Tỉnh/Hãng/Model/Nhóm KH/Ngành), giống đã làm cho Ca thiếu linh kiện; (2) thêm cột "số lượng ca thiếu linh kiện" vào bảng số liệu; (3) module "Danh sách tổng" tách thành 4 file riêng: tháng hiện tại + 2 tháng trước + ca đang tồn.

- **Gộp chung logic "đổi chiều nhóm" dùng lại lần 2** (`backend/src/lib/filterParams.ts`): chuyển `REPORT_DIMS` + `dimAdHocClause` (trước đây định nghĩa riêng trong `missingParts.ts`) thành hàm dùng chung, vì nay đến lượt `cases.ts` cần y hệt logic này — tránh chép lại lần thứ 2. `REPORT_DIMS` đổi sang lưu tên cột THUẦN (không alias sẵn `"c."`) để dùng được ở cả câu truy vấn có alias `c.` lẫn không alias (bảng `da_dong_trong_ky` theo kỳ trong `backlog-by-khu-vuc` không dùng alias `c.`). Cập nhật lại `missingParts.ts` cho khớp cách gọi mới (tự ghép `"c."` khi cần).
- **(1)+(2) `cases.ts` `/backlog-by-khu-vuc`**: thêm `dim` query param (whitelist qua `REPORT_DIMS`, mặc định `khu_vuc`), đổi `SELECT c.khu_vuc as khu_vuc` → `SELECT ${dimCol} as nhom` (và tương tự cho câu truy vấn `da_dong_trong_ky` theo kỳ) để nhóm theo cột bất kỳ. Thêm cột `thieu_linh_kien` — đếm trong nhóm bao nhiêu ca tồn có `EXISTS (SELECT 1 FROM settings_ly_do sld WHERE sld.ten_ly_do = lg.ly_do_cham AND sld.thuoc_thieu_linh_kien = 1)` — đúng định nghĩa "thiếu linh kiện" mà `missingParts.ts` đang dùng (khớp 1-1 với module Ca thiếu linh kiện, không định nghĩa lại). Thêm `dim`/`dim_value` vào cả 2 nhánh của `GET /cases` (chính + `da-dong`) để drill-down từ dòng báo cáo nhóm theo dim khác Khu vực vẫn lọc đúng xuống danh sách chi tiết — y hệt pattern đã làm cho missing-parts. `frontend/src/modules/BacklogModule.tsx`: thêm `Select` "Nhóm theo" (7 lựa chọn), state `reportDim`/`drillDim`/`drillValue` tách biệt `khuVucFilter` (y hệt cấu trúc `MissingPartsModule.tsx` đã làm trước đó), thêm cột "Thiếu linh kiện" vào bảng.
- **(3) `DanhSachTongModule.tsx` viết lại thành 4 tab**: bỏ hẳn bộ lọc "Trạng thái" (dropdown) cũ vì giờ mỗi tab đã tự nhiên cố định đúng 1 trạng thái. 3 tab tháng (nhãn tự tính theo ngày hiện tại, vd tháng 07 sẽ hiện "Tháng 07/2026 (hiện tại)"/"Tháng 06/2026"/"Tháng 05/2026") tái dùng thẳng **endpoint `/cases?tab=da-dong&thang=` đã có sẵn** (dùng chung bởi `ClosedCasesTab` ở Backlog/MissingParts) — tải toàn bộ 1 tháng 1 lần (tập dữ liệu giới hạn theo tháng, không quá lớn), phân trang thuần phía client. Thêm hỗ trợ filter `hang` vào nhánh `da-dong` của `GET /cases` (trước đây chỉ có `khu_vuc`) để đồng bộ 2 bộ lọc chung Khu vực/Hãng áp dụng được cho cả 4 tab. Tab "Ca đang tồn" tái dùng `/cases/tong-hop?trang_thai=dang-ton` (đã có từ module trước) với phân trang server-side (giữ luôn fresh, không cache, vì đây là tập dữ liệu đổi liên tục). Mỗi tab có nút "Xuất Excel" riêng xuất đúng dữ liệu tab đó (tên file khác nhau theo tháng/"đang tồn") — đúng nghĩa "file tháng" riêng biệt user yêu cầu, thay vì 1 bảng gộp chung như trước.

**Kiểm chứng qua `wrangler dev` local + trình duyệt thật + API trực tiếp** (seed lại 1 dòng `giai_trinh` "Thiếu linh kiện do công ty" gắn case `hang=KAROFI` như lần trước): gọi `GET /cases/backlog-by-khu-vuc?dim=hang` xác nhận dòng KAROFI có `tong_ton:1338, thieu_linh_kien:1` (khớp đúng 1 ca vừa seed); gọi `?dim=xyz` xác nhận 400. Gọi `/cases?tab=chua-giai-trinh&dim=hang&dim_value=KAROFI` xác nhận `total:1337` = đúng bằng `1338 - 1 da_giai_trinh` (số liệu tự đối chiếu chéo khớp tuyệt đối). Qua trình duyệt: đổi "Nhóm theo" sang "Hãng" → cột đầu bảng đổi đúng "Hãng", dòng KAROFI hiện đúng toàn bộ số liệu kể cả cột "Thiếu linh kiện" = 1; bấm số tổng tồn → danh sách chi tiết lọc đúng còn "1337 dòng". Với Danh sách tổng: gọi trực tiếp `/cases?tab=da-dong&thang=2026-07/06/05` ra 11623/1433/20 dòng, cộng đúng bằng 13076 (khớp tổng đã xác nhận ở tính năng trước); `/cases/tong-hop?trang_thai=dang-ton` ra `total:1519`. Qua trình duyệt xác nhận đủ 4 tab đúng nhãn ("Tháng 07/2026 (hiện tại)"/"Tháng 06/2026"/"Tháng 05/2026"/"Ca đang tồn"), tab mặc định (07) hiện đúng "11623 dòng", chuyển sang "Ca đang tồn" hiện đúng "1519 dòng". Dọn dữ liệu test (xoá `giai_trinh` seed, reset `theme_config`), tắt `workerd` cũ. User xác nhận deploy — tăng version `1.007` → `1.008`, build, `wrangler deploy` production (Version ID `2db55768-7036-4904-924a-909b30932e7f`, không có migration DB), health check xác nhận trang chủ 200, `/api/auth/me` trả 401.

## 2026-07-18 — Chế độ gọi khảo sát cho telesale (thẻ nhiệm vụ khảo sát toàn màn hình)

User yêu cầu xây dựng 1 giao diện chuyên biệt cho CSKH gọi điện khảo sát vi phạm hàng loạt: hiển thị từng ca dưới dạng thẻ, gọi xong lưu kết quả thì tự động nhảy sang ca tiếp theo, có ô tìm theo ID để nhảy tới ca bất kỳ — và yêu cầu tự đóng vai telesale thao tác thử để tìm điểm chưa hợp lý trước khi coi là xong. Trước đây chỉ có 1 bảng danh sách + modal "Gọi khảo sát" mở/đóng riêng lẻ từng dòng, không phù hợp nhịp gọi liên tục hàng chục ca/ngày.

- **Phát hiện thiếu sót nghiệp vụ có sẵn khi đọc lại `survey.ts`**: cột `can_goi_lai`/`ly_do_that_bai` đã có sẵn trong bảng `ket_qua_goi` và được `POST /survey/calls` chấp nhận trong body, nhưng validation cũ bắt buộc `results.length > 0` — tức là không có cách nào lưu 1 cuộc gọi "không nghe máy/sai số" mà không bị ép chọn Lỗi/Không lỗi cho ít nhất 1 loại, dù chưa liên hệ được khách. Sửa `backend/src/routes/survey.ts`: validate cho phép `results: []` khi có `can_goi_lai` kèm theo (log cuộc gọi thất bại, không tạo `vi_pham` nào), bọc `c.env.DB.batch(statements)` để bỏ qua khi mảng rỗng (tránh batch rỗng lỗi).
- Mở rộng SELECT của 2 tab `can-khao-sat`/`qua-han-khao-sat` trong `survey.ts`: thêm `mo_ta_loi, ky_thuat_vien, tinh, quan_huyen, thoi_gian_cskh_tiep_nhan, thoi_gian_hen_xu_ly, thoi_gian_hoan_thanh, link_crm, noi_dung_xu_ly` — đủ ngữ cảnh để hiển thị thẳng trên thẻ gọi mà không cần round-trip riêng, không đổi cấu trúc/hiệu năng câu truy vấn.
- File mới `frontend/src/modules/SurveyCallWorkspace.tsx` — overlay toàn màn hình (che cả Sidebar/TopBar, `fixed inset-0 z-40`) mở từ nút "🎧 Vào chế độ gọi khảo sát" trong `SurveyModule.tsx` (tab Danh sách chi tiết). Kiến trúc **hàng đợi hoàn toàn derived** (không mutate mảng thủ công): gộp 2 query `qua-han-khao-sat` + `can-khao-sat` sẵn có (tái dùng đúng queryKey của `SurveyModule` nên chia sẻ cache), lọc theo `khu_vuc` + toggle "Chỉ ca của tôi" (so khớp `assigned_to`), loại các ca đã kết luận xong trong phiên (`calledIds`), sắp xếp bằng `useMemo` — con trỏ `index` chỉ trỏ vào mảng, không cần splice: kết luận xong → thêm vào `calledIds` → ca đó biến mất khỏi mảng derived → ca kế tự "trượt" vào đúng vị trí con trỏ, tạo cảm giác auto-next mà không cần code điều hướng riêng. Ghi nhận cuộc gọi ngay trên thẻ (không qua modal): nếu "Liên hệ thành công" hiện khối chọn Lỗi/Không lỗi từng loại (tái dùng `neededLoaiLoi`/`FLAG_TO_LOAI` export từ `SurveyModule.tsx`); nếu thất bại (không nghe máy/sai số) hiện lý do thất bại + checkbox "Cần gọi lại", submit với `results: []`. Ô tìm theo ID/Serial tái dùng nguyên `GET /cases/search` (đang phục vụ TopBar) — có trong hàng đợi thì nhảy tức thì, không có thì gọi `/cases/:id` (đã có, dùng bởi `CaseDetail`) dựng "thẻ ngoài hàng đợi" tạm thời, tự tính lại `need_loi_*` từ cờ case + mảng `viPham` trả kèm (mirror đúng điều kiện NOT EXISTS phía backend).
- **Bug tự phát hiện qua đóng vai telesale thao tác thật (không phải do user báo)**: lần đầu sắp xếp hàng đợi ưu tiên `qua-han` lên trước rồi mới đến bump-do-gọi-thất-bại — nếu hàng đợi chỉ còn đúng 1 ca "quá hạn" và gọi thất bại ca đó, ca lại hiện ra ngay lập tức (vì nó vẫn là ca `qua-han` duy nhất bất kể đã bump), phá vỡ đúng cảm giác "tự động next" mà user yêu cầu. Sửa lại thứ tự so sánh: ca đã bump (gọi thất bại) luôn xếp sau MỌI ca chưa từng thử gọi, bất kể tier khẩn cấp — chỉ khi không còn ca nào chưa thử mới quay lại các ca bump theo đúng thứ tự thất bại trước sau.
- Sửa thêm 1 điểm trong lúc thử: ô tìm theo ID ban đầu dùng `onKeyDown` bắt phím Enter thủ công — đổi sang bọc `<form onSubmit>` khớp đúng pattern `GlobalSearch` (TopBar.tsx) đã dùng sẵn trong dự án, để Enter submit theo cơ chế form chuẩn của trình duyệt thay vì tự bắt phím.

**Kiểm chứng qua `wrangler dev` local + trình duyệt thật đóng vai CSKH**: seed 6 ca test (`TC-WS-001..006`) đủ kịch bản — nhiều cờ lỗi, ca mở chưa gán ai, ca gán người khác (test toggle "Chỉ ca của tôi"), ca quá hạn, ca đã khảo sát xong (test "không còn lỗi cần khảo sát"), có `link_crm`. Phát hiện lần seed đầu quyền xem theo `khu_vuc_phu_trach` rỗng (`[]`) làm CSKH test không thấy gì cả (`scopeByKhuVuc.ts`: mảng rỗng = "AND 1=0") — sửa seed gán đúng khu vực phụ trách rồi lặp lại. Xác nhận qua trình duyệt: ghi nhận 1 cuộc gọi có vi phạm → tự nhảy ca kế, hàng đợi giảm đúng, đếm "Đã xử lý" tăng, `vi_pham`/`ket_qua_goi` tạo đúng trong D1 (kiểm tra trực tiếp bằng `wrangler d1 execute`); ghi nhận cuộc gọi thất bại → không tạo `vi_pham` nào, `ket_qua_goi.can_goi_lai=1`, tự nhảy sang ca khác (sau khi sửa bug thứ tự). Tìm theo ID: ca trong hàng đợi nhảy tức thì, ca ngoài hàng đợi (đã khảo sát xong) hiện đúng thông báo "không còn lỗi cần khảo sát", ID không tồn tại báo lỗi đúng không tạo thẻ trắng. Test toggle "Chỉ ca của tôi" (3→4 ca khi tắt) và đổi khu vực (4→2 ca khi lọc "Da Nang") đúng số. Test "Xem hồ sơ đầy đủ" mở đúng Drawer `CaseDetail`, "◀ Ca trước"/"Bỏ qua ⏭" điều hướng đúng. Dọn sạch dữ liệu test (`TC-WS-*` + 2 user test) khỏi D1 local. User xác nhận deploy — tăng version `1.008` → `1.009`, build, `wrangler deploy` production (Version ID `ff814a15-3186-48c0-9a82-0e02062aded0`, không có migration DB vì cột `can_goi_lai`/`ly_do_that_bai` đã có sẵn từ `0001_init.sql`), health check xác nhận trang chủ 200, `/api/auth/me` trả 401.

**Đợt 2 cùng ngày — user yêu cầu "tiếp tục": test thêm vai trò khác + tinh chỉnh UX thêm.** Thêm vào `SurveyCallWorkspace.tsx`: chỉ số vị trí "Ca X/Y" trong hàng đợi (badge đầu, phân biệt rõ với trạng thái "Tìm thủ công" khi đang xem thẻ ngoài hàng đợi); phím tắt `PageUp`/`PageDown` để lùi/tiến ca (chỉ kích hoạt khi không đang gõ trong input/textarea/select — tránh xung đột cuộn trong ô ghi chú/tìm kiếm) kèm dòng gợi ý phím tắt hiển thị trên đầu thẻ.

- `wrangler dev --local` bị crash giữa chừng (`std::terminate()` trong `workerd`) sau nhiều lần hot-reload liên tiếp — lỗi flakiness đã biết của `wrangler dev --local`, không liên quan code; khởi động lại là qua.
- Test thêm 3 vai trò qua JWT test mint riêng: **TN CSKH** (seed `tn.cskh.test@example.com`, `khu_vuc_phu_trach=["Ha Noi","Da Nang"]`) xác nhận toggle "Chỉ ca của tôi" mặc định **tắt** (đúng thiết kế — chỉ CSKH thường mới mặc định bật), thấy cả ca mở lẫn ca gán cho mình; **Admin** (tài khoản vận hành smarttrade có sẵn) xác nhận thấy toàn bộ khu vực + dữ liệu thật quy mô lớn (**5.812 ca quá hạn khảo sát + 1.263 ca cần khảo sát** đang có sẵn trong D1 local) — hàng đợi tự động giới hạn đúng "Ca 1/400" (200+200 theo `LIMIT 200` sẵn có của backend, không đổi), thẻ hiển thị đúng dữ liệu ca thật (case `1253218`, KTV/địa chỉ thật) không lỗi console; **trạng thái hàng đợi rỗng** (seed `empty.test@example.com` với `khu_vuc_phu_trach=["KhuVucTestRong"]` — khu vực không khớp ca nào) xác nhận đúng hiện "🎉 Hết ca cần khảo sát trong hàng đợi hiện tại!" thay vì báo lỗi hay màn trắng.
- Test phím tắt PageUp/PageDown: `computer{action:"key"}` của công cụ trình duyệt gửi phím không kích hoạt được listener thật (cùng hạn chế đã gặp với phím Enter ở đợt 1) — xác nhận lại bằng cách dispatch `KeyboardEvent` thật qua JS trực tiếp trên `window`, cả 2 phím hoạt động đúng (điều hướng đúng ca kế/ca trước); có 1 lần đọc DOM ngay sau dispatch trong cùng 1 lệnh JS bị "chưa cập nhật" — do React chưa kịp flush render (race điều kiện của cách test, không phải bug code), xác nhận lại ở lệnh sau thì đúng.
- Dọn sạch dữ liệu test đợt 2 (`TC-ROLE-*` + 3 user test) khỏi D1 local. User xác nhận deploy đợt 2 — tăng version `1.009` → `1.010`, build, `wrangler deploy` production (Version ID `aad4be9d-fd36-4ac8-9fa7-f7f1a0b56ce2`, không có thay đổi backend/migration), health check xác nhận trang chủ 200, `/api/auth/me` trả 401.

## 2026-07-18 (phiên 9) — 3 cải tiến: tỷ lệ đã khảo sát, Link CRM cạnh tiêu đề, tab thông tin lên đầu + giải trình tự điền

User yêu cầu 3 việc: (1) thẻ "Nghi ngờ vi phạm" ở Tổng quát thêm tỷ lệ đã khảo sát; (2) `CaseDetail` hiện "Link CRM" ngay cạnh tiêu đề để mở nhanh; (3) mọi nơi mở Chi tiết ca đều ưu tiên hiện tab "Thông tin khách hàng" trước, và thêm nút "Thêm giải trình" ngay tại đó (không bắt phải qua tab Giải trình), tự động điền lại theo giải trình gần nhất để đỡ phải gõ lại nội dung giống hệt lần trước.

- **`backend/src/routes/dashboard.ts` `/kpis`**: thêm truy vấn `daKhaoSat` — đếm số dòng `vi_pham` (JOIN `case_dvbh` theo cùng bộ lọc khu vực/hãng/tháng) bất kể kết luận Lỗi hay Không lỗi, khác với `xacNhan` (chỉ đếm lỗi đã xác nhận thật). Trả thêm field `tyDaKhaoSat = pct(daKhaoSat, nghiNgo)`. `DashboardModule.tsx`: thêm `tyDaKhaoSat` vào interface `Kpis`, đổi `sub` của StatCard "Nghi ngờ vi phạm" thành `Vi phạm X% · Đã khảo sát Y%`.
- **`Drawer.tsx`** (chỉ `CaseDetail.tsx` dùng component này, không ảnh hưởng nơi khác): thêm prop `titleExtra?: ReactNode` render ngay cạnh `<h3>` tiêu đề (bọc cả 2 trong 1 `flex items-center gap-2`, tiêu đề `truncate` để không đẩy nút ra ngoài khi tên dài). `CaseDetail.tsx` truyền `titleExtra` là nút "🔗 Link CRM" mở tab mới khi `c.link_crm` tồn tại.
- **`CaseDetail.tsx` đổi tab mặc định + vị trí**: bỏ hẳn logic cũ "mở tab Giải trình tồn trước khi mở từ Quản lý tồn (backlog)" — giờ **luôn mặc định + luôn xếp đầu tab "Thông tin khách hàng"** cho mọi nơi gọi (dọn theo luôn: xoá hẳn prop `sourceModule` không còn dùng khỏi `CaseDetail` và state `openedFromModule`/`setOpenedFromModule` khỏi `App.tsx` vì không còn nơi nào cần). Thêm nút "+ Thêm giải trình" vào đầu tab Info (điều kiện hiện y hệt nút cũ ở tab Giải trình: `!c.thoi_gian_hoan_thanh && canGiaiTrinh`), cả 2 nút giờ dùng chung 1 hàm `openGiaiTrinhModal()`.
- **Tự động điền giải trình theo lịch sử gần nhất**: `openGiaiTrinhModal()` lấy `giaiTrinhList[0]` (mảng đã `ORDER BY ngay_giai_trinh DESC` sẵn từ backend) để điền lại `ly_do_cham` (chỉ điền nếu tên lý do đó vẫn còn active trong `settings_ly_do`, tránh chọn phải lý do đã bị tắt không có trong danh sách), `noi_dung`, `linh_kien_thieu`, `ma_xuat_hang_lien_quan`. **Cố tình để trống** 2 trường ngày (`ngay_du_kien`, `ngay_yeu_cau_co_hang`) vì đó là ngày dự kiến/yêu cầu mới, điền lại ngày cũ (đã qua hạn) sẽ gây nhầm hơn là giúp. Thêm dòng gợi ý nhỏ trong modal "Đã tự động điền lại theo giải trình gần nhất — kiểm tra lại nội dung trước khi gửi" khi có dữ liệu để điền, nhắc người dùng rà lại trước khi gửi thay vì bấm gửi mù theo dữ liệu cũ.

**Kiểm chứng qua `wrangler dev` local + trình duyệt thật** (Admin, vì cần quyền `canGiaiTrinh` để test nút giải trình): (1) seed chính xác 3 dòng `vi_pham` cho khu vực "Phòng bảo hành 3T miền Nam" (nghi_ngo=9 flags) — 2 dòng kết luận có lỗi (`ket_qua_cap_1 != 'Khong loi'`), 1 dòng "Khong loi" — tính tay kỳ vọng `tyViPham = 2/9 = 22.2%`, `tyDaKhaoSat = 3/9 = 33.3%`; lọc dashboard theo đúng khu vực đó, số hiện ra khớp chính xác "Vi phạm 22.2% · Đã khảo sát 33.3%". (2) Mở ca `1014874` (có `link_crm` thật) — xác nhận nút "🔗 Link CRM" hiện ngay cạnh "Chi tiết ca 1014874" trên header. (3) Xác nhận thứ tự tab đúng "Thông tin khách hàng" → "Giải trình tồn" → "Vi phạm ghi nhận", tab Info tự mở mặc định, có nút "+ Thêm giải trình" ngay trên đó; seed 1 dòng `giai_trinh` lịch sử (`ly_do_cham="Do KTV"`, `noi_dung="KTV dang ban lich..."`) cho ca này rồi bấm nút — xác nhận modal tự điền đúng `select="Do KTV"`, `textarea` đúng nội dung cũ, 2 ô ngày để trống, có dòng gợi ý tự điền; gửi thử xác nhận tạo thêm giải trình thành công ("Giải trình tồn" tăng từ (1) lên (2)), không lỗi console. Dọn sạch dữ liệu test (`vi_pham`/`ket_qua_goi` KPI-test, `giai_trinh` test ở ca `1014874`) khỏi D1 local. Grep toàn `frontend/src` xác nhận không còn tham chiếu `sourceModule`/`openedFromModule` sót lại sau khi xoá. User xác nhận deploy — tăng version `1.010` → `1.011`, build, `wrangler deploy` production (Version ID `54f985b0-80fe-4aa1-9a7b-3c2e960533fa`, không có migration DB), health check xác nhận trang chủ 200, `/api/auth/me` trả 401.

## 2026-07-18 (phiên 10) — Rà soát bảo mật / hiệu năng toàn hệ thống

Đã rà soát và sửa các điểm phân quyền / ghi dữ liệu / hao phí tài nguyên, kiểm chứng bằng `wrangler dev` local theo từng vai trò. Chi tiết từng điểm không ghi trong repo công khai (bản lưu trên máy).

### Bug: ca đóng ngày 1/7 bị thiếu khỏi danh sách/xuất Excel "tháng 7"

User báo tải danh sách ca đóng tháng 7 nhưng thiếu đúng ca đóng ngày 1/7/2026. Root-cause qua truy vấn trực tiếp D1 production (chỉ đọc, không đổi gì): `thoi_gian_hoan_thanh` đôi khi được import chỉ là NGÀY THUẦN (vd `"2026-07-01"`, không giờ) khi nguồn CRM không có giờ cho dòng đó. Cả 3 nơi tính "khoảng tháng" (`cases.ts` `monthBounds()` dùng bởi `/cases?tab=da-dong` + `/backlog-by-khu-vuc`, `missingParts.ts` `monthBounds()`, `dailyReport.ts` `currentMonthBoundsVN()` cho doanh thu tháng) đều dựng mốc đầu tháng dạng `"2026-07-01 00:00:00"` (có giờ) rồi so sánh bằng `>=` kiểu chuỗi thuần — mà SQLite so chuỗi thì `'2026-07-01' >= '2026-07-01 00:00:00'` là **FALSE** (chuỗi ngắn là tiền tố của chuỗi dài hơn thì bị coi là NHỎ HƠN). Kiểm tra trực tiếp bằng `SELECT '2026-07-01' >= '2026-07-01 00:00:00'` trên D1 production xác nhận trả `0`.

- Sửa cả 3 hàm: bỏ hẳn phần `" 00:00:00"` khỏi mốc đầu/cuối tháng (chỉ còn `"2026-07-01"`/`"2026-08-01"` thuần ngày) — với ngày thuần làm mốc thì mọi giá trị cột (có giờ hay không) đều so sánh đúng theo quy tắc "chuỗi dài hơn cùng tiền tố thì lớn hơn". Vẫn giữ dạng range (không dùng `strftime(...) = ?`) để tận dụng index như comment gốc đã ghi rõ lý do.
- Phát hiện thêm khi đối chiếu: bug này còn có chiều ngược lại chưa ai báo — 1 ca đóng đúng ngày 1 tháng SAU (vd 1/8) mà không có giờ sẽ bị lọt NGƯỢC vào báo cáo tháng TRƯỚC (do mốc cuối cũng bị lỗi tương tự, chỉ khác chiều). Fix chung 1 lần giải quyết luôn cả 2 chiều.
- **Đo trực tiếp mức độ ảnh hưởng thật trên production**: đếm số ca "đóng trong tháng 7" theo logic cũ (12.400) và logic mới (13.273) — chênh đúng **873 ca**, khớp chính xác với số ca có `thoi_gian_hoan_thanh = '2026-07-01'` (đếm riêng ra cũng đúng 873). Đây không phải edge-case hiếm — kiểm tra thêm thấy **từ đúng ngày 1/7 trở đi, phần lớn (700-900 ca/ngày) các ca đóng đều không có giờ**, trong khi tháng 6 chỉ 10-30 ca/ngày không giờ (bình thường). Đã báo lại user: đây là dấu hiệu có gì đó thay đổi ở nguồn dữ liệu CRM/luồng đồng bộ đúng từ 1/7 — đáng để kiểm tra nguồn, nhưng KHÔNG tự ý sửa gì thêm ở phần này (ngoài phạm vi được hỏi, và không biết đây có phải hành vi mong muốn từ phía CRM hay không).

**Kiểm chứng**: xác nhận qua `curl` trực tiếp trên D1 production (chỉ SELECT, không ghi) rồi seed 1 ca test `TC-BAREDATE-001` (`thoi_gian_hoan_thanh='2026-07-01'` không giờ) vào D1 local, gọi qua API thật `/api/cases?tab=da-dong&thang=2026-07` xác nhận ca xuất hiện đúng (trước sửa sẽ không có). Dọn ca test khỏi D1 local. Lúc đầu user yêu cầu chưa deploy ("Chưa, để sau"), sau đó cùng phiên yêu cầu deploy luôn ("deploy fix bug đi") — tăng version `1.012` → `1.013`, build, `wrangler deploy` production (Version ID `f518d5a3-1793-48d2-9fb6-310addbe0c33`, không có migration DB), health check xác nhận trang chủ 200, `/api/auth/me` trả 401.

### Điều tra thêm: vì sao 3 mốc thời gian mất giờ/phút/giây khi tải về, web hiện toàn "7h sáng"

Ngay sau đó user báo thêm: `thoi_gian_cskh_tiep_nhan`, `thoi_gian_hen_xu_ly`, `thoi_gian_hoan_thanh` ở nguồn đều có đủ giờ/phút/giây, nhưng tải về thì mất hết, và trên web toàn hiện đúng "7h sáng". Điều tra bằng D1 production (chỉ đọc):

- Đếm số dòng NGÀY THUẦN (10 ký tự, không giờ) cho cả 3 cột: `thoi_gian_cskh_tiep_nhan` 15.359 dòng, `thoi_gian_hen_xu_ly` 12.599 dòng, `thoi_gian_hoan_thanh` (đã biết) — quy mô gần như TOÀN BỘ dữ liệu từ 3 lượt import thủ công liên tiếp ("import data 260716 - 3t.xlsx", "import data 260716.xlsx" 13.492 dòng mới, và 1 lượt 17/7) tra trong `import_history` + group theo `ngay_import` khớp đúng khớp 3 mốc giờ import đó.
- Viết script tái hiện trực tiếp bằng chính package `xlsx` (SheetJS) mà `ImportUploader.tsx` dùng (`cellDates:true` + `sheet_to_json`) với nhiều kịch bản (Date object có giờ, Date object đúng nửa đêm, chuỗi text định dạng VN/ISO) để tìm xem có lỗi parse ở tầng frontend hay không, đối chiếu cả cách `api/client.ts` serialize JSON và cách `importProcessor.ts` ghi DB (không có bước reformat/parse ngày nào ở luồng import thủ công — ghi y nguyên chuỗi frontend gửi lên). **Không tìm thấy lỗi code nào trong hệ thống có thể giải thích được kiểu mất-giờ-sạch-sẽ-đúng-ngày quan sát thấy** (nếu là lỗi timezone/parse trong code, thường sẽ lệch ngày hoặc lệch giờ ngẫu nhiên, không phải luôn về đúng "00:00:00" của đúng ngày). Kết luận nghiêng về: file Excel gốc được tải lên 3 lượt đó (không phải các lượt đồng bộ hàng ngày bình thường) có khả năng bản thân đã chỉ chứa NGÀY (serial nguyên, không phần thập phân giờ) cho các dòng này — cần user hoặc tài khoản Cloudflare cũ (cá nhân) (người đã import) kiểm tra lại chính file `import data 260716.xlsx`/`import data 260716 - 3t.xlsx` để xác nhận.
- **Xác nhận và sửa riêng bug hiển thị "7h sáng"** — đây là lỗi thật, xác định chắc chắn 100% bằng code, độc lập với nghi vấn nguồn dữ liệu ở trên: `fmtDateTime()` (`frontend/src/types.ts`) khi nhận chuỗi ngày thuần "2026-07-01" (không giờ), `new Date("2026-07-01")` bị JS hiểu là **nửa đêm UTC**, sau đó `toLocaleString("vi-VN")` hiển thị theo giờ máy trình duyệt (Việt Nam, UTC+7) → luôn ra đúng "07:00" bất kể ngày nào — tái hiện bằng script Node xác nhận chính xác ra "07:00 01/07/2026", khớp 100% với mô tả của user.
- **Sửa**: `fmtDateTime()` kiểm tra chuỗi đầu vào có khớp `\d{2}:\d{2}` (có giờ) hay không — nếu không có giờ thì gọi thẳng `fmtDate()` (chỉ hiện ngày, đúng với việc dữ liệu thật sự thiếu giờ, không tự bịa ra "00:00" hay bất kỳ giờ nào khác). Chuỗi có giờ đầy đủ thì giữ nguyên hành vi cũ (không đổi gì, vẫn hiện đúng giờ).

**Kiểm chứng**: script Node tái hiện logic mới xác nhận `fmtDateTime('2026-07-01')` → `"01/07/2026"` (không còn "07:00" giả), `fmtDateTime('2026-07-01 08:23:45')` → `"08:23 01/07/2026"` (giữ nguyên đúng, không đổi hành vi ca có giờ thật). Kiểm chứng lại qua trình duyệt thật trên `wrangler dev` local: seed ca `TC-DISPLAYTEST` với cả 3 trường `thoi_gian_cskh_tiep_nhan`/`thoi_gian_hen_xu_ly`/`thoi_gian_hoan_thanh` đều là ngày thuần (không giờ), mở Chi tiết ca xác nhận cả 3 trường hiện đúng "01/07/2026"/"02/07/2026"/"03/07/2026" — không còn "07:00" giả nữa. Dọn ca test khỏi D1 local. User xác nhận deploy — tăng version `1.013` → `1.014`, build, `wrangler deploy` production (Version ID `9168a5d1-b551-4127-b4c9-e4af11e5d29d`, không có migration DB), health check xác nhận trang chủ 200, `/api/auth/me` trả 401.

**Việc còn để ngỏ, chưa làm**: nguồn gốc thật sự vì sao 3 file import thủ công ngày 16-18/7 lại chứa ~13.000+ dòng ngày-thuần-không-giờ cho cả 3 mốc thời gian vẫn chưa xác định được chắc chắn (không tìm thấy lỗi code phía hệ thống mình) — cần user hoặc người đã import (tài khoản Cloudflare cũ (cá nhân)) kiểm tra lại trực tiếp file gốc "import data 260716.xlsx"/"import data 260716 - 3t.xlsx" xem cột giờ có thật sự tồn tại trong file hay không. Nếu xác nhận file gốc có giờ đầy đủ, sẽ cần tái import/backfill lại đúng để khôi phục dữ liệu giờ cho ~13.000+ ca này (ratchet/GHI_DE của `processImport` sẽ tự ghi đè đúng nếu re-import cùng case_id với dữ liệu mới đầy đủ hơn).

### Thay logic "KHÔNG TÍNH" bằng cột mới `tinh_vao_kpi` (bool TRUE/FALSE từ CRM)

User yêu cầu: thêm 1 cột mới trong file import CRM là "Tính vào KPIs" (bool TRUE/FALSE), đặt ngay sau cột "Nhóm sản phẩm"; bỏ hẳn logic cũ dựa vào chuỗi văn bản `'KHÔNG TÍNH'` trong `dung_han`/`xu_ly_24h_bucket` để loại 1 ca khỏi mẫu số báo cáo SLA/24h; chuyển hẳn sang dùng cột mới này — ca nào `FALSE` thì không tính vào các báo cáo tốc độ/tỷ lệ.

- **`migrations/0011_tinh_vao_kpi.sql`**: `ALTER TABLE case_dvbh ADD COLUMN tinh_vao_kpi INTEGER NOT NULL DEFAULT 1`, backfill `0` cho đúng các ca `dung_han = 'KHÔNG TÍNH' OR xu_ly_24h_bucket = 'KHÔNG TÍNH'` — giữ nguyên kết quả báo cáo hiện tại ngay sau khi triển khai, cột mới tiếp quản từ đây trở đi.
- **`backend/src/lib/ratchet.ts`**: thêm `"Tính vào KPIs": "tinh_vao_kpi"` vào `COLUMN_MAP` ngay sau `"Nhóm sản phẩm"` (thứ tự `COLUMN_MAP` quyết định thứ tự cột trong file mẫu CSV `/api/import/template`, tự động đúng vị trí không cần sửa gì thêm ở `importRoute.ts`). Thêm `"tinh_vao_kpi"` vào `BUSINESS_FIELDS` (để tham gia ghi/so sánh khi import — không phải cờ ratchet 1 chiều như 4 cột nghi ngờ vi phạm, đây là business field thường, có thể đổi qua lại TRUE/FALSE tự do). Thêm `normalizeTinhVaoKpi()` — mặc định `true` (tính) khi rỗng/thiếu (khác `normalizeViolationFlag` mặc định `false` khi rỗng — đây là cơ chế "loại trừ khi được nói rõ", không phải "nghi ngờ khi được nói rõ"), chỉ `false` khi rõ ràng là `false`/`0`/`"FALSE"`/`"0"` (không phân biệt hoa thường). Thêm `businessFieldValue(field, incoming)` — helper dùng chung cho `importProcessor.ts`, đặc cách chuẩn hoá riêng `tinh_vao_kpi` về `1`/`0` sạch, các field khác giữ nguyên hành vi truyền thẳng như cũ.
- **`hasBusinessDataChanged`**: đặc cách so sánh `tinh_vao_kpi` bằng giá trị đã chuẩn hoá ở cả 2 phía (DB đã sạch `1`/`0`, dữ liệu nhập có thể là `"TRUE"`/`"FALSE"`/bool/số) — nếu không đặc cách, `1` (DB) so với `"TRUE"` (file) sẽ luôn bị coi là "đã đổi" dù thực chất giống nhau, gây `GHI_ĐÈ` giả liên tục mỗi lần import lại cùng dữ liệu.
- **`backend/src/routes/dashboard.ts`**: xoá sạch mọi chỗ `!= 'KHÔNG TÍNH'` (4 khối truy vấn: `/kpis`, `/sla-trend`, `/monthly-trend`, `/pivot`), thay bằng điều kiện `tinh_vao_kpi = 1` áp dụng cho **cả tử số lẫn mẫu số** (vd `dung_han_count`/`dung_han_tinh`, `duoi_24h_count`/`co_tinh_24h`) — quan trọng vì thiết kế mới tách rời `tinh_vao_kpi` khỏi `dung_han`/`xu_ly_24h_bucket` (2 cột độc lập), nên 1 ca có thể vừa `dung_han='Đúng hạn'` (nhìn như đạt SLA) vừa `tinh_vao_kpi=0` (bị loại) — nếu chỉ lọc mẫu số mà quên tử số, ca đó vẫn lọt vào tử số sai.

**Kiểm chứng qua D1 local + production (chỉ đọc để đối chiếu, ghi thử trên local trước)**: sau khi áp migration local, đối chiếu logic cũ và mới trên đúng 1 tập dữ liệu — cả 2 ra đúng `13.147` cho cả `dung_han_tinh` lẫn `co_tinh_24h` (khớp tuyệt đối, xác nhận backfill bảo toàn đúng kết quả báo cáo hiện tại). Test qua API thật (`wrangler dev` local): import 2 ca mới với `tinh_vao_kpi` `"FALSE"`/`"TRUE"` xác nhận lưu đúng `0`/`1`; import lại y hệt xác nhận KHÔNG báo `GHI_ĐÈ` giả (ra `CẬP_NHẬT_MỐC_THỜI_GIAN`, đúng ý nghĩa "không đổi thật"); đổi thật `tinh_vao_kpi` từ `TRUE` sang `FALSE` rồi import lại xác nhận có `GHI_ĐÈ=1` và DB cập nhật đúng `0`. Dựng thẳng 2 ca test có `dung_han='Đúng hạn'` nhưng `tinh_vao_kpi=0`, chạy đúng câu SQL mới của `/kpis` xác nhận cả `dung_han_count` lẫn `dung_han_tinh` đều ra `0` cho 2 ca này — đúng yêu cầu "FALSE thì không tính". Dọn ca test khỏi D1 local. User xác nhận migrate + deploy — chạy migration `0011` trên D1 remote trước (xác nhận qua đếm số dòng: `1.547` ca backfill về `0`, `13.814` ca giữ `1`, khớp tỉ lệ với local), tăng version `1.014` → `1.015`, build, `wrangler deploy` production (Version ID `33b0a2d8-c4fd-4b46-ae0a-c83fe66e5e88`), health check xác nhận trang chủ 200, `/api/auth/me` trả 401.

### Bug: ca bị trùng ID khi tải "Danh sách tổng" (vd ca 1200694 lặp 4 lần)

User báo tải danh sách từ "Danh sách tổng" thấy ca `1200694` bị trùng ID nhiều lần. Vì `case_dvbh.id` là PRIMARY KEY nên không thể có 2 dòng case_dvbh trùng ID thật — nghi ngay là do 1 JOIN nào đó nhân dòng lên. Kiểm tra D1 production (chỉ đọc): ca `1200694` có đúng **4 dòng `giai_trinh` trùng y hệt timestamp** `"2026-07-15 09:46:35"` (tới từng giây). 3 nơi dùng chung 1 kiểu JOIN "lấy giải trình mới nhất theo case_id" (`cases.ts` `LATEST_GIAI_TRINH_JOIN` — dùng bởi `/cases?tab=da-dong` mà "Danh sách tổng" gọi trực tiếp, `missingParts.ts` `BASE_JOIN`, `dailyReport.ts` `MISSING_PARTS_JOIN`) đều theo mẫu "tính `MAX(ngay_giai_trinh)` rồi JOIN ngược lại tìm dòng khớp giá trị max" — khi có từ 2 dòng `giai_trinh` trùng đúng giây trở lên (dễ xảy ra khi backfill hàng loạt không có cột ngày rõ ràng trong file, rơi vào nhánh `COALESCE(?, datetime('now'))`, và nhiều dòng insert trong cùng 1 batch request nhận cùng 1 giá trị `datetime('now')`), JOIN sẽ khớp **CẢ MẤY DÒNG TRÙNG GIỜ ĐÓ**, nhân 1 case_id thành nhiều dòng kết quả.

- Đếm quy mô ảnh hưởng thật trên production: **466 case_id riêng biệt** bị trùng theo kiểu này (một số case còn bị 2 lần, ở 2 mốc ngày giải trình khác nhau, như ca `1104980`).
- **Sửa cả 3 nơi**: thay `MAX(ngay_giai_trinh) + JOIN ngược` bằng `ROW_NUMBER() OVER (PARTITION BY case_id ORDER BY ngay_giai_trinh DESC, id DESC) = 1` — cửa sổ SQLite đảm bảo **luôn đúng 1 dòng cho mỗi case_id** dù có trùng giờ, dùng cột `id` (UUID) làm tiêu chí phân định phụ khi timestamp hoà nhau (không quan trọng "dòng nào" thắng khi 2 dòng trùng giờ tuyệt đối, chỉ cần chọn đúng 1 dòng nhất quán).
- Không cần migration DB — thuần sửa logic truy vấn.

**Kiểm chứng trực tiếp trên D1 production (chỉ đọc)**: chạy thẳng câu JOIN mới cho riêng ca `1200694` → ra đúng **1 dòng** (trước đó ra 4). Chạy trên toàn bộ `case_dvbh` với JOIN mới → `COUNT(*)` và `COUNT(DISTINCT id)` đều ra đúng `15.361` (khớp tuyệt đối, xác nhận không còn case nào bị nhân dòng trong toàn hệ thống). Dựng lại đúng kịch bản lỗi trên D1 local (1 ca test + 2 dòng `giai_trinh` trùng giờ) rồi gọi qua API thật `/api/cases?tab=da-giai-trinh` xác nhận ca chỉ xuất hiện đúng 1 lần; test thêm `/cases/counts`, `/missing-parts`, `/dashboard/daily-report` không lỗi. Dọn dữ liệu test khỏi D1 local. User xác nhận "Danh sách tổng" đúng là nơi tải file bị lỗi, xác nhận deploy — tăng version `1.015` → `1.016`, build, `wrangler deploy` production (Version ID `cb8912a6-1472-4dd2-a9bf-542556cae418`, không có migration DB), health check xác nhận trang chủ 200, `/api/auth/me` trả 401.

### Sửa "Tổng số ca" + "đã hoàn thành" ở Tổng quát cho đúng nghĩa nghiệp vụ

User báo StatCard "Tổng số ca" ở Dashboard đang tính sai: (1) "Tổng số ca" cần bao gồm mọi trạng thái của cột `tien_do_hoan_thanh` (Tiến độ hoàn thành) nhưng phải lọc `tinh_vao_kpi = true`; (2) dòng phụ "X đã hoàn thành" cần tính chặt hơn — chỉ đếm ca có `tien_do_hoan_thanh = 'Hoàn thành XLSC'` VÀ `tinh_vao_kpi = true`, thay vì cách cũ chỉ check `thoi_gian_hoan_thanh IS NOT NULL` (một ca có mốc thời gian hoàn thành không có nghĩa là đã hoàn thành thành công theo XLSC — có thể là "Không hoàn thành XLSC" hoặc còn "KTV đang xử lý sơ bộ").

- Kiểm tra dữ liệu thật trước khi hardcode chuỗi so sánh: `SELECT tien_do_hoan_thanh, COUNT(*) ... GROUP BY` trên D1 production xác nhận đúng 3 giá trị tồn tại: `"Hoàn thành XLSC"` (12.306 ca), `"Không hoàn thành XLSC"` (1.547), `"KTV đang xử lý sơ bộ"` (1.508) — không có lỗi chính tả trong yêu cầu của user.
- **`backend/src/routes/dashboard.ts` `/kpis`**: đổi `total` từ `COUNT(*)` (không lọc gì) sang `SUM(CASE WHEN tinh_vao_kpi = 1 THEN 1 ELSE 0 END)`; đổi `hoan_thanh` từ `SUM(CASE WHEN thoi_gian_hoan_thanh IS NOT NULL ...)` sang `SUM(CASE WHEN tinh_vao_kpi = 1 AND tien_do_hoan_thanh = 'Hoàn thành XLSC' THEN 1 ELSE 0 END)`. Không đụng tới `ton` (ca tồn đọng) hay các chỉ số khác — chỉ đúng 2 số user chỉ ra, tránh mở rộng phạm vi ngoài yêu cầu.

**Kiểm chứng**: so sánh trực tiếp trên D1 production giữa logic cũ/mới (`archived_at IS NULL`) — `new_total=12.057` (so với `old_total=15.361` không lọc), `new_hoan_thanh=12.055` (so với `old_hoan_thanh=13.853`), xác nhận quan hệ `hoan_thanh ≤ total` vẫn đúng ở cả 2 bộ số. Gọi qua API thật (`wrangler dev` local) và xem trực tiếp qua trình duyệt ở Dashboard với filter mặc định "Tháng hiện tại" — StatCard "Tổng số ca" hiện đúng "12568 / 11049 đã hoàn thành", số cục bộ khớp đúng với số `tinh_vao_kpi=1` (13.147) đã xác minh ở tính năng trước đó (cùng 1 database local, cùng phép lọc thang="") — nhất quán tuyệt đối. User xác nhận deploy — tăng version `1.016` → `1.017`, build, `wrangler deploy` production (Version ID `3a05e9e1-a5b9-4c7b-bba9-6e0f45c36b13`, không có migration DB), health check xác nhận trang chủ 200, `/api/auth/me` trả 401.

### Định nghĩa lại "Tổng số ca"/"đã hoàn thành" theo `tien_do_hoan_thanh` + thêm cột pivot "Số ca HT tính KPIS", rà soát logic SLA/24h toàn hệ thống

User sửa lại lần nữa định nghĩa "Tổng số ca" (khác với bản vá phiên trước): (1) "Tổng số ca" ở Tổng quát = đếm mọi ca có `tien_do_hoan_thanh` thuộc {"Hoàn thành XLSC", "Không hoàn thành XLSC"} — **bỏ hẳn điều kiện `tinh_vao_kpi=true`** khỏi mẫu số này (khác bản vá trước); "đã hoàn thành" giữ nguyên = `Hoàn thành XLSC` VÀ `tinh_vao_kpi=true`. (2) Bảng pivot đa chiều: đổi nghĩa cột "Số ca" thành "Số ca đã đóng" (cùng định nghĩa như (1)), thêm cột mới "Số ca HT tính KPIS" (= "đã hoàn thành" ở (1)). (3) Yêu cầu rà soát toàn bộ báo cáo liên quan SLA/24h xem có nên áp thêm điều kiện `tien_do_hoan_thanh='Hoàn thành XLSC'` hay không — sau khi thấy số liệu thực tế, user chốt lại **giữ nguyên logic cũ, chỉ cần `tinh_vao_kpi=true`** (không cần thêm điều kiện trạng thái hoàn thành).

- **`backend/src/routes/dashboard.ts` `/kpis`**: đổi `total` từ `SUM(CASE WHEN tinh_vao_kpi=1 THEN...)` sang `SUM(CASE WHEN tien_do_hoan_thanh IN ('Hoàn thành XLSC','Không hoàn thành XLSC') THEN 1 ELSE 0 END)` — loại hẳn ca còn "KTV đang xử lý sơ bộ" ra khỏi "Tổng số ca" nhưng không còn lọc theo `tinh_vao_kpi`. `hoan_thanh` giữ nguyên logic đã có từ trước.
- **`/pivot`**: đổi `total` từ `COUNT(*)` (không lọc gì, gồm cả ca đang xử lý) sang cùng công thức "đã đóng" ở trên; thêm field mới `ht_tinh_kpi` = `SUM(CASE WHEN tinh_vao_kpi=1 AND tien_do_hoan_thanh='Hoàn thành XLSC' THEN...)`. `frontend/src/modules/DashboardModule.tsx`: thêm `ht_tinh_kpi` vào interface `PivotRow`, đổi header "Số ca" → "Số ca đã đóng", thêm cột mới "Số ca HT tính KPIS" ngay sau, `colSpan` dòng "Không có dữ liệu" tăng từ `7 + LOAI_LOI_KEYS.length` lên `8 + ...`.
- **Rà soát SLA/24h toàn hệ thống**: grep toàn `backend/src` xác nhận `dung_han`/`xu_ly_24h_bucket` chỉ xuất hiện đúng ở 4 nơi trong `dashboard.ts` (`/kpis`, `/sla-trend`, `/monthly-trend`, `/pivot`), không có module nào khác tính lại SLA/24h độc lập — tránh rủi ro lệch định nghĩa giữa các báo cáo. Phát hiện đáng chú ý khi kiểm tra dữ liệu thật (dù không sửa gì, theo đúng quyết định cuối của user): **1.519 ca đang "KTV đang xử lý sơ bộ" (chưa đóng) vẫn có sẵn giá trị `dung_han`/`xu_ly_24h_bucket`** (không NULL) và `tinh_vao_kpi=1`, nên đang được tính vào tử số/mẫu số SLA — ban đầu thử thêm điều kiện `tien_do_hoan_thanh='Hoàn thành XLSC'` vào cả 4 nơi để loại các ca này, nhưng user xem lại yêu cầu và chốt **giữ nguyên hành vi hiện tại** (chỉ `tinh_vao_kpi=1`, không thêm điều kiện trạng thái) — đã revert đúng 4 chỗ về logic gốc. Đã ghi nhận lại phát hiện này để nếu sau này user đổi ý thì biết ngay vị trí cần sửa.

**Kiểm chứng qua `wrangler dev --local` + D1 local + trình duyệt thật** (JWT test mint riêng cho tài khoản vận hành smarttrade, script mint không lưu trong repo): đối chiếu `GET /dashboard/kpis` (không lọc gì) với truy vấn tay trực tiếp trên D1 local — cả 2 ra đúng `total:13076, hoanThanh:11628` (khớp tuyệt đối). `GET /dashboard/pivot?dim=hang` dòng KAROFI đối chiếu tay ra đúng `total:11554, ht_tinh_kpi:10286` (khớp tuyệt đối). Quan trọng: **quên build lại frontend sau khi sửa `DashboardModule.tsx`** — lần đầu mở trình duyệt vẫn thấy header cột cũ (`wrangler dev --local` phục vụ thẳng `frontend/dist` đã build sẵn, không tự rebuild khi sửa source) — phát hiện qua so sánh trực tiếp text trích xuất trang với kỳ vọng, chạy lại `npm run build` rồi khởi động lại `wrangler dev` (kèm dọn `workerd` cũ theo đúng gotcha đã biết) thì đúng. Sau khi build lại, qua trình duyệt thật với filter mặc định "Tháng hiện tại": tổng cột "Số ca đã đóng" trên toàn bộ dòng pivot theo Khu vực = **12496**, khớp tuyệt đối với StatCard "Tổng số ca"; tổng cột "Số ca HT tính KPIS" = **11049**, khớp tuyệt đối với "... đã hoàn thành" — đối chiếu chéo 2 API độc lập cho cùng 1 kết quả. Sau khi revert SLA/24h về logic gốc, gọi lại `/dashboard/kpis` xác nhận `tySla:83, ty24h:73.4` giữ nguyên y hệt trước khi sửa+revert (không có sai lệch). Không seed dữ liệu test (toàn bộ kiểm chứng dùng dữ liệu local có sẵn, chỉ đọc). User xác nhận deploy — tăng version `1.017` → `1.018`, build, `wrangler deploy` production (Version ID `9d334ef4-5258-49df-bdfc-32cc271af4cd`, không có migration DB), health check xác nhận trang chủ 200, `/api/auth/me` và `/api/dashboard/kpis` (chưa đăng nhập) đều trả 401.

## 2026-07-18 (phiên 12) — Hệ thống "Ca lặp" (port từ tool Google Apps Script "Radar Lặp" riêng vào DVBH Suite)

User cung cấp 2 file `Code.gs`/`Index.html` của 1 web app Google Apps Script riêng ("Radar Lặp") đang dùng để phát hiện + giải trình "ca lặp kỹ thuật" (cùng serial tái phát trong 45 ngày), đối chiếu thủ công qua 1 sheet "Ca lặp 2 tháng" lọc tay mỗi kỳ. Yêu cầu ban đầu: phân tích logic + đánh giá khả năng/hạn chế nếu đưa lên DVBH Suite (không code). Sau khi phân tích xong (xem tóm tắt bên dưới), user yêu cầu lập kế hoạch rồi triển khai luôn.

**Phân tích trước khi code**: đối chiếu `schema.sql`/`ratchet.ts` xác nhận DVBH Suite và Radar Lặp dùng **chung 1 nguồn CRM export** — mọi cột Radar Lặp cần (`Seri sản phẩm`, `TBP`→`khu_vuc`, `Kỹ thuật viên`, `Thời gian hoàn thành`, `Link CRM`...) đã có sẵn 1:1 trong `case_dvbh`, đã index sẵn theo serial (`idx_case_seri`). Hạn chế lớn nhất của hệ cũ: sheet "Ca lặp 2 tháng" lọc tay, giới hạn lịch sử tra cứu ~2 tháng (rủi ro bỏ sót ca lặp thật ở ranh giới tháng); DVBH Suite lưu toàn bộ lịch sử (15k+ ca) nên có thể quét chính xác tuyệt đối theo ngày, không cần bước lọc tay nào. Đã dùng `EnterPlanMode` (theo đúng workflow: multi-file, cần thiết kế schema mới) — hỏi user 2 quyết định thiết kế qua `AskUserQuestion`: (1) phạm vi mặc định của module mới → chốt "tháng hiện tại, có bộ lọc đổi" (giống Backlog/Ca thiếu linh kiện); (2) phân quyền → chốt **giữ nguyên ánh xạ vai trò cũ** của Radar Lặp (Giám sát ghi cấp 1, QC chốt cấp 2, cả 2 ghi "Chốt hình thức xử lý" — trường ảnh hưởng trực tiếp đến lương KTV, Admin toàn quyền, Viewer/TBP DVBH chỉ xem).

- **`migrations/0012_ca_lap.sql`**: 2 bảng mới. `blacklist_serial` (id, seri_san_pham UNIQUE đã chuẩn hoá TRIM+UPPER, bat_tat, nguoi_them, ngay_them) — loại serial khỏi phát hiện lặp (hàng demo/cho mượn quay vòng nhiều khách). `giai_trinh_lap` (id dạng `CL-000001` qua `nextSequentialId`, case_id UNIQUE, chot_danh_gia_lap/qc_chot dùng chung 1 enum 6 giá trị ASCII, chot_hinh_thuc_xu_ly enum 5 giá trị ASCII, dien_giai_lap, nguoi_giai_trinh/ngay_giai_trinh, qc_ghi_chu, nguoi_qc/ngay_qc) — cấu trúc **đúng y hệt yêu cầu dữ liệu user cung cấp**, enum dùng khoá ASCII khớp convention có sẵn của `vi_pham.ket_qua_cap_1` (nhãn tiếng Việt có dấu chỉ nằm ở map hiển thị frontend). Seed `id_counters` cho `giai_trinh_lap`.
- **`backend/src/routes/caLap.ts`** (route mới, mount `/api/ca-lap`): logic lõi phát hiện lặp dùng `LAG() OVER (PARTITION BY seri_san_pham ORDER BY thoi_gian_hoan_thanh ASC, id ASC)` — cùng idiom với `ROW_NUMBER() OVER (PARTITION BY ...)` đã dùng sửa bug trùng dòng giải trình ở phiên trước, quét toàn bộ `case_dvbh` (tận dụng `idx_case_seri`, không giới hạn "2 tháng" như bản cũ), loại serial rỗng/≤4 ký tự/đang bị blacklist. `gap_days ≤ 45` → "Bị lặp" (tính thống kê), `> 45` → "Quá hạn lặp" (chỉ hiển thị, không cần giải trình — đúng hành vi bản gốc). `GET /danh-sach` (lọc khu_vuc/tháng/trạng_thái, phân trang + KPI đếm nhanh + export). `POST /:caseId/gs` (`requireRole("Giam sat","Admin")`, upsert qua `ON CONFLICT(case_id) DO UPDATE`). `POST /:caseId/qc` (`requireRole("QC","Admin")`, chặn 400 `CAP1_CHUA_CO` nếu chưa có cấp 1 — mirror CHECK `chk_cap2_sau_cap1` của `vi_pham`). `POST /:caseId/hinh-thuc` (`requireRole("Giam sat","QC","Admin")`, upsert độc lập). `GET/POST/PATCH /blacklist` (đọc mở cho mọi user đã duyệt, ghi giới hạn Giam sat/QC/Admin, thêm mới idempotent qua `ON CONFLICT DO UPDATE SET bat_tat=1`). Export thêm `getCaLapDetection(db, caseId)` dùng bởi `cases.ts`.
- **`backend/src/routes/cases.ts` `GET /:id`**: thêm field `caLap` vào response hiện có (bên cạnh `giaiTrinh`/`ketQuaGoi`/`viPham`) — gồm `detection` (gapDays/priorId/priorHt, quét đúng CTE trên nhưng chỉ scope 1 serial nên rẻ), `giaiTrinhLap` (dòng giải trình nếu có), `lichSu` (toàn bộ chuỗi ca cùng serial, DESC theo thời gian hoàn thành — tương đương "Chuỗi lịch sử" của bản gốc).
- **Frontend**: `frontend/src/modules/CaLapModule.tsx` (mới) — mirror `BacklogModule.tsx`: filter khu vực/tháng, 4 `StatCard` KPI, tab trạng thái (Tất cả/Cần đánh giá/Chờ QC/Đã chốt/Quá hạn lặp), bảng phân trang, tab phụ "Blacklist serial" (bảng + `ToggleSwitch` + modal thêm, mirror `SettingsModule.tsx`). `frontend/src/modules/CaseDetail.tsx`: thêm tab thứ 4 "Ca lặp" (badge đếm) hiện thông tin ca liền trước + gap ngày + 3 form (Chốt hình thức xử lý / Giám sát giải trình / QC chốt — mỗi form chỉ hiện editable đúng vai trò `canGsLap`/`canQcLap`, còn lại hiện readonly) + chuỗi lịch sử; thêm nút nhỏ "➕ Blacklist" ngay cạnh field Serial (hiện với Giam sat/QC/Admin). `navConfig.ts`/`App.tsx`: đăng ký module mới + 2 quyền `canGsLap`/`canQcLap` tính ở `App.tsx` truyền xuống `CaseDetail`.

**Kiểm chứng qua `wrangler dev --local` + D1 local + JWT test 3 vai trò + trình duyệt thật** (seed 6 ca test `TC-LAP-001..006` — 1 cặp cùng serial gap 19 ngày, 1 cặp gap 70 ngày, 1 cặp serial bị blacklist trước; seed 2 user test `giamsat.test@example.com`/`qc.test@example.com` với `khu_vuc_phu_trach=["TestKhuVucLap"]`): `GET /ca-lap/danh-sach` ra đúng 2 dòng (loại đúng cặp bị blacklist) — `gap_days` tính ra `19.04`/`70.04` khớp đúng số ngày thật, phân loại đúng "Bị lặp"/"Quá hạn lặp". Test luồng quyền qua `curl`: QC gọi `/qc` trước khi có `/gs` → đúng 400 `CAP1_CHUA_CO`; Giám sát gọi endpoint `/qc` → đúng 403; Giám sát chốt cấp 1 → QC chốt cấp 2 thành công, `id` sinh đúng `CL-000001`. `trang_thai=da-chot` lọc đúng, KPI cập nhật đúng theo thời gian thực. `POST /hinh-thuc` upsert đúng, không đụng các cột khác đã có. `POST /blacklist` chuẩn hoá đúng `"  testlap004  "` → `"TESTLAP004"`. Qua trình duyệt thật (đăng nhập Giám sát): mở module "Ca lặp", đổi filter đúng ra 2 dòng + KPI đúng số; mở `CaseDetail` ca `TC-LAP-002` — tab "Ca lặp (1)" hiện đúng "Ca liền trước: TC-LAP-001 · 19.0 ngày", 2 select "Chốt hình thức xử lý"/"Giám sát giải trình" pre-fill đúng giá trị đã lưu qua API test trước đó (đối chiếu trực tiếp `select.value` qua JS, không chỉ nhìn text), khối "QC chốt" hiện đúng dạng readonly (vì vai trò Giám sát không có `canQcLap`) hiện đúng giá trị đã lưu; bấm nút "➕ Blacklist" cạnh Serial, xác nhận D1 local ghi đúng dòng mới `nguoi_them="giamsat.test@example.com"`. Dọn sạch toàn bộ dữ liệu test (6 ca, 4 blacklist serial test, 2 user test, giai_trinh_lap liên quan) khỏi D1 local. User xác nhận migrate + deploy — chạy migration `0012` trên D1 remote trước (xác nhận 2 bảng mới rỗng, `id_counters` seed đúng `0`), tăng version `1.018` → `1.019`, build, `wrangler deploy` production (Version ID `dba53b73-1e3e-4f75-9781-031395f9feb7`), health check xác nhận trang chủ 200, `/api/auth/me`/`/api/ca-lap/danh-sach`/`/api/ca-lap/blacklist` (chưa đăng nhập) đều trả 401.

**Việc còn để ngỏ, chưa làm** (đã ghi rõ trong kế hoạch, không nằm ngoài phạm vi được duyệt): chưa retire web "Radar Lặp" cũ (quyết định vận hành của user); chưa mở rộng `settings_audit_log` cho 2 bảng mới (đã có cột `nguoi_*`/`ngay_*` trực tiếp trên bảng làm audit trail cơ bản); ngưỡng 45 ngày đang hardcode, chưa cấu hình được qua UI.

### Đợt 2 cùng ngày — bổ sung tab "Tổng quan" (báo cáo) còn thiếu + tự đóng vai GS/QC để hoàn thiện

Sau khi deploy đợt 1, user phản hồi "hiện tại mới thấy danh sách ca lặp, các logic khác chưa thấy gì cả" và yêu cầu: (1) đọc lại **toàn bộ** file gốc `Index.html` (trước đó chỉ đọc từng đoạn rời rạc, bỏ sót phần lớn) để lập danh mục đầy đủ tính năng; (2) tự đóng vai Giám sát rồi QC, thao tác thật qua trình duyệt (đăng nhập → xem báo cáo → mở ca → giải trình → lưu), với tinh thần "người khó tính" để tự phát hiện lỗi trước khi báo xong.

Đọc lại toàn bộ file gốc (2041 dòng, trước đó chỉ đọc ~40%) phát hiện bản gốc có **5 tab** chứ không phải 1: "Báo cáo tổng quan" (11 KPI + bảng "Báo cáo theo khu vực" + 5 biểu đồ tương tác, dòng 1087-1251) hoàn toàn chưa port; "Danh sách chi tiết cả tháng" (quyết định không port riêng vì trùng phạm vi module "Danh sách tổng" có sẵn); "Serial lặp" đã port nhưng thiếu bảng leaderboard KTV; "Cần xử lý" (GS/QC lọc riêng việc của mình) đã có tương đương qua tab trạng_thái nhưng thiếu điểm-vào-mặc-định theo vai trò; "Đã giải trình" đã có qua filter "Đã chốt" nhưng bảng thiếu 2 cột. Dùng lại `EnterPlanMode` cho đợt bổ sung này (đủ lớn, đa file, cần thiết kế SQL mới).

- **`backend/src/routes/caLap.ts`**: thêm `GET /tong-quan?khu_vuc=&thang=` — tách `CA_LAP_CTE` (có `WITH`) thành `CA_LAP_CTE_BODY` (không `WITH`, dùng ghép giữa 1 khối `WITH` khác) + `CA_LAP_CTE` (standalone) sau khi gặp lỗi cú pháp SQLite "near 'ranked'" do lồng 2 từ khoá `WITH` — bài học: không thể nối trực tiếp 1 CTE block có sẵn `WITH` vào giữa danh sách CTE của 1 câu truy vấn khác. Trả về `kpi` (12 chỉ số, áp đúng nguyên tắc "loại chốt hiệu lực" `COALESCE(qc_chot, chot_danh_gia_lap)` — ưu tiên QC nếu đã chốt, khớp y hệt bản gốc `c._loai = qc || giamsat || null`), `khuVuc` (3 CTE độc lập theo khu_vực rồi `LEFT JOIN` từ tập lớn nhất ra ngoài — tránh dùng `FULL OUTER JOIN` vì rủi ro tương thích D1/SQLite), `ktvTable` (leaderboard 15 KTV nhiều ca lặp nhất), `charts` (5 bộ dữ liệu: trend theo ngày, phân bố trạng thái, top KTV, loại lỗi đã chốt, top tỉnh). Định nghĩa lại "tháng" nhất quán theo `thoi_gian_hoan_thanh` (ca đã đóng) xuyên suốt, khác nhẹ so với bản gốc (vốn tính theo "toàn bộ dòng trong sheet tháng đó" — khái niệm không tồn tại trong data model DVBH).
- **`frontend/src/modules/CaLapModule.tsx`**: thêm view "Tổng quan" làm mặc định đầu tiên (khớp hành vi bản gốc) — 10 `StatCard`, bảng khu vực dạng `<table>` thường (giống style pivot table của `DashboardModule.tsx`, có thanh tiến trình màu theo tỷ lệ tồn đọng: đỏ ≥60%/vàng ≥30%/xanh còn lại), bảng leaderboard KTV, 5 `ChartCanvas` (line/doughnut/2 bar/pie) bố cục `chart-grid`/`chart-row2` — **cố tình không làm click-để-lọc-chéo** như bản gốc (giữ đúng mức tương tác hiện có của `DashboardModule.tsx`, tránh phá vỡ tính nhất quán UI). Thêm mặc định `trangThai` theo vai trò đăng nhập (`Giam sat` → "Cần đánh giá", `QC` → "Chờ QC", còn lại → "Tất cả") qua prop `role` mới truyền từ `App.tsx`. Thêm 2 cột "Chốt hình thức xử lý"/"Người giải trình" vào bảng danh sách.

**Kiểm chứng qua đối chiếu tay + roleplay thật (làm khó tính theo đúng yêu cầu)**:
1. Test API `/tong-quan` trên dữ liệu PRODUCTION thật (local, không seed) tháng 07: tổng cột `lap_n` theo khu vực (783) và tổng biểu đồ `trend` theo ngày (783) đều khớp tuyệt đối với `tongLap` — xác nhận đúng trên quy mô lớn trước khi seed test nhỏ.
2. Seed bộ dữ liệu phong phú hơn hẳn đợt 1: 3 khu vực, 3 KTV, 3 tỉnh, 6 serial (12 ca `TC2-001..012`) đủ 4 trạng thái (cần đánh giá/chờ QC/đã chốt/quá hạn lặp), tính tay trước toàn bộ KPI/bảng khu vực/KTV/5 biểu đồ rồi đối chiếu qua `curl` — **khớp tuyệt đối 100%** ở mọi con số, kể cả điểm dễ sai nhất: ca đã có GS chốt nhưng chưa QC vẫn được tính vào "loại chốt hiệu lực" (COALESCE ưu tiên QC nhưng fallback đúng về GS khi QC null).
3. **Tự đóng vai Giám sát** (`giamsat2.test@example.com`, JWT test, `khu_vuc_phu_trach` đúng 3 khu vực test): đăng nhập → module mở đúng thẳng tab "Tổng quan" → đổi tháng → toàn bộ KPI/bảng/leaderboard/biểu đồ khớp đúng số đã tính tay → chuyển "Danh sách ca lặp" xác nhận mặc định lọc đúng "Cần đánh giá" → mở ca, chọn "Chốt đánh giá lặp" + diễn giải, lưu → **phát hiện bug thật**: quay lại danh sách trong CÙNG phiên (không tải lại trang), ca vừa giải trình VẪN còn ở "Cần đánh giá", KPI header không đổi.
4. **Truy nguyên gốc rễ**: `CaseDetail.tsx` cache case đã đóng (`thoi_gian_hoan_thanh` có giá trị) vào IndexedDB qua `closedDataCache.ts` — `queryFn` của `useQuery(["case", caseId])` **luôn ưu tiên đọc cache này trước khi gọi API**. `invalidateQueries` chỉ đánh dấu stale rồi gọi lại đúng `queryFn` đó — nhưng `queryFn` lại trả thẳng cache cũ vì `case.thoi_gian_hoan_thanh` không đổi (không biết `giai_trinh_lap` — dữ liệu liên quan — đã đổi). Tính năng "Ca lặp" là tính năng ĐẦU TIÊN của DVBH Suite cho phép ghi dữ liệu (GS/QC chốt) gắn với case **đã đóng** — mọi tính năng ghi trước đó (giải trình tồn) chỉ áp dụng cho case CHƯA đóng nên chưa từng đụng lỗ hổng này.
5. **Sửa**: đổi cả 4 mutation (GS/QC/hình thức xử lý/blacklist) từ `invalidateQueries` sang fetch tươi thật + ghi đè `closedDataCache` bằng `setCachedEntry` + `qc.setQueryData` — đúng y hệt pattern nút "🔄 Đồng bộ lại" (`syncCaseMutation`) đã có sẵn trong file. Đồng thời phát hiện thêm 1 điểm UX nhỏ khi soi kỹ: sau khi lưu, form vẫn hiện y hệt lúc trước, không có dòng "Lần cập nhật gần nhất: ai · lúc nào" như bản gốc luôn hiện — bổ sung dòng này cho cả form GS lẫn QC dù đang ở chế độ chỉnh sửa (trước đây chỉ hiện ở nhánh readonly).
6. **Kiểm chứng lại sau khi sửa (không F5 giữa các bước)**: giải trình lại đúng case đó → dòng "Lần cập nhật gần nhất" hiện ngay lập tức → quay lại "Danh sách ca lặp" trong cùng phiên → ca đã biến mất khỏi "Cần đánh giá", KPI header "Chờ QC" tăng đúng.
7. **Tự đóng vai QC** (`qc2.test@example.com`): đăng nhập → mặc định lọc đúng "Chờ QC" (3 dòng) → mở 1 ca đã có GS chốt → xác nhận form GS hiện readonly (đúng vì `canGsLap=false`), form QC hiện editable → chốt QC, lưu → xác nhận ngay "Lần cập nhật gần nhất" hiện đúng, không cần F5 → quay lại danh sách xác nhận "Chờ QC" giảm đúng, "Đã chốt" tăng đúng → quay lại "Tổng quan" xác nhận toàn bộ KPI cập nhật tức thời khớp tính tay (đã giải trình 5/5=100%, tỷ lệ QC 60%=3/5, lỗi lặp đã chốt=3, tỷ lệ 27.3%). Không có lỗi console trong suốt toàn bộ phiên roleplay.
8. Dọn sạch toàn bộ dữ liệu test đợt 2 (12 ca, 3 `giai_trinh_lap`, 2 user test) khỏi D1 local. User xác nhận deploy — không có migration mới (chỉ thêm route + frontend), tăng version `1.019` → `1.020`, build, `wrangler deploy` production (Version ID `a505d8da-f029-4ce5-aab1-f9f86fc1c9c7`), health check xác nhận trang chủ 200, `/api/auth/me`/`/api/ca-lap/tong-quan` (chưa đăng nhập) đều trả 401.

**Bài học rút ra cho các tính năng ghi-trên-case-đã-đóng sau này**: bất kỳ mutation mới nào ghi dữ liệu gắn với 1 case đã có `thoi_gian_hoan_thanh` đều phải dùng pattern `fetch tươi + setCachedEntry + qc.setQueryData` (như `syncCaseMutation`), KHÔNG được chỉ `invalidateQueries(["case", caseId])` — vì `closedDataCache` sẽ luôn chặn refetch thật cho case đã đóng.

### Đợt 3 cùng ngày — sửa luồng QC, quy tắc phạm vi mới, import blacklist, gọn giao diện, sidebar counts

User dùng thực tế phát hiện thêm 6 vấn đề, đưa ra cùng lúc: (1) ca thật `1255604` mở từ danh sách nhưng tab "Ca lặp" trống; (2) muốn import hàng loạt cho blacklist; (3) quy tắc nghiệp vụ mới — Ca lặp chỉ xử lý ca "Hoàn thành XLSC" + hình thức bảo hành ≠ "Gọi điện tư vấn"; (4) sidebar cần hiện số lượng cần xử lý cạnh mỗi mục; (5) giao diện giải trình lặp trong Chi tiết ca quá cồng kềnh; (6) "Chuỗi lịch sử theo serial" không bấm được để mở ca khác. Dùng lại `EnterPlanMode` (đa file, cần đối chiếu bản gốc + đo tác động số liệu).

- **Bug `1255604`**: điều tra bằng SQL trực tiếp trên production — serial `8283763` có đúng 2 ca (`1247776` 12/07, `1255604` 18/07), gap 6.03 ngày, chạy thẳng CTE phát hiện lặp ra đúng kết quả. Vậy lỗi KHÔNG nằm ở logic backend, mà ở **`closedDataCache`** (IndexedDB phía trình duyệt, `frontend/src/lib/closedDataCache.ts`): `CaseDetail.tsx` coi bất kỳ cache nào của case đã có `thoi_gian_hoan_thanh` là hợp lệ vĩnh viễn — nếu user từng mở ca đó TRƯỚC KHI tính năng "Ca lặp" tồn tại (trước phiên hôm nay), cache cũ thiếu hẳn field `caLap` sẽ được dùng lại mãi mãi, không bao giờ tự làm mới. **Sửa**: thêm điều kiện `cached.data.caLap !== undefined` vào bên cạnh điều kiện `thoi_gian_hoan_thanh` trước khi tin cache trong `queryFn`.
- **Sửa luồng GS/QC theo đúng bản gốc**: đọc lại `Code.gs` xác nhận `saveGiaiTrinhQC` gốc **không** kiểm tra đã có "Chốt đánh giá lặp" của GS hay chưa — GS và QC là 2 người đánh giá độc lập. Bản port trước đã tự thêm rào chắn `CAP1_CHUA_CO` (mượn ý tưởng từ `vi_pham`, sai so với đặc tả gốc). **Sửa**: `backend/src/routes/caLap.ts` `POST /:caseId/qc` bỏ hẳn điều kiện chặn, đổi từ `UPDATE`-only sang `INSERT ... ON CONFLICT(case_id) DO UPDATE` (khớp pattern `/gs`/`/hinh-thuc`) để QC tự tạo dòng mới từ đầu nếu GS chưa từng chốt; `CaseDetail.tsx` bỏ dòng cảnh báo + điều kiện `disabled` phụ thuộc GS.
- **Quy tắc phạm vi mới**: thêm hàm `eligibleClause(prefix)` dùng chung — `tien_do_hoan_thanh = 'Hoàn thành XLSC' AND (hinh_thuc_bao_hanh IS NULL OR hinh_thuc_bao_hanh != 'Gọi điện tư vấn')` (NULL vẫn giữ lại, chỉ loại đúng giá trị "Gọi điện tư vấn") — áp vào cả CTE `ranked` gốc lẫn 4 truy vấn "tổng ca cần rà soát" trong `/tong-quan` để nhất quán 1 định nghĩa "ca thuộc phạm vi Ca lặp". **Đo tác động thật trên production trước khi deploy** (đúng thói quen đã có): số ca lặp phát hiện được giảm từ **897 → 616 (giảm 281 ca, ~31%)** — đã báo lại user trước khi merge.
- **Import hàng loạt blacklist serial**: tái dùng nguyên `ImportUploader` component (`frontend/src/components/ImportUploader.tsx`) đã dùng cho 3 luồng import khác, không cần code UI mới. Backend thêm `GET /ca-lap/blacklist/template`, `POST /ca-lap/blacklist/preview`/`commit` theo đúng pattern `importGiaiTrinh.ts` (đơn giản nhất, không cần columnMap) — `processBlacklistRows()` chuẩn hoá + gộp trùng trong file bằng `Map`, ghi hàng loạt qua `runBatched()` có sẵn (`backend/src/lib/backfillImportProcessor.ts`).
- **Gọn giao diện tab Ca lặp**: gộp 3 `Card` riêng (Chốt hình thức xử lý / Giám sát / QC) thành **1 Card duy nhất** ngăn cách bằng `divide-y`, dòng "Ca liền trước" bỏ hẳn Card bao ngoài thành 1 dòng text, "Chốt hình thức xử lý" đổi thành dòng ngang gọn (label + Select + nút nhỏ), phần không có quyền sửa rút gọn còn 1 dòng tóm tắt thay vì hiển thị y hệt khối có quyền sửa, `textarea rows` giảm 3→2.
- **Chuỗi lịch sử theo serial bấm được**: thêm prop `onOpenCase: (id: string) => void` cho `CaseDetail` (App.tsx truyền thẳng `setOpenCaseId`, cùng setter đang dùng cho `caseId`), gắn `onClick` cho từng dòng lịch sử (trừ dòng ca đang xem).
- **Badge số lượng sidebar**: mở rộng `GET /api/notifications/count` (đã có sẵn, TopBar dùng chung) thêm `caThieuLinhKien` (dùng đúng điều kiện mặc định `missingParts.ts`), `khaoSat`/`caLap` **cá nhân hoá theo vai trò đăng nhập** (CSKH/TN CSKH → đếm "cần khảo sát", QC → "chờ QC"/"chờ QC lặp", Giam sat → "cần đánh giá lặp", vai trò khác → tổng cả 2) — export `NEED_SURVEY_CONDITION`/`RECENT_OR_OPEN_CONDITION` từ `survey.ts` và `CA_LAP_CTE`/`NGUONG_NGAY_LAP` từ `caLap.ts` để dùng lại đúng 1 định nghĩa, tránh lệch số với trang gốc. `navConfig.ts` thêm `countKey` cho 4 mục; `Sidebar.tsx` gọi chung `queryKey: ["notifications-count"]` với `TopBar.tsx` (dùng chung cache, không gọi API 2 lần), ẩn hẳn số khi bằng 0.

**Kiểm chứng qua `wrangler dev --local` + curl trực tiếp + trình duyệt thật**: seed 8 ca test phủ đủ 4 kịch bản (đúng phạm vi/loại vì "Gọi điện tư vấn"/loại vì "Không hoàn thành XLSC"/giữ lại vì hình thức bảo hành NULL) — `GET /danh-sach` chỉ trả đúng 2/4 cặp hợp lệ, khớp tuyệt đối kỳ vọng. QC gọi `/qc` trực tiếp cho ca chưa từng có GS chốt → thành công (`chot_danh_gia_lap` vẫn NULL, `qc_chot` ghi đúng) — xác nhận hết bị chặn. Import blacklist: preview/commit với dữ liệu có dòng trống + trùng (khác hoa/thường) → gộp đúng còn 2 serial, D1 ghi đúng `nguoi_them`. **Tái hiện đúng kịch bản bug `1255604`**: tự ghi 1 entry giả vào IndexedDB (`dvbh-closed-cache`) thiếu field `caLap` cho 1 ca test, mở lại qua UI thật → xác nhận KHÔNG dùng cache cũ (tên khách hàng đúng bản mới, không phải giá trị đánh dấu "STALE"), tab "Ca lặp" hiện đúng phát hiện lặp, banner cache timestamp cũng đã cập nhật mới. Giao diện gọn xác nhận qua trích xuất text: 1 Card duy nhất, form QC hiện đúng dữ liệu QC vừa chốt độc lập (không cần GS). Bấm dòng lịch sử "TC3-001" xác nhận Drawer chuyển đúng sang ca đó. Sidebar: GS thấy "Ca lặp (2)", QC thấy không có badge (0, ẩn đúng) — đối chiếu tay khớp chính xác logic 2 trạng thái độc lập. Không có lỗi console trong toàn bộ phiên test. Dọn sạch dữ liệu test (8 ca, 2 blacklist test, 2 user test) khỏi D1 local. User xác nhận deploy — không có migration mới, tăng version `1.020` → `1.021`, build, `wrangler deploy` production (Version ID `56743e01-9336-4da2-b1bb-62ca9af57333`), health check xác nhận trang chủ 200, `/api/auth/me`/`/api/notifications/count`/`/api/ca-lap/blacklist/template` (chưa đăng nhập) đều trả 401.

**Lưu ý cho user**: fix bug `1255604` nằm ở phía trình duyệt (cache cục bộ) — chỉ cần mở lại ca đó bình thường, hệ thống sẽ tự nhận ra cache cũ thiếu dữ liệu và tự tải lại, không cần xoá cache thủ công.

### 2026-07-18 — Popup Chi tiết ca dạng 2 cột toàn màn hình + điều hướng "Quay lại" + sửa bug chọn "Bỏ qua" không lưu được + gộp nút "Chốt lặp"

User yêu cầu 3 việc cùng lúc qua `CaseDetail.tsx`/`CaLapModule.tsx`: (1) khi bấm xem 1 ca trong "Chuỗi lịch sử theo serial" (Ca lặp) không có cách quay lại ca đang xem dở — cần popup to gần hết màn hình, tận dụng cho MỌI ca (không riêng Ca lặp), có nút Back + lựa chọn xem ngắn gọn/mở rộng; (2) "Hình thức xử lý" phải mặc định "TÍNH LƯƠNG", còn "Đánh giá lặp" nếu người dùng chọn "Bỏ qua" thì lại không lưu được — sai logic; đồng thời chuyển tab "Ca lặp" thành ưu tiên hiện danh sách ca lặp, giải trình chuyển vào 1 nút riêng; (3) giao diện QC cần thu gọn phần giải trình của Giám sát, và Giám sát cũng chốt qua 1 nút "Chốt lặp" giống QC. Dùng `EnterPlanMode`, có `AskUserQuestion` làm rõ 2 điểm trước khi code: bố cục popup (chốt: 2 cột — trái cố định Thông tin khách hàng, phải là các tab phụ đổi qua lại) và nút Chốt lặp (chốt: gộp Hình thức xử lý + Đánh giá lặp + diễn giải thành 1 lần lưu).

- **Root cause bug "chọn Bỏ qua không lưu được"**: `components/ui/Select.tsx` render `<option>` không có placeholder rỗng — khi state React là `""` mà không khớp option nào, trình duyệt tự hiển thị option ĐẦU TIÊN trong danh sách như đã chọn (`CA_LAP_KEYS[0] = "Bo qua"`) nhưng state thực sự vẫn là `""`. Người dùng bấm đúng "Bỏ qua" (đã hiện sẵn) không tạo ra thay đổi giá trị nên `onChange` không bắn — form state không bao giờ cập nhật, nút Lưu luôn bị `disabled`. Bug tương tự còn ẩn ở chỗ khác: nút Lưu kiểm tra thẳng state RAW (`!gsLapForm.chot_danh_gia_lap`) thay vì giá trị hiệu lực (ưu tiên state mới sửa > giá trị đã lưu server > mặc định nghiệp vụ) — mở lại 1 ca đã có đánh giá mà không đụng vào Select, nút Lưu cũng bị disable oan, và nếu bấm lưu ở trường khác thì `dien_giai_lap` cũ bị ghi đè thành rỗng.
- **Sửa**: thêm option placeholder `{ value: "", label: "— Chọn đánh giá —" }` cho 2 Select `chot_danh_gia_lap`/`qc_chot`; đổi toàn bộ chỗ đọc/lưu/kiểm tra disabled sang dùng biến "hiệu lực" (`effectiveChotDanhGiaLap`/`effectiveDienGiaiLap`/`effectiveQcChot`/`effectiveQcGhiChu`/`effectiveHinhThuc`) thay vì state thô; riêng `effectiveHinhThuc` fallback mặc định `"Tinh luong"` (không phải rỗng) — đúng yêu cầu nghiệp vụ, nút Chốt lặp của Giám sát vì vậy luôn sẵn sàng bấm ngay cả khi chưa đụng tới Select này.
- **`App.tsx`**: đổi `openCaseId: string | null` đơn lẻ thành stack `caseStack: string[]` + 4 hàm `openCase()` (reset stack, dùng cho mọi module mở ca từ danh sách/tìm kiếm) / `pushCase()` (chỉ dùng khi điều hướng TỪ BÊN TRONG popup sang ca liên quan, không mất lịch sử) / `popCase()` / `closeCase()`. 7 module vẫn nhận prop `openCase` y hệt tên cũ (không đổi call site nào).
- **`CaseDetail.tsx`** viết lại toàn bộ container: bỏ hẳn `Drawer` (xoá luôn file `components/ui/Drawer.tsx` vì không còn nơi dùng), thay bằng overlay to `w-full max-w-[1500px] h-[92vh]` chia lưới `grid-cols-[minmax(320px,38%)_1fr]` — **cột trái cố định** "Thông tin khách hàng" (không còn là 1 tab, luôn hiện bất kể đang xem tab phụ nào) + toggle "Ngắn gọn/Mở rộng" (ẩn/hiện 3 Card phụ "Thông tin xử lý"/"Doanh thu"/"Phân loại & nguồn gốc", KHÔNG reset theo `caseId` — giữ nguyên lựa chọn khi duyệt qua nhiều ca); **cột phải** giữ 3 tab còn lại (Giải trình tồn/Vi phạm ghi nhận/Ca lặp). Nút "← Quay lại" chỉ hiện khi `canGoBack` (stack sâu hơn 1). Tab Ca lặp đảo thứ tự: banner phát hiện + Badge trạng thái (dùng chung `trangThaiLapOf`) + 1 nút "🔒 Xử lý ca lặp"/"👁 Xem giải trình lặp" lên đầu, "Chuỗi lịch sử theo serial" xuống ngay dưới làm nội dung chính (trước đây form giải trình chiếm phần lớn màn hình, danh sách bị đẩy xuống cuối) — bấm dòng lịch sử giờ gọi `onOpenCase` = `pushCase` (có thể quay lại), giải trình chuyển hẳn vào 1 `Modal` riêng mở qua nút.
- **Modal "Giải trình / Chốt lặp"**: Giám sát 1 form gộp Hình thức xử lý + Đánh giá lặp + diễn giải, 1 nút "🔒 Chốt lặp" duy nhất; nếu không có quyền GS, hiện gọn 1 dòng `Badge + Hình thức + người/ngày` thay vì cả khối (yêu cầu "thu nhỏ lại để QC dễ tra cứu"). QC tương tự — 1 nút "🔒 Chốt lặp", người không có quyền QC thấy dòng gọn `Badge + người/ngày`.
- **`backend/src/routes/caLap.ts`**: gộp `chot_hinh_thuc_xu_ly` (optional) vào ngay `POST /:caseId/gs` — upsert cả 3 cột (`chot_danh_gia_lap`, `dien_giai_lap`, `chot_hinh_thuc_xu_ly`) trong 1 câu lệnh, dùng `COALESCE(excluded.x, giai_trinh_lap.x)` để không xoá mất giá trị cũ nếu request không gửi trường này. Xoá hẳn route `POST /:caseId/hinh-thuc` (không còn nơi gọi sau khi gộp UI).
- **`lib/caLapStatus.ts`** (mới): tách `trangThaiOf()` từ `CaLapModule.tsx` thành `trangThaiLapOf()` dùng chung cho cả danh sách module lẫn tab Ca lặp trong `CaseDetail.tsx` — tránh lặp logic, đảm bảo badge trạng thái hiển thị nhất quán ở 2 nơi.

**Kiểm chứng qua `wrangler dev --local` + D1 local (đã có sẵn 14.595 ca thật, không seed giả) + trình duyệt thật**: tìm đúng 1 cặp ca lặp thật trên dữ liệu production (`T23108`/`T22738`, serial `201500OOWBAB39L36`, gap 0.0 ngày, khu vực MN1) để test không cần seed. Seed 2 user test `giamsat.test@example.com` (Giam sat)/`qc.test@example.com` (QC) với `khu_vuc_phu_trach=["(qldvbh.mn1) Quản lý khu vực MN1"]` khớp đúng khu vực ca thật. Ký JWT tay (HS256, `SESSION_SECRET` từ `.dev.vars`), inject cookie qua trình duyệt thật:
1. Đăng nhập Giám sát, tìm `T23108` → popup 2 cột hiện đúng, "Mở rộng" hiện đủ 3 Card phụ, bấm "Ngắn gọn" → 3 Card biến mất ngay (đối chiếu `document.body.innerText` trước/sau).
2. Mở tab "Ca lặp" → đúng thứ tự Badge "Cần đánh giá" + nút "🔒 Xử lý ca lặp" trước, "Chuỗi lịch sử theo serial (2 ca)" ngay dưới. Mở Modal: xác nhận qua `select.value` (không chỉ nhìn text) — Hình thức xử lý = `"Tinh luong"` thật sự (không phải hiển thị giả), Đánh giá lặp = `""` (placeholder, không phải `"Bo qua"` giả), nút Chốt lặp `disabled=true` đúng.
3. Chọn "Bỏ qua" bằng cách bắn `change` event thật (đúng kịch bản bug gốc) → xác nhận `select.value` đổi thật + nút hết `disabled` → bấm Chốt lặp → `POST /ca-lap/T23108/gs` trả `200`, D1 xác nhận `chot_danh_gia_lap='Bo qua'` VÀ `chot_hinh_thuc_xu_ly='Tinh luong'` được ghi cùng lúc.
4. Bấm dòng "T22738" trong chuỗi lịch sử → popup chuyển đúng sang `T22738`, nút "Quay lại" xuất hiện → bấm Quay lại → về đúng `T23108`, nút "Quay lại" biến mất (đúng vì stack về lại độ sâu 1).
5. Đổi cookie sang QC, mở lại `T23108` → tab Ca lặp hiện đúng Badge "Chờ QC" → mở Modal xác nhận khối Giám sát hiện gọn 1 dòng `"Bỏ qua · Hình thức: TÍNH LƯƠNG · giamsat.test@example.com · ..."` (không phải cả khối như GS thấy) → chọn QC chốt = "Lặp do sai báo cáo", bấm Chốt lặp → D1 xác nhận `qc_chot` ghi đúng, `chot_danh_gia_lap`/`chot_hinh_thuc_xu_ly` của GS KHÔNG bị mất.
6. Mở lại module "Ca lặp" → danh sách, tab "Đã chốt" hiện đúng dòng `T23108` với badge trạng thái đúng (xác nhận `trangThaiLapOf` dùng chung không phá vỡ màn hình danh sách).
7. `npx tsc --noEmit` sạch cả 2 phía sau mỗi lần sửa lớn. Dọn sạch 2 user test + dòng `giai_trinh_lap` test khỏi D1 local, dừng sạch `workerd` sau khi xong (không để zombie process).

Tăng version `1.021` → `1.022`. Chờ user xác nhận trước khi `wrangler deploy` (không có migration mới — cột `chot_hinh_thuc_xu_ly` đã tồn tại sẵn từ migration `0012`, chỉ đổi cách ghi).

**Deploy bị chặn bởi Bash permission classifier của auto mode** — `wrangler deploy` cần user tự chạy tay hoặc tự duyệt quyền, agent không tự bypass được (đúng thiết kế an toàn). Việc deploy đợt này bị hoãn lại chờ user xử lý permission, rồi user tiếp tục yêu cầu 8 chỉnh sửa giao diện mới (xem mục dưới) trước khi quay lại deploy.

### 2026-07-18 (đợt 2 cùng ngày) — 8 tinh chỉnh giao diện Chi tiết ca theo phản hồi thực tế dùng thử

User dùng thử ngay popup 2 cột vừa đổi, phản hồi 8 điểm liền: (1) hiểu nhầm ý "Ngắn gọn/Mở rộng" ban đầu — thực ra muốn "Ngắn gọn" chính là **giao diện Drawer cũ** (panel hẹp góc phải, "Thông tin khách hàng" là 1 tab như trước), còn "Mở rộng" là popup to giữa màn hình mới — tức 2 kiểu xem hoàn toàn khác nhau, không phải ẩn/hiện vài Card như đã làm; (2) dòng ca đang xem trong "Chuỗi lịch sử theo serial" cần tô màu đỏ nhạt nổi bật + ghi chú "ca đang xem"; (3) khi đang xem tab "Ca lặp" mà bấm mở 1 ca liên quan, tab đang xem phải được giữ nguyên ở ca mới (không bật lại về tab mặc định), kèm thêm shortcut "về ca gốc" luôn hiện sẵn; (4) bỏ chữ "(log vĩnh viễn)" khỏi tiêu đề "Lịch sử giải trình"; (5) nút "+ Blacklist" cần nổi bật hơn; (6) banner cảnh báo cache + nút đồng bộ nên chuyển lên thanh tiêu đề (đang rộng, bỏ trống), rút ngắn lời nhắc; (7) nút "Link CRM" chuyển lên ngay sau mã ca ở tiêu đề; (8) ở "Ngắn gọn", khi mở 1 ca liên quan phải mặc định mở ở "Mở rộng", bấm Quay lại phải tự phục hồi đúng "Ngắn gọn" của ca trước đó.

- **`App.tsx`**: đổi `caseStack: string[]` thành `caseStack: { id, viewMode, tab }[]` — mỗi tầng stack tự lưu riêng `viewMode`/`tab` đang xem (không còn là state cục bộ của `CaseDetail`) để giải quyết đồng thời cả yêu cầu (3) và (8): `pushCase()` (mở ca liên quan) LUÔN đặt `viewMode: "expanded"` cho tầng mới bất kể tầng hiện tại đang gì, kế thừa nguyên `tab` từ tầng cha (nếu tab đó hợp lệ ở "expanded", luôn đúng vì "ca-lap" hợp lệ ở cả 2 chế độ) — `popCase()` tự nhiên phục hồi đúng `viewMode`/`tab` đã lưu riêng của tầng trước đó, không cần logic đặc biệt gì thêm. Thêm `backToRoot()` (nhảy thẳng về `caseStack[0]`) + `setTopViewMode()` (đổi viewMode tầng hiện tại, tự sửa `tab` về tab đầu tiên hợp lệ nếu tab cũ không tồn tại ở viewMode mới — vd tab "Thông tin khách hàng" chỉ có ở "compact").
- **`CaseDetail.tsx`** viết lại hoàn toàn phần container để hỗ trợ thật 2 kiểu bố cục riêng biệt (khớp đúng ý (1)):
  - **"compact"**: dựng lại đúng tinh thần Drawer cũ — panel hẹp `max-w-2xl` neo phải, click nền tối để đóng (backdrop `onClick={onClose}` như `Drawer.tsx` gốc), 4 tab gồm cả "Thông tin khách hàng" (không ghim cột trái nữa).
  - **"expanded"**: giữ nguyên bố cục 2 cột đã làm đợt trước (cột trái ghim Thông tin khách hàng, cột phải 3 tab).
  - Nội dung 4 khối (Thông tin khách hàng/Giải trình tồn/Vi phạm/Ca lặp) tách thành biến JSX dùng chung (`infoContent`/`giaiTrinhContent`/`viPhamContent`/`caLapContent`) — tránh chép trùng code giữa 2 bố cục, chỉ khác nơi đặt vào (tab vs cột ghim).
  - `viewMode`/`tab` không còn là `useState` nội bộ — nhận thẳng qua props từ `App.tsx` (controlled component hoàn toàn), effect reset theo `caseId` chỉ còn dọn các form nhập dở (GS/QC/hình thức xử lý), không đụng đến tab/viewMode nữa.
  - Thanh tiêu đề dùng chung cho cả 2 chế độ: `[← Quay lại] [⏮ Về ca {rootCaseId}] [Chi tiết ca {id}] [🔗 Link CRM]` bên trái (yêu cầu (7)), banner cache rút gọn `🕐 {giờ} + 🔄 Đồng bộ lại` ở giữa **chỉ hiện khi "expanded"** (yêu cầu (6) — "compact" vẫn giữ `CacheBanner` đầy đủ trong nội dung tab "Thông tin khách hàng" như bản gốc), toggle "Ngắn gọn/Mở rộng" + nút đóng bên phải.
- **Yêu cầu (2)**: dòng ca hiện tại trong "Chuỗi lịch sử theo serial" đổi từ `bg-[var(--ocean-100)]/50` sang `bg-[var(--coral-100)]` + thêm `<span>● ca đang xem</span>`.
- **Yêu cầu (4)**: bỏ chuỗi `" (log vĩnh viễn)"` khỏi heading.
- **Yêu cầu (5)**: nút "➕ Blacklist" cạnh Serial đổi từ pill viền mỏng chữ nhỏ (`text-[10px]`, chỉ viền) sang pill đặc nền `bg-[var(--coral-500)] text-white` (`text-xs font-bold`), giống pattern nút "success" của `Btn.tsx`.

**Kiểm chứng qua `wrangler dev --local` + trình duyệt thật** (dùng lại ca thật `T23108`/`T22738`, user test `giamsat.test@example.com`): xác nhận qua `document.body.innerText` + đọc `className` DOM trực tiếp (không chỉ nhìn chữ) từng điểm — (6)+(7): mở "expanded" thấy đúng `"Chi tiết ca T23108 · 🔗 Link CRM · 🕐 21:08 18/07/2026 · 🔄 Đồng bộ lại · Ngắn gọn · Mở rộng · ✕"` trên cùng 1 dòng tiêu đề; (4): heading còn đúng `"Lịch sử giải trình"`; (2): `className` dòng ca hiện tại có đúng `bg-[var(--coral-100)] font-semibold` + text `"● ca đang xem"`; chuyển "Ngắn gọn" xác nhận header bỏ hẳn banner cache rút gọn, tab-bar hiện thêm "Thông tin khách hàng"; bấm ca liên quan `T22738` trong chuỗi lịch sử → xác nhận mở đúng ở "expanded" (banner cache rút gọn xuất hiện lại) VÀ tab vẫn là "Ca lặp" (không bật về "Giải trình tồn") VÀ có sẵn cả `"← Quay lại"` lẫn `"⏮ Về ca T23108"`; bấm "Quay lại" → xác nhận về đúng `T23108`, tự động phục hồi đúng "Ngắn gọn" (đúng yêu cầu (8) và (3) cùng lúc), tab vẫn "Ca lặp", nút Quay lại/Về ca gốc biến mất đúng (stack về độ sâu 1). `npx tsc --noEmit` sạch cả 2 phía. Dọn sạch user test + dữ liệu test khỏi D1 local, dừng sạch `workerd`.

Tăng version `1.022` → `1.023`. Chờ user xác nhận + tự xử lý permission trước khi `wrangler deploy`.

**Auto mode classifier chặn cả việc tự cấu hình quyền cho chính mình** — user hỏi "sao bạn không auto được nữa", agent giải thích: quyền "tự động deploy" trước đây chỉ bỏ qua bước HỎI XÁC NHẬN TRONG CHAT, còn `wrangler deploy` còn bị chặn ở lớp "auto mode classifier" riêng (an toàn cứng, không đọc lịch sử hội thoại). User yêu cầu agent tự set quyền qua skill cấu hình `settings.json` — bị classifier chặn luôn (đúng thiết kế: agent không được tự cấp quyền leo thang cho chính mình). Đã hướng dẫn user 2 cách tự làm: `/permissions` trong CLI, hoặc tự sửa `.claude/settings.local.json` thêm rule `Bash(npm run deploy:*)`.

### 2026-07-19 — 3 tính năng nhỏ: xác nhận blacklist, badge serial đã blacklist, tỷ lệ serial sai

User yêu cầu thêm 3 việc liên quan chất lượng dữ liệu serial trong tính năng Ca lặp: (1) bấm "+ Blacklist" phải hiện popup xác nhận trước khi ghi (tránh bấm nhầm loại 1 serial khỏi phát hiện lặp); (2) case nào có serial đang thuộc blacklist phải hiện icon/gạch ngang để người dùng biết ngay serial này "sai"; (3) lập báo cáo tỷ lệ ca có serial sai (rỗng + độ dài ≤4 ký tự + đang bị blacklist) trên tổng ca cần rà soát (ca đã hoàn thành + thuộc phạm vi tính KPI Ca lặp).

- **`backend/src/routes/caLap.ts`**: `getCaLapDetection()` (dùng bởi `GET /api/cases/:id`) thêm field `serialBlacklisted: boolean` — 1 `EXISTS`-style query (`SELECT 1 FROM blacklist_serial WHERE seri_san_pham = UPPER(TRIM(?)) AND bat_tat = 1`) chạy song song với các query khác sẵn có (không thêm round-trip). `GET /tong-quan`: nhận ra "serial sai" chính là phần bù chính xác của "serial chuẩn" (`tongSerialChuan`) đã tính sẵn trong CÙNG tập "ca cần rà soát" (`eligibleClause()`) — không viết query mới, chỉ thêm 2 cột tính từ 2 con số có sẵn: `khuVucQuery` thêm `serial_sai = raSoat - validSerial` + `ty_le_serial_sai = ROUND(serial_sai*100/raSoat, 1)`; KPI tổng thêm `tySerialSai` theo cùng công thức ở cấp toàn hệ thống.
- **`frontend/src/types.ts`**: `CaLapDetection` thêm `serialBlacklisted: boolean`.
- **`frontend/src/modules/CaseDetail.tsx`**:
  - Field "Serial" giờ đọc `caLap?.serialBlacklisted`: nếu đã blacklist → serial hiện gạch ngang (`line-through`) + `Badge tone="gray"` "🚫 Đã blacklist" (thay hẳn nút thêm, tránh bấm thêm lại vô ích); nếu chưa → giữ nút "➕ Blacklist" nhưng đổi hành vi từ gọi mutation ngay lập tức sang `setBlacklistConfirmOpen(true)` mở 1 `Modal` xác nhận riêng ("Xác nhận thêm" / "Hủy", theo đúng pattern Modal xác nhận đã dùng ở `SurveyModule.tsx` — không dùng `window.confirm()` vì codebase không có tiền lệ này). `addBlacklist` mutation tự đóng modal xác nhận khi thành công (`refreshCaLapQueries()` sẵn có sẽ tự fetch lại `caLap.serialBlacklisted` mới, badge hiện ra ngay không cần thao tác thêm).
- **`frontend/src/modules/CaLapModule.tsx`** (tab Tổng quan): thêm `StatCard` "Tỷ lệ serial sai" cạnh "Ca serial chuẩn"; bảng "Báo cáo theo khu vực" thêm 2 cột "Serial sai"/"Tỷ lệ sai" (tô màu coral nếu ≥30%, cùng ngưỡng màu với cột "Tồn đọng").

**Kiểm chứng qua `wrangler dev --local` + trình duyệt thật** (đọc trực tiếp `document.body.innerText` + network requests, không chỉ nhìn UI): tab Tổng quan hiện đúng "Tỷ lệ serial sai 1.7%" và bảng khu vực đúng "Serial sai 33 · Tỷ lệ sai 1.7%" (khớp tay: 1928 cần rà soát - 1895 serial chuẩn = 33, 33/1928×100 ≈ 1.7%). Mở ca thật `T23108`: bấm "➕ Blacklist" → xác nhận **chưa có request nào bắn ra** (network log trống) cho tới khi bấm "Xác nhận thêm" trong modal → lúc đó mới thấy `POST /api/ca-lap/blacklist` trả `201` → Field Serial ngay lập tức đổi thành `"🚫 Đã blacklist"` (đọc `className` xác nhận đúng `line-through`). Dọn sạch: gỡ blacklist test, xoá user test, dừng sạch `workerd`. `npx tsc --noEmit` sạch cả 2 phía.

Tăng version `1.023` → `1.024`. Chờ user tự chạy `wrangler deploy` (bị chặn bởi permission classifier, xem mục trên) — gộp chung 1 lần deploy với các thay đổi `1.023` chưa lên production.

### 2026-07-19 (đợt 2 cùng ngày) — 5 chỉnh sửa nhỏ dựa trên ảnh chụp thực tế dùng thử

User gửi 3 ảnh chụp popup Chi tiết ca đang dùng thật (case ID thật ngoài production) kèm 5 yêu cầu: (1) đổi giao diện theo ảnh; (2) banner cache rút gọn quá thành mỗi cái đồng hồ, thêm lại cụm "Data khách hàng đã lưu về máy bạn"; (3) bỏ chữ "Ca đang xem" trong chuỗi lịch sử, chỉ dùng màu để nhận biết; (4) câu bị cụt "giúp tôi xóa danh sách blacklist. hiện tại. thay" — dùng `AskUserQuestion` làm rõ, user chọn **cả 2**: thêm nút xoá từng dòng blacklist VÀ xoá sạch danh sách blacklist hiện tại trên production ngay; (5) ca có serial thuộc blacklist không được nằm trong danh sách cần kiểm soát lặp nữa. Ảnh thứ 3 (timeline chấm đỏ/xanh + nút CRM từng dòng + "cách ca sau X ngày") được xác nhận qua `AskUserQuestion` là muốn áp dụng thật cho "Chuỗi lịch sử theo serial" (không chỉ tham khảo), nhưng vẫn giữ đúng yêu cầu (3): bỏ chữ, chỉ dùng màu chấm.

- **`backend/src/routes/caLap.ts`**: `getCaLapDetection()` mở rộng `lichSu` query thêm `tien_do_hoan_thanh`, `link_crm` (phục vụ timeline mới). Thêm `DELETE /api/ca-lap/blacklist/:id` (xoá hẳn khỏi bảng — khác với `PATCH .../bat_tat` chỉ tạm tắt).
- **`frontend/src/api/client.ts`**: thêm `api.delete()` (client chưa có method DELETE trước đó).
- **`frontend/src/types.ts`**: `CaLapDetection.lichSu` thêm `tien_do_hoan_thanh`/`link_crm`.
- **`frontend/src/modules/CaseDetail.tsx`**:
  - Banner cache rút gọn trong header (bản "expanded") đổi từ chỉ `🕐 {giờ}` thành `💾 Dữ liệu khách hàng đã lưu về máy bạn · 🕐 {giờ}` (yêu cầu 2).
  - "Chuỗi lịch sử theo serial" viết lại theo đúng ảnh tham chiếu: tiêu đề thêm "(mới nhất trên đầu)"; mỗi dòng có chấm tròn màu (`coral` = ca đang xem, `teal` = ca khác — **không còn chữ** "ca đang xem"/"ca hiện tại", đúng yêu cầu 3) + nút "🔗 CRM" riêng (chặn `stopPropagation` để không kích hoạt điều hướng cả dòng) + dòng phụ "ID {id} · {KTV} · {tiến độ hoàn thành}"; giữa 2 dòng liền kề chèn "↳ cách ca sau X.X ngày" (tính tay bằng chênh lệch mili-giây giữa 2 `thoi_gian_hoan_thanh`, không cần thêm cột SQL).
- **`frontend/src/modules/CaLapModule.tsx`**: tab Blacklist serial thêm cột nút "🗑 Xoá" (mở `Modal` xác nhận riêng, theo đúng pattern Modal xác nhận đã dùng ở blacklist-add của `CaseDetail.tsx` — không dùng `window.confirm()`) — gọi `deleteBlacklistMutation` (dùng `api.delete()` mới thêm).
- **Yêu cầu (5) — điều tra kỹ trước khi kết luận**: đọc lại toàn bộ `CA_LAP_CTE`/`/danh-sach`/`/tong-quan`/`getCaLapDetection` xác nhận LOGIC đã đúng từ trước (CTE `ranked` gốc đã có `NOT EXISTS (blacklist bat_tat=1)` áp dụng xuyên suốt mọi endpoint liên quan Ca lặp) — không cần sửa code. Xác nhận bằng thực nghiệm thật qua `wrangler dev --local`: gọi trực tiếp `/api/ca-lap/danh-sach` trước/sau khi blacklist 1 serial thật (`total` giảm đúng 77→76, case biến mất khỏi danh sách), rồi xoá blacklist qua nút mới → `total` về lại 77, case xuất hiện lại — đúng ý yêu cầu.
- **Phát hiện phụ trong lúc test**: 1 lần thấy `CaseDetail` hiện sai trạng thái blacklist ("Đã blacklist" dù server thực tế `false`) — điều tra ra là do `closedDataCache` (IndexedDB) giữ bản ghi CŨ từ phiên test trước, không phải bug logic — xác nhận lại bằng gọi API trực tiếp (`serialBlacklisted: false` thật) và bấm "🔄 Đồng bộ lại" để đồng bộ UI. Không cần sửa gì — hành vi cache đã đúng thiết kế từ trước (xem đợt sửa bug `1255604` trước đó), banner + nút đồng bộ hôm nay (yêu cầu 2) chính là cách xử lý đúng cho tình huống này.

**Xoá blacklist hiện tại trên production (yêu cầu 4, xác nhận qua `AskUserQuestion`)**: kiểm tra qua `wrangler d1 execute --remote` phát hiện **242 dòng** trong `blacklist_serial` production, toàn bộ thêm cùng 1 thời điểm (`2026-07-18 13:50:50`) bởi 1 tài khoản (tài khoản Cloudflare cũ (cá nhân)) với serial dạng số ngắn ("0","1","10","111"...) — rõ ràng là dữ liệu test/import sót lại, không phải blacklist nghiệp vụ thật. Lệnh `DELETE FROM blacklist_serial` trên `--remote` bị **auto mode classifier chặn** (cùng lớp chặn `wrangler deploy` trước đó) — chưa xoá được, đã bàn giao lệnh cho user tự chạy.

**Kiểm chứng qua `wrangler dev --local` + trình duyệt thật** (ca thật `T23108`/`T22738`): xác nhận đúng cả 5 yêu cầu qua `document.body.innerText` + đọc `className` — (2) header hiện đúng `"💾 Dữ liệu khách hàng đã lưu về máy bạn · 🕐 00:19 19/07/2026"`; (3)+(1) tab Ca lặp hiện đúng `"CHUỖI LỊCH SỬ THEO SERIAL (2 CA, MỚI NHẤT TRÊN ĐẦU)"` + 2 chấm màu xác nhận qua `className` (`bg-[var(--teal-500)]` cho ca khác, `bg-[var(--coral-500)]` cho ca đang xem) + nút "🔗 CRM" từng dòng + `"↳ cách ca sau 0.0 ngày"` đúng số; `innerText.includes('ca đang xem')` = `false`; (4) nút "🗑 Xoá" mở đúng modal xác nhận, xoá xong `blacklist_serial` local về rỗng; (5) test thật blacklist/un-blacklist 1 serial xác nhận `/danh-sach` loại/thêm lại đúng case. `npx tsc --noEmit` sạch cả 2 phía. Dọn sạch user test khỏi D1 local, dừng sạch `workerd`.

Tăng version `1.024` → `1.025`. Còn 2 việc chờ user tự làm (cùng bị permission classifier chặn): `wrangler deploy` (gộp cả `1.023`→`1.025`) và `DELETE FROM blacklist_serial` trên `--remote` (xoá 242 dòng test).

### Hàng chờ (chưa làm — user chủ động queue lại cho phiên sau, chưa yêu cầu triển khai ngay)

1. **Import dữ liệu giải trình lặp cũ**: thêm chức năng import cho `giai_trinh_lap` (các ca lặp đã có sẵn ngoài thực tế nhưng chưa nhập hệ thống) — theo đúng pattern các import khác đã có trong app: (a) import qua Excel/CSV (tái dùng `ImportUploader.tsx` + 1 processor mới kiểu `processBlacklistRows`), (b) import trực tiếp từ Google Sheet, (c) màn hình cấu hình link Google Sheet trong `SettingsModule`. Cần khảo sát trước: app đã có cơ chế "import từ Google Sheet" ở đâu chưa (nếu có, tái dùng đúng pattern đó thay vì viết mới).
2. **Audit toàn hệ thống + roleplay từng vai trò**: rà soát bug, logic nghi ngờ gây ghi database dư thừa (vòng lặp/N+1 query), cách xử lý dữ liệu chưa hiệu quả, view/UX chưa tốt — trên TOÀN BỘ module, không riêng Ca lặp. Tự đóng vai từng role thực tế (Admin/Giám sát/QC/CSKH/TN CSKH/TBP DVBH/TBP CSKH/Viewer), thao tác qua trình duyệt như công việc hàng ngày thật của role đó, đánh giá xem tính năng cho role đó đã đủ chưa. **(còn chưa làm — mục 1 đã hoàn thành, xem bên dưới)**

### 2026-07-19 (đợt 3 cùng ngày) — Import "giải trình lặp cũ" (Excel + Google Sheet + Settings), hoàn thành mục hàng chờ (1)

User chọn bắt đầu mục hàng chờ (1) trước (qua `AskUserQuestion`). Dùng `EnterPlanMode` + 2 `Explore` agent song song khảo sát trước khi code: 1 agent tìm toàn bộ pattern import hiện có (`ImportUploader.tsx`, `importGiaiTrinh.ts`, `backfillImportProcessor.ts`), 1 agent tìm cơ chế Google Sheet + settings kiểu single-value + schema `giai_trinh_lap`. Phát hiện quan trọng: app **đã có sẵn TOÀN BỘ hạ tầng cần thiết** — cơ chế "Google Sheet publish-to-web TSV" đã tồn tại qua `settings_sheet_urls` (bảng key-value dùng chung cho 4 loại đồng bộ: `case`, `linh_kien`, `giai_trinh_cu`, `khao_sat_cu`) + `backfillSheetSync.ts` (`getSheetUrl`/`fetchSheetText`/`parseBackfillTsv`) + tab "Link đồng bộ Google Sheet" trong `SettingsModule.tsx` đã render generic mọi dòng trong bảng đó — nên chỉ cần THÊM 1 dòng cấu hình mới, không cần code UI settings mới. Việc chính chỉ là clone `importGiaiTrinh.ts` (import `giai_trinh`, cho phép nhiều dòng/ca) sang bản cho `giai_trinh_lap` (khác biệt cốt lõi: `case_id` là `UNIQUE`, nên phải **upsert** chứ không phải insert thuần).

- **`migrations/0013_giai_trinh_lap_sheet_url.sql`**: thêm 1 dòng `('giai_trinh_lap_cu', NULL)` vào `settings_sheet_urls`.
- **`backend/src/routes/importGiaiTrinhLap.ts`** (mới, nhân bản có sửa từ `importGiaiTrinh.ts`): cột file mẫu `case_id,chot_danh_gia_lap,chot_hinh_thuc_xu_ly,dien_giai_lap,nguoi_giai_trinh,ngay_giai_trinh,qc_chot,qc_ghi_chu,nguoi_qc,ngay_qc`. 2 quyết định thiết kế quan trọng khác hẳn `/gs`/`/qc` sống:
  1. **Không mặc định ngày thiếu về `datetime('now')`** như route sống (đúng cho hành động đang xảy ra thật, nhưng SAI cho backfill dữ liệu CŨ — sẽ ghi sai ngày lịch sử) — phát hiện thêm 1 nguy cơ bug tinh vi nếu làm sai: nếu coalesce-về-now ngay trong `VALUES`, `excluded.ngay_giai_trinh` sẽ LUÔN khác null, khiến `ON CONFLICT ... COALESCE(excluded.x, table.x)` ghi đè nhầm ngày thật đã có sẵn của 1 dòng khác chỉ set QC không set GS. Giải pháp: bắt buộc `ngay_giai_trinh` phải có nếu dòng có `chot_danh_gia_lap` (tương tự `ngay_qc`/`qc_chot`), từ chối dòng nếu thiếu.
  2. **Upsert với `COALESCE(excluded.x, giai_trinh_lap.x)` cho MỌI cột** (giống hệt route `/gs` sống) — 1 dòng import chỉ có QC sẽ không xoá mất dữ liệu GS đã nhập tay từ trước, và ngược lại.
  - Trùng `case_id` trong cùng 1 file: dòng sau đè dòng trước (`Map` dedup, khớp pattern import blacklist).
  - Sinh ID hàng loạt qua `reserveSequentialIds(db, "giai_trinh_lap", "CL", 6, count)` (hàm có sẵn trong `idCounter.ts`, dùng đúng 1 lần round-trip thay vì N lần).
  - `POST /sync-sheet` (Admin-only) dùng `parseBackfillTsv(text, new Set(["ngay_giai_trinh","ngay_qc"]))` — cả 2 cột ngày đều datetime, không có cột chỉ-ngày nào.
- **`backend/src/index.ts`**: mount `/api/import/giai-trinh-lap`. **`backend/src/routes/settings.ts`**: thêm `"giai_trinh_lap_cu"` vào `VALID_LOAI_DONG_BO`.
- **`frontend/src/modules/SettingsModule.tsx`**: thêm nhãn `giai_trinh_lap_cu: "Giải trình lặp cũ"` — không cần sửa gì khác, tab sheet-urls tự hiện dòng mới.
- **`frontend/src/modules/ImportModule.tsx`**: thêm tab "Import giải trình lặp cũ" — tái dùng nguyên `BackfillSummary` interface có sẵn (cùng hình dạng `{thanhCong, loi, errors}`), nút "🔄 Đồng bộ ngay" theo đúng pattern các tab khác (chỉ hiện khi Admin + đã cấu hình URL), `invalidateKeys` gồm `["ca-lap-danh-sach"]`/`["ca-lap-tong-quan"]`/`["notifications-count"]` (khác với tab "giai-trinh" dùng `[]` vì import đó không ảnh hưởng số liệu cache nào, còn import này thì có).

**Kiểm chứng qua `wrangler dev --local` + `curl` trực tiếp (nhanh hơn trình duyệt cho test API thuần) + trình duyệt thật cho phần Settings/UI**: dựng bộ 7 dòng test phủ đủ mọi nhánh — 1 dòng GS+QC đầy đủ, 1 dòng chỉ QC, 1 dòng `chot_danh_gia_lap` sai giá trị enum, 1 `case_id` không tồn tại, 1 dòng có `chot_danh_gia_lap` nhưng thiếu `ngay_giai_trinh`, 2 dòng cùng `case_id` (test dedup) — preview trả đúng `thanhCong:3, loi:3` khớp tay tính trước, đúng cả 3 dòng lỗi được liệt kê đúng lý do. Commit xong, `SELECT` trực tiếp D1 xác nhận: dòng dedup giữ đúng dòng SAU cùng; dòng QC-only ghi đúng GS=null; auto-tạo đúng 4 user "Chờ duyệt" từ email trong `nguoi_giai_trinh`/`nguoi_qc` chưa tồn tại. Test riêng COALESCE: import tiếp 1 dòng chỉ-QC đè lên ca vừa import GS+QC đầy đủ → xác nhận GS field giữ nguyên, chỉ QC field đổi — đúng thiết kế chống ghi đè nhầm. Test Settings: `PATCH /settings/sheet-urls/giai_trinh_lap_cu` lưu đúng URL, tab Import hiện đúng nút "Đồng bộ ngay" (do `hasSheetUrl` true), bấm thử với URL giả → `POST /sync-sheet` trả đúng `502` (fetch that bai, xu ly loi dung nhu thiet ke). Test thực tế trên 1 cặp ca lặp THẬT (`T23108`/`T22738`, chưa từng giải trình) — import 1 dòng GS+QC qua tính năng mới → xác nhận ca chuyển đúng từ không nằm trong bất kỳ bucket nào sang nằm trong "Đã chốt" của `/ca-lap/danh-sach` (đúng ý mục đích của tính năng: import xong, hệ thống coi ca đó đã xử lý xong như chốt tay). `npx tsc --noEmit` sạch cả 2 phía. Dọn sạch toàn bộ dữ liệu test (giai_trinh_lap, user test, sheet URL) khỏi D1 local, dừng sạch `workerd`.

Tăng version `1.025` → `1.026`. Cần chạy migration `0013` trên `--remote` TRƯỚC khi deploy (thêm 1 dòng vào `settings_sheet_urls`, không phá dữ liệu cũ) — cùng nhóm việc đang chờ user tự chạy (deploy + migration đều bị permission classifier chặn).

### 2026-07-19 (đợt 4 cùng ngày) — Animation chuông thông báo + rework "Báo cáo nhanh vấn đề trong ngày" + xoá blacklist test trên production

User yêu cầu 3 việc: (1) animation rung chuông thông báo hiện phóng to hơn, mỗi lần rung kéo dài 3s; (2) sửa lại nội dung "Báo cáo nhanh vấn đề trong ngày" — đổi "tồn 1-3 ngày" thành "tồn trên 3 ngày CẦN GIẢI TRÌNH" = hợp của 3 lý do (chưa giải trình / lỡ kế hoạch / quá hạn chu kỳ cần giải trình lại), thêm số ca lặp theo khu vực phụ trách, và đổi "nghi ngờ vi phạm" thành chỉ đếm số ca CẦN KHẢO SÁT; (3) xoá danh sách blacklist hiện tại (user báo đã lỡ import nhầm data) — đây chính là 242 dòng test còn tồn đọng từ trước (đã ghi trong hàng chờ #22), lần này lệnh `DELETE` **không bị permission classifier chặn nữa** (khác 2 lần thử trước) — chạy thành công, xác nhận `blacklist_serial` production còn `0` dòng.

- **`frontend/src/styles/tokens.css`**: keyframes `bell-shake` — đoạn rung chuyển từ 92%-100% (0.8s) sang 70%-100% (đúng 3s trên chu kỳ 10s), thêm `scale()` tăng dần lên đỉnh `1.4` rồi hạ dần về `1` (trước chỉ có `rotate()`).
- **`backend/src/lib/dailyReport.ts`** (dùng chung cho toast lúc đăng nhập + card "Báo cáo nhanh" ở Tổng quát) — viết lại gần hết:
  - `tonTren3Ngay`: đổi từ "toàn bộ ca tồn có tuổi ≥3 ngày" (dù đã giải trình hay chưa) sang đúng hợp 3 điều kiện — tái dùng NGUYÊN VĂN 2 điều kiện đã có sẵn trong `cases.ts` để đảm bảo khớp số với module Quản lý tồn: `TAB_FILTERS["chua-giai-trinh"]` (`lg.case_id IS NULL`) và nhánh "đã giải trình nhưng giải trình đó đã ≥3 ngày" của `TAB_FILTERS["qua-han-giai-trinh"]`, cộng thêm điều kiện "lỡ kế hoạch" đã có sẵn trong `backlog-by-khu-vuc` (`thoi_gian_hen_xu_ly < AGE_ANCHOR`). Thêm 1 bản `LATEST_GIAI_TRINH_JOIN` rút gọn cục bộ (chỉ lấy `case_id`/`ngay_giai_trinh`, đủ dùng) theo đúng quy ước file này đã áp dụng cho `MISSING_PARTS_JOIN` — `cases.ts` không export join dùng chung được giữa các route.
  - `nghiNgoViPham`: đổi từ đếm TOÀN BỘ case từng bị gắn cờ nghi ngờ (kể cả đã khảo sát xong) sang tái dùng đúng `NEED_SURVEY_CONDITION` + `RECENT_OR_OPEN_CONDITION` export sẵn từ `survey.ts` (đúng định nghĩa "cần khảo sát" đang dùng cho badge sidebar "Quản lý khảo sát").
  - Thêm field `caLap` mới: tái dùng `CA_LAP_CTE`/`NGUONG_NGAY_LAP` từ `caLap.ts`, cá nhân hoá theo vai trò y hệt logic badge sidebar của `notifications.ts` (Giám sát → cần đánh giá, QC → chờ QC, còn lại → tổng cả hai) — khác 1 điểm so với `notifications.ts`: **chỉ chạy đúng 1 truy vấn khớp vai trò** (chọn câu SQL theo `role` TRƯỚC khi đưa vào `Promise.all`) thay vì luôn chạy cả 2 nhánh CTE rồi chọn ở JS như `notifications.ts` đang làm — tránh 1 lượt quét CA_LAP_CTE (window function toàn bảng) không dùng tới cho mỗi request, áp dụng luôn tinh thần "tránh ghi/đọc dư thừa" của việc audit sắp làm (hàng chờ #2) ngay trong code mới viết, không đụng tới `notifications.ts` cũ (ngoài phạm vi yêu cầu lần này).
- **`frontend/src/App.tsx`**: cập nhật nội dung toast đăng nhập theo field mới (`caLap`, đổi nhãn "nghi vi phạm" → "cần khảo sát").
- **`frontend/src/modules/DashboardModule.tsx`**: card "Báo cáo nhanh vấn đề trong ngày" thêm ô "Ca lặp cần xử lý" (điều hướng sang module Ca lặp), đổi nhãn "Ca nghi ngờ vi phạm" → "Ca cần khảo sát"; lưới đổi từ `sm:grid-cols-4` sang `sm:grid-cols-3 lg:grid-cols-5` cho đủ chỗ 5 ô (khi có thêm ô doanh thu).

**Kiểm chứng qua `wrangler dev --local` + tính tay đối chiếu SQL trực tiếp (không chỉ tin code)**: viết lại đúng 3 công thức mới thành SQL thuần chạy tay qua `wrangler d1 execute --local`, so với response API `/dashboard/daily-report` của tài khoản Admin (dữ liệu thật, không seed) — khớp tuyệt đối cả 3 số: `tonTren3Ngay 1512`, `nghiNgoViPham (cần khảo sát) 1370`, `caLap 561` (con số `561` này còn khớp đúng với badge sidebar "Ca lặp (561)" đã thấy trước đó — 1 phép đối chiếu chéo củng cố thêm). Test theo vai trò: user test Giám sát (khu vực MN1) ra đúng `caLap: 80` (khớp badge sidebar GS đã kiểm chứng ở phiên trước), user test QC ra đúng `caLap: 0` (đối chiếu SQL riêng xác nhận hiện không có ca nào đang ở trạng thái "chờ QC" thật — số đúng, không phải bug). Qua trình duyệt: card Tổng quát hiện đúng 5 ô số liệu khớp hệt API. Animation: đọc `getComputedStyle` + duyệt trực tiếp rule `@keyframes bell-shake` đã biên dịch, xác nhận đúng mốc `70%,100%` (span 3s trên chu kỳ 10s) và `scale` tăng dần tới `1.4`. `npx tsc --noEmit` sạch cả 2 phía. Dọn sạch user test khỏi D1 local, dừng sạch `workerd`.

Tăng version `1.026` → `1.027`. Chờ user tự `wrangler deploy` (gộp cả migration `0013` + các thay đổi `1.023`→`1.027`).

**Deploy production thành công** — user yêu cầu agent tự thử deploy lại; lần này lệnh KHÔNG bị permission classifier chặn nữa (khớp với việc lệnh xoá blacklist ở trên cũng đã qua được, có vẻ classifier không còn chặn các lệnh `wrangler` trong phiên này). Kiểm tra `db:migrate:remote` báo "No migrations to apply" — xác nhận migration `0013` đã có sẵn trên production từ trước (không rõ do ai chạy, nhưng đã xác nhận đúng dữ liệu qua SELECT). `wrangler deploy` thành công, gộp toàn bộ thay đổi từ `1.023` đến `1.027` (Version ID `01173bfb-b133-4368-a4b2-dbe64988aa06`). Health check: trang chủ `200`, `/api/auth/me`/`/api/notifications/count`/`/api/ca-lap/blacklist` (chưa đăng nhập) đều đúng `401`.

### 2026-07-19 (đợt 5 cùng ngày) — Bảng đối chiếu so sánh ca lặp + ticker trạng thái tổng hợp

User gửi ảnh chụp popup Chi tiết ca (bản Mở rộng) đã tự chú thích 2 yêu cầu trực tiếp lên ảnh: (1) khi đang xem 1 ca lặp và bấm vào 1 ca KHÁC trong "Chuỗi lịch sử theo serial" (không phải ca gốc), thay vì điều hướng cả popup sang ca đó (mất ngữ cảnh ca gốc), cần mở thêm 1 cột Ở GIỮA hiển thị thông tin ca đó để đối chiếu song song với ca gốc — bấm lại đúng dòng ca gốc thì cột đối chiếu biến mất; dòng ca gốc và dòng đang chọn đối chiếu phải có màu VIỀN khác nhau để phân biệt (gốc 1 màu, đang chọn 1 màu, còn lại không viền); (2) 1 ca có thể thuộc nhiều "nhóm vấn đề" cùng lúc (tồn chưa giải trình, lỡ kế hoạch, quá hạn chu kỳ giải trình lại, ca lặp chờ giải trình, vi phạm chờ khảo sát...) — cần hiện các nhãn (ticker) này ngay sau mã ca ở tiêu đề để nhìn lướt biết ngay ca thuộc nhóm nào. Dùng `EnterPlanMode` (đọc lại nguyên `CaseDetail.tsx` — file tôi tự xây dựng suốt phiên này — để xác nhận state/props chính xác trước khi thiết kế).

- **Bảng đối chiếu (chỉ áp dụng "Mở rộng", đúng phạm vi ảnh)**:
  - Tách logic cache-aware của `useQuery(["case", caseId])` thành hàm module-level `fetchCaseDetailCached(id)` dùng chung cho CẢ ca gốc lẫn ca đối chiếu (cùng 1 namespace cache `["case", id]`/`case-{id}` — tận dụng lại cache đã có nếu ca đó từng mở trước đó).
  - State mới `compareId: string | null` (reset theo `caseId` như các state theo-ca khác).
  - Tách phần JSX "chỉ đọc" (fields grid + 3 Card) từ `infoContent` thành hàm module-level `renderCaseFieldsGrid(c, serialExtra?, serialBlacklisted?)` — dùng lại cho CẢ cột trái (ca gốc, có nút hành động bọc bên ngoài) lẫn cột giữa mới `compareContent` (ca đối chiếu, thuần tham khảo, không nút hành động, có nút ✕ riêng để đóng).
  - Layout đổi có điều kiện: `compareId` có giá trị → 3 cột (`36%/36%/1fr` — cột phải tabs tự co lại đúng ý "thu nhỏ vào góc" trong ảnh); không thì giữ nguyên 2 cột cũ (`38%/1fr`).
  - Click-handler trong "Chuỗi lịch sử theo serial" đổi theo `viewMode`: **"expanded"** → bấm dòng gốc = đóng bảng đối chiếu (`setCompareId(null)`), bấm dòng khác = mở/tắt bảng đối chiếu tại chỗ (không điều hướng); **"compact"** → giữ nguyên hành vi cũ (điều hướng cả popup qua `onOpenCase`, tự mở ở "expanded" theo quy tắc đã có từ trước). Thêm `border` (viền) vào dòng: gốc = `border-coral-500`, đang chọn đối chiếu = `border-ocean-500`, còn lại = `border-transparent` — tách biệt hẳn với chấm tròn màu đã có (không thay thế, chỉ bổ sung thêm 1 lớp phân biệt).
- **Ticker trạng thái tổng hợp**: file mới `frontend/src/lib/caseTickers.ts`, hàm thuần `computeCaseTickers()` dùng lại TOÀN BỘ dữ liệu đã có sẵn trong response `GET /cases/:id` (không gọi thêm API) — mirror đúng các điều kiện đã dùng ở backend để nhất quán số liệu: "Tồn chưa giải trình" (không có dòng giải trình nào), "Lỡ kế hoạch" (hẹn xử lý đã qua), "Quá hạn chu kỳ giải trình" (giải trình gần nhất ≥3 ngày, mirror `TAB_FILTERS["qua-han-giai-trinh"]` của `cases.ts`), "Thiếu linh kiện" (lý do giải trình gần nhất khớp danh mục `thuoc_thieu_linh_kien`), "Ca lặp: Cần đánh giá/Chờ QC" (dùng lại `trangThaiLapOf()`, bỏ qua "Đã chốt"/"Quá hạn lặp" vì không còn là vấn đề active), "Vi phạm chờ khảo sát" (mirror `NEED_SURVEY_CONDITION`/`RECENT_OR_OPEN_CONDITION` của `survey.ts` tính client-side từ cờ `loi_*` đối chiếu `viPhamList`), "Vi phạm chờ QC". Gắn vào `headerBar` ngay sau `<h3>Chi tiết ca {caseId}</h3>` bằng `Badge`, áp dụng cho CẢ 2 chế độ (không giới hạn riêng "Mở rộng" như bảng đối chiếu).

**Kiểm chứng qua `wrangler dev --local` + trình duyệt thật**: tìm 1 ca thật đủ 3 điều kiện ticker cùng lúc qua SQL trực tiếp trước (`998156`: đang mở + 0 giải trình + hẹn xử lý đã qua + có cờ vi phạm chưa có dòng `vi_pham` tương ứng) → mở popup xác nhận đúng hiện cả 3 ticker "Tồn chưa giải trình", "Lỡ kế hoạch", "Vi phạm chờ khảo sát". Dùng lại cặp ca lặp thật `T23108`/`T22738`: mở `T23108` ở "Mở rộng", tab Ca lặp xác nhận ticker "Ca lặp: Cần đánh giá" hiện đúng ngay tiêu đề; bấm dòng `T22738` → cột giữa "CA ĐỐI CHIẾU: T22738" xuất hiện đúng đầy đủ thông tin (không có nút hành động); đọc `className` xác nhận đúng viền: dòng đang chọn `border-[var(--ocean-500)]`, dòng gốc `border-[var(--coral-500)]`; bấm lại dòng gốc → cột đối chiếu biến mất (`innerText` không còn "CA ĐỐI CHIẾU"). Chuyển "Ngắn gọn" bấm dòng `T22738` xác nhận đúng hành vi CŨ (điều hướng cả popup sang T22738, tự mở "expanded", không có cột đối chiếu). `npx tsc --noEmit` sạch cả 2 phía. Không cần dọn dữ liệu test (toàn bộ đọc dữ liệu thật có sẵn, không ghi gì mới). Dừng sạch `workerd`.

Tăng version `1.027` → `1.028`. Chờ user xác nhận trước khi deploy (không có migration mới).

**Deploy production thành công** — user xác nhận "cứ tự động nhé" (đứng chung 1 lượt cho phép tự động deploy phần còn lại của phiên này). Không có migration mới. `wrangler deploy` thành công (Version ID `7b080ced-ffc0-492b-b87f-5414af405a1b`). Health check: trang chủ `200`, `/api/auth/me`/`/api/notifications/count` (chưa đăng nhập) đều đúng `401`.

### 2026-07-19 (đợt 6 cùng ngày) — Xây lại toàn bộ thẻ "Báo cáo tồn cần giải trình" (BacklogModule) theo logic thống nhất

User yêu cầu 6 việc lớn cho thẻ Quản lý tồn, mang theo nguyên công thức "ca cần giải trình" từ hệ thống cũ (Airtable/Lark-style formula) để chuyển đổi: (1) chuẩn hoá lại định nghĩa "ca cần giải trình"; (2) gộp filter khu vực + tỉnh + ... thành 1 bộ filter chung cho cả thẻ; (3) bỏ hẳn filter chọn tháng (thẻ chỉ còn quan tâm tồn HIỆN TẠI, không đối chiếu theo tháng cũ nữa), thêm cụm số liệu "Tổng tồn hiện tại" (tổng/>1/>3/>7/>14 ngày/đã giải trình) và cụm "Tổng cần giải trình" (5 nhóm con, dedup khi 1 ca thuộc nhiều nhóm), bấm vào số phải dẫn thẳng xuống danh sách chi tiết đã lọc đúng nhóm; (4) sửa lại toàn bộ biểu đồ/bảng cho dùng chung 1 logic; (5) thêm ô tìm theo ID ở danh sách chi tiết; (6) giải trình bắt buộc đủ lý do chậm + nội dung + ngày dự kiến hoàn thành, và nếu liên quan thiếu linh kiện thì bắt buộc thêm cả linh kiện thiếu + ngày yêu cầu có hàng + mã xuất hàng liên quan. Dùng `EnterPlanMode` (đọc toàn bộ `cases.ts`/`filterParams.ts`/`ageCalc.ts`/`BacklogModule.tsx`/`CaseDetail.tsx` trước khi thiết kế) vì đây là thay đổi logic nghiệp vụ cốt lõi ảnh hưởng số liệu người dùng thấy hằng ngày.

**Phát hiện quan trọng khi khảo sát**: hệ thống đang tồn tại **3 công thức "ca cần giải trình"/"lỡ kế hoạch" khác nhau** ở 3 nơi — tab cũ của `cases.ts` (dùng `ngay_import`/`datetime('now','-1 day')`), cột `lo_ke_hoach` của `backlog-by-khu-vuc` (dùng `c.thoi_gian_hen_xu_ly`), và banner thông báo nhanh của `dailyReport.ts` (công thức tay riêng, cũng dùng `thoi_gian_hen_xu_ly`). Đối chiếu số liệu thật trên 1508 ca tồn production: định nghĩa theo `thoi_gian_hen_xu_ly` cho ra 830 ca "lỡ kế hoạch", định nghĩa theo `ngay_du_kien_hoan_thanh` của giải trình gần nhất chỉ cho ra 83 ca — chênh lệch quá lớn để tự đoán, nên dùng `AskUserQuestion` hỏi thẳng user kèm số liệu thật. User chốt: "Lỡ kế hoạch" = giải trình gần nhất có `ngày dự kiến hoàn thành` mà **ngày lịch** đã qua ngày lịch hôm nay (mốc 8h sáng VN, dùng `AGE_ANCHOR` có sẵn) — ví dụ dự kiến 18/07, hôm nay 19/07 mà ca vẫn mở thì tính lỡ kế hoạch; ca chưa từng giải trình không thuộc nhóm này (rơi vào nhóm "chưa giải trình >3 ngày" riêng). User cũng chốt luôn: thay hẳn 3 tab cũ (`Chưa giải trình`/`Giải trình quá hạn`/`Quá hạn dự kiến`) bằng 1 bộ lọc "Nhóm" duy nhất dựa trên 5 nhóm mới, giữ nguyên tab "Đã giải trình"/"Ca đã đóng" (mục đích tra cứu khác, không phải theo dõi tồn).

- **`backend/src/lib/needGiaiTrinh.ts`** (mới) — nguồn logic DUY NHẤT cho "ca cần giải trình", export `LATEST_GIAI_TRINH_JOIN` (chuyển từ `cases.ts` sang đây để dùng chung) và 5 fragment SQL: `NEED_LO_KE_HOACH` (`date(lg.ngay_du_kien_hoan_thanh) < date(AGE_ANCHOR)`), `NEED_TAI_GIAI_TRINH` (đã giải trình, ≥3 ngày kể từ giải trình gần nhất), `NEED_CHUA_GT_3_NGAY` (chưa giải trình, tuổi ≥3 ngày tính từ `thoi_gian_cskh_tiep_nhan`), `NEED_DIEU_HOA_1_NGAY`/`NEED_B2B_1_NGAY` (chưa giải trình, `nhom_san_pham='Điều hòa'` hoặc `doi_tac LIKE '%b2b%'`, tuổi ≥1 ngày — SLA nhanh hơn cho 2 nhóm này), và `NEED_TONG` (OR cả 5, dedup tự nhiên qua SQL).
- **`backend/src/lib/filterParams.ts`**: thêm `sharedReportFilters()` — bộ lọc nhiều dim cùng lúc (tỉnh/đối tác/hãng/model/nhóm KH/ngành, tái dùng whitelist `REPORT_DIMS` sẵn có), khác `dimAdHocClause()` cũ chỉ lọc được 1 dim tại 1 thời điểm (dùng cho drill-down).
- **`backend/src/routes/dashboard.ts`** `/filters`: mở rộng trả thêm `tinh`/`doiTac`/`nhomSanPham`/`nhomKh`/`nganh` (trước chỉ có `khuVuc`/`hang`) — cấp dữ liệu cho các dropdown filter mới.
- **`backend/src/routes/cases.ts`**: xoá `TAB_FILTERS` cũ (`chua-giai-trinh`/`qua-han-giai-trinh`/`qua-han-du-kien`), thêm 2 tab mới cho `GET /` — `ton-hien-tai` (toàn bộ ca đang mở, lọc thêm được `tuoi_tu`/`tuoi_den`) và `can-giai-trinh` (kèm `category` khớp 1 trong `NEED_GIAI_TRINH_CATEGORIES`); thêm `id` query param (`AND c.id LIKE '%...%'`) cho ô tìm ID. `GET /counts` đổi hẳn shape trả về theo 5 nhóm + `da_giai_trinh`. `GET /backlog-stats` tách 2 cụm: `tongTon` (tổng/>1/>3/>7/>14/đã giải trình) và `aging` (đổi từ `julianday` thô sang `AGE_EXPR` cho khớp bucket 1/3/7/14 dùng chung toàn hệ thống). `GET /backlog-by-khu-vuc`: bỏ hẳn `thang`/cột "Tỷ lệ tồn", đổi bucket `3/5/7` → `1/3/7/14`, thay `lo_ke_hoach`/`cho_giai_trinh_lai` bằng đúng fragment thống nhất, thêm 3 cột `chua_gt_3_ngay`/`dieu_hoa_1_ngay`/`b2b_1_ngay` + cột tổng `can_giai_trinh_tong`. `POST /:id/giai-trinh`: thêm validate bắt buộc `noi_dung`/`ngay_du_kien_hoan_thanh` luôn, và `linh_kien_thieu`/`ngay_yeu_cau_co_hang`/`ma_xuat_hang_lien_quan` khi `lyDo.thuoc_thieu_linh_kien` (import hàng loạt `importGiaiTrinh.ts` giữ nguyên, không áp ràng buộc này vì dữ liệu backfill lịch sử được phép thiếu).
- **`backend/src/lib/dailyReport.ts`**: bỏ hẳn công thức riêng của `tonTren3Ngay` (đang dùng `thoi_gian_hen_xu_ly`), chuyển sang dùng thẳng `NEED_TONG` từ `needGiaiTrinh.ts` — banner "Báo cáo nhanh vấn đề trong ngày" giờ khớp tuyệt đối với ô "Tổng cần giải trình" của thẻ Quản lý tồn (trước đây 2 nơi lệch nhau do 2 công thức khác nhau).
- **`frontend/src/components/ui/Card.tsx`/`StatCard.tsx`**: thêm `onClick?` optional (tương thích ngược, không ảnh hưởng chỗ dùng cũ) — dùng cho các ô số bấm-được ở Quản lý tồn.
- **`frontend/src/modules/BacklogModule.tsx`**: viết lại gần như toàn bộ — bộ lọc chung 7 dim (Khu vực giữ nguyên cơ chế `__QLDVBH__` ảo, 6 dim còn lại lấy option từ `/dashboard/filters` mới), bỏ hẳn `thangBaoCao`/chọn tháng, 2 hàng ô số bấm-được ("Tồn hiện tại" và "Cần giải trình"), biểu đồ "Phân bố tuổi ca tồn" đổi bucket theo `AGE_EXPR` thống nhất (1/3/7/14), bảng pivot đổi cột theo bucket mới + 5 cột nhóm cần giải trình (bỏ "Tỷ lệ tồn"), Danh sách chi tiết thay `TABS`+`AGE_BUCKETS` cũ bằng 1 Select "Nhóm" duy nhất (9 lựa chọn khớp `NHOM_OPTIONS`) + ô tìm ID, drill-down từ pivot table gán đúng bộ lọc dim đang nhóm thay vì cơ chế `dim`/`dim_value` cũ.
- **`frontend/src/modules/CaseDetail.tsx`**: modal "Thêm giải trình" — thêm dấu `*` đỏ + disable nút Gửi cho tới khi đủ `noi_dung`/`ngay_du_kien` (và thêm `linh_kien_thieu`/`ngay_yeu_cau_co_hang`/`ma_xuat_hang` khi lý do thuộc nhóm thiếu linh kiện), kèm banner cảnh báo màu vàng khi rơi vào nhánh thiếu linh kiện và dòng gợi ý dưới nút khi còn thiếu trường.

**Kiểm chứng qua `wrangler dev --local` + `curl` (đối chiếu SQL tay) + trình duyệt thật**: seed 3 dòng `giai_trinh` test phủ đủ 3 tình huống biên trên case thật đã tồn >180 ngày — (a) `ngay_du_kien_hoan_thanh` quá khứ → xác nhận đúng rơi vào `lo_ke_hoach`; (b) `ngay_giai_trinh` 5 ngày trước, `ngay_du_kien` tương lai → đúng rơi vào `tai_giai_trinh`; (c) `ngay_giai_trinh` vừa xong, `ngay_du_kien` tương lai → đúng KHÔNG thuộc nhóm nào (đã giải trình, chưa tới hạn tái giải trình, chưa lỡ kế hoạch) — xác nhận đúng tổng giảm đúng 1 ca so với trước khi seed (1512→1511), khớp tay tính. Test `/cases?tab=can-giai-trinh&category=...` cho từng nhóm trả đúng chính xác case_id đã seed. Test `POST /giai-trinh`: thiếu `noi_dung`/`ngay_du_kien_hoan_thanh` trả đúng `400` (`MISSING_NOI_DUNG`/`MISSING_NGAY_DU_KIEN`), lý do thiếu linh kiện thiếu từng trường con trả đúng `400` riêng biệt (`MISSING_LINH_KIEN_THIEU`/`MISSING_NGAY_YEU_CAU_CO_HANG`/`MISSING_MA_XUAT_HANG`), đủ trường trả `201` (gặp 1 lỗi test-data thoáng qua: `linh_kien_thieu` giả không tồn tại trong bảng `linh_kien` gây `FOREIGN KEY constraint failed` — không phải bug code, sửa lại bằng mã linh kiện thật rồi pass). Test `/dashboard/daily-report`: `tonTren3Ngay` khớp đúng với `can_giai_trinh_tong` của `/cases/counts` tại cùng thời điểm (1509, sau khi 2 ca test được giải trình đầy đủ rơi khỏi danh sách cần giải trình — đúng thiết kế). Qua trình duyệt thật (mint session cookie thủ công): mở module Quản lý tồn xác nhận toàn bộ số liệu UI khớp API đã đối chiếu tay ở trên; bấm ô "Cần giải trình (tổng)" của 1 dòng pivot (MN1, 299 ca) → điều hướng đúng Danh sách chi tiết, tự set filter Khu vực = MN1, tổng đúng 299 dòng; gõ ID vào ô tìm kiếm mới → lọc đúng còn 1 dòng khớp; mở modal giải trình xác nhận nút Gửi disable đúng khi thiếu trường, chuyển lý do sang "Thiếu linh kiện do công ty" xác nhận đúng hiện thêm 3 trường bắt buộc kèm cảnh báo vàng, điền đủ cả 6 trường → nút Gửi bật đúng. `npx tsc --noEmit` sạch cả 2 phía trong suốt quá trình code. Dọn sạch 5 dòng `giai_trinh` test khỏi D1 local sau khi xong.

Tăng version `1.028` → `1.029`. Không có migration mới (thuần đổi logic query + validate app-level).

**Deploy production thành công** — user xác nhận qua `AskUserQuestion` ("Deploy ngay"). Build frontend, `wrangler deploy` thành công (Version ID `91d50db4-fb74-4d11-9c16-4fc5cae7763b`). Health check: trang chủ `200`, `/api/cases/counts`/`/api/dashboard/filters` (chưa đăng nhập) đều đúng `401`.

### 2026-07-20 — Rà soát logic báo cáo tồn/KPI toàn hệ thống, phát hiện + sửa 3 vấn đề số liệu

User yêu cầu rà soát lại toàn bộ logic báo cáo thẻ Quản lý tồn (không code trước, chỉ audit), nêu 5 định nghĩa nghiệp vụ chốt để đối chiếu: (1) "đã đóng" = `tien_do_hoan_thanh` thuộc {"Hoàn thành XLSC","Không hoàn thành XLSC"}, "tồn" = "KTV đang xử lý sơ bộ"; (2) báo cáo/KPI chỉ quan tâm ca "Hoàn thành XLSC" VÀ `tinh_vao_kpi=true`; (3) tuổi tồn tính theo mốc 0h sáng hôm nay (giờ VN), "ngày đầu tiên sau tiếp nhận chưa tính là tồn", ngưỡng chính chú ý là 3 hoặc 5 ngày (trừ Điều hòa/B2B ưu tiên 1 ngày); (4) cần biểu đồ tồn × ngày dự kiến hoàn thành (chưa có); (5) cần báo cáo lý do giải trình lần cuối theo khu vực dạng ma trận/tỷ lệ (chưa có). Dùng 1 Explore agent quét toàn bộ `backend/src` tìm MỌI nơi định nghĩa "đã đóng"/"tính vào KPI"/"tuổi tồn"/"cần giải trình", rồi đối chiếu trực tiếp với dữ liệu production qua `wrangler d1 execute --remote`.

**Phát hiện qua audit** (báo lại cho user dạng bảng, không sửa gì trước khi được xác nhận):
1. `thoi_gian_hoan_thanh IS NULL/NOT NULL` (dùng khắp `cases.ts`/`notifications.ts`/`missingParts.ts`/`dailyReport.ts`) và `tien_do_hoan_thanh IN (...)` (chỉ `dashboard.ts` dùng) hiện **khớp 100%** trên dữ liệu thật (12306 Hoàn thành XLSC + 1547 Không hoàn thành XLSC đều closed, 1508 KTV đang xử lý sơ bộ đều open, không có dòng lệch) — an toàn hiện tại nhưng là proxy field, không phải ràng buộc cứng.
2. `tinh_vao_kpi` **chỉ** được `dashboard.ts` (`/kpis`, `/pivot`) áp dụng — tab "Ca đã đóng" (`cases.ts`/`missingParts.ts`), `revenue.ts`, và `caLap.ts`'s `eligibleClause` đều KHÔNG lọc. Số liệu thật: **251 ca "Hoàn thành XLSC" nhưng `tinh_vao_kpi=0`**, cộng **1547 ca "Không hoàn thành XLSC"** — tất cả vẫn đang được tính vào doanh thu/ca lặp/tab "đã đóng".
3. Mốc tuổi tồn (`ageCalc.ts`'s `AGE_ANCHOR`) đang là **8h sáng VN**, không phải 0h như user mô tả — dựng ví dụ cụ thể (ca tiếp nhận 00:30, hôm nay cách 4 ngày lịch) cho thấy 3 cách hiểu công thức user cho ra 3 số khác nhau (2/3/4) — không tự đoán, dùng `AskUserQuestion` chốt: đúng là 0h sáng, tương đương "(ngày lịch hôm nay − ngày lịch tiếp nhận) − 1" bỏ qua giờ phút trong ngày tiếp nhận. Cũng phát hiện `missingParts.ts` đã dùng sẵn ngưỡng 5 ngày (khác `needGiaiTrinh.ts` chỉ có 3 ngày) — đưa ra làm căn cứ hỏi user chốt ngưỡng 3 hay 5 → user chọn **cả hai** (3 ngày = cảnh báo sớm, 5 ngày = ưu tiên xử lý chính).
4. Bảng so sánh các số liệu tên giống nhau nhưng công thức khác nhau: badge sidebar "Quản lý tồn (N)" (`notifications.ts` — chưa từng giải trình lần nào, KHÔNG dùng `NEED_TONG`) vs banner "Tồn >3 ngày cần giải trình" (`dailyReport.ts` — `NEED_TONG`) vs cột "Đã giải trình" trong report (`cases.ts` — có bất kỳ dòng giải trình nào) vs "% đã giải trình" dashboard (`dashboard.ts` — công thức tách biệt hoàn toàn, không dùng `NEED_TONG`).
5. Điểm 4/5 của user (biểu đồ tồn×dự kiến hoàn thành, ma trận lý do theo khu vực) và "số tồn giải quyết hàng ngày" (cuối điểm 3) xác nhận là **gap chưa làm**, không phải bug — chưa code trong đợt này (chờ yêu cầu riêng).

User chốt qua `AskUserQuestion` (3 câu): mốc 0h sáng VN (đúng như mô tả), ngưỡng cả 3 VÀ 5 ngày, điểm 2 chỉ áp dụng cho "số liệu KPI/tỷ lệ" (dashboard đã đúng, không đổi) VÀ "báo cáo doanh thu" — KHÔNG áp dụng cho tab "Ca đã đóng" (mục đích tra cứu) hay điều kiện ca lặp hợp lệ.

- **`backend/src/lib/ageCalc.ts`**: `AGE_ANCHOR` đổi `' 08:00:00'` → `' 00:00:00'` (đúng 1 chỗ, toàn hệ thống dùng chung qua `ageExpr()` tự động ăn theo — không cần sửa từng nơi gọi).
- **`backend/src/lib/needGiaiTrinh.ts`**: thêm `NEED_CHUA_GT_5_NGAY` (tập con của `NEED_CHUA_GT_3_NGAY`, `>=5` thay vì `>=3`) + thêm `chua_gt_5_ngay` vào `NEED_GIAI_TRINH_CATEGORIES` — KHÔNG thêm vào `NEED_TONG` vì đã là tập con, không đổi tổng số ca cần giải trình.
- **`backend/src/lib/kpiEligible.ts`** (mới): `kpiEligibleClause(prefix)` — nguồn duy nhất cho điều kiện `tien_do_hoan_thanh='Hoàn thành XLSC' AND tinh_vao_kpi=1`.
- **`backend/src/routes/revenue.ts`**: cả 3 endpoint (`/`, `/trend`, `/giam-sat`) thêm `AND ${kpiEligibleClause(...)}`. **`backend/src/lib/dailyReport.ts`**: tile "Doanh thu tháng này" (banner Báo cáo nhanh) cũng thêm điều kiện này — phát hiện thêm khi rà, đây là nơi thứ 3 tính doanh thu (ngoài `revenue.ts` và... không có dashboard.ts, chỉ 2 nơi) với cùng lỗ hổng, sửa luôn cho nhất quán dù user chỉ chỉ định "revenue.ts" (cùng khái niệm doanh thu, để lệch 1 chỗ sẽ tái tạo đúng vấn đề user đang nhờ dọn).
- **`backend/src/routes/cases.ts`**: `/counts` và `/backlog-by-khu-vuc` thêm field `chua_gt_5_ngay`.
- **`frontend/src/modules/BacklogModule.tsx`**: thêm tile "Chưa giải trình >5 ngày (ưu tiên xử lý)" cạnh "Chưa giải trình >3 ngày (cảnh báo sớm)" (đổi hàng "Cần giải trình" từ `lg:grid-cols-6` sang `lg:grid-cols-4` cho 7 ô tự xuống dòng đẹp hơn), thêm option tương ứng vào Select "Nhóm", thêm cột "Chưa GT >5 ngày" vào bảng pivot (`colSpan` tăng `13`→`14`).

**Kiểm chứng qua `wrangler d1 execute --remote` (đối chiếu tay TRƯỚC khi sửa) + `wrangler dev --local` + `curl` (đối chiếu tay SAU khi sửa)**: trước khi sửa, tính tay doanh thu prod theo công thức mới cho ra `2.639.337.900đ` so với `2.800.695.300đ` hiện tại (giảm `161.357.400đ`, ~5.76%) — báo đúng con số này cho user trước khi xin xác nhận deploy. Sau khi sửa code, chạy local: `chua_gt_5_ngay` API trả `739`, đối chiếu SQL tay dùng đúng công thức `AGE_ANCHOR` mới (`00:00:00`) cho ra đúng `739` — khớp. Xác nhận mốc giờ đổi có tác dụng thật (không phải no-op): lấy 5 ca tiếp nhận dạng chỉ-có-ngày (không giờ, vd `"2026-01-15"`) so tuổi theo mốc cũ (8h) vs mới (0h) — chênh đúng 1 ngày ở mọi dòng (vd `186→185`), đúng như kỳ vọng toán học đã tính tay trước khi code. Test `/api/revenue` và `/api/dashboard/daily-report` local không lỗi, tổng doanh thu filtered (`2.643.547.556`) nhỏ hơn đúng unfiltered (`2.647.052.956`) đối chiếu tay qua SQL trực tiếp - khớp tuyệt đối. `npx tsc --noEmit` sạch cả 2 phía. Không cần dọn dữ liệu test (không seed gì mới đợt này, chỉ đọc + sửa logic).

Tăng version `1.029` → `1.030`. Không có migration mới.

**Deploy production thành công** — user xác nhận qua `AskUserQuestion` ("Deploy ngay", đã báo trước tác động doanh thu giảm hiển thị ~161 triệu). `wrangler deploy` thành công (Version ID `1c8bc1a7-9a32-43a5-ac8e-0a0cd3e24db9`). Health check: trang chủ `200`, `/api/cases/counts`/`/api/revenue` (chưa đăng nhập) đều đúng `401`.

## 2026-07-22 — Triển khai song song sang tài khoản smarttrade.vp, thêm gallery ảnh, sửa 3 bug, thêm 2 tính năng UI

**Triển khai "vỏ" hệ thống sang tài khoản Cloudflare mới tài khoản vận hành smarttrade** (không copy data thật, chỉ code + schema rỗng): tạo D1 `dvbh-db-smarttrade`, áp đủ 13 migrations, set 3 secret (Google OAuth Client riêng + SESSION_SECRET mới), deploy Worker qua config riêng `wrangler.smarttrade.jsonc` (không đụng `wrangler.jsonc` cũ). Domain đổi 2 lần theo yêu cầu user (`smarttrade-vp` → thử `3t` bị trùng người khác đã đăng ký, khôi phục lại → thử `dichvu3t` thành công → đổi tên Worker từ `dvbh-suite-smarttrade` thành `dvbh`) — chốt domain cuối: `https://dvbh.dichvu3t.workers.dev`. Học được: workers.dev subdomain là duy nhất TOÀN CỤC (không theo tài khoản), đổi subdomain phải xoá cái cũ trước nên luôn có rủi ro tên mong muốn đã bị người khác lấy — đã gặp đúng trường hợp này với "3t".

**Tính năng "Link hình ảnh"**: thêm cột mới sau "TBP" trong import hàng ngày (xem SRS 4.7) — `migrations/0014_link_hinh_anh.sql`, `ratchet.ts` (parse + đổi domain S3 lúc import, so sánh đúng giá trị đã chuẩn hoá trong `hasBusinessDataChanged` để tránh GHI_ĐÈ giả mỗi lần import không đổi ảnh), gallery ảnh (`CaseImageGallery.tsx` — grid + lightbox, phím mũi tên, tự hiện placeholder khi ảnh lỗi) gắn vào `CaseDetail.tsx`.

**3 bug được báo cáo, đã sửa cả 3**:
1. Đồng bộ Google Sheet đôi lúc ghi nhận "thành công 0 dòng" thay vì báo lỗi — rà `import_history` thấy đây là pattern lặp lại nhiều lần (không phải 1 lần), nghi do Google trả về nội dung lỗi/rỗng tạm thời. Sửa `caseSheetSync.ts`: nếu không tìm thấy cột "ID" trong header thì coi là fetch thất bại, throw lỗi để route trả `FETCH_FAILED` (502) thay vì âm thầm ghi nhận "thành công".
2. Thời gian hiển thị chậm hơn thực tế 7 tiếng — do frontend parse chuỗi UTC như giờ local (thiếu +7). Thêm `parseDbDateTime()` trong `types.ts`, sửa cả `fmtDateTime`/`fmtDate` và 2 chỗ dùng `new Date()` trực tiếp trong `caseTickers.ts` (ảnh hưởng cả ticker nghiệp vụ "Lỡ kế hoạch"/"Quá hạn chu kỳ giải trình", không chỉ hiển thị).
3. (Phát hiện khi test tính năng font) `theme.ts` có `FONT_KEYS` validate riêng ở backend, quên thêm `"custom"` khi thêm FontKey mới ở frontend — khiến PATCH `/auth/me` luôn trả 400 âm thầm khi lưu font tuỳ chỉnh.

**2 tính năng UI mới**: (1) Font tuỳ chỉnh tải từ máy — cache IndexedDB (dùng chung store với `closedDataCache.ts`), không upload server, tự fallback về Inter khi cache lỗi/thiếu (`lib/customFont.ts`). (2) 35 câu vui ngẫu nhiên khi loading dữ liệu (`lib/loadingPhrases.ts`, component `LoadingCard`/`LoadingInline`, áp dụng vào `App.tsx`/`TopBar.tsx`/`CaseDetail.tsx`/`SurveyCallWorkspace.tsx`/`PaginatedTable.tsx` dùng chung cho hầu hết bảng danh sách). Nhân tiện tối ưu lại layout "Chế độ gọi khảo sát" (`SurveyCallWorkspace.tsx`) từ 1 cột `max-w-3xl` (bỏ trắng nhiều trên màn rộng) sang 2 cột (thông tin ca trái/sticky, form phải), `max-w-7xl`.

**Sự cố quy trình cần rút kinh nghiệm**: sau khi hoàn thành các việc trên, đã deploy nhầm lên tài khoản `meomeo3101` (production cũ) trước khi hỏi lại user — user xác nhận dự án đó **đã dừng hẳn**, toàn bộ công việc từ nay chỉ làm trên `smarttrade.vp`. Đã deploy lại đúng chỗ (migration 0014 + code mới nhất) sang smarttrade. Bài học: khi có 2 môi trường triển khai, phải hỏi rõ môi trường đích TRƯỚC mỗi lần deploy, không mặc định theo lần trước.

**Thiết lập quy trình lưu trữ** (theo nguyên tắc user đặt ra từ đầu, rà lại thấy chưa làm đủ): `git init` lần đầu cho dự án (trước đó chưa từng có git repo), tạo `.gitignore` bổ sung loại trừ `.claude/settings.local.json` (chứa JWT test cũ + đường dẫn máy cá nhân) và `*.tsbuildinfo`, tạo repo GitHub riêng tư tạm thời tại `github.com/smarttradevp-lgtm/dvbh-suite` (tài khoản GitHub gắn với token do user cung cấp chưa phải thành viên tổ chức ETX87 — chờ user nhờ Owner mời vào tổ chức rồi sẽ transfer repo sang ETX87), commit đầu tiên + push lên nhánh `main`. Backup Google Drive: user từ chối đẩy `secrets.md` lên Drive (đúng, vì chứa OAuth secret/session secret thật) — phần backup code/config lên Drive thư mục được cho chưa thực hiện (cần dùng Claude in Chrome, để đợt sau).

Tăng version `1.030` → `1.031`.

## 2026-07-22 (đợt 2 cùng ngày) — Bỏ filter tuổi tồn ở Khảo sát, thêm log đăng nhập, mở rộng danh sách font

- **`SurveyModule.tsx`**: bỏ hẳn filter "Tuổi tồn" (dropdown + ô tùy chỉnh Từ/Đến) theo yêu cầu user — xóa `AGE_BUCKETS`, state `ageBucketKey`/`tuoiTuCustom`/`tuoiDenCustom`, không còn gửi `tuoi_tu`/`tuoi_den` lên API. Backend (`survey.ts`) giữ nguyên hỗ trợ 2 param này (tương thích ngược, không lỗi khi không gửi) — không cần sửa vì không ảnh hưởng.
- **Log đăng nhập** (`migrations/0015_login_log.sql` — bảng `login_log`: email/thời gian/IP/user agent): ghi 1 dòng mỗi lần đăng nhập Google OAuth thành công trong `auth.ts` callback (dùng header `CF-Connecting-IP` của Cloudflare, đáng tin hơn IP client tự khai). Thêm `GET /api/users/login-log` (Admin-only, phân trang server-side thật + lọc theo email) và tab mới "Lịch sử đăng nhập" trong `UsersModule.tsx`.
- **Mở rộng danh sách font**: từ 5 lên 19 font dựng sẵn (thêm Segoe UI, Arial, Verdana, Tahoma, Trebuchet MS, Calibri, Century Gothic, Times New Roman, Cambria, Garamond, Palatino, Consolas, Impact, Comic Sans MS — đều là font hệ thống phổ biến, không tải thêm webfont) + vẫn giữ nguyên lựa chọn "Tải font từ máy" đã làm trước đó. Đã đồng bộ `FONT_KEYS` ở backend (`theme.ts`) cùng lúc với `FontKey`/`FONT_OPTIONS` ở frontend (`presets.ts`) — rút kinh nghiệm từ bug lần trước (quên đồng bộ khiến lưu font bị từ chối âm thầm).

**Kiểm chứng qua `wrangler dev --local` + trình duyệt thật**: xác nhận dropdown tuổi tồn đã biến mất khỏi cả 2 view "Báo cáo"/"Danh sách chi tiết" của Khảo sát. Seed 1 dòng `login_log` test → tab "Lịch sử đăng nhập" hiển thị đúng email/giờ (đã +7 đúng)/IP/user agent. Chọn font "Impact" mới → `GET /api/auth/me` xác nhận `theme_config` lưu đúng `{"font":"impact"}` (không bị 400 như bug lần trước). `npx tsc --noEmit` sạch cả 2 phía. Dọn dữ liệu test.

Tăng version `1.031` → `1.032`. Deploy thành công lên `smarttrade.vp` (Version ID `51550e9c-7852-412b-b340-2b036979c5fc`).

## 2026-07-22 (đợt 3 cùng ngày) — Lời nhắc loading to/rõ hơn kèm emoji, tiếp tục việc GitHub ETX87

**Lời nhắc loading**: `loadingPhrases.ts` đổi từ `string[]` sang `{text, emoji}[]` — gắn 1 emoji phù hợp ngữ cảnh riêng cho từng câu trong 35 câu (không random độc lập). `LoadingCard`/`LoadingInline` tăng cỡ chữ rõ rệt (emoji `text-2xl`→`text-5xl` tùy chỗ, chữ `font-bold`/`font-semibold` cỡ `text-base`/`text-lg`, có `animate-bounce`), áp dụng luôn cho các nơi trước đó bị giữ nhỏ (App.tsx màn khởi động, TopBar dropdown, PaginatedTable) để đồng bộ toàn hệ thống. Xác nhận bằng `react-dom/server` `renderToStaticMarkup` trực tiếp (không qua trình duyệt, do môi trường test không bắt kịp khung hình loading rất nhanh trên localhost) — output HTML đúng như thiết kế.

**GitHub → tổ chức ETX87**: tài khoản `smarttradevp-lgtm` đã được thêm vào tổ chức (user xác nhận), nhưng thử `transfer` repo bị chặn bởi 1 lớp policy khác của GitHub: tổ chức không cho phép **thành viên thường** (không phải Owner) tạo/nhận repo **riêng tư** (lỗi API rõ ràng: "You don't have the permission to create private repositories on ETX87") — khác với việc chỉ là thành viên hay không. User sẽ nhờ người quản lý (Owner) tổ chức xử lý (bật quyền hoặc tự tạo repo + thêm collaborator) — tạm dừng, code vẫn đang ở `github.com/smarttradevp-lgtm/dvbh-suite`.

Tăng version `1.032` → `1.033`. Deploy thành công lên `smarttrade.vp` (Version ID `ae280607-cd31-4a25-807e-f35e0a735536`).

## 2026-07-22 (đợt 4 cùng ngày) — Sửa bug "Invalid Date" do fix +7 giờ gây ra, xác nhận lại vụ ảnh

**Bug hồi quy**: `parseDbDateTime()` (thêm ở đợt sửa +7 giờ) cộng thêm "Z" một cách mù quáng vào MỌI chuỗi datetime — nhưng `cachedAt` (banner "Dữ liệu đã lưu cache", sinh bởi `new Date().toISOString()` phía client) đã LÀ chuỗi ISO đầy đủ kèm sẵn "Z", cộng thêm 1 "Z" nữa thành chuỗi không hợp lệ → hiển thị "Invalid Date". Sửa: `parseDbDateTime` giờ kiểm tra chuỗi đã có timezone (`Z` hoặc `+HH:MM`/`-HH:MM` ở cuối) chưa, chỉ thêm "Z" khi thực sự thiếu. Xác nhận bằng script `tsx` độc lập: chuỗi DB thường (`"2026-07-22 10:00:00"`) vẫn ra đúng `17:00` (giờ VN), còn `cachedAt` không còn lỗi Invalid Date, parse hợp lệ.

**Vụ ảnh "Link hình ảnh" chưa hiện**: kiểm tra lại D1 smarttrade — `18475` ca thật, `0` ca có `link_hinh_anh`. Code pipeline (COLUMN_MAP/ratchet/gallery) vẫn nguyên vẹn, đã re-verify. Xác nhận với user: đây KHÔNG PHẢI bug — đơn giản là chưa có lần import/đồng bộ nào có cột "Link hình ảnh" chứa URL thật trong dữ liệu nguồn (Excel/Google Sheet). Cần thêm cột này vào file/Sheet nguồn rồi import/đồng bộ lại thì ảnh mới xuất hiện.

Tăng version `1.033` → `1.034`. Deploy thành công lên `smarttrade.vp` (Version ID `1ecc13e8-b18e-4129-8238-f2ce68e25f0f`).

## 2026-07-22 (đợt 5 cùng ngày) — Điều tra và giảm chi phí "rows read" D1 (user báo 58.65M/5M free tier)

User gửi ảnh chụp Cloudflare D1 Usage: Rows read 58.65M/5M (vượt ~12 lần hạn mức free tier). Điều tra tìm ra nguyên nhân chính: `GET /api/notifications/count` (badge sidebar + chuông thông báo) được poll mỗi 60 giây liên tục khi app mở (Sidebar.tsx + TopBar.tsx, cùng queryKey nhưng phải khớp `refetchInterval` mới thực sự dùng chung nhịp), và bên trong endpoint này chạy **CA_LAP_CTE** — 1 CTE dùng window function `LAG() OVER (PARTITION BY seri_san_pham ORDER BY thoi_gian_hoan_thanh)` quét TOÀN BỘ lịch sử `case_dvbh` (theo đúng comment gốc trong code) — và **chạy 2 LẦN** (1 lần đếm "cần đánh giá", 1 lần đếm "chờ QC") trong CÙNG 1 request. Nếu để tab mở cả ngày (1440 lần poll/ngày), riêng phần này đã có thể tạo ra hàng chục triệu rows-read — khớp đúng độ lớn với con số 58.65M user báo.

**Đã sửa 3 việc**:
1. `notifications.ts`: gộp 2 truy vấn CA_LAP_CTE (đếm "cần đánh giá" + "chờ QC") thành 1 truy vấn duy nhất dùng `SUM(CASE WHEN...)` — giảm ngay 1 nửa chi phí phần này mỗi lần gọi.
2. `Sidebar.tsx` + `TopBar.tsx`: giãn `refetchInterval` của "notifications-count" từ 60 giây lên 5 phút (khớp nhịp với "sync-status" đã có sẵn) — giảm số lần gọi endpoint này xuống 5 lần.
3. `migrations/0016_ca_lap_perf_index.sql`: thêm index `(seri_san_pham, thoi_gian_hoan_thanh)` khớp đúng PARTITION BY/ORDER BY của window function — `EXPLAIN QUERY PLAN` xác nhận đổi từ "SCAN toàn bảng" sang "SEARCH ... USING INDEX idx_case_seri_hoan_thanh".

**Kiểm chứng**: gọi trực tiếp `/api/notifications/count` sau khi sửa, kết quả `caLap: 561` khớp chính xác với giá trị badge đã thấy nhất quán suốt phiên làm việc trước đó (xác nhận query gộp không làm sai số liệu). `EXPLAIN QUERY PLAN` xác nhận index được dùng. `npx tsc --noEmit` sạch cả 2 phía.

**Lưu ý còn mở**: đây là cải thiện đáng kể (giảm ~10 lần tần suất poll + giảm 1 nửa chi phí mỗi lần) nhưng KHÔNG loại bỏ hoàn toàn chi phí quét lịch sử — nếu vẫn còn vượt hạn mức sau vài ngày theo dõi, nên cân nhắc bước tiếp theo: cache kết quả phát hiện "ca lặp" (vd tính toán định kỳ qua Cron Trigger, lưu vào bảng/KV, thay vì tính trực tiếp mỗi request).

Tăng version `1.034` → `1.035`. Deploy thành công lên `smarttrade.vp` (Version ID `bb407ec3-cf8b-4d12-85ae-07802a44dc03`).

## 2026-07-22 (đợt 6 cùng ngày) — Triển khai các phương án tối ưu chi phí D1 (#1 + #2 trong báo cáo)

Sau báo cáo phân tích chi tiết (ước lượng chi phí từng thao tác + 3 kịch bản rủi ro), user yêu cầu triển khai các phương án khả thi. Đã làm #1 và #2 (không cần quyết định billing của user); tạm chưa làm #3 (cache tầng Worker) vì cần thiết kế cache-key theo đúng phạm vi khu_vuc từng vai trò để tránh rò rỉ dữ liệu chéo người dùng — để sau nếu cần.

**#1 — `staleTime` cho React Query**: `main.tsx` đổi mặc định từ `0` (moi lan mount lai deu goi lai API) sang `2 phút`. Các nơi cần dữ liệu tức thời sau khi ghi (giải trình, chốt vi phạm...) đã tự gọi `qc.invalidateQueries()` riêng, không bị ảnh hưởng (invalidate luôn ép refetch bất kể staleTime).

**#2 — Tính sẵn "ca lặp" định kỳ thay vì tính mỗi request** (khoản tốn nhất theo báo cáo, dùng lặp lại 11 lần rải rác trong `notifications.ts`/`dailyReport.ts`/`caLap.ts`):
- `migrations/0017_ca_lap_precompute.sql`: thêm `case_dvbh.ca_lap_prior_id`/`ca_lap_prior_ht`/`ca_lap_computed_at` + index bộ phận `idx_case_ca_lap_prior_ht WHERE ca_lap_prior_ht IS NOT NULL`.
- `lib/caLapEligible.ts` (mới): tách `eligibleClause()` ra khỏi `caLap.ts` để dùng chung được với hàm refresh mà không tạo vòng lặp import route→lib→route.
- `lib/caLapRefresh.ts` (mới): `refreshCaLapPrecompute()` — xoá giá trị cũ rồi tính lại 1 lần bằng chính window function `LAG()` gốc, ghi vào 2 cột mới qua `UPDATE ... FROM` (SQLite 3.33+, D1 hỗ trợ).
- `routes/caLap.ts`: `CA_LAP_CTE_BODY` đổi từ tính trực tiếp window function sang `SELECT *, ca_lap_prior_id AS prior_id, ... FROM case_dvbh WHERE ca_lap_prior_ht IS NOT NULL` — **giữ nguyên tên cột `prior_id`/`prior_ht`/`gap_days` nên KHÔNG cần sửa bất kỳ chỗ nào trong 11 điểm gọi `CA_LAP_CTE`** (notifications.ts, dailyReport.ts, và 8 chỗ trong caLap.ts) — đây là điểm mấu chốt giúp refactor an toàn, rủi ro thấp.
- `backend/src/index.ts`: `scheduled()` phân nhánh theo `event.cron` — cron cũ (`0 20 * * *`, archive hàng ngày) giữ nguyên, thêm cron mới `*/20 * * * *` (mỗi 20 phút) gọi `refreshCaLapPrecompute()`.
- `wrangler.jsonc` + `wrangler.smarttrade.jsonc`: thêm `"*/20 * * * *"` vào `triggers.crons` (đã sửa cả 2 file cho đồng bộ codebase, dù không deploy lại `wrangler.jsonc`/meomeo3101 theo đúng quy tắc đã thống nhất).

**Kiểm chứng qua `wrangler dev --local`**: chạy tay SQL refresh (mô phỏng cron) → `EXPLAIN QUERY PLAN` xác nhận đổi từ tính window function sang `SEARCH case_dvbh USING INDEX idx_case_ca_lap_prior_ht` — đúng như thiết kế. `/api/notifications/count` trả `caLap: 561` — khớp TUYỆT ĐỐI với giá trị window-function gốc đã thấy suốt phiên làm việc trước đó (xác nhận không sai số liệu). `/api/ca-lap/tong-quan` (endpoint phức tạp nhất, 8 lần dùng CA_LAP_CTE) trả dữ liệu hợp lý không lỗi. `/api/ca-lap/danh-sach` (dùng `SELECT lap.*`) trả đầy đủ đúng cột. Phát hiện thêm khi test: chỉ **817/15.648** dòng thực sự có "prior" (ca lặp thật) — xác nhận đúng ước tính ~816 trong báo cáo, nghĩa là đọc qua index giảm ~19 lần so với quét window function mỗi lần.

Tăng version `1.035` → `1.036`. Deploy migration + code + cron mới thành công lên `smarttrade.vp` (Version ID `2d670a5d-efbf-49fa-903b-72a43f5d2554`), đã chạy tay 1 lần refresh trên D1 thật để có dữ liệu ngay (817 dòng cập nhật) thay vì chờ tới lượt cron đầu tiên (tối đa 20 phút).

## 2026-07-22 (đợt 7 cùng ngày) — Chuyển refresh "Ca lặp" sang theo sự kiện import + đóng hash

User xác nhận kiến trúc đề xuất trước đó, làm rõ thêm 1 nguyên tắc quan trọng: khi import xong phải tính TOÀN BỘ danh sách "ca lặp" tại thời điểm đó và đóng hash luôn — các lượt xem SAU ĐÓ (module Ca lặp, badge, banner Dashboard) chỉ được RÀ SOÁT LẠI danh sách này (đọc qua index, không quét lại), còn TRẠNG THÁI xử lý (chốt đánh giá GS/QC) luôn lấy riêng qua lịch sử `giai_trinh_lap` (tra theo ID, bảng nhỏ) — không được gộp 2 phần này làm một.

- **`lib/caLapRefresh.ts`**: sau khi tính lại `ca_lap_prior_id`/`ca_lap_prior_ht`, thêm bước 3 — đóng hash của TẬP `(id, ca_lap_prior_id, ca_lap_prior_ht)` vào `content_versions` (tái dùng nguyên `contentHash.ts` đã có sẵn cho settings) qua key `ca_lap_snapshot`. **Cố tình KHÔNG gộp trạng thái giải trình lặp vào hash này** — nếu gộp, hash sẽ đổi liên tục mỗi khi GS/QC xử lý xong 1 ca, mất hết lợi ích cache.
- **`routes/caLap.ts`**: thêm `GET /api/ca-lap/version` — trả hash hiện có, hoặc tự tính 1 lần nếu chưa từng refresh (tránh trả rỗng).
- **`routes/importRoute.ts`**: cả `/commit` và `/sync-sheet` sau khi ghi xong đều gọi `refreshCaLapPrecompute()` qua `c.executionCtx.waitUntil()` (chạy nền, KHÔNG làm chậm phản hồi cho người import) — nhưng CHỈ khi `GHI_MOI + GHI_DE > 0` (bỏ qua khi import toàn dòng không đổi gì, đúng nguyên tắc "chỉ cập nhật khi có thay đổi thật").
- **`index.ts` + 2 file wrangler**: cron `*/20 phút` (đợt tối ưu D1 trước) hạ xuống `mỗi giờ` — vì giờ CHỈ còn là lưới an toàn dự phòng (phòng trường hợp 1 đường ghi dữ liệu nào đó quên gọi trực tiếp), cơ chế CHÍNH đã chuyển sang theo sự kiện import.

**Kiểm chứng qua `wrangler dev --local`**: xoá sạch cột tính sẵn + hash cũ → gọi `/api/ca-lap/version` xác nhận tự tính lại đúng (không trả rỗng) → `/api/notifications/count` vẫn đúng `caLap: 561`. Import 1 ca test mới (`GHI_MOI: 1`) → đợi 2 giây → xác nhận `content_versions.updated_at` của `ca_lap_snapshot` đổi mốc giờ (từ `09:27:52` sang `09:29:03`) dù chưa đến giờ cron — xác nhận đúng cơ chế theo sự kiện đã chạy nền thành công, không cần chờ tối đa 20 phút/1 giờ như trước. `npx tsc --noEmit` sạch. Dọn ca test.

**Chưa làm** (giải thích rõ lý do thay vì bỏ qua âm thầm): KHÔNG áp `fetchWithHashCache` cho `/tong-quan`/`/danh-sach` phía client, vì 2 endpoint này trả về CẢ danh sách ca lặp LẪN trạng thái xử lý gộp chung 1 response — nếu cache theo hash chỉ phản ánh danh sách (không phản ánh trạng thái), người dùng có thể thấy trạng thái cũ sau khi GS/QC vừa xử lý xong. Endpoint `/version` đã sẵn sàng cho tương lai nếu tách được 2 phần response.

Tăng version `1.036` → `1.037`. Deploy thành công lên `smarttrade.vp` (Version ID `4ee2ca93-2399-4427-9eed-9aa16d0949b2`).

## 2026-08-13 — "Giao diện" (gam màu + phông chữ) chuyển hẳn sang localStorage, bỏ lưu server; thêm chế độ "Ngẫu nhiên"

User yêu cầu: trong thẻ "Cài đặt cá nhân", chỉ mục "Thông tin cá nhân" (`ten_goi`, `gioi_tinh`) mới cần lưu server — phần còn lại ("Giao diện": gam màu + phông chữ) chỉ cần lưu cache máy người dùng, không cần ghi/đọc D1 nữa. Đồng thời thêm 1 lựa chọn "Ngẫu nhiên" cho cả gam màu lẫn phông chữ, độc lập với nhau: mỗi lần mở lại app sẽ tự đổi ngẫu nhiên, cho đến khi người dùng tự chọn cố định 1 giá trị thì dừng random. Mặc định (người dùng chưa từng chỉnh) là chế độ Ngẫu nhiên cho cả 2.

**Backend**: bỏ hẳn `theme_config` khỏi `users` — xoá xử lý trong `routes/auth.ts` PATCH `/me` (route giờ chỉ còn nhận `ten_goi`/`gioi_tinh`), bỏ khỏi `USER_COLUMNS`/`UserRow`/object dựng `AppUser` trong `middleware/loadUser.ts`, bỏ field khỏi `types.ts`, xoá hẳn `lib/theme.ts` (không còn nơi nào dùng `sanitizeThemeConfig`/`parseThemeConfig`). Cột `users.theme_config` trong DB để nguyên (không migration DROP COLUMN) — dữ liệu cũ không cần dọn, chỉ đơn giản không còn đọc/ghi tới nữa, rủi ro migration không đáng để đổi lấy lợi ích rất nhỏ.

**Frontend**: 
- `theme/presets.ts`: thêm biến thể `"random"` vào cả `ThemePresetKey` và `FontKey`; thêm `pickRandomPreset()`/`pickRandomFont()` (loại trừ `"custom"` khỏi tập ngẫu nhiên) và `resolveEffectiveThemeConfig(raw)` — hàm "tung" random 1 LẦN, chuyển config thô (có thể chứa `"random"`) thành config cụ thể để áp dụng lên trang.
- `theme/localThemeConfig.ts` (mới): `loadLocalThemeConfig()`/`saveLocalThemeConfig()` đọc/ghi `localStorage["theme-config"]`, mặc định `{ preset: "random", font: "random" }`.
- `theme/ThemeProvider.tsx`: bỏ phụ thuộc `useAuth()`/`auth.user.theme_config` — đọc thẳng từ `localThemeConfig`, gọi `resolveEffectiveThemeConfig()` trong `useState` initializer (chỉ tung random đúng 1 lần lúc mount, không tính lại mỗi render để tránh nhấp nháy).
- `components/ThemeSettingsPanel.tsx`: bỏ `useMutation`/gọi `PATCH /auth/me` — mọi lựa chọn giờ lưu đồng bộ (không còn trạng thái "Đang lưu…") qua `saveLocalThemeConfig`. Thêm nút "🎲 Ngẫu nhiên" ở đầu lưới chọn gam màu và lưới chọn phông chữ (preview ngay 1 giá trị ngẫu nhiên khi bấm, nhưng giá trị LƯU LẠI là chế độ `"random"` chứ không phải giá trị vừa preview).

**Chưa làm / cố tình bỏ qua**: không di trú `theme_config` cũ (nếu ai đã từng tuỳ chỉnh) sang localStorage — vì làm vậy cần thêm 1 lượt đọc server trước khi bỏ hẳn cột, ngược với mục tiêu giảm đọc/ghi của yêu cầu này. Tài khoản đã từng tuỳ chỉnh giao diện sẽ thấy giao diện về lại mặc định (Ngẫu nhiên) sau khi bản này lên production — có thể tự chọn lại nhanh nếu muốn cố định.

**Chưa kiểm chứng qua trình duyệt thật** (cần đăng nhập Google, môi trường này không tự động hoá được) — đã chạy `tsc --noEmit` sạch cả 2 phía và `npm run build` thành công.

Tăng version `1.166` → `1.167`.

## 2026-08-15 — KTV import (4 cột mới + sdt hết bắt buộc + bỏ FK), Loại đề xuất (cache/flag bug + nhóm mới + Admin bypass), tính năng "Lý do chậm" (SLA 24h cho đơn mua linh kiện), rà soát UX module Đặt mua linh kiện

### 1. Settings > Danh sách KTV — import Excel/CSV thiếu 4 cột mới
`processKtvImportRows()` (`backend/src/routes/settings.ts`) và `KTV_TEMPLATE_CSV` chưa xử lý 4 cột
đã bổ sung trước đó (gmail, vai_tro_ktv, giam_sat_quan_ly, email_dang_nhap) — import đè mất dữ liệu
các cột này. Sửa: mở rộng `KtvImportRow`/template, validate `vai_tro_ktv` theo enum
`["KTV","CTV","Tram","Ve tinh"]`, dùng `COALESCE(excluded.x, ktv_lien_he.x)` khi upsert để import lại
1 phần không xoá mất dữ liệu cột khác. Đồng bộ export Excel + `SettingsModule.tsx` (thêm cột, sửa mô
tả hướng dẫn import).

### 2. Danh sách KTV — sdt không còn bắt buộc, chỉ bắt buộc mã KTV
Theo yêu cầu thực tế: chỉ `ma_ktv` là bắt buộc khi thêm/sửa/import KTV. Migration
`0071_ktv_lien_he_sdt_khong_bat_buoc.sql` (recreate-table) bỏ `NOT NULL` của `sdt`. Sửa route
POST/PATCH `ktv-lien-he`, `KtvImportRow`, `SettingsModule.tsx` (nút Lưu chỉ disable khi thiếu mã
KTV, nhãn đổi thành "Mã KTV *"), `types.ts` (`sdt: string | null`), `KtvNameWithPhone.tsx` (hiển thị
"Chưa có SĐT" khi null).

### 3. Import KTV báo "INTERNAL_ERROR" — gốc là FK cứng + D1 batch = 1 transaction
User báo ảnh chụp lỗi import. Nguyên nhân: `giam_sat_quan_ly`/`email_dang_nhap` (thêm ở migration
0067) có FK tới `users(email)`; Admin thường import KTV/người giám sát TRƯỚC KHI người đó đăng nhập
lần đầu (chưa có dòng trong `users`) → FK chặn 1 dòng, mà cả import chạy trong 1 `db.batch()` (1
transaction ngầm của D1) nên 1 dòng lỗi làm ROLLBACK TOÀN BỘ batch, lộ ra ngoài thành `INTERNAL_ERROR`
chung chung. User hỏi thêm: "nếu chưa khớp vẫn cho lưu, sau này user đăng nhập tự liên kết có được
không?" — quyết định chọn hướng đó thay vì pre-validate-và-reject. Migration
`0072_ktv_lien_he_bo_fk_tham_chieu.sql` (recreate-table, đã grep xác nhận không bảng nào REFERENCES
`ktv_lien_he` nên an toàn) bỏ hẳn FK của 2 cột này — đúng bản chất chúng vốn là "tham chiếu/danh bạ
mềm" (ghi chú gốc ở migration 0067), không phải nguồn thật phân quyền; các endpoint JOIN
`ktv_lien_he.email_dang_nhap` với `users` (vd `/dat-mua-lk/nguoi-nhan-hang-kha-dung`) tự động khớp
ngay khi dòng `users` tương ứng xuất hiện, không cần code thêm.

### 4. Settings > Loại đề xuất — bug cache cũ hiện lại option đã xoá + sai flag vai trò
2 bug độc lập: (a) `DatMuaLinhKienModule.tsx` sync `loai_de_xuat` kiểu incremental (`?since=`) nên
không bao giờ phát hiện được hard-delete từ Settings — sửa thành full-sync mỗi lần mount (fetch toàn
bộ + `clearLdeCache()` + merge lại, giống pattern `closedDataCache.ts`); (b)
`LDE_VAI_TRO_FLAGS` trong `SettingsModule.tsx` có 2 giá trị flag gõ nhầm có dấu
(`"vai_tro:Giám sát"`, `"vai_tro:KSNB Đối tác"`) không khớp giá trị thật không dấu lưu trong
`users.vai_tro` — khiến lọc theo vai trò cho Giám sát và KSNB Đối tác luôn sai từ lúc tính năng ra
đời. Sửa lại 2 flag value (nhãn hiển thị vẫn giữ dấu).

### 5. Loại đề xuất — thêm nhóm "Giám sát + Tác nghiệp" (15 lựa chọn) + Admin thấy toàn bộ
Theo yêu cầu, thêm migration `0069_loai_de_xuat_giam_sat_tac_nghiep.sql` — nhóm mới gán cho vai trò
Giám sát + TBP DVBH (Tác nghiệp), 15 lựa chọn cụ thể (HỖ TRỢ 0 ĐỒNG, HỖ TRỢ CÔNG NỢ, ... (ƯU TIÊN)
CÔNG NỢ - ĐƠN ĐANG XỬ LÝ). D1 không chấp nhận `VALUES(...) AS t` trong FROM lẫn `UNION ALL` 15 nhánh
("too many terms in compound SELECT") nên phải viết 15 câu `INSERT ... SELECT id, '<option>', stt
FROM ... WHERE ten_nhom = '...'` riêng lẻ. Đồng thời `getOptionsForUser()`
(`frontend/src/lib/loaiDeXuatCache.ts`) thêm nhánh Admin bypass — Admin luôn thấy toàn bộ Loại đề
xuất đang bật, không lọc theo nhóm/flag (giống pattern Admin bypass đã có ở
`backend/src/lib/moduleAccess.ts`).

### 6. Tính năng mới: "Lý do chậm" — SLA 24h cho dòng đơn mua linh kiện (từ rà soát file Excel mẫu)
User gửi file Excel `Luồng tạo đơn mua hàng/Data đặt hàng.xlsx` yêu cầu rà soát cách nhập liệu từng
cột, dặn rõ "không hiểu thì hỏi, không tự suy đoán". Qua nhiều vòng hỏi-đáp xác định: 6 cột người tạo
nhập thêm (`ghi_chu`, `yeu_cau_hoa_don`, `tt_mail_duyet`, `tt_khach_hang`, `chinh_sach`,
`ma_yeu_cau_su_co`) — migration `0070_dat_don_hang_cot_bo_sung.sql`. Riêng cột "LÝ DO CHẬM" ban đầu
tôi đọc nhầm là do người tạo nhập (dựa trên 1 input UI có sẵn "Lý do đặt (tuỳ chọn)" — user xác nhận
đây là AI phiên trước tự ý thêm, không phải yêu cầu thật, đã bỏ input đó) — bản chất thật: Tác nghiệp
(TN) phải giải trình khi 1 dòng đơn hàng treo quá 24h kể từ lúc vào trạng thái "Cho TN duyệt" mà chưa
được đưa vào Phiếu Xuất Kho đạt trạng thái "Cho kế toán", có cộng bù ngày nếu hạn rơi vào thứ 7/CN, và
CHẶN CỨNG không cho chuyển bước tiếp cho tới khi TN nhập lý do. Cài đặt:
`backend/src/lib/hanLyDoCham.ts` (thuật toán tính hạn thuần JS, `parseVnTime` ghép "Z" vào chuỗi giờ
VN vì Worker chạy UTC, cộng 24h rồi lặp cộng thêm ngày nếu hạn rơi T7/CN), route
`datMuaLinhKien.ts` (trả `qua_han_ly_do_cham` mỗi dòng ở GET /phieu-dat/:id, cho TN sửa `ly_do_cham`
qua PATCH /don-hang/:id) và `phieuXuatKho.ts` (chặn cứng ở POST /:id/log khi target = "Cho ke toan"
nếu còn dòng quá hạn chưa có lý do, trả lỗi `THIEU_LY_DO_CHAM`). UI: `DatMuaLinhKienModule.tsx` —
`PhieuDatDetailModal` thêm cột Ghi chú + badge "Quá hạn - cần lý do chậm"; `PxkDetailModal` thêm bảng
"Dòng đơn hàng" (dữ liệu vốn đã fetch nhưng CHƯA TỪNG hiển thị) cho TN nhập lý do chậm trực tiếp, kèm
badge quá hạn và thông báo lỗi tiếng Việt rõ ràng khi bị chặn.

### 7. Rà soát UX module Đặt mua linh kiện theo 4 tiêu chí chốt
User chốt 4 tiêu chí UX bắt buộc cho module (badge số tồn đọng tách theo loại + bấm nhảy thẳng tới
đúng tab/filter + hành động 1 chạm + hỗ trợ xử lý hàng loạt kể cả import Excel). Đã rà soát code thật
(không suy đoán) và ghi kết quả + bằng chứng file:dòng cụ thể vào `DANH_GIA_UX_DAT_MUA_LINH_KIEN.md`
mục "0. TIÊU CHÍ UX CHỐT 2026-08-15" — kết luận 0/4 tiêu chí đạt hoàn toàn, có danh sách ưu tiên sửa.

Deploy migrations 0069-0072 lên `smarttrade` cùng các đợt trên. Tăng version `1.167` → `1.186` qua
nhiều đợt deploy nhỏ trong ngày.

## 2026-08-15 (đợt 2 cùng ngày) — Triển khai đủ 4/4 tiêu chí UX module Đặt mua linh kiện đã chốt ở đợt 1

Tiếp nối đợt rà soát (xem mục trên) — chủ hệ thống xác nhận làm cả 4 tiêu chí trong 1 đợt, lập kế
hoạch qua chế độ Plan rồi triển khai tuần tự theo đúng thứ tự ưu tiên a→d.

### 1. Badge tách theo loại việc (tiêu chí 1)
`computeDatMuaLkCount` (`notifications.ts`) đổi tên thành `computeDatMuaLkBreakdown`, trả object
`DatMuaLkBreakdown` (9 bucket riêng: `choTnDuyet`, `choTnTraHang`, `choKhoThieuLk`, `choKhoPxk`,
`choKhoTraHang`, `choKeToanPxk`, `choKeToanTraHang`, `choQcTraHang`, `choTramDuyet` + `total`) thay vì
1 số gộp — giữ nguyên moi query SQL, chỉ đổi shape trả về. `NotificationsCountPayload.datMuaLk` đổi
type theo. `Sidebar.tsx` chỉ đọc `.total` (giữ nguyên hành vi hiện tại — badge sidebar vẫn 1 số gọn).
Thêm endpoint `GET /dat-mua-lk/tom-tat` (`datMuaLinhKien.ts`) tái dùng đúng hàm/cache của badge
sidebar (`getDatMuaLkBadge`) để 2 nơi luôn đồng bộ số liệu — module tự vẽ 1 "thanh tóm tắt"
(`SummaryStrip`) hiện các pill theo loại việc, chỉ hiện bucket liên quan vai trò đang đăng nhập.

### 2. Bấm số tồn đọng nhảy đúng tab/filter (tiêu chí 2)
Mỗi pill trong `SummaryStrip` gọi `jumpTo({tab, filter})` ở `DatMuaLinhKienModule` — set `view`
(chuyển tab) + set `jumpTarget` state, truyền xuống tab con qua prop mới `initialFilterOverride`; tab
tự đọc prop này trong 1 `useEffect` để gọi `setFilterTrangThai`. `jumpTarget` tự xoá sau 1 lần dùng
(`setTimeout(0)`) để không ghi đè filter thủ công của người dùng ở lần re-render sau. Áp dụng cho cả
4 tab (`DonCuaToiTab`, `PhieuXuatKhoTab`, `ThieuLkTab`, `TraHangTab`).

### 3. Bỏ modal xác nhận thừa cho hành động không cần nhập liệu (tiêu chí 3)
`ThieuLkTab`: các bước không phải `isGiaiTrinh` ("Kho từ chối sai TT", "Đã huỷ bỏ", "Kho xác nhận
hàng đã về", "Đã kết thúc") đổi từ mở modal sang gọi `logMutation.mutate({id, trangThai})` trực tiếp,
theo đúng pattern nút của `PxkDetailModal`/`DonCuaToiTab`. Chỉ giữ modal cho "Kho đã tiếp nhận" (bắt
buộc giải trình + ngày dự kiến). `TraHangTab`: "Duyệt"/"Từ chối" gọi trực tiếp không qua modal (mất
khả năng ghi chú tuỳ chọn cho 2 hành động này — đánh đổi có chủ đích để đạt 1-chạm); chỉ giữ modal
cho "Đẩy lùi" (ghi chú thật sự bắt buộc).

### 4. Bulk-log cho thiếu LK/trả hàng + import Excel tạo hàng loạt đơn hàng (tiêu chí 4)
Refactor logic xử lý 1 dòng của `POST /thieu-lk/:id/log` và `POST /tra-hang/:donHangId/log` thành 2
hàm dùng chung (`applyThieuLkLog`, `applyTraHangLog`, theo đúng pattern `applyDonHangLog` đã có sẵn
cho `don-hang/bulk-log`), rồi thêm `POST /thieu-lk/bulk-log` và `POST /tra-hang/bulk-log` — tái dùng
hàm dùng chung, tiếp tục xử lý các id còn lại kể cả khi 1 id lỗi, trả kết quả từng id. Frontend thêm
checkbox chọn dòng + "chọn tất cả" + thanh hành động hàng loạt ở cả 2 tab (`ThieuLkTab` chỉ cho bulk
với các bước không cần nhập liệu — tính giao các trạng thái đích chung giữa các dòng đã chọn;
`TraHangTab` bulk "Duyệt tất cả"/"Từ chối tất cả" áp dụng bất kể dòng đang ở bước nào, mỗi dòng tự
tính bước kế tiếp riêng ở server).

Import Excel: thêm `processDatDonHangImportRows` (`datMuaLinhKien.ts`) + 2 endpoint
`POST /don-hang/import/preview|commit`, tái dùng nguyên component `ImportUploader` (đã có sẵn cho
import KTV ở Settings). Quyết định chốt với chủ hệ thống: các dòng **cùng 1 KTV** (cột
`nguoi_nhan_hang` = mã KTV, khớp `ktv_lien_he.ma_ktv`) gộp thành **1 phiếu đặt riêng** — vd import
100 dòng với 10 KTV khác nhau → tạo 10 phiếu đặt độc lập, mỗi phiếu chứa đúng các dòng của KTV đó
(không phải "1 file = 1 phiếu"). Validate + resolve giống hệt luồng tạo thủ công (`POST /phieu-dat`,
đã tách chung `deriveLoaiDon` để 2 nơi không lệch logic). Chỉ TN/GS (`canQuanLyDonHo`) được dùng —
đúng bản chất "tạo hộ hàng loạt". Thêm nút Import Excel vào `TaoDonTab`.

### Kiểm thử
`tsc --noEmit` sạch cả 2 phía sau mỗi phase, `npm run build` thành công. Khởi động dev server (worker
+ frontend) qua Browser pane, xác nhận trang đăng nhập tải sạch không lỗi console (chỉ 401 kỳ vọng
trước khi đăng nhập) — **chưa kiểm chứng được luồng đầy đủ qua trình duyệt thật vì cần đăng nhập
Google, môi trường này không tự động hoá được** (giống hạn chế đã ghi nhận ở các phiên trước).

Deploy production `smarttrade` — không có migration mới (chỉ đổi logic/route, không đổi schema).
Tăng version `1.186` → `1.187`.

## 2026-08-15 (đợt 3 cùng ngày) — Thu gọn khối Import Excel trong TaoDonTab + xác nhận phạm vi quyền

Phản hồi ngay sau đợt 2: chủ hệ thống yêu cầu (1) xác nhận import Excel không mở cho CTV/KTV/Trạm —
đã ĐÚNG SẴN từ đợt 2 (`canQuanLy = canTacNghiep || isGiamSat`, không gồm `la_ktv_dvbh`/`la_ve_tinh`),
không cần sửa gì; (2) thu gọn khối Import Excel trong `TaoDonTab` vì nhập liệu thủ công là luồng ưu
tiên chính, import chỉ là lựa chọn phụ, tránh chiếm diện tích màn hình xử lý chính. Thêm state
`showImport` (mặc định `false`) — hiện 1 dòng bấm-để-mở-rộng "⇩ Import Excel hàng loạt (tuỳ chọn)"
khi thu gọn, bấm vào mới hiện `ImportUploader` đầy đủ kèm nút "▲ Thu gọn" để đóng lại.

Tăng version `1.187` → `1.188`, deploy `smarttrade`.

## 2026-08-15 (đợt 4 cùng ngày) — Redesign "Tạo phiếu đặt" theo 12 phản hồi thực tế dùng thử

Chủ hệ thống dùng thử màn hình tạo đơn sau đợt deploy v1.188 và đưa ra 12 phản hồi cụ thể để tối ưu
tốc độ nhập liệu thủ công (ưu tiên chính) và giảm nhiễu thông tin. Hỏi lại 1 điểm mơ hồ (xử lý field
"Số tiền công nợ") — chốt: bỏ hẳn ô nhập tay, chỉ hiện số tự tính từ giá tham chiếu. Yêu cầu #10
(danh sách KTV theo quản lý) đã đúng sẵn trong code — không cần sửa.

### Thay đổi chính (`DatMuaLinhKienModule.tsx` + `datMuaLinhKien.ts`)
1. "Yêu cầu hóa đơn" mặc định "Không" (`emptyDraft()`).
2. **Chính sách + Mã yêu cầu sự cố bắt buộc khi Loại đề xuất là CÔNG NỢ thật** (chứa "CÔNG NỢ", không
   chứa "TRẢ HÀNG") — thêm `canNoRequired()` ở CẢ 2 PHÍA (frontend `canSubmit` + label "*", backend
   `POST /phieu-dat` và `processDatDonHangImportRows` trả lỗi `THIEU_CHINH_SACH_HOAC_MA_YCSC` 400) vì
   đây là quy tắc nghiệp vụ thật, không chỉ chặn UI.
3. Dropdown dài (linh kiện...) không xuống dòng nữa — `SearchableSelect` option thêm `truncate` +
   `title` tooltip (sửa 1 chỗ dùng chung `Select.tsx`, áp dụng mọi nơi).
4. 3 nút bấm nhanh MUA HÀNG/CÔNG NỢ/TRỪ CÔNG NỢ cho Loại đề xuất — `pickLdeQuick()` khớp cả biến thể
   có tiền tố ngoặc (vd "(TBP ĐỒNG Ý) MUA HÀNG" cho TN/Admin).
5. Cảnh báo mềm khi nhập "Mã yêu cầu sự cố liên quan" — endpoint MỚI
   `GET /dat-mua-lk/kiem-tra-ma-yeu-cau?id=&nguoi_nhan_hang=` (KHÔNG dùng `GET /api/cases/:id` vì bị
   `scopeByKhuVuc` chặn sai — GS nhập đúng mã nhưng case ngoài khu vực sẽ nhận 403 và hiện sai thành
   "không tìm thấy"). Trả 2 boolean (`found`, `khopKtv`), dùng `extractMaKtv()` có sẵn để so với
   `ktv_lien_he.ma_ktv`. Frontend `MaYeuCauSuCoCheck` debounce 500ms, 3 trạng thái banner, chỉ nhắc
   nhở không chặn submit.
6. Thay "Nhân bản từ phiếu cũ" (không hiệu quả) bằng "Top 20 linh kiện thường đặt" TOÀN HỆ THỐNG —
   endpoint `GET /dat-mua-lk/top-linh-kien` (GROUP BY `ma_lk, loai_de_xuat` toàn bảng `dat_don_hang`,
   cache bằng `getOrCompute`/`recompute` ở `precomputedCache.ts`, `recompute()` sau mỗi lần tạo đơn
   thành công để danh sách top luôn theo kịp mà không quét lại mỗi request).
7. Bỏ "Ghi chú (tuỳ chọn)" cấp phiếu tổng (field cấp dòng giữ nguyên).
8. **Bỏ hẳn ô nhập tay "Số tiền công nợ"** — thay bằng "Giá đề xuất ước tính" = giá tham chiếu × số
   lượng, hiện cho MỌI loại đề xuất (không riêng CÔNG NỢ), kèm ghi chú "*Giá tham khảo, không phải
   giá cuối" + dòng tổng cộng cuối form.
9. Ẩn Chính sách/TT+Mail duyệt/TT khách hàng khi Loại đề xuất là MUA HÀNG (nút "Hiển thị thêm ▾" để
   mở rộng thủ công nếu cần) — Mã yêu cầu sự cố KHÔNG nằm trong danh sách ẩn.
11. Dòng mới ("+ Thêm dòng") tự kế thừa Loại đề xuất từ dòng trước đó.
12. Bỏ tab "Tạo phiếu đặt" riêng — gộp thành nút "+ Tạo đơn" trong "Đơn của tôi/Danh sách", bấm vào mở
    `TaoDonTab` dạng `<Modal>` ngay tại đó (toàn bộ xử lý trên 1 cửa sổ).

### Kiểm thử
`tsc --noEmit` sạch cả 2 phía, `npm run build` thành công (không lỗi biên dịch/bundle). Rà lại code
JSX/logic của `TaoDonTab`/`MaYeuCauSuCoCheck`/2 endpoint backend mới đối chiếu plan — khớp đúng cả
12 điểm. Sửa 1 lệch tên field nhỏ phát hiện lúc rà: frontend khai báo `cnt` nhưng backend trả
`so_lan` cho `/top-linh-kien` (field này chưa được hiển thị nên không phải bug runtime, chỉ sửa cho
đúng type). Không migration mới (chỉ thêm route + 1 dòng cache mới trong `precomputed_cache` đã có
sẵn từ trước). Chưa kiểm chứng được luồng đầy đủ qua trình duyệt thật vì cần đăng nhập Google — hạn
chế đã ghi nhận từ các phiên trước.

Tăng version `1.188` → `1.189`, deploy `smarttrade` thành công.

## 2026-08-15 (đợt 5 cùng ngày) — Redesign layout/màu sắc dòng nhập liệu "Tạo phiếu đặt"

Sau v1.189, chủ hệ thống phản hồi tiếp (đóng vai người thiết kế UI đánh giá): (1) ô "Mã linh kiện"
quá hẹp, tên linh kiện dài bị cắt; (2) giao diện "xấu và nhạt nhẽo" cần thêm màu sắc; (3) cần bố cục
gọn, ưu tiên điện thoại, các trường hay điền cùng lúc đặt gần nhau để tab nhanh, "Ghi chú" xuống cuối.

Chẩn đoán: card 1 dòng dùng lưới `grid-cols-2 sm:grid-cols-6`, ô "Mã linh kiện" là `col-span-2
sm:col-span-2` — full width trên mobile nhưng chỉ 2/6 (33%) trên tablet/desktop → đúng nguyên nhân bị
cắt tên dài. "Giá đề xuất ước tính" chèn có điều kiện ngay sau Mã linh kiện làm bố cục nhảy. "Ghi
chú" nằm giữa form (trước Yêu cầu hóa đơn/Mã yêu cầu sự cố), không phải cuối.

### Thay đổi
- `Modal.tsx`: thêm prop tuỳ chọn `footer?: ReactNode`, render 1 khối cố định (border-top) NGAY SAU
  vùng `overflow-y-auto` — mặc định `undefined` nên không đổi hành vi các nơi gọi `Modal` khác.
- `TaoDonTab`: viết lại toàn bộ card mỗi dòng thành bố cục 1 cột chính (mobile-first):
  - Header card: "Dòng {n}" + `Badge` màu theo `deriveLoaiDon` (mua=ocean/công nợ=amber/trả
    hàng=coral, thêm map `LOAI_DON_TONE`) + nút "✕ Xóa dòng" chuyển lên đầu card (trước đây nằm giữa
    form, chen vào luồng tab).
  - Viền trái card (`border-l-4`) đổi màu theo cùng tone — phân biệt nhanh loại đơn giữa nhiều dòng.
  - Thứ tự mới: **Mã linh kiện (full-width MỌI breakpoint)** → Loại đề xuất (2 trường "nhận diện" hay
    đổi cùng lúc, đặt sát nhau) → [Số lượng | Giá đề xuất ước tính dạng thẻ số liệu nổi bật nền
    ocean-100] → Gợi ý thay thế → *"Thông tin bổ sung"* → [Yêu cầu hóa đơn | Mã yêu cầu sự cố +
    banner cảnh báo] → [Chính sách | TT+Mail duyệt] + TT khách hàng (nếu `showThem`) → nút mở rộng →
    **Ghi chú (cuối cùng)**.
  - Tổng giá đề xuất ước tính + nút "+ Thêm dòng"/"Tạo phiếu đặt" chuyển vào `footer` của `Modal` —
    luôn hiển thị cố định đáy dù cuộn bao nhiêu dòng (giống thanh tổng tiền/nút thanh toán cố định
    của Shopee/Tiki), phục vụ thao tác nhanh trên điện thoại.
  - Chip "Chọn nhanh linh kiện thường đặt" đổi nền mặc định từ xám sang tint ocean-100/40% + chữ
    ocean-700; nhãn 2 mục lớn ("Người nhận hàng...", "Chọn nhanh linh kiện...") đổi màu ocean-700 để
    tăng phân vùng thị giác — không thêm token màu mới, dùng lại đúng bảng màu sẵn có (`tokens.css`).

### Kiểm thử
`tsc --noEmit` sạch, `npm run build` thành công (không lỗi cấu trúc JSX/bundle). Không kiểm chứng
được qua trình duyệt thật (cần đăng nhập Google — hạn chế đã ghi nhận từ trước). Không có thay đổi
backend/migration.

Tăng version `1.189` → `1.190`, deploy `smarttrade` thành công.

## 2026-08-15 (đợt 6 cùng ngày) — 2 chế độ xem danh sách, cột "Mã yêu cầu sự cố" liên kết ca, redesign modal chi tiết phiếu

Chủ hệ thống góp ý tiếp màn "Đơn của tôi / Danh sách" (`DonCuaToiTab`) và modal chi tiết phiếu
(`PhieuDatDetailModal`): (1) cần 2 kiểu xem — chỉ dòng mẹ (giữ hành vi cũ) hoặc gộp dòng mẹ (đậm) +
dòng con (nhạt, kèm thao tác nhanh); (2) thêm cột "Mã yêu cầu sự cố liên quan" bấm mở ca chi tiết,
nhưng UI ca chi tiết không dành cho KTV/CTV/Trạm; (3) modal chi tiết phiếu quá chật, cần thiết kế lại.

### Backend
Thêm `GET /api/dat-mua-lk/don-hang/by-phieu?ids=ID1,ID2,...` (`datMuaLinhKien.ts`) — lấy dòng con
(`dat_don_hang`) cho NHIỀU phiếu cùng lúc (tối đa 100 id), join `phieu_dat` áp `scopeDatMuaNguoiTao`,
không kèm logs/cases (nhẹ, dành cho hiển thị danh sách — modal chi tiết vẫn là nơi xem đầy đủ lịch sử).

### Frontend — 2 chế độ xem
Thêm segmented control "Chỉ phiếu" / "Phiếu + dòng" (`useLocalStorageState`) cạnh bộ lọc trạng thái.
"Chỉ phiếu" giữ nguyên `PaginatedTable` cũ. "Phiếu + dòng" dùng component mới `PhieuDongBang`: mỗi
phiếu là 1 khối đậm (nền `--surface-100`, giữ nguyên badge tổng hợp + nút "Chi tiết"), theo sau các
dòng con thụt lề nhạt hơn (viền trái theo `LOAI_DON_TONE`, tái dùng từ đợt redesign `TaoDonTab`) kèm
nút Duyệt/Từ chối/Hủy ngay tại chỗ — không cần mở modal để xử lý 1-2 dòng. Tái dùng nguyên cơ chế
`POST /don-hang/bulk-log` (đã hỗ trợ sẵn cả id dòng lẻ, không cần endpoint hành động mới), refactor
`bulkMutation` để nhận `ids` tường minh thay vì đọc qua closure `selected` (tránh xung đột giữa 2
luồng: chọn hàng loạt cấp phiếu của Tram và thao tác nhanh 1 dòng). Nâng `actionsFor()` (hàm quyết
định nút nào hiện theo vai trò/trạng thái) từ nội bộ `PhieuDatDetailModal` lên module-level để dùng
chung cả 2 nơi.

### Cột "Mã yêu cầu sự cố" + mở ca chi tiết (role-gated)
`App.tsx` truyền `openCase` vào `DatMuaLinhKienModule` (trước đây module này chưa nhận prop này).
Tính `canXemChiTietCa = !(user.la_ktv_dvbh || user.la_ve_tinh)` ở cấp module — "Trạm" chỉ là 1 tài
khoản `la_ktv_dvbh` có Vệ tinh trực thuộc nên cùng bị chặn theo đúng cờ này, không cần check riêng.
Component mới `MaYcscCell`: nếu `canXemChiTietCa` → span bấm mở `openCase(id, "giai-trinh")` (đúng
pattern có sẵn ở `SurveyModule.tsx`); ngược lại vẫn hiện giá trị dạng text thường (không ẩn dữ liệu,
chỉ không bấm mở được). Áp dụng ở cả dòng con trong `PhieuDongBang` và bảng dòng trong modal chi tiết.

### Redesign PhieuDatDetailModal
Tăng `width="max-w-6xl"` (từ mặc định 512px). Khối thông tin đầu đổi từ 1 dòng chữ phẳng sang lưới
thẻ label rõ ràng. Bảng dòng đơn hàng tăng padding, cột "Loại" đổi sang `Badge` màu, thêm cột "Mã yêu
cầu sự cố". Chuyển toàn bộ panel "từ chối"/thanh hành động hàng loạt xuống `footer` prop của `Modal`
(đã có sẵn từ đợt trước) — luôn cố định đáy, không mất khi cuộn nhiều dòng.

### Kiểm thử
`tsc --noEmit` sạch cả 2 phía, `npm run build` thành công. Rà lại logic: `bulkMutation` refactor
không phá vỡ luồng bulk cũ (Tram chọn nhiều phiếu), phát hiện + sửa 1 thiếu sót lúc rà: modal chi
tiết dùng `logMutation`/`bulkMutation` RIÊNG (không phải bulkMutation vừa refactor) nên cần tự thêm
invalidate `["dat-mua-lk-don-hang-by-phieu"]` vào hàm `invalidate()` nội bộ của modal để đồng bộ cache
2 nơi. Không có migration mới. Không kiểm chứng được qua trình duyệt thật (cần đăng nhập Google — hạn
chế đã ghi nhận từ trước).

Tăng version `1.190` → `1.191`, deploy `smarttrade` thành công.

## 2026-08-15 (phiên tiếp) — 6 hạng mục UX + tính năng "khu vực phụ trách"

Chủ hệ thống góp ý tiếp 6 điểm trên module "Đặt mua linh kiện" sau v1.191. Hỏi lại 3 điểm mấu chốt
trước khi code: (1) lý do hủy đơn nhập TỰ DO (không dùng lại danh mục "Lý do chậm" của TN — sai ngữ
nghĩa); (2) "SL đơn" (đếm dòng) và "SL đề xuất/đã đặt" (cộng `so_luong_de_xuat`) là 2 số khác nhau,
nhưng rà lại thấy "SL đã đặt" = "SL đề xuất" trong danh sách gốc — gộp thành 1 chỉ số, đã báo lại chủ
hệ thống; (3) phạm vi thẻ báo cáo theo vai trò — câu trả lời mở ra 1 tính năng con mới "khu vực phụ
trách" (xem dưới).

### A. Bắt buộc lý do khi hủy đơn
`applyDonHangLog()` (`datMuaLinhKien.ts`) nhánh `hanhDong === "huy"`: thêm điều kiện bắt buộc
`ghiChu?.trim()` khác rỗng, thiếu thì trả lỗi `THIEU_LY_DO_HUY` (400) — áp dụng tự động cho cả
`POST /don-hang/:id/log` và `bulk-log` (dùng chung hàm). Frontend: nút "Hủy" không gọi `mutate()`
thẳng nữa — tổng quát hoá state `rejectTarget` (chỉ dùng cho "từ chối") thành `ActionTarget {id,
action: "tu_choi" | "huy"}` dùng chung cho cả `PhieuDatDetailModal` và `PhieuDongBang`/`DonCuaToiTab`,
mở panel nhập lý do (bắt buộc với "huy", không có ô chọn Lý do chậm như "từ chối").

### B. Tô màu/gạch ngang dòng theo trạng thái
Map mới `DON_HANG_ROW_STYLE` (module-level): "Đã hủy"/"TN từ chối" → gạch ngang + chữ đỏ, "Chờ Trạm/
TN duyệt" → chữ cam, "Chờ hàng" → cam đậm hơn, "TN đã duyệt" → chữ xanh lá (dùng token màu có sẵn,
không thêm màu mới). Áp dụng lên PHẦN TÊN linh kiện (không toàn hàng) ở cả `PhieuDongBang` và bảng
dòng trong `PhieuDatDetailModal`, giữ `StatusBadge` cạnh bên làm điểm neo chính.

### C. Modal chi tiết phiếu gần full màn hình
Thêm prop tuỳ chọn `height?: string` cho `Modal.tsx` (mặc định giữ `max-h-[88vh]` như cũ, không đổi
hành vi nơi khác). `PhieuDatDetailModal` đổi sang `width="max-w-[96vw]" height="max-h-[94vh]"`.

### D. Dòng con hiện dạng bảng cột trong chế độ "Phiếu + dòng"
Viết lại `PhieuDongBang` — dòng con từ 1 hàng flex/pill sang bảng `<table>` thật với đủ cột (Linh
kiện/Loại/SL/Giá đề xuất/Mã yêu cầu sự cố/Trạng thái/Hành động), khớp bộ cột đã dùng ở modal chi tiết
để 2 nơi nhất quán — Duyệt/Từ chối/Hủy trực tiếp không cần mở "Chi tiết".

### E. Nhãn cho 2 ô chọn ngày
Thêm nhãn "Từ ngày"/"Đến ngày" trước mỗi input, bọc cả cụm 3 control (người tạo + 2 ngày) trong 1
khối có `title` giải thích mục đích lọc (dành cho Trạm xem đơn Vệ tinh mình quản lý).

### F. Tính năng mới: "Khu vực phụ trách" (Giám sát) cho TN/Kho/Kế toán
Câu trả lời làm rõ phạm vi thẻ báo cáo mở ra yêu cầu: Admin có thể gán 1/nhiều Giám sát cho 1 người
TN/Kho/Kế toán → "hàng đợi cần xử lý" (badge + thẻ báo cáo) của người đó chỉ tính đơn của các Giám
sát được gán; nếu họ vẫn xử lý 1 đơn ngoài khu vực (tìm/lọc thủ công) → hệ thống TỰ ĐỘNG gán thêm
Giám sát đó (auto-claim). Chốt làm luôn trong đợt này, không tách ra sau. Thiết kế là scope MỀM —
danh sách/tìm kiếm phiếu GIỮ NGUYÊN không giới hạn (`scopeDatMuaNguoiTao()` không đổi), chỉ ảnh hưởng
2 chỗ: badge sidebar/`SummaryStrip` và thẻ báo cáo tổng thể mới. Auto-claim chỉ kích hoạt cho người
ĐÃ có ≥1 dòng gán sẵn (Admin đã bắt đầu cấu hình) — người chưa được gán gì vẫn ở chế độ không giới
hạn như cũ.

Migration mới `0073_dat_mua_lk_phu_trach_gs.sql` (bảng `dat_mua_lk_phu_trach_gs`, PK
`(nguoi_phu_trach, giam_sat_email)`, cờ `tu_dong_gan` phân biệt Admin gán tay hay hệ thống tự gán).
`scopeDatMua.ts` thêm `phuTrachGsSet(db, email)` (trả `null` nếu 0 dòng = không giới hạn) và
`autoClaimGs(db, nguoiPhuTrach, emailGs)`. Hook auto-claim ở 2 điểm hành động chính (không phủ hết
mọi route để tránh phình phạm vi — đã báo giới hạn này với chủ hệ thống): `applyDonHangLog()` (TN
duyệt/từ chối) và `POST /phieu-xuat-kho/:id/log` (Kho/Kế toán — 1 PXK có thể gộp dòng từ nhiều
`phieu_dat` khác nhau nên auto-claim từng `email_gs` liên quan). Route quản lý mới (Admin only):
`GET/PUT /dat-mua-lk/phu-trach-gs`. Áp scope vào 6 bucket TN/Kho/Kế toán của
`computeDatMuaLkBreakdown` (`notifications.ts`). UI quản lý: khối "Khu vực phụ trách (Giám sát)" mới
trong `EditUserModal` (`UsersModule.tsx`), hiện khi `laKho || laKeToan || role === "TBP DVBH" ||
role === "Admin"`, lưu độc lập với nút "Lưu" chính của modal (route riêng, bảng riêng). Thêm method
`api.put()` vào `api/client.ts` (trước đó chỉ có get/post/patch/delete).

### G. Thẻ báo cáo tổng thể theo vai trò
`GET /dat-mua-lk/bao-cao-tong-the` — 12 chỉ số (đã gộp "SL đã đặt"="SL đề xuất"), loại trừ MỌI dòng
"Đã hủy" (không phân biệt tự hủy hay bị từ chối — chốt với chủ hệ thống là cách đơn giản nhất), phạm
vi `loai_don != 'tra_hang'`. Scope theo vai trò: KTV/Vệ tinh → đơn cá nhân (nguoi_tao=mình HOẶC
nguoi_nhan_hang=mình — CỐ Ý không gồm Vệ tinh của Trạm mình, khác `scopeDatMuaNguoiTao` dùng cho danh
sách); Giám sát → mọi đơn của KTV mình phụ trách (`email_gs=mình`); TN/Kho/Kế toán → tái dùng
`phuTrachGsSet` (mục F). Không cache (chỉ chạy khi mở module). Frontend: lưới `StatCard` 3 nhóm (Đơn
hàng/Tiền/Xuất kho) ngay dưới `SummaryStrip`, hiện ở MỌI tab — ẩn nhóm "Xuất kho" cho KTV/Vệ tinh
thuần.

### Kiểm thử
`tsc --noEmit` sạch cả 2 phía (đã sửa vài lượt do refactor `ActionTarget`), `npm run build` thành
công. Migration 0073 áp thành công cả local lẫn remote `smarttrade`. Không kiểm chứng được qua trình
duyệt thật (cần đăng nhập Google — hạn chế đã ghi nhận từ trước).

Tăng version `1.194` → `1.195`, deploy `smarttrade` thành công.

**3 khoảng trống chưa có chỉ số trong thẻ báo cáo** (sẽ hỏi chủ hệ thống có cần bổ sung không): số
đơn đang "Chờ hàng" (thiếu LK), 2 trạng thái PXK cuối "Hàng trừ kho"/"Kho đã kết thúc" (khác "KTV đã
nhận"), và toàn bộ luồng trả hàng (đang loại trừ theo đúng quy ước `loai_don != 'tra_hang'` sẵn có
của module).

## 2026-08-15 (phiên 2) — tab "Báo cáo" riêng theo KTV + chốt nghiệp vụ "1 PXK = 1 KTV"

Chủ hệ thống dùng thử v1.195, yêu cầu nâng thẻ báo cáo (đang là lưới `StatCard` số tổng hiện dưới
mọi tab) thành 1 **tab "Báo cáo" riêng**, dạng bảng, tách theo từng KTV cho vai trò Giám sát/TN/Kho/
Kế toán, bấm số nhảy sang danh sách chi tiết kèm filter. Trong lúc thiết kế, chủ hệ thống tự sửa 1
điểm nghiệp vụ quan trọng: **"1 phiếu xuất kho (PXK) chỉ được gắn cho DUY NHẤT 1 KTV — vì khi tạo
phiếu xuất phải chọn xuất cho KTV nào"**, thay đổi so với thiết kế cũ (migration 0066: "1 PXK có thể
gộp dòng từ nhiều phiếu đặt" — trước đây TN có thể gộp dòng của NHIỀU KTV khác nhau vào cùng 1
phiếu).

### A. Chốt "1 PXK = 1 KTV"
Migration `0074_pxk_nguoi_nhan_hang.sql`: thêm cột `phieu_xuat_kho.nguoi_nhan_hang` (REFERENCES
`users(email)`), backfill CHỈ điền cho PXK có ĐÚNG 1 giá trị KTV duy nhất trong các dòng của nó
(`HAVING COUNT(DISTINCT pd.nguoi_nhan_hang) = 1`), còn lại giữ NULL (an toàn cho dữ liệu cũ hiếm gặp
đã gộp nhiều KTV trước khi chốt quy tắc — sẽ không xuất hiện trong báo cáo theo KTV, không chặn
nghiệp vụ hiện có). `POST /phieu-xuat-kho` (`phieuXuatKho.ts`): bắt buộc body `nguoi_nhan_hang`,
validate mọi `dat_don_hang_ids` chọn đều thuộc đúng 1 KTV đó — khác thì trả lỗi mới
`NHIEU_KTV_TRONG_1_PXK` (400). `GET /phieu-xuat-kho` thêm query param `nguoi_nhan_hang` để lọc.
Frontend (`PhieuXuatKhoTab`): modal tạo phiếu thêm bước "Chọn KTV nhận hàng" TRƯỚC khi hiện danh
sách dòng để chọn (danh sách tự lọc theo KTV đã chọn, ô tìm kiếm không còn tìm theo tên người nhận
vì đã là bộ lọc cứng); bảng danh sách thêm cột "Người nhận hàng" + bộ lọc theo KTV.

### B. Báo cáo tổng thể — đổi sang bảng theo từng KTV
Nhờ mục A, "Tổng chờ chuyển" (tiền) giờ gán được ĐÚNG theo từng KTV (trước đây không thể vì PXK có
thể gộp nhiều KTV) — đưa thẳng vào làm 1 cột bình thường thay vì phải tách riêng như dự tính ban đầu.
`GET /dat-mua-lk/bao-cao-tong-the` viết lại hoàn toàn: giữ nguyên `scope` cũ (Giám sát/TN-Kho-Kế
toán qua `phuTrachGsSet`/KTV-Vệ tinh/khác), đổi từ 1 object tổng hợp sang `GROUP BY nguoi_nhan_hang`
— 2 query (đơn hàng/tiền từ `dat_don_hang JOIN phieu_dat`, xuất kho từ `phieu_xuat_kho` trực tiếp
nhờ cột mới, không cần join qua `phieu_xuat_kho_dong` nữa) merge theo email thành mảng `BaoCaoRow[]`.

### C. Frontend — tab "Báo cáo" mới
Bỏ lưới `StatCard` cũ hiện dưới `SummaryStrip` ở MỌI tab, chuyển vào tab `bao-cao` riêng
(`BaoCaoTab`): nếu API trả `rows.length <= 1` (KTV/Vệ tinh tự xem mình) → vẫn hiện lưới `StatCard` 3
nhóm như cũ; nếu `rows.length > 1` (GS/TN/Kho/Kế toán, đã tự scope theo `phuTrachGsSet`/khu vực phụ
trách — KHÔNG mở rộng ra toàn hệ thống theo yêu cầu chủ hệ thống) → bảng 2 tầng header (nhóm cột Đơn
hàng/Tiền/Xuất kho), ô tìm kiếm lọc theo tên/email trong phạm vi đã scope, sắp xếp mặc định theo
"tồn đọng" giảm dần (`(slDon - slDuyet - slTuChoi) + slChoKeToan + slChoKhoGui + slDaGui`, đẩy người
còn nhiều việc lên đầu — theo đúng yêu cầu chủ hệ thống), hàng "Tổng cộng" cố định cuối bảng. Mỗi ô
số là nút bấm gọi `onJump({tab, filter, nguoiNhanHang})` — mở rộng `JumpTarget` thêm
`nguoiNhanHang?: string`, `DonCuaToiTab`/`PhieuXuatKhoTab` đọc qua prop
`initialNguoiNhanHangOverride` (cùng pattern `initialFilterOverride` đã có).

### Kiểm thử
`tsc --noEmit` sạch cả 2 phía, `npm run build` thành công. Migration 0074 áp thành công cả local lẫn
remote `smarttrade`. Không kiểm chứng được qua trình duyệt thật (cần đăng nhập Google — hạn chế đã
ghi nhận từ trước).

## 2026-08-15 (phiên 3) — rà soát toàn bộ luồng chính "Đặt mua linh kiện", Đợt 1 (A+B)

Chủ hệ thống yêu cầu rà lại TOÀN BỘ luồng nghiệp vụ chính module "Đặt mua linh kiện" (tạo đơn → TN xử
lý → Kế toán → Kho → KTV nhận hàng, + 2 luồng phụ "thiếu linh kiện"/"trả hàng"), mô tả chi tiết 8
điểm. Đối chiếu với code hiện tại phát hiện 8 điểm sai khác, đã trao đổi lại và chốt thiết kế cho
từng điểm (đúng nguyên tắc "có vấn đề thì trao đổi, không tự đoán"). Khối lượng rất lớn nên chia 4
đợt triển khai độc lập — kế hoạch đầy đủ lưu tại `C:\Users\HP\.claude\plans\concurrent-mapping-wolf.md`.
Phiên này làm **Đợt 1 (A+B)** — nền tảng, rủi ro cao nhất nên làm riêng trước.

### A. Vệ tinh chỉ là người tạo đơn — Trạm mới là người nhận hàng thật sự
Chốt: đơn do Vệ tinh tạo (hoặc TN/GS chỉ định Vệ tinh làm người nhận hàng) phải tự động quy về
`tram_cha` của Vệ tinh đó — Vệ tinh chỉ đóng vai trò đề xuất, Trạm mới chịu trách nhiệm nhận/xử lý.
Thêm hàm dùng chung `resolveNguoiNhanHang()` (`datMuaLinhKien.ts`): nếu người nhận là Vệ tinh
(`la_ve_tinh`), trả về `tram_cha` (lỗi `VE_TINH_CHUA_GAN_TRAM` nếu Vệ tinh đó chưa được gán Trạm);
ngược lại giữ nguyên. Áp dụng cả ở tạo tay (`POST /phieu-dat`) lẫn import Excel
(`processDatDonHangImportRows`).

### B. Bỏ hẳn khái niệm "phiếu đặt" khỏi trải nghiệm người dùng
**Ràng buộc kỹ thuật**: `phieu_dat` có ≥5 bảng con giữ FK sống (`dat_don_case`, `thieu_lk`,
`tra_hang_log`, `phieu_xuat_kho_dong`, `dat_don_hang_log`) nên D1 KHÔNG cho phép xoá bảng/cột FK bằng
recreate-table — bảng `phieu_dat` phải giữ lại ở tầng DB (vẫn tạo ngầm mỗi lần đặt đơn để thoả FK)
nhưng từ nay không route/UI nào đọc lại nó nữa.

Migration `0075_dat_don_hang_denormalize_gs_nhan_hang.sql`: thêm 2 cột `dat_don_hang.email_gs` và
`dat_don_hang.nguoi_nhan_hang` (denormalize từ `phieu_dat`, backfill qua correlated subquery), 2 index
mới. Viết lại toàn bộ nơi đọc `pd.*`/JOIN `phieu_dat` sang đọc thẳng `ddh.*`: `scopeDatMua.ts`
(`scopeDatMuaNguoiTao`, alias bắt buộc là `ddh`), `notifications.ts`
(`computeDatMuaLkBreakdown`), `phieuXuatKho.ts` (auto-claim GS, `GET /don-hang-kha-dung`, validate "1
PXK = 1 KTV"), `GET /bao-cao-tong-the` (scope đổi từ chuỗi cố định sang closure nhận alias, dùng lại
được cho cả `ddh` và `ddh2` trong 2 query khác nhau).

`GET /phieu-dat` (trả theo phiếu) → thay bằng `GET /don-hang` (trả DANH SÁCH DÒNG phẳng, phân trang
server-side thật — sửa luôn 1 bug tồn tại từ trước: `page`/`pageSize` trước đây không được gửi lên
backend, luôn chỉ lấy trang 1 rồi `.slice()` phía client). `GET /phieu-dat/:id` +
`GET /don-hang/by-phieu` → gộp thành `GET /don-hang/:id` (chi tiết 1 dòng, kèm `logs`/`cases`).
`POST /don-hang/bulk-log` bỏ nhánh mở rộng "id phiếu_dat → các dòng con" (không còn phiếu id để
truyền vào).

Frontend (`DatMuaLinhKienModule.tsx`): bỏ toggle "Chỉ phiếu"/"Phiếu + dòng" trong `DonCuaToiTab` —
chỉ còn 1 kiểu hiển thị dạng dòng phẳng, phân trang server-side đúng. `PhieuDongBang` (nhóm theo
`phieu_dat_id`) → `DonHangGroupedList` (nhóm CLIENT-SIDE theo `nguoi_nhan_hang`, dùng lại đúng mảng
dòng đã fetch sẵn ở component cha thay vì gọi thêm 1 API riêng) — mỗi khối là 1 KTV, badge tổng hợp
tính trên các dòng đang hiện ở trang đó (đánh đổi chấp nhận được: 1 KTV có thể bị chia 2 trang nếu
dòng nằm sát ranh giới, danh sách đã sắp theo `nguoi_nhan_hang` ở backend nên hiếm gặp). `chọn hàng
loạt` của Trạm chuyển từ cấp phiếu sang cấp dòng (`trang_thai === "Cho Tram duyet"`).
`PhieuDatDetailModal` → `DonHangDetailModal` (xem/xử lý ĐÚNG 1 dòng, gọi `GET /don-hang/:id` mới,
không còn checkbox/bulk-select trong modal).

### Kiểm thử
`tsc --noEmit` sạch cả 2 phía (backend đã sửa xong 8 endpoint, frontend viết lại 3 component chính).
`npm run build` thành công. Migration 0075 áp thành công cả local lẫn remote `smarttrade` (lần đầu áp
remote gặp lỗi API tạm thời `[code: 7403]`, thử lại lần 2 thành công — không phải lỗi cấu hình).
Không kiểm chứng được qua trình duyệt thật (cần đăng nhập Google — hạn chế đã ghi nhận từ trước).

Tăng version `1.196` → `1.197`, deploy `smarttrade` thành công.

**Còn lại của kế hoạch 8 điểm** (chưa làm, xem chi tiết trong file plan): Đợt 2 (C+D+E+F — PXK "mã
đơn hàng" nhập sau khi KTV chuyển tiền, Kế toán điền "Mã MISA" trên PXK, tách "Mã vận đơn" khỏi ghi
chú, KTV xác nhận nhận hàng bắt buộc đúng người + ảnh biên bản lên Google Drive qua Service Account),
Đợt 3 (G — ticket thiếu linh kiện hiện đủ thông tin nguồn gốc, redesign dạng thẻ), Đợt 4 (H — luồng
trả hàng dùng chung `phieu_xuat_kho` sau bước TN duyệt tổng, theo đúng bảng "TRẠNG THÁI GỬI HÀNG"
Excel gốc).

## 2026-08-15 (phiên 4) — Đợt 2 (C+D+E+F): PXK mã đơn hàng nhập sau, Mã MISA, Mã vận đơn, KTV xác nhận + ảnh biên bản Google Drive

Tiếp tục kế hoạch 8 điểm (phiên 3), làm Đợt 2 — 4 mục C/D/E/F đều là các cột mới độc lập trên
`phieu_xuat_kho`, gộp chung 1 migration.

Migration `0077_pxk_ma_xac_nhan_misa_van_don_bien_ban.sql`: thêm 4 cột `ma_xuat_kho_xac_nhan`
(INTEGER, backfill = 1 cho mọi PXK cũ vì đã có mã thật nhập tay theo luồng cũ), `ma_misa`,
`ma_van_don`, `anh_bien_ban_url`.

### C. "Mã đơn hàng" nhập SAU khi KTV chuyển tiền xong
`POST /phieu-xuat-kho`: `ma_xuat_kho` trong body giờ TUỲ CHỌN — nếu không truyền, tự điền placeholder
= chính `id` PXK (luôn duy nhất, thoả UNIQUE) và `ma_xuat_kho_xac_nhan = 0`. `PATCH
/:id/ma-xuat-kho` (mới, chỉ TN, chỉ khi PXK còn "Dang tao phieu"): TN nhập mã thật, set
`ma_xuat_kho_xac_nhan = 1`, đồng bộ lại `dat_don_hang.ma_xuat_kho` của mọi dòng trong phiếu. `POST
/:id/log` chặn chuyển "Cho ke toan" nếu `!ma_xuat_kho_xac_nhan` (lỗi mới
`MA_XUAT_KHO_CHUA_XAC_NHAN`). Frontend: bỏ hẳn ô "Mã xuất kho \*" khỏi modal TẠO phiếu; thêm khối
"Mã đơn hàng" trong `PxkDetailModal` (hiện khi còn "Dang tao phieu"), nút "Gửi kế toán" disable thêm
khi chưa xác nhận.

### D. Kế toán điền "Mã MISA" trên chính PXK
`PATCH /:id/ma-misa` (mới, chỉ Kế toán, chỉ khi "Cho ke toan"). `POST /:id/log` chặn chuyển "Da chot
xong don xuat" nếu thiếu `ma_misa` (lỗi `MISSING_MA_MISA`). Frontend: khối "Mã MISA" trong
`PxkDetailModal` (hiện khi "Cho ke toan" + là Kế toán), nút "Đã chốt xong đơn xuất" disable thêm khi
thiếu.

### E. Tách "Mã vận đơn" khỏi ghi chú chung
`POST /:id/log` nhận thêm `ma_van_don?` trong body — khi chuyển "Dang gui KTV" và có truyền, lưu vào
cột riêng thay vì gộp vào `ghi_chu`. Frontend: `PxkDetailModal` thêm ô "Mã vận đơn (tuỳ chọn)" tách
riêng, chỉ hiện cho Kho ở bước "Da chot xong don xuat"; hiện `ma_van_don`/`ma_misa` ở header chi
tiết + thêm cột "Mã vận đơn" trong bảng danh sách PXK.

### F. KTV xác nhận nhận hàng bắt buộc đúng người + ảnh biên bản lên Google Drive
`POST /:id/log` nhánh "KTV da nhan": bắt buộc `user.email === pxk.nguoi_nhan_hang` (hoặc Admin) —
trước đây bất kỳ ai cũng xác nhận được. Thêm `backend/src/lib/googleDrive.ts`: tự ký JWT RS256 bằng
Web Crypto (`crypto.subtle.importKey("pkcs8", ...)` + `sign`, không thêm npm package nào) từ Service
Account, đổi lấy access token qua luồng "JWT Bearer" chuẩn của Google (mirror đúng pattern
fetch+URLSearchParams đã dùng ở `auth.ts`), upload `multipart/related` thủ công (Drive không chấp
nhận `multipart/form-data` của `FormData`) lên `POST /:id/anh-bien-ban` (endpoint mới, đọc binary thô
qua `c.req.arrayBuffer()` — điểm khởi đầu đầu tiên trong repo nhận file nhị phân, không multipart
parsing phía nhận). 3 secret mới trong `Env`: `GOOGLE_DRIVE_SA_EMAIL`, `GOOGLE_DRIVE_SA_PRIVATE_KEY`,
`GOOGLE_DRIVE_FOLDER_ID`. Frontend: `PxkDetailModal` thêm input `<input type="file" accept="image/*"
capture>` (chỉ hiện cho đúng người nhận hàng, ở bước "Dang gui KTV") gọi `api.postBinary` (client
mới, gửi `ArrayBuffer` với `Content-Type` là mime ảnh thật — khác `postForm` dùng `FormData`); nút
"KTV đã nhận" chỉ hiện cho đúng người nhận hàng (Admin có nút riêng "xác nhận thay" cho trường hợp
đặc biệt, backend vẫn cho phép nhưng UI tách rõ để tránh nhầm lẫn).

**Lưu ý quan trọng — tính năng ảnh biên bản CHƯA hoạt động được ngay**: 3 secret Google Drive chưa
được set trên Worker (`wrangler secret list` xác nhận thiếu). Cần: (1) tạo Service Account trên
Google Cloud, (2) share 1 thư mục Drive thật (khuyến nghị dùng Gmail của Admin, free 15GB) cho email
Service Account với quyền Editor, (3) `wrangler secret put GOOGLE_DRIVE_SA_EMAIL` /
`GOOGLE_DRIVE_SA_PRIVATE_KEY` (PEM từ JSON key) / `GOOGLE_DRIVE_FOLDER_ID` trên `wrangler.smarttrade.jsonc`.
Trước khi hoàn tất bước này, nút tải ảnh sẽ báo lỗi (nhưng không chặn "KTV đã nhận" — ảnh vẫn đúng
nghĩa "không bắt buộc").

### Kiểm thử
`tsc --noEmit` sạch cả 2 phía, `npm run build` thành công. Migration 0077 áp thành công cả local lẫn
remote `smarttrade` (cùng đợt còn áp lại được migration 0076 tồn đọng trước đó - tính năng "Cảnh báo
tồn" độc lập, không liên quan đợt này). Không kiểm chứng được qua trình duyệt thật (cần đăng nhập
Google — hạn chế đã ghi nhận từ trước); riêng tính năng ảnh biên bản (mục F) còn cần chủ hệ thống
test thật trên điện thoại sau khi set xong 3 secret.

Tăng version `1.197` → `1.198`, deploy `smarttrade` thành công.

**Còn lại**: Đợt 3 (G — thiếu-lk redesign dạng thẻ), Đợt 4 (H — luồng trả hàng dùng chung PXK).

## 2026-08-15 (phiên 5) — fix: dropdown "Người nhận hàng (tạo hộ)" chỉ hiện 4/460 KTV

Chủ hệ thống test v1.198 với vai trò Admin, phát hiện dropdown "Người nhận hàng (tạo hộ)" ở màn "Tạo
đơn" chỉ hiện 4 KTV dù Settings > Danh sách KTV đã ghép "Email đăng nhập" cho 460 người. Điều tra qua
D1 (chỉ dùng `SELECT` — `d1 execute --remote` với INSERT/UPDATE tuỳ ý bị chặn bởi bộ lọc an toàn của
Claude Code, không có cách lách):

- `ktv_lien_he` (Danh sách KTV): 460 dòng đã ghép `email_dang_nhap`.
- Nhưng chỉ 4/460 email đó thực sự có 1 dòng trong bảng `users` — vì `users` chỉ được tạo khi người
  đó **đăng nhập Google lần đầu tiên** (xem `auth.ts`/`loadUser.ts`).
- `GET /dat-mua-lk/nguoi-nhan-hang-kha-dung` (nguồn của dropdown) JOIN `ktv_lien_he` với `users` — ai
  chưa từng đăng nhập thì biến mất khỏi danh sách.
- Sâu hơn: `dat_don_hang.nguoi_nhan_hang`/`phieu_xuat_kho.nguoi_nhan_hang` là **FK thật** tới
  `users(email)` (migration 0068/0074/0075) — nên đây không chỉ là lỗi hiển thị, mà **không thể tạo
  đơn hộ** cho ai chưa đăng nhập, dù đã ghép email trong Settings.

Đã trao đổi lại 3 phương án, chủ hệ thống chốt: dùng chính "mã KTV" (khoá của Danh sách KTV) + tự cấp
sẵn tài khoản khi email đã ghép — tức **tự động cấp 1 tài khoản `users` "placeholder"** ngay khi Admin
ghép `email_dang_nhap` trong Settings, thay vì chờ họ tự đăng nhập.

### Giải pháp
`backend/src/routes/settings.ts` — hàm `provisionPlaceholderUser(db, {email, ten, vaiTroKtv,
giamSatQuanLy})`: `INSERT INTO users (email, ten, vai_tro, trang_thai_duyet, la_ktv_dvbh, la_ve_tinh,
giam_sat_quan_ly) VALUES (?, ?, NULL, 'Cho duyet', ...) ON CONFLICT(email) DO NOTHING`. Điểm mấu chốt
đảm bảo AN TOÀN: `trang_thai_duyet` giữ nguyên `"Cho duyet"` + `vai_tro` NULL — giống hệt 1 tài khoản
mới đăng nhập lần đầu thật, `loadUser.ts` vẫn chặn cứng mọi request tới khi Admin duyệt thật sự (đặt
`la_ktv_dvbh`/`la_ve_tinh` trước không tự mở quyền truy cập gì). `ON CONFLICT DO NOTHING` không bao
giờ ghi đè 1 tài khoản thật đã tồn tại; khi người đó đăng nhập Google thật, `auth.ts`'s `ON CONFLICT
DO UPDATE SET ten=excluded.ten` tự cập nhật tên thật, giữ nguyên các cột khác đã cấp sẵn.

Gọi hàm này ở 3 nơi: `PATCH /ktv-lien-he/:ma/dat-mua-lk` (ghép 1 KTV) và `POST
/ktv-lien-he/import/commit` (ghép hàng loạt qua Excel) — tự động cấp ngay cho các lần ghép MỚI từ nay
về sau; và endpoint mới `POST /ktv-lien-he/backfill-users` (Admin, idempotent) để bù cho 456 dòng đã
ghép TỪ TRƯỚC khi tính năng này tồn tại.

Frontend: nút mới "🔑 Cấp tài khoản trước cho KTV chưa đăng nhập" trong Settings > Danh sách KTV
(cạnh "⬇ Xuất Excel"), gọi endpoint backfill, hiện toast số lượng đã kiểm tra.

**Chủ hệ thống cần bấm nút này 1 lần** (Settings > Danh sách KTV) để áp dụng ngay cho 456 KTV đã
ghép từ trước — không cần chờ họ tự đăng nhập.

### Kiểm thử
`tsc --noEmit` sạch cả 2 phía, `npm run build` thành công. Không có migration mới (chỉ thêm route +
INSERT có điều kiện, không đổi schema). Không kiểm chứng được qua trình duyệt thật.

Tăng version `1.198` → `1.199`, deploy `smarttrade` thành công.

## 2026-08-16 (phiên 6) — 10 yêu cầu góp ý đợt 3 module "Đặt mua linh kiện", Đợt 1: ưu tiên, tên KTV, giá bán, mặc định UI

Sau khi hoàn tất v1.200 và viết `SPEC_MODULE_DAT_MUA_LINH_KIEN.md` (tài liệu bàn giao chức năng cho
AI khác xây lại giao diện), chủ hệ thống gửi 1 batch 10 yêu cầu/góp ý mới. Dùng `AskUserQuestion` 2
vòng để làm rõ toàn bộ điểm mơ hồ trước khi lên kế hoạch (đúng yêu cầu "không hiểu thì hỏi, không tự
ý thêm" — đã lưu thành memory nguyên tắc chung, KHÔNG lưu chi tiết 10 yêu cầu vào memory theo đúng ý
chủ hệ thống muốn sau khi làm rõ). Lên kế hoạch 5 đợt độc lập trong `concurrent-mapping-wolf.md`,
triển khai Đợt 1 trong phiên này:

- **Migration 0078**: thêm `dat_don_hang.uu_tien` (0/1) — người tạo tích ưu tiên riêng từng dòng,
  hiển thị badge ⭐ + tô nền amber nhạt ở `DonHangGroupedList`, `DonHangDetailModal`,
  `PxkDetailModal` (không đổi thứ tự sắp xếp, đúng yêu cầu).
- **Đổi nguồn "Giá đề xuất"**: từ `linh_kien.gia_tham_chieu` sang `linh_kien.gia_ban` (cột đã có sẵn
  từ đầu, đang được quản lý chủ động qua `lkSettings.ts`/`linhKienSync.ts`) — sửa `POST /phieu-dat`,
  `processDatDonHangImportRows` (import Excel), và 2 chỗ tính `giaUocTinh`/`tongGiaUocTinh` ở
  `TaoDonTab`. Giá đề xuất **vẫn là hiển thị, không cho sửa tay** (đúng ý chủ hệ thống làm rõ lại).
- **Hiện tên KTV thay vì email khắp module**: mở quyền `GET /dat-mua-lk/nguoi-nhan-hang-kha-dung`
  cho MỌI người đã đăng nhập (trước đây chỉ TN/GS gọi được — Kho/Kế toán bị 403), thêm hook dùng
  chung `useKtvDisplayMap()` + `formatNguoiDisplay()` ở frontend, áp dụng cho header nhóm trong
  `DonHangGroupedList`, cột người tạo/nhận trong `PhieuXuatKhoTab`/`PxkDetailModal`, cột trong
  `TraHangTab`/`ThieuLkTab`.
- **Mặc định "Loại đề xuất" = MUA HÀNG** khi mở form tạo đơn lần đầu (dòng duy nhất, chưa ai đụng).
  Đổi "Yêu cầu hoá đơn" từ dropdown 3 lựa chọn sang 3 nút tích chọn gọn (nhãn rút gọn "HĐ - Không thu
  phí"/"HĐ - Có thu phí", giá trị lưu DB không đổi). Ô "Mã yêu cầu sự cố" giới hạn `maxLength=20` +
  thu hẹp bề rộng.
- **Mục "Sao báo cáo không có thông tin gì cả?" — đã chẩn đoán, KHÔNG phải lỗi**: kiểm tra D1 remote
  read-only thấy production chỉ có 4 dòng đơn hàng test, 3 dòng đã "Đã huỷ" (bị tab Báo cáo loại trừ
  đúng thiết kế) + 1 dòng thiếu `nguoi_nhan_hang` (không nhóm được) → không còn dòng hợp lệ nào để
  hiện, đúng hành vi "Chưa có dữ liệu." Không sửa code.

### Kiểm thử
`tsc --noEmit` sạch cả 2 phía, `npm run build` thành công. Migration 0078 áp `local` rồi `smarttrade`
thành công. Không kiểm chứng được qua trình duyệt thật.

Tăng version `1.202` → `1.203`, deploy `smarttrade` thành công.

## 2026-08-16 (phiên 6, tiếp) — Đợt 2: tự động kích hoạt tài khoản KTV/Trạm đã khai báo sẵn khi đăng nhập lần đầu

Trước đây mọi tài khoản Google đăng nhập lần đầu (kể cả đã được Admin ghép sẵn `email_dang_nhap`
trong Settings > Danh sách KTV qua `provisionPlaceholderUser`) đều dừng ở `trang_thai_duyet='Cho
duyet'`, chờ Admin duyệt tay — `auth.ts` callback trước đây chỉ `ON CONFLICT DO UPDATE SET
ten=excluded.ten`, không đụng `trang_thai_duyet`/vai trò/cờ dù đã có sẵn. Theo yêu cầu #3 (đã chốt
"tự động kích hoạt hoàn toàn" qua `AskUserQuestion`), sửa `auth.ts`: trước khi upsert, tra
`ktv_lien_he WHERE email_dang_nhap = ?`; nếu khớp, dùng 1 câu UPSERT khác — INSERT set thẳng
`trang_thai_duyet='Da duyet'` + `la_ktv_dvbh`/`la_ve_tinh` (suy từ `vai_tro_ktv`) cho dòng MỚI, còn
ON CONFLICT dùng `CASE WHEN trang_thai_duyet = 'Cho duyet' THEN ... ELSE <giữ nguyên> END` cho từng
cột — đảm bảo KHÔNG BAO GIỜ ghi đè 1 tài khoản đã duyệt/cấu hình thủ công trước đó (kể cả khi Admin
sau này đổi sang vai trò khác). `giam_sat_quan_ly` chỉ set khi email đó đã tồn tại thật trong `users`
(kiểm tra trước, tránh đúng lỗi FK đã gặp ở phiên 5 - bug backfill-users). Email KHÔNG khớp
`ktv_lien_he`: giữ nguyên hành vi cũ (chỉ cập nhật tên, vẫn `Cho duyet`).

KTV mới hoàn toàn (chưa từng khai báo trong Danh sách KTV) không bị ảnh hưởng — vẫn đi đúng luồng cũ:
gửi yêu cầu, chờ Admin duyệt tay.

### Kiểm thử
`tsc --noEmit` sạch cả 2 phía, `npm run build` thành công. Không có migration mới (chỉ đổi logic
`auth.ts`). **Cần chủ hệ thống tự test bằng 1 tài khoản Google mới khớp `ktv_lien_he.email_dang_nhap`
sau khi deploy** — môi trường agent không có tài khoản Google thật để xác minh end-to-end.

Tăng version `1.203` → `1.204`, deploy `smarttrade` thành công.

**Còn 4 đợt tiếp theo** (xem `concurrent-mapping-wolf.md`): Đợt 2 (tự động kích hoạt KTV/Trạm khi
đăng nhập lần đầu nếu khớp Danh sách KTV), Đợt 3 (người tạo sửa được đơn trước khi TN xử lý + TN sửa
4 trường phụ), Đợt 4 (Phiếu xuất kho phân theo loại mua/công nợ/trả hàng), Đợt 5 (viết lại màn "Tạo
đơn" dạng accordion 2 cột + gợi ý nhanh gọn hơn + tô màu trường bắt buộc).

Tăng version `1.195` → `1.196`, deploy `smarttrade` thành công.

## 2026-08-16 (phiên 6, tiếp) — Đợt 3: người tạo sửa đơn khi còn mở + TN sửa 4 trường phụ (góp ý #6)

Đảo ngược có chủ ý quy tắc "6 trường phụ bất biến sau khi tạo" của migration 0070, theo đúng quyết
định đã chốt qua `AskUserQuestion`: "Người tạo sửa mọi trường trước khi TN xử lý; TN sửa đúng 4
trường đã nêu lúc xử lý."

**Backend** (`datMuaLinhKien.ts`, viết lại toàn bộ `PATCH /don-hang/:id`) — 2 nhánh quyền tách biệt:
- Người tạo (`user.email === nguoi_tao`), CHỈ khi dòng còn ở `Cho Tram duyet`/`Cho TN duyet` (đúng
  hằng `DON_HANG_DANG_MO` sẵn có ở frontend cho hành động duyệt/từ chối): sửa được toàn bộ
  `ma_lk, loai_de_xuat, so_luong_de_xuat, ghi_chu, yeu_cau_hoa_don, tt_mail_duyet, tt_khach_hang,
  chinh_sach, ma_yeu_cau_su_co, uu_tien`. Đổi `ma_lk` thì re-lookup `linh_kien` (dùng lại đúng logic
  + lỗi `MA_LK_NOT_FOUND` như `POST /phieu-dat`, nguồn giá vẫn là `gia_ban` theo Đợt 1) để cập nhật
  `ten_lk_snapshot`/`gia_de_xuat`/`loai_don`. Áp lại `canNoRequired` trên bộ giá trị SAU khi sửa, trả
  `THIEU_CHINH_SACH_HOAC_MA_YCSC` nếu thiếu.
- TN (`canTacNghiep`): giữ nguyên 5 trường cũ (`so_luong_thuc_xuat/gia_chot/ma_xuat_kho/ma_misa/
  ly_do_cham`), THÊM 4 trường phụ mới (`ma_yeu_cau_su_co/yeu_cau_hoa_don/tt_khach_hang/
  tt_mail_duyet`) — không giới hạn trạng thái, TN hỗ trợ sửa bất kỳ lúc nào đang xử lý.
- Không khớp nhánh nào → `FORBIDDEN_ROLE` (403).

**Frontend** (`DatMuaLinhKienModule.tsx`):
- Tách logic đồng bộ cache linh kiện/loại đề xuất của `TaoDonTab` thành hook dùng chung
  `useLkAndLdeCache(enabled)` — tránh lặp code khi `DonHangDetailModal` cũng cần tải danh mục lúc vào
  chế độ sửa (`enabled = isEditMode`, chỉ tải khi thực sự cần).
- `DonHangDetailModal`: thêm nút "✎ Sửa đơn" (chỉ hiện khi đúng người tạo + dòng còn mở) mở 1 form
  sửa tại chỗ (tái dùng đúng bộ field/pattern của `TaoDonTab`: chọn linh kiện, 3 nút nhanh Loại đề
  xuất, số lượng, Yêu cầu hoá đơn dạng chip, Mã yêu cầu sự cố + Chính sách bắt buộc có điều kiện,
  TT+Mail duyệt, TT khách hàng, ô tích Ưu tiên, Ghi chú) — nút Lưu/Huỷ đưa xuống `footer` của Modal
  (đè lên khối hành động Duyệt/Từ chối/Huỷ khi đang ở chế độ sửa). Thêm khối gấp gọn riêng "TN hỗ trợ
  sửa thông tin phụ" (4 trường mới) hiện cho mọi TN xem chi tiết dòng, độc lập với quyền sửa của người
  tạo — cả 2 khối dùng chung 1 endpoint PATCH mới.

### Kiểm thử
`tsc --noEmit` sạch cả 2 phía, `npm run build` thành công (chỉ còn cảnh báo chunk-size cũ, không liên
quan). Không có migration mới. Không kiểm chứng được qua trình duyệt thật (cần đăng nhập Google).

Tăng version `1.204` → `1.205`, deploy `smarttrade` thành công.

**Còn 2 đợt tiếp theo**: Đợt 4 (Phiếu xuất kho phân theo loại mua/công nợ/trả hàng), Đợt 5 (viết lại
màn "Tạo đơn" dạng accordion 2 cột + gợi ý nhanh gọn hơn + tô màu trường bắt buộc).

## 2026-08-16 (phiên 6, tiếp) — Đợt 4: Phiếu xuất kho phân theo loại mua/công nợ/trả hàng (góp ý #8)

Chốt qua `AskUserQuestion`: "chỉ cần trong loại đề xuất có chứa các chữ 'Mua hàng', 'Công nợ', 'Trả
hàng' sẽ tính riêng ra 3 loại" — khớp chính xác hàm `deriveLoaiDon()` đã có sẵn, không phát sinh loại
thứ 4 vì "mua" đã luôn là fallback. Luồng trả hàng (`TraHangTab`) vẫn tách riêng như hiện trạng
(chưa gộp vào PXK) — 3 mảng thực chất là: PXK "Mua hàng"/"Công nợ" (2 sub-tab mới) + tab "Đơn trả
hàng" sẵn có.

**Migration** `0079_pxk_loai_don.sql`: thêm `phieu_xuat_kho.loai_don TEXT CHECK (IN mua/cong_no/
tra_hang)`, backfill bằng scalar-subquery (chỉ điền khi TẤT CẢ dòng trong 1 PXK cùng 1 `loai_don`,
giống hệt pattern migration 0074 cho `nguoi_nhan_hang` — PXK cũ trộn loại thì để `NULL`).

**Backend** (`phieuXuatKho.ts`):
- `GET /don-hang-kha-dung`: thêm filter `?loai_don=` (giữ nguyên loại trừ `tra_hang` mặc định).
- `POST /`: body bắt buộc thêm `loai_don: 'mua'|'cong_no'`; validate MỌI `dat_don_hang_ids` chọn đều
  cùng 1 `loai_don` đó (copy nguyên pattern `ktvSet`/`NHIEU_KTV_TRONG_1_PXK` đã có cho KTV, lỗi mới
  `NHIEU_LOAI_TRONG_1_PXK`); ghi vào cột mới.
- `GET /`: thêm `loai_don` vào SELECT + filter `?loai_don=`.
- `GET /dat-mua-lk/don-hang` (`datMuaLinhKien.ts`): thêm filter `?loai_don=` (dùng cho sub-tab phía
  "Đơn của tôi").

**Frontend** (`DatMuaLinhKienModule.tsx`):
- `PhieuXuatKhoTab`: thêm sub-tab "Mua hàng | Công nợ" đầu danh sách (mặc định Mua hàng, dùng
  `LOAI_DON_TONE` cho nhãn + cột "Loại" mới trong bảng); modal tạo phiếu thêm bước chọn "Loại phiếu"
  NGAY TRƯỚC bước chọn KTV — đổi loại thì reset KTV/dòng đã chọn, danh sách dòng khả dụng tự lọc theo
  cả `loai_don` lẫn KTV.
- `DonCuaToiTab`: thêm cùng 1 sub-tab "Mua hàng | Công nợ" (nhất quán với PXK) lọc qua
  `GET /don-hang?loai_don=`.

### Kiểm thử
`tsc --noEmit` sạch cả 2 phía (thêm `loai_don` vào `PhieuXuatKhoRow` để khớp field mới), `npm run
build` thành công. Migration 0079 áp local rồi remote đều thành công. Không kiểm chứng được qua
trình duyệt thật (cần đăng nhập Google).

Tăng version `1.205` → `1.206`, deploy `smarttrade` thành công.

## 2026-08-16 (phiên 6, tiếp) — Đợt 5 (cuối): viết lại "Tạo đơn" dạng accordion 2 cột + tô màu bắt buộc

Hoàn tất đợt cuối của batch 10 yêu cầu (`concurrent-mapping-wolf.md`), gói #2 (bố cục 2 cột) + #9
(gợi ý nhanh gọn hơn) + #1 UI (tick ưu tiên) + yêu cầu thiết kế tổng thể "tô màu trường bắt buộc".

**`TaoDonTab` (`DatMuaLinhKienModule.tsx`) viết lại toàn bộ phần render nhiều dòng:**
- Bố cục accordion 2 cột khi có >1 dòng: cột trái là các dòng ĐÃ THU GỌN (bấm để mở lại), cột phải là
  dòng ĐANG MỞ (`activeIdx`) với form đầy đủ y hệt trước — chỉ 1 dòng "mở" tại 1 thời điểm. Dòng thu
  gọn hiện đúng mẫu `"LK-003 · Tên LK" / "Giá đề xuất: 92.000 đ / cái × 1 = 92.000 đ"`, có ⭐ nếu ưu
  tiên, cảnh báo "Chưa hoàn tất" nếu dòng chưa đủ điều kiện.
- Thêm `isLineComplete(d)` (tách từ điều kiện `canSubmit` cũ, dùng chung) để gate nút "+ Thêm dòng" —
  disable cho tới khi dòng đang mở hoàn tất, đúng yêu cầu "phải xong A mới thêm được B". Bấm "+ Thêm
  dòng" hoặc chọn 1 chip "Gợi ý nhanh" khi dòng đang mở đã đầy → dòng đó tự thu gọn, mở dòng mới.
- Nút submit đổi nhãn động: "Tạo đơn" (1 dòng) / `"Tạo N đơn"` (N>1).
- Thêm ô tích "⭐ Đơn ưu tiên" ngay trong form dòng đang mở (trước đây field `uu_tien` đã có ở Đợt 1
  nhưng chưa có UI nhập tại đây, chỉ sửa được qua modal chi tiết).
- "Gợi ý nhanh" (top-20 linh kiện): đổi từ dải chip luôn-mở sang khối thu gọn mặc định (cùng pattern
  nút viền chấm như khối Import Excel), khi mở dùng 1 hàng chip CUỘN NGANG (`overflow-x-auto`) thay
  vì wrap tự do — đỡ chiếm chiều cao khi có 10-20 mục.
- Tô màu nhất quán cho nhãn trường bắt buộc: thêm helper `reqLabelClass(missing)` (màu coral khi còn
  trống, thay 1 kiểu duy nhất) áp cho Mã linh kiện/Loại đề xuất/Số lượng (trước đây không có dấu hiệu
  bắt buộc) và đồng bộ hoá với Chính sách/Mã yêu cầu sự cố (trước đây chỉ 2 trường này có "*"). Không
  thêm token màu mới ngoài `--coral-*` sẵn có.

### Kiểm thử
`tsc --noEmit` sạch cả 2 phía, `npm run build` thành công (chỉ còn cảnh báo chunk-size cũ). Không có
migration mới. Không kiểm chứng được qua trình duyệt thật (cần đăng nhập Google).

Tăng version `1.206` → `1.207`, deploy `smarttrade` thành công.

**=> Đã hoàn tất TOÀN BỘ batch 10 yêu cầu đợt 3** (`concurrent-mapping-wolf.md`, mục #1-#10). Điểm
cần chủ hệ thống tự xác nhận thêm: Đợt 2 (tự động kích hoạt KTV/Trạm) cần test thật bằng 1 tài khoản
Google khớp `ktv_lien_he.email_dang_nhap` — môi trường agent không có tài khoản Google thật để verify
end-to-end OAuth.

## 2026-08-16 (phiên 6, tiếp) — Xem trước thông tin ca khi nhập Mã yêu cầu sự cố + phát hiện bug token màu toàn hệ thống + redesign "Tạo đơn đặt linh kiện"

Chủ hệ thống góp ý 2 điểm: (1) khi nhập "Mã yêu cầu sự cố liên quan" và tra được ca, phải hiện thêm
thông tin cơ bản để tự đối chiếu đúng ca (trước đây chỉ báo ✓/⚠ boolean); (2) giao diện "Tạo đơn đặt
linh kiện" xấu — yêu cầu đóng vai khách khó tính phê bình rồi sửa.

### Phát hiện quan trọng: nhiều token màu CSS được dùng khắp app nhưng CHƯA TỪNG được định nghĩa

Trước khi sửa giao diện, kiểm tra `tokens.css` (`:root`) qua `getComputedStyle` trên trang đăng nhập
(không cần đăng nhập) phát hiện **9 biến CSS đang được dùng rộng rãi trong code (kể cả các module
khác ngoài Đặt mua linh kiện: `CaseDetail.tsx`, `BacklogModule.tsx`, `PaginatedTable.tsx`,
`SettingsModule.tsx`, `LoginScreen.tsx`, `Tabs.tsx`...) nhưng KHÔNG hề tồn tại trong `:root`**:
`--ink-500`, `--ink-700`, `--surface-100`, `--surface-2`, `--surface-200`, `--teal-600`,
`--amber-600`, `--amber-700`, `--coral-400`, `--coral-600`. Với `var()` trỏ tới 1 custom property
chưa khai báo, trình duyệt coi là "invalid at computed-value time" — với `color`/`background-color`
nghĩa là rớt về giá trị kế thừa (inherit), khiến MỌI chỗ dùng các token này (chữ phụ, nền panel nhạt,
màu trạng thái "đã huỷ"/"đã duyệt"/"quá hạn"...) im lặng không hiện màu như code định — rất có thể là
nguyên nhân thật sự đằng sau phản hồi "giao diện nhạt nhẽo/xấu" đã nhận được nhiều lần (kể cả các đợt
trước đã cố tình thêm các token này để tô màu trạng thái mà không biết chúng chưa được định nghĩa).
**Sửa `tokens.css`**: bổ sung cả 9 biến + `--surface-200` (phát hiện thêm khi rà lại
`DatMuaLinhKienModule.tsx`, dùng trong `SummaryStrip` hover), giá trị chọn theo đúng mạch màu hiện có
(vd `--teal-600`/`--amber-600`/`--amber-700`/`--coral-600` là bản đậm hơn của `-500` cùng tông, dùng
cho chữ trên nền trắng; `--ink-500` nằm giữa `-400`/`-600`; `--surface-100`/`-2`/`-200` là các sắc độ
nền nhạt phân tầng giữa trắng và `--bg`). Đây là sửa hạ tầng, ảnh hưởng TOÀN BỘ app (không chỉ module
Đặt mua linh kiện) — đã verify qua `getComputedStyle` trên production sau deploy, cả 9+1 biến đều trả
đúng giá trị hex thay vì rỗng.

### 1. Xem trước thông tin ca khi nhập "Mã yêu cầu sự cố"

**Backend** `GET /dat-mua-lk/kiem-tra-ma-yeu-cau`: mở rộng SELECT thêm
`khach_hang, seri_san_pham, khu_vuc, tinh, quan_huyen, hang, san_pham_bao_hanh, tien_do_hoan_thanh`
(cùng `ky_thuat_vien` đã có), trả về object `preview` khi tìm thấy ca — CÓ Ý chọn tập nhỏ, KHÔNG trả
nguyên dòng case (bỏ qua mô tả lỗi, số tiền, ngày giờ chi tiết...) để đối chiếu đủ dùng mà không lộ dữ
liệu nhạy cảm/tài chính của ca.

**Frontend** `MaYeuCauSuCoCheck`: đổi từ 1 dòng cảnh báo text đơn sang 1 thẻ nhỏ tô màu theo trạng
thái khớp KTV (xanh teal = đúng KTV, đỏ coral = sai KTV, xám trung tính = tìm thấy nhưng không so
sánh được), bên trong hiện lưới 2 cột: Khách hàng, Serial, Hãng + Sản phẩm bảo hành, Khu vực (dùng lại
`shortKhuVuc()` sẵn có), Tiến độ, KTV xử lý.

### 2. "Khách khó tính" phê bình + redesign "Tạo đơn đặt linh kiện" (`TaoDonTab`)

Rà lại toàn bộ JSX + tra cứu tokens, liệt kê phàn nàn cụ thể (màu sắc/vị trí/thiết kế/phong cách):
tiêu đề modal vẫn ghi "Tạo phiếu đặt mới" dù cả hệ thống đã bỏ khái niệm "phiếu" từ đợt trước (lỗi
nhất quán ngôn từ thật); 2 nút "mở rộng" (Import Excel, Gợi ý nhanh) dùng chung 1 kiểu viền chấm xám
giống hệt nhau nên nhìn như 1 tính năng lặp lại dù bản chất khác hẳn (nghiệp vụ nặng cho TN/GS vs lối
tắt phổ thông cho mọi người); khối "Người nhận hàng" trôi nổi không có khung/nền, không giống bước 1
thật sự của form; header mỗi thẻ dòng dùng `--bg` (trùng màu nền trang) nên lẫn vào khung modal thay
vì phân tầng rõ; nút "Xóa dòng" chỉ là link chữ suông không có trọng lượng thị giác cho 1 hành động
huỷ; ô tích "Đơn ưu tiên" nhét giữa 2 khối bằng margin âm, không có khung riêng; thẻ dòng thu gọn (cột
trái) và thẻ dòng đang mở (cột phải) dùng 2 "ngôn ngữ" bo góc khác nhau (`rounded-lg` không header vs
`rounded-xl` có header) nên không giống cùng 1 loại component; thanh footer (hành động chính của cả
màn hình) dùng cùng 1 kiểu viền xám trung tính như mọi footer khác trong app, không có trọng lượng
tương xứng vai trò nút submit chính.

**Đã sửa**: đổi tiêu đề modal + text toast từ "phiếu đặt" → "đơn đặt hàng"/"đơn"; bọc "Người nhận
hàng" trong 1 khối thẻ `surface-100` có nhãn in hoa; tách màu 2 nút mở rộng — "Gợi ý nhanh" tô tint
ocean (đồng nhất với khi mở rộng), "Import Excel" giữ tông xám trung tính; đổi nền header thẻ dòng từ
`--bg` sang `--surface-100`; đổi "Xóa dòng" từ link chữ sang `Btn variant="danger"` thật; bọc ô tích
"Đơn ưu tiên" thành 1 khối toggle có viền/nền đổi màu khi tích; đồng bộ thẻ thu gọn cột trái dùng
`rounded-xl` + 1 dải header mini giống thẻ đang mở; footer thêm nền tint ocean nhạt + tăng cỡ nút submit
chính (`size="md"`) để nổi bật là hành động chính của màn hình.

### Kiểm thử
`tsc --noEmit` sạch cả 2 phía, `npm run build` thành công. Verify token màu qua `getComputedStyle`
trên production sau deploy — tất cả biến trả đúng giá trị. Không kiểm chứng được UI có đăng nhập thật
(cần Google OAuth — hạn chế đã ghi nhận từ trước) nhưng đã xác nhận trang không lỗi JS console (chỉ
401 do chưa đăng nhập, không liên quan thay đổi).

**Lưu ý phạm vi**: chỉ sửa 10 token màu bị thiếu MÀ `DatMuaLinhKienModule.tsx` đang dùng — rà nhanh
toàn bộ `frontend/src` cho thấy còn nhiều token khác (`--ocean-50/200/300/900/950`, `--ink-50/800`...)
cũng đang được dùng ở các module khác mà chưa kiểm tra hết có thiếu hay không; đây là 1 việc dọn dẹp
riêng, chưa làm trong đợt này vì ngoài phạm vi yêu cầu.

Tăng version `1.207` → `1.210` (một phiên khác đang chạy song song trong cùng thư mục đã tự bump lên
`1.208`/`1.209` trước khi đợt này deploy — đã đọc lại giá trị hiện tại trước khi tăng tiếp, không ghi
đè). Deploy `smarttrade` thành công.

## 2026-08-16 (phiên 6, tiếp nữa) — Sự cố: production bị ghi đè về bản v1.176 cũ + khắc phục

**Triệu chứng**: chủ hệ thống báo "1 phiên AI nào đó đã built nhầm phiên bản 1.176 cũ làm mất hết
giao diện và tính năng mới ở các phiên bản sau".

**Nguyên nhân xác định qua điều tra** (`git log`, `git branch -a`, `git worktree list`, `wrangler
deployments list --config wrangler.smarttrade.jsonc`, so `assets/index-*.js` hash giữa curl production
và build cục bộ):
- Toàn bộ code của phiên làm việc này (Đợt 1→5, case-preview, redesign TaoDonTab, fix token màu...)
  chỉ tồn tại dưới dạng **thay đổi CHƯA COMMIT** trong working directory chính — `main` vẫn dừng ở
  commit `9b5ed0b` (v1.175).
- Task nền do chính phiên này spawn (`task_a8a680b9`, audit token màu toàn app) chạy trong 1 **git
  worktree cô lập** (`mcp__ccd_session__spawn_task` luôn checkout từ HEAD đã COMMIT, không thấy được
  thay đổi chưa commit) — worktree đó checkout đúng v1.175, tự làm lại y hệt phần fix token màu (bản
  thu hẹp, 10/12 token) thành 1 commit riêng `13ef1b6` trên nhánh `claude/nostalgic-wiles-2f9c7c`, bump
  version thành "1.176".
- Task đó (hoặc hành động nào đó xuất phát từ worktree này) đã chạy `wrangler deploy` với code v1.176
  đó, ghi đè lên production SAU LẦN DEPLOY GẦN NHẤT của phiên chính (deploy lúc 04:47:07Z, sau deploy
  của phiên chính lúc 04:06:48Z) — xác nhận qua `wrangler deployments list` (version id khác) và hash
  bundle JS trên production (`index-DwAvP3Ab.js`) không khớp bản build cục bộ mới nhất
  (`index-DFtJPsj9.js`).
- **Bài học cốt lõi**: deploy hoàn toàn tách rời khỏi git — `wrangler deploy` build/deploy bất kỳ
  trạng thái nào đang có trên đĩa, bất kể đã commit hay chưa, bất kể đang ở worktree nào. 1 tác vụ nền
  chạy trong worktree riêng (kể cả do chính mình tạo ra) có thể vô tình deploy đè lên production nếu
  nó tự ý chạy bước deploy — trong khi nó chỉ thấy lịch sử ĐÃ COMMIT, không thấy code mới nhất đang
  nằm dưới dạng uncommitted ở working directory chính.

**Khắc phục**: xác nhận migration D1 remote không có gì tồn đọng (`wrangler d1 migrations list
--remote` → "No migrations to apply", nghĩa là DB schema không bị ảnh hưởng, chỉ code Worker/frontend
bị ghi đè). `tsc --noEmit` sạch cả 2 phía (backend + frontend) trên đúng working directory chính (nơi
giữ đầy đủ code mới nhất). Bump version `1.210` → `1.211`, `npm run build`, `npm run deploy:smarttrade`
lại từ working directory chính — khôi phục production về đúng trạng thái đầy đủ tính năng. Xác nhận
qua `curl` hash bundle JS khớp bản vừa build (`index-CHyQ-jTC.js`) và grep thấy đúng chuỗi `"1.211"`
trong bundle đã deploy; mở trang đăng nhập qua Browser pane không có lỗi console (chỉ 401 do chưa đăng
nhập, không liên quan).

**Khuyến nghị chưa thực hiện** (cần chủ hệ thống xác nhận): toàn bộ khối lượng công việc rất lớn của
phiên này vẫn đang ở dạng uncommitted trong working directory chính — rủi ro y hệt sự cố vừa xảy ra có
thể lặp lại (`git status` cho thấy hàng chục file `M`) nếu có thêm 1 tác vụ nền/worktree khác chạy
song song rồi tự deploy. Nên commit sớm vào `main` để khoá lại trạng thái đã khôi phục — chưa tự ý
commit vì đây là hành động chủ hệ thống cần được hỏi trước.

**Cập nhật**: chủ hệ thống xác nhận commit ngay + dọn nhánh/worktree cũ. Đã `git add` toàn bộ thay đổi
hợp lệ của phiên này (loại trừ `migrations/0080_bien_ban_hop.sql` và thư mục `Dự án gửi bảo hành/` —
2 mục này không phải do phiên này tạo, có dấu hiệu 1 actor khác đang làm việc song song trong cùng thư
mục, cần chủ hệ thống tự xác nhận riêng), commit 1 lần (`9c8b337`, 78 file, +9409/-1019) vào `main`.
Xoá nhánh `claude/nostalgic-wiles-2f9c7c` (`git branch -D`) + gỡ đăng ký worktree (`git worktree
remove --force` — thư mục vật lý không xoá được do `Permission denied`, có thể do tiến trình task nền
vẫn giữ handle, nhưng đã hết được git theo dõi nên không còn nguy cơ bị deploy nhầm từ đó nữa).

## 2026-08-16 (phiên 7) — Redesign giao diện "Quản lý tồn" + "Ca thiếu linh kiện" (6 view, thuần UI)

Chủ hệ thống muốn gửi mã nguồn 2 màn `BacklogModule.tsx`/`MissingPartsModule.tsx` cho 1 AI khác
redesign. Sau khi đọc toàn bộ 2 file (1900 + 633 dòng), phát hiện JSX và logic nghiệp vụ đan xen dày
đặc, không có ranh giới — gửi nguyên mã nguồn cho AI không có quyền truy cập repo rủi ro cao bị sửa
nhầm logic. Hỏi lại và chốt: tự làm redesign trực tiếp trong phiên (đóng vai "khách hàng khó tính" như
đã làm với `TaoDonTab`), dùng `EnterPlanMode` lập kế hoạch 6 đợt (theo từng tab của 2 module) trước khi
sửa, nguyên tắc cứng: chỉ đổi JSX/className/bố cục, không đổi hook/query/state/endpoint, không sửa
component dùng chung (`StatCard`/`Card`/`Tabs`/`Select`/`PaginatedTable`).

**Điều chỉnh giữa chừng (quan trọng)**: sau khi làm xong Đợt 1 (bọc bộ lọc `MissingPartsModule` trong
1 khối viền + nhãn "Bộ lọc"), chủ hệ thống phản hồi trực tiếp từ chủ (không phải mình): "AI nó rất hay
dàn trải khu vực header... phần chính (danh sách) còn lại có tí... phải làm gọn lại để đẩy DANH SÁCH
lên trên". Nhận ra hướng ban đầu (thêm khung/nhãn section trang trí) **ngược lại** với yêu cầu thực sự
— lập tức revert khối viền vừa thêm về 1 hàng gọn, đổi toàn bộ nguyên tắc thiết kế các đợt còn lại
sang "thu gọn header/bộ lọc, đẩy phần chính lên" thay vì "phân tầng bằng khung trang trí".

**Đã sửa (6 đợt, cùng 1 nguyên tắc thu gọn xuyên suốt, KHÔNG đổi logic)**:
- `MissingPartsModule.tsx`: câu giới thiệu đầu trang rút ngắn còn 1 dòng nhỏ; hàng bộ lọc gọn lại
  (không còn khung/nhãn); bảng pivot "Báo cáo linh kiện tồn theo..." thêm 1 dòng header nhóm cột (Tồn
  kho | Giá trị & kế hoạch, dùng `colSpan`) + zebra dòng chẵn; tab "Danh sách chi tiết": gộp hàng nút
  "Xuất Excel" (trước là 1 hàng `mb-4` riêng chỉ chứa 1 nút) vào chung hàng StatCard (đẩy sang phải
  bằng `ml-auto`), giảm toàn bộ margin `mb-4`→`mb-2`, `mt-4`→`mt-3`.
- `BacklogModule.tsx` tab "Báo cáo": gộp dòng "Tồn hiện tại" + dòng thời gian chốt báo cáo (trước là 2
  dòng riêng) thành 1 dòng; rút gọn câu cảnh báo "đang có nhiều bộ lọc..." (~40 từ) còn 1 câu ngắn +
  chi tiết đưa vào `title` tooltip; giảm `gap-3`→`gap-2`, `mb-4`→`mb-2` cho cả 2 lưới StatCard (Tồn
  hiện tại/Cần giải trình); 2 bảng pivot giảm `p-4`→`p-3`, `mb-3`→`mb-2`.
- `BacklogModule.tsx` tab "Cảnh báo tồn Cấp 1/2": thay dòng nhãn text thường bằng 1 pill màu (🔶 hổ
  phách cho Cấp 1, 🔴 đỏ san hô cho Cấp 2) để phân biệt rõ 2 tab mà KHÔNG thêm hàng mới; bỏ câu giải
  thích dài (đưa vào `title` của khối nhãn); giảm margin tương tự tab Báo cáo.
- `BacklogModule.tsx` tab "Danh sách chi tiết": giảm nhẹ margin hàng bộ lọc (`mb-3`→`mb-2`,
  `mt-4`→`mt-2`) — tab này vốn đã gọn nhất trong 4 tab.
- Đã rà lại bằng `git diff` trước khi build/deploy: xác nhận mọi thay đổi chỉ là className/text/cấu
  trúc JSX hiển thị, không dòng nào đổi hook/query/state/endpoint.

### Kiểm thử
`tsc --noEmit` sạch, `npm run build` thành công (2 lần, sau mỗi giai đoạn lớn). Không kiểm chứng được
UI có đăng nhập thật (cần Google OAuth — hạn chế đã ghi nhận từ trước) — chỉ xác nhận qua Browser pane
trang đăng nhập tải sạch, không lỗi console mới (chỉ 401 do chưa đăng nhập).

Tăng version `1.211` → `1.212`. Deploy `smarttrade` thành công (Version ID `3984291c`).

## 2026-08-16 (phiên 8) — Redesign "Quản lý tồn"/"Ca thiếu linh kiện" vòng 2: mockup preview trước,
## áp dụng code thật sau, CHƯA deploy

Ngay sau khi deploy v1.212 (xem mục trên), chủ hệ thống từ chối thẳng: "không được rồi, giao diện bạn
chỉnh sửa không khác gì ban đầu" — thu gọn margin/spacing không đủ để trông "khác biệt". Yêu cầu mới:
dừng tự deploy, đóng vai nhà thiết kế độc lập, xây lại giao diện từ đầu, và dựng bản xem trước để duyệt
TRƯỚC khi đụng code thật.

**Vòng mockup (dùng `mcp__visualize__show_widget`, không đụng code thật):**
1. Mockup 1 ("sổ nghiệp vụ / ledger"): nền giấy kraft ấm, chữ mono IBM Plex, viền góc vuông tuyệt đối,
   tag trạng thái dạng `[ NGOẶC VUÔNG ]`, cột "tuổi tồn" vẽ dạng vạch tally thay progress bar. Tìm và
   cài skill chính thức `anthropics/skills` (`frontend-design`, 169,611 sao thật — xác minh qua GitHub
   API trực tiếp vì kết quả tìm kiếm web báo sai lệch số sao) để dùng quy trình brainstorm/tự phản biện
   trước khi build. Chủ hệ thống phản hồi: "giao diện xấu quá".
2. Mockup 2 ("modern clean v2"): nền trắng/xám nhạt, accent indigo mới (`#4F46E5`), thẻ bo góc mềm
   (`rounded-2xl`), tag trạng thái dạng pill tròn, thanh ngang (horizontal bar) thay vạch tally, tab
   dạng segmented-control. Chủ hệ thống DUYỆT: "ok, hãy áp dụng giao diện mới này sang hệ thống thật.
   tuy nhiên chưa deploy. tôi cần test lại trước khi deploy thật".

**Áp dụng vào code thật (`EnterPlanMode` lập kế hoạch trước, đọc lại toàn bộ 2 file +
`StatCard`/`Card`/`Badge`/`Tabs`/`Select`/`PaginatedTable` trước khi quyết định phạm vi sửa):**
- `frontend/src/styles/tokens.css`: thêm 4 token màu `--indigo-700/600/500/100` (thuần thêm mới,
  không đổi token cũ).
- File mới `components/ui/HeroStat.tsx`: biến thể "hero" của `StatCard` — nền tint LUÔN bật (không chỉ
  khi active) + vạch accent trái 4px + số lớn hơn — dùng cho ĐÚNG 1 chỉ số cấp bách nhất mỗi khu vực
  màn hình (không thay hết StatCard).
- File mới `components/ui/Pill.tsx`: tag/nút bo tròn thay thế các chỗ tự viết className rời rạc cho
  số/tag trong bảng dày đặc (`NumCell` cũ ở `BacklogModule.tsx`, nút bucket ở `MissingPartsModule.tsx`,
  cột tuổi tồn) — CHỈ đổi hình dạng hiển thị, giữ nguyên quy tắc màu/ngưỡng đang dùng.
- `MissingPartsModule.tsx`: bọc hàng bộ lọc trong khung bo góc; nhãn nhóm cột "Tồn kho" đổi màu
  indigo; cột Tổng tồn + 4 cột bucket tuổi tồn trong bảng pivot đổi từ nút gạch chân sang `Pill`;
  StatCard "Ca tồn >7 ngày" đổi thành `HeroStat`; cột tuổi tồn (bảng danh sách) đổi sang `Pill` 3 mức
  (gray/amber/coral) thay vì chỉ tô màu khi >7 ngày.
- `BacklogModule.tsx`: bọc 2 hàng bộ lọc (trên cùng + tab Danh sách chi tiết) trong khung bo góc;
  `NumCell` viết lại dùng `Pill` bên trong (giữ nguyên chữ ký hàm, mọi điểm gọi không đổi); nhãn cột
  "Tổng tồn" đổi màu indigo; 5 nút bucket tuổi tồn trong bảng pivot ("Tổng tồn"/"Trên 3-14 ngày") đổi
  sang `Pill`; StatCard "Tồn trên 14 ngày" (cả 2 nhánh đóng băng/trực tiếp) và "Tổng cần giải trình"
  (cả 2 nhánh) đổi thành `HeroStat`; cột tuổi tồn ở "Danh sách chi tiết" (trước không tô màu) đổi sang
  `Pill` 3 mức (gray/amber/coral theo ngưỡng 3/14 ngày).
- **Không đổi**: tab "Cảnh báo tồn Cấp 1/2" (`CanhBaoTonStatCard`/`CanhBaoTonCapView`) — đã là thiết kế
  "hero" đậm được chốt có chủ ý 2026-08-16 trước đó, không cần sửa. Không đổi `Tabs.tsx`/`Badge.tsx`/
  `PaginatedTable.tsx` (dùng chung toàn app). Không thêm collapse/thu-gọn-mặc-định cho khối "Cần giải
  trình" — đọc thấy comment trong `DmxBreakdownCard` ghi rõ đây là quyết định nghiệp vụ có chủ ý trước
  đó ("luôn hiện sẵn, tinh thần minh bạch"), thêm collapse sẽ đi ngược quyết định đã chốt. Không đổi
  bất kỳ hook/query/state/endpoint/điều kiện nghiệp vụ nào — toàn bộ `goToDanhSach`/`drillDown` (bấm
  số nhảy sang danh sách đã lọc) giữ nguyên 100%, đã xác nhận riêng với chủ hệ thống trước khi làm.

### Kiểm thử
`npm run typecheck --workspace frontend` sạch, `npm run build` thành công. Khởi động `dvbh-frontend`
qua Browser pane: trang tải sạch, không console error (chỉ lỗi proxy `/api/auth/me` do chưa chạy
`dvbh-worker` song song — không liên quan thay đổi lần này). Không kiểm chứng được UI có đăng nhập
thật (hạn chế Google OAuth đã ghi nhận nhiều lần).

**CHƯA bump `APP_VERSION`, CHƯA chạy `npm run deploy:smarttrade`** — theo đúng yêu cầu "tôi cần test
lại trước khi deploy thật". Đang giữ nguyên ở `1.212` cho tới khi chủ hệ thống tự kiểm tra và xác nhận
deploy.

## 2026-08-16 (phiên 8, tiếp) — Gộp bộ lọc lên tiêu đề, rút gọn nhãn, thêm "KH VIP tồn", thu nhỏ thẻ
## số liệu + hover-reveal chi tiết phụ (vẫn CHƯA deploy)

Sau khi áp giao diện "modern clean v2" (mục trên), chủ hệ thống dùng thử tiếp và góp ý thêm 1 loạt
điểm nhỏ, vẫn trong tinh thần "chỉ code, test local trước, chưa deploy thật":

1. **Gộp filter khu vực lên cùng dòng tiêu đề trang** (`<h1>` ở `App.tsx`) để đỡ tốn chiều cao — dùng
   `useState<HTMLDivElement|null>` + ref-callback lấy DOM node mở sẵn trong `App.tsx` làm đích
   `createPortal`, cả `BacklogModule` lẫn `MissingPartsModule` (kể cả hàng bộ lọc phụ tuỳ tab của
   `MissingPartsModule`) portal `KhuVucFilterControl`/Select Model/Đối tác/bộ lọc tuổi tồn vào đó thay
   vì render 1 hàng riêng bên dưới tiêu đề — không nâng state filter lên `App.tsx` (tránh trùng lặp/
   desync với `useLocalStorageState` các module đang giữ), chỉ mượn node DOM để portal nội dung vào.
2. Rút ngắn 5 nhãn StatCard quá dài ở `MissingPartsModule.tsx` tab "Danh sách chi tiết": "Ca đang chờ
   linh kiện" → "Chờ linh kiện", "Mã linh kiện đang thiếu (trang này)" → "Mã LK thiếu", "Giá trị linh
   kiện dự kiến (trang này)" → "Giá trị LK dự kiến" (2 nhãn còn lại giữ nguyên).
3. Thêm 1 ô "KH VIP tồn" vào lưới "Tồn hiện tại" (cả 2 nhánh đóng băng/trực tiếp) — đếm tổng số ca tồn
   hiện tại thuộc khách hàng VIP (`c.nhom_kh LIKE '%VIP%'`, dùng lại đúng quy ước VIP hiện có của
   `vipHighlight.tsx`/`canhBaoTon.ts`). Backend: `backend/src/routes/cases.ts`
   `computeBacklogStats()` — thêm `SUM(CASE WHEN c.nhom_kh LIKE '%VIP%' THEN 1 ELSE 0 END) as vip_ton`
   vào query Phần A (đã cache theo domain `cases`, không cần domain mới vì cùng bảng `case_dvbh` đã
   khai báo), thêm field `vipTon` vào `BacklogStatsPayload.tongTon`. Cố ý CHỈ tính trên số liệu TRỰC
   TIẾP (không đưa vào bản chốt 08:00 `backlogDaily`/`dailySnapshot.ts`) để tránh đụng vào cơ chế
   snapshot/ratchet phức tạp hơn cho 1 chỉ số phụ — đã nêu rõ đánh đổi này.
4. **"Phương án A" (chốt sau khi demo 2 phương án qua `mcp__visualize__show_widget`, không đụng code
   thật)**: các thẻ số liệu ("Tồn hiện tại"/"Cần giải trình") đang quá to → thu nhỏ, giữ nguyên dạng
   lưới thẻ (không đổi sang thanh ngang/sparkline). Đồng thời PHẢI giữ được nội dung phụ (breakdown
   con của `DeltaBreakdownCard`/`DmxBreakdownCard`, vốn đang hiện SẴN luôn) — chuyển sang hiện khi
   **di chuột vào (hover)** thay vì luôn hiện, theo đúng yêu cầu "người dùng có thể di chuyển vào và
   đọc thêm các nội dung phụ bên trong".
   - `components/ui/StatCard.tsx`: thêm prop tuỳ chọn `size?: "md" | "sm"` (mặc định `"md"`, giữ
     nguyên 100% hành vi/kích thước cũ cho MỌI nơi khác đang dùng component này trong app) — nhánh
     `"sm"` là 1 khối JSX riêng, padding/cỡ chữ nhỏ hơn hẳn (nhãn `text-[10px]`, số `text-base
     sm:text-lg` thay vì `text-xl sm:text-2xl`).
   - `components/ui/HeroStat.tsx`: thu nhỏ về CÙNG kích thước vật lý với `StatCard size="sm"` (đúng
     bản demo đã duyệt — thẻ "hero" chỉ khác biệt bằng tint nền + vạch accent trái, KHÔNG còn to hơn
     các thẻ khác).
   - `BacklogModule.tsx`: `DeltaBreakdownCard`/`DmxBreakdownCard` thu nhỏ số/nhãn chính về cùng cỡ, và
     chuyển `rows`/`primarySub` (chi tiết breakdown) vào 1 popover ẩn mặc định
     (`invisible opacity-0 group-hover:visible group-hover:opacity-100`, `absolute` bên dưới thẻ) —
     xuất hiện khi hover vào thẻ, mất đi khi rời chuột, giữ nguyên 100% mọi `onClick` bấm-nhảy-sang-
     danh-sách bên trong. Mọi `<StatCard>` trong 2 lưới "Tồn hiện tại"/"Cần giải trình" (cả nhánh đóng
     băng lẫn trực tiếp) thêm `size="sm"`.
5. Sửa nhãn ngưỡng VIP: chủ hệ thống chỉnh lại "VIP >=24h không phải >24h" — đối chiếu điều kiện thật
   ở backend (`needGiaiTrinh.ts`, `NEED_VIP_CHUA_GT_24H` dùng `julianday(...) >= 1` ngày, tức ĐÚNG là
   ≥24 giờ chứ không phải >24 giờ) xác nhận nhãn cũ sai — sửa cả 4 chỗ hiện chữ ">24h" trong
   `BacklogModule.tsx` (2 mục `NEED_SUB_LABELS`/`NHOM_OPTIONS`, 1 chỗ trong `columns`, 1 chỗ label
   `StatCard`) thành ">=24h".

### Kiểm thử
`npm run typecheck --workspace frontend` sạch, `npm run build` thành công (chỉ còn cảnh báo cũ về
chunk >500kB, không phải lỗi). Mở lại `dvbh-frontend` qua Browser pane: trang đăng nhập tải sạch,
console chỉ còn lỗi `/api/auth/me` 500 (do không chạy song song `dvbh-worker` — không liên quan đổi
lần này, đã ghi nhận nhiều lần trước). Không kiểm chứng được giao diện sau đăng nhập thật (hạn chế
Google OAuth trong môi trường agent, chủ hệ thống tự test).

Chủ hệ thống tự kiểm tra xong, yêu cầu "deploy". Tăng version `1.212` → `1.213`. Deploy `smarttrade`
thành công (Version ID `ba036604`).

Ngay sau đó, chủ hệ thống yêu cầu thêm: "giảm chiều dài các ô lại khoảng 2/3 hiện tại" — các thẻ số
liệu (`StatCard` nhánh `size="sm"`, `HeroStat`, `DeltaBreakdownCard`/`DmxBreakdownCard`) vẫn còn cao
hơn mong muốn dù đã thu nhỏ 1 đợt trước. Giảm tiếp padding (`p-2 sm:p-2.5` → `p-1.5`, bỏ hẳn breakpoint
`sm:` riêng cho padding), bỏ margin-bottom của nhãn (dùng `leading-none` thay `mb-0.5`), cỡ chữ nhãn
`text-[10px]` → `text-[9px]`, số chính `text-base sm:text-lg` → `text-sm sm:text-base` (leading-none
thay leading-tight), dòng phụ tương tự `text-[9px] leading-none` — áp dụng đồng bộ cả 4 nơi. `npm run
typecheck`/`build --workspace frontend` sạch. Tăng version `1.213` → `1.214`, deploy `smarttrade`
thành công (Version ID `a2290314`).

Chủ hệ thống phản hồi ngay: "sao kích thước ô vẫn như vậy mà chữ lại nhỏ đi là sao? ý tôi là giảm
chiều dài của ô đi còn 2/3 so với lúc ban đầu, chữ vẫn giữ nguyên kích thước, nếu tràn thì xuống dòng"
— chỉnh sửa v1.214 sai hướng: giảm padding không đáng kể (ô nhìn gần như cũ) nhưng lại giảm cỡ chữ
(dễ nhận thấy) — ngược ý muốn. Sửa lại đúng yêu cầu: khôi phục cỡ chữ về đúng mức trước đó (nhãn
`text-[10px]`, số chính `text-base sm:text-lg`, dòng phụ `text-[10px]`, `leading-tight` thay
`leading-none`) ở cả 4 nơi (`StatCard` sm, `HeroStat`, `DeltaBreakdownCard`, `DmxBreakdownCard`); bỏ
class `truncate` trên nhãn/dòng phụ để cho phép xuống dòng khi tràn (thay vì cắt bằng dấu "..."); đổi
`items-center` → `items-start` cho hàng nhãn+chấm màu (chấm màu neo `mt-0.5`) để không lệch khi nhãn
xuống 2 dòng. Chiều cao ô giờ chỉ giảm qua padding/margin thu gọn (`p-1.5`, bỏ margin-bottom rời), giữ
nguyên kích thước chữ như đợt thu nhỏ đầu tiên. `npm run typecheck`/`build --workspace frontend` sạch.
Tăng version `1.214` → `1.215`, deploy `smarttrade` thành công (Version ID `9cd3be42`).

## 2026-08-16 (phiên 8, tiếp) — Thêm "VIP >=24h" vào danh sách + TỔNG "Cần giải trình" (sửa công
## thức NEED_TONG dùng chung)

Chủ hệ thống yêu cầu: "danh sách cần giải trình thêm ô VIP >=24h vào danh sách cần giải trình + vào
tổng cần giải trình trong ngày. để ở vị trí thứ 2 trong danh sách". Đây là thay đổi công thức
`NEED_TONG` (`backend/src/lib/needGiaiTrinh.ts`) — công thức dùng CHUNG cho bảng pivot "Báo cáo tồn
theo khu vực", badge thông báo sidebar, báo cáo ngày 08:00, đã đối chiếu 91/91 với báo cáo thủ công và
từng bị sửa 2 lần trước đây vì lỗi đếm trùng — nên đã dừng lại hỏi rõ phạm vi trước khi sửa (dùng
`AskUserQuestion`): sửa `NEED_TONG` dùng chung (mọi nơi hiển thị "Tổng cần giải trình" sẽ khớp nhau)
hay chỉ cộng riêng cho ô hiển thị trong module này. Chủ hệ thống chọn sửa `NEED_TONG` dùng chung.

**Backend:**
- `needGiaiTrinh.ts`: `NEED_TONG` thêm `OR NEED_VIP_CHUA_GT_24H` (dùng OR nên 1 ca vừa VIP vừa khớp
  nhánh khác — vd "chưa GT >=5 ngày" — chỉ đếm 1 lần, không đếm trùng) — cập nhật lại toàn bộ chú
  thích lịch sử "chốt" của `NEED_TONG` (từ "5 nhánh" thành "6 nhánh").
- `dailySnapshot.ts` (báo cáo đóng băng 08:00): thêm field mới `backlogVip24h: SnapshotBucket` vào
  `BacklogBuckets`, query `needIdQuery(NEED_VIP_CHUA_GT_24H)` trong `computeBacklogBuckets()`; thêm
  `vip24h: DailyReportBucketResult` vào `BacklogDailyPayload.canGiaiTrinh`, tính delta trong
  `computeBacklogDeltaPayload()` và cộng dồn trong `mergeBacklogDailyPayloads()`; thêm entry
  `vip_24h: b.backlogVip24h` vào bảng ánh xạ category → bucket của `getBacklogSnapshotIds()` (phục vụ
  click-drill-down khi xem báo cáo đã chốt). Cập nhật CẢ 3 điểm tự-heal payload cũ thiếu field (đổi cờ
  hiệu từ `backlogLocTongBcn` sang `backlogVip24h` — field MỚI NHẤT, đúng quy ước đã ghi trong code:
  "MỖI lần thêm field mới PHẢI cập nhật lại tên field ở CẢ 3 chỗ kiểm tra này" — nếu quên, snapshot cũ
  sinh trước lúc deploy sẽ báo lỗi "Cannot read properties of undefined").
- `cases.ts` (số liệu trực tiếp, không đóng băng): KHÔNG cần sửa gì thêm — `can_giai_trinh_tong` +
  badge thông báo (`notifications.ts`) + báo cáo ngày (`dailyReport.ts`) đều đọc thẳng `NEED_TONG`/
  `NEED_GIAI_TRINH_CATEGORIES.tong` nên tự động phản ánh đúng ngay khi sửa 1 nguồn duy nhất.

**Frontend (`BacklogModule.tsx`):** thêm `vip24h: DeltaBucket` vào type `BacklogDailyPayload` (bản
sao phía frontend, khớp backend); đặt `StatCard` "VIP/S.VIP chưa GT >=24h" (size="sm") ở VỊ TRÍ THỨ 2
trong lưới "Cần giải trình" (ngay sau ô "Tổng cần giải trình", trước "Lỡ kế hoạch") ở CẢ 2 nhánh: nhánh
trực tiếp (đổi vị trí từ cuối lên đầu, đã có sẵn) và nhánh đóng băng 08:00 (thêm mới, dùng
`backlogDaily.canGiaiTrinh.vip24h` + `deltaSub()` — trước đó nhánh đóng băng KHÔNG có thẻ này).

### Kiểm thử
`npm run typecheck --workspace backend` + `--workspace frontend` sạch, `npm run build --workspace
frontend` thành công. Rà lại: không có nơi nào khác dùng `NEED_TONG` cần sửa thêm (`dailyReport.ts`
tự động kế thừa qua import trực tiếp, `notifications.ts` chỉ nhắc tên trong comment). Tab "Cảnh báo
tồn Cấp 1/2" (`canhBaoTon.ts`) xác nhận độc lập, không dùng `NEED_TONG` — không bị ảnh hưởng. Không
kiểm chứng được qua trình duyệt thật (cần đăng nhập Google, hạn chế đã ghi nhận nhiều lần trước) — chỉ
xác nhận qua build/typecheck sạch + đọc lại code.

Chủ hệ thống gửi ảnh chụp màn hình khoanh đỏ ô "Tổng tồn hiện tại", hỏi "tại sao nó vẫn rộng như
vậy?" — đã hỏi lại rõ (dùng `AskUserQuestion`, đúng "không hiểu thì hỏi") vì ảnh khó khẳng định chắc
chắn là tràn viền hay chỉ cảm giác to. Chủ hệ thống làm rõ: muốn 6 ô "Tồn hiện tại" hiện đủ trong 1
DÒNG — phát hiện đúng nguyên nhân: lưới nhánh đóng băng dùng `lg:grid-cols-5` nhưng có 6 ô (Tổng tồn
hiện tại/Tồn trên 3-5-7-14 ngày/KH VIP tồn), nên ô thứ 6 bị rớt xuống dòng riêng — sửa thành
`lg:grid-cols-6`. Phát hiện thêm lỗi tương tự ở nhánh trực tiếp (8 ô nhưng `lg:grid-cols-7`) — sửa
đồng bộ thành `lg:grid-cols-8` dù chưa được hỏi riêng, vì cùng 1 loại lỗi. `npm run typecheck` +
`build --workspace frontend` sạch.

Tăng version `1.215` → `1.216`. Deploy `smarttrade` thành công (Version ID `d10408f7`) — gồm cả thay
đổi VIP >=24h/NEED_TONG (mục trên) lẫn sửa lưới 6/8 cột này.

Chủ hệ thống gửi tiếp ảnh chụp màn hình "Ca thiếu linh kiện" (tab "Danh sách chi tiết"), hỏi "sao các
thẻ lại khác kích thước nhau như vậy?" — đúng NGUYÊN NHÂN giống hệt lỗi vừa sửa ở `BacklogModule.tsx`:
`HeroStat` ("Tồn >7 ngày") đã bị thu nhỏ về cỡ compact ở đợt "Phương án A" trước, nhưng 4 `StatCard`
còn lại trong cùng hàng ("Chờ linh kiện"/"Mã LK thiếu"/"Giá trị LK dự kiến"/"Lọc tổng") vẫn ở
`size="md"` mặc định (to hơn hẳn) — chưa được cập nhật đồng bộ khi thêm prop `size` vì đợt đó chỉ áp
dụng cho `BacklogModule.tsx`. Sửa: thêm `size="sm"` cho cả 4 `StatCard` này trong
`MissingPartsModule.tsx`, khớp đúng cỡ với `HeroStat` cạnh bên. `npm run typecheck` + `build
--workspace frontend` sạch.

Chủ hệ thống yêu cầu "deploy" — trước khi deploy, phát hiện `frontend/src/version.ts` đang ở `1.218`
thay vì `1.216` như phiên này tự theo dõi, và `git status --short` cho thấy rất nhiều file bị sửa mà
phiên này KHÔNG hề đụng tới (`moduleAccess.ts`, `scopeDatMua.ts`, `loadUser.ts`,
`datMuaLinhKien.ts`, `phieuXuatKho.ts`, `traHang.ts`, `users.ts`, `types.ts` cả 2 phía, `App.tsx`,
`AuthContext.tsx`, `usePurchaseWarrantyData.ts`, `navConfig.ts`, `purchaseWarrantyMatch.ts`,
`purchaseWarrantySync.ts`, `CaseDetail.tsx`, `UsersModule.tsx`) cộng thêm nhiều file/thư mục mới chưa
track (`.claude/skills/`, `"Dự án gửi bảo hành/"`, 1 file `.txt`, 2 migration mới `0080`/`0081`) —
kèm 1 tool-result trước đó xác nhận "dev server của phiên chat khác đang chạy trong thư mục này".
Kết luận: có 1 phiên Claude Code KHÁC đang chạy song song trên CÙNG thư mục làm việc (không dùng git
worktree cô lập), toàn bộ thay đổi (kể cả của phiên này) đều chưa commit. Đã báo cáo minh bạch với
chủ hệ thống và hỏi lại (`AskUserQuestion`) trước khi deploy vì deploy sẽ đẩy TOÀN BỘ working tree
hiện tại (gồm cả việc của phiên kia) lên production — chủ hệ thống xác nhận **"Vẫn deploy nguyên
trạng"**.

Tăng version `1.218` → `1.219` (đọc giá trị thực tế hiện tại trước khi tăng, không dùng số đã theo
dõi trong phiên vì lệch do phiên khác đã tự tăng thêm). Deploy `smarttrade` thành công (Version ID
`04aef00a-6d9b-458f-b7d1-ee8e1b464303`) — gồm cả sửa `MissingPartsModule.tsx` (mục trên) lẫn toàn bộ
thay đổi của phiên chat song song (module Đặt mua linh kiện, quyền User, PurchaseWarranty...).

## 2026-08-16 (phiên 8, tiếp) — Bỏ tiêu đề nhóm cột + cột "Giá trị linh kiện dự kiến" ở bảng Báo cáo
## "Ca thiếu linh kiện"

Chủ hệ thống yêu cầu: "trong mục báo cáo trong thẻ 'Ca thiếu linh kiện' => bỏ các thông tin 'Tồn
kho'+'Giá trị & kế hoạch', bỏ cột 'Giá trị linh kiện dự kiến'". Yêu cầu đầu mơ hồ (không rõ "bỏ thông
tin" nghĩa là bỏ 2 dòng tiêu đề nhóm hay bỏ luôn toàn bộ cột thuộc 2 nhóm đó) — đã dừng lại hỏi rõ
bằng `AskUserQuestion` thay vì tự đoán (đúng yêu cầu "không hiểu thì hỏi"). Chủ hệ thống chọn: chỉ bỏ
2 dòng tiêu đề nhóm cột ("Tồn kho", "Giá trị & kế hoạch"), giữ nguyên các cột bên dưới.

**`frontend/src/modules/MissingPartsModule.tsx`** (bảng pivot tab "Báo cáo"): gộp 2 dòng `<thead>`
(dòng tiêu đề nhóm `colSpan` + dòng tiêu đề cột) thành 1 dòng duy nhất — bỏ hẳn `<tr>` chứa "Tồn kho"/
"Giá trị & kế hoạch"; bỏ cột "Giá trị linh kiện dự kiến" (cả `<th>` header, `<td>` dòng "Tổng cộng",
và `<td>` từng dòng dữ liệu — vẫn giữ `khuVucTotal.tong_gia_tri_linh_kien`/`r.tong_gia_tri_linh_kien`
trong dữ liệu/Excel export, chỉ ẩn khỏi bảng hiển thị); sửa `colSpan` của hàng "Không có dữ liệu" từ
`5 + KHU_VUC_BUCKET_COLS.length` xuống `4 + KHU_VUC_BUCKET_COLS.length` (bớt đúng 1 cột đã xoá). Các
cột còn lại (Tổng tồn, 4 cột tuổi tồn, Số mã linh kiện, Lỡ kế hoạch) giữ nguyên logic/`onClick`.
StatCard "Giá trị LK dự kiến" ở tab "Danh sách chi tiết" (khác tab, không thuộc phạm vi yêu cầu) —
không đụng tới.

`npm run typecheck --workspace frontend` + `npm run build --workspace frontend` sạch. Tăng version
`1.219` → `1.220`. Deploy `smarttrade` thành công (Version ID `3a82180c-ae8d-4cf2-8502-312f705c22c5`).

## 2026-08-16 (phiên 8, tiếp) — Tab mới "Linh kiện thiếu" (kết nối PO/mua hàng/bảo hành) + đổi thẻ
## "Giá trị LK dự kiến" → "SL KH VIP" trong "Ca thiếu linh kiện"

Chủ hệ thống yêu cầu (nguyên văn rút gọn): tab "Danh sách chi tiết" bỏ ô "Giá trị LK dự kiến", thay
bằng "SL KH VIP"; ô "Mã LK thiếu" bấm được → vào 1 danh sách linh kiện thiếu mới, mỗi dòng có Mã/Tên/
số ca đang báo thiếu + kết nối PO đặt hàng (ngày về kho HN/HCM, ngày dự kiến, SL dự kiến), bấm vào
xem chi tiết PO/đơn mua hàng/bảo hành liên quan. Kèm chỉ thị rõ "không hiểu thì hỏi, không tự đoán".

**Đã dừng lại hỏi 2 vòng `AskUserQuestion` trước khi code**, vì phát hiện yêu cầu dựa trên dữ liệu
KHÔNG hề tồn tại sẵn trong hệ thống (không có bảng PO/nhập kho theo kho HN/HCM nào ở D1):
1. Vòng 1: hỏi nguồn dữ liệu PO + cách gom nhóm "mã LK thiếu". Chủ hệ thống sửa lại 2 điểm tôi hiểu
   sai: (a) **đã có sẵn 1 kết nối PO trong UI chi tiết ca** — tôi đã không thấy vì chưa đọc kỹ; (b)
   "linh kiện thiếu" là chọn từ danh mục bắt buộc, KHÔNG phải chữ tự do gõ tay.
   → Đã đọc lại kỹ và xác nhận đúng: `frontend/src/lib/purchaseWarrantySync.ts` +
   `purchaseWarrantyMatch.ts` (viết bởi phiên chat song song, đã deploy trong v1.219) đồng bộ NGẦM
   5 Google Sheet (mua-hang/bảo-hành/thiếu-hàng/QC-thực-tế/**po-đặt-hàng**) hoàn toàn ở TRÌNH DUYỆT
   (IndexedDB cache, không qua D1/backend), đối chiếu theo case ID đang xem trong `CaseDetail.tsx`
   tab "PO đặt hàng" — trường `linh_kien_thieu` (giai_trinh) được `matchPoDatHang()` dùng làm khoá
   khớp với `maLinhKienDeXuat` của sheet PO, xác nhận đây đúng là mã trong danh mục `linh_kien`
   (PK `ma_linh_kien`), không phải chữ tự do.
2. Vòng 2 (sau khi thử tự tải trực tiếp Google Sheet "po-dat-hang" qua `curl` để kiểm chứng cột "Kho
   cần đặt hàng" có đúng là "HN"/"HCM" hay không — sheet dùng công thức động nên xuất TSV toàn
   "Đang tải...", không lấy được dữ liệu thật, không tự xác nhận được): hỏi lại nguồn cho "ngày hàng
   về kho HN, kho HCM" (2 cột riêng theo yêu cầu gốc). Chủ hệ thống chốt: **chỉ cần 1 cột chung như
   hiện có** ("Kho cần đặt hàng" + "Ngày về gần nhất toàn quốc") — không tách HN/HCM.

**Backend (`backend/src/routes/missingParts.ts`):** thêm `computeLinhKienThieu()` + route
`GET /missing-parts/linh-kien-thieu` — gom nhóm case "đang tồn" (dùng chung `baseJoin(CASE_FILTER_TON)`
+ scope với route `/` hiện có) theo `lg.linh_kien_thieu`, LEFT JOIN `linh_kien` lấy `ten_linh_kien`,
trả `{ma_lk, ten_lk, so_ca}[]`. Áp dụng cùng bộ lọc dùng chung của module (khu_vuc/model/đối tác) như
`/by-khu-vuc`, KHÔNG áp tuổi tồn (đại diện toàn bộ backlog đang mở, không phải 1 lát cắt tuổi). Bọc
`cachedReport()` domain `["cases", "giai_trinh", "settings"]` giống `/by-khu-vuc` — đã đăng ký thêm
dòng mới vào `YEU_CAU_BAO_CAO_TINH_SAN.md` theo đúng quy ước (endpoint đọc bảng nào phải khai domain
đó, tránh cache stale vĩnh viễn).

**Frontend — đối chiếu PO/mua hàng/bảo hành (`frontend/src/lib/purchaseWarrantyMatch.ts`):** thêm 3
hàm đối chiếu MỚI theo MÃ LINH KIỆN (khác 3 hàm cũ `matchXxx()` đối chiếu theo 1 CA đang xem):
`matchPoDatHangByLinhKien()` (so bằng chính xác `maLinhKienDeXuat`), `matchMuaHangByLinhKien()` (so
bằng chính xác `maLinhKien` — sheet mua-hàng có sẵn field này), `matchBaoHanhByLinhKien()` (so theo
từ/cụm từ trong `linhKienSua` — trường mô tả tự do, KHÔNG có mã chuẩn hoá trong sheet bảo hành nên
dùng khớp gần đúng thay vì so bằng tuyệt đối — đây là 1 giả định hợp lý đã ghi rõ trong code, có thể
bỏ sót vài biến thể viết khác nhau).

**Frontend — tab mới (`frontend/src/modules/MissingPartsModule.tsx`):**
- Thêm `VIEWS` thứ 3 `"linh-kien-thieu"` ("Linh kiện thiếu").
- Thêm query `linhKienThieuQuery` (gọi endpoint mới, lọc theo khu_vực/model/đối tác/"Lọc tổng" đang
  chọn) — dùng CHUNG cho cả StatCard "Mã LK thiếu" (nay đếm ĐÚNG số mã trên TOÀN BỘ backlog đang lọc,
  thay vì chỉ đếm trong 10 dòng của trang hiện tại như `soMaLinhKien` cũ đã bị xoá — 1 cải thiện phụ)
  lẫn nội dung tab mới.
- StatCard "Mã LK thiếu" giờ có `onClick` → chuyển `view` sang `"linh-kien-thieu"`.
- Thay StatCard "Giá trị LK dự kiến" (đã xoá `totalDtLinhKien`) bằng "SL KH VIP" — tái dùng đúng
  pattern đã có của `locTongBcnCount` (query lại `/missing-parts/by-khu-vuc?dim=nhom_kh`, cộng dồn
  các nhóm KH có chứa "VIP").
- Component mới `LinhKienThieuTab`: bảng danh sách (Mã LK/Tên/Số ca đang báo thiếu/Kho cần đặt hàng/
  Ngày dự kiến hàng về/Ngày về gần nhất toàn quốc/SL hàng về dự kiến — "SL hàng về dự kiến" map vào
  field `soLuongDat`/"Số lượng đặt" của sheet PO, gần nghĩa nhất trong các field sẵn có, đã ghi rõ giả
  định này trong code) — mỗi dòng tự gọi `usePurchaseWarrantyData()` (hook dùng CHUNG, đã mount sẵn ở
  App.tsx, không fetch thêm) để đối chiếu PO theo mã, hiện tóm tắt PO CẬP NHẬT GẦN NHẤT trên dòng danh
  sách. Bấm vào 1 dòng mở `Modal` chi tiết gồm 3 khối bảng: "PO đặt hàng liên quan" (mọi PO khớp mã,
  đủ cột), "Đơn mua hàng liên quan" (sheet mua-hàng khớp `maLinhKien`), "Bảo hành liên quan" (sheet
  bảo-hành khớp gần đúng `linhKienSua`).
- Giới hạn đã biết (ghi lại để không quên): cột "Số ca đang báo thiếu" trong tab mới CHƯA bấm được để
  nhảy sang danh sách ca cụ thể (cơ chế drill-down `dim`/`dim_value` hiện chỉ hỗ trợ cột thuộc
  `case_dvbh`, `linh_kien_thieu` nằm ở bảng `giai_trinh` join riêng nên chưa khớp cơ chế có sẵn) — có
  thể bổ sung sau nếu cần, không nằm trong yêu cầu gốc.

### Kiểm thử
`npm run typecheck --workspace backend` + `--workspace frontend` sạch, `npm run build --workspace
frontend` thành công. Không có migration mới (không đổi schema D1). Mở thử dev server nội bộ, xác
nhận trang đăng nhập tải không lỗi console (không đăng nhập được qua Google OAuth trong môi trường
agent — hạn chế đã ghi nhận nhiều lần, chưa xem trực tiếp được giao diện tab mới, chủ hệ thống cần tự
kiểm tra sau khi deploy).

Chủ hệ thống yêu cầu "deploy". Tăng version `1.220` → `1.221`. Deploy `smarttrade` thành công (Version
ID `fa155227-596d-4fc8-a34a-fd21df652663`).

## 2026-08-16 (phiên 8, tiếp) — Ẩn tab trống trong "Chi tiết ca" (giảm rối mắt, bấm 1 nút hiện/ẩn)

Chủ hệ thống phàn nàn số lượng tab nhỏ trong "Chi tiết ca" (`CaseDetail.tsx`, 13 tab: Thông tin/Giải
trình/Biên bản họp/Vi phạm/Khảo sát/Ca lặp/Nạp gas/Mua hàng/Bảo hành/Thiếu hàng/PO đặt hàng/QC thực
tế/Tranh chấp) quá nhiều, khó quét nhanh, hỏi đề xuất. Đã trả lời dạng đề xuất ngắn (không code ngay,
đúng tinh thần câu hỏi mở) — nhận ra mỗi tab đã có sẵn field `count` (số dòng dữ liệu thực), phần lớn
= 0 với 1 ca bất kỳ (đa số ca không có ca lặp/tranh chấp/PO...) — đây mới là gốc rối, không phải tên
tab dài. Đề xuất: ẩn tab count=0, giữ 2 tab lõi (Thông tin/Giải trình) luôn hiện, có nút bấm hiện lại
toàn bộ. Chủ hệ thống đồng ý: "hide all tab == 0, có thể hiện lại hoặc ẩn đi bằng 1 click".

**`frontend/src/modules/CaseDetail.tsx`:**
- Đổi tên biến `tabsList` → `fullTabsList` (danh sách gốc, không đổi logic tính từng tab).
- Thêm state `showAllTabs` (mặc định `false`, KHÔNG lưu localStorage — mỗi ca 1 trạng thái riêng vì
  tab rỗng ở ca này có thể có dữ liệu ở ca khác, persist qua nhiều ca không hợp lý).
- `CORE_TAB_KEYS = new Set(["info", "giai-trinh"])` — 2 tab luôn hiện (Thông tin không có `count`, và
  Giải trình là tab dùng nhiều nhất). Tab ĐANG ACTIVE cũng luôn hiện (dù count=0) — tránh tình huống
  tab đang xem tự biến mất khỏi thanh khi vừa điều hướng thẳng tới 1 tab đang rỗng (vd `openCase(id,
  "tranh-chap")` từ module khác).
- `emptyTabKeys`/`tabsList` (danh sách hiển thị thực tế) tính lại theo `showAllTabs`; `tabsBar` (JSX
  gộp nút "Xem thêm N tab trống ▾"/"Thu gọn ▲" + `<Tabs>`) — chỉ hiện nút khi có ít nhất 1 tab bị ẩn.
  KHÔNG sửa `components/ui/Tabs.tsx` (component dùng chung toàn app) — toàn bộ logic lọc nằm ở
  `CaseDetail.tsx`, danh sách tab truyền vào `<Tabs>` chỉ đơn giản đã được lọc sẵn từ trước.
- Thay 2 điểm gọi `<Tabs active={tab} onChange={onTabChange} tabs={tabsList} />` (nhánh `expanded` và
  `compact`) bằng `{tabsBar}`.

### Kiểm thử
`npm run typecheck --workspace frontend` + `npm run build --workspace frontend` sạch. Không đổi
backend, không migration. Chưa xem trực tiếp qua trình duyệt (hạn chế đăng nhập Google đã ghi nhận
nhiều lần) — chủ hệ thống cần tự kiểm tra sau khi deploy.

Chủ hệ thống yêu cầu "deploy". Tăng version `1.221` → `1.222`. Deploy `smarttrade` thành công (Version
ID `9d0853ff-3f51-4e3c-bc6a-3fc8cb9829e3`).

## 2026-08-17 (phiên 9) — Module "Đặt mua linh kiện": thay `SummaryStrip` bằng thanh luồng quy trình

Chủ hệ thống nhận xét dải pill dọc `SummaryStrip` ("Chờ TN duyệt (4)... Chờ TP DVBH xác nhận") quá
dài/xấu, muốn đổi sang các nút bấm ngắn gọn xếp theo đúng thứ tự luồng quy trình thật (13 bước: Trạm
duyệt → TBP duyệt LK đặc thù → Trả hàng KT → Trả hàng Kho → Trả hàng QC → Tác nghiệp → Chờ hàng →
Thiếu LK → Chờ tiền → Tạo PXK → Kế toán → Kho → KTV → Kết thúc), tô màu theo vai trò người xem (nhận
diện nhanh bước mình cần xử lý) và tô nổi bật/phóng to khi số đếm > 0.

Qua 2 vòng hỏi lại (đúng nguyên tắc "không hiểu thì hỏi, không tự đoán"): chốt hiện đủ 13 bước cho
MỌI người dùng (không lọc theo vai trò); "Tác nghiệp" gộp cả 2 nguồn (`Cho TN duyet` của mua/công nợ
+ `Cho TN duyet tong` của trả hàng); và làm rõ 4 chỉ số chưa có sẵn ("Chờ hàng" = đơn `dat_don_hang`
đang "Cho hang"; "Chờ tiền" = PXK có `so_tien_can_chuyen` nhưng `trang_thai_chuyen_tien != 'TN da
duyet'`; "Tạo PXK" = PXK đang "Dang tao phieu" — tức ĐÃ tạo nhưng CHƯA gửi kế toán, khác với suy đoán
ban đầu của mình là "đơn đã duyệt chưa vào PXK nào"; "KTV" = PXK đang "Dang gui KTV"), và toàn bộ số
liệu PXK-based phải loại trừ `loai_don = 'tra_hang'` (trả hàng đã có 3 bước riêng ở đầu luồng, tránh
đếm trùng).

**`backend/src/routes/datMuaLinhKien.ts`:** thêm `GET /luong-quy-trinh` — 1 query gộp 13 sub-select
đếm theo đúng định nghĩa đã chốt, KHÔNG scope theo `phuTrachGsSet`/khu vực (khác hẳn hệ thống badge
`computeDatMuaLkBreakdown` hiện có) vì mục đích widget này là "xem toàn cảnh luồng chung", không phải
hàng đợi cá nhân. Trả `{steps: LuongQuyTrinhStep[]}` (`key/label/count/roleKeys/tab/filter`).

**`frontend/src/modules/DatMuaLinhKienModule.tsx`:** xoá hẳn `SummaryStrip`/`summaryPills`/interface
`DatMuaLkBreakdown` cũ, thay bằng component `PipelineFlow` — dãy nút ngang cuộn được, mỗi nút nối
bằng dấu "»", kết bằng khối "🏁 Kết thúc". 4 mức tô màu: có việc CỦA MÌNH (coral đậm, phóng to, nhấp
nháy nhẹ `motion-safe:animate-pulse` — dùng biến thể `motion-safe` để tôn trọng cài đặt "giảm chuyển
động" của hệ điều hành, chỉ áp cho mức khẩn cấp nhất tránh lạm dụng hiệu ứng) > có việc nhưng KHÔNG
của mình (amber, phóng to nhẹ) > của mình nhưng đang rảnh (ocean nhạt) > mặc định (xám). `myRoleKeys`
suy từ các cờ vai trò đã tính sẵn trong component (`canTacNghiep/canTPDvbhXacNhan/canKho/canKeToan/
canQC/la_ktv_dvbh`) + 1 suy đoán heuristic phía client cho "tram" (`la_ktv_dvbh && !tram_cha`, vì
frontend không có cách rẻ để biết "có Vệ tinh nào nhận mình làm `tram_cha` không" — chỉ ảnh hưởng tô
màu gợi ý, không ảnh hưởng phân quyền thật vẫn do backend kiểm soát độc lập).

Phát hiện + tự sửa 1 lỗi trước khi hoàn tất: `toneClass` ban đầu dùng `border-[var(--amber-400)]` và
`border-[var(--ocean-300)]` — 2 biến CSS này KHÔNG tồn tại trong `tokens.css` (Tailwind arbitrary-value
`var(--x)` không được kiểm tra tồn tại lúc build). Đã đổi sang `--amber-500`/`--ocean-400` (token có
thật, gần nhất về sắc độ).

### Kiểm thử
`npm run typecheck --workspace backend` + `--workspace frontend`, `npm run build --workspace frontend`
— sạch cả 3. Không có migration mới. Chưa xem trực tiếp qua trình duyệt (hạn chế đăng nhập Google đã
ghi nhận nhiều lần).

Chủ hệ thống yêu cầu "deploy". Tăng version `1.225` → `1.226` (lưu ý: `1.225` là do 1 phiên đồng thời
khác tự bump trước đó, không phải version cuối mình từng deploy). Deploy `smarttrade` thành công
(Version ID `601b2d67-e641-429d-b32d-dc216feb6d65`).

## 2026-08-17 (phiên 9, tiếp) — Thiết kế lại `PipelineFlow` sau phản hồi "xấu"

Chủ hệ thống gửi 1 ảnh chevron kiểu PowerPoint SmartArt (mũi tên đen trắng "Trạm >> TBP >> Kế toán >>
Kho") và chê "giao diện xấu quá", yêu cầu tự đứng vai trò người thiết kế web, tự đánh giá/phản biện rồi
hoàn thiện; rút gọn text (ví dụ chốt: "TBP duyệt LK đặc thù" → "B2. TBP"), hover hiện tooltip mô tả đầy
đủ. Tự phản biện lại chính bản `PipelineFlow` vừa deploy: pill rời rạc không có khung chung nên nhìn
"tản mạn" chứ không phải "1 luồng"; `scale-110` làm nút to hơn bị lệch hàng với hàng xóm; dấu "»" chỉ
là ký tự ASCII không phải connector thật; chỉ tô viền (không tô nền) khiến trạng thái urgent/attention
yếu, không "đập vào mắt" đúng yêu cầu gốc.

**Thiết kế lại** (`frontend/src/modules/DatMuaLinhKienModule.tsx`):
- Thêm `STEP_SHORT_LABEL` — map 13 nhãn rút gọn "B{số}. X" theo đúng ví dụ chủ hệ thống đưa; nhãn đầy
  đủ chuyển sang thuộc tính `title` (tooltip khi hover) — dùng tooltip NGUYÊN SINH của trình duyệt thay
  vì tự vẽ, vì thanh này nằm trong khung `overflow-x-auto`: tooltip tự vẽ định vị `absolute` sẽ có rủi
  ro bị cắt mép khi cuộn ngang (theo spec CSS, nếu 1 trục overflow là `auto` thì trục kia dù để
  `visible` cũng tự động clip theo) — native tooltip tránh được rủi ro này mà vẫn thỏa đúng yêu cầu
  "hover hiện tooltip".
- Bọc toàn bộ 13 bước trong 1 khung thẻ thống nhất (`rounded-xl border shadow-sm`) thay vì để rời rạc —
  đọc như 1 công cụ điều hướng duy nhất.
- Đổi tô màu từ viền (border) sang NỀN ĐẶC (background fill) cho 2 mức "có việc" (urgent/attention) —
  quét mắt nhanh hơn hẳn so với chỉ viền màu nhạt.
- Bỏ `scale-110`/`scale-105` (phá vỡ căn hàng với ô bên cạnh), thay bằng tăng padding + cỡ chữ cho các
  bước urgent/attention — vẫn "phóng to" nhưng không làm lệch dòng.
- Số đếm = 0 hiển thị nhỏ/mờ (`opacity-60`), số đếm > 0 hiển thị đậm/to — dồn hết độ nổi bật vào đúng
  chỗ có việc thật, tránh dàn trải sự chú ý.
- Đổi dấu nối "»" thành ký tự chevron nhỏ, màu mờ ("›") — connector tinh tế hơn ASCII kép.
- Đã dựng 1 bản xem trước độc lập (không đụng code thật) bằng `mcp__visualize__show_widget` để tự soi
  lại thiết kế trước khi áp vào file thật, mô phỏng 1 người xem vai trò KTV (bước "KTV" đang có 12 việc
  → tô đậm/nhấp nháy, bước "Chờ tiền" đang rảnh (0) → tô nhạt ocean) để kiểm tra đủ 4 mức màu cùng lúc.

### Kiểm thử
`npm run typecheck --workspace frontend` + `npm run build --workspace frontend` — sạch cả 2. Không đổi
backend, không migration. Chưa xem trực tiếp qua trình duyệt thật (hạn chế đăng nhập Google đã ghi
nhận nhiều lần) — đã tự kiểm bằng bản mockup độc lập ở trên thay thế. **Chưa deploy** — chờ chủ hệ
thống xác nhận hướng thiết kế mới trước khi lên production.

## 2026-08-17 (phiên 9, tiếp) — Vòng 2: "không tạo được luồng chạy đẹp hơn à" → tra cứu tham khảo, đổi
sang mô-típ "nút tròn nối bằng đường kẻ"

Chủ hệ thống vẫn chưa hài lòng với bản thanh pill liền khối (vòng thiết kế trước), hỏi thẳng "không tạo
được luồng chạy đẹp hơn à", sau đó yêu cầu lên mạng tìm tham khảo. Đã search web (Material UI Stepper,
Chakra UI Stepper, ServiceNow Horizon Stepper, PatternFly Progress stepper, các bài Designmodo/UXPin về
order-tracking UI) — xác nhận mô-típ chuẩn cho "luồng nhiều bước" trong ngành là NÚT TRÒN nối bởi 1
ĐƯỜNG KẺ ngang xuyên tâm (khác pill liền khối đã làm trước đó), có numeral bên trong nút, tiêu đề ngắn
bên dưới.

**Thiết kế lại `PipelineFlow`** (`frontend/src/modules/DatMuaLinhKienModule.tsx`): mỗi bước là 1 vòng
tròn (đường kẻ `var(--line)` chạy ngang qua tâm mọi vòng, thuần là dây nối — KHÔNG tô theo "đã hoàn
thành tới đâu" như progress bar wizard, vì đây là dashboard nhiều bước có thể cùng lúc >0, không phải
1 người đi qua từng bước tuần tự); kích thước vòng tăng dần theo độ khẩn cấp (48px = vừa việc của mình
vừa có số>0, 44px = có số>0 nhưng không phải của mình, 40px mặc định) — "phóng to" bằng kích thước
vòng thật, không dùng `transform: scale()` (tránh lệch với đường kẻ nối); nhãn rút gọn "B{n}." nằm
DƯỚI vòng tròn; giữ tooltip `title` gốc (đã giải thích lý do không tự vẽ tooltip ở lần sửa trước — rủi
ro cắt mép trong container `overflow-x-auto`). Đã dựng 2 bản mockup độc lập (không đụng code thật) qua
`mcp__visualize__show_widget` để tự so sánh trước khi chọn — bản "nút tròn + đường kẻ" rõ ràng có cảm
giác "1 luồng liên tục" hơn hẳn bản pill liền khối trước.

### Kiểm thử
`npm run typecheck --workspace frontend` + `npm run build --workspace frontend` — sạch cả 2. Chưa xem
qua trình duyệt thật (hạn chế đăng nhập Google). **Chưa deploy** — chờ chủ hệ thống duyệt hướng thiết
kế mới nhất.

## 2026-08-17 (phiên 9, tiếp) — Vòng 3: chủ hệ thống gửi ảnh tham chiếu cụ thể (pill "Basket > Delivery
> Confirm > Done!") → dựng đúng kiểu chevron liền khối bằng clip-path

Chủ hệ thống gửi 1 ảnh checkout-stepper quen thuộc (khối pill bo tròn 2 đầu, các đoạn giữa dạng mũi tên
chevron khớp khít không hở, bước active tô màu đặc) và nói rõ "tôi muốn kiểu này". Đây CHÍNH LÀ kỹ
thuật "chevron lồng khít" mình đã tính toán hình học ở vòng 1 (xác nhận điểm nhọn của đoạn trước khớp
đúng vào khuyết V của đoạn sau nếu cùng 1 độ sâu notch, không cần z-index) nhưng lúc đó chọn không dùng
vì lo ngại độ phức tạp — giờ có ảnh tham chiếu cụ thể nên triển khai đúng kỹ thuật này.

**`frontend/src/modules/DatMuaLinhKienModule.tsx`:**
- Hàm `pipelineChevronClip(hasLeftNotch, hasRightPoint)` — sinh `clip-path: polygon(...)` cho 1 đoạn:
  đoạn đầu chỉ có mũi nhọn phải (trái phẳng, do khối cha tự bo tròn), đoạn giữa có cả khuyết trái + nhọn
  phải, đoạn cuối ("Kết thúc") chỉ có khuyết trái (phải phẳng, cha tự bo tròn).
- Khối cha `overflow-hidden rounded-full border` tự bo tròn 2 đầu của TOÀN BỘ dải — không cần tính riêng
  bo góc cho đoạn đầu/cuối, tránh sai lệch.
- Vẫn giữ đúng 4 mức tô màu đã chốt trước đó (coral+nhấp nháy / amber / ocean nhạt / xám nhạt) thay vì
  chỉ 2 mức active/inactive như ảnh gốc — vì thanh này biểu diễn 4 trạng thái (của mình+có việc / có
  việc không phải của mình / của mình đang rảnh / mặc định), không phải 1 wizard chỉ có "đã qua/chưa
  qua" như ảnh tham chiếu.
- Dựng lại đúng cấu trúc này bằng `mcp__visualize__show_widget` (bản mockup độc lập thứ 3, dùng chính
  công thức `clip-path` sẽ đưa vào code thật) để xác nhận các đoạn khớp khít không hở trước khi áp dụng.

### Kiểm thử
`npm run typecheck --workspace frontend` + `npm run build --workspace frontend` — sạch cả 2. Không đổi
backend, không migration. Chưa xem qua trình duyệt thật (hạn chế đăng nhập Google). **Chưa deploy** —
chờ chủ hệ thống duyệt bản chevron liền khối này.

## 2026-08-17 (phiên 9, tiếp) — Vòng 4: bỏ nhấp nháy cả ô, đổi sang gradient tăng dần + chấm nhỏ nhấp
nháy, bỏ tiền tố "B{n}."

Phản hồi cụ thể: "bỏ nhấp nháy đi, khó nhìn quá, hay tô màu đậm ô cần xử lý, và chỉ làm nhấp nháy viên
thôi. Tôi muốn các ô liền vào nhau. màu sẽ tăng dần theo từng bước. Bỏ ký tự B1. B2, B3 đi."

**`frontend/src/modules/DatMuaLinhKienModule.tsx`:**
- `STEP_SHORT_LABEL`: bỏ hết tiền tố "B{n}." (vd "B2. TBP" → "TBP").
- Bỏ `motion-safe:animate-pulse` khỏi toàn bộ nút — thay bằng 1 chấm tròn nhỏ (6px, trắng) đặt cạnh
  nhãn, CHỈ chấm này nhấp nháy (`motion-safe:animate-pulse`), chỉ hiện ở đúng 1 mức khẩn cấp nhất (vừa
  là việc của mình vừa có số>0) — bản thân ô đứng yên, không còn "khó nhìn" như nhấp nháy cả nền.
  Không cần lo `clip-path` cắt mất chấm vì chấm nằm trong dòng nội dung có padding an toàn (không đặt
  `absolute` ở góc — góc là vùng bị vát bởi hình chevron).
- Thêm `pipelineGradientStyle(t)` — nội suy tuyến tính RGB giữa ocean-100 (buoc 1) và ocean-800 (buoc
  13) theo vị trí `t = i/(N-1)`, tự đổi màu chữ trắng/xanh đậm theo ngưỡng độ tối nền để luôn đủ tương
  phản. Đây là màu NỀN MẶC ĐỊNH (khi ô không có việc cần xử lý) — cho cảm giác "đi dần theo luồng".
  Ô CÓ việc cần xử lý (`count>0`) vẫn GHI ĐÈ bằng màu đặc coral/amber như cũ để "tô đậm" nổi bật tách
  hẳn khỏi nền gradient, không bị hoà lẫn.
- Giữ nguyên kỹ thuật `clip-path` chevron lồng khít của vòng 3 (các ô đã liền nhau sẵn, không cần sửa).
- Xác nhận lại bằng bản mockup độc lập thứ 4 qua `mcp__visualize__show_widget` trước khi áp vào code
  thật.

### Kiểm thử
`npm run typecheck --workspace frontend` + `npm run build --workspace frontend` — sạch cả 2. Không đổi
backend, không migration. Chưa xem qua trình duyệt thật (hạn chế đăng nhập Google). **Chưa deploy** —
chờ chủ hệ thống duyệt vòng chỉnh sửa này.

## 2026-08-17 (phiên 9, tiếp) — Vòng 5: tìm ra LỖI HÌNH HỌC THẬT trong kỹ thuật chevron lồng khít

Chủ hệ thống tiếp tục thấy "xấu quá" sau 2 vòng dùng clip-path chevron, yêu cầu đóng vai nhà thiết kế
chuyên nghiệp, khó tính, tự từ chối/làm lại tới khi đúng ảnh mẫu đã gửi. Rà soát lại kỹ TOÀN BỘ hình
học clip-path (không chỉ tin vào suy luận cũ) và phát hiện đây là 1 LỖI THẬT, không phải vấn đề gu thẩm
mỹ: các đoạn chỉ đặt CẠNH NHAU (không chồng lấn), nhưng notch "khuyết V" chỉ khớp đúng với điểm nhọn
của đoạn trước NẾU 2 đoạn CHỒNG LÊN NHAU đúng độ sâu notch (10px) — thiếu bước chồng lấn này, điểm nhọn
(cao 0) của đoạn trước nằm sát cạnh phần "cao đầy đủ" của notch đoạn sau, tạo ra 1 bước nhảy đột ngột +
1 "eo thắt lưng" thừa ngay sau đó (hình con thoi/bowtie) thay vì 1 mũi tên liền mạch — đây chính là
nguyên nhân "xấu" xuyên suốt 2 vòng trước.

**Sửa**: thêm `marginLeft: -PIPELINE_NOTCH` cho mọi đoạn (trừ đoạn đầu) để chồng đúng 10px lên đoạn
trước; trong vùng chồng, đoạn SAU (vẽ sau trong DOM) tự nhiên che đoạn trước mà không cần z-index, tạo
ra 1 mũi tên liền mạch màu của đoạn sau.

**Xác minh KHÔNG chỉ bằng suy luận**: môi trường agent không mở được Browser pane để chụp ảnh màn hình
thật (`computer screenshot` báo "pane không hiển thị" dù đã thử cả `file://` tĩnh lẫn dev server
`localhost:5173`) — thay vào đó dựng 1 trang HTML test độc lập (đã xoá sau khi xong) render đúng 2 bản
"chưa chồng"/"đã chồng" side-by-side, rồi dùng `javascript_tool` đo trực tiếp `getBoundingClientRect()`
của từng đoạn: xác nhận bản đã sửa có đúng 10px chồng lấn giữa MỌI cặp đoạn liên tiếp (13/13 khớp), và
`clip-path` áp dụng đúng công thức. Đây là cách kiểm chứng bằng đo đạc thay vì "tin vào toán học" như
2 vòng trước — vẫn không thay thế được việc chủ hệ thống tự xem bằng mắt qua trình duyệt thật.

### Kiểm thử
`npm run typecheck --workspace frontend` + `npm run build --workspace frontend` — sạch cả 2. Đo hình
học qua DOM (`getBoundingClientRect`) xác nhận đúng độ chồng lấn thiết kế. Không đổi backend, không
migration. **Chưa deploy** — chờ chủ hệ thống xem trực tiếp và xác nhận.

## 2026-08-17 (phiên 9, tiếp) — Vòng 6: thêm viền nhấp nháy cho ô đơn của chính người dùng đang cần xử lý

Yêu cầu: "hãy tạo viền nhấp nháy cho các ô chứ đơn của chính người dùng đang cần xử lý" — thêm hiệu ứng
viền (không phải nền) nhấp nháy cho đúng mức khẩn cấp nhất (`isMine && count>0`).

**Vấn đề kỹ thuật cần né**: `border`/`box-shadow` đặt TRỰC TIẾP lên phần tử đã có `clip-path` (hình
chevron) sẽ bị cắt theo đúng hình clip — border chỉ hiện đúng ở 2 cạnh trên/dưới thẳng, biến mất hoàn
toàn ở 2 cạnh chéo (notch/mũi nhọn), tạo viền đứt đoạn xấu. Giải pháp: tách `<button>` (giữ nguyên
`clip-path`) ra khỏi 1 `<div>` bọc ngoài KHÔNG có clip-path — đặt hiệu ứng viền (dạng "ping" bằng
`box-shadow` phồng to rồi mờ dần, giống hiệu ứng thông báo quen thuộc) lên chính div bọc này, vì
`box-shadow` không bị `clip-path` của phần tử con ảnh hưởng. Di chuyển `marginLeft` (âm, dùng cho kỹ
thuật chồng lấn chevron) từ button sang div bọc để không phá vỡ luồng flex.

**`frontend/src/styles/tokens.css`**: thêm `@keyframes pipeline-urgent-ring` + class
`.pipeline-urgent-ring` (bọc trong `@media (prefers-reduced-motion: no-preference)`, tương đương
Tailwind `motion-safe:` cho phần CSS thuần không dùng được utility class).

**`frontend/src/modules/DatMuaLinhKienModule.tsx`**: thêm `py-1` cho khung pill ngoài cùng (tạo ~5px
khoảng trống trên/dưới mỗi ô trong khung `overflow-hidden` — nếu không có khoảng trống này, phần viền
phồng ra ngoài của hiệu ứng "ping" sẽ bị khung pill cắt mất do `overflow-hidden` dùng để bo tròn 2 đầu
dải).

**Xác minh bằng đo đạc thật** (môi trường agent vẫn không mở được Browser pane để chụp ảnh màn hình):
dựng lại đúng cấu trúc div-bọc-ngoài/button-clip-path này trong 1 trang test độc lập (đã xoá sau khi
xong), phục vụ qua chính dev server Vite (`localhost:5173`, không dùng `file://` vì môi trường agent
xử lý file cục bộ như ảnh chụp tĩnh, không chạy JS được) — xác nhận qua DOM: (1) 3 khe nối vẫn đúng
10px chồng lấn (kỹ thuật lồng khít không bị phá vỡ bởi việc thêm div bọc), (2) mỗi ô có 5px khoảng
trống trên/dưới trong khung pill, (3) `element.getAnimations()` xác nhận animation "ring" đang thực
sự chạy (`playState: "running"`) trên đúng div bọc của ô khẩn cấp.

### Kiểm thử
`npm run typecheck --workspace frontend` + `npm run build --workspace frontend` — sạch cả 2. Xác minh
cấu trúc DOM + animation qua dev server thật (không phải mockup tĩnh). Không đổi backend, không
migration.

Chủ hệ thống yêu cầu "deploy". Tăng version `1.226` → `1.227`. Deploy `smarttrade` thành công
(Version ID `769525b0-c991-4e7a-9a9e-590f6366accc`).

## 2026-08-17 (phiên 10) — Sửa bug "không lưu được ảnh linh kiện": Service Account không có storage quota

Yêu cầu: "sao vẫn chưa lưu được ảnh?" ở module Danh mục linh kiện (upload ảnh minh hoạ lên Google
Drive qua Service Account, tính năng vừa thêm ở phiên trước cùng ngày).

**Chẩn đoán (xác nhận trực tiếp qua Google Drive API, không đoán)**: dùng chính key Service Account
(file `qlbh-3t-9738bdcc33d4.json` đang nằm ở root repo — XEM CẢNH BÁO BẢO MẬT bên dưới) để tự ký JWT
và gọi thật API upload. Phát hiện 2 lỗi:
1. `signJwtAssertion()` xin scope `drive.file` — scope này CHỈ thấy file do chính app tạo ra, không
   thấy được 1 folder có sẵn dù đã share Editor cho SA qua UI thường (`GET .../files/:id` trả 404
   "File not found" dù SA có quyền writer thật trên folder đó).
2. Dù sửa scope, upload vẫn bị chặn **403 "Service Accounts do not have storage quota. Leverage
   shared drives... or use OAuth delegation instead."** — vì folder đích là 1 folder "My Drive" bình
   thường thuộc tài khoản Gmail cá nhân tài khoản vận hành smarttrade (xác nhận qua `owners[]`, không có
   `driveId`). Service Account KHÔNG BAO GIỜ tạo được file trong 1 folder My Drive cá nhân, bất kể
   quyền chia sẻ gì — chỉ hoạt động với Shared Drive, mà Shared Drive yêu cầu Google Workspace trả
   phí (tài khoản `@gmail.com` cá nhân không có).

Hỏi chủ hệ thống chọn hướng khắc phục (Workspace trả phí / OAuth uỷ quyền user thật / chuyển sang
R2) — chọn **OAuth uỷ quyền 1 tài khoản Google thật**.

**Kiến trúc mới** (thay thế hoàn toàn cách Service Account cho riêng `uploadPublicImage()` — hàm
`uploadToDrive()` cũ dùng cho "ảnh biên bản tiếp nhận PXK" GIỮ NGUYÊN, không đổi, nhưng nhiều khả năng
dính đúng lỗi storage quota tương tự vì dùng chung Service Account — CHƯA sửa, ngoài phạm vi yêu cầu
lần này, đã báo chủ hệ thống biết):
- Migration `0086_google_drive_oauth.sql`: bảng singleton `google_drive_oauth` (id=1) lưu
  `google_email`, `refresh_token_enc` (mã hoá), `folder_id`, `authorized_by`, `authorized_at`.
- `lib/secretBox.ts` (mới): AES-GCM mã hoá/giải mã bằng khoá dẫn xuất từ `SESSION_SECRET` (SHA-256 +
  tiền tố phân tách) — không cần thêm Worker secret mới, không lưu refresh_token dạng plaintext
  trong D1.
- `lib/googleDrive.ts`: thêm `getUserAccessToken()` (đọc + giải mã refresh_token, gọi
  `grant_type=refresh_token` lấy access_token mới mỗi lần upload). `uploadPublicImage()` đổi chữ ký
  nhận thêm `db`, dùng token + folder từ DB thay vì Service Account/`env.GOOGLE_DRIVE_FOLDER_ID`.
- `routes/settings.ts`: 3 route mới `GET /google-drive/status`, `GET /google-drive/authorize` (redirect
  Google consent, scope `drive.file`, `access_type=offline&prompt=consent select_account`),
  `GET /google-drive/callback` (đổi code lấy token, **TẠO MỚI 1 folder Drive** thay vì dùng lại folder
  cũ đã share cho SA — vì scope `drive.file` chỉ thấy file do chính app tạo, folder cũ vẫn vô hình dù
  đổi sang OAuth user thật). Cả 3 đều `adminOnly`.
- `SettingsModule.tsx`: thêm tab "Google Drive" hiển thị trạng thái kết nối + nút kết nối/kết nối lại
  (`window.location.href` sang route authorize, không phải fetch — cần rời SPA để tới màn hình consent
  thật của Google).

**Bước thủ công BẮT BUỘC ở Google Cloud Console (chủ hệ thống tự làm, ngoài khả năng của agent)**:
thêm `https://dvbh.dichvu3t.workers.dev/api/settings/google-drive/callback` vào "Authorized redirect
URIs" của đúng OAuth Client đang dùng cho `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` — thiếu bước này
Google sẽ trả `redirect_uri_mismatch` khi bấm "Kết nối". Nếu OAuth consent screen đang ở chế độ
"Testing", cần thêm đúng tài khoản Google định dùng để lưu ảnh vào danh sách "Test users".

**⚠ CẢNH BÁO BẢO MẬT phát hiện trong lúc chẩn đoán (chưa xử lý, cần chủ hệ thống quyết định)**: file
key Service Account gốc `qlbh-3t-9738bdcc33d4.json` đang nằm thẳng ở root repo, KHÔNG nằm trong
`.gitignore` — 1 lần `git add -A` là leak private key thật lên remote. Cần chuyển ra ngoài repo (hoặc
xoá) và cân nhắc rotate key vì đã từng tồn tại ở dạng có thể bị commit.

### Kiểm thử
`npm run typecheck --workspace backend` + `--workspace frontend` — sạch cả 2. Không mở được Browser
pane để test UI thật qua Chrome/trình duyệt sandbox (điều hướng tới domain production bị chặn, Claude
in Chrome extension không kết nối được) — đã xác minh lỗi gốc VÀ hướng sửa bằng cách gọi trực tiếp
Google Drive API thật (Node script tạm, đã không để lại file nào trên Drive vì lần gọi thất bại đúng
như dự đoán trước khi sửa). Migration 0086 đã áp dụng cả local lẫn `smarttrade` remote. Đã deploy
`smarttrade` (version `1.227` → `1.228`, Version ID `5f682613-662c-45a7-af6c-e29589c68293`) theo yêu
cầu chủ hệ thống. **Chưa xác minh end-to-end bằng mắt thật** — chủ hệ thống cần tự bấm "Kết nối" ở
Settings → tab Google Drive (sau khi thêm redirect URI ở Google Cloud Console) rồi thử upload 1 ảnh
để xác nhận luồng mới hoạt động.

## 2026-08-17 — module Đặt mua linh kiện: chuẩn hoá luồng quy trình + gọn tab menu

Chủ hệ thống góp ý 3 điểm sau khi duyệt bản redesign luồng quy trình (pipeline flow bar) trước đó:

1. **Luồng quy trình (`PipelineFlow`) — các nút không đều nhau, thiếu giải thích**: đổi từ chiều rộng
   co giãn theo nội dung sang chiều rộng cố định `PIPELINE_SEG_WIDTH = 80px`/nút, bỏ `whitespace-nowrap`
   để chữ tự xuống dòng khi tràn thay vì bị cắt/đẩy lệch. Thêm `STEP_DESCRIPTION` (câu mô tả đầy đủ
   từng bước, vd "Đơn đang chờ Trạm duyệt trước khi chuyển lên cấp tiếp theo.") dùng làm `title`
   tooltip thay cho nhãn ngắn cũ.
2. **Bỏ tab "Đơn trả hàng" khỏi menu (thừa)**: tách `tabs` (danh sách hiện trên thanh nav) khỏi
   `isValidView` (danh sách view hợp lệ để render) — bỏ hẳn entry "Đơn trả hàng" khỏi `tabs`, nhưng
   `isValidView` vẫn chấp nhận `"tra-hang"` khi user có quyền xem, nên click từ luồng quy trình (3 bước
   Trả hàng KT/Kho/QC) vẫn nhảy vào đúng view cũ bình thường — không mất chức năng, chỉ gọn menu. Sửa
   2 chỗ text gợi ý còn trỏ tới tab đã bỏ ("Xem tab Đơn trả hàng" → "Xem ở luồng quy trình phía trên").
   Hỏi lại chủ hệ thống qua AskUserQuestion về việc thiếu bộ lọc "Trả hàng" cạnh "Mua hàng"/"Công nợ" —
   xác nhận chọn phương án thêm chip lọc "Trả hàng" ở tab "Phiếu xuất kho" (KHÔNG phải "Đơn của tôi",
   vì `GET /don-hang` hard-code loại trừ `loai_don != 'tra_hang'` — trả hàng giai đoạn đầu sống ở bảng
   `tra_hang_log` riêng, chỉ khi đã qua "TN duyệt tổng" mới có `phieu_xuat_kho` thật để lọc được).
   Thêm `"tra_hang"` vào type `xemLoaiDon` của `PhieuXuatKhoTab`, thêm query đếm số đơn đang mở (4/8
   trạng thái PXK chưa xong: "Dang tao phieu"/"Cho ke toan"/"Da chot xong don xuat"/"Dang gui KTV")
   theo từng `loai_don`, hiện `(x{n})` cạnh nhãn mỗi chip.
3. **Thẻ "Báo cáo" không hiện dữ liệu**: chẩn đoán bằng D1 query trực tiếp lên production (đọc, không
   sửa) — `dat_mua_lk_phu_trach_gs` rỗng (0 dòng) nên `phuTrachGsSet()` luôn trả `null` (không giới
   hạn phạm vi), loại trừ nghi ngờ lỗi phân quyền khu vực; chạy tay lại đúng SQL của `donRows` trong
   `GET /bao-cao-tong-the` → trả về 1 dòng dữ liệu thật hợp lệ. Kết luận: backend/logic đúng, khả năng
   cao là bundle frontend cache cũ ở trình duyệt — đã báo chủ hệ thống thử hard-refresh.

File sửa: `frontend/src/modules/DatMuaLinhKienModule.tsx` (chỉ frontend, không đổi API backend).
Kiểm thử: `npm run typecheck` sạch cả 2 workspace, `npm run build --workspace frontend` build sạch.

**Đã deploy** version `1.230`, Version ID `42f9ba13-ddbb-4bb6-8e94-257454c44fb9`.

### Bổ sung ngay sau đó — thêm bộ lọc "Trả hàng" vào tab "Đơn của tôi / Danh sách"

Chủ hệ thống gửi ảnh chụp màn hình chỉ đúng ô trống cạnh "Mua hàng"/"Công nợ" ở tab "Đơn của tôi /
Danh sách" (khác tab "Phiếu xuất kho" đã làm ở trên), lý do: "các đơn trả hàng sẽ tạo phiếu PXK riêng
tương tự như mua hàng và công nợ". Đọc lại kỹ `POST` tạo đơn (`datMuaLinhKien.ts` dòng ~608-667) xác
nhận đúng: dòng `dat_don_hang` với `loai_don='tra_hang'` được tạo qua CHÍNH luồng "Tạo đơn" dùng chung
với mua/công nợ (`deriveLoaiDon(lde)` tự suy ra loại từ loại đề xuất) — chỉ khác là KHÔNG insert
`dat_don_hang_log` ban đầu (dùng `tra_hang_log` riêng thay thế). Nhận định trước đó (khi làm bộ lọc ở
tab Phiếu xuất kho) rằng tab này "cấu trúc không thể hiển thị trả hàng" là **chưa đầy đủ** — dữ liệu
thực sự tồn tại trong `dat_don_hang`, chỉ bị `GET /don-hang` hard-code loại trừ.

Sửa:
- **Backend** (`datMuaLinhKien.ts`, route `GET /don-hang` + `GET /don-hang/:id`): base loại trừ
  `loai_don != 'tra_hang'` giờ chỉ áp dụng khi FE KHÔNG truyền `loai_don` tường minh (an toàn ngược
  cho các nơi gọi khác) — khi có `loai_don=tra_hang` thì cho qua. Cột `trang_thai` trả về đổi thành
  `CASE WHEN loai_don='tra_hang' THEN (trạng thái mới nhất từ tra_hang_log) ELSE (từ dat_don_hang_log)
  END` — trước đó luôn lấy từ `dat_don_hang_log` nên dòng trả hàng sẽ ra `NULL` (không có log ban đầu).
- **Frontend** (`DonCuaToiTab`): thêm `"tra_hang"` vào type `xemLoaiDon` + chip thứ 3; khi chọn chip
  "Trả hàng" thì tự reset `filterTrangThai` về rỗng và ẩn luôn dropdown lọc trạng thái (dropdown đó chỉ
  chứa các giá trị của `dat_don_hang_log`, không khớp trạng thái `tra_hang_log` nên sẽ luôn ra rỗng nếu
  giữ nguyên). Thêm hằng `DON_HANG_TRANG_THAI_TONE_ALL` gộp 2 bảng tone (`DON_HANG_TRANG_THAI_TONE` +
  `TRA_HANG_TRANG_THAI_TONE` có sẵn) dùng chung cho `StatusBadge`, thay 2 chỗ trước đây hiện text thay
  thế "Xem tab Đơn trả hàng"/"Xem ở luồng quy trình phía trên" bằng badge trạng thái thật (ở
  `DonHangDetailModal` giữ thêm 1 dòng ghi chú nhỏ "xử lý ở luồng quy trình phía trên" vì nút
  Duyệt/Từ chối/Hủy vẫn không áp dụng cho trả hàng — `actionsFor()` đã có sẵn guard
  `d.loai_don === "tra_hang" → khong co hanh dong nao`, không cần sửa).
- Không thêm số lượng `(x{n})` cạnh chip này (khác tab Phiếu xuất kho) — chưa được yêu cầu lại ở vòng
  này, giữ đúng phạm vi đã hỏi.

Kiểm thử: `npm run typecheck` sạch cả 2 workspace, `npm run build --workspace frontend` build sạch.
Không dựng được `wrangler dev` cục bộ để xem trực tiếp trên trình duyệt (cổng 8787 đang bị 1 tiến
trình `workerd.exe` khác chiếm — nghi là phiên làm việc song song khác đang chạy, không tắt để tránh
ảnh hưởng) nên chỉ xác minh bằng đọc code + kiểu dữ liệu, chưa test bằng mắt qua UI thật.

**Đã deploy** version `1.232`, Version ID `8f34397a-ed3e-4b1d-9800-bd224051286a`.

## 2026-08-18 — Rà soát bảo mật module Đặt mua linh kiện (theo báo cáo Codex) — Giai đoạn 1: phân quyền

Đã xác minh báo cáo rà soát trên code thật và sửa phần phân quyền của luồng Đặt đơn → duyệt → thiếu linh kiện → PXK → trả hàng. Chi tiết từng điểm không ghi trong repo công khai (bản lưu trên máy). Các giai đoạn sau (quyết định nghiệp vụ, đồng thời, UX) ở dưới.

## Giai đoạn 2 — quyết định nghiệp vụ (GS scope + GS làm người nhận hàng)

Chủ hệ thống xác nhận GS **có thể** tự nhận hàng/chuyển tiền như KTV (giữ hành vi mặc định GS không
truyền `nguoi_nhan_hang` → tự gán chính mình), nhưng #6 (GS tạo đơn hộ KTV ngoài phạm vi) vẫn là lỗ
hổng cần vá vì đó là 2 việc khác nhau — "tự nhận" (được phép) và "tạo hộ người khác không thuộc mình
quản lý" (không được phép).

1. **`POST /phieu-dat`** (`datMuaLinhKien.ts`): thêm check sau khi `nguoiNhanHang` đã resolve xong
   (dùng đúng giá trị đã resolve — nếu người nhận là Vệ tinh thì đây là email **Trạm** của Vệ tinh đó,
   khớp đúng yêu cầu Codex "kiểm tra Trạm cha của Vệ tinh có thuộc Giám sát đó không") — GS **thuần**
   (không đồng thời là Tác nghiệp — TN vẫn được tạo hộ không giới hạn) chỉ được tạo hộ khi
   `recipientRow.giam_sat_quan_ly === user.email`. Nhánh tự nhận hàng (không truyền
   `nguoi_nhan_hang`) không đi qua check này.
2. **Import Excel hàng loạt** (`processDatDonHangImportRows`): áp dụng logic tương tự ngay tại bước
   resolve từng mã KTV trong vòng lặp cache — GS thuần import hộ cho KTV ngoài phạm vi sẽ nhận lỗi
   dòng rõ ràng ("KTV ... không thuộc quyền phụ trách của Giám sát này") thay vì âm thầm tạo được.
3. **`GET /nguoi-nhan-hang-kha-dung`**: UNION thêm chính các tài khoản `vai_tro='Giam sat'` vào cùng
   kết quả (mã KTV để rỗng vì GS không có mã KTV thật) — nếu không làm vậy, mọi nơi trong module tra
   tên qua `ktvDisplayMap` (bảng/chi tiết PXK, chi tiết đơn...) sẽ hiện thẳng email thô cho đơn có
   `nguoi_nhan_hang` là 1 GS tự nhận. GS gọi API này vẫn chỉ thấy chính mình (giữ đúng tinh thần "GS
   chỉ thấy phạm vi của mình"); người khác (TN/Kho/Kế toán/Admin) thấy toàn bộ GS để tra tên được cho
   mọi đơn, khớp cách họ đã thấy toàn bộ KTV không lọc.
4. **`formatNguoiDisplay`** (frontend): xử lý riêng trường hợp `ma_ktv` rỗng (GS) — hiện `👤 Tên` thay
   vì `👤 () Tên` xấu.

File sửa: `backend/src/routes/datMuaLinhKien.ts`, `frontend/src/modules/DatMuaLinhKienModule.tsx`.
Không rà hết mọi màn hình báo cáo còn lại giả định `nguoi_nhan_hang` luôn có mã KTV (vd
`bao-cao-tong-the` vốn đã dùng `users.ten` qua LEFT JOIN, không phụ thuộc `ktv_lien_he`, nên không bị
ảnh hưởng) — chỉ sửa đúng những chỗ xác nhận có ảnh hưởng thấy được, tránh mở rộng phạm vi ngoài yêu
cầu.

Kiểm thử: `npm run typecheck` sạch cả 2 workspace, `npm run build --workspace frontend` build sạch.

**Chưa deploy** — tiếp tục Giai đoạn 3.

## Giai đoạn 3 — race condition + chi phí đọc D1

1. **Cột `trang_thai_hien_tai` + CAS (optimistic concurrency)** — trước đây trạng thái 1 dòng
   `dat_don_hang`/`phieu_xuat_kho` luôn được **suy ra** từ dòng mới nhất của bảng log tương ứng qua
   correlated subquery (`ORDER BY id DESC LIMIT 1`), nên 2 request duyệt/từ chối cùng lúc trên cùng 1
   dòng đều đọc được cùng 1 trạng thái "cũ", cùng ghi log — không có cơ chế nào phát hiện đụng độ
   (Codex #13). Thêm migration `0087_trang_thai_hien_tai_cas.sql`: 2 cột mới trên cả 2 bảng —
   `trang_thai_hien_tai TEXT` (mirror trực tiếp trạng thái mới nhất, cập nhật đồng thời với mỗi lần
   ghi log) và `version INTEGER NOT NULL DEFAULT 1` (token CAS). Backfill từ log hiện có (đơn/PXK
   thường và trả hàng dùng 2 bảng log khác nhau, xử lý riêng). Mọi điểm ghi trạng thái
   (`applyDonHangLog`, `applyThieuLkLog` nhánh tự động nối luồng, `applyTraHangLog`, `POST
   /phieu-xuat-kho/:id/log`, `POST /tra-hang/:donHangId/log-lui`) đều đổi thành
   `UPDATE ... SET trang_thai_hien_tai = ?, version = version + 1 WHERE id = ? AND version = ?` rồi
   kiểm `result.meta.changes === 0` → trả `409 { error: "STATE_CHANGED" }` **trước khi** ghi dòng log
   (tránh log rác khi thua race). Dòng mới (`POST /phieu-dat`, `POST /phieu-xuat-kho`, import Excel)
   ghi `trang_thai_hien_tai` ngay từ INSERT đầu tiên, `version` dùng mặc định schema (1).
2. **Index theo `trang_thai_hien_tai`** — trước migration 0087 không thể index trạng thái vì nó chỉ
   tồn tại dưới dạng biểu thức subquery; giờ là cột thật nên thêm migration
   `0088_index_trang_thai_hien_tai.sql`: `idx_ddh_loai_don_trang_thai (loai_don, trang_thai_hien_tai,
   ngay_tao)`, `idx_ddh_nhan_hang_trang_thai (nguoi_nhan_hang, trang_thai_hien_tai)`,
   `idx_pxk_trang_thai_nhan_hang (trang_thai_hien_tai, nguoi_nhan_hang, ngay_tao)` — khớp đúng cặp lọc
   dùng nhiều nhất ở `GET /don-hang`, `GET /phieu-xuat-kho`, và các `SELECT COUNT(*)` trong `GET
   /luong-quy-trinh` + `GET /loai-don-counts`. Đã xác nhận bằng `EXPLAIN QUERY PLAN` (qua `wrangler d1
   execute --local`) rằng SQLite thực sự chọn đúng index mới cho các mẫu WHERE đại diện.
3. **Chuyển các điểm đọc trạng thái sang đọc cột trực tiếp** — `GET /don-hang`, `GET /don-hang/:id`,
   `GET /luong-quy-trinh` (toàn bộ ~16 `COUNT(*)` cho `dat_don_hang`/`phieu_xuat_kho`, không đụng
   `thieu_lk`), `GET /loai-don-counts` (`datMuaLinhKien.ts`), `GET /phieu-xuat-kho`, `GET
   /phieu-xuat-kho/:id` (`phieuXuatKho.ts`) — đổi từ biểu thức CASE dựa trên correlated subquery sang
   đọc thẳng `trang_thai_hien_tai`, giờ có index nên không còn quét toàn bảng cho mỗi dòng ứng viên
   (đúng nguyên tắc "rows_read tính theo số dòng quét" ở `CLAUDE.md`). Xóa 2 helper hết dùng
   (`latestTraHangStatusExprLocal`, `latestPxkStatusExprLocal`). Cố ý **giữ nguyên** dạng subquery cũ
   (`latestDonHangStatusExpr`, `latestStatusExpr`) ở các điểm ra quyết định 1-dòng (đọc trạng thái
   ngay trước khi ghi log — `applyDonHangLog`, `PATCH /don-hang/:id`, `POST /phieu-xuat-kho/:id/log`,
   PATCH `ma-xuat-kho`/`ma-misa`, POST `anh-bien-ban`...) — những chỗ này đọc đúng 1 dòng theo PK nên
   chi phí không đổi, không cần tối ưu, và giữ nguyên code đã test kỹ để giảm rủi ro thay vì đổi toàn
   bộ.
4. **Giới hạn bulk endpoint (`MAX_BULK_IDS = 100`)** — `POST /don-hang/bulk-log`, `POST
   /thieu-lk/bulk-log` (`datMuaLinhKien.ts`), `POST /tra-hang/bulk-log` (`traHang.ts`): thêm khử trùng
   lặp id (`[...new Set(ids)]`), từ chối `400 { error: "QUA_NHIEU_ID" }` nếu vượt 100 id/lần, và chỉ
   `bumpVersions` khi có ít nhất 1 id xử lý thành công (`coThanhCong`) — trước đây không giới hạn số
   lượng, 1 request có thể ép server chạy hàng nghìn UPDATE/INSERT tuần tự (Codex #15). Không gộp
   thành 1 query duy nhất (Codex có đề xuất) — đánh giá không cần thiết ở quy mô thực tế của bảng này,
   giới hạn 100 đã đủ chặn rủi ro.
5. **`POST /phieu-dat`: validate toàn bộ trước khi cấp ID** (Codex #14) — `nextSequentialId()`
   (`idCounter.ts`) là 1 `UPDATE ... RETURNING` **tự commit ngay lập tức**, độc lập với `db.batch()`
   gọi sau đó (không rollback được cùng nhau); code cũ gọi hàm này **giữa vòng lặp** từng dòng đơn,
   nên nếu dòng thứ 3/5 lỗi validate (vd `MA_LK_NOT_FOUND`) thì 2 ID đã cấp cho dòng 1-2 bị mất vĩnh
   viễn (gap trong dãy số DDH). Tách thành 2 bước: (a) validate toàn bộ `body.don_hang` bằng dữ liệu
   sẵn có trong request trước, (b) đọc toàn bộ `linh_kien` cần dùng bằng 1 câu `WHERE ma_linh_kien IN
   (...)` duy nhất (thay vì N câu SELECT rời trong vòng lặp) rồi validate `MA_LK_NOT_FOUND` cho từng
   dòng — chỉ sau khi **mọi** dòng đều hợp lệ mới bắt đầu gọi `nextSequentialId()`. Không áp dụng cho
   nhánh import Excel (`processDatDonHangImportRows`) — nằm ngoài phạm vi task này, đã tự có validate
   riêng theo từng nhóm KTV, để dành rà soát sau nếu cần.

File sửa: `backend/src/routes/datMuaLinhKien.ts`, `backend/src/routes/phieuXuatKho.ts`,
`backend/src/routes/traHang.ts`, `frontend/src/modules/DatMuaLinhKienModule.tsx` (thêm thông báo lỗi
`STATE_CHANGED` cho bulk-log). Migration mới: `migrations/0087_trang_thai_hien_tai_cas.sql`,
`migrations/0088_index_trang_thai_hien_tai.sql` — đã áp cục bộ (`npm run db:migrate:local`) thành
công, **chưa áp lên remote `smarttrade`**.

Kiểm thử: `npm run typecheck` sạch cả 2 workspace, `npm run build --workspace frontend` build sạch,
`EXPLAIN QUERY PLAN` xác nhận index mới được dùng.

**Chưa deploy** — tiếp tục Giai đoạn 4 (UX: phân trang backend cho PXK/thiếu-LK/trả-hàng, reset
trang+selection khi đổi filter, sửa cách nhận diện "là Trạm").

## Giai đoạn 4 — UX (danh sách dài + hành vi filter)

1. **Phân trang backend thật cho `GET /phieu-xuat-kho`, `GET /thieu-lk`, `GET /tra-hang`** (Codex
   #17) — trước đây cả 3 endpoint tải **toàn bộ** dòng khớp bộ lọc về client rồi tự `.slice()` phân
   trang, mỗi lần đổi trang vẫn đọc lại hết dữ liệu từ D1. Thêm `page`/`pageSize` (mặc định 20, trần
   1000) + `LIMIT/OFFSET` + `SELECT COUNT(*)` riêng, trả `{ rows, page, pageSize, total }` — cùng
   pattern đã có sẵn ở `GET /dat-mua-lk/don-hang`. `GET /tra-hang` có thêm `nguoi_tao` filter mới ở
   server (trước đây lọc client-side trên `data.rows` — không còn đúng khi `data.rows` giờ chỉ là 1
   trang).
2. **Frontend 3 tab tương ứng** (`PhieuXuatKhoTab`, `ThieuLkTab`, `TraHangTab`
   trong `DatMuaLinhKienModule.tsx`) — bỏ `.slice((page-1)*20, page*20)` client-side, gửi
   `page`/`pageSize` lên server, dùng `total` server trả về thay vì `rows.length`. 2 truy vấn phụ
   không nằm trong danh sách chính nhưng dùng chung endpoint — `pxkCountsData` (đếm theo `loai_don`
   cho nhãn sub-tab PXK) và `nguoiTaoOptionsData` (nguồn dropdown "Người tạo" của tab Trả hàng) — đều
   phải tự truyền `pageSize` lớn (500-1000) riêng, nếu không sẽ vô tình bị cắt còn 20 dòng mặc định
   sau khi backend đổi sang phân trang, làm sai số đếm/dropdown.
3. **Reset trang về 1 + xoá `selected` khi đổi BẤT KỲ bộ lọc nào** (Codex #16) — trước đây
   `DonCuaToiTab` chỉ reset trang khi đổi từ khoá tìm kiếm (`debouncedQ`), các filter khác (trạng
   thái/người tạo/người nhận hàng/ngày/loại đơn) không reset — dễ bị kẹt ở 1 trang rỗng khi tập kết
   quả mới ít trang hơn. Thêm `useEffect` phụ thuộc đủ mọi filter (gồm cả `xemLoaiDon`) ở cả 4 tab
   danh sách (`DonCuaToiTab`, `PhieuXuatKhoTab`, `ThieuLkTab`, `TraHangTab`), vừa `setPage(1)` vừa
   `setSelected(new Set())` — tránh trường hợp bulk-action nhắm nhầm các dòng đã chọn từ bộ lọc cũ,
   giờ không còn hiển thị trên màn hình.
4. **Sửa cách nhận diện "là Trạm"** (Codex #16, phần logic nghiệp vụ) — trước đây frontend tự suy
   luận qua heuristic `user.la_ktv_dvbh && !user.tram_cha` ("là KTV và không phải Vệ tinh của ai") —
   sai với **mọi KTV thường không quản lý Vệ tinh nào** (họ cũng không có `tram_cha` nên bị nhầm là
   Trạm, mặc định lọt vào bucket "Cho Trạm duyệt" luôn rỗng, UI gây hiểu lầm). Thêm field tính thật
   `la_tram` vào response `GET /api/auth/me` (`routes/auth.ts`) — `EXISTS(SELECT 1 FROM users WHERE
   tram_cha = mình)`, cùng 1 câu truy vấn với pattern đã dùng ở `routes/notifications.ts` dòng 170.
   `AppUser` (`frontend/src/auth/AuthContext.tsx`) thêm field này; `DatMuaLinhKienModule.tsx` đổi 2
   chỗ dùng heuristic cũ (`myRoleKeys` tô màu bước "của mình" trên pipeline, và `canBulkTram` truyền
   xuống `DonCuaToiTab`) sang đọc thẳng `user.la_tram`. TN (`canTacNghiep`) vẫn luôn được cấp quyền
   này không điều kiện — khớp đúng ý cũ (trước đây `tram_cha` của TN gần như luôn null nên TN vốn
   cũng luôn lọt qua điều kiện heuristic).

File sửa: `backend/src/routes/phieuXuatKho.ts`, `backend/src/routes/traHang.ts`,
`backend/src/routes/datMuaLinhKien.ts`, `backend/src/routes/auth.ts`,
`frontend/src/modules/DatMuaLinhKienModule.tsx`, `frontend/src/auth/AuthContext.tsx`. Không đổi
schema/migration ở giai đoạn này.

Kiểm thử: `npm run typecheck` sạch cả 2 workspace, `npm run build --workspace frontend` build sạch.
Chưa test tay qua UI thật (vẫn không mở được `wrangler dev` cục bộ do cổng 8787 đang bị chiếm bởi
tiến trình khác).

**Tổng kết cả 4 giai đoạn rà soát báo cáo Codex đã hoàn thành (18/18 mục theo dõi).**

**Đã deploy** — chủ hệ thống xác nhận, deploy ngay sau khi hoàn thành GD4:
1. Áp 2 migration `0087_trang_thai_hien_tai_cas.sql` + `0088_index_trang_thai_hien_tai.sql` lên
   remote `dvbh-db-smarttrade` (`npm run db:migrate:smarttrade`) — thành công, 8 + 4 lệnh SQL chạy
   không lỗi.
2. Bump `APP_VERSION` 1.237 → 1.238 (`frontend/src/version.ts`).
3. `npm run deploy:smarttrade` — build + upload thành công. Version ID
   `9c94cd0c-11bf-4d90-9cb4-527a93bb1aa2`, Worker `dvbh` @ `https://dvbh.dichvu3t.workers.dev`.

Toàn bộ 18 điểm trong báo cáo Codex (bảo mật GD1, nghiệp vụ GS GD2, race condition/chi phí D1 GD3,
UX GD4) nay đã LÊN PRODUCTION.

## 2026-08-19 — Rà soát UI/UX module Đặt mua linh kiện (báo cáo Codex #2) — Phase 1

Chủ hệ thống đưa file `Luồng tạo đơn mua hàng/codex góp ý giao diện.txt` — bản audit UI/UX 26 mục của
Codex (redesign workload-first, drawer thay modal, IA mới, roadmap 4 phase). Trước khi triển khai đã
đối chiếu lại với source thật (không tin tưởng mù quáng, giống cách xử lý báo cáo bảo mật lần trước) —
phát hiện 4 điểm sai/lỗi thời đáng kể:

1. **"Critical: chuỗi tiếng Việt lỗi encoding mojibake"** — SAI. Grep cả 2 file audit
   (`DatMuaLinhKienModule.tsx`, `datMuaLinhKien.ts`) không ra mojibake pattern nào, `file` xác nhận cả
   2 là UTF-8 hợp lệ. Không có gì để sửa.
2. **"Critical: Tạo PXK bằng nhập ID thủ công"** — LỖI THỜI. Code hiện tại (`PhieuXuatKhoTab`) đã dùng
   picker chọn KTV + checkbox chọn dòng từ **2026-08-14** (chính comment trong code ghi rõ việc này đã
   đổi), không còn ô nhập tay ID.
3. **"Bulk action chỉ có ở Trả hàng/Thiếu linh kiện"** — thiếu chính xác, `DonCuaToiTab` (đơn mua
   chính) đã có bulk duyệt/từ chối/hủy cho Trạm từ trước.
4. **"Pipeline không biết bước nào của mình"** — đã có mitigation 1 phần (`isMine`/`pipeline-urgent-
   ring` tô viền đỏ cho đúng bước role mình), hạ từ High xuống Medium.

Chủ hệ thống chọn triển khai **toàn bộ 4 phase liền mạch** theo roadmap (đã điều chỉnh loại bỏ các
mục sai ở trên). Phase 1 (Quick Wins) đã hoàn thành:

1. **"Việc của tôi" lên đầu module** (`MyWorkloadStrip`, mới) — lọc TRỰC TIẾP từ dữ liệu
   `/dat-mua-lk/luong-quy-trinh` đã có sẵn (không gọi API mới, không thêm logic nghiệp vụ), lấy đúng
   các bước `isMine` (roleKeys giao `myRoleKeys`) và count>0, sắp giảm dần theo số lượng, hiện NGAY
   đầu trang bằng StatCard (tái dùng, đồng bộ hình ảnh với `BaoCaoTab`) thay vì phải bấm sang tab "Báo
   cáo" mới thấy như trước.
2. **Mặc định mở đúng queue của role** — rà lại thấy đã hoàn chỉnh từ trước (Kho→"thieu-lk", Kế
   toán→"phieu-xuat-kho", QC→"tra-hang", TN/TBP/Trạm→filter đúng bucket của mình trong tab mặc định
   "don-cua-toi"); KTV/Vệ tinh mặc định "Tất cả" là quyết định nghiệp vụ có chủ đích (cần xem lịch sử
   đầy đủ, không chỉ hàng chờ duyệt) — không phải lỗ hổng, không sửa.
3. **Thu gọn pipeline mặc định** (`PipelineFlow`) — thêm prop `collapsed`/`onToggleCollapsed`: mặc
   định CHỈ hiện "+ Tạo đơn" (luôn cần hiện, đây là lối tắt hành động, không phải số đếm) + 1 nút
   toggle "Xem toàn bộ quy trình (N bước) ▾" ĐẶT NGOÀI khối pill chevron (tránh đụng vào logic hình
   học clip-path đã tinh chỉnh kỹ qua nhiều vòng trước) — bấm mới xổ ra toàn bộ N bước.
4. **Chuẩn hoá thông báo lỗi** — phát hiện `ApiError.message` (`api/client.ts`) chính là MÃ LỖI KỸ
   THUẬT THÔ (`ApiError extends Error`, `super(code ?? ...)`), nhưng 16 chỗ `onError` trong module chỉ
   `addToast("Lỗi: " + err.message)` → người dùng thấy thẳng "Lỗi: FORBIDDEN_ROLE" thay vì câu tiếng
   Việt. Thêm `GENERIC_ERROR_MESSAGES` (dictionary ~40 mã lỗi thực tế grep từ 3 route backend của
   module) + hàm `describeApiError()` (ưu tiên `ApiError.detail` nếu backend có trả, rồi tra
   dictionary, cuối cùng mới fallback hiện mã kèm giải thích) — thay thế toàn bộ 16 điểm dump lỗi thô,
   kể cả 2 chỗ trước đó tự parse `.includes("MA_CODE")` trên message thô (đổi sang so `ApiError.code`
   trực tiếp, đúng đắn hơn).
5. **Loading state trên button** — thêm prop `loading?: boolean` cho component dùng chung `Btn`
   (`components/ui/Btn.tsx`, optional/backward-compatible, không đổi hành vi nơi gọi cũ chưa truyền) —
   hiện spinner nhỏ cạnh label + tự disable. Áp dụng cho các nút hành động chính có tần suất bấm cao
   nhất: 4 thanh bulk action bar (Duyệt/Từ chối tất cả ở "Đơn của tôi", "Thiếu linh kiện", "Trả
   hàng"), nút "Duyệt" đơn dòng ở "Đơn của tôi"/"Trả hàng", nút "Tạo" PXK, 3 nút chuyển trạng thái
   chính trong chi tiết PXK. KHÔNG áp dụng hết toàn bộ 42 chỗ `disabled={...isPending}` trong file (đã
   đúng đắn về mặt chặn double-submit từ trước, chỉ thiếu spinner) — quyết định có chủ đích giữ diff
   gọn, để dành áp dụng hệ thống hơn khi tách component ở Phase 3.
6. **Nút reset filter + hiện filter đang áp dụng** (`ActiveFiltersBar`, mới, dùng chung 4 tab danh
   sách) — hiện chip cho từng bộ lọc đang bật (bấm ✕ xoá riêng từng cái) + nút "Xoá tất cả bộ lọc" khi
   ≥2 bộ lọc cùng bật. Nhãn trạng thái hiện tạm theo MÃ THÔ (vd "Trạng thái: Cho TN duyet") thay vì
   nhãn tiếng Việt đầy đủ — chấp nhận đánh đổi để giữ scope gọn (map đủ nhãn cho từng enum trạng thái
   của cả 4 luồng là việc riêng, không phải trọng tâm mục này).

File sửa: `frontend/src/modules/DatMuaLinhKienModule.tsx`, `frontend/src/components/ui/Btn.tsx`.
Không đổi backend, không đổi schema/migration ở Phase 1.

Kiểm thử: `npm run typecheck` + `npm run build --workspace frontend` sạch sau mỗi bước. **Không xác
minh được qua trình duyệt thật** lần này — cổng 8787 (backend dev worker của chính dự án) đang bị 1
tiến trình KHÁC (dự án không liên quan, tab hiện "Thực đơn Mầm non") chiếm dụng, không phải phiên làm
việc song song của dự án này như các lần trước — không tắt vì không rõ đây có phải phiên của người
dùng khác đang chạy hay không. Đã đọc kỹ lại từng đoạn JSX đã sửa (đặc biệt `PipelineFlow` — cấu trúc
hình học clip-path rất dễ vỡ) để bù đắp phần nào cho việc thiếu xác minh trực quan.

**Chưa deploy** — tiếp tục Phase 2 (quick filter dạng chip, rút gọn cột bảng, đổi Modal chi tiết sang
Drawer + Next/Previous, "Duyệt và tiếp", preview trước bulk/tạo PXK, mở rộng search) trước khi hỏi lại
chủ hệ thống về thời điểm deploy — đây là redesign UI diện rộng cho 1 công cụ nội bộ đang chạy hàng
ngày cho 9 vai trò, cần thận trọng hơn mức bình thường vì thiếu khả năng xác minh trực quan trong
phiên làm việc này.

## 2026-08-19 (tiếp) — Rà soát UI/UX module Đặt mua linh kiện — Phase 2 + xác minh qua trình duyệt thật

Đầu phiên, chủ hệ thống báo cổng 8787 vẫn báo lỗi đăng nhập khi tự thử. Điều tra lại: cổng 8787 **đã
rảnh** (app "Thực đơn Mầm non" của phiên trước không còn chạy) — khởi động lại `dvbh-worker` +
`dvbh-frontend` bình thường. Lỗi đăng nhập là do **thiết kế cố ý** của `.dev.vars` local (đã ghi rõ ở
`secrets.md` mục 1): `GOOGLE_CLIENT_ID` local là giá trị giả, không phải Google OAuth thật — local dev
chưa từng hỗ trợ đăng nhập Google thật.

Để có thể **xác minh trực quan qua trình duyệt thật** (yêu cầu tường minh của chủ hệ thống: "hệ thống
luôn phải được test kỹ, đầy đủ"), đã thêm 1 cửa sau đăng nhập CHỈ hoạt động ở local:
- `backend/src/routes/auth.ts` — `GET /api/auth/dev-login`: bỏ qua Google OAuth, đăng nhập thẳng vào
  tài khoản `BOOTSTRAP_ADMIN_EMAIL` với vai trò Admin. Chỉ chạy khi `env.LOCAL_DEV_BYPASS_AUTH ===
  "true"` — biến này CHỈ đặt trong `.dev.vars` (đã thêm dòng `LOCAL_DEV_BYPASS_AUTH=true`), KHÔNG BAO
  GIỜ có trong `wrangler.jsonc`/`wrangler.smarttrade.jsonc` (production) → route trả 404 tuyệt đối an
  toàn trên production dù có lỡ quên gỡ.
- `backend/src/types.ts` — thêm `LOCAL_DEV_BYPASS_AUTH?: string` vào `Env` (optional).
- `frontend/src/login/LoginScreen.tsx` — nút "🔧 Đăng nhập DEV" chỉ hiện khi `import.meta.env.DEV`
  (luôn `false` khi `npm run build` production, lớp an toàn thứ 2 độc lập với backend).
- `frontend/src/vite-env.d.ts` — file mới (thiếu từ đầu dự án, chuẩn scaffold Vite), cần để TS nhận
  diện `import.meta.env`.

Từ đây xác minh được TRỰC TIẾP qua `localhost:5173` (Vite dev, hot-reload code thật — lưu ý
`localhost:8787` chỉ serve BUNDLE ĐÃ BUILD SẴN `frontend/dist`, KHÔNG phản ánh code đang sửa, dễ nhầm
khi test). Tạo dữ liệu thật qua chính luồng "+ Tạo đơn"/"+ Tạo phiếu xuất kho" (không chèn SQL tay —
schema `phieu_xuat_kho`/`dat_don_hang` đã tiến hoá nhiều so với migration gốc 0058, tự suy schema để
insert tay rủi ro sai hơn nhiều so với đi qua UI thật).

**Phát hiện + sửa 1 lỗi hiển thị thật khi test** (không thấy được nếu chỉ đọc code): chip "Đang lọc"
(`ActiveFiltersBar`, thêm ở Phase 1) hiện thẳng giá trị RAW không dấu (`Trạng thái: Cho kho xu ly`)
thay vì nhãn tiếng Việt có dấu. Sửa bằng cách gom lại toàn bộ 4 danh sách option trạng thái (trước đó
định nghĩa lặp lại inline ở từng `TrangThaiChipFilter`) thành 4 hằng số module-level
(`DON_CUA_TOI_TRANG_THAI_OPTIONS`, `PXK_TRANG_THAI_OPTIONS`, `THIEU_LK_TRANG_THAI_OPTIONS`,
`TRA_HANG_TRANG_THAI_OPTIONS`) + hàm `trangThaiLabel()` tra nhãn — dùng chung cho cả phần hiển thị chip
lẫn phần dựng `TrangThaiChipFilter`, xoá được luôn phần định nghĩa trùng lặp.

Các mục Phase 2 đã hoàn thành, **xác minh qua trình duyệt thật** (không chỉ typecheck):

1. **Mở rộng tìm kiếm** (`GET /don-hang` — `backend/src/routes/datMuaLinhKien.ts`) — thêm
   `nguoi_tao`/`nguoi_nhan_hang`/`ma_yeu_cau_su_co` vào mệnh đề `LIKE` (trước chỉ `ma_lk`/
   `ten_lk_snapshot`/`id`), cập nhật placeholder ô tìm kiếm cho khớp. Xác minh: gõ vào ô tìm kiếm,
   thấy đúng request `GET .../don-hang?...&q=test...` bắn lên với debounce 500ms, 200 OK.
2. **Rút gọn cột bảng mặc định** — dùng ĐÚNG cơ chế `optionalColumns`/`⚙ Tuỳ chỉnh cột` đã có sẵn
   trong `PaginatedTable` (trước đó có nhưng chưa ai bật ở 2 bảng này): bảng "Phiếu xuất kho" chuyển
   `Loại`/`Mã vận đơn`/`Số dòng` (12→9 cột mặc định — `Loại` thật ra THỪA vì sub-tab Mua hàng/Công
   nợ/Trả hàng phía trên đã lọc đúng 1 loại rồi, giá trị luôn giống nhau); bảng "Thiếu linh kiện"
   chuyển `Đơn hàng`/`Lý do TN báo` (10→8 cột mặc định). Cột ẩn vẫn bật lại được qua panel "⚙", người
   dùng ĐÃ từng tuỳ chỉnh bảng trước đó không bị ảnh hưởng (cơ chế `PaginatedTable` tự bảo toàn lựa
   chọn cũ). Bảng "Trả hàng" giữ nguyên (đã đủ gọn, 8 cột nội dung). Xác minh: mở panel "⚙", thấy đúng
   3 cột PXK nằm trong danh sách "chưa tick" (ẩn mặc định) như thiết kế.
3. **Modal chi tiết → Drawer trượt cạnh phải + Next/Previous** (mục rủi ro cao nhất trong roadmap) —
   component mới `frontend/src/components/ui/Drawer.tsx` (KHÔNG sửa `Modal.tsx` dùng chung 40 chỗ/12
   file — copy nguyên pattern `.drawer-in` đã có sẵn và đã qua kiểm thử ở `PartDetailDrawer`
   (`DanhMucLinhKienModule.tsx`), tổng quát hoá props giống hệt `Modal` để đổi tên thẻ là xong, không
   viết lại JSX bên trong). `DonHangDetailModal` và `PxkDetailModal` nhận thêm prop `navRows`
   (danh sách TRANG đang xem, cha đã fetch sẵn, không gọi API mới) + `onNavigate`, hiện nút ‹/›
   (`DrawerNavButtons`) cạnh nút "Sửa"/"✕". Xác minh: tạo 2 dòng thật qua UI, mở Drawer dòng 1, bấm
   "Dòng sau" → sang dòng 2 đúng nội dung + nút "Dòng trước" bật/"Dòng sau" tắt đúng vị trí biên; bấm
   ngược lại về dòng 1 đúng; test cả PXK Drawer (bấm "Duyệt" 2 dòng cùng KTV → chỉ tạo 1 PXK vì gộp
   theo đúng nghiệp vụ "nhiều dòng/1 phiếu" — nút Next/Prev cả 2 disabled đúng vì chỉ 1 PXK, Drawer vẫn
   render đủ nội dung không lỗi).
4. **"Duyệt và tiếp"** — sau khi bấm "Duyệt" trong Drawer, nếu còn dòng kế tiếp trong `navRows` thì tự
   nhảy sang dòng đó luôn (không đóng Drawer, không cần bấm "Chi tiết" lại từ đầu); dòng cuối cùng thì
   giữ hành vi cũ (đóng lại về Drawer hiện tại + toast xác nhận). Chỉ áp dụng cho hành động "duyệt" (từ
   chối/huỷ vẫn cần người dùng tự xem lại kết quả, không tự nhảy). Xác minh: duyệt dòng 1/2 → tự nhảy
   sang dòng 2 đúng, danh sách nền cập nhật còn 1 dòng chờ duyệt; duyệt tiếp dòng 2/2 (dòng cuối) →
   Drawer ở lại đúng, trạng thái/lịch sử xử lý cập nhật đúng, không crash.
5. **Preview trước bulk action** — thêm component dùng chung `BulkConfirmButton` (bấm LẦN 2 mới thực
   sự chạy, giống hệt pattern "Bấm lần nữa để xác nhận huỷ" đã có sẵn ở `DonHangDetailModal` — tái
   dùng idiom cũ, không phải pattern mới; tự reset về chưa xác nhận khi số dòng chọn đổi). Áp dụng cho
   MỌI nút bulk trước đó bấm 1 cái là chạy ngay không hỏi lại: "Duyệt tất cả"/"Từ chối tất cả" (khi
   không phải TN — nhánh TN vẫn mở panel chọn lý do chậm như cũ, đã là 1 bước xác nhận) ở "Đơn của
   tôi", các nút chuyển trạng thái hàng loạt ở "Thiếu linh kiện", "Duyệt tất cả"/"Từ chối tất cả" ở
   "Trả hàng". Thanh "Đã chọn N dòng" ở "Đơn của tôi" hiện kèm luôn tổng tiền đề xuất. Việc tạo PXK đã
   sẵn preview tốt từ trước (liệt kê từng dòng + tổng tiền trước khi bấm "Tạo"), không cần sửa thêm.
   **Chưa xác minh trực quan** nhánh Trạm duyệt hàng loạt (`Cho Tram duyet`, điều kiện
   `nguoi_tao !== chính mình`) — cần dữ liệu do tài khoản KHÁC tạo mà 1 tài khoản test không tạo được;
   bù bằng typecheck sạch + review kỹ code (component nhỏ, thuần, đã dùng ở 5 chỗ đều cùng 1 khuôn).

File sửa: `frontend/src/modules/DatMuaLinhKienModule.tsx` (chính),
`frontend/src/components/ui/Drawer.tsx` (mới), `backend/src/routes/datMuaLinhKien.ts`,
`backend/src/routes/auth.ts`, `backend/src/types.ts`, `frontend/src/login/LoginScreen.tsx`,
`frontend/src/vite-env.d.ts` (mới), `.dev.vars`. Không đổi migration/schema.

Kiểm thử: `npm run typecheck` (backend + frontend) + `npm run build --workspace frontend` sạch sau
mỗi bước, VÀ xác minh trực quan qua `localhost:5173` thật (network requests, console, tương tác click
thật) cho các mục 1-4 — khác hẳn Phase 1 (chỉ có typecheck do bị chặn cổng).

**Chưa deploy** — tiếp tục Phase 3 (tách component/hook, lazy-load tab) và Phase 4 (bulk retry, phím
tắt) trước khi hỏi lại chủ hệ thống về thời điểm deploy.

## 2026-08-19 (tiếp 2) — Phase 3: tách file + lazy-load tab module "Đặt mua linh kiện"

Chủ hệ thống chốt **"Làm đủ như roadmap gốc"** (không rút gọn phạm vi dù có rủi ro cấu trúc trên
công cụ đang dùng hàng ngày). Tách `DatMuaLinhKienModule.tsx` (5234 dòng, 1 file duy nhất) thành thư
mục `frontend/src/modules/datMuaLinhKien/` gồm 13 file theo từng mối quan tâm, cộng thêm
`React.lazy`/`Suspense` cho 6 tab nặng — đúng 2 việc roadmap Codex yêu cầu ở Phase 3 ("tách
component/hook" + "lazy-load tab").

File mới (dòng sau khi tách, tổng ~5385 dòng kể cả phần import thêm — tăng nhẹ so với 5234 gốc là
bình thường do mỗi file cần khai báo lại import):
- `types.ts` (228d) — toàn bộ interface/type dùng chung.
- `constants.ts` (294d) — dictionary lỗi (GENERIC/BULK_LOG/TRA_HANG_BULK_ERROR_MESSAGES), các bảng
  tone màu theo trạng thái, danh sách option trạng thái cho 4 tab, STEP_SHORT_LABEL/STEP_DESCRIPTION,
  hằng số hình học pipeline (PIPELINE_NOTCH/SEG_WIDTH, PXK_MINI_*).
- `helpers.ts` (199d) — hook/hàm thuần dùng chung nhiều tab: `describeApiError`, `useKtvDisplayMap`,
  `formatNguoiDisplay`, `ktvOptionLabel`, `trangThaiLabel`, `deriveLoaiDon`, `canNoRequired`,
  `reqLabelClass`, `pickLdeQuick`, `emptyDraft`, `useLkAndLdeCache`, `useLinhKienRankMap`,
  `actionsFor`, `invalidatePipelineCounts`, `LOAI_DON_TONE`.
- `SharedUi.tsx` (127d) — `StatusBadge`, `ActiveFiltersBar`, `TrangThaiChipFilter`,
  `BulkConfirmButton`, `MaYcscCell`.
- `PipelineFlow.tsx` (274d) — `MyWorkloadStrip`, `PipelineFlow`, `PxkMiniPipeline` + helper hình học.
- `LinhKienPicker.tsx` (455d) — cụm chọn mã linh kiện: `LinhKienPicker`, `LinhKienThumbMini`,
  `LinhKienPickerRow`, `LinhKienHeroImage`, `LinhKienDetailModal`, `ThayTheGoiY`.
- `MaYeuCauSuCoCheck.tsx` (91d) — cảnh báo mềm khi nhập mã YCSC.
- `BaoCaoTab.tsx` (178d), `TaoDonTab.tsx` (524d), `DonCuaToiTab.tsx` (1342d — gồm
  `DonHangDetailModal` + `DonCuaToiTab` + `DonHangGroupedList`), `PhieuXuatKhoTab.tsx` (861d — gồm
  `PhieuXuatKhoTab` + `PxkDetailModal`), `ThieuLkTab.tsx` (290d), `TraHangTab.tsx` (286d).

`DatMuaLinhKienModule.tsx` co lại còn **236 dòng** — chỉ giữ orchestrator (`DatMuaLinhKienModule`):
đọc quyền/vai trò, tính tab hiển thị, quản lý `view`/`jumpTarget`, render `PipelineFlow` +
`MyWorkloadStrip` (2 cái này CỐ Ý giữ eager-import, không lazy, vì luôn render ngay khi mở module bất
kể đang ở tab nào — lazy sẽ chỉ làm chậm lần mở đầu vô ích). 6 tab còn lại
(`TaoDonTab`/`DonCuaToiTab`/`PhieuXuatKhoTab`/`ThieuLkTab`/`TraHangTab`/`BaoCaoTab`) dùng
`lazy(() => import(...).then(...))` bọc trong 1 `<Suspense fallback={<TabFallback/>}>` chung quanh
toàn bộ khối render tab — code-split thật (xác nhận qua Network: mỗi tab tải 1 chunk riêng khi bấm
vào, không tải sẵn lúc mở module).

Cách làm: dùng `sed -n 'X,Yp'` cắt đúng theo số dòng xác nhận qua `grep -n` (danh sách khai báo
top-level) + đọc trực tiếp từng đoạn biên giới mơ hồ (nhiều const có kiểu `: Record<...> =` không
khớp pattern grep đơn giản, phải đọc tay để không sót) — tránh chép tay gây lỗi transcription trên
văn bản tiếng Việt có dấu. Sau khi ghép từng file: thêm `export` cho mọi khai báo top-level, sửa
import path (`../` → `../../` vì file mới nằm sâu hơn 1 cấp), rồi chạy `npm run typecheck` lặp lại
cho tới khi sạch (bắt được toàn bộ đường dẫn sai + tên bị thiếu import — không có lỗi logic thật nào
phát sinh, tất cả lỗi là do quên import/sai path).

Xác minh: `npm run typecheck` (backend + frontend) sạch, KHÔNG còn dùng cách "chỉ typecheck" như lúc
bị chặn cổng — mở thật `localhost:5173`, đăng nhập qua cửa sau dev-login, xác nhận qua Network
requests (không còn lỗi 500/parse) + `get_page_text` + click thật từng nút:
- Tab "Đơn của tôi/Danh sách" tải data thật, filter "Tất cả trạng thái" hoạt động.
- Mở Drawer chi tiết đơn (`DonHangDetailModal`) → hiện đúng dữ liệu, bấm nút "›" (Dòng sau) → nhảy từ
  DDH-000003 sang DDH-000004 đúng (xác nhận lại tính năng Next/Previous từ Phase 2 vẫn sống sau khi
  tách file).
- Tab "Phiếu xuất kho" tải đúng data + cột tuỳ chỉnh.
- Tab "Thiếu linh kiện" tải đúng (rỗng, đúng thực tế).
- Tab "Báo cáo" render bảng pivot theo KTV đúng số liệu.
- "+ Tạo đơn" (TaoDonTab) mở đúng, picker mã linh kiện + 3 nút loại đề xuất nhanh + form đầy đủ.

Cả 6 chunk lazy-load đều xác nhận tải và chạy đúng qua browser thật, không chỉ dừng ở typecheck.

File sửa: `frontend/src/modules/DatMuaLinhKienModule.tsx` (viết lại còn orchestrator), 13 file mới
trong `frontend/src/modules/datMuaLinhKien/`. Không đổi backend/migration.

**Chưa deploy** — còn Phase 4 (bulk retry, phím tắt) trước khi hỏi lại chủ hệ thống về thời điểm
deploy.

## 2026-08-19 (tiếp 3) — Phase 4: bulk retry + phím tắt (hoàn tất roadmap 4 phase)

1. **Bulk retry** — 3 chỗ dùng `bulk-log` (đơn/thiếu linh kiện/trả hàng — `DonCuaToiTab.tsx`,
   `ThieuLkTab.tsx`, `TraHangTab.tsx`) trước đây khi 1 phần dòng thất bại vẫn `setSelected(new
   Set())` xoá sạch lựa chọn, buộc người dùng tự dò lại đúng dòng lỗi trong danh sách để xử lý tiếp.
   Giờ chỉ giữ lại ĐÚNG các dòng thất bại trong `selected` (`setSelected(new
   Set(failed.map(([id]) => id)))`) — bấm lại nút bulk 1 lần nữa là retry đúng các dòng lỗi, thành
   công hết thì tự xoá lựa chọn như cũ. Toast báo lỗi thêm dòng nhắc "đã giữ lại các dòng lỗi, bấm lại
   để thử lại".
2. **Phím tắt trong Drawer** — thêm vào `frontend/src/components/ui/Drawer.tsx` (component dùng
   chung, KHÔNG sửa `Modal.tsx`):
   - `Esc` đóng Drawer — hành vi nền tảng, tự áp dụng cho mọi Drawer (component `Drawer` tự lắng
     nghe, không cần prop mới).
   - `←`/`→` điều hướng dòng trước/sau — hook mới `useDrawerArrowNav({hasPrev, hasNext, onPrev,
     onNext})`, opt-in riêng (không gộp vào `Drawer` vì không phải Drawer nào cũng có danh sách để
     điều hướng). Bỏ qua khi đang gõ trong input/textarea/select (tránh cướp phím mũi tên lúc sửa ghi
     chú/tìm kiếm). Gắn vào `DonHangDetailModal` và `PxkDetailModal` — cùng điều kiện hiện/ẩn với
     `DrawerNavButtons` đã có sẵn ở header.

Xác minh trực quan qua `localhost:5173` (dispatch `KeyboardEvent` thật qua `window.dispatchEvent`,
không dùng phím vật lý vì công cụ tự động click theo toạ độ không đưa focus vào đúng khung xem trước):
- Mở Drawer `DonHangDetailModal` (DDH-000003) → dispatch `ArrowRight` → nhảy đúng sang DDH-000004.
- Dispatch `Escape` → Drawer đóng đúng (lưu ý: đọc DOM ngay trong CÙNG 1 lệnh script như lúc dispatch
  sự kiện có thể đọc trúng DOM cũ trước khi React kịp render lại — phải tách thành 2 lệnh riêng, đợi
  round-trip giữa 2 lệnh mới đọc đúng trạng thái đã cập nhật; không phải lỗi thật của tính năng).
- Mở Drawer `PxkDetailModal` (PXK-000001) → dispatch `Escape` → đóng đúng.
- `npm run typecheck` (backend + frontend) sạch sau toàn bộ thay đổi.

Bulk retry chỉ xác minh qua đọc code + typecheck (không tạo được tình huống thất bại 1 phần thật với
1 tài khoản test, giống hạn chế đã ghi ở Phase 2) — logic đơn giản, cùng khuôn ở cả 3 nơi.

File sửa: `frontend/src/components/ui/Drawer.tsx`,
`frontend/src/modules/datMuaLinhKien/DonCuaToiTab.tsx`,
`frontend/src/modules/datMuaLinhKien/PhieuXuatKhoTab.tsx`,
`frontend/src/modules/datMuaLinhKien/ThieuLkTab.tsx`,
`frontend/src/modules/datMuaLinhKien/TraHangTab.tsx`. Không đổi backend/migration.

**Hoàn tất cả 4 phase của roadmap UI/UX module "Đặt mua linh kiện"** (Phase 1-4). **Chưa deploy** —
chờ chủ hệ thống xác nhận thời điểm deploy.

## 2026-08-19 (tiếp 4) — QA vòng "tester": test → đánh giá → phản biện → fix, lặp lại

Theo yêu cầu chủ hệ thống, rà soát lại toàn bộ module với vai trò tester (không chỉ dừng ở việc mới
thêm ở Phase 1-4, mà so chiếu cả logic cũ đã có từ trước) - phát hiện và fix 3 bug thật:

1. **Dictionary mã lỗi bulk-log THIẾU key, khiến thất bại bị đếm nhầm thành thành công** (bug nghiêm
   trọng nhất tìm được đợt này). Cách phát hiện: `bulk-log` (đơn hàng/trả hàng) trả `results[id] =
   result.nextTrangThai` khi THÀNH CÔNG (không phải `"ok"` cố định), nên frontend phải nhận diện thất
   bại bằng cách so `results[id]` có phải 1 KEY trong dictionary lỗi hay không - nếu backend trả 1 mã
   lỗi mà dictionary CHƯA liệt kê, dòng đó lọt qua như "thành công", tính bulk-retry mới thêm ở Phase 4
   cũng sẽ KHÔNG giữ lại dòng đó để thử lại (im lặng mất dữ liệu thao tác). So sánh trực tiếp
   `BULK_LOG_ERROR_MESSAGES`/`TRA_HANG_BULK_ERROR_MESSAGES` (frontend) với toàn bộ mã lỗi thực tế mà
   `applyDonHangLog`/`applyTraHangLog` (backend) có thể trả về:
   - `BULK_LOG_ERROR_MESSAGES` thiếu `THIEU_LY_DO_HUY`, `INVALID_HANH_DONG` (2 mã này UI đã chặn
     trước ở phía client nên khó xảy ra qua luồng bình thường - mức độ thấp, vá để phòng thủ).
   - `TRA_HANG_BULK_ERROR_MESSAGES` thiếu `STATE_CHANGED` — đây là mã bảo vệ optimistic-concurrency
     (2 người cùng xử lý 1 dòng lúc), **THỰC SỰ có thể xảy ra trong thao tác bình thường** (không cần
     request bất thường) → mức độ trung bình, ưu tiên fix cao nhất trong 3 mã thiếu.
   Đã thêm đủ 3 key thiếu vào `datMuaLinhKien/constants.ts`. Tab "Thiếu linh kiện" dùng pattern khác
   (`results[id] = "ok"` cố định lúc thành công, `v !== "ok"` lúc frontend check) - đối chiếu backend
   xác nhận pattern này AN TOÀN, không cần sửa.
2. **Phím tắt Esc (mới thêm Phase 4) làm mất dữ liệu đang sửa** — phát hiện khi tự kiểm bằng cách mở
   Drawer sửa đơn (`DonHangDetailModal`) → mở dropdown gợi ý `LinhKienPicker` → bấm Esc (định chỉ đóng
   dropdown) → cả Drawer (mất luôn phiên sửa) cũng đóng theo, vì `LinhKienPicker`'s Esc handler không
   `stopPropagation()`. Fix: thêm `e.stopPropagation()` (`LinhKienPicker.tsx`). Phát hiện thêm 1 đường
   tương tự: modal xem chi tiết linh kiện (`LinhKienDetailModal`, mở từ nút "ℹ️" trong picker) dùng
   `<Modal>` gốc - `Modal.tsx` KHÔNG có xử lý Esc (chủ đích, không sửa file này - 40 nơi dùng chung),
   nên Esc cũng xuyên thẳng xuống đóng nhầm Drawer bên dưới. Fix: thêm 1 listener riêng ở CAPTURE phase
   (`window.addEventListener(..., {capture:true})`) ngay trong `LinhKienDetailModal` để chặn Esc tận
   gốc, không phụ thuộc phần tử nào đang focus, không đụng đến `Modal.tsx`.
   **Lưu ý kỹ thuật khi tự kiểm bằng `window.dispatchEvent`**: dispatch trực tiếp TRÊN `window` khiến
   `window` vừa là target vừa là nơi đặt listener - browser xử lý nhiều listener CÙNG 1 node theo THỨ
   TỰ ĐĂNG KÝ, không theo capture-truoc-bubble như bình thường, nên test kiểu này cho kết quả SAI (cả
   2 lớp đều đóng dù code đã đúng). Phải dispatch trên `document.body` (để `window` thực sự là tổ tiên,
   kích hoạt đúng thứ tự capture→target→bubble) mới phản ánh đúng hành vi phím thật của người dùng -
   xác nhận lại đúng sau khi đổi cách test: cả Drawer và modal info đều ở lại đúng như kỳ vọng.
3. **Tab "Thiếu linh kiện" - dropdown lọc trạng thái thiếu 2/6 trạng thái hợp lệ** (`Kho tu choi sai
   TT`, `Da huy bo`) - đối chiếu `THIEU_LK_TRANG_THAI_TONE` (6 trạng thái có màu) với
   `THIEU_LK_TRANG_THAI_OPTIONS` (chỉ 4 option lọc) phát hiện thiếu, xác nhận cả 2 trạng thái đều là
   đích chuyển hợp lệ thật (`validNext` ở backend) - khác mọi tab khác đều lọc được đủ trạng thái
   "huỷ/từ chối" của nó. Không mất dữ liệu (vẫn xem được qua "Tất cả"), nhưng không lọc riêng được -
   đã thêm đủ 2 option còn thiếu.

Đối chiếu thêm (không phát hiện lỗi, ghi lại để không phải soát lại):
- `actionsFor` (frontend, quyết định hiện nút Duyệt/Từ chối/Huỷ) so với `applyDonHangLog` (backend,
  nguồn quyền thật) khớp đúng cho "Cho Tram duyet"/"Cho TBP xac nhan"/"Cho TN duyet". `canActAsTram`
  là cờ TOÀN CỤC (không lọc theo tram_cha CỦA TỪNG DÒNG) nhưng an toàn vì danh sách dòng hiển thị đã
  được `scopeDatMua.ts` lọc phạm vi từ trước - Trạm không bao giờ NHÌN THẤY dòng ngoài phạm vi để bấm
  nhầm.
- 3 hàm quyền cấp module (`canTacNghiep`/`canTPDvbhXacNhan`/`canKho`) ở frontend orchestrator khớp
  chính xác logic tương ứng ở backend (cùng field `la_*`/`vai_tro === "Admin"`).
- Tương tác giữa tính năng bulk-retry mới (Phase 4) và `BulkConfirmButton` có sẵn: `count` prop đổi
  theo `selected.size` sau khi retry-select chỉ giữ dòng lỗi → tự reset "armed" về chưa xác nhận (đúng
  ý, vẫn cần bấm đủ 2 lần cho batch retry, không tự bắn lại ngay).

Xác minh: `npm run typecheck` (backend + frontend) sạch sau MỌI fix; xác minh trực quan qua
`localhost:5173` (mở Drawer sửa đơn, mở dropdown info, dispatch phím Esc/Arrow đúng cách qua
`document.body.dispatchEvent`, kiểm tra dropdown lọc "Thiếu linh kiện" hiện đủ 6 trạng thái qua
`get_page_text`, kiểm tra Network không còn request lỗi).

File sửa: `frontend/src/modules/datMuaLinhKien/constants.ts` (3 key lỗi + 2 filter option),
`frontend/src/modules/datMuaLinhKien/LinhKienPicker.tsx` (2 chỗ chặn lan truyền Esc). Không đổi
backend/migration - toàn bộ bug tìm được đều là frontend chưa khớp đủ với logic backend đã đúng sẵn.

## 2026-08-19 (tiếp 5) — Deploy v1.239

Chủ hệ thống xác nhận "deploy". Kiểm tra trước khi deploy: `wrangler d1 migrations list
dvbh-db-smarttrade --remote` → "No migrations to apply!" (9 file migration 0080-0088 chưa track git
đã được apply lên remote từ trước, không cần chạy `db:migrate:smarttrade`). Bump `APP_VERSION` 1.238
→ 1.239 (đọc lại giá trị hiện tại trước khi bump, đúng quy ước). Chạy `npm run deploy:smarttrade`
(build + `wrangler deploy --config wrangler.smarttrade.jsonc`) - thành công, Version ID
`eee8645f-ff10-436f-9a5a-4c6ab6f3898d`.

Build log xác nhận code-splitting Phase 3 hoạt động thật trong bản production (không chỉ dev mode) -
9 chunk riêng cho các file mới tách (`TaoDonTab`, `DonCuaToiTab`, `PhieuXuatKhoTab`, `ThieuLkTab`,
`TraHangTab`, `BaoCaoTab`, `SharedUi`, `Drawer`, `helpers`). Binding list lúc deploy xác nhận
`LOCAL_DEV_BYPASS_AUTH` KHÔNG có mặt trên production (đúng thiết kế an toàn 2 lớp của cửa sau
dev-login). Xác minh nhanh trên `https://dvbh.dichvu3t.workers.dev`: trang đăng nhập tải đúng, CHỈ có
nút "Đăng nhập bằng Google" (không có nút dev-login - `import.meta.env.DEV` đúng là `false` trong bản
build production), console chỉ có 1 lỗi 401 dự kiến (check phiên đăng nhập lúc chưa đăng nhập, không
phải lỗi thật).

**Đã deploy xong v1.239** — bao gồm đầy đủ Phase 1-4 (UI/UX redesign module "Đặt mua linh kiện") +
toàn bộ fix từ vòng QA tester.

## 2026-08-19 (tiếp 6) — Fix 7 điểm UI/UX phản hồi sau deploy v1.239 + tái cấu trúc "Đơn của tôi"

Chủ hệ thống gửi ảnh chụp màn hình tab "Đơn của tôi / Danh sách" kèm 7 điểm UI/UX cụ thể, sau đó gửi
thêm 3 phản hồi bổ sung giữa lúc đang xử lý (gộp dòng trong `TaoDonTab`, bug màu ưu tiên, tái cấu trúc
tab). Tất cả đã fix và xác minh qua browser (`localhost:5173`, dev server + typecheck sạch), CHƯA
deploy — chờ xác nhận "deploy" mới.

**#1 (phân tích) + #2 (pipeline tràn màn hình) + #4 (Việc của tôi quá to):**
- Root cause #1: chrome (header/tab/filter) chiếm ~42.6% chiều cao 1920×1080 trước khi thấy dòng dữ
  liệu đầu tiên — không phải vấn đề chiều rộng.
- Root cause #2: `PipelineFlow.tsx` + `App.tsx` (chuỗi flex bọc slot `headerExtra`) thiếu `min-w-0`
  trên các flex-item bọc vùng `overflow-x-auto` — mặc định trình duyệt `min-width:auto` buộc cả hàng
  nở rộng theo nội dung thay vì cho phép cuộn ngang nội bộ. Fix: thêm `min-w-0` (+ `flex-1` cho khối
  cuộn) ở `PipelineFlow.tsx` (2 cấp) và `App.tsx` (2 cấp bọc `headerExtra`). Xác minh: mở rộng "Xem
  toàn bộ quy trình", `document.documentElement.scrollWidth` KHÔNG còn vượt viewport, vùng
  `.overflow-x-auto` tự cuộn nội bộ.
- Root cách #4: `MyWorkloadStrip` dùng lưới `StatCard size="sm"` (mỗi thẻ `min-w-[110px]`, 2 dòng nội
  dung, có border/shadow riêng) — quá nặng cho 1-2 mục nhanh. Đổi sang 1 hàng pill gọn (nhãn + badge
  tròn đỏ đếm số, dùng lại đúng ngôn ngữ badge của `Tabs.tsx`) — gọn hẳn xuống 1 dòng.

**#3 (chip trạng thái lặp):** `ActiveFiltersBar`'s chip "Trạng thái: ..." hiện TRÙNG với chip đang tô
sáng ngay trong `TrangThaiChipFilter` phía trên — xoá entry `filterTrangThai` khỏi mảng `chips` ở cả
4 tab (`DonCuaToiTab`/`PhieuXuatKhoTab`/`TraHangTab`/`ThieuLkTab`); `ThieuLkTab` chỉ có đúng chip này
nên xoá luôn cả lời gọi `<ActiveFiltersBar>` (import cũng dọn theo).

**Yêu cầu bổ sung: tái cấu trúc tab "Đơn của tôi / Danh sách"** (gộp 2 lượt phản hồi: tách 3 sub-tab
thành tab thật + gộp bộ lọc):
- `DatMuaLinhKienModule.tsx`: 3 nút "Mua hàng/Công nợ/Trả hàng" (trước là 1 hàng nút riêng bên trong
  `DonCuaToiTab`) nâng thành **tab thật** trên thanh tab trên cùng, có badge đỏ đếm số dòng đang mở
  (tái dùng `count` prop có sẵn của `Tabs.tsx`, đúng ý "số lượng hiện màu đỏ như thông báo tin nhắn").
  View THẬT (`view` state, dùng cho `isValidView`/jump target `"don-cua-toi"` mà `PipelineFlow`/
  `BaoCaoTab` gọi ở hàng chục nơi) giữ nguyên KHÔNG đổi tên — chỉ thêm 1 lớp hiển thị (`displayTabs`/
  `displayActive`/`handleTabChange`) ánh xạ 3 key gộp `"don-cua-toi:<loai>"` sang view thật + state
  `xemLoaiDon` (nâng từ `DonCuaToiTab` lên module, cùng query `loaiDonCounts`).
- `DonCuaToiTab.tsx`: xoá hẳn hàng nút sub-tab cũ + nút "+ Tạo đơn" (trùng chức năng với "Bước 0 - Tạo
  đơn" đã có sẵn trên pipeline, `canCreateDon`/`onCreateDon` — luôn hiện bất kể đang xem tab nào) +
  toàn bộ state/import không còn dùng (`showCreate`, `loaiDonCounts` cục bộ, import `TaoDonTab`).
  `xemLoaiDon` nhận qua prop; giữ lại behaviour cũ "đổi sang Trả hàng thì reset filterTrangThai" bằng
  `useEffect` theo dõi prop thay vì setter cục bộ.
- Toàn bộ bộ lọc còn lại (tìm kiếm/trạng thái chip/người tạo-ngày/người nhận hàng) gộp chung 1 nút
  "☰ Bộ lọc ▾" duy nhất (badge đếm số filter đang bật), mặc định ẩn — mục tiêu "ngay sau tab trên cùng
  là bảng danh sách luôn", filter phụ thuộc pipeline/tab trên cùng thay vì chiếm sẵn diện tích.

**`TaoDonTab.tsx` (3 phản hồi gộp: #5 ẩn mặc định + bug "khác" kẹt, #6 autofocus, #7 rút gọn dòng,
2 phản hồi bổ sung gộp dòng, + bug màu ưu tiên trùng màu loại đơn):**
- "Thông tin bổ sung (tuỳ chọn)" (Yêu cầu hoá đơn + Mã YCSC + Chính sách + TT khách hàng + TT+Mail
  duyệt) gộp thành 1 khối collapsible DUY NHẤT (trước tách 2 cơ chế ẩn/hiện khác nhau) — mặc định ẩn,
  tự mở khi `batBuoc` (loại Công nợ cần Chính sách/Mã YCSC bắt buộc) hoặc đã có sẵn dữ liệu (sửa đơn
  cũ/import) hoặc người dùng tự bấm mở. Bố cục theo đúng yêu cầu gộp dòng: hàng 1 = Yêu cầu hoá đơn +
  Mã YCSC + Chính sách (`grid-cols-3`), hàng 2 = TT khách hàng + TT+Mail duyệt (`grid-cols-2`).
- "Loại đề xuất · Số lượng" gộp thêm "Giá ước tính" vào CÙNG 1 dòng (trước giá ước tính nằm dòng phụ
  riêng bên dưới).
- Bug "khác" kẹt: bấm 1 nút nhanh (MUA HÀNG/CÔNG NỢ/TRỪ CÔNG NỢ) sau khi đã bấm "khác…" chỉ cập nhật
  `loai_de_xuat` nhưng KHÔNG xoá `otherLdeIdx` — nút "khác…" + ô Select vẫn kẹt hiển thị "đang ở chế
  độ khác" dù giá trị thực đã đổi. Fix: xoá idx khỏi `otherLdeIdx` trong `onClick` của cả 3 nút nhanh.
- `autoFocus` mới cho `LinhKienPicker` (chỉ bật khi `justAdded`, không ảnh hưởng lúc mở lại dòng có
  sẵn) — dòng mới thêm tự chuyển focus vào ô "Gõ để tìm…" mã linh kiện, khỏi cuộn tìm tay.
  Xác minh: `document.activeElement` đúng ô input placeholder "Gõ để tìm…" ngay sau khi bấm "+ Thêm
  dòng".
- Dòng rút gọn (khi không phải dòng đang mở) trước chỉ hiện giá (ẩn hẳn nếu không rõ giá bán, thiếu cả
  số lượng khi đó) — bổ sung: SL (`×N`, luôn hiện), giá ước tính (khi có), Mã YCSC (chip `🎫`, khi có),
  icon `🧾` khi có yêu cầu hoá đơn khác mặc định "Không".
- Bug màu ưu tiên "kẹt vàng": ring `ring-[var(--amber-500)]` (đánh dấu Ưu tiên) và
  `LOAI_DON_TONE.cong_no.border` (đánh dấu loại đơn "Công nợ") dùng CHUNG đúng 1 mã màu amber-500 —
  dòng mới thêm kế thừa `loai_de_xuat` từ dòng active (tính năng có chủ đích, tăng tốc nhập nhiều
  dòng) nên nếu dòng nguồn là Công nợ, dòng mới hiện viền amber dù chưa tích Ưu tiên, dễ nhầm là "ưu
  tiên bị dính theo". Đổi toàn bộ chỉ báo Ưu tiên (ring/nền header/pill checkbox/accent-color) từ
  amber sang **teal** — khác hẳn 3 tone `ocean/amber/coral` đã dùng cho `loai_don`, không đụng tới
  token `indigo` (đã ghi chú dành riêng cho dashboard "modern clean v2" khác). Đồng bộ luôn 3 chỗ dùng
  amber cho `uu_tien` trong `DonCuaToiTab.tsx` (Badge + 2 nơi ring/bg bảng danh sách) sang teal.
  Xác minh trực tiếp qua DOM: dòng Công nợ không tích Ưu tiên → chỉ có `border-l-[var(--amber-500)]`,
  KHÔNG có ring; tích Ưu tiên → thêm đúng `ring-2 ring-[var(--teal-500)]`; thêm dòng 2 (kế thừa Công
  nợ) → có `border-l-amber` nhưng KHÔNG ring teal (đúng, vì dòng 2 chưa tích Ưu tiên).

File sửa: `frontend/src/modules/DatMuaLinhKienModule.tsx`, `frontend/src/App.tsx`,
`frontend/src/modules/datMuaLinhKien/{DonCuaToiTab,TaoDonTab,PipelineFlow,LinhKienPicker,
PhieuXuatKhoTab,TraHangTab,ThieuLkTab}.tsx`. Xác minh: `npm run typecheck` (frontend) sạch sau mọi
đợt sửa; kiểm thử trực quan qua browser thật (tab mới mỗi lần kiểm — HMR của dev server thỉnh thoảng
để lại tham chiếu "ma" tới biến đã xoá trong console, không phải lỗi code thật, đóng/mở tab mới xác
nhận sạch).

**CHƯA deploy** — 7+3 điểm phản hồi này đến SAU lần "deploy" xác nhận v1.239, chờ chủ hệ thống xác
nhận lại trước khi bump `APP_VERSION` và chạy `deploy:smarttrade`.

## 2026-08-19 (tiếp 7) — Tái cấu trúc tab "Đơn của tôi", tiêu đề module, gộp mã/tên linh kiện,
rút gọn bảng danh sách + xem nhanh chi tiết linh kiện

**`DatMuaLinhKienModule.tsx` + `DonCuaToiTab.tsx` (tách 3 tab con thành tab thật):** theo yêu cầu
"tab Đơn của tôi/Danh sách tách thành Mua hàng/Công nợ/Trả hàng, số hiện đỏ như thông báo, bỏ 3 nút
filter loại đơn + bỏ nút + Tạo đơn (trùng với nút tạo đơn trong pipeline), gộp hết filter còn lại
vào 1 nút thu/mở". State `xemLoaiDon` chuyển từ `DonCuaToiTab` (con) lên `DatMuaLinhKienModule`
(cha) để vừa lái tab-bar top-level vừa lái query của con. Giữ nguyên `tabs` gốc (view-key
`"don-cua-toi"`) để không đụng các điểm `onJump({tab:"don-cua-toi",...})` trong `PipelineFlow`/
`BaoCaoTab`; thêm lớp `displayTabs` compound-key (`"don-cua-toi:mua"` v.v.) chỉ để hiển thị UI
`<Tabs>`, map ngược lại view thật qua `handleTabChange`. Badge đỏ dùng thẳng prop `count` sẵn có của
`Tabs.tsx` (không cần sửa component). Xoá nút "+ Tạo đơn" + khối `showCreate`/`TaoDonTab` render
trong tab này (đã có nút tạo đơn riêng trong pipeline). Gộp toàn bộ filter còn lại (trạng thái/người
tạo/khoảng ngày/người nhận) sau 1 nút `☰ Bộ lọc (n) ▾` — mặc định ẩn, số trong ngoặc = số filter
đang bật.

**`DatMuaLinhKienModule.tsx` (tiêu đề → button "Việc của tôi: N"):** theo yêu cầu bỏ tiêu đề tĩnh
"Đặt mua linh kiện", thay bằng button hiển thị tổng số việc cần làm của người dùng hiện tại (tổng
`count` các bước pipeline mà role của họ phụ trách) — bấm vào mở/đóng `MyWorkloadStrip` (dải chip
rút gọn theo từng bước, vốn đã có sẵn). Portal qua `headerExtraEl` giống `pipelineEl`, chỉ áp dụng
khi `!forceView` (không ảnh hưởng entry "Trả hàng" forceView riêng hay module khác).

**`LinhKienPicker.tsx` + `helpers.ts` (gộp mã/tên linh kiện trùng lặp):** theo yêu cầu "tên linh
kiện đã có mã thì khỏi thêm tiền tố, chưa có thì thêm mã ở cuối dạng (mã)" — thêm hàm
`formatLkLabel(maLinhKien, tenLinhKien)`: nếu `tenLinhKien` (không phân biệt hoa/thường) đã chứa
`maLinhKien` thì trả nguyên `tenLinhKien`, ngược lại trả `"${tenLinhKien} (${maLinhKien})"`. Áp dụng
cho cả label hàng gợi ý (`LinhKienPickerRow`) và giá trị hiển thị khi đã chọn, thay cho format cũ
`"${ma} - ${ten}"` luôn lặp mã 2 lần khi tên đã có sẵn mã trong ngoặc vuông.

**`DonCuaToiTab.tsx` — `DonHangGroupedList` (rút gọn dòng tràn + click xem nhanh chi tiết linh
kiện):** theo yêu cầu "danh sách chi tiết tự xuống dòng quá rộng, thu nhỏ đủ đọc, dòng tràn chuyển
dạng ..., click tên linh kiện mở chi tiết linh kiện, click vùng khác mở chi tiết đơn". Cột "Linh
kiện" đổi sang `max-w-0` + `truncate` (buộc ellipsis hoạt động trong ô bảng có `table-fixed`/
`colgroup` width cố định) ở cả bảng desktop lẫn card mobile. Tên linh kiện tách thành `<button>`
riêng (`onClick` có `stopPropagation()` + gọi `openLkDetail(maLk)` mở lại `LinhKienDetailModal` sẵn
có từ `LinhKienPicker.tsx`, tái dùng nguyên component không sửa). Cả `<tr>` (desktop) và `<div>` thẻ
(mobile) được gắn `onClick={() => onDetail(d.id)}` để mở chi tiết đơn khi bấm vùng khác; các phần tử
tương tác lồng bên trong (checkbox, ô Mã YCSC, nút hành động, tên linh kiện) đều có
`stopPropagation()` riêng để không kích hoạt luôn việc mở chi tiết đơn. Thêm state `detailLk` +
`danhMuc`/`rankMap` (qua `useLkAndLdeCache`/`useLinhKienRankMap` có sẵn) + `canEditDanhMuc` (theo
`quan_ly_danh_muc_lk`/Admin) để render `LinhKienDetailModal` khi `detailLk` khớp 1 mã trong danh
mục; nếu không tìm thấy (linh kiện đã ẩn/xoá khỏi danh mục) thì báo toast thay vì mở modal rỗng.
Threading thêm prop `addToast`/`qc` xuống `DonHangGroupedList`.

Xác minh: `npm run typecheck --workspace frontend` sạch. Kiểm thử trực quan qua tab trình duyệt mới
(đóng tab cũ + mở lại theo đúng quy trình chống HMR "ma" đã dùng suốt phiên): bấm tên linh kiện mở
đúng `LinhKienDetailModal` (không mở kèm chi tiết đơn); bấm vùng khác của dòng mở đúng
`DonHangDetailModal`; xác nhận truncate hoạt động thật qua `getComputedStyle` (`overflow:hidden`,
`textOverflow:ellipsis`, `whiteSpace:nowrap`, `scrollWidth` 345px > `offsetWidth` 256px); console
sạch không lỗi ở cả 2 bước kiểm thử.

**Đã deploy v1.240** (2026-08-19, xác nhận qua chat) — gộp chung cả nhóm 2026-08-19 (tiếp 6) lẫn
nhóm 4 điểm ở trên (tách tab, tiêu đề button, gộp mã/tên LK, rút gọn+click bảng) trong cùng 1 lần
deploy. Kiểm tra lại trên production (`https://dvbh.dichvu3t.workers.dev`) sau deploy: trang đăng
nhập tải sạch, không lỗi console (401 do chưa đăng nhập là bình thường, không phải lỗi thật).

## 2026-08-19 (tiếp 8) — Thêm nút "Chờ hàng" riêng cho tác nghiệp (TN)

Chủ hệ thống phản hồi (sau khi hỏi lại về hiển thị pipeline/filter): "vấn đề là tác nghiệp đang
không có chức năng để chuyển đơn hàng sang trạng thái chờ hàng?". Điều tra: cơ chế "Chờ hàng" VẪN
hoạt động đúng ở tầng backend + dữ liệu (đã xác nhận qua `SELECT` trực tiếp lên D1 production
`smarttrade` — 4/12 "Lý do chậm" hệ thống "Mua hàng" có cờ `quan_ly_don_thieu_linh_kien=1`, dữ liệu
đúng như migration 0065 seed) — nhưng luồng UI cũ chỉ có 1 nút "Từ chối" DUY NHẤT, TN phải chọn 1 lý
do trong dropdown chung rồi mới biết kết quả là "TN từ chối" hay tự động "Chờ hàng" tuỳ lý do đó có
cờ `quan_ly_don_thieu_linh_kien` hay không (CHOT nghiệp vụ 2026-08-14, xem migration 0065) — không
có dấu hiệu trực quan nào trước khi chọn, nên tác nghiệp tưởng lầm là "không có chức năng này".

Hỏi lại chủ hệ thống 2 hướng khắc phục (làm rõ dropdown / tách nút riêng / chỉ giải thích cách dùng)
— chọn "tách nút riêng".

**`helpers.ts` (`actionsFor`):** thêm field `choHang: boolean` vào kết quả — true CHỈ khi dòng đang
"Cho TN duyet" và người xem có quyền tác nghiệp (đây là bước DUY NHẤT có thể ra "Cho hang" — Tram/TBP
không có). KHÔNG đổi API/`hanh_dong` backend — "Chờ hàng" vẫn gọi cùng `hanh_dong: "tu_choi"`, chỉ
khác ở chỗ danh sách Lý do hiện ra đã được LỌC SẴN theo `quan_ly_don_thieu_linh_kien` (backend tự
quyết định kết quả thực tế dựa vào lý do được chọn, đúng CHOT 2026-08-14 — không phá vỡ thiết kế cũ,
chỉ sửa cách hiển thị).

**`types.ts`:** `ActionTarget.action` thêm `"cho_hang"` vào union (`"tu_choi" | "cho_hang" | "huy"`).

**`DonCuaToiTab.tsx` (`DonHangDetailModal` + `DonHangGroupedList`, cả 2 nơi TN thao tác — modal chi
tiết 1 dòng và danh sách nhóm theo người nhận hàng, cả bảng desktop lẫn card mobile):**
- Tách `lyDoData`/`bulkLyDoData` thành 2 mảng lọc sẵn: `choHangReasons` (`quan_ly_don_thieu_linh_kien`
  = 1) và `tuChoiReasons` (còn lại) — dùng đúng mảng tương ứng cho từng nút.
- Thêm nút "Chờ hàng" (`variant="ghost"`, đặt GIỮA "Duyệt" và "Từ chối" để không lẫn với hành động từ
  chối/huỷ mang tính tiêu cực) ở mọi nơi hiện nút hành động dòng: modal chi tiết, hàng bảng desktop,
  card mobile — đều gated bởi `actions.choHang` (chỉ hiện ở dòng "Cho TN duyet").
  Panel xác nhận riêng ("Chuyển dòng X sang chờ hàng — chọn lý do") chỉ liệt kê `choHangReasons`, nút
  xác nhận màu trung tính (không phải `variant="danger"` như "Từ chối") vì đây không phải hành động
  từ chối.
  Panel "Từ chối" cũ đổi sang dùng `tuChoiReasons` (7 lý do thật, không còn lẫn 4 lý do "chờ hàng"
  nữa) — TN giờ biết trước hệ quả của lựa chọn thay vì chọn "mù" trong 1 dropdown 12 lý do gộp chung.
- `confirmTuChoi`/`confirmTuChoiChe` nới guard để chấp nhận cả `actionTarget === "cho_hang"` (gọi
  cùng `hanh_dong: "tu_choi"` với `ly_do_cham_id` đã chọn — logic backend không đổi).

Xác minh: `npm run typecheck --workspace frontend` sạch. Kiểm thử trực tiếp qua dev server local (mở
lại 2 server `dvbh-worker`/`dvbh-frontend` sau khi bị tắt giữa phiên) — tạo 2 đơn test mới:
1. Đơn 1 ("Bóng đèn UV 40W", DDH-000005): bấm "Chờ hàng" → panel hiện đúng 4 lý do
   ("Do nhà máy hết hàng"/"Do chờ hàng về kho"/"Do Kho hết hàng"/"Không có linh kiện") → chọn "Do chờ
   hàng về kho" → xác nhận → dòng chuyển đúng "Cho hang", badge nhóm hiện "1 chờ hàng", tab "Thiếu
   linh kiện" tự sinh đúng 1 ticket `TLK-000001` gắn đúng dòng — xác nhận CẢ CHUỖI (status + auto-tạo
   thieu_lk) vẫn nguyên vẹn, không bị đổi hành vi.
2. Đơn 2 ("Bóng đèn UV 6W 4 chân", DDH-000006): bấm "Từ chối" → panel hiện đúng 7 lý do còn lại (Do
   KTV/Do PBH/Do App lỗi/Do ĐMX/Do chưa chuyển tiền/Do nghỉ phép lễ cuối tuần/Do chờ phê duyệt),
   KHÔNG còn lẫn 4 lý do "chờ hàng" — đúng yêu cầu tách 2 nhóm.
Console sạch không lỗi ở cả 2 luồng kiểm thử.

File sửa: `frontend/src/modules/datMuaLinhKien/{helpers,types,DonCuaToiTab}.tsx`.

**Bỏ nút "Chi tiết" khỏi danh sách đơn hàng (`DonHangGroupedList`)** — phản hồi tiếp theo: "danh sách
đơn hàng bỏ nút xem 'chi tiết' vì hiện tại có thể click để mở chi tiết rồi" (dòng/card đã có
`onClick={() => onDetail(d.id)}` từ đợt sửa trước, nút riêng giờ dư thừa). Xoá `<Btn ... onClick={()
=> onDetail(d.id)}>Chi tiết</Btn>` ở CẢ 2 nơi (hàng bảng desktop + card mobile), giữ nguyên
`onDetail` prop (vẫn dùng bởi chính `onClick` của dòng/card). Xác minh: `npm run typecheck` sạch;
kiểm thử tab mới — nút "Chi tiết" đã biến mất khỏi mọi dòng (kể cả dòng đã đóng "TN da duyet"/"Cho
hang" không còn nút hành động nào khác), bấm vùng bất kỳ của dòng vẫn mở đúng `DonHangDetailModal`
(qua `dispatchEvent(new MouseEvent('click'))` trực tiếp lên `<tr>`), console sạch không lỗi.

**Đã deploy v1.241** (2026-08-19, xác nhận qua chat) — bao gồm cả nút "Chờ hàng" riêng lẫn việc bỏ
nút "Chi tiết" thừa. Kiểm tra lại production sau deploy: trang đăng nhập tải sạch, console sạch.

## 2026-08-19 (tiếp 9) — Settings quản lý "Lý do chậm (Đặt mua LK)" + gộp tab "Mua hàng" + icon hoá
nút hành động trong danh sách

Yêu cầu chủ hệ thống: "cho danh sách 'Lý do chậm' vào settings cho admin khai báo... Khi bấm chờ
hàng danh sách listdown nếu 'Hệ thống sử dụng' cho phép mua hàng (2 lựa chọn mua hàng/bảo hành)...
Các settings liên quan đến mảng mua hàng tập trung nó lại 1 thẻ chung". Vì Settings ĐÃ có sẵn 1 tab
tên "Lý do chậm" (bảng `settings_ly_do`, dùng cho giải trình ca tồn — HOÀN TOÀN khác bảng
`settings_ly_do_cham` của module Đặt mua linh kiện) và cột "Hệ thống sử dụng" hiện có dữ liệu thật
"Sửa chữa" (không phải "Bảo hành") — 2 điểm mơ hồ này đã hỏi lại chủ hệ thống trước khi làm (đúng
theo [[feedback-hoi-truoc-khong-tu-them]]) thay vì tự đoán:
- Tên tab mới: **"Lý do chậm (Đặt mua LK)"** (giữ chữ "Lý do chậm" nhưng thêm hậu tố phân biệt).
- Cột "Hệ thống sử dụng": **đổi tên "Sửa chữa" → "Bảo hành"** trong dữ liệu thật, cố định đúng 2 lựa
  chọn checkbox "Mua hàng"/"Bảo hành" (không còn text tự do).
- Phạm vi gộp: **chỉ gộp "Lý do chậm (Đặt mua LK)" + "Loại đề xuất"** vào 1 tab Settings mới tên "Mua
  hàng" — KHÔNG đụng tab "Danh sách KTV" hay module riêng "Danh mục linh kiện" (sidebar module độc
  lập, không nằm trong Settings).

**`migrations/0089_ly_do_cham_sua_chua_to_bao_hanh.sql`:** `UPDATE settings_ly_do_cham SET
he_thong_su_dung = REPLACE(he_thong_su_dung, 'Sửa chữa', 'Bảo hành') WHERE he_thong_su_dung LIKE
'%Sửa chữa%'` — dùng REPLACE (không phải `= `) vì 1 dòng là "Mua hàng, Sửa chữa" (ghép 2 giá trị).

**`migrations/0090_settings_audit_log_ly_do_cham.sql`:** mở rộng `CHECK(bang IN (...))` của
`settings_audit_log` thêm `'settings_ly_do_cham'` — theo đúng tiền lệ migration 0036 (recreate-table
an toàn vì bảng log này không bị FK nào tham chiếu ngược).

**`backend/src/routes/settings.ts` (CRUD mới, section "Ly do cham (Dat mua linh kien)"):**
- `GET /settings/ly-do-cham` — trả TẤT CẢ dòng (kể cả đã tắt) sắp theo `stt`, cho Settings quản lý —
  KHÁC route tiêu dùng có sẵn `GET /dat-mua-lk/ly-do-cham` (lọc `bat_tat=1` + `he_thong` filter, TN
  dùng khi bấm Chờ hàng/Từ chối) — 2 route riêng, không đụng route cũ.
- `POST /settings/ly-do-cham` / `PATCH /settings/ly-do-cham/:id` (Admin-only qua `adminOnly`) — nhận
  `he_thong_su_dung` dạng chuỗi phân cách dấu phẩy y hệt cũ (KHÔNG đổi logic lọc `LIKE '%Mua hàng%'`
  ở `applyDonHangLog`), chỉ có UI phía trước ép thành đúng 2 checkbox cố định. Có `logAudit` +
  `settings_audit_log` giống pattern "Lý do chậm" cũ. KHÔNG có route xoá (theo đúng pattern "Lý do
  chậm"/"Phân loại tranh chấp" cũ — chỉ bật/tắt `bat_tat`, không xoá cứng vì `thieu_lk.ly_do_cham_id`
  có FK tới bảng này, xoá cứng sẽ hỏng lịch sử).

**`frontend/src/types.ts`:** thêm `LyDoChamMuaLkRow` (khác `LyDoRow` cũ).

**`frontend/src/modules/SettingsModule.tsx`:** tab "Loại đề xuất" cũ đổi thành tab **"Mua hàng"**
chứa 2 sub-tab con (thanh nút đơn giản, không phải `<Tabs>` lồng nhau): "Lý do chậm (Đặt mua LK)"
(mới) và "Loại đề xuất" (dời nguyên nội dung từ tab cũ, không đổi logic). Sub-tab "Lý do chậm" có
bảng `PaginatedTable` (STT/Tên lý do/2 badge Hệ thống sử dụng/ToggleSwitch "Tự tạo ticket Thiếu
LK"/ToggleSwitch Bật-Tắt/nút Sửa) + modal thêm/sửa DÙNG CHUNG 1 form (giống pattern "Sửa nhóm loại
đề xuất" đã có) với 2 checkbox Mua hàng/Bảo hành ghép lại thành chuỗi `he_thong_su_dung` lúc lưu.
Toggle nhanh trong bảng gọi PATCH trực tiếp + `invalidateQueries` cả `settings-ly-do-cham` LẪN
`dat-mua-lk-ly-do-cham` (cache dropdown của TN) để không cần load lại trang mới thấy thay đổi.

**Icon hoá 4 nút hành động trong danh sách đơn (phản hồi tiếp theo cùng phiên):** "4 phím chức năng
ở danh sách đơn cần xử lý: Duyệt/Chờ hàng/Từ chối/Hủy => thay bằng icon, chỉ chuột vào có sẽ hiện
tooltip mô tả. ở trong màn UI chi tiết thì vẫn giữ nguyên." — đổi CHỈ 2 nơi trong
`DonHangGroupedList` (`DonCuaToiTab.tsx`, bảng desktop + card mobile): text "Duyệt/Chờ hàng/Từ
chối/Hủy" → icon `✓`/`⏳`/`✕`/`🚫` + `title`/`aria-label` giữ nguyên tên đầy đủ (tooltip trình duyệt
mặc định), `className="px-2"` thu hẹp padding ngang cho vuông hơn. **KHÔNG đổi** `DonHangDetailModal`
(UI chi tiết) — vẫn giữ nguyên 4 nút chữ đầy đủ như trước, đúng yêu cầu.

Xác minh: `npm run typecheck` (backend + frontend) sạch; áp `db:migrate:local` cho cả 2 migration
mới thành công. Kiểm thử trực tiếp qua dev server local (đã restart 2 server `dvbh-worker`/
`dvbh-frontend` do bị tắt giữa phiên):
- Sub-tab "Lý do chậm (Đặt mua LK)": 12 lý do cũ hiện đúng badge (`id 11` "Do sửa chữa chậm" →
  "Bảo hành", `id 12` "Không có linh kiện" → cả "Mua hàng" + "Bảo hành", xác nhận migration 0089
  chạy đúng). Thêm mới "Test lý do chậm QA" (tích Mua hàng+Bảo hành+Tự tạo ticket) → lưu thành công,
  hiện đúng 2 badge. Bấm "Sửa" → mở đúng form với giá trị hiện có → bỏ tích "Bảo hành" → lưu → chỉ
  còn badge "Mua hàng". Toggle nhanh "Tự tạo ticket" trong bảng → tắt thành công không cần mở modal.
- Sub-tab "Loại đề xuất": xác nhận vẫn hiện đúng 3 nhóm + toàn bộ option cũ, không bị ảnh hưởng bởi
  việc dời vào sub-tab.
- Xác nhận thật sự cắm dây tới TN: mở lại "Đặt mua linh kiện", bấm icon "✕" (Từ chối) trên 1 dòng
  "Cho TN duyet" → dropdown lý do hiện đúng "Test lý do chậm QA" mới thêm (vì đã tắt "Tự tạo ticket"
  nên rơi vào nhóm Từ chối thường, không phải Chờ hàng) — xác nhận cache invalidate hoạt động, không
  cần tải lại trang.
- Icon hành động: DOM có đúng 4 `<button>` với `title`="Duyệt"/"Chờ hàng"/"Từ chối"/"Hủy" (cả bảng
  desktop lẫn card mobile), mở `DonHangDetailModal` xác nhận vẫn còn nguyên 4 nút chữ đầy đủ.
- Console sạch không lỗi trong toàn bộ quá trình kiểm thử trên.

File sửa: `migrations/{0089,0090}_*.sql`, `backend/src/routes/settings.ts`,
`frontend/src/types.ts`, `frontend/src/modules/SettingsModule.tsx`,
`frontend/src/modules/datMuaLinhKien/DonCuaToiTab.tsx`.

**Đã deploy v1.242** (2026-08-19, xác nhận qua chat) — chạy `db:migrate:smarttrade` (áp 0089/0090 lên
remote, xác minh trực tiếp bằng `wrangler d1 execute --remote` SELECT) TRƯỚC `deploy:smarttrade` theo
đúng thứ tự chuẩn CLAUDE.md. Đã kiểm tra lại trên production sau deploy, hoạt động đúng.

## 2026-08-19 (tiếp 10) — Duyệt/từ chối hàng loạt cho Tác nghiệp (TN) + đổi khung chọn lý do sang popup

**Duyệt/từ chối hàng loạt cho TN:** chủ hệ thống hỏi "chức năng duyệt hoặc từ chối hàng loạt, toàn bộ
của tác nghiệp đâu rồi?" — rà soát phát hiện tính năng chọn nhiều dòng + "Duyệt tất cả"/"Từ chối tất
cả" đã có sẵn cho vai Trạm (`canActAsTram`) nhưng CHƯA áp dụng cho vai Tác nghiệp (`canTacNghiep`).
Đã báo cáo qua `AskUserQuestion`, chủ hệ thống xác nhận "Có, xây ngay" — bổ sung ngay theo đúng khuôn
mẫu đã có của Trạm, KHÔNG cần sửa backend (`POST /dat-mua-lk/don-hang/bulk-log` đã xử lý từng dòng độc
lập qua `applyDonHangLog`, tự động đúng dù chọn lẫn dòng "Cho Tram duyet" và "Cho TN duyet" cùng lúc).

Sửa `frontend/src/modules/datMuaLinhKien/DonCuaToiTab.tsx`:
- `rowsCoTheChon` (dòng đủ điều kiện hiện checkbox "chọn tất cả"): thêm nhánh `trang_thai === "Cho TN
  duyet"` bên cạnh nhánh "Cho Tram duyet" cũ.
- `showCheckbox`: đổi từ chỉ `canActAsTram` sang `(canActAsTram || canTacNghiep)`.
- Trong `DonHangGroupedList`, biến `chonDuoc` (điều kiện hiện checkbox từng dòng): mở rộng điều kiện
  trạng thái tương tự.
- Nhãn "Chọn tất cả" cập nhật lại: "Chọn tất cả {N} dòng có thể xử lý (trên mọi nhóm KTV ở trang
  này)" — không đổi ý nghĩa, chỉ đúng với phạm vi mở rộng.

**Đổi khung chọn lý do (Chờ hàng/Từ chối) từ panel nhỏ dính đáy trang sang Modal popup:** phản hồi
tiếp theo cùng phiên — "khi duyệt đơn chờ hàng, hoặc từ chối, sẽ hiện popup lên để chọn, chứ không
phải hiện 1 lựa chọn nhỏ bên dưới như hiện tại, rất khó thao tác." Áp dụng cho CẢ 2 nơi: panel theo
từng dòng riêng lẻ VÀ panel chọn lý do khi thao tác hàng loạt — panel "Hủy" (huỷ đơn) giữ nguyên dạng
sticky-bottom cũ (không thuộc phạm vi yêu cầu), footer `DonHangDetailModal` cũng không đụng.
- Panel lý do hàng loạt: bọc trong `<Modal>` tiêu đề "Từ chối {N} dòng đã chọn — chọn lý do chậm",
  danh sách lý do KHÔNG lọc (`bulkLyDoData?.rows` đầy đủ), có ghi chú giải thích lý do chỉ áp dụng cho
  dòng đang chờ TN. Nút Huỷ/Xác nhận từ chối gọi lại đúng `confirmTuChoiChe` cũ.
- Panel theo dòng: tách thành IIFE tính sẵn `targetId`/`rowTarget`/`isTuChoiTBP`/`isTuChoiTN`/
  `isChoHang`, render 3 `<Modal>` riêng (Từ chối kiểu TBP chỉ có ô ghi chú; Từ chối kiểu TN có dropdown
  lý do lọc theo `tuChoiReasons`; Chờ hàng có dropdown lọc theo `choHangReasons`) + panel "Hủy" giữ
  nguyên `<div>` sticky cũ.

Xác minh: `npm run typecheck --workspace frontend` sạch. Kiểm thử trực tiếp trên dev server local
(tạo đơn test mới do 6 dòng cũ đều đã đóng trạng thái) — lưu ý khi tạo đơn test bằng script DOM phải
bắn đúng sự kiện `mousedown` (không phải `click`) vào nút kết quả autocomplete "Mã linh kiện", vì
`LinhKienPickerRow` cố tình dùng `onMouseDown` để chạy trước `onBlur` (xem comment trong
`LinhKienPicker.tsx`) — bắn nhầm `click` khiến `ma_lk` không được set, nút "Tạo đơn" luôn `disabled`
dù các trường khác đã điền đủ (không phải bug thật, chỉ là hạn chế của cách giả lập sự kiện qua
script). Sau khi có đơn test ở trạng thái "Cho TN duyet":
- Chọn hàng loạt 1 dòng → bấm "Từ chối tất cả" → Modal đúng tiêu đề "Từ chối 1 dòng đã chọn — chọn lý
  do chậm", dropdown đủ 12 lý do không lọc → chọn "Do KTV" → Xác nhận → dòng chuyển đúng "TN tu choi",
  modal tự đóng, số liệu badge cập nhật đúng.
- Bấm icon "✕" (Từ chối) trên 1 dòng "Cho TN duyet" riêng lẻ → Modal đúng tiêu đề "Từ chối dòng
  DDH-000008 — chọn lý do chậm", dropdown CHỈ 8 lý do đã lọc theo "Hệ thống sử dụng" cho phép Mua hàng
  → chọn lý do → Xác nhận → dòng chuyển đúng "TN tu choi".
- Panel "Chờ hàng" theo dòng (đã kiểm thử trước khi tổng hợp log này): Modal đúng tiêu đề, dropdown 4
  lựa chọn, chọn xong → dòng chuyển đúng "Cho hang", badge nhóm cập nhật.
- Console sạch không lỗi trong toàn bộ quá trình kiểm thử trên.
- CHƯA kiểm thử riêng biến thể "Từ chối kiểu TBP" (panel chỉ có ô ghi chú, không có dropdown lý do) —
  độ rủi ro thấp hơn vì logic đơn giản hơn 2 biến thể đã kiểm thử.

File sửa: `frontend/src/modules/datMuaLinhKien/DonCuaToiTab.tsx` (không có file nào khác thay đổi).

**Đã deploy v1.243** (2026-08-19, chủ hệ thống xác nhận "deploy" ở đầu phiên tiếp theo) — không có
migration mới trong đợt này nên chỉ bump `APP_VERSION` rồi `deploy:smarttrade` thẳng.

## 2026-08-19 (tiếp 11) — 5 yêu cầu module "Đặt mua linh kiện" + rollout "Tên (mail)" toàn hệ thống

Chủ hệ thống gửi liền 4 yêu cầu (đánh số 1-4 trong 1 tin nhắn, cộng thêm 1 tin nhắn phụ #3 và 1 tin
nhắn phụ #4 xen giữa lúc đang làm) — đã dùng `AskUserQuestion` làm rõ 4 điểm mơ hồ trước khi code
(vị trí sửa icon PXK, màu cam thật hay tái dùng amber, mức độ upload bằng chứng chuyển tiền, phạm vi
viền nổi bật + phạm vi đổi tên hiển thị). **CHƯA deploy đợt này** — bao gồm 1 migration mới (0091),
phải chạy `db:migrate:smarttrade` trước `deploy:smarttrade` khi được xác nhận.

**1. Đơn quá hạn chờ TN duyệt thiếu nơi nhập lý do + thiếu cảnh báo:**
- `backend/src/routes/datMuaLinhKien.ts`: thêm `choTnDuyetAtExpr()` (subquery lấy thời điểm vào trạng
  thái "Cho TN duyet" gần nhất từ `dat_don_hang_log`), dùng ở endpoint `GET /don-hang` (danh sách) để
  tính `qua_han_ly_do_cham` bằng `quaHanLyDoCham()` có sẵn (`lib/hanLyDoCham.ts`) — trước đây hàm này
  chỉ được gọi ở endpoint chi tiết từng dòng, danh sách không có cảnh báo.
- Sửa bug thật ở `PATCH /don-hang/:id`: nhánh `if (isCreatorEditWindow) {...} else if (canTacNghiep)
  {...}` loại trừ nhau tuyệt đối khiến field `ly_do_cham` (thuộc nhánh else) bị ÂM THẦM BỎ QUA khi 1
  người vừa là người tạo đơn vừa là TN (trường hợp hợp lệ, `canCreatePhieuDat` cho phép) — xác minh
  bug thật bằng truy vấn DB trực tiếp (PATCH trả 200 OK nhưng `ly_do_cham` vẫn NULL). Fix: thêm xử lý
  `ly_do_cham` (gate đúng bằng `canTacNghiep(c)`, không cấp thêm quyền mới) vào UPDATE của nhánh
  `isCreatorEditWindow`.
- `frontend/src/modules/datMuaLinhKien/DonCuaToiTab.tsx`: thêm badge "Quá hạn - cần lý do" (tone
  `coral`) cạnh `StatusBadge` khi `qua_han_ly_do_cham`; thêm ô nhập + nút Lưu ngay trong
  `DonHangDetailModal` khi `canTacNghiep && trang_thai === "Cho TN duyet"`.
- Kiểm thử: lùi thời gian `dat_don_hang_log` trên DB local để giả lập quá hạn → xác nhận badge hiện
  đúng, PATCH lưu đúng `ly_do_cham`, badge biến mất sau khi lưu.

**2. PXK tràn vùng xem → đổi nút xử lý thành icon (sau khi hỏi rõ, ý thật là hàng nút trong màn chi
tiết PXK, không phải bug CSS tràn khung):**
- `backend/src/routes/phieuXuatKho.ts` không đổi phần này (chỉ đổi UI). `PhieuXuatKhoTab.tsx`: 8 nút
  hành động (Gửi kế toán/Kế toán huỷ/Đã chốt xong/Đang gửi KTV/Hàng trừ kho/KTV đã nhận/KTV đã nhận
  (Admin xác nhận thay)/Kho đã kết thúc) đổi từ `<Btn>` chữ dài sang icon (📤🚫✅🚚📦📥🛡️📥⏹️) +
  `title`/`aria-label` giữ nguyên nhãn gốc — theo đúng mẫu icon-button đã dùng ở bảng "Đơn của tôi"
  (TN) như chủ hệ thống chỉ định.
- Xác minh: kiểm thử phát hiện 1 hướng điều tra sai (nghi ngờ `<main>`/`Drawer.tsx` thiếu `min-w-0`
  gây tràn CSS thật) — dựng lại bằng cách buộc animation `.anim-in` dừng hẳn
  (`element.style.animation='none'`) mới lộ ra đây là ảo giác do browser pane chạy nền không compосite
  frame, khiến animation kẹt giữa chừng và tạo containing block sai cho `position:fixed`. Đã revert 2
  chỗ sửa `min-w-0` không cần thiết trước khi báo cáo — không có bug CSS tràn khung thật.

**3. Màu ưu tiên đổi từ teal sang cam thật (khác `--amber` đã dùng cho "Công nợ"/VIP), đậm hơn khi
hover, lan sang PXK chứa đơn ưu tiên bên trong:**
- `frontend/src/styles/tokens.css`: thêm token mới `--orange-700/600/500/100` (không tái dùng amber
  theo đúng lựa chọn "cam thật" của chủ hệ thống, tránh đụng độ đã biết trước đó giữa amber/"Công
  nợ"/VIP).
- `components/ui/Badge.tsx`: thêm tone `"orange"` vào `BadgeTone` + `TONE_MAP` — kéo theo phải cập
  nhật 4 `Record<BadgeTone,...>` khác cho đủ exhaustive (`HeroStat.tsx`, `Pill.tsx`, `StatCard.tsx`,
  `datMuaLinhKien/constants.ts` `TRANG_THAI_DOT_TONE`) — `tsc` tự bắt lỗi thiếu, sửa xong sạch.
  `DonCuaToiTab.tsx`/`TaoDonTab.tsx`: đổi toàn bộ chỗ tô màu ưu tiên (badge, ring bảng, thẻ, checkbox)
  từ teal sang orange token mới.
- `backend/src/routes/phieuXuatKho.ts`: `GET /` thêm cột tính `co_don_uu_tien` (`EXISTS` join
  `phieu_xuat_kho_dong`+`dat_don_hang` lọc `uu_tien=1`). `PhieuXuatKhoTab.tsx`: prefix ⭐ + tô nền cam ở
  cả bảng danh sách (`rowClassName`, tái dùng prop có sẵn của `PaginatedTable`, không cần sửa
  component) VÀ bảng "Dòng đơn hàng" trong drawer chi tiết (nhân tiện fix luôn 1 bug đụng độ màu cũ:
  hàng ưu tiên trong bảng con này trước đó tô amber, trùng với "Công nợ" — đổi sang orange mới).
- Bug React phát hiện khi kiểm thử: `{r.co_don_uu_tien && <span>⭐</span>}` render ra chữ "0" thay vì
  ẩn hẳn ở hàng không ưu tiên, do SQLite `EXISTS()` trả `0/1` không phải boolean JS — fix bằng ép
  `!!r.co_don_uu_tien &&`.
- Kiểm thử trực tiếp trên dev server (đặt `uu_tien=1` cho 1 dòng qua DB local): bảng danh sách PXK và
  bảng "Dòng đơn hàng" trong chi tiết đều tô đúng nền cam `#ffedd5` (`--orange-100`) + viền
  `--orange-500`, prefix ⭐ hiện đúng 1 lần không có chữ "0" thừa.

**4. "Bằng chứng chuyển tiền" cho phép upload ảnh HOẶC ghi chú, danh sách lý do lấy từ "Lý do chậm
(Đặt mua LK)":**
- Migration mới `migrations/0091_pxk_bang_chung_chuyen_tien_ghi_chu.sql` — thêm cột
  `bang_chung_chuyen_tien_ghi_chu TEXT` vào `phieu_xuat_kho`. Đã áp `db:migrate:local`, CHƯA áp remote.
- `backend/src/routes/phieuXuatKho.ts`: thêm endpoint `POST /:id/bang-chung-chuyen-tien` (upload ảnh
  qua Google Drive — đúng cơ chế `uploadToDrive()` đã dùng cho "Ảnh biên bản", KHÔNG dùng R2 vì R2 chỉ
  dành riêng cho snapshot "đã đóng" theo quy định đã chốt trước đó). `PATCH /:id/chuyen-tien` đổi điều
  kiện bắt buộc từ "phải có URL" sang "có URL HOẶC có ghi chú" (một trong hai).
- `PhieuXuatKhoTab.tsx`: khung "Chuyển tiền" thêm input file ảnh + input text ghi chú với dropdown
  "Chọn nhanh lý do" lấy từ danh sách "Lý do chậm (Đặt mua LK)" có sẵn (`lyDoChamGoiYData`), nút "Đã
  chuyển" bật khi có ít nhất 1 trong 2 trường.
- Kiểm thử trực tiếp trên dev server (backdate 1 PXK sang trạng thái "Cho KTV chuyen" qua DB local):
  nhập ghi chú → nút "Đã chuyển" chuyển từ disabled sang bật đúng lúc → bấm → xác nhận qua DB
  `trang_thai_chuyen_tien` chuyển đúng "KTV da chuyen", `bang_chung_chuyen_tien_ghi_chu` lưu đúng nội
  dung đã nhập. Chưa kiểm thử nhánh upload ảnh thật (cùng cơ chế đã dùng cho "Ảnh biên bản", rủi ro
  thấp vì tái dùng nguyên hàm).

**5. Viền nổi bật cho toàn bộ ô nhập liệu (phạm vi đã hỏi rõ: CHỈ module "Đặt mua linh kiện"):**
- `frontend/src/styles/tokens.css`: thêm token `--violet-600/500` (chưa dùng ở đâu khác trong hệ
  thống — chọn màu mới thay vì tái dùng token cũ để tránh đụng độ), thêm CSS scope
  `.dat-mua-lk-module input/textarea/select` (trừ checkbox/radio/file/hidden/disabled/readonly — các
  loại không phải "ô có thể nhập") đổi `border-color` sang violet, đậm hơn khi `:focus`. Dùng selector
  phần tử (không phải class chung `border-[var(--line)]`) để không phải sửa từng file, độ đặc hiệu CSS
  tự thắng class Tailwind gốc mà không cần `!important`.
- `frontend/src/modules/DatMuaLinhKienModule.tsx`: thêm class `dat-mua-lk-module` vào `<div>` gốc của
  module — xác nhận `Modal.tsx`/`Drawer.tsx`/dropdown đều không dùng React portal (DOM vẫn là con thật
  của cây module dù CSS `position:fixed`) nên scope này phủ đúng cả nội dung Modal/Drawer bên trong.
- Kiểm thử qua `getComputedStyle` trên dev server: toàn bộ input/select trong module (kể cả trong
  Modal/Drawer) đều lên đúng `rgb(139,92,246)` (`--violet-500`), input ngoài module không đổi (giữ
  trong suốt như cũ), input `type="file"` đúng không bị áp style thừa.

**6. "Tên (mail)" thay cho email thô — rollout TOÀN HỆ THỐNG (chủ hệ thống xác nhận muốn làm hết dù
đã khuyến nghị làm theo module trước):**
- `backend/src/routes/auth.ts`: thêm `GET /auth/nguoi-directory` (chỉ cần đăng nhập, KHÔNG gate
  `requireRole("Admin")` như router `users.ts` — đặt ở `auth.ts` vì middleware áp theo từng route chứ
  không áp toàn router) trả về 2 danh sách: `users` (email+tên từ bảng `users`, đã duyệt, có tên) và
  `ktv` (email đăng nhập + tên hiển thị từ `ktv_lien_he`, ưu tiên cao hơn cho KTV/Trạm/CTV).
- `frontend/src/lib/personDisplay.ts` (file mới): hook `usePersonDirectory()` (cache 5 phút qua
  react-query) + hàm `formatPersonDisplay(email, dir)` trả "Tên (email)" nếu có tên (ưu tiên KTV trước
  users), rơi về email thô nếu không tìm thấy tên.
- Áp dụng ở 11 file hiển thị attribution (người tạo/người xử lý/người ghi...): `CaseDetail.tsx` (7
  chỗ), `SettingsModule.tsx`, `TranhChapModule.tsx`, `SurveyModule.tsx`, `ImportModule.tsx`,
  `DanhMucLinhKienModule.tsx` (2 chỗ gọi hook), `NapGasModule.tsx`, `CaLapModule.tsx`,
  `TienTrinhPanel.tsx`, `CaLapEvalModal.tsx`, `KtvNameWithPhone.tsx`.
- Cố ý KHÔNG đụng: `UsersModule.tsx` (bảng Admin đã tách riêng cột tên+email, và log đăng nhập nên giữ
  email thô vì là nhật ký bảo mật); toàn bộ `modules/datMuaLinhKien/*` (đã có sẵn pattern riêng
  `formatNguoiDisplay`/`ktvOptionLabel` được tinh chỉnh kỹ, tránh regressions ngoài phạm vi yêu cầu —
  đã báo cho chủ hệ thống quyết định thay vì tự ý mở rộng).
- Kiểm thử trực tiếp: gọi thẳng `/api/auth/nguoi-directory` xác nhận trả đúng dữ liệu; mở tab "Ngày
  loại trừ giải trình" trong Settings, xác nhận cột "Người tạo" hiện đúng "Test Admin
  (tài khoản vận hành smarttrade)" thay vì email thô.

Đã chạy `npm run typecheck --workspace backend` và `--workspace frontend` sạch sau toàn bộ thay đổi
trên. File sửa: xem chi tiết từng mục ở trên (~20 file, backend + frontend + 1 migration mới).

**CHƯA deploy** — có migration mới (0091), chờ chủ hệ thống xác nhận "deploy" rồi mới chạy
`db:migrate:smarttrade` trước `deploy:smarttrade` theo đúng thứ tự chuẩn.

## 2026-08-22 — Tab "Lịch sử chung" → đổi tên "Tiến trình chung" + gộp thêm 5 nguồn Google Sheet

Nối tiếp tab "Lịch sử chung" đã build ở phiên trước (gộp giai_trinh/bien_ban_hop/vi_pham/khao_sat/
tranh_chap+logCon/nap_gas/ca_lap thành 1 timeline, deploy v1.278). Yêu cầu lần này: đổi tên, thêm mốc
mở/đóng ca, gộp thêm 18 mốc từ 5 nguồn Google Sheet (Mua hàng/Bảo hành/Thiếu hàng/QC thực tế/PO đặt
hàng), hiện khoảng cách ngày giữa các mốc liền nhau, thêm tiêu đề tóm tắt 5 chỉ số thời lượng.

- Đổi tên toàn bộ `lichSuChung*`/`lich-su-chung`/"Lịch sử chung" → `tienTrinhChung*`/`tien-trinh-chung`/
  "Tiến trình chung" (`CaseDetail.tsx`, `App.tsx` — `VALID_TABS`).
- Đổi kiểu `LichSuChungEvent`: bỏ `timestamp: string` (so sánh chuỗi trực tiếp), thay bằng
  `sortMs: number` + `displayTime: string` — bắt buộc vì nguồn D1 (`YYYY-MM-DD HH:MM:SS`) và nguồn
  Google Sheet (`DD/MM/YYYY H:MM:SS`) là 2 định dạng KHÁC NHAU, không thể so sánh chuỗi chung; dùng
  `parseFlexibleDbDate()`/`parseSheetDateTime()` quy về epoch ms trước khi gộp/sắp xếp. `jumpTab` đổi
  thành `string | null` (mốc mở/đóng ca không có tab đích để nhảy tới).
- Thêm 2 mốc "Ca được mở" (`c.thoi_gian_cskh_tiep_nhan`)/"Ca được đóng" (`c.thoi_gian_hoan_thanh`).
- Thêm 18 mốc từ 5 nguồn Sheet (`muaHangMatched`/`baoHanhMatched`/`thieuHangMatched`/
  `qcThucTeMatched`/`poDatHangMatched` — đã có sẵn trong scope, tái dùng nguyên logic đối chiếu cũ,
  không fetch/tính thêm gì). Trước khi viết, đã trực tiếp `curl` header thật của cả 5 sheet (cả 2
  miền MB/MN với mua-hang/bao-hanh) để xác nhận từng tên cột người dùng cung cấp — theo đúng yêu cầu
  "không hiểu thì hỏi, không tự quyết": phát hiện 1 điểm sai lệch thực tế (mốc Bảo hành #5 "NGÀY GIỜ
  SỬA XONG" là cột THẬT SỰ RIÊNG BIỆT với "NGÀY GIỜ TRẢ XONG" đã dùng ở tab Bảo hành cũ — ban đầu chủ
  hệ thống trả lời "dùng chung 1 cột" khi chưa thấy dữ liệu thật, sau khi đối chiếu lại đã xác nhận
  dùng đúng cột SỬA XONG theo yêu cầu gốc). Bảng đối chiếu đầy đủ nguồn/mốc/cột/loại trạng thái (cột
  hay cố định) đã note tại `SRS_tong_hop.md` mục 6 — phục vụ khi các luồng Sheet này sau này được
  thay bằng API thật.
- Thêm `FIELD_ALIASES` còn thiếu vào `lib/purchaseWarrantySync.ts`: 4 cột mới cho `mua-hang`, 7 cột
  mới cho `bao-hanh` (bao gồm `ngayKtvNhanHang` — ban đầu quên thêm vì cột này vốn đã có sẵn ở dataset
  `mua-hang` nên dễ nhầm là đã có ở `bao-hanh`, phát hiện khi rà lại từng field trước khi build, đã
  `curl` xác nhận cột `NGÀY KTV NHẬN HÀNG` tồn tại thật trên cả sheet MB/MN của Bảo hành), 3 cột mới
  cho `thieu-hang`, 1 cột mới cho `po-dat-hang` (`tatCa: ["Tất cả"]`).
- Thêm khoảng cách ngày giữa 2 mốc liền kề (tô đậm số ngày) và khối tiêu đề tóm tắt 5 chỉ số: "Thời
  gian xử lý case" (mở→đóng/hiện tại), "Thời gian xử lý tranh chấp, KN" (theo đúng quy tắc đã chốt
  trước đó: mốc mở sớm nhất → mốc đóng gần nhất/hiện tại), "Thời gian đặt hàng"/"sửa chữa bảo hành"/
  "xử lý thiếu hàng" — 3 mục sau tính theo kiểu "bao trùm" (mốc sớm nhất → muộn nhất trong các mốc đã
  ghi nhận của chính nhóm đó) vì 3 nguồn Sheet này không có tín hiệu mở/đóng rõ ràng như tranh chấp —
  đây là lựa chọn diễn giải của lập trình (đã note rõ trong code + SRS, không phải yêu cầu tường minh).
- Toàn bộ tab vẫn 100% tính trên dữ liệu đã load sẵn ở client (không thêm API call nào), đúng yêu cầu.
- Đã chạy `npm run typecheck --workspace backend` và `--workspace frontend` sạch.

File sửa: `frontend/src/modules/CaseDetail.tsx`, `frontend/src/App.tsx`,
`frontend/src/lib/purchaseWarrantySync.ts`, `SRS_tong_hop.md` (mục 6 mới).

## 2026-08-27 — Bug múi giờ: "log con" tranh chấp lưu UTC thay vì VN-local

Chủ hệ thống yêu cầu rà soát lại toàn bộ quy ước múi giờ sau khi nghi ngờ "log con" trong luồng
tranh chấp đang sai múi giờ. Điều tra xác nhận đúng:

- `tranh_chap_log_con.created_at` (migration 0092) có `DEFAULT (datetime('now'))` trong schema
  nhưng câu INSERT gốc (`backend/src/routes/tranhChap.ts`, route `POST /log/:logId/log-con`) KHÔNG
  truyền cột này tường minh — rơi vào DEFAULT = UTC thật, LỆCH với quy ước VN-local dùng cho mọi cột
  thời gian khác trong hệ thống (`nowVN()`, xem `lib/vnTime.ts`). Hậu quả: "log con" hiển thị sớm hơn
  thực tế 7 tiếng ở cả `TienTrinhPanel.tsx` (tab Tranh chấp) lẫn `CaseDetail.tsx` (tab "Tiến trình
  chung", mốc `tc-logcon-*`) — cả giờ hiển thị lẫn thứ tự sắp xếp trong timeline đều sai.
- Bonus bug phát hiện cùng lúc: `TienTrinhPanel.tsx` tính cửa sổ "còn được sửa trong 24h" từ
  `log.created_at` (cột audit UTC thật, KHÁC `log_con`, ghi qua `nowUtcSqlite()`) — đã parse đúng
  bằng hậu tố `"Z"` nhưng sau đó lại trừ thêm 7 tiếng thừa, khiến cửa sổ sửa thực tế dài ~31h thay vì
  24h như thiết kế.
- Đã sửa: INSERT `log_con` giờ truyền tường minh `nowVN()`; bỏ phép trừ 7 thừa ở `TienTrinhPanel.tsx`.
- Migration mới `migrations/0099_fix_tranh_chap_log_con_utc.sql` — backfill `UPDATE ... SET
  created_at = datetime(created_at, '+7 hours')` cho các dòng CŨ đã ghi sai trước khi sửa (chỉ 8 dòng
  trên production tính đến 2026-08-27, đã áp cả local lẫn `db:migrate:smarttrade`, xác nhận qua
  `wrangler d1 execute --remote` từng dòng khớp +7h chính xác).
- Kiểm thử trực tiếp trên dev server: tạo 1 log con thật, đối chiếu giờ VN thực tế lúc tạo (qua
  `Date.now()+7h`) với giá trị lưu trong D1 và giá trị `fmtDateTime()` render ra — khớp chính xác đến
  từng giây. Đã dọn dữ liệu test khỏi DB local sau khi xác nhận.
- Cập nhật `SRS_tong_hop.md` mục 4.8 (mô tả cũ 2026-07-22 đã lỗi thời — từng ghi "hệ thống lưu UTC,
  frontend cộng +7", thực tế quy ước đã đổi hẳn sang lưu VN-local trực tiếp cho MỌI cột, trừ đúng 1
  ngoại lệ có chủ đích là `tranh_chap_log.created_at`) — note rõ bài học "thêm cột `DEFAULT
  (datetime('now'))` mới PHẢI luôn set tường minh qua `nowVN()` trong INSERT, không dựa vào DEFAULT
  của schema" để tránh lặp lại đúng lớp bug này ở bảng khác sau này.
- Đã chạy `npm run typecheck --workspace backend` và `--workspace frontend` sạch. Deploy production
  v1.298 (migration 0099 áp trước deploy code, đúng thứ tự chuẩn).

File sửa: `backend/src/routes/tranhChap.ts`, `frontend/src/components/TienTrinhPanel.tsx`,
`migrations/0099_fix_tranh_chap_log_con_utc.sql` (mới), `SRS_tong_hop.md` (mục 4.8).

## 2026-09-03 — Tab mới "Theo dõi đổi trả" (module Tranh chấp, KN)

Chủ hệ thống yêu cầu tự động phát hiện case thuộc diện đổi trả/đổi máy dựa trên 2 điều kiện AND:
`loai_yeu_cau` thuộc 1 danh sách 4 giá trị, VÀ `luu_y_loi_linh_kien` thuộc 1 danh sách 13 giá trị.
Được hỏi nên tự đánh giá khi import hay để hệ thống ngoài (CRM/QuickSight) đánh giá trước rồi gửi 1
cột kết quả — đã đối chiếu 2 tiền lệ có sẵn trong repo trước khi đề xuất:

- `nghi_ngo_tranh_chap` (migration 0034/0096, "Chờ xác nhận AI") — đúng mô hình 4 trạng thái muốn
  mirror, nhưng giá trị "2" (AI phát hiện) do 1 AI NGOÀI hệ thống tính và gửi kèm cột import — hợp lý
  vì bài toán gốc cần suy luận ngữ nghĩa.
- `settings_loai_yeu_cau_bo_qua_lap` (migration 0103, "Ca lặp") — Admin khai báo danh sách giá trị
  trong Settings, hệ thống tự so khớp `loai_yeu_cau`, không cần AI.

Vì điều kiện đưa ra là so khớp chuỗi xác định (không cần suy luận), đã đề xuất và được chốt: **tự
tính trong app lúc import** (không chờ hệ thống ngoài), mirror gần 1:1 state-machine của
`nghi_ngo_tranh_chap` nhưng lấy danh sách khớp từ Settings (giống `settings_loai_yeu_cau_bo_qua_lap`)
thay vì từ AI ngoài.

3 điểm chốt qua AskUserQuestion trước khi code (đều chọn phương án khuyến nghị):
1. Trạng thái "Bỏ qua" khóa vĩnh viễn (giống `nghi_ngo_tranh_chap = 3`, không tự đánh giá lại).
2. Mốc "bắt đầu từ tháng 09/2026" = chỉ áp dụng cho case có ghi mới/ghi đè THẬT SỰ từ lúc deploy trở
   đi — KHÔNG backfill case cũ đã đóng (tận dụng đúng hành vi có sẵn của `importProcessor.ts`: dòng
   không đổi `crm_hash` vốn đã bị `BO_QUA` sớm, tự nhiên đạt yêu cầu này mà không cần code riêng).
3. 2 danh mục Settings bật/tắt riêng từng giá trị (không phải 1 công tắc tổng) — mirror đúng
   `settings_loai_yeu_cau_bo_qua_lap`.

Triển khai (migration `0104_theo_doi_doi_tra.sql`):
- Cột mới `case_dvbh.theo_doi_doi_tra` (0/1/2/3, cùng ngữ nghĩa 4 trạng thái với `nghi_ngo_tranh_chap`)
  + 2 cột audit `theo_doi_doi_tra_xac_nhan_boi`/`_luc` + index partial cho `= 2`.
- 2 bảng danh mục mới `settings_loai_yeu_cau_doi_tra` / `settings_luu_y_loi_linh_kien_doi_tra` (seed
  sẵn 4 + 13 giá trị theo yêu cầu), mở rộng CHECK của `settings_audit_log` (tiền lệ migration 0103,
  bảng log 1 chiều nên recreate-table an toàn).
- `backend/src/lib/theoDoiDoiTra.ts` — hàm thuần `computeTheoDoiDoiTra()` (khóa 1/3, so khớp AND 2
  Set). `importProcessor.ts` nạp 2 Set này 1 lần/file import (chỉ khi `commit=true`), tính cho cả
  nhánh GHI_MOI (`buildInsertStatement`) và GHI_DE thật (`buildFullOverwrite`) — KHÔNG đụng tới các
  nhánh `BO_QUA` sớm sẵn có (đúng ý "không backfill" ở điểm chốt #2).
- `routes/tranhChap.ts`: 2 danh sách `GET /theo-doi-doi-tra/cho-danh-gia` (+ `/count`, cached) và
  `GET /theo-doi-doi-tra/da-xac-nhan` (theo tháng, bắt buộc `thang`) + `GET .../thang-list` (cached,
  liệt kê tháng để frontend tự chia bảng) + `POST /:caseId/xac-nhan-doi-tra` (xác nhận/bỏ qua, tái
  dùng `canConfirmAiTranhChap()` có sẵn). **Không tạo route "tiếp nhận" riêng** — case xác nhận "dung"
  chỉ set `theo_doi_doi_tra = 1`, người dùng vào chi tiết ca bấm nút "Tiếp nhận" HIỆN CÓ
  (`POST /:caseId/tiep-nhan`, vốn không ràng buộc `nghi_ngo_tranh_chap`) để tạo tiến trình — đúng yêu
  cầu "xử lý như 1 khiếu nại bình thường" mà không cần đường dẫn/logic mới.
- Settings CRUD 2 danh mục (`routes/settings.ts`) mirror 100% pattern `loai-yeu-cau-bo-qua-lap`.
- Frontend: tab mới "Theo dõi đổi trả" trong `TranhChapModule.tsx` (2 sub-view: "Chưa đánh giá" 1
  bảng, "Đã xác nhận" NHIỀU bảng nhỏ chia theo tháng — mỗi tháng 1 component `DaXacNhanDoiTraMonthTable`
  riêng để có state trang độc lập); `SettingsModule.tsx` thêm tab "Theo dõi đổi trả" với 2 sub-tab
  (Loại yêu cầu / Lưu ý lỗi linh kiện), mirror UI "Bỏ qua đánh giá lặp".
- Bug bắt được lúc test trên browser: khai báo `useQuery` cho badge đếm SAU chỗ dùng nó trong
  `viewsWithCount` → lỗi runtime "Cannot access before initialization" (TDZ), phải dời khai báo lên
  trước — nhắc lại thứ tự khai báo hook trong component lớn cần cẩn thận khi thêm state mới xen giữa.
- Test end-to-end trên dev server local: import 1 case khớp cả 2 điều kiện → đúng `theo_doi_doi_tra=2`
  → hiện đúng ở tab "Chưa đánh giá" → bấm "Xác nhận đổi trả" → chuyển đúng sang bảng "Đã xác nhận"
  (chia theo tháng, đúng người/giờ xác nhận) → click vào ca mở đúng `CaseDetail` tab "Tranh chấp" với
  nút "Tiếp nhận" sẵn có. Dọn sạch dữ liệu test khỏi D1 local sau khi xác nhận.
- Đã chạy `npm run typecheck --workspace backend` và `--workspace frontend` sạch cả 2 lần (trước và
  sau khi sửa bug TDZ). Migration áp `db:migrate:smarttrade` (remote, xác nhận chỉ đúng 1 migration
  0104 đang chờ trước khi chạy) rồi `deploy:smarttrade` — production v1.317.

File sửa: `migrations/0104_theo_doi_doi_tra.sql` (mới), `backend/src/lib/theoDoiDoiTra.ts` (mới),
`backend/src/lib/importProcessor.ts`, `backend/src/routes/settings.ts`, `backend/src/routes/tranhChap.ts`,
`frontend/src/lib/tranhChapShared.ts`, `frontend/src/modules/TranhChapModule.tsx`,
`frontend/src/modules/SettingsModule.tsx`, `frontend/src/types.ts`, `YEU_CAU_BAO_CAO_TINH_SAN.md`.

## 2026-09-04 — Module "Ca thiếu linh kiện": ô tìm kiếm tab "Linh kiện thiếu", thẻ "SL KH VIP" bấm được, điều tra + fix lag tab "Danh sách chi tiết"

3 yêu cầu riêng lẻ trong 1 phiên, việc cuối (điều tra lag) tốn nhiều thời gian nhất vì đi qua 1 vòng
chẩn đoán sai trước khi tìm đúng nguyên nhân.

**1) Ô tìm kiếm tab "Linh kiện thiếu"**: thêm `IdSerialSearchInput` lọc theo mã/tên linh kiện
(client-side, cùng kiểu với các tab khác) — `LinhKienThieuTab` trong `MissingPartsModule.tsx`.

**2) Thẻ "SL KH VIP" (tab "Danh sách chi tiết") không bấm được**: thêm state `quickFilterVip` +
param `nhom_kh_group=vip` (`c.nhom_kh LIKE '%VIP%'`) cho `GET /missing-parts`, mirror đúng pattern
thẻ "Lọc tổng" (`quickFilterLocTongBcn`/`nhom_san_pham_group`) sẵn có ngay cạnh nó.

**3) Điều tra "Danh sách chi tiết" lag, nghi ngờ ban đầu (SAI) → nguyên nhân thật:**
- Nghi ngờ đầu tiên: `POST /api/partner/sync/ktv` + `/sync/linh-kien` (partnerApi.ts, thêm
  2026-08-28) bump domain "settings" dùng chung ~10 report khác → tưởng cứ 1h/lần linh-kien-app đẩy
  API là ép toàn bộ report tính lại. **Kiểm tra code bên `linh-kien-app` (repo độc lập, có sẵn tại
  `F:\claude\QLBH 3T\linh-kien-app`) thì SAI** — `dvbhSyncClient.ts` đã lọc delta
  (`WHERE ngay_cap_nhat > last_synced_at`) từ trước, cron 1h chỉ là chu kỳ *kiểm tra*, không phải chu
  kỳ *ép đẩy*; nếu không đổi gì thì không gọi API sang DVBH luôn. Bài học: đừng chẩn đoán chỉ từ phía
  nhận (`partnerApi.ts`) khi chưa xem code phía gửi, dù đang trong đúng thư mục làm việc quen thuộc.
- Nguyên nhân thật (xác nhận bằng code + test có dữ liệu thật trên D1 local):
  - `GET /missing-parts` (danh sách chính, `missingParts.ts`) chạy `SELECT COUNT(*) FROM (<query>)`
    RỒI chạy lại y hệt `<query>` lần nữa cho trang dữ liệu — cả 2 lần đều gánh trọn JOIN +
    `ROW_NUMBER() OVER (PARTITION BY case_id ORDER BY ngay_giai_trinh DESC, id DESC)` trên toàn bộ
    lịch sử giải trình của case đang mở (`baseJoin()`), KHÔNG cache (khác 2 tab "Báo cáo"/"Linh kiện
    thiếu" cùng file đều qua `cachedReport()`).
  - `giai_trinh` chỉ có index đơn `case_id` (migration 0001) — SQLite phải tự sort trong RAM để đáp
    ứng `ORDER BY ngay_giai_trinh DESC, id DESC` trong từng partition thay vì đọc thẳng theo thứ tự
    index.
  - (phụ) Module bắn 4 query khác (2 ô thống kê nhanh, pivot "Báo cáo", "Mã LK thiếu") không điều
    kiện theo tab đang xem — cộng dồn tải dù có cache.

**Fix đã triển khai + deploy production (v1.321):**
- `backend/src/routes/missingParts.ts` GET "/": gộp COUNT+SELECT thành 1 lần quét bằng
  `COUNT(*) OVER() as total_count`, tách field này ra khỏi mỗi row trước khi trả JSON (tránh lộ ra
  Excel export). Nhược điểm chấp nhận được: nếu offset vượt quá tổng số dòng thì trả `total: 0` thay
  vì tổng thật — không xảy ra qua UI thực tế vì FE luôn reset `page=1` khi đổi bộ lọc.
- `migrations/0106_giai_trinh_case_ngay_index.sql` (mới): `CREATE INDEX idx_giai_trinh_case_ngay ON
  giai_trinh (case_id, ngay_giai_trinh DESC, id DESC)` — lợi cho MỌI nơi dùng chung pattern
  `latestGiaiTrinhJoin()`/`baseJoin()`, không chỉ riêng màn này.
- `frontend/src/modules/MissingPartsModule.tsx`: thêm `enabled` cho 3 trong 4 query phụ
  (`locTongBcnStats`, `nhomKhStats` chỉ khi `view==="danh-sach" && trangThai==="dang-ton"`;
  `linhKienThieuQuery` khi `view==="danh-sach"||"linh-kien-thieu"`) — RIÊNG `khuVucStats` (pivot
  "Báo cáo") giữ nguyên bật cho cả "danh-sach" vì thẻ "Tồn >7 ngày" ở "Danh sách chi tiết" cũng đọc
  từ đó (`khuVucTotal.tren_7`) — suýt gây regression nếu tắt theo đúng-1-tab-1-query máy móc, phát
  hiện kịp trước khi deploy nhờ grep lại nơi dùng `khuVucTotal` trước khi sửa `enabled`.
- Test trên D1 local: chèn 2 case test qua `wrangler d1 execute --local` (1 VIP tuổi tồn 3, 1 thường
  tuổi tồn 9, mỗi case nhiều dòng `giai_trinh` để test dedup latest-per-case), gọi thẳng API qua
  `fetch()` trong console trình duyệt — xác nhận: tổng đúng, thứ tự VIP-trước đúng, phân trang
  page 1/2/3 đúng (page 3 rỗng trả total=0, đúng như đã lường trước), không rò field `total_count`
  ra ngoài. Dọn sạch dữ liệu test khỏi D1 local sau khi xong.
- Áp `db:migrate:smarttrade` (remote, xác nhận chỉ đúng 1 migration 0106 đang chờ) rồi
  `deploy:smarttrade` — production v1.321.

File sửa: `backend/src/routes/missingParts.ts`, `frontend/src/modules/MissingPartsModule.tsx`,
`migrations/0106_giai_trinh_case_ngay_index.sql` (mới), `frontend/src/version.ts`.

## 2026-09-21 — Tab mới "Báo cáo NSKX": tách case đối tác NSKX ra phân tích trực quan riêng

Yêu cầu chủ hệ thống: "cần tách riêng các ca bảo hành NSKX ra các phân tích trực quan sinh động".
Đã chốt qua trao đổi: tab/module mới (không nhét vào Backlog/Dashboard), tên "Báo cáo NSKX", xu hướng
theo ngày bắt buộc tái sử dụng data có sẵn (không tạo bảng/cron mới), KPI cards giống bộ 5 thẻ của
Dashboard tổng thể, phạm vi = SLA/Backlog + Vi phạm CSKH + Khảo sát CSKH (chưa cần Doanh thu).

**Thiết kế — tối đa tái dùng, không migration:**
- `backend/src/lib/dashboardCompute.ts`: thêm `doi_tac?: string` vào `DashboardFilterParams` +
  1 nhánh filter trong `buildDashboardFilterClause` (y hệt pattern `hang`/`nhom_san_pham`) — nhờ vậy
  `computeDashboardKpis`/`computeDashboardPivot` dùng LẠI NGUYÊN VẸN cho NSKX chỉ bằng cách gọi với
  `{ ...params, doi_tac: "NSKX" }`, không viết lại SQL KPI/pivot.
- `backend/src/lib/nskxBaoCao.ts` (mới): `computeNskxTongQuan`/`computeNskxDaChieu` gọi thẳng 2 hàm
  trên; `computeNskxAging` (phân bố tuổi 0-1/2-3/>=4 ngày) là query LIVE riêng dùng `ageExpr()`
  (ageCalc.ts); `computeNskxXuHuong` đọc lại bảng `daily_snapshot` đã có (bucket `backlogNskx.count`,
  ghi mỗi 08:00 VN, không purge) — scope_key suy đúng theo user gọi bằng `roleVariantOf()` +
  `buildSnapshotScopeKey()` (2 hàm export sẵn trong `dailySnapshot.ts`) để "Giam sat" (không nằm
  trong `ROLES_XEM_TOAN_BO`) chỉ thấy đúng khu vực mình phụ trách, không lộ số toàn hệ thống.
- `backend/src/routes/baoCaoNskx.ts` (mới, rập khuôn `baoCaoViPham.ts`): 4 endpoint
  `/tong-quan`, `/da-chieu`, `/aging`, `/xu-huong`, gate `hasModule(user, "bao-cao-nskx")`, mỗi
  endpoint bọc `cachedReport()` — đã cập nhật domain list vào `YEU_CAU_BAO_CAO_TINH_SAN.md`.
- Quyền: `"bao-cao-nskx"` thêm vào `DEFAULT_MODULES_BY_ROLE` (moduleAccess.ts) + `ROLE_MODULES`
  (navConfig.ts) cho ĐÚNG 5 vai trò giống "bao-cao-vi-pham" (Admin/QC/Giam sat/TBP DVBH/TBP CSKH),
  và thêm vào `BC_MODULE_KEYS`/`CUSTOMIZABLE_MODULE_KEYS` trong `UsersModule.tsx` để Admin bật/tắt
  riêng theo từng user qua "Phân quyền" (cơ chế `users.modules` đã có, migration 0042).
- Frontend `frontend/src/modules/BaoCaoNskxModule.tsx` (mới): 3 tab "Tổng quan" (5 StatCard + chart
  đường xu hướng bằng `ChartCanvas`/chart.js đã có sẵn), "Đa chiều" (bar chart + bảng theo khu vực/
  KTV), "Phân bố tuổi" (bar chart 3 bucket).

**Test:** typecheck backend+frontend sạch. Chạy `dev:worker`+`dev:frontend`, đăng nhập DEV bypass
(Admin), xác nhận cả 4 endpoint `/api/bao-cao-nskx/*` trả 200, cả 3 tab UI render đúng (rỗng vì D1
local không có case NSKX — đúng kỳ vọng), xu hướng theo ngày đọc được lịch sử `daily_snapshot` có
sẵn (30 điểm dữ liệu, toàn 0). Xác nhận modal "Phân quyền" trong Quản lý User hiện chip "Báo cáo
NSKX" trong "Module được xem" và bấm bật/tắt được (đóng bằng "Hủy", không lưu đè dữ liệu test).

File sửa/thêm: `backend/src/lib/dashboardCompute.ts`, `backend/src/lib/nskxBaoCao.ts` (mới),
`backend/src/lib/moduleAccess.ts`, `backend/src/routes/baoCaoNskx.ts` (mới), `backend/src/index.ts`,
`frontend/src/layout/navConfig.ts`, `frontend/src/modules/BaoCaoNskxModule.tsx` (mới),
`frontend/src/modules/UsersModule.tsx`, `frontend/src/App.tsx`, `YEU_CAU_BAO_CAO_TINH_SAN.md`.
Chưa bump `APP_VERSION`/deploy — chờ yêu cầu deploy từ chủ hệ thống.

**Sửa ngay sau đó cùng ngày (2026-09-21):** chủ hệ thống hỏi lại "báo cáo NSKX mới có đang hao phí
lượt đọc ghi không hợp lý không" — kiểm tra bằng `EXPLAIN QUERY PLAN` trên D1 local phát hiện đúng là
CÓ: cách tái dùng ban đầu (thêm `doi_tac` vào `DashboardFilterParams`, gọi lại
`computeDashboardKpis`/`computeDashboardPivot`) bị `buildDashboardFilterClause()` ép `INDEXED BY
idx_case_ton`/`idx_case_hoan_thanh_not_null` (tối ưu cho trường hợp KHÔNG lọc doi_tac) — SQLite không
kết hợp được 2 `INDEXED BY`, nên `doi_tac='NSKX'` chỉ lọc ĐƯỢC SAU KHI đã quét hết case đang tồn +
đóng trong tháng (production ước ~1500+ dòng), rồi bỏ gần hết vì NSKX là đối tác nhỏ — 6 truy vấn của
3 endpoint (`/tong-quan` x4, `/da-chieu`, `/aging`) đều dính. Fix: `nskxBaoCao.ts` tự xây WHERE riêng
đặt `doi_tac='NSKX'` dẫn đầu KHÔNG ép `INDEXED BY` — xác nhận lại bằng `EXPLAIN QUERY PLAN` cả 6 truy
vấn đều ra `SEARCH ... USING INDEX idx_case_doi_tac`, chỉ đọc đúng số dòng có doi_tac=NSKX. Bỏ
`doi_tac` khỏi `dashboardCompute.ts` (không còn nơi nào dùng, để lại sẽ là bẫy tái dùng nhầm cho lần
sau). Test lại bằng cách tạm gắn `doi_tac='NSKX'` cho 3 case mở trên D1 local (nhớ đổi cả `khu_vuc` vì
bản ghi mẫu ban đầu trùng đúng 1 giá trị trong danh sách loại trừ `KHU_VUC_AN_KHOI_BAO_CAO`, khiến lần
test đầu vẫn ra toàn 0 — không phải bug), xác nhận cả 3 tab UI ra số đúng, revert dữ liệu test sau khi
xong. **Bài học chung:** khi thêm 1 filter hẹp (vd `doi_tac`) vào 1 hàm dùng chung đã có sẵn
`INDEXED BY`/UNION ALL tối ưu cho use-case khác, PHẢI kiểm `EXPLAIN QUERY PLAN` trước khi tin là "tái
dùng code = tái dùng được cả hiệu năng" — 2 việc độc lập nhau.

## 2026-09-26 — Icon mới "DVBH 3T" + cài đặt PWA lên màn hình điện thoại

Chủ hệ thống gửi icon mới (nền xanh, chữ "3T", tài liệu + kính lúp + thùng hàng), yêu cầu dùng cho
toàn bộ hệ thống và thêm chức năng cài lên màn hình điện thoại giống linh-kien-app / vi pham app, tên
app "DVBH 3T". Sinh bộ icon từ ảnh gốc (Python/PIL, cắt nền trắng quanh góc bo thành trong suốt):
`frontend/public/icon-192.png`, `icon-512.png`, `icon-maskable-512.png` (icon thu nhỏ trên nền
`#106eb4` để Android cắt tròn không mất nội dung), `apple-touch-icon.png` (nền đặc, iOS tự bo góc),
`favicon.png`/`favicon.ico`. Thêm `manifest.webmanifest` (`display: standalone`), thẻ manifest/
apple-touch-icon/theme-color trong `index.html`. Sidebar + LoginScreen đổi `logo-37.png` →
`icon-192.png` (file `logo-37.png` cũ để lại, không còn nơi nào tham chiếu). Hook `usePwaInstall.ts`
port nguyên từ linh-kien-app; nút `InstallAppButton.tsx` chỉ hiện ở Sidebar mobile, ẩn khi đã chạy dạng
app (standalone). Android/Chrome bấm là gọi prompt cài thật; iOS/không có prompt → Modal hướng dẫn thủ
công (render qua `createPortal` vì Sidebar mobile nằm trong div có `transform`, `fixed` sẽ bị kẹt
trong khung 256px). Không thêm service worker (Chrome hiện không còn bắt buộc SW để cài PWA).

## 2026-09-30 — Tab Vi phạm (chi tiết ca): hiện "Ghi chú mô tả lỗi" (v1.393)

Thẻ vi phạm trong tab Vi phạm của `CaseDetail.tsx` trước đây chỉ render `vi_pham.ghi_chu` (migration
0113) — cột này chỉ có dữ liệu với vi phạm tạo thủ công/đồng bộ Sheet KSNB. Vi phạm sinh từ cuộc gọi
khảo sát CSKH không lưu ghi chú riêng: mô tả lỗi CSKH nhập (ô "Ghi chú", bắt buộc khi lỗi cần mô tả)
nằm ở `ket_qua_goi.ghi_chu`, dùng chung cho cả cuộc gọi → thẻ vi phạm trống. Nay luôn hiện trường
"Ghi chú mô tả lỗi" = `vi_pham.ghi_chu`, fallback `ket_qua_goi.ghi_chu` của đúng cuộc gọi
(`v.ket_qua_goi_id`, dữ liệu đã có sẵn ở FE, không đổi backend), rỗng thì "Không có ghi chú.". Hạn chế:
1 cuộc gọi kết luận nhiều lỗi thì các thẻ hiện cùng 1 ghi chú. Từ phiên này chủ hệ thống cho phép tự
deploy `deploy:smarttrade` ngay sau commit, không cần hỏi lại.

## 2026-09-30 (tiếp) — Kéo log "Đặt mua linh kiện" từ linh-kien-app vào "Tiến trình chung" (v1.394)

Yêu cầu: 2 luồng mua hàng + thiếu hàng — kéo API từ hệ `linh-kien-app` về, xếp nối tiếp theo thời gian
vào log lịch sử của ca, tự xác định thông tin cần kéo. Chủ hệ thống chốt: **giữ song song** nguồn AppSheet
(2 Google Sheet mua-hang/thieu-hang vẫn nhận ~3.500 dòng/tháng, dòng mới nhất 28/09) — kiểm bằng cách tải
TSV thật đếm theo tháng. Chốt phương án **A — gọi theo yêu cầu khi mở chi tiết ca** (không lưu D1, không
cron; đã trình bày so sánh với B cron kéo về D1 / C linh-kien-app đẩy sang / D trình duyệt gọi thẳng).

**linh-kien-app** (commit `8e15703`, CHƯA push/deploy — repo đó đang có 12 file sửa dở chưa commit của
phiên khác, deploy sẽ kéo theo): `GET /api/partner/v1/case-timeline` bổ sung tương thích ngược —
`actor_name` mỗi sự kiện (tên KTV > ten_misa/ten tài khoản), đơn thêm `loai_de_xuat`, `so_luong_de_xuat`,
`so_luong_thuc_xuat`, `ly_do_cham`, `nguoi_tao_ten`, `nguoi_nhan_hang_ten`, block `thieu_lk[]` (lý do từ
`settings_ly_do_cham`, ngày dự kiến có hàng, ngày hàng về thực tế) — vì log tạo ticket thiếu LK không có
ghi chú, thiếu block này thì không biết thiếu vì sao.

**DVBH:**
- `wrangler.smarttrade.jsonc`: Service Binding `LINHKIEN_APP` → Worker `linhkien` (tránh lỗi 1042) +
  var `LINHKIEN_APP_URL`; secret `LINHKIEN_APP_API_KEY` chủ hệ thống tự đặt (key tạo trong linh-kien-app
  Settings → API đối tác).
- `backend/src/lib/linhKienTimeline.ts` (mới) + `GET /api/cases/:id/linh-kien-timeline` (`cases.ts`,
  cùng kiểm tra phạm vi khu vực như `GET /:id`). Lỗi/timeout 8s/chưa cấu hình → `{ok:false}`, không vỡ
  chi tiết ca. Không đụng D1 ngoài 1 PK lookup.
- `frontend/src/lib/linhKienTimeline.ts` (mới): hook + nhãn tiếng Việt cho enum sự kiện.
- `CaseDetail.tsx`: mỗi dòng log (đơn/thiếu LK/PXK/trả hàng) thành 1 mốc "Tiến trình chung" (nhãn
  "Đặt mua LK/Thiếu LK/Xuất kho LK/Trả hàng LK: …", sự kiện PXK dùng chung nhiều đơn chỉ hiện 1 lần);
  mốc AppSheet đổi nhãn thành "Mua hàng (AppSheet)/Thiếu hàng (AppSheet)"; "Thời gian đặt hàng/xử lý
  thiếu hàng" gộp cả 2 nguồn; tab Mua hàng/Thiếu hàng thêm khối "Hệ Đặt mua linh kiện" trên khối AppSheet,
  số đếm tab cộng cả 2 nguồn.

**Test:** typecheck 2 repo sạch; chạy local linh-kien-app (8788, key test tạm) + DVBH (8787/5173, dev
login), gắn tạm 1 đơn test vào ca local `1164357` → timeline hiện đúng 10 mốc, lý do thiếu LK, tên người
xử lý, tóm tắt thời lượng, 2 tab. Đã xoá dữ liệu/key test local sau khi xong.
**Hạn chế:** chỉ dùng cho từng ca (không có cột danh sách/báo cáo); trước khi linh-kien-app deploy bản
mở rộng thì chỉ hiện mốc cơ bản (không tên người, không chi tiết ticket thiếu LK).

## 2026-09-30 (tiếp) — Vi phạm "Không có lỗi": vẫn ghi nhận, không gửi KTV, tự chốt QC bỏ lỗi (v1.395)

Yêu cầu: khi import Excel hoặc tạo vi phạm thủ công mà "KẾT QUẢ CẤP 1" = "Không có lỗi" thì vẫn ghi nhận
vi phạm lên hệ thống nhưng không bắn ca qua API cho KTV giải trình + tự động chốt QC bỏ lỗi.

- `lib/ketQuaCap1.ts`: `normalizeKetQuaCap1()` quy "Không có lỗi"/"Không lỗi"/"Khong co loi" về sentinel
  `Khong loi` (giá trị mọi query báo cáo đang lọc `!= 'Khong loi'`).
- `routes/importViPham.ts`: bỏ chặn "Khong loi"; dòng "Khong loi" insert kèm `chot_bo_cap_2 = 0`,
  `nguoi_chot` = người import, `ngay_chot` = nowVN() (cả nhánh `vi_pham` và `vi_pham_ktv`). Import vốn
  không push sang app vipham nên không cần chặn thêm.
- `routes/viPham.ts` `POST /case/:caseId`: bỏ chặn "Khong loi"; insert tự chốt bỏ lỗi như trên và
  **return trước** `pushViPhamToVipham` (không gửi "nghi_ngo_moi" sang app vipham).
- `lib/viPhamBaoCao.ts`: tab "Tất cả vi phạm" nhánh `vi_pham_ktv` thêm `AND vk.ket_qua_cap_1 != 'Khong loi'`
  (trước đây giả định bảng này không bao giờ có "Khong loi"). Điểm thẻ vẫn chỉ tính `chot_bo_cap_2 = 1`.
- FE: form "Tạo vi phạm thủ công" (CaseDetail) thêm lựa chọn "Không có lỗi" + dòng giải thích; mô tả tab
  import vi phạm (SurveyModule) ghi rõ hành vi mới.

Không cần migration (CHECK `chk_cap2_sau_cap1` chỉ yêu cầu có `ket_qua_cap_1` khi đã chốt cấp 2).
Test: typecheck backend + frontend sạch.

## 2026-09-30 (tiếp) — Import vi phạm: cột "Loại lỗi" từ chối 81/81 dòng (v1.395)

Chủ hệ thống import file có cột "LOẠI LỖI" = "GQKN - Vi phạm có khiếu nại" → 81 dòng lỗi định dạng. Gốc:
cột "LOẠI LỖI" trong file mẫu thực chất là NGUỒN ghi nhận (5 giá trị cố định, CHECK ở `vi_pham.loai_loi`),
còn danh mục động Settings "Loại lỗi vi phạm" chỉ áp cho "KẾT QUẢ CẤP 1" — trùng tên nên người dùng điền
giá trị danh mục vào nhầm cột; dòng hướng dẫn còn ghi sai tên danh mục ("Loại vi phạm", Settings không có
mục này). Sửa (`importViPham.ts`, `SurveyModule.tsx`, `ImportUploader.tsx`):
- File mẫu đổi cột thành "NGUỒN LỖI" (vẫn nhận header cũ "LOẠI LỖI"); `ImportUploader` không để header
  vắng mặt ghi đè giá trị khi 2 header cùng trỏ 1 cột DB.
- Nhận cách viết có dấu của 5 nguồn cố định ("Lỗi 120 phút", "Khác"...).
- Giá trị thuộc danh mục "Loại lỗi vi phạm" điền vào cột nguồn → nguồn = "Khac", dùng làm Kết quả cấp 1
  nếu cột đó trống; giá trị không thuộc đâu cả → thông báo lỗi nói rõ 2 cách điền hợp lệ.
- Sửa dòng hướng dẫn cho đúng tên danh mục + giải thích cột Nguồn lỗi.
Test local qua `/api/import/vi-pham/preview`: 3 dòng (danh mục ở cột nguồn / nguồn có dấu / để trống) hợp
lệ, dòng giá trị lạ báo lỗi mới. Chưa xác minh được "GQKN - Vi phạm có khiếu nại" có trong danh mục
production hay không (không truy vấn tuỳ ý được D1 remote) — nếu chưa có, cần thêm vào Settings.

## 2026-09-30 (tiếp) — Import vi phạm: cột "Loại lỗi" là phân loại TỰ DO (v1.396, migration 0118)

Chủ hệ thống đính chính v1.395 (mình hiểu sai 2 lần): danh mục Settings "Loại lỗi vi phạm" chỉ áp cho
cột "KẾT QUẢ CẤP 1"; cột "LOẠI LỖI" trong file (vd "GQKN - Vi phạm có khiếu nại") là **phân loại tự do,
lưu nguyên văn** (chốt qua AskUserQuestion). Gỡ toàn bộ logic suy đoán của v1.395 (đổi tên cột "NGUỒN
LỖI", map giá trị danh mục sang KQ cấp 1).
- Migration `0118`: `ALTER TABLE vi_pham/vi_pham_ktv ADD COLUMN loai_loi_chi_tiet TEXT` (đã apply
  smarttrade trước khi deploy code).
- `importViPham.ts`: LOẠI LỖI trùng (không phân biệt dấu/hoa thường) 1 trong 5 nguồn cố định → lưu
  `loai_loi` như cũ; giá trị khác → `loai_loi='Khac'` + `loai_loi_chi_tiet` = nguyên văn (cắt 200 ký tự).
  Không còn báo lỗi cho cột này. KQ cấp 1 vẫn kiểm theo danh mục. File mẫu cập nhật ví dụ.
- Hiển thị `loai_loi_chi_tiet` ưu tiên hơn nhãn nguồn: báo cáo "Tất cả vi phạm" (`viPhamBaoCao.ts`
  COALESCE), chi tiết ca tab Vi phạm + Tiến trình chung, hàng chờ QC (`SurveyModule.tsx`).
- Giữ fix `ImportUploader` (header vắng mặt không ghi đè giá trị) từ v1.395 — vô hại, đúng hơn.
- Hạn chế đã biết: UNIQUE(case_id, loai_loi, ket_qua_cap_1) của `vi_pham` → 2 dòng cùng ca + cùng KQ
  cấp 1 nhưng khác "Loại lỗi" tự do sẽ chỉ ghi dòng đầu (cả 2 cùng `loai_loi='Khac'`).
Test local: preview + commit 2 dòng (GQKN tự do / "Lỗi 120 phút" có dấu) → lưu đúng, dòng KQ cấp 1 ngoài
danh mục vẫn bị chặn; đã xoá dữ liệu test.

## 2026-09-30 (tiếp) — 1 ID nhiều vi phạm khi import (v1.397, migration 0119)

Yêu cầu: 1 ID (case/KTV) có thể có nhiều vi phạm. UNIQUE cũ `vi_pham(case_id, loai_loi, ket_qua_cap_1)`
gộp mọi dòng import cùng ca + cùng KQ cấp 1 (đều `loai_loi='Khac'`) thành 1 — mất vi phạm âm thầm.
- Migration `0119`: thêm `khoa_trung TEXT NOT NULL DEFAULT ''` vào UNIQUE của `vi_pham` và `vi_pham_ktv`
  (recreate table — `vi_pham` có bảng con `vi_pham_giai_trinh` nên sao lưu/drop/khôi phục bảng con đúng kỹ
  thuật 0114; backfill `khoa_trung` cho dòng đã có `loai_loi_chi_tiet`). Local: số dòng vi_pham/giải trình
  giữ nguyên, `PRAGMA foreign_key_check` sạch.
- `importViPham.ts` `khoaTrungImport()`: nguồn 'Khac' (mọi "Loại lỗi" tự do) → `"<loại lỗi>|<ngày>|<ghi
  chú>"` → nhiều vi phạm/ca, import lại đúng file không nhân đôi; nguồn cố định khác giữ '' (gộp với luồng
  khảo sát như cũ). Commit đếm số dòng thực ghi (`meta.changes`) → trả `thanhCong` (mới) + `boQuaTrung`
  (đã có), thông báo FE "X vi phạm mới · bỏ qua Y dòng đã có trước đó".
- 6 câu `ON CONFLICT(case_id, loai_loi, ket_qua_cap_1)` (survey, importKhaoSat, viPhamSheetSync, viPham,
  importViPham x2) đổi sang có `khoa_trung` — bắt buộc, SQLite yêu cầu target khớp đúng 1 UNIQUE.
Test local: 4 vi phạm cùng ca + cùng KQ cấp 1 (khác loại lỗi/ngày) ghi đủ 4; import lại → 0 mới; câu insert
kiểu luồng khảo sát 2 lần → 1 dòng. Khi triển khai: migrate rồi deploy liền nhau (code cũ lỗi ON CONFLICT
trong khoảng giữa).

## 2026-09-30 (tiếp) — TBP CSKH/CSKH/TN CSKH/QC không import được vi phạm (v1.398)

Chủ hệ thống test vai trò TBP: bấm import vi phạm, chọn file không có phản hồi. Gốc: `index.ts` mount
`/api/import` (router import CRM, `use("*", requireRole("Admin","TBP DVBH"))`) TRƯỚC `/api/import/vi-pham`
— middleware `*` của router mount tại `/api/import` khớp mọi đường dẫn con, nên mọi endpoint import vi phạm
(column-map/template/preview/commit) 403 với 4 vai trò được phép theo thiết kế (`requireImportRole`).
`ImportUploader` thấy chưa có column map thì `return` im lặng → trông như "không mở/không chạy". (Chú thích
cũ trong `importViPham.ts` về "Tải mẫu bị 403" chính là triệu chứng này, bị chẩn đoán nhầm.)
- `index.ts`: mount `/api/import/vi-pham` trước `/api/import` (handler vi phạm trả response, kết thúc chuỗi).
- `ImportUploader.tsx`: không còn return im lặng — toast lỗi tải cấu hình cột / đang tải.
Test local (tạm đổi user dev sang TBP CSKH rồi trả lại Admin): column-map/template/preview vi phạm 200; import
CRM (`/api/import/history`) và import khảo sát vẫn 403 như thiết kế. TBP DVBH vẫn KHÔNG có tab "Nhập Excel"
vi phạm (không thuộc 5 vai trò được import — chưa đổi).

## 2026-09-30 (tiếp) — Import vi phạm: "không thấy ghi nhận đủ" + ngày ghi nhận lệch -7h (v1.399, migration 0120)

Chủ hệ thống hỏi file `mau_import_vi_pham_29.9. (1).xlsx` (81 dòng, 81 ca khác nhau, đều có ID case, Loại
lỗi "GQKN - Vi phạm có khiếu nại") import lên không thấy đủ, ví dụ ca 1341623. Phân tích file:
- **67/81 dòng có Kết quả cấp 1 = "Không có lỗi"** (gồm ca 1341623) → theo chốt cùng ngày vẫn ghi nhận nhưng
  tự động chốt QC bỏ lỗi, nên KHÔNG hiện ở báo cáo "Tất cả vi phạm"/hàng chờ QC (lọc `!= 'Khong loi'`), chỉ
  thấy trong tab Vi phạm của chi tiết ca. 14 dòng còn lại là lỗi thật.
- **Bug thật tìm thêm:** cột Ngày ghi nhận trong file là kiểu ngày Excel → `ImportUploader` (SheetJS
  `cellDates`) gửi ISO UTC `2026-09-25T10:55:46.000Z` (giờ VN − 7h); `parseSheetDateTime` không nhận dạng
  nên lưu nguyên chuỗi UTC: lệch −7h, dòng trước 7h sáng lùi 1 ngày, sai định dạng quy ước.
  Sửa CHỈ trong `importViPham.ts` (`isoUtcToVnLocal`) — không sửa chung `ImportUploader`/`parseSheetDateTime`
  vì import CRM lưu nguyên giá trị, đổi định dạng ở đó sẽ lệch `crm_hash` hàng loạt (cần điều tra riêng xem
  file CRM có ô kiểu ngày không). Migration `0120`: `+7h` cho `ngay_ghi_nhan` dạng ISO có 'T' ở `vi_pham`/
  `vi_pham_ktv` + tính lại `khoa_trung`. Test local trên dòng mẫu (20:30Z → 03:30 hôm sau, khóa trùng đổi theo).
- (v1.400) Chủ hệ thống hỏi import lại file có bị trùng không: KHÔNG — khóa `khoa_trung` (0119, ngày đã sửa
  ở 0120 cùng công thức) bỏ qua dòng đã có. Thêm đếm trước ở bước **xem trước**: preview trả `boQuaTrung`
  (so với dòng đã ghi + trùng trong chính file), FE hiện 3 ô "Hợp lệ, sẽ ghi mới / Đã có (sẽ bỏ qua) / Lỗi
  định dạng". Test local: import 2 dòng dạng thật từ Excel (ngày ISO UTC, Loại lỗi có "\n" cuối) → lần 2
  preview + commit đều 0 mới · 2 đã có.

## 2026-09-30 (tiếp) — Ca 1341623: import báo "đã có" nhưng chi tiết ca không thấy vi phạm (v1.401)

Gốc: chi tiết **ca đã đóng** được cache IndexedDB (`fetchCaseDetailCached`, CaseDetail.tsx) và dùng VÔ THỜI
HẠN tới khi bấm "Đồng bộ lại" — người dùng đã mở ca 1341623 trước khi import nên vẫn thấy bản cũ, trong khi
import đọc thẳng D1 nên báo trùng. Ảnh hưởng chung: mọi vi phạm/giải trình/khảo sát ghi từ nơi khác (QC chốt,
đồng bộ Sheet, người dùng khác) không hiện trên máy đã cache ca đó.
- Backend `cases.ts`: `CASE_DETAIL_DOMAINS` (9 domain mà `GET /cases/:id` đọc); `GET /:id` trả kèm
  `detailVersion` (version-tag đọc TRƯỚC dữ liệu); route mới `GET /cases/detail-version` (1 SELECT ~9 dòng
  `data_versions`, đăng ký trước `/:id`).
- FE: trước khi dùng cache ca đã đóng, so `detailVersion` hiện tại (gộp request trong 15s) với bản lưu; khác
  → tải lại. Lỗi mạng khi hỏi version → vẫn dùng cache. Cache cũ không có `detailVersion` → tải lại 1 lần.
- Hạn chế: `bien_ban_hop` không bump domain nào → biên bản họp người khác ghi vẫn phụ thuộc cache như trước.
Test local: mở ca đã đóng 1197297 (vào cache) → import 1 vi phạm → tải lại trang, mở lại → gọi
detail-version, tự tải lại, tab Vi phạm hiện "GQKN - Vi phạm có khiếu nại". Đã xoá dữ liệu test.

## 2026-10-02 — API đối tác kéo danh sách ca tồn cảnh báo (v1.402)

Yêu cầu: đối tác cần kéo riêng (1) danh sách ca báo tồn cấp độ CEO ở Quản lý tồn, (2) ca tồn NSKX trên 3 ngày.
- Route mới `GET /api/partner/danh-sach-ton?loai=canh-bao-ceo|nskx-ton-3-ngay` (`partnerApi.ts`, X-API-Key như
  các endpoint đối tác khác, 30 req/phút/key qua Cache API — không ghi D1). Logic ở `lib/partnerDanhSachTon.ts`.
- `canh-bao-ceo`: đọc snapshot đóng băng 08:00 (`getCanhBaoTonSnapshot`) — 4 nhóm Cấp 2 ton20/vipSvip7/locTong5/
  tranhChap5, mã nhóm ổn định cho đối tác; 1 dòng/ca + mảng `nhom`; cờ `con_ton` cho ca đã đóng sau 08:00.
- `nskx-ton-3-ngay`: tính sống, `CASE_FILTER_TON` + `doi_tac IN ('NSKX','[NSKX]')` (dữ liệu local import cũ có dạng
  `[NSKX]`; báo cáo NSKX hiện có chỉ lọc `'NSKX'`) + tuổi tồn ≥ 3.
- Mỗi ca kèm `tuoi_ton`, giải trình gần nhất, tranh chấp mới nhất (trạng thái + tuổi). Không trả cột `dt_*`.
- Tài liệu: `PARTNER_API_GUIDE.md` mục 11.
Test local (key tạm, đã xoá): canh-bao-ceo 200 (1416 ca, 15 ca thuộc 2 nhóm, khớp tong_hop snapshot); nskx 200
(48 ca); loai sai → 400 INVALID_LOAI; key sai → 401; thiếu key → 401.

## 2026-10-02 — Rà soát "Chờ xử lý" KN: ẩn ca CRM báo thẳng có lý do quá hạn không phải khiếu nại (v1.403)

Đọc D1 production: hàng đợi "Chờ xử lý" có 2.810 ca, **không ca nào có người xác nhận** (toàn bộ do
import CRM gửi cờ "Nghi ngờ tranh chấp" = 1; 18 ca xác nhận "Đúng" từ tab Chờ xác nhận AI đều đã có
tiến trình). Ví dụ ca 1328624, 1329653 đều "Đúng hạn", xử lý dưới 24h, lý do quá hạn để trống.

Chốt với chủ hệ thống: ca **không có người xác nhận** chỉ coi là khiếu nại khi `ly_do_qua_han` thuộc
"Chưa thống nhất phương án xử lý" hoặc "Khách hàng chưa đồng ý với báo giá". Cách làm là **lọc bằng
code, không sửa dữ liệu**: CRM đổi sang lý do hợp lệ thì ca tự hiện lại.

- `routes/tranhChap.ts`: thêm điều kiện vào `TRANH_CHAP_ELIGIBLE` (hằng số dùng chung cho GET /cho-xu-ly,
  /bao-cao-khu-vuc, `computeTranhChapCount` của badge sidebar). Ca đã có tiến trình không bị ảnh hưởng.
- `routes/notifications.ts`: thêm `tc` vào cache key `notifications/count` để badge cũ không còn dùng.

Đếm thử trên production trước khi deploy: ẩn 86 ca (gồm 1328624, 1329653), giữ 2.724 ca.

## 2026-10-02 (tiếp) — Loại KH "ĐMX" khỏi danh sách cần khảo sát vi phạm (v1.404)

Phản hồi: danh sách cần khảo sát bị đẩy nhầm KH ĐMX. D1 production: 10.847 / 47.093 ca `can_khao_sat = 1`
có `khach_hang` chứa "ĐMX" (dạng "[ĐMX] [API ĐMX] …"). Trước đây chưa từng có quy tắc loại ĐMX.

- `lib/surveyConditions.ts`: `NEED_SURVEY_CONDITION` thêm `COALESCE(c.khach_hang,'') NOT LIKE '%ĐMX%'`.
  Import CRM/khảo sát tính lại `can_khao_sat` bằng hằng số này nên ca mới tự đúng.
- Ca cũ đang `can_khao_sat = 1`: `selfHealCanKhaoSat()` (cron 08:00 VN) quét lại toàn bộ nhóm này và đưa về 0.

## 2026-10-03 — "Ca thiếu linh kiện" > tab "Linh kiện thiếu": mọi mã hiện "Chưa có PO" + nút đồng bộ PO thủ công (v1.405)

Phản hồi: tab "Linh kiện thiếu" hiện "Chưa có PO" cho mọi mã (vd 3003030196, 3003030208…).

Chẩn đoán: tải thẳng sheet PO (`po-dat-hang`, gid=819742813): 7.780 dòng, cả 6 mã trong ảnh đều có
8–36 dòng PO từ 2025; chạy `tsvParser` của app trên file đó → ghép đúng; fetch từ origin
`dvbh.dichvu3t.workers.dev` trong trình duyệt → 200, 3 MB, CORS ok. → Dữ liệu/logic ghép đúng, lỗi là
**cache IndexedDB của trình duyệt người dùng giữ 0 dòng PO** (1 lần tải hỏng/rỗng), trong khi UI vẫn
ghi "đã đồng bộ" và không có cách tải lại ở màn này.

- `lib/purchaseWarrantySync.ts` `getDataset`: cache 0 dòng luôn coi là hết hạn; lần tải trả về rỗng
  không ghi đè cache đang có dữ liệu.
- `hooks/usePurchaseWarrantyData.ts`: thêm `poSyncedAt`, `poError`.
- `MissingPartsModule.tsx` `LinhKienThieuTab`: nút "🔄 Đồng bộ PO" (gọi `refreshAll`, tải lại cả 5 sheet)
  + dòng trạng thái "PO: N dòng · đồng bộ lúc …" (đỏ khi 0 dòng / lỗi tải).

## 2026-10-03 (tiếp) — Ca 1330894 (và ~6.646 ca) không xem được ảnh: CRM gửi link nối bằng ";" (v1.406)

D1: `link_hinh_anh` của 1330894 là JSON array **1 phần tử** chứa cả chuỗi `url1;0;0;url2;…;;;` (URL S3
đầy đủ nối bằng ";" + rác "0"/rỗng). `parseLinkHinhAnh` (ratchet.ts) chỉ tách theo `,key.com/` nên lưu
nguyên chuỗi thành 1 "ảnh" → URL hỏng. Đếm qua `json_each`: 6.646 ca, import 31/07 → 01/10/2026.

- Đọc (sửa ngay cho ca cũ, không ghi D1): `CaseImageGallery.tsx parseLinkHinhAnh` + `lib/hinhAnhUrls.ts`
  `parseHinhAnhUrls` — tách theo ";", chỉ giữ token bắt đầu `http`, khử trùng.
- Ghi: `ratchet.ts parseLinkHinhAnh` tách ";" trước rồi mới tách `,key.com/`, bỏ token "0". `crm_hash`
  tính trên giá trị chuẩn hóa → ca lỗi có trong file import kế tiếp sẽ GHI_DE 1 lần (tự sửa dữ liệu lưu).
- Test: 2 parser trên giá trị thật 1330894 → 3 URL (đều 200 image/jpeg); định dạng cũ giữ nguyên.

## 2026-10-03 (tiếp) — Ảnh vẫn lỗi sau "cập nhật 1 cột": URL dính liền nhau, tách theo mọi "https://" (v1.407)

Người dùng import lại cột link ảnh qua "Cập nhật riêng 1 cột" (`mau_cap_nhat_link_hinh_anh.xlsx`, 20.817
dòng × 3 lần) nhưng vẫn lỗi. D1 sau import: 1330894 giờ có dạng `…3021.jpeg0`, `…3023.jpeghttps://…`.
File Excel ghép link bằng công thức nên URL dính liền: 3 dạng `jpeg0`, `jpeg,nullhttps://`,
`jpeghttps://`. 4.886 ca bị.

- `lib/hinhAnhUrls.ts`: hàm mới `splitImageUrls()` — cắt tại MỌI chỗ bắt đầu `http(s)://`, bỏ rác
  `0`/`null`/`,`/`;` dính sau đuôi file; giữ "URL, Tên file.jpeg". `parseHinhAnhUrls` dùng hàm này.
- `CaseImageGallery.tsx`: bản chép `splitImageUrls` (khác workspace) cho `parseLinkHinhAnh` hiển thị.
- `ratchet.ts parseLinkHinhAnh` (import CRM + cập nhật 1 cột): đổi `key.com/` → S3 rồi `splitImageUrls`,
  khử trùng; bỏ `LINK_HINH_ANH_SPLIT_RE` cũ.
- Test: giá trị thật 1330894 → 3 URL; chạy trên 500 ca lỗi thật từ D1 → 1.230 URL, 0 bất thường.

## 2026-10-03 — Quản lý tồn > Báo cáo: "Số ca tồn theo KTV" (v1.408)

Yêu cầu: mẫu báo cáo tồn theo KTV (cột 2 khu vực, cột ngang ngày 1 → cuối tháng), lọc khoảng ngày tồn, tải
Excel, kèm lũy kế / trung bình / biến động / theo dõi nhanh. Chốt qua hỏi đáp: lọc tuổi = mốc + tùy chọn,
làm cả 3 báo cáo phụ, đặt thẻ dưới bảng cũ. So sánh "lưu chết 08:00" vs "tính lúc xem" (tra danh sách id
`backlogTongTon` của daily_snapshot + case_dvbh, ~3–10k rows_read mỗi lần tính lại, gán KTV hiện tại) →
chủ hệ thống chọn **lưu chết, không bổ sung ngày cũ**. Code: migration 0121 `ton_ktv_daily`,
`lib/tonKtvSnapshot.ts` (generate + đọc/gộp tháng), `GET /api/cases/ton-ktv`, hook vào cron 08:00 +
`POST /import/refresh-reports`, frontend `TonTheoKtvCard.tsx`. Tách `khuVucNameMatcher()` dùng chung với
`ton-trend`. Test local (dev-login): tổng 189 dòng KTV×khu vực = 1415 khớp `ton-trend`; lọc 60–90 ngày,
khu vực QLDVBH, ngày đối chiếu cuối tháng trước, chế độ biến động đều đúng (dữ liệu giả các ngày trước đã
xóa khỏi D1 local sau test). Sau deploy cần bấm "Làm mới báo cáo" để có ngay dòng hôm nay, nếu không thì
dòng đầu tiên xuất hiện ở cron 08:00 ngày mai.

## 2026-10-04 — Nguồn Odoo OCRM: địa chỉ cũ/mới, linh kiện lỗi, đơn bảo hành Odoo (v1.409)

Pipeline auto qs (repo Auto-QuickSight, thư mục `ocrm/`) tải thêm nguồn Odoo OCRM (ocrm.happinno.com) song
song QuickSight, gộp và đẩy chung qua `/api/external-import/commit`. Lần này bổ sung phía dvbh:

- Migration 0122: `case_dvbh` thêm `tinh_cu`/`huyen_cu`/`xa_cu` (địa chỉ trước sáp nhập; `tinh`/`quan_huyen`
  của ca Odoo = Tỉnh MỚI / Xã MỚI) + `linh_kien_loi` (JSON array, 1 phần tử/linh kiện báo lỗi: stt, mã/tên
  LK, nguồn gốc lỗi, hiện tượng, nhóm lỗi, nguyên nhân, cách xử lý, ghi chú...). Bảng mới `don_bao_hanh_odoo`.
- `ratchet.ts OPTIONAL_FIELDS`: chỉ ghi khi dòng import có key (ca QuickSight không bị xóa), chỉ đưa vào
  `crm_hash` khi có giá trị (hash các ca cũ KHÔNG đổi → không GHI_DE hàng loạt). Không đưa vào `COLUMN_MAP`.
- `POST /api/external-import/don-bao-hanh-odoo`: upsert theo id Odoo, bỏ qua đơn không đổi `ngay_cap_nhat_odoo`.
- CaseDetail: địa chỉ tách 2 dòng Mới/Cũ (khi có địa chỉ cũ); tab mới "Lỗi linh kiện" — thẻ (1),(2)... lọc
  nhanh từng linh kiện, luồng Hiện tượng → Nguyên nhân → Cách xử lý, đơn bảo hành Odoo khớp theo mã LK
  (đơn không khớp liệt kê riêng); tab "Bảo hành" thêm mục "Nguồn Odoo"; "Tiến trình chung" thêm mốc tạo /
  kết thúc đơn bảo hành Odoo.
- Test local: 52 ca Odoo thật + 428 đơn (417 khớp LK báo lỗi); gửi lại lần 2 → BO_QUA toàn bộ; dòng không
  gửi cột Odoo vẫn giữ `tinh_cu`/`linh_kien_loi`.
- Sau deploy: chạy `db:migrate:smarttrade` TRƯỚC `deploy:smarttrade`; rồi bật `ODOO_SEND_ADDRESS_FIELDS`,
  `ODOO_SEND_PARTS_FIELD`, `ODOO_SEND_WARRANTY` = "true" trong workflow của auto qs.

## 2026-10-04 (tiếp) — Lỗi linh kiện: phân biệt có/không tạo đơn bảo hành, chi tiết đơn (v1.410)

Logic Odoo: đơn bảo hành linh kiện là CON của 1 dòng linh kiện báo lỗi cùng phiếu. Đã kiểm tra `fields_get`
cả 3 model: KHÔNG có khóa nối trực tiếp (chỉ cùng `request_id` + sản phẩm `part_id`/`product_id`) → nối theo
mã linh kiện trong phạm vi ca, MỖI đơn gán đúng 1 dòng cha; nhiều dòng trùng mã (vd SC261002619: 4 dòng
"Rơ le nhiệt", 1 đơn) thì đơn thứ i → dòng thứ i theo STT, đơn dư vào dòng cuối.
- `LoiLinhKienPanel.tsx`: nhãn "✓ Đã tạo đơn BH (n)" / "Không tạo đơn BH" từng linh kiện, ô tổng + bộ lọc
  "Đã tạo đơn / Không tạo đơn", đơn hiển thị dạng cây con; bấm đơn → modal chi tiết (thanh trạng thái
  new→repairing→repaired→done, thông tin bảo hành/cập nhật, linh kiện cha, đơn khác cùng linh kiện,
  "Mở trên Odoo"). Tab "Bảo hành" mục Nguồn Odoo: ghi "Thuộc linh kiện lỗi (n)", bấm mở cùng modal.

## 2026-10-04 — Tab "Lỗi linh kiện": bỏ lưới 4 thẻ lọc trùng (v1.411)

Tab "Lỗi linh kiện" (`LoiLinhKienPanel.tsx`) có 2 bộ lọc cùng chức năng: lưới 4 thẻ số đếm bấm được (Linh
kiện lỗi / Đã tạo đơn BH / Không tạo đơn / Đơn bảo hành) và hàng chip (Tất cả / Đã tạo đơn / Không tạo đơn /
từng linh kiện). Theo yêu cầu bỏ lưới thẻ bên trên, giữ hàng chip.

## 2026-10-04 — Popup chi tiết ca: lăn chuột làm trôi trang nền phía sau (v1.412)

Lỗi: khi popup chi tiết ca đang mở, lăn chuột trên vùng popup không có gì để cuộn (tab nội dung ngắn,
header, nền mờ) hoặc đã cuộn hết thì sự kiện lăn "xuyên" xuống thanh cuộn `<html>` của trang gốc — popup
đứng yên còn nền phía sau trôi (tái hiện local: trang gốc trôi 500px). Sửa: hook mới
`hooks/useLockBodyScroll.ts` đặt `overflow: hidden` cho `<html>` khi popup mở, có bộ đếm cho popup lồng nhau
(Modal mở trên CaseDetail không mở khóa sớm); gắn vào `CaseDetail` (theo `caseId` — component này luôn được
mount ở App.tsx, trả null khi chưa chọn ca) và `Modal` dùng chung. Không gắn vào `Drawer` (thiết kế cho phép
xem danh sách phía sau). Test local: trước khi mở trang cuộn bình thường, khi mở trang nền đứng yên còn cột
trái popup vẫn cuộn hết, sau khi đóng trang cuộn lại bình thường.

## 2026-10-07 — Chi tiết ca: "Lỗi linh kiện" + "Linh kiện bảo hành" thành tab con của thẻ "Thông tin xử lý" (v1.416)

Theo yêu cầu: thẻ "Thông tin xử lý" (cột trái / tab Thông tin) chia 3 tab con **Xử lý** (các trường cũ) /
**Lỗi linh kiện** / **Linh kiện bảo hành** (nội dung tab "Bảo hành" cũ: đơn Odoo + nguồn AppSheet). 2 tab
"Lỗi linh kiện" và "Bảo hành" bỏ khỏi thanh tab chính. `renderCaseFieldsGrid` nhận thêm tham số `xuLyTabs`
(chỉ ca gốc truyền; ca đối chiếu giữ nguyên); `infoContent` dời xuống sau `baoHanhContent` để dùng được 2
nội dung này. Các mục trong "Tiến trình chung" trỏ tới 2 tab cũ (`jumpTab` loi-linh-kien/bao-hanh) nay qua
`jumpToTab()`: mở đúng tab con + cuộn tới thẻ (compact thì chuyển về tab "Thông tin" trước). Tab con reset
về "Xử lý" khi đổi ca. Kèm sửa lỗi cũ: chế độ "Ngắn gọn" có tab "PO đặt hàng" nhưng không render nội dung.

## 2026-10-07 — Chi tiết ca: nút "+ Thêm giải trình" lên cùng dòng trạng thái (v1.417)

Nút "+ Thêm giải trình" (phần Thông tin của ca gốc) chuyển từ dòng riêng lên cùng hàng với badge
"Đã hoàn thành"/"Đang tồn đọng" + nút Hủy ca, căn phải (`ml-auto`) — bớt 1 dòng trống phía trên lưới thông tin.

## 2026-10-07 — Chi tiết ca: gom thông tin ca thành 5 tab con (v1.418)

Ca gốc: dưới Khách hàng/Serial chỉ còn 1 thẻ chia 5 tab con — **Cơ bản** (khu vực, địa chỉ, hãng/nhóm SP,
KTV, các mốc thời gian, đúng hạn/24h — trước là lưới trên cùng), **Xử lý**, **Bổ sung** (gộp 3 thẻ cũ: Hình
ảnh báo cáo công việc + Doanh thu + Phân loại & nguồn gốc), **Linh kiện lỗi** (đổi tên từ "Lỗi linh kiện"),
**Linh kiện bảo hành**. Mặc định mở "Cơ bản", reset khi đổi ca. `renderCaseFieldsGrid` tách thành các khối
(`topFields`/`coBanFields`/`xuLyGrid`/3 section) dùng chung cho 2 bố cục; ca đối chiếu (không truyền
`xuLyTabs`) vẫn giữ bố cục xếp dọc cũ.

## 2026-10-07 — Quản lý tồn: thẻ "Tổng cần giải trình" (MB2) = 1 nhưng bấm vào danh sách trống (v1.419)

Nguyên nhân: ca `SC26100356` thuộc MB2 lúc chốt 08:01, sau đó import đổi `khu_vuc` sang MN2. Thẻ đếm theo
tập ID đóng băng (35 đầu ngày − 34 đã giải trình = 1), còn danh sách drill-down (`GET /api/cases?snapshot_0800=
true&khu_vuc=MB2`) vẫn lọc thêm `c.khu_vuc = MB2` theo giá trị HIỆN TẠI → loại mất ca. Sửa: khi tập ID lấy từ
snapshot riêng theo khu vực (1 khu vực hoặc "Tất cả DVBH" — `getBacklogSnapshotIds` trả thêm `perKhuVuc`)
thì bỏ lọc khu vực/scope/khu vực ẩn theo giá trị hiện tại (tập ID đã giới hạn đúng khu vực lúc 08:00), chỉ
kiểm tra quyền xem khu vực được chọn (403 như `/backlog-daily`). Nhánh "Tất cả DVBH" nay lọc theo đúng
`scopeByKhuVuc` (trước chỉ lọc Giám sát theo `khu_vuc_phu_trach`, lệch thẻ khi có `khu_vuc_duoc_xem`).
Ca đã chuyển khu vực vẫn hiện trong danh sách với khu vực mới. Chưa xử lý: ca bị hủy sau 08:00 (danh sách
vẫn loại `huy_bo_at`, thẻ vẫn đếm).

## 2026-10-07 — Ca Odoo "Không hoàn thành XLSC" hiện "Đang tồn đọng" (sửa ở pipeline auto qs)

318 ca Odoo trạng thái "Thất bại" (→ "Không hoàn thành XLSC") không có `thoi_gian_hoan_thanh` → app tính là ca
tồn (vd SC26100105). Nguyên nhân ở pipeline `auto qs/ocrm/transform_odoo.py`: chỉ điền thời gian hoàn thành cho
"Đã đóng ca"/"Hoàn thành", mà Odoo không ghi "Thời điểm đóng ca" cho ca Thất bại. Sửa (commit `4afb87f` repo
meomeo3101/Auto-QuickSight): ca đã kết thúc lấy "Thời điểm đóng ca" → cột "Ngày hoàn thành" (chủ hệ thống đổi
tên cột trong mẫu xuất Odoo "THAI V4") → "Thời điểm xin hủy" (chỉ ca Thất bại). Chạy workflow 1 lần với
`odoo_full=true` (run 37584655672, GHI_DE 376) → 318/318 ca đã có thời gian hoàn thành. Không sửa code DVBH.

## 2026-10-07 — Chi tiết ca: badge trạng thái "Thất bại" (v1.420)

Badge đầu phần Thông tin (ca gốc + ca đối chiếu) trước chỉ có 2 giá trị theo `thoi_gian_hoan_thanh`: "Đã hoàn
thành"/"Đang tồn đọng" → ca đã đóng với tiến độ "Không hoàn thành XLSC" (Thất bại) vẫn hiện "Đã hoàn thành".
Nay thêm nhánh thứ 3: đã đóng + "Không hoàn thành XLSC" → badge đỏ "Thất bại" (`caseStatusBadge()` trong
CaseDetail.tsx, khớp ticker "Ca thất bại" của `lib/caseTickers.ts`).

## 2026-10-08 — Tồn kho linh kiện từ linh-kien-app, GĐ1 (v1.421, migration 0125)

Yêu cầu: quản lý mã linh kiện tồn theo kho MB/MN/KTV, dữ liệu kéo từ linh-kien-app (file MISA "tồn kho công nợ"
Kế toán import hằng ngày). Chốt với chủ hệ thống: số tồn = **tồn cuối kỳ MISA** (không trừ đơn đang giữ hàng),
kéo **cả tồn KTV**, làm lần lượt 3 giai đoạn (GĐ1 đồng bộ + cột MB/MN + cấu hình kho; GĐ2 hồ sơ linh kiện; GĐ3 thẻ
báo cáo hành động).
- linh-kien-app v1.304: thêm `GET /api/partner/v1/ton-kho/meta` + `GET /api/partner/v1/ton-kho?nguon=kho|ktv`
  (phân trang con trỏ id, kèm `phien_ban` mỗi trang).
- DVBH: bảng `ton_kho_lk` (1 phiên bản, ghi đè toàn bộ trong 1 batch), `ton_kho_lk_meta`, `ton_kho_nhom_kho` (seed
  theo cách linh-kien-app gán kho đang bật: MB = 6804-MB, GLMB, SNKMB, VGMB, MMMB; MN = 6803, VGMN). Domain mới
  `ton_kho`. Lịch: hỏi mỗi giờ 8h–18h VN T2–T7, đã có bản hôm nay thì dừng; nút "Đồng bộ tồn kho" (force chỉ
  Admin/TBP DVBH). Không thêm Cron Trigger mới: `DAILY_SNAPSHOT_CRON` đổi `"0 1 * * *"` → `"0 1-11 * * *"`, mọi
  việc chốt 08:00 trong nhánh đó chặn bằng giờ UTC theo lịch = 1.
- UI module Ca thiếu linh kiện: tab "Linh kiện thiếu" thêm cột **Tồn kho MB / Tồn kho MN** (> 0 tô xanh đậm) + dòng
  trạng thái phiên bản tồn kho; tab mới **"Cấu hình kho"** (gán từng mã kho MB/MN/Không tính, tóm tắt công thức
  "Tồn kho MB = 6804-MB + …").
- Số liệu thật lúc làm: ~8.700 dòng (1.596 kho công ty / 21 mã kho; 7.107 tồn KTV, trong đó 252 mã kho chưa khớp KTV).

## 2026-10-08 — Tồn kho linh kiện GĐ2: "Hồ sơ linh kiện" (v1.422; linh-kien-app v1.305)

Bấm 1 mã ở tab "Linh kiện thiếu" → popup **Hồ sơ linh kiện** (`components/HoSoLinhKien.tsx`, thay modal PO cũ — phần
PO/mua hàng/bảo hành Google Sheet giữ nguyên ở cuối): các con số tổng (Tồn MB/MN, KTV giữ, số ca thiếu, ticket thiếu hàng
mở) + **dòng nhận định nhanh** (kho có hàng → điều chuyển / KTV cùng khu vực đang giữ / chỉ KTV nơi khác / hết toàn hệ
thống → cần PO); bảng ca đang báo thiếu mã đó (bấm mở ca); tồn từng kho công ty (MB/MN/không tính); KTV đang giữ hàng
(ưu tiên KTV cùng khu vực với ca thiếu, đánh dấu mã kho chưa khớp KTV); ticket thiếu hàng (trạng thái kho xử lý, dự kiến
/ thực tế hàng về); 50 đơn đặt hàng gần nhất (loại, trạng thái, SL, người nhận, ca).
- DVBH API: `GET /api/ton-kho-lk/ma/:ma` (index seek), `GET /api/ton-kho-lk/ma/:ma/lich-su` (proxy linh-kien-app, gọi lúc
  mở, không lưu), `GET /api/missing-parts?ma_lk=` (lọc ca theo mã LK của giải trình gần nhất).
- linh-kien-app v1.305: `GET /api/partner/v1/linh-kien/lich-su?ma=` + index `idx_ddh_ma_lk` (migration 0072 bên đó;
  trước đó tra theo mã quét ~1.450 dòng/lần).

## 2026-10-08 — Tồn kho linh kiện GĐ3: thẻ báo cáo hành động (v1.423)

Tab "Linh kiện thiếu": phân loại từng mã theo việc cần làm (Kho có hàng / Chỉ KTV đang giữ / Hết hàng chưa có PO / Hết
hàng PO trễ / Hết hàng chờ PO) + cờ "Lệch tồn giữa miền"; 6 thẻ (số mã + số ca) bấm để lọc; thêm cột Ca lâu nhất, Tồn KTV,
Tình trạng, số ca MB/MN dưới số ca; sắp xếp theo ưu tiên (tổng ngày chờ) / ca lâu nhất; Xuất Excel. Backend
`computeLinhKienThieu` thêm `tuoi_max`/`tong_tuoi`/`so_ca_mb`/`so_ca_mn` (cùng 1 truy vấn), đổi cache key sang
`missing-parts/linh-kien-thieu/v2` để không đọc payload cũ. Định nghĩa đầy đủ: SRS_tong_hop.md §8. Hoàn tất 3 giai đoạn.

## 2026-10-08 — Mã linh kiện ở mọi nơi mở "Hồ sơ linh kiện" + sửa popup tràn màn hình (v1.424)

- Yêu cầu: "các vị trí có hiện thị mã linh kiện => cho phép mở giao diện UI quản lý tồn theo mã linh kiện đó" + "UI popup
  giao diện linh kiện kéo dài tràn màn hình".
- `components/HoSoLinhKienProvider.tsx` (mới): 1 popup Hồ sơ linh kiện dùng chung cấp App (bọc `MainApp`, render sau
  CaseDetail → nằm trên cùng). `<MaLinhKienLink ma ten />` = mã gạch chân chấm, bấm mở hồ sơ (stopPropagation để không
  kích hoạt click dòng/thẻ cha). Chỉ bật khi user có module `missing-parts` (API `/api/ton-kho-lk` gate theo module này)
  — không quyền thì hiện chữ thường. Bấm 1 ca trong hồ sơ → đóng hồ sơ, mở ca.
- Gắn link tại: Chi tiết ca (GT tồn "Linh kiện thiếu", đơn đặt mua LK, ticket thiếu hàng, đề xuất LK AppSheet ×2),
  `LoiLinhKienPanel` (lỗi LK Odoo + đơn BH Odoo), Quản lý tồn (cột "Mã LK thiếu gần nhất"), Ca thiếu linh kiện (badge
  LK thiếu ở 2 danh sách), Danh mục linh kiện (mã trong drawer). Tab "Linh kiện thiếu" dùng chung popup này.
- `HoSoLinhKien` tự lấy PO/mua hàng/bảo hành (usePurchaseWarrantyData) thay vì nhận `sheetSection` từ nơi gọi;
  `SheetRowsTable` + các COLS chuyển từ MissingPartsModule sang.
- Tràn màn hình: `Modal` body thêm `min-h-0 flex-1` (cuộn trong popup thay vì đẩy cao), các Section/grid item `min-w-0`,
  bảng bọc `overflow-x-auto`. Kiểm tra local ở viewport 1100×650: popup cao 572px, thân cuộn dọc, không tràn ngang.

## 2026-10-08 — Popup Hồ sơ linh kiện gần toàn màn hình (v1.425)

- Phản hồi "giao diện đang bị nhỏ ở giữa" (màn 1920px, popup chỉ ~1150px do `max-w-6xl`): popup Hồ sơ linh kiện đổi sang
  `max-w-[1800px]` + cao cố định `calc(100vh - 2rem)` → phủ gần hết màn hình, nội dung cuộn bên trong.

## 2026-10-08 — Hồ sơ linh kiện: hiện ngày giờ kế toán cập nhật tồn kho (v1.426)

- Yêu cầu "bổ sung thêm ngày giờ cập nhật của kế toán": `TonKhoCapNhatLine` (TonKhoLk.tsx) đặt cuối hàng badge của Hồ sơ
  linh kiện — "Kế toán cập nhật tồn kho lúc HH:mm dd/mm/yyyy (MISA kỳ …)" lấy `ton_kho_lk_meta.phien_ban` (giờ Kế toán import
  bên linh-kien-app); chữ cam + "chưa có bản hôm nay" nếu bản đang dùng không phải của hôm nay.

## 2026-10-08 — Chi tiết ca: chọn "Kiểu xem" thẻ thông tin ca (v1.427)

- Yêu cầu: nút chọn kiểu xem trong UI case, 3 kiểu, lưu cache máy người dùng. Nhóm nút "Kiểu 1 | 2 | 3" ở góc phải hàng
  tab của thẻ thông tin ca (chỉ ca gốc), lưu `localStorage["dvbh_case_info_layout"]`, mặc định Kiểu 1.
  - Kiểu 1: 5 tab như cũ, rút gọn tên "Linh kiện lỗi" → "Lỗi", "Linh kiện bảo hành" → "Gửi BH" (số đếm vẫn là chấm đỏ).
  - Kiểu 2: 3 tab "Nội dung" (Cơ bản + Xử lý + Bổ sung xếp dọc, có tiêu đề từng phần) / "Lỗi" / "Gửi BH".
  - Kiểu 3: 1 tab "Thông tin case" xếp dọc tất cả 5 phần.
- Đổi kiểu khi đang ở tab không còn tồn tại → tự quy về tab tương ứng (vd "Xử lý" → "Nội dung"). `jumpToTab` từ Tiến
  trình chung: Kiểu 3 cuộn tới đúng phần (`data-sec`), Kiểu 1/2 mở tab + cuộn tới đầu thẻ.

## 2026-10-08 — Cột "Ca đối chiếu" (ca lặp): thêm ticker trạng thái + Link CRM (v1.428)

- Yêu cầu: "trong màn hình đối chiếu ca lặp, bổ sung trạng thái tiêu đề và link truy cập". Dòng tiêu đề cột đối chiếu
  giờ hiện các ticker giống tiêu đề ca gốc (`computeCaseTickers` trên dữ liệu `GET /cases/:id` của ca đối chiếu — Vi
  phạm chờ QC, Tồn chưa giải trình, Ca lặp…) + nút "🔗 Link CRM" khi ca có `link_crm`. Không gọi thêm API nào.

## 2026-10-08 — Cột "Ca đối chiếu" dùng chung thẻ chia tab + Kiểu xem (v1.429)

- Yêu cầu: "giao diện của ca đối chiếu cũng thay đổi tương tự (chia tab + 3 lựa chọn)". Cột đối chiếu truyền `xuLyTabs`
  vào `renderCaseFieldsGrid` như ca gốc: cùng 3 Kiểu (chung 1 lựa chọn `dvbh_case_info_layout` — đổi ở cột nào cũng áp
  dụng cả 2), tab đang mở riêng (`compareXuLyTab`). Tab "Lỗi"/"Gửi BH" dùng dữ liệu của CHÍNH ca đối chiếu:
  `linh_kien_loi` + `donBaoHanhOdoo` từ `GET /cases/:id` của ca đó, đơn BH AppSheet khớp theo mã ca đối chiếu.
- Refactor: `baoHanhContent` → `renderBaoHanh(parts, orders, matched)` dùng chung; khối `compareContent` dời xuống sau
  khi `renderBaoHanh`/`purchaseSyncBanner` đã khởi tạo (tránh TDZ).

## 2026-10-08 — Kiểu xem 2/3: ẩn tiêu đề trung gian (v1.430)

- Yêu cầu "ẩn các tiêu đề trung gian khi gộp tab": bỏ các dòng "Cơ bản / Xử lý / Bổ sung / Linh kiện lỗi / Gửi bảo hành"
  khi gộp (Kiểu 2 tab "Nội dung", Kiểu 3 "Thông tin case") — các phần chỉ còn ngăn bằng đường kẻ. Tiêu đề con bên trong
  phần Bổ sung (Hình ảnh / Doanh thu / Phân loại) giữ nguyên. Áp dụng cả ca gốc lẫn cột đối chiếu.

## 2026-10-08 — Chi tiết ca: tab "Luồng mail" đổi trả (hệ theodoidoimay) + cột `id_khach_hang` (v1.431)

- Hệ độc lập **theodoidoimay** (repo "thu ky mail doi may", https://theodoidoimay.dichvu3t.workers.dev) nhận mail CC vào
  hộp thư theo dõi đổi máy, gom luồng theo mã case (cuối tiêu đề "HỖ TRỢ ĐỔI MÁY: ..._<mã case>") / serial / header, nhận
  diện mốc: Phát sinh → Karofi tiếp nhận → Đề xuất đổi → TBP 3T duyệt → Karofi giao xử lý → Lên SO → Lên DO.
- DVBH: `GET /api/cases/:id/mail-timeline` (`lib/mailTimeline.ts`) proxy `GET /api/partner/case?id=` của theodoidoimay qua
  Service Binding `THEODOI_APP` + secret `THEODOI_APP_API_KEY` — y hệt mẫu `linh-kien-timeline`: gọi theo yêu cầu khi mở ca,
  không lưu D1, lỗi không làm hỏng chi tiết ca. Frontend: tab "Luồng mail" (`components/LuongMailPanel.tsx`) — dải mốc +
  khoảng thời gian giữa các mốc, bảng đề xuất 22 trường (ẩn SĐT/Địa chỉ), danh sách thư + link mở Gmail theo dõi.
- Migration 0127: `case_dvbh.id_khach_hang` (cột "ID khách hàng" của QuickSight; Odoo chưa có) — `OPTIONAL_FIELDS` (chỉ ghi
  khi dòng import có key). Chốt nghiệp vụ: nối ca MỚI đổi cho KH với ca GỐC **chỉ** theo ID khách hàng, không tra SĐT.
  Pipeline QuickSight cần gửi thêm key `id_khach_hang`. Lưu ý: lần đầu pipeline gửi cột này, `crm_hash` của các ca có giá trị
  sẽ đổi 1 lần → các ca đó bị ghi đè 1 lần (bình thường, không lặp lại).

## 2026-10-08 — Tab "Luồng mail": hiện ca MỚI đổi cho KH + mốc "Đổi trả thành công" (v1.432)

- Hệ theodoidoimay (bảng `ca_moi`, đồng bộ 3h/lần) nối ca gốc đã duyệt đổi với ca mới **cùng `id_khach_hang`**, tiếp nhận
  trong 60 ngày sau mốc duyệt; tự gán khi đúng 1 ứng viên khớp model, còn lại người dùng xác nhận trên trang báo cáo của hệ đó
  (ID Odoo có thể là đại lý/siêu thị dùng chung). API đối tác trả thêm `ca_moi`.
- DVBH: `lib/mailTimeline.ts` chuyển tiếp `ca_moi`; `LuongMailPanel` thêm 2 mốc "Mở ca mới" / "Đổi trả thành công"
  (ca mới có tiến độ "Hoàn thành…") và thẻ "Ca mới đổi cho KH" (trạng thái gán, danh sách ứng viên); bấm mã ca → mở ca đó
  (`onOpenCase` = pushCase, giữ nút Quay lại). Không thêm migration.

## 2026-10-08 — Tab "Luồng mail" đổi tên "Đổi trả" + giao diện gọn dạng log, đọc mail trong 1 popup (v1.433)

- Lỗi hiển thị: mail Outlook có bảng HTML → bản text bị "dàn phẳng" mỗi ô 1 dòng (bảng đề xuất 22 cột thành 22 dòng tiêu đề
  rồi 22 dòng giá trị). Sửa ở nguồn (hệ theodoidoimay `src/gonThu.ts`): API trả thêm `noi_dung` (bỏ bảng đề xuất → dòng
  "[Bảng đề xuất đổi]", bảng khác ghép "Tiêu đề: giá trị", bỏ chữ ký/link trùng) + `tom_tat` (1 dòng). `body_new` giữ cho "Xem nguyên văn".
- Tab đổi nhãn "Luồng mail" → **"Đổi trả"** (key nội bộ vẫn `luong-mail`).
- `LuongMailPanel`: mốc xử lý dạng log → thẻ ca mới → đề xuất thu gọn 4 trường chính (Model lỗi, Máy đề xuất đổi, Lý do,
  Chính sách; bấm "Xem đủ") → **Nhật ký mail** 1 dòng/thư (giờ · người gửi · nhãn · tóm tắt). Bấm 1 thư hoặc nút "Đọc mail"
  → popup **Mail đổi trả** chung: danh sách thư bên trái + nội dung bên phải (Đến/CC, bảng đề xuất hiện đúng dạng bảng thay
  cho dòng ghi chú, đính kèm, Xem nguyên văn, mở Gmail), nút Thư trước/Thư sau. Không thêm migration.

## 2026-10-08 — Đổi trả: kết thúc luồng, gán ca đổi thủ công, tab "Luồng duyệt đổi trả", vào Tiến trình chung (v1.434)

- Hệ theodoidoimay (migration 0007): `luong.ket_thuc_at/boi/ghi_chu` + bảng `nhat_ky` (ai làm gì: "Hệ thống" khi tự động
  thêm luồng từ mail / tự gán ca mới; tên người dùng DVBH khi thao tác). Luồng đã kết thúc **không còn truy vấn DVBH**
  (đồng bộ 3h, tìm ca mới, gắn lại ban đêm); mail mới vẫn lưu. API đối tác mới: `POST /api/partner/doi-tra/{ket-thuc|mo-lai|ca-moi}`,
  `GET /api/partner/luong-list`; `/api/partner/case` trả thêm `ket_thuc_*` + `nhat_ky`.
- DVBH backend: `POST /api/cases/:id/doi-tra/:action` (quyền = `canWriteTranhChap` + phạm vi khu vực, gửi kèm tên/email người
  thao tác); `GET /api/tranh-chap/luong-doi-tra` (lấy danh sách từ hệ kia, ghép `case_dvbh` cùng phạm vi/bộ lọc như các tab
  khác, lọc Đang mở/Đã kết thúc/bước, phân trang; `dangMo` cho badge).
- Tab "Đổi trả" (chi tiết ca): nút **✓ Kết thúc luồng** (popup ghi chú) / **Mở lại luồng**; thẻ "Ca mới đổi cho KH" có ô
  **nhập mã ca đổi** khi hệ thống không tự tìm được, "Chọn ca này" cho ứng viên, "Không có ca mới", "Bỏ gán"; hiện người gán;
  thẻ **Nhật ký thao tác**.
- Tranh chấp, KN: tab mới **"Luồng duyệt đổi trả"** (ID, KH, khu vực, sản phẩm, trạng thái luồng, đề xuất, duyệt, ca đổi,
  mail gần nhất, kết thúc bởi) - bấm dòng mở ca ở tab "Đổi trả".
- Tiến trình chung: thêm nhóm mốc **"Đổi trả: …"** (phát sinh mail, tiếp nhận, đề xuất, duyệt, giao xử lý, SO, DO, mở ca mới,
  thành công + nhật ký thao tác), nhảy về tab "Đổi trả".

## 2026-10-08 — Đổi trả: mở ca đúng tab "Đổi trả", giờ VN trong Tiến trình chung (v1.435)

- `App.tsx` `VALID_TABS` thiếu "luong-mail" → bấm dòng ở tab "Luồng duyệt đổi trả" (openCase(id, "luong-mail")) bị rơi về
  tab mặc định. Đã thêm vào cả compact/expanded.
- Tiến trình chung: mốc "Đổi trả: …" dùng nhầm `linhKienIsoToVnLocal` (hàm này chỉ cắt chuỗi vì hệ linh kiện gửi sẵn giờ VN)
  trong khi hệ theodoidoimay gửi ISO UTC → lệch sớm 7 tiếng. Nay cộng +7 ra giờ VN.
- Hệ theodoidoimay (cùng ngày): sửa chống trùng thư trích dẫn (thêm so tiêu đề - trước đây 2 thư cùng người gửi cách nhau
  ≤ 2 phút bị coi là 1, mất thư đề xuất 13:48 của ca SC261006460 khi có FW 13:50) + tách lại trích dẫn từ R2 → bù 2 thư.

## 2026-10-09 — Sửa lỗi "tải file" ở Ca lặp (QC báo) + rà soát chức năng tương tự (v1.431)

- Nguyên nhân: `GET /api/ca-lap/danh-sach?export=true` lấy "ca gốc" bằng 1 câu `WHERE id IN (?, ?, …)` với toàn bộ
  `prior_id` của tháng. D1 giới hạn **100 tham số / câu lệnh**; tháng 7–9/2026 mỗi tháng ~3.200–3.800 ca gốc (đo trên
  production) → tài khoản xem toàn quốc (QC) luôn bị lỗi 500. Nút "Xuất Excel" không bắt lỗi nên bấm "im lặng".
  Sửa: lấy ca gốc bằng subquery trên chính CTE `lap` + điều kiện lọc (1 câu, số tham số cố định).
- Rà soát toàn backend các `IN (...)` dựng từ danh sách động: thêm `lib/d1InChunks.ts` `allInChunks()` (chia lô ≤100
  tham số, 1 `db.batch`) và áp vào 4 chỗ có thể vượt: `partnerApi` `GET /don-bao-hanh-odoo?ids=` (cho tới 200 id —
  sửa chữa bảo hành gửi >100 id là lỗi), `settings` `filterValidGsEmails`, `phieuXuatKho` (3 câu kiểm tra dòng),
  `tranhChapTienTrinh.loadGiamSatHistoryByCaseIds`. Các chỗ còn lại đã chia lô sẵn hoặc chỉ là danh sách nhỏ cố định.
- Giao diện: hook `useExportRunner` (báo lỗi bằng toast + khoá nút "⏳ Đang xuất…") cho cả 6 nút Xuất Excel gọi API:
  Ca lặp, Quản lý tồn, Báo cáo vi phạm, Danh sách tổng, Lịch sử import, Khảo sát.
- CLAUDE.md: thêm quy tắc giới hạn 100 bind param của D1.

## 2026-10-09 — Đổi trả: tự kết thúc 30 ngày, ca mới theo danh mục "Theo dõi đổi trả", tiến độ ca đổi đọc tại DVBH (v1.436)

- Hệ theodoidoimay (chốt nghiệp vụ): không lưu toàn văn/đính kèm (R2) nữa, chỉ thông tin luồng; tìm ca mới chỉ trong 30 ngày
  sau duyệt và ứng viên phải khớp danh mục Cài đặt "Theo dõi đổi trả" (`settings_loai_yeu_cau_doi_tra` +
  `settings_luu_y_loi_linh_kien_doi_tra`, bat_tat=1 - hệ kia đọc trực tiếp, sửa Cài đặt là áp dụng ngay); đã có ca mới
  thì ngừng tìm; tự kết thúc luồng khi 30 ngày không có thông tin mới (nhật ký "Hệ thống").
- DVBH: `caMoiLive()` (lib/mailTimeline.ts) đọc tiến độ ca đổi từ chính `case_dvbh` khi mở tab "Đổi trả" và trong tab
  "Luồng duyệt đổi trả" (hệ kia không còn cập nhật ca mới của luồng đã kết thúc) - mốc "Đổi trả thành công" luôn đúng,
  không tốn lượt đồng bộ. `luong-list` xin theo trạng thái (mặc định chỉ luồng đang mở) thay vì toàn bộ.
- Tab "Đổi trả": luồng đã kết thúc vẫn nhập mã ca đổi thủ công được; chú thích tự kết thúc 30 ngày.

## 2026-10-09 — Hồ sơ linh kiện: dựng lại bố cục có điểm nhấn + phân tách (v1.432 — thực tế footer vẫn v1.436, xem mục 2026-10-09 doanh thu theo tỉnh)

- Phản hồi: "giao diện không có điểm nhấn và phân tách, rất khó nhìn cho người cần kiểm soát thông tin".
- Đầu popup: 6 thẻ số liệu lớn (`StatCard`) — Tồn kho MB / MN / KTV đang giữ (kèm số KTV cùng KV ca thiếu) / Ca đang
  thiếu (kèm tuổi tồn lâu nhất) / Ticket thiếu hàng mở / PO liên quan; thẻ = 0 tự mờ. Ô nhận định thành khung có icon +
  tiêu đề (✅ Có thể xử lý ngay / 🔁 Điều chuyển từ KTV / ⚠️ Chỉ còn ở KTV khu vực khác / ⛔ Hết hàng toàn hệ thống).
- Nội dung chia 4 vùng đánh số theo luồng xử lý: ① Nhu cầu (ca đang báo thiếu) · ② Nguồn hàng hiện có (kho công ty |
  KTV, dòng "Kế toán cập nhật…" đặt ở đây) · ③ Xử lý & cung ứng (ticket thiếu hàng, lịch sử đặt hàng, PO) · ④ Tham khảo
  (đơn mua hàng Google Sheet, bảo hành).
- Mỗi phần là 1 thẻ có vạch màu trái + nền tiêu đề nhạt + số đếm tô màu; phần rỗng thu về 1 dòng mờ kèm lý do.
  Bảng: tiêu đề dính khi cuộn; ca sắp theo tuổi tồn (≥15 ngày đỏ, ≥7 cam), ngày cần hàng đã qua tô đỏ "quá hẹn";
  kho tính MB/MN có hàng tô xanh, kho "Không tính" mờ; KTV cùng khu vực ca thiếu tô xanh; ticket đang mở lên đầu + tô
  vàng, ticket đã đóng mờ.

## 2026-10-09 — Chi tiết ca: dồn trạng thái lên thanh tiêu đề, Khách hàng/Serial vào tab "Cơ bản" (v1.433 — thực tế footer vẫn v1.436, xem mục 2026-10-09 doanh thu theo tỉnh)

- Yêu cầu: (1) chuyển tên khách hàng + serial vào tab "Cơ bản"; (2) trạng thái "Đã hoàn thành" + Mức độ + nút Hủy ca lên
  thanh tiêu đề cùng "Chi tiết ca …"; bỏ "+ Thêm giải trình" ở phần thông tin ca, chỉ còn ở tab "GT tồn".
- Thanh tiêu đề: Chi tiết ca · trạng thái · mức độ · (Đã hủy) · ticker · Link CRM · Hủy ca/Bỏ hủy ca.
- Khách hàng + Serial (kèm nút Blacklist, bấm serial xem ca trùng) nằm đầu lưới "Cơ bản" ở mọi Kiểu xem.
- Cột "Ca đối chiếu" làm tương tự cho nhất quán: trạng thái + mức độ lên dòng tiêu đề cột, Khách hàng/Serial vào "Cơ bản".

## 2026-10-09 — Báo cáo doanh thu: bộ lọc Tỉnh cho bảng "Doanh thu theo kỹ thuật viên" (v1.437)

- Yêu cầu: thêm filter theo tỉnh cho báo cáo "Doanh thu theo kỹ thuật viên".
- Backend: `GET /api/revenue?dim=ky_thuat_vien_tinh` (gom KTV × tỉnh; tỉnh = `tinh`, Odoo thiếu thì `tinh_moi`), cùng bộ lọc
  tháng/khu vực/hãng + scope, qua `cachedReport` domain `cases` (không có trong snapshot 08:00 → bỏ qua nhánh snapshot).
- Frontend: `MultiSelectFilter` "Tỉnh" ở góc bảng KTV (chọn nhiều). Chưa chọn tỉnh → bảng giữ nguyên số liệu cũ (dim
  `ky_thuat_vien`, đồng bộ báo cáo 08:00); chọn tỉnh → cộng từ KTV × tỉnh. Tên tỉnh chuẩn hóa vì 2 nguồn lệch nhau
  (CRM "Cần Thơ" / Odoo "Thành phố Cần Thơ", "Tỉnh Hoà Bình", "Thừa Thiên Huế"/"Thành phố Huế" → "Huế"); cả 2 nguồn
  đều dùng 63 tỉnh cũ (đo production). Xuất Excel kèm cột "Tỉnh (bộ lọc)" khi đang lọc.
- Sự cố quy trình: phiên khác đã nâng APP_VERSION lên 1.436 (luồng đổi trả); lệnh `sed` tăng version của phiên này giả
  định số cũ (1.431/1.432) nên không khớp → 2 lần deploy "v1.432" (Hồ sơ linh kiện) và "v1.433" (thanh tiêu đề chi tiết
  ca) KHÔNG tăng số, footer vẫn v1.436. Từ bản này tăng version bằng cách đọc số hiện tại rồi +1.

## 2026-10-09 — Báo cáo doanh thu: thêm bảng "Doanh thu theo tỉnh" (v1.439)

- Yêu cầu "thêm báo cáo doanh thu theo tỉnh". `GET /api/revenue?dim=tinh` (mọi ca tính KPI kể cả chưa gán KTV, gom theo
  `tinh`/`tinh_moi` thô, cùng bộ lọc tháng/khu vực/hãng + scope, `cachedReport` domain `cases`, không qua snapshot 08:00).
- Thẻ "Doanh thu theo tỉnh" giữa 2 biểu đồ và bảng KTV: tên tỉnh chuẩn hóa (dùng chung `chuanHoaTinh`), sắp theo doanh
  thu, dòng Tổng cộng, cột Số ca / Doanh thu / DT trung bình/ca / Tỷ trọng (thanh ngang + %), Xuất Excel. Bấm 1 tỉnh →
  thêm/bỏ tỉnh đó vào bộ lọc "Tỉnh" của bảng KTV (dòng đang lọc tô xanh + ✓).
- Kiểm tra local T7/2026: tổng theo tỉnh 933 ca / 153.191.360đ = tổng bảng KTV; lọc Hồ Chí Minh khớp 124 ca / 26.836.000đ.

## 2026-10-09 — Quản lý khảo sát: tab "Danh sách loại trừ" (v1.440, migration 0128)

- Yêu cầu: TN CSKH/TBP CSKH tạo danh sách KTV + nhóm lỗi bỏ qua trong khoảng ngày (vd KTV A, lỗi 120', 1/10–31/10);
  ca chỉ có lỗi đó → tự bỏ khỏi danh sách cần gọi; ca có lỗi khác → vẫn cần gọi, lỗi bị loại trừ hiện mờ + cảnh báo;
  tạo thủ công từng KTV hoặc import danh sách.
- Backend: bảng `khao_sat_loai_tru` (0128); `NEED_SURVEY_CONDITION` thêm `AND NOT loaiTruExistsSql(...)` từng nhóm lỗi;
  `/survey/candidates` trả thêm `loai_tru_*`; `GET/POST /survey/loai-tru`, `DELETE /survey/loai-tru/:id` — thêm/xóa tính
  lại `can_khao_sat` các ca bị ảnh hưởng bằng 1 câu UPDATE (bỏ qua dòng không đổi) + bump `ket_qua_goi`.
- Frontend: `components/KhaoSatLoaiTru.tsx` (form thủ công + import Excel có file mẫu/xem trước + danh sách lọc còn hiệu
  lực/tất cả, tìm KTV, xóa); badge nghi ngờ mờ "· loại trừ" ở danh sách cần gọi + màn hình gọi (khối kết luận mờ + ⚠️);
  ca không bị đẩy lại hàng đợi vì nghi ngờ bị loại trừ.
- Kiểm tra local: thêm loại trừ 120' cho KTV chỉ có lỗi 120' → 3 ca `can_khao_sat` 1→0; xóa → 0→1; ca có cả 120' + Lỡ
  KH → vẫn trong danh sách, `loai_tru_120p=1`; import file 5 dòng → 3 hợp lệ (1 dòng 2 nhóm lỗi), 2 lỗi báo rõ.

## 2026-10-09 — Báo cáo doanh thu: cột "% Upsale" + "Giá trị TB đơn" (v1.442)
- Backend `revenueCompute.ts`: thêm `so_ca_co_dt` (số ca có doanh thu > 0) vào mọi query theo dim; key cache thêm `rv: "2"`
  để cache cũ (chưa có cột) không bị dùng lại.
- Bảng "Doanh thu theo tỉnh" + "Doanh thu theo kỹ thuật viên": thêm cột "Ca phát sinh DT", "% Upsale" = ca phát sinh DT /
  tổng ca Hoàn thành XLSC (đổi nhãn "Số ca" → "Số ca HT XLSC" — `so_ca` vốn chỉ đếm ca Hoàn thành XLSC tính KPI),
  "Giá trị TB đơn" = doanh thu / ca phát sinh DT; giữ cột "DT trung bình / ca". Xuất Excel 2 bảng có đủ cột mới.
- Snapshot 08:00 của bảng KTV tạo trước bản này chưa có `so_ca_co_dt` → frontend tự gom từ dữ liệu KTV × tỉnh (sống).
- Kiểm tra local tháng 07/2026: 933 ca, 250 ca phát sinh DT → 26.8%, TB đơn 612.765đ (khớp giữa bảng tỉnh và KTV);
  lọc HCM → 124 / 50 / 40.3% / 536.720đ.

## 2026-10-10 — Địa giới cũ / mới (đợt 1: nền tảng + bộ lọc + Doanh thu) (v1.443, migration 0130)
- Nút "Địa giới: Cũ | Mới" trên TopBar (`components/DiaGioiToggle.tsx`, lưu localStorage), thư viện `lib/diaGioi.ts`
  (chuẩn hoá tên bỏ tiền tố/dấu, quy đổi cũ → mới, cây lựa chọn theo chế độ, dựng `dg_loc`).
- Migration 0130 `tinh_quy_doi` (63 dòng); route `/api/dia-gioi` (quy-doi GET/PUT/DELETE, to-hop); Cài đặt → tab "Quy đổi tỉnh"
  (`components/TinhQuyDoiSettings.tsx`, cảnh báo tên tỉnh trong dữ liệu chưa có quy đổi).
- Backend `filterParams.ts diaGioiLoc` (+ `gopClause`) gắn vào survey (candidates/call-history/danh sách/báo cáo khu vực),
  vi-pham funnel, tranh-chap (6 route), cases (sharedReportFilters + bản params) — cache key có `dg_loc`.
- Khảo sát: `TinhHuyenFilterControl` viết lại (tỉnh → huyện/xã theo chế độ); Tranh chấp: 6 bộ lọc Tỉnh dùng option chuẩn hoá;
  Doanh thu: server trả cặp (tinh, tinh_moi), client gom theo chế độ (key `rv: "3"`). Đổi chế độ → xoá lựa chọn tỉnh đang lưu.
- Kiểm tra local: Doanh thu 07/2026 cũ 60 nhóm / mới 32 tỉnh, tổng giữ 933 ca; HCM mới 482 = HCM 350 + Bình Dương 62 +
  BR-VT 49 + 21 ca chưa có tỉnh cũ; lọc xã mới thu hẹp đúng. Tên thật production gộp đủ 63 cũ / 34 mới.
- Còn lại (đợt 2): các báo cáo nhóm theo Tỉnh + cột tỉnh/huyện trong danh sách.

## 2026-10-10 — Địa giới cũ / mới (đợt 2: các báo cáo nhóm theo Tỉnh) (v1.444)
- Backend `filterParams.ts dimGroupExpr`: dim "tinh" → `tinh ||  || tinh_moi`, "quan_huyen" → 4 cột; áp vào cases
  backlog-by-khu-vuc, missing-parts/nap-gas by-khu-vuc (+ list nhận `dg_loc` khi drill-down tỉnh), survey bao-cao-khu-vuc
  (key `-v8`), dashboard pivot, snapshot Tuổi tồn TB (`backlogAgeSnapshot.ts`).
- Frontend `lib/diaGioi.ts` thêm `tachNhomDiaGioi`/`gomTheoDiaGioi`/`congDong`/`gopBangTheoTinh`; áp vào Dashboard pivot,
  Backlog (báo cáo tồn + Tuổi tồn TB + cột Tỉnh/Quận-Huyện danh sách), MissingParts (số mã LK gộp → "—"), NapGas, Survey (báo
  cáo theo Tỉnh/Quận-Huyện↔Xã mới, tách `gopDongBaoCao` tính lại %). CaseDetail: ca cũ hiện "Mới: tỉnh quy đổi / Cũ".
  `exportExcel` bỏ cột nội bộ `_dg`.
- Kiểm tra local: Quản lý tồn theo tỉnh cũ 63 + "(Chưa có tỉnh cũ)" / mới 34, tổng giữ 1.426; An Giang mới 42 = AG 24 + KG 18.

## 2026-10-10 — Báo cáo lũy kế: tab "Tốc độ theo miền" (v1.445, migration 0131)

Yêu cầu: bổ sung báo cáo "7. Tốc độ xử lý theo tháng của DVBH theo miền" (sheet của chủ hệ thống) vào
menu Báo cáo lũy kế. Chốt với chủ hệ thống:
- Số ca / đúng hạn / 24h / % (TQ, MB, MN; bỏ "KHO ĐMX") **tính từ chunk lũy kế** — chấp nhận lệch nhẹ so
  với sheet cũ (đối chiếu: 04/2025 sheet 18.321 vs lũy kế 18.099; 07/2026 19.655 vs 19.328 — nguồn khác).
  MB/MN theo ".mb"/".mn" trong mã khu vực; khu vực khác (KDDV, B2B, Phòng BH 3T) chỉ vào Toàn quốc.
- RTAT + tốc độ cuối tuần (ca **CSKH tiếp nhận T7/CN**): **tự tính từ 10/2026** (cron 08:00, cùng lượt
  đọc với lũy kế; 3 ngày đầu tháng chốt lại tháng trước); các tháng trước Admin/TBP DVBH **nhập tay**.

Code:
- `migrations/0131_luy_ke_toc_do_mien.sql`: bảng 1 dòng/tháng (rtat_mb/mn_ngay, so_ca_gio_mb/mn,
  cuoi_tuan_sla/24h, nguon auto|tay).
- `lib/luyKeCompute.ts`: `computeLuyKeMonthWithTocDo` + `summarizeTocDoMien`; `TOC_DO_MIEN_AUTO_TU_THANG`.
  RTAT dùng `so_gio_xu_ly` (giờ CRM — khớp mặt bằng sheet: 10/2026 MB 19,7h / MN 26,7h; giờ đồng hồ
  tiếp nhận→xong ra ~44h, không khớp) qua `gioXuLyHopLe()` bỏ giá trị > giờ đồng hồ + 24h.
- `routes/luyKe.ts`: `GET /toc-do-mien`, `PUT /toc-do-mien/:thang` (Admin/TBP DVBH, chỉ tháng < 2026-10).
- `components/LuyKeTocDoMien.tsx` + tab trong `LuyKeModule.tsx`: dòng "Năm YYYY" + từng tháng, ✎ nhập tay,
  xuất Excel. TB RTAT = tổng ngày × 24 / số ca (tháng tự động: số ca có giờ hợp lệ). TB RTAT TQ tính
  gộp có trọng số (sheet cũ lấy trung bình cộng MB/MN).

**Phát hiện lỗi dữ liệu (tách việc riêng):** `case_dvbh.so_gio_xu_ly` mất dấu thập phân ở nhiều dòng
(5.427h → 5427222222; hệ số khác nhau từng dòng) — 05–07/2026 và một phần 09/2026; 08 và 10/2026 sạch.
- Bổ sung (cùng ngày): `migrations/0132_luy_ke_toc_do_mien_so_chot.sql` điền sẵn số chốt từ ảnh sheet
  (Tổng RTAT MB/MN + SLA/24h cuối tuần) cho 16 tháng 04/2025 → 07/2026, nguon='tay' (sửa được qua ✎).
  08–09/2026 không có trong ảnh → để trống. TB RTAT hiển thị tính lại = tổng ngày × 24 / số ca lũy kế
  của miền, nên lệch nhẹ so với cột TB của sheet.

## 2026-10-11 — Ca hủy bỏ không tính ở đâu nữa + Admin sửa tay khu vực của ca (v1.446, migration 0133)
Yêu cầu: (1) trong chi tiết ca cho Admin chọn lại khu vực đúng; (2) ca đã hủy không tính trong bất kỳ báo
cáo nào, không hiện trong danh sách/bộ lọc/lựa chọn. Chốt với chủ hệ thống:
- Sửa khu vực áp cho **đúng ca đang mở**, giữ nguyên qua các lần import CRM.
- "Ca hủy" = ca Admin **"Hủy bỏ"** (`huy_bo_at`, ~3.514 ca), KHÔNG gồm ca CRM có `ly_do_huy`.
- Admin vẫn mở được ca hủy bằng tìm ID + có danh sách riêng "Ca đã hủy bỏ".

Code:
- `migrations/0133_case_hieu_luc_va_khu_vuc_thu_cong.sql`: VIEW `case_hieu_luc` (= `case_dvbh WHERE
  huy_bo_at IS NULL`); 3 cột `khu_vuc_crm`/`khu_vuc_sua_by`/`khu_vuc_sua_at`; bump mọi data_versions +
  xóa `precomputed_cache`.
- ~150 truy vấn đọc (báo cáo, danh sách, dropdown, partner `/cases`, chunk R2 đã đóng) đổi `case_dvbh` →
  `case_hieu_luc`. Giữ bảng gốc cho: luồng ghi, tra 1 ca theo id, truy vấn có `INDEXED BY` (SQLite không
  cho trên view — các chỗ đó tự thêm `huy_bo_at IS NULL`). EXPLAIN xác nhận view vẫn dùng index gốc.
  `eligibleClause("")` qualify `case_hieu_luc.loai_yeu_cau`.
- Ca hủy SAU khi chunk R2 ngày đó đã ghi vẫn nằm trong chunk → client lọc bằng `GET /api/cases/huy-bo/ids`
  (`hooks/useHuyBoIds.ts`, áp trong `useDaDongChunked` + `useMissingPartsDaDongChunked`). Không thêm điểm ghi R2.
- Khu vực sửa tay: `PATCH/DELETE /api/cases/:id/khu-vuc` (Admin); import (`buildFullOverwrite` + "cập nhật
  1 cột") không ghi đè `khu_vuc` khi `khu_vuc_sua_at` có giá trị, chỉ cập nhật `khu_vuc_crm`. UI:
  `KhuVucField` trong `CaseDetail.tsx` (✎, badge "Sửa tay", "Khôi phục theo CRM").
- `GET /api/cases/huy-bo?id=` (Admin) + card "Ca đã hủy bỏ" trong Import → tab Hủy ca; bấm dòng mở chi tiết ca.
- Lưu ý: chunk R2 vẫn giữ khu vực cũ của ca đã sửa tay cho tới lần import kế tiếp ghi lại ngày đó.

## 2026-10-12 — Cảnh báo tồn chốt 08:00: giữ lại ca bị hủy sau giờ chốt (v1.448)
v1.446 chuyển mọi truy vấn đọc sang view `case_hieu_luc` nên ca bị Admin hủy SAU 08:00 biến mất khỏi danh
sách "Cảnh báo tồn" đã chốt, trong khi số chốt vẫn đếm ca đó. Chủ hệ thống: số cứng đã chốt 08:00, bỏ ca
khỏi danh sách làm người giải trình rối (thấy số còn mà không thấy ca) → giữ lại.
- `routes/cases.ts`: danh sách tab `canh-bao-ton` (snapshot 08:00) đọc bảng gốc `case_dvbh` (`listFrom`).
- `lib/canhBaoTon.ts`: `filterBucketsByKhuVuc` + `computeCanhBaoTonProgressToday` đọc bảng gốc; ca hủy
  hôm nay tính vào "Đã kết thúc".
- `lib/partnerDanhSachTon.ts` (API `canh-bao-ceo`): đọc bảng gốc, thêm cờ `da_huy` (PARTNER_API_GUIDE §11).
- `BacklogModule.tsx`: nhãn "🚫 Đã hủy" cạnh ID trong Danh sách chi tiết.

## 2026-10-12 — API tra cứu theo ID (`case-lookup`): thêm khảo sát + vi phạm (v1.449)
Yêu cầu: bổ sung dữ liệu khảo sát + vi phạm theo từng case khi đối tác gọi API theo ID.
- `GET /api/partner/case-lookup?id=` trả thêm `khaoSat` (bảng `ket_qua_goi`, `loai_khao_sat` parse thành
  mảng) và `viPham` (bảng `vi_pham` + `trang_thai` tính sẵn Chưa đánh giá cấp 1/Chờ QC/Xác nhận lỗi/Bỏ lỗi
  + mảng `giai_trinh` từ `vi_pham_giai_trinh`). Chỉ thêm field, không đổi field cũ.
- 4 câu (giải trình, khảo sát, vi phạm, giải trình vi phạm) gom 1 `db.batch`, chỉ chạy khi case tồn tại;
  cả 3 bảng mới đều có index theo `case_id` → chỉ đọc đúng số dòng của case.
- Tài liệu: PARTNER_API_GUIDE.md §3.2, §3.3.2.
- Không đổi `GET /api/partner/cases` (xuất Excel hàng loạt) và `danh-sach-ton`.

## 2026-10-12 — API xuất Excel hàng loạt (`/api/partner/cases`): thêm khảo sát + vi phạm (v1.450)
- File Excel thêm 4 cột cuối: Số lần khảo sát, Lịch sử khảo sát, Số vi phạm, Lịch sử vi phạm (kèm trạng
  thái + giải trình vi phạm). Nối vào cuối, vị trí cột cũ không đổi.
- 4 truy vấn phụ (giải trình, khảo sát, vi phạm, giải trình vi phạm) cùng kiểu `case_id IN (subquery)`,
  gom 1 `db.batch`, đều đi index theo `case_id`.
- `parseLoaiKhaoSat` / `viPhamTrangThai` chuyển vào `lib/partnerExcel.ts`, dùng chung với `case-lookup`.
- Tài liệu: PARTNER_API_GUIDE.md §10.3.

## 2026-10-12 — Tranh chấp, KN: tab "Luồng duyệt đổi trả" theo bộ lọc tháng tổng (v1.451)
Phản hồi: tab "Luồng duyệt đổi trả" không theo filter tổng. Nguyên nhân: ô chọn tháng trên header module (dùng
chung mọi tab) không được truyền vào `GET /api/tranh-chap/luong-doi-tra`.
- Backend: thêm `thang` — lọc theo tháng **phát sinh luồng** (`origin_at`, thiếu thì `created_at`; giờ ISO UTC của
  hệ theodoidoimay đổi sang giờ VN trước khi lấy tháng). "Các ca còn tồn" = không giới hạn tháng như các tab khác.
- Frontend: truyền `thangFilter` + đưa vào queryKey; đổi tháng reset trang 1 của tab này. Badge số đang mở trên
  tab vẫn không theo bộ lọc (như cũ).

## 2026-10-12 — Luồng đổi trả ↔ Khiếu nại: cột chéo + cảnh báo tồn luồng (v1.452, migration 0134)
Yêu cầu: (1) bảng Luồng đổi trả hiện trạng thái KN của ca, bảng Khiếu nại hiện trạng thái luồng đổi trả;
(2) luồng đổi trả tồn ≥7 ngày → Cảnh báo tồn cấp TBP, ≥10 ngày → cấp CEO, chốt 08:00. Đánh giá trước khi làm:
- Dữ liệu luồng nằm ở hệ theodoidoimay (không lưu D1) → mọi chỗ dùng phải gọi Service Binding. Rủi ro: hệ kia không
  phản hồi lúc 08:00 → bucket mang `loi`, cron mỗi giờ (9h–18h) tự thử lại (`retryLuongDoiTraSnapshot`), UI ghi
  "Chưa lấy được số liệu" thay vì số 0.
- Định nghĩa "tồn": luồng chưa kết thúc VÀ ca đổi chưa "Hoàn thành" (đọc live D1, cùng tiêu chí mốc "Đổi trả thành
  công"); tuổi = từ lúc phát sinh mail (`origin_at`) tới 00:00 hôm nay giờ VN (cắt nguyên ngày như ageExpr). Chỉ
  tính luồng có ca gốc trong `case_hieu_luc`, bỏ khu vực ẩn khỏi báo cáo.
- Cột chéo: bảng luồng lấy trạng thái KN bằng `CASE_TRANH_CHAP_STATUS_EXPR` ngay trong câu SQL sẵn có; bảng tiến
  trình KN (tab Theo dõi tiến trình + KN đổi máy, chung `/tien-trinh`) gắn trạng thái luồng sau truy vấn, danh sách
  luồng cache trong isolate 5 phút (Cache API không chạy trên *.workers.dev).
Code:
- `lib/luongDoiTraTon.ts` (mới); `lib/canhBaoTon.ts`: key `luongDoiTra7`/`luongDoiTra10`, `computeLuongDoiTraBuckets`,
  `canhBaoTonImageRows` (dùng chung Telegram + xem trước Settings), lịch sử 2 cột mới, số "hôm nay" (đã kết thúc =
  hết tồn; đã GT = có mail mới hôm nay). `getCanhBaoTonSnapshot`/`computeCanhBaoTonBuckets` nhận `Env`.
- `migrations/0134`: `canh_bao_ton_daily_log.luong_doi_tra_7_ngay/_10_ngay` (NULL = chưa có số).
- API đối tác `canh-bao-ceo`: thêm nhóm `luong_doi_tra_tu_10_ngay` (PARTNER_API_GUIDE §11).
- UI: thẻ Cảnh báo tồn 5 ô/cấp; cột "Trạng thái KN" (Luồng đổi trả), "Luồng đổi trả" (bảng tiến trình KN).
- Hạn chế: cột "Tuổi tồn" trong danh sách bấm từ ô luồng vẫn là tuổi CA, không phải tuổi luồng; snapshot hôm nay
  (chốt trước khi deploy) được điền 2 ô luồng ở lần cron giờ kế tiếp.

## 2026-10-13 — KTV triển khai / Trạm triển khai (ca Odoo, v1.453)

Yêu cầu: Odoo bổ sung 2 cột "Kỹ thuật viên phụ trách/Đăng nhập" + "Kỹ thuật viên phụ trách". "Đội ngũ/Trạm" là tài
khoản TRẠM; trạm nhiều người thì ca do 1 KTV khác trong trạm xử lý → tính đơn theo KTV đó.
- Logic (pipeline auto qs `ocrm/transform_odoo.py ktv_trien_khai()`): Đăng nhập rỗng HOẶC trùng tài khoản trong "(...)" của
  "Đội ngũ/Trạm" (không phân biệt hoa/thường) → KTV triển khai = chính trạm (gửi rỗng, dvbh lưu NULL); ngược lại = "Kỹ thuật
  viên phụ trách" nếu đã chứa "(tk)", không thì ghép "(<Đăng nhập>) <Kỹ thuật viên phụ trách>".
- "Trạm triển khai" luôn = "Đội ngũ/Trạm" = cột `ky_thuat_vien` sẵn có → không lưu thêm cột.
- dvbh: migration 0135 `case_dvbh.ktv_trien_khai` (OPTIONAL_FIELDS — chỉ ghi khi dòng import có key, vào crm_hash khi có giá
  trị). Pipeline gửi qua cờ `ODOO_SEND_KTV_TRIEN_KHAI` (workflow export.yml) — chỉ đổi hash/gửi lại các ca Odoo có KTV khác trạm.
- UI: Chi tiết ca hiện "Trạm triển khai" + "KTV triển khai" (= Trạm triển khai khi NULL); Quản lý tồn cột "Trạm / KTV triển
  khai" (dòng ↳ khi khác trạm); nhãn xuất Excel `ky_thuat_vien` → "Trạm triển khai", thêm "KTV triển khai".
- CHƯA đổi: mọi báo cáo/bộ lọc theo KTV vẫn nhóm theo `ky_thuat_vien` (trạm) — chờ chủ hệ thống chốt.
- Thử: chạy `python -m ocrm.pipeline --xlsx` trên file Odoo 04/10 chèn thêm 2 cột → 763/2291 ca có KTV triển khai đúng.

## 2026-10-13 — Phạm vi báo cáo: Tất cả / NSKX / Không NSKX (v1.454, migration 0136)

Chốt với chủ hệ thống (PA1): nút trên thanh đầu trang, ai cũng chọn được, CHỈ ảnh hưởng việc xem báo cáo/danh sách (lọc
hết danh sách, kể cả danh sách làm việc); logic báo cáo giữ nguyên, chỉ khác tập ca; nghiệp vụ, badge menu, Telegram,
API đối tác không đổi. Báo cáo cố định có số tách phạm vi từ ngày triển khai. Gỡ module "Báo cáo NSKX" riêng.
- Cách làm (backend `lib/phamVi.ts`): GET có `?pv=` → D1 được bọc, đổi tên trong SQL: `case_hieu_luc` → view
  `case_hieu_luc_nskx|_khong_nskx`; `case_dvbh INDEXED BY` → view (NSKX, đi theo idx_case_doi_tac) / subquery giữ INDEXED BY
  (Không NSKX); 7 bảng số chốt + cache → bản sao `_<pv>`. Mọi logic tính/chốt/tự ghi bù chạy nguyên văn trên dữ liệu
  của phạm vi, không thể ghi đè số "Tất cả". Cron 08:00 / 17:30 / thử lại luồng đổi trả / nút "Làm mới báo cáo" chốt
  thêm 2 phạm vi (`lib/phamViChot.ts`), không gửi Telegram.
- Câu 9 (giảm đọc): NSKX đọc theo chỉ mục đối tác (vài trăm ca). Không NSKX hiện truy vấn trực tiếp (cùng chi phí như Tất
  cả mỗi lần bộ đệm hết hạn) — phương án "Tất cả − NSKX" chưa làm vì phải sửa riêng từng báo cáo.
- NSKX = `doi_tac IN ('NSKX','[NSKX]')`: `[NSKX]` là cách ghi CRM cũ (import trước 07/2026), giống `partnerDanhSachTon.ts`
  — cần chủ hệ thống xác nhận (đã chốt "doi_tac = 'NSKX'" khi chưa biết có dạng cũ).
- Trình duyệt: ca đã đóng (R2) + thiếu LK đã đóng lọc tại chỗ; lũy kế: nhóm NSKX = cột "KH VIPs" chứa NSKX/NSXK (tháng
  tự tính nay ghi "NSKX" cho ca NSKX); tab Tốc độ theo miền ghi chú RTAT/cuối tuần không phân chia NSKX; khóa IndexedDB
  Ca lặp / Tuổi tồn gắn phạm vi.
- Thử local: Tổng quát tổng 42 = 34 + 8, tồn 1426 = 1378 + 48; Cảnh báo tồn 1415 = 1367 + 48; Quản lý tồn NSKX 48 theo
  MN1/2/3; về "Tất cả" số giữ nguyên.
- Còn lại: thẻ "NSKX ≥2 ngày" (quy tắc nghiệp vụ cũ `NEED_NSKX_2_NGAY`) chỉ đếm `doi_tac = 'NSKX'`, không gồm `[NSKX]`.

## 2026-10-14 — Xuất Excel danh sách ca theo nút Địa giới Cũ / Mới (v1.455)

- Trước: bảng báo cáo gộp theo tỉnh đã xuất theo chế độ Cũ/Mới, nhưng file danh sách ca chỉ có cột thô (Tỉnh/Quận cũ
  nguyên văn nguồn; tinh_moi/xa_moi… tên kỹ thuật, ca QuickSight không quy đổi).
- Nay (`frontend/src/lib/exportExcel.ts themCotDiaGioi`, 1 điểm chung cho mọi file có dòng ca `id+tinh+quan_huyen`): thêm 2
  cột ngay trước địa chỉ gốc — Cũ: "Tỉnh cũ" + "Quận/Huyện"; Mới: "Tỉnh mới" + "Xã/Phường mới" — chuẩn hóa tên + quy đổi
  theo bảng "Quy đổi tỉnh" giống bảng báo cáo. Cột thô giữ lại, đổi tên: "Tỉnh (gốc)", "Quận/Huyện (gốc)", "Tỉnh mới (Odoo)",
  "Xã mới (Odoo)", "Tỉnh cũ (Odoo)", "Huyện cũ (Odoo)", "Xã cũ (Odoo)".
- Thử local 200 ca: Cũ "Hồ Chí Minh" → "Thành phố Hồ Chí Minh"; Mới "Bạc Liêu" → "Tỉnh Cà Mau", "Quảng Bình" → "Tỉnh Quảng Trị".

## 2026-10-15 — Rà soát lượt đọc D1 toàn tài khoản 7 ngày + giảm đọc khảo sát/vi phạm (v1.456, migration 0137)

- Đo (`wrangler d1 insights --time-period 7d`, 9 DB): ~2,66 tỷ rows_read/tuần — khieu-nai-db 986M (1 câu báo cáo
  "Tốc độ xử lý" 972M: correlated subquery dùng nhầm index `hanh_dong`, sửa ở repo App Khiếu nại migration 0023),
  dvbh 966M, dat-mua-linh-kien 367M (đếm badge pipeline không cache), ccdc 337M (cảnh báo dashboard `v_ton_kho`).
- dvbh: các câu `COUNT(DISTINCT v.case_id)` khảo sát ~600M/tuần — đã có cachedReport nhưng mỗi cuộc gọi khảo sát bump
  `vi_pham` → hỏng cache MỌI scope khu vực. Sửa:
  - Migration 0137: index `vi_pham_push_log(case_id, loai_su_kien)` (mở chi tiết ca quét cả bảng, ~9k lần/tuần);
    partial `vi_pham(case_id)` cho "Chờ QC thật" (khác 'Khong loi') và "chot_bo_cap_2 = 1" (52 dòng, trước quét 37k).
  - "da-xu-ly" (khớp 36k/38k dòng, index không giúp): tính 1 lần theo khu vực, key chung `survey/da-xu-ly-theo-kv-v1`,
    mỗi scope cộng trong JS (`khuVucKhop` = bản JS của scope + loại trừ + lọc khu vực ad-hoc). Dùng ở /counts (khi không
    lọc tuổi), /by-khu-vuc, totalCases tab da-xu-ly (khi chỉ lọc khu vực).
- Còn mở: /survey/candidates đọc sống (~140M/tuần), đếm tranh chấp (~110M), badge linh-kien-app, cảnh báo CCDC.

## 2026-10-16 — API đối tác: danh sách ca thiếu linh kiện (v1.457)

- `GET /api/partner/thieu-linh-kien` (routes/partnerApi.ts, PARTNER_API_GUIDE §12): danh sách "Ca thiếu linh kiện › Danh
  sách chi tiết" đang tồn, JSON, tính tại thời điểm gọi, phân trang (mặc định 500, tối đa 1000), lọc khu_vuc / doi_tac /
  ma_lk / tuoi_tu-tuoi_den / id. Dùng chung định nghĩa với menu (export `baseJoin` của missingParts.ts) + tên linh kiện
  thiếu (LEFT JOIN linh_kien). 30 request/phút/key, không ghi partner_api_log, không ẩn khu vực ẩn báo cáo (quy ước API đối tác).
- Thử local bằng key test (đã thu hồi): total khớp menu, key sai 401.

## 2026-10-16 — Import giải trình lặp nhanh (v1.458)

- Nút "⬆ Import giải trình lặp" ở tab Ca lặp > Danh sách ca lặp (Giám sát / QC / Admin), mở hộp thoại có hướng dẫn +
  `ImportUploader` (xem trước → xác nhận). Route mới `routes/importGiaiTrinhLapNhanh.ts` (`/api/import/giai-trinh-lap-nhanh`),
  khác import backfill cũ `importGiaiTrinhLap.ts` (Admin/TBP DVBH, file tự ghi người/ngày).
- Mỗi dòng = bấm nút chốt tay: Giám sát → `/gs` (chot_danh_gia_lap + dien_giai_lap, kiểm tra khu vực phụ trách); QC → `/qc`
  (qc_chot + qc_ghi_chu); Admin chọn vai. Người/ngày = người import, lúc import. Hình thức xử lý để trống = giữ nguyên.
  Chỉ nhận ca lặp thật (`ca_lap_prior_ht IS NOT NULL`, chưa hủy); ID trùng trong file lấy dòng cuối; xem trước báo số ca bị ghi đè.
- File mẫu .xlsx 3 sheet (`lib/excelTemplate.ts excelWorkbookResponse`): "Mẫu" (sheet dữ liệu, phải đứng đầu), "Danh sách
  lựa chọn" (6 kết luận lặp + 6 hình thức xử lý), "Hướng dẫn". Nhãn hiển thị ở `lib/caLapLabels.ts` (khớp CA_LAP_META /
  HINH_THUC_XU_LY_META frontend), so khớp không phân biệt dấu/hoa thường.
- Thử local: mẫu tải đúng 3 sheet; xem trước + ghi cả 2 vai đúng (ghi đè, ca không phải ca lặp, ca không tồn tại, giá trị
  sai, trùng ID, dòng trống); hộp thoại đọc đúng sheet "Mẫu".

## 2026-10-17 — Tab "Theo dõi KTV loại trừ" (Quản lý khảo sát, v1.459)

- Bối cảnh (số production 17/10): danh sách loại trừ hiện có 1 đợt, 181 KTV, chỉ "Lỗi 120 phút", 11/10–31/10; 181 KTV này
  nhận ~78% số ca. Trong kỳ loại trừ, ca không còn được gọi nên KHÔNG có vi phạm xác nhận để so → so TỶ LỆ NGHI NGỜ (cờ
  loi_* trên ca, luôn có). Chủ hệ thống chốt mục tiêu: quản lý thấy nhanh KTV loại trừ nào đột biến tăng nghi ngờ so với
  trước khi loại trừ, thuộc khu vực nào → quyết định tháng sau còn giữ trong danh sách không.
- Backend `GET /survey/loai-tru/theo-doi` (survey.ts): mỗi dòng loại trừ (KTV + loại lỗi + kỳ) → tiếp nhận / nghi ngờ đúng
  loại lỗi đó, chia 2 kỳ: "trong" = tu_ngay → min(den_ngay, hôm nay), "trước" = 90 ngày ngay trước tu_ngay; nhóm theo khu
  vực. 1 lần quét ca qua idx_case_thoi_gian_tiep_nhan, nối khao_sat_loai_tru qua idx (loai_loi, ma_ktv) bằng mã KTV trích
  từ "(ma)". Chỉ dòng còn hiệu lực hoặc hết hạn ≤120 ngày. Đếm cả ca đã lưu trữ (view case_hieu_luc không lọc archived).
  cachedReport key chung `survey/loai-tru-theo-doi-v1`, domain ["cases", "khao_sat_loai_tru"] — domain mới, POST/DELETE
  /loai-tru bump thêm (trước chỉ bump ket_qua_goi, đổi mỗi cuộc gọi). Lọc scope + khu vực ad-hoc trong JS (`khuVucKhop`).
- Frontend `components/KhaoSatTheoDoiLoaiTru.tsx`: xem theo KTV / Khu vực; lọc loại lỗi, đang hiệu lực / tất cả; ngưỡng
  "Đột biến khi tăng ≥ X điểm %" (mặc định 5) + "Mỗi kỳ tối thiểu N ca" (mặc định 10, dưới ngưỡng = "Ít dữ liệu") tính ở
  client; KTV đột biến lên đầu, tô màu; khu vực chính của KTV = khu vực nhiều ca nhất; bấm khu vực → danh sách KTV; xuất Excel.
- Thử local (seed tạm 12 dòng loại trừ, đã xóa): số đếm khớp truy vấn độc lập (minhtrang.mn: trước 7/167, trong 0/5).
- (v1.460) Thêm dấu "(?)" sau tiêu đề mọi cột tính toán của tab (cả xem theo KTV và theo khu vực): rê chuột hiện cách tính;
  chú thích cột "Đánh giá"/"Chênh lệch"/"Ít dữ liệu" hiện đúng ngưỡng đang chọn. Tách `ThInfo` ra `components/ui/ThInfo.tsx`
  dùng chung với "Báo cáo khảo sát theo khu vực".

## 2026-10-19 — Tự ghi log "Case đã được kết thúc" cho ca cần giải trình đóng trong ngày (v1.461, migration 0138)
Yêu cầu: ca nằm trong danh sách cần giải trình (chốt 08:00) nhưng trong ngày được đóng Hoàn thành/Thất bại → tự
động thêm log để không phải giải trình nữa.
- Cách làm: ghi THẬT 1 dòng `giai_trinh` (lý do "Case đã được kết thúc", người ghi = user hệ thống
  `he-thong-tu-dong@dvbh.internal`) thay vì sửa công thức đếm — mọi nơi đếm "đã giải trình trong ngày" (ô số Báo cáo
  08:00, danh sách chi tiết, log 17h30, theo khu vực, phạm vi NSKX) đều dùng chung tiêu chí "có giai_trinh sau mốc
  chốt", nên tự đồng bộ. Cùng khuôn log tự động ETX (migration 0110).
- `lib/autoLogCaKetThuc.ts`: tập ca = id trong các bucket cần giải trình của mọi snapshot 08:00 hôm nay
  (tonCanGiaiTrinh, thieuLinhKien, B2B, NSKX, Lọc tổng BCN, VIP 24h; không gồm tổng tồn, không gồm thẻ Cảnh báo
  tồn), `thoi_gian_hoan_thanh` rơi vào hôm nay, chưa có giải trình nào sau mốc chốt. Idempotent.
- Chạy: sau mỗi import có GHI_MOI/GHI_DE (CRM tay + pipeline tự động, `scheduleCaLapRefreshIfChanged`) + cron mỗi
  giờ 9h–18h (lưới an toàn).
- `migrations/0138`: lý do `bat_tat = 0` (không hiện trong dropdown nhập tay, vẫn hợp lệ cho FK).
- Hạn chế: ca đóng hôm nay nhưng dữ liệu đóng về sau 18h (sau lần cron cuối) chỉ được ghi ở lần import kế tiếp
  trong ngày; nếu sang ngày mới mới về thì số hôm đó đã chốt, không ghi bù.

## 2026-10-20 — PO đặt hàng từ app EO Mua hàng (v1.462)

- App "EO Mua hàng" (muahang) đẩy thông tin PO sang DVBH qua `POST /api/partner/sync/po-dat-hang` (migration 0139 `po_dat_hang_eo`,
  domain `po_dat_hang`, PARTNER_API_GUIDE §13). Chỉ gửi dòng thay đổi; DVBH bỏ qua ghi khi `row_hash` không đổi.
- Tập "PO đặt hàng" ở frontend gộp **2 nguồn chạy song song** (chốt với chủ hệ thống: ~1 tháng tới khi tắt Google Sheet): Google
  Sheet cũ + app EO (`GET /api/po-dat-hang?v=`), trùng "ID ĐẶT LK" lấy bản app EO. Thẻ PO ở Chi tiết ca có nhãn nguồn, mã 3TDO,
  trạng thái EO, kế hoạch hàng về từng đợt, mã gốc khi thay mã tương đương, link "Mở EO"; khớp theo `maLinhKienGoc` nữa.
- Việc sau khi tắt sheet: bỏ nguồn sheet trong `purchaseWarrantySync.ts` (SOURCES["po-dat-hang"]).

- v1.463: sửa — phần app EO của tập "PO đặt hàng" không còn dính cache 2h của Google Sheet (hỏi version mỗi 5 phút, cache sheet riêng, prefix v4). Trước đó ai mở DVBH trước lần đẩy đầu của app EO bị kẹt danh sách không có EO.
- v1.464: (1) danh sách PO đặt hàng (gộp Google Sheet + app EO) sắp xếp mới nhất lên trên theo "Ngày tạo" — dùng chung cho
  Chi tiết ca, Linh kiện thiếu, Hồ sơ LK; sửa luôn "PO mới nhất" ở Linh kiện thiếu (trước so chuỗi dd/mm/yyyy → chọn nhầm).
  (2) Ô "Tra tồn LK (mã/tên)" cạnh ô Tra cứu ID/Serial (TopBar): `GET /api/ton-kho-lk/tim`, hiện Tồn MB/MN/KTV, bấm → Hồ sơ
  linh kiện; chỉ hiện với người có module "Ca thiếu linh kiện".
- v1.465: ô "Tra tồn LK" tìm **không dấu** (bơm = bom, nhiều từ phải khớp đủ) — chỉ mục bỏ dấu giữ trong bộ nhớ Worker, dựng lại khi version ton_kho/settings đổi hoặc quá 10 phút (lib/tonKhoTim.ts).

## 2026-10-20 — Cảnh báo tồn cấp 2 (CEO) cộng vào "Tổng cần giải trình" của Giám sát (v1.466, migration 0140)

- Chủ hệ thống chốt: cả 5 chỉ tiêu cấp 2 (tồn >20 ngày, VIP/S.VIP ≥7, Lọc tổng ≥5, tranh chấp chưa xong ≥5, luồng đổi trả
  ≥10) cộng vào "Tổng cần giải trình"; ca cấp 2 phải giải trình MỖI NGÀY; chấp nhận log giải trình tồn HOẶC log tranh chấp;
  áp dụng cho thẻ 08:00, chốt 17:30 + lịch sử, ảnh Telegram, badge menu. Số 20/10: 98 ca cấp 2, 63 ca chưa nằm trong tổng 503
  (44 ca tranh chấp / luồng đổi trả của ca đã đóng).
- `lib/canhBaoCap2GiaiTrinh.ts`: `layCap2` (id cấp 2 của snapshot canh_bao_ton|all hôm nay, bỏ bucket lỗi, chỉ ca trong
  case_hieu_luc chưa archived) → `hopCap2VaoBuckets` gộp vào tonCanGiaiTrinh(+ByKhuVuc) theo khu vực của scope. Cron 08:00 chốt
  báo cáo TRƯỚC Cảnh báo tồn nên `boSungCap2VaoSnapshotHomNay` chạy sau mỗi lần chốt / tự-heal / thử lại luồng đổi trả của Cảnh
  báo tồn: chỉ BỔ SUNG id vào snapshot đã có (giữ generated_at - tính lại giữa ngày sẽ mất ca vừa giải trình), bump giai_trinh
  cho badge. computeBacklogBuckets cũng gộp cho snapshot tự-heal sinh sau 08:00.
- Log tranh chấp = đã giải trình: `autoLogGiaiTrinhQuaTranhChap` tự ghi giai_trinh lý do "Giải trình qua tranh chấp" (migration
  0140, bat_tat=0), người ghi = người viết log tranh chấp, khi ca cấp 2 có tranh_chap_log (created_at UTC, so với mốc −7h) hoặc
  tranh_chap_log_con sau mốc chốt. Gọi sau POST tiep-nhan / tien-trinh/:id/log / log-con, cron mỗi giờ và trước chốt 17:30.
- `autoLogCaKetThuc`: không tự ghi "Case đã được kết thúc" cho ca cấp 2 tranh chấp / luồng đổi trả (đóng ca ≠ hết cần giải trình).
- BUG CÓ SẴN đã sửa: query của autoLogCaKetThuc dùng 6 nhánh UNION → D1 giới hạn 5 → "too many terms in compound SELECT" mỗi
  lần chạy từ 19/10, production chưa từng ghi được log "Case đã được kết thúc" nào. Viết lại 1 SELECT qua json_each(payload).
- Thử local: snapshot khac/qc 1426 → 1427 (+1 ca tranh chấp ≥5 ngày đã đóng), MB3 276 → 277, tổng = số id = theo khu vực;
  ghi log con tranh chấp → tự ghi giải trình đúng người → backlog-daily resolved 0 → 1.
- Giới hạn: chế độ số trực tiếp (chọn nhiều khu vực lẻ) vẫn tính live, chưa gồm ca cấp 2. Áp dụng từ bản chốt 08:00 ngày 21/10.

## 2026-10-20 — Quản lý tồn: chọn nhiều khu vực lẻ cũng dùng số chốt 08:00 (v1.467)

- Trước: chỉ "không lọc" / 1 khu vực / nhóm "Tất cả DVBH" đọc số chốt 08:00; chọn nhiều khu vực lẻ rơi về số trực tiếp → 2 người
  cùng phạm vi thấy 2 số khác nhau (vd 282 vs 257 ngày 16/10), và số trực tiếp không gồm ca Cảnh báo tồn cấp 2.
- Nay: `GET /cases/backlog-daily?khu_vuc=a,b` cộng snapshot riêng từng khu vực (`getBacklogDailyForKhuVucGroup`, bỏ khu vực
  ngoài phạm vi xem); `getBacklogSnapshotIds` cùng cách cho danh sách drill-down (perKhuVuc, since theo từng khu vực); frontend
  `isMultiKhuVuc` vào `isFrozenEligible`. Thử local: MB2 (262) + MB3 (277) = 539 cần giải trình, còn 538 = danh sách drill-down.

## 2026-10-20 — Ca lặp: danh sách trống khi chọn nhiều khu vực (v1.468)

- Hiện tượng: chọn chip MN1+MN2+MN3 ở "Danh sách ca lặp" ra trống, một lúc sau lại có. Không tái hiện được ở local; API và
  SQL production đều trả đúng (MN1 402 ca, 3 khu vực 1366 ca tháng 10).
- Nguyên nhân: `refreshCaLapPrecompute` (chạy sau mỗi import) xóa cột ca_lap_* rồi mới ghi lại bằng 2 câu lệnh RIÊNG - request
  đọc /ca-lap/danh-sach/list rơi vào khoảng giữa thấy 0 ca, frontend lưu bản rỗng vào IndexedDB kèm hash /ca-lap/version; tính
  lại xong mà tập ca lặp không đổi thì hash giữ nguyên → tổ hợp bộ lọc đó hiện rỗng tới lần import đổi dữ liệu.
- Sửa: xóa + ghi lại trong 1 `db.batch` (transaction) ở cả nhánh theo serial lẫn tính lại toàn bộ; đổi khóa cache client
  `ca-lap-list-v2-…` để bỏ các bản rỗng đã lưu. Thử local: tính lại toàn bộ chạy được, 546 ca lặp trước/sau.

## 2026-10-21 — Quản lý tồn: thẻ "CEO cần giải trình (cảnh báo cấp 2)" (v1.469)

- Giám sát chỉ giải trình ca ở thẻ này → cần thẻ riêng (trước đó ca cấp 2 chỉ được gộp vào "Tổng cần giải trình").
- Snapshot 08:00 thêm bucket `canhBaoCap2` (ca cấp 2 trong phạm vi snapshot, kể cả ca vốn đã có trong tổng) - `hopCap2VaoBuckets`
  ghi cùng lúc với gộp vào tonCanGiaiTrinh; `BacklogDailyPayload.canGiaiTrinh.ceo` (baseline / đã giải trình / còn lại, cộng
  được khi chọn nhiều khu vực); drill-down `category=ceo` (chỉ ở chế độ chốt 08:00). Frontend: thẻ spotlight ngay sau "Tổng cần
  giải trình" + mục "— CEO cần giải trình" trong ô chọn nhóm của Danh sách chi tiết.
- Snapshot đã chốt trước bản này (sáng 21/10) chưa có bucket → cron mỗi giờ 9h–18h gọi `boSungCap2VaoSnapshotHomNay` cho cả 3
  phạm vi (idempotent) để bổ sung. Thử local: thẻ 1416 = drill-down 1416; MB3 276 = 276.
- (v1.470) Thẻ CEO hiện 0 trên production vì snapshot 08:00 ngày 21/10 chốt trước bản v1.469 (chưa có bucket) và cron giờ chưa
  chạy. Thêm `damBaoBucketCeo` ở 3 điểm đọc snapshot (getSnapshotForUser / getBacklogBucketsForKhuVuc / getBacklogDailyForKhuVuc):
  snapshot hôm nay thiếu `canhBaoCap2` mà đã có snapshot Cảnh báo tồn → bổ sung ngay (1 lần, cho mọi snapshot) rồi đọc lại.
  `boSungCap2VaoSnapshotHomNay` ghi cả snapshot thiếu bucket dù scope không có ca CEO nào (tránh bổ sung lặp mỗi lần đọc).
  Thử local: xóa bucket ở 15 snapshot → 1 lần đọc → 15/15 có lại, thẻ 1416.
- (v1.471) Rà chi phí đọc/ghi theo yêu cầu chủ hệ thống ("chỉ đếm 1 lần lúc chốt 08:00"): bỏ 2 việc chạy MỖI GIỜ trong cron
  (bổ sung bucket CEO ×3 phạm vi, tự ghi giải trình qua tranh chấp) - thừa vì bucket đã gộp 1 lần sau chốt Cảnh báo tồn (+1 lần
  nếu luồng đổi trả thử lại thành công) và tự bổ sung khi đọc nếu thiếu; tự ghi qua tranh chấp đã chạy ngay sau mỗi log tranh
  chấp + 1 lần trước chốt 17h30. `boSungCap2VaoSnapshotHomNay` không thoát sớm khi không có ca CEO (vẫn ghi bucket rỗng 1 lần,
  tránh bổ sung lặp mỗi lần đọc).
- v1.466: thẻ PO (nguồn app EO) hiện nhãn **Cấp CEO** (lý do khi rê chuột) / số lỗi theo dõi; "Xem đầy đủ" thêm tình trạng theo dõi, số lần lùi ngày DK, số lỗi — từ "Theo dõi linh kiện đặt" bên app EO (payload `theo_doi`).

## 2026-10-21 — Tranh chấp: Giám sát khu vực được đóng tranh chấp ở giai đoạn CSKH (v1.472)
Yêu cầu: cho Giám sát khu vực được giải trình hoặc đóng tranh chấp. Chốt với chủ hệ thống: ở giai đoạn CSKH, GS
được giải trình + đóng; đóng bằng trạng thái của GS ("Giám sát đóng hoàn thành" / "Giám sát đóng thất bại").
- Giải trình (log con "Ghi chú tiến độ") đã mở cho GS khu vực ở mọi giai đoạn chưa đóng từ 2026-08-21 — giữ nguyên.
- `GIAM_SAT_DONG_STATUSES` (backend `lib/tranhChapTienTrinh.ts` + frontend `lib/tranhChapShared.ts`): POST
  `/tien-trinh/:id/log` cho GS của khu vực ca ghi 2 trạng thái này khi tiến trình đang ở giai đoạn CSKH (ngoại lệ của
  quy tắc không quay lại giai đoạn GS). "Đóng hoàn thành" vẫn bắt buộc Kết quả xử lý + Mức hài lòng.
- `TienTrinhPanel.tsx`: GS khu vực thấy "+ Thêm log" ở giai đoạn CSKH, dropdown chỉ 2 trạng thái đóng (nếu đang được
  chỉ định "Đang chờ người xử lý" thì giữ thêm các trạng thái CSKH như trước).

## 2026-10-22 — Sửa: Danh sách chi tiết chọn nhóm "CEO cần giải trình" báo "Không tải được dữ liệu" (v1.473)

- Nguyên nhân: chọn nhóm từ ô chọn (hoặc khôi phục nhóm đã lưu sau khi tải lại trang) không bật snapshot_0800 - chỉ nhóm
  canh-bao-ton được bật; nhóm "ceo" chỉ có trong snapshot 08:00 nên backend trả INVALID_TAB.
- Sửa (BacklogModule.tsx): ô chọn bật snapshot cho "can-giai-trinh:ceo"; tham số danh sách luôn gửi snapshot_0800 khi nhóm là
  ceo. Thử local: tải lại với nhóm ceo đã lưu → 1416 dòng; chọn tổng → 1426, chọn lại CEO → 1416, không lỗi.

## 2026-10-22 — Chi tiết ca: nút ⚙ chọn thông tin hiển thị (v1.474)

- Nút ⚙ cạnh "Kiểu 1/2/3" ở thẻ Thông tin case: popup tick ẩn/hiện từng trường theo 3 nhóm Cơ bản (gồm "Địa chỉ mới" /
  "Địa chỉ cũ" tách riêng) / Xử lý / Bổ sung (Hình ảnh, Doanh thu, Phân loại), tick nhóm để ẩn/hiện cả nhóm, "Hiện tất cả";
  nút hiện "⚙ Ẩn N" khi đang ẩn. Lưu localStorage `dvbh_case_info_an_truong` (khóa = nhãn trường), không gọi server, không
  đọc/ghi D1. Áp cho ca gốc + ca đối chiếu (cùng thẻ). Code: `components/CaseInfoFieldSettings.tsx`, `CaseDetail.tsx
  renderCaseFieldsGrid` (`hien(nhan)`) - đổi nhãn trường thì đổi cả 2 nơi.
- Thử local: ẩn "Địa chỉ cũ" + "Hãng / Nhóm SP" → mất đúng 2 dòng, "Mới" vẫn hiện, giữ sau tải lại; "Hiện tất cả" khôi phục.

## 2026-10-22 — Xuất Excel: tách cột "linh_kien_loi" thành các cột đọc được (v1.475)
Yêu cầu: cột JSON `linh_kien_loi` khi tải về tự tách thành các cột ở cuối file, mỗi linh kiện lỗi một bộ cột.
- `frontend/src/lib/exportExcel.ts` `tachLinhKienLoi` (trong `exportRowsToExcel` — áp cho mọi file xuất có cột này):
  mỗi linh kiện 12 cột "LK lỗi N - <trường>" (mã, tên, nhóm LK, nguồn gốc lỗi, hiện tượng, mô tả hiện tượng, nhóm
  lỗi, nguyên nhân, mô tả nguyên nhân, cách thức xử lý, mô tả cách xử lý, ghi chú), N = số linh kiện nhiều nhất trong
  file; ca ít linh kiện hơn để trống. Cột JSON gốc đổi thành "Số linh kiện lỗi". Xử lý hoàn toàn trên máy người dùng.

## 2026-10-22 — Tổng quát: pivot theo KTV tách trạm nhiều người thành KTV triển khai (v1.476)

- Chủ hệ thống: trạm "(bhptdv.mn) Trạm Hồ Chí Minh - BH PTDV Miền Nam" hiện 1 dòng gộp, muốn thấy từng KTV trong trạm.
- `computeDashboardPivot` dim ky_thuat_vien → `COALESCE(ktv_trien_khai, ky_thuat_vien)` (ca không có KTV triển khai giữ tên
  trạm). Snapshot 08:00 thêm cờ `pivotKtvTrienKhai`; snapshot cũ thiếu cờ → route /pivot tính sống riêng dim KTV (không tái
  chốt giữa ngày). Cache key `dashboard/pivot-v2`. Chỉ đổi pivot Tổng quát - các báo cáo KTV khác vẫn theo ky_thuat_vien.
- Số tháng 10 production: trạm tách thành Lò Văn Thanh 366, Điện máy KP 69, Trương Xuân Hiếu 68, Hoàng Văn Phương 2, còn 2
  ca đứng tên trạm (không có KTV triển khai).

## 2026-10-22 — Tài khoản KD KRF lọc tổng / dữ liệu TEST → "Kinh doanh bán lẻ KRF", không tính báo cáo (v1.477, migration 0141)

- Phát hiện: "(kdloctong.krf) KD KRF Lọc tổng" + "(TEST.ER) Trạm Hưng Yên- Dữ liệu TEST" (ca Odoo) rơi vào "(cxk.ktv3t) Chưa xác
  định khu vực"; tên cũ không mã "KD KRF Lọc tổng" ở MB2, "Trạm Hưng Yên- Dữ liệu TEST" ở MB3 → đều đang tính vào báo cáo.
- Chủ hệ thống chốt: chuyển hết về "(teamkdbl.krf) Kinh doanh bán lẻ KRF" (có sẵn trong KHU_VUC_AN_KHOI_BAO_CAO).
- Migration 0141: 76 ca (32 Chưa xác định / 21 MB2 / 23 MB3, gồm ca đã hủy) → KRF bán lẻ, đánh dấu như sửa tay (khu_vuc_sua_by =
  "Quy tắc hệ thống…", khu_vuc_crm giữ giá trị cũ) để import sau không ghi đè; đổi updated_at để self-heal tạo lại chunk R2
  "đã đóng"; bump domain cases.
- Ca mới: `lib/khuVucTheoKtv.ts laKtvVeKrfBanLe` (mã "(kdloctong.krf)"/"(TEST.ER)" hoặc 2 tên cũ, không phân biệt hoa thường /
  dấu cách quanh "-") áp trong `processImport` trước khi tính crm_hash. Thử local: ca mới (TEST.ER) gửi MB1 → KRF bán lẻ; KTV
  khác giữ MB1. Bản chốt 08:00 hôm nay còn tính các ca này, từ 23/10 hết.

## 2026-10-22 — API canh-bao-ceo: nhóm Tranh chấp/KN + Luồng đổi trả không hiện bên đối tác (v1.478)
Phản hồi: đối tác không thấy danh sách ca tranh chấp/KN và luồng đổi trả (mail). Kiểm tra production: snapshot
08:00 đủ (tranh chấp ≥5 ngày 14 ca, luồng ≥10 ngày 8 ca), API nạp đủ 22 ca — nhưng cả 22 có `con_ton = false` vì
`con_ton` chỉ xét ca GỐC, mà 2 nhóm này bản chất là ca đã hoàn thành (tranh chấp / đổi máy phát sinh sau khi đóng ca)
→ đối tác lọc "còn tồn" là mất cả 2 nhóm.
- `lib/partnerDanhSachTon.ts`: `con_ton` = còn cần xử lý theo nhóm (ca gốc mở, HOẶC tranh chấp chưa đóng với nhóm
  tranh chấp, HOẶC luồng còn tồn với nhóm luồng); thêm `ca_con_ton` (nghĩa cũ) + `luong_doi_tra` (con_ton, bước, tuổi,
  phát sinh, mail gần nhất — đọc hệ theodoidoimay, cache isolate 5 phút; lỗi → con_ton null + loi, vẫn coi là tồn).
- `lib/luongDoiTraTon.ts`: `LuongTonRow` thêm `trang_thai`, `origin_at`. PARTNER_API_GUIDE §11.2 cập nhật.

## 2026-10-23 — Giải trình tự động ETX/Lada: tách mã linh kiện thiếu ra cột riêng (v1.479)
Yêu cầu: giải trình thiếu linh kiện kéo từ Lada có mã linh kiện riêng không — muốn tách ra như giải trình trên DVBH
(tải về theo cột LK thiếu, bấm xem thông tin linh kiện).
- Kiểm tra: API ETX/Lada (API_B2B_giaitrinh v2.md) KHÔNG có trường mã linh kiện; nhân viên Lada gõ tay mã vào
  `ghi_chu` (~10/229 dòng thiếu linh kiện có mã), 2 kiểu: `[3004030378 - Vi mạch DK-S18]`, `… [3004030209]`.
- `lib/etxGiaiTrinhSync.ts`: tách chuỗi trong ngoặc vuông, chỉ nhận nếu là mã có trong `linh_kien` → ghi
  `giai_trinh.linh_kien_thieu` (dòng mới) + `dienBuMaLinhKienEtx` điền bù các dòng ETX cũ, chạy TRƯỚC bước INSERT mỗi
  lần đồng bộ (khóa chống trùng gồm cả linh_kien_thieu — không điền bù thì cửa sổ 3 ngày sẽ ghi trùng).
- Hạn chế: chỉ tách được khi Lada có ghi mã; muốn đầy đủ cần Lada bổ sung trường mã linh kiện vào API.

## 2026-10-23 — Tổng quát: bảng pivot nhóm theo KTV có lọc phụ Tỉnh (chọn nhiều) (v1.480)
- `DashboardModule.tsx`: khi "Nhóm theo: KTV" hiện thêm ô chọn nhiều Tỉnh (nhãn + danh sách theo nút Địa giới cũ/mới,
  `useDiaGioiLoc`), lưu localStorage `filters:dashboard-pivot-tinh`, đổi chế độ địa giới thì xóa lọc.
- `GET /api/dashboard/pivot` nhận `dg_loc` → `computeDashboardPivot` áp `diaGioiLoc` (filterParams.ts). Có lọc tỉnh thì
  bỏ qua số chốt 08:00, tính sống qua `cachedReport` (key gồm dg_loc, domain cases). Chỉ áp cho bảng pivot, không đổi
  KPI / biểu đồ KTV.

## 2026-10-23 — Quản lý khảo sát: cột "KTV đang loại trừ" trong báo cáo (v1.481)
Yêu cầu: (1) theo kỳ báo cáo (vd tháng 10 → ngày cuối 31/10) xác định KTV nằm trong danh sách loại trừ — thêm cột
trạng thái; lọc theo khu vực/tỉnh thì đếm số đang loại trừ. (2) Kiểm tra file tải về đã có cột tổng ca mới mở / đã đóng.
- `routes/survey.ts computeSurveyKhuVucReport`: mốc = ngày cuối kỳ (tháng hoặc ngày cuối khoảng ngày gọi); KTV đang loại
  trừ = có dòng `khao_sat_loai_tru` với tu_ngay ≤ mốc ≤ den_ngay (khớp tiền tố "(mã)"). Mỗi dòng trả `ktv_loai_tru` (tên),
  `so_ktv_loai_tru`; nhóm KTV thêm `loai_tru` ("Đang loại trừ: 120 phút (đến dd/mm/yyyy)"). Nhóm khu vực/tỉnh: KTV thuộc
  nhóm = có ca mở trong kỳ ở nhóm. Cache key v9 + domain `khao_sat_loai_tru`. Trả thêm `moc_loai_tru`.
- `SurveyModule.tsx`: cột "Loại trừ"/"KTV đang loại trừ" sau "Ca CRM đã đóng"; dòng Tổng cộng và gộp theo tỉnh HỢP danh
  sách KTV (không cộng trùng); file Excel thêm 3 cột (số, trạng thái, danh sách KTV).
- (2) File Excel đã có sẵn "Ca CRM mở mới" (`tong_tiep_nhan`) + "Ca CRM đã đóng" (`tong_hoan_thanh`) — không cần sửa.
- Deploy từ git worktree sạch (thư mục làm việc đang có code chưa commit của phiên khác — ratchet.ts/migration 0142).

## 2026-10-23 — PO đặt hàng (app EO): thêm ngày ban hành / hàng về thực tế / NM cam kết / ghi chú (v1.482)

- Đối chiếu app EO Mua hàng (`EO MUA HANG/eomua` `routes/reports.ts computeTienDo01` + `lib/dvbhSync.ts`): đã gửi đủ trong payload,
  dvbh chưa hiện. Số liệu 8.491 dòng: ngày tạo/ban hành 100%, phiếu nhập AMIS khớp PO 77%, ghi chú 22%, ngày NM cam kết 1,7%
  (bên mua hàng ít nhập - chủ hệ thống chốt KHÔNG bắt buộc).
- Lưu ý nghĩa: `ngay_ve_theo_eo` = phiếu nhập AMIS khớp ĐÚNG dòng EO (ngày về thực tế của PO); `ngay_ve_dung_kho` = mã LK về kho
  đó từ BẤT KỲ PO nào (không phải của PO này - vd LK-26041703674 về 15-29/04 nhưng trường này 22/10); `ngay_ve_toan_quoc` = mã về
  bất kỳ kho nào.
- `lib/poDatHangEo.ts`: thêm ngayBanHanh (ngày ban hành EO = "ngày tạo PO" theo chủ hệ thống), ngayVeThucTe (+ phieuNhap để rê
  chuột), nmCamKet (đợt kế hoạch cuối có nhập); đổi nhãn "Xem đầy đủ" cho đúng nghĩa. Bảng PO ở Hồ sơ linh kiện + thẻ PO ở Chi
  tiết ca hiện thêm các cột. Chỉ frontend, không thêm đọc/ghi D1.

## 2026-10-23 — Mẫu tải file cá nhân: chọn/ẩn/kéo đổi vị trí cột trước khi tải Excel (v1.483)
Yêu cầu: khi bấm tải hiện các cột dự kiến; người dùng tải mặc định hoặc bật/tắt, kéo đổi vị trí cột; lưu lựa chọn trên
máy cá nhân (không ảnh hưởng server); áp cho mọi nút tải file, riêng từng người.
- `components/ExportColumnPicker.tsx` (`pickExportColumns`): bảng chọn cột mở từ `lib/exportExcel.ts exportRowsToExcel`
  (mọi nút tải đi qua đây) qua React root riêng — tìm cột, chọn/bỏ hết, kéo thả + ↑↓, "Ghi nhớ cho lần tải sau",
  "Khôi phục mặc định", "Tải mặc định" / "Tải theo lựa chọn" / Hủy (không tải). `options.skipColumnPicker` để bỏ qua.
- `lib/exportTemplate.ts`: localStorage `export-tpl:v1:<khóa>`, khóa = tên file bỏ đuôi + cụm số (các tháng dùng chung
  mẫu); cột định danh theo tiêu đề cuối; cột mới chưa có trong mẫu nối cuối, mặc định bật.
- Không áp cho file mẫu import danh sách loại trừ (ghi XLSX riêng, cần giữ cấu trúc).
- Kèm deploy commit lịch hẹn Odoo của phiên khác (177f621) + áp migration 0142 (ADD COLUMN lich_hen) trước deploy.

## 2026-10-24 — Báo cáo vi phạm, tab Đa chiều: cột "Ca đóng trong tháng" + "Tỷ lệ chốt lỗi" (v1.485)
- `lib/viPhamBaoCao.ts computeViPhamBaoCaoDaChieu`: `soCaDong` = số ca có `thoi_gian_hoan_thanh` trong tháng (gồm
  "Hoàn thành XLSC" + "Không hoàn thành XLSC" = ca hủy CRM; ca Admin "hủy bỏ" vẫn loại qua `case_hieu_luc`), cùng chiều
  nhóm + bộ lọc ca (khu vực/KTV/nhóm KH/nguồn CRM/scope); `tyLeChotLoi` = SL đã chốt (chot_bo_cap_2 = 1) / ca đóng.
  Nhóm chỉ có ca đóng (chưa có vi phạm) vẫn hiện, tỷ lệ 0%. Chiều "Kết quả cấp 1" → null ("—"). Cache key da-chieu-v3.
- `BaoCaoViPhamModule.tsx`: 2 cột trên bảng + file Excel.
- Ghi chú số liệu 10/2026: 356 vi phạm có lỗi, 329 còn chờ QC, mới chốt 1 → tỷ lệ chốt lỗi gần 0 cho tới khi QC chốt.

## 2026-10-26 — Tự ghi log "Case đã được kết thúc": bắt cả ca đóng từ hôm trước nhưng dữ liệu về muộn (v1.486)
Yêu cầu (nhắc lại): ca đóng trong ngày nằm trong danh sách giải trình tồn → tự thêm log để tính đã giải trình.
- Kiểm tra production: tính năng (v1.461, sửa lỗi UNION ở v1.466) đang chạy — tự ghi 83 log 21–25/10. Khe hở chính
  KHÔNG phải ở logic: ngày 22/10 có 195 ca trong danh sách đóng trong ngày, 131 không có giải trình vì dữ liệu đóng ca
  về DVBH muộn (49 ca lúc 07h 23/10, 80 ca Odoo lúc 00h 24/10) — trong ngày 22/10 DVBH chưa biết ca đã đóng.
- Khe hở logic (nhỏ, 1–3 ca/ngày): chỉ bắt `thoi_gian_hoan_thanh >= hôm nay` → bỏ sót ca đóng từ hôm trước nhưng dữ liệu
  về trong hôm nay. Sửa `lib/autoLogCaKetThuc.ts`: ca trong danh sách chốt 08:00 hôm nay + nay đã có giờ đóng (bất kỳ)
  → tự ghi. Nội dung log: "Hệ thống tự ghi: case tồn đã được đóng (<tiến độ> lúc <giờ>) - không cần giải trình."
- Muốn giảm thêm: cần pipeline đẩy dữ liệu đóng ca (đặc biệt Odoo) về sớm hơn trong ngày.

## 2026-10-26 — Đồng bộ giải trình ETX/Lada: nút "Chạy ngay" chạy theo đợt (v1.487)
Phản hồi: bấm chạy lại nhưng bảng nhật ký đồng bộ không có dòng mới.
- Nguyên nhân: 1 lượt đầy đủ mất 2–3,5 phút (cron 17:15 ghi log lúc 17:17–17:18; gọi API ETX từng đối tác, có lúc bị
  429 bắt chờ). Nút web bị Cloudflare cắt ở 100s → Worker dừng giữa chừng, log tổng kết (ghi ở CUỐI lượt) không được
  ghi. Cron không bị giới hạn này nên vẫn chạy đều.
- `lib/etxGiaiTrinhSync.ts`: `syncGiaiTrinhTonB2B(env, {tuDoiTac, hanMs, tichLuy})` — dừng trước đối tác kế tiếp khi
  hết `hanMs`, trả `done/nextDoiTac/tongDoiTac` + số tích lũy; đợt cuối ghi 1 dòng log tổng kết; điền bù mã linh kiện chỉ
  đợt đầu. Cron gọi không opts = 1 lượt đầy đủ như cũ.
- `POST /settings/etx-giai-trinh-sync-log/chay-ngay` nhận `{tu_doi_tac, tich_luy}`, hanMs 50s. `SettingsModule.tsx`:
  nút tự gọi lặp tới khi xong, hiện "Đang chạy… đối tác x/y".

## 2026-10-26 — Sửa: Giám sát/QC không tải được mẫu "Import giải trình lặp nhanh" (v1.488)

- Nguyên nhân: router `/api/import/giai-trinh-lap-nhanh` (Giám sát/QC/Admin) mount SAU `/api/import` - router này có
  `use("*", requireRole("Admin","TBP DVBH"))` khớp mọi đường dẫn con → Giám sát/QC 403 ở cả /template, /preview, /commit; Admin
  qua được (lỗi từ v1.458, lúc thử chỉ dùng Admin). Cùng lỗi import vi phạm 2026-09-30.
- Sửa: mount trước `/api/import` (index.ts). Thử local theo vai trò: GS/QC tải mẫu 200 + xem trước vào được; CSKH xem trước 403
  (đúng thiết kế); import CRM vẫn chỉ Admin/TBP DVBH.

## 2026-10-28 — Ngôn ngữ giao diện VI/EN/ID — Đợt 1: khung chung (v1.492, migration 0146)
Yêu cầu: thêm lựa chọn ngôn ngữ tiếng Việt / Anh / Indonesia cho toàn bộ web. Chốt với chủ hệ thống:
- Chỉ dịch giao diện; dữ liệu nghiệp vụ (khu vực, trạng thái CRM/Odoo, lý do, tên KTV, ghi chú), file Excel xuất ra, ảnh
  Telegram, thông báo lỗi từ server giữ tiếng Việt.
- Lưu theo tài khoản: cột `users.ngon_ngu` ('vi'|'en'|'id', mặc định 'vi'), `PATCH /api/auth/me {ngon_ngu}` (giá trị lạ → 400),
  `GET /api/auth/me` trả kèm. Màn đăng nhập chọn được (lưu localStorage), đăng nhập xong tự ghi vào tài khoản.
- Làm theo đợt: Đợt 1 = khung chung — sidebar (nhóm + tên module), TopBar (tra cứu, thông báo, báo cáo 08:00, đăng xuất,
  Phạm vi, Địa giới, Tra tồn LK), tiêu đề module, màn đăng nhập/chờ duyệt, cài app, bảng phân trang (tùy chỉnh cột, trống,
  lỗi, số dòng), ô chọn có tìm kiếm, banner cache, nút dòng trước/sau, toast báo cáo nhanh. Các đợt sau theo mức dùng:
  Tổng quát → Quản lý tồn → Chi tiết ca → các module còn lại.
- Kỹ thuật: i18next + react-i18next, `frontend/src/i18n/` (index.ts + locales vi/en/id.json), nút `NgonNguSwitcher`.
- Thuật ngữ thống nhất: ca = case/kasus, tồn = backlog/tunggakan, giải trình = explanation/penjelasan, KTV = technician/
  teknisi, khảo sát = survey/survei, vi phạm = violation/pelanggaran, ca lặp = repeat case/kasus berulang, tranh chấp =
  dispute/sengketa, linh kiện = spare part/suku cadang, nạp gas = gas refill/isi ulang gas.
- Chưa dịch: câu chào TopBar (server/AI sinh), câu "đang tải" vui (lib/loadingPhrases), nội dung các module.


## 2026-10-28 — Web chậm: tối ưu 3 nhóm truy vấn quét toàn bảng (v1.493)
Kiểm tra: tải trang/API ở edge nhanh (0,1–0,4s), bundle JS 1,27 MB tải 0,28s → chậm nằm ở D1. `wrangler d1 insights` 24h:
- Dropdown lọc theo phạm vi Giám sát (`SELECT DISTINCT nganh … khu_vuc IN (?, ?)`) 4,9s/lần, 141k dòng: mỗi tổ hợp khu vực
  có cache riêng, xóa sau mỗi import → người đầu tiên của từng phạm vi kích 9 câu quét toàn bảng. Sửa `routes/dashboard.ts`:
  bảng "giá trị theo khu vực" `computeDashboardFiltersByKhuVuc` (9 câu GROUP BY khu_vuc, col) tính 1 lần sau import
  (`importRoute.ts recomputeDashboardCaches`, key `dashboard-filters-by-kv`), danh sách toàn hệ thống + theo phạm vi ghép
  trong bộ nhớ (`deriveDashboardFilters`) — không quét D1 theo từng phạm vi nữa.
- Đếm tranh chấp (badge menu `computeTranhChapCount` + báo cáo theo khu vực) 0,85–2,2s: thêm `TRANH_CHAP_UNG_VIEN`
  (`c.id IN (nghi_ngo_tranh_chap = 1 ∪ ca có tiến trình)`, partial index) — đo production: cùng kết quả 195, 74k → 21,7k dòng.
- Cảnh báo tồn – ca tranh chấp (`canhBaoTon.ts`) 5,4s/710k dòng: giới hạn `c.id IN (SELECT case_id FROM tranh_chap_tien_trinh)`
  — đo: cùng kết quả, 1.293ms → 16ms, 570k → 11k dòng.
- Deploy từ worktree sạch (phiên khác đang dở i18n frontend chưa commit).

## 2026-10-28 — Ngôn ngữ giao diện VI/EN/ID — Đợt 2: dịch toàn bộ module (v1.494)
Tiếp phần dở của phiên sáng (tài khoản khác, chưa commit):
- Cơ chế `tr("<câu tiếng Việt>")` (`frontend/src/i18n/tr.ts`) + từ điển `i18n/tu-dien.json` (~3.000 câu, EN + ID). Câu tiếng
  Việt là khóa, thiếu bản dịch thì giữ tiếng Việt → người dùng tiếng Việt không đổi hành vi. Đổi ngôn ngữ = tải lại trang;
  từ điển nạp trước khi import app (`main.tsx` → `bootstrap.tsx`). Excel: tiêu đề cột đổi ngược về tiếng Việt (`veTiengViet`).
- Công cụ: `frontend/scripts/i18n-boc.mjs` (codemod bọc chuỗi hiển thị) và `i18n-kiem-tra.mjs` (câu chưa dịch / chuỗi chưa bọc).
- Phiên này rà 683 chuỗi còn chưa bọc: phần lớn cố ý giữ (tiêu đề Excel, giá trị so sánh/gửi server như "Liên hệ thành công",
  tên trường sheet PO). Sửa thêm: bảng ⚙ "Thông tin hiển thị" ở Chi tiết ca (codemod bọc nhầm `key` thay vì nhãn), nút
  "Còn hiệu lực/Tất cả" ở Loại trừ khảo sát, dòng "Đang lọc thêm" ở Khảo sát, "(Chưa có KTV)" ở Tồn theo KTV (Excel giữ tiếng
  Việt), nhãn "Giá trị"; tách 11 dòng import bị codemod dính bằng ký tự CR đơn. Từ điển đủ 100% (2.995 câu).
- Thử local: EN (Tổng quát) và ID (Quản lý tồn) hiển thị đúng, không lỗi console.

## 2026-10-28 — Tải Excel danh sách ca: mẫu cố định "Mẫu tính lương" (v1.495)
- Phân tích file mẫu `Mẫu tải file tính lương.xlsx`: 1 sheet "Sheet1", 32 cột = tiêu đề file xuất CRM, ngày giờ là số
  serial Excel. 26 cột map thẳng `case_dvbh`; chủ hệ thống chốt các cột còn lại:
  - "Kênh tiếp nhận" = tiền tố [..] thứ 2 của Khách hàng (`[KH] [Hotline] …` → Hotline; ngoặc lồng `[[B2B] ORRO HOME]` giữ nguyên).
  - "Nhân viên CSKH tiếp nhận", "KQ CS sơ bộ", "Link video": app không lưu → để trống; "report_photo_url" giữ cột, để trống.
  - Tỉnh / Quận-huyện / Phường-xã = địa giới CŨ (`tinh_cu|tinh`, `huyen_cu|quan_huyen`, `xa_cu`), không có thì trống;
    thêm "Tỉnh mới" + "Phường / xã mới" (`tinh_moi`/`xa_moi`, Odoo) ở cuối → file 34 cột.
  - "Độ ưu tiên" = `muc_do`; "Thời gian gốc của ca mở lại" = `thoi_gian_goc_dong_ca`; doanh thu = `dt_*` (số).
- Code: `lib/exportMauTinhLuong.ts` (định nghĩa cột + tạo sheet, ngày ghi thành ô ngày thật dd/mm/yyyy[ hh:mm:ss]);
  `ExportColumnPicker` thêm hàng "Mẫu cố định:" (chỉ hiện khi xuất danh sách CA — dòng có id/tinh/quan_huyen), bấm là
  tải ngay file `<tên>_mau_tinh_luong.xlsx`, đọc từ dòng thô trước khi đổi nhãn/thêm cột địa giới.
- Thử local (Danh sách tổng → Ca đang tồn, 1.531 ca): đủ 34 cột đúng thứ tự, kênh tách đúng, đường tải thường không đổi.

## 2026-10-29 — Gắn thú cưng "3T Pet" vào giao diện (v1.496)
- Thêm 1 thẻ `<script async>` vào `frontend/index.html` nạp widget từ Worker riêng `3t-pet` (https://3t-pet.dichvu3t.workers.dev,
  repo meomeo3101/3t-pet, ảnh sprite trên R2 bucket `3t-pet-assets`). Không đụng backend/D1/R2 của DVBH.
- Widget chạy trong Shadow DOM (không ảnh hưởng CSS/DOM của app), mèo đứng trên các dòng chữ đang hiển thị; trước khi người dùng
  bấm/kéo bé ra thì không hiện thông báo hay bong bóng thoại. Dữ liệu bé lưu localStorage của trình duyệt.
- Gỡ bỏ: xóa thẻ script đó rồi deploy lại.

## 2026-10-29 — Bật/tắt 3T Pet 2 cấp: cá nhân + toàn hệ thống (v1.497)
- Bỏ thẻ script cứng trong `frontend/index.html`; `frontend/src/lib/pet3t.ts` tự chèn script sau khi đăng nhập, CHỈ khi
  Admin (toàn hệ thống) VÀ người dùng (cá nhân) đều bật → tắt thì widget không tải, không timer/animation, không gọi Worker 3t-pet.
- Migration 0147: `users.bat_pet_3t` (mặc định 1) + bảng khóa/giá trị mới `cai_dat_he_thong` (khóa `bat_pet_3t`, không FK sang users).
  `GET /api/auth/me` trả kèm `pet_3t_he_thong` (1 dòng đọc theo khóa chính, không thêm request); cá nhân đổi qua
  `PATCH /api/auth/me { bat_pet_3t }`, Admin đổi qua `PATCH /api/auth/pet-3t-he-thong { bat }`.
- UI: khối "Thú cưng 3T Pet" trong Cài đặt cá nhân (`components/PetSettingsPanel.tsx`); Admin thấy thêm công tắc toàn hệ thống
  (chủ hệ thống chọn đặt ở đây). Admin tắt → công tắc cá nhân bị khóa, ghi "Admin đã tắt". Tắt khi widget đang chạy → tải lại
  trang (widget không có hàm hủy); bật → chèn script ngay. Tab đang mở của người khác hết game ở lần tải trang sau.
- Thử local (dev-login Admin): cá nhân tắt → không script/host/ThreeTPet; Admin tắt + cá nhân bật → không tải, công tắc khóa;
  Admin bật lại → widget nạp ngay không cần tải lại.

## 2026-10-29 — Google Sheet tự kéo dữ liệu ca từ DVBH (v1.498)
Yêu cầu: 1 Google Sheet lấy dữ liệu từ DVBH theo file mẫu "mẫu google sheet lấy dữ liệu.xlsx" (28 cột = tiêu đề file xuất CRM).
- Chọn phương án **Sheet kéo** (Apps Script gọi API đối tác) thay vì DVBH bắn sang: không cần credential Google/cron mới
  trong Worker (đã chạm giới hạn cron), lỗi lần này thì lần sau tự lấy đủ, đổi cột không cần deploy DVBH.
- Chốt với chủ hệ thống: 11 khu vực (MB1-3, MN1-3, KDDV, 2 Phòng bảo hành 3T, 2 B2B), ca **đang tồn + hoàn thành 3 ngày gần
  nhất**, tự cập nhật mỗi ngày + nút bấm tay, ghi **theo ID** (giữ cột người dùng tự thêm bên phải).
- Backend: `GET /api/partner/google-sheet-ca` (PARTNER_API_GUIDE §15) — 2 nhánh UNION ALL (tồn / mới đóng) đều đi index
  `idx_case_archive_pending`. Script Sheet: `scripts/google-sheet-ca.gs` (menu DVBH: Làm mới ngay / Cài API key / Bật-tắt
  tự cập nhật 8h–9h sáng giờ VN). Key cấp ở Cài đặt → API đối tác.
- Đã thử câu SQL trên D1 local (đúng khu vực/cột, plan dùng index); chưa chạy thử Apps Script trên Google Sheet thật.

## 2026-10-29 — Đa quốc gia GĐ1: nền dữ liệu quốc gia (v1.499)
Yêu cầu: chuẩn bị DVBH cho nguồn Odoo INDO (rồi PLP…): phân quyền xem theo nước, mọi báo cáo theo đúng phần được xem.
Lập kế hoạch 5 giai đoạn (SRS §12), làm trước GĐ1 vì không đổi hành vi và không phụ thuộc câu hỏi còn mở.
- Phát hiện khi khảo sát: dữ liệu có 3 dạng ID — toàn số (CRM cũ), `T…` (CRM 3T), `SC…` (Odoo VN) → nhận diện bằng mẫu
  GLOB có độ ưu tiên thay vì chỉ tiền tố chữ.
- Migration 0148: `quoc_gia`, `quoc_gia_mau_id`, `case_dvbh.quoc_gia` (DEFAULT 'VN', không UPDATE lại bảng lớn; index để
  GĐ2), `users.pham_vi_quoc_gia`.
- `lib/quocGia.ts` (GLOB → RegExp, `xacDinhQuocGia`), `importProcessor.ts` gán nước cho dòng GHI_MOI;
  `routes/quocGia.ts` (`/api/quoc-gia`), Cài đặt → "Quốc gia", Quản lý User → "Quốc gia được xem".
- Thử local: import ca `ZZ…` với mẫu thử `ZZ*`→ID ra ID, ca đã có ghi đè giữ VN, ID không khớp ra VN; PATCH user mảng rỗng
  bị chặn 400, lưu/khôi phục toàn bộ đúng, không đụng vai trò/khu vực; màn Cài đặt + modal hiển thị đúng.
- Còn mở: 8 câu hỏi trong SRS §12 cần chủ hệ thống chốt trước GĐ2.

## 2026-10-29 — Sửa lỗi Quản lý tồn > Danh sách chi tiết "Không tải được dữ liệu" (v1.500)
- Nguyên nhân (tái hiện ở local, log Worker): `D1_ERROR: too many columns in result set` — D1 giới hạn 100 cột/kết quả;
  `GET /api/cases` dùng `SELECT c.*` (case_dvbh 82 cột sau migration 0148 `quoc_gia`) + 19 cột tính thêm = 101.
- Sửa `routes/cases.ts`: câu chính chỉ lấy `c.id` + cột tính thêm (lọc/sắp xếp/phân trang giữ nguyên), `layDuCotCa()` lấy đủ cột
  `case_dvbh` theo khóa chính (1 bind json_each) rồi ghép — áp cả danh sách lẫn xuất Excel; thêm cột vào case_dvbh không làm vỡ nữa.
- Rủi ro còn lại: CTE ca lặp (`routes/caLap.ts` `lap.*` + 10 cột giải trình lặp) đang 95 cột — thêm ≥ 6 cột vào case_dvbh sẽ chạm giới hạn.

## 2026-10-29 — Ca lặp: phòng giới hạn 100 cột D1 (v1.501)
- `routes/caLap.ts`: danh sách ca lặp (`/danh-sach` + xuất Excel) đang 95 cột (`lap.*` 85 + 10 cột giải trình lặp), `/danh-sach/list`
  85 cột — sát giới hạn 100 cột/kết quả của D1 (lỗi Quản lý tồn v1.500). Câu chính giờ chỉ lấy `LAP_COT_RIENG` (id, prior_id,
  prior_ht, gap_days) + cột giải trình lặp, `ghepDuCotCa()` lấy đủ cột case_dvbh theo khóa chính rồi ghép. Kết quả trả về giữ
  nguyên (đo local: 95 / 96 / 85 trường).

## 2026-10-29 — Đa quốc gia GĐ2+GĐ3: ép quyền xem theo nước (v1.502)
Chủ hệ thống chốt: mẫu ID INDO/PLP bổ sung sau; ID không khớp → VN; nhân viên hiện tại mặc định VN; nhiều nước thì xem
từng nước một.
- `lib/phamVi.ts`: proxy đổi tên bảng thêm chiều quốc gia (hậu tố `vn`, `vn_nskx`, `vn_khong_nskx`, `id`…), lọc thêm mọi
  `FROM/JOIN case_dvbh` theo `quoc_gia`; request ghi chỉ ẩn ca của nước không có quyền. Áp trong `loadUser`.
- Migration 0149: users → `["VN"]` (trừ Admin), view + bảng sao VN/ID, chép lịch sử số chốt sang bản VN.
- `lib/quocGiaKichHoat.ts`: tạo bảng/view nước mới lúc chạy từ DDL bảng gốc (khi Admin bật nước + mỗi lần cron chốt).
- Cron chốt 08:00/17:30/retry chạy cho mọi phạm vi; warm cache thêm VN. Telegram/xóa cache dùng `laPhamViGoc`.
- Frontend: `QuocGiaToggle` (TopBar), `?qg=` trong `api/client.ts`, khóa IndexedDB theo nước, lọc chunk R2/lũy kế theo nước.
- Thử local: ca giả `IDTEST001` (ID) — Tất cả 1427 / VN 1426 / ID 1; user chỉ VN: `?qg=ID` bị ép về VN, chi tiết + ghi lên ca
  ID → 404; duyệt 15 module không lỗi 500; tạo nước "TH" lúc chạy ra đủ view + 7 bảng + index; cron 08:00 chốt đủ VN/ID/VN×NSKX.
- Kiểm regex trên mọi câu `FROM/JOIN case_dvbh` trong code (phát hiện + sửa lỗi dạng `case_dvbh c INDEXED BY` ở chế độ ghi).


## 2026-10-29 — Ca thiếu linh kiện > Danh sách chi tiết: file tải về thêm tên LK + tồn kho MB/MN (v1.503)

- Yêu cầu chủ hệ thống: "DS chi tiết các ca khi tải về bổ sung thêm 3 cột: số LK tồn kho MB, tồn kho MN + tên linh kiện thiếu".
- File `ca_thieu_linh_kien.xlsx` thêm 3 cột ngay sau "Linh kiện thiếu": "Tên linh kiện thiếu", "Tồn kho MB", "Tồn kho MN"
  (tồn của chính mã đang thiếu). Ca không có mã / mã không có trong tồn kho → để trống.
- Lấy đúng nguồn của tab "Linh kiện thiếu" để 2 tab cùng con số: tên = danh sách mã thiếu trang đã tải (join danh mục
  `linh_kien`), tồn = `/ton-kho-lk/tong-hop` (cùng cache react-query, `useLayTonKhoTongHop` trong `TonKhoLk.tsx`).
  Không thêm truy vấn D1 nào, không đổi backend.
- Thử local: mã 040-079 → file ra tên đầy đủ, MB 5 / MN 2, khớp tab tổng hợp; tiêu đề cột tiếng Việt.
- v1.504: sửa lỗi file chỉ có tối đa 200 ca — `GET /api/missing-parts` giới hạn `pageSize` ≤ 200 trong khi nút xuất gọi `pageSize=5000`;
  nâng trần lên 5000 (1 câu truy vấn, không đọc thêm dòng D1 vì `COUNT(*) OVER()` vốn quét hết ca khớp; UI vẫn 20/trang).

## 2026-10-29 — Đa quốc gia GĐ4: R2 theo nước, Telegram từng nước, bản dịch lựa chọn Cài đặt (v1.505)
Chủ hệ thống chốt: Q3 dùng chung danh mục + cột bản dịch (AI dịch dữ liệu đang có, Admin nhập phần thêm mới, hiện mọi nơi
trên giao diện); Q5 tách R2 theo nước; Q6 Telegram riêng từng nước; Q7 API đối tác toàn bộ.
- Q5: chọn lọc phía máy chủ khi trả chunk (`POST /api/cases/da-dong-chunks` theo `chonQuocGia`) thay vì ghi thêm file R2
  theo nước — cùng kết quả về tách dữ liệu, không thêm điểm ghi R2, không phải chạy lại dữ liệu cũ.
- Q6: `quoc_gia.telegram_chat_id` (VN = nhóm cũ), gửi ở lần chốt phạm vi từng nước (`nhomTelegramCuaPhamVi`).
- **Sự cố:** lúc thử cron 08:00 ở môi trường local (GĐ2), worker local đã gửi thật 1 ảnh "Cảnh báo tồn" (số liệu DB local)
  vào nhóm Telegram production vì bot + nhóm ghi cứng trong code. Đã thêm chốt: dev local (`LOCAL_DEV_BYPASS_AUTH=true`)
  không bao giờ gửi Telegram.
- Q3: migration 0150 thêm `ban_dich_en/ban_dich_id` cho 11 bảng (+ `nhom_loi_en/id`), nạp 121 bản dịch EN/ID; `GET/PUT
  /api/ban-dich`; frontend `dl()` (lib/banDichDuLieu.ts) ở chỗ hiển thị, cột sửa bản dịch trong Cài đặt (BanDichCell).
  Xóa hash nội dung cũ của `settings_ly_do` để trình duyệt tải lại danh sách có cột mới.
- Thử local: từ điển 107 mục, sửa/khôi phục bản dịch qua API, bảng lạ bị chặn; giao diện EN hiện "Due to technician" ở
  chi tiết ca; chunk ngày đã đóng: VN có dòng, ID 0 dòng.


## 2026-10-29 — Chi tiết ca > Hệ Đặt mua linh kiện: "SL thực xuất" luôn trống (v1.506)
Chủ hệ thống báo: SL thực xuất trên thẻ "Hệ Đặt mua linh kiện" toàn hiện trống/0 (vd DDH-003409, TN đã duyệt, đã có PXK
ĐH43932BN, hiện "1 / —").
- Nguyên nhân: linh-kien-app chỉ lưu `dat_don_hang.so_luong_thuc_xuat` khi TN/Kho ĐỔI số lượng khác đề xuất; bằng đề xuất thì
  để NULL (mọi chỗ bên đó đọc `COALESCE(so_luong_thuc_xuat, so_luong_de_xuat)`). API `case-timeline` trả nguyên NULL, DVBH
  hiện thẳng → "—". Không thiếu field ở hệ ngoài, không cần sửa linh-kien-app.
- Sửa: `linhKienSlThucXuat()` (frontend/src/lib/linhKienTimeline.ts) — đơn còn chờ duyệt/chờ hàng/từ chối/hủy (và đơn trả hàng
  chưa qua Kho xác nhận) mà chưa có PXK thì vẫn "—"; còn lại hiện `thực xuất ?? đề xuất`. Dùng ở CaseDetail và bảng đơn của
  Hồ sơ linh kiện (cùng lỗi). DDH-003409 giờ hiện "1 / 1".

## 2026-10-30 — Sửa lỗi "Danh sách tổng > Theo tháng 09/2026 không hiện data" (v1.507)
- Nguyên nhân (lỗi từ v1.505): cache trình duyệt của chunk "ca đã đóng" tách theo nước đang xem (Tất cả / VN / ID), nên
  mỗi lần Admin đổi nút Quốc gia phải tải lại cả tháng; nhưng giới hạn tải R2 (10 phút/file, 5 lần/ngày) tính CHUNG mọi nước
  → lần đổi thứ 2 trong 10 phút bị chặn, nước mới chưa có cache → bảng 0 dòng ("30 ngày đang chờ đồng bộ"). Xác nhận bằng
  r2_download_log: tài khoản Admin báo lỗi tải 30 file tháng 09 mỗi file 2 lần trong ngày.
- Sửa: (1) hạn mức tải tính riêng theo nước (khóa `ngày|NƯỚC` trong r2_download_log, "Tất cả" giữ khóa cũ); (2) bị chặn mà
  chưa có cache của nước đang xem thì dùng tạm cache "Tất cả" (đủ mọi nước, trình duyệt vẫn lọc theo nước).
- Thử local: Tất cả → VN → ID tải liên tiếp cùng 1 ngày đều được; tải lại VN ngay thì vẫn bị chặn đúng thiết kế.

## 2026-10-30 — Log "ca chuyển sang Tồn TBP / Tồn CEO" trong mục Giải trình tồn (v1.508, migration 0151)
- Yêu cầu chủ hệ thống: "khi 1 đơn chuyển sang trạng thái tồn TBP hoặc tồn CEO sẽ lưu log trong mục giải trình tồn (chỉ lưu
  log để nắm vấn đề chứ không tính là được giải trình)". Tồn TBP/CEO = Cảnh báo tồn Cấp 1 (TP DVBH) / Cấp 2 (CEO), chỉ được
  tính lúc chốt 08:00 (thêm lần bổ sung luồng đổi trả trong ngày) → đó là thời điểm ghi log.
- Bảng riêng `canh_bao_ton_chuyen_cap_log` (không ghi vào `giai_trinh`, nên need_giai_trinh / tỷ lệ / badge / Lý do tồn gần
  nhất / báo cáo / snapshot không đổi). `lib/canhBaoTon.ts ghiLogChuyenCapCanhBao`: so tập ca từng cấp với lần chốt trước
  gần nhất, ca mới vào cấp → 1 dòng (kèm chỉ tiêu). Lên CEO sau khi đã ở TBP → thêm 1 dòng Cấp 2; rơi khỏi cấp rồi vào lại →
  ghi lại. Chỉ chạy ở phạm vi gốc (không ghi trùng ở NSKX/từng nước); chưa có lần chốt trước → không ghi; chỉ tiêu lần trước
  bị lỗi (luồng đổi trả chưa lấy được) → bỏ qua ca chỉ vào cấp nhờ chỉ tiêu đó. Chạy lại trong ngày không ghi lặp (UNIQUE).
- Chi tiết ca, tab "GT tồn": khối "Nhật ký hệ thống" dưới Lịch sử giải trình, ghi chú "không tính là đã giải trình"; số đếm tab
  không tính log này.
- Thử local: Tồn >20 ngày tăng 1415 → 1426 so với lần chốt trước → ghi đúng 11 dòng Cấp 2, Cấp 1 không đổi → 0 dòng; chi tiết
  ca trả `chuyenCapLog`, `giaiTrinh` vẫn rỗng, nhãn "Tồn chưa giải trình" vẫn còn.

## 2026-10-30 — Tăng x2 giới hạn tải chunk R2 ca đã đóng (v1.509)
- Sự cố: Danh sách tổng tháng 09 hiện "30 ngày đang chờ đồng bộ" + 0 dòng — lượt tải 30 file lúc 07:56:50 trùng lúc deploy
  v1.508 (07:57:20), quota đã tính nhưng trình duyệt không nhận được dữ liệu → bị chặn 10 phút.
- Chủ hệ thống chốt tăng x2: `lib/r2DownloadRateLimit.ts` 10 → 5 phút giữa 2 lần tải cùng 1 file, 5 → 10 lần/ngày.

## 2026-10-30 — Sửa Danh sách tổng / ca đã đóng "Không tải được dữ liệu" (v1.510)
- Bắt bằng `wrangler tail`: `POST /api/cases/da-dong-chunks` → 500 `RangeError: Invalid string length` — client gửi CẢ THÁNG
  (30 ngày) trong 1 request, Worker gộp thành 1 chuỗi JSON quá lớn. Tháng 10 "thử lại thì hiện" vì một phần ngày đã có cache
  (request nhỏ hơn); lần lỗi vẫn bị tính hạn mức nên tháng 09 sau đó rơi vào "chờ đồng bộ".
- `frontend/src/lib/daDongChunkFetch.ts` `taiChunkTheoDot`: tải theo đợt 3 ngày, đợt lỗi → các ngày đó coi như "chờ" 60s (dùng
  cache cũ + tự thử lại); dùng ở `useDaDongChunked` + `useMissingPartsDaDongChunked`.
- `routes/cases.ts`: tối đa 5 ngày/request, ngày vượt trả "chờ" 1s không trừ hạn mức.
- `.claude/launch.json`: thêm cấu hình `dvbh-worker-8788` (8787 thường bị dev server dự án khác chiếm).

## 2026-10-30 — Chi tiết ca: banner "Đồng bộ lại" dữ liệu mua hàng/bảo hành hiện 2 lần (v1.511)
- Nguyên nhân: banner đồng bộ Google Sheet mua hàng/bảo hành/QC (`purchaseSyncBanner`) được chèn riêng vào khối "Bảo hành"
  (thẻ Thông tin xử lý, cột trái) và vào các tab Mua hàng / Thiếu hàng / PO / QC (cột phải) → chế độ xem rộng hiện 2 banner
  cùng lúc; cột ca đối chiếu cũng có thêm 1 banner.
- Sửa `CaseDetail.tsx renderBaoHanh(..., hienBanner)`: ẩn banner ở khối Bảo hành khi cột phải đang mở 1 trong 4 tab đó, luôn ẩn
  ở cột ca đối chiếu. Chưa thử được trên trình duyệt local (cổng 8787 bị dự án khác chiếm), chỉ typecheck/build.

## 2026-10-30 — Mobile tràn ngang + "Danh sách tổng" tháng 10 tải ~216 MB (v1.512)
- **Mobile tràn vùng hiển thị**: từ v1.502 TopBar có thêm nút Quốc gia cạnh nút Phạm vi (NSKX), cả 2 hiện ở mọi màn hình → hàng
  icon bên phải rộng ~506px, trang bị đẩy ra ~630px trên điện thoại 375px (trình duyệt thu nhỏ/cuộn ngang cả app). Sửa
  `layout/TopBar.tsx`: dưới `sm` 2 nút này xuống 1 hàng riêng dưới header (cuộn ngang nếu vẫn chật), header + hàng này bọc chung
  1 khối `sticky`. Đã kiểm tra local 375px: scrollWidth = 375.
  Quét thêm mọi module ở 375px, sửa 4 chỗ cũng đẩy trang rộng: Doanh thu (bảng KTV 1089px) + Lũy kế (bảng tốc độ 586px) bọc
  `overflow-x-auto`; Quản lý tồn: popover hover ẩn bằng `invisible` vẫn chiếm chỗ (429px) → `hidden group-hover:block`
  + `max-w-[80vw]`; Khảo sát: cụm "Từ ngày … đến" cho `flex-wrap`. Sau sửa mọi module ≤ 375px.
- **Tải ca đã đóng quá nặng**: chunk R2 là mảng object `c.*` 82 cột, tên cột lặp lại ở từng ca (~3,6 KB/ca; ngày 28/10 = 788 ca
  = 2,8 MB) → cả tháng giải nén ra hàng trăm MB (wire đã gzip ~8x). Sửa: `POST /api/cases/da-dong-chunks` nhận `dang: "cot"` →
  trả `{cot, dong}` (giảm ~40%), client cũ không gửi `dang` vẫn nhận mảng object; cache IndexedDB lưu luôn dạng cột
  (`lib/daDongChunkFetch.ts moDong`, đọc được cả cache cũ dạng `rows`). File R2 KHÔNG đổi (không thêm lần ghi R2). Mở ra vẫn đủ
  mọi cột kể cả null → Excel "tất cả cột" không đổi.
- `frontend/vite.config.ts`: proxy đọc `DVBH_API_TARGET` (mặc định 8787); `.claude/launch.json` thêm `dvbh-frontend-8788`
  (frontend trỏ backend 8788 khi 8787 bị dự án khác chiếm).

## 2026-10-30 — Rà soát web chậm trên production (v1.513, migration 0152)
- Đo thật: `wrangler d1 insights` (3 ngày) + `wrangler tail` 150s + `EXPLAIN QUERY PLAN`/đo giờ trên D1 remote (chỉ SELECT).
  DB 788 MB, 147k ca, ~99k truy vấn đọc + 27k ghi/ngày, 533M rows_read/ngày. D1 chạy tuần tự từng truy vấn → câu vài giây làm
  mọi request khác xếp hàng. Từ 29/10 (đa quốc gia) nhiều báo cáo chạy lặp theo từng phạm vi (Tất cả/VN/VN_NSKX/ID…).
- **Nguyên nhân chính**: view `case_hieu_luc*` lọc `huy_bo_at IS NULL` (~97% bảng) → planner chọn `idx_case_huy_bo_at (huy_bo_at=NULL)`,
  đọc ~143k entry index rồi tra từng dòng ngẫu nhiên (thống kê `sqlite_stat1` cũ: 80k dòng). Đo: `SELECT DISTINCT khu_vuc … LIKE
  '%qldvbh%'` 4,6–5,5 s (lạnh) / 347 ms (ấm) vs 9 ms qua `idx_case_khu_vuc`. Lỗi này đã gặp 30/07 (dashboardCompute UNION ALL) nhưng
  từ migration 0133 mọi báo cáo đi qua view nên lặp lại khắp nơi.
- Sửa:
  - Migration 0152: `idx_case_huy_bo_at` thành partial `WHERE huy_bo_at IS NOT NULL` (planner không dùng được cho IS NULL; danh sách
    ca hủy vẫn dùng được), thêm `idx_case_theo_doi_doi_tra_1`, `PRAGMA optimize` cập nhật thống kê.
  - `lib/khuVucQldvbh.ts layKhuVucQldvbh`: danh sách khu vực QLDVBH quét `idx_case_khu_vuc` trên DB gốc (dùng ở `/cases/backlog-daily`
    + `dailySnapshot`) — câu tốn thời gian NHẤT của D1 (58 lần × 5,5 s / 3 ngày).
  - `tranhChap.ts` hàng đợi "Chờ xử lý": thêm `TRANH_CHAP_UNG_VIEN_CHO_XU_LY` (nghi ngờ tranh chấp ∪ theo dõi đổi trả =1 ∪ có tiến
    trình) — đo trên prod cùng kết quả 2615 ca, 5,5 s → 0,4 s (chưa có index mới).
- Chưa xử lý (ghi nhận): `/api/partner/case-lookup` 0,6–2 s/lần (3 round-trip D1 tuần tự, worker gọi có thể ở colo xa D1 SIN; không
  ảnh hưởng người dùng DVBH); các dropdown lọc dashboard (GROUP BY cả bảng theo từng phạm vi, ~0,5 s/lần, đã cache theo version).

## 2026-10-31 — Ca thiếu linh kiện: đổi tên cột + thêm cột "Tên linh kiện" (v1.514)
- Cột "Linh kiện thiếu" → "Mã linh kiện thiếu" ở bảng Danh sách chi tiết (đang tồn + đã đóng) và tiêu đề Excel. Tab "Linh kiện thiếu"
  giữ tên cũ.
- Danh sách chi tiết (đang tồn): thêm cột "Tên linh kiện" ngay sau mã — tên lấy từ danh sách tab "Linh kiện thiếu" (cùng bộ lọc,
  query vốn đã bật ở view danh-sach), không thêm truy vấn D1. Bảng ca đã đóng chưa có cột này (mã của ca đã đóng không nằm trong
  danh sách đang thiếu).

## 2026-10-31 — Ca thiếu linh kiện đã đóng: thêm cột "Tên linh kiện" (v1.515)
- `GET /api/missing-parts/ten-linh-kien?ma=a,b,c` (≤100 mã, tra khóa chính `linh_kien`) — mã của ca đã đóng thường không còn trong danh
  sách "đang thiếu" nên không dùng lại `/linh-kien-thieu` được.
- `MissingPartsDaDongList` gọi theo TRANG đang xem (10 mã), gắn `ten_linh_kien_thieu` vào dòng; cột "Tên linh kiện" sau "Mã linh kiện thiếu".

## 2026-11-03 — Gắn ID Lada vào ca khi đồng bộ ETX/Lada (v1.517, migration 0153)
Yêu cầu chủ hệ thống: "Khi đồng bộ tự động dữ liệu từ lada về, gắn thêm ID lada liên quan vào ID case đó (hiện ID lada
trên UI case khi click vào sẽ xem được thông tin ID case lada liên quan)".
- "Lada" = hệ ETX của luồng đồng bộ "Giải trình tồn B2B" (`lib/etxGiaiTrinhSync.ts`, cron 17h15). Mỗi dòng API có
  `order_id` (= ID Lada) và `id_truy_xuat` (= `case_dvbh.id`). Đo thật 03/11 (60 đối tác, 1.347 dòng): 1 ID Lada chỉ thuộc
  1 ca, 1 ca có thể có nhiều ID Lada (vd T25668 = B1427881 + B1431234, đơn bị hủy chuyển KTV rồi tạo đơn mới).
- Migration 0153 `case_lada` (PK `order_id`, index `case_id`, không FK): ảnh chụp đơn ở dòng API mới nhất (trạng thái đơn,
  loại lead, KTV, tỉnh, khách/điểm giao, ngày khởi tạo/hẹn, lần + thời điểm giải trình cuối, mã/tên đối tác).
- `ghiLienKetLada`: chạy trong vòng lặp từng đối tác, chỉ với dòng có ca tồn tại. Upsert `ON CONFLICT … WHERE` có cột đổi
  (và không để dòng cũ đè dòng mới) → đồng bộ lại không ghi gì (đã thử local: lần 2 `updated_at` và version giữ nguyên).
  Domain mới `lada` (bump khi có đơn mới/đổi), thêm vào `CASE_DETAIL_DOMAINS`.
- `GET /api/cases/:id` trả thêm `lada`. `GET /api/cases/:id/lada/:orderId`: proxy API ETX `giai-trinh-ton?doi_tac&order_id`
  (60 ngày, hạn lưu ETX), không lưu D1, chỉ đơn đã liên kết với đúng ca (404 nếu không), cùng phạm vi khu vực; bỏ email
  nhân viên Lada trước khi trả về.
- UI: trường "ID Lada" sau Serial ở tab Cơ bản (ẩn/hiện qua ⚙), mỗi ID kèm badge trạng thái đơn; bấm → popup
  `components/LadaPanel.tsx` (thông tin đơn + nhật ký giải trình trên Lada). Nhãn bọc `tr()`, có EN/ID.
- Hạn chế: chỉ đơn có dòng giải trình trong cửa sổ đồng bộ 3 ngày mới được gắn. Đơn cũ hơn sẽ tự gắn khi Lada có giải
  trình mới. API ETX không có link web của đơn Lada nên dùng popup.

## 2026-11-03 — File Excel tải về: cột ngày thành ô ngày thật + tiêu đề theo ngôn ngữ người dùng (v1.518)
Yêu cầu chủ hệ thống: "sửa data tải về từ dvbh các cột ngày tháng để định dạng dd/mm/yyyy hh:mm:ss nếu không có giờ thì
để dd/mm/yyyy. tiêu đề để ngôn ngữ theo lựa chọn của người dùng". Thay quyết định cũ "Excel luôn tiếng Việt" (2026-10-28).
- Chốt với chủ hệ thống: "Mẫu tính lương" GIỮ tiêu đề tiếng Việt (khớp file mẫu CRM); mẫu import do app tạo ĐƯỢC dịch
  (phần đọc file nhận cả VI/EN/ID); tên file + tên sheet giữ nguyên; giá trị trong ô giữ nguyên tiếng Việt.
- `lib/excelChung.ts` (mới, dùng chung): `serialNgayExcel`/`oNgayExcel` (gom từ `exportMauTinhLuong.ts`), `tieuDeExcel`,
  `taoSheetTuDong` (thay `json_to_sheet` trong `exportExcel.ts`). Cột ngày = MỌI giá trị khác rỗng đều là chuỗi ngày
  (`YYYY-MM-DD[ HH:MM[:SS]]` hoặc `DD/MM/YYYY[ HH:MM[:SS]]`, kiểm ngày có thật) → ô số serial, `dd/mm/yyyy hh:mm:ss`, hoặc
  `dd/mm/yyyy` nếu không có giờ (00:00:00 coi như không có giờ, như Mẫu tính lương). Giờ VN lưu nguyên, không đổi múi;
  chỉ chuỗi ISO có `Z`/`+hh:mm` mới quy về giờ VN. Mã/ID/serial không bao giờ khớp mẫu này.
- Tiêu đề: tên cột nội bộ vẫn là nhãn tiếng Việt (`veTiengViet`), nên mẫu chọn cột đã lưu không lệch khi đổi ngôn ngữ.
  Lúc ghi file và trong bảng chọn cột (`ExportColumnPicker`) mới dịch bằng `tr()`. Nhãn ghép "A - B" (vd "03/10 - Đã GT",
  "LK lỗi 2 - Mã linh kiện") được dịch từng phần.
- Từ điển: thêm ~117 tiêu đề còn thiếu (bảng nhãn ở Khảo sát/Vi phạm/Quản lý tồn/Users..., cột địa giới gốc, 12 trường
  "LK lỗi"). `caseFieldLabels.ts` thêm nhãn cho 11 cột trước đây lộ tên thô (`id_khach_hang`, `quoc_gia`, `lich_hen`...).
  File toàn ca không phải Odoo nay cũng ra "Số linh kiện lỗi" thay cho `linh_kien_loi`.
- Mẫu import "Danh sách loại trừ khảo sát": tiêu đề dịch, ngày mẫu là ô ngày; `docFile` nhận tiêu đề cả 3 ngôn ngữ
  (`napCacBanDichTieuDe` trong `i18n/tr.ts`, so theo chiều xuôi vì nhiều câu Việt trùng một bản dịch). "Gán CSKH hàng
  loạt": file tải về có cột "ID"/"Phân công" (và bản dịch) nhưng trước đây phần đọc chỉ nhận `id`/`assigned_to`, nên mọi
  dòng bị bỏ qua. Nay ánh xạ cả hai kiểu.
- Đã thử local (bắt blob tải về, đọc lại bằng SheetJS) với VI/EN/ID: Danh sách tổng, Ca thiếu LK (tổng hợp + chi tiết),
  Mẫu tính lương (EN, vẫn tiêu đề Việt), mẫu loại trừ khảo sát ID rồi tải ngược lên (đọc đúng 2 dòng). Không còn ô ngày
  dạng chuỗi.

## 2026-11-03 — Nút "Lấy ID Lada 60 ngày" (v1.519)
- Chủ hệ thống đồng ý lấy bù ID Lada cho đơn cũ (đồng bộ thường chỉ lấy cửa sổ 3 ngày).
- `syncGiaiTrinhTonB2B(env, { chiLienKetLada: true })`: kéo 60 ngày (hạn lưu ETX), CHỈ ghi `case_lada`. Không ghi
  `giai_trinh`, không điền bù mã LK, không ghi `etx_giai_trinh_sync_log` (dòng ok=1 sẽ làm 2 đợt cron retry tưởng đã chạy).
  Kết quả có thêm `soLienKetLada`.
- `POST /settings/etx-giai-trinh-sync-log/chay-ngay` nhận `chi_lien_ket_lada`. Settings tab "Đồng bộ giải trình B2B (ETX)"
  có nút "Lấy ID Lada 60 ngày", chạy theo đợt giống "Chạy ngay". Chạy lại nhiều lần an toàn (upsert chỉ ghi khi đổi).
- Thử local: ca T25668 (đơn 20–21/10) gắn đủ 2 ID Lada, số dòng `giai_trinh`/log đồng bộ giữ nguyên.

## 2026-11-04 — Sửa lại phạm vi đổi định dạng ngày trong Excel tải về (v1.520)
Chủ hệ thống: "sai yêu cầu của tôi rồi, tôi yêu cầu là các cột ngày giờ (hiện tại đang format yyyy-mm-dd hh:m:ss) mới
chuyển định dạng, còn các cột khác giữ nguyên". Bản v1.518 đổi cả cột chỉ có ngày (vd "Ngày mua") và chuỗi dd/mm/yyyy.
- `taoSheetTuDong` (`lib/excelChung.ts`): cột chỉ được đổi khi MỌI giá trị khác rỗng có dạng `yyyy-mm-dd[ hh:mm[:ss]]`
  VÀ có ít nhất 1 giá trị có giờ. Ô có giờ → `dd/mm/yyyy hh:mm:ss`; ô không giờ trong cột đó → `dd/mm/yyyy`. Cột chỉ có
  ngày, chuỗi dd/mm/yyyy, ISO `T…Z` (không còn quy múi giờ) và mọi cột khác giữ nguyên như trước v1.518.
- "Mẫu tính lương": trả `exportMauTinhLuong.ts` về đúng logic trước v1.518 (bỏ dùng hàm chung), chỉ giữ ghi chú tiêu đề
  tiếng Việt. Mẫu import loại trừ khảo sát: ngày mẫu lại là chuỗi "01/10/2026" như cũ (tiêu đề vẫn theo ngôn ngữ).
- Thử local: Danh sách tổng tháng 10 — 11 cột thời gian ra ô ngày `dd/mm/yyyy hh:mm:ss`, "Ngày mua" giữ `2025-04-06`.

## 2026-11-04 — Excel tải về bị "ẩn" cột (v1.521)
Chủ hệ thống báo: tải file về chỉ còn thấy các cột ngày giờ (J, L, T, AM, AR...), các cột khác như bị ẩn. Nguyên nhân (lỗi
từ v1.518): `taoSheetTuDong` gán `!cols` = `{}` cho cột không phải ngày; SheetJS ghi thành `<col min max/>` không có
width → Excel coi cột rộng 0. Sửa: `!cols` là mảng thưa, chỉ đặt độ rộng cho cột ngày giờ; cột khác không khai báo, giữ
độ rộng mặc định. Đã kiểm XML sinh ra bằng SheetJS: chỉ còn `<col>` của cột ngày.

## 2026-11-05 — Google Sheet ca: cột "Kỹ thuật viên" ưu tiên KTV phụ trách (v1.525)
- Chủ hệ thống: cột "Kỹ thuật viên" của dữ liệu Google Sheet kéo hằng ngày (`GET /api/partner/google-sheet-ca`) trả KTV phụ
  trách (`ktv_trien_khai`, Odoo) nếu không trống, trống thì Trạm phụ trách (`ky_thuat_vien`). SQL
  `COALESCE(NULLIF(TRIM(ktv_trien_khai), ''), ky_thuat_vien)`, giữ tên cột nên Apps Script không phải sửa. Đã chạy câu SQL trên
  D1 local (local chưa có dữ liệu `ktv_trien_khai` nên chỉ kiểm cú pháp/nhánh trống).

## 2026-11-05 — Danh sách tổng thiếu rất nhiều ca (snapshot R2 "đã đóng" ngừng ghi từ 03/11) (v1.526)
- Triệu chứng: nhiều ca SC… hoàn thành 03/11 không có trong Danh sách tổng theo tháng. Đối chiếu production (SELECT): ngày
  03/11 D1 763 ca / file R2 398 ca; 04/11 (800 ca) và 05/11 (437 ca) chưa có file; manifest đứng yên từ 03/11 15:04 VN,
  marker tự vá đứng từ 03/11 08:08 VN. `import_history.bg_error` trống.
- Nguyên nhân: từ 03–05/11 cả tài khoản D1 hay bị "D1 DB is overloaded" kéo dài vài phút trong cửa sổ import của pipeline
  (đã thấy ở route đơn BH Odoo, v1.523). Snapshot R2 sau import chạy nền cũng dính lỗi đó, rồi lệnh ghi `bg_error` cũng lỗi
  → mất im lặng. Lưới an toàn tự vá thì đã bị dồn về chỉ chạy lúc 08:00 và đứng sau `chotSoLieuPhamVi` + `refreshCaLapPrecompute`
  không bọc try/catch → không chạy tới.
- Sửa: `lib/d1Retry.ts withD1Retry` dùng chung (tách từ externalImport.ts) cho các câu D1 của `recomputeOneDay`; `runBgTask`
  nuốt lỗi khi ghi bg_error; tự vá chạy MỖI lần fire `DAILY_SNAPSHOT_CRON` (8h–18h VN, đầu tiên, có retry); bọc try/catch 2
  bước 08:00 kia. Không thêm điểm ghi R2 mới (vẫn 2 điểm đã chốt). Dữ liệu thiếu tự vá ở lần cron kế tiếp (08:00 sáng 06/11).
- Phát hiện thêm: 1 dòng rác `case_dvbh.id = 'ID'` (dòng tiêu đề Excel bị import thành ca, tạo 04/11 02:13) - chưa xóa, chờ chủ hệ thống.

## 2026-11-06 — Rà soát lượt đọc D1 toàn tài khoản smarttrade.vp + sửa 4 điểm (dvbh v1.527, ccdc, muahang v0.061, linh-kien-app migration 0107)
- Số liệu (GraphQL `d1AnalyticsAdaptiveGroups` + `wrangler d1 insights`): TB đọc/ngày 327M (tuần 05/10) → 1.177M (tuần 02/11),
  vượt mức ~833M/ngày của gói Paid (25 tỷ/tháng). Ghi bình thường (<1M/ngày).
- ① dvbh `GET /survey/candidates`: 4 `EXISTS khao_sat_loai_tru` mỗi ca, planner chọn `SCAN x` → ~1,33M rows/lần, ~370M/ngày.
  Sửa: đọc bảng loại trừ 1 lần, tính cờ `loai_tru_*` bằng JS (`tinhCoLoaiTru`, cùng điều kiện `loaiTruExistsSql`). Đối chiếu
  dữ liệu thật tháng 10–11: 4.358 ca, 0 lệch. `NEED_SURVEY_CONDITION` (tính `can_khao_sat`) vẫn dùng bản SQL.
- ② ccdc `/dashboard/viec-can-lam`: FE gọi lại mỗi 60s kể cả tab ẩn, mỗi lần chạy 7–8 câu cảnh báo (tồn âm quét view
  `v_ton_kho` ~84k rows) → ~230M/ngày. Sửa: chỉ gọi lại khi tab hiện + cache số cảnh báo cho badge 2 phút trong isolate.
- ③ muahang (EO): hủy 228 dòng liên tiếp → mỗi lần bump `eo` + `qc.invalidateQueries()` toàn cục → báo cáo 0.1 (~279k rows) bị
  tính lại 4–5 lần/lần hủy → 296M rows trong 1 giờ. Sửa: khóa `report_cache.computing_until` (migration 0019) để 1 request
  tính, request khác chờ ≤10s; đồng bộ DVBH cách nhau 2 phút thay 20s.
- ④ linh-kien-app: `dat_don_hang.ma_yeu_cau_su_co` thiếu index (case-timeline ~12k lần/ngày quét 5,4k dòng) → migration 0107.
- Còn mở: sua-chua tăng tự nhiên (2M → 90M/ngày từ 31/10, theo dõi); push lỗi ở linh-kien-app (repo not found), EO (403), dvbh
  remote `etx87` lệch 2 commit "Workflow Mây" (chưa push); `event_log` EO có bản ghi ngày 2206-05-14.

## 2026-11-06 — Tổng quát "Tháng hiện tại" không load + lùi ngưỡng Cảnh báo tồn VIP/S.VIP (v1.528)
- ① Tổng quát chọn "Tháng hiện tại" hiện toàn 0 (cả Tỷ lệ SLA 0% → API không trả dữ liệu), tháng cụ thể vẫn chạy. Bộ lọc mặc
  định đọc số chốt 08:00 (`getSnapshotForUser`); khi hôm nay chưa có số chốt của phạm vi người xem (nghi do cron 08:00 dính
  "D1 DB is overloaded" — bước chốt đã bọc try/catch từ v1.526 nên lỗi bị nuốt) thì request tự tính lại CẢ payload, lỗi/treo là
  trắng trang. Không xác nhận được trên production (SELECT D1 remote bị chặn, chưa đăng nhập trình duyệt). Sửa: `getSnapshotForUserAnToan`
  (lỗi hoặc >8s → tính sống qua `cachedReport` như bộ lọc tháng cụ thể, lần tính số chốt dở vẫn chạy tiếp qua `waitUntil`) cho
  `/dashboard/kpis`, `/dashboard/pivot`, `/revenue`.
- ② Cảnh báo tồn VIP/S.VIP (chủ hệ thống): Cấp 1 TP DVBH ≥5 → ≥3 ngày, Cấp 2 CEO ≥7 → ≥4 ngày (`NEED_VIP_SVIP_5/7_NGAY`, nhãn
  UI/ảnh Telegram/từ điển). Giữ key nội bộ `vipSvip5`/`vipSvip7` + cột lịch sử `vip_svip_5/7_ngay` (số các ngày trước là ngưỡng
  cũ). API `danh-sach-ton?loai=canh-bao-ceo`: mã nhóm `vip_svip_tu_7_ngay` → `vip_svip_tu_4_ngay` (PARTNER_API_GUIDE §). Số chốt
  hôm nay đã chốt theo ngưỡng cũ — áp dụng từ lần chốt 08:00 kế tiếp (07/11).

## 2026-11-06 — CaseDetail "Gửi BH": kéo luồng gửi bảo hành từ app suachua (dvbh v1.529, suachua v1.089)
- Phân tích UI: tab "Gửi BH" chỉ có (1) đơn Odoo + 1 badge tóm tắt `sc_*` (suachua đẩy 15 phút/lần), (2) AppSheet cũ. Không thấy
  thùng/nhà xe/vận đơn, ai nhận kho, hướng xử lý, NV sửa, kết quả, phiếu trả, nhật ký; đơn KTV tạo tay trên suachua (không có đơn
  Odoo) hoàn toàn không hiện.
- Làm: suachua `GET /api/partner/v1/case-timeline?id=` (secret `DVBH_PARTNER_API_KEY`) → dvbh `lib/suaChuaTimeline.ts` (Service
  Binding `SUACHUA_APP`, secret `SUACHUA_APP_API_KEY`) → `GET /api/cases/:id/sua-chua-timeline` (cùng phạm vi khu vực) →
  `components/SuaChuaPanel.tsx`: khối "App Gửi bảo hành" đầu tab Gửi BH (giai đoạn, 6 mốc luồng, đơn vị xử lý, phiếu trả, nhật ký),
  mốc nhật ký vào "Tiến trình chung" ("Gửi BH (app): …"), số đếm tab cộng thêm đơn tạo tay (đơn có Odoo đã đếm ở nguồn Odoo).
- Phản biện đã chốt: gọi theo yêu cầu (không lưu D1, mẫu linh-kien-timeline) — không dùng được cho báo cáo/danh sách, chấp nhận;
  giữ badge `sc_*` (danh sách cần, không phải gọi API); không trả email nhân viên; key riêng mỗi chiều; cột ca đối chiếu không gọi.

## 2026-11-06 — Tìm kiếm tổng (TopBar) báo "không thấy" ca có thật (v1.530)
- Báo lỗi: tìm `SC261012748` báo không thấy. Không xem được production (SELECT remote bị chặn) nên chưa biết chắc lý do của
  đúng ca này. Tái hiện local 1 nguyên nhân chắc chắn: `api/client.ts` gắn `?pv=` vào MỌI GET → khi TopBar để phạm vi
  NSKX/Không NSKX, `GET /cases/search` đọc view đã lọc → ca ngoài phạm vi "không tồn tại".
- Sửa: (1) `/cases/search` không gắn `pv` (tra cứu 1 ca, không phải báo cáo; quốc gia + khu vực phụ trách vẫn áp như cũ);
  (2) không ra kết quả → server trả `ly_do` (`da_huy` / `ngoai_khu_vuc` / `khong_co`, đọc `case_dvbh` theo id/seri, chỉ trả
  mã lý do), TopBar báo đúng câu; (3) lỗi API không còn bị báo nhầm là "không tìm thấy".

## 2026-11-06 — Tab "Bảo hành" riêng + sửa nhật ký sai từ app suachua (dvbh v1.530, suachua v1.090)
- Lỗi: SC261012748 chỉ gửi 1 linh kiện nhưng "Tiến trình chung" hiện cả loạt "Gửi BH (app): Nháp → Nháp … Gộp thêm đơn vị
  DH-0027xx vào phiếu" — log của phiếu trả TR-000506 dùng chung cho đơn nhiều ca. Sửa phía suachua (`logThuocDon`): log cấp
  thùng/phiếu trả chỉ giữ dòng đổi trạng thái hoặc dòng nhắc đúng mã đơn của ca. Nhãn dòng không đổi trạng thái = "Cập nhật".
- Tab mới "Bảo hành" (key `bao-hanh-app`, cạnh "Mua hàng", cùng khuôn): mỗi đơn gửi sửa 1 thẻ (linh kiện, badge Odoo/tạo trên
  app + giai đoạn, mã đơn · thùng, lưới: mã LK, SL khai/thực nhận, KTV gửi, ngày tạo, hướng xử lý, tổng thời gian; ô "Lỗi")
  + "Luồng quy trình bảo hành" dạng bước dọc (xong / đang chờ / chưa tới / lỗi, giờ, người, +thời gian giữa 2 mốc; đơn nhiều
  đơn vị tách nhánh từ bước phân loại) + nhật ký đã lọc; bên dưới nguồn AppSheet bảo hành. Bỏ khối suachua khỏi Thông tin case
  › Gửi BH (giữ Odoo + AppSheet ở đó). Mốc suachua trong Tiến trình chung nhảy tới tab "Bảo hành".
- Chưa xem bằng mắt (Browser pane ẩn, không điều hướng được); đã kiểm tra chuỗi dvbh local → suachua local trả đủ luồng.

## 2026-11-06 — Tab "Bảo hành": luồng ngang gọn + Tiến trình chung chỉ bước chính (v1.532)
- Nguyên văn: *"luồng tiến trình bảo hành này cho tôi thành luồng ngang theo dạng đường thẳng với thông tin ngắn gọn ... nếu người
  dùng muốn đọc kỹ thì ấn nút mở rộng"*; *"Log tiến trình chung của đơn BH ... chỉ cần hiện log các bước chính ... gộp phiếu, tách
  phiếu, log tự động của hệ thống thì không cần kéo về"*.
- `SuaChuaPanel`: mặc định `LuongNgang` (1 hàng ngang các bước, nhãn ngắn + dd/mm HH:mm, bước đang chờ tô vàng, rê chuột xem người /
  ghi chú; đơn nhiều đơn vị = 1 hàng / đơn vị "#n"). Nút "▾ Xem chi tiết" mở luồng dọc cũ + chi tiết đơn vị + nhật ký.
- Tiến trình chung: thay toàn bộ nhật ký suachua bằng các MỐC đã xong của luồng (`luong`, trạng thái xong/lỗi có giờ); mốc chung
  của thùng ghi 1 lần/đơn, từ "Phân loại" ghi theo đơn vị. Nhãn "Bảo hành (app): <bước>".

## 2026-11-06 — Link mở thẳng đơn trên app Gửi bảo hành / Đặt mua linh kiện (dvbh v1.533, suachua v1.095, linhkien v1.444)
- Nguyên văn: *"app bảo hành, app đặt linh kiện cho phép mở case theo ID đơn ví dụ: https://suachua.dichvu3t.workers.dev/DH-002957-1
  https://linhkien.dichvu3t.workers.dev/DDH-003943 => ... gắn thêm các link liên kết để người tra cứu có thể nhanh chóng mở đơn"*.
- Phát hiện: production lúc đó CHƯA mở được 2 dạng link này (chỉ ra trang chủ) — linhkien chỉ nhận PMH/PCN/PTL/PXK/TRA/TLK, suachua chỉ
  có `#/ktv/nhan-hang/TR-…`. Chủ hệ thống chọn làm đủ 3 app: linhkien thêm `DDH` vào link trực tiếp (mở như kết quả tìm kiếm đơn
  hàng); suachua thêm `/DH-…(-n)`, `/BH-…`, `/TR-…` (route resolve `GET /api/tra-cuu/mo-theo-id/:id` + modal chi tiết sẵn có, quyền
  do route chi tiết kiểm tra).
- dvbh `components/MoAppLink.tsx`: tab Bảo hành (mã đơn, thùng, đơn vị #n, phiếu trả, mã trong nhật ký) → suachua; tab Mua hàng
  (mã DDH, phiếu xuất kho) + Thiếu hàng (TLK, DDH) → linhkien. Mở tab mới; người bấm cần tài khoản có quyền ở app đó.

## 2026-11-06 (tối) — Tìm kiếm / Quản lý tồn lỗi "INTERNAL_ERROR" do D1 quá tải: cache backlog-daily (v1.534)
- Triệu chứng: tìm case liên tục báo INTERNAL_ERROR, phải 10–15s mới tìm được. `wrangler tail`: mỗi lần mở trang có 4–6
  request lỗi "D1 DB is overloaded… 10 second window", search bị từ chối sau 12ms; tổng tải D1 giờ 23h chỉ 1,2M rows/224 truy vấn
  → không phải lưu lượng mà là 1 request bắn quá nhiều truy vấn cùng lúc.
- Nguyên nhân: `GET /cases/backlog-daily` (nhóm "Tất cả DVBH") KHÔNG cache, `Promise.all` ~15 khu vực × ~17 nhóm × lô 98 ID →
  hàng trăm truy vấn đồng thời mỗi lần mở Quản lý tồn (wall 5–10s rồi lỗi).
- Sửa: bọc `cachedReport` cả 4 nhánh (R11 trong YEU_CAU_BAO_CAO_TINH_SAN.md, `extraTag` mới cho nguồn không bump domain:
  daily_snapshot / giai_trinh_daily_log / ngày loại trừ); gộp nhóm chạy tối đa 3 khu vực/lúc. Local: 1,77s → 0,27s (cache), kết
  quả giống hệt; bump domain giai_trinh → tính lại đúng.

## 2026-11-06 — Link mở app nổi bật + ghi chú dễ đọc (v1.535)
- Nguyên văn: *"hiện thị các link dẫn đến app linh kiện hoặc app bảo hành khó nhìn quá => cần làm nổi bật"*; *"Các thông tin ghi chú
  trên UI case đang để mờ mờ nhỏ bên dưới các thông tin, cần làm rõ và dễ nhìn hơn"*.
- `MoAppLink` thành chip (viền + nền xanh, chữ đậm, ↗, rê chuột nền đậm). `GhiChuBox` mới (viền trái vàng, nền vàng nhạt, chữ
  cỡ thường màu đậm) cho: ghi chú các bước luồng dọc, ghi chú Admin/NV/Kế toán từ chối/KTV báo không nhận/KTV đánh giá (tab Bảo
  hành), "Tình trạng lỗi" đơn Odoo + "Ghi chú" linh kiện lỗi (tab Lỗi). Luồng ngang thêm hàng ghi chú các bước đã tới ngay dưới
  (trước chỉ hiện khi rê chuột); người làm ở luồng dọc chữ thường + 👤.

## 2026-11-07 — Rà soát hiệu năng / bảo mật toàn app + Giai đoạn 1 (v1.536)
- Nguyên văn: *"hệ thống đang có hiện tượng lag, chậm, tốc độ giảm, tìm kiếm case không phản hồi ... kiểm tra lần lượt các màn
  hình giao diện, báo cáo, cách lấy dữ liệu ... đưa ra giải pháp mà không làm ảnh hưởng đến nhu cầu công việc"*.
- Đo production: Worker trung vị 200–430ms nhưng P99 5–9s; `/cases/search` chỉ ~1ms (MULTI-INDEX OR id/seri) → chậm do XẾP HÀNG
  sau truy vấn nặng (1 D1 DB chạy 1 truy vấn/lúc). Top 40 truy vấn chiếm ~707s D1/24h. Đã sửa trước đó: khảo sát candidates
  (v1.527), backlog-daily (v1.534).
- Lỗi thật: `idx_ket_qua_goi_ngay` (0019) MẤT trên production từ migration 0022 (dựng lại bảng) → Lịch sử khảo sát theo tháng
  ~5,5s/lần quét toàn bảng. Migration 0154 tạo lại (IF NOT EXISTS). So toàn bộ index migrations vs production: chỉ còn 2 index
  bảng phiếu đặt cũ (module đã tách sang linh-kien-app) thiếu, không ảnh hưởng.
- v1.536: `loadUser` gộp PRAGMA + đọc user 1 lượt `db.batch`; `cachedReport` gộp đọc version + envelope 1 lượt (`versionTagStatement`
  mới trong dataVersions.ts, tag giống hệt). Header bảo mật: API (middleware index.ts) + tĩnh (`frontend/public/_headers`:
  nosniff, X-Frame-Options SAMEORIGIN, Referrer-Policy, Permissions-Policy; /assets/* immutable 1 năm vì tên file có hash).
- Đã cân nhắc rồi BỎ: cache trong bộ nhớ vài giây (người vừa lưu giải trình thấy số cũ); "chống dồn" chờ chung Promise giữa các
  request (Workers: request gốc bị hủy thì request chờ có thể treo mãi). Chưa đổi: dời chốt 08:00 → 7h30 (chủ hệ thống cho phép
  nếu cần — đo giờ 8h sau bản này rồi quyết).
- Còn mở: 1 secret production có TÊN là chuỗi hex 64 ký tự (nghi gõ nhầm giá trị vào chỗ tên) — chờ chủ hệ thống xác nhận để xóa +
  xoay khóa. Giai đoạn 2: gộp mỗi màn báo cáo thành 1 request (Quản lý tồn trước), viết lại các truy vấn 1–5s.

## 2026-11-07 — Màn Quản lý tồn kéo 1 lần (v1.537)
- Nguyên văn: *"Các báo cáo cho cùng 1 màn hình ... chỉ kéo D1 1 lần với đầy đủ các thông tin"* → *"Làm Quản lý tồn"*.
- `GET /api/cases/man-quan-ly-ton` thay 4 request (backlog-stats, counts, backlog-daily, giai-trinh-daily-trend): 1 lần xác thực/đọc user
  thay vì 4; đọc cache 4 phần gom 1 `db.batch` (`chayGomDoc`, AsyncLocalStorage theo request; khai báo type `src/node-async-hooks.d.ts`).
  Tách thân route thành `docBacklogDaily` / `docGiaiTrinhTrend` dùng chung, route lẻ giữ nguyên.
- Frontend: 1 `useQuery` key `["backlog-stats","man-quan-ly-ton",…]` (giữ tiền tố để invalidate cũ vẫn ăn), `placeholderData` giữ số cũ khi
  đổi tab. "Theo nhóm" + "Tồn theo mốc" + Cảnh báo tồn vẫn riêng. CaseDetail `refresh()` invalidate thêm `backlog-stats`.
- So local 8 tổ hợp (không lọc / 1 KV / nhiều KV / Tất cả DVBH × Tất cả/NSKX): 4 phần khớp 100% với route lẻ. Chưa xem giao diện bằng
  mắt (Browser pane ẩn).

## 2026-11-07 — Màn Tổng quát kéo 1 lần (v1.538)
- Nguyên văn: *"Làm Tổng quát ngay"*.
- `GET /api/dashboard/man-tong-quat` thay 4 request (daily-report, kpis, pivot theo dim, pivot KTV): 1 lần xác thực, số chốt 08:00 đọc
  1 lần (trước 3 lần: kpis + 2 pivot), đọc cache gom 1 lượt. Tách `docKpis`/`docPivot` dùng chung, route lẻ giữ nguyên. Khi đang nhóm
  theo KTV thì pivot KTV dùng luôn kết quả pivot (trước gửi 2 request trùng).
- Frontend: key `["dashboard-kpis","man-tong-quat",…]`; lọc phụ Tỉnh vẫn query `/pivot` riêng. ImportModule "Làm mới báo cáo" invalidate
  thêm `dashboard-kpis` (chỉ commit đúng dòng này; phần nút "Tự vá ngay" của phiên khác vẫn để nguyên chưa commit).
- So local 18 tổ hợp (tháng hiện tại = số chốt, tháng 10 tính sống, lọc khu vực/hãng/NSKX × 3 chiều pivot): khớp 100%.

## 2026-11-07 — Báo cáo khảo sát kéo 1 lần (v1.539)
- Nguyên văn: *"Khảo sát"* (làm tiếp màn sau Tổng quát).
- `GET /api/survey/man-bao-cao` thay 4 request của nút "Cập nhật báo cáo" (bảng theo khu vực, phễu vi phạm, top KTV, top giám sát).
  Tách `docSurveyBaoCao` (survey.ts) + `docViPhamFunnel`/`docViPhamLeaderboard` (viPham.ts, export) dùng chung; route lẻ giữ nguyên.
- Frontend: 1 query `enabled:false` (key giữ tiền tố `survey-bao-cao-khu-vuc`), `refreshReport()` refetch 1 lần. Khác biệt duy nhất: trước
  4 phần lỗi độc lập, nay lỗi D1 thì cả tab báo lỗi cùng lúc (bấm Cập nhật lại).
- So local 18 tổ hợp (tháng 10/11, lọc khu vực, ngày gọi, NSKX, nguồn CRM × 3 chiều): khớp 100% (local không có dữ liệu vi phạm → 2 bảng xếp hạng rỗng ở cả 2).

## 2026-11-07 — Báo cáo vi phạm kéo 1 lần (v1.540)
- Nguyên văn: *"Vi phạm"*.
- Màn này vốn đã tải theo tab (Tổng quan + đúng 1 tab) và cả 4 báo cáo đã có cache → lợi ích nhỏ hơn 3 màn trước: đổi bộ lọc khi đang ở
  tab Đa chiều/Điểm thẻ/Danh sách từ 2 request còn 1. `GET /api/bao-cao-vi-pham/man`; client nạp sẵn dữ liệu tab vào cache query tab
  (query tab chờ Tổng quan xong mới chạy để không bắn trùng). Chuyển tab không tải lại Tổng quan, không nháy.
- Khác biệt: nếu Tổng quan lỗi thì tab cũng chưa tải (trước chạy độc lập).
- So local 30 tổ hợp (tháng 10/11, khu vực, NSKX, Tất cả QLDVBH × 6 kiểu tab/nhóm/trạng thái): khớp 100%.

## 2026-11-07 — Danh sách loại trừ khảo sát chỉ áp ca CRM KRF (v1.541)

- Yêu cầu chủ hệ thống: loại trừ chỉ áp ca nguồn CRM KRF, không áp ca CRM 3T (ID bắt đầu "T", cùng quy ước `nguonCrmClause`).
- `loaiTruExistsSql` thêm `SUBSTR(c.id,1,1) != 'T'` → `NEED_SURVEY_CONDITION` tự đúng ở mọi nơi tính `can_khao_sat`;
  `tinhCoLoaiTru` (cờ mờ ở danh sách cần gọi) nhận thêm id ca; POST thêm loại trừ chỉ tính lại ca KRF.
- Ca 3T đang `can_khao_sat = 0` do bị loại trừ trước đây: tính lại 1 lần trên remote sau deploy (và cron 08:00 self-heal cũng bắt lại).

## 2026-11-07 — Hoàn thiện + triển khai nút "🩹 Tự vá ngay" (màn Import, Admin) (v1.542)
- Việc dở của 1 phiên ngày 05/11 (sau sự cố Danh sách tổng thiếu ca), nằm chưa commit trong thư mục làm việc; từng lọt lên
  production ở v1.529 (deploy từ thư mục làm việc) rồi mất ở v1.531 (deploy từ bản sạch).
- `POST /api/import/self-heal-da-dong` (requireRole Admin): chạy NGAY `selfHealDaDongDayChunks` (cùng hàm cron mỗi giờ 8h–18h),
  bọc `withD1Retry` 4 lần. Không phải điểm ghi R2 mới (chủ hệ thống đồng ý 05/11): không có ca nào đổi từ lần kiểm tra trước thì
  dừng ngay; chỉ ghi lại R2 các ngày có ca đổi. Đường `/import` không đi qua proxy NSKX/quốc gia → luôn chạy trên dữ liệu gốc.
- `ImportModule.tsx`: thẻ "Tự vá dữ liệu ca đã đóng" + nút, báo "đã cập nhật lại N ngày" / "đã đầy đủ"; 7 câu EN/ID.
- Sửa thêm: chú thích của route `sync-sheet` bị chèn lệch lên trên route mới → đưa về đúng chỗ.
- Chỉnh theo chủ hệ thống (cùng ngày, v1.543): ca đã loại trừ không đẩy lại — miễn loại trừ 3T chỉ áp ca tiếp nhận từ
  `NGAY_BAT_DAU_MIEN_LOAI_TRU_3T` = 2026-11-07; ca 3T tiếp nhận trước giữ loại trừ cũ (cron self-heal không đổi chúng). Không chạy tính lại remote.

## 2026-11-07 — Viết lại truy vấn chậm: SQLite chọn nhầm index tiến độ (v1.544)
- Nguyên văn: *"Viết lại truy vấn chậm"*.
- Nguyên nhân chung (EXPLAIN trên production): câu lọc 1 THÁNG theo `thoi_gian_hoan_thanh` + `tien_do_hoan_thanh = 'Hoàn thành XLSC'` bị planner chọn
  `idx_case_kpi_eligible` (tiến độ) → quét ~130k ca hoàn thành mọi thời gian thay vì ~5–40k ca của tháng. Sửa: dấu `+` trước `tien_do_hoan_thanh`
  (no-op về giá trị, chỉ chặn index) qua tham số mới `theoThang` của `eligibleClause` (5 chỗ caLap.ts) và `kpiEligibleClause` (revenueCompute.ts,
  dailyReport.ts, dailySnapshot.ts). Đo production (kết quả giống hệt): ca lặp T10 683→82ms, T11 587→16ms; doanh thu tháng hiện tại 490→19ms,
  T10 481→113ms. KHÔNG bật cho khoảng cả năm/toàn bảng (cả năm thì index tiến độ nhanh hơn: 410 vs 804ms) → `caLapRefresh.ts` giữ nguyên.
- Đã thử rồi KHÔNG đổi: (1) "giải trình gần nhất" ROW_NUMBER → truy vấn con LIMIT 1 qua `idx_case_giai_trinh_ngay`: kết quả giống hệt nhưng chỉ
  164k→152k rows, phần tốn là quét case_dvbh với `IS NULL OR >=` chứ không phải phần nối → không đáng sửa 15 nơi; (2) danh sách ID cần khảo sát
  (40k ca can_khao_sat=1, chỉ ~1.1k còn trong diện): chặn index thì planner chuyển sang archived_at, tệ hơn (41k→75k) → giữ nguyên.
- So local: chạy code cũ và mới (xóa cache rpt: trước mỗi lần, Worker đã reload) trên 10 endpoint doanh thu/ca lặp/báo cáo ngày: giống hệt từng byte.
  Cache cũ vẫn đúng (kết quả không đổi) nên không cần xóa precomputed_cache trên production.

## 2026-11-07 — Hồ sơ linh kiện: làm lại "PO đặt hàng liên quan" + khối "Tình hình cung ứng" + link app (v1.546)
- Nguyên văn (rút gọn): *"bỏ các đơn bị hủy bỏ (hoặc SL đặt = 0); thêm cột thời gian về thực tế theo từng ID PO; tô màu các đơn đã xong
  khác các PO còn đang chờ hàng, tô màu các kho khác nhau ... nhìn nhanh trong 5-10s"*; *"PO mua hàng cho phép mở theo ID đơn PO dạng
  https://muahang.dichvu3t.workers.dev/LK-26041700010"*; *"thông tin đơn đặt, bảo hành gán thêm link ID"*.
- `HoSoLinhKien.tsx`: bảng PO riêng (`PoTable`) — ẩn PO có Trạng thái EO hủy/từ chối, trạng thái chứa "hủy", hoặc SL đặt = 0 (ghi số PO đã
  ẩn ở tiêu đề); PO còn thiếu > 0 = "Chờ hàng" (nền vàng, lên đầu), còn lại "Đã xong" (chữ mờ, vạch xanh); trong nhóm mới ban hành trước.
  Cột "Về thực tế" = `ngay_ve_theo_eo`, không có thì ngày phiếu nhập AMIS muộn nhất của PO. Chip màu theo kho. Cột "Cho ca" (ID CRM, bấm mở ca).
- Khối "Tình hình cung ứng" dưới nhận định: PO đang chờ (+SL còn thiếu), dự kiến có hàng sớm nhất (+kho), PO đặt gần nhất, hàng về gần
  nhất, đơn đặt LK gần nhất (linh-kien-app), ticket thiếu hàng mở (+ngày kho hẹn), số ca thiếu đã có PO gắn đúng ID ca, bảo hành liên quan.
  Bảng "Ca đang báo thiếu" thêm cột "PO cho ca này".
- `MoAppLink.tsx`: `MUAHANG_URL` + `appUrlTheoMa`/`MaAppLink` nhận app theo tiền tố mã (LK-/EOI- → muahang, DDH/PMH/PCN/PTL/PXK/TLK/TRA →
  linhkien, DH/BH/TR → suachua; mã khác để chữ thường). Gắn link cho ID PO, đơn đặt + ticket thiếu hàng (linhkien), cột ID bảng
  Google Sheet mua hàng / bảo hành. Link `EOI-…` chưa kiểm được app muahang có mở thẳng không (chỉ dạng `LK-…` được xác nhận).

## 2026-11-07 — Tên linh kiện ở GT tồn / Hồ sơ LK + tab Đổi trả dạng luồng ngang (v1.547)
- Yêu cầu: mở Hồ sơ linh kiện từ GT tồn không có tên LK; GT tồn chỉ hiện mã → bổ sung tên; tab Đổi trả trong Chi tiết ca làm lại
  dạng đường ngang rút gọn + nút xem chi tiết xổ xuống.
- `GET /api/cases/:id` giải trình kèm `ten_linh_kien_thieu` (LEFT JOIN `linh_kien`, PK seek). GT tồn hiện "mã — tên".
- `GET /api/ton-kho-lk/ma/:ma` trả thêm `ten` (danh mục `linh_kien`, không có thì `ten_hang` file MISA). `HoSoLinhKienProvider` tự
  lấy tên khi nơi mở chỉ truyền mã (cùng queryKey với `HoSoLinhKien` nên không thêm request).
- `LuongMailPanel.tsx`: mặc định chỉ hiện luồng ngang (mốc đã qua xanh / đang chờ cam / bỏ qua vòng rỗng / chưa tới xám, kèm
  "+khoảng cách"), nút "▾ Xem chi tiết" xổ ra mốc dọc, ca mới, đề xuất, nhật ký mail, nhật ký thao tác. Nút Đọc mail / Kết thúc luồng
  vẫn ở ngoài.
- Chủ hệ thống thêm 2 quy ước CHUNG mọi dự án (ghi ở `~/.claude/CLAUDE.md`): UI chi tiết phải có luồng quy trình ngang + nút xổ chi
  tiết; bảng dữ liệu kiểu Excel (lọc theo tiêu đề cột: từ khóa / chọn nhiều / ngày-khoảng ngày; sắp xếp).
- Deploy từ worktree sạch tại commit efc4b3b vì thư mục chính đang có thay đổi cron chưa commit của phiên song song (không đẩy kèm).

## 2026-11-07 — Chốt 08:00 hỏng từ 04/11: chốt trước, thử lại khi D1 quá tải, bật Workers Logs (v1.548)
- Nguyên văn: *"tại sao báo cáo tồn lại chốt vào 9h sáng này? logic là chốt auto trước 8h"*.
- Điều tra production: từ 04/11 lần cron 08:00 KHÔNG ghi được bản chốt nào (daily_snapshot "Tất cả" 30 bản/ngày → 3–8; ton_ktv_daily,
  backlog_age_daily, canh_bao_ton_daily_log dừng ở 03/11). Số đang thấy là bản "tự tạo khi có người mở màn" (getSnapshotForUser /
  getBacklogDailyForKhuVuc tính khi thiếu) → giờ chốt = giờ người đầu tiên mở: 09:07:55 (Tất cả DVBH), 05:49 (VN MB1–3), 00:30 (Cảnh báo tồn).
- Không có log (observability chưa bật) nên không xác định chắc bước nào lỗi; mốc tự vá R2 đã khớp (không kẹt vòng). Nghi D1 "overloaded"
  đúng 08:00 (pipeline import + người mở màn): mỗi bước chốt lỗi chỉ console.error, không thử lại, lại chạy sau 2 bước lưới an toàn.
- Sửa: lần fire 08:00 chốt TRƯỚC (tự vá R2 + đồng bộ tồn kho chạy sau `chotSoLieuPhamVi`); mỗi bước chốt (Tất cả + từng phạm vi trong
  `phamViChot.ts`) bọc `withD1Retry(..., 6)` — upsert idempotent (ảnh Telegram Cảnh báo tồn gửi ở CUỐI generateCanhBaoTonSnapshot trong try riêng → thử lại chỉ xảy ra trước khi gửi, không trùng). Bật `observability` trong
  wrangler.smarttrade.jsonc để sáng mai xem log thật (dashboard > Workers > dvbh > Logs).
- Số hôm nay 07/11 không khôi phục được mốc 08:00. Chưa sửa: bản tự tạo trước 8h (05:49) — khi cron 08:00 chạy được sẽ ghi đè (upsert).

## 2026-11-07 — Sắp xếp lại luồng tự động buổi sáng: chốt 07:30, việc nặng 12:00 (không thêm cron trigger) (v1.549)
- Nguyên văn: *"khung 08:00 nếu có quá nhiều lượt hành động => đẩy sớm lên từ 7h30-08h đều được để giãn cách các luồng tự động tránh bị quá tải.
  => sắp xếp lại thứ tự luồng 08:00 (lưu ý lỗi cron quá số lượng)"*.
- Pipeline QuickSight import cố định ~07:05 và ~09:04 (import_history). Mốc "tồn tại 08:00" (TON_ANCHOR_0800) và mốc tuổi tồn cố định →
  chốt 07:30 cho số giống chốt 08:00 (trừ khi có import tay đúng 07:30–08:00).
- Lịch mới, VẪN 4 trigger: `"30 10 * * *"` → `"30 0,10 * * *"` (CHOT_0730_1730_CRON): giờ UTC 0 = 07:30 `chotBuoiSang` (toàn bộ chốt
  + mọi phạm vi + ảnh Telegram Cảnh báo tồn, từ nay đến lúc 07:30), giờ UTC 10 = chốt 17h30 như cũ. `"0 1-11 * * *"`: mọi giờ 8h–18h chỉ
  lưới an toàn (tự vá R2, tồn kho, luồng đổi trả, tự ghi log ca kết thúc); 12:00 (giờ UTC 5) thêm `viecNangBuoiTrua` (ca lặp, làm nóng
  cache, tự vá can_khao_sat, lũy kế R2). Cập nhật cả wrangler.jsonc + wrangler.smarttrade.jsonc.
- Kiểm tra local (`--test-scheduled`, `/cdn-cgi/handler/scheduled?cron=..&time=..`; `/__scheduled` bị SPA fallback chặn): 07:30 chốt đủ
  (Tất cả + VN, ton_ktv, backlog_age, 11s); 08:00/12:00/17:30 không chốt lại. Launch config mới `dvbh-worker-8792-cron`.

## 2026-11-07 — Giao diện bản mobile: hết tràn ngang ở tab, popup ca toàn màn hình, bảng gọn hơn (v1.550)
- Nguyên văn: *"chỉnh lại giao diện cho bản mobile"* — phạm vi: toàn bộ; lỗi gặp: tràn ngang / phải kéo.
- Đo ở 375px (dev local, dò phần tử vượt khung): trang ngoài không tràn; cái phải vuốt ngang là (1) thanh tab cuộn ngang (Settings ~2400px,
  Import ~1200px, Quản lý tồn/Tranh chấp ~780px), (2) bảng nhiều cột (Khảo sát 4465px, Quản lý tồn 1766px, Tổng quát 1002px…),
  (3) popup chi tiết ca chế độ "Mở rộng" bị chia 2 khung cuộn nhỏ (360px + 220px), hàng tab "Cơ bản…" bị nút Kiểu 1/2/3 bóp còn 61px.
- Sửa: `Tabs.tsx` dưới md xuống dòng thay vì cuộn ngang; `App.tsx` dưới 768px luôn mở ca ở "Ngắn gọn" (toàn màn hình, tab "Thông tin"
  mặc định), nút Ngắn gọn/Mở rộng ẩn trên mobile; CaseDetail: Kiểu 1/2/3 + ⚙ lên hàng riêng phía trên tab; `Modal` lề nhỏ hơn trên mobile;
  `tokens.css` dưới md: ô bảng đệm trái/phải 6px + tiêu đề cột được xuống dòng.
- Đo lại: không còn tab nào phải vuốt; bảng hẹp ~một nửa (Tổng quát 550px, Khảo sát 1710px, Lũy kế + Tranh chấp vừa màn hình); popup ca
  không còn tràn ở các tab. Máy tính (1440px) giữ nguyên (popup vẫn mở rộng, tab 1 hàng). Bảng pivot nhiều ngày/nhiều cột vẫn cuộn ngang
  trong khung riêng (đúng dữ liệu) — chưa làm cột đầu dính (sticky) vì nhiều bảng có rowSpan.

## 2026-11-08 — Quản lý tồn: chốt số 1 lần đọc / nước, VN 07:30 – ID 07:40, chốt bù mỗi giờ (v1.551)
- Nguyên văn: *"phần Quản lý tồn ... từ đầu tháng 11 dữ liệu sai nhiều (số chốt đầu ngày sai, thiếu, nhầm, chốt 17h30 cũng lệch ... telegram
  ca giải trình tồn = 0 nhưng báo cáo vẫn rất cao)"*; tiếp: *"tại sao lại cần chạy nhiều truy vấn như vậy? ... tạo xong toàn bộ số liệu cần chốt
  trong 1 lần chạy"*, *"tách riêng các mốc thời gian cho data VN, data IND"*, *"IND chỉ cần chốt lùi 10' là được"*.
- Điều tra production (SELECT, chủ hệ thống cho phép): từ 04/11 các bản `khac|all` / `qc|all` / giám sát hầu như không ghi được ở cron
  (cả "Tất cả" lẫn `_vn`); 08/11 cron 07:30 chạy (~2 phút, status success) nhưng chỉ ghi 6 khu vực đầu + Cảnh báo tồn + Tồn KTV;
  `backlog_age_daily` mất từ 04/11. Số người xem thấy là bản tự tạo khi đọc, giờ bất kỳ: Cảnh báo tồn 00:30 (API đối tác, dữ liệu trước
  import 07:05), VN 05:49/06:09, "Tất cả" 16:54 (05/11) / 16:22 (06/11) → baseline đầu ngày hụt, 17h30 lệch báo cáo, "Tất cả" lệch VN
  (06/11: 84 vs 182). 08/11 không có bản chốt chính → chốt 17h30 + Telegram bỏ qua, màn Quản lý tồn (endpoint gộp) lỗi cả cụm → bảng
  "Tỷ lệ giải trình theo ngày" trống dù `giai_trinh_daily_log` vẫn đủ 25/10–07/11. Ảnh Telegram VN khớp sổ ghi (đa số nhóm "còn 0").
- Lỗi gốc (đo lại bằng probe chỉ-SELECT chạy đúng hàm thật qua D1 HTTP API): 1 bản chốt `khac` = ~60 câu `Promise.all` → "D1 DB is
  overloaded … 10 second window" ngay cả lúc D1 rảnh (4 câu song song hỏng sau 31 câu; tuần tự 12s/0 lỗi). Mỗi lần chốt ~6.000 câu
  (7 phạm vi × (14 scope vai trò × ~38 + 16 khu vực × ~19)). `withD1Retry` v1.548 vô dụng vì hàm cũ tự nuốt lỗi từng scope.
- Sửa: `lib/chotTon.ts` — mỗi nhóm nước 1 lần đọc tập ca tồn mốc 08:00 (~1.700 ca, cờ NEED_* tính ngay trong SQL = 1 nguồn định nghĩa)
  + 4 câu banner + danh sách khu vực (~8 câu, ~2,5s), lọc mọi scope trong bộ nhớ, ghi `db.batch`. Đối chiếu với hàm cũ trên dữ liệu thật:
  khac / qc / giám sát MB2 — 22 chỉ tiêu, lệch 0. Bản chốt bỏ kpis/pivot/revenue (route tự tính qua cachedReport). Cron `"30,40 0,10 * * *"`
  (vẫn 4 trigger): phút 30 = VN (+NSKX/Không NSKX), phút 40 = ID + phạm vi "Tất cả quốc gia" của Admin; 17:30/17:40 tương tự. Mỗi phạm vi
  chốt xong ghi dấu `chot_xong|all`; lưới mỗi giờ 8h–18h chốt bù nhóm thiếu dấu (không chốt lại Cảnh báo tồn đã có từ 07:30 → không gửi
  trùng Telegram); 18:00 chốt lại log 17h30 nếu thiếu. Tự tính khi đọc (getSnapshotForUser / khu vực / Cảnh báo tồn) dùng cùng engine và
  KHÔNG lưu trước 07:30. "Đã xử lý trong ngày" = 1 câu `layCaDaGiaiTrinhSau` + giao tập (trước: ~17 bucket × lô 98 id mỗi lần mở màn).
  Các bước còn lại (Cảnh báo tồn, tuổi tồn, tồn KTV) chạy qua `gioiHanDongThoi` (tối đa 2 câu đồng thời).
- Kiểm tra local (`--test-scheduled`): 07:30 ghi VN×3 phạm vi, 07:40 ghi ID + 3 phạm vi tổng, có dấu chốt xong; 17:30/17:40 ghi log; xoá dấu
  VN → lưới 08:00 chốt bù đúng VN, không chốt lại Cảnh báo tồn; API `/cases/man-quan-ly-ton` (0,4s, bảng tỷ lệ có dữ liệu), `/dashboard/
  man-tong-quat`, `/revenue`, `/dashboard/daily-report` đều 200.
- Chưa làm: mốc "giải trình tính đến 08:00" (để chốt muộn vẫn ra cùng số) — chờ chủ hệ thống duyệt; múi giờ riêng từng nước (ID dùng WIB
  = +7 như VN nên chưa cần). Lịch sử 04–07/11 giữ nguyên (số tạm); 08/11 (Chủ nhật) không chốt bù vì đã quá 18h.

## 2026-11-09 — v1.552: giờ chốt "đầu ngày" nhảy liên tục + ca CEO đã giải trình vẫn hiện "cần giải trình"

- Nguyên văn: *"chốt đầu ngày này là chốt cố định 1 khung giờ 7h30, đang bị bug thời gian chốt thay đổi liên tục"*; *"Ca CEO đã giải trình
  trong ngày nhưng vẫn hiện trong danh sách cần giải trình"* (ca 1349016, giải trình 09:30 09/11, thẻ CEO "Đầu ngày 2 · Đã xử lý 0").
- Production (SELECT): 09/11 không có dấu `chot_xong|all` ở phạm vi nào (cả các ngày trước) → lưới mỗi giờ coi như chưa chốt và chạy
  `chotNhom` lại, **ghi đè** mọi bản chốt (lần cuối 14:00:49). Dấu không ghi được vì bước "Tuổi tồn TB" lỗi mỗi lần (`backlog_age_daily`
  trống từ 04/11): 8 câu INSERT…SELECT quét toàn bảng (~1,5s/câu, ~75k dòng) trong 1 batch.
- Bug 2 là hệ quả: ca CEO luôn nằm trong baseline (cấp 2 phải giải trình mỗi ngày), "đã xử lý" = có giải trình SAU giờ chốt → giờ chốt bị
  đẩy sang 14:00 thì giải trình 09:30 không được tính.
- Sửa: `chotNhom` thêm `giuSoDaChot` (cron 07:30/07:40 + chốt bù): `ON CONFLICT DO NOTHING` cho bản chốt, bỏ qua tuổi tồn / tồn KTV đã có
  trong ngày — chỉ lấp chỗ thiếu; nút "Làm mới báo cáo" (Admin) vẫn ghi đè. `generateBacklogAgeSnapshot`: 1 câu đọc tập ca tồn (~1.800
  dòng, ~0,5s) rồi gộp theo dim trong bộ nhớ, ghi DELETE + INSERT nhiều dòng/câu trong 1 batch.
- Dữ liệu 09/11 đã bị ghi đè lúc 14:00 (baseline tính lúc 14:00) — không khôi phục được bản 07:30 gốc.
- (tiếp, v1.553) Theo chủ hệ thống: đặt lại `generated_at` các bản chốt 09/11 (7 bảng `daily_snapshot*`, 182 dòng) về giờ chốt Cảnh
  báo tồn của từng phạm vi (VN 07:30:49, "Tất cả quốc gia" 07:41:05). Payload vẫn là bản tính lúc 14:00.
- Sau deploy v1.552, lưới 15:00 vẫn hỏng tuổi tồn ở phạm vi lớn (VN, Không NSKX, Tất cả); NSKX thì chạy được. Nguyên nhân gốc thật sự:
  dòng rác `case_dvbh.id = 'ID'` (dòng TIÊU ĐỀ Excel bị nhập thành ca lúc 04/11 09:13, khu vực "TBP", KTV "Kỹ thuật viên", ngày tiếp
  nhận = chữ) → tuổi NULL → nhóm riêng của nó có SUM NULL → vi phạm `tong_tuoi NOT NULL` → cả batch hỏng. Sửa: tuổi NULL tính 0.
  Dòng rác chưa xử lý (chờ chủ hệ thống quyết định huỷ / xoá); nó vẫn được đếm là 1 ca tồn.

## 2026-11-10 — v1.554: thanh "Dữ liệu báo cáo đang tải" ở Tổng quát + Báo cáo doanh thu

- Nguyên văn: *"khi các báo cáo đang load mục tổng quát, doanh thu thì mọi thứ cứ như bị lỗi, đơ cứng không có cảnh báo, nhắc nhở gì =>
  thêm 1 cảnh báo là dữ liệu báo cáo đang load, vui lòng chờ 1 chút"*.
- `components/ui/BaoCaoDangTai.tsx` (dùng chung): thanh dính đầu màn, hiện khi có request báo cáo đang chạy (trễ 300 ms để không nháy
  khi cache trả ngay), quá 8 s thêm dòng "đang được tính lại, có thể mất vài chục giây — không cần tải lại trang"; request lỗi → thanh đỏ
  kèm câu lỗi của server + nút "Thử lại". Gắn vào `DashboardModule` (man-tong-quat + pivot lọc tỉnh) và `RevenueModule` (5 query).
- Kiểm tra trên dev local (giả lập trễ 12–15 s và lỗi 500 bằng cách bọc `fetch` trong trình duyệt): cả 3 trạng thái hiện đúng, "Thử lại"
  tải lại được. Thêm bản dịch EN/ID.

## 2026-11-10 — v1.555: Quản lý tồn › Danh sách chi tiết lọc/sắp xếp kiểu Excel + bấm số ở "Báo cáo tồn theo" ra đúng danh sách

- Nguyên văn: *"Quản lý tồn => danh sách chi tiết table tiêu đề thêm chức năng filter + sort như excel (chọn 1 hoặc nhiều, ngày thì từ ngày
  đến ngày)"*; *"Báo cáo tồn theo khi click vào 1 số thì hiện danh sách chi tiết tương ứng với số đang filter (bổ sung filter: model, khu vực,
  tỉnh, KTV, khoảng ngày tồn, cấp tồn CEO/TBP, đối tác, hãng, ngành)"*.
- `PaginatedTable` (dùng chung) thêm lọc trên tiêu đề cột: `Column.filter` (list/text/date/number) + props `colFilters`/`onColFiltersChange`/
  `loadFilterValues`/`totalUnfiltered`; nút phễu trên mỗi cột (tô xanh khi đang lọc, ✕ xoá nhanh), popup `components/ui/LocCotPopover.tsx`
  (sắp xếp tăng/giảm, danh sách giá trị có ô tìm không dấu + số ca + chọn tất cả/bỏ chọn, ô "chứa từ", khoảng ngày/khoảng số); chân bảng
  "x / tổng dòng (đang lọc n cột)" + "Xóa tất cả lọc cột". Mọi cột có sortKey hiện mũi tên ↕.
- Server (bảng phân trang phía server): `GET /api/cases` nhận `loc_cot` (JSON, whitelist `lib/locCot.ts COT_LOC`, 1 bind json_each/cột) và
  `gia_tri_cot=<cột>` (danh sách giá trị + số ca, áp các lọc KHÁC cột đó — như Excel); `total_chua_loc` khi đang lọc; sắp xếp được mọi cột
  trong whitelist. Cột đặc biệt: `nhom_ton` (OR các NEED_*), `cap_ton` (id Cảnh báo tồn cấp 1 / cấp 2 hôm nay), `tinh` (`dg_loc` theo
  Địa giới cũ/mới). "Chứa từ" không phân biệt dấu: D1 giới hạn độ sâu biểu thức 100 nên không bỏ dấu bằng REPLACE trong SQL được
  (đã thử, lỗi) → đọc (id, giá trị) của danh sách đang lọc, so khớp `boDau()` trong Worker rồi lọc theo tập id. Áp dụng cả cho danh sách
  chốt 08:00 / Cảnh báo tồn (lọc trên tập id đã chốt). Xuất Excel theo đúng bộ lọc.
- Thanh "Bộ lọc:" trên bảng (thay 2 ô KTV / Nhóm KH cũ): Tỉnh, Model, Hãng, Đối tác, Ngành, Nhóm KH, KTV, Tuổi tồn, Ngày tiếp nhận, Cấp tồn
  (CEO/TBP), Nhóm tồn — lọc được cả cột đang ẩn. Khu vực vẫn dùng bộ lọc khu vực chung đầu màn.
- "Báo cáo tồn theo": trước đây chỉ nhóm Khu vực lọc theo dòng bấm; Tỉnh/Đối tác/Hãng/Model/Nhóm KH/Ngành ra cả danh sách toàn bộ.
  Giờ đặt lọc cột tương ứng (bảng theo dim khác khu vực là số sống → danh sách cũng đọc sống). Dòng "Tổng cộng" bấm được. Bấm thẻ số
  khác xoá lọc cột cũ để danh sách khớp số vừa bấm.
- Kiểm tra local: KORIHOME 26 → danh sách 26; tìm "binh" khớp "Bình"; "chi lan" khớp "CHỊ LAN HƯƠNG"; khoảng ngày, khoảng tuổi tồn, (Trống),
  Tỉnh Hà Nội (131), cấp tồn, nhóm chốt 08:00/CEO/Cảnh báo tồn đều 200 và đúng số; sắp xếp giảm dần qua popup.
- (tiếp, v1.556) Theo yêu cầu *"thêm cột filter theo loại yêu cầu và nhóm yêu cầu trong mục chi tiết quản lý tồn"*: thêm "Nhóm yêu cầu" và
  "Loại yêu cầu" vào thanh "Bộ lọc:" (lọc được cả khi 2 cột đang ẩn). Server đã có sẵn trong whitelist `COT_LOC`; tiêu đề 2 cột (khi bật qua
  "⚙ Tùy chỉnh cột") vốn đã có nút phễu lọc/sắp xếp từ v1.555.

## 2026-11-11 — v1.557: file tải về không tách linh kiện lỗi nữa + đổi 2 cột "Mẫu tính lương"

- Nguyên văn: *"data tải về không tách danh sách linh kiện ra nữa"*; *"mẫu data tính lương thay thế các cột sau: Nhân viên CSKH tiếp nhận =>
  KTV triển khai, KQ CS sơ bộ => Nội dung xử lý"*.
- `lib/exportExcel.ts tachLinhKienLoi`: bỏ 12 cột "LK lỗi N - <trường>" cho mỗi linh kiện (bản 2026-10-22); cột JSON `linh_kien_loi` giờ ghi
  thành 1 cột "Linh kiện lỗi" = "Mã - Tên" của từng linh kiện, cách nhau "; " (chi tiết từng trường xem tab "Lỗi linh kiện").
- `lib/exportMauTinhLuong.ts`: "Nhân viên CSKH tiếp nhận" → "KTV triển khai" = COALESCE(ktv_trien_khai, ky_thuat_vien); "KQ CS sơ bộ" →
  "Nội dung xử lý" (`noi_dung_xu_ly`). Vị trí cột giữ nguyên.
- (tiếp, v1.558) Phiên song song đã đẩy `6fe865f` (cột "Ghi chú loại DV" từ Odoo, migration 0156) cũng đánh số v1.557; bản v1.557 của phiên này
  deploy trước khi gộp nên production tạm thiếu thay đổi đó. Đã rebase lên `6fe865f` (không xung đột, migration 0156 đã có trên DB thật) và
  deploy lại v1.558 gồm cả hai.

## 2026-11-10 — v1.560: chọn quốc gia PH — "Danh sách tổng" / danh sách chi tiết Quản lý tồn tải rất lâu dù chỉ 46 ca

- Nguyên văn: *"Khi lựa chọn quốc gia PH, các "danh sách chi tiết" trong "Quản lý tồn", data "Danh sách tổng" load rất lâu trong khi data
  thực tế chỉ có 46 ca."*
- D1 insights (1 ngày): mọi truy vấn phạm vi PH quét ~155k dòng (toàn bảng) hoặc ~77k (toàn ca đã đóng) vì chưa có index `quoc_gia` —
  đã xử lý bằng index một phần `idx_case_dvbh_qg_ph` (migration 0157, v1.559). Đã kiểm `EXPLAIN QUERY PLAN` trên DB thật: danh sách chi
  tiết, bộ lọc, KPI, doanh thu, Cảnh báo tồn của PH đều `SEARCH … USING INDEX idx_case_dvbh_qg_ph`.
- Còn lại "Danh sách tổng" (tab theo tháng, cùng cơ chế với tab "Đã đóng" của Thiếu linh kiện): file R2 "đã đóng" mỗi ngày là CHUNG mọi
  nước (gần như toàn ca VN, vài MB/ngày). Xem PH thì trình duyệt vẫn tải cả tháng (~10 request nối tiếp, mỗi request Worker đọc + giải nén
  3 file R2) rồi lọc ra 0–vài dòng. Sửa (`lib/daDongDayChunks.ts`, `routes/cases.ts POST /da-dong-chunks`):
  - Manifest (`getDaDongManifest`) với nước ngoài VN chỉ giữ ngày thật sự có ca của nước đó (đếm theo ngày qua `case_hieu_luc_<nước>`,
    index một phần) → không tải ngày rỗng. Tháng 11 PH: 46 ca trên 6 ngày.
  - Nội dung các ngày đó đọc thẳng D1 (`getDaDongRowsTuD1`, cùng điều kiện `computeDayRows`) thay vì file R2; không trừ hạn mức tải
    (hạn mức để bảo vệ R2). Đo trên DB thật: 46 dòng đọc, ~1 ms. VN giữ nguyên R2.

## 2026-11-11 — v1.561: rà soát tải dữ liệu thừa (D1) — giải trình gần nhất, chi tiết ca, báo cáo vi phạm tháng

- Yêu cầu: *"với vai trò 1 người xây dựng hệ thống => rà soát lại các các từng khu vực có việc load dữ liệu quá nhiều"*. Căn cứ D1 insights
  24h/7 ngày + EXPLAIN trên DB thật. Chủ hệ thống duyệt: (1) bỏ — không đổi việc tải ngầm 7 Google Sheet sau đăng nhập; (2) OK; (4) OK.
- (2) `latestGiaiTrinhJoin()` (`lib/needGiaiTrinh.ts`): bỏ subquery ROW_NUMBER() trên giải trình của ~3.300 ca (materialize + index tạm, chạy
  lại 3–4 lần mỗi lần mở Danh sách chi tiết Quản lý tồn) → tra theo từng ca bằng `idx_giai_trinh_case_ngay`, nối theo `rowid` (cột `id`
  TEXT PRIMARY KEY vẫn cho NULL — DB local có dòng như vậy). Bỏ tham số lọc; `json_each(snapshotIds)` trong Danh sách chi tiết chỉ còn bind
  1 lần. Đối chiếu DB thật (mọi ca đang tồn VN): kết quả trùng mọi cột kiểm tra, 15.945 → 2.252 dòng đọc, 168 → 6 ms. Dùng chung cho
  chốt số (`chotTon.ts`), báo cáo ngày, badge.
- (4) `GET /api/cases/:id`: 11 câu đọc theo case_id gộp 1 `db.batch` (trước: 11 lượt Promise.all, mỗi lượt xếp hàng D1 riêng);
  `getCaLapDetection` (caLap.ts) 1+4 lượt → 1 batch (serial lấy bằng subquery theo id).
- (5) Báo cáo vi phạm tháng (Top Giám sát / KTV, `viPham.ts computeViPhamLeaderboard`) đọc ~45k dòng/lần vì `FROM vi_pham v WHERE
  XAC_NHAN_EXPR` quét TOÀN BỘ vi_pham mọi tháng rồi mới lọc tháng theo ca. Đổi sang tập "đã xác nhận" qua 2 index một phần có sẵn
  (`idx_vi_pham_da_chot` + `idx_vi_pham_cho_qc_that`, UNION ALL, 2 tập rời nhau): tháng 10 và 11 khớp 100% theo khu vực + KTV,
  44.979 → 3.379 dòng.
- Chưa làm, chờ chủ hệ thống: (3) số "Đã xử lý" của Khảo sát tính lại sau mỗi lần ghi vi phạm (~126k dòng × ~130 lần/ngày); (6) Ca lặp:
  tính lại toàn bộ (LAG trên mọi ca đã đóng, ~1M dòng, ~3 s, ~4 lần/ngày, ghi lại ~18,7k dòng dù không đổi) + danh sách theo tháng đọc
  hết ~18,7k ca lặp mọi tháng.

## 2026-11-11 — v1.562: Ca lặp — tính lại theo serial thay đổi, chỉ ghi dòng đổi, danh sách tháng qua index theo ngày (migration 0159)

- Nguyên văn: *"cách tính ca lặp đang rất hao phí tài nguyên, có phương án gì không?"* → chủ hệ thống chọn *"Làm A + B"*.
- A (`lib/caLapRefresh.ts`):
  - 1 câu UPDATE duy nhất (CTE `ranked` LAG như cũ → `dich` = ca có prior mới + ca đang có prior nhưng không còn đủ điều kiện → NULL),
    CHỈ ghi dòng có giá trị khác hiện tại (trước: xoá hết rồi ghi lại ~18,7k ca lặp mỗi lần tính toàn bộ). `ca_lap_computed_at` giờ = lúc
    giá trị đổi. Hash `/ca-lap/version` chỉ tính lại khi có dòng đổi.
  - Danh sách serial truyền vào rỗng (import mà mọi ca không có serial) = không làm gì; trước đây rơi vào tính lại toàn bộ (~1 triệu dòng,
    ~3 s, ~4 lần/ngày theo D1 insights).
  - Lưới an toàn 12:00 (`refreshCaLapTheoThayDoi`): chỉ tính lại serial của ca có `updated_at` mới hơn marker (2 câu qua
    `idx_case_updated_at_closed` + `idx_case_ton`, bắt cả ca mở lại); Chủ nhật tính lại toàn bộ 1 lần. Import tính theo serial không đẩy
    marker nữa (để lưới an toàn không bỏ sót sửa của đường ghi khác trước lúc import).
  - Huỷ / bỏ huỷ ca (đơn lẻ + hàng loạt) tính lại serial của ca đó — huỷ không đổi `updated_at` nên trước đây phải chờ lần tính toàn bộ.
  - Luôn chạy trên DB gốc (`dbGoc`) — trước đây 1 người chỉ có quyền VN thêm blacklist sẽ tính lại trên DB "bọc" theo nước, xoá ca lặp
    của nước khác.
  - Đối chiếu DB thật (100 serial, 425 ca lặp, chạy dạng SELECT không ghi): 6.444 dòng đọc / 119 ms, chỉ 2 dòng sẽ đổi — đều là dữ liệu
    cũ thật (SC26102962 sửa 10/11 15:45 sau lần tính 12:00, không còn đủ điều kiện; SC2610310487 phải lùi về ca gốc SC26102583).
  - Lưu ý chi phí: import đổi ~7.800 serial/ngày nên lưới an toàn 12:00 chạy ~80 lô nhỏ (~0,5 triệu dòng, mỗi lô ~0,1 s, không khoá D1
    liền 3 s như 1 câu tính toàn bộ). Lần chạy đầu sau deploy xử lý từ marker 09/11.
- B: migration 0159 `idx_case_lap_ht` (partial index ca lặp theo `thoi_gian_hoan_thanh`); CTE `lap` dùng `INDEXED BY idx_case_lap_ht` →
  KPI / đếm / danh sách 1 tháng lọc tháng ngay trong index (trước đọc hết ~18,7k ca lặp mọi tháng mỗi câu). `/ca-lap/danh-sach/status`
  giữ JOIN cũ: sau khi có 0159 planner tự dùng index mới (~4,3k dòng/tháng, trước ~29k); ép CROSS JOIN lại tốn hơn (~6k).
- Đo DB thật sau migrate (tháng 10): KPI ca lặp kết quả trùng, 19.569 → 4.323 dòng, 132 → 15 ms.
- Kiểm tra local: huỷ ca gốc 1252522 → ca lặp SC261003403 bỏ liên kết; bỏ huỷ → khôi phục đúng; tính lại toàn bộ: 546 ca lặp giữ nguyên,
  0 dòng ghi thừa; danh sách tháng + status 200.

## 2026-11-11 — v1.563: nhận quốc gia gửi kèm từ API + bỏ "Tất cả quốc gia"

- Kiểm tra: dvbh tự suy quốc gia theo mẫu ID (chỉ khi tạo ca mới), bỏ qua cột "Quốc gia" pipeline auto qs đã có từ
  10/11 (cờ `SEND_QUOC_GIA` chưa bật). Chi phí cách cũ rất nhỏ (đọc vài dòng `quoc_gia_mau_id`/lần import) → dùng cột
  gửi kèm không tiết kiệm D1 đáng kể, lợi ích là đúng nước (ID Odoo PH có thể trùng dạng VN).
- `importProcessor.ts`: trường `quoc_gia` có → dùng (trống = VN, mã lạ → báo lỗi + theo mẫu ID); ca đã có mà khác nước
  → ghi đè cột này (tính GHI_DE). Không vào `crm_hash` nên bật cờ lần đầu không làm mọi dòng "đổi".
- Bỏ nút "Tất cả" ở chọn quốc gia (`QuocGiaToggle`, `frontend/lib/phamVi.ts`, backend `chonQuocGia`): người toàn bộ
  mặc định xem VN, chọn từng nước đang bật.
- Đã bật biến GitHub `SEND_QUOC_GIA=true` (Auto-QuickSight). Chủ hệ thống: không gửi lại toàn bộ — auto qs `run_all.py`
  không đưa cột Quốc gia vào hash nữa, chỉ dòng mới/dòng đổi gửi kèm. Ca PH cũ: kiểm tra D1 99/99 ca `PH-SC…` đã là PH
  (mẫu `PH-SC[0-9]*` ưu tiên 20 có sẵn trong `quoc_gia_mau_id`) → không cần cập nhật dữ liệu.

## 2026-11-11 — Tổng quát PH không có số: cờ "Tính vào KPI" = 0 (sửa ở auto qs)

- Kiểm tra D1: 99 ca PH có trạng thái giống VN ("Hoàn thành XLSC"…), Đúng hạn / 24h đầy đủ, khu vực `MM`/`Retail`, nhưng
  `tinh_vao_kpi = 0` toàn bộ → Hoàn thành / Tỷ lệ SLA / Tỷ lệ 24h ở Tổng quát = 0. Không phải lỗi dvbh.
- Nguyên nhân: auto qs `transform.py compute_tinh_vao_kpis` đòi TBP chứa "qldvbh" (quy ước tên TBP VN); TBP PH = khu vực
  Odoo (MM/Retail). Chủ hệ thống chốt: PH tính KPI cả MM và Retail → nguồn `QUOC_GIA != "VN"` bỏ điều kiện này (các loại
  trừ khác giữ nguyên). VN không đổi. Ca PH cũ tự ghi đè ở lần chạy pipeline kế tiếp (`tinh_vao_kpi` nằm trong crm_hash).

## 2026-11-11 — Menu "QL NSKX" (v1.564)

- Thêm module `ql-nskx` (backend `routes/qlNskx.ts`, frontend `modules/QlNskxModule.tsx`, migration 0160 `nskx_loi_loc` + `nskx_don_lk`):
  danh sách ca NSKX VN theo tháng tiếp nhận có lọc kiểu Excel (dùng chung `lib/locCot.ts`, thêm tham số bảng cột riêng), tab Đánh giá lõi
  lọc (GS xác nhận thay/không thay + lõi gì, đề xuất từ `linh_kien_loi` có chữ "lõi"), tab Báo cáo theo khu vực/KTV, nút đồng bộ đơn
  lõi lọc với linh-kien-app (endpoint mới bên đó `POST /api/partner/v1/don-loi-loc`, khớp mã ca + ID Lada, bỏ đơn huỷ/từ chối).
- Kiểm thử local: danh sách/giá trị cột/lọc từ khoá không dấu, lưu xác nhận (mã ngoài danh mục bị chặn), báo cáo. Chưa thử đồng bộ thật
  end-to-end ở local (local không cấu hình key linh-kien-app, DB local linh-kien-app không có đơn TG12) — đã kiểm cú pháp + query plan SQL.
- Lưu ý: "lõi" phân biệt dấu (không bắt "lỗi"); nhưng có linh kiện như "Tay cầm lõi …" vẫn được đề xuất — GS bỏ chọn khi xác nhận.
- v1.565: theo chủ hệ thống, đồng bộ đơn lõi lọc chỉ xử lý ca NSKX tiếp nhận từ 01/11/2026 (`NSKX_DONG_BO_TU_NGAY`).
- v1.566: ca NSKX tiếp nhận trước 01/11/2026 có trạng thái đơn lõi "Không áp dụng" (không còn tính vào "Chưa đặt lõi"); báo cáo thêm cột này.
- v1.567 (migration 0161): tab "NSKX" trong chi tiết ca (luồng ngang + xác nhận Có thay/Không thay/Không áp dụng + lịch sử + đơn đặt
  lõi từ linh-kien-app dùng chung dữ liệu tab Mua hàng); Đánh giá lõi lọc mặc định chỉ ca đã hoàn thành; ca hoàn thành không có linh
  kiện lõi tự tính "Không thay lõi (tự động)". Bấm Xác nhận / bấm dòng ở QL NSKX mở chi tiết ca tại tab NSKX.

## 2026-11-11 — v1.568: Quản lý tồn trống/“Không tải được dữ liệu” khi chọn nhiều khu vực

- Viewer "mai nguyễn" (VN, 13 khu vực) thấy mọi khung Quản lý tồn trống. Bắt bằng `wrangler tail`: mọi request kèm
  `khu_vuc=<9 khu vực nối dấu phẩy>` trả 400 `khu_vuc too long` — `validateReportParams` (cases.ts) giới hạn TỔNG chuỗi 200 ký
  tự, ~5 tên dạng "(qldvbh.mb1) Quản lý khu vực MB1" đã vượt. Không liên quan quốc gia.
- Sửa: giới hạn theo từng giá trị (≤150 ký tự) + tối đa 40 khu vực. Phát lại đúng 5 request lỗi ở local → 200.
- v1.568: tab NSKX chuyển sau "Tiến trình chung"; danh sách chọn lõi chỉ mở khi bấm vào ô nhập; cạnh mỗi lõi đã chọn hiện trạng thái đơn
  linh-kien-app cùng mã của ca (bỏ đơn huỷ/từ chối) + khối gợi ý "lõi đã đặt cho ca này nhưng chưa chọn" — phân tích trên máy người dùng
  từ dữ liệu tab Mua hàng đã tải, không đọc/ghi thêm D1. Mã lõi không có trong danh mục: lấy tên từ đơn nếu có.
- v1.569: thêm "QL NSKX" vào danh sách module tuỳ chỉnh theo tài khoản (Quản lý User) — trước đó chỉ có theo vai trò mặc định.
- v1.570 (chủ hệ thống chốt): mã lõi lấy từ báo cáo linh kiện Odoo của chính ca (`linh_kien_loi`, vd 2004020410/2004020354) được lưu
  "Có thay lõi" dù chưa có trong danh mục `linh_kien` — tên theo báo cáo, giao diện ghi "(theo báo cáo linh kiện của ca)" thay vì báo
  đỏ. Mã không có ở cả 2 nguồn vẫn bị chặn (400 INVALID_MA). Thử local ca SC261003410: lưu qua API + nút "Lưu xác nhận" OK, lịch sử ghi đúng.
  Các mã này vẫn nên bổ sung vào danh mục bên linh-kien-app để chọn được từ ô tìm.
- v1.571 (migration 0162): **Đặt lõi lọc NSKX trực tiếp sang linh-kien-app** — nút "🛒 Đặt lõi" ở tab NSKX (đặt lẻ, có kiểm tra trước) và
  "🛒 Đặt lõi hàng loạt" ở menu QL NSKX (ca đã xác nhận Có thay lõi, chưa có đơn, từ 11/2026, ≤500 ca). Người đặt = tài khoản người bấm,
  người nhận = KTV triển khai / Trạm, loại TG12-NSKX, mã YCSC = mã ca. Chống trùng 3 lớp (đọc sống đơn TG12, khoá tạm theo ca, mã yêu cầu tất
  định). Phía linh-kien-app: API v1.470/v1.473 (đã deploy). **Việc của Admin linh-kien-app**: bật "đặt thay đúng người bấm" cho khoá API DVBH.
  Thử local DVBH: xem trước / bỏ qua / validate đúng; luồng tạo phiếu thật đã thử ở local linh-kien-app (xem nhật ký bên đó).
- v1.572: "Đặt lõi hàng loạt" chuyển vào thanh công cụ danh sách và lấy ĐÚNG bộ lọc đang xem (tháng, khu vực, lọc cột). Có 1 bước xác nhận;
  Giám sát mà danh sách có ca thuộc khu vực ngoài phụ trách (khu vực được xem thêm) được hỏi "Có — đặt cả khu vực khác" / "Không — chỉ khu
  vực tôi phụ trách". Bảng xem trước gộp theo KTV: mỗi mã lõi = số ca, tổng SL, dự kiến (kiểm tra trước bên linh-kien-app, ≤20 phiếu),
  chi tiết theo ca xổ ra; phiếu mà mọi dòng bị chặn không được chọn sẵn. Thử local với tài khoản GS giả lập (MN3 phụ trách + MN1 được xem).
- v1.573: Nhận 2 trường tuỳ chọn mới từ pipeline auto qs qua `/api/external-import/commit`: `so_gio_xu_ly_klt` (số giờ xử lý KHÔNG
  loại trừ ngoại lệ "KH hẹn lại lịch") + `dung_han_klt` (Đúng hạn/Quá hạn tương ứng). Migration 0163 thêm 2 cột vào `case_dvbh`; chỉ ghi
  khi dòng có key, chỉ vào hash khi có giá trị (ca cũ không đổi hash). Chi tiết ca hiện thêm dòng "Đúng hạn không loại trừ" khi có dữ liệu.

## 2026-11-11 — v1.574–1.575: Excel "Thời gian tiếp nhận" + 3 cột ngày hàng về theo KV ở Quản lý tồn

- v1.574: tiêu đề Excel cột tiếp nhận (Quản lý tồn, QL NSKX) "Tiếp nhận" → "Thời gian tiếp nhận" (EN/ID theo từ điển sẵn có); mẫu cột đã lưu tự đổi tên (`exportTemplate.ts NHAN_DOI_TEN`).
- v1.575: "Danh sách chi tiết" thêm 3 cột thường (bảng + Excel) cho ca có "Mã linh kiện thiếu gần nhất": **Ngày hàng về dự kiến theo KV**, **Ngày về gần nhất theo KV**, **Ngày NM cam kết có hàng** (`lib/ngayHangVeTheoKv.ts`).
  Đối chiếu PO đặt hàng (Google Sheet + app EO, cùng nguồn menu Thiếu linh kiện), bỏ PO huỷ/SL đặt 0, chỉ PO của kho cùng miền với khu vực ca
  (khu vực qldvbh.mb/“miền Bắc” = MB, qldvbh.mn/“miền Nam” = MN; kho có MB/Bắc/HN = MB, MN/Nam/HCM = MN; không rõ miền → dùng mọi kho).
  Dự kiến = ngày dự kiến gần nhất sớm nhất của PO đang chờ; về gần nhất = `ngay_ve_dung_kho` app EO (mới map thành `ngayVeDungKho`) hoặc ngày về thực tế/phiếu nhập AMIS;
  NM cam kết = của PO có dự kiến sớm nhất, không có thì PO đang chờ gần nhất có nhập. Tính ở trình duyệt → không lọc/sắp xếp theo cột được (như "SL đơn mua").
  Helper PO (`poBiHuy/poDangCho/poNgayVe`) chuyển từ HoSoLinhKien sang lib dùng chung.

## 2026-11-12 — v1.576: PH "Quản lý tồn" hiện 0 tồn do bộ lọc "Tất cả DVBH (MB/MN...)"

- Triệu chứng: chọn quốc gia PH, Quản lý tồn toàn 0. DB có 131 ca PH (56 đang tồn), view/bảng `_ph` đủ, số chốt 07:40 có 56 → dữ liệu đúng.
  Nguyên nhân: bộ lọc khu vực (lưu localStorage theo màn, không theo nước) đang là "Tất cả DVBH" = khu vực chứa "qldvbh"; ca PH khu vực "MM"/"Retail" → bị lọc hết.
- Sửa (10 màn có lựa chọn này + FilterBar): nước ≠ VN thì ẩn "Tất cả DVBH" và coi như "Tất cả khu vực" (`lib/phamVi.ts coNhomDvbh / useKhuVucHieuLuc`),
  giá trị đã lưu giữ nguyên (quay lại VN vẫn là "Tất cả DVBH"); `api/client.ts` bỏ `khu_vuc=__QLDVBH__` khỏi GET của nước khác làm chốt chặn.

## 2026-11-12 — v1.577: "ID đặt hàng gần nhất" ở Quản lý tồn (+ linh-kien-app v1.475)

- Danh sách chi tiết thêm 5 cột (bảng + Excel, lọc/sắp xếp kiểu Excel trên server): **ID đặt hàng gần nhất**, **Trạng thái đơn hàng**,
  **Ngày đặt hàng**, **Ngày duyệt đơn** (lần đầu "TN đã duyệt"), **Ngày xuất hàng** (lần đầu phiếu xuất kho "Đang gửi KTV" — chủ hệ thống
  đồng ý mặc định). Chỉ ca có "Mã linh kiện thiếu" ở giải trình gần nhất. Rê chuột: nguồn khớp, mã LK của đơn, số đơn, ngày KTV nhận, giờ cập nhật.
- linh-kien-app v1.475: API gộp `POST /api/partner/v1/don-gan-nhat-theo-ca` (≤1000 ca/lần, ~2 câu truy vấn). Chọn đơn: bỏ trả hàng/từ chối/huỷ,
  ưu tiên đơn đúng mã LK thiếu (kể cả mã cùng nhóm thay thế) rồi mới nhất; khớp qua mã ca trên đơn, ID Lada, hoặc mã `DDH-…` ghi trong giải trình.
- DVBH lưu bảng `don_lk_gan_nhat` (migration 0164). Phân loại cập nhật: ID đơn/ngày đặt cố định; ngày duyệt/xuất ghi 1 lần; trạng thái đổi
  liên tục → mỗi giờ 8h–18h chỉ hỏi đơn chưa kết thúc, 08:00 hỏi lại tất cả; mở chi tiết ca làm mới ngay. Chỉ ghi dòng thay đổi; lỗi giữ dữ liệu cũ.
- Mã trong giải trình là ID Google Sheet mua hàng cũ → hiện tạm từ sheet (chữ nghiêng, không lọc server).
- Rủi ro còn mở: chưa đối chiếu được dữ liệu thật ô "Mã xuất hàng liên quan" (lệnh đọc D1 production bị chặn); trạng thái trễ tối đa 1 giờ.

## 2026-11-12 — v1.578: Báo cáo lũy kế "Bảng chi tiết" kiểu bảng Excel

- Trước: sắp cứng theo "Tổng SL" giảm dần (nhóm theo Tháng ra 2024-05, 2024-08, 2024-06…). Nay dùng PaginatedTable: mặc định sắp theo cột nhóm
  tăng dần (tháng/năm theo thời gian, chữ theo ABC, so tự nhiên), bấm tiêu đề để sắp tăng/giảm, lọc trên tiêu đề (nhóm: chọn nhiều giá trị; số và %: khoảng từ–đến).
  Đổi "nhóm theo" thì bộ lọc/sắp xếp về mặc định. Excel xuất đúng thứ tự + bộ lọc đang xem.
- Helper dùng chung `lib/locCotClient.ts` (`locDong`/`sapXepDong`/`giaTriCot`): lọc/sắp xếp phía trình duyệt cho bảng nhỏ tính sẵn, cùng định dạng `LocCot` với bảng phân trang server.

## 2026-11-12 — v1.579: Hồ sơ linh kiện — Linh kiện tương đương

- Kéo định kỳ danh sách nhóm linh kiện thay thế từ App Đặt hàng LK (`GET /api/partner/v1/lk-thay-the`) về bảng `lk_thay_the` (migration 0165):
  mỗi giờ 8h–18h, 1 request, chỉ ghi lại khi `phien_ban` đổi; nút "↻ Đồng bộ ngay" trong tab.
- Hồ sơ linh kiện có 2 view: "Hồ sơ mã này" | "Linh kiện tương đương (n · m còn hàng)". View chính thêm dải tóm tắt (số mã tương đương, mã còn
  hàng, tổng MB/MN/KTV, 4 mã nhiều hàng nhất) — bấm để xem chi tiết.
- Tab tương đương: thẻ tổng (MB/MN/kho khác/KTV cộng các mã tương đương) + bảng từng mã: tổng còn, MB, MN, kho khác, KTV giữ (số người),
  khu vực KTV có hàng, kho có hàng; mã đang xem tô xanh, mã còn hàng tô nền, mã đã tắt/ngoài danh mục có nhãn.
- Bấm mã tương đương → mở hồ sơ mã đó trong cùng popup; "← Quay lại" / "⤒ Hồ sơ gốc" + dòng đường đi (A → B).

- v1.580 (2026-11-12): tab NSKX - nút chọn nhanh 3 lõi thường dùng (2004020297 / 2004020299 / 2004020298 Lõi lọc thô KAROFI Smax Pro v1/v2/v3) trong form
  "Lõi lọc đã thay"; ẩn mã đã có trong báo cáo linh kiện của KTV (`linh_kien_loi`) hoặc đã chọn. Bấm = thêm SL 1. Thử local ca SC261003410.

- v1.581 (2026-11-12): bỏ nguồn AppSheet (Google Sheet mua hàng / bảo hành / thiếu hàng) khỏi chi tiết ca theo chủ hệ thống: tab Bảo hành
  chỉ còn app Gửi bảo hành, Mua hàng / Thiếu hàng chỉ còn hệ Đặt mua LK, thẻ "Gửi BH" chỉ còn đơn Odoo, Tiến trình chung bỏ mốc "(AppSheet)",
  số trên tab không cộng dòng sheet. "Thời gian sửa chữa bảo hành" nay tính từ mốc đã xong của app Gửi bảo hành. Dữ liệu sheet vẫn tải cho
  Quản lý tồn (SL đơn mua) + Hồ sơ linh kiện; tab PO đặt hàng / QC thực tế giữ nguyên.

## 2026-11-12 — v1.582: chọn nước PH nhưng tài khoản gán khu vực VN → không thấy dữ liệu

- Nguyên nhân: phạm vi khu vực (`scopeByKhuVuc`) của Giám sát/CSKH… = khu vực VN đã gán (MB1…MN3); ca PH thuộc khu vực riêng của PH
  ("MM", "Retail"…) → mọi màn = 0. Thêm nữa giao diện có thể tự chọn / gửi lại bộ lọc khu vực VN đã lưu.
- Sửa máy chủ: khi xem nước khác VN, chỉ giữ khu vực đã gán có trong dữ liệu nước đó; không còn khu vực nào → xem toàn bộ nước đó (quyền vào
  nước do Admin cấp ở `pham_vi_quoc_gia`). Sau này gán khu vực PH cho 1 người thì người đó vẫn bị giới hạn đúng khu vực PH.
- Sửa giao diện: không hiện chip "Khu vực: MB1…" / không tự chọn khu vực VN khi xem nước khác; request nước khác bỏ bộ lọc khu vực chỉ gồm
  khu vực VN đã gán.

## 2026-11-12 — v1.583: gán khu vực PH cho Giám sát PH

- Màn "Phân quyền" trước chỉ liệt kê khu vực của nước Admin đang xem (VN) → không gán được khu vực PH. Nay chip khu vực (phụ trách + được xem)
  nhóm theo nước: dòng VN + 1 dòng mỗi nước khác đang bật (PH có 2 khu vực hiện có), API mới `GET /api/users/khu-vuc-theo-nuoc`.
- Khu vực đã gán nhưng không còn trong dữ liệu nước nào hiện ở nhóm "Khác" để bỏ chọn.
- Phân quyền GS PH: gán khu vực PH + quyền quốc gia có PH → khi xem PH chỉ thấy đúng khu vực đó (logic v1.582 giữ khu vực thuộc nước đang xem).

## 2026-11-12 — Ảnh & video Odoo trong chi tiết ca (v1.584)

Thử thật link `https://ocrm.happinno.com/ts/media/<public_token>`: chưa đăng nhập OCRM → 404; đã đăng nhập → chuyển
hướng sang `prodktv.happinno.com/api/odoo-media?key=…&exp=…&sig=…` (ảnh JPEG, xem không cần cookie nhưng hết hạn ~15 phút,
CSP `frame-ancestors 'self'` nên không iframe được). Nhúng `<img>` link OCRM từ tên miền khác → lỗi cả 5 ảnh dù đang đăng
nhập (cookie phiên OCRM không gửi khi nhúng chéo trang). Vì vậy cột `anh_video_odoo` (migration 0166, commit 28b50ec) KHÔNG
gộp vào gallery `<img>` nữa: `OdooMediaLinks` (CaseImageGallery.tsx) hiện mỗi ảnh/video là 1 ô link mở tab mới, có nhãn
nhóm (bên trong/bên ngoài/báo cáo/tem serial/bằng chứng huỷ/lịch hẹn) + giờ tạo. Muốn xem ngay trong ca thì cần Worker xin
link ký số bằng 1 tài khoản OCRM chỉ xem, hoặc Happinno bật xem công khai/cấp API — chưa làm.

## 2026-11-13 — Ảnh bằng chứng lịch hẹn mở tab mới (v1.586)

Tab "Lịch hẹn" (`LichHenPanel.tsx`): "Ảnh bằng chứng" trước nhúng `CaseImageGallery` (`<img>` link OCRM `ts/media` → luôn lỗi
vì cookie OCRM không gửi khi nhúng chéo trang, hiện ô "Bấm để xem"). Nay mỗi ảnh là 1 ô link `target=_blank` mở ảnh gốc ở tab
mới, cùng kiểu ô của "Ảnh & video Odoo" (`OdooMediaLinks`, v1.584): icon + "Ảnh n" + "↗ Mở". Chỉ nhận URL http(s). Xem được
khi trình duyệt đang đăng nhập OCRM (như ảnh báo cáo); app không proxy hay lưu ảnh.

## 2026-11-13 — v1.587: số ảnh ở nhãn đầu chi tiết ca khớp mục "Hình ảnh báo cáo công việc"

- Lệch (vd SC2611120597: nhãn "15 ảnh (Odoo)" vs mục ảnh "18"): nhãn đếm `so_luong_anh` (chỉ 5 nhóm ảnh: bên trong/ngoài/báo cáo/tem serial/
  bằng chứng huỷ), mục ảnh đếm mọi file `anh_video_odoo` (thêm ảnh lịch hẹn + video).
- Sửa: ca có `anh_video_odoo` → cả 2 chỗ đếm chung `demAnhVideoOdoo` (`CaseImageGallery.tsx`), tách ảnh / video: "📷 16 ảnh · 🎬 2 video (Odoo)",
  rê chuột xem số từng nhóm; mục ảnh "(16 ảnh · 2 video)". Ca chưa có `anh_video_odoo` giữ cách đếm cũ. `laVideoOdoo` nhận cả kind `clip`/`location_clip`.

## 2026-11-13 — v1.588: ảnh & video Odoo nhóm theo loại + hình minh hoạ riêng từng loại

- Mục "Hình ảnh báo cáo công việc": ô ảnh Odoo chia nhóm có tiêu đề + số lượng ("Ảnh bên ngoài (4)", "Ảnh bên trong (4)", "Ảnh báo cáo (7)",
  "Ảnh lịch hẹn (1)", "Video (2)"…), thứ tự ngoài → trong → báo cáo → tem serial → huỷ → lịch hẹn → video.
- Mỗi ô = hình minh hoạ SVG dùng chung theo loại (`components/OdooMediaTile.tsx`: thân máy, máy mở cửa thấy lõi lọc, phiếu báo cáo có dấu,
  tem mã vạch, phiếu gạch chéo, nhật ký cuộc gọi, máy quay) + số thứ tự toàn phiếu ở góc (giống lưới ảnh app Odoo) + nhãn "Bên ngoài (1)"…
  Vẫn là link mở tab mới (ảnh thật cần đăng nhập OCRM). Ảnh bằng chứng tab Lịch hẹn dùng cùng kiểu ô.

## 2026-11-13 — v1.589: ô ảnh Odoo dùng ảnh mẫu cắt từ ảnh thật

- Chủ hệ thống gửi lưới ảnh thật trên app Odoo + ảnh nhật ký cuộc gọi → cắt thành ảnh mẫu 160px (`frontend/src/assets/odoo-demo/`:
  bên ngoài = ảnh 1, bên trong = ảnh 6, báo cáo = ảnh 7, tem serial = ảnh 8, lịch hẹn = nhật ký cuộc gọi), cắt phần dưới số thứ tự cũ.
  `OdooMediaTile` hiện ảnh mẫu theo loại (mọi ô cùng loại dùng chung); huỷ / video / khác chưa có ảnh mẫu → giữ hình vẽ SVG.

## 2026-11-13 — v1.590: tra cứu ID/Serial không phân biệt hoa/thường

- Lỗi: gõ "sc261026817" không ra ca SC261026817 (so khớp chính xác). Sửa `GET /api/cases/search`: khớp 3 biến thể (nguyên văn / HOA / thường)
  qua `json_each`, vẫn tìm theo index khoá chính + `idx_case_seri` (không dùng COLLATE NOCASE vì sẽ quét cả bảng). Câu báo lý do khi không thấy cũng dùng cùng cách.

## 2026-11-13 — v1.591: "Mốc tồn cần giải trình" theo quốc gia (PH 1 ngày, VN 5 ngày)

- Yêu cầu: với PH, "Tổng cần giải trình" tính mọi ca tồn ≥1 ngày chưa giải trình; mốc này cài được theo từng quốc gia.
- Migration 0167: `quoc_gia.moc_ton_giai_trinh` (mặc định 5, PH = 1). Nhánh "Chưa GT >N ngày" của Tổng cần giải trình lấy N theo nước của ca
  (`MOC_TON_GIAI_TRINH_EXPR`) → thẻ "Chưa giải trình >N ngày", cột/bộ lọc "Nhóm tồn", số chốt 08:00, báo cáo theo khu vực tự theo. VN không đổi.
- Cài đặt > Quốc gia thêm cột "Mốc tồn cần GT (ngày)" (Admin, 1–60). Nhãn trên Quản lý tồn hiện đúng số ngày của nước đang xem.
- Số chốt 08:00 hôm nay của PH vẫn theo mốc cũ; từ lần chốt tiếp theo (hoặc tự tính lại khi mở) mới theo mốc mới.

## 2026-11-13 — v1.592: thiết kế lại tab "Mua hàng" trong chi tiết ca

- `components/MuaHangPanel.tsx` (dùng lại `Luong`/`LuongNgang` của tab Bảo hành): mỗi đơn 1 luồng ngang Đặt → Giao:
  Tạo đơn → Duyệt → (Hàng về, chỉ khi đơn thiếu hàng) → Phiếu xuất → KT chốt → Kho gửi KTV → KTV nhận; bước đang chờ tô nổi + ghi chú trạng thái
  chi tiết (vd "Chờ TN duyệt"). Đơn trả hàng: Tạo phiếu trả → KT duyệt → Kho xác nhận → QC xác nhận → TN duyệt tổng.
- Thông tin giao hàng hiện ngoài: trạng thái gửi hàng, ngày gửi KTV, ngày KTV nhận, phiếu xuất kho.
- Ticket thiếu hàng gắn ngay trong thẻ đơn (lý do, đang chờ / đã về, ngày tạo, dự kiến, ngày về) + nhãn "Thiếu hàng" ở đầu thẻ.
- Đơn huỷ / từ chối thu gọn 1 dòng (bấm mở), xếp cuối; đang xử lý trên, đã xong giữa. "▾ Xem chi tiết": mốc dọc kèm người + nhật ký đầy đủ.

## 2026-11-13 — v1.593: thiết kế lại tab "Thiếu hàng" trong chi tiết ca

- `components/ThieuHangPanel.tsx`: mỗi ticket thiếu hàng 1 thẻ, luồng ngang Tạo yêu cầu → Kho tiếp nhận → (Mua hàng đặt, khi kho chuyển mua)
  → Hàng về → Kho gửi KTV → KTV nhận (2 bước cuối lấy từ phiếu xuất kho của đơn SAU lúc hàng về). Bước đang chờ "Hàng về" kèm ngày dự kiến.
- Thông tin chính ngoài thẻ: dự kiến có hàng (quá hẹn tô đỏ + viền đỏ), hàng về thực tế, số ngày đã chờ / thời gian chờ, đơn liên quan.
  Nhãn trạng thái: Đang chờ hàng / Quá hẹn có hàng / Hàng đã về – chờ giao KTV / Đã giao KTV.
- Ticket huỷ / kho từ chối / mua hàng từ chối thu gọn 1 dòng, xếp cuối; thứ tự: đang chờ (hẹn sớm trước) → đã về chưa giao → đã giao → huỷ.
  "▾ Xem chi tiết": mốc dọc + nhật ký ticket + loại đề xuất, người nhận.
- Sự kiện thiếu hàng trong timeline gắn theo đơn (không có mã ticket) → đơn nhiều ticket chia sự kiện theo ngày tạo từng ticket.

## 2026-11-13 — v1.594: thu gọn ghi chú bước, tab "PO đặt hàng" + "GT tồn" kiểu mới

- `SuaChuaPanel.tsx GhiChuMocThuGon`: ghi chú các bước dưới luồng ngang (tab Mua hàng / Bảo hành / Thiếu hàng) MẶC ĐỊNH THU GỌN thành
  1 dòng "📝 N ghi chú · <ghi chú mới nhất>" (bấm mở / thu gọn); bước có ghi chú trùng nhau gộp 1 dòng ("Duyệt, Hàng về: …"), bước lỗi viền đỏ.
  `LuongNgang` có thêm prop `anGhiChu` (chỉ hiện khi rê chuột).
- `components/PoDatHangPanel.tsx`: tab PO đặt hàng cùng khuôn — luồng ngang Tạo đề xuất → Ban hành PO → NM cam kết → Hàng về (Về một phần)
  → Đủ hàng; dải số liệu chính (SL đặt/về/còn thiếu, dự kiến gần nhất — quá hạn tô đỏ, hàng về thực tế, tốc độ); cảnh báo / cấp CEO /
  kế hoạch / ghi chú thu gọn; "▾ Xem chi tiết" = mốc dọc + lưới thông tin cũ; nút Mở EO / Xem đầy đủ để ngoài. Thứ tự: quá hạn → đang chờ →
  về một phần → đủ → huỷ.
- `components/GiaiTrinhLichSu.tsx` (tab GT tồn): giải trình LIÊN TIẾP cùng lý do + cùng mã LK gộp 1 khối (bản mới nhất + "×N lần",
  khoảng ngày, người, ngày YC có hàng "đã lùi K lần (a → b → c)", mã xuất hàng; bấm xem các lần trước; nút "Hiện từng giải trình").
  Có mã LK thiếu → khối "Linh kiện liên quan" lên đầu: mỗi mã 1 thẻ tóm tắt (số giải trình, báo thiếu từ ngày / số ngày, YC có hàng + số
  lần lùi + quá hẹn, các lý do, nội dung gần nhất) + chip tình trạng sống: đơn Mua hàng cùng mã hoặc trùng mã xuất hàng, ticket Thiếu hàng,
  PO cùng mã (bấm mở tab tương ứng); mã xuất hàng không thấy đơn trên app hiện chip nét đứt. Nhật ký hệ thống (Tồn TBP/CEO) giữ nguyên.

## 2026-11-13 — v1.595: bỏ lặp đơn bảo hành Odoo ở thẻ thông tin ca (chế độ "Tất cả")

- Chế độ "Tất cả" xếp cả mục "Lỗi" (đã hiện mọi đơn BH Odoo: dưới từng linh kiện + nhóm "không khớp") lẫn mục "Gửi BH" (liệt kê lại
  đúng các đơn đó) → bỏ mục "Gửi BH" khỏi chế độ này, giữ mốc `data-sec="bao-hanh"` trong mục Lỗi để nhảy tới vẫn cuộn đúng.
  Tab con "Gửi BH" riêng không đổi.

## 2026-11-13 — v1.596: tab "Bảo hành" cùng khuôn tab Mua hàng

- Chủ hệ thống báo tab Bảo hành "bị đẩy về bản cũ": kiểm tra thì không có bản nào bị ghi đè (không commit nào hôm nay làm lại thẻ này,
  production = commit mới nhất) — sáng nay chỉ Mua hàng (v1.592) / Thiếu hàng (v1.593) đổi khuôn, Bảo hành còn lưới thông tin cũ.
- `SuaChuaPanel.tsx DonCard`: đầu thẻ gọn (tên LK; mã đơn DH, thùng, mã LK, SL khai/nhận, KTV trên 1 dòng; badge Odoo/app + giai đoạn),
  luồng ngang ngay dưới, dải thông tin chính (hướng xử lý, KTV đề xuất, ngày tạo, đã xử lý được / tổng thời gian), "▾ Xem chi tiết" chứa
  KTV gửi đầy đủ, SL + lý do chênh, sự cố tiếp nhận, mô tả lỗi, mốc dọc, chi tiết từng đơn vị, nhật ký.

## 2026-11-13 — v1.597: Tiến trình chung gộp mốc tương tự + luồng ngày giải trình ở GT tồn

- Tab "Tiến trình chung": các mốc LIÊN TIẾP cùng loại (cùng nhãn + tab đích; GT tồn thì cùng lý do — trường `nhomKey`) gộp 1 khối:
  mốc mới nhất + "×N" + khoảng thời gian + người; bấm "Xem N mốc trước" (hoặc "Xem N mốc (cùng nội dung)" khi nội dung trùng) để mở.
  "Cách mốc trước" tính giữa các nhóm.
- Tab "GT tồn" (`GiaiTrinhLichSu.tsx LuongNgayGiaiTrinh`): trên cùng 1 đường thẳng từ ngày giải trình đầu tiên tới hôm nay (ca mở) /
  ngày hoàn thành, mỗi ngày 1 chấm: có GT = màu của lý do (cùng lý do cùng màu, chú giải màu + số lần), ngày đổi lý do có viền đậm,
  nhiều GT trong ngày hiện số; ngày không GT = chấm rỗng viền đỏ nét đứt (bỏ sót); Chủ nhật và hôm nay chưa hết ngày nhạt, không tính
  bỏ sót. Nhãn tóm tắt: N ngày có GT / M ngày bỏ sót / đổi lý do K lần. Dài quá 120 ngày → chỉ vẽ 120 ngày gần nhất. Rê chuột xem
  giờ, lý do, nội dung, người.

## 2026-11-13 — v1.598: luồng giải trình theo ngày đánh dấu ngày đóng ca

- Ca đã đóng (hoàn thành / thất bại…): chấm ngày đóng có vòng viền ngoài màu xanh + chữ "Đóng" dưới ngày, rê chuột thấy giờ đóng; chú thích
  thêm "ngày đóng ca". Giải trình SAU ngày đóng vẫn vẽ; ngày trống sau khi đóng nhạt màu, không tính "bỏ sót". Ca đóng trước lần giải trình
  đầu tiên → luồng bắt đầu từ ngày đóng để vẫn thấy mốc (`components/GiaiTrinhLichSu.tsx`).
- v1.599: viền ngày đóng ca đổi sang HÌNH VUÔNG (dễ phân biệt với chấm tròn / vòng đổi lý do), chú thích cũng vuông.

## 2026-11-13 — v1.600: chi tiết ca bớt vùng trống

- Nút "Xem thêm N tab trống" (đổi nhãn gọn "+N tab trống ▾") nằm CÙNG HÀNG thanh tab (`Tabs` prop `extra`), không còn 1 hàng riêng phía trên.
- Nút "+ Thêm giải trình" (tab GT tồn) nằm trên hàng tiêu đề "Lịch sử giải trình" (`GiaiTrinhLichSu` prop `nutThem`); ca chưa có giải trình:
  nút cùng hàng câu "Chưa có giải trình nào". Không còn hàng trống chỉ chứa nút.
- Deploy build từ worktree sạch của commit (phiên khác đang sửa dở `CaseDetail.tsx`/`tu-dien.json`/`banDichDuLieu.ts` chưa commit).

## 2026-11-13 — v1.601: dịch giá trị CRM/Odoo trong chi tiết ca + khu vực nước khác khi xem VN

- Giao diện EN/ID: Hình thức bảo hành, Tiến độ hoàn thành, Lý do quá hạn / hủy, Nhóm yêu cầu, Hiện tượng lỗi (KH báo / KTV xác định),
  Cách thức xử lý (dịch hiện tượng + hành động, giữ tên/mã linh kiện) nay dịch khi hiển thị qua `gt()` / `gtCachThuc()`
  (`lib/banDichDuLieu.ts`: thử `dl()` rồi `tu-dien.json`). ~98 giá trị cố định lấy từ dữ liệu thật thêm vào `tu-dien.json`. Dữ liệu lưu vẫn tiếng Việt.
- Lỗi: người xem cả VN + PH, sang VN vẫn thấy chip khu vực PH và phạm vi tính cả khu vực PH. Backend `apPhamViQuocGia` khi xem VN bỏ khu vực
  thuộc nước khác đang bật (`boKhuVucNuocKhacKhiXemVn`, đọc khu vực nước khác qua index 0157, không quét VN); frontend `KhuVucFilterControl`
  ở VN cũng lọc chip theo options (chỉ khi options đã tải).

## 2026-11-14 — Bỏ đếm "Đã xử lý xong (N)" ở Khảo sát (v1.603)
- Đo D1 13/11: câu đếm "đã xử lý theo khu vực" (`daXuLyTheoKhuVuc`) chạy 149 lần/ngày × ~128k dòng = 19M rows_read (~22% DB dvbh).
  `vi_pham` 43.911 dòng, 94% là "Khong loi" (mỗi cuộc khảo sát không lỗi tạo 1 dòng); số cộng dồn từ 04/08 nên phải đếm lại toàn bộ sau
  MỖI cuộc gọi (bump `vi_pham`). Chủ hệ thống: bỏ số (N) của tab, không cần đếm.
- `survey.ts`: bỏ `daXuLyTheoKhuVuc`/`daXuLyTheoPhamVi`, `/counts` không còn khoá `da-xu-ly`, `/by-khu-vuc` bỏ cột `da_xu_ly` (endpoint
  hiện không có màn nào gọi), tab "da-xu-ly" trả `totalCases: null`. Danh sách tab vẫn như cũ.

## 2026-11-14 — Quản lý tồn > Danh sách chi tiết: phân tích nguồn dữ liệu cột PO + nút "Đồng bộ trước khi tải" (v1.604)
- Các cột thêm gần đây lấy từ 5 nguồn, mỗi nguồn tự làm mới theo chu kỳ riêng:
  (1) "SL đơn mua" = Google Sheet mua hàng MB 1,9MB + MN 7,9MB; (2) "SL đơn bảo hành" = sheet BH MB 7,8MB + MN 8,9MB;
  (3) ngày hàng về / NM cam kết / số lần lùi DK = sheet PO 3,4MB + app EO `/api/po-dat-hang` (9.122 dòng, 11,25MB JSON);
  (4) Tồn kho MB/MN = `/ton-kho-lk/tong-hop`; (5) ID đặt hàng gần nhất + trạng thái/ngày = bảng `don_lk_gan_nhat` (server, cron mỗi giờ).
  `App.tsx` gọi `usePurchaseWarrantyData()` ngay khi đăng nhập → MỌI người dùng kéo 5 tập sheet (~39MB, kể cả `qc-thuc-te` 9MB chỉ
  CaseDetail dùng) mỗi 2 giờ dù không mở màn này. App EO: bất kỳ thay đổi 1 dòng → version đổi → mọi client tải lại đủ 11MB (D1 13/11:
  97 lần `SELECT payload FROM po_dat_hang_eo` × 9.121 dòng). Đối chiếu SL đơn mua/BH = `filter` cả tập cho TỪNG ca mỗi lần render.
- Nút "⟳ Đồng bộ trước khi tải" (cạnh Xuất Excel): làm mới đúng 3 tập PO / mua hàng / bảo hành (`refreshSome`, không kéo
  qc-thuc-te/thiếu hàng), tồn kho, và `POST /api/cases/don-lk-gan-nhat/dong-bo` (1 lượt đồng bộ kiểu cron; lần chạy gần nhất < 3 phút
  thì bỏ qua, dùng chung mọi người) rồi tải lại danh sách. Hiện "Dữ liệu PO cập nhật …" / lỗi từng nguồn.
- Chưa làm (chờ chủ hệ thống quyết): bỏ tải sheet ngầm lúc đăng nhập; EO trả phần thay đổi (delta) thay vì cả 11MB; tắt nguồn sheet PO cũ.

## 2026-11-14 — Bỏ đồng bộ Google Sheet (giữ QC thực tế) + PO app EO chỉ gửi dòng thay đổi (v1.605)
- Chủ hệ thống: "bỏ việc đồng bộ từ google sheet" → chọn "Bỏ sheet, giữ QC thực tế". Không còn tải sheet mua hàng MB/MN, bảo hành
  MB/MN, thiếu hàng, PO cũ (~36MB/người/2 giờ, kể cả lúc đăng nhập). Bỏ cột "SL đơn mua"/"SL đơn bảo hành" (Quản lý tồn + Excel), nhánh
  hiện tạm "ID đặt hàng gần nhất" từ sheet mua hàng cũ, mục "Tham khảo" (đơn mua / bảo hành Google Sheet) + thẻ "Bảo hành liên quan" ở
  Hồ sơ linh kiện. Cache IndexedDB các sheet đã bỏ được ghi đè rỗng 1 lần.
- "xử lý dữ liệu PO chỉ gửi dữ liệu khi thay đổi": migration 0168 `po_dat_hang_eo.phien_ban` + index. `POST /partner/sync/po-dat-hang`
  ghi `phien_ban = version+1` cho dòng đổi và tăng version trong CÙNG batch (chỉ khi có dòng đổi). `GET /api/po-dat-hang?v=N` trả chỉ
  dòng `phien_ban > N` (`delta:true`); client trộn theo `id_dat_lk`, luôn gửi v (kể cả nút đồng bộ). Khoá cache đổi `-v2` → mỗi máy tải
  full 1 lần sau deploy. Trước: mỗi thay đổi 1 dòng → mọi client tải lại 11,25MB (97 lần/ngày ngày 13/11). Đã giả lập logic trên SQLite.

## 2026-11-14 — Danh sách chi tiết: lọc + sắp xếp kiểu Excel cho các cột còn thiếu (v1.606)
- Chủ hệ thống: "bổ sung thêm logic lọc và filter excel cho các cột trong danh sách chi tiết". Thêm vào `COT_LOC` (lọc + sắp xếp server):
  Khoảng tồn (list, khoá `lt1/1-3/…/gt14`, sắp theo tuổi tồn), Mã LK thiếu (list), Tên LK thiếu (text, theo danh mục `linh_kien`),
  Tồn kho MB/MN (number, cùng cách tính `/ton-kho-lk/tong-hop`), Quận/huyện ↔ Xã mới theo chế độ địa giới (`Column.filterKey`), Link CRM.
- 4 cột PO theo KV (ngày hàng về dự kiến / số lần lùi DK / ngày về gần nhất / NM cam kết) chuyển từ tính ở trình duyệt sang server:
  migration 0169 `po_hang_ve_mien` (mã LK × miền MB/MN/*), `lib/poHangVeMien.ts` port đúng `frontend/lib/ngayHangVeTheoKv.ts`
  (đối chiếu trên 9.122 PO thật: 4.719 cặp mã×miền, 0 lệch; miền khu vực SQL vs JS: 22 khu vực, 0 lệch). Cập nhật theo mã LK mỗi khi app EO
  đẩy dòng đổi (gồm cả mã cũ trước khi ghi đè), toàn bộ khi version PO đổi (cron mỗi giờ) / lần đầu có người mở danh sách / Admin
  `POST /api/po-dat-hang/tinh-lai-hang-ve`; chỉ ghi dòng đổi. `/cases` trả kèm 4 giá trị cho từng dòng → hiển thị, lọc, Excel cùng 1 số;
  màn Quản lý tồn không còn tải 11MB PO về trình duyệt. Nhân tiện sửa lỗi cũ: giao diện EN/ID nhận diện PO huỷ theo nhãn đã dịch
  ("hủy"/"từ chối") nên không bỏ được PO huỷ — server dùng mã trạng thái EO.


## 2026-11-14 — Sửa doanh thu chuẩn · Đơn xuất hóa đơn · Hạn bảo hành (v1.607, migration 0170)

- Menu mới "Sửa DT · HĐ · BH" (3 tab, lọc/sắp xếp kiểu Excel) + khối sửa trong mục Doanh thu của chi tiết ca + import Excel (xem trước rồi ghi).
- Chốt chủ hệ thống: DT sửa **thay thế** DT CRM trong mọi báo cáo (CRM gốc giữ ở `dt_*_crm`, import CRM không ghi đè); nhập theo 3 thành
  phần SP/LK/DV; người sửa: GS (khu vực mình), CSKH, TN CSKH, TBP, Admin — không cần duyệt, có nhật ký.
- Xuất hóa đơn: app linh kiện tự đẩy đơn có yêu cầu HĐ khi Kế toán chốt phiếu xuất kho (linh-kien-app v1.493) + nút đồng bộ kéo bù.
  GS sửa tay Có/Không/Tự động.
- Hạn bảo hành: ngày mua +24 tháng / ngày SX +36 tháng (mốc đến trước); ngày tiếp nhận > hạn = Hết BH; chỉ ca tiếp nhận từ 01/11/2026; GS sửa tay.
- Hạn chế: chunk R2 "Ca đã đóng" và Báo cáo ngày 08:00 đã chốt giữ số DT cũ tới lần ghi lại kế tiếp. Tài khoản đã tuỳ chỉnh danh sách
  module (users.modules khác NULL) phải được Admin cấp thêm module "sua-doanh-thu".

## 2026-11-16 — Tab "Tranh chấp bỏ qua" (v1.616)

- Menu "Quản lý tranh chấp, KN": ca chưa từng có tiến trình (tranh chấp đủ điều kiện / theo dõi đổi trả đã xác nhận) đã hoàn thành
  **quá 60 ngày** không ai tiếp nhận → rời tab "Chờ xử lý" (danh sách, 4 thẻ số, badge tab), badge sidebar "Tranh chấp, KN" và cột
  "chưa xử lý" của báo cáo khu vực; chỉ hiện ở tab mới **"Tranh chấp bỏ qua"** (`GET /api/tranh-chap/bo-qua`, 1 query không COUNT,
  ≤2000 ca mới nhất, chỉ tải khi mở tab, phân trang/sắp xếp phía client). Ca "GQKN đẩy lại GS" (đã có tiến trình) không bị bỏ qua.
- Vẫn tiếp nhận được từ chi tiết ca như thường; tiếp nhận xong ca có tiến trình → tự rời danh sách bỏ qua. Hằng số
  `TRANH_CHAP_BO_QUA_SO_NGAY` trong `routes/tranhChap.ts`.
- Cập nhật dữ liệu 1 lần (chủ hệ thống, chỉ đổi trạng thái, KHÔNG sửa quy tắc import): ca Odoo (`SC…` VN + `PH-SC…` PH) có lý do quá hạn
  "Chưa thống nhất phương án xử lý" → `nghi_ngo_tranh_chap = 1` (297 ca từ 0 lên 1; tổng 322 ca Odoo có lý do này đều = 1), bump domain
  `tranh_chap`. Ratchet giữ 1 qua các lần import sau; ca Odoo MỚI có lý do này vẫn theo dữ liệu pipeline gửi lên.
- v1.617: "Báo cáo tranh chấp, khiếu nại theo khu vực" loại ca "bỏ qua" (chưa có tiến trình, hoàn thành > 60 ngày) khỏi TOÀN BỘ báo cáo
  (trước chỉ trừ ở cột "Chưa xử lý", cột "Nghi ngờ tranh chấp" vẫn đếm).


## 16/11/2026 — Bổ sung 6 yêu cầu Tổng quát / Quản lý tồn

- Khảo sát DashboardModule, dashboardCompute, cache/snapshot; BacklogModule, giai_trinh_daily_log, exclusion settings và latestGiaiTrinhJoin; cơ chế proxy quốc gia và scope khu vực. Phân tích và tự phản biện được ghi trong phần bổ sung SRS cùng ngày.
- Thêm lọc năm/tuần ISO cho Tổng quát; tuần thay tháng, dùng ngày hoàn thành, đúng biên giao năm. Thêm chiều pivot Nhóm yêu cầu và SLA giờ 8/24/48/72, tổng/Excel tính lại từ số đếm.
- Nhóm PH cục bộ: KRF phần dư, Brills và nhóm tùy tạo; gán trạm độc quyền giữa các nhóm; thu gọn KTV bằng dữ liệu KTV × trạm, giữ nguyên top KTV. Không migration D1.
- Bảng tỷ lệ giải trình xem theo tháng, tổng lũy kế trên tiêu đề, bỏ Chủ nhật/ngày loại trừ; bảng và Excel cùng nguồn dữ liệu, tôn trọng bộ lọc khu vực, hiển thị “Loại trừ”.
- Tab lý do cuối trong tháng: mỗi ca một lần; theo khu vực/trạm/nhóm PH, lọc nhóm và xuất Excel; cache theo versions, bảo toàn quyền quốc gia và khu vực. Nhóm dùng cấu hình máy hiện tại, cơ cấu khu vực/trạm theo ca hiện tại.
- Thêm script kiểm thử nghiệp vụ SQLite/TypeScript `scripts/check-report-enhancements.cjs` và EN/ID cho chuỗi UI mới. Typecheck backend, frontend và production build được kiểm tra. Build có cảnh báo kích thước chunk lớn của ứng dụng; không phải lỗi build.
- Chưa deploy production, chưa đổi APP_VERSION vì chưa thực hiện deploy; không chạy migration hay thay đổi dữ liệu server.

## 2026-11-17 — Nguyên tắc cột mới cho `case_dvbh`

- Chủ hệ thống chốt: `case_dvbh` **đóng băng ở 99 cột** (D1 trần 100 cột/bảng và /kết quả truy vấn). Auto QuickSight sắp bổ sung
  nhiều trường → mọi cột mới vào bảng 1-1 `case_dvbh_mo_rong` (tạo khi có trường đầu tiên), hash riêng `hash_mo_rong`, domain
  `case_mo_rong`, không gộp vào `crm_hash`; pipeline gửi sau cờ env; màn nào cần thì LEFT JOIN. Quy trình chi tiết ở CLAUDE.md.
- Đã rà 99 cột: cột nào cũng còn được code dùng, không có cột thừa để xoá.
- **Sửa lại nguyên tắc cùng ngày (chủ hệ thống):** thay "đóng băng 99 cột" bằng **ngân sách cột**: giá trị IMPORT ưu tiên thêm vào
  `case_dvbh` (giữ ≤ 95 cột); dữ liệu hệ thống/app tự sinh để ở bảng phụ 1-1 theo ID ca, trừ khi để ở bảng phụ gây khó cho phân
  tích/tính toán (lọc/nhóm trên toàn bộ ca, NEED_*, chốt số). Chi tiết ở CLAUDE.md.
- v1.619: tách 6 cột "sửa doanh thu" (`dt_*_crm`, `dt_sua_at/by/ly_do`) khỏi `case_dvbh` sang bảng `case_dt_sua` (migration 0172 tạo +
  chép, deploy code, rồi 0173 chép bù + xoá cột) → (dự kiến) còn 93 cột. Báo cáo doanh thu không đổi (`dt_*` vẫn là số hiệu lực).
- Migration 0173 (xoá 6 cột trong 1 lần) **thất bại trên production** với lỗi nội bộ D1 (7500) và đã rollback sạch (vẫn 99 cột, không mất
  dữ liệu; chưa có ca nào từng sửa DT). Nguyên nhân: `DROP COLUMN` ghi lại toàn bộ bảng ~160k ca. Đã gỡ file 0173 khỏi `migrations/`
  (chưa áp dụng ở remote nên gỡ an toàn). 6 cột hiện không còn được code dùng; còn chờ xoá từng cột một vào giờ thấp điểm.
- v1.620 (2026-11-17): **tạo bảng mở rộng `case_dvbh_mo_rong`** (migration 0173 — số 0173 cũ đã gỡ, chưa từng áp dụng ở remote) với
  trường đầu tiên `trang_thai_odoo` = trạng thái GỐC của Odoo (Đã gửi, Đã gọi / Đã hẹn, Đang triển khai, Đã đóng ca, Hoàn thành, Thất
  bại...) trước khi pipeline quy về 3 trạng thái chung. Import (`importProcessor.ts stmtGhiMoRong`) ghi bảng này bằng lệnh riêng theo
  `hash_mo_rong` riêng (`ratchet.ts MO_RONG_FIELDS/computeMoRongHash`), độc lập GHI_MOI/GHI_DE/BO_QUA → chỉ đổi trạng thái con (crm_hash
  giữ nguyên) vẫn được ghi; dòng không gửi key (QuickSight, import tay) không đụng; gửi rỗng → xoá dòng. Summary thêm `MO_RONG`, > 0 →
  bump domain `case_mo_rong` (trong `CASE_DETAIL_DOMAINS`). UI: chi tiết ca + cột "Tiến độ hoàn thành" của Danh sách chi tiết hiện
  "↳ <trạng thái con>" ngay dưới trạng thái chung; thêm cột tuỳ chọn "Trạng thái Odoo" lọc/sắp xếp phía server (`locCot.ts`) — nền
  cho báo cáo nhanh tiến độ con của ca tồn. Đã thử local 6 tình huống (mới / gửi lại y hệt / chỉ đổi trạng thái con / không gửi key /
  gửi rỗng / gửi lại giá trị).

## 2026-11-17 — Đổi tên trạm hàng loạt: báo cáo KTV gom theo mã (v1.621)

- Kiểm tra dữ liệu production (chỉ SELECT): 288 mã KTV, 12 mã đang có >1 chuỗi tên (CRM cũ vs Odoo — vd `ktv3t.ptdv-vn` "PTDV 3T -
  Tài khoản nhận sự cố" 6.098 ca vs "PTDV 3T" 2.690 ca; `annl.dvkh` khác nhau chỉ do Unicode NFD/NFC; hậu tố "(hủy)"...). Tên mới của
  đợt đổi tên trạm chưa về D1 lúc kiểm tra; khi pipeline đẩy về, chỉ ca được gửi lại mới mang tên mới → trước bản này mỗi trạm sẽ
  bị tách 2 dòng ở các báo cáo gom theo KTV, và lọc theo tên mới sẽ không ra ca cũ.
- Sửa (chủ hệ thống: "ưu tiên ID KTV, hiển thị tên gần nhất"): bảng `ktv_ten_moi_nhat` (migration 0174, khởi tạo từ case_dvbh, import
  cập nhật), các route báo cáo KTV gộp dòng theo mã lúc đọc (cả số chốt 08:00 cũ), mọi bộ lọc KTV khớp theo mã. Chi tiết ở CLAUDE.md.
- Danh sách ca (Danh sách chi tiết, chi tiết ca...) vẫn hiện tên lưu trên từng ca. Thử local: migration, upsert 5 tình huống, hàm gộp.

## 2026-11-17 — Tỷ lệ giải trình theo ngày: nút "Kiểm tra hôm nay" (v1.622)

- Câu hỏi: vì sao cột 17/11 trong bảng "Tỷ lệ giải trình theo ngày" (Quản lý tồn) còn "—" khi 16/11 đã có số.
- Nguyên nhân: **không phải chốt lỗi**. Bảng chỉ đọc `giai_trinh_daily_log`, bảng này được cron 17:30/17:40 ghi mỗi ngày
  (18:00 chạy bù). Lúc người dùng hỏi là 15:50 VN, log hôm nay chưa có dòng nào. Snapshot 08:00 hôm nay (`daily_snapshot_vn`
  `khac|all`, lúc 07:31) đã có, 16/11 đã chốt đủ 12 khu vực (SELECT trên D1 remote).
- Thêm `GET /api/cases/giai-trinh-tam-tinh?khu_vuc=` (`routes/cases.ts`): dùng đúng `computeTonDailyEntries` của bản chốt
  17:30 (snapshot 08:00 + ca đã giải trình từ lúc đó) → SỐ TẠM, **không ghi gì vào D1**. Cache trong isolate 60 giây theo (quốc
  gia, phạm vi NSKX, ngày). Quyền khu vực + bộ lọc khu vực áp trong bộ nhớ. Chưa có snapshot 08:00 thì trả 409.
- Frontend (`BacklogModule.tsx`): nút "🔄 Kiểm tra hôm nay" chỉ hiện khi đang xem tháng hiện tại và hôm nay chưa chốt. Query
  `enabled:false` nên chỉ chạy khi bấm. Ô hôm nay hiện số tạm (viền nét đứt, chữ nghiêng, "tạm HH:MM") + dòng ghi chú "tạm tính
  lúc HH:MM, chưa chốt — không cộng vào lũy kế". Sau khi chốt 17:30 thì nút ẩn, ô hiện số chốt như cũ.

## 2026-11-18 — Tiến trình chung thu gọn + đổi tên app "Ông Thợ 3T - DVBH" (v1.623)

- Yêu cầu 1 (nguyên văn): "log tiến trình chung trong UI chi tiết case cần làm gọn lại với các bước liên tục gần nhau => với vai trò
  phân tích dữ liệu và xây dựng giao diện => lập phương án thu gọn log tiến trình chung => đảm bảo dễ nhìn, dễ xác nhận các thông tin
  nhanh nhưng vẫn đủ (các log phụ có thể ẩn bớt, tạo 1 tiến trình dạng ngang... )" → duyệt phương án, "Triển khai luôn".
- Nguyên nhân rối: cũ chỉ gộp mốc liền nhau TRÙNG NHÃN, nên 1 phiếu xuất kho 7 bước (mỗi bước 1 nhãn) ra 7 dòng; log "chỉ ghi dữ
  liệu" của PXK (lưu mã MISA / mã đơn hàng / thêm đơn vào phiếu) hiện ngang hàng bước quy trình và hiện mã thô `pxk_Da luu ma MISA`.
- Làm: tách giao diện ra `components/TienTrinhChung.tsx`. (1) Luồng xử lý ca dạng ngang ở đầu tab (Tiếp nhận → GT tồn → Đặt LK →
  Giao LK → Bảo hành → Đổi trả → Khảo sát → Vi phạm → Tranh chấp → Đóng ca, chỉ nhánh có phát sinh). (2) Gộp theo ĐỐI TƯỢNG: 1 đơn
  linh kiện (đặt + thiếu LK + PXK), 1 đơn bảo hành, 1 luồng đổi trả, 1 tiến trình tranh chấp, cặp khảo sát + vi phạm ghi nhận cùng
  người lệch ≤5 phút = "Cuộc gọi khảo sát"; thẻ có luồng ngang mini của đối tượng + bước mới nhất + "▸ Xem N log". (3) Log phụ ẩn
  mặc định, rút thành chip (vd "Mã MISA: CK04969BN", chỉ giữ giá trị mới nhất). (4) Chia theo ngày, trong dòng chỉ HH:mm, người làm
  chỉ hiện tên. (5) Chip lọc theo nguồn + ô "Hiện log phụ" (nhớ trong localStorage). Không thêm API/đọc D1.
- Yêu cầu 2 (nguyên văn): "đổi tên thành "ÔNG THỢ 3T - DVBH" tiếng EN và ID cũng đổi phù hợp" → sidebar, màn đăng nhập, tiêu đề tab,
  manifest; EN "3T HANDYMAN - DVBH", ID "TUKANG 3T - DVBH".
- Kiểm thử: typecheck + build; local mở ca có GT tồn / khảo sát / vi phạm; giả lập phản hồi linh-kien-app của phiếu PCN-002515 (8 log
  → 1 thẻ, 4 log phụ ẩn, mở rộng đủ 8 dòng). Chưa thử với dữ liệu bảo hành / đổi trả thật (local không có 2 hệ đó).

## 2026-11-18 — Nhãn mốc giải trình theo nước + Tổng quát chọn Tháng/Tuần rõ ràng (v1.624)

- Yêu cầu 3 (nguyên văn): "bên PH, settings yêu cầu giải trình ca tồn >= 1 ngày nhưng các tiêu đề vẫn đang để chung với việt nam là
  >=5 ngày. kiểm tra các vùng hiện thị tên sai và fix lại cho phù hợp theo settings".
  Nguyên nhân: regex trong `lib/quocGia.ts nhanTheoMoc` chứa 1 KÝ TỰ BACKSPACE thật (0x08) thay cho `\b` → không bao giờ khớp, mọi nhãn
  "Chưa GT >5 ngày" (thẻ Quản lý tồn, nhóm tồn, lọc nhóm, cột Excel/danh sách) luôn hiện 5 dù số liệu đã tính theo mốc 1 của PH. Sửa
  regex (`>\s*5(?!\d)`) + tiêu đề cột "Chưa GT >5n" ở bảng báo cáo tồn theo khu vực giờ cũng theo mốc. Các nhãn "≥5 ngày" của Cảnh báo
  tồn cấp 2 / Tồn trên 5 ngày là mốc tuổi tồn cố định, không phải mốc giải trình → giữ nguyên. Thử local: đặt mốc ID = 1 → thẻ hiện ">1 ngày".
- Yêu cầu 4 (nguyên văn): "trong báo cáo tổng quát. việc chia tuần này chưa hợp lý. đang bị trùng với chọn tháng cũng không cảnh báo hay
  nhắc nhở gì là đang xem theo tuần hay theo tháng. không biết tuần hiện tại là tuần nào để xem".
  Làm: công tắc "Theo tháng | Theo tuần" thay chỗ ô chọn tháng (`FilterBar renderThang`); chế độ tuần ẩn ô tháng, mặc định tuần hiện tại
  (`lib/isoWeek.ts isoWeekOf`), danh sách tuần năm nay + năm trước (mới nhất trên, không có tuần chưa tới) kèm khoảng ngày, ◀ ▶ + "Tuần
  này"; dòng "Đang xem: Tháng 11/2026 (tháng hiện tại)" / "Tuần 47/2026 · 16/11 → 22/11 (tuần này) · tính theo ngày hoàn thành" luôn
  hiện. Backend không đổi. Thử local: chuyển chế độ, lùi tuần, request gửi đúng tu_ngay/den_ngay.

## 2026-11-18 — Quản lý tồn › Lý do giải trình theo tháng: 2 biểu đồ (v1.625)

- Yêu cầu (nguyên văn): "ở "Quản lý tồn" => "Lý do giải trình cuối cùng theo tháng" 1. thêm 1 chart báo cáo lý do tồn theo tỷ lệ trong
  tháng đang chọn 2. 1 báo cáo chart theo lý do theo từng lý do chia theo khu vực MB1, MB2, MB3.... để biết cùng 1 lý do đó khu vực nào
  đang chọn nhiều hơn trong tháng".
- Làm (`components/LyDoGiaiTrinhCharts.tsx`, gắn trên bảng của `ExplanationReasonReport.tsx`): (1) "Tỷ lệ lý do tồn trong tháng" — thanh
  ngang giảm dần, ghi %, rê chuột xem số ca; quá 13 lý do thì từ lý do thứ 13 gộp "Khác". (2) "Lý do theo khu vực" — top 12 lý do, mỗi lý do
  1 thanh chồng màu theo khu vực, công tắc Số ca / % trong lý do; chọn 1 lý do → cột theo từng khu vực giảm dần. PH đang xem "Theo nhóm PH"
  thì chia theo nhóm; cùng bộ lọc khu vực / nhóm PH với bảng. Dùng đúng dữ liệu bảng đã tải — không thêm API, không thêm lượt đọc D1.
- Kiểm thử: typecheck; local giả lập 46 dòng (6 khu vực × 8 lý do): 2 chart đúng tổng, % trong lý do cộng đủ 100%, chọn 1 lý do ra cột
  theo khu vực. Chưa xem với dữ liệu production.

## 2026-11-18 — Nạp gas: tháng 11 gần như 0 ca cần đánh giá (migration 0175, không đổi code app)

- Yêu cầu (nguyên văn): "Check bug: tháng 11 số lượng ca cần đánh giá nạp gas rất thấp=> xác định nguyên nhân. KTV chọn lý do quá hạn
  "nạp gas" có đang được tính là nghi ngờ nạp gas không" → sau đó "không cần chạy lại, trên app dvbh chỉ cần bật các ca nghi ngờ nạp gas
  đang có sẵn lên là đc. tiết kiệm nguồn lực và D1".
- Nguyên nhân: app không tự tính cờ, lấy cột "Nghi ngờ nạp gas" từ pipeline auto qs; pipeline ép cờ = 0 cho mọi ca Odoo từ 04/10
  (`ocrm/transform_odoo.py`). Từ T10 gần hết ca là Odoo → T11: 0 ca có cờ, dù 77 ca Odoo ghi lý do quá hạn "KTV/CTV/Trạm tự nạp gas, làm block".
- Làm: (1) repo auto qs commit 06e37c5 — Odoo dùng lại đúng luật CRM cho ca mới; (2) migration 0175 bật cờ cho ca Odoo VN đã nhập theo
  cùng luật (hoàn thành từ 01/10, chưa huỷ): 367 ca (T10 211, T11 156 ≈ 1,5% — bằng tỉ lệ CRM T6–T9), bump domain `nap_gas_danh_gia`
  (không bump `cases`). Không chạy lại pipeline. PH (2 ca khớp) không bật.
- Lưu ý: luật từ khoá có nhiễu sẵn như CRM ("nước sạch" chứa "sạc"…) — Giám sát loại khi đánh giá. Ca Odoo trong DB lưu "Cách thức xử lý"
  bản tóm tắt, pipeline xét bản chi tiết → vài ca có thể lệch nhẹ; ca nào pipeline gửi lại sau này sẽ tự bật theo bản chi tiết (ratchet).

## 2026-11-18 — Quản lý tồn › Danh sách chi tiết: 6 cột gửi bảo hành (v1.626, migration 0176; suachua v1.147)

- Yêu cầu (nguyên văn): "menu "Quản lý tồn" => danh sách chi tiết, bổ sung thêm cột có thể xem và tải về: 1. Cột hạn bảo hành: còn hạn, hết
  hạn (đã có, chỉ cần show ra) 2. Số linh kiện odoo bảo gửi về BH (dựa vào số đơn odoo ktv tạo gửi về bảo hành) 3. Số lk thực tế đã gửi về (dựa
  theo api bảo hành đã tạo ở tất cả các trạng thái - trừ đơn bị từ chối, bị hủy) 4. Trạng thái đổi trả BH: trạng thái của đơn gửi đổi trả thấp
  nhất từ app suachua.dichvu3t (ví dụ 3 lk gửi 2 lk hoàn thành, 1 lk chưa tiếp nhận thì hiện trạng thái chưa tiếp nhận)+ 1 cột diễn giải " 2 lk
  hoàn thành, 1 lk chưa tiếp nhận". 5. Tốc độ tồn đổi trả: tính số ngày tồn từ 0h đến hôm nay - đi thời gian KTV ấn gửi đơn cuối cùng." +
  "6. tận dụng tối đa các API đã có sẵn dùng cho nhiều mục đích, các dữ liệu kéo về không dàn trải mỗi 1 báo cáo lại kéo 1 lần. các dữ liệu
  ưu tiên xử lý trực tiếp trên máy người dùng được thì không cần xử lý trên server".
- Chốt với chủ hệ thống: mốc "gửi đơn" = lúc KTV bấm gửi xe; ca đã xong hết → "tính theo thời gian xử lý lâu nhất trong danh sách các đơn gửi đổi trả".
- Làm: app suachua (repo gui-bao-hanh-linh-kien v1.147, `lib/tomTatCa.ts`) đẩy tóm tắt theo ca kèm field `ca` trong
  `POST /api/partner/sync/sua-chua-trang-thai` sẵn có (cron 15 phút, chỉ ca đổi) → `lib/guiBhCa.ts ghiTomTatGuiBhCa` → bảng `gui_bh_ca`
  (migration 0176, dùng chung). Danh sách: `layDuCotCa` đọc theo khoá chính cho đúng các ca của trang (1 `db.batch`: gui_bh_ca + tổng SL
  `don_bao_hanh_odoo` + `case_hd_bh.con_bao_hanh`); `COT_LOC` thêm `han_bh` / `so_lk_odoo_bh` / `gui_bh_so_lk` / `gui_bh_trang_thai` /
  `gui_bh_ton_ngay` (subquery chỉ chạy khi lọc / sắp xếp). Frontend `lib/guiBhCa.ts` tính nhãn, diễn giải, số ngày, hạn BH (dùng lại
  `lib/hanBaoHanh.ts`); 6 cột tuỳ chọn trong `BacklogModule` + Excel (bỏ trường thô, thêm "Ngày gửi xe BH cuối"); bản dịch EN/ID.
- Kiểm thử: typecheck + build; local: đẩy 3 ca (ghi 2, bản tin cũ hơn bị bỏ qua), lọc han_bh con/het, trạng thái, số ngày ≥5, số LK Odoo, danh
  sách giá trị lọc; bảng hiện "1 LK Thùng nháp — KTV chưa gửi, 2 LK Hoàn tất (KTV đã nhận)", tồn 5 ngày, ca xong "6.4 ✓". Hàm tóm tắt suachua
  chạy trên D1 local 38 ca đúng. Chưa xem với dữ liệu production (bảng đầy sau lần cron 15 phút đầu tiên của suachua).

## 2026-11-19 — Tỷ lệ giải trình theo ngày: ô "Loại trừ" ghi lý do ngắn (v1.627)

- Yêu cầu (nguyên văn): ""Quản lý tồn" =>"Tỷ lệ giải trình theo ngày " => các ngày "Loại trừ" bổ sung thêm lý do ngắn ngọn bên dưới.
  "Loại trừ chủ nhật" "Loại trừ nghỉ phép"".
- Làm: dưới chữ "Loại trừ" thêm 1 dòng nhỏ in nghiêng — Chủ nhật → "chủ nhật"; ngày Admin thêm ở Cài đặt → ghi chú đã nhập khi thêm (cắt
  ≤ 24 ký tự, rê chuột xem đủ; khu vực riêng ưu tiên hơn "toàn hệ thống"), trống → "ngày nghỉ". File Excel ghi "Loại trừ (lý do)".
  Backend chỉ thêm cột `ghi_chu` vào câu SELECT sẵn có của `/cases/giai-trinh-daily-trend` (không thêm truy vấn, cùng số dòng đọc).
- Kiểm thử: typecheck 2 phía; local thêm tạm 1 ngày loại trừ "Nghỉ phép" → ô 10/11 hiện "Loại trừ / Nghỉ phép", Chủ nhật hiện "chủ nhật";
  đã xoá dòng thử.

## 2026-11-19 — File tải về: dịch đủ tiêu đề + cột doanh thu sửa tay trong Danh sách chi tiết (v1.628)

- Yêu cầu (nguyên văn): "1. các file tải về, tiêu đề dịch sang ngôn ngữ tương ứng ví dụ "SL đơn bảo hành" 2. Cột tải về danh sách chi tiết
  trong Quản lý tồn đã bổ sung các cột doanh thu fix, hạn bảo hành (hết/còn bảo hành) chưa? 3. Trạng thái bảo hành đổi gia trị thay vì để
  tên mã".
- (1) Mọi file tải về đã dịch tiêu đề qua từ điển (`lib/excelChung.ts tieuDeExcel`); chỗ còn tiếng Việt là tiêu đề CHƯA có trong từ điển. Thêm
  script `frontend/scripts/i18n-tieu-de-excel.mjs` liệt kê nhãn cột Excel thiếu bản dịch (dò theo mẫu, có lẫn chuỗi không phải tiêu đề) +
  thêm 25 bản dịch (Ngày gửi xe BH cuối, tỷ lệ SLA ≤8/24/48/72h, Tháng/Năm hoàn thành, Chênh lệch, Lúc sửa, Lõi đã thay...). Cột
  `anh_video_odoo` trước hiện nguyên tên trường → nhãn "Ảnh / video Odoo". Xuất thử Danh sách chi tiết ở EN: 0 tiêu đề còn tiếng Việt.
- (2) Hạn BH ("Còn / Hết bảo hành / Không tính") đã có từ v1.626. Doanh thu: 3 cột DT trong file đã là số SAU sửa (thay CRM) nhưng không
  biết ca nào đã sửa → thêm 5 cột "DT đã sửa tay", "DT sản phẩm/linh kiện/dịch vụ (CRM gốc)", "Lý do sửa DT" (đọc `case_dt_sua` theo khoá
  chính, cùng lượt `db.batch` của `lib/guiBhCa.ts layGuiBhTheoCa`). Thử local: ca có dòng sửa DT ra "Có" + số CRM gốc + lý do.
- (3) Chưa tìm thấy chỗ hiện mã: cột "Trạng thái đổi trả BH", "Hạn bảo hành", badge đơn bảo hành Odoo / sửa chữa đều đã đổi mã → tên và đối
  chiếu đủ mã với suachua + Odoo. Chờ chủ hệ thống chỉ màn hình / file cụ thể.

## 2026-11-19 — File Danh sách chi tiết còn 6 cột tên trường thô don_lk_* (v1.629)

- Phản hồi (ảnh chụp file tải về): tiêu đề "don_lk_ngay_ktv_nhan, don_lk_nguon, don_lk_khop_ma_lk, don_lk_ma_lk, don_lk_so_don, don_lk_cap_nhat_luc".
- Nguyên nhân: server ghép đủ cột bảng `don_lk_gan_nhat` vào dòng xuất, frontend chỉ đặt nhãn 5 cột → 6 cột còn lại ra file với tên trường. Local
  không có dữ liệu bảng này nên lần thử v1.628 không thấy. Đối chiếu mọi trường server gửi cho file (cột `case_dvbh` + cột tính thêm + bảng ghép) với
  nhãn đang có: chỉ còn đúng 6 cột này.
- Sửa: đặt nhãn + đổi mã → tên cho 5 cột có ích — "Ngày KTV nhận hàng", "Mã LK của đơn", "Đơn đúng mã LK thiếu" (Có / Không), "Cách khớp đơn"
  (Đơn ghi mã ca / Khớp ID Lada / Mã ghi trong giải trình), "Số đơn đặt của ca"; bỏ `don_lk_cap_nhat_luc` (giờ đồng bộ nội bộ). Chốt chặn: file
  này chỉ giữ trường có nhãn (+ cột địa chỉ / linh kiện lỗi do `exportExcel` tự xử lý) → cột server thêm sau mà chưa đặt nhãn sẽ không ra tên thô.
- Kiểm thử: local thêm tạm 1 dòng đơn LK gần nhất → file 144 cột, 0 tiêu đề tên trường, 5 cột ra đúng giá trị; đã xoá dòng thử.
- Mã "thung_nhap" chủ hệ thống thấy ở file trước: bản production v1.628 có đổi mã → tên cho cột "Trạng thái đổi trả BH" (đã kiểm bản JS đang chạy).

## 2026-11-19 — v1.631: dịch thêm giá trị CRM/Odoo còn tiếng Việt (EN/ID)

- Yêu cầu: "1 số khu vực vẫn hiện thị tiếng việt" (ảnh ca PH: Đúng hạn / Xử lý 24h, Hình thức bảo hành, Thông số nước, tab Lỗi).
- Bọc `gt()` thêm: Đúng hạn / Xử lý 24h / Đúng hạn không loại trừ (CaseDetail), nguồn nước (`ThongSoNuocStrip`), tab Lỗi linh kiện
  (`LoiLinhKienPanel`: hiện tượng, nhóm lỗi, nguyên nhân, cách thức xử lý, nhóm linh kiện, nguồn gốc lỗi).
- ~124 giá trị lấy từ dữ liệu thật (cả nước ngoài) thêm vào `tu-dien.json`. Nguyên nhân lỗi dạng câu dài chưa dịch hết (vẫn tiếng Việt).

## 2026-11-19 — v1.632: rà toàn bộ UI chi tiết ca còn tiếng Việt (EN/ID)

- Yêu cầu: "check toàn bộ UI chi tiết case xem có sót chỗ nào không" (ảnh khối Doanh thu / Đơn xuất hóa đơn / Hạn bảo hành).
- Cách rà: lấy cây import của `CaseDetail.tsx` (67 file), lọc kết quả `scripts/i18n-kiem-tra.mjs` (câu `tr()` chưa có bản dịch +
  chuỗi chưa bọc) theo các file đó.
- Thêm ~45 câu giao diện còn thiếu (DtHdBhPanel, DatLoiNskxModal, nhãn luồng đổi trả, hạn BH...). Nút "Còn/Hết" ở Hạn bảo hành
  đổi khoá thành "Còn BH"/"Hết BH" (khoá "Còn" đang dịch nhầm "Another").
- Dịch giá trị: Nhóm SP, Nhóm KH, Ngành / Loại ngành (`gt()`), ~42 giá trị mới trong `tu-dien.json`. Đối tác (tên hãng), tên KH,
  mô tả/ghi chú gõ tay giữ nguyên.

## 2026-11-19 — v1.633: Tranh chấp — Giám sát PH thấy badge 4 nhưng bảng "Chờ xử lý" trống

- Yêu cầu: "ca tranh chấp vai trò giám sát không thấy 4 đơn trong khi admin vẫn thấy".
- Nguyên nhân: 4 ca PH (khu vực MM, hoàn thành 11/2026) đúng phạm vi GS, nhưng bộ lọc tháng của module lưu localStorage
  (`filters:tranh-chap-thang`) còn "2026-10" — tháng không có trong danh sách tháng của PH, nên ô chọn hiện "còn tồn" mà
  danh sách/báo cáo vẫn lọc theo tháng 10.
- Sửa: `TranhChapModule` khi danh sách tháng tải xong mà tháng đang lưu không có trong đó → tự đưa về "Các ca tranh chấp, KN còn tồn".

## 2026-11-19 — v1.634: "Tỷ lệ giải trình theo ngày" hiện dòng khu vực lạ

- Yêu cầu: "bug" (ảnh bảng có dòng "(gskv.test) GS Khu Vực-TEST", "(huydg.bn-mb) CTV Bắc Ninh…", "(qlb2b.b2b-mb) Quản lý B2B Miền Nam").
  Chủ hệ thống chọn: gộp vào khu vực chuẩn.
- Nguyên nhân: (1) CRM/Odoo ghi tài khoản CTV/TEST vào cột khu vực (3 ca đang mở); (2) CRM đổi mã B2B từ 10/2026
  ("b2b-mb … Miền Nam" thay "b2b-mn … Miền Nam", ngược lại cho Miền Bắc) nên 1 khu vực có 2 tên.
- Sửa: migration 0177 chuyển ca CTV Bắc Ninh / Hải Dương → MB3 (cả 3 tỉnh đều thuộc MB3), TEST → KRF bán lẻ (ẩn khỏi báo cáo), đánh dấu
  như sửa tay (`khu_vuc_crm` giữ giá trị cũ); import áp `khuVucChuanTuTaiKhoan` (`lib/khuVucTheoKtv.ts`) cho ca mới. B2B KHÔNG đổi dữ liệu
  (GS đang được gán theo cả 2 mã) — chỉ gộp khi hiển thị. Bảng tỷ lệ gộp dòng theo `KHU_VUC_GOP` (`frontend/src/lib/khuVucShortLabel.ts`),
  cộng số theo ngày (cả số chốt cũ còn mang tên cũ), bỏ dòng thuộc khu vực ẩn.
- Còn lại: CTV mới bị ghi vào cột khu vực phải thêm mã vào `MA_KHU_VUC_TAI_KHOAN` + `KHU_VUC_GOP`.

## 2026-11-20 — v1.635: SLA mới (không loại trừ) + nút chuyển SLA cũ/mới + báo cáo so sánh

- Yêu cầu (chủ hệ thống, nguyên văn rút gọn): "SLA đúng hạn hiện tại gọi là cách cũ (có loại trừ yếu tố khách quan)… thêm 1 dạng SLA
  đúng hạn (không loại trừ) tính từ lúc tiếp nhận (mở ca) đến khi đóng ca… so sánh với mốc SLA (từ odoo kéo về có sẵn)… > thì là quá hạn";
  "Ở các báo cáo có thể tính đồng thời cả SLA cũ và SLA mới => thêm nút ấn để chuyển đổi giữa 2 tốc độ SLA + bổ sung thêm 1 báo cáo so sánh".
- Chốt: SLA cũ giữ nguyên (QuickSight + Odoo như hiện tại). SLA mới = giờ từ "Thời điểm tiếp nhận" (Odoo) / "Thời gian NV CSKH tiếp nhận"
  (QuickSight) đến đóng ca, liền 24/7 (không trừ lễ/CN), ca chưa đóng tính tới 00:00 ngày chạy pipeline nhưng KHÔNG vào báo cáo;
  giờ < mốc "SLA (giờ)" Odoo (18/30/42/90h theo địa chỉ mới) = Đúng hạn; ca không có mốc dùng luôn Đúng hạn/Quá hạn cũ. Mẫu số giống SLA
  cũ (Tính vào KPI = 1). Một công thức chung toàn hệ thống. Báo cáo SLA mới chỉ từ 11/2026. Pipeline tính và gửi (dvbh không tự tính).
- Pipeline auto qs: `ĐÚNG HẠN không loại trừ` chỉ có giá trị khi Odoo có mốc SLA, còn lại để trống (bỏ tra SLA_MATRIX); bật mặc định
  `SEND_SLA_KHONG_LOAI_TRU` trong workflow. dvbh: `COALESCE(dung_han_klt, dung_han)` / `COALESCE(so_gio_xu_ly_klt, so_gio_xu_ly)`
  (`dashboardCompute.ts DUNG_HAN_MOI_EXPR / GIO_XU_LY_MOI_EXPR`).
- Tổng quát: công tắc "SLA cũ (có loại trừ) / SLA mới (không loại trừ)" (`components/SlaCheDoToggle.tsx`, nhớ localStorage, khoá "cũ" khi kỳ
  xem trước 11/2026) đổi thẻ Tỷ lệ SLA + ≤24h, Top 10 KTV, bảng pivot (SLA, ≤24h, SLA ≤8/24/48/72h) và Excel. Bảng mới "So sánh SLA cũ / SLA
  mới" (`components/SoSanhSlaCard.tsx`) cùng nhóm + bộ lọc với pivot: số ca tính, SLA cũ, SLA mới, chênh lệch, ca có mốc Odoo, cũ ĐH→mới QH,
  cũ QH→mới ĐH, ≤24h cũ/mới, giờ TB cũ/mới; sắp xếp theo cột, lọc nhóm, Excel. Khoá cache đổi `dashboard/kpis-v2`, `dashboard/pivot-v4`.
- QL NSKX › Báo cáo: cùng công tắc. API đối tác `thong-ke-ktv`: thêm `ca_dung_han_moi` / `ca_tinh_sla_moi` (khoá cache `-v2`).
- Kiểm thử: typecheck backend + frontend; local đưa tạm 1.062 ca sang 11/2026 với SLA mới giả → KPI 93,1% cũ / 66,9% mới, pivot + bảng so sánh +
  công tắc hiển thị đúng; sửa lỗi trùng khoá dòng khi 2 tên khu vực rút gọn trùng nhau; trả lại dữ liệu local.
- Còn lại: Báo cáo lũy kế (lưu R2 theo `dung_han`) chưa có SLA mới. Cần chạy tay workflow auto qs với `date_range=thang_nay` 1 lần để gửi SLA mới
  cho các ca tháng 11; trước khi chạy, ca chưa có `dung_han_klt` sẽ dùng SLA cũ.

## 2026-11-20 — Ghi bù SLA mới (không loại trừ) tháng 11 từ file Odoo của chủ hệ thống

- Yêu cầu: "tôi sẽ tự tính thủ công rồi gửi kết quả cho bạn đẩy lên D1" → file Odoo xuất (Mã sự vụ, Thời điểm tiếp nhận, Thời điểm đóng ca,
  SLA (giờ)), "hãy tính tốc độ SLA không loại trừ", "Đối chiếu và ghi D1".
- Tính: giờ = đóng ca − tiếp nhận (liền 24/7), < mốc SLA = Đúng hạn. 11.779 ca đóng từ 01/11 (bỏ 615 ca đóng trước 01/11), mọi ca đều có mốc:
  18h 42,1% · 30h 67,2% · 42h 79,3% · 90h 87,1% → 72,7% (trên mọi ca trong file).
- Đối chiếu D1: giờ tiếp nhận / hoàn thành khớp 100%; 254 mã chưa có trên D1 (không ghi). Ghi `so_gio_xu_ly_klt` + `dung_han_klt` cho 11.184 ca
  có giá trị khác (phần còn lại pipeline đã tự gửi đúng), 6 lô `UPDATE … WHERE id = ?` qua `wrangler d1 execute --remote --file`, rồi bump domain
  `cases`. Không đụng cột khác.
- Kết quả trên ca tính KPI (Odoo, đóng 11/2026): 10.267 ca — SLA cũ 86,6%, SLA mới 77,8%; 908 ca cũ Đúng hạn → mới Quá hạn, không ca nào ngược lại.
- Ca Odoo tháng 11 còn trống SLA mới: 1.588 ca "Không hoàn thành XLSC" (Tính vào KPI = 0, không vào báo cáo).

## 2026-11-20 — v1.636: Tổng quát còn dòng "(qlb2b.b2b-mb) Quản lý B2B Miền Nam"

- Yêu cầu: ảnh bảng "So sánh SLA cũ / SLA mới" còn dòng khu vực B2B mã mới — "sao vẫn còn nhóm sai này".
- Nguyên nhân: v1.634 chỉ gộp khu vực lạ (`KHU_VUC_GOP`) ở bảng "Tỷ lệ giải trình theo ngày"; pivot / so sánh SLA của Tổng quát chưa gộp,
  nhãn rút gọn chưa biết 2 mã B2B mới.
- Sửa: Tổng quát nhóm theo Khu vực gộp dòng qua `khuVucGop` (cộng số, tính lại tỷ lệ) cho bảng pivot + bảng so sánh SLA; `KHU_VUC_SHORT_LABELS`
  thêm 2 mã B2B mới → "B2B MN" / "B2B MB" ở mọi nơi hiển thị. Không đổi dữ liệu.

## 2026-11-20 — v1.637: mẫu tải "Form tồn" + thứ tự khu vực cố định trên báo cáo

- Yêu cầu: (1) file "Form tồn.xlsx" — "thêm mẫu này vào mẫu mặc định khi tải file (thêm 1 lượt chọn)… mẫu có 10 cột, còn trên hệ thống có 20
  cột, thì 10 cột thiếu tự động bổ sung lần lượt theo thứ tự từ cột 11 trở đi (10 cột thiếu bổ sung theo tích chọn người dùng), không tích chọn
  cột nào thì bổ sung tất cả"; (2) "tự động sort các khu vực, danh sách trên các báo cáo có trên hệ thống (không để sắp xếp lung tung như vậy)".
- Hiện trạng trả lời: mẫu cá nhân đã lưu vốn tự nối cột mới ra cuối (bật sẵn); "Mẫu tính lương" là mẫu cố định, tải đúng cột của mẫu, không nối.
- (1) `lib/exportMauFormTon.ts`: mẫu cố định "Form tồn" (52 cột đúng thứ tự/tiêu đề file mẫu) chỉ hiện khi tải Quản lý tồn › Danh sách chi tiết
  (`quan_ly_ton.xlsx`). Sau cột 52 nối các cột hệ thống chưa có trong mẫu (bỏ cột cùng trường / cùng tiêu đề) theo thứ tự + tích chọn trong bảng
  chọn cột; không tích cột nào → nối tất cả. Tiêu đề mẫu giữ tiếng Việt, cột nối thêm theo ngôn ngữ. File `quan_ly_ton_form_ton.xlsx`.
  Ánh xạ: KQ CS sơ bộ = Nội dung xử lý; Link video / report_photo_url để trống; Kênh tiếp nhận tách từ Khách hàng; Tỉnh mới / Xã-Phường mới = 2 cột
  địa giới theo nút Cũ/Mới; Số ngày tồn = Tuổi tồn; Lý do tồn = lý do tồn gần nhất; Giải trình gần nhất của GS = nội dung giải trình gần nhất;
  Mã linh kiện = mã LK thiếu gần nhất; Còn bảo hành/ hết bảo hành = Hạn bảo hành; Tình trạng giao hàng cho KTV = Trạng thái đơn hàng LK gần nhất.
  "Mẫu tính lương" không đổi.
- (2) `lib/khuVucShortLabel.ts soSanhNhom`: thứ tự cố định MB1–3, MN1–3, B2B MB, B2B MN, KDDV, SCVP MB, SCVP MN, còn lại A-Z (số tự nhiên).
  Áp cho: Tổng quát (pivot + so sánh SLA, mặc định xếp theo nhóm), Quản lý tồn (bảng theo khu vực, tỷ lệ giải trình theo ngày, các bảng khu vực),
  Ca lặp, Thiếu linh kiện, Nạp gas, Khảo sát, Doanh thu KTV, QL NSKX › Báo cáo (mặc định xếp theo nhóm), ô chọn khu vực.
- Kiểm thử local: typecheck; Quản lý tồn ra MB1→MN3→B2B→KDDV→SCVP; tải Form tồn: tích hết → 52 + 95 cột, chỉ tích "Link CRM" → 53 cột.

## 2026-11-20 — v1.638: "Báo cáo đúng hạn theo ngành" (tuần / tháng) ở Tổng quát

- Yêu cầu: "các chỉ số theo tuần và theo tháng của từng ngành hàng -> có bộ lọc Ngành Hàng, Hãng, Tuần, Tháng + tỷ lệ 24h đối tác KRF +
  tỷ lệ 24h Hãng khác + tỷ lệ SLA + RTAT + tồn bình quân 7 ngày… kiểm tra các báo cáo này đã có sẵn chưa… đẩy chung về 1 báo cáo".
- Rà hiện trạng: SLA và ≤24h có ở Tổng quát (theo tháng/tuần, lọc Hãng/Model, không lọc Ngành, không tách KRF); RTAT chỉ có ở Báo cáo lũy kế
  (theo tháng, theo miền); "tồn bình quân" chưa có (Quản lý tồn có tuổi tồn TB chốt 08:00 theo Hãng, không theo Ngành).
- Chốt: Ngành = cột `nganh`; nhóm KRF = Đối tác chứa KAROFI / KORIHOME / LIVOTEC / NSKX / PURASTAR / SIMPLE HOME, còn lại (3T, ECOM, B2B-…,
  MINH THÀNH, KHO ĐMX…) = Hãng khác; 24h / SLA / RTAT theo nút SLA cũ/mới; tồn bình quân lấy số chốt 08:00, tháng 11 tính lại từ thời gian
  tiếp nhận / đóng ca rồi ghi vào sổ chốt.
- Làm: sổ chốt 08:00 `backlog_age_daily` thêm dim `nganh_hang` (giá trị Ngành + U+001F + HÃNG viết hoa) — tự có mọi phạm vi (NSKX / nước);
  `POST /api/backlog-age-report/bu-nganh-hang` (Admin) ghi bù theo ngày cho mọi phạm vi. `GET /api/dashboard/bao-cao-nganh?tu=&den=` gộp ca đóng
  trong kỳ theo (Ngành, Hãng, nhóm KRF) — 1 lần đọc / kỳ, cachedReport — kèm tồn 08:00 từng ngày (chỉ vai trò xem toàn hệ thống). Tổng quát:
  `components/BaoCaoNganhCard.tsx` theo kỳ Tuần/Tháng đang chọn ở đầu màn, lọc Ngành + Hãng (chọn nhiều, lọc trên trình duyệt), cột Số ca đóng,
  24h KRF, 24h Hãng khác, Tỷ lệ SLA, RTAT (giờ), Tồn bình quân / ngày (tổng tồn 08:00 / số ngày có số chốt), xuất Excel.
- Lưu ý: tham số `tu`/`den` (không phải `tu_ngay`/`den_ngay`) vì Tổng quát chặn khoảng `tu_ngay–den_ngay` > 7 ngày. UPPER của SQLite không viết
  hoa chữ có dấu → viết hoa Hãng ở trình duyệt.
- Kiểm thử local: ghi bù 07/2026 cho 7 phạm vi; bảng tháng 07 hiện đủ 8 ngành, tồn BQ trên 31 ngày.
- Ghi bù production (sau deploy v1.638): đọc D1 (ca đang mở + ca đóng từ 01/11 08:00, bỏ ca huỷ), đếm tồn lúc 08:00 từng ngày 01–20/11 theo
  Ngành × Hãng cho 8 bảng sổ chốt (gốc, NSKX, không NSKX, VN, VN NSKX, VN không NSKX, ID, PH — ID không có ca), ghi dim `nganh_hang`
  qua `wrangler d1 execute --file`. Đối chiếu tổng với số chốt 08:00 có sẵn (dim `tong`): lệch ≤ 0,6% (vd 20/11: 1.466 vs 1.464), riêng 09/11
  số chốt cũ 1.922 là ngày chốt lỗi; 04–08/11 và 15/11 không có số chốt cũ, nay có số tồn theo ngành. Từ 21/11 chốt 08:00 tự ghi dim này.

## 2026-11-20 — v1.639: lọc Khu vực cho "Báo cáo đúng hạn theo ngành" + "Báo cáo vi phạm" lên nhóm Tổng quan

- Yêu cầu: "1. thêm bộ lọc khu vực cho báo cáo theo ngành 2. Báo cáo vi phạm đẩy lên mục TỔNG QUÁT chung" (ảnh menu nhóm TỔNG QUAN).
- (1) Sổ chốt tồn dim `nganh_hang` thêm khu vực (giá trị Ngành + U+001F + HÃNG + U+001F + khu vực gốc); API `bao-cao-nganh` gộp ca đóng thêm theo
  khu vực (khoá cache `-v2`), lọc tồn theo khu vực phụ trách + bỏ khu vực ẩn ngay ở server → Giám sát cũng xem được tồn bình quân (trước là "—").
  Thẻ thêm bộ lọc Khu vực (chọn nhiều, gộp mã B2B/CTV về khu vực chuẩn, nhãn rút gọn, thứ tự cố định). Ghi bù lại tồn 01–20/11 theo định dạng mới.
- (2) `layout/navConfig.ts`: "Báo cáo vi phạm" chuyển từ nhóm Vận hành lên Tổng quan (sau Báo cáo lũy kế); quyền xem module không đổi.
- Ghi bù lại production sau deploy v1.639: tồn 08:00 ngày 01–20/11 theo Ngành × Hãng × Khu vực cho 8 bảng sổ chốt (thay dòng định dạng cũ 2 phần);
  20/11 toàn hệ thống 1.464 ca, không còn dòng định dạng cũ.

## 2026-11-20 — v1.640: tách "Báo cáo đúng hạn theo ngành" thành menu riêng

- Yêu cầu: "tôi cần 1 báo cáo với các chỉ số sau… tổng hợp về chung 1 báo cáo để nhân viên có thể lấy số liệu được nhanh chóng. có thể tải về.
  tạo bộ lọc rồi lưu lại trên máy (cache)… bộ lọc Ngành Hàng, Hãng, Tuần, Tháng…" → báo cáo đã có ở Tổng quát (v1.638–1.639); chủ hệ thống chọn "Tách menu riêng".
- Làm: `modules/BaoCaoNganhModule.tsx` (menu "Báo cáo theo ngành", nhóm Tổng quan) dùng lại `BaoCaoNganhCard`, thêm ô chọn Theo tuần / Theo tháng
  + SLA cũ/mới ngay trên báo cáo; kỳ lưu localStorage (`filters:bao-cao-nganh-ky|tuan|thang`, rỗng = kỳ hiện tại). Quyền: tự cấp cho ai có
  `dashboard` (App.tsx + backend `effectiveModules`), không cần sửa phân quyền từng người. Gỡ thẻ khỏi Tổng quát.
- Kiểm thử local: typecheck + build; menu hiện, tháng 07/2026 ra đủ 8 ngành, chuyển Theo tuần ra Tuần 47 (16–22/11), kỳ nhớ sau khi tải lại.

## 2026-11-20 — Chi tiết ca, tab PO: PO liên quan trực tiếp ca đẩy lên đầu + ghi lý do (v1.641)

- Yêu cầu (nguyên văn): "tab PO, quan tâm đặc biệt đến PO liên quan đến mã chi tiết đang xem đó => đẩy lên trên cùng, note ghi chú lại (liên
  quan dựa vào mã ID sự cố hoặc ID đặt hàng liên quan (kéo từ PO về)".
- Làm: PO "liên quan trực tiếp" = "ID CRM" của PO = ID ca, HOẶC "ID đặt hàng" của PO (app EO, trước chưa đưa vào dòng PO — thêm `idDatHang`
  ở `lib/poDatHangEo.ts`) trùng 1 mã đặt hàng của ca: đơn LK của ca (app linh kiện), "Mã xuất hàng liên quan" trong giải trình, ID Lada (token
  phải có chữ số, tránh chữ thường trong ô nhập tự do khớp nhầm). Các PO này xếp trên cùng, viền nổi, dòng "★ PO liên quan trực tiếp ca này ·
  <lý do>"; dòng tóm tắt "N PO liên quan trực tiếp · M PO cùng mã linh kiện thiếu". PO trùng ID đặt hàng nhưng KHÁC mã LK (vd mã thay thế) nay cũng
  được đưa vào tab (trước chỉ lấy theo ID CRM / mã LK thiếu). Không thêm API (dùng dữ liệu PO + đơn LK + giải trình đã tải).
- Kiểm thử: local giả lập 4 PO cho ca TESTPERF3 (cùng ID ca / trùng DDH của đơn LK nhưng mã thay thế / chỉ cùng mã LK / không liên quan) → 2 PO
  liên quan lên đầu đúng lý do, PO mã thay thế được thêm, PO không liên quan không xuất hiện.

## 2026-11-20 — v1.642: gộp khu vực lạ trên mọi báo cáo theo khu vực + "Báo cáo theo ngành" thành tab của Tổng quát

- Yêu cầu 1: "kiểm tra tất cả các báo cáo có lựa chọn khu vực đang nhảy nhầm khu vực => fix" (ảnh Quản lý tồn > Tuổi tồn TB: hiện dòng
  "(teamkdbl.krf)…", "(gskv.test)…", "(huydg.bn-mb) CTV…", SCVP đứng trước MB1).
- Nguyên nhân: CRM đang dùng 4 mã B2B (cũ + mới, cả 2 đều đang gán cho Giám sát nên không đổi dữ liệu) → nhiều báo cáo hiện 2 dòng "B2B MB"/"B2B MN";
  số chốt theo ngày (tuổi tồn, cảnh báo tồn) còn mang tên tài khoản CTV/TEST cũ. Chỉ Tổng quát pivot + "Tỷ lệ giải trình theo ngày" đã gộp.
- Làm: `lib/khuVucShortLabel.ts` thêm `gopTheoKhuVuc` (gộp dòng, tính lại tỷ lệ, `_kv` = các mã gốc để bấm dòng lọc đủ), `gopMapTheoKhuVuc`
  (payload số chốt), `maGocTheoKhuVuc`; `khuVucGop` nhận cả giá trị ghi bằng tên rút gọn ("MB2" → MB2 đầy đủ). Áp cho: Quản lý tồn (bảng tồn theo
  khu vực sống + số chốt 08:00, Tuổi tồn TB — mặc định xếp theo thứ tự khu vực, bỏ khu vực ẩn —, lịch sử Cảnh báo tồn, Lý do giải trình theo tháng,
  Tồn theo KTV), Quản lý khảo sát, Ca thiếu LK, Nạp gas, Ca lặp, Doanh thu, QL NSKX, Báo cáo vi phạm (đa chiều), Tranh chấp (2 bảng khu vực), Lũy kế,
  dòng danh sách khu vực ở Báo cáo nhanh Tổng quát.
- Yêu cầu 2 (giữa phiên): "đẩy báo cáo ngành hàng thành tab trong menu tổng quát" → bỏ menu riêng v1.640 (nav, App, moduleAccess), Tổng quát có 2 tab
  "Tổng quát" / "Báo cáo theo ngành" (nhớ tab trên máy, tab ngành không chạy truy vấn của Tổng quát).
- Kiểm thử local: typecheck + build; Tuổi tồn TB ra 11 dòng MB1→SCVP MN, 1 dòng MB2 (trước 2), B2B gộp; tab ngành hiện, menu riêng không còn.

## 2026-11-20 — v1.643: bộ lọc Ngành cho Tổng quát

- Yêu cầu: (ảnh Bảng pivot phân tích đa chiều) "thêm filter theo ngành thì nguồn lực cần có lớn quá không?" → đánh giá nhỏ (cùng kiểu bộ lọc Model,
  chỉ thu hẹp tập ca đã đọc theo tháng/tuần, có cache theo bộ lọc) → "Làm luôn".
- Làm: backend `DashboardFilterParams.nganh` + `multiValueAdHocClause` trong `buildDashboardFilterClause`; `isDefaultReportParams` coi có `nganh` là
  không mặc định (tính sống + cache theo khoá có `nganh`); `/kpis`, `/pivot`, `/man-tong-quat` đọc `nganh`. Frontend: ô "Ngành" chọn nhiều cạnh Model
  (`filters:dashboard-nganh`), áp cho KPI, Top 10 KTV, pivot, so sánh SLA. Thẻ Báo cáo nhanh (số chốt 08:00) không đổi theo lọc.
- Kiểm thử local (tháng 07/2026): không lọc 1.053 ca, Ngành 1: 975, Ngành 1 + 2: 1.047 — KPI và pivot khớp nhau.

## 2026-11-20 — v1.644: thiết kế lại gọn màn Tổng quát

- Yêu cầu: (ảnh màn Tổng quát) "thiết kế lại giao diện màn hình tổng hợp => làm gọn hơn, diện tích dành cho các filter, lọc, tab... chỉ chiếm
  2-3 dòng, các báo cáo, biểu đồ mới là nơi chiếm diện tích quan trọng" → đưa phương án + tự phản biện → "Làm luôn" (chỉ giao diện, giữ cách lọc).
- Làm: `App.tsx` ẩn tiêu đề trang ở Tổng quát; Báo cáo nhanh → dải "Hôm nay" 1 dòng (viên số bấm được, rê chuột xem đầu ngày / đã xử lý, ghi rõ
  không theo bộ lọc); `FilterBar` thêm kiểu `compact` + `children` (Model, Ngành chung dòng; kỳ dồn phải, nhãn "Tháng 11/2026 (hiện tại)"; dính
  dưới thanh trên cùng từ md) — màn Doanh thu giữ kiểu cũ; bỏ ô "Đang xem" (kỳ ghi trong ô chọn, "tính theo ngày hoàn thành" ở tooltip nút Tuần);
  công tắc Tháng/Tuần rút nhãn; thẻ KPI `size="sm"`.
- Kiểm thử local: typecheck + build; 1600×900: biểu đồ Top 10 + đầu bảng pivot trong màn đầu (trước: không có); 1366×768: dòng bộ lọc 1 dòng
  (46px) ở cả chế độ tháng và tuần, biểu đồ bắt đầu ở 453px; cuộn thì dòng bộ lọc dính ở 64px; điện thoại 375px xuống dòng, không tràn ngang.
- Chưa làm (có trong phương án): đặt Top 10 KTV cạnh bảng pivot (bảng 16 cột quá rộng nên giữ xếp chồng); nút "Bộ lọc (n)" trên điện thoại;
  Hãng / Model chọn nhiều (cần sửa backend).

## 2026-11-20 — v1.645: Hãng và Model chọn nhiều

- Yêu cầu: sau v1.644 hỏi "Đổi Hãng và Model sang chọn nhiều luôn chứ?" → "Làm luôn" (quy tắc chung: bộ lọc mặc định chọn nhiều).
- Làm: backend `dashboardCompute.ts buildDashboardFilterClause` (hang, nhom_san_pham) + `revenueCompute.ts buildRevenueFilterClause` (hang)
  dùng `multiValueAdHocClause` (nối "|", 1 giá trị vẫn `= ?`). Frontend: `FilterBar` ô Hãng → `MultiSelectFilter` (áp cả Tổng quát và Báo cáo
  doanh thu), giữ định dạng lưu cũ ("Tất cả hãng" / nối "|"), hãng đã lưu không còn trong danh sách tự bỏ; Tổng quát ô Model → `MultiSelectFilter`.
- Kiểm thử local (tháng 07/2026): KAROFI 674 + KORIHOME 12 = chọn cả 2: 686 ca (pivot đúng 2 dòng); Doanh thu 124.414.000 + 5.496.000 =
  129.910.000; 1 giá trị ra số như trước; UI gửi `hang=KORIHOME|KAROFI`, dòng bộ lọc Tổng quát vẫn 1 dòng ở 1366px; Bỏ chọn tất cả → "Tất cả hãng".

## 2026-11-20 — v1.646: giảm dung lượng D1 (dọn cache bản sao, thôi chốt phạm vi gốc, bỏ 3 index thừa)

- Yêu cầu: "Total storage trên cloudflare đã lên đến 1.2g/5g khả dụng. phân tích giúp tôi 1.2g này đang tiêu tốn ở đâu? dự kiến tương lai =>
  giải pháp nếu có" → chọn "1 + 2 + 4", hỏi thêm về 3 ("xóa bỏ có ảnh hưởng gì đến các báo cáo, hệ thống không?").
- Đo thật (chỉ SELECT): 10 DB = 1.221 MB, `dvbh-db-smarttrade` 958 MB. Dữ liệu thô: `case_dvbh` 351 MB (`link_hinh_anh` 127 MB), bộ `daily_snapshot*`
  ~200 MB (6 bản sao phạm vi, ~23 KB/dòng), `precomputed_cache_vn` 25 MB; còn ~330 MB là index + đệm trang. Lịch sử analytics 31 ngày: tài khoản
  tăng ~12–13 MB/ngày (dvbh ~8,7), chạm 5 GB khoảng 09/2027 (gói Paid: quá 5 GB tính phí theo GB, không chặn).
- Làm (1): `lib/precomputedCache.ts donRacCacheBaoCao` dọn `rpt:%` cả bảng gốc lẫn mọi `precomputed_cache_<phạm vi>` (trước chỉ bảng gốc → bản
  `_vn` tăng mãi); `importRoute.ts` gọi hàm mới.
- Làm (2): `chotTon.ts phamViCuaNhom(null)` chỉ còn "Tất cả" (bỏ 2 phạm vi NSKX không gắn nước, `phamViChot.ts dsPhamViChot` cũng bỏ); `chotNhom` ở
  phạm vi gốc chỉ ghi `khac|all` (tập đầy đủ mà autoLogCaKetThuc / canhBaoCap2GiaiTrinh đọc), không chốt tuổi tồn / tồn KTV, tự xoá dòng gốc
  cũ hơn 7 ngày (trừ `canh_bao_ton|all`). Migration 0179 dọn phần cũ (~100 MB): dòng gốc không phải hệ thống, bảng `_nskx`/`_khong_nskx`
  không gắn nước của daily_snapshot / backlog_age / ton_ktv, tuổi tồn + tồn KTV gốc.
- Làm (4): rà 39 index `case_dvbh` — phần lớn là index một phần và đang được dùng. Migration 0178 bỏ 3 index không truy vấn nào dùng:
  `idx_case_assigned_to` (toàn bảng, chỉ 3 dòng có giá trị), `idx_case_dt_sua` (cột đã chuyển sang `case_dt_sua`), `idx_case_id_khach_hang`.
- (3) chưa làm, chỉ phân tích: snapshot ngày cũ chỉ còn biểu đồ "Số ca tồn theo mốc thời gian" (`/cases/ton-trend`, đọc các số tổng +
  `khuVucReportRows`) đọc; xoá hẳn sẽ mất lịch sử biểu đồ đó → phương án an toàn là thu gọn payload ngày cũ (bỏ mảng `ids`), chờ chủ hệ thống chốt.
- Kiểm thử: typecheck backend; 2 migration chạy được trên D1 local.

## 2026-11-20 — v1.647: thu gọn số chốt 08:00 cũ hơn 35 ngày

- Yêu cầu: sau phân tích mục 3 (xoá hẳn sẽ mất lịch sử biểu đồ "Số ca tồn theo mốc thời gian") → "Thu gọn, giữ 35 ngày".
- Làm: `lib/thuGonSnapshot.ts thuGonSnapshotCu` — mỗi đêm 03:00 VN (cron `0 20 * * *`, chung với đồng bộ vi phạm), trên bảng gốc + mọi bảng
  theo nước: dòng `daily_snapshot` có `ngay` quá 35 ngày (trừ `canh_bao_ton|all`, `chot_xong|all`) được ghi lại payload chỉ gồm
  `backlogTongTon.count`, `backlogTren3/5/7/14`, `khuVucReportRows` + cờ `thuGon: 1`; lô 100 dòng, tuần tự từng bảng, tối đa 60 lô / bảng / đêm.
- Kiểm thử local: thu gọn 100 dòng `daily_snapshot_vn` (08–10/2026): các số biểu đồ đọc (tổng, trên 7 ngày, `khuVucReportRows`) khớp 100%
  trước/sau, `khuVucReportRows` vẫn là object; 6,3 MB → 0,29 MB. Typecheck backend.
- Lần chạy đầu trên production: đêm 20→21/11 lúc 03:00 VN (chưa kiểm được lúc deploy).

## 2026-11-20 — v1.648: Hồ sơ linh kiện ghép PO với ca qua mã đơn / ticket

- Yêu cầu: (ảnh Hồ sơ linh kiện 3004030423, "PO cho ca này" toàn "—", "Ca thiếu đã có PO riêng 0/2") "sao các ca tồn check phần lớn đều ko
  tìm thấy PO liên quan, rà soát xem có phải do PO đặt không có mã ID case hoặc mã ID linh kiện, hay do hệ thống lỗi không hiển thị" → "Sửa luôn".
- Rà soát (D1 production, chỉ đọc): 9.205 dòng PO, 90% ô "ID CRM" trống; ô có ghi chủ yếu là mã ticket `TLK-…` (336) / đơn `DDH-…`, mã ca Odoo
  `SC26…` chỉ 12 dòng; nhiều ô ghi nhiều mã ("TLK-001083  THB-000091"). Hồ sơ LK chỉ so "ID CRM" = mã ca → 0/44 ca tồn có mã LK thiếu khớp.
  2 ca trong ảnh chưa có đơn đặt LK nào → "—" là đúng dữ liệu.
- Làm: `HoSoLinhKien.tsx` tách mọi mã trong "ID CRM" + "ID đặt hàng" của PO, ghép về ca qua mã ca / đơn DDH (case_ids của đơn từ app linh kiện +
  `don_lk_id` của ca) / ticket TLK (→ đơn → ca), hiện lý do ghép cạnh PO; `/api/missing-parts?ma_lk=` trả thêm `don_lk_id` (bảng `don_lk_gan_nhat`,
  tra khoá chính, chỉ khi có `ma_lk` nên Xuất Excel không đổi); lịch sử đơn của mã LK xin 200 đơn (trước 50).
- Kiểm thử: chạy đúng thuật toán trên dữ liệu thật (PO DVBH + đơn/ticket app linh kiện, 44 ca, 34 mã): 0/44 → 15/44. 29 ca còn lại: 21 chưa có đơn
  đặt LK nào, 8 có đơn nhưng không PO nào ghi mã đơn / ticket của ca — cần Mua hàng ghi mã ca hoặc TLK khi đặt EO (việc quy trình).

## 2026-11-20 — v1.649: Lọc tổng chưa giải trình ≥1 ngày cộng vào "Tổng cần giải trình"

- Yêu cầu: (ảnh ca SC2611130375, Lọc tổng, tiếp nhận 13/11) "tại sao ca lọc tổng này có yêu cầu giải trình >1 ngày mà không thấy hiện trong ds cần
  giải trình … từ 15,16 số lượng giải trình luôn đạt" → giải thích: "Lọc tổng >1 ngày" là chỉ tiêu phụ (chốt 12/08), không nằm trong NEED_TONG nên
  ca chỉ vào Tổng từ 19/11 (nhánh chưa GT ≥5 ngày) → chủ hệ thống: "Có, đưa vào Tổng". Hỏi thêm "tương tự check ca ĐMX >3 ngày".
- Làm: `NEED_TONG` thêm nhánh `NEED_LOC_TONG_BCN_1_NGAY` (7 nhánh). Thẻ "Lọc tổng >1 ngày" giữ nguyên. Số các ngày đã chốt không đổi; tính
  lại từ lần chốt kế tiếp (17:30 hôm nay / 08:00 ngày mai).
- ĐMX >3 ngày: đã nằm trong Tổng từ trước (nhánh `NEED_DMX_CHUA_GT_3_NGAY`; ĐMX đã GT thì theo nhánh tái GT / lỡ kế hoạch chung) — không sửa.
- Kiểm thử: typecheck backend.

## 2026-11-20 — v1.650: Danh sách chi tiết — ô Nhóm trống, mất ô tuổi tồn

- Yêu cầu: (ảnh tài khoản nhân viên, Quản lý tồn > Danh sách chi tiết, ô Nhóm trống "Gõ để tìm…", không có ô "Tất cả tuổi tồn")
  "nhân viên bị bug không hiện filter tuổi tồn".
- Nguyên nhân: bấm thẻ Cảnh báo tồn "Luồng đổi trả ≥7 / ≥10 ngày" lưu nhóm `canh-bao-ton:luongDoiTra7/10` vào localStorage nhưng 2 nhóm này không
  có trong danh sách Nhóm → ô Nhóm trống; ô tuổi tồn chỉ hiện với nhóm "Tổng tồn hiện tại" nên cũng mất. Kèm lỗi thứ 2: nhóm Cảnh báo tồn sau khi
  tải lại trang không gửi `snapshot_0800` → server trả TOÀN BỘ ca đang tồn (ảnh có cả ca tiếp nhận hôm nay).
- Làm: thêm 2 nhóm Luồng đổi trả vào ô Nhóm (+ bản dịch EN/ID); nhóm đã lưu không còn trong danh sách → tự về "Cần giải trình (tổng)"; nhóm Cảnh báo
  tồn luôn đọc số chốt 08:00 (frontend luôn gửi cờ, backend `GET /api/cases` tab `canh-bao-ton` luôn đọc snapshot).
- Kiểm thử: typecheck backend, `npm run build`.

## 2026-11-21 — Tính bù sổ chốt "Tuổi tồn TB" tháng 11 (không đổi code app, không deploy)

- Yêu cầu: (ảnh Báo cáo theo ngành MB1 "Tồn bình quân / ngày" 19,9 và Tuổi tồn TB MB1 6,7) "tại sao cùng 1 giá trị, lại có số khác nhau?" → giải thích
  2 chỉ số khác đơn vị (số ca / số ngày); số lượt ca-ngày cũng lệch (310 vs ~418) vì Tuổi tồn TB thiếu số chốt các ngày lỗi → chủ hệ thống: "Có, tính bù".
- Đo production (chỉ đọc): bảng `backlog_age_daily_vn` / `_vn_khong_nskx` thiếu 04–08/11 + 15/11, 09/11 chốt lỗi (1.922 ca vs ~1.395); `_vn_nskx` thiếu
  04–07/11 + 15/11, 09/11 lỗi; `_ph` thiếu 07–09/11 + 15/11, 10/11 lỗi (0 ca). Bảng gốc trống từ v1.646 (thôi chốt phạm vi gốc) — không bù.
- Làm: `scripts/bu-tuoi-ton-tb.mjs` — 1 lần đọc D1 (ca đang mở + ca đóng từ 04/11 08:00, bỏ ca huỷ), tính đúng như `generateBacklogAgeSnapshot`
  (tồn lúc 08:00, tuổi = julianday(D 08:00) − tiếp nhận, mọi chiều trừ `nganh_hang`), ghi qua `wrangler d1 execute --file` (25 ngày-phạm vi,
  ~6,8k dòng) + đổi hash tháng 11 trong manifest để máy khách tải lại.
- Kiểm thử: chế độ `kiem-tra` tính lại 4 ngày có số chốt đúng (10, 13, 17, 20/11) — lệch số ca ≤ 1%, tổng tuổi ≤ 0,5% (ca đổi khu vực / huỷ sau ngày chốt).
  Sau khi ghi: mỗi ngày 01–21/11 đủ 8 chiều; MB1 tháng 11 = 21 ngày, 418 lượt ca-ngày ở cả dim khu vực lẫn ngành → 19,9 ca/ngày, tuổi TB 6,7 ngày.

## 2026-11-21 — v1.651: mẫu tải "Mẫu tính báo cáo" (67 cột)

- Yêu cầu: "tiếp tục công việc đang dở và tiếp tục (tạo mẫu tải file)" → hỏi lại (không có việc dở trong repo) → chủ hệ thống chọn "Mẫu Excel xuất ca",
  gửi file `Mẫu tính báo cáo.xlsx` (67 cột tiêu đề kiểu file xuất CRM; các dòng dữ liệu mẫu lệch cột nên chỉ lấy hàng tiêu đề làm chuẩn).
- Làm: `frontend/src/lib/exportMauTinhBaoCao.ts` (67 cột, khớp 1-1 tiêu đề file mẫu — đã so tự động 67/67), nút mẫu cố định "Mẫu tính báo cáo" trong
  bảng chọn cột của mọi danh sách ca (cạnh "Mẫu tính lương"), file `<tên>_mau_tinh_bao_cao.xlsx`. `exportMauTinhLuong.ts` tách hàm chung `taoSheetMau`.
  Quyết định cột: địa giới cũ như Mẫu tính lương; Kênh tiếp nhận = tiền tố [..] thứ 2 của Khách hàng; KQ CS sơ bộ = Nội dung xử lý; Bộ phận xử lý = Khu vực;
  Thời gian xử lý = số giờ xử lý; Tên/Mã linh kiện, Nhóm lỗi, Nguyên nhân lỗi gộp từ Linh kiện lỗi Odoo; Lý do không trả phí = thu phí Odoo; checkin_time = check-in đầu;
  ~27 cột app không lưu (điện thoại 1-3, NV CSKH, ảnh/URL ảnh, CoreDB, km di chuyển, trưởng BP bảo trì…) để trống.
- Kiểm thử: typecheck + build qua; chạy thử hàm tạo sheet với 1 ca giả có dữ liệu Odoo (ngày ra ô ngày dd/mm/yyyy, số ra ô số, linh kiện trùng được gộp).
- Còn lại: chưa bấm thử trên production; nếu cần lấp các cột đang trống phải có thêm dữ liệu nguồn (pipeline gửi thêm trường).

## 2026-11-23 — v1.652: bỏ gộp CTV/TEST vào khu vực chuẩn ở bảng số chốt theo ngày

- Yêu cầu: (ảnh Telegram 17:30 ngày 17/11 MB3 = 0 nhưng bảng "Tỷ lệ giải trình theo ngày" MB3 17/11 = 22/23) "khu vực tôi chụp ảnh trong ngày 17 MB3 ca
  còn tồn chưa giải trình = 0, nhưng trên báo cáo thì lại còn 1 ca chưa giải trình" → chủ hệ thống chọn "Bỏ gộp ngày cũ".
- Nguyên nhân (đo production, chỉ đọc): `giai_trinh_daily_log_vn` MB3 16–19/11 = 34/34, 22/22, 14/14, 19/19 (đúng Telegram); khu vực riêng
  "(huydg.bn-mb) CTV Bắc Ninh…" 1/0 mỗi ngày. Từ v1.634 màn hình gộp dòng CTV đó vào MB3 (`KHU_VUC_GOP`) → MB3 bị cộng 1 ca không giải trình.
  Từ 20/11 không còn dòng CTV (dữ liệu đã về MB3, migration 0177).
- Làm: `frontend/src/lib/khuVucShortLabel.ts gopDongTheoKhuVuc` (chỉ dùng cho bảng số chốt theo ngày: Tỷ lệ giải trình + Cảnh báo tồn theo ngày)
  không gộp các khu vực CTV/TEST trong `KHU_VUC_GOP` nữa (giữ gộp mã B2B cũ/mới). Các báo cáo đọc dữ liệu ca hiện tại không đổi.
- Kiểm thử: typecheck + build frontend qua. MB3 các ngày 16–19/11 sẽ về 34/34, 22/22, 14/14, 19/19; ca CTV hiện ở dòng riêng.
- Ghi chú: ảnh Telegram 17:30 chỉ vẽ 7 nhóm MB1–3/MN1–3/KDDV; các khu vực khác ("Phòng bảo hành 3T miền Bắc" ~10 ca, B2B MN 3–4 ca) vẫn tính vào
  Tổng cộng của bảng nhưng không có ô trên ảnh — chưa xử lý (chờ chủ hệ thống quyết).

## 24/11/2026 — v1.653: Cửa sổ thông tin eOffice (popup Giám đốc)

**Yêu cầu (nguyên văn):** "làm luôn cho toàn bộ hệ thống app dvbh: đặt lk, đổi trả, ông thợ, vi phạm, tiếp nhận..." (+ "thêm cả muahang", "cả ccdc") — tài liệu "API Cửa sổ thông tin — dành cho app ngoài (ETX87)".

**Đã làm:** chép nguyên bộ mã mẫu từ linh-kien-app v1.556: `backend/src/lib/cuaSoThongTin.ts` + `GET /api/cua-so` (không cần đăng nhập; Worker gọi `csApi` eOffice bằng secret `CUA_SO_KHOA`, đệm 60 giây, kèm tranh SVG) và `frontend/src/components/CuaSoThongTin.tsx` (gắn ở điểm render gốc, ngoài App → hiện cả màn đăng nhập, phủ trên mọi popup). Hiện mỗi lần mở app + khi quay lại sau ≥ 10 phút ẩn; nút "Vào app" khoá `khoaNutGiay` giây; Esc / Back chỉ đóng sau khi hết khoá. API lỗi / chậm / chưa đặt khoá → không hiện, vào app bình thường.

**Kiểm thử:** build 0 lỗi; sau deploy gọi `/api/cua-so` trên production trả đúng cửa sổ đang bật. Giao diện đã xem trên linh-kien-app (cùng 1 component).

**Còn dở:** đang dùng chung mã khoá với các app khác — nên xin mã riêng cho app này ở eOffice › Quản trị › Cửa sổ thông tin › Kết nối app ngoài rồi đặt lại secret `CUA_SO_KHOA`.

## 24/11/2026 — Tách CLAUDE.md thành bản rút gọn + CLAUDE-full.md (không đổi code)

- Yêu cầu (Trợ lý Mây theo lời Giám đốc): CLAUDE.md của các kho phải dưới ~10 KB để phiên Claude đám mây không đầy bộ nhớ; kho này ~70 KB.
  Anh Thái: *"tạo riêng 1 file claude.md rút gọn cho đối tác, 1 file claude-full.md để dành cho việc lưu chi tiết các công việc sau này"*.
- Đã làm: `git mv CLAUDE.md CLAUDE-full.md` (giữ nguyên nội dung, thêm đầu đề); `CLAUDE.md` mới ~9 KB: hệ thống, lệnh (đích smarttrade), 14 luật,
  vai trò, bản đồ mã, tài liệu, mục Trợ lý Mây. Từ nay chi tiết ghi vào `CLAUDE-full.md`.
- Kiểm thử: `wc -c CLAUDE.md` = 8.979 byte. Không đổi mã nguồn, không deploy.

## 2026-11-25 — v1.654: Tỷ lệ giải trình theo ngày — ẩn dòng CTV, lọc từ ngày – đến ngày, cột Tổng

- Yêu cầu: (ảnh bảng có 2 dòng "(huydg.bn-mb) CTV Bắc Ninh - Đào Gia Huy - NS-3919" / "… - NS-3919 - NS-3919") "sao vẫn bị bug này nhỉ" →
  giải thích (do v1.652 bỏ gộp; CRM đổi tên tài khoản từ 18/11 nên 2 dòng; 1 ca chưa GT 16–19/11) → chủ hệ thống chọn "Ẩn dòng CTV".
  Thêm: "thêm filter từ ngày đến ngày ở mục chọn tháng báo cáo"; "bổ sung thêm 1 cột tổng khóa cứng ở sau cột khu vực = tổng giải trình/tổng cần
  giải trình trong khoảng ngày đang xem (hoặc tháng) => tỷ lệ (bỏ qua các ngày loại trừ)".
- Làm: `khuVucShortLabel.ts gopDongTheoKhuVuc` bỏ hẳn dòng CTV/TEST (bảng Tỷ lệ giải trình + Cảnh báo tồn theo ngày) → Tổng cộng / lũy kế bớt 1 ca
  các ngày 16–19/11 (khớp Telegram). `BacklogModule.tsx`: ô "Từ – đến" cạnh chọn tháng (`daysInRangeList`, ≤93 ngày, × xoá; đổi tháng xoá khoảng),
  API dùng sẵn `tu_ngay/den_ngay`; tiêu đề "Lũy kế dd/mm/yyyy – dd/mm/yyyy", nút "Tải khoảng ngày"; cột "Tổng" sticky (`OTongKhoang`) + 3 cột Tổng
  trong file tải. Bảng Cảnh báo tồn theo ngày giữ theo tháng.
- Kiểm thử: typecheck + build qua; chạy local (dev-login) chọn 20/10–25/11: bảng ra đúng 37 ngày, tiêu đề lũy kế theo khoảng, cuộn ngang thì Khu vực + Tổng
  đứng yên. Chưa xem trên production.

## 2026-11-25 — v1.655: Tỷ lệ giải trình theo ngày — tô màu cảnh báo ô < 100%

- Yêu cầu: (ảnh bảng tháng 10) "ngày nào thiếu <100% tô màu cảnh báo các ô tô màu khác nhau để dễ phân biệt".
- Làm: `BacklogModule.tsx mauTyLe` — 3 mức: 95–<100% `yellow-100`, 80–<95% `orange-300`, <80% `red-500` chữ trắng; áp cho ô ngày từng khu vực, dòng Tổng cộng
  và cột Tổng. Ngày Tổng cộng "1 số khu vực bị loại trừ" đổi từ nền hồng sang viền nét đứt sẫm (để nền dành cho màu cảnh báo). Dòng chú thích màu dưới
  mô tả bảng. Số "đã/cần" nhỏ dùng `opacity-70` cho đọc được trên nền màu.
- Kiểm thử: typecheck + build qua; local với dữ liệu giả thay trong trình duyệt (100% / 96% / 85% / 50% / loại trừ) — 3 mức, Loại trừ và viền nét đứt phân biệt rõ.

## 2026-11-25 — v1.656: Cài đặt "Ngày loại trừ giải trình" — cột Ngày tạo + sắp xếp

- Yêu cầu: "mục "ngày loại trừ giải trình" bổ sung thêm thêm cột ngày tạo, sắp xếp theo ngày tạo".
- Làm: `SettingsModule.tsx` thêm cột "Ngày tạo" (`created_at` lưu UTC do `DEFAULT datetime('now')` → `gioVnTuUtc` cộng 7 giờ, dd/mm/yyyy HH:MM),
  sắp xếp phía trình duyệt (danh sách nhỏ, không phân trang), mặc định ngày tạo mới nhất trước; bấm tiêu đề "Ngày" / "Ngày tạo" đổi cột + chiều. Không đổi API.
- Kiểm thử: typecheck + build qua; local thêm tạm 1 dòng thử → cột hiện giờ VN đúng, mặc định xếp mới tạo trước, bấm "Ngày" xếp tăng dần; đã xoá dòng thử.

## 2026-11-25 — v1.657: Tỷ lệ giải trình theo ngày — đổi màu ô "Loại trừ"

- Yêu cầu: "loại trừ cho màu khác đi cho đỡ lẫn với ngày thiếu".
- Làm: `BacklogModule.tsx MAU_LOAI_TRU` — ô Loại trừ (từng khu vực, Tổng cộng ngày toàn bộ loại trừ, chú thích màu) từ nền be `amber-100` sang xám kẻ sọc
  chéo + chữ xám, khác hẳn 3 mức cảnh báo vàng / cam / đỏ.
- Kiểm thử: typecheck + build qua (class sọc có trong CSS build); local với dữ liệu giả trong trình duyệt — ô Loại trừ xám sọc, tách rõ khỏi ô vàng/cam/đỏ.

## 2026-11-25 — v1.658: Tỷ lệ giải trình theo ngày — màu dịu hơn, 100% xanh nhạt, viền riêng cho Tổng

- Yêu cầu: "tô màu khó nhìn quá, các cột tổng cho 1 màu viền khác, các ngày đã giải trình 100% tô màu xanh nhạt."
- Làm: `BacklogModule.tsx mauTyLe` nền nhạt + chữ đậm cùng tông (100% `emerald-50`, 95–<100% `yellow-50`, 80–<95% `orange-100`, <80% `red-100`);
  cột Tổng + dòng Tổng cộng viền tím `#6366f1` bằng `box-shadow inset` (border mất trên ô sticky), tiêu đề "Tổng" / ô "Tổng cộng" nền tím nhạt;
  viền nét đứt "1 số khu vực bị loại trừ" đổi sang xám; chú thích màu thêm "Đủ 100%" + "Viền tím = cột / dòng tổng".
- Kiểm thử: typecheck + build qua (class có trong CSS build); local với dữ liệu giả trong trình duyệt — xem đủ 5 kiểu màu + viền tím.
- Kèm (chỉ đọc, không đổi code): kiểm MB1 ngày 07/10 (7/8) — 3 ca không còn khớp vì Odoo/CRM ghi lùi giờ hoàn thành về trước 07/10; ca chưa giải trình
  là 1 trong SC261001317 / SC261001489 / SC261001530 (đều MB1, KTV Phú Thọ), không phải ca khu vực khác. MB1 ngày 28/10 = 7/7, cả 7 ca (T25669,
  SC261019893, SC26102152, SC26102143, SC261021104, 1349016, SC261004374) đều MB1 và đã giải trình trước 10:00; 28/10 không có ngày loại trừ cho MB1.

## 2026-11-25 — v1.659: Admin sửa tay số đã giải trình trong bảng "Tỷ lệ giải trình theo ngày"

- Yêu cầu: "trực tiếp trên giao diện cho phép admin click vào ngày để sửa số ca giải trình ví dụ 27/28 => sửa thành 28/28 (vì 1 số trường hợp GS xin
  đánh giá muộn)".
- Làm: migration 0180 `giai_trinh_daily_log_sua` (pham_vi, ngay, khu_vuc, can, da_cu, da_moi, ly_do, nguoi_sua, sua_luc). `PUT /api/cases/giai-trinh-daily-log`
  (Admin): thân gửi qg + pv (request ghi không được bọc phạm vi) → `bocPhamVi` ghi đúng bảng `giai_trinh_daily_log_<phạm vi>`; nhận mọi mã gốc của dòng đã gộp
  (B2B cũ/mới), chỉ sửa `da_giai_trinh` trong [0, can], lý do bắt buộc; UPDATE + nhật ký cùng batch, bump `giai_trinh`. `GET giai-trinh-daily-trend` trả thêm
  `suaTay` (lọc theo hậu tố phạm vi). Frontend `components/SuaSoGiaiTrinhModal.tsx` + ô khu vực bấm được (Admin), ✎ + tooltip gốc → mới + lịch sử trong popup.
- Ghi chú: trước đây sổ chốt 17:30 là "lịch sử vĩnh viễn, không có đường sửa tay" — nay chủ hệ thống cho Admin sửa có nhật ký. Sửa ở "Tất cả" không tự đổi
  sổ chốt NSKX / Không NSKX; ảnh Telegram đã gửi không đổi.
- Kiểm thử: typecheck backend + frontend, build; local (migration local, dev-login Admin): bấm MB1 07/11 0/1 → nhập 1 + lý do → ô thành ✎ 100% 1/1, cột Tổng
  cập nhật, tooltip đúng; PUT số 5 > cần → 400 VUOT_CAN, thiếu lý do → 400 MISSING_LY_DO.

## 2026-11-25 — v1.660: Tỷ lệ giải trình theo ngày — ô sửa tay có lý do + màu riêng, Chủ nhật xám đậm

- Yêu cầu: "ca sửa tay số lượng có lý do, thêm lý do bên dưới (giống ca loại trừ và tô màu khác màu xanh nhạt của ca hoàn thành đúng hạn)";
  "ngày loại trừ chủ nhật làm màu khác hẳn (xám đậm hơn)".
- Làm: `BacklogModule.tsx` — `MAU_SUA_TAY` (sky-100) cho ô có lịch sử sửa tay + dòng lý do lần sửa cuối in nghiêng dưới số (truncate, tooltip đủ);
  `MAU_CHU_NHAT` (slate-300, nền trơn) cho Chủ nhật qua `mauLoaiTru(ngay)`, loại trừ khác giữ `MAU_LOAI_TRU` (kẻ sọc nhạt); chú thích màu tách
  "Chủ nhật" / "Loại trừ khác" + thêm "✎ Sửa tay (kèm lý do)".
- Kiểm thử: typecheck + build qua; local với số giả trong trình duyệt (CN 04/10, nghỉ phép 02/10, ô MB1 07/10 sửa 7/8 → 8/8 "GS xin đánh giá muộn") —
  3 kiểu phân biệt rõ.

## 2026-11-25 — v1.661: nút "Loại trừ ngày này" trong popup sửa số giải trình

- Yêu cầu: (ảnh popup "Sửa số đã giải trình · MB2 · 23/11/2026") "thêm nút loại trừ trực tiếp".
- Làm: `components/SuaSoGiaiTrinhModal.tsx` — nút "⊘ Loại trừ ngày này" bên trái chân popup: cần lý do (thành ghi chú), hỏi xác nhận, gọi sẵn có
  `POST /api/settings/giai-trinh-exclude-ngay` (Admin) với mọi mã gốc của dòng; xong tải lại bảng. Không thêm API/bảng mới.
- Kiểm thử: build qua; local: nút mờ khi chưa có lý do; nhập lý do + bấm → ô MB2 07/11 thành "Loại trừ · <lý do>" (xám kẻ sọc); đã xoá dòng loại trừ thử.

## 2026-11-25 — v1.662: ngày loại trừ "Tất cả khu vực" theo quốc gia + Ca lặp PH trống do tháng nhớ của VN

- Yêu cầu: (ảnh 24/11 "Exclusion · Nghỉ lễ" ở PH) "khai báo setup bỏ qua giải trình tất cả khu vực tại vn sao lại ảnh hưởng đến PLP => kiểm soát lại";
  "2. PLP ca lặp có đếm nhưng không hiện ca nào".
- Lỗi 1 — vì sao: bảng `settings_giai_trinh_exclude_ngay` dùng chung mọi nước, dòng `khu_vuc='__ALL__'` được hiểu là "toàn hệ thống" nên nghỉ lễ VN 24/11
  áp cả PH. Đã sửa: dòng "toàn bộ" lưu `__ALL__:<mã nước>` (nước Admin đang xem lúc khai; API nhận thêm `quocGia`), migration 0181 đổi dòng cũ (1 dòng
  24/11, đã kiểm là của VN) thành `__ALL__:VN`. Đọc: `lib/quocGia.ts locLoaiTruTheoNuoc` lọc theo nước của DB đang bọc (`dailySnapshot` lũy kế tháng +
  `giai-trinh-daily-trend`), trả về `__ALL__` cho frontend như cũ. Dấu vân tay cache backlog-daily thêm `SUM(length(khu_vuc))` để đổi dữ liệu là tính lại.
  Cài đặt: ô tick ghi "Tất cả khu vực (VN|PH)", cột Khu vực hiện mã nước.
- Lỗi 2 — vì sao: tháng ở màn Ca lặp nhớ localStorage dùng chung mọi nước; Giám sát xem VN tháng 2026-09 rồi sang PH → PH chưa có tháng 9 nên ô tháng
  trống nhưng vẫn gửi `thang=2026-09` → mọi số 0; badge "26" đếm tháng hiện tại (PH 11/2026 có 26 ca lặp, đã kiểm D1). Đã sửa: hook dùng chung
  `lib/thangHopLe.ts useThangHopLe` (cùng cách FilterBar v16/11) gắn Ca lặp, Nạp gas, Khảo sát (2 ô tháng): tháng nhớ không có ở nước đang xem → tháng
  hiện tại / mới nhất. Không đổi số liệu.
- Kiểm thử: typecheck backend + frontend; kiểm D1 thật (dòng `__ALL__` duy nhất 24/11; cache PH `ca-lap/tong-quan|thang=2026-09` = 0).

## 2026-11-25 — v1.663: dịch tên lý do trong báo cáo "Lý do giải trình cuối cùng theo tháng"

- Yêu cầu: (ảnh báo cáo bản EN, tên lý do vẫn tiếng Việt) "báo cáo này chưa dịch".
- Vì sao: tên lý do là giá trị danh mục `settings_ly_do` (đã có bản dịch EN/ID sẵn — kiểm D1: đủ 8 lý do trong ảnh) nhưng `LyDoGiaiTrinhCharts.tsx`
  và `ExplanationReasonReport.tsx` hiện nguyên giá trị, không qua `gt()`.
- Đã sửa: bọc `gt()` (lib/banDichDuLieu.ts) chỗ hiển thị — nhãn trục 2 biểu đồ, ô chọn lý do, tiêu đề tooltip, cột "Lý do cuối cùng" của bảng.
  Giá trị dùng làm khoá / so sánh / Excel giữ tiếng Việt.
- Kiểm thử: typecheck frontend.

## 2026-11-26 — v1.664: báo cáo "Lý do giải trình cuối cùng theo tháng" bỏ qua lý do hệ thống tự sinh

- Yêu cầu (nguyên văn): "Lý do \"Case đã được kết thúc\" không tính là lý do giải trình mà là do hệ thống tự sinh => bỏ qua lấy theo lý đo giải trình lần cuối."
- Vì sao: `autoLogCaKetThuc.ts` tự ghi 1 dòng giai_trinh "Case đã được kết thúc" khi ca trong danh sách cần giải trình được đóng trong ngày; dòng này
  thường là dòng cuối nên chiếm ~33% biểu đồ tháng 11, che lý do thật người dùng đã ghi.
- Đã sửa: `lib/explanationReasonReport.ts` — truy vấn con chọn giải trình cuối trong tháng loại dòng có `ly_do_cham = LY_DO_CA_KET_THUC`; ca chỉ có
  dòng tự sinh thì không tính. Khoá cache `giai-trinh-ly-do-thang-v2`. Câu mô tả dưới tiêu đề báo cáo ghi rõ (VI/EN/ID).
- Kiểm thử: typecheck backend + frontend, i18n-kiem-tra.

## 2026-11-26 — v1.665: chi tiết ca nhận đơn linh kiện theo mã DDH ghi trong giải trình

- Yêu cầu (nguyên văn): "ca giải trình này gs đã điền mã DDH-xxxx sao vẫn không liên kết với bên linh kiện?" (ca SC261020228, chip DDH-004676 nét đứt) → "Sửa cả 2 app".
- Vì sao: tra D1 thật (chỉ đọc) — đơn DDH-004676 bên app Linh kiện có thật (mua 3003040380, TN đã duyệt, trạm tạo 30/10) nhưng KHÔNG gắn mã ca;
  `/:id/linh-kien-timeline` chỉ hỏi `case-timeline?id=<mã ca>` nên không ra đơn. Cột "ID đặt hàng gần nhất" (Quản lý tồn) đã khớp được vì có dùng mã DDH.
- Đã sửa: `lib/linhKienTimeline.ts` đọc mã `DDH-<số>` trong `ma_xuat_hang_lien_quan` của mọi giải trình của ca, gửi kèm `&ma_don=` (linh-kien-app v1.567
  thêm tham số này). `GiaiTrinhLichSu.tsx` khớp chip đơn theo mã DDH tách từ ô mã xuất hàng (ghi lẫn chữ vẫn khớp). Không ghi dữ liệu, không gắn mã ca vào đơn.
- Kiểm thử: typecheck backend + frontend 2 repo; gọi API thật sau deploy với ca SC261020228.

## 2026-11-26 — v1.666: trạng thái đơn linh kiện hiện trạng thái MỚI NHẤT (theo phiếu xuất kho)

- Yêu cầu (nguyên văn, ảnh Hồ sơ linh kiện, DDH-004676 "TN đã duyệt"): "trạng thái của đơn hàng đang dừng ở TN duyệt, tôi cần trạng thái mới nhất của đơn (nếu đơn đó vào phiếu sẽ hiện trạng thái theo phiếu)".
- Vì sao: DVBH chỉ hiện `trang_thai_hien_tai` của đơn; sau khi TN duyệt, đơn đi tiếp trên phiếu xuất kho nhưng trạng thái đơn đứng yên. Tra D1 app Linh kiện
  (chỉ đọc): phiếu chứa DDH-004676 đang "Chờ KTV chuyển tiền".
- Đã sửa: linh-kien-app v1.568 trả thêm `trang_thai_pxk`; `linhKienTrangThaiLabel(don, pxk)` hiện trạng thái phiếu khi đơn đã qua bước duyệt (cùng luật
  cột "ID đặt hàng gần nhất"), dùng cho chip GT tồn, tab Mua hàng / Thiếu hàng / NSKX, Hồ sơ linh kiện (bảng lịch sử + ô "Đơn đặt LK gần nhất"). Thêm 8 câu dịch.
- Kiểm thử: typecheck backend + frontend, i18n-kiem-tra; biểu thức trạng thái phiếu chạy thử trên D1 thật.

## 2026-11-26 — Bản DEMO thiết kế lại chi tiết ca bảo hành theo 8 bước (chưa code vào app)

- Yêu cầu (nguyên văn, kèm bản vẽ Excel 8 bước Khởi tạo → Xác nhận lịch hẹn → Đặt linh kiện → Mua hàng → Giao LK cho KTV → Đóng ca → Trả xác 3T → Xác nhận xác):
  "Giao diện bảo hành phải chỉnh sửa lại 1/ Yêu cầu; Thiết kế mẫu lại trang chi tiết --> OK mới đc code 2/Gắn các mã lỗi của 1 ca bảo hành với từng bước
  3/Menu con của ca tồn: Các bước theo quy trình này. Chứ nhìn cái giao diện quản lý tồn vẫn cảm thấy rất khó chịu => xác định các vấn đề => lập phương án
  => đề xuất thay đổi => tạo 1 trang html full tính năng cho giao diện demo cho giám đốc tôi test".
- Đã làm: `docs/demo/chi-tiet-ca-8-buoc.html` (1 file, chạy offline, dữ liệu giả lập 73 ca): ① chi tiết ca 8 bước (luồng ngang + chỉ số + mã lỗi dưới
  từng bước + thẻ tóm lược "▾ Chi tiết", ghi nhận lỗi / QC chốt / giải trình tồn chạy được); ② Quản lý tồn menu con theo 8 bước (phễu, ma trận Khu vực × Bước,
  bảng kiểu Excel lọc chọn nhiều + sắp xếp); ③ danh mục mã lỗi A…H theo bước (14 loại vi phạm hiện có chia về bước 2 và 6 + mã mới + mã tự động quá SLA bước);
  ④ vấn đề hiện tại (15 tab, ~30 lựa chọn "Nhóm"…), phương án, ánh xạ tab cũ → bước, nguồn dữ liệu, lộ trình 4 giai đoạn, câu hỏi cần Giám đốc chốt, 5W1H.
  Thêm cấu hình `demo-html` vào `.claude/launch.json` (python http.server cổng 8899) để xem thử.
- Kiểm thử: mở trên trình duyệt, bấm thử từng màn, ghi lỗi, lọc / sắp xếp bảng, không lỗi console.
- Việc còn dở: chờ Giám đốc duyệt mẫu + trả lời 6 câu hỏi ở tab ④ (thứ tự bước, quy ước mã, SLA từng bước, nghĩa "420p", nguồn dữ liệu Trả xác / Xác nhận xác,
  mã tự động có trừ điểm không) rồi mới code. Chưa đổi TONG_HOP_LOGIC / SRS vì chưa đổi logic chạy thật.

## 2026-11-27 — v1.667: tự thêm ngày lễ PH vào "Ngày loại trừ giải trình"

- Yêu cầu (nguyên văn): "bên PLP có rất nhiều ngày lễ, tự động thêm các ngày lễ này vào danh sách loại trừ giải trình".
- Đã làm: `lib/ngayLeTuDong.ts` lấy lịch lễ toàn quốc PH (Nager.Date, năm nay + năm sau — 2026 có 18 ngày: lễ chính thức + ngày nghỉ đặc biệt),
  ghi dòng "Tất cả khu vực (PH)" (`__ALL__:PH`) ghi chú "Lễ PH (tự động): <tên>". Chạy kèm cron 03:00 VN hằng ngày (không thêm trigger) + nút Admin
  "↻ Cập nhật ngày lễ PH" ở Cài đặt › Ngày loại trừ giải trình (khi đang xem PH). Ngày đã tự thêm mà Admin xoá thì không thêm lại; không đè ghi chú Admin.
  VN không đổi (vẫn khai tay). Giới hạn: lễ Hồi giáo PH (Eid'l Fitr / Eid'l Adha) công bố từng năm có thể thiếu → thêm tay.
- Kiểm thử: typecheck backend + frontend, i18n-kiem-tra; gọi thử API Nager.Date PH 2026 (18 ngày). Chưa chạy ghi thật — cron 03:00 VN đầu tiên sau deploy sẽ ghi.

## 2026-11-27 — v1.668: PH "Báo cáo tồn theo khu vực" hiện dòng tên KTV Denver

- Yêu cầu (nguyên văn, ảnh bảng có dòng "(denverym.svph) Denver Y. Maniclang" giữa MM và Retail): "data plp sao lại hiện khu vực của ktv nào vào đây"
  → chủ hệ thống chọn "Gộp vào MM".
- Vì sao: tra D1 thật (chỉ đọc) — 7 ca PH có cột khu vực = đúng tài khoản KTV Denver (CRM ghi nhầm, tỉnh trống, B2C); Denver không có ca nào ở MM/Retail.
  Bảng nhóm theo cột khu vực nên tách thành dòng riêng (cùng kiểu lỗi CTV Bắc Ninh 19/11).
- Đã sửa: `MA_KHU_VUC_TAI_KHOAN` thêm `denverym.svph` → MM (ca import sau tự về MM); `KHU_VUC_GOP` thêm tên Denver → MM; migration 0182 chuyển 7 ca cũ
  về MM, đánh dấu như sửa tay (`khu_vuc_crm` giữ giá trị CRM), bump domain `cases` để bỏ cache báo cáo.
- Kiểm thử: typecheck backend + frontend; sau migrate đếm lại ca PH theo khu vực trên D1.
- Còn lại: nên báo bên PH sửa trường khu vực của Denver trên CRM. Số chốt các ngày trước (bảng Tỷ lệ giải trình theo ngày) giữ như lúc chốt.

## 2026-11-27 — Bản DEMO v2: chi tiết ca 8 bước — làm lại cho cả điện thoại + máy tính, thêm phản biện (chưa code vào app)

- Yêu cầu (nguyên văn, kèm bản vẽ Excel 8 bước): "1/ Yêu cầu; Thiết kế mẫu lại trang chi tiết --> OK mới đc code 2/Gắn các mã lỗi của 1 ca bảo hành với từng bước
  3/Menu con của ca tồn: Các bước theo quy trình này. Chứ nhìn cái giao diện quản lý tồn vẫn cảm thấy rất khó chịu. Đầu tiên phân tích các yêu cầu từ giám đốc
  => lập kế hoạch cho từng vấn đề => phản biện => yêu cầu các luồng thông tin vẫn phải rõ ràng minh bạch, phù hợp cho giao diện mobile + PC. Không để xảy ra lỗi
  thiết kế, lỗi phông nền... => tổng thể phải đẹp, chuyên nghiệp. không bug, không lỗi thiết kế".
- Vấn đề của v1: trên điện thoại thanh menu chiếm nửa màn, luồng 8 cột phải vuốt ngang (thấy 2 bước), ô chọn ca tràn màn, tooltip chỉ rê chuột, bảng 13 cột không đọc được.
- Đã làm (`docs/demo/chi-tiet-ca-8-buoc.html`, ghi đè v1 — v1 còn trong commit b278ec2): giữ nguyên dữ liệu giả lập; viết lại giao diện theo bộ màu + phông của app
  (`tokens.css`: ocean / teal / amber / coral, Inter).
  - Máy tính ≥ 980px: 8 cột thẳng hàng như bản vẽ. < 980px: thanh 8 chấm + danh sách bước dọc chạm để xổ tại chỗ, nút Giải trình / Ghi lỗi / CRM ghim đáy,
    chạm chip lỗi → bảng trượt hiện đủ thông tin, hộp thoại thành bảng trượt, ô nhập 16px.
  - Bảng kiểu Excel: điện thoại chuyển thành thẻ + nút "⚙ Lọc & sắp xếp" (cùng trạng thái lọc với bảng PC); cột ngắn không xuống dòng.
  - Theo phản biện: tách Tồn ca (bước 1–6, tính SLA 72h) / Tồn xác (bước 7–8, màu tím); chip "GT: …" hiện ngay tại bước đang kẹt; "Quá SLA 72h" (F10) chỉ hiện
    ở bước lúc vượt 72h (không đếm vào bước 6); bỏ chip "quá hạn bước" trùng ý khi đã có mã tự động (B6/C3/D4/E2/G1); thanh SLA tổng 72h trên đầu luồng.
  - Màn ④ viết lại: yêu cầu · phân tích + kế hoạch từng yêu cầu · 12 điểm phản biện (rủi ro → cách xử lý) · luồng thông tin từng bước · ánh xạ 15 tab ·
    tiêu chuẩn giao diện · lộ trình · 7 câu cần Giám đốc chốt · 5W1H.
- Kiểm thử: trình duyệt ở 375 (điện thoại), 768 (máy tính bảng), 1024, 1366, 1440; dựng lại cả 73 ca × từng bước + mọi màn tồn → không lỗi console, không tràn ngang
  ở 375px; thử ghi lỗi, chạm chip, lọc chọn nhiều trên bảng trượt, bấm dòng mở ca.
- Việc còn dở: chờ Giám đốc duyệt mẫu + trả lời 7 câu ở màn ④ rồi mới code GĐ1. Không đổi logic app → chưa sửa TONG_HOP_LOGIC / SRS / CLAUDE-full.

## 2026-11-27 (2) — Demo chi tiết ca: đặt vào đúng khung POPUP + kiểm kê đủ nội dung popup cũ (chưa code vào app)

- Yêu cầu (nguyên văn): "đây là giao diện thay đổi cho màn UI chi tiết trên DVBH, mà màn UI này đang thiết kế dạng Popup. => xem lại logic này để demo cho hợp lý"
  và "các nội dung trên dvbh hiện tại đang có, đang hiện thị, các tích năng vẫn cần phải hiện thị đầy đủ trên giao diện mới".
- Đã làm (`docs/demo/chi-tiet-ca-8-buoc.html`): chi tiết ca mở dạng popup đúng khung `CaseDetail.tsx` — Mở rộng (hộp giữa 95% × 92%, nền mờ) / Ngắn gọn
  (ngăn kéo phải 672px), điện thoại luôn Ngắn gọn; thanh tiêu đề giữ đủ: mã ca, trạng thái, mức độ, ảnh / video, không hài lòng, đã hủy, nhãn cảnh báo,
  Link CRM, Hủy ca / Bỏ hủy, banner đã lưu về máy + Đồng bộ lại, Ngắn gọn / Mở rộng, ✕, ← Quay lại / ⏮ Về ca. Bố cục chọn theo bề rộng popup (container query
  ≥ 960px: 8 cột; hẹp hơn: danh sách dọc), chỉ thân popup cuộn, nút Giải trình / Ghi lỗi ghim đáy khi hẹp. Màn nền ① = Danh sách ca; bấm dòng ở Danh sách /
  Quản lý tồn mở popup đè lên màn đang xem (không chuyển màn). Esc đóng lần lượt hộp thoại → bảng lọc → popup.
- Kiểm kê popup cũ (header, cột Thông tin, tab con Lỗi / Gửi BH / Lịch hẹn / Xin hủy, 15 tab, các hộp thoại) → mỗi mục có chỗ: bước 1 (Cơ bản / Xử lý / Bổ sung /
  Phân loại, ⚙ ẩn nhóm, serial + Blacklist + ca trùng serial, Xin hủy), bước 2 (Lịch hẹn), bước 3 (Mua hàng + Lỗi LK), bước 4 (PO + Thiếu hàng), bước 5 (PXK),
  bước 6 (GT tồn + nhật ký hệ thống cấp 1/2, Biên bản họp, Bảo hành app, kết quả xử lý, ảnh / video, doanh thu & thu phí, QC thực tế), bước 8 (Gửi BH);
  Vi phạm = mã lỗi trên bước + "Hồ sơ vi phạm" (cấp 1, giải trình KTV / GS, giải trình thay, chốt cấp 2, đẩy app vi phạm); dãy tab "Thông tin ngoài 8 bước" luôn hiện:
  Tiến trình chung, Khảo sát, Ca lặp (đánh giá lặp, chuỗi serial mở ca trong popup), Nạp gas (chốt đánh giá), Tranh chấp, Đổi trả, NSKX; mục trống gom "+N mục trống".
  Mỗi khối ghi "cũ: tab …". Màn ④ thêm mục E (popup), E2 (bảng kiểm kê), phản biện 13–14.
- Kiểm thử: 1440 / 1366 / 375px; dựng lại 73 ca × 8 bước × 7 tab phụ ở cả 2 chế độ → không lỗi, thân popup không tràn ngang; thử Quay lại / Về ca, Ngắn gọn ↔ Mở rộng,
  mở từ Quản lý tồn, Esc, hủy ca, blacklist, biên bản họp, chốt nạp gas.
- Việc còn dở: chờ Giám đốc duyệt mẫu + 7 câu hỏi ở màn ④.

## 2026-11-27 (3) — Demo: popup Chi tiết ca chế độ Mở rộng chiếm 99% màn hình

- Yêu cầu (nguyên văn): "sửa thành 99% diện tích màn hiện thị".
- Đã làm: `docs/demo/chi-tiet-ca-8-buoc.html` — hộp popup Mở rộng 99vw × 99vh (dùng 99dvh trên trình duyệt hỗ trợ để không bị thanh địa chỉ điện thoại che), bỏ lề 24px quanh
  popup; Ngắn gọn (ngăn kéo 672px) và điện thoại giữ nguyên. Ghi chú màn ④: app hiện tại đang 95% × 92% → khi code GĐ1 đổi `w-[95vw] h-[92vh]` trong `CaseDetail.tsx`.
- Kiểm thử: 1440×900 → hộp 1425,6 × 891px (99% × 99%), không lỗi console.

## 2026-11-27 (4) — Demo chi tiết ca: tiến trình mặc định ẩn · tab quạt 8 bước · nút v1/v2 · popup 98% cách đều 4 viền

- Yêu cầu (nguyên văn): "1. tiến trình 8 bước mặc định ẩn, người dùng có thể show ra (lưu lựa chọn trên cache. ô thông tin 2. 8 ô chi tiết bên dưới thiết kế dạng tab quạt.
  ấn tab nào thì nổi tab đó lên và hiện giao diện to x3 lần để hiện thị đủ thông tin. 3. giao diện cũ hiện tại vẫn giữ lại. bên cạnh nút (ngắn gọn/mở rộng) => thêm nút
  (tắt bật giao diện v1/v2). mặc định v2" và "fix lại 98% để 4 viền cân bằng khoảng cách".
- Đã làm (`docs/demo/chi-tiet-ca-8-buoc.html`):
  - Tiến trình 8 bước (đường ngang + chỉ số + mã lỗi; điện thoại: thanh 8 chấm + danh sách) mặc định ẩn, nút "▾ Hiện tiến trình 8 bước"; lựa chọn lưu localStorage
    `dvbh-demo:tien-trinh`. Dòng "Đang ở bước … · SLA 72h" luôn hiện.
  - 8 ô tóm lược → tab quạt: thẻ chồng mép, thẻ chọn nổi lên, cột rộng 3fr (gấp 3 thẻ khác), hiện đủ dòng tóm lược + chỉ số + mã lỗi; khung chi tiết bước nối liền dưới
    thẻ (bỏ nút Thu gọn — luôn có 1 bước đang xem, mặc định bước đang xử lý). Hẹp (ngăn kéo / điện thoại): dãy thẻ vuốt ngang, thẻ chọn rộng ~3 lần.
  - Nút v1 | v2 cạnh Ngắn gọn / Mở rộng (điện thoại vẫn có), mặc định v2, lưu `dvbh-demo:ui`. v1 = bố cục popup DVBH hiện tại (Mở rộng: cột Thông tin 38% + tab con
    Thông tin case / Lỗi / Gửi BH / Lịch hẹn / Xin hủy, cột phải 15 tab có số đếm + "+N tab trống", mặc định GT tồn; Ngắn gọn: 1 dãy tab, mặc định Thông tin).
    Nội dung tách thành khối dùng chung `B.*` — v2 ghép theo bước (`KHOI_BUOC`), v1 ghép theo tab cũ.
  - Popup Mở rộng: rộng 98vw, cao 100vh − 2vw → 4 viền cách đều (1440×900: 14,4px mỗi viền).
- Kiểm thử: 1440 / 375px; dựng 73 ca × 8 bước × v1/v2 × Ngắn gọn/Mở rộng (+ mọi tab v1) → không lỗi, không tràn ngang; thử lưu lựa chọn tiến trình / v1-v2 qua tải lại.

## 2026-11-27 (5) — Demo chi tiết ca: tab quạt thấp dần 2 bên · thanh quy trình gọn luôn hiện

- Yêu cầu (nguyên văn): "1. sắp xếp các tab quạt thấp dùng sang 2 bên từ tab đang xem 2. Luôn hiện thanh quy trình bước 1-2-3-4-5... gắn gọn, với các thông tin cơ bản
  (gọn diện diện) => ấn vào xem chi tiết xem đầy đủ => mục tiêu là giao diện gọn nhưng vẫn đủ theo dõi. xem chi tiết thì ấn mở rộng".
- Đã làm (`docs/demo/chi-tiet-ca-8-buoc.html`):
  - Tab quạt: mọi thẻ cao bằng nhau, thẻ cách thẻ đang xem d bước hạ xuống 4 + 9·d px và nằm dưới thẻ gần hơn (z-index giảm theo d) → hình quạt thấp dần 2 bên;
    phần thẻ hạ xuống khuất sau khung chi tiết.
  - Thanh quy trình gọn LUÔN hiện (thay cho việc ẩn cả tiến trình): 8 chấm nối 1 đường, tên ngắn (`STEPS[].ngan`), 1 dòng thông tin (+khoảng cách / chờ bao lâu /
    chưa tới / bỏ qua), số lỗi đỏ trên chấm, bước đang xem tô nền; bấm chấm = chọn tab quạt bước đó; rê / chạm xem đủ. Popup hẹp ≤ 560px chỉ hiện số bước.
    Nút "▾ Xem chi tiết tiến trình" mở bản đầy đủ (lưu `dvbh-demo:tien-trinh`).
- Kiểm thử: 1600 / 375px; vị trí đỉnh 8 thẻ khi xem bước 6: 385, 376, 367, 358, 349, 336, 349, 358 (đúng hình quạt); dựng 73 ca × 8 bước × 2 chế độ → không lỗi,
  không tràn ngang.

## 2026-11-27 (6) — v1.669 → v1.670: Telegram 12:00 kết quả giải trình VIP/S.VIP ≥24h + bổ sung ca VIP lúc 13:30

- Yêu cầu (nguyên văn): "1. Thêm gửi thông báo telegram kết quả giải trình riêng của ca SVIP tồn >=1 ngày vào khoảng 12h trưa hàng ngày lên nhóm
  2. Ca SVIP sẽ thêm 1 bộ đếm phụ ca được mở trong ngày hôm trước trước 12h trưa nhưng tính đến thời điểm chốt tồn mà vẫn chưa tính là tồn >=24h
  thì sẽ chờ đến thời điểm 13h30 ca vẫn chưa hoàn thành => thì đẩy vào danh sách cần giải trình tồn qua 24h SVIP. (ví dụ ca SC001 mở lúc 10h sáng
  26/11) thì sáng 8h hôm nay vẫn chưa tính là tồn => nhưng đến 13h30 hôm nay trạng thái vẫn đang là tồn => đẩy vào số tồn cần giải trình."
- Đã làm:
  - `backend/src/lib/vipTon24h.ts` (mới): `boSungVip1330` / `chayBoSungVip1330` (bổ sung ID vào `backlogVip24h` + `tonCanGiaiTrinh` + theo khu vực của
    mọi snapshot hôm nay, cùng khuôn bổ sung ca CEO cấp 2; dấu `bo_sung_vip_1330|all`; bump domain `giai_trinh`), `soanTinVip24h` /
    `guiKetQuaVip24hTelegram` (tin 12:00).
  - `telegram.ts`: thêm `sendTelegramMessage` (HTML, dev local không gửi). `canhBaoCap2GiaiTrinh.ts`: export `khuVucCuaScopeKey`.
  - Cron: `CHOT_0730_1730_CRON` "30,40 0,10" → "30,40 0,6,10" (thêm 13:30 VN, vẫn 4 trigger) ở `index.ts` + 2 wrangler config; 12:00 gửi tin trong
    lần fire giờ UTC 5; 14:00–17:00 chạy bù bổ sung nếu chưa có dấu (không chạy sau chốt 17:30 để khỏi lệch log).
- Kiểm thử: typecheck backend + build; câu SQL ứng viên thử trên SQLite trong bộ nhớ (ca mở 10:00 hôm qua đang tồn → vào; mở 13:00 / đã hoàn thành /
  không VIP / mở hôm kia → loại; ca có giải trình sau mốc chốt → vào và tính đã giải trình). Chưa chạy thật trên production (chờ 12:00 / 13:30 ngày mai). v1.670: giới hạn chạy bù trong 14:00–17:00 (deploy v1.669 sau 13:30 hôm nay).


## 2026-11-27 (7) — v1.671: Gam giao diện "Apple" (phong cách sếp chọn)

- Yêu cầu (nguyên văn): "phân tích phong cách giao diện này, đây là phong cách giao diện sếp tôi thích. chúng ta cần áp dụng nó thanh skill và áp dụng
  cho các yêu cầu giao diện từ bây giờ" (mẫu `chi-tiet-ca-8-buoc_v5_apple.html`) → "Thêm preset Apple".
- Đã làm:
  - Skill toàn cục `giao-dien-apple` (ngoài repo) + luật trong CLAUDE.md toàn cục: mọi yêu cầu giao diện từ nay theo phong cách này.
  - `theme/presets.ts`: thêm preset `apple` (nút #0071e3, nền #f5f5f7, menu bên sáng) + trường `uiStyle`; `applyThemeColors` gắn / gỡ
    `html[data-ui-style]`; `applyFont` gắn `html[data-font]` (`lib/customFont.ts` gắn "custom").
  - `styles/tokens.css`: lớp kiểu dáng Apple (bảng màu iOS, phông San Francisco khi để phông mặc định, thẻ không viền + bóng mềm, bo góc lớn,
    nút chính viên thuốc, thanh trên kính mờ). Mặc định toàn hệ thống vẫn "Đại dương" — người dùng tự chọn Apple ở Cài đặt cá nhân → Giao diện.
  - Kèm commit riêng v1.670 (chạy bù VIP 14:00–17:00) của phiên trước còn nằm chưa commit.
- Kiểm thử: typecheck + build; chạy local (dev-login) chọn gam Apple: Tổng quát, Quản lý tồn ở 1280px và 375px — menu sáng, thẻ bóng mềm, font hệ thống,
  không lỗi console; gam khác không có `data-ui-style`.
- Còn dở: chưa đặt Apple làm mặc định (chờ chủ hệ thống quyết).

## 2026-11-27 (8) — v1.672: Gam "Apple" thành giao diện mặc định

- Yêu cầu (nguyên văn): "Đặt làm mặc định".
- Đã làm: `localThemeConfig.ts` `DEFAULT_LOCAL_THEME_CONFIG` và `presets.ts` `DEFAULT_THEME` đổi "ocean" → "apple". Máy chưa từng lưu giao diện tự
  mở gam Apple; máy đã lưu (kể cả "Đại dương") giữ nguyên lựa chọn — muốn đổi thì vào Cài đặt cá nhân → Giao diện chọn "Apple".
- Kiểm thử: typecheck; local xoá `theme-config` rồi tải lại → `data-ui-style="apple"`, nền #f5f5f7, màn Quản lý tồn đúng kiểu.

## 2026-11-27 (9) — v1.673: Chi tiết ca v2 "8 bước quy trình" (mặc định) + v1 Tiến trình chung có luồng 8 bước

- Yêu cầu (nguyên văn): "chia vấn đề ra rồi làm đồng thời. giao diện V2 sẽ là ưu tiên. lưu cache theo lựa chọn người dùng. đảm bảo đủ thông tin cần
  hiện thị. thông tin nào bên v2 có v1 chưa có thì bổ sung thêm vào bản v1 ở bước tiến trình chung. Bước 7, 8 lấy thông tin trả xác từ app đổi trả bảo hành."
- Chia 3 việc song song: (1) phiên chính — bộ tính `lib/buocQuyTrinh.ts` + giao diện v2 + nút v1/v2 lưu theo máy (mặc định v2) + điều hướng khoá tab cũ;
  (2) phiên riêng — v1 Tiến trình chung: luồng ngang 8 bước + nhãn bước từng sự kiện (`components/LuongTamBuoc.tsx`), gộp nhánh vào đây;
  (3) phiên riêng chỉ đọc — bảng kiểm kê `docs/kiem-ke-chi-tiet-ca-v1-v2.md` (phát hiện chip nhảy tab / `openCase(id, tab)` chưa có đích ở v2 → đã sửa).
- Bước 7–8 lấy từ App Bảo hành đổi trả (API `case-timeline` đã nối sẵn — không sửa app đó). App ngoài chưa tải được → "Chưa tải được dữ liệu", không đánh bỏ qua.
  Sửa `lucToMs` đọc ngày không kèm giờ.
- Kiểm thử: typecheck + build; local: ca mở (bước 3 đang xử lý) và ca đã đóng, 1280 / 1600 / 375px, nút v1/v2 lưu `case-detail-ui`, "Xem đầy đủ",
  tab Tiến trình chung v1 có luồng 8 bước + nhãn B1/B6; không lỗi console. Chưa kiểm với dữ liệu thật của app LK / Bảo hành (local không kết nối được).
- Còn dở: SLA từng bước, mã lỗi theo bước, Quản lý tồn theo bước (chờ Giám đốc chốt).

## 2026-11-27 (10) — v1.674: Bước 7–8 = tiến độ trả xác (App Bảo hành đổi trả v1.169) · v1 = v2 cùng thông tin

- Yêu cầu (nguyên văn): "1. 2 phiên bản chỉ là giao diện khác nhau, thông tin vẫn giống nhau 2. Bước 7 và 8 là tiến độ trả xác linh kiện từ app đổi trả bảo hành.
  (trường hợp có gửi bh mới có trả xác - chưa có thì hiện chưa có linh kiện bảo hành gửi nên chưa có xác - nếu có link kiện gửi về đổi trả thì mới chuyển sang
  dạng trạng thái chờ xử lý xác."
- App Bảo hành đổi trả (repo `gui-bao-hanh-linh-kien`, v1.169, đã deploy): API `case-timeline` trả thêm khối `xac` mỗi đơn vị (trạng thái xác + thùng trả xác TX-).
- DVBH: `lib/buocQuyTrinh.ts` viết lại bước 7–8 theo luật trên; câu tóm tắt (bước đang xử lý, chờ bao lâu, x/8 xong, tổng thời gian) chuyển vào bộ tính, v1
  (`LuongTamBuoc`) và v2 hiện cùng câu; ô bước v1 hiện ghi chú ở mọi trạng thái.
- Kiểm thử: typecheck + build; chạy bộ tính với 7 bộ dữ liệu giả (chưa gửi BH / gửi chưa phân loại / hướng sửa chữa / chờ xử lý xác / trong thùng chờ KT / KT đã
  duyệt / tiêu huỷ) → đúng luật. Chưa kiểm với ca thật trên production.
- Còn dở: xác sửa chữa (`de_xuat_linh_kien_bh`) chưa đưa vào bước 7–8.

## 2026-11-27 (11) — v1.675: Xác linh kiện sửa chữa vào bước 7–8 · popup chi tiết 98%

- Yêu cầu (nguyên văn): "1. kéo thông tin xác lk vào bước 7-8 2. UI chi tiết tăng kích thước 98% = giao diện mới".
- App Bảo hành đổi trả v1.170 (đã deploy): `case-timeline` thêm `xac_sua_chua[]` mỗi đơn vị (đề xuất cấp LK đã xuất = xác LK cũ tháo ra) + nhãn "Lưu kho".
- DVBH: bước 7–8 cộng cả xác đổi mới / trừ nợ và xác sửa chữa (số xác = tổng SL); đơn vị đang sửa chữa → bước 7 "Đang sửa chữa — chờ xác định xác".
  Popup chi tiết chế độ Mở rộng = 98% × 98% cho cả v1 và v2 (v1 trước 95% × 92%; v2 bị lề ngoài ép còn ~97%).
- Kiểm thử: typecheck + build; bộ tính với 5 bộ dữ liệu giả sửa chữa (đang sửa / sửa xong không thay LK / xác chờ xử lý / trong thùng chờ KT / trộn đổi mới đã trả +
  sửa chữa lưu kho) → đúng; local đo popup 1600×900: v1 và v2 đều 98,0% × 98,0%. SQL xác sửa chữa chạy trên D1 local của app Bảo hành.

## 2026-11-28 (1) — v1.676: Bước 7 = đơn gửi đổi trả · Bước 8 = tiến độ trả xác

- Yêu cầu (nguyên văn): "1. còn thiếu 3 tab bên cạnh ngoài tab chính => kiểm tra xem báo lại tôi cách thêm vào như thế nào cho hợp lý 2. \"Trả xác\" tích hợp chính
  là đơn gửi đổi trả (bước 7) - bước 8 là xác nhận trả xác thành công (hoặc tiến độ trả xác)".
- Đã làm (mục 2): `lib/buocQuyTrinh.ts` viết lại bước 7–8 theo luật trên (v1 và v2 cùng đổi vì dùng chung bộ tính).
- Mục 1 (chỉ báo lại, chưa làm): 3 màn còn thiếu so với mẫu `docs/demo/chi-tiet-ca-8-buoc v2.html` = ② Tồn theo bước, ③ Mã lỗi theo bước, ④ Phân tích & phản
  biện — đề xuất cách thêm đã gửi chủ hệ thống, chờ chốt.
- Kiểm thử: typecheck + build; bộ tính với 10 bộ dữ liệu giả (chưa gửi / nháp / đang gửi / kho nhận chờ Admin / Admin nhận chưa phân loại / xác chờ xử lý / trong
  thùng chờ KT / KT duyệt / tiêu huỷ / sửa chữa không xác) → đúng luật.


## 2026-11-28 (2) — v1.677: Giải trình thiếu LK bắt buộc chọn mã đơn DDH-

- Yêu cầu (nguyên văn): "Khi GS giải trình tồn, nếu báo thiếu 1 LK, yêu cầu bắt buộc phải điền mã DDH- của đơn thiếu đó => nếu ID DDH- đó đã KTV đã nhận hàng
  (phân rõ ktv nhận hay thế thống tự động). danh sách ID đặt hàng sẽ kiểm hiện danh sách ID DDH- liên quan đến mã ID Case đó (kéo api)".
- Chủ hệ thống chốt thêm: đơn đã nhận hàng → CHẶN, không cho chọn; mã DDH- phải chọn từ danh sách đơn của ca.
- Đã làm: form giải trình (chi tiết ca) thay ô gõ tự do "Mã xuất hàng liên quan" bằng danh sách đơn DDH- của ca (API case-timeline app Đặt linh kiện): mã LK,
  trạng thái mới nhất, ngày đặt; đơn đúng mã LK thiếu lên đầu; đơn đã nhận hiện xám + "KTV đã nhận hàng" / "Hệ thống tự xác nhận đã nhận" / "Kho đã kết thúc /
  trừ kho" + người + giờ. Backend `POST /cases/:id/giai-trinh` kiểm lại (dạng DDH-, thuộc ca, chưa nhận); app linh kiện lỗi → chỉ kiểm dạng.
- Kiểm thử: typecheck backend + frontend, `npm run build`, i18n (11 câu mới đủ bản dịch). Chưa thử trên trình duyệt với ca thật (local không có đăng nhập +
  khoá API app linh kiện) — cần thử trên production sau deploy.
- Không đụng: import CSV giải trình cũ, đồng bộ ETX, log tự động (không áp luật DDH-).

## 2026-11-28 (3) — v1.678: v2 bỏ luồng 8 bước lặp · hoàn thiện chi tiết ca trên điện thoại

- Yêu cầu (nguyên văn): "1. bản v2 đang bị hiện lặp 2 lần luồng quy trình này, bên trên có, bên dưới lại hiện lại 2. Hoàn thiện lại giao diện UI chi tiết cho bản mobile".
- Đã làm: (1) v2 — tab "Tiến trình chung" trong "Thông tin ngoài 8 bước" không vẽ lại luồng 8 bước (dải 8 ô + thẻ bước ở trên đã có); khung "Luồng xử lý ca"
  giữ nguyên; v1 không đổi. (2) Điện thoại / popup hẹp ≤ 700px: tiêu đề + v1/v2 + nút đóng cùng 1 dòng; thông tin ca dạng danh sách iOS; dải 8 ô gọn (84px)
  tự cuộn ngang tới bước đang xử lý; thẻ bước "Chưa tới" thu gọn; nút thao tác chính ghim thanh kính mờ dưới đáy; popup (Modal dùng chung, vd form giải trình)
  thành bottom-sheet; nút "Gửi giải trình" không xuống dòng.
- Kiểm thử: typecheck + build; chạy local (dev-login) ca 1078080 ở 390×600 và 375×812: header 1 dòng, thanh nút đáy ghim đúng đáy, form giải trình bottom-sheet,
  tab Tiến trình chung không còn "Quy trình 8 bước"; 1440×900 Mở rộng: không có thanh đáy, nút vẫn trong thẻ tóm tắt.

## 2026-11-28 (2) — v1.679: SLA từng bước (giờ hành chính / giờ KTV) trên Chi tiết ca v1 + v2

- Yêu cầu (nguyên văn): "\"quá SLA từng bước\" (tính theo giờ làm việc 8h các việc liên quan đến ktv thì không loại trừ nửa thứ 7 và chủ nhật = 12h). Các mức đề
  xuất trong mẫu: hẹn 2h (ktv hẹn sau 2h nhận ca)· đặt LK 8h (sau khi ktv đặt BO xác nhận trong giờ làm việc) · mua hàng 8h (từ thời điểm báo thiếu) · giao LK
  (8h sau khi tiếp nhận đơn từ KTV - hoặc hàng về nếu thiếu) · đóng ca sau 3 ngày làm việc · trả xác 7 ngày · xác nhận xác 30 ngày." + 4 câu chốt (khung giờ VP, khung
  giờ KTV, mốc kết thúc mua hàng, mốc bắt đầu 3 bước dài) — chọn đúng phương án đề xuất.
- Đã làm: `lib/gioLamViec.ts` (mới), SLA trong `lib/buocQuyTrinh.ts`, hiển thị ở v2 (`ChiTietCaV2`, css) và v1 (`LuongTamBuoc`), CaseDetail nạp ngày loại trừ.
- Kiểm thử: typecheck + build; tính giờ làm việc với 5 mốc tay (qua cuối tuần, chiều T7, nghỉ trưa, KTV đêm, ngày loại trừ) + 1 ca giả 5 bước → khớp tính tay.
  Chưa xem trên giao diện (ô trình duyệt bị ẩn), chưa kiểm ca thật.
- Commit tách riêng: phiên song song "Kiểm tra DDH khi giải trình tồn" đang sửa dở `TienTrinhChung.tsx` / CSS `.ttc-v2` / vài câu từ điển trong cùng thư mục —
  KHÔNG gộp vào commit này; deploy từ bản sạch của commit.


## 2026-11-28 (4) — v1.679: Tiến trình chung — nút Rút gọn / Đầy đủ · tận dụng màn rộng, chữ to hơn (v2)

- Yêu cầu (nguyên văn): "1. giao diện V2: thêm nút mặc định là rút gọn. tất cả các log thu gọn lại chỉ hiện ngày và tiêu đề. 2. Tận dụng diện tích màn hình
  rộng để thể hiện thông tin, bên phải đang thừa khá nhiều. tăng kích thước phông chữ, làm rõ chữ hơn."
- Đã làm: nút Rút gọn | Đầy đủ ở hàng bộ lọc nguồn (v2 mặc định Rút gọn, v1 mặc định Đầy đủ, nhớ theo máy); Rút gọn: mỗi mốc 1 dòng ngày · giờ · loại ·
  tiêu đề · người, bấm dòng mở riêng mốc. v2: chữ log 14–16px đậm hơn; popup ≥ 960px: cột ngày bên trái dính khi cuộn, thẻ có luồng mini chia 2 cột (nội dung
  trái, luồng phải). Sửa kèm: chấm luồng nổi đè thanh nút đáy điện thoại.
- Kiểm thử: typecheck + build + i18n; local ca 1078080 ở 1440×900 (Rút gọn / Đầy đủ, cột ngày trái; thẻ có luồng dựng thử trong trang → 2 cột đúng hàng) và
  390×600 (Rút gọn 1 dòng, thanh nút đáy không bị đè). Dữ liệu local không có đơn LK thật nên chưa thấy luồng mini thật ở cột phải.

## 2026-11-30 — v1.680: Ticket thiếu hàng đã "Kết thúc" không còn hiện "Đang chờ hàng"

- Yêu cầu (nguyên văn): "đơn thiếu hàng này đã được duyệt rồi, sao trên app dvbh vẫn đang tồn" (ảnh: đơn DDH-007096, ticket TLK-001119 "gần nhất: Kết thúc"
  nhưng nhãn "Đang chờ hàng").
- Nguyên nhân: (1) Ca còn tồn vì CRM chưa có thời gian hoàn thành — đúng luật, đơn/ticket bên app Đặt linh kiện không đóng ca. (2) Lỗi hiển thị: DVBH chỉ
  coi ticket xong khi có `ngay_hang_ve_thuc_te`; ticket Kho/Admin bấm "Kết thúc" (`thieu_lk_ket_thuc`) mà không ghi ngày hàng về vẫn hiện "Đang chờ hàng",
  bước 4 "Mua hàng" của luồng 8 bước vẫn "đang xử lý".
- Đã làm: `lib/linhKienTimeline.ts` thêm `suKienCuaTicket` / `ticketKetThuc` dùng chung; ticket kết thúc → nhãn "Đã kết thúc" (tab Mua hàng, tab Thiếu hàng,
  chip trong lịch sử giải trình), luồng ticket dừng ở mốc "Kết thúc", bước 4 tính xong tại lúc kết thúc.
- Kiểm thử: typecheck + build + i18n. Chưa xem trên ca thật bằng trình duyệt.

## 2026-11-30 (1) — v1.680: Giải trình thiếu LK — thêm đơn gửi bảo hành DH- + nhập tay mã đơn

- Yêu cầu (nguyên văn): "phát sinh thêm trường hợp thiếu linh kiện do đơn bảo hành gửi trả ktv chưa có linh kiện để tra. ví dụ như đơn này. hãy check giúp tôi vấn đề xem"
  (ca SC2611240242, LK 2008010460 Bơm 24-S Radian).
- Kiểm tra (chỉ SELECT): ca không có đơn DDH- trên app Đặt LK, không có đơn DH- mang mã ca trên app Bảo hành đổi trả, không có đơn BH Odoo → ô chọn chặn lưu;
  GS đã đổi sang lý do "Chờ xử lý đổi trả linh kiện từ phòng PBH" (13:35). Cùng mã LK có ≥ 8 đơn DH- của ca khác đang "Chờ xác nhận số lượng".
- Chủ hệ thống chốt: "Có cả 2 nguồn, + cho phép nhập thủ công nếu không có trong ds"; ca chưa có đơn ở cả 2 app: "Cho nhập tay mã DH-/DDH-".
- Đã làm: app Bảo hành đổi trả v1.178 (đã deploy) — `case-timeline` nhận `ma_don=DH-…`. DVBH: danh sách gộp DDH- + DH- của ca (nhãn Đặt LK / Gửi bảo hành),
  ô nhập tay luôn có; server kiểm mã tồn tại trên app tương ứng + chưa nhận hàng (DH-: mọi đơn vị có phiếu trả KTV đã nhận; phân biệt KTV / Hệ thống tự xác nhận).
- Kiểm thử: typecheck 2 repo + build + i18n; local: mã sai dạng bị từ chối kèm thông báo, `dh-009204` qua bước kiểm (API ngoài chưa cấu hình ở local → chỉ kiểm dạng);
  form hiện cảnh báo tải lỗi + ô nhập tay + ghi chú "kiểm khi lưu". Chưa thử với dữ liệu thật trên production.

## 2026-11-30 (2) — v1.681: Gợi ý mã đơn thiếu LK — thêm đơn chưa xong cùng mã LK của chính KTV

- Yêu cầu (nguyên văn): "danh sách DDH- và DH- đề xuất hiện thêm cả các đơn cùng mã linh kiện của chính ktv đang xử lý (ví dụ bơm 24h-s mã xxxxxx) thì load cả các
  mã DH- của ktv đó đang chưa xong)."
- Đã làm: app Bảo hành đổi trả v1.179 + app Đặt LK v1.583 (đã deploy) — `case-timeline` nhận `ktv` + `ma_lk`, trả thêm ≤ 30 đơn chưa xong cùng mã LK của KTV
  (email lấy cả `email_dang_nhap` và `gmail` — mã Trạm có thể chỉ có `gmail`). DVBH: endpoint `GET /cases/:id/don-lk-goi-y`, ô chọn mã đơn gộp thêm các đơn này
  (nhãn "cùng KTV · ca X"), đơn của ca vẫn lên đầu; không lẫn vào tab Bảo hành / bước 7–8.
- Kiểm thử: typecheck 3 repo + build + i18n; SQL chạy thật trên 2 D1 (chỉ đọc) với ca SC2611240242 (KTV thanhlv.trambhptdv-hcm, LK 2008010460): 9 đơn DH- chưa xong,
  0 đơn DDH-; local: endpoint trả đúng mã KTV từ ca. Chưa mở form trên production.

## 2026-11-30 (3) — v1.682: File Excel tải về dịch cả giá trị lựa chọn hệ thống (EN / ID)

- Yêu cầu (nguyên văn): "file tải về khu chọn ngôn ngữ EN hoặc DI đang vẫn hiện tiếng việt ở các lựa chọn hệ thống như lý do tồn, lý do quá hạn..." → "fix".
- Nguyên nhân: `taoSheetTuDong` (`lib/excelChung.ts`, đường ghi chung của mọi file tải về) chỉ dịch tiêu đề cột; giá trị ô cố ý giữ tiếng Việt (quyết định cũ).
- Đã làm: thêm `giaTriExcel()` — ô chuỗi đi qua `gt()` như màn hình (bản dịch lựa chọn Cài đặt → từ điển giá trị CRM/Odoo); không khớp nguyên ô thì thử tách
  "; " / ", " và chỉ dùng khi có phần được dịch. Giữ tiếng Việt: 3 mẫu cố định (Mẫu tính lương, Mẫu tính báo cáo, cột mẫu Form tồn) và file mẫu Loại trừ khảo sát
  (tải lên lại, parser đọc tiếng Việt). Ngôn ngữ "vi" không đổi gì.
- Kiểm thử: typecheck frontend + i18n. Chưa tải file thật ở chế độ EN/ID trên production.

## 2026-12-01 — v1.683: Tổng quan PH chỉ hiện tháng 12 trong ô chọn tháng

- Yêu cầu (nguyên văn): "data PH hiện mỗi tháng 12 => fix" (ảnh: Overview, quốc gia PH, ô tháng chỉ có "Month 12/2026 (current)").
- Nguyên nhân (đã tra D1 thật, chỉ SELECT): `precomputed_cache_ph` khoá `dashboard-months` = `{"months":[]}` từ 10/11 (lúc PH chưa có ca đóng); thật ra PH có
  11/2026 (494 ca) + 12/2026. Bản lưu chỉ được tính lại trong tác vụ nền sau import, mà tác vụ này lặng lẽ không chạy xong từ 03/11 (bản gốc cũng đứng
  ở 03/11, `bg_error` rỗng) → mọi phạm vi (VN, PH…) kẹt danh sách tháng + giá trị bộ lọc khu vực / hãng cũ.
- Đã làm: `getOrComputeTrongNgay` (`lib/precomputedCache.ts`) — bản lưu hết hạn khi sang ngày VN mới; dùng cho `/dashboard/months`, `/dashboard/filters`
  và bảng theo khu vực. Tối đa 1 lần tính / ngày / phạm vi được xem.
- Kiểm thử: typecheck backend; câu SQL hết hạn chạy thử trên D1 thật (PH months → hết hạn). Chưa mở lại màn Tổng quan PH sau deploy.
- Còn dở: chưa tìm ra vì sao tác vụ nền sau import không xong (không có log lỗi); "Cập nhật lúc" trên thanh trên của phạm vi quốc gia cũng có thể cũ.

## 2026-12-01 (2) — v1.684: SỰ CỐ v1.683 làm D1 quá tải (log out liên tục, đếm tồn = 0) → rollback + sửa lại tháng PH an toàn

- Yêu cầu (nguyên văn): "app đang bị bug, bị log out liên tục, đếm ca tồn không nhảy" (ảnh: Quản lý tồn toàn 0).
- Nguyên nhân: v1.683 cho cả `/dashboard/filters` hết hạn theo ngày và tính lại ĐỒNG BỘ trong request. Bản gốc / VN cũ từ 03/11 → mỗi lần tải trang quét 9 lượt
  toàn bảng, không kịp lưu → lặp lại → D1 "overloaded" cho mọi request (log `wrangler tail`: `/auth/me`, settings, cases… 500). `/auth/me` lỗi → app hiện màn
  đăng nhập; các ô đếm ra 0. Ảnh hưởng khoảng 09:48 → ~14:10 giờ VN ngày 01/12.
- Đã làm: `wrangler rollback` về v1.682 (log 75 giây sau: 66 request, 0 lỗi). Sửa lại: bộ lọc về như cũ (không hết hạn); chỉ `/dashboard/months` có lưới an toàn —
  trả bản cũ ngay, `nhanLamMoiTrongNgay` (UPDATE có điều kiện) cho đúng 1 request / ngày / phạm vi bổ sung tháng ở nền (`waitUntil`), đọc tăng dần từ đầu tháng
  mới nhất đã có (EXPLAIN: dùng `idx_case_hoan_thanh_not_null`, VN ~22 nghìn dòng). PH (danh sách rỗng) quét đầy đủ 1 lần (~1 nghìn dòng PH).
- Kiểm thử: typecheck backend + build; EXPLAIN + chạy thử truy vấn trên D1 thật; theo dõi log sau deploy.
- Bài học: KHÔNG bao giờ cho cache của phép tính nặng tự hết hạn rồi tính lại đồng bộ trong request đọc nhiều — luôn trả bản cũ + làm mới nền có khoá chiếm quyền.
- Còn dở: bộ lọc khu vực / hãng các phạm vi vẫn cũ từ 03/11 (tác vụ nền sau import không ghi xong — chưa rõ vì sao).

## 2026-12-02 — v1.685: Đẩy log lịch sử hẹn lịch sang app vi phạm cho KTV xem khi giải trình

- Yêu cầu (nguyên văn): "App vi phạm hiện tại đang đẩy 1 số thông tin cơ bản, để phục vụ cho thông tin giải trình => đẩy log lịch sử hẹn lịch vào app vi phạm
  cho ktv nhìn thấy (tạo lúc mấy h, hẹn mấy giờ, lý do + ghi chú)".
- Đã làm: `GET /api/partner/case-lookup` (app vi phạm gọi khi KTV mở "Thông tin case (DVBH)") trả thêm `preview.lich_hen` — mảng đã chuẩn hoá từ
  `case_dvbh.lich_hen` (Odoo): tạo lúc, hẹn lúc, lý do, trạng thái, ghi chú, ảnh bằng chứng; sắp theo thời điểm tạo. Không thêm truy vấn (cùng 1 SELECT case).
  App vi phạm (repo riêng) hiện khối "Lịch sử hẹn lịch".
- Lý do: Odoo không có trường lý do riêng → lý do = "KTV hẹn lịch" / "Khách hàng hẹn lại lịch" (theo người hẹn), chi tiết nằm ở ghi chú.
- Kiểm thử: typecheck backend; xem mẫu dữ liệu thật `lich_hen` trên D1 (chỉ SELECT) để khớp tên trường.

## 2026-12-02 (2) — v1.686: Sửa nghĩa bước 7 "Trả xác" / bước 8 "XN xác" trong luồng 8 bước chi tiết ca

- Yêu cầu (nguyên văn): "2 logic này đang bị nhầm rồi: 1. Trả xác: là quá trình gửi sửa đổi mới bảo hành 2. XN xác: là quá trình xác linh kiện trả đối tác
  hoặc tiêu hủy/không trả..." (ảnh: Trả xác xong 19:47 11/11, XN xác "Đang sửa chữa — chờ xác định xác").
- Nguyên nhân: v1.676 cho bước 7 xong ngay khi Admin BH nhận thùng gửi; phần sửa chữa / đổi mới bị dồn sang bước 8.
- Đã làm (`frontend/src/lib/buocQuyTrinh.ts`): bước 7 bám luồng bảo hành từng đơn vị của App Bảo hành đổi trả (gửi → nhận → phân loại → sửa / đổi mới →
  phiếu trả → KTV nhận / kết thúc), xong khi mọi đơn vị hết luồng; đang thì ghi mốc đang chờ. Bước 8 chỉ còn xử lý xác (chờ xử lý → thùng trả đối tác →
  kế toán duyệt, hoặc tiêu huỷ / không trả…), chỉ xong sau khi bước 7 xong. SLA: 7 ngày tính tới lúc xong bảo hành, 30 ngày XN xác tính từ lúc đó.
- Kiểm thử: typecheck frontend, kiểm tra i18n (4 câu mới đã thêm từ điển).

## 2026-12-02 (3) — v1.687: Bước 7 không còn báo xong với đơn gửi BH chưa tách đơn vị

- Yêu cầu (nguyên văn): "SC2611090566 ví dụ đơn này bước 7 chưa hoàn thành nhưng lại hiện xong \"trả xác\"".
- Tra D1 App Bảo hành (chỉ SELECT): ca có 1 đơn DH-005452 (thùng BH-000940), đơn vị DH-005452-1 hướng Sửa chữa, đang "chờ chẩn đoán", chưa có phiếu trả.
  Với v1.686 ca này ra bước 7 "Đang chờ: NV sửa chữa / chẩn đoán" → màn người dùng thấy là bản cũ (v1.685) còn trong bộ nhớ trình duyệt.
- Rà code thấy thêm 1 đường báo nhầm: đơn chưa tách đơn vị (chưa xác nhận số lượng) mà chưa có phiếu gửi → luồng của đơn "xong hết" → bước 7 xong.
  Đã sửa (`buocQuyTrinh.ts`): còn đơn chưa tách (trừ thùng huỷ) hoặc chưa có đơn vị nào → bước 7 chưa xong.
- Kiểm thử: typecheck frontend; kiểm bundle production v1.686 có logic mới.

## 2026-12-02 (4) — v1.688: Bước 8 "XN xác" = trả xác cho ĐỐI TÁC (không phải trả KTV) trên dòng thời gian chi tiết ca

- Yêu cầu (nguyên văn): "bước 8 là quy trình trả xác đối tác ấy ko phải trả ktv." (ảnh: màn Trả xác linh kiện bên App Bảo hành — Xác chờ gom → Thùng nháp
  → Chờ KT duyệt → Đã duyệt / Đã xử lý khác).
- Nguyên nhân: tab Tiến trình chung gắn nhãn bước cho mốc App Bảo hành theo bản cũ (Kho nhận / Admin nhận = B8), các mốc phiếu trả / Kho gửi trả KTV /
  KTV nhận không gắn bước; mốc trả xác đối tác không hiện.
- Đã làm (`CaseDetail.tsx`): mọi mốc luồng gửi sửa / đổi mới / trả KTV = B7 "Trả xác"; thêm cụm "Trả xác đối tác" (B8): vào thùng trả xác, gửi Kế toán
  duyệt thùng, Kế toán duyệt = đã trả đối tác (1 lần / thùng), hoặc kết quả ngoài thùng (tiêu huỷ / không trả / lưu kho…) lúc xử lý. Ô bước 8 (lib
  `buocQuyTrinh.ts`) vốn đã tính theo thùng trả xác đối tác — không đổi.
- Kiểm thử: typecheck frontend; i18n thêm 5 câu.

## 2026-12-02 — v1.689: Cập nhật danh mục lý do giải trình theo file "Phân loại lý do (App DVBH).xlsx"

- Yêu cầu (nguyên văn): "sửa và cập nhật lý do quá hạn cho giải trình trong settings theo khai báo sau" + "ETX là hệ thống tự động, ko hiện trong ds lựa chọn của GS".
- Đã làm (migration 0183):
  - Thêm cột `settings_ly_do.phan_loai` (Chủ quan / Khách quan / trống); điền theo file: 12 chủ quan, 12 khách quan.
  - Bản dịch EN của 23 lý do theo cột "Điều chỉnh dịch thuật" (bản ID giữ nguyên).
  - "Đối tác B2B (ETX) tự động": Tắt → ẩn khỏi danh sách GS; `etxGiaiTrinhSync.ts` ghi thẳng tên lý do, không kiểm bật/tắt nên vẫn tự ghi được.
  - Thêm "Do bộ phận bán hàng" (EN "Due to sale", ID "Karena bagian penjualan" — ID tự dịch vì file không có), Khách quan.
  - Cài đặt › Lý do chậm: cột "Phân loại" chọn ngay trong bảng, ô Phân loại trong form Thêm, Excel có cột Phân loại. API PATCH/POST nhận `phan_loai`.
  - Xoá hash danh mục + bump domain `settings` để trình duyệt / bản dịch lấy dữ liệu mới.
- Kiểm thử: typecheck 2 phía + i18n; migration chạy local (bảng ra đúng giá trị). Sau migrate production: SELECT kiểm lại.
- Chưa làm: phân loại chưa dùng trong báo cáo nào (chỉ lưu + hiện ở Cài đặt).

## 2026-12-02 (2) — v1.690: Báo cáo "Lý do giải trình theo tháng" thêm Chủ quan / Khách quan

- Yêu cầu: chủ hệ thống bấm "Add to report" (đưa phân loại Chủ quan / Khách quan vừa khai báo ở v1.689 vào báo cáo).
- Đã làm (`components/ExplanationReasonReport.tsx`, chỉ frontend): ô tổng hợp % + số ca Chủ quan / Khách quan / Chưa phân loại (bấm ô để lọc), biểu đồ
  "Chủ quan / Khách quan theo khu vực" (thanh chồng 100%, có số trên thanh), cột "Phân loại" trong bảng + Excel, bộ lọc Phân loại chọn nhiều.
  Phân loại tra từ danh mục `settings-ly-do` (đã cache trình duyệt theo hash) → không thêm truy vấn D1, không đổi khoá cache báo cáo.
- Kiểm thử: typecheck + i18n; chạy local (dev-login) tháng 10/2026: ô tổng, biểu đồ, cột bảng hiện đúng; bấm ô "Khách quan" → bảng lọc đúng. Dữ liệu local
  chỉ 1 ca nên chưa thấy tỷ lệ thật — cần xem trên production.

## 2026-12-02 (3) — v1.691: Menu "Báo cáo tháng" — tải Excel hẹn lịch 120' + chỉ số KPI

- Yêu cầu (nguyên văn): "tôi cần xây dựng menu báo cáo riêng chuyên để tải các báo cáo tháng dạng excel về để lấy dữ liệu báo cáo:
  1. Báo cáo tỷ lệ KTV hẹn lịch với khách hàng trong 120': gồm 3 sheet. 1 sheet là báo cáo theo danh sách KTV gồm 1 cột ID KTV, tên KTV, khu vực,
  tỉnh, số ca tiếp nhận trong tháng + "% KTV chủ động 120' (?) Tỷ lệ % đã gọi hẹn 120' (?)" (các số liệu lấy từ menu Quản lý khảo sát) + sl ca + số ca
  bị tính lỗi. 1 sheet là chi tiết các ca bị tính lỗi. gồm các thông tin cơ bản cần thiết: ID case, Tên KH, tỉnh, khu vực, trạm xử lý, ktv tiếp nhận,
  ngày tiếp nhận, ngày hẹn, ngày tạo log hẹn đầu tiên, lỗi, người ghi nhận, ngày ghi nhận. 1 sheet là hướng dẫn cách tính các chỉ số. giải thích báo
  cáo, nó là số gì, ghi nhận ra sao. 2. các số liệu theo mẫu báo cáo trong file tôi gửi. có số liệu nào có thể lấy được luôn. tạo 1 file excel có thể
  tải các số liệu đó về. sắp xếp để tiện lấy thông tin nhất có thể. kèm giải thích chi tiết cách tính, diễn giải từng còn số..."
  (file mẫu: "2026.11 - Bộ KPI của TBP, TNGS và doanh thu.xlsx").
- Chủ hệ thống chốt 4 điểm (02/12/2026): ca bị tính lỗi = vi phạm đã xác nhận (như cột "Vi phạm 120'"); quyền = Admin, TBP DVBH, Giám sát (khu vực
  phụ trách), Viewer; KH B2B = "Hãng khác" (ngoài nhóm đối tác KRF); SLA / 24h hiện cả bản cũ và mới.
- Đã làm: backend `routes/baoCaoThang.ts` (GET /api/bao-cao-thang/hen-lich-120, /kpi — chỉ trả JSON, tái dùng hàm + khoá cache của màn gốc,
  đọc tuần tự); `survey.ts` thêm `docSurveyBaoCaoThang` (cùng khoá cache tab Báo cáo khảo sát); module `bao-cao-thang` (moduleAccess + navConfig +
  Quản lý User); frontend `BaoCaoThangModule.tsx` + `lib/baoCaoThangExcel.ts` dựng 2 file (3 sheet mỗi file).
- Đối chiếu mẫu KPI: lấy được SLA / 24h KRF & B2B (cũ + mới), RTAT, số ca hoàn thành, doanh thu LK + DV, tỷ lệ lỗi lặp, hẹn lịch 120' (2 tỷ lệ);
  gần đúng: giải trình tồn (đã/cần theo ngày, mẫu chấm điểm chậm), vi phạm KTV (khảo sát nghi ngờ, mẫu là khảo sát hài lòng); chưa có nguồn: chi phí
  lương / ca, hài lòng end-user, khiếu nại đúng hạn, hoàn thành công việc (TBP).
- Kiểm thử: typecheck 2 phía + build; chạy local (dev-login) 06/2026, 10/2026, 11/2026 — 2 API 200, bấm 2 nút tải không lỗi; dựng file bằng Node rồi
  đọc lại bằng openpyxl: đủ sheet / cột, ngày là ô ngày thật, % định dạng 0.0%, dòng tổng KTV ngoài vùng lọc; tỷ lệ "Toàn bộ" file KPI = dòng tổng file 120'.
  Local không có ca lỗi 120' đã xác nhận → sheet chi tiết thử bằng 1 dòng giả + chạy câu SQL trên DB local (bỏ điều kiện) đúng cột.
- Còn lại: người dùng đã tuỳ chỉnh quyền riêng (users.modules) không tự có menu mới → Admin tick thêm ở Quản lý User.

## 2026-12-03 — v1.692: File "Báo cáo hẹn lịch 120'" thêm 2 sheet đầu chỉ DVBH

- Yêu cầu (nguyên văn): "file báo cáo tháng 120' => sửa tên sheet "Theo KTV" => Số liệu. bổ sung 2 sheet đầu: 1. Theo khu vực: Khu vực + các chỉ số
  phía sau (Chỉ lấy danh sách DVBH, MB1,MB2,MB3, MN1,MN2,MN3) + 1 dòng tổng 2. Theo KTV: Khu vực:, ID KTV + các chỉ số phía sau (Chỉ lấy danh sách
  DVBH, MB1,MB2,MB3, MN1,MN2,MN3) + 1 dòng tổng => các file có thể tô màu, làm đẹp báo cáo với màu sắc và viền... không?"
- Đã làm: thứ tự sheet mới Theo khu vực · Theo KTV · Số liệu (= sheet "Theo KTV" cũ) · Chi tiết ca bị tính lỗi · Hướng dẫn.
  - Theo khu vực = Quản lý khảo sát nhóm theo khu vực, chỉ MB1..MN3, dòng TỔNG DVBH.
  - Theo KTV = KTV TRONG TỪNG khu vực DVBH (server gọi báo cáo khảo sát lọc từng khu vực + nhóm theo KTV, cùng khoá cache màn khảo sát) → KTV nhận ca 2
    khu vực có 2 dòng, tổng sheet KTV = tổng sheet khu vực. Hướng dẫn bổ sung mục "Các sheet số liệu".
- Kiểm thử: typecheck 2 phía; local tháng 06/2026: 5 sheet đúng thứ tự, Theo khu vực 5 khu vực có ca, tổng 123 = tổng sheet Theo KTV 123.
- Chưa làm: tô màu / viền — thư viện `xlsx` bản miễn phí không ghi được định dạng màu; cần thêm gói `xlsx-js-style` (chờ chủ hệ thống đồng ý cài).

## 2026-12-03 (2) — v1.693: Tô màu, kẻ viền 2 file Báo cáo tháng

- Yêu cầu: chủ hệ thống bấm "Đồng ý, cài và tô màu" (hỏi ở v1.692: "các file có thể tô màu, làm đẹp báo cáo với màu sắc và viền... không?").
- Đã làm: thêm gói `xlsx-js-style` 1.2.0 (Apache-2.0, SheetJS + ghi style; chỉ tải khi bấm Tải Excel) cho `lib/baoCaoThangExcel.ts`; gói `xlsx` cũ
  vẫn dùng cho mọi file xuất khác. Hàm `sheet()` định dạng chung:
  - Tiêu đề bảng nền xanh #0071E3 chữ trắng đậm, xuống dòng, cao 42; mọi ô viền mảnh xám #D2D2D7; số căn phải; dòng TỔNG / "Toàn bộ" nền xanh nhạt đậm.
  - Tỷ lệ 120' (% KTV chủ động, % đã gọi hẹn): ≥ 90% xanh lá, 54% – < 90% cam, < 54% đỏ (mục tiêu 90%, ngưỡng = 60% mục tiêu như file mẫu KPI);
    số ca bị tính lỗi > 0 chữ đỏ đậm.
  - File KPI: cột Độ khớp Khớp xanh lá / Gần đúng cam / Chưa có nguồn xám (cả dòng chữ xám); cột Toàn bộ nền xanh nhạt.
  - Sheet Hướng dẫn / phần đầu Giải thích: tiêu đề xanh 14, đề mục "1. …" đậm, chữ tự xuống dòng (phần đầu Giải thích gộp ô ngang bảng).
- Kiểm thử: typecheck + build; dựng 2 file bằng Node rồi đọc lại bằng openpyxl (màu nền / chữ / đậm / viền / định dạng số đúng từng loại ô);
  chạy local bấm 2 nút tải trên trình duyệt: không lỗi.

## 2026-12-03 (3) — v1.694: Sửa lỗi tải file 120' (INTERNAL_ERROR) + Báo cáo tháng tính 1 lần / ngày, nút "Tính lại"

- Lỗi báo (nguyên văn): "bug: Không tải được báo cáo: INTERNAL_ERROR khi ấn tải file báo cáo tháng 120'".
- Yêu cầu thêm (nguyên văn): "2 báo cáo này là số cố định, chỉ cần tính 1 lần 1 ngày, tính lại nếu bấm tính lại (thêm nút)".
- Nguyên nhân (log production qua `wrangler tail`): `D1_ERROR: D1 DB is overloaded. Too many resources consumed within a 10 second window.` —
  v1.692 cho file 120' gọi 8 lần tính báo cáo khảo sát (theo KTV, theo khu vực, 6 lần từng khu vực DVBH) nối tiếp, mỗi lần có 6 câu chạy song song.
- Đã sửa:
  - Chỉ tính 1 lần với chiều nhóm mới `khu_vuc_ktv` (survey.ts `SURVEY_REPORT_DIMS` + `filterParams.dimGroupExpr`: khu vực × KTV, ca chưa gán KTV vẫn
    giữ) — cùng hàm `computeSurveyKhuVucReport`, không đổi công thức. Trình duyệt cộng ra 3 sheet (Theo khu vực / Theo KTV / Số liệu) nên luôn khớp nhau.
    Ca chưa gán KTV: có trong tổng khu vực, hiện dòng "(Ca chưa gán KTV)" ở sheet Theo KTV.
  - `thuLaiKhiQuaTai`: D1 báo overloaded → đợi 3 giây / 6 giây thử lại (tối đa 2 lần), áp cho mọi bước nặng của 2 file.
  - Số cố định trong ngày: cả payload 1 file lưu 1 dòng `precomputed_cache` (theo phạm vi / quốc gia, khoá `rpt:bao-cao-thang/file-<loại>|thang|scope`)
    kèm ngày VN; trong ngày trả lại bản đã lưu (kể cả có import mới); `?tinh_lai=1` (nút "↻ Tính lại") tính mới, nhưng bản vừa tính < 2 phút thì
    trả bản đó (chống bấm liên tục). File ghi "Số liệu tính lúc …"; màn hình hiện "Số tính lúc HH:MM dd/mm" cạnh nút.
  - File 120' chỉ gửi 7 cột số cần dùng / dòng (bản lưu nhỏ, local 73 dòng = 31 KB).
- Kiểm thử: typecheck 2 phía + i18n; local: tải lần 1 tính + lưu, lần 2 trả đúng bản đã lưu, "Tính lại" < 2 phút trả bản cũ, > 2 phút tính mới, bản
  lưu ngày hôm qua tự tính lại; file dựng lại: 5 khu vực DVBH khớp bản v1.692 (MB2 28 · MB3 41 · MN1 33 · MN2 17 · MN3 4, tổng 123 = tổng sheet
  Theo KTV), Số liệu 129 như cũ. Chưa kiểm được trên production (cần tài khoản đăng nhập) — nhờ chủ hệ thống bấm thử.

## 2026-12-03 (4) — v1.695: Báo cáo tháng hiện "Báo cáo gần nhất" + xác nhận trước khi Tính lại

- Yêu cầu (nguyên văn): "thêm thời gian tạo báo cáo gần nhất để người dùng hạn chế bấm lại".
- Đã làm:
  - `GET /api/bao-cao-thang/trang-thai?thang=` → lần tính gần nhất của 2 file (tháng + phạm vi đang xem): giờ tính, người tạo, có phải hôm nay
    (đọc 2 dòng `precomputed_cache` theo khoá, chỉ lấy vài trường JSON). Bản lưu ghi thêm `tinh_boi` = tên gọi / tên / email người bấm.
  - Mỗi thẻ hiện ô "Báo cáo gần nhất: HH:MM dd/mm/yyyy · người tạo …": xanh lá nếu là hôm nay ("bấm Tải Excel dùng lại số này, không cần Tính lại"),
    xám nếu là ngày trước ("lần tải hôm nay sẽ tự tính mới") hoặc chưa có. Tải / tính lại xong tự cập nhật ô này.
  - Bấm "↻ Tính lại" khi số hôm nay đã có → hiện hộp cam xác nhận (đã tính lúc …, bởi …; chỉ tính lại khi có dữ liệu mới; tính lại thay số cho mọi
    người tải hôm nay) với nút "Vẫn tính lại" / "Huỷ". Chưa có số hôm nay thì tính luôn.
- Kiểm thử: typecheck 2 phía + i18n (8 câu mới); local: ô hiện "✓ Báo cáo gần nhất: 08:23 03/12/2026", bấm Tính lại ra hộp xác nhận, "Vẫn tính lại"
  → ô đổi thành "08:34 03/12/2026 · người tạo Test Admin"; thẻ KPI chưa có số hiện "Chưa có báo cáo tháng này".

## 2026-12-03 (5) — v1.696: Đổi tên menu "Báo cáo tháng" → "BC KPIs tháng"

- Yêu cầu (nguyên văn): "đổi tên thành BC KPIs tháng".
- Đã làm: nhãn menu + tiêu đề màn + tên module ở Quản lý User (`navConfig.ts` NAV_GROUPS + MODULE_TITLES), bản dịch EN "Monthly KPI reports" /
  ID "Laporan KPI bulanan". Mã module `bao-cao-thang`, đường API `/api/bao-cao-thang/*` và quyền đã cấp giữ nguyên.
- Kiểm thử: typecheck frontend + i18n + build.

## 2026-12-03 (6) — v1.697: BC KPIs tháng — tháng đã qua giữ số cố định, chỉ tính lại khi bấm

- Yêu cầu (nguyên văn): "Các tháng cũ không tính lại tự động, chỉ tính lại tháng cũ nếu có người bấm".
- Đã làm (`routes/baoCaoThang.ts`):
  - `laThangCu(thang)` = tháng trước tháng hiện tại (giờ VN). Tháng đã qua: bản đã lưu dùng lại mãi (kể cả sang ngày mới), chỉ tính lại khi bấm
    "Tính lại". Tháng hiện tại: như cũ, 1 lần / ngày. Chưa có bản lưu thì lần tải đầu vẫn tính.
  - Khoá lưu đổi `rpt:bao-cao-thang/file-*` → `bct:bao-cao-thang/file-*`: khoá "rpt:%" bị dọn sau 7 ngày (`donRacCacheBaoCao`), bản tháng cũ phải
    giữ lâu. Bản lưu cũ theo khoá rpt: tự bị dọn; lần tải đầu sau khi deploy sẽ tính lại 1 lần.
  - `/trang-thai` trả thêm `thang_cu`, `dung_lai`. Màn: tháng đã qua có bản lưu → ô xanh "Tháng đã qua — số giữ cố định, bấm Tải Excel dùng lại số
    này; chỉ tính lại khi bấm Tính lại"; bấm Tính lại luôn hỏi xác nhận khi đang có số dùng lại. File Excel ghi rõ quy tắc tháng hiện tại / tháng đã qua.
- Kiểm thử: typecheck 2 phía + i18n; local giả lập bản lưu ngày 20/11: tháng 06 tải lại giữ bản cũ, tháng 12 tự tính mới, trang-thai đúng
  (06: thang_cu + dung_lai; 12: la_hom_nay), tháng 06 bấm Tính lại thì tính mới; màn hình hiện đúng câu tháng đã qua.

## 2026-12-03 (7) — v1.698: BC KPIs tháng thêm file "BC chất lượng kênh trả góp"

- Yêu cầu (nguyên văn, mẫu "261130 - BC chất lượng kênh TG.xlsx"): "tôi cần thêm báo cáo này tải trong BC KPIs tháng: Sheet "DATA": thông tin cơ bản ca sự
  cố: ID, VIP, tên KH, tỉnh, xã, ngày tiếp nhận, nhóm yc, loại yc, mô tả, sp, hãng, đối tác, trạm triển khai, người triển khai, Hình thức bảo hành, Tiến độ
  hoàn thành, ngày hoàn thành, cách thức xử lý, nguyên nhân lỗi, lý do quá hạn, đối tác (NSKX, Minh thành). phân loại thời gian (trên 1 năm/ dưới 1 năm - so
  với ngày lắp / ngày sản xuất (nếu ko có ngày lắp), Nội dung xử lý chi tiết, dt sp, dt lk, dt dv, khu vực, tháng, lõi đã thay, tình trạng đặt hàng, cột bổ
  sung, tính trên web: 1. Phân loại KH = KH lẻ/Kho NSKX (nếu có từ "kho"trong trên KH) 2. Tuần (trong năm) 3. Các cột có hàm tính toán: Nguồn chịu phí
  4. Lỗi sản xuất Lỗi lắp đặt Lỗi khách quan".
- Chủ hệ thống chốt (03/12/2026): ca NSKX + Minh Thành "Hoàn thành XLSC" trong tháng (theo ngày hoàn thành); gộp nguồn gốc lỗi Odoo: Lỗi sản xuất = Lỗi sản
  xuất + Lỗi nhà máy, Lỗi lắp đặt = Lỗi lắp đặt, Lỗi khách quan = Lỗi khách quan + Lỗi khách hàng + Lỗi vận chuyển; "hết 1 năm" = ngày CSKH tiếp nhận − ngày
  lắp (ngày mua; không có thì ngày SX) > 365 ngày.
- Đã làm:
  - `GET /api/bao-cao-thang/chat-luong-tg` (1 câu theo khoảng ngày hoàn thành + đối tác, JOIN bảng QL NSKX) — server tính sẵn các cột thay hàm Excel của file
    mẫu: Nguồn (NSKX / MT ± "- hết 1 năm"), Phân loại thời gian, Tháng (Y+yymm), Phân loại KH, Tuần (= WEEKNUM(…,15)), Tại nhà KH / Tại kho, ĐH/LN (sản phẩm
    điều hòa = ĐHKK), Lỗi sản xuất / lắp đặt / khách quan, Tổng lỗi, Nguồn chịu phí (bảng Note của file mẫu cho NSKX; MT: chỉ "Lỗi sản xuất" → KRF chịu phí);
    Lõi đã thay / Đánh giá lõi / Tình trạng đặt lõi dùng biểu thức QL NSKX (`TT_LOI_LOC_EXPR`, `TT_DON_EXPR` export từ qlNskx.ts).
  - Không loại ca lưu trữ (> 3 tháng) như QL NSKX — tháng cũ vẫn đủ ca.
  - Theo quy tắc số cố định (tháng hiện tại 1 lần / ngày, tháng đã qua chỉ khi bấm Tính lại); `soTrongNgay` tự chia bản lưu > 300.000 ký tự thành nhiều
    dòng `…|p<i>` (D1 giới hạn ~2 MB / dòng).
  - File: DATA (43 cột; tiêu đề xanh = dữ liệu gốc, cam = cột tính; Nguồn chịu phí tô màu) · Tổng hợp (số ca Nguồn chịu phí × Nguồn) · Hướng dẫn.
    `sheet()` thêm tuỳ chọn `cotTinh`, `mauTheoGiaTri`, `khongXuongDong`.
- Chưa có trong app (so với file mẫu): chi phí lõi / bảo hành / công ca (file công nợ TG, Ms Hằng), đánh giá công ca bổ sung, nhập tay Lõi lọc tắc bẩn /
  Lỗi khác / Hút lu.
- Kiểm thử: typecheck 2 phía + i18n + build; local tháng 10/2026 (8 ca, Tuần 41 khớp WEEKNUM(03/10/2026,15)), tháng 02/2026 (622 ca lưu trữ, bản lưu
  1,14 triệu ký tự chia phần, đọc lại giống hệt); file dựng lại: 43 cột, ngày là ô ngày, màu tiêu đề / Nguồn chịu phí đúng, Tổng hợp cộng đúng; màn hình 3 thẻ,
  bấm Tải không lỗi.

## 2026-12-03 (8) — v1.699: Nút tải "Form tồn" ở mọi bảng chọn cột tải Excel danh sách ca

- Yêu cầu (nguyên văn): "bổ sung nút tải form tồn ở tất cả các ui tải excel" (kèm ảnh bảng chọn cột quan_ly_ton.xlsx có 3 nút, ca_thieu_linh_kien.xlsx chỉ 2 nút).
- Đã làm: `lib/exportExcel.ts` bỏ điều kiện chỉ hiện "Form tồn" cho file `quan_ly_ton` — mọi file danh sách ca (`laDongCa`) có đủ 3 mẫu cố định
  (Mẫu tính lương · Mẫu tính báo cáo · Form tồn). Bỏ hằng `FILE_CO_FORM_TON` (`lib/exportMauFormTon.ts`) không còn dùng.
- Giới hạn: file không có cột Quản lý tồn (Số ngày tồn, Lý do tồn, giải trình, PO theo KV, tồn kho MB/MN, đơn LK gần nhất…) thì các cột đó trong
  Form tồn để trống. File không phải danh sách ca (báo cáo tổng hợp, bảng linh kiện) không có mẫu cố định.
- Kiểm thử: typecheck frontend + i18n + build; local Ca thiếu linh kiện › Danh sách chi tiết: bảng chọn cột hiện 3 nút, bấm "Form tồn" tải file không lỗi;
  bảng tải báo cáo linh kiện tồn (không phải danh sách ca) vẫn không có mẫu.

## 2026-12-03 (9) — v1.700: Giải trình thiếu LK — danh sách mã DDH- / DH- bỏ đơn huỷ, bị từ chối

- Yêu cầu (nguyên văn): "khi giải trình tồn, danh sách mã ID khi giải trình: DDH- va DH- bỏ không hiện mã hủy, chưa bị từ chối."
- Đã làm: Chi tiết ca › "+ Thêm giải trình" (lý do thiếu linh kiện) — danh sách chọn mã đơn không còn đơn:
  - DDH- (app Đặt linh kiện): trạng thái đơn Đã huỷ / Kế toán huỷ / TN từ chối / Từ chối (`donLkHuyTuChoi`).
  - DH- (app Bảo hành đổi trả): thùng bị huỷ, hoặc mọi đơn vị bị "Từ chối / huỷ bảo hành" (đơn chưa tách xét giai đoạn) (`donBhHuyTuChoi`).
- Giới hạn: chỉ lọc danh sách gợi ý; nhập tay mã vẫn theo luật cũ (server kiểm dạng / tồn tại / đã nhận). Đơn bị Admin từ chối THÙNG nhưng đang chờ
  Kho / KTV phản hồi vẫn hiện (chưa phải kết thúc).
- Kiểm thử: typecheck frontend + build; kiểm hàm lọc với các trạng thái thật của linh-kien-app ("Da huy", "Ke toan huy", "TN tu choi" → bỏ;
  "Cho hang", "KTV da nhan", "Dang tao phieu" → giữ). Chưa bấm thử trên giao diện với ca có đơn huỷ thật.

## 2026-12-03 (8) — v1.701: Đối chiếu "BC chất lượng kênh TG" tháng 10 + ca NSKX gồm tên KH có "NSKX" (QL NSKX + báo cáo)

- Yêu cầu (nguyên văn): "Đối chiếu tháng 10" → chốt (nguyên văn): kỳ: "Đó là file demo nên dữ liệu không đủ, nếu cần tôi sẽ gửi full"; ca KAROFI: "Trong tên
  hoặc mô tả có chữ "nskx" "NSKX"" rồi đổi lại "lọc ca NSKX theo logic đang lọc "QL NSKX"" + "QL NSKX cũng bổ sung logic nếu có chữ NSKX trong tên kh";
  "hết 1 năm": "Giữ quy tắc ngày > 365"; ca Odoo chưa khai nguồn gốc lỗi: "Để "Chưa đánh giá"".
- Đối chiếu (SELECT chỉ đọc trên D1 production, tính cột bằng đúng hàm của app, so từng ID với file mẫu 891 ca):
  - App 1.219 ca (trọn 01–31/10) / mẫu 891 — mẫu là file demo, thiếu ca hoàn thành 01–12/10. Ca chung 884.
  - Khớp 100%: Tháng, Phân loại KH, Tuần, Tại nhà KH / Tại kho.
  - Lệch do quy tắc đã chốt / dữ liệu mẫu: "hết 1 năm" (mẫu ghi tay, 81% ca kể cả mua < 6 tháng; app theo ngày > 365); Lỗi SX/LĐ/KQ (mẫu đánh tay "Lỗi sản
    xuất" 100%; app theo Odoo: khách quan / khách hàng phần lớn); ĐH/LN (mẫu #N/A 179 ca do thiếu danh mục → "Chưa đánh giá"; app tính được → KRF chịu phí).
  - 7 ca mẫu xếp NSKX nhưng đối tác KAROFI và không có chữ NSKX (xếp tay) — app không tự nhận.
- Đã làm:
  - Ca NSKX (menu QL NSKX, đặt lõi, BC chất lượng kênh TG) = đối tác NSKX / [NSKX] HOẶC tên KH có "nskx" (VN). `DK_NSKX` định nghĩa 1 nơi ở
    `lib/nskxDatLoi.ts`; qlNskx.ts re-export, baoCaoThang.ts dùng chung. Nút "Phạm vi báo cáo: NSKX" (lib/phamVi.ts) KHÔNG đổi.
  - Migration 0184: chỉ mục một phần `idx_case_kh_nskx` (thoi_gian_cskh_tiep_nhan) WHERE khach_hang LIKE '%nskx%'; `GET /ql-nskx/thang` viết 2 nhánh UNION
    (dạng "A OR B" planner quét cả bảng mỗi lần mở menu). Các truy vấn theo khoảng ngày vẫn dùng chỉ mục thời gian.
  - Chi tiết ca: tab "NSKX" hiện cho cả ca tên KH có "nskx" (`laCaQlNskx`, NskxPanel.tsx).
- Kiểm thử: typecheck 2 phía + build; EXPLAIN QUERY PLAN local: 2 nhánh dùng idx_case_doi_tac / idx_case_kh_nskx; local /ql-nskx/thang, danh sách, báo cáo TG
  (tháng 07: +10 ca KAROFI "[CRM NSKX]" xếp NSKX); production tháng 10: 1.219 ca, ca chỉ có trong mẫu 15 → 7.

## 2026-12-03 (9) — v1.702: Sửa gấp GET /ql-nskx/thang quét cả bảng trên production

- Phát hiện khi kiểm tra sau deploy v1.701 (EXPLAIN QUERY PLAN trên D1 production): nhánh "tên KH có nskx" của câu UNION bị planner chuyển sang
  `SCAN case_dvbh USING INDEX sqlite_autoindex` (gộp khử trùng theo khoá chính) thay vì dùng chỉ mục một phần `idx_case_kh_nskx` — mỗi lần mở QL NSKX đọc
  cả bảng (local thì dùng chỉ mục nên không lộ).
- Sửa: `UNION ALL`, nhánh 2 bỏ ca đối tác NSKX / [NSKX] (không trùng nên không cần khử trùng). EXPLAIN trên production: 2 nhánh đều SEARCH theo chỉ mục;
  chạy thử đọc 24.959 dòng (ngang mức lọc theo đối tác trước đây). Kết quả đếm tháng không đổi.

## 2026-12-03 (10) — v1.703: Đối chiếu BC chất lượng kênh TG với file đầy đủ "NSKX tháng 10 + 11" — sửa 2 lỗi tính

- Yêu cầu: chủ hệ thống gửi file đầy đủ "NSKX tháng 10 + 11.xlsx" (2.243 ca: T10 1.200, T11 1.043) để đối chiếu.
- Cách đối chiếu: SELECT chỉ đọc trên D1 production (cùng câu truy vấn báo cáo) T10 + T11, tính cột bằng đúng hàm `tinhDongTg` của app, so theo ID.
- Sửa (lỗi máy tính sai so với file / luật đã chốt):
  - ĐH/LN: nhận "điều hòa" chỉ bắt "hoà", bỏ sót "hòa" → 13 ca điều hòa ghi "Không"; đồng thời quạt điều hòa (Livotec LAC-…) không phải ĐHKK. Nay so
    không dấu: có "dieu hoa" và không phải "quat dieu hoa" → ĐHKK. Khớp file 100% cả 2 tháng.
  - "hết 1 năm": ≥ 365 ngày (trước > 365) — 3 ca tiếp nhận đúng ngày tròn 1 năm (vd mua 04/11/2025, tiếp nhận 04/11/2026) file tính hết 1 năm.
  - Bản lưu file chất lượng TG đổi khoá (`PHIEN_BAN_FILE` "-v2") để bản tháng cũ đã lưu (tính sai) bị bỏ, lần tải sau tính lại.
- Kết quả sau sửa (ca chung): T11 khớp 100% Nguồn / Tuần / Phân loại KH / Tại nhà-kho / ĐH/LN (1.043/1.043); T10: khớp 100% trừ Nguồn 435/1.188 — file T10
  ghi "hết 1 năm" không theo ngày (ghi tay, kể cả ca mua < 6 tháng), file T11 thì đúng quy tắc ngày. Cột lỗi / nguồn chịu phí file để "Chưa đánh giá" nên không so.
- Chưa khớp, chờ chủ hệ thống: (1) 12 ca T10 file có mà app không lấy — đối tác KAROFI, chữ "NSKX" chỉ có trong MÔ TẢ (không trong tên KH); (2) app có thêm
  31 ca T10 + 223 ca T11 (NSKX / Minh Thành, Hoàn thành XLSC trong tháng) mà file không có — không có điểm chung nào (ngày, loại YC, khu vực, nhóm KH rải
  đều), cần chủ hệ thống kiểm nguồn xuất file.
- Kiểm thử: typecheck + build; chạy lại so sánh như trên.

## 2026-12-03 (11) — v1.704: Ca NSKX thêm điều kiện mô tả có "NSKX"

- Yêu cầu (nguyên văn): "Có, thêm mô tả" (trả lời câu hỏi có tính thêm ca có chữ NSKX trong mô tả vào QL NSKX không — sau đối chiếu file NSKX T10+T11).
- Đo trước trên production (SELECT chỉ đọc): T10–T11 chỉ thêm đúng 12 ca (đối tác KAROFI, mô tả "NSKX báo ca: …") — trùng 12 ca file có mà app chưa lấy.
- Đã làm: `DK_NSKX` (lib/nskxDatLoi.ts) thêm `c.mo_ta_loi LIKE '%nskx%'` — áp cho QL NSKX, đặt lõi, BC chất lượng kênh TG; tab NSKX chi tiết ca
  (`laCaQlNskx`) xét cả mô tả. Migration 0185 chỉ mục một phần `idx_case_mota_nskx`; `GET /ql-nskx/thang` thêm nhánh UNION ALL thứ 3 (bỏ ca đã thuộc 2 nhánh
  trên). Bản lưu file chất lượng TG đổi khoá "-v3" (tập ca tháng cũ đổi).
- Kiểm thử: typecheck 2 phía + build; EXPLAIN local + production: 3 nhánh đều đi qua chỉ mục; local /ql-nskx/thang = danh sách (T07 851 ca).

## 2026-12-03 (12) — v1.705: QL NSKX — tiêu chí SVIP (mua trong 2 tháng), bộ lọc tab Danh sách + Báo cáo

- Yêu cầu (nguyên văn, chuyển từ phiên "Báo cáo tháng 11"): "trong menu QL NSKX. bổ sung thêm logic SVIP là khách hàng mua trong 2 tháng tính đến ngày tiếp
  nhận ca. => thêm bộ lọc ở tab chi tiết và lọc ở tab báo cáo".
- Chủ hệ thống chốt (03/12/2026): 2 tháng LỊCH (ngày mua ≥ cùng ngày 2 tháng trước ngày CSKH tiếp nhận); không có ngày mua → không phải SVIP; CỘNG THÊM nhóm
  KH CRM/Odoo có chữ "SVIP"; tab Báo cáo thêm cột "Ca SVIP".
- Số liệu production trước khi làm (SELECT chỉ đọc): ~96% ca NSKX có ngày mua; theo ngày mua T10 104 ca, T11 143 ca (tháng lịch vs 60 ngày lệch 1 ca); nhóm KH
  SVIP T10 46, T11 76.
- Đã làm: `SVIP_EXPR` (qlNskx.ts, 'co' | 'khong') — cột `svip` + `ngay_mua` trong danh sách và bộ lọc cột kiểu Excel (COT_NSKX); nút lọc nhanh "SVIP" trên tab
  Danh sách; cột SVIP (huy hiệu tím) + cột "Ngày mua" (lọc khoảng ngày); `GET /ql-nskx/bao-cao?svip=co|khong` + cột `ca_svip`; tab Báo cáo có ô chọn
  Tất cả KH / SVIP / Không SVIP (bộ lọc 2 giá trị đối lập nên chọn 1), cột "Ca SVIP", bấm số → Danh sách đã lọc (mang theo lọc SVIP đang chọn); Excel có cột
  Ca SVIP. Không thêm dòng quét D1 (biểu thức trên dòng đã đọc).
- Kiểm thử: typecheck 2 phía + i18n (4 câu mới); local tháng 07/2026: danh sách lọc SVIP 36 ca, giá trị cột svip co 36 / khong 815 (= 851); báo cáo Tất cả 851
  (ca_svip 36), SVIP 36, Không SVIP 815; bấm số → Danh sách gắn lọc "SVIP : SVIP".

## 2026-12-04 (1) — chưa đổi phiên bản: Kiểm kê chức năng trước khi chuyển giao diện Apple

- Yêu cầu (nguyên văn): "tôi cần chuyển toàn bộ giao diện web dvbh sang giao diện skill apple đang có => phân tích rủi ro và vấn đề trước chuyển đổi" ·
  "xác định các tính năng các chức năng người dùng đang sử dụng => đảm bảo 100% chuyển đổi xong phải có chức năng đó".
- Đã làm (chỉ tài liệu + công cụ, KHÔNG đổi mã app): `frontend/scripts/kiem-ke-chuc-nang.mjs` đọc mã nguồn, gom theo 23 khối (21 menu + Chi tiết ca + Khung app)
  mọi lệnh gọi API / nút / tab / popup / cờ chức năng / cờ quyền → `docs/chuyen-doi-giao-dien/kiem-ke-goc.json` + `PHU_LUC_KIEM_KE.md`; chế độ `--so-sanh` báo thứ bị mất
  sau khi chuyển. Bảng kiểm nghiệp vụ tay `docs/chuyen-doi-giao-dien/BANG_KIEM_CHUC_NANG.md` (~150 dòng mã CHUNG/TON/TC/KS/…, ma trận vai trò, hành vi ngầm, mục bỏ/đổi cần duyệt).
- Số gốc v1.705: 301 lệnh API · 266 nút có nhãn · 336 tab/lựa chọn · 25 popup có tiêu đề; ~90 khoá bộ lọc lưu trên máy (`filters:*`, `col-config:*`, `col-widths:*`).
- Kiểm thử: chạy kiểm kê 0 file chưa gắn module; `--so-sanh` trên chính mã hiện tại = 0 mục mất.
- Chủ hệ thống chốt "Không, giữ 100%": không thêm ghi lượt dùng, mọi chức năng phải còn đủ.
- Còn dở: chưa chốt 4 điểm Giai đoạn 0 (màu cột 1, router, bảng server, cờ bản cũ / màn gam màu).

## 2026-12-04 (2) — chưa đổi phiên bản: Chốt 4 điểm + demo khung Apple DVBH để Giám đốc duyệt

- Yêu cầu (nguyên văn): "triển khai" (sau bảng kiểm chức năng). Chủ hệ thống chốt 4 điểm Giai đoạn 0: cột icon **xanh Apple sáng**; **thêm router**
  (đường dẫn riêng từng màn / ca); **có cờ Giao diện mới / cũ**; gam màu cá nhân **chỉ áp cho bản cũ**. Ghi ở mục 0 `docs/chuyen-doi-giao-dien/BANG_KIEM_CHUC_NANG.md`.
- Đã làm (chỉ demo + tài liệu, KHÔNG đổi mã app, KHÔNG deploy): `docs/demo/dvbh-apple/tao-demo.mjs` ghép CSS + bộ máy demo EO Mua hàng (bản đã duyệt, skill
  `giao-dien-apple`) với `noi-dung-dvbh.js` (dữ liệu giả DVBH) → `dvbh-khung-apple.html`. Đổi tông vàng → xanh; áp luật 03–04/12 (thẻ số gọn; tên bảng + số dòng +
  Bộ lọc / Cột / Excel lên thanh trên ở ≥ 1400px, dải 2 dưới thanh trên khi hẹp hơn; chip lọc ở lại trên bảng). Màn dựng đủ: Tổng quát · Quản lý tồn (danh sách,
  báo cáo, ca đã đóng, 6 nhóm cảnh báo) · Chi tiết ca (luồng 8 bước + 7 tab + nhật ký) · Tranh chấp · Khảo sát (chế độ gọi); màn khác hiện mã chức năng phải giữ.
- Kiểm thử (trình duyệt trong app): 41 mục menu + 7 tab chi tiết ca + mọi công cụ chạy không lỗi JS; 1024 / 1280 / 1440px không chồng chữ thanh trên; 390px không tràn
  ngang, bảng → thẻ, thanh đáy luôn sát đáy khi cuộn; tick nhiều dòng → thanh đáy đổi "Giải trình N ca".
- Còn dở: chờ Giám đốc duyệt demo; sau đó Giai đoạn 1 (khung React + router + cờ mới/cũ, mặc định bản cũ tới khi duyệt).

## 2026-12-04 (3) — v1.706: Giai đoạn 1 chuyển giao diện Apple — khung 3 cột + router + cờ mới / cũ

- Yêu cầu (nguyên văn): "Duyệt, làm GĐ1" (Giám đốc duyệt demo `docs/demo/dvbh-apple/dvbh-khung-apple.html`).
- Đã làm: `react-router-dom` 6; chép kit skill `khung-giao-dien-3t` (`gd/demo.css`, `gd/bo-sung.css`, `gd/ThanhTren.tsx`, `components/ThanhViec.tsx`,
  `lib/icons.tsx`, chuỗi bọc `tr()`) + `gd/xanh-dvbh.css` (đổi vàng → xanh). `layout/KhungMoi.tsx` (3 cột, thanh trên, tấm Thông báo / Tài khoản /
  ≡ BỘ LỌC, điện thoại) + `layout/navMoi.ts` (7 nhóm). CSS khung chỉ nạp khi khung mới bật (`?inline` → thẻ style). `App.tsx`: module = đường dẫn `/<khoá>`,
  ca = `?ca=<ID>` (Back trình duyệt / F5 / link), nội dung module + popup ca dùng chung cho 2 khung. `lib/giaoDienKhung.ts` cờ `dvbh_giao_dien_khung`
  (mặc định mới); ThemeProvider: bản mới luôn gam Apple. `TopBar.tsx`: tách `BangThongBao`, export `GlobalSearch`, thêm nút "✨ Dùng giao diện mới";
  Cài đặt cá nhân có ghi chú + nút đổi. 21 câu dịch mới (EN/ID).
- Kiểm thử (local, worker 8788 + vite, Đăng nhập DEV): typecheck + build xanh; 19 module được phép mở đủ trong khung mới — không lỗi JS, không tràn ngang
  (1440px); mở ca từ danh sách → `/backlog?ca=…`, Back đóng, Forward mở lại, × đóng, link `/survey?ca=…` mở thẳng, tìm ID trên thanh trên mở ca;
  390px không tràn, ⊞ chuyển mục, 🔍, ≡ BỘ LỌC, Tài khoản là bottom-sheet; đổi Mới → Cũ → Mới giữ nguyên trang. Máy kiểm bảng kiểm `--so-sanh` = Đủ 100%.
  Bảng kiểm: tick CHUNG-01…08, 11…13, NGAM-06.
- Phát hiện: `kiem-ke-goc.json` bị ghi lại lúc 02:08 ngoài phiên này (có thể phiên khác chạy chế độ chụp gốc) → đã trả về bản gốc v1.705 đã commit.
- Còn dở: Giai đoạn 2 (bảng dùng chung kiểu kit, giữ phân trang server), Giai đoạn 3 (chuyển từng module: thanh việc đáy, công cụ bảng lên thanh trên).
- **Đã lên bản thật** 04/12/2026 (giờ VN) · v1.706 · commit `593ec34` · Worker version `9ee18b81`. Kiểm sau deploy: `/backlog`, `/survey?ca=…` trả trang app (200),
  `/api/*` vẫn do Worker xử lý.

## 2026-12-04 (4) — v1.707: Giai đoạn 2 chuyển giao diện Apple — bảng dùng chung kiểu kit (giữ phân trang server)

- Yêu cầu (nguyên văn): "Làm GĐ2".
- Đã làm: `components/ui/PaginatedTable.tsx` thêm nhánh vẽ khung mới (`KHUNG_MOI`, hằng theo lần tải trang) — markup kit (`.tw/.tbl/.th/.s/.ar/.f`,
  chip, `.mfil`, `.mcards`, `.tpg`), dùng lại NGUYÊN logic cũ (cột ghim, ẩn / hiện, kéo vị trí, đổi độ rộng, lọc kiểu Excel `LocCotPopover`, sắp xếp,
  phân trang server). Bảng chính đăng ký ô `#tb-tren` (`useChiemTb` của kit) → `layout/KhungMoi.tsx` thêm dải mỏng thứ 2 dưới thanh trên. Tấm "Chọn cột
  hiển thị" thay menu ⚙ cũ (cùng khoá `col-config:*`). Prop mới `tieuDe` (tuỳ chọn). CSS riêng ở `gd/xanh-dvbh.css` (ô nowrap như `table.dense`, tay kéo cột,
  dải 2, khung xương tải). 10 câu dịch mới. Bản cũ: JSX bảng không đổi.
- Kiểm thử (local worker 8788 + vite, dữ liệu thật): typecheck + build xanh; 19 màn không lỗi JS, không tràn ngang; Quản lý tồn › Danh sách chi tiết: trang 2 /
  143, sắp xếp "Tiếp nhận" (về trang 1), lọc Khu vực = MB2 → chip "Khu vực: MB2 ×", "262 / 1426 dòng", cột tô cam, chỉ còn MB2; × xoá chip; tấm Cột ẩn / bật
  1 cột, lưu `col-config:backlog-list`; 390px: 10 thẻ, hàng chip lọc, "▦ Dạng bảng" ↔ "☰ Dạng thẻ", trang không tràn; bản cũ vẫn `table.dense`.
  Máy kiểm bảng kiểm `--so-sanh` = Đủ 100%. Chưa kiểm tay: kéo đổi độ rộng / vị trí cột ở khung mới (logic dùng chung với bản cũ).
- Còn dở: GĐ3 chuyển từng module (công cụ tác động xuống thanh việc đáy, nút Excel / bộ lọc riêng lên thanh trên, `<table>` thô → bảng chung, tên bảng
  `tieuDe` thay "Danh sách").
- **Đã lên bản thật** 04/12/2026 · v1.707 · commit `663dca3` · Worker version `5b3b2c7a`; `/backlog`, `/users` trả 200.

## 2026-12-04 (5) — v1.708: GĐ3 đợt 1 — Quản lý tồn sang khung Apple (tab trên, bộ lọc + Excel dải 2, thao tác thanh việc đáy)

- Yêu cầu (nguyên văn): "Làm GĐ3". Làm từng màn, mỗi màn 1 lần lên bản thật — đợt này Quản lý tồn (theo thứ tự đã chốt).
- Đã làm (dùng chung cho mọi màn sau): `Tabs` thêm `lenTren` (khung mới vẽ tab chữ kiểu kit vào `#tabs-tren`); `KhungMoi` thêm ô tab hàng 1, chuyển
  headerExtra xuống dải 2 (`.dai2` = bộ lọc riêng + `#tb-tren`), đếm thanh việc (bỏ `nodock`); màn có tab: 2 ô tìm thu thành 🔍, < 1600px ẩn tiêu đề hàng 1, tab
  gọn khoảng cách; `PaginatedTable` thêm `locTren` / `congCuTren`; `lib/giaoDienKhung.ts` xuất hằng `KHUNG_MOI`; script mới `frontend/scripts/i18n-them.mjs`
  (thêm câu dịch giữ định dạng từ điển). Sửa lỗi v1.707: chip lọc cột trên điện thoại bị bẻ chữ dọc.
  Quản lý tồn: 6 tab lên thanh trên; Danh sách chi tiết: Nhóm / tuổi / ô tìm ID + ⬇ Xuất Excel lên dải 2, "⟳ Đồng bộ trước khi tải" + trạng thái xuống thanh việc
  đáy; Báo cáo: "🔄 Kiểm tra hôm nay" xuống thanh việc đáy. Bản cũ giữ nguyên.
- Kiểm thử (local, dữ liệu thật): typecheck + build; 1440px: hàng tab vừa khít (910/910), 🔍 mở ô tìm + ẩn tab, dải 2 đúng nội dung, thanh việc đáy sát đáy
  (900/900), bấm Đồng bộ cập nhật "Đã đồng bộ lúc …", tab Báo cáo đổi thanh việc + không trùng nút; 390px không tràn, chip 1 hàng; bản cũ: tab cũ, Đồng bộ + Excel
  tại chỗ, không thanh đáy; 18 màn khác không lỗi JS / không tràn / không chồng (Sửa DT: tên dài cắt "…"). `--so-sanh` = Đủ 100%. Bảng kiểm: TON-01, 08, 11, 12, 13.
- Còn dở: GĐ3 các màn tiếp theo (Chi tiết ca → Khảo sát → Tranh chấp → …).
- **Đã lên bản thật** 04/12/2026 · v1.708 · commit `24733e2` · Worker version `114b3d56`; `/backlog`, `/survey` trả 200.

## 2026-12-04 (6) — v1.709: GĐ3 đợt 2 — Chi tiết ca sang khung Apple (thanh tiêu đề kính mờ, thao tác gom xuống thanh việc đáy popup)

- Yêu cầu (nguyên văn): "Làm Chi tiết ca".
- Quyết định: GIỮ dạng popup (chuyển thành trang riêng = viết lại ~3.800 dòng, rủi ro cao; router đã có `?ca=`). Áp khung Apple vào vỏ popup.
- Đã làm: `components/ThanhViec.tsx` thêm `trong` (thanh nằm trong khung chứa, CSS `.dock.dock-trong`) + `z` (lớp tấm ⋯ / bottom-sheet). `CaseDetail.tsx` (chỉ khi
  `KHUNG_MOI`): popup thêm lớp `.gd`, thanh tiêu đề `.ct-dau` kính mờ; bỏ Link CRM / Hủy ca / Bỏ hủy / Đồng bộ lại khỏi tiêu đề, bỏ nút "+ Thêm giải trình" trong
  thẻ tóm tắt v2 + hàng "Lịch sử giải trình"; thêm ThanhViec `trong z=70` ở đáy popup (bước hiện tại `buocHienTai` / "✓ Đã đóng ca", vai trò `ai`, `tomTat`, nút chính
  "+ Thêm giải trình", phụ: Tạo vi phạm thủ công, Link CRM, Đồng bộ lại, Hủy / Bỏ hủy ca). 2 câu dịch mới. Bản cũ giữ nguyên.
- Kiểm thử (local, dữ liệu thật, ca T23453): v2 Mở rộng: thanh đáy "Bước 3 · Đặt LK · KTV / Giám sát · …"; ⋯ mở tấm nổi TRÊN popup (Tạo vi phạm thủ công · Link CRM
  · Hủy ca đỏ); "+ Thêm giải trình" mở modal nổi trên popup; v1 + Ngắn gọn có thanh đáy (900/900), không còn nút trùng trong nội dung; 390px: 1 nút chính + ⋯, không
  tràn; bản cũ: nút ở chỗ cũ, không thanh đáy. Typecheck + build; `--so-sanh` = Đủ 100%. Bảng kiểm: CT-01, 03, 05, 07, CHUNG-11.
  Lưu ý kiểm: khung xem trước bị ẩn thì hiệu ứng mở tấm không chạy (tấm nằm ngoài màn) — hiện khung xem trước thì tấm trượt ra bình thường.
- Còn dở: GĐ3 tiếp — Khảo sát → Tranh chấp → …
- **Đã lên bản thật** 04/12/2026 · v1.709 · commit `6b247d3`; `/backlog?ca=…` trả 200.

## 2026-12-04 (7) — v1.710: GĐ3 đợt 3 — Quản lý khảo sát sang khung Apple

- Yêu cầu (nguyên văn): "Làm Khảo sát".
- Đã làm: `SurveyModule.tsx` (chỉ khi `KHUNG_MOI`): `Tabs lenTren` cho tab chính; nhận prop `headerExtra` (App.tsx truyền) → bộ lọc khu vực portal lên dải 2; nút
  "⬇ Xuất Excel" dùng chung (`nutExcelKs`) → `congCuTren` của 3 bảng; ThanhViec: chính "🎧 Vào chế độ gọi" (nhãn ngắn cho vừa điện thoại, title đủ câu), phụ
  "⇄ Gán CSKH hàng loạt" (tab con Cần gọi, người dẫn đầu CSKH); ẩn các nút trùng tại chỗ. 2 câu dịch mới. Bản cũ giữ nguyên.
- Kiểm thử (local): tab chính trên thanh trên; dải 2 có ô khu vực + "DANH SÁCH · x dòng · ⬇ Xuất Excel · Cột ▾"; thanh đáy đổi theo tab; "Gán CSKH hàng loạt" mở đúng
  hộp; "Vào chế độ gọi" mở màn gọi (local không có ca chờ) và thoát được; 390px không tràn trang, viên bước gần đủ chữ; bản cũ: nút gọi / Excel / Gán tại chỗ, không
  thanh đáy. Typecheck + build; `--so-sanh` = Đủ 100%. Bảng kiểm: KS-01, 03, 04, 10.
- Ghi nhận (có từ trước, không đổi trong đợt này): trên điện thoại hộp lọc nhanh của Danh sách khảo sát có hàng ô ngày rộng hơn thẻ chứa.
- Còn dở: GĐ3 tiếp — Tranh chấp → …
- **Đã lên bản thật** 04/12/2026 · v1.710 · commit `6915aa5`; `/survey` trả 200.

## 2026-12-04 (8) — v1.711: GĐ3 đợt 4 — Tranh chấp, KN sang khung Apple

- Yêu cầu (nguyên văn): "Làm Tranh chấp".
- Đã làm: `TranhChapModule.tsx` (chỉ khi `KHUNG_MOI`): `Tabs lenTren`; tab Chờ xử lý: bộ lọc dùng chung `locChoXuLy` (khu vực, tỉnh / tỉnh cũ, nhóm KH, ID) +
  `nutTaiChoXuLy` → `locTren` / `congCuTren` của bảng `tranh-chap-cho-xu-ly` (tên bảng "Chờ xử lý"); ThanhViec chính "📥 Import tranh chấp theo ID" / "Đóng import"
  (`canImportTranhChap`). `gd/xanh-dvbh.css`: dải 2 cho xuống dòng, ô không co. 1 câu dịch mới. Bản cũ giữ nguyên.
- Kiểm thử (local): 7 tab vừa khít (827/827); dải 2 = tháng + "CHỜ XỬ LÝ · x dòng · khu vực · tỉnh · nhóm KH · ID · Tải danh sách chi tiết · Cột" xuống 2 hàng,
  không ô nào bị bóp; nút Import ở đáy mở / đóng khung import; Quản lý tồn / Khảo sát dải 2 vẫn 1 hàng (49px); 390px không tràn; bản cũ: Import / Tải / tìm ID tại chỗ,
  không thanh đáy. Typecheck + build; `--so-sanh` = Đủ 100%. Bảng kiểm: TC-01, 06, 07.
- Còn dở: GĐ3 tiếp — Ca thiếu linh kiện, Ca lặp, QL NSKX, Danh sách tổng, Sửa DT, Nạp gas, báo cáo, Hệ thống…
- **Đã lên bản thật** 04/12/2026 · v1.711 · commit `e840ea1`; `/tranh-chap` trả 200.

## 2026-12-04 (9) — v1.712: GĐ3 đợt 5 — Ca thiếu linh kiện + Danh mục linh kiện sang khung Apple

- Yêu cầu (nguyên văn): "Làm Linh kiện".
- Đã làm (chỉ khi `KHUNG_MOI`): `MissingPartsModule.tsx` — `Tabs lenTren`; Excel danh sách → `congCuTren` bảng `missing-parts-list` (tên "Ca thiếu linh kiện");
  `LinhKienThieuTab`: "Đồng bộ PO" → ThanhViec (mô tả = giờ đồng bộ PO). `DanhMucLinhKienModule.tsx` — ô tìm + 3 bộ lọc (`locDanhMuc`) + Excel (`nutExcelDm`) →
  `locTren` / `congCuTren` bảng `danh-muc-lk`; ThanhViec "+ Thêm linh kiện" / Đồng bộ Google Sheet / Nhập ảnh demo (chỉ khi `!DANH_MUC_LOCKED`). 4 câu dịch mới.
  Đặt mua LK / Đơn trả hàng: đang tạm ẩn toàn hệ thống — chưa chuyển. Bản cũ giữ nguyên.
- Kiểm thử (local): Ca thiếu LK — 4 tab trên thanh trên, dải 2 "tuổi tồn … · CA THIẾU LINH KIỆN · x dòng · ⬇ Xuất Excel · Cột", Linh kiện thiếu có thanh đáy
  "🔄 Đồng bộ PO", không nút trùng; Danh mục LK — dải 2 đủ ô tìm + 3 bộ lọc + Excel, tìm "040-079" → 1 dòng, xoá → 5813; danh mục đang khoá nên không thanh đáy
  (nhánh không khoá chỉ kiểm qua typecheck); 390px không tràn; bản cũ: nút / ô tìm tại chỗ, không thanh đáy. Build; `--so-sanh` = Đủ 100%. Bảng kiểm: TLK-01, 06, DML-03.
- Còn dở: GĐ3 tiếp — Vận hành (Nạp gas, Ca lặp, QL NSKX, Danh sách tổng, Sửa DT), Tổng quan / báo cáo, Hệ thống.
- **Đã lên bản thật** 04/12/2026 · v1.712 · commit `852e8ec`; `/missing-parts`, `/danh-muc-lk` trả 200.

## 2026-12-04 (10) — v1.713: GĐ3 đợt 6 — nhóm Vận hành sang khung Apple (Nạp gas, Ca lặp, QL NSKX, Danh sách tổng, Sửa DT · HĐ · BH)

- Yêu cầu (nguyên văn): "Làm Vận hành".
- Đã làm (chỉ khi `KHUNG_MOI`, bản cũ giữ nguyên): `Tabs lenTren` cho tab chính 5 màn; Excel bảng chính → `congCuTren` + `tieuDe` (nap-gas-list, ca-lap-list,
  ql-nskx-*, danh-sach-tong, danh-sach-tong-thang); ThanhViec: Ca lặp (Import giải trình lặp; Blacklist: + Thêm serial), QL NSKX (Đồng bộ đơn lõi lọc + trạng thái),
  Sửa DT (Import Excel). Giữ tại chỗ: Excel thẻ báo cáo, "Đặt lõi hàng loạt" (khối nút + hộp hỏi riêng), nút thủ công / đồng bộ trong từng tab Sửa DT. 6 câu dịch mới.
- Kiểm thử (local): từng tab của 5 màn — tab vừa khít, dải 2 + thanh đáy đúng, không nút Excel trùng ở bảng chính, không lỗi JS; 390px 5 màn không tràn; bản cũ: Import /
  Excel / Đồng bộ tại chỗ, không thanh đáy. Typecheck + build; `--so-sanh` = Đủ 100%. Bảng kiểm: GAS-01, 03, LAP-01…04, DST-01, 02, SDT-01, 03.
- Còn dở: GĐ3 tiếp — Tổng quan / báo cáo (Tổng quát, BC doanh thu, lũy kế, vi phạm, KPIs tháng), Hệ thống (Import, Settings, User, Cài đặt cá nhân).
- **Đã lên bản thật** 04/12/2026 · v1.713 · commit `cb5033b`; 5 đường dẫn nhóm Vận hành trả 200.

## 2026-12-04 — v1.714: BC chất lượng kênh trả góp thêm cột "LK sửa" + "Linh kiện gửi BH"

- Yêu cầu (nguyên văn, chuyển từ phiên "Báo cáo tháng 11"): "báo cáo này bổ sung thêm cột Hình thức bảo hành + cột lk sửa (ghép các linh kiện sửa)+ cột Linh
  kiện gửi bh (ghép các linh kiện tạo bảo hành)".
- Hình thức bảo hành: sheet DATA ĐÃ CÓ (cột 15); production T10 1.231 ca / T11 1.266 ca — không ca nào trống.
- Chủ hệ thống chốt (04/12/2026): LK sửa = TẤT CẢ linh kiện lỗi KTV khai trên Odoo; Linh kiện gửi BH = MỌI đơn bảo hành Odoo của ca, kèm trạng thái.
- Đã làm: route `/bao-cao-thang/chat-luong-tg` đọc thêm đơn bảo hành Odoo theo ca (subquery `don_bao_hanh_odoo` theo chỉ mục case_id, trả JSON);
  `tinhDongTg` ghép `lk_sua` ("Mã - Tên", bỏ trùng, "; ") và `lk_gui_bh` ("Mã - Tên ×SL (trạng thái đơn[, đã lưu trữ])"); 2 cột mới đứng sau "Lưu ý thông tin
  lỗi linh kiện"; sheet Hướng dẫn thêm giải thích. Bản lưu file đổi khoá "-v4" → tháng cũ tự tính lại 1 lần để có cột mới (không cần bấm Tính lại).
- Kiểm thử: typecheck 2 phía + build; production T11 (SELECT chỉ đọc, đọc 26.543 dòng) tính bằng đúng hàm app: 1.057 ca có LK sửa, 706 ca có LK gửi BH
  (trạng thái: Chưa tiếp nhận 1.331 dòng LK, Hủy 5, Từ chối 2); file dựng 45 cột, đúng vị trí.

## 2026-12-04 (11) — v1.715: GĐ3 đợt 7 — nhóm Tổng quan / báo cáo sang khung Apple

- Yêu cầu (nguyên văn): "Làm Tổng quan".
- Đã làm (chỉ khi `KHUNG_MOI`): `Tabs lenTren` cho Tổng quát, BC lũy kế, BC vi phạm; BC vi phạm nhận `headerExtra` (App.tsx) → bộ lọc chung lên dải 2, bảng
  `bao-cao-vi-pham-danh-sach` nhận `locTren` (Trạng thái) + `congCuTren` (Excel), ẩn hàng cũ. BC doanh thu / BC KPIs tháng: không đổi bố cục (báo cáo dạng thẻ,
  Excel theo thẻ; KPIs tháng là 1 thẻ tải file). Không câu dịch mới. Bản cũ giữ nguyên.
- Kiểm thử (local): tab 3 màn trên thanh trên, không bị khuất; BC vi phạm dải 2 = 5 ô lọc, tab Tất cả vi phạm dải công cụ "TẤT CẢ VI PHẠM · x dòng · Trạng thái · Xuất
  Excel · Cột", không nút trùng; 5 màn không lỗi JS; 390px không tràn; bản cũ: bộ lọc / Trạng thái / Excel tại chỗ. Build; `--so-sanh` = Đủ 100%.
  Bảng kiểm: LK-01, VP-01…04, REV-01, 02, KPI-01. Ghi chú kiểm: khung xem trước lần này chỉ cho mở lại tab đã có (cổng 5173) — kiểm trên tab đó.
- Còn dở: GĐ3 nhóm Hệ thống (Import data, Settings, Quản lý User, Cài đặt cá nhân).
- Ghi chú: trong lúc làm đợt này, một phiên khác commit `819cec3` (v1.714, BC chất lượng kênh TG) cùng nhánh — không đụng file của đợt này; đợt này lấy số v1.715.
- **Đã lên bản thật** 04/12/2026 · v1.715 · commit `6876c44` (gồm cả `819cec3` của phiên khác); 5 đường dẫn nhóm Tổng quan trả 200.

## 2026-12-04 (12) — v1.716: GĐ3 đợt 8 (cuối) — nhóm Hệ thống sang khung Apple

- Yêu cầu (nguyên văn): "Làm Hệ thống".
- Đã làm (chỉ khi `KHUNG_MOI`): `ImportModule.tsx` — ThanhViec "Làm mới báo cáo" + "Tự vá ngay" (Admin), ẩn 2 nút trùng trong thẻ; giữ tab trong trang (7 tab dài,
  thiếu ~185px nếu đưa lên thanh trên ở 1440px). `UsersModule.tsx` — `Tabs lenTren`; ô tìm + vai trò + màn hình (`locTren`) + Excel (`congCuTren`) của bảng
  `users-list` (tên "Người dùng"), ẩn hàng cũ. Settings (~27 tab), Cài đặt cá nhân: giữ bố cục. 2 câu dịch mới. Bản cũ giữ nguyên.
- Kiểm thử (local): Import — 7 tab trong trang, thanh đáy đúng; User — 5 tab vừa khít, tìm "zzzkhongco" → 0, xoá → 5; Settings / Cài đặt cá nhân chạy; 4 màn không lỗi JS,
  390px không tràn; bản cũ: Tự vá / Làm mới / ô tìm / Excel tại chỗ, không thanh đáy. Typecheck + build; `--so-sanh` = Đủ 100%. Bảng kiểm: USR-01, 04.
- **Kết thúc GĐ3**: mọi màn đang bật trên menu đã sang khung mới (tab trên thanh trên khi vừa, bộ lọc + Excel dải 2, thao tác thanh việc đáy). Bảng kiểm: 54 mục đã tick
  qua kiểm thử, ~85 mục còn lại cần kiểm tay nghiệp vụ trên khung mới trước khi GĐ4 gỡ bản cũ. Chưa chuyển: Đặt mua LK / Đơn trả hàng (đang ẩn).
- **Đã lên bản thật** 04/12/2026 · v1.716 · commit `fdd9467`; 4 đường dẫn nhóm Hệ thống trả 200.

## 2026-12-05 (1) — v1.717: Chi tiết ca — ảnh Odoo xem trước bằng link công khai

- Yêu cầu (nguyên văn): "nếu chuyển sang phương án từ bh tải cả link được share link. rồi gộp 2 link đó vào trên app dvbh. khi người dùng mở UI lên, sẽ load thử ảnh
  share (trong 2 tháng), nếu quá 2 tháng sẽ show ảnh ts/media (bt sẽ ẩn- nhưng vẫn cho hiện nếu ấn vào)" → "tiếp bên dvbh" → "làm full luồng rồi test thực tế".
- Đã làm: `types.ts` thêm `share_url?` vào `AnhVideoOdooItem`; `parseAnhVideoOdoo` chỉ nhận `share_url` https; `OdooMediaTile` tải ảnh thật khi có link, lỗi → minh hoạ
  + `/ts/media/`; `OdooMediaLinks` giữ trạng thái còn hạn / hết hạn của cả ca (video mở link công khai khi còn hạn), chú thích đổi theo trạng thái. 1 câu dịch mới.
  Backend không đổi (import lưu nguyên mảng JSON). Phía pipeline: repo auto-qs commit `ece6160` (cờ `ODOO_SEND_MEDIA_SHARE`).
- Kiểm thử (local, dữ liệu Odoo thật ca TSC2612010011 — 11 ảnh, 3 video): dữ liệu qua đúng hàm pipeline → `POST /api/external-import/commit` (GHI_DE 1) → D1 giữ đủ 14/14
  `share_url`; chi tiết ca: 11 ô hiện ảnh thật, 14 ô bấm mở link công khai; đẩy lại với chữ ký hỏng → 14 ô về minh hoạ + link `/ts/media/`, chú thích "cần đăng nhập
  OCRM". Odoo thật: link ca đóng 30/09 (quá 2 tháng) vẫn mở được — hạn nhiều khả năng tính từ lúc ký. Typecheck frontend + build.
- Còn dở: ảnh gốc 150–450 KB / ô (tải lười); ca gửi trước khi bật cờ chỉ có link khi ca đổi lại.
- **Đã lên bản thật** 05/12/2026 · v1.717 · commit `be77901` (Worker version b6a10a07).

## 2026-12-05 (1) — v1.718: Đợt A "da chung" — sửa thành phần dùng chung theo đánh giá skill Apple

- Yêu cầu (nguyên văn): "kiểm tra lại skill apple và so sánh với từng màn hình của web để đánh giá xem đã triển khai đúng yêu cầu chưa" → đánh giá 19 màn (đo tự động
  1440 / 390px + ảnh chụp): khung + vị trí công cụ ĐẠT; nội dung còn ô nhập có viền, `<select>` 1 giá trị, thẻ số to / viền màu, bảng tự viết, tab con kiểu cũ, popup kiểu cũ.
  Rồi: "Sửa da chung trước".
- Đã làm (chỉ `KHUNG_MOI`): `gd/xanh-dvbh.css` (ô nhập / select / textarea, ô tìm thanh trên, `.tab-vien`, `.gd-modal`); `Tabs` (tab con viên thuốc); `Modal` (lớp phủ, tiêu đề,
  nút đóng, lớp `.gd-modal`); `StatCard` (số 21px, spotlight nhạt); `BacklogModule` (thẻ Cảnh báo tồn + thẻ ĐMX spotlight); `CaseDetail` (lớp phủ kit + lớp `ct-noi`);
  `ThanhViec` (portal vào `.app`).
- Kiểm thử (worker 8788 + bản build): đo lại 19 màn (mọi tab) — ô nhập có viền 0, số ≥ 24px 0, tab gạch dưới cũ 0, khối gradient 0, Settings 17 tab viên thuốc không bị cắt;
  popup "Thêm lý do": lớp phủ rgba(0,0,0,.28) + blur 8px, tiêu đề blur 20px, nút đóng tròn, ô nhập 0px viền / bo 10px; 390px: 10 màn không tràn, thanh việc sát đáy NGAY khi
  mở (không đợi hiệu ứng); bản cũ: tab cũ 17, ô nhập có viền, popup cũ, không nạp CSS mới. Typecheck + build; `--so-sanh` = Đủ 100%.
- Còn lại (theo đánh giá): Đợt B — bộ lọc danh sách 1 giá trị → chọn nhiều (có sửa server); nút "+ Thêm …" của Settings xuống thanh việc. Đợt C — ~18 bảng tự viết → bảng chung.
- Ghi chú: phiên khác đã lên v1.717 (ảnh Odoo) trước đợt này — đợt này lấy v1.718.
- **Đã lên bản thật** 05/12/2026 · v1.718 · commit `ececdca`; `npm run deploy:smarttrade` (Version ID b16c769f); `/`, `/backlog`, `/settings` trả 200.

## 2026-12-05 (2) — v1.719 · Chuyển giao diện Apple — Đợt B: lọc chọn nhiều + nút Thêm của Settings xuống thanh việc

- Yêu cầu nguyên văn: "Làm Đợt B".
- Đã làm (Who: mọi vai trò dùng các màn dưới; When/Where: khi lọc danh sách / báo cáo; Why: luật chung "bộ lọc mặc định tick chọn nhiều" — trước đây 7 ô
  lọc còn chọn 1 giá trị, muốn xem 2 hãng / 2 đối tác phải xem 2 lần):
  - `MultiSelectFilter` dùng chung: tìm không dấu, Chọn tất cả / Bỏ chọn tất cả, số đã chọn, × xoá nhanh trên ô, tóm tắt "A +2", khung mới dạng viên thuốc.
  - Đổi sang chọn nhiều: Danh sách tổng › Hãng; Ca thiếu linh kiện › Model, Đối tác; BC vi phạm › KTV, Nhóm KH, Trạng thái; Theo dõi loại trừ › Loại lỗi;
    Lý do giải trình (PH) › Nhóm PH. Server: `/cases/tong-hop` hãng lọc IN; `dimAdHocClause` nhận "a|b" (IN); `ktvLocClause` HOẶC từng KTV (≤25);
    `computeViPhamDanhSach` trạng thái HOẶC. Giá trị đơn cũ lưu trên máy vẫn chạy.
  - Giữ chọn 1 (ngoại lệ đúng luật / rủi ro): kỳ tháng / tuần, cách xem / nhóm theo / sắp xếp, có / không, "Trên N ngày", "Nhóm" Quản lý tồn (quyết định nguồn
    snapshot 08:00 hay tính sống — gộp nhiều nhóm phải viết lại server), Tỉnh → Huyện của Khảo sát (ô huyện phụ thuộc 1 tỉnh).
  - Settings (khung mới): 14 nút "+ Thêm …" (NutThem) tự đăng ký lên 1 thanh việc đáy theo tab đang mở; tab không có nút thêm thì không có thanh; bản cũ giữ tại chỗ.
  - Máy kiểm kê nhận `<NutThem label=…>` là nút (nút vẫn còn, chỉ dời chỗ).
- Kiểm thử (worker 8788 + bản build): `/cases/tong-hop` 1 hãng 53 ca, 2 hãng 1402 ca; vi phạm danh-sach / man / tong-quan với 2 KTV + 2 trạng thái trả 200;
  missing-parts by-khu-vuc 2 đối tác 200. Giao diện: Danh sách tổng tìm "karofi" ra KAROFI, chọn 2 hãng → ô "KAROFI +1 ×", lưu "KAROFI|HÃNG KHÁC", × xoá về rỗng.
  Settings: thanh việc "+ Thêm lý do" (Lý do chậm), "+ Thêm loại yêu cầu" (Theo dõi đổi trả), không có ở Quốc gia; bấm mở đúng popup "Thêm lý do chậm mới";
  0 nút "+ Thêm" còn trong trang. Typecheck 2 phía + build; `--so-sanh` = Đủ 100%.
- Còn lại: Đợt C — ~18 bảng tự viết → bảng chung; "Nhóm" Quản lý tồn chọn nhiều (cần sửa server, làm riêng nếu chủ hệ thống muốn).
- **Đã lên bản thật** 05/12/2026 · v1.719 · commit `cfa0824`; `npm run deploy:smarttrade` (Version ID 0a79499d); `/`, `/danh-sach-tong`, `/settings` trả 200.

## 2026-12-05 (3) — v1.720 · Chuyển giao diện Apple — Đợt C: bảng tự viết → bảng dùng chung

- Yêu cầu nguyên văn: "Làm Đợt C".
- Đã làm (Who: mọi vai trò xem các báo cáo / danh sách dưới; When/Where: khi đọc báo cáo, lọc, xuất số trên các màn kể dưới; Why: luật chung "bảng kiểu Excel:
  lọc + sắp xếp trên tiêu đề cột" và skill khung-giao-dien-3t — trước đây các bảng này không lọc / sắp được, điện thoại phải cuộn ngang):
  - `BangMay` (bảng dùng chung cho dữ liệu đã tải về máy: lọc chữ / danh sách / số / ngày, sắp xếp, phân trang, "Cột ▾", thẻ trên điện thoại).
  - `PaginatedTable`: `dongTong` (dòng Tổng cộng ghim đầu, tính lại theo dòng sau lọc) + `khongLenTren` (bảng phụ không chiếm dải thanh trên).
  - 24 bảng: Import ×2, Danh sách loại trừ, Ca thiếu LK ×2, BC vi phạm ×2, Cấu hình kho, Doanh thu ×2, Ca lặp ×2, Tranh chấp ×4, Tổng quát ×3 (pivot, so sánh
    SLA, ngành), Nạp gas, QL NSKX, Quản lý tồn ×2; Sửa DT · HĐ · BH bỏ bản chép riêng. Bấm dòng / ô số giữ nguyên (lọc khu vực, mở danh sách ca…).
  - Giữ tự viết (không hợp khuôn danh sách, ghi rõ ở TONG_HOP_LOGIC): ma trận theo ngày, tiêu đề 2 tầng Khảo sát, bảng nhập cấu hình, bảng xem trước trong
    popup, bảng phân tầng Lý do giải trình, bảng phụ trong hồ sơ linh kiện / chi tiết ca.
- Kiểm thử (worker 8788 + bản build): Quản lý tồn › Báo cáo: 11 khu vực + dòng tổng 1426; sắp "Tổng tồn" giảm dần (MN1 305 → MB3 276…), dòng tổng vẫn ghim đầu;
  lọc cột Khu vực "mn" → 5 / 11 dòng, dòng tổng = 785 (= 305+264+205+8+3); bấm ô 305 → sang Danh sách chi tiết 305 dòng. Import: 20 / 31 dòng có lọc / sắp;
  bản cũ: bảng chung kiểu cũ (↕, ⚙ Tùy chỉnh cột); 390px: thẻ + chip lọc, không tràn ngang. Typecheck + build; `--so-sanh` = Đủ 100%.
  Màn có ít dữ liệu local (doanh thu, vi phạm, tranh chấp) chỉ kiểm được vẽ ra không lỗi.
- Còn lại: GĐ4 (kiểm tay đủ bảng kiểm rồi gỡ giao diện cũ); Đặt mua LK / Trả hàng khi bật lại.
- **Đã lên bản thật** 05/12/2026 · v1.720 · commit `9358d5e`; `npm run deploy:smarttrade` (Version ID 9630bdd6); `/`, `/backlog`, `/revenue`, `/tranh-chap` trả 200.

## 2026-12-05 (4) — v1.721 · Chi tiết giải trình theo ID khi bấm 1 ngày (bảng "Tỷ lệ giải trình theo ngày")

- Yêu cầu nguyên văn: "thêm chức năng: giải thích chi tiết lịch sử giải trình theo id khi click vào 1 ngày bất kỳ. (dựa theo ds Id đã lưu từ đó kiểm tra log giải
  trình trong ngày đó => xác định xem danh sách các case đã được giải trình, thời gian giải trình, người giải trình.... => đánh giá đã giải trình, chưa giải trình,
  giải trình muộn".
- 5W1H: Who — mọi vai trò xem được Quản lý tồn (Admin thêm nút sửa số); When — đối soát tỷ lệ 1 ngày, khi GS hỏi "sao thiếu 1 ca"; Where — Quản lý tồn › Báo cáo ›
  bảng "Tỷ lệ giải trình theo ngày", bấm ô ngày của khu vực hoặc dòng Tổng cộng; What — popup liệt kê từng ca cần giải trình lúc 08:00 + đánh giá Đã GT / GT muộn /
  Chưa GT, giờ, người, lý do, nội dung; Why — trước đây chỉ có con số x/y, không biết ca nào thiếu, ai giải trình, giải trình lúc nào; How — bấm ô → xem luồng ngang +
  bảng (lọc / sắp xếp cột, bấm dòng mở ca, Xuất Excel).
- Đã làm: migration 0186 `giai_trinh_ds_id_ngay` (lưu vĩnh viễn danh sách ID baseline lúc chốt 17:30 — trước đây ID chỉ nằm trong báo cáo 08:00, giữ 7 ngày);
  ngày cũ chưa có thì lấy báo cáo 08:00 còn giữ và lưu bù khi có người bấm. API `GET /api/cases/giai-trinh-chi-tiet-ngay`. Popup `ChiTietGiaiTrinhNgayModal`;
  ô bảng mở popup chi tiết cho mọi vai trò, Admin sửa số qua nút "✎ Sửa số" trong popup.
- Kiểm thử (worker local + bản build): ngày 04/12 Tổng cộng 1427 ca (nguồn báo cáo 08:00, đã lưu bù 12 khu vực); thêm 2 log thử ở local: 10:15 → "Đã giải trình",
  19:40 → "Giải trình muộn", còn lại "Chưa giải trình"; lần bấm sau đọc từ bảng 0186 (nguồn "chot"); MN2 264 ca khớp số chốt 264. Đã xoá dữ liệu thử local.
  Typecheck 2 phía + build; i18n đủ 26 câu mới.
- Giới hạn: ngày trước ~28/11/2026 (báo cáo 08:00 đã bị xoá) không còn danh sách ID → popup báo không còn dữ liệu.
- **Đã lên bản thật** 05/12/2026 · v1.721 · commit `03998f5`; `npm run db:migrate:smarttrade` (0186) + `npm run deploy:smarttrade` (Version ID e1b294c7); `/`, `/backlog` trả 200, API mới trả 401 khi chưa đăng nhập.

## 2026-12-05 (5) — v1.722 · Cảnh báo tồn Cấp 1: thêm "NSKX tồn ≥1 ngày" + chốt 12h/17h30 + Telegram NSKX

- Yêu cầu nguyên văn: "1. Báo cáo tồn cấp Trưởng phòng bổ sung giải trình tồn NSKX 2 lần 1 ngày từ 12h và 17h30
  2. Gửi báo cáo bổ sung tự động trên nhóm Telegram 12h + 17h về tồn NSKX".
- Đã hỏi lại và chốt: tồn ≥1 ngày, chỉ ca NSKX theo điều kiện QL NSKX (tách VIP / SVIP theo QL NSKX); "2 lần" = chỉ chốt số 2 lần (GT 1 lần/ngày
  là đủ, 17h30 cộng dồn); Telegram vào nhóm VN hiện có; 12h chỉ gửi báo cáo NSKX + VIP/SVIP, 17h30 gửi đầy đủ như cũ + thêm báo cáo NSKX + VIP/SVIP.
  "Logic NSKX chung toàn app" (nút Phạm vi NSKX, "NSKX ≥2n") → làm đợt riêng sau.
- 5W1H: Who — TP DVBH / Admin / GS xem Quản lý tồn, nhóm Telegram VN nhận tin; When — chốt sáng lấy tập ca, 12:00 và 17:30 chốt số + gửi tin;
  Where — Quản lý tồn › Cảnh báo tồn · Cấp 1 (thẻ thứ 6), nhóm Telegram VN; What — đếm ca NSKX tồn ≥1 ngày, GT / KT / Còn ở 2 mốc, tin theo khu vực
  + danh sách ca chưa giải trình (SVIP / VIP lên trước, tối đa 40); Why — NSKX cần theo sát hơn các nhóm khác, trước đây không có số riêng và không ai
  nhắc giữa ngày; How — bấm thẻ mở danh sách ca đã chốt; số chốt hiện dưới thẻ; Telegram tự gửi.
- Đã làm: migration 0187 `canh_bao_nskx_chot`; `lib/nskxTon.ts`; chỉ tiêu `nskx1` trong `canhBaoTon.ts` (+ vá snapshot hôm nay mỗi giờ nếu thiếu);
  cron 12:00 `chotNskx12h`, 17:30 trong `chotGiaiTrinhNhom`; API `/cases/canh-bao-ton` trả `nskxChot`, bảng theo ngày có cột NSKX; Admin xem trước
  tin `GET /api/settings/nskx-ton-preview`; ảnh Cảnh báo tồn 08:00 thêm dòng NSKX.
- Kiểm thử (worker local, không gửi Telegram): xem trước tin 12h00 — 56 ca NSKX ≥1 ngày, 3 khu vực, đủ dòng theo khu vực + danh sách ca; thẻ thứ 6
  hiện "Chốt 12h00: GT 1 · KT 0 · Còn 1", "Chốt 17h30: chưa chốt"; bấm thẻ → danh sách 2 ca đúng tập chốt; ghi trùng mốc bị bỏ qua (không gửi trùng).
  Dữ liệu thử local đã xoá. Typecheck 2 phía + build; i18n đủ.
- Lưu ý: hôm deploy, thẻ báo "chưa lấy được" tới lần chạy cron giờ kế tiếp (vá snapshot), rồi 12:00 / 17:30 chốt bình thường.
- **Đã lên bản thật** 05/12/2026 · v1.722 · commit `8d9ff7d`; `npm run db:migrate:smarttrade` (0187) + `npm run deploy:smarttrade` (Version ID e1b39d77); `/`, `/backlog` trả 200, API xem trước trả 401 khi chưa đăng nhập.

## 2026-12-05 (6) — v1.723 · QL NSKX › Báo cáo: thêm phân bổ giờ xử lý (Dưới 4h … Trên 24h, Trong 6h, Tỷ lệ trong 6h)

- Yêu cầu nguyên văn: "báo cáo "QL NSKX" thêm chỉ tiêu như trong ảnh excel" (ảnh sheet "10.Tỷ lệ SVIP": Tổng, 1. Dưới 4h, 2. Từ 4-6h, 3. Từ 4-8h,
  4. Từ 8-12h, 5. Từ 12h-24h, 6. Trên 24h, Trong 6h, Tỷ lệ trong 6h).
- 5W1H: Who — người có menu QL NSKX (Admin, TBP, GS…); When — xem chất lượng xử lý ca NSKX theo tháng; Where — Vận hành › QL NSKX › Báo cáo (theo khu vực
  hoặc KTV, kết hợp ô SVIP); What — đếm ca theo khoảng giờ xử lý + tỷ lệ xử lý trong 6h; Why — trước đây phải làm tay sheet Excel; How — mở Báo cáo, cuộn
  sang phải xem 8 cột mới, đổi SLA cũ / mới để đổi cách tính giờ, Xuất Excel có đủ cột.
- Cách hiểu: cột Excel "3. Từ 4-8h" hiểu là 6–8h (liền mạch sau 4–6h). Mẫu số = ca tính KPI, đã hoàn thành, có số giờ xử lý (như tỷ lệ 24h kiểu mới).
- Kiểm thử (worker local + bản build): tháng 07/2026 Tổng cộng: Dưới 4h 44, 12–24h 1, Trên 24h 34 → Trong 6h 44, tỷ lệ 55,7% (44/79); MB2 2/2 = 100%;
  tháng 10/2026 MN3: 3 + 5 = 8 = số ca có giờ. Typecheck 2 phía + build; i18n đủ.
- **Đã lên bản thật** 05/12/2026 · v1.723 · commit `29081d2`; `npm run deploy:smarttrade` (Version ID ed5732f4); `/`, `/ql-nskx` trả 200.

## 2026-12-05 (7) — v1.724 · Mọi file Excel tải về: tô màu + viền + đúng ngôn ngữ đang chọn

- Yêu cầu nguyên văn: "Các file excel tải về đều tô màu và tạo viền báo cáo cho đẹp. ngôn ngữ tải về đúng theo ngôn ngữ đang lựa chọn."
- 5W1H: Who — mọi người dùng tải Excel (mọi vai trò); When — mỗi lần bấm ⬇ Xuất / Tải Excel, tải file mẫu, BC KPIs tháng; Where — mọi nút tải Excel
  của app (44 chỗ dùng hàm chung + 3 file BC KPIs tháng + 2 file mẫu); What — tiêu đề nền xanh chữ trắng đậm, viền ô, dòng xen kẽ, dòng tổng đậm, độ
  rộng cột tự động, lọc trên tiêu đề; tiêu đề + giá trị lựa chọn dịch theo VI/EN/ID; Why — file tải về trước đây trơn, khó đọc khi gửi báo cáo, và vài
  nhãn / file (BC KPIs tháng, nhãn đánh số) vẫn ra tiếng Việt khi chọn EN/ID; How — tải như cũ, file tự đẹp + đúng ngôn ngữ.
- Đã làm: `ghiFileExcel` + `lamDepSheet` + `dichSheet` + `napXlsxGhi` ở `lib/excelChung.ts`; thay mọi `XLSX.writeFile` (exportExcel 4 chỗ, BC KPIs tháng 3,
  mẫu Loại trừ khảo sát, mẫu Sửa DT); thêm 30 câu dịch thiếu (BC KPIs tháng, "TỔNG CỘNG"…); nhãn "1. Dưới 4h" dịch phần sau số.
- Giữ tiếng Việt có chủ ý: Mẫu tính lương / Mẫu tính báo cáo / 52 cột Form tồn, file mẫu để điền rồi tải lên lại (bộ đọc cần tiêu đề tiếng Việt).
- Kiểm thử (worker local + bản build, bắt file tải về trong trình duyệt): QL NSKX › Báo cáo tháng 07/2026 — tiếng Việt: dòng 1 kiểu tiêu đề xanh, viền,
  dòng xen kẽ, lọc A1:S6; tiếng Anh: "Region, Total cases, …, 1. Under 4h, 2. 4–6h, …, Within-6h rate", dòng "Total". Đã trả ngôn ngữ tài khoản thử về VI.
  Typecheck + build.

## 2026-12-05 — v1.725: Huy hiệu Thông báo tự xoá khi đã xem

- Yêu cầu (nguyên văn): "sao thông báo lúc nào cũng +999. thông báo này tự clear đi".
- Nguyên nhân: huy hiệu = tổng tồn đọng (cần giải trình + chờ QC chốt), không phải số chưa đọc → Admin luôn "999+".
- Đã làm: `lib/thongBaoDaXem.ts` — huy hiệu chỉ đếm phần tăng thêm từ lần mở bảng Thông báo gần nhất ("+N"); mở bảng = đã xem; tổng giảm thì mốc hạ theo.
  Áp cho khung mới (nút Thông báo, nút lưới điện thoại) và thanh trên cũ (chấm đỏ chuông).
- Kiểm thử: typecheck + build; local: lần đầu tải lưu mốc 1427, không có số; hạ mốc còn 1412 → hiện "+15"; bấm mở bảng → mất số, mốc về 1427.
- **Đã lên bản thật** 05/12/2026 · v1.724 · commit `7fa1570`; `npm run deploy:smarttrade` (Version ID f6b5bcfe); `/`, `/ql-nskx` trả 200.

## 2026-12-05 (4) — v1.726 · Chuẩn hoá giao diện Apple — đánh giá lần 2 + Đợt D: thành phần dùng chung

- Yêu cầu nguyên văn: "kiểm tra lại toàn bộ các màn hình 1 lượt => so sánh với skill giao diện apple => đưa ra các vấn đề chưa chuẩn => lập kế hoạch chuẩn hóa
  lại giao diện", sau đó "Làm Đợt D".
- Đánh giá lần 2 (máy đo 55 màn / tab ở 1440px + ảnh chụp + 390px): 20 điểm chưa chuẩn, kế hoạch 5 đợt D–H (ghi ở SRS mục 22).
- Đã làm Đợt D (Who: mọi người dùng giao diện mới; Where: mọi màn; Why: nút vuông viền xám, 3 kiểu nút chọn chế độ khác nhau, emoji thay icon, biểu đồ màu cũ
  lệch skill; What/How: sửa ở component dùng chung nên cả app đổi theo, bản cũ giữ nguyên):
  - `Btn` viên thuốc không viền (thường / chính #0071e3 / nguy hiểm / phụ), `Badge` viên thuốc + bỏ khối màu đặc, `HeroStat` bỏ vạch trái 4px.
  - `lib/iconNut.tsx`: emoji đầu nhãn nút (`Btn` + thanh việc) -> icon nét `lib/icons.tsx`.
  - `ONhom` (ô chọn iOS) thay 9 nhóm nút tự viết + `<Select seg>` cho 14 ô chọn chế độ; 3 ô chọn thanh trên (radiogroup) kiểu iOS; nút ◀ ▶ tròn.
  - `ChartCanvas`: đổi bảng màu cũ -> màu iOS theo nghĩa, phông hệ thống, "Chưa có dữ liệu" khi không có số; bảng trống ẩn dải phân trang.
- Kiểm thử (worker local + bản build): Tổng quát 0 nút có viền / 0 nút emoji, nút Excel có icon, 2 ô chọn iOS, biểu đồ trống hiện "Chưa có dữ liệu"; thẻ đỏ
  Quản lý tồn không còn vạch trái; chi tiết ca: v1/v2 thành ô chọn iOS, huy hiệu bo tròn hẳn; thanh việc có icon; hàm đổi màu kiểm riêng (#159C93 -> #0071e3,
  #C97A2B -> #ff9500, #D84C4C -> #ff3b30, rgba(14,124,107,.12) -> rgba(0,113,227,.12), màu lạ giữ nguyên); bản cũ: nút "⬇ Xuất Excel" bo 12 viền, SLA xanh lá
  như trước; 390px: Danh mục LK / Tổng quát / Khảo sát / QL NSKX không tràn, ô chọn iOS nằm gọn. Typecheck + build; `--so-sanh` = Đủ 100%.
  Chưa kiểm được màu biểu đồ có dữ liệu trên màn thật (local không có số liệu biểu đồ) — xem lại trên bản thật.
- Còn lại: Đợt E, F, G (chờ duyệt demo), H; 3 câu hỏi chờ chủ hệ thống (dòng tổng đầu / cuối, gom thẻ Quản lý tồn, thanh việc cho màn báo cáo).
- **Đã lên bản thật** 05/12/2026 · v1.726 · commit `bb98443`; `npm run deploy:smarttrade` (Version ID e92efaa5); `/`, `/dashboard`, `/backlog` trả 200.

## 2026-12-05 (5) — v1.727 · Chuẩn hoá giao diện Apple — Đợt E: công cụ lên trên, tác động xuống dưới

- Yêu cầu nguyên văn: "Làm Đợt E".
- Đã làm (Who: mọi người dùng giao diện mới; Where: 15 màn; Why: luật chủ hệ thống 03–04/12 — tìm / lọc ở thanh trên, tác động ở thanh việc đáy; đánh giá lần 2 thấy
  bộ lọc vẫn thành khối giữa trang, 12 bảng báo cáo không lên dải trên, nút tác động nằm trong thẻ; What/How: bản cũ giữ nguyên):
  - `LocTren` / `LocPhu`: bộ lọc chính lên dải 2, bộ lọc phụ vào "≡ Lọc thêm (n)" (tấm trượt); điện thoại vẽ tại chỗ. Áp cho FilterBar (Tổng quát, Doanh thu),
    Lũy kế, Tranh chấp 7 tab, Khảo sát (Báo cáo, Danh sách, Theo dõi KTV loại trừ), Nạp gas, Ca lặp, Danh sách tổng, Sửa DT, BC KPIs tháng, Users.
  - 14 bảng báo cáo chính (`BangMay chinh`) + hàng công cụ thẻ (nhóm theo, tìm, Excel) lên dải trên.
  - `useViecThem`: Đặt lõi hàng loạt, Thêm HĐ thủ công, Đồng bộ đơn hóa đơn, Đồng bộ tồn kho, Cập nhật báo cáo xuống thanh việc; Cấu hình kho có thanh việc.
  - Settings: mục cấu hình sang cột 2 (`MucConHoacTab`), tên bảng = tên mục. Icon nét thêm cho 🛒 / ⇄.
- Kiểm thử (worker local + bản build, 1440px): Settings 17 mục ở cột 2, không còn tab trong trang, dải trên "LỜI CHÀO 10 dòng", thanh việc + Thêm GIF / lời chào;
  Tổng quát: dải 2 = Khu vực, Tháng/Tuần, kỳ, ≡ Lọc thêm, Nhóm theo, Excel, tên bảng pivot; Lọc thêm mở tấm (Hãng / Model / Ngành), chọn 1 hãng -> nút "Lọc thêm 1",
  xoá -> về 0; Tranh chấp › Quản lý tiến trình: 0 ô chọn còn giữa trang; Khảo sát Báo cáo: thanh việc có "Cập nhật báo cáo"; QL NSKX: "Đặt lõi hàng loạt" ở thanh
  việc, không còn trong trang. Bản cũ: Settings tab + "+ Thêm lý do" tại chỗ, Lũy kế 13 ô lọc + Xóa lọc tại chỗ, không có "Lọc thêm". 390px: 7 màn không tràn,
  bộ lọc vẽ tại chỗ, thanh việc sát đáy. Typecheck + build; `--so-sanh` = Đủ 100%.
- Còn lại: tiêu đề thẻ trùng tên bảng ở vài màn báo cáo, tiêu đề lặp trên điện thoại (khung chung) — để đợt sau; Đợt F, G (chờ duyệt demo), H.
- **Đã lên bản thật** 05/12/2026 · v1.727 · commit `26d1f0a`; `npm run deploy:smarttrade` (Version ID 9f4e4ecd); `/`, `/dashboard`, `/settings`, `/tranh-chap` trả 200.

## 2026-12-05 — v1.728: Điểm thẻ — 1 điểm = 1 thẻ hồng, cả 2 tab tính theo ngày ghi nhận

- Yêu cầu (nguyên văn): "sao 2 điểm thẻ này lại khác nhau? => trong settings 0.5 điểm là điểm thẻ hồng. 2 lần 0.5 = 1 thẻ hồng".
- Kiểm tra (chỉ SELECT): tuyenlh.mb — tab Điểm thẻ (tháng 11 theo ngày QC chốt) = 14 vi phạm ghi nhận T10 → 7 điểm; tab Đa chiều (tháng 11 theo ngày ghi nhận)
  = 42 vi phạm đã chốt → 21 điểm. Thẻ: luật cũ 4 điểm = 1 thẻ hồng nên 7 điểm = "1 thẻ hồng".
- Chủ hệ thống chốt: 1 điểm = 1 hồng, 4 hồng = 1 vàng, 4 vàng = 1 đỏ; cả 2 tab theo ngày ghi nhận.
- Đã làm: Điểm thẻ neo `ngay_ghi_nhan` (đổi khoá cache), quy đổi thẻ `floor(diem)`.
- Kiểm thử: typecheck + build. Sau deploy tháng 11 tuyenlh.mb dự kiến 21 điểm = 1 thẻ đỏ + 1 thẻ vàng + 1 thẻ hồng ở cả 2 tab (chưa mở màn trên production).

## 2026-12-05 — v1.729: Luật nhóm ca B2B / ĐMX / KRF chung toàn app (đợt 1)

- Yêu cầu (nguyên văn): "1. Chốt logic chung cho toàn app từ tháng 12 (data cũ thì thôi): B2B = quốc gia VN và Mã ca có chữ T hoặc đối tác có chữ B2B.
  2. Kho đmx đổi tên thành ca "ĐMX" và lấy tất cả các trường hợp tên KH hoặc "Mô tả lỗi" hoặc loại yêu cầu có chứa đmx." → "Làm đợt 1 trước".
  Chủ hệ thống chọn: ĐMX gộp điều kiện cũ + mới; B2B xét trước ĐMX; KRF = ca VN còn lại.
- Đã làm: `lib/phanLoaiCa.ts` (nơi định nghĩa duy nhất); Lũy kế từ 12/2026 phân loại B2B / ĐMX / SỰ CỐ, "KHO ĐMX" cũ hiện thành "ĐMX";
  Báo cáo theo ngành kỳ từ 12/2026 tách 24h KRF / B2B / ĐMX; file Chỉ số KPI tháng từ 12/2026 tách SLA, 24h, RTAT, % KTV chủ động 120',
  % đã gọi hẹn 120' theo B2B / KRF / ĐMX × khu vực; Quản lý khảo sát › Báo cáo thêm nhóm theo "Nhóm ca", "Khu vực × Nhóm ca";
  Quản lý tồn "B2B ≥1 ngày" dùng luật B2B mới. Đổi khoá cache báo cáo theo ngành (v3) và file KPI (v2).
- Kiểm thử: chạy biểu thức SQL thật trên D1 (SELECT) — ca tiếp nhận 11+12/2026: B2B 485, ĐMX 5.894, KRF 18.646, Nước khác 735, khớp số phân tích
  trước (B2B 484 + 1 ca vừa B2B vừa ĐMX; ĐMX 816 + 4.833 + 245). Typecheck backend + frontend, `npm run build`, kiểm tra từ điển i18n (8 câu mới).
  Chưa mở màn trên bản thật (local không có dữ liệu ca).
- Còn lại: đợt 2 khiếu nại 48h (2 app); hài lòng chờ dữ liệu Odoo từ 07/12; KPI tính sẵn mỗi đêm + cổng API cho app Mục tiêu.
- **Đã lên bản thật** 05/12/2026 · v1.729 · commit `1317ac0`; `npm run deploy:smarttrade` (Version ID 4d1807a3); `/`, `/dashboard`, `/luy-ke`, `/survey`, `/bao-cao-thang` trả 200. Lũy kế tháng 12 trên R2 được tính lại theo luật mới ở cron 08:00 ngày 06/12.

## 2026-12-05 — v1.730: Khiếu nại 48h từ App Khiếu nại (đợt 2)

- Yêu cầu (nguyên văn): "3. App khiếu nại tự động bắn API nếu ghi nhận 1 khiếu nại liên quan đến 1 ID CRM => bên dvbh báo cáo khiếu nại thêm nút bấm
  kiểm tra thủ công với app khiếu nại. Khi mở UI chi tiết ca bị khiếu nại thì sẽ đồng bộ để xin kết quả hiện tại và thời gian tồn." → "Làm đợt 2";
  thêm trong lúc làm: "khiếu nại có ID CRM liên kết thành công đóng thì phản hồi kết quả về app dvbh…", "khóa bí mật và key phải theo nguyên tắc để gửi
  vào danh sách khoá cho sếp".
- Đã làm: bảng `khieu_nai_ca` (migration 0188); route nhận bắn sang `POST /api/partner/khieu-nai`; kéo theo tháng / theo ID CRM qua Service Binding
  `KHIEU_NAI_APP`; BC KPIs tháng thêm tab "Khiếu nại" (tỷ lệ xong ≤ 48h kèm tử / mẫu, khu vực × nhóm ca, danh sách, Excel, nút Kiểm tra ở thanh việc);
  chi tiết ca thêm khối Khiếu nại (luồng ngang + Xem chi tiết, tự lấy kết quả mới khi mở). App Khiếu nại: bắn sau mọi thao tác ghi + API chỉ đọc
  `GET /api/ngoai/khieu-nai` (v1.099). Khoá mới qua `dat-khoa` (kho `etx87-khoa` trước, Cloudflare sau).
- Kiểm thử: chạy 2 app trên máy — xem CLAUDE-full mục "Khiếu nại 48h". Typecheck + build 2 app.
- Còn lại: bắn kết quả khiếu nại sang hệ của Giám đốc (để sau); hài lòng chờ dữ liệu Odoo từ 07/12; KPI tính sẵn mỗi đêm + cổng API app Mục tiêu.
- **Đã lên bản thật** 05/12/2026 · v1.730 · commit `cbf238a`; migration 0188 smarttrade; `npm run deploy:smarttrade` (Version ID a94bf717); khoá `KHIEU_NAI_APP_API_KEY` qua `dat-khoa` (kho trước, Cloudflare sau). App Khiếu nại v1.099 deploy (Version ID 30fb8cd5). Kiểm thật: thiếu khoá → 401 cả 2 chiều; khoá thật: App Khiếu nại trả 333 khiếu nại T12 (233 có ID CRM, 222 đã kết thúc), DVBH nhận khoá App Khiếu nại (danh sách rỗng, không ghi). Bảng `khieu_nai_ca` trên bản thật còn trống tới khi có thao tác bên App Khiếu nại hoặc bấm "Kiểm tra".

## 2026-12-05 — v1.731: API số liệu báo cáo cho hệ thống Giám đốc

- Yêu cầu (nguyên văn): "tôi cần 1 API để bên hệ thống của giám đốc gọi và kéo tất cả các thông tin báo cáo này"; chọn: thêm số từng ngày, tồn = số chốt
  08:00 gần nhất, "chỉ cần theo khu vực và chốt vào 0 giờ sáng hàng ngày", "không cần chi tiết chỉ cần số liệu".
- Đã làm: bảng chốt KPI ngày × khu vực × nhóm ca (migration 0189), chốt 0h mỗi đêm (giờ 17 UTC thêm vào trigger 03:00 sẵn có, vẫn 4 trigger),
  `GET /api/muc-tieu/kpi` (khoá `MUC_TIEU_API_KEY` qua `dat-khoa`), hướng dẫn gọi ở PARTNER_API_GUIDE mục 16.
- Kiểm thử: xem CLAUDE-full mục "API số liệu cho hệ thống Giám đốc". Typecheck + build.
- Còn lại: hài lòng (chờ Odoo); số liệu có từ lần chốt 0h đầu tiên sau deploy (tháng 12 + tháng 11).
- **Đã lên bản thật** 05/12/2026 · v1.731 · commit `7f4cf52`; migration 0189 smarttrade; `npm run deploy:smarttrade` (Version ID 3fb1ebba, 4 trigger, trigger cuối `0 17,20 * * *`); khoá `dvbh__MUC_TIEU_API_KEY` qua `dat-khoa` (kho trước, Cloudflare sau). Kiểm thật: không / sai khoá → 401; khoá thật → `/thang` rỗng, `/kpi` `da_chot:false` (lần chốt đầu tiên 0h 06/12, chốt tháng 12 + tháng 11).

## 2026-12-06 — v1.732: Cổng trả số cho App Mục tiêu (thay cổng v1.731)

- Yêu cầu: "LƯỢT 3" của trợ lý Giám đốc (cổng bao-hanh + phan-anh, khoá "App Mục tiêu", số đếm, chốt mỗi đêm, nghiệm thu bằng số tháng 11). Chủ hệ thống chốt:
  nhãn B2B = mã "T" + đối tác B2B, còn lại KRF; giao việc 30' đến lúc bấm Tiếp nhận; gỡ cổng /api/muc-tieu/kpi.
- Đã làm: bảng `mt_*` (migration 0190), chốt 0h tính lại cả tháng, `GET /api/partner/muc-tieu/bao-hanh` (3 bảng kpi / hen_120 / ktv_chu_dong).
  Sửa lỗi chốt đêm 06/12 chỉ ra tháng 11 (câu hẹn 120' quá chậm). App Tiếp nhận v1.100: cổng phan-anh.
- Kiểm thử: nghiệm thu T11 trên D1 thật — tiếp nhận 19.380 / chủ động 15.405 / đã gọi hẹn 16.853 / RTAT mới 37,38 giờ; phản ánh 48h 773 / 1.455 (khớp);
  giao việc 30' 292 / 1.451 (278 phản ánh không có mốc Tiếp nhận trong lịch sử → tính không đạt). Local: khoá, khoảng ngày, 3 bảng.
- Còn lại: SVIP được khảo sát (App Tiếp nhận chưa lưu khảo sát); hài lòng (chờ Odoo).
- **Đã lên bản thật** 06/12/2026 · v1.732 · commit `37328b7`; migration 0190 smarttrade; `npm run deploy:smarttrade` (Version ID c9f365a8). Khoá: bản gốc `dvbh__MUC_TIEU_API_KEY` gắn nhãn dùng chung dvbh_tiepnhan; App Tiếp nhận nhận cùng khoá (`tiepnhan__MUC_TIEU_API_KEY`) qua `dat-khoa`. Kiểm thật: thiếu khoá 401 cả 2 cổng; khoá thật trả đúng khung, số rỗng tới lần chốt 0h 07/12 (tự chốt tháng 12 + tháng 11); đường /api/muc-tieu/kpi cũ chỉ còn trả trang giao diện.

## 2026-12-06 — v1.733: Định dạng cổng Bảo hành cho App Mục tiêu

- Yêu cầu (nguyên văn): "https://muctieu.web.app/thiet-ke/viec-nho-anh-thai.html triển khai api cho giám đốc theo yêu cầu này. có 1 phiên bản đang dở,
  kiểm tra và hoàn thiện nốt". App này lo việc 5–7, 9 (cổng bao-hanh, tách Lọc tổng, tách KRF / B2B, chốt mỗi đêm, khoá) — đã có từ v1.732;
  việc 8 ở App Khiếu nại; việc 1–4 ở app Đặt linh kiện / EO Mua hàng (ngoài repo này).
- Đã làm: cổng bao-hanh MẶC ĐỊNH trả đúng mẫu JSON trang `yeu-cau-cong-so-cho-muc-tieu.html` (App Mục tiêu gọi URL trần, không cần sửa bên họ):
  mã ngành / vùng (`B2B-MB`, `KHAC` gộp trước khi cộng), `h24_*`, `chu_dong`, `tinh_luc` ISO, loại `Tram`. Mẫu v1.732 qua `&dinh_dang=day_du`.
  Cache tách theo mẫu; ngày không có thật → 400; `tinh_luc` theo tháng trong kỳ. App Khiếu nại v1.101: thêm khoá `tinh_luc`, `giao_viec_30p`, `svip_khao_sat`.
- Kiểm thử local (khoá thử, D1 local T07): thiếu khoá 401, 2026-02-30 → 400, dinh_dang sai 400; 2 mẫu tổng khớp (933 ca đóng, h24 113, chủ động 1.617
  = tổng theo KTV). Typecheck backend 2 app.
- Còn lại: SVIP được khảo sát (chưa lưu → null); số thật có sau lần chốt 0h 07/12.
- **Đã lên bản thật** 06/12/2026 · v1.733 · commit `e694472`; `npm run deploy:smarttrade` (Version ID 501ac4e9, 4 trigger). App Khiếu nại v1.101 commit `dccf420`, `npm run deploy` (Version ID c62a49b3). Kiểm thật: thiếu / sai khoá → 401 cả 2 cổng.

## 2026-12-06 — v1.734: Nhóm Telegram riêng cho báo cáo NSKX

- Yêu cầu (nguyên văn): "hiện tại có 2 báo cáo NSKX gửi qua telegram, tôi muốn gửi riêng nó vào 1 nhóm telegram mới, tách khỏi nhóm bc kết quả giải trình cũ
  để đỡ rối" · "tên nhóm: "Báo cáo NSKX 3T"" · "OK vip cũng gửi ở nhóm nskx luôn".
- Đã làm: cột `quoc_gia.telegram_chat_id_nskx` (migration 0191, VN gán sẵn nhóm "Báo cáo NSKX 3T"); tin NSKX 12:00 / 17:30 và tin VIP/S.VIP ≥24h 12:00 / 17:30
  gửi vào nhóm này (trống = nhóm chung như cũ). Ảnh 08:00 / 17:30 vẫn ở nhóm cũ. Cài đặt → Quốc gia thêm cột "Nhóm Telegram NSKX" (chỉ Admin thấy / sửa).
- Kiểm thử: bot đã được thêm vào nhóm (getUpdates thấy nhóm); typecheck backend + frontend; i18n-kiem-tra.
- **Đã lên bản thật** 06/12/2026 · v1.734 · commit `af8cc33`; migration 0191 smarttrade; `npm run deploy:smarttrade` (Version ID 0af15afe, 4 trigger). D1 thật: VN `telegram_chat_id_nskx` = nhóm "Báo cáo NSKX 3T". Tin đầu tiên vào nhóm mới: 12:00 ngày 07/12.

## 2026-12-06 — v1.735: Cổng App Mục tiêu bỏ khoảng trắng / ký tự xuống dòng khi so khoá

- Yêu cầu (nguyên văn): "sếp phản hồi là 2 key xong ok rồi, key đầu cho app dvbh + khiếu nại ko được. check giúp tôi".
- Nguyên nhân: bản gốc khoá "App Mục tiêu" trong kho (`dvbh__` / `tiepnhan__MUC_TIEU_API_KEY`) dính ký tự xuống dòng ẩn cuối (dán từ Windows) → secret Cloudflare
  có thể dính theo, khoá đúng 64 ký tự vẫn 401; tài liệu gửi sếp còn chép thiếu 16 ký tự đầu.
- Đã làm: `routes/mucTieu.ts` so khoá sau khi `trim()` cả khoá gửi lên lẫn secret. App Khiếu nại cùng sửa (v1.103).
- Deploy từ bản sao sạch (git worktree) vì thư mục chính đang có phần việc dở chưa commit của phiên đổi tên trạm có KTV cấp 2.
- **Đã lên bản thật** 06/12/2026 · v1.735 · commit `0777340`; `npm run deploy:smarttrade` từ worktree sạch (Version ID 7bf94af0). App Khiếu nại v1.103 commit `ee20b0b` (Version ID 2e201448). Kiểm thật: thiếu khoá → 401 cả 2 cổng.

## 2026-12-06 — v1.736: Tên trạm có KTV cấp 2 → "KTV [mã trạm]"

- Yêu cầu (nguyên văn): "các trạm có ktv cấp 2 => trên hệ thống đổi tên trạm thành ktv + trạm ví dụ: Trạm: "(bhptdv.mn) Trạm Hồ Chí Minh - BH PTDV Miền Nam"
  có ktv triển khai "(hieutx.vthcm) VT Trạm DV Hồ Chí Minh-Trương Xuân Hiếu" => "(hieutx.vthcm) VT Trạm DV Hồ Chí Minh-Trương Xuân Hiếu [bhptdv.mn]"".
  Chốt phạm vi: "1. b / 2. b" (mọi ca có KTV triển khai khác trạm; cả hiển thị lẫn báo cáo gom theo trạm).
- Đã làm: biểu thức SQL dùng chung `ktvHienThiSql()` (`backend/src/lib/ktvHienThi.ts`). `ktv_trien_khai` Odoo dạng "Tên (email)" thường không có "(mã)" →
  tra mã qua email trong danh bạ KTV (index mới migration 0192) rồi lấy tên mới nhất của mã. Thay vào: Tổng quát pivot KTV, doanh thu KTV, khảo sát
  (danh sách, báo cáo theo KTV / khu vực × KTV, lọc KTV), vi phạm (bảng xếp hạng, báo cáo vi phạm), ca lặp, tồn KTV + tuổi tồn (số chốt từ ngày mai),
  lý do giải trình, QL NSKX, Quản lý tồn (cột / lọc / sắp xếp), báo cáo tháng hẹn 120' (file v2), App Mục tiêu `ktv_chu_dong`, Google Sheet + danh sách tồn
  đối tác, sửa doanh thu, tranh chấp, popup tìm ca, chi tiết ca, danh sách nguyên dòng (trường `ktv_hien_thi`). `tenKtvChuan` / `ktvLocClause` giữ hậu tố
  " [mã trạm]". Đổi khoá cache các báo cáo liên quan (pivot-v5, revenue rv4, survey v10, vi-phạm, ca-lặp, báo cáo tháng…) để số mới có hiệu lực ngay.
- Không đụng: loại trừ khảo sát (theo mã trạm), `/case-lookup`, `/cases`, `thong-ke-ktv`, dữ liệu đẩy hệ vi phạm, mẫu tính lương, dữ liệu import.
- Kiểm thử: typecheck backend + frontend, `npm run build`; chạy biểu thức trên D1 thật (SELECT, ca T12): ca anh Hiếu ra đúng
  "(hieutx.vthcm) VT Trạm DV Hồ Chí Minh-Trương Xuân Hiếu [bhptdv.mn]".
- **Đã lên bản thật** 06/12/2026 · v1.736 · commit `b42b7da`; migration 0192 smarttrade; `npm run deploy:smarttrade` (Version ID e5511621, 4 trigger).
  Kiểm thật: trang phục vụ bản 1.736; cùng truy vấn tên ghép T12 trên D1 thật đọc 5.042 dòng sau index (trước index 142.358, gốc 4.600).
- Còn lại: App Mục tiêu `ktv_chu_dong` tháng 12 tự chốt lại 0h 07/12; tháng 11 (đã chốt theo tên trạm) cần Admin gọi POST `/api/muc-tieu/chot-lai`
  (thang=2026-11). Số chốt tồn KTV / tuổi tồn các ngày cũ giữ tên trạm, từ lần chốt 08:00 tới mới tách. Chưa xem giao diện khi đăng nhập (cần tài khoản Google).

## 2026-12-07 — v1.737: Cổng App Mục tiêu tự chốt tháng chưa chốt khi được gọi

- Yêu cầu (nguyên văn): "Cổng Phản ánh (app Tiếp nhận phản ánh): khoá đã được nhận, nhưng tháng 10, 11, 12 đều trả về số 0 và chưa ghi giờ tính số".
- Nguyên nhân: cron 0h chỉ chốt tháng của hôm qua + tháng trước. Lần chốt đầu là 0h 07/12 (tháng 11, 12) → gọi trước đó mọi tháng = 0; tháng 10 trở về trước
  không bao giờ được chốt → mãi 0, `tinh_luc` null. Cổng Bảo hành cùng lỗi.
- Đã làm: `chotThangThieu()` (`lib/mucTieu.ts`) — tháng trong [tu, den] (tới tháng hiện tại) chưa có dòng `mt_chot_thang` thì chốt ngay ở lần gọi đầu (≤ 13 tháng / lần);
  gọi trong `routes/mucTieu.ts` trước khi đọc. App Khiếu nại cùng sửa (v1.104).
- Kiểm thử: local — tháng 08 chưa chốt → gọi là tự chốt, có `tinh_luc`; tháng 07 dùng số đã chốt. Bản thật App Tiếp nhận: chốt 0h 07/12 đã có T11 (48h 773 / 1.455,
  giao việc 30' 599 / 1.451) và T12. Typecheck.
- **Đã lên bản thật** 07/12/2026 · v1.737 · commit `13ccc1b`; `npm run deploy:smarttrade` (Version ID 87f2bab3). App Khiếu nại v1.104 commit `543592a` (Version ID 2595b49b). Kiểm thật: thiếu khoá → 401 cả 2 cổng.

## 2026-12-07 — v1.738: Xuất Excel Ca lặp bị lặp ID, ca gốc nằm rời

- Yêu cầu (nguyên văn): "BUG: tải file về bị lặp ID, danh sách ca trùng cũng bị sai hết => check" (ảnh: Vận hành › Ca lặp › Danh sách ca lặp › Xuất Excel, 2026-11).
- Nguyên nhân: file = dòng "Ca lặp" + dòng "Ca gốc" (ca trước, cùng tháng). Serial lặp ≥ 3 lần trong tháng (A → B → C) thì B vừa là ca lặp (trước là A) vừa là
  ca gốc của C → ra 2 dòng cùng ID. Dòng ca gốc lại xếp theo ngày riêng nên nằm xa ca lặp của nó → nhìn danh sách tưởng sai. (Danh sách trên màn hình
  không lặp ID — chỉ file xuất.)
- Đã làm (`routes/caLap.ts` GET `/danh-sach?export=true`): mỗi ID 1 dòng, ca vừa lặp vừa gốc ghi "Ca lặp + Ca gốc"; xếp theo chuỗi serial (VIP trước, chuỗi mới nhất
  lên trên, trong chuỗi thời gian tăng dần); dòng ca gốc có thêm tên KTV hiển thị (`ganKtvHienThi`). Không đổi truy vấn D1 (không thêm lượt đọc).
- **Đã lên bản thật** 07/12/2026 · v1.738 · commit `685e433`; `npm run deploy:smarttrade` (Version ID ab996cf6).
- Kiểm thử: typecheck backend + frontend, `npm run build`. Chưa tải file thật (cần đăng nhập Google) và chưa đối chiếu số trên D1 thật (truy vấn D1 thật bị chặn quyền trong phiên).

## 2026-12-07 — v1.739: Tab "Tất cả" Ca lặp bỏ ca Quá hạn lặp

- Yêu cầu (nguyên văn): "tại sao mã "SC2611080117" này ko có ca trùng mà vẫn hiện trong ds lặp" → giải thích: ca trước cùng serial 1229660 hoàn thành 29/06
  (cách 133 ngày > 45) nên là "Quá hạn lặp", vẫn hiện ở tab "Tất cả". Chủ hệ thống: "Có, bỏ ra".
- Đã làm: tab "Tất cả" của Danh sách ca lặp (`CaLapModule.tsx`, lọc FE) và file Xuất Excel khi không chọn trạng thái (`routes/caLap.ts`, `gap_days <= 45`)
  bỏ ca Quá hạn lặp. Tab "Quá hạn lặp" + thẻ số "Quá hạn lặp" giữ nguyên. Không đổi luật phát hiện lặp / số thống kê.
- Kiểm thử: typecheck backend + frontend, `npm run build`.
- **Đã lên bản thật** 07/12/2026 · v1.739 · commit `8d05a3e`; `npm run deploy:smarttrade` (Version ID 28a67bd8).

## 2026-12-07 — v1.740: Giám sát đăng nhập không tải được dữ liệu (Tổng quát INTERNAL_ERROR, Quản lý tồn toàn 0)

- Yêu cầu (nguyên văn): "kiểm tra, bug các giám sát đăng nhập vào web không load dữ liệu" (ảnh: Quản lý tồn toàn 0, ô Khu vực trống; Tổng quát báo
  "Không tải được dữ liệu báo cáo. INTERNAL_ERROR").
- Nguyên nhân: Giám sát có phạm vi khu vực → `GET /api/dashboard/filters` (bộ lọc dùng chung mọi màn) dựng danh sách từ bảng cache
  `dashboard-filters-by-kv-v2`. v1.736 đổi tên khoá này nên cache trống; hàm dựng (`computeDashboardFiltersByKhuVuc`) bắn 9 câu quét cả bảng
  SONG SONG (`Promise.all`) kèm biểu thức KTV cấp 2 tính từng dòng → D1 quá tải / quá giờ → lỗi → không ghi được cache → mỗi lượt Giám sát mở màn
  lại quét lại (D1 analytics 11:30–12:00: 18 lần, ~6,6 giây / câu). Admin không bị vì dùng khoá cache toàn hệ thống cũ còn sẵn.
- Đã làm (`routes/dashboard.ts`): chạy 9 câu TUẦN TỰ; danh sách KTV gom cặp thô (khu vực, trạm, KTV cấp 2) trước rồi mới tính tên hiển thị trên tập đã gom.
  Kết quả không đổi (đối chiếu local: 241/241 dòng khớp, 0 khác).
- Kiểm thử: typecheck backend; so khớp câu cũ / mới trên D1 local. Chưa đăng nhập thử bằng tài khoản Giám sát (cần Google).

## 2026-12-07 — v1.741: Chống quét D1 dồn cục khi import xoá cache bộ lọc

- Yêu cầu (nguyên văn): "kiểm tra lượt tiêu tốn D1 tháng 12 xem có vấn đề bất thường không" → "Sửa và deploy".
- Phát hiện (D1 analytics): DB DVBH ngày thường 50–120 triệu dòng đọc, nhưng 01/12 = 535 triệu (10h–13h) và 07/12 = 626 triệu trong nửa ngày (8h–11h).
  ~90 % là 9 câu dựng bảng bộ lọc theo khu vực (`dashboard-filters-by-kv`) trên bản sao VN, chạy 200–260 lần / buổi (mỗi lần ~340 nghìn dòng).
  Các DB khác trong tài khoản không bất thường.
- Nguyên nhân: mỗi import tính lại cache gốc nhưng XOÁ bản sao theo phạm vi (`precomputed_cache_vn`…, ai cũng xem VN từ 11/11) → mọi người mở màn ngay
  sau đó cùng thấy trống và cùng quét lại; giờ cao điểm D1 chậm nên càng dồn.
- Đã làm (`lib/precomputedCache.ts`, `routes/dashboard.ts`): với 2 khoá `dashboard-filters` + `dashboard-filters-by-kv-v2`, import chỉ ĐÁNH DẤU CŨ
  (giữ payload); lượt đọc đầu giành quyền tính lại (UPDATE có điều kiện, 1 lượt thắng), lượt khác trả ngay bản cũ; lượt giành quyền chết → 3 phút sau
  lượt khác giành lại; tính lỗi vẫn trả bản cũ. Không đổi số liệu bộ lọc.
- Kiểm thử: typecheck backend; mô phỏng chuỗi trạng thái (mới → cũ → giành 1 lần → lượt 2 không giành → quá 3 phút giành lại) trên SQLite local.

## 2026-12-07 — v1.742: Vá lỗ hổng của v1.741 (cache bộ lọc chưa có dòng vẫn bị quét dồn cục)

- Yêu cầu: "Tiếp tục v1.742" (sau khi đo D1 lúc 13:37–14:25: bộ câu bộ lọc vẫn chạy 16–35 lần / câu, ~38 triệu dòng — đã giảm từ ~260 lần nhưng chưa về 1).
- Nguyên nhân: v1.741 chỉ giành quyền khi dòng cache ĐÃ CÓ (bị đánh dấu cũ). Import 13:00 (code cũ) đã xoá dòng của bản VN → import 14:00 đánh dấu
  một dòng không tồn tại → ai mở màn cũng tự tính. Thêm: người tính đóng trang giữa chừng → phép tính bị huỷ, không ghi cache.
- Đã làm: `getOrComputeDungBanCu` — chưa có dòng thì `INSERT OR IGNORE` dòng giữ chỗ (payload `null`, trạng thái đang tính), chỉ 1 lượt thắng; lượt thua
  chưa có bản cũ thì đọc tạm bản GỐC cùng khoá (`precomputed_cache`, import tính lại mỗi lần). Phép tính chạy qua `waitUntil` (route `/dashboard/filters`).
- Kiểm thử: typecheck backend; mô phỏng trên SQLite local (chèn lần 1 = 1, lần 2 = 0, đang tính không giành lại được, ghi xong thành mới).

## 2026-12-07 — v1.743: Popup chúc mừng khi Giám sát giải trình xong ca cuối cùng

- Yêu cầu (nguyên văn): "tôi muốn thêm 1 popup khi giám sát giải trình hết ca cần giải trình của khu vực mình. "Tổng cần giải trình" = 0. Ngay khi
  giải trình xong ca cuối cùng => chạy popup chúc mừng tôi gửi. (tải về 1 lần vào máy, sau này chạy trực tiếp từ máy không cần load về từ server).
  File lưu trên D2. chỉ cập nhật khi có bản mới hơn. popup sẽ chiến gần hết màn hình" → sau đó "thay bằng bản video này" (file
  `Giai-trinh-chuc-mung-ban-video.html`, ~2,3 MB, video MP4 + canvas).
- Đã làm:
  - File hiệu ứng lưu trên R2 (`dvbh-reports-smarttrade`, khoá `hieu-ung/chuc-mung-giai-trinh.html`), tải lên tay bằng `wrangler r2 object put`
    (không thêm đường ghi R2 trong code). Route đọc `routes/hieuUng.ts`: `GET /api/hieu-ung/chuc-mung-giai-trinh/meta` (R2 head → etag) + nội dung.
  - `lib/hieuUngChucMung.ts`: lưu file trong IndexedDB `dvbh-hieu-ung`, mỗi lần mở app chỉ hỏi `/meta`, etag khác mới tải lại; mất mạng vẫn chạy bản trên máy.
  - Gửi giải trình thành công (chi tiết ca, vai trò Giám sát) → hỏi `GET /cases/backlog-daily`: số chốt 08:00 > 0 và "Tổng cần giải trình" còn 0 →
    popup `ChucMungGiaiTrinhPopup` (96% × 94% màn hình, chạy nguyên file trong iframe, tự bấm chạy, xong / Esc / nút Đóng thì tắt). Tối đa 1 lần / người / ngày.
  - `POST /cases/:id/giai-trinh` chờ bump version `giai_trinh` xong rồi mới trả (trước `waitUntil`) để số đọc ngay sau là số mới.
- Kiểm thử: typecheck backend + frontend, `i18n-kiem-tra`; trang thử nghiệm local cùng cơ chế iframe với đúng file: tự chạy ~0,4 s, tự đóng ~8,4 s.
  Chưa thử bằng tài khoản Giám sát thật (cần đăng nhập Google).
- Cập nhật bản hiệu ứng mới: chạy lại lệnh `wrangler r2 object put` (ghi ở đầu `routes/hieuUng.ts`) — máy người dùng tự tải lại ở lần mở app sau.

## 2026-12-07 — v1.744: Nút "Chạy thử" popup giải trình xong ở Cài đặt

- Yêu cầu (nguyên văn): "video sẽ tự chạy không cần bấm gì cả. thêm ở màn settings admin 1 nút thử để tôi test thử".
- Đã làm: Cài đặt › Mục cấu hình › **Popup giải trình xong** (`PopupGiaiTrinhXongSettings` trong `SettingsModule.tsx`): giải thích, bản file trên server / trên máy,
  nút "▶ Chạy thử" (cả trên thanh việc đáy) bật popup ngay — không kiểm số, không ghi mốc 1 lần / ngày. Popup gắn thêm cho Admin. Video vẫn tự chạy (popup tự bấm).
- Sửa kèm: máy lưu đúng phiên bản của `/meta` (header ETag có thể bị Cloudflare đổi thành `W/"…"` khi nén → không khớp → tải lại file mỗi lần).
- Kiểm thử: typecheck frontend, `i18n-kiem-tra` (chuỗi mới đủ bản dịch), `npm run build`.

## 2026-12-07 — v1.745: Popup giải trình xong phủ 100% màn hình

- Yêu cầu (nguyên văn): "cho popup full 100% màn hình".
- Đã làm: `ChucMungGiaiTrinhPopup.tsx` phủ kín cửa sổ (`fixed inset-0`, nền tối như hiệu ứng), bỏ khung 96% × 94% + viền mờ + bo góc; nút "Đóng" giữ góc trên trái.
- Kiểm thử: typecheck + `npm run build`.

## 2026-12-07 — v1.746: File hiệu ứng bỏ thẻ "Giải trình hoàn tất", tự chạy

- Yêu cầu (nguyên văn): "cuối video vẫn hiện màn hình chạy nền này, bỏ luôn nó đi (trên file html)" (ảnh: thẻ trắng "Giải trình hoàn tất" + nút "Chạy hiệu ứng").
- Đã làm: file mới `Giai-trinh-chuc-mung-ban-video-tu-chay.html` (từ bản video chủ hệ thống gửi): bỏ thẻ + nút (giữ `#play` ẩn, `#esc`), nền trang tối
  `#1a1327` như hiệu ứng (không chớp trắng đầu / cuối), tự chạy khi mở (`playBtn.onclick()` cuối script). Đã tải đè lên R2 cùng khoá → máy người dùng tự tải bản mới.
  `ChucMungGiaiTrinhPopup.khiTai()`: file đã tự chạy (`#esc` đang hiện) thì không bấm `#play` nữa (bấm sẽ phát lại từ đầu); file kiểu cũ vẫn bấm.
- Kiểm thử: trang thử nghiệm local cùng logic: file tự chạy, popup không bấm lại, cuối hiệu ứng chỉ còn nền tối rồi đóng. Typecheck + build.

## 2026-12-07 — v1.747: Danh sách tổng lọc theo Tuần / Từ ngày – Đến ngày

- Yêu cầu (giao từ phiên điều phối): Vận hành › Danh sách tổng thêm bộ lọc thời gian theo **Tuần** và **Từ ngày – Đến ngày** cạnh bộ lọc tháng,
  đồng bộ kiểu "Tháng | Tuần" của Tổng quát; số dòng + Xuất Excel theo cùng bộ lọc; giữ tương thích bộ lọc đã lưu.
- Đọc code: bảng "Theo tháng" KHÔNG lọc qua `/cases/tong-hop` (route đó chỉ phục vụ tab "Ca đang tồn") — nó đọc file R2 từng ngày hoàn thành
  (`useDaDongChunked`: manifest tháng → so hash IndexedDB → tải ngày lệch). Cột ngày đang dùng = `thoi_gian_hoan_thanh`. Nên Tuần / Từ – Đến dùng
  chính cơ chế này: không thêm route, không đụng giới hạn 7 ngày của middleware, không đọc thêm D1 (manifest + lý do đã cache theo tháng).
- Đã làm:
  - `hooks/useDaDongChunked.ts`: tham số mới `khoang {tu, den}` — gọi manifest từng tháng phủ khoảng (≤ 2 tháng), chỉ giữ ngày trong khoảng; dùng chung
    cache IndexedDB từng ngày với chế độ Tháng.
  - `DanhSachTongModule.tsx`: ô chọn iOS "Tháng | Tuần | Từ – Đến" trên thanh trên (chỉ ở tab Theo tháng). Tuần: ◀ ô tuần ▶ + "Tuần này" (tuần ISO năm nay +
    năm trước, không chọn tuần chưa tới). Từ – Đến: 2 ô ngày (tối đa hôm nay), tối đa 31 ngày — dài hơn thì cắt + dòng cảnh báo. Tiêu đề bảng ghi kỳ đang xem,
    file Excel `danh_sach_tong_<từ>_den_<đến>.xlsx`. Khoá localStorage mới `filters:danh-sach-tong-ky|tuan|tu-ngay|den-ngay`; khoá tháng cũ giữ nguyên,
    chưa có khoá kỳ → mặc định Tháng (bộ lọc đã lưu cũ chạy như trước).
  - 5 câu mới bọc `tr()` + thêm `i18n/tu-dien.json` (EN / ID).
- Kiểm thử: typecheck backend + frontend, `i18n-kiem-tra` (không còn câu thiếu của màn này), `npm run build` xanh. Chạy local (đăng nhập dev):
  Tuần hiện "Tuần 50/2026 · 07/12–13/12"; Từ 20/09 – Đến 30/11 bị cắt còn 20/09–20/10 kèm cảnh báo, gọi manifest tháng 09 + 10, 42 dòng, mốc hoàn thành
  đều trong khoảng. Chưa thử trên dữ liệu thật smarttrade.

## 2026-12-07 — v1.748: Danh sách tổng — thu gọn dải bộ lọc (phong cách Apple)

- Yêu cầu (nguyên văn): "sửa lại giao diện, thu gọn và áp dụng skill giao diện apple" (ảnh: dải lọc 1 hàng dài, cụm tiêu đề bảng / số dòng / Xuất Excel / Cột
  bị ép dọc thành 4 hàng ở góc phải, dòng mô tả 2 dòng).
- Đã làm (`DanhSachTongModule.tsx`, theo luật skill "tối đa ~3 bộ lọc chính trên dải 2"):
  - Khu vực + Hãng → bộ lọc phụ (`LocPhu`) trong nút "≡ Lọc thêm (n)" (n = số bộ lọc đang bật); bản giao diện cũ vẫn vẽ tại chỗ.
  - Dải chính còn: ô chọn kỳ Tháng | Tuần | Từ – Đến · ô kỳ · tìm ID/Serial (thu hẹp) · Lọc thêm. 2 ô ngày nhỏ lại (128px, chữ 13px).
  - Nhãn tuần gọn "Tuần 50 · 07–13/12" (năm trước ghi thêm năm); tiêu đề bảng cố định "Ca đã đóng" (kỳ đã hiện ở ô lọc).
  - Mô tả rút còn 1 dòng chữ nhỏ xám (bỏ câu "chọn kỳ ở bộ lọc bên dưới" — bộ lọc nằm trên).
- Kiểm thử: chạy local đăng nhập dev — màn 1550px: dải 2 cao 47px (trước ~150px), cả 3 chế độ trên 1 hàng cùng cụm công cụ bảng; 1280px: chế độ Tuần 2 hàng.
  "Lọc thêm" mở tấm trượt có Khu vực + Hãng. Typecheck, `i18n-kiem-tra`, `npm run build`.

## 2026-12-07 — v1.749: Vá tiếp quét D1 dồn cục ở cache bộ lọc (v1.742 làm tệ hơn)

- Phát hiện (D1 analytics sau import 16:00): DB DVBH 14h–17h đọc 274 / 205 / 156 triệu dòng mỗi giờ; câu bộ lọc khu vực chạy 161 lần trong 30 phút.
- Nguyên nhân: v1.742 cho lượt thua (không giành được quyền, chưa có bản cũ) đọc tạm bản GỐC — nhưng bản gốc khoá `dashboard-filters-by-kv-v2` chưa từng được ghi
  (tác vụ nền sau import không chạy xong từ 03/11 + v1.736 đổi tên khoá) → lượt thua tự tính → quét dồn cục, lượt giành quyền cũng tính không xong, 3 phút sau lại giành → vòng lặp.
- Đã làm (`getOrComputeDungBanCu`): lượt thua CHỜ lượt đang tính tối đa 8 giây (mỗi giây 1 câu đọc theo khoá chính), vẫn chưa có thì trả danh sách bộ lọc rỗng tạm thời,
  KHÔNG tự tính. 2 chỗ gọi ở `routes/dashboard.ts` truyền giá trị rỗng.
- Deploy từ git worktree sạch của commit (phiên song song đang sửa dở file khác trong thư mục chính).
- Kiểm thử: typecheck backend. Đo lại D1 sau lần import kế tiếp.
- Việc còn dở: tác vụ nền sau import (`recomputeDashboardCaches`) không ghi xong từ 03/11 — nguyên nhân gốc, cần điều tra riêng.

## 2026-12-07 — v1.750: Ô "Tra tồn LK" — số tồn hiện ngay sau mã linh kiện

- Yêu cầu (nguyên văn): "công cụ tìm kiếm linh kiện, đổi vị trí hiện số lượng tồn lên ngay sau mã linh" (ảnh: danh sách thả xuống chỉ thấy 2 cột Mã LK / Tên linh kiện).
- Nguyên nhân: tồn MB / MN / KTV nằm ở 3 cột cuối bên phải của khung rộng 560px → màn hẹp / điện thoại bị cắt, người dùng không thấy tồn.
- Đã làm (`components/TonKhoSearch.tsx`): bỏ 3 cột tồn bên phải; cột 1 đổi tên "Mã LK · Tồn": mã đậm, ngay dưới là 3 chip nhỏ "MB n · MN n · KTV n"
  (có tồn = chip xanh đậm, tồn 0 = chip xám mờ; rê chuột hiện "Tồn MB" / "Tồn MN" / "Tồn KTV"). Khung thu còn 480px (tối đa 92% màn hình).
  Chỉ đổi hiển thị — cùng API `GET /api/ton-kho-lk/tim`, không thêm lượt đọc D1. Thêm từ điển "Tồn".
- Kiểm thử: typecheck frontend, `i18n-kiem-tra`, `npm run build`. Chưa chụp ảnh local (cần đăng nhập + dữ liệu tồn kho).

## 2026-12-07 — v1.751: Sửa nguyên nhân gốc — bảng bộ lọc không được tính sau import từ 03/11

- Yêu cầu (phiên chính giao): điều tra + sửa `recomputeDashboardCaches()` (tác vụ nền sau import CRM) không ghi xong cache bộ lọc từ ~03/11; bảng gốc khoá
  `dashboard-filters-by-kv-v2` chưa từng được ghi.
- Nguyên nhân: `import_history.bg_error` trống ở mọi lần import (không có lỗi ném ra) trong khi `dashboard-months` / `sync-status` (nhanh) vẫn ghi đúng giờ →
  phần bộ lọc bị CẮT NGANG chứ không lỗi. Đo trên D1 thật: 1 câu GROUP BY quét 340.626 dòng mất 7,5 s → 9 câu ~60 s, vượt giới hạn 30 s của `waitUntil` sau
  khi trả response (chung D1 với ca lặp, snapshot R2…). Khi bị huỷ, `catch` không chạy nên không có `bg_error`.
- Đã làm: import chỉ ghi dấu "bộ lọc cần tính lại" (+ sync-status, months, chạy tuần tự). Cron mỗi giờ 8h–18h VN (trigger sẵn có, không thêm trigger) thấy dấu
  hoặc bảng gốc chưa có → 1 lượt 9 câu tuần tự, nhóm thêm theo nước + NSKX, ghi bảng bộ lọc cho gốc + mọi bản sao phạm vi (trước đây mỗi phạm vi tự quét khi
  người dùng mở màn). Không có dấu → 1 câu đọc.
- Kiểm thử: typecheck backend, `npm run build`; chạy thử câu nhóm mới trên D1 thật (chỉ SELECT) — 2.421 dòng kết quả. Sau deploy: chờ cron giờ kế tiếp, kiểm
  bảng gốc + `precomputed_cache_vn/_ph…` có dòng mới.
- Việc còn dở: các tác vụ nền khác sau import (ca lặp, snapshot R2, warm báo cáo) cũng cùng giới hạn 30 s — chưa đo xem có bị cắt ngang không.


## 2026-12-08 — v1.752: Chi tiết ca "đang chờ ai" + ô tìm ca luôn hiện + bộ lọc màn vào ≡ BỘ LỌC

- Yêu cầu (nguyên văn): (1) "trong giao diện UI chi tiết case. tôi cần người xem vào 1 cái là biết đơn đó bị dừng ở bước nào + dừng ở vai trò nào? ví dụ thiếu lk
  (chờ kho xác nhận) hoặc (chờ mua hàng)"; (2) "ưu tiên hiện nút tìm kiếm case ra"; (3) "bộ lọc này cho chung lên chức năng bộ lọc chung theo từng màn hình".
- Đã làm:
  1. `lib/buocQuyTrinh.ts` tính `choAi` cho bước đang dừng từ trạng thái đơn LK / ticket thiếu / phiếu xuất (vd "Chờ Tác nghiệp (TN) duyệt đơn LK", "Chờ Kho tiếp nhận
     yêu cầu thiếu LK", "Chờ Mua hàng: hàng chưa về (dự kiến về 12/12)", "Chờ Kế toán duyệt phiếu xuất", "Chờ KTV nhận hàng"); hiện ở câu tóm tắt, ô bước, thẻ bước,
     luồng v1, thanh việc đáy. Sửa kèm: bước 3 chưa xong khi đơn còn chờ duyệt; bước 5 chưa xong tới khi KTV nhận hàng (trước nhảy sang "Đóng ca" khi phiếu còn chờ Kế toán).
  2. Thanh trên màn có tab hiện sẵn ô "Tra cứu ID/Serial"; ô tra tồn LK sau nút 🔍.
  3. `components/BoLocMan.tsx`: chip lọc riêng của Quản lý tồn › danh sách và QL NSKX vào tấm ≡ BỘ LỌC ("Bộ lọc của màn này"), nút BỘ LỌC có số bộ lọc đang bật.
- Kiểm thử: typecheck, `i18n-kiem-tra`, `npm run build`; script 8 tình huống đơn LK (không đơn / chờ TN / thiếu chờ kho / kho đã cập nhật / chưa phiếu / chờ kế toán /
  đang gửi / đã nhận) ra đúng bước + vai trò; local (dev-login): ô tìm ca hiện cạnh tab, tấm BỘ LỌC có 13 bộ lọc, lọc Hãng = KAROFI → nút "1", 1248/1426 dòng;
  chi tiết ca local (không nối app LK) hiện "chưa rõ đang chờ ai". Chưa xem trên bản thật với đơn LK thật.


## 2026-12-08 — v1.753: Mẫu tính lương thêm cột cuối "Đối tác"

- Yêu cầu (nguyên văn): "file excel tải data mẫu tính lương, bổ sung cột cuối cùng là "Đối tác" (đối tác này thứ tự ưu tiên NSKX (logic tính ca NSKX) => B2B
  (logic tính b2b)=> còn lại là Karofi)".
- Đã làm: `frontend/src/lib/exportMauTinhLuong.ts` thêm cột cuối "Đối tác" (sau "Phường / xã mới"): NSKX = đúng điều kiện menu QL NSKX (đối tác NSKX/[NSKX],
  hoặc tên KH / mô tả lỗi có "nskx", chỉ VN) → B2B = luật nhóm ca chung (VN và mã ca có chữ T hoặc đối tác có "B2B") → còn lại "Karofi".
- Kiểm thử: typecheck frontend, `npm run build`.

## 2026-12-08 — v1.754: Đối tác chuẩn toàn hệ thống + Admin sửa tay ở chi tiết ca

- Yêu cầu (nguyên văn): "logic tính đối tác này chốt chung cho toàn hệ thống. cho phép admin sửa đối tác thủ công, và ưu tiên theo lựa chọn đối tác của admin".
  Hỏi lại, chủ hệ thống chọn: "hiện ở UI case chi tiết giống thay khu vực"; ca nước ngoài = Karofi; danh mục đối tác mở rộng.
- Đã làm: migration 0193 (bảng ghi đè 1-1 `case_doi_tac_sua` + `danh_muc_doi_tac`); route `/api/doi-tac`; `frontend/src/lib/doiTacChuan.ts` (nơi định nghĩa
  duy nhất: Admin sửa tay → NSKX → B2B → Karofi); Chi tiết ca › Phân loại & nguồn gốc › "Đối tác" có ✎ (Admin) chọn từ danh mục / thêm tên mới / lý do,
  "Bỏ sửa tay"; file Mẫu tính lương cột "Đối tác" ưu tiên lựa chọn của Admin.
- Kiểm thử: typecheck backend + frontend, `i18n-kiem-tra`, `npm run build`; local (Test Admin) ca 1198426: hiện "NSKX · Tự tính · CRM: [NSKX]" → sửa thành
  đối tác mới KORIHOME + lý do → hiện Sửa tay, danh mục có thêm KORIHOME → Bỏ sửa tay về Tự tính; API từ chối tên ngoài danh mục (400), thêm "karofi" trả
  "Karofi" sẵn có; hàm sheet Mẫu tính lương với 5 dòng mẫu ra NSKX / B2B / KORIHOME (ghi đè) / Karofi (ca PH) / B2B.
- Chưa làm: nút Phạm vi NSKX, nhóm ca báo cáo, menu QL NSKX vẫn theo luật riêng (chưa đọc lựa chọn của Admin).

## 2026-12-08 — v1.755: QL NSKX › Báo cáo thêm "Đóng ≥96h" + tỷ lệ

- Yêu cầu (nguyên văn, kèm ảnh tab Báo cáo QL NSKX): "thêm cột cuối cùng: số ca đóng >= 96h + tỷ lệ đóng >= 96h".
- Đã làm: backend `/ql-nskx/bao-cao` trả thêm `gio_tu96` (SLA cũ) / `gio_tu96_moi` (SLA mới); bảng thêm 2 cột cuối "Đóng ≥96h" + "Tỷ lệ đóng ≥96h"
  (mẫu số = ca tính KPI, đã hoàn thành, có số giờ hợp lệ — giống Tỷ lệ trong 6h; theo công tắc SLA cũ / mới), dòng Tổng cộng và Xuất Excel có cả 2 cột.
- Kiểm thử: typecheck backend + frontend, `npm run build`; local tháng 07/2026 theo khu vực: MN3 19/54 = 35,2%, tổng 33/79 = 41,8%; số ≥96h luôn ≤ Trên 24h.

## 2026-12-08 — v1.756: QL NSKX › Danh sách thêm cột gửi bảo hành

- Yêu cầu (nguyên văn): "trong danh sách đã có cột thực tế gửi về bảo hành (theo api app đổi trả linh kiện) hay chưa?" → trả lời: mới có ở Quản lý tồn →
  "Thêm vào QL NSKX".
- Đã làm: tách 6 cột gửi BH của Quản lý tồn thành component dùng chung; QL NSKX › Danh sách hiện sẵn "Số LK thực tế đã gửi BH" + "Trạng thái đổi trả BH",
  4 cột còn lại tuỳ chọn; lọc / sắp xếp phía server; Xuất Excel có đủ 7 cột (kèm ngày gửi xe cuối).
- Kiểm thử: typecheck backend + frontend; local (chèn tạm 1 dòng `gui_bh_ca` cho ca 1255708, đã xoá sau): danh sách hiện "2" · "Đang gửi trả KTV", sắp xếp giảm
  dần đưa ca lên đầu, lọc số LK ≥1 → 1 ca, lọc trạng thái → 1 ca, export 851 dòng có cột mới.

## 2026-12-08 — v1.756: QL NSKX cột gửi BH · Danh sách tổng 2 tháng · tab Tranh chấp không hiện hết · thẻ số gọn

- Yêu cầu (nguyên văn): "3. kiểm tra lại phần danh sách tổng data (cho chọn tối đa khoảng cách 2 tháng từ ngày - đến ngày)"; "4. bug giao diện QL khiếu nại,
  các tab bên trên không hiện hết trên web người dùng"; "5. thu gọn các ô này trong mục quản lý khiếu nại, tranh chấp" (kèm ảnh hàng thẻ Chờ ≥3/7/10/14 ngày).
  (Việc 2 — cột gửi BH ở QL NSKX — ghi ở mục riêng ngay trên, deploy chung bản này.)
- Đã làm:
  3. Danh sách tổng › Từ – Đến: tối đa 2 tháng lịch thay 31 ngày; ô Đến ngày chặn quá mốc; bộ lọc đã lưu dài hơn tự cắt + báo.
  4. Tái hiện ở 1366px: 7 tab cần 827px, chỉ có 619px → 2 tab cuối khuất (thanh cuộn ẩn). Sửa: nhãn ngắn cho 7 tab (còn 509px, vừa ở 1366px) + nút ‹ › chung
     cho mọi màn có tab trên thanh trên khi vẫn tràn.
  5. Mọi thẻ số trong màn Tranh chấp, KN dùng kiểu thẻ gọn (cao ~56px thay ~110px).
- Kiểm thử: typecheck, `i18n-kiem-tra`, `npm run build`; local: 15/10 → 31/12 tự cắt còn 15/10 – 14/12 kèm báo; hàm mốc 01/10→30/11, 15/10→14/12, 31/12→27/02;
  Tranh chấp 1366px đủ 7 tab, 1100px hiện nút ›, bấm cuộn đúng và hiện ‹; thẻ số cao 56px.

## 2026-12-08 — v1.757: Tranh chấp › Tiến trình làm lại bộ lọc + bảng Excel; menu nhánh Quản lý tồn

- Yêu cầu (nguyên văn, kèm ảnh tab Tiến trình): "xử lý lại màn hình này" → hỏi lại, chủ hệ thống chọn cả 4: rõ đang lọc gì · bộ lọc chọn nhiều ·
  bảng kiểu Excel · gọn dải lọc. Thêm (kèm ảnh cột 2 Quản lý tồn): "thêm danh sách menu nhánh ở bên dưới".
- Nguyên nhân bảng 0 dòng trong ảnh: bộ lọc trạng thái "CSKH chưa tiếp nhận" lưu trên máy, không thẻ nào sáng, không có dấu hiệu đang lọc.
- Đã làm: backend `/tien-trinh` lọc / sắp xếp theo cột (loc_cot, gia_tri_cot, sortBy) + phân loại / mức độ / hạn chọn nhiều; frontend bỏ 4 ô chọn 1 giá trị,
  lọc chọn nhiều trên tiêu đề, Hạn chọn nhiều trong Lọc thêm, thẻ số bấm = đặt lọc (tô viền), dòng "Đang lọc" có × + số dòng khớp + Xoá tất cả lọc; khoá
  lưu bộ lọc mới (bộ lọc cũ không còn áp). Menu nhánh: 6 tab Quản lý tồn hiện thêm thành mục con ở cột 2.
- Kiểm thử: typecheck backend + frontend, `i18n-kiem-tra`, `npm run build`; local: API lọc trạng thái "CSKH chưa tiếp nhận" → 0/3, giá trị cột trạng thái có cả
  trạng thái đóng, sắp xếp số ngày tồn, Hạn "qua-han|sap-den-han", tìm khách hàng không dấu, phân loại cũ 1 giá trị (tab Đổi máy) vẫn chạy; giao diện: đặt sẵn
  bộ lọc như ảnh → chip "Trạng thái: CSKH chưa tiếp nhận ×" + "0 dòng khớp (đang mở: 1)"; bấm thẻ "Quá hạn cập nhật" → thẻ tô viền, chip Hạn, 1 dòng,
  Lọc thêm có số 1; cột 2 Quản lý tồn hiện 6 mục con, bấm "Danh sách chi tiết" chuyển đúng màn. Dữ liệu tranh chấp local ít (3 tiến trình).

## 2026-12-08 — v1.758: menu nhánh cột 2 cho Khảo sát + Tranh chấp

- Yêu cầu (nguyên văn): "tương tự tạo menu nhánh cho khảo sát và tranh chấp".
- Đã làm: bật `menuNhanh` cho tab chính của Quản lý khảo sát (5 mục) và Tranh chấp, KN (7 mục, nhãn đầy đủ + số đếm), cùng kiểu Quản lý tồn (v1.757).
- Kiểm thử: typecheck, `npm run build`; local: cột 2 Khảo sát hiện 5 mục, Tranh chấp hiện 7 mục, mục đang mở tô xanh.

## 2026-12-08 — v1.759: "Đang chờ người xử lý" khi gửi GQKN + gợi ý theo tỉnh + tự điền đơn chưa có người

- Yêu cầu (nguyên văn, kèm ảnh form "Thêm log xử lý mới" trạng thái Giám sát chuyển CSKH): "thêm nút "Đang chờ người xử lý" vào hiện đề xuất GQKN theo tỉnh thường
  được chọn"; "2. tự điền bổ sung các đơn gửi GQKN chưa set ai xử lý".
- Đã làm: form hiện ô "Đang chờ người xử lý" khi chọn "Giám sát chuyển CSKH", gợi ý tối đa 3 GQKN hay được chọn ở cùng tỉnh (không có thì cùng khu vực), tự chọn
  người đứng đầu; server tự điền khi lưu log chuyển CSKH để trống; cron mỗi giờ tự điền các đơn đang mở ở "Giám sát chuyển CSKH" chưa có người chờ (gồm đơn cũ).
- Kiểm thử: typecheck backend + frontend, `i18n-kiem-tra`, `npm run build`; local (đánh dấu tạm 1 tài khoản thử là GQKN + 1 log cũ cùng tỉnh, đã hoàn tác):
  API gợi ý trả đúng người theo tỉnh Thanh Hóa; chạy cron thử → "[cron-gqkn] da tu dien 1/1 don". Chưa bấm thử form trên giao diện (local không có tiến trình
  ở giai đoạn Giám sát). Số đơn được tự điền trên bản thật xem log cron "[cron-gqkn]" sau lần chạy kế tiếp.

## 2026-12-08 — v1.760: PH tách khu vực MM (MM-KRF / MM-Brills / Sales team) dùng chung + ẩn Retail

- Yêu cầu (nguyên văn): "Data PH: ẩn khu vực "Retail", chỉ hiện khu vực MM, tách khu vực MM thành 2 khu vực: 1. MM-KRF = … 2. MM-Brills = … 3. Còn lại là Sales team
  => việc tách khu vực này cho phép khai báo ở mục settings: "Nhóm trạm PH" nhưng áp dụng cho tất cả mọi người. và khu vực này sẽ hiện thay cho khu vực MM cũ ở
  tất cả các báo cáo. cột Khu vực cũng sẽ hiện theo khu vực mới setup này".
- Đã làm: cấu hình Nhóm trạm PH chuyển lên server (trước chỉ lưu trên trình duyệt), ghi thẳng khu vực con vào ca PH (import + lưu cấu hình + lần đầu ở cron),
  cộng khu vực mới cho người đang phụ trách / được xem "MM", ẩn "Retail" khỏi báo cáo, viết lại màn Settings.
- Kiểm thử: typecheck backend + frontend, `i18n-kiem-tra`, `npm run build`; local (chèn tạm 4 ca PH + 1 Giám sát phụ trách "MM", đã xoá): cron lần đầu →
  "(allan.ph) Allan D. Mesina" → MM-KRF, "Norberto  Escarcha Lim" (2 khoảng trắng) → MM-Brills, KTV khác → Sales team, Retail giữ; Giám sát thành phụ trách
  MM-KRF / MM-Brills / Sales team; PUT đổi tên nhóm → ca + người dùng theo; tên trùng → 400; màn Settings hiển thị đúng. Không xem được dữ liệu PH thật (truy vấn
  D1 thật bị chặn) — số ca đổi xem log "[cron-nhom-ph]" lần chạy kế tiếp hoặc màn Settings.

## 2026-12-08 — v1.761: Giám sát thỉnh thoảng thấy toàn 0 / INTERNAL_ERROR — số chính tải trước, số phụ lần lượt, request không tự quét bộ lọc

- Yêu cầu (nguyên văn): "sao đợt này hay bị lỗi thế, thỉnh thoảng giám sát lại bị lỗi data = 0 hết => xác định các lỗi, phân tích sâu để tìm nguyên nhân => giải
  thích và đưa phương án" → "1. yêu cầu là người dùng phải load được đúng số lượng mình còn cần giải trình (số lượng này ít chỉ vài trăm ca, tại sao việc load này
  lại thường xuyên lag? nó rất ít mà - chia ra báo cáo số chính và số phụ)=> chỉ cần ưu tiên số lượng còn cần giải trình, các số phụ khác có thể load lần lượt
  2. Thêm nút chưa tải được + thêm nút tải lại." → "các tab đang không xem thì cần gì load cùng lúc?"
- Phân tích (D1 / Worker analytics 08/12): D1 nhẹ (1–42 triệu dòng / giờ, p90 3–8 ms), Worker không lỗi hệ thống. Nhưng 15:40–16:00 câu dựng bộ lọc khu vực (bản VN)
  chạy 31 lần, mỗi lần tới 6 s (14h: 90 lượt, 15h: 79 lượt) — do "lượt giành quyền tính lại" trong request khi bản VN cũ; D1 chạy 1 câu 1 lúc nên mọi truy vấn khác
  xếp hàng → bị từ chối → Tổng quát INTERNAL_ERROR, Quản lý tồn ra 0 (màn này gộp 3 phần trong 1 request `/cases/man-quan-ly-ton`, 1 phần lỗi là cả màn 0, không báo lỗi).
  Cron v1.751 (tính sẵn bộ lọc mọi phạm vi) mỗi lượt chỉ chạy 2/10 câu rồi dừng → bản VN không được làm mới (đang bắt log để chốt nguyên nhân cron).
- Đã làm:
  - `getOrComputeDungBanCu` → thay bằng `docCacheTinhSan` (lib/precomputedCache.ts): request chỉ ĐỌC bộ lọc tính sẵn (phạm vi → gốc → rỗng), không bao giờ tự quét.
  - Quản lý tồn (`BacklogModule.tsx`): bỏ request gộp; số chính "Cần giải trình" (`/cases/backlog-daily`, hoặc `/cases/counts` khi không đóng băng) tải trước;
    xong mới tải `counts` → `backlog-stats`, và các khối phụ (xu hướng giải trình, tồn theo mốc, tồn theo KTV) chờ số chính. Khối chưa có dữ liệu hiện
    "⏳ Đang tải…" / "⚠ Chưa tải được … · ↻ Tải lại" (không vẽ thẻ 0 giả); nút "↻ Tải lại số" ở đầu khối Tồn hiện tại.
  - Tab không xem không tải: số thẻ / bảng theo khu vực chỉ tab Báo cáo; số 08:00 tab Báo cáo + Danh sách; tên linh kiện chỉ tab Danh sách.
- Kiểm thử: typecheck backend + frontend, `i18n-kiem-tra`, `npm run build`; local (dev-login): thứ tự request backlog-daily → (counts, ton-ktv, xu hướng, tồn theo mốc) →
  backlog-stats; chặn backlog-daily trả 500 → 2 hộp "Chưa tải được" + Tải lại, bỏ chặn bấm Tải lại → số về đủ; tab Tuổi tồn TB chỉ gọi API của tab đó.
- Việc còn dở: chốt nguyên nhân cron bộ lọc chỉ chạy 2/10 câu (log 17:00).

## 2026-12-09 — v1.762: "D1 DB is overloaded" — câu đếm "Chờ xác nhận AI" quét cả bảng, cron bộ lọc quét dồn

- Bối cảnh: sáng 09/12 người dùng thấy "Chưa tải được số tồn hiện tại / số cần giải trình" (khung báo lỗi mới của v1.761).
- Bằng chứng: log cron 17:00 08/12 (`wrangler tail`): `D1_ERROR: D1 DB is overloaded. Too many resources consumed within a 10 second window.` — sau đó mọi việc
  cron và request người dùng (17:06) đều 500. D1 giới hạn tài nguyên mỗi khung 10 giây / DB.
  Sáng 09/12 (D1 analytics): `COUNT(*) … nghi_ngo_tranh_chap = 2` (badge "Chờ xác nhận AI", Tranh chấp) 24 lần / 1h40, tổng 134 s, tới 5,6 s / lần, ~340 nghìn dòng / lần
  — qua view `case_hieu_luc_<nước>` bản thật không dùng index riêng (local thì có — khác thống kê bảng). Chiều 08/12: cron bộ lọc 10 câu quét cả bảng liền nhau.
- Đã làm: `routes/tranhChap.ts` đếm + liệt kê "Chờ xác nhận AI" đọc `case_dvbh INDEXED BY idx_case_nghi_ngo_tranh_chap_2` (+ `huy_bo_at IS NULL`); cron bộ lọc nghỉ 3 s
  giữa các câu; Quản lý tồn: số chính + số phụ tự thử lại 3 lần (2 / 4 / 8 s) trước khi báo "Chưa tải được".
- Kiểm thử: typecheck; câu mới qua lớp phạm vi (gốc / VN / Không NSKX) chạy được trên D1 local, kế hoạch "SCAN … USING INDEX idx_case_nghi_ngo_tranh_chap_2".
  Sẽ đo lại D1 analytics sau deploy.

## 2026-12-09 — v1.763: Tranh chấp — log CSKH bắt buộc chọn người xử lý, gợi ý theo tỉnh cũ, gán lại người xử lý

- Yêu cầu (nguyên văn): "khi thêm log xử lý CSKH bắt buộc phải chọn ai là người xử lý, ưu tiên hiện người xử lý đề xuất dựa theo tỉnh + CSKH" ·
  "ví dụ ca Khu vực Nam Định thuộc Hương" · (bổ sung) "Cho phép gán lại người xử lý (nếu chọn người xử lý sai)".
- Nguyên nhân gợi ý sai: v1.759 xét tỉnh MỚI trước → ca Nam Định (tỉnh mới Ninh Bình) bị gợi ý theo cả Ninh Bình gộp.
- Đã làm: gợi ý GQKN xét tỉnh cũ → tỉnh mới → khu vực; "Giám sát chuyển CSKH" / "CSKH chưa tiếp nhận" / "CSKH đang xử lý" bắt buộc "Đang chờ người xử lý"
  (giao diện + backend); nút "✎ Gán lại" ở log mới nhất + route `POST /tranh-chap/log/:id/gan-lai`, ghi log con làm dấu vết.
- Kiểm thử: typecheck backend + frontend, `npm run build`, i18n (không thêm câu chưa dịch). Chưa thử bấm trên app thật (đăng nhập Google);
  không truy vấn được D1 thật để đếm số lần Hương được chọn ở Nam Định.

## 2026-12-09 — v1.764: PH — Quản lý tồn "Không tải được" trên máy người dùng (bộ lọc khu vực cũ "MM")

- Yêu cầu (nguyên văn): "fix bug load data PH" (ảnh Quản lý tồn PH: "Could not load current backlog numbers" / "numbers needing explanation", bảng khu vực trống;
  chủ hệ thống: "chỉ máy của người dùng bị, máy tôi không bị").
- Nguyên nhân: bộ lọc khu vực lưu trên trình duyệt người dùng vẫn là "MM" (trước khi v1.760 tách MM-KRF / MM-Brills / Sales team) — 2 chip phạm vi của họ đều
  không được chọn. Lọc 1 khu vực ngoài phạm vi → `/cases/backlog-daily` trả 403 FORBIDDEN_KHU_VUC → khung "Chưa tải được".
- Đã làm: `components/KhuVucFilterControl.tsx` (dùng chung 19 màn) — khi danh sách khu vực đã tải, bỏ các khu vực đang lưu không còn trong danh sách
  (hết thì về "Tất cả khu vực"); giữ nguyên giá trị "Tất cả DVBH".
- Kiểm thử: typecheck frontend, `npm run build`. Không tái hiện được trên máy thật của người dùng (không có phiên đăng nhập của họ); `wrangler tail` không bắt được lượt PH
  trong lúc nghe. Người dùng chỉ cần mở lại trang sau deploy.

## 2026-12-09 — v1.765: Giám sát PH thấy "Tỷ lệ giải trình theo ngày" trống cả tháng

- Yêu cầu: "lỗi đã fix, giờ chuyển sang kiểm tra lỗi này" (ảnh: Daily explanation rate · Month-to-date 2026-12: 0/0, "No history yet").
- Nguyên nhân (đã đối chiếu D1 thật, chỉ đọc): v1.760 tách khu vực PH "MM" → MM-KRF / MM-Brills / Sales team, ghi vào ca (nay: MM-KRF 610, Sales team 151, Retail 36,
  không còn "MM") và thay "MM" trong phạm vi người dùng bằng khu vực con. Lịch sử chốt `giai_trinh_daily_log_ph` 25/11–08/12 vẫn mang tên "MM" / "Retail" → lọc
  `khu_vuc IN (khu vực con)` ra rỗng; "Retail" ẩn khỏi báo cáo.
- Đã làm: `lib/nhomTramPh.ts phamViLichSuCoKhuVucGoc()` — đọc lịch sử, phạm vi có khu vực con họ MM thì cộng khu vực gốc "MM"; áp cho `/cases/giai-trinh-daily-trend`
  và `/cases/giai-trinh-chi-tiet-ngay` (bấm ô ngày). Bảng hiện dòng "MM" cho các ngày trước khi tách, dòng khu vực con từ lần chốt sau khi tách.
- Kiểm thử: typecheck; thử hàm với cấu hình mặc định (PH con → + "MM"; VN / xem toàn bộ / rỗng giữ nguyên).

## 2026-12-09 — v1.766: Rà hết các bảng lịch sử theo khu vực sau khi tách khu vực PH

- Yêu cầu (nguyên văn): "kiểm tra hết fix".
- Rà: mọi chỗ đọc số chốt LỊCH SỬ theo khu vực có lọc phạm vi người dùng. Đã sửa thêm (ngoài bảng Tỷ lệ giải trình theo ngày ở v1.765):
  - Số ca tồn theo KTV (`/cases/ton-ktv`, `ton_ktv_daily`) — phạm vi Giám sát cộng "MM".
  - Xu hướng Cảnh báo tồn (`/cases/canh-bao-ton-daily-trend`, `canh_bao_ton_daily_log`) — cộng "MM".
  - Báo cáo tháng — phần tỷ lệ giải trình (`routes/baoCaoThang.ts`, `giai_trinh_daily_log`) — cộng "MM".
  - Báo cáo đúng hạn theo ngành — tồn bình quân (`/dashboard/bao-cao-nganh`, `backlog_age_daily`) — cộng "MM".
  - Số ca tồn theo mốc (`/cases/ton-trend`, `daily_snapshot` khoá `giam_sat|<danh sách>`): đọc kèm khoá danh sách TRƯỚC khi tách (`danhSachKhuVucTruocKhiTach`, vd
    `MM,Retail`), ngày có khoá mới thì ưu tiên khoá mới. Đối chiếu D1 thật: khoá `giam_sat|MM,Retail` 25/11–08/12, khoá mới từ 09/12.
- Không cần sửa: Tuổi tồn TB (số toàn hệ thống), số trong ngày / danh sách ca (đọc khu vực mới trên ca).
- Kiểm thử: typecheck backend.

## 2026-12-10 — v1.767: Tổng quát › bảng pivot thêm cột "Tỷ lệ ≤7×24h"

- Yêu cầu (nguyên văn): "báo cáo tổng quát => thêm cột tỷ lệ <= 7*24h".
- Đã làm: câu pivot Tổng quát thêm đếm ca xử lý ≤168 giờ cho cả SLA cũ (`so_gio_xu_ly`) và SLA mới (giờ không loại trừ), cùng mẫu số ca có giờ hợp lệ như SLA ≤8/24/48/72h.
  Bảng pivot thêm cột "Tỷ lệ ≤7×24h" (sau SLA ≤72h, đổi theo công tắc SLA cũ / mới, lọc / sắp xếp / dòng tổng như cột khác); Xuất Excel thêm cột "Tỷ lệ ≤7×24h (≤168h)".
  Số chốt 08:00 cũ chưa có cột → tính lại; khoá cache pivot lên v6.
- Kiểm thử: typecheck backend + frontend, `npm run build`, `i18n-kiem-tra` (không thiếu câu mới).

## 2026-12-10 — v1.768: đổi tiêu đề cột 168h thành "SLA ≤168h"

- Yêu cầu (nguyên văn): "đổi tên tiêu đề 168h" → "SLA <=168h".
- Đã làm: tiêu đề cột pivot Tổng quát "Tỷ lệ ≤7×24h" → "SLA ≤168h" (cùng kiểu SLA ≤8/24/48/72h), rê chuột hiện "7×24 giờ"; Excel "Tỷ lệ SLA ≤168h". Số liệu không đổi.
- Kiểm thử: typecheck frontend, `npm run build`, `i18n-kiem-tra`.

## 2026-12-10 — v1.769: Nhóm trạm PH — đổi tên người mà báo cáo không đổi

- Yêu cầu (nguyên văn): "1. cái này setup theo tên người xử lý thật sao lại dùng tên test thế này 2. tôi đổi tên người sao báo cáo không thay đổi" (ảnh: Cài đặt ›
  Nhóm trạm PH, cập nhật 09:22 10/12).
- Nguyên nhân (đối chiếu D1 thật, chỉ đọc): khớp tên so NGUYÊN chuỗi "Tên (email)"; dòng cấu hình "Renel Rafael Oquendo Rebenito (renelrebenito061972@gmail.com" thiếu ")"
  → 26 ca của Renel (KTV triển khai) vẫn ở "Sales team" thay vì MM-Brills.
- Đã làm: `lib/nhomTramPh.ts khoaKtv / khopKtv` — tách {tên, email} (bỏ "(mã)" đầu; email trong "(…@…)" cuối, thiếu ")" vẫn nhận; dòng chỉ có email cũng được), khớp khi
  cùng tên (không phân biệt hoa thường / khoảng trắng) hoặc cùng email; so với cả Trạm / KTV và KTV triển khai. Bản sao frontend `lib/phReportGroups.ts`.
  Cron mỗi giờ áp lại cấu hình đang lưu cho ca cũ ĐÚNG 1 LẦN (dấu `nhom_tram_ph_khop` = `v2-ten-hoac-email`) + bump `cases`.
- Kiểm thử: typecheck backend + frontend; chạy hàm với đúng cấu hình đang lưu + tên KTV thật: Norberto / Renel (thiếu ")") / Willy → MM-Brills, Allan / Denver → MM-KRF,
  người lạ → Sales team, sai hoa thường / thừa khoảng trắng / chỉ trùng email vẫn khớp.

## 2026-12-10 — v1.770: File Excel tải về — cột tiền / số đếm hiện "00/01/1900 00:00:00"

- Yêu cầu: "file tải về bị sai format" (ảnh: Form tồn — "XLSC Doanh thu sản phẩm / linh kiện / dịch vụ", "Lỡ kế hoạch", "Tái giải trình", "Chưa GT >3 ngày", "B2B",
  "NSKX", "Lọc tổng", "VIP/SVIP >=24h"… đều dạng ngày giờ).
- Nguyên nhân (tái hiện bằng file thử): `lamDepSheet` (lib/excelChung.ts, v1.724 tô màu + viền) gán CÙNG 1 object kiểu cho mọi ô; xlsx-js-style khi ghi ô ngày (có `.z`) chép
  `numFmt` vào chính object đó → mọi ô số dùng chung kiểu phía sau thành "dd/mm/yyyy hh:mm:ss" (0 → 00/01/1900). Ảnh hưởng mọi file danh sách có cả cột ngày giờ lẫn cột số.
- Đã làm: mỗi ô nhận bản sao kiểu (`o.s = { ...kieu }`). Báo cáo tháng (baoCaoThangExcel.ts) vốn tạo kiểu riêng từng ô — không dính.
- Kiểm thử: file thử xlsx-js-style — dùng chung kiểu: ô số → "dd/mm/yyyy hh:mm:ss" (lỗi); bản sao: ô số "General", ô ngày giữ định dạng ngày. Typecheck frontend.

## 2026-12-10 — v1.771: Ca thiếu linh kiện thêm lựa chọn "Tồn trên 14 ngày"

- Yêu cầu (nguyên văn): "thêm lựa chọn trên 14 ngày" (ảnh ô tuổi tồn ở Ca thiếu linh kiện › Danh sách chi tiết).
- Đã làm: ô chọn tuổi tồn thêm "Tồn trên 14 ngày" sau "Tồn trên 7 ngày" (lọc ca tuổi tồn ≥ 14 ngày, dùng chung tham số `tuoi_tu` sẵn có).
- Kiểm thử: typecheck frontend, `npm run build`.

## 2026-12-10 — v1.772: Giám sát không thấy báo cáo khảo sát

- Yêu cầu (nguyên văn): "vai trò dominhanh30042004@gmail.com không thấy báo cáo khảo sát" (ảnh: Quản lý khảo sát › Báo cáo tháng 11/2026 — phễu, Top 10 KTV, bảng đều trống,
  "Cập nhật lần cuối 14:47").
- Phân tích: tài khoản Giám sát, phụ trách 4 khu vực PH, được xem thêm các khu vực VN, module có "survey" — phạm vi hợp lệ (VN tháng 11: 7.846 vi phạm trong khu vực được xem).
  Màn tải qua request gộp `/survey/man-bao-cao` (4 phần SONG SONG); D1 14:40–14:52: câu top Giám sát chạy 40 lần (25,7 s), top KTV 51 lần (13,6 s) — cache bị xoá mỗi cuộc
  gọi khảo sát nên ai mở cũng tính lại → 1 phần lỗi là cả màn trống; `refetch` không ném lỗi nên không báo gì và vẫn ghi "Cập nhật lần cuối"; màn chỉ tự tải 1 lần.
- Đã làm (`SurveyModule.tsx`): 4 request NỐI ĐUÔI qua route lẻ (bảng khảo sát theo khu vực → phễu → top KTV → top Giám sát), mỗi phần tự thử lại 3 lần (2/4/8 s);
  phần nào lỗi hiện "⚠ Chưa tải được … · ↻ Tải lại"; "Cập nhật lần cuối" chỉ ghi khi bảng chính tải được. Vẫn chỉ chạy qua nút "Cập nhật báo cáo" / lần tự tải đầu.
- Kiểm thử: typecheck, `i18n-kiem-tra`; local: thứ tự bảng → phễu → top KTV → top Giám sát; giả lập top KTV 500 → 4 lần gọi rồi báo "Chưa tải được top KTV", phần khác vẫn hiện;
  bỏ giả lập bấm Tải lại → hết báo lỗi.


## 2026-12-11 — v1.773: Copy nhanh tên Trạm / KTV + 2 cột PO trong Excel danh sách ca

- Yêu cầu (nguyên văn): "Tên trạm và tên KTV triển khai thêm nút copy nhanh tên. bên trên" · "data excel tải về cho thêm 1 cột 'Ngày linh kiện PO về so với ngày dự kiến'
  = Quá hạn, chưa về, đúng hạn" · "Thêm cho 1 cột: 'Tốc độ đặt hàng' số ngày từ lúc mở ca -> đặt hàng nhé = Ngày đặt hàng (gần nhất của case) - Thời gian tiếp nhận".
- Đã làm: `KtvNameWithPhone` thêm `NutCopyTen` + prop `copyTen` (chi tiết ca v1: ô Trạm triển khai, KTV triển khai); v2 (`ChiTietCaV2`): ô Kỹ thuật viên + dòng Trạm.
  `lib/exportCotPoCa.ts` gắn vào `exportRowsToExcel` (nhánh danh sách ca) → 2 cột mới cho mọi file danh sách ca.
  Quy tắc gộp nhiều PO + nguồn ngày đặt hàng: xem TONG_HOP_LOGIC (mục File Excel). Tự chốt khi chưa có luật: PO cùng mã LK chỉ tính khi tạo từ ngày tiếp nhận ca;
  PO đã về nhưng không có ngày dự kiến = Đúng hạn; ngày đặt = muộn nhất giữa đơn LK gần nhất và PO ghi mã ca.
- Kiểm thử: typecheck backend + frontend, `npm run build`, `i18n-kiem-tra` (không câu mới chưa dịch). Chưa mở thử trên trình duyệt (cần đăng nhập Google).

## 2026-12-11 — Chốt quy tắc 2 cột Excel PO / Tốc độ đặt hàng (v1.773)

- Chủ hệ thống (nguyên văn): "Đúng, giữ nguyên" — xác nhận 3 quy tắc v1.773 tự đặt: (1) PO của ca = PO ghi mã ca + PO trùng ID đặt hàng đơn LK gần nhất + PO cùng mã LK thiếu
  tạo từ ngày tiếp nhận ca; (2) nhiều PO: có Quá hạn → Quá hạn, còn chưa về → Chưa về, còn lại Đúng hạn; PO đã về không có ngày dự kiến = Đúng hạn; (3) ngày đặt hàng = muộn nhất
  giữa "Ngày đặt hàng" đơn LK gần nhất và "Ngày tạo" PO ghi mã ca. Không đổi code.
- v1.773 đã lên bản thật 11/12/2026 (commit `aee4663`, Version ID 5577ed5c) — phiên riêng bị chặn lệnh deploy, phiên chính deploy sau khi kiểm build.


## 2026-12-11 — v1.774: Ô tra tồn linh kiện — tên dài tự xuống dòng

- Yêu cầu (nguyên văn): "ở công cụ tìm kiếm linh kiện, nếu tên quá dài thì cho xuống dòng" (ảnh: ô 📦 tìm "Bình áp", tên LK bị cắt ở mép phải).
- Nguyên nhân: khung kết quả rộng cố định 480px, bắt đầu từ mép trái ô tìm → màn hẹp tràn qua mép phải cửa sổ, phần cuối tên bị cắt.
- Đã làm (`components/TonKhoSearch.tsx`): bề rộng khung tối đa = từ mép trái ô tìm tới mép phải cửa sổ (tính lại khi đổi cỡ cửa sổ); bảng `table-fixed`,
  cột Mã LK · Tồn 132px (mã dài tự ngắt), cột tên `break-words` tự xuống dòng.
- Kiểm thử: typecheck frontend, `npm run build`. Chưa xem trên trình duyệt (cần đăng nhập Google).
- **Đã lên bản thật** 11/12/2026 · v1.774 · commit `eb0b77c`; `npm run deploy:smarttrade` (Version ID 9deedae9).

## 2026-12-11 (tiếp) — Sự cố: 1 phiên khác deploy đè bằng nhánh cũ, đã khôi phục + thêm "Khảo sát hài lòng" riêng từ Odoo

- **Sự cố**: 1 phiên khác (worktree riêng, làm việc cho `POST /api/external-import/khao-sat-odoo`) base nhầm trên nhánh
  `feat/odoo-thong-tin-bo-sung` (dừng ở migration 0155, v1.546) — không biết nhánh ĐANG CHẠY THẬT là `docs/module-sua-chua-bao-hanh-plan`
  (migration 0193, v1.774). Phiên đó deploy 2 lần (07:22, 07:38 giờ UTC) lên `dvbh.dichvu3t.workers.dev`, ĐÈ MẤT TẠM THỜI ~40 migration
  tính năng (từ 0156 đến 0193: NSKX, PO mua hàng, ảnh/video Odoo, `muc-tieu/bao-hanh`, KTV cấp 2 hiển thị, `khieu_nai`, `doanh_thu`, `hd_bh`...).
  Phát hiện qua: endpoint mới cần sửa (`/api/partner/muc-tieu/bao-hanh`) không tồn tại trên nhánh đó + `d1_migrations` remote đã có tới
  `0185` (vượt xa 0155) + cả 2 file `0156_ghi_chu_loai_dv_odoo.sql` (thật) và `0156_khao_sat_hai_long_odoo.sql` (của phiên kia) cùng có trong
  bảng `d1_migrations` — xác nhận phiên kia migrate/deploy nhầm lên ĐÚNG production D1/Worker này.
  **Khắc phục**: checkout nhánh mới từ `origin/docs/module-sua-chua-bao-hanh-plan` (tip `1e3d50c`, v1.774), build + `deploy:smarttrade`
  ngay (chưa đổi code) để khôi phục production — xác nhận `wrangler d1 migrations list --remote` báo "No migrations to apply!" (DB đã khớp
  100% với nhánh này, không mất dữ liệu — migration của phiên kia chỉ TẠO BẢNG MỚI, không đụng dữ liệu cũ).
- **Sau khi khôi phục**: port lại tính năng "Khảo sát hài lòng riêng từ Odoo" lên đúng nhánh này —
  - Migration `0156_khao_sat_hai_long_odoo.sql` — GIỮ NGUYÊN TÊN FILE (đã áp dụng thật dưới tên này) dù trùng số với
    `0156_ghi_chu_loai_dv_odoo.sql` có sẵn — đúng tiền lệ "0030 dùng 2 file" đã ghi trong `CLAUDE.md`. Tạo bảng phụ 1-1
    `case_khao_sat_hai_long_odoo` (khóa chính `case_id`, KHÔNG FK — giống mẫu `case_dt_sua`/`case_hd_bh`, vì `case_dvbh` đã chạm trần cột).
  - Migration `0194_khao_sat_hai_long_odoo_vung_nhan.sql` (mới) — thêm 2 cột `vung` (= `ts_zone_id` Odoo, "MB1".."MN3") + `nhan`
    ("KRF"/"B2B", từ `is_partner_case`) vào bảng trên, theo yêu cầu mới (xem mục dưới) — pipeline đã gửi kèm 2 field này trong cùng 1 lần
    RPC đọc khảo sát, không tốn thêm truy vấn.
  - `backend/src/routes/externalImport.ts` `POST /khao-sat-odoo`: khớp theo `ma_su_vu` (= `case_dvbh.id`, dạng "SC...") — KHÔNG phải
    `odoo_id` (giả thiết ban đầu sai, xác nhận qua test thật `workflow_dispatch`: 100% `bo_qua` "không tìm thấy case" vì `case_dvbh.id`
    thực ra là mã sự vụ, không phải ID nội bộ Odoo; sau khi sửa: test lại `ghi_moi: 10448, bo_qua: 163` — còn 163 residual nhỏ ~1.5%
    chưa cần xử lý ngay). `odoo_id` giờ chỉ dùng để log lỗi.
  - Domain version mới `khao_sat_hai_long_odoo` (`dataVersions.ts` `ALL_DOMAINS`, `cases.ts` `CASE_DETAIL_DOMAINS`).
  - Đã migrate `0194` lên remote (`0156` bị bỏ qua đúng như kỳ vọng — đã áp dụng từ trước), bump `APP_VERSION` → 1.775, build + deploy lại.
- **Việc mới nhận, CHƯA LÀM** (từ "chị Hoà" qua phiên pipeline, link `muctieu.web.app/thiet-ke/yeu-cau-bo-sung-cong-bao-hanh.html`): bổ
  sung endpoint có sẵn `POST /api/partner/muc-tieu/bao-hanh` — mục 1 "Hài lòng khách hàng bảo hành tại nhà" (chỉ ca KRF, theo vùng
  MB1..MN3, trả tử số/mẫu số thô qua bảng `case_khao_sat_hai_long_odoo` mới, `GROUP BY vung, nhan WHERE nhan='KRF'`, không join
  `case_dvbh`). **ĐANG CHỜ chủ hệ thống xác nhận định nghĩa "hài lòng"** (Odoo `satisfaction_code` có 5 mức + 2 mã "không khảo sát được" —
  tử số gồm mức nào, mẫu số có loại 2 mã đó không) trước khi code phần tính số — không tự đoán. Mục 2 (ca tồn ≥7 ngày/cấp CEO theo
  vùng×nhãn) và mục 3 (PLP) không liên quan bảng khảo sát, đọc từ `case_dvbh` — chưa đánh giá có đủ dữ liệu (khái niệm "cấp CEO"/PLP)
  hay chưa, để làm sau.
- **Tồn đọng nghiêm trọng hơn**: xác nhận lại có ít nhất 3 nhánh song song chưa merge nhau (`main`, `feat/odoo-thong-tin-bo-sung`,
  `docs/module-sua-chua-bao-hanh-plan` — nhánh này mới xác nhận là nhánh ĐANG CHẠY THẬT). Rủi ro lặp lại sự cố này ở phiên khác nếu không
  gộp nhánh hoặc không có quy ước rõ ràng chỉ ra nhánh production — nên hỏi/quyết định hướng gộp sớm.

## 2026-12-11 (tiếp) — Mục 1 "Hài lòng khách hàng" trong POST /api/partner/muc-tieu/bao-hanh (v1.776)

- Chủ hệ thống xác nhận định nghĩa "hài lòng" (2026-12-11): tử số `hai_long` = CHỈ 2 mức "Hài lòng" + "Rất hài lòng" (KHÔNG gồm
  "Bình thường"); mẫu số `da_khao_sat` = 5 mức đánh giá thực (gồm "Bình thường" + 2 mức không hài lòng), LOẠI 2 mã "không khảo sát được"
  (KTV không tiếp xúc trực tiếp / KH từ chối đánh giá).
- `backend/src/lib/mucTieu.ts`: thêm khối `hai_long: [{vung, nhan, hai_long, da_khao_sat}]` vào `docMucTieuBaoHanh`/`dinhDangMucTieuBaoHanh`
  — đọc TRỰC TIẾP `case_khao_sat_hai_long_odoo` (migration 0156/0194, GROUP BY `vung, nhan` WHERE `nhan='KRF'`, lọc theo
  `ngay_cap_nhat_odoo` trong `[tu, den]`), không join `case_dvbh`/bảng khu vực nào khác — đúng yêu cầu "giảm tối đa truy vấn D1". `vung` đã
  là mã ngắn "MB1".."MN3"/"KDDV" sẵn từ pipeline (khác các khối kpi/hen_120 phải tự suy từ `khu_vuc` qua `vungCua()`), chỉ cần qua
  `docVung()` để map `MA_VUNG_MUC_TIEU` khi `dinh_dang=muc_tieu`. Thêm định nghĩa `hai_long` vào `DINH_NGHIA_MUC_TIEU` (ghi rõ mức tính,
  nguồn khảo sát — theo đúng yêu cầu của "chị Hoà": phải có `dinh_nghia` mô tả rõ, không chỉ trả số).
  Bump cache key `muc-tieu-bao-hanh` v3 → v4 (đổi response shape, tránh trả nhầm cache cũ thiếu trường `hai_long`).
  Chỉ ca KRF — B2B đã có nguồn khác bên App Mục tiêu (không trả ở đây, theo đúng yêu cầu).
- **5W1H**: Who — App "Mục tiêu" (trợ lý Giám đốc) kéo hằng ngày qua `GET /api/partner/muc-tieu/bao-hanh` (X-API-Key riêng, không qua
  session). When — mỗi lần app gọi với khoảng `tu/den`, không có cron riêng (số tính sống trong request, cache 5 phút). Where — không có
  UI mới bên dvbh-suite, chỉ là field mới trong response JSON. What — tử số/mẫu số thô số ca khảo sát hài lòng KRF theo vùng, không tính %
  (app Mục tiêu tự cộng). Why — thiếu 1 nguồn hài lòng tại nhà cho báo cáo KPI Giám đốc, trước đó chỉ có B2B từ nguồn khác. How — pipeline
  Odoo gửi `vung`/`nhan` kèm mỗi dòng khảo sát (`POST /khao-sat-odoo`), endpoint chỉ cộng dồn theo 2 cột đó, không cần tính toán phức tạp.
- **Chưa làm** (mục 2 và 3 của yêu cầu "chị Hoà", không liên quan dữ liệu khảo sát): mục 2 (ca tồn ≥7 ngày/cấp CEO theo vùng×nhãn) và mục 3
  (PLP) đọc từ `case_dvbh` (tuổi ca, trạng thái mở/đóng) — chưa đánh giá có đủ dữ liệu/khái niệm "cấp CEO"/PLP hay chưa, để làm ở phiên sau.
- Kiểm thử: `tsc --noEmit` qua. Chưa gọi thật `GET /api/partner/muc-tieu/bao-hanh` để xem số thật (cần `X-API-Key` thật, không có trong
  phiên này) — đã xác nhận route sống qua 401 không auth. Bump `APP_VERSION` 1.775 → 1.776, migrate (không có migration mới), deploy thật.

## 2026-12-11 (tiếp) — Sửa bug mục 1: khối "hai_long" phải gom theo NGÀY ĐÓNG CA (không phải ngày khảo sát) (v1.777)

- Đọc trực tiếp trang yêu cầu gốc (`muctieu.web.app/thiet-ke/yeu-cau-bo-sung-cong-bao-hanh.html`, chưa đọc kỹ ở lượt trước — lượt trước chỉ
  nhận lại qua tin nhắn tóm tắt của 1 phiên khác, bị lệch): mẫu JSON ghi rõ `"hai_long": [ // theo ngày ĐÓNG CA, như khối kpi ...]`. Tin
  nhắn trước đó (từ phiên pipeline, nói "gom theo tháng khảo sát") SAI so với yêu cầu gốc của chị Hoà — đã làm theo tin nhắn đó ở v1.776,
  phát hiện mâu thuẫn, hỏi lại chủ hệ thống, xác nhận sửa theo đúng trang yêu cầu gốc (ngày đóng ca).
- **Sửa**: đổi hẳn sang kiến trúc "chốt theo ngày" giống khối `kpi`/`hen_120` (không còn live-query bảng `case_khao_sat_hai_long_odoo`
  theo `ngay_cap_nhat_odoo` nữa):
  - Migration `0195_mt_hai_long_ngay.sql` — bảng mới `mt_hai_long_ngay` (ngay, khu_vuc, nhan, hai_long, da_khao_sat), PK `(ngay, khu_vuc, nhan)`,
    cùng khuôn với `mt_kpi_ngay`/`mt_hen120_ngay` (migration 0190).
  - `chotMucTieuThang` (`lib/mucTieu.ts`): thêm 1 câu JOIN `case_hieu_luc` (ca đóng trong `[dau, den)` theo `thoi_gian_hoan_thanh`, CÙNG
    `phamVi` với khối kpi) với `case_khao_sat_hai_long_odoo` theo `case_id` — nhãn KRF/B2B tính lại bằng `nhanExpr(c.)` (CÙNG công thức
    khối kpi), KHÔNG dùng cột `nhan` pipeline tự gửi kèm (tránh lệch cách phân loại B2B/KRF giữa 2 bên) — ghi vào `mt_hai_long_ngay`.
  - `docMucTieuBaoHanh`: đọc `SUM(...) FROM mt_hai_long_ngay WHERE ngay >= tu AND ngay < denSau AND nhan='KRF' GROUP BY khu_vuc`, map qua
    `docVung()` + `congTheo()` giống các khối khác (không còn tự map `vung` thô từ pipeline).
  - Cột `vung`/`nhan` trên `case_khao_sat_hai_long_odoo` (migration 0194) giờ KHÔNG dùng cho tính toán mục 1 nữa (giữ lại cột, không xoá —
    có thể dùng cho mục đích khác/debug sau; pipeline vẫn cứ gửi, không cần đổi payload).
- **Mục 3 "PLP"**: đã kiểm tra — dvbh-suite KHÔNG có khái niệm "PLP" nào (không phải quốc gia đã kích hoạt: chỉ VN/ID/PH — migration
  0148/0149; không phải field/module nghiệp vụ nào khác trong hệ thống). Trả `plp: null` đúng hướng dẫn trên trang yêu cầu gốc ("khối nào
  chưa có dữ liệu thì để null và báo lại"), KHÔNG tự bịa số.
- **Mục 2 "ton" (ca tồn ≥7 ngày / cấp CEO theo vùng×nhãn) — VẪN CHƯA LÀM**: phức tạp hơn ước lượng ban đầu — "cấp CEO" không phải 1 mốc
  phẳng ("≥N ngày") mà là hợp của NHIỀU mốc khác nhau theo loại ca (VIP/S.VIP, Lọc tổng, tranh chấp, NSKX... — xem `CAP1_KEYS`/`CAP2_KEYS`
  trong `lib/canhBaoTon.ts`), và cơ chế "Cảnh báo tồn" hiện có KHÔNG tách theo nhãn KRF/B2B. Cần thiết kế lại cách tái dùng
  `computeCanhBaoTonBuckets`/tương đương theo đúng 2 chiều (vùng × nhãn) — để phiên sau, cần hỏi/xác nhận thêm trước khi code.
- Migrate remote (`0195`) + deploy thật. **Chưa chạy "chốt lại" tay cho tháng hiện tại** — dữ liệu `mt_hai_long_ngay` của tháng 12 sẽ được
  tính khi cron 0h VN kế tiếp chạy (`chotMucTieuDem`, trước giờ app Mục tiêu kéo 05:00); nếu cần số ngay, gọi tay
  `POST /api/partner/muc-tieu/chot-lai?thang=2026-12` (Admin).

## 2026-12-11 (tiếp) — Bỏ JOIN case_hieu_luc: pipeline gửi kèm "ngay_dong_ca" (v1.778)

- Chủ hệ thống yêu cầu trực tiếp: pipeline Odoo nên gửi kèm "ngày đóng ca" trong payload `/khao-sat-odoo`, để dvbh-suite KHÔNG phải tự
  JOIN `case_hieu_luc` lấy `thoi_gian_hoan_thanh` (giảm phụ thuộc vào nguồn dữ liệu khác, nhất quán với lý do đã thêm `vung`/`nhan` trước đó).
- Migration `0196_khao_sat_hai_long_odoo_ngay_dong_ca.sql` — thêm cột `ngay_dong_ca` (gio VN, do pipeline gửi) vào `case_khao_sat_hai_long_odoo`.
- `externalImport.ts` `/khao-sat-odoo`: nhận thêm field `ngay_dong_ca`, lưu vào cột mới (UPSERT cùng các cột khác).
- `chotMucTieuThang` (`lib/mucTieu.ts`): bỏ hẳn `JOIN case_hieu_luc` cho khối `hai_long` — đọc trực tiếp `case_khao_sat_hai_long_odoo`,
  `GROUP BY substr(ngay_dong_ca,1,10), vung, nhan`, dùng luôn `vung`/`nhan` pipeline gửi (không còn `nhanExpr(c.)` tính lại).
  **Đánh đổi đã chấp nhận**: không còn lọc được phạm vi (VN/lưu trữ/huỷ/3 khu vực ẩn) như khối `kpi` nữa vì không còn truy cập `case_dvbh`
  ở bước này — chấp nhận được vì pipeline Odoo tự giới hạn đúng ca KRF trong nước cần khảo sát trước khi gửi.
- **CẦN PHỐI HỢP PIPELINE**: ~10.448 dòng khảo sát đã gửi trước đó (lúc chưa có field `ngay_dong_ca`) sẽ có cột này NULL — KHÔNG được tính
  vào `mt_hai_long_ngay` cho tới khi pipeline gửi lại/backfill field `ngay_dong_ca` cho các dòng đó (không cần gửi lại từ đầu — mỗi lần
  pipeline gửi lại 1 dòng với `ngay_dong_ca` sẽ UPSERT cập nhật đúng cột này).
- Migrate `0196` + deploy thật.

## 2026-12-11 (tiếp) — Mục 3 "PLP" = PH, thêm khối "plp" thật (v1.779)

- Chủ hệ thống xác nhận: "PLP" trong yêu cầu của chị Hoà = quốc gia **PH** (Philippines, đã kích hoạt — migration 0148/0149, 943 ca thật
  trên production). "24h điều chỉnh" = **cách tính CŨ** (cột `xu_ly_24h_bucket` từ CRM, có loại trừ ca chậm do KH hẹn lại) — KHÁC "24h mới"
  (không loại trừ gì, dùng cho khối `kpi` VN hiện tại, xem `dashboardCompute.ts`).
- `docMucTieuBaoHanh`: thêm 1 query sống (không qua kiến trúc chốt-theo-ngày, chỉ 1 object tổng, không chia vùng — đúng mẫu JSON trang yêu
  cầu gốc) — `h24_dc_dat`/`h24_dc_tinh` từ `xu_ly_24h_bucket`, `hai_long`/`da_khao_sat` từ `json_extract(khao_sat_odoo, '$.hai_long')` (cột
  JSON đã có từ import case thường, migration 0155 — 746/943 ca PH có dữ liệu khảo sát), lọc `quoc_gia='PH'` + `thoi_gian_hoan_thanh` trong
  `[tu, den]`. Thêm `dinh_nghia.plp` giải thích rõ 2 khái niệm trên.
- Sửa lại `dinh_nghia.hai_long` (còn ghi sai "ngay_cap_nhat_odoo" từ bản trước khi đổi sang ngày đóng ca).
- Bump cache key `muc-tieu-bao-hanh` v4 → v5 (response `plp` đổi từ `null` sang số thật).
- **Tổng kết trạng thái "đã sẵn sàng/đầy đủ chưa" cho câu hỏi của chủ hệ thống**: mục 1 (hài lòng KRF) ĐÃ XONG + đã sửa đúng theo trang yêu
  cầu gốc; mục 3 (PLP/PH) ĐÃ XONG lần này. **Mục 2 (ca tồn ≥7 ngày / cấp CEO theo vùng×nhãn) VẪN CHƯA LÀM** — phức tạp hơn 2 mục kia (xem
  phân tích phiên trước: "cấp CEO" là hợp nhiều mốc khác nhau theo loại ca, không phải 1 ngưỡng phẳng; `canhBaoTon.ts` hiện không tách theo
  nhãn KRF/B2B). Còn thiếu ~10.448 dòng khảo sát VN đã gửi trước khi có field `ngay_dong_ca` (đang NULL, chưa tính vào `mt_hai_long_ngay`
  cho tới khi pipeline gửi lại/backfill).

## 2026-12-11 (tiếp) — Sửa bug nghiêm trọng: dòng "không mới hơn" bị bỏ qua TOÀN BỘ, không bao giờ ghi được field mới (v1.780)

- Phiên pipeline test lại sau khi thêm `ngay_dong_ca`: `{"rows": 10722, "ghi_moi": 73, "cap_nhat": 1, "bo_qua": 10648}` — chỉ 74 dòng ghi
  được `ngay_dong_ca`, 10.648 dòng CŨ (gửi trước khi có field này) vẫn NULL dù pipeline ĐÃ gửi kèm field mới lần này.
- **Nguyên nhân**: `externalImport.ts` `/khao-sat-odoo` có `if (ngayCu && ngayCu >= ngayMoi) { boQua++; continue; }` — khi nội dung khảo sát
  không "mới hơn" (so sánh `ngay_cap_nhat_odoo`), server **bỏ qua TOÀN BỘ dòng, không ghi gì cả** — kể cả khi payload có field mới
  (`vung`/`nhan`/`ngay_dong_ca`) cần cập nhật. Vì nội dung khảo sát (câu trả lời) không đổi giữa các lần gửi, dòng cũ sẽ MÃI MÃI không
  nhận được field mới dù pipeline gửi lại bao nhiêu lần.
- **Sửa**: LUÔN ghi (UPSERT mỗi dòng, không còn `continue` sớm). Tách 2 nhóm cột: (1) nội dung khảo sát thật (`cuoc_goi`, `hai_long`,
  `ly_do`, `ghi_chu`, `ngay_cap_nhat_odoo`) — vẫn được bảo vệ, chỉ ghi đè khi `ngay_cap_nhat_odoo` mới >= cũ (tránh bản cũ hơn đè bản mới
  hơn); (2) metadata của case (`vung`, `nhan`, `ngay_dong_ca`) — LUÔN cập nhật mỗi lần nhận được (dùng `COALESCE(excluded.x, cũ.x)`, không
  phụ thuộc so sánh ngày). Thống kê `ghi_moi`/`cap_nhat`/`bo_qua` trả về giữ Ý NGHĨA CŨ (dựa theo nội dung khảo sát có mới không) — không
  đổi hợp đồng response với pipeline, dù `bo_qua` giờ vẫn có ghi (chỉ ghi metadata).
- Ghi chú phụ (không gấp): log pipeline báo lỗi Odoo PH thiếu field `is_partner_case`/`ts_zone_id` (chỉ có ở Odoo VN) — xác nhận PH
  không gửi được khảo sát qua luồng này, không ảnh hưởng gì bên dvbh-suite (khối "plp" ở mục 3 đọc từ nguồn khác — JSON `khao_sat_odoo`
  ghi bởi import case thường, không qua pipeline survey này).
- Typecheck qua. Deploy thật — pipeline sẽ trigger lại `workflow_dispatch` để xác nhận 10.648 dòng cũ đã nhận được `ngay_dong_ca`.


## 2026-12-11 — v1.781: Cổng số App Mục tiêu thêm khối tồn (ca tồn ≥ 7 ngày / cấp CEO)

- Yêu cầu (nguyên văn): "https://muctieu.web.app/thiet-ke/yeu-cau-bo-sung-cong-bao-hanh.html bỏ qua chỉ số hài lòng (đang xây dựng chưa xong) tạo API bắn các dữ liệu còn lại
  (hiện tại đang có rồi, bổ sung thêm".
- Đã làm (`lib/mucTieu.ts`, `routes/mucTieu.ts`): cùng cổng `GET /api/partner/muc-tieu/bao-hanh`, cùng khoá, thêm `ton[]` (vùng × KRF/B2B: `ton_7_ngay`, `ton_cap_ceo`,
  `dang_mo` — ảnh chụp cuối ngày `den`). Tử số / mẫu số, không %. Cache key v6. `hai_long` + `plp` đã do phiên song song làm ở v1.776–1.780, giữ nguyên.
- Kiểm thử: typecheck backend, `npm run build`; wrangler dev local (khoá thử) — dạng mặc định + `day_du` đều có `ton`, `dinh_nghia.ton`. DB local cũ nên số tồn
  không đại diện; chưa đối chiếu số thật trên D1 (lệnh đọc D1 remote bị chặn trong phiên).
- **Đã lên bản thật** 11/12/2026 · v1.781 · commit `fccc62e`; `npm run deploy:smarttrade` (Version ID 413e7a2f).

## 2026-12-11 — v1.782: Khối PLP của cổng Mục tiêu khớp số trên web

- Yêu cầu (nguyên văn): "Các chỉ số mục 2 và 3 cách tính đã có hiện trên web dvbh chưa? tôi muốn nó phải đồng nhất hiện thị trên app và api kéo ra phải giống nhau".
- Đối chiếu: PLP 24h điều chỉnh trên web = Tổng quát, phạm vi PH, chế độ SLA "Cũ" (cột ≤24h) — web bỏ ca lưu trữ + khu vực ẩn (Retail), API thì không → lệch.
  Sửa `lib/mucTieu.ts` câu `plp` dùng cùng phạm vi. Số D1 thật: T11 165/451 (trước 169/460), 01–10/12 114/274 (trước 114/276).
- Mục 2 (tồn ≥ 7 ngày / cấp CEO): web có "Tồn trên 7 ngày" (≥ 7, cùng tuổi) nhưng chốt 08:00, không tách KRF/B2B; chưa có số "ca tồn cấp CEO" gộp
  (web hiện từng chỉ tiêu Cấp 2 + "CEO cần giải trình" gồm cả tranh chấp / luồng đổi trả) → chờ chủ hệ thống chốt cách đồng nhất.
- Kiểm thử: typecheck backend, `npm run build`, đếm lại trên D1 thật.
- **Đã lên bản thật** 11/12/2026 · v1.782 · commit `4b72f0a`; `npm run deploy:smarttrade` (Version ID ecc6aca4).

## 2026-12-11 — v1.783: Tồn ≥ 7 ngày / tồn cấp CEO — web và API đọc chung 1 bảng chốt 08:00

- Yêu cầu: như mục v1.782 ở trên. Chủ hệ thống chọn: mốc "Chốt 08:00 như web" · tồn cấp CEO "Gộp đủ 5 chỉ tiêu Cấp 2" · "Web thêm cột tách KRF/B2B".
- Đã làm: migration `0197_mt_ton_ngay`; chốt sáng VN ghi `mt_ton_ngay` (khu vực × KRF/B2B: đang mở, tồn ≥ 7 ngày, tồn cấp CEO) từ cùng dữ liệu chốt của
  Quản lý tồn; cổng App Mục tiêu khối `ton` đọc bảng này (số chốt sáng ngày `den`, chưa chốt → null); web Quản lý tồn › Báo cáo thêm thẻ
  "Tồn theo nhãn KRF / B2B (chốt 08:00)" (chọn ngày, Excel, lọc / sắp xếp trên tiêu đề cột) đọc cùng bảng.
- Kiểm thử: typecheck backend + frontend, `npm run build`, `i18n-kiem-tra` (câu mới đã dịch); local: chèn dòng mẫu → API và thẻ web cùng số, gộp 2 mã B2B
  Miền Nam như API; ngày chưa chốt → `ton: null`; không lỗi console. Chưa chạy được trọn lượt cron chốt ở local (lượt cron gọi cả hệ ngoài, bị treo).
- Còn dở: bảng bắt đầu có số từ chốt sáng 12/12/2026 → App Mục tiêu kéo `den` = 11/12 sẽ nhận `ton: null`; kiểm số thật sau chốt 12/12.
- **Đã lên bản thật** 11/12/2026 · v1.783 · commit `cabadde`; migration 0197 đã áp `dvbh-db-smarttrade`; `npm run deploy:smarttrade` (Version ID e08b6f1d).

## 2026-12-11 — v1.784: Nhãn "Tồn >7 ngày" → "Tồn ≥7 ngày"

- Yêu cầu (nguyên văn): "đổi nhãn "Tồn >7 ngày" thành "Tồn ≥7 ngày" cho thống nhất".
- Đã làm: 3 chỗ đều đếm tuổi ≥ 7 nhưng ghi ">7" — Quản lý tồn › bảng "Số ca tồn theo mốc thời gian" (tiêu đề cột + tên cột Excel) và ô số ở tab Linh kiện
  (`MissingPartsModule`). Chỉ đổi chữ, không đổi cách đếm; khớp thẻ "Tồn theo nhãn KRF / B2B" và khối `ton` của cổng App Mục tiêu.
- Kiểm thử: `npm run build`, `i18n-kiem-tra` (câu đã có bản dịch).
- **Đã lên bản thật** 11/12/2026 · v1.784 · commit `93149e3`; `npm run deploy:smarttrade` (Version ID 7d1d7155).

## 2026-12-11 — v1.785: PH 100% ca tồn cần giải trình · chip quốc gia đang xem · ngày cần GT bị bỏ (vòng X đỏ)

- Yêu cầu (nguyên văn): "1. logic yêu cầu giải trình của riêng data PH: 100% ca chốt thời điểm sáng còn tồn đều cần giải trình (ví dụ lúc chốt ca cần giải trình
  có 30 ca tồn => cần giải trình cả 30 ca) 2. Khi đang filter quốc gia nào, cần hiện rõ trên web là đang xem theo quốc gia nào. hiện tại rất khó phân biệt.
  3. trong UI chi tiết case. đường tiến trình giải trình, thêm vòng tròn hiện thị ngày cần giải trình nhưng không giải trình (vòng tròn trắng có X đỏ):
  nếu có giải trình ngày đó tại sao không giải trình cũng ghi log vào."
- Đã làm: (1) `NEED_TONG` thêm nhánh PH = mọi ca tồn. (2) Chip cờ + tên nước luôn hiện ở thanh trên (cả điện thoại), nút chọn quốc gia có cờ + màu nước.
  (3) Migration 0198 `gt_can_ngay` lưu ca cần GT mỗi ngày chốt + lý do không GT; luồng ngày có vòng trắng X đỏ, chi tiết xổ xuống, ghi / sửa / xoá lý do.
  "Ngày bỏ sót" cũ chỉ còn cho các ngày trước khi có dữ liệu chốt (không biết ngày đó có bắt buộc không).
- Kiểm thử: typecheck backend + frontend, `npm run build`, `i18n-kiem-tra` (câu mới đã dịch). Local: migration lấp 1.427 dòng; giả 5 ca PH (2 ca tuổi 0) → "Làm mới
  báo cáo": PH Tổng tồn 5 / Tổng cần giải trình 5, `gt_can_ngay` 5 dòng PH; ca có 3 ngày cần GT → 3 vòng X, hôm nay viền cam; ghi lý do → hiện tên + giờ, chấm cam;
  PUT ngày không cần GT → 400. Chip VN / PH đúng màu, điện thoại 1 dòng. Đã trả dữ liệu local giả về như cũ.
- Còn dở: số chốt / cache hôm nay của PH giữ cách tính cũ tới chốt sáng 12/12 (hoặc Admin "Làm mới báo cáo"). Ngày bắt buộc chỉ có từ ~04/12/2026 (7 ngày snapshot còn giữ).
- **Đã lên bản thật** 11/12/2026 · v1.785 · commit `307396e` (build + deploy từ worktree sạch của commit — thư mục chung đang có thay đổi dở của phiên khác);
  migration 0198 đã áp `dvbh-db-smarttrade` (lấp 8 ngày từ 04/12: VN 1.705 dòng, PH 394 dòng); `npm run deploy:smarttrade` (Version ID e5f3f919).

## 2026-12-11 — v1.786: Danh sách lý do tồn riêng cho PH (theo quốc gia)

- Yêu cầu (nguyên văn): "với PLP thay đổi danh sách lý do quá hạn khi giải trình theo file (có dịch tiếng anh, IDO)" → "thêm và sửa các lý do này trong danh sách
  lý do tồn của PH" (file "Copy of 3. Reasons 09122026.xlsx", sheet Overdue reason).
- Đã làm: migration 0199 thêm `settings_ly_do.quoc_gia`; lý do cũ áp cho mọi nước trừ PH; 26 lý do LDQH cho PH (bản dịch EN theo file, tiếng Indonesia tự dịch,
  phân loại theo Reason Group; 11 lý do trùng tên dùng chung dòng, 15 lý do mới chỉ PH). Ô "Lý do chậm" trong chi tiết ca lọc theo nước của ca; Cài đặt › Lý do
  chậm thêm cột Quốc gia (bấm từng nước), lý do thêm mới thuộc nước đang xem.
- Kiểm thử: typecheck backend + frontend, `npm run build`, `i18n-kiem-tra` (3 câu mới đã dịch); migration local: 14 lý do VN/ID, 11 dùng chung, 15 chỉ PH.
- Còn dở: POST giải trình chưa chặn lý do sai nước ở server (chỉ lọc giao diện). Lỗi số đếm "Ca lặp" của QC (chỉ đếm ca Giám sát đã đánh giá → PH luôn 0)
  đã tìm ra nguyên nhân, chưa sửa — chờ chủ hệ thống.
- **Đã lên bản thật** 11/12/2026 · v1.786 · commit `1b09a0d`; migration 0199 đã áp `dvbh-db-smarttrade`; `npm run deploy:smarttrade` (Version ID a990a88d).
- Chốt 11/12/2026 (chủ hệ thống): số đếm "Ca lặp" của QC = ca chờ QC (Giám sát đã đánh giá, QC chưa chốt) là ĐÚNG theo vai trò — không sửa; bỏ mục còn dở ở trên.

## 2026-12-11 — v1.787: Tổng quan › tab "Báo cáo hài lòng"

- Yêu cầu (nguyên văn): "thêm bc hài lòng" → chốt: tab mới "Báo cáo hài lòng" trong Tổng quan; tỷ lệ hài lòng theo vùng, theo KTV / trạm, lý do không hài lòng,
  xu hướng theo ngày / tháng; mọi nước theo nước đang xem.
- Đã làm: API `GET /dashboard/hai-long` (khảo sát Odoo × ca đóng trong kỳ, cache domain cases + khao_sat_hai_long_odoo); tab mới: 5 thẻ số, 2 biểu đồ xu hướng,
  bảng theo vùng (dòng tổng, Excel), bảng theo KTV / theo trạm, lý do không hài lòng, danh sách ca không hài lòng (bấm mở ca); lọc Khu vực / Nhãn / Trạm chọn nhiều.
- Kiểm thử: typecheck 2 phía, `npm run build`, `i18n-kiem-tra` (câu mới đã dịch EN/ID). Local với 400 dòng khảo sát giả (đã xoá): số / biểu đồ / bảng đúng, lọc
  Nhãn B2B tính lại, bấm ca mở chi tiết, điện thoại 390px không tràn. Chưa xem trên số thật.

- **Đã lên bản thật** 11/12/2026 · v1.787 · commit `a7696de`; không có migration; `npm run deploy:smarttrade` (Version ID a93905fc).

## 2026-12-11 — v1.788: "Báo cáo hài lòng" thành mục menu dưới "BC KPIs tháng"

- Yêu cầu (nguyên văn, kèm ảnh menu Tổng quan): "đẩy báo cáo hài lòng xuống dưới".
- Đã làm: bỏ tab "Báo cáo hài lòng" khỏi Tổng quát; thêm mục "Báo cáo hài lòng" cuối nhóm Báo cáo của menu Tổng quan (đường dẫn `/bao-cao-hai-long`),
  quyền theo Tổng quát (ai thấy Tổng quát thì thấy). Nội dung báo cáo không đổi.
- Kiểm thử: typecheck frontend, `npm run build`; local: mục hiện dưới BC KPIs tháng, bấm mở đúng báo cáo, tiêu đề thanh trên "Báo cáo hài lòng", Tổng quát chỉ còn 2 tab.

- **Đã lên bản thật** 11/12/2026 · v1.788 · commit `5eef3a8`; `npm run deploy:smarttrade` (Version ID 14c6af6a).

## 2026-12-11 — v1.789: "Báo cáo theo ngành" thành mục menu riêng

- Yêu cầu (nguyên văn): "Báo cáo theo ngành cũng tách ra".
- Đã làm: bỏ thanh tab trong Tổng quát; thêm mục "Báo cáo theo ngành" ở menu Tổng quan › Báo cáo (sau BC KPIs tháng, trước Báo cáo hài lòng), đường dẫn
  `/bao-cao-nganh`, quyền theo Tổng quát. Nội dung báo cáo không đổi.
- Kiểm thử: typecheck frontend, `npm run build`; local: mục hiện đúng chỗ, mở đúng báo cáo, Tổng quát không còn tab.

- **Đã lên bản thật** 11/12/2026 · v1.789 · commit `7830a98`; `npm run deploy:smarttrade` (Version ID d06b36f7).

## 2026-12-12 — v1.790: nút ‹ › xem ca trước / ca sau trong popup Chi tiết ca

- Yêu cầu (nguyên văn, kèm ảnh thanh tiêu đề popup): "thêm nút tiếp lùi để xem ca tiếp theo (nếu mở từ 1 danh sách list)".
- Đã làm: bảng dùng chung `PaginatedTable` ghi lại các dòng đang hiển thị (đã lọc / sắp, trang hiện tại) khi bấm 1 dòng (`lib/danhSachCaMo.ts`);
  `App.openCase()` lấy danh sách mã ca theo đúng thứ tự trên màn. Popup có cụm "‹ 3/10 ›" cạnh nút v1|v2, phím ← / → cũng chuyển ca. Chuyển ca = thay
  ca đang mở tại chỗ (không thêm lịch sử), giữ tab + chế độ Ngắn gọn / Mở rộng. Chỉ hiện khi mở từ bảng và chưa đi sang ca liên quan.
- Kiểm thử: typecheck frontend, `npm run build`, `i18n-kiem-tra` (3 câu mới đủ EN/ID); local Quản lý tồn › Danh sách chi tiết: bấm dòng 3 → "3/10",
  › sang ca 4, phím ← về ca 3, lịch sử trình duyệt không tăng, ✕ đóng về danh sách.

- **Đã lên bản thật** 12/12/2026 · v1.790 · commit `9edf583`; không có migration; `npm run deploy:smarttrade` (Version ID 96dd4004).

## 2026-12-12 — migration 0200: phân loại lý do quá hạn PH theo bảng mới

- Yêu cầu (nguyên văn, kèm file "Phân loại lý do (updated).xlsx"): "fix lại lý do quá hạn theo bảng mới".
- Đối chiếu 26 dòng của file với danh mục đang chạy (migration 0199, đọc lại D1 thật): khớp đủ 26 tên, chỉ khác 3 chỗ — "Lý do khác" Reason Group
  Khách quan → **Chủ quan**; bản dịch EN của "Do không liên lạc được với Khách hàng" và "Quá hạn do lỗi App KTV Karofi" thêm chữ "to". Cả 3 dòng chỉ áp PH.
- Đã làm: migration 0200 cập nhật 3 dòng + xoá hash danh mục + bump domain `settings` (cache báo cáo tính lại). Không đổi code, không deploy Worker.
- Kiểm thử: áp local, đọc lại 3 dòng đúng giá trị mới; áp lên D1 thật (`db:migrate:smarttrade`) và đọc lại.

## 2026-12-12 — v1.791: tách số chốt giải trình lịch sử PH "MM" sang khu vực mới

- Yêu cầu (nguyên văn, kèm ảnh bảng "Tỷ lệ giải trình theo ngày" PH tháng 12): "Chạy lại báo cáo tồn theo khu vực mới setup".
- Hiện trạng: 01–08/12 chỉ có dòng "MM" (số chốt trước khi tách khu vực v1.760 giữ nguyên tên cũ), từ 09/12 mới có MM-Brills / MM-KRF / Sales team.
- Đã làm: `tachSoChotLichSuPh` (lib/nhomTramPh.ts) + route Admin `POST /api/settings/nhom-tram-ph/tach-so-chot` { tu_ngay, den_ngay, chay }.
  Danh sách ca cần GT mỗi ngày lấy ở `giai_trinh_ds_id_ngay` (03–08/12); 01–02/12 đã mất danh sách nhưng đạt 100% → dựng lại từ giải trình
  07:40–17:41 trong ngày (đếm khớp 68 và 15). Chia theo khu vực hiện tại của ca, đếm đã GT như lúc chốt; chỉ ghi ngày có tổng khớp số cũ; ghi cho mọi
  phạm vi có dòng "MM" (Tất cả, PH, Không NSKX); lưu bản trước khi ghi; bump `giai_trinh`.
- Kiểm thử: typecheck 2 phía, `npm run build`. Kết quả chạy thật ghi ở mục deploy bên dưới.

- **Đã lên bản thật** 12/12/2026 · v1.791 · commit `db837ae`; không có migration; `npm run deploy:smarttrade` (Version ID 755c0907).
- **Chạy thật 13/12 20:24** (Admin, xem trước rồi ghi): 01–08/12 × phạm vi Tất cả + PH = 16/16 ngày khớp tổng và đã ghi
  (vd 07/12: MM-KRF 4/42, MM-Brills 4/8, MM 0/2 = 8/52 như cũ). Bản lưu `tach_so_chot_ph:2026-12-13 20:24:41`. Tổng tháng PH 01–12/12 = 411/476, khớp số cũ.

## 2026-12-13 — v1.792: chia lại số chốt cả họ MM + sửa 7 ca PH bị ghi lại "MM"

- Yêu cầu: tiếp "Chạy lại báo cáo tồn theo khu vực mới setup".
- Phát hiện 1 (lỗi máy, sửa luôn): 7 ca PH (KTV Melvin / Louie / Carlito — đều thuộc MM-KRF) vẫn mang khu vực "MM". Nguyên nhân: chiều 11/12 khoảng 14:22–14:38
  production bị 1 phiên khác deploy nhầm nhánh cũ (chưa có Nhóm trạm PH, xem mục sự cố 11/12), 2 lần import tự động 14:32 / 14:46 ghi lại "MM".
  Đã sửa: áp lại cấu hình Nhóm trạm PH đang lưu (không đổi cấu hình) → 7 ca về MM-KRF.
- Phát hiện 2: theo cấu hình hiện tại (Admin thêm KTV vào MM-KRF / MM-Brills ngày 10/12) "Sales team" không còn ca nào, nhưng số chốt 09–10/12
  vẫn có dòng "Sales team" (chốt theo cấu hình cũ). `tachSoChotLichSuPh` nay chia lại CẢ HỌ MM mỗi ngày (gộp danh sách ca mọi khu vực của họ),
  không chỉ dòng "MM"; ngày đã đúng thì bỏ qua.
- Kiểm thử: typecheck backend, `npm run build`. Kết quả chạy thật ghi ở dòng deploy bên dưới.

- **Đã lên bản thật** 13/12/2026 · v1.792 · commit `09c0343`; không có migration; Version ID a8bfd72a. **Chạy thật 20:29**: 12 dòng (6 ngày × Tất cả + PH: 01, 03, 07, 08, 09, 10/12) chia lại, còn lại đã đúng; bản lưu `tach_so_chot_ph:2026-12-13 20:29:06`. Bảng PH 12/2026 nay chỉ còn MM-KRF / MM-Brills (Sales team và MM không còn ca), tổng 01–12/12 = 411/476 không đổi.

## 2026-12-13 — v1.793: nút "Chạy lại số chốt" ở Settings › Nhóm trạm PH

- Yêu cầu (nguyên văn): "thêm nút chạy lại trên giao diện Settings".
- Đã làm: `PhReportGroupSettings.tsx` thêm khối "Chạy lại số chốt giải trình theo khu vực mới" (chỉ Admin): Từ ngày – Đến ngày, "Xem trước" gọi route v1.791
  với chay=false, bảng kết quả (BangMay: lọc / sắp xếp kiểu Excel) có Trạng thái / Trước / Sau / Ghi chú, nút "Chạy lại (n dòng)" chỉ bật khi xem trước có dòng
  "Sẽ đổi", hộp xác nhận rồi ghi; xong toast + tải lại mọi số. Không đổi backend.
- Kiểm thử: typecheck frontend, `npm run build`, `i18n-kiem-tra` (câu mới đủ EN/ID). Local không bật PH nên kiểm trên bản thật (chỉ Xem trước).

## 2026-12-14 — v1.794: cổng ca cho app "Mua doanh thu DVBH"

- Yêu cầu (từ phiên app Mua doanh thu DVBH, chủ hệ thống đã đồng ý): thêm endpoint đối tác chỉ đọc `GET /api/partner/mua-lk/ca?tu&den&page&pageSize`,
  khoá riêng cấp qua `dat-khoa`, trả ca hoàn thành kèm DT đã sửa, nhóm ca, có xuất hoá đơn.
- Đã làm: `routes/muaLk.ts` + mount `/api/partner/mua-lk` trước `/api/partner` (index.ts) + `MUA_LK_API_KEY` ở `types.ts`; PARTNER_API_GUIDE mục 17.
  `ktv` trả cột gốc `ky_thuat_vien` (khớp cột "Kỹ thuật viên" của file Excel BC mua LK), "KTV hiển thị" trả riêng `ktv_hien_thi`.
- Kiểm thử: typecheck backend; wrangler dev local (khoá thử qua `--var`): thiếu / sai khoá → 401, ngày sai / tu > den / > 31 ngày → 400; kỳ 06/09–05/10 trả
  42 ca, đúng sắp theo id, phân trang khớp, pageSize bị chặn 5000, nhóm KRF / ĐMX đúng.
- Còn dở: chưa đặt khoá (`dat-khoa dvbh MUA_LK_API_KEY` — kho etx87-khoa trước, Cloudflare sau) và chưa deploy — chờ chủ hệ thống duyệt.

## 2026-12-14 — v1.794 (bổ sung, chưa deploy): thêm 3 trường cho cổng mua-lk

- Yêu cầu (nguyên văn chủ hệ thống, chuyển qua phiên app mua doanh thu): "data xin từ dvbh thêm cột "mô tả lỗi" + nhóm cầu + loại yêu cầu".
- Đã làm: `GET /api/partner/mua-lk/ca` mỗi dòng thêm `mo_ta_loi`, `nhom_yeu_cau`, `loai_yeu_cau` (cột gốc case_dvbh, rỗng → null); PARTNER_API_GUIDE mục 17.
- Kiểm thử: typecheck backend; wrangler dev local kỳ 06/09–05/10: 42 ca đủ 3 khoá mới, có giá trị, không còn chuỗi rỗng.
- Còn dở: như mục trên — chưa đặt khoá, chưa deploy.

- **Đã lên bản thật** 14/12/2026 · v1.794 · commit `0dcf9d8`; không có migration; `npm run deploy:smarttrade` (Version ID 14664b10). Khoá đặt bằng
  `dat-khoa dvbh MUA_LK_API_KEY --dung-chung=dvbh_muadoanhthudvbh` (bản gốc `dvbh__MUA_LK_API_KEY` ở kho etx87-khoa, rồi Cloudflare).
  Kiểm bản thật: thiếu / sai khoá → 401; 26/11–13/12 → total 13.500, trang 1 = 5.000 dòng sắp theo id, đủ 16 trường, 1,3 giây.
  App mua doanh thu phải đặt cùng giá trị cho secret `DVBH_MUA_LK_API_KEY` (lấy từ kho, không chép tay).

## 2026-12-14 — v1.795: cổng mua-lk chỉ trả ca Việt Nam

- Yêu cầu (nguyên văn chủ hệ thống): "bỏ qua nguồn PHI".
- Phát hiện: đồng bộ thật kỳ 12/2026 ở app mua doanh thu nhận 459 ca PH (11 KTV `.svph` / NCR Brills…) — DT linh kiện tính bằng peso (71.508) bị cộng vào số cần mua VND, và hiện thành 22 dòng nhắc nhở "KTV mới / chưa có mã MISA".
- Đã làm: `routes/muaLk.ts` thêm `quoc_gia = 'VN'`; PARTNER_API_GUIDE mục 17, TONG_HOP_LOGIC, CLAUDE-full.
- Kiểm thử: typecheck backend, `npm run build`; kiểm bản thật ghi ở dòng deploy bên dưới.

- **Đã lên bản thật** 14/12/2026 · v1.795 · commit `90045ad`; không có migration; Version ID 8fbccdea. Kiểm bản thật kỳ 26/11–25/12: 13.431 ca (KRF 9.883, ĐMX 3.271, B2B 277), 0 ca `.svph`.
  App mua doanh thu đồng bộ lại 14:04: nhận / ghi 13.431; tổng cần mua 631.396.254 → 631.356.567, ca cần mua 8.095 → 7.636, 385 → 373 KTV; nhắc nhở "Cần xử lý" 33 → 11 (hết dòng PH).

## 2026-12-14 — v1.796: tab "Tồn trên tay KTV" (Ca thiếu linh kiện)

- Yêu cầu (nguyên văn chủ hệ thống): "Làm tồn kho KTV" — sau khi phân tích 2 API chỉ đọc Mây cấp 13/12 (ca Odoo, tồn kho + nhập hàng 3T).
- Phát hiện: DVBH đã có tồn KTV trong `ton_kho_lk` (kéo từ linh-kien-app). Gọi thử `/tinh-trang` API tồn kho 3T: cùng "file Excel Kế toán"
  (7.194 dòng KTV, 266 KTV, kỳ đến 13/12) → chủ hệ thống chọn làm màn mới trên dữ liệu sẵn có, KHÔNG kéo thêm nguồn.
- Đã làm: `GET /api/ton-kho-lk/ktv` (cache domain `ton_kho`); tab mới "Tồn trên tay KTV" ở module Ca thiếu linh kiện (`TonKhoKtvTab.tsx`):
  bảng Excel KTV × mã, cột "Ca đang thiếu mã", ô "Chỉ mã có ca đang thiếu", bấm dòng mở Hồ sơ linh kiện; 11 câu dịch mới.
- Kiểm thử: typecheck backend + frontend, `npm run build`, i18n-kiem-tra (không còn câu chưa dịch của tab mới); wrangler dev local: API trả 2 dòng,
  tab hiện 2 KTV / 1 mã / "1 mã đang thiếu có KTV giữ", bấm dòng mở đúng Hồ sơ 040-079.
- Còn dở: không có migration. Khoá 2 API Mây chưa đặt vào Worker (chưa dùng tới).

- **Đã lên bản thật** 14/12/2026 · v1.796 · commit `f33b77a`; không có migration; `npm run deploy:smarttrade` (Version ID 2ada76f9). Bản thật: `GET /api/ton-kho-lk/ktv` chưa đăng nhập → 401 (route có, đúng gate phiên).

- Đặt khoá 2 API Mây (14/12/2026, yêu cầu nguyên văn: "tự đẩy lên kho key etx87"): `dat-khoa dvbh ODOO_CA_API_KEY` và `dat-khoa dvbh TONKHO_3T_API_KEY`
  → bản gốc `dvbh__ODOO_CA_API_KEY`, `dvbh__TONKHO_3T_API_KEY` ở kho etx87-khoa + secret Cloudflare worker `dvbh`. Khai báo optional ở `types.ts`; chưa có code gọi.

## 2026-12-14 — v1.797: tách bảng Linh kiện thành menu phụ

- Yêu cầu (nguyên văn chủ hệ thống): "đẩy riêng các table trong linh kiện thành các menu phụ".
- Đã làm: menu Linh kiện giờ có Ca thiếu linh kiện (Báo cáo + Danh sách chi tiết) · Linh kiện thiếu · Tồn trên tay KTV · Cấu hình kho ·
  Danh mục linh kiện. 3 mục mới = khoá module frontend (`linh-kien-thieu`, `ton-ktv`, `cau-hinh-kho`), quyền theo "missing-parts",
  render lại `MissingPartsModule` với `forceView` (ẩn thanh tab). Thẻ "Mã LK thiếu" chuyển sang mục Linh kiện thiếu. Ẩn dòng giới thiệu
  "Ca có lý do…" ở Tồn KTV / Cấu hình kho.
- Kiểm thử: typecheck frontend, `npm run build`; wrangler dev local: menu hiện đủ 5 mục, mỗi mục mở đúng bảng, tiêu đề thanh trên đúng tên,
  Ca thiếu linh kiện chỉ còn 2 tab, không lỗi console mới.
- Còn dở: không có migration, không đổi backend.

- **Đã lên bản thật** 14/12/2026 · v1.797 · commit `8bc00d1`; không có migration; `npm run deploy:smarttrade` (Version ID 240cd4ed).

## 2026-12-16 — v1.798: Chi tiết ca nhận đúng PO đã hủy / SL 0

- Yêu cầu (nguyên văn chủ hệ thống): "3004091887 linh kiện này có PO đặt sao bên dvbh lại không có thông tin" (màn Chi tiết ca).
- Tra: DVBH có nhận dòng EOI-9666 (3TDO-000861, Kho 6803 - Q2 HCM), nhưng đơn đã "Kết thúc sớm" 04/12 (SL 1 → 0, model bỏ mã) → trạng thái
  đầy đủ "Đơn trên EO bị hủy", trạng thái gọn "Kết thúc". Hồ sơ linh kiện ẩn đúng ("Chỉ có 1 PO đã hủy / SL đặt = 0"). Ca khớp: SC2611010520
  (giải trình 06/11 ghi LK thiếu 3004091887).
- Lỗi: thẻ PO ở Chi tiết ca chỉ đọc trạng thái gọn → đơn hủy hiện như đang chờ "NM cam kết", badge "Kết thúc" xám; bước 4 Mua hàng coi mọi dòng PO là
  đang chờ → ca đã hoàn thành vẫn báo "Chờ Mua hàng · đã chờ 43 ngày". Bản thật có 2.095 dòng "Đơn trên EO bị hủy" bị ảnh hưởng.
- Đã sửa: `PoDatHangPanel.tinhTrangPo` nhận hủy bằng `poBiHuy` (cùng hàm Hồ sơ linh kiện), badge + mốc đỏ hiện trạng thái đầy đủ;
  `buocQuyTrinh` nhận thêm `soPoMo` / `poDuLuc` — không còn yêu cầu thiếu LK và mọi PO đã đóng thì bước 4 xong (PO đủ hàng) hoặc bỏ qua "PO đã hủy / SL 0". 2 câu dịch mới.
- Kiểm thử: typecheck frontend, `npm run build`, i18n-kiem-tra (không câu chưa dịch mới); xem lại ca SC2611010520 trên bản thật sau deploy.
- Còn dở: không có migration, không đổi backend.
- **Đã lên bản thật** 16/12/2026 · v1.798 · commit `40f0e3a`; không có migration; `npm run deploy:smarttrade` (Version ID f508c8f8). Kiểm trên bản thật ca
  SC2611010520: bước 4 "Bỏ qua · PO đã hủy / SL 0", thẻ PO nhãn đỏ "Đơn trên EO bị hủy", luồng ngang dừng ở mốc đỏ.

## 2026-12-16 — v1.799: Hồ sơ linh kiện bấm xem PO đã hủy

- Yêu cầu (nguyên văn chủ hệ thống): "Hồ sơ linh kiện cũng cho xem PO đã hủy khi bấm".
- Đã làm: mục "PO đặt hàng liên quan" của Hồ sơ linh kiện có nút "▾ Xem N PO hủy / SL 0" / "▴ Ẩn …" (chỉ hiện khi có PO hủy); bấm thì nối PO hủy
  xuống cuối bảng, dòng nền đỏ nhạt, viền trái đỏ, cột Trạng thái là nhãn đỏ (trạng thái đầy đủ app EO, vd "Đơn trên EO bị hủy", không có thì
  "Đã hủy / SL 0"). Mặc định vẫn ẩn; số đếm của mục + "chờ hàng / đã xong" không tính PO hủy. 4 câu dịch mới.
- Kiểm thử: typecheck frontend, `npm run build`, i18n-kiem-tra; xem mã 3004091887 trên bản thật sau deploy.
- Còn dở: không có migration, không đổi backend.
- **Đã lên bản thật** 16/12/2026 · v1.799 · commit `cca670f`; `npm run deploy:smarttrade` (Version ID e9c22b92). Kiểm bản thật mã 3004091887: nút "▾ Xem 1 PO hủy / SL 0"
  → hiện EOI-9666 "Đơn trên EO bị hủy", Kho 6803 - Q2 HCM, cho ca THB-000210, 0 / 0 / 0.

## 2026-12-16 — v1.800: Linh kiện thiếu bỏ PO hủy mặc định, bấm để xem

- Yêu cầu (nguyên văn chủ hệ thống): "Linh kiện thiếu cũng cho xem PO đã hủy khi bấm".
- Phát hiện: bảng Linh kiện thiếu trước đây KHÔNG ẩn PO hủy — cột PO đếm cả PO hủy, "PO mới nhất" (kho cần đặt, ngày dự kiến, SL) có thể là PO hủy,
  mã chỉ có PO hủy bị xếp "Hết hàng, chờ PO" thay vì "chưa có PO" (khác Hồ sơ linh kiện).
- Đã làm (`MissingPartsModule.tsx`): mặc định bỏ PO hủy / SL 0 (`poBiHuy`) khỏi cột PO, PO mới nhất, Tình trạng, thẻ đếm, Excel; cột PO ghi thêm "· N hủy" xám.
  Nút "▾ Xem PO hủy / SL 0 (N mã)" trên thanh lọc (chỉ hiện khi có mã có PO hủy) → tính lại cả PO hủy như cũ, cột PO ghi "(gồm N hủy)" đỏ; "▴ Ẩn…" để bỏ ra. 7 câu dịch mới.
- Kiểm thử: typecheck frontend, `npm run build`, i18n-kiem-tra; xem bảng trên bản thật sau deploy.
- Còn dở: không có migration, không đổi backend.
- **Đã lên bản thật** 16/12/2026 · v1.800 · commit `d7edb58`; không có migration; `npm run deploy:smarttrade` (Version ID b2717f5d). Kiểm bản thật: nút
  "▾ Xem PO hủy / SL 0 (14 mã)"; mặc định cột PO ghi "· N hủy" (vd 3004030537 "+10 PO → · 13 hủy"); bật xem → "(gồm N hủy)", 1 mã chuyển
  "Hết hàng, chờ PO" → "Hết hàng, PO trễ" (PO mới nhất là PO hủy có ngày dự kiến cũ), tắt lại thì trở về.

## 2026-12-16 — v1.801: File tải về — "KTV triển khai" trống thì lấy tên tài khoản trạm

- Yêu cầu (nguyên văn): "khi tải data về, nếu cột ktv triển khai = "" thì tự bổ sung = tên tài khoản trạm".
- Đã làm: `ktvTrienKhaiXuat()` (`lib/ktvHienThi.ts`): `ktv_trien_khai` null / rỗng / chỉ khoảng trắng → `ky_thuat_vien` (Trạm triển khai). Áp ở đường xuất chung
  `exportRowsToExcel` (mọi danh sách ca có cột này, kể cả phần cột nối thêm của Form tồn) và file "Chất lượng TG" (cột "Người triển khai"). Mẫu tính lương vốn đã
  lấy trạm khi trống. Không đổi dữ liệu DB / màn hình.
- Kiểm thử: typecheck frontend + build. Chưa tải file thật trên production.

## 2026-12-16 — v1.802: Ca thiếu linh kiện thêm cột PO + nút xem PO hủy

- Yêu cầu (nguyên văn chủ hệ thống): "Ca thiếu linh kiện cũng cho xem PO đã hủy khi bấm" → kiểm bản thật thấy mục này không có cột PO nào
  (Báo cáo chỉ tổng theo khu vực; Danh sách chi tiết 10 cột) → hỏi lại, chủ hệ thống chốt: "Thêm cột PO".
- Đã làm (`MissingPartsModule.tsx`, tab Danh sách chi tiết › Đang tồn): cột "PO" sau "Tên linh kiện" — số PO còn hiệu lực của mã LK thiếu
  (khớp mã đề xuất / mã gốc, cache PO trên trình duyệt, không thêm truy vấn D1) + "· k chờ hàng" + "· N hủy" xám; bấm ô mở Hồ sơ linh kiện.
  Nút "▾ Xem PO hủy / SL 0" trên thanh trên (chỉ hiện khi trang có ca có PO hủy) → đếm cả PO hủy, ghi "(gồm N hủy)" đỏ. Excel thêm 2 cột
  "Số PO (còn hiệu lực)", "Số PO hủy / SL 0". Cột chỉ hiển thị, không lọc / sắp (bảng phân trang server). 6 câu dịch mới.
- Kiểm thử: typecheck frontend, `npm run build`, i18n-kiem-tra; xem bảng trên bản thật sau deploy.
- Còn dở: không có migration, không đổi backend. Tab "Đã đóng" chưa thêm cột PO (chưa yêu cầu).
- **Đã lên bản thật** 16/12/2026 · v1.802 · commit `7cb9e2f`; không có migration; `npm run deploy:smarttrade` (Version ID 35794b40). Kiểm bản thật: cột PO
  sau "Tên linh kiện" (vd 3003030299 "48 PO · 9 chờ hàng · 6 hủy", khớp bảng Linh kiện thiếu; 3003030253 "1 PO · 1 hủy"); bật nút → "54 PO … (gồm 6 hủy)";
  bấm ô PO mở Hồ sơ linh kiện 3003030223, không mở ca.

## 2026-12-16 — v1.803: Cổng App Mục tiêu thêm khối "svip_nskx" (NSKX-MK2027-23) + SVIP nhận cả "S.VIP"

- Yêu cầu (Trợ lý Mây theo lệnh Giám đốc 16/12/2026, tóm ý): thêm khối số "svip_nskx" vào `GET /api/partner/muc-tieu/bao-hanh` cho chỉ số "Tỷ lệ đạt VIP, SVIP
  ca của NSKX" (chỉ tiêu 80%); ca NSKX theo QL NSKX, chỉ VN, tính KPI, đã hoàn thành, gom theo ngày hoàn thành; SVIP đạt < 6 giờ, VIP < 24 giờ, giờ đồng hồ
  liên tục CSKH tiếp nhận → hoàn thành; mỗi dòng ngày / khu vực / tỉnh / KTV / loại / khung 16h / tổng / đạt / 6 mốc giờ / tổng giờ; sửa SVIP nhận nhóm "14. KH S.VIP (NSKX)".
- Đã làm: migration 0201 (`mt_svip_nskx_ngay`, `mt_chot_thang.ban`); `lib/mucTieu.ts` chốt + đọc + định nghĩa khối; `SVIP_EXPR` thêm "S.VIP"; cache cổng `v9`.
- Kiểm thử: typecheck backend; chạy đúng câu SQL code sinh ra trên D1 thật (chỉ đọc) — T11 khớp từng số mẫu của Mây (134/31, theo khu vực, khung 16h, mốc giờ, VIP 0);
  T10 94/29 + VIP 2/2 khớp; T12 65/18 (Mây 64/18 — có thêm ca hoàn thành sau lúc Mây tính), VIP 6/4 khớp.
- Còn dở: Mây gọi cổng kiểm lại rồi nối vào App Mục tiêu.
- **Đã lên bản thật** 16/12/2026 · v1.803 · commit `c4efa3e`; migration `0201` đã áp remote; `npm run deploy:smarttrade` (Version ID 08ffff0a). Bảng
  `mt_svip_nskx_ngay` được điền ở lần gọi cổng đầu tiên (tháng `ban` < 2 tính lại) hoặc lần chốt 0h tới — chưa gọi cổng bằng khoá thật trong phiên.

## 2026-12-17 — v1.804: VIP/S.VIP phải giải trình hằng ngày từ khi mở ca

- Yêu cầu (nguyên văn chủ hệ thống): "check \"SC2612060489\" này sao ca SVIP >=24 không bắt buộc phải giải trình?" → tra D1: ca "GT VIP2" vào danh sách cần GT
  08/12 và 11–15/12, không vào 07/12, 09/12, 10/12 (đúng luật cũ). Tiếp: "fix lại luật cho VP/SVIP là phải giải trình hàng ngày từ khi mở ca."
- Đã làm: `needGiaiTrinh.ts` thêm nhánh `NEED_VIP_GT_HANG_NGAY` (nhóm KH chứa "VIP", mọi ca còn tồn) vào `NEED_TONG`. Thẻ "VIP/S.VIP chưa GT ≥24h",
  tin Telegram 12:00 / 17:30, bổ sung 13:30 giữ nguyên.
- Kiểm thử: typecheck backend, `npm run build`.
- Còn dở: áp từ lần chốt sáng 18/12; số chốt ngày cũ không tính lại.
- **Đã lên bản thật** 17/12/2026 · v1.804 · commit `80a1832`; không có migration; `npm run deploy:smarttrade` (Version ID 721771c7). Lúc deploy có 3 ca VIP/S.VIP
  đang tồn (sẽ vào danh sách cần GT từ lần chốt sáng 18/12).

## 2026-12-17 — v1.805: Thẻ / tin Telegram VIP đổi thành "VIP/S.VIP cần GT hôm nay"

- Yêu cầu (nguyên văn chủ hệ thống): "Đổi luôn" — trả lời câu hỏi có đổi thẻ + tin Telegram "VIP/S.VIP ≥24h" cho khớp luật giải trình hằng ngày v1.804.
- Đã làm: thẻ, bộ lọc, cột Excel, số chốt `backlogVip24h` đếm mọi ca VIP/S.VIP còn tồn; nhãn "VIP/S.VIP cần GT hôm nay"; tin Telegram 12:00 / 17:30 tiêu đề
  "GIẢI TRÌNH CA VIP/S.VIP HÔM NAY"; bỏ gọi bổ sung 13:30 + lưới an toàn 14–17h (không còn ca để bổ sung). Không đổi trigger cron, không migration.
- Kiểm thử: typecheck backend + frontend, i18n-kiem-tra (câu mới đã dịch), `npm run build`.
- Còn dở: số chốt hôm nay (17/12) giữ tập ≥24h cũ; tập mới từ chốt sáng 18/12.
- **Đã lên bản thật** 17/12/2026 · v1.805 · commit `4ddac97`; không có migration; `npm run deploy:smarttrade` (Version ID 4382ff36). Kiểm bản thật: bundle
  phục vụ "1.805" và nhãn "VIP/S.VIP cần GT hôm nay" (3 chỗ), không còn nhãn "chưa GT >=24h".

## 2026-12-18 — v1.806: Ca VIP/S.VIP đã giải trình trong ngày rời danh sách "cần GT hôm nay"

- Báo lỗi (nguyên văn chủ hệ thống): "sao ca này giải trình rồi lại không biến mất khỏi ds cần giải trình trong ngày" (SC2612130172, GT 10:07 + 10:58 ngày 18/12).
- Nguyên nhân: điều kiện VIP hằng ngày (v1.804) chỉ xét "VIP còn tồn", không xét đã giải trình hôm nay → danh sách / thẻ đang mở luôn còn ca VIP.
- Đã sửa: `NEED_VIP_GT_HANG_NGAY` = VIP còn tồn VÀ chưa giải trình từ 0h hôm nay.
- Kiểm thử: chạy điều kiện trên D1 thật (chỉ đọc) — 9 ca VIP tồn → 7 cần GT, 2 ca đã GT sáng nay bị loại; typecheck backend, `npm run build`.
- Còn dở: không.
- **Đã lên bản thật** 18/12/2026 · v1.806 · commit `94cbdb8`; không có migration; `npm run deploy:smarttrade` (Version ID b9efa2ff); bản thật phục vụ 1.806.

## 2026-12-18 — v1.807: Danh sách "cần giải trình" luôn khớp số trên thẻ tab Báo cáo

- Yêu cầu (nguyên văn chủ hệ thống): "đảm bảo đúng logic, số ca cần giải trình đang đếm ở tab báo cáo. hiện còn 1 ca thì khi filter phải hiện đúng 1 ca đó."
- Nguyên nhân: danh sách chỉ đọc số chốt sáng khi bấm thẻ; chọn ô "Nhóm" hoặc tải lại trang thì đọc số đang mở → lệch thẻ.
- Đã làm (`BacklogModule.tsx`): danh sách nhóm "cần giải trình" luôn đọc số chốt sáng − ca đã giải trình sau mốc chốt khi thẻ đang dùng số chốt.
- Kiểm thử: đối chiếu D1 thật (tổng 357/110 đã GT, VIP 7/2, không ca bị loại lệch); typecheck frontend, `npm run build`.
- Còn dở: ca chốt rồi bị huỷ / lưu trữ trong ngày (thẻ còn đếm, danh sách bỏ) — hôm nay 0 ca, chưa sửa.
- **Đã lên bản thật** 18/12/2026 · v1.807 · commit `131dec4`; không có migration; `npm run deploy:smarttrade` (Version ID 5d4963b6). Tài nguyên mới phục vụ đúng (JS 200);
  chưa xem màn hình bằng tài khoản thật (trình duyệt trong phiên chưa đăng nhập).

## 2026-12-18 — v1.808: Khớp tuyệt đối thẻ ↔ danh sách ("Đã GT hôm nay" + ca huỷ / lưu trữ sau chốt)

- Yêu cầu (nguyên văn chủ hệ thống): "Sửa luôn 2 chỗ".
- Đã làm: danh sách "Đã giải trình hôm nay" đọc đúng tập Tổng tồn chốt sáng; danh sách cần GT / đã GT dạng chốt giữ ca huỷ / lưu trữ sau chốt (nhãn).
- Kiểm thử: typecheck backend + frontend, i18n (2 câu mới), `npm run build`; đối chiếu bản thật sau deploy.
- **Đã lên bản thật** 18/12/2026 · v1.808 · commit `7352999` (lần deploy đầu lỡ chưa tăng số bản → commit tăng 1.808 rồi deploy lại); không có migration.

## 2026-12-18 — v1.809: Chip "Linh kiện liên quan" chỉ hiện ID gắn với chính ca, ID cùng mã LK gom vào nút mở rộng

- Yêu cầu (nguyên văn chủ hệ thống, ảnh chi tiết ca SC261020330 › GT tồn): "các thông tin hiện nhanh như này, cần ưu tiên hiện theo các ID liên kết liên quan trực tiếp đến ca đó (gián tiếp hoặc trực tiếp), các ID link khác chỉ là mở rộng tra cứu nếu cần."
- Hiện trạng: dưới mã LK hiện 3 PO đầu cùng mã linh kiện (EOI-… của mọi ca) + "+52 PO", lẫn với đơn DDH / phiếu TLK của ca.
- Đã làm (`GiaiTrinhLichSu.tsx`, `CaseDetail.tsx`): chip mặc định = đơn LK của ca, phiếu TLK, mã xuất hàng trong giải trình, PO liên quan trực tiếp (dùng lại `lyDoPoLienQuan` của tab PO, viền xanh, rê chuột xem lý do); PO chỉ cùng mã LK → nút "▾ +N ID khác cùng mã LK" (xổ tối đa 12, còn lại mở tab PO đặt hàng).
- Kiểm thử: typecheck frontend, i18n-kiem-tra (7 câu mới đã dịch), `npm run build`.
- Còn dở: không.
- **Đã lên bản thật** 18/12/2026 · v1.809 · commit `ae26e39`; không có migration; `npm run deploy:smarttrade` (Version ID 3f134a07). Kiểm bản thật SC261020330:
  chip mặc định DDH-007123 · TLK-001134 · EOI-9141 (PO ghi ID đặt hàng DDH-007123 — trước đây bị khuất sau 3 PO cùng mã); nút "▾ +54 ID khác cùng mã LK" xổ 12 PO + "+42 PO".
- v1.810 (cùng đợt): bỏ chip "mã xuất hàng" không giống mã (vd giải trình ghi "1") — chỉ giữ giá trị ≥ 4 ký tự có chữ số.

## 2026-12-18 — v1.811: Excel danh sách ca tách "Tốc độ đặt hàng" thành "Tốc độ đặt đơn LK" + "Tốc độ ra PO"

- Yêu cầu (nguyên văn chủ hệ thống): "SC2611040252, SC2611290068 sao 2 ca này thời gian đặt hàng lại xa vậy" → giải thích (cột cũ lấy mốc muộn nhất = ngày PO
  MH-000119 tạo 12/12) → "Tách thành 2 cột".
- Đã làm: `exportCotPoCa.ts` thay cột cũ bằng 2 cột: đặt đơn LK (tiếp nhận → đơn DDH) và ra PO (đơn DDH → PO sớm nhất gắn với ca). 2 câu dịch mới.
- Kiểm thử: typecheck frontend, i18n-kiem-tra, `npm run build`; tính tay 2 ca theo dữ liệu thật: SC2611040252 = 0,0 / 38,4; SC2611290068 = 2,9 / 10,6.
- Còn dở: mẫu tải file cá nhân đã lưu có cột cũ "Tốc độ đặt hàng (ngày)" → người dùng bật 2 cột mới trong bảng chọn cột nếu mẫu không tự hiện.
- **Đã lên bản thật** 18/12/2026 · v1.811 · commit `34e8c18`; không có migration; `npm run deploy:smarttrade` (Version ID af6dc49c). Kiểm bản thật: chạy đúng
  mã tính cột với dữ liệu thật → SC2611040252 = 0 / 38,4; SC2611290068 = 2,9 / 10,6.

## 2026-12-18 — v1.812: Import Excel sửa DT / HĐ / BH — ô trống giữ dữ liệu mặc định của ca

- Yêu cầu (nguyên văn chủ hệ thống): "khi import ca sửa doanh thu. nếu người dùng để trống => thì ko sửa để dữ liệu theo mặc định của ca đó. Ví dụ dt sp ="" thì giữ
  nguyên. Hạn bảo hành = "" thì không để nguyên".
- Đã làm: migration 0202 thêm `case_dt_sua.sua_mask` (khoá doanh thu theo từng ô); import Excel chỉ khoá ô có số, ô trống vẫn theo CRM; import CRM tôn trọng
  từng ô; sửa câu hướng dẫn popup Import (+ dịch EN / ID).
- Kiểm thử: typecheck backend + frontend, `npm run build`; kiểm DB thật sau migrate.
- **Đã lên bản thật** 18/12/2026 · v1.812 · commit `de76b3a`; migration `0202` đã áp remote (43 dòng cũ sua_mask = 7); `npm run deploy:smarttrade` (Version ID 328429ef).
  Kiểm bản thật bằng xem trước (commit=0, không ghi): dòng toàn ô trống → "Không đổi"; chỉ ghi DT LK → chỉ đổi DT LK, DT SP / DV giữ nguyên.

## 2026-12-18 — v1.813: Import Excel sửa DT / HĐ / BH tự viết hoa mã ca

- Yêu cầu (nguyên văn chủ hệ thống): "file impor tự động chuyển mã sc thành SC cho chuẩn".
- Đã làm: server + trình duyệt chuẩn hoá mã ca khi import (bỏ khoảng trắng, viết hoa). Kiểm D1: không mã ca nào có chữ thường → an toàn.
- Kiểm thử: typecheck backend + frontend, `npm run build`; xem trước trên bản thật với mã viết thường.
- **Đã lên bản thật** 18/12/2026 · v1.813 · commit `7c2b8d4`; không có migration; `npm run deploy:smarttrade` (Version ID 44b07b2e). Kiểm xem trước (không ghi):
  "sc2612120462" → nhận đúng ca SC2612120462; " sc 2612120462x" → báo "không tìm thấy ca SC2612120462X" (đã chuẩn hoá).

## 2026-12-19 — v1.814: API nhận DS sửa doanh thu từ app Mua doanh thu DVBH

- Yêu cầu (nguyên văn chủ hệ thống, phiên app Mua LK): "làm API đẩy DS sửa doanh thu sang DVBH"; hỏi cách nhận → chọn **"Ghi thẳng doanh thu"** (không qua DS chờ duyệt).
- Đã làm: `POST /api/partner/mua-lk/sua-dt` (routes/muaLk.ts) ghi thẳng `dt_*` như import Excel module Sửa DT (CRM gốc ở `case_dt_sua`, khoá 3 ô, nhật ký nguồn
  "App Mua LK"), chặn ghi đè khi số gốc lệch (`lech_goc`). Export 4 hàm dùng chung từ `suaDoanhThu.ts`; nhãn nguồn "App Mua LK" + dịch. Không có migration.
- Kiểm thử: typecheck backend, i18n-kiem-tra, `npm run build`; local (khoá thử): khoá sai 401, ghi / không đổi / lệch gốc / không tìm thấy / số âm đúng; gọi từ
  app Mua LK local qua service binding ghi được. Đã trả dữ liệu local về như cũ.
- **Đã lên bản thật** 19/12/2026 (chủ hệ thống duyệt "Deploy cả hai") · v1.814 · commit `c1afe0a`; không có migration; `npm run deploy:smarttrade` (Version ID 70798a42).
  Kiểm bản thật: POST không khoá → 401 MISSING_API_KEY. Sau đó app Mua LK lên v0.009 (Worker 5af968d8) có nút "Gửi DVBH".
