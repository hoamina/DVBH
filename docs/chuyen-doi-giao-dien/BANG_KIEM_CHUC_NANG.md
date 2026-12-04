# Bảng kiểm chức năng — chuyển giao diện DVBH sang phong cách Apple

> Lập ngày 04/12/2026, chụp theo mã bản **v1.705** (commit `23e9691`).
> Mục tiêu: chuyển giao diện xong phải còn **100%** chức năng người dùng đang có. Chức năng nào ở bảng này chưa được tick
> "Đạt" thì **không được bỏ cờ giao diện cũ** của module đó.

## 0. Quyết định đã chốt (chủ hệ thống, 04/12/2026)

| Điểm | Chốt |
|---|---|
| Màu cột 1 (thanh icon) | **Xanh Apple sáng** `#4aa0f6 → #2275d6`, icon + chữ trắng (như app Đối soát B2B) |
| Điều hướng | **Thêm router** (`react-router-dom`): mỗi màn / mỗi ca có đường dẫn riêng, nút Back trình duyệt dùng được — cách mở ca hiện tại (`openCase`, chồng ca) vẫn phải chạy |
| Bản cũ | **Có cờ Mới / Cũ** lưu theo máy; gỡ bản cũ khi bảng kiểm này đạt 100% |
| Gam màu cá nhân (15 preset, phông) | **Chỉ áp cho bản cũ**; giao diện mới luôn chuẩn Apple; gỡ cùng bản cũ |
| Bảng lớn | Giữ **phân trang / lọc / sắp phía server** (ngân sách D1) |
| Ghi lượt dùng | **Không** — giữ 100% chức năng |
| Làn | **Đầy đủ** — Giám đốc duyệt demo trước khi bản mới thành mặc định trên bản thật |

## 1. Ba lớp kiểm — phải qua cả ba

| Lớp | Kiểm cái gì | Cách kiểm | Điều kiện đạt |
|---|---|---|---|
| **1. Máy — tự động** | Mọi lệnh gọi API (301), nút có nhãn (266), tab / lựa chọn (336), popup có tiêu đề (25), cờ chức năng (xuất Excel, import, sao chép…) của **23 khối** giao diện | `node frontend/scripts/kiem-ke-chuc-nang.mjs --so-sanh` (so với `kiem-ke-goc.json`) | In ra **"Đủ 100%"**, mã thoát 0. Mục nào bị báo thiếu mà cố ý bỏ → ghi lý do ở mục 6 và được chủ hệ thống duyệt |
| **2. Nghiệp vụ — kiểm tay** | Các chức năng ở mục 3–4 (thao tác thật, kết quả đúng) | Chạy local với dữ liệu thật, từng dòng ở bảng dưới | Mọi dòng tick **Đạt** |
| **3. Theo vai trò** | Mỗi vai trò vẫn thấy đúng module và đúng nút được phép (mục 5) | Đăng nhập thử / giả vai trò | Không vai trò nào mất hoặc thừa quyền |

Phụ lục máy (chi tiết từng API / nút / tab theo module): [`PHU_LUC_KIEM_KE.md`](PHU_LUC_KIEM_KE.md) — tự sinh, không sửa tay.

**Cách điền:** cột **Chỗ mới** = vị trí trên giao diện mới: `Trên` (thanh trên / dải 2) · `Đáy` (thanh hành động đáy) · `⋯` (menu phụ thanh đáy) ·
`Bảng` (tiêu đề cột / dòng) · `Tấm` (tấm trượt / popup) · `Trang` (thân trang). Cột **Đạt**: `[ ]` → `[x]` khi đã kiểm trên giao diện mới.

## 2. Chức năng xuyên suốt (mọi màn)

| Mã | Chức năng đang có | Chỗ cũ | Chỗ mới | Đạt |
|---|---|---|---|---|
| CHUNG-01 | Menu trái 4 nhóm (Tổng quan · Vận hành · Hệ thống · Cá nhân), 24 mục, **số đếm việc** trên mục (tồn, thiếu LK, tranh chấp, nạp gas, khảo sát, ca lặp, đặt mua LK) | Sidebar | Cột 1 + cột 2 | [x] |
| CHUNG-02 | Ẩn / hiện mục menu theo vai trò + quyền ghi đè từng người (`users.modules`), Tác nghiệp tự thêm Đặt mua LK / Trả hàng | Sidebar | Cột 1 + 2 | [x] |
| CHUNG-03 | Ô tìm **ID / serial** toàn hệ thống → popup kết quả, mở chi tiết ca; popup "N ca cùng serial" | TopBar | Trên | [x] |
| CHUNG-04 | Tra **tồn kho / hồ sơ linh kiện** (tìm mã, mã tương đương, hồ sơ gốc, quay lại) | TopBar + nhiều màn | Trên / Tấm | [x] |
| CHUNG-05 | Chọn **phạm vi**: khu vực của tôi / toàn hệ thống, quốc gia, địa giới (tỉnh cũ / mới) | TopBar | Trên | [x] |
| CHUNG-06 | Đổi **ngôn ngữ** (bản dịch tải từ `/api/ban-dich`) | TopBar | Trên (avatar ⋯) | [x] |
| CHUNG-07 | Chuông **thông báo** + nhắc tên tranh chấp (mention popup) | TopBar | Trên | [x] |
| CHUNG-08 | Nút **cài app (PWA)**, Web Push | TopBar | Trên (avatar ⋯) | [x] |
| CHUNG-09 | **Cửa sổ thông tin eOffice** (popup Giám đốc soạn, hiện mỗi lần mở app, chặn nút Back) | Toàn màn | Giữ nguyên, nằm TRÊN thanh đáy | [ ] |
| CHUNG-10 | Lời chào / popup chào, thú cưng 3T (pet) | Toàn màn | Giữ | [ ] |
| CHUNG-11 | **Chi tiết ca** mở chồng nhiều lớp (`caseStack`), nút Quay lại ca trước, chế độ gọn / đầy đủ, điện thoại mặc định gọn | Popup | Tấm / trang chi tiết | [x] |
| CHUNG-12 | Vùng nút riêng của module trên tiêu đề (`headerExtra`: Quản lý tồn, Thiếu LK, Tranh chấp, NSKX, Đặt mua LK) | TopBar | Trên / Đáy | [x] |
| CHUNG-13 | Đăng nhập Google, trạng thái **Chờ duyệt**, đăng xuất | Trang login | Giữ | [x] |
| CHUNG-14 | Bảng chung `PaginatedTable`: **phân trang phía server**, lọc từng cột (chữ / chọn nhiều / số / ngày), sắp xếp, đổi độ rộng cột, ẩn / hiện / sắp lại cột (↑ ↓, Khôi phục mặc định), "x / y dòng", xoá lọc 1 cột / tất cả | Trên đầu bảng | Trên + Bảng | [ ] |
| CHUNG-15 | **Xuất Excel**: chọn cột (Tải mặc định / Tải theo lựa chọn, mẫu lưu trên máy), mẫu **Form tồn**, **Mẫu tính báo cáo**, **Mẫu tính lương** | Nút ⬇ | Trên (↓ Excel) | [ ] |
| CHUNG-16 | Bộ lọc **chọn nhiều** (khu vực, tỉnh / huyện, hãng, ngành, model, đối tác, nhóm KH…) | Thanh lọc | Trên (≡ BỘ LỌC) | [ ] |
| CHUNG-17 | **Nhớ bộ lọc trên máy**: ~90 khoá `filters:*`, cấu hình cột `col-config:*`, độ rộng cột `col-widths:*` | localStorage | **Giữ nguyên tên khoá** (hoặc chuyển đổi 1 lần) | [x] |
| CHUNG-18 | Dữ liệu ca đã đóng đọc từ R2 + cache IndexedDB (`closedDataCache`) | Ngầm | Giữ | [ ] |
| CHUNG-19 | Biểu đồ (Chart.js) — bấm cột / phân loại để lọc bảng | Báo cáo | Giữ + hiện số trên cột | [ ] |
| CHUNG-20 | Phím tắt: Esc đóng popup / lọc; ← → chuyển đơn trong ngăn chi tiết; ↑ ↓ Enter chọn linh kiện; Enter lọc cột | Nhiều màn | Giữ | [ ] |
| CHUNG-21 | Nút "Mở CRM" / mở app khác (`MoAppLink`), sao chép mã / số điện thoại | Nhiều màn | Giữ | [ ] |
| CHUNG-22 | Đa ngôn ngữ `tr()` cho mọi chuỗi (5.665 chỗ) | Toàn app | Chuỗi mới cũng bọc `tr()` | [ ] |

## 3. Chức năng theo module

### 3.1 Tổng quát `dashboard` — Admin, Viewer, QC, Giám sát, TBP DVBH, CSKH, TN CSKH, TBP CSKH
| Mã | Chức năng | Chỗ mới | Đạt |
|---|---|---|---|
| DB-01 | Thẻ số tổng quan SLA / tồn / khảo sát; chọn **SLA cũ (có loại trừ) / mới** | Trang (thẻ gọn) + Trên | [ ] |
| DB-02 | Chọn tuần (Tuần trước / này / sau), theo tháng, đầu ngày | Trên | [ ] |
| DB-03 | Pivot theo Khu vực / Tỉnh / Hãng / Đối tác / KTV / Nhóm yêu cầu; thu gọn nhóm PH | Trang | [ ] |
| DB-04 | **Báo cáo theo ngành** (thẻ + module con), lọc ngành / hãng / khu vực / tháng / tuần | Trang | [ ] |
| DB-05 | So sánh SLA, bấm chuyển sang module khác | Trang | [ ] |
| DB-06 | Xuất Excel | Trên | [ ] |

### 3.2 Báo cáo doanh thu `revenue`
| Mã | Chức năng | Chỗ mới | Đạt |
|---|---|---|---|
| REV-01 | Bảng / biểu đồ doanh thu theo kỳ, khu vực | Trang | [ ] |
| REV-02 | Xuất Excel (Form tồn / mẫu tính báo cáo / lương) | Trên | [ ] |

### 3.3 Báo cáo lũy kế `luy-ke`
| Mã | Chức năng | Chỗ mới | Đạt |
|---|---|---|---|
| LK-01 | Tab Tổng quan · Tốc độ · Tốc độ theo miền · Nhập dữ liệu | Trên (tab chữ) | [ ] |
| LK-02 | Chỉ số % SLA, % dưới 24h, 96h, RTAT miền Bắc / Nam, tốc độ cuối tuần; theo Tháng / Năm / Cùng kỳ / 3 tháng gần nhất | Trang | [ ] |
| LK-03 | Lọc Hãng / Ngành / Khu vực / Đối tượng / Phân loại / KH VIP / Nguồn CRM | Trên | [ ] |
| LK-04 | **Nhập RTAT / tốc độ cuối tuần** (popup "Nhập số liệu"), import — chỉ Admin / TBP DVBH | Đáy | [ ] |
| LK-05 | Xuất Excel | Trên | [ ] |

### 3.4 Quản lý tồn `backlog` — module dùng nhiều nhất
| Mã | Chức năng | Chỗ mới | Đạt |
|---|---|---|---|
| TON-01 | Cách xem: **Danh sách chi tiết · Báo cáo · Ca đã đóng** (nhớ trên máy) | Trên | [x] |
| TON-02 | Nhóm nhanh / cảnh báo: Cần giải trình (tổng), Chưa GT >3 / >5 ngày (ĐMX), Lỡ kế hoạch (+ >14 ngày), Tái giải trình, VIP/SVIP ≥24h, B2B >1 ngày, Điều hòa >1 ngày, Lọc tổng >1 ngày, NSKX ≥2 ngày, CEO cần giải trình | Cột 2 / Trên | [ ] |
| TON-03 | **Cảnh báo tồn Cấp 1 (TP DVBH) / Cấp 2 (CEO)**: lọc tổng, luồng đổi trả, tồn ≥14 / >20 ngày, tranh chấp / KN, VIP | Cột 2 | [ ] |
| TON-04 | Nhóm tuổi tồn (<1, 1-3, 3-5, 5-7, 7-10, 10-14, ≥14 ngày), Tuổi tồn TB, Tổng tồn hiện tại | Trang (dải đếm) | [ ] |
| TON-05 | Báo cáo theo Khu vực / Trạm / Nhóm PH / Tỉnh / Hãng / Ngành / Model / Nhóm KH / Loại yêu cầu; bấm số → **drill-down** sang danh sách | Trang | [ ] |
| TON-06 | Đang tính MB / MN, tồn kho MB / MN, kho công ty + kho chưa khớp KTV | Trên | [ ] |
| TON-07 | **Giải trình** (theo quyền `canGiaiTrinh`), **Sửa số đã giải trình** (popup) | Đáy | [ ] |
| TON-08 | Đã GT hôm nay / Đã kết thúc / Hiện tại còn; **tính tạm tỷ lệ giải trình** trước giờ chốt 17:30 | Trang + Đáy | [x] |
| TON-09 | **Loại trừ khu vực / ngày** khỏi lũy kế (ghi lý do) | Đáy / ⋯ | [ ] |
| TON-10 | Lý do giải trình theo tháng (biểu đồ, bấm lọc), khoảng ngày 7 / 14 / 90, Tải khoảng ngày, xoá khoảng ngày | Trang + Trên | [ ] |
| TON-11 | Mở chi tiết ca, mở CRM, hồ sơ linh kiện / tồn kho | Bảng | [x] |
| TON-12 | Đồng bộ (⏳ Đang đồng bộ…), Thử lại | Trên | [x] |
| TON-13 | Xuất Excel (đủ mẫu) | Trên | [x] |

### 3.5 Ca thiếu linh kiện `missing-parts`
| Mã | Chức năng | Chỗ mới | Đạt |
|---|---|---|---|
| TLK-01 | Danh sách chi tiết · Báo cáo · Linh kiện thiếu · Cấu hình kho (quyền `canCauHinh`) | Trên | [ ] |
| TLK-02 | Đang tồn / Đã đóng; tồn trên 1/3/5/7/14 ngày, tùy chỉnh | Trên / Cột 2 | [ ] |
| TLK-03 | Sắp xếp: ưu tiên (tổng ngày chờ) / nhiều ca nhất / ca chờ lâu nhất | Trên | [ ] |
| TLK-04 | Lọc khu vực / tỉnh / hãng / ngành / model / đối tác / nhóm KH; tồn kho MB / MN | Trên | [ ] |
| TLK-05 | Hồ sơ linh kiện, mã tương đương, mở ca | Tấm | [ ] |
| TLK-06 | Xuất Excel | Trên | [ ] |

### 3.6 Tranh chấp, KN `tranh-chap`
| Mã | Chức năng | Chỗ mới | Đạt |
|---|---|---|---|
| TC-01 | Tab: Quản lý tiến trình · Chờ xác nhận AI · Luồng duyệt đổi trả · Theo dõi đổi trả · KN đổi máy · Tranh chấp bỏ qua | Trên (tab chữ) | [x] |
| TC-02 | Trạng thái Chờ xử lý / Đang mở / Xử lý chưa xong / Đã kết thúc / Quá hạn / Sắp đến hạn / Quá hạn cập nhật ≥3 ngày; Được nhắc tên; **Của tôi** | Cột 2 | [ ] |
| TC-03 | **Xác nhận AI**: Đúng là tranh chấp / Không phải / Bỏ qua / Bỏ xác nhận | Đáy | [ ] |
| TC-04 | **Tiếp nhận xử lý** (popup), thêm log / log con, sửa phân loại / mức độ (Bình thường · Cao · Rất nghiêm trọng), kết quả + mức hài lòng | Đáy + Tấm | [ ] |
| TC-05 | Luồng đổi trả: **Gán ca đổi**, Không có ca mới, **Kết thúc luồng** / Mở lại, **Đọc mail đổi trả** (thư trước / sau), nội dung đề xuất đổi | Đáy + Tấm | [ ] |
| TC-06 | Import tranh chấp (`canImportTranhChap`) | ⋯ | [x] |
| TC-07 | Lọc khu vực / tỉnh / nhóm KH / tháng / bước / người đang xử lý / phân loại / mức độ (khoá `filters:tranh-chap-*`) | Trên | [x] |
| TC-08 | Xem tiến trình, xem bản gọn, xem ca sự vụ | Tấm | [ ] |
| TC-09 | KSNB Đối tác chỉ **xem** | — | [ ] |

### 3.7 Đánh giá nạp gas `nap-gas`
| Mã | Chức năng | Chỗ mới | Đạt |
|---|---|---|---|
| GAS-01 | Tổng quan · Danh sách chi tiết; Chưa đánh giá / Đã đánh giá; drill-down từ báo cáo | Trên | [ ] |
| GAS-02 | Lọc khu vực / tỉnh / hãng / ngành / model / đối tác / nhóm KH / tháng | Trên | [ ] |
| GAS-03 | Xuất Excel; mở ca | Trên / Bảng | [ ] |

### 3.8 Quản lý khảo sát `survey` (+ chế độ gọi `SurveyCallWorkspace`)
| Mã | Chức năng | Chỗ mới | Đạt |
|---|---|---|---|
| KS-01 | Danh sách chi tiết · Báo cáo · Lịch sử khảo sát · Danh sách loại trừ · Theo dõi KTV loại trừ · Vi phạm đã chốt · Nhập Excel | Trên (tab) | [x] |
| KS-02 | Nhóm: Cần gọi · Chưa gọi lần nào · Chờ gọi lại · Quá hạn khảo sát · Đã hẹn / chưa hẹn KH · Còn lỗi chưa gọi · Chờ QC chốt cấp 2 · Đã xử lý xong · Tất cả (≤120 ngày) | Cột 2 | [ ] |
| KS-03 | **Vào chế độ gọi khảo sát**: hàng đợi, Ca trước / Bỏ qua, kết quả (Liên hệ thành công / Không nghe máy / Số sai / Không cần KS), Lỗi / Không lỗi, Gọi bổ sung, Gọi thêm ca chưa gán, Làm mới hàng đợi, Thoát | Màn riêng + Đáy | [x] |
| KS-04 | **Phân công khảo sát** (1 ca), **Gán CSKH hàng loạt** | Đáy | [x] |
| KS-05 | QC **Chốt / Bỏ** vi phạm từ khảo sát | Đáy | [ ] |
| KS-06 | Loại trừ: thêm / xoá loại trừ KTV, lọc hiệu lực | Đáy + Bảng | [ ] |
| KS-07 | Import Excel khảo sát (Tải file mẫu, Chọn file…) | ⋯ | [ ] |
| KS-08 | Báo cáo cuộc gọi; lọc ngày gọi / tháng / KTV / người khảo sát / nguồn CRM (3T, KRF) / tỉnh / huyện | Trên | [ ] |
| KS-09 | Số điện thoại KTV (xem / sửa, sao chép) | Tấm | [ ] |
| KS-10 | Tải danh sách hiện tại / Xuất Excel | Trên | [x] |

### 3.9 Báo cáo vi phạm `bao-cao-vi-pham`
| Mã | Chức năng | Chỗ mới | Đạt |
|---|---|---|---|
| VP-01 | Tổng quan · Đa chiều · Điểm thẻ · Tất cả vi phạm | Trên | [ ] |
| VP-02 | Trạng thái: Chờ KTV/GS giải trình · Chờ QC chốt · QC đã chốt · QC đã bỏ | Cột 2 | [ ] |
| VP-03 | QC **Chốt / Bỏ** | Đáy | [ ] |
| VP-04 | Lọc khu vực / KTV / loại lỗi / nguồn CRM / nhóm KH; Xuất Excel | Trên | [ ] |

### 3.10 BC KPIs tháng `bao-cao-thang`
| Mã | Chức năng | Chỗ mới | Đạt |
|---|---|---|---|
| KPI-01 | Tải Excel báo cáo tháng; **tính lại** (bỏ số đã tính trong ngày) có xác nhận | Đáy | [ ] |

### 3.11 Ca lặp `ca-lap`
| Mã | Chức năng | Chỗ mới | Đạt |
|---|---|---|---|
| LAP-01 | Tổng quan · Danh sách ca lặp · Blacklist serial; Cần đánh giá / Chờ QC / Đã chốt / Quá hạn lặp | Trên + Cột 2 | [ ] |
| LAP-02 | **Import giải trình lặp nhanh** | Đáy | [ ] |
| LAP-03 | Blacklist: Thêm serial / Xoá | Đáy | [ ] |
| LAP-04 | Lọc khu vực / tháng / trạng thái; Xuất Excel | Trên | [ ] |

### 3.12 Danh sách tổng `danh-sach-tong`
| Mã | Chức năng | Chỗ mới | Đạt |
|---|---|---|---|
| DST-01 | Ca đang tồn · Theo tháng; lọc hãng / khu vực / tháng | Trên | [ ] |
| DST-02 | Số điện thoại KTV (popup), sao chép; Xuất Excel; mở ca | Tấm / Trên | [ ] |

### 3.13 QL NSKX `ql-nskx`
| Mã | Chức năng | Chỗ mới | Đạt |
|---|---|---|---|
| NS-01 | Danh sách · Báo cáo; theo khu vực / KTV; Ngày tiếp nhận / hoàn thành; SLA / Xử lý 24h; SLA cũ (có loại trừ) | Trên | [ ] |
| NS-02 | **SVIP / Không SVIP** (v1.705), trạng thái ca, loại yêu cầu, model | Trên | [ ] |
| NS-03 | Lõi lọc: Đề xuất lõi · Đánh giá lõi · Đơn lõi lọc; **Đồng bộ đơn lõi lọc từ linh-kien-app** | Trên + ⋯ | [ ] |
| NS-04 | **Đặt lõi còn thiếu** / **Đặt lõi hàng loạt theo bộ lọc** (hỏi đặt cả khu vực khác hay chỉ khu vực tôi) | Đáy | [ ] |
| NS-05 | Luồng đổi trả (gán ca đổi, kết thúc / mở lại, đọc mail), đơn bảo hành (popup) | Đáy + Tấm | [ ] |
| NS-06 | Xuất Excel; hồ sơ linh kiện | Trên / Tấm | [ ] |

### 3.14 Sửa DT · HĐ · BH `sua-doanh-thu`
| Mã | Chức năng | Chỗ mới | Đạt |
|---|---|---|---|
| SDT-01 | Ca đã sửa doanh thu · Đơn xuất hóa đơn · Hạn bảo hành | Trên | [ ] |
| SDT-02 | **Sửa DT thủ công**, **Thêm HĐ thủ công**, **Đánh giá BH thủ công**, Sửa / Lưu / Khôi phục theo CRM | Đáy | [ ] |
| SDT-03 | **Import Excel** sửa DT / HĐ / BH (tải mẫu, xem trước, "Ghi N thay đổi") | ⋯ | [ ] |
| SDT-04 | Đồng bộ đơn hóa đơn từ app linh kiện; Tìm; Xuất Excel | Trên / ⋯ | [ ] |

### 3.15 Import data `import` — Admin
| Mã | Chức năng | Chỗ mới | Đạt |
|---|---|---|---|
| IMP-01 | Import CRM hàng ngày (kiểm tra → import, làm mới) | Trang + Đáy | [ ] |
| IMP-02 | Cập nhật 1 cột theo ID · Hủy ca hàng loạt | Trang + Đáy | [ ] |
| IMP-03 | Import cũ: giải trình · giải trình lặp · khảo sát · đánh giá nạp gas | Trang + Đáy | [ ] |

### 3.16 Settings `settings` — Admin (27 mục cấu hình)
| Mã | Chức năng | Chỗ mới | Đạt |
|---|---|---|---|
| SET-01 | Danh mục: Trạm · Vệ tinh · CTV · KTV / Danh sách KTV (thêm SĐT) · Quốc gia · Quy đổi tỉnh · Nhóm trạm PH | Cột 2 + Trang | [ ] |
| SET-02 | Lý do: Lý do chậm · Lý do chậm (Đặt mua LK) · Lý do tồn tranh chấp · Phân loại / Kết quả xử lý tranh chấp · Loại đề xuất · Loại lỗi vi phạm · Lưu ý lỗi linh kiện | Trang | [ ] |
| SET-03 | Ngày loại trừ giải trình · Bỏ qua đánh giá lặp · Theo dõi đổi trả · Mua hàng | Trang | [ ] |
| SET-04 | **API đối tác**: cấp key mới / thu hồi / sao chép | Trang | [ ] |
| SET-05 | Google Drive (kết nối / kết nối lại) · Link đồng bộ Google Sheet · Đồng bộ giải trình B2B (ETX) (Thử / Đang chạy) | Trang | [ ] |
| SET-06 | Lời chào (thêm lời chào, thêm GIF) | Trang | [ ] |

### 3.17 Quản lý User `users` — Admin
| Mã | Chức năng | Chỗ mới | Đạt |
|---|---|---|---|
| USR-01 | Chờ duyệt · Đã duyệt chưa vai trò · Đã duyệt / khác · Lịch sử đăng nhập | Cột 2 / Trên | [ ] |
| USR-02 | **Duyệt / Từ chối / Mở khóa**, gán vai trò | Đáy | [ ] |
| USR-03 | **Phân quyền** (popup, chọn module theo nhóm), Lưu khu vực phụ trách, Lưu quốc gia, Toàn bộ | Tấm | [ ] |
| USR-04 | Xuất Excel | Trên | [ ] |

### 3.18 Cài đặt cá nhân `giao-dien`
| Mã | Chức năng | Chỗ mới | Đạt |
|---|---|---|---|
| CN-01 | Gam màu (15 preset + tùy chỉnh + ngẫu nhiên), phông chữ, màu menu / nền / thẻ / nút / viền / thanh top | Trang — **cần chốt giữ hay bỏ** | [ ] |
| CN-02 | Thông tin cá nhân (giới tính Nam / Nữ…), thú cưng | Trang | [ ] |

### 3.19 Đặt mua linh kiện `dat-mua-lk` và Đơn trả hàng `tra-hang` (cùng 1 module)
| Mã | Chức năng | Chỗ mới | Đạt |
|---|---|---|---|
| DM-01 | Tab: Tạo đơn · Đơn của tôi / Danh sách · Phiếu xuất kho · Thiếu linh kiện · Trả hàng · Báo cáo (nạp trễ) | Trên | [ ] |
| DM-02 | ~30 trạng thái đơn (Chờ TN duyệt, Chờ Trạm duyệt, Chờ kho xử lý, Chờ kế toán…, Hàng đã về, KTV đã nhận, Đã hoàn thành, Đã huỷ…) | Cột 2 | [ ] |
| DM-03 | **Tạo đơn đặt linh kiện** (chọn linh kiện ↑↓ Enter, hay đặt 30 ngày, thêm / xoá dòng, thông tin bổ sung HĐ / chính sách / KH, kiểm mã yêu cầu sự cố), import đơn | Đáy + Tấm | [ ] |
| DM-04 | Ngăn chi tiết đơn (← → chuyển đơn): Sửa thông tin, **Duyệt / Từ chối / Từ chối tất cả**, Duyệt bằng chứng, **TN duyệt tổng** (từ chối dòng), **Đẩy lùi 1 bước**, Yêu cầu chuyển / Chuyển sang, Xác nhận chờ hàng, **Xác nhận huỷ**, Ưu tiên | Tấm + Đáy | [ ] |
| DM-05 | **Phiếu xuất kho**: tạo phiếu, ngăn chi tiết, ảnh biên bản | Tấm + Đáy | [ ] |
| DM-06 | "Việc của tôi", Xem toàn bộ quy trình, ẩn / hiện bộ lọc, ẩn Import | Trên | [ ] |
| DM-07 | Báo cáo / Công nợ / Mua hàng / Hàng trừ kho | Trang | [ ] |

### 3.20 Danh mục linh kiện `danh-muc-lk`
| Mã | Chức năng | Chỗ mới | Đạt |
|---|---|---|---|
| DML-01 | Danh sách, thêm / sửa linh kiện, xem chi tiết | Đáy + Tấm | [ ] |
| DML-02 | Ảnh: **Nhập ảnh demo hàng loạt**, **Đồng bộ lại ảnh**, mở ảnh gốc Google Drive | ⋯ | [ ] |
| DML-03 | Tồn kho MB / MN, mã tương đương, hồ sơ linh kiện; Xuất Excel | Trên / Tấm | [ ] |

### 3.21 Chi tiết ca (`CaseDetail` v1 + `ChiTietCaV2` 8 bước) — mở từ mọi màn
| Mã | Chức năng | Chỗ mới | Đạt |
|---|---|---|---|
| CT-01 | Bản v1 / v2 (8 bước quy trình, SLA từng bước), nút đổi v1/v2 nhớ theo máy; gọn / đầy đủ / 100% | Trên | [x] |
| CT-02 | Tab: Thông tin case · Tiến trình chung · Xử lý · GT tồn · Vi phạm · Khảo sát · Tranh chấp · Ca lặp · NSKX · Nạp gas · Lịch hẹn · Mua hàng · Xuất kho · PO đặt hàng · Thiếu hàng · Hàng về · Gửi BH · Đổi trả · Xin hủy · Biên bản họp | Trên (tab chữ) | [ ] |
| CT-03 | **Giải trình**: thêm giải trình, giải trình thay, gộp lý do giống nhau, sửa / xoá, lịch sử giải trình | Đáy | [x] |
| CT-04 | **Giải trình / Chốt lặp**, Đánh giá lặp, Xử lý ca lặp, ➕ Blacklist | Đáy | [ ] |
| CT-05 | **Vi phạm**: tạo vi phạm thủ công, chốt lỗi / bỏ lỗi | Đáy | [x] |
| CT-06 | **Tranh chấp**: tạo yêu cầu giải quyết TC/KN, tiếp nhận, log / log con, sửa phân loại, xác nhận AI, gán ca đổi, kết thúc / mở lại luồng, đọc mail | Đáy + Tấm | [ ] |
| CT-07 | **Hủy ca / Xin hủy / Bỏ hủy**, khôi phục theo CRM, sửa doanh thu | ⋯ | [x] |
| CT-08 | Đặt mua / tạo đơn / tạo phiếu trả / tạo yêu cầu, + PO, đặt lõi còn thiếu, gửi bảo hành, đơn Lada, đơn bảo hành | Đáy + Tấm | [ ] |
| CT-09 | Ảnh báo cáo (thư viện ảnh), check-in, lịch hẹn, KTV + số điện thoại, xem ca trùng serial, Về ca gốc, 🔗 CRM | Trang | [ ] |
| CT-10 | Cài đặt trường hiển thị thông tin ca (`CaseInfoFieldSettings`), ẩn / hiện nhật ký | Trên | [ ] |

## 4. Hành vi ngầm không có nút — dễ mất khi viết lại

| Mã | Hành vi | Đạt |
|---|---|---|
| NGAM-01 | Tham số phạm vi tự gắn vào mọi lệnh API (`ganPhamVi` ở `api/client.ts`) | [ ] |
| NGAM-02 | Mọi bảng lớn lọc / sắp / phân trang **trên server** — không tải toàn bộ về máy (ngân sách D1) | [x] |
| NGAM-03 | Khoá bộ lọc / cột đã lưu (CHUNG-17) đọc lại đúng sau khi đổi giao diện | [x] |
| NGAM-04 | Khoá cuộn nền khi mở popup (`useLockBodyScroll`), điện thoại dùng chế độ gọn | [ ] |
| NGAM-05 | `history.pushState` của Cửa sổ thông tin (nút Back không thoát app) | [ ] |
| NGAM-06 | Không có đường dẫn sâu (URL) tới ca / module — nếu giao diện mới thêm router thì là chức năng MỚI, không được làm gãy cách mở hiện tại | [x] |
| NGAM-07 | Thông báo "Đang lưu… / Đang xoá… / Đang import…", hộp `confirm` trước thao tác xoá / tính lại | [ ] |

## 5. Ma trận vai trò ↔ module (từ `navConfig.ts`, đồng bộ `moduleAccess.ts`)

| Module | Admin | Viewer | QC | Giám sát | TBP DVBH | CSKH | TN CSKH | TBP CSKH | KSNB ĐT |
|---|---|---|---|---|---|---|---|---|---|
| Tổng quát | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | |
| BC doanh thu / lũy kế | ✓ | ✓ | | ✓ | ✓ | | | ✓ | |
| BC KPIs tháng | ✓ | ✓ | | ✓ | ✓ | | | | |
| BC vi phạm | ✓ | | ✓ | ✓ | ✓ | | | ✓ | |
| Quản lý tồn · Thiếu LK · Nạp gas · Ca lặp · QL NSKX | ✓ | ✓ | ✓ | ✓ | ✓ | | | | |
| Tranh chấp, KN | ✓ | ✓ | ✓ | ✓ | ✓ | | | | ✓ (chỉ xem) |
| Quản lý khảo sát | ✓ | ✓ | ✓ | | | ✓ | ✓ | ✓ | |
| Danh sách tổng · Sửa DT | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | |
| Đặt mua LK | ✓ | ✓ | ✓ | ✓ | Tác nghiệp | ✓ | ✓ | | |
| Đơn trả hàng | ✓ | | | ✓ | Tác nghiệp | | | | |
| Danh mục LK · Import · Settings · User | ✓ | | | | | | | | |
| Cài đặt cá nhân | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |

Ngoài ma trận này còn ~40 cờ quyền **trong** module (`canEdit`, `canGiaiTrinh`, `canGiaiTrinhLuyKe`, `canCauHinh`, `canImport*`,
`canWriteTranhChap`, `canConfirmAiTranhChap`, `canKhaoSat*`, `canLoaiTru`, `canGoiLai`…) — xem dòng "Kiểm quyền trong mã" ở phụ lục.
Giao diện mới phải ẩn / hiện nút ở thanh đáy theo **đúng các cờ này**, không chỉ theo vai trò.

## 6. Chức năng cố ý bỏ / đổi (cần chủ hệ thống duyệt)

| Mã | Bỏ / đổi gì | Lý do | Người duyệt · ngày |
|---|---|---|---|
| — | (chưa có) | | |

## 7. Giới hạn của bảng kiểm này

- Kiểm kê lấy từ **mã nguồn** (mọi chức năng đang có), chưa đo được **tần suất** người dùng bấm từng chức năng — app chưa ghi lượt dùng.
  **Chủ hệ thống chốt 04/12/2026: "Không, giữ 100%"** — không thêm ghi lượt dùng; mọi chức năng trong bảng này coi là đang dùng và phải còn
  đủ sau khi chuyển (chỉ bỏ khi được duyệt riêng ở mục 6).
- Nút chỉ có icon không nhãn / nhãn ghép động (`{t.label}`) được đếm ở mục "Tab / lựa chọn" chứ không ở "Nút".
- Kiểm kê máy bắt cùng-chuỗi; đổi chữ trên nút (vd "Xuất Excel" → "↓ Excel") sẽ bị báo thiếu — khi đó ghi cặp tên cũ → mới vào mục 6.
