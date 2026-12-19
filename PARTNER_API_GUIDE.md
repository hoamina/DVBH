# API tra cứu thông tin case bảo hành (dành cho đối tác "Đặt mua linh kiện")

Tài liệu này mô tả điểm nối API giữa hệ CRM/DVBH nội bộ (bên cung cấp — gọi tắt "hệ DVBH") và hệ
thống độc lập "Đặt mua linh kiện" (`linh-kien-app`). Mục 1–7 mô tả `GET /api/partner/case-lookup`
(tra cứu 1 case theo ID). Mục 8 mô tả 2 endpoint **ghi** mới thêm 2026-08-28: `POST /sync/ktv` và
`POST /sync/linh-kien` — dùng cho `linh-kien-app` đồng bộ danh bạ KTV/danh mục linh kiện của nó
(nguồn sự thật cho 2 danh mục này từ sau khi tách hệ) ngược về DVBH.

Mục đích của `case-lookup`: KTV bên đối tác nhập mã ID case bảo hành, hệ đối tác gọi API này để lấy
thông tin gốc của case đó, rồi tự đối chiếu/phân quyền (ví dụ: kiểm tra case đó có đúng do KTV này
phụ trách hay không) trước khi hiển thị cho người dùng cuối.

Mục 9 mô tả tích hợp **2 chiều** mới (thêm 2026-09-11) với hệ độc lập "Giải trình vi phạm"
(`vipham.dichvu3t.workers.dev` — **chưa xây dựng tại thời điểm viết tài liệu này**, mục 9 là hợp
đồng API để đội xây hệ đó triển khai đúng): DVBH chủ động báo sang khi có ca nghi ngờ vi phạm mới
(chiều 1), và hệ đó gọi ngược `POST /sync/giai-trinh-vi-pham` để trả kết quả giải trình về (chiều 2,
cùng dạng "ghi" như mục 8).

Mục 10 mô tả `GET /api/partner/cases` — xuất Excel hàng loạt theo khoảng ngày. Mục 11 (thêm
2026-10-02) mô tả `GET /api/partner/danh-sach-ton` — trả JSON 2 danh sách ca tồn cần cảnh báo:
danh sách **Cảnh báo tồn cấp 2 (CEO)** (chốt 07:40 hằng ngày — trước 2026-11-07 là 08:00) và **ca tồn NSKX ≥ 3 ngày** (tính tại
thời điểm gọi).

**Quan trọng — mô hình phân quyền**: endpoint này KHÔNG lọc dữ liệu theo đối tác hay theo KTV. Bất
kỳ request nào có API key hợp lệ đều có thể tra cứu **bất kỳ ID case nào** trong hệ thống. Toàn bộ
việc kiểm tra "người gọi có được phép xem case này không" là trách nhiệm của **hệ thống đối tác**,
thực hiện SAU KHI nhận response. Vì vậy:
- API key phải được giữ bí mật tuyệt đối ở phía server đối tác — **không bao giờ** đưa vào code
  chạy trên trình duyệt/app client, không log ra nơi không kiểm soát được.
- Hệ đối tác phải tự chịu trách nhiệm không hiển thị thông tin case cho người dùng không có quyền
  xem case đó.

---

## 1. Thông tin kết nối

| | |
|---|---|
| Base URL | `https://dvbh.dichvu3t.workers.dev` |
| Endpoint | `GET /api/partner/case-lookup` |
| Giao thức | HTTPS bắt buộc |
| Xác thực | Header `X-API-Key: <key được cấp riêng>` |

API key được cấp riêng cho từng đối tác, có thể thu hồi độc lập. Liên hệ bên vận hành hệ DVBH để
được cấp key (không tự tạo, không dùng chung key với hệ thống khác).

## 2. Request

```
GET /api/partner/case-lookup?id=<ma_case>
X-API-Key: <api_key_cua_doi_tac>
```

| Tham số | Bắt buộc | Mô tả |
|---|---|---|
| `id` (query string) | Có | Mã case cần tra cứu (mã ID gốc từ CRM, ví dụ `CASE-2026-00123`). Case-sensitive, so khớp chính xác. |
| Header `X-API-Key` | Có | API key được cấp. Thiếu hoặc sai key → lỗi 401 (xem mục 4). |

Nếu thiếu tham số `id` hoặc `id` rỗng, API trả về **thành công** với `found: false` (không phải lỗi
400) — xem mục 3.

## 3. Response

Content-Type: `application/json`. HTTP status luôn là `200` khi request hợp lệ về mặt xác thực,
kể cả khi không tìm thấy case (dùng field `found` để phân biệt, KHÔNG dựa vào HTTP status cho
trường hợp không tìm thấy).

### 3.1. Không tìm thấy case

```json
{ "found": false, "preview": null, "giaiTrinh": [], "khaoSat": [], "viPham": [] }
```

Xảy ra khi: `id` rỗng/thiếu, hoặc không có case nào khớp `id` trong hệ thống. Hai trường hợp này
**trả về response giống hệt nhau** để không lộ thông tin case nào tồn tại hay không — hệ đối tác
không nên cố phân biệt 2 case này.

### 3.2. Tìm thấy case

```json
{
  "found": true,
  "giaiTrinh": [
    { "case_id": "1324863", "ly_do_cham": "Thieu linh kien", "noi_dung": "Cho hang ve",
      "ngay_giai_trinh": "2026-08-21 09:00:00" }
  ],
  "khaoSat": [
    { "id": "CG-000005", "loai_khao_sat": ["Hen qua 24h"], "doi_tuong_lien_he": "Khach hang",
      "ket_qua_cuoc_goi": "Da lien he", "dien_giai": "...", "ghi_chu": null, "ly_do_that_bai": null,
      "can_goi_lai": false, "da_hen_kh": "Da hen KH", "nguoi_thuc_hien": "cskh@...", "ngay_gio_thuc_hien": "2026-08-22 10:30:00" }
  ],
  "viPham": [
    { "id": "L-000003", "ket_qua_goi_id": "CG-000005", "loai_loi": "Hen qua 24h", "loai_loi_chi_tiet": null,
      "ket_qua_cap_1": "Loi khong lien he", "ghi_chu": null, "nguoi_ghi_nhan": "cskh@...", "ngay_ghi_nhan": "2026-08-22 10:31:00",
      "chot_bo_cap_2": 1, "nguoi_chot": "qc@...", "ngay_chot": "2026-08-23 09:00:00", "trang_thai": "Xac nhan loi",
      "giai_trinh": [
        { "nguon": "ktv_qua_api", "nguoi_giai_trinh": "Nguyen Van A", "ngay_giai_trinh": "2026-08-22 15:00:00",
          "noi_dung_giai_trinh": "...", "ghi_chu": null, "anh_urls": ["https://..."] }
      ] }
  ],
  "preview": {
    "ky_thuat_vien": "Nguyen Van A",
    "khach_hang": "Tran Thi B",
    "seri_san_pham": "SN123456789",
    "khu_vuc": "Mien Bac",
    "tinh": "Ha Noi",
    "quan_huyen": "Cau Giay",
    "hang": "Samsung",
    "san_pham_bao_hanh": "Tu lanh Inverter",
    "tien_do_hoan_thanh": "Dang xu ly",
    "mo_ta_loi": "May khong lam lanh",
    "nhom_san_pham": "Tu lanh",
    "nhom_yeu_cau": "Bao hanh",
    "loai_yeu_cau": "Sua chua",
    "hinh_thuc_bao_hanh": "Tai nha",
    "ngay_mua": "2025-03-10",
    "thoi_gian_cskh_tiep_nhan": "2026-08-20 09:15:00",
    "thoi_gian_hen_xu_ly": "2026-08-21 14:00:00",
    "thoi_gian_hoan_thanh": null,
    "doi_tac": "Ten doi tac ghi nhan case",
    "link_crm": "https://crm.example.com/case/123",
    "noi_dung_xu_ly": "Da kiem tra gas, can thay linh kien X",
    "luu_y_loi_linh_kien": "Block lam lanh",
    "cach_thuc_xu_ly": "Sua tai cho",
    "nganh": "Dien lanh",
    "loai_nganh": "Gia dung",
    "nhom_kh": "Ca nhan",
    "dt_san_pham": 12500000,
    "dt_linh_kien": 350000,
    "dt_dich_vu": 200000,
    "ly_do_qua_han": null,
    "ngay_import": "2026-08-19 08:02:11",
    "ngay_cap_nhat_gan_nhat": "2026-08-21 07:06:00",
    "dung_han": "Dung han",
    "xu_ly_24h_bucket": "Duoi 24h",
    "ly_do_huy": null,
    "link_hinh_anh": ["https://s3.example.com/anh1.jpg", "https://s3.example.com/anh2.jpg"]
  }
}
```

### 3.3. Trường `giaiTrinh` (thêm 2026-09-07)

Mảng lịch sử giải trình chậm trễ của case (bảng `giai_trinh` nội bộ), sắp xếp mới nhất trước
(`ngay_giai_trinh DESC`). Mảng rỗng `[]` nếu case chưa từng có giải trình nào — khác `preview`
(luôn `null` khi không tìm thấy case), field này luôn là mảng kể cả khi không tìm thấy case (`[]`).

| Field | Kiểu | Ý nghĩa |
|---|---|---|
| `case_id` | string | ID case (trùng `id` truy vấn) |
| `ly_do_cham` | string | Lý do chậm trễ đã chọn |
| `noi_dung` | string, có thể null | Nội dung giải trình chi tiết |
| `ngay_giai_trinh` | string | Thời điểm giải trình, giờ VN dạng `YYYY-MM-DD HH:MM:SS` (cùng quy ước với các field thời gian khác — xem lưu ý cuối mục 3.3.1) |

### 3.3.2. Trường `khaoSat` và `viPham` (thêm 2026-10-12)

Luôn là mảng (rỗng `[]` nếu không có / không tìm thấy case), sắp xếp mới nhất trước.

**`khaoSat`** — các cuộc gọi khảo sát CSKH của case (bảng `ket_qua_goi`):

| Field | Kiểu | Ý nghĩa |
|---|---|---|
| `id` | string | Mã cuộc gọi (vd `CG-000005`) |
| `loai_khao_sat` | string[] | Các nội dung khảo sát của cuộc gọi (vd `["Hen qua 24h"]`) |
| `doi_tuong_lien_he` | string, null | Đối tượng được gọi |
| `ket_qua_cuoc_goi` | string, null | Kết quả cuộc gọi |
| `dien_giai` / `ghi_chu` | string, null | Diễn giải / ghi chú của CSKH |
| `ly_do_that_bai` | string, null | Lý do gọi không thành công |
| `can_goi_lai` | boolean, null | Cần gọi lại |
| `da_hen_kh` | string, null | `Da hen KH` / `Chua hen KH` / `Khong xac dinh` |
| `nguoi_thuc_hien` | string | Email CSKH thực hiện |
| `ngay_gio_thuc_hien` | string | Thời điểm gọi, giờ VN |

**`viPham`** — các vi phạm ghi nhận trên case (bảng `vi_pham`), kèm giải trình vi phạm:

| Field | Kiểu | Ý nghĩa |
|---|---|---|
| `id` | string | Mã vi phạm |
| `ket_qua_goi_id` | string, null | Cuộc gọi khảo sát phát sinh vi phạm (khớp `khaoSat[].id`); null nếu tạo thủ công/import |
| `loai_loi` / `loai_loi_chi_tiet` | string / string, null | Nhóm lỗi (`Loi 120 phut`, `Hen qua 24h`, `Loi lo ke hoach`, `KH hen lai`, `Khac`, `KSNB`) / chi tiết |
| `ket_qua_cap_1` | string, null | Kết quả đánh giá cấp 1 (tên lỗi; `Khong loi` = không có lỗi) |
| `ghi_chu` | string, null | Ghi chú |
| `nguoi_ghi_nhan` / `ngay_ghi_nhan` | string | Email + thời điểm ghi nhận |
| `chot_bo_cap_2` | number, null | QC chốt: `1` xác nhận lỗi, `0` bỏ lỗi, `null` chưa chốt |
| `nguoi_chot` / `ngay_chot` | string, null | Email QC + thời điểm chốt |
| `trang_thai` | string | Tính sẵn: `Chua danh gia cap 1` / `Cho QC` / `Xac nhan loi` / `Bo loi` |
| `giai_trinh` | mảng | Giải trình vi phạm: `nguon` (`ktv_qua_api` / `giam_sat_nhap_tay`), `nguoi_giai_trinh`, `ngay_giai_trinh`, `noi_dung_giai_trinh`, `ghi_chu`, `anh_urls` (string[]) |

### 3.3.1. Danh sách field trong `preview`

| Field | Kiểu | Có thể null? | Ý nghĩa |
|---|---|---|---|
| `ky_thuat_vien` | string | Có | Tên KTV phụ trách case |
| `khach_hang` | string | Có | Tên khách hàng |
| `seri_san_pham` | string | Có | Số seri sản phẩm |
| `khu_vuc` | string | Có | Khu vực (miền) |
| `tinh` | string | Có | Tỉnh/thành phố |
| `quan_huyen` | string | Có | Quận/huyện |
| `hang` | string | Có | Hãng sản phẩm |
| `san_pham_bao_hanh` | string | Có | Tên/loại sản phẩm bảo hành |
| `tien_do_hoan_thanh` | string | Có | Trạng thái tiến độ hiện tại của case (chuỗi mô tả, không phải enum cố định — không nên hard-code so khớp giá trị) |
| `mo_ta_loi` | string | Có | Mô tả lỗi khách hàng báo |
| `nhom_san_pham` | string | Có | Nhóm sản phẩm |
| `nhom_yeu_cau` | string | Có | Nhóm yêu cầu |
| `loai_yeu_cau` | string | Có | Loại yêu cầu |
| `hinh_thuc_bao_hanh` | string | Có | Hình thức bảo hành |
| `ngay_mua` | string | Có | Ngày mua sản phẩm |
| `thoi_gian_cskh_tiep_nhan` | string | Có | Thời điểm CSKH tiếp nhận case |
| `thoi_gian_hen_xu_ly` | string | Có | Thời điểm hẹn xử lý |
| `thoi_gian_hoan_thanh` | string | Có | Thời điểm hoàn thành — `null` nếu case chưa đóng |
| `doi_tac` | string | Có | Tên đối tác ghi nhận case gốc (đối tác bán hàng/lắp đặt, không phải đối tác gọi API này) |
| `link_crm` | string | Có | Đường link case gốc trên CRM nội bộ |
| `noi_dung_xu_ly` | string | Có | Nội dung KTV đã ghi nhận khi xử lý |
| `luu_y_loi_linh_kien` | string | Có | Ghi chú lỗi linh kiện liên quan |
| `cach_thuc_xu_ly` | string | Có | Cách thức xử lý case |
| `nganh` | string | Có | Ngành hàng |
| `loai_nganh` | string | Có | Loại ngành hàng |
| `nhom_kh` | string | Có | Nhóm khách hàng |
| `dt_san_pham` | number | Có | Định giá/giá trị sản phẩm (đơn vị VND) |
| `dt_linh_kien` | number | Có | Định giá/giá trị linh kiện (đơn vị VND) |
| `dt_dich_vu` | number | Có | Định giá/giá trị dịch vụ (đơn vị VND) |
| `ly_do_qua_han` | string | Có | Lý do case quá hạn (nếu có) |
| `ngay_import` | string | Có | Thời điểm case này được import vào hệ DVBH (thêm 2026-09-11) |
| `ngay_cap_nhat_gan_nhat` | string | Có | Thời điểm case được cập nhật gần nhất (thêm 2026-09-11) |
| `dung_han` | string | Có | Trạng thái đúng/trễ hạn xử lý (chuỗi mô tả, không phải enum cố định — thêm 2026-09-11) |
| `xu_ly_24h_bucket` | string | Có | Nhóm thời gian xử lý theo mốc 24h (chuỗi mô tả — thêm 2026-09-11) |
| `ly_do_huy` | string | Có | Lý do hủy case (chỉ có giá trị nếu case đã bị hủy — thêm 2026-09-11) |
| `link_hinh_anh` | array of string | Không (luôn là mảng, có thể rỗng `[]`) | Danh sách URL ảnh báo cáo công việc do KTV upload, đã lọc trùng và chuẩn hóa (thêm 2026-09-11) |
| `lich_hen` | array of object | Không (luôn là mảng, có thể rỗng `[]`) | Log lịch sử hẹn lịch kỹ thuật (nguồn Odoo, thêm 2026-12-02), thứ tự tạo cũ → mới. Mỗi phần tử: `stt`, `ngay_tao` (tạo lịch lúc), `thoi_gian_hen` (hẹn lúc), `nguoi_hen_lich` (`technician`/`customer`), `ly_do` (nhãn: "KTV hẹn lịch" / "Khách hàng hẹn lại lịch" — Odoo không có trường lý do riêng), `trang_thai` (`active`/`moved`/`cancelled`) + `trang_thai_label`, `ghi_chu`, `anh_bang_chung` (mảng URL, cần đăng nhập OCRM). Giờ VN. |

**Lưu ý về các field thời gian** (`ngay_mua`, `thoi_gian_cskh_tiep_nhan`, `thoi_gian_hen_xu_ly`,
`thoi_gian_hoan_thanh`, `ngay_import`, `ngay_cap_nhat_gan_nhat`): đây là chuỗi giờ **địa phương Việt
Nam (UTC+7)** dạng text
(`YYYY-MM-DD` hoặc `YYYY-MM-DD HH:MM:SS`), **không phải** UTC/ISO-8601 có hậu tố `Z`. Không được tự
ý cộng/trừ offset timezone khi parse — parse trực tiếp như giờ VN.

## 4. Mã lỗi

| HTTP status | `error` | Ý nghĩa | Hành động phía đối tác |
|---|---|---|---|
| 401 | `MISSING_API_KEY` | Thiếu header `X-API-Key` | Kiểm tra lại cấu hình gửi header |
| 401 | `INVALID_API_KEY` | Key sai hoặc đã bị thu hồi/vô hiệu hóa | Liên hệ bên vận hành để cấp lại/kiểm tra trạng thái key — **không retry liên tục**, key sai sẽ luôn sai |
| 429 | `TOO_MANY_REQUESTS_IP` | IP gọi đến đang gửi liên tục request thiếu/sai `X-API-Key` (không phải do gọi nhiều với key hợp lệ) | Kiểm tra lại header `X-API-Key` đang gửi đúng key chưa |
| 429 | `TOO_MANY_REQUESTS_KEY` | Vượt giới hạn request/phút tính theo API key (xem mục 5 — số cụ thể khác nhau theo endpoint) | Giãn tần suất gọi, xem mục 5 |

Response lỗi có dạng `{ "error": "<MA_LOI>" }`. Không có case "case tồn tại nhưng không có quyền
xem" — như đã nêu ở mục 3.1, mọi trường hợp không hợp lệ về ID đều trả `found: false` với HTTP 200,
không phải lỗi.

## 5. Giới hạn tần suất (rate limit)

Từ 2026-09-13, giới hạn tần suất tính **theo API key** (không còn giới hạn chung theo IP nguồn nữa —
trước đây có, nhưng vì các hệ đối tác thường gọi sang từ Worker/server dùng chung IP egress xoay
vòng của nhà cung cấp hạ tầng, giới hạn theo IP dễ ảnh hưởng nhầm nhiều tài khoản/dịch vụ dùng chung
hạ tầng đó dù mỗi bên đều gọi hợp lệ):

1. **Theo API key** (giới hạn chính, áp dụng cho request có key hợp lệ):
   - `case-lookup`: tối đa 200 request/phút cho mỗi key.
   - `sync/ktv`, `sync/linh-kien`, `sync/giai-trinh-vi-pham`: tối đa 20 request/phút cho mỗi key.
2. **Theo IP, chỉ áp dụng cho request thiếu/sai key**: nếu 1 IP gửi liên tục request không có
   `X-API-Key` hoặc key sai/đã bị thu hồi (quá ~30 lần/phút), IP đó tạm thời bị chặn ở tầng edge
   trong khoảng 1 phút — cơ chế này không ảnh hưởng gì đến request có key hợp lệ, kể cả khi nhiều
   tài khoản/dịch vụ khác nhau cùng dùng chung 1 địa chỉ IP gọi đến.

**Khuyến nghị thiết kế phía đối tác**:
- Nếu tra cứu theo hành vi gõ phím của người dùng (KTV gõ mã case), nên **debounce tối thiểu
  300–500ms** trước khi gọi API, tránh gọi trên từng ký tự.
- Khi nhận `429`, dùng backoff (chờ vài giây rồi thử lại), không retry ngay lập tức trong vòng lặp.
- Đây là API tra cứu **từng bản ghi theo thời gian thực**, không phải API để đồng bộ/export hàng
  loạt dữ liệu. Nếu có nhu cầu lấy số lượng lớn case định kỳ, cần trao đổi riêng — không dùng
  endpoint này để quét toàn bộ ID.

## 6. Ví dụ gọi API

```bash
curl -s "https://dvbh.dichvu3t.workers.dev/api/partner/case-lookup?id=CASE-2026-00123" \
  -H "X-API-Key: <api_key_cua_doi_tac>"
```

Response mẫu (không tìm thấy):
```json
{ "found": false, "preview": null }
```

## 7. Lưu ý bảo mật khi tích hợp

- Gọi API này **chỉ từ server phía đối tác** (backend-to-backend), không gọi trực tiếp từ trình
  duyệt/app của người dùng cuối — API key sẽ lộ nếu nhúng vào client.
- Không log toàn bộ response ra nơi không kiểm soát được truy cập — response chứa dữ liệu khách
  hàng và định giá (`dt_san_pham`, `dt_linh_kien`, `dt_dich_vu`).
- Nếu nghi ngờ API key bị lộ, báo ngay cho bên vận hành hệ DVBH để thu hồi/cấp lại key — không tự
  ý dùng tiếp trong lúc chờ xử lý.
- Endpoint chỉ hỗ trợ tra cứu 1 case theo đúng 1 ID mỗi lần gọi — không hỗ trợ tìm kiếm mờ, wildcard,
  hay trả danh sách nhiều case.

## 8. Đồng bộ danh bạ KTV / danh mục linh kiện (ghi — chỉ dành cho `linh-kien-app`)

Khác với `case-lookup` (chỉ đọc, dùng chung cho nhiều đối tác), 2 endpoint dưới đây **ghi đè dữ
liệu** và chỉ dành riêng cho hệ "Đặt mua linh kiện" — dùng key riêng, không dùng chung key với
`case-lookup`. Cùng auth (`X-API-Key`), giới hạn 20 request/phút theo key (xem mục 5 — tần suất gọi
thật sự thấp hơn nhiều, cron 1h/lần + bấm tay, nên ngưỡng này chỉ để chặn trường hợp key bị lộ/lỗi
vòng lặp gọi liên tục).

### 8.1. `POST /api/partner/sync/ktv`

```
POST /api/partner/sync/ktv
X-API-Key: <api_key_rieng_cho_dong_bo>
Content-Type: application/json

{ "rows": [
  { "ma_ktv": "KTV001", "ten_hien_thi": "Nguyễn Văn A", "sdt": "0912345678", "ghi_chu": null,
    "gmail": "a@gmail.com", "vai_tro_ktv": "KTV", "giam_sat_quan_ly": "gs@gmail.com",
    "email_dang_nhap": "a@gmail.com" }
] }
```

Tối đa **200 dòng/lần gọi** (vượt quá → `400 { "error": "TOO_MANY_ROWS" }`). Chỉ `ma_ktv` bắt buộc.
Upsert theo `ma_ktv`. `vai_tro_ktv` nếu có phải là 1 trong `KTV`, `CTV`, `Tram`, `Ve tinh`. Response
thành công: `{ "upserted": <so dong ghi thanh cong>, "errors": [<mo ta dong loi, neu co>] }`.

### 8.2. `POST /api/partner/sync/linh-kien`

```
POST /api/partner/sync/linh-kien
X-API-Key: <api_key_rieng_cho_dong_bo>
Content-Type: application/json

{ "rows": [
  { "ma_linh_kien": "LK001", "ten_linh_kien": "Block máy lạnh 1HP", "gia_ban": 1200000,
    "gia_tham_chieu": 1150000, "don_vi": "Cái", "ghi_chu": null, "anh_demo": "https://...",
    "bat_tat": true, "dac_thu": false, "chi_sua_chua": false }
] }
```

Tối đa **200 dòng/lần gọi**. `ma_linh_kien`/`ten_linh_kien` bắt buộc (thiếu 1 trong 2 → dòng đó bị
bỏ qua, ghi vào `errors`, không chặn các dòng còn lại). Upsert theo `ma_linh_kien`, **ghi đè toàn bộ
field được gửi** (khác `/sync/ktv` — không giữ giá trị cũ cho field nào). Response:
`{ "upserted": <so dong ghi thanh cong>, "errors": [...] }`.

## 9. Giải trình vi phạm — 2 chiều (dành riêng cho `vipham.dichvu3t.workers.dev`)

Bối cảnh: mỗi khi CSKH khảo sát điện thoại và ghi nhận **nghi ngờ vi phạm** cho 1 case (KTV làm sai
SLA — trễ 120 phút / quá 24h / lỡ kế hoạch / khách hẹn lại), DVBH cần cho KTV cơ hội tự giải trình
**trước khi** QC ra quyết định cuối (chốt/bỏ vi phạm cấp 2). Việc giải trình này diễn ra ở 1 hệ độc
lập (`vipham.dichvu3t.workers.dev`, do đội khác xây dựng, tương tự mô hình tách hệ "Đặt mua linh
kiện" đã làm trước đây). Có 2 chiều gọi API **độc lập nhau**, không phải request/response của cùng
1 lần gọi:

- **Chiều 1 (mục 9.1)**: DVBH chủ động gọi SANG hệ vipham — không chỉ lúc CSKH ghi nhận nghi ngờ mới
  (`loai_su_kien: "nghi_ngo_moi"`), mà **cả khi Giám sát/QC cập nhật thông tin của lỗi đó về sau**
  (`loai_su_kien: "cap_nhat"`, thêm 2026-09-11 — xem mục 9.1.1) — vẫn cùng 1 endpoint nhận, cùng 1
  hợp đồng, chỉ khác giá trị `loai_su_kien`. DVBH là bên gọi (client), hệ vipham là bên nhận (server)
  — **đội xây hệ vipham cần tự implement endpoint nhận này, xử lý rẽ nhánh theo `loai_su_kien`**.
- **Chiều 2 (mục 9.2)**: sau khi KTV giải trình xong bên hệ vipham, hệ đó gọi VÀO DVBH để lưu kết
  quả — giống hệt mô hình `/sync/ktv`/`/sync/linh-kien` ở mục 8 (DVBH là server, hệ vipham là
  client, xác thực bằng `X-API-Key` riêng).

Cả 2 endpoint (nhận ở mục 9.1, gửi ở mục 9.2) hiện đều xử lý theo đơn vị **1 lỗi cụ thể của 1 case**
(`vi_pham_id`), không phải theo case — nếu 1 case bị nghi ngờ cùng lúc nhiều loại lỗi (ví dụ vừa trễ
120 phút vừa lỡ kế hoạch), mỗi lỗi sẽ có 1 lượt thông báo/giải trình riêng, `vi_pham_id` khác nhau.

### 9.1. DVBH gọi SANG hệ vipham (thông báo có ca cần giải trình / cập nhật)

**Đội xây hệ vipham cần tự dựng 1 endpoint nhận đúng hợp đồng dưới đây** — DVBH sẽ gọi tới cùng 1
endpoint cho cả 2 loại sự kiện, phân biệt qua field `loai_su_kien`:

```
POST <VIPHAM_APP_URL>/api/nhan-vi-pham
X-API-Key: <VIPHAM_APP_API_KEY — do team vipham cấp cho DVBH, DVBH cấu hình làm secret>
Content-Type: application/json
```

#### 9.1.1. `loai_su_kien = "nghi_ngo_moi"` — CSKH vừa ghi nhận nghi ngờ vi phạm mới

```json
{
  "loai_su_kien": "nghi_ngo_moi",
  "vi_pham_id": "L-000123",
  "case_id": "1324863",
  "loai_loi": "Loi 120 phut",
  "ket_qua_cap_1": "Loi khong lien he",
  "khach_hang": "Tran Thi B",
  "khu_vuc": "Mien Bac",
  "ky_thuat_vien": "Nguyen Van A",
  "seri_san_pham": "SN123456789",
  "ngay_ghi_nhan": "2026-09-11 09:15:23",
  "nguoi_ghi_nhan": "cskh@dichvu3t.vn",
  "ghi_chu": "Goi 3 lan khong bat may, sang chuyen thanh bao ban"
}
```

| Field | Kiểu | Ý nghĩa |
|---|---|---|
| `loai_su_kien` | string | Luôn là `"nghi_ngo_moi"` cho loại sự kiện này |
| `vi_pham_id` | string | ID duy nhất của lỗi này (dùng để gửi giải trình về ở mục 9.2 — **bắt buộc lưu lại**, đây là khoá nối 2 chiều) |
| `case_id` | string | ID case bảo hành |
| `loai_loi` | string | 1 trong: `Loi 120 phut`, `Hen qua 24h`, `Loi lo ke hoach`, `KH hen lai` (4 loại tự động theo SLA), hoặc `Khac` (ghi nhận thủ công ngay trong app DVBH, bất kỳ vai trò nào), hoặc `KSNB` (đồng bộ tự động hàng ngày 03:00 giờ VN từ Google Sheet do KSNB quản lý — thêm 2026-09-16) |
| `ket_qua_cap_1` | string, có thể null | Kết luận cấp 1 của CSKH — 1 trong `Loi khong lien he`, `Loi sai bao cao`, `Loi khac` (không bao giờ là `Khong loi`/null trong lời gọi này — DVBH chỉ báo sang khi CSKH đã kết luận CÓ nghi ngờ) |
| `khach_hang` | string, có thể null | Tên khách hàng |
| `khu_vuc` | string, có thể null | Khu vực |
| `ky_thuat_vien` | string, có thể null | Tên KTV phụ trách case (đối tượng cần giải trình) |
| `seri_san_pham` | string, có thể null | Số seri sản phẩm |
| `ngay_ghi_nhan` | string | Giờ VN địa phương (UTC+7) dạng `YYYY-MM-DD HH:MM:SS`, **không phải** UTC/ISO-8601 — cùng quy ước với mục 3.3.1 |
| `nguoi_ghi_nhan` | string | Email CSKH đã ghi nhận |
| `ghi_chu` | string, có thể null | Ghi chú CSKH nhập lúc gọi (thêm 2026-09-14) — bắt buộc phía DVBH khi `ket_qua_cap_1 = "Loi khac"` (loại lỗi không có mô tả sẵn như 2 loại còn lại), nên có giá trị hầu hết các lần gọi với `ket_qua_cap_1` đó; các trường hợp khác có thể null nếu CSKH không nhập gì |

#### 9.1.2. `loai_su_kien = "cap_nhat"` — Giám sát/QC vừa cập nhật thông tin của lỗi đó (thêm 2026-09-11)

Bối cảnh: sau khi báo "nghi ngờ mới" ở trên, lỗi đó có thể được cập nhật thêm 2 kiểu, độc lập với
việc KTV có giải trình qua hệ vipham hay không — mỗi lần cập nhật DVBH báo sang 1 lần riêng (không
gộp, không chờ debounce), phân biệt qua field `nguon_cap_nhat`:

**a) QC chốt/bỏ vi phạm cấp 2 — `nguon_cap_nhat = "qc_chot_cap_2"`**

```json
{
  "loai_su_kien": "cap_nhat",
  "nguon_cap_nhat": "qc_chot_cap_2",
  "vi_pham_id": "L-000123",
  "case_id": "1324863",
  "chot_bo_cap_2": true,
  "ket_qua_cap_1": "Loi khac",
  "nguoi_chot": "qc@dichvu3t.vn",
  "ngay_chot": "2026-09-11 10:30:00"
}
```

| Field | Kiểu | Ý nghĩa |
|---|---|---|
| `chot_bo_cap_2` | boolean | `true` = QC xác nhận đúng là vi phạm, `false` = QC kết luận không vi phạm (bỏ) |
| `ket_qua_cap_1` | string | **Thêm 2026-09-16.** Giá trị loại lỗi CUỐI CÙNG tại thời điểm chốt — QC có thể sửa lại khác với giá trị CSKH chọn ban đầu (ví dụ CSKH chọn tạm "Loi khac", QC đánh giá kỹ hơn sửa thành 1 loại lỗi cụ thể trong danh mục "Loại lỗi vi phạm") trước khi chốt/bỏ. Đây là **giá trị duy nhất nên dùng để hiển thị/tính toán loại lỗi từ thời điểm này** — nếu hệ vipham đã lưu `ket_qua_cap_1` từ lần báo `nghi_ngo_moi` (mục 9.1.1), cần **ghi đè** bằng giá trị ở đây khi nhận được sự kiện này, (từ 2026-10-12 `case-lookup` cũng trả `viPham[].ket_qua_cap_1`, xem mục 3.3.2 — có thể dùng để đối soát) |
| `nguoi_chot` | string | Email QC vừa chốt/bỏ |
| `ngay_chot` | string | Giờ VN địa phương, cùng định dạng/quy ước với `ngay_ghi_nhan` ở mục 9.1.1 |

**b) Giám sát nhập giải trình thay trực tiếp trong DVBH — `nguon_cap_nhat = "giam_sat_giai_trinh"`**

```json
{
  "loai_su_kien": "cap_nhat",
  "nguon_cap_nhat": "giam_sat_giai_trinh",
  "vi_pham_id": "L-000123",
  "case_id": "1324863",
  "nguoi_giai_trinh": "Nguyen Van A",
  "ngay_giai_trinh": "2026-09-11",
  "noi_dung_giai_trinh": "Do khach yeu cau doi lich, da bao CSKH truoc",
  "ghi_chu": null,
  "anh_urls": ["https://drive.google.com/anh1.jpg"]
}
```

| Field | Kiểu | Ý nghĩa |
|---|---|---|
| `nguoi_giai_trinh` | string, có thể null | Tên người giải trình (do Giám sát tự gõ, không phải tài khoản đăng nhập) |
| `ngay_giai_trinh` | string | Ngày giải trình, dạng `YYYY-MM-DD` |
| `noi_dung_giai_trinh` | string, có thể null | Nội dung giải trình |
| `ghi_chu` | string, có thể null | Ghi chú thêm |
| `anh_urls` | array of string | Tối đa 5 URL ảnh bằng chứng (Google Drive), có thể rỗng `[]` |

**Chỉ áp dụng khi Giám sát nhập TRỰC TIẾP trong DVBH** (khi KTV không tự dùng app vipham) — DVBH
**không** báo lại sự kiện này khi giải trình đến từ chính hệ vipham qua mục 9.2 (sẽ vòng lại đúng dữ
liệu hệ vipham vừa gửi, không có ý nghĩa).

`vi_pham_id`/`case_id` xuất hiện ở cả 2 loại `nguon_cap_nhat` trên, cùng ý nghĩa như mục 9.1.1.

**Cần thêm thông tin case đầy đủ (khách hàng/sản phẩm/lịch sử xử lý/ảnh báo cáo/...) để hiển thị màn
hình giải trình cho KTV?** Payload trên chỉ có 9 field tối thiểu. Đội vipham nên tự gọi
`GET /api/partner/case-lookup?id=<case_id>` (dùng đúng `case_id` nhận được ở trên, xem mục 1–3 phía
trên tài liệu này — cần 1 API key `case-lookup` riêng, xin cấp cùng lúc với key mục 9.3) ngay khi
KTV mở màn hình giải trình, thay vì DVBH nhồi thêm field vào payload thông báo 1 chiều này — endpoint
`case-lookup` vốn đã dùng chung cho nhiều hệ độc lập (`Đặt mua linh kiện` và giờ cả `vipham`) nên
không cần tạo thêm 1 hợp đồng riêng.

**Lưu ý quan trọng — đây là thông báo một chiều, không có cơ chế đảm bảo/thử lại:**
- DVBH gọi bất đồng bộ (`waitUntil`, không chặn response chính của CSKH), **không đọc/kiểm tra
  response trả về**, và **không retry** nếu request lỗi/timeout/hệ vipham đang down.
- Nếu hệ vipham bỏ lỡ 1 lượt gọi (downtime, lỗi mạng...), DVBH **sẽ không gọi lại** — không có hàng
  đợi, không có cơ chế "gửi lại các thông báo đã lỡ". Nếu cần đảm bảo không bỏ sót, đội vipham nên tự
  chủ động đối soát định kỳ (ví dụ tự hỏi lại DVBH qua endpoint tra cứu case nếu cần, hoặc yêu cầu bổ
  sung 1 API tra cứu riêng — trao đổi thêm với bên vận hành DVBH nếu cần).
- Vì vậy `<VIPHAM_APP_URL>/api/nhan-vi-pham` nên trả về nhanh (không cần xử lý nặng ngay lúc nhận,
  có thể nhận rồi xử lý nền phía vipham) — nhưng dù trả lỗi hay timeout, DVBH cũng không biết và
  không xử lý gì thêm.
- Trước khi `VIPHAM_APP_URL`/`VIPHAM_APP_API_KEY` được cấu hình phía DVBH (secret, xem mục 9.3),
  DVBH **không gọi gì cả** (tự động bỏ qua, không lỗi) — tức là chiều 1 hiện tại đang **tắt** cho
  tới khi đội vipham sẵn sàng nhận và báo lại thông tin URL/key.

### 9.2. Hệ vipham gọi VÀO DVBH (trả kết quả giải trình)

```
POST https://dvbh.dichvu3t.workers.dev/api/partner/sync/giai-trinh-vi-pham
X-API-Key: <api_key_rieng_cap_cho_vipham>
Content-Type: application/json

{ "rows": [
  { "vi_pham_id": "L-000123", "nguoi_giai_trinh": "Nguyen Van A",
    "ngay_giai_trinh": "2026-09-11", "noi_dung_giai_trinh": "Do khach yeu cau doi lich, da bao CSKH truoc",
    "ghi_chu": null,
    "anh_urls": ["https://vipham.dichvu3t.workers.dev/anh/abc.jpg", "https://vipham.dichvu3t.workers.dev/anh/def.jpg"] }
] }
```

| Field | Bắt buộc | Kiểu | Ý nghĩa |
|---|---|---|---|
| `vi_pham_id` | Có | string | ID lỗi đang giải trình — **phải trùng đúng** giá trị đã nhận ở mục 9.1 (khoá nối 2 chiều). Nếu ID không tồn tại trong DVBH, dòng đó bị từ chối riêng (`VI_PHAM_NOT_FOUND`, xem bảng response), không chặn các dòng khác |
| `nguoi_giai_trinh` | Không | string, có thể null | Tên/định danh KTV đã giải trình — DVBH lưu dạng chữ tự do, không đối chiếu với danh bạ KTV nội bộ |
| `ngay_giai_trinh` | Có | string | Ngày giải trình, khuyến nghị dạng `YYYY-MM-DD` (chỉ ngày, không cần giờ) |
| `noi_dung_giai_trinh` | Không | string, có thể null | Nội dung giải trình |
| `ghi_chu` | Không | string, có thể null | Ghi chú thêm |
| `anh_urls` | Không | mảng string | URL ảnh bằng chứng, **tối đa 5 phần tử** (thừa sẽ bị cắt bớt, không báo lỗi) |

**Quan trọng — ảnh bằng chứng**: DVBH **chỉ lưu chuỗi URL** nhận được, **không tải/lưu trữ ảnh**.
Hệ vipham phải tự lưu trữ ảnh ở nơi truy cập được **công khai và lâu dài** (URL này sẽ được hiển thị
trực tiếp dưới dạng link trong màn hình chi tiết case của DVBH — nếu URL hết hạn/bị xoá phía
vipham, DVBH sẽ chỉ hiển thị link chết, không có bản sao dự phòng nào).

Tối đa **200 dòng/lần gọi** (vượt quá → `400 { "error": "TOO_MANY_ROWS" }`).

**Quan trọng — nguyên tắc gọi API này, tránh trùng lặp dữ liệu:**
- Mỗi lần gọi **luôn tạo thêm 1 dòng lịch sử giải trình MỚI** trong DVBH — endpoint này **không kiểm
  tra trùng lặp và không ghi đè** lên dòng đã gửi trước đó cho cùng `vi_pham_id`, dù nội dung giống
  hệt nhau. Dòng lịch sử này hiển thị trực tiếp trong màn hình "Chi tiết ca" (tab Vi phạm) mà
  Giám sát/QC xem để ra quyết định, nên **gọi lại nhiều lần cho cùng 1 lượt giải trình sẽ khiến DVBH
  hiển thị nhiều dòng giống hệt nhau**, gây khó đọc và có thể khiến người xem hiểu nhầm là KTV giải
  trình nhiều lần khác nhau.
- **Chỉ gọi endpoint này khi có 1 lượt giải trình thực sự mới hoặc đã chỉnh sửa nội dung** — không
  gọi định kỳ để đồng bộ lại toàn bộ trạng thái hiện có của các `vi_pham_id` đã từng gửi trước đó
  (khác với mô hình "đồng bộ toàn bộ, ghi đè" của `/sync/ktv`/`/sync/linh-kien` ở mục 8 — 2 endpoint
  đó là bảng danh mục dùng để ghi đè, còn đây là **nhật ký từng lượt giải trình**, không phải trạng
  thái hiện tại).
- Nếu KTV **chỉnh sửa/bổ sung** một giải trình đã gửi trước đó, xem đây là 1 lượt giải trình MỚI và
  gọi lại với nội dung mới — DVBH sẽ hiển thị thành 1 dòng lịch sử tiếp theo (không ghi đè dòng cũ),
  đây là hành vi có chủ đích để giữ đầy đủ lịch sử, không phải lỗi.
- Nếu cần **retry do lỗi mạng/timeout**: chỉ retry khi *chắc chắn* lần gọi trước đó chưa nhận được
  phản hồi thành công (`ok: true` trong `results[]`) — không nên retry "cho chắc" mà không kiểm tra
  kết quả lần gọi trước, vì DVBH không có cơ chế phát hiện/loại bỏ các lần gọi trùng.
- DVBH hiện **chưa** có cơ chế chống trùng ở phía nhận (có thể bổ sung sau nếu phát sinh vấn đề thực
  tế) — trách nhiệm gọi đúng 1 lần cho mỗi lượt giải trình thực sự thuộc về hệ vipham.

**Response** (HTTP 200 nếu xác thực hợp lệ — lỗi được báo theo TỪNG dòng, không chặn cả batch):
```json
{ "results": [
  { "vi_pham_id": "L-000123", "ok": true },
  { "vi_pham_id": "L-999999", "ok": false, "error": "VI_PHAM_NOT_FOUND" }
] }
```

| `error` (trong `results[]`) | Ý nghĩa |
|---|---|
| `VI_PHAM_NOT_FOUND` | `vi_pham_id` không tồn tại trong DVBH — kiểm tra lại đã dùng đúng ID nhận được ở mục 9.1 chưa |
| `INVALID_ROW` | Thiếu `vi_pham_id` hoặc `ngay_giai_trinh` |

Mã lỗi ở mức toàn request (không phải từng dòng), giống mục 4:

| HTTP status | `error` | Ý nghĩa |
|---|---|---|
| 401 | `MISSING_API_KEY` | Thiếu header `X-API-Key` |
| 401 | `INVALID_API_KEY` | Key sai hoặc đã bị thu hồi |
| 400 | `INVALID_BODY` | `rows` không phải mảng |
| 400 | `TOO_MANY_ROWS` | Gửi quá 200 dòng/lần |
| 429 | `TOO_MANY_REQUESTS_KEY` | Vượt 20 request/phút theo key — xem mục 5 |

Ví dụ gọi:
```bash
curl -s -X POST "https://dvbh.dichvu3t.workers.dev/api/partner/sync/giai-trinh-vi-pham" \
  -H "X-API-Key: <api_key_rieng_cap_cho_vipham>" \
  -H "Content-Type: application/json" \
  -d '{"rows":[{"vi_pham_id":"L-000123","ngay_giai_trinh":"2026-09-11","noi_dung_giai_trinh":"Test"}]}'
```

### 9.3. Cấp API key — cần 2 key riêng biệt, 2 chiều khác nhau

Đây là điểm dễ nhầm lẫn nhất khi tích hợp — có **2 key khác nhau, do 2 bên cấp cho nhau**, không
dùng chung, không dùng lại key của mục 8 (`/sync/ktv`/`/sync/linh-kien`):

1. **Key DVBH dùng khi gọi SANG hệ vipham** (mục 9.1): do **đội vipham tạo và cấp cho DVBH**. Bên
   vận hành DVBH sẽ cấu hình giá trị này (cùng `VIPHAM_APP_URL`) làm secret nội bộ
   (`VIPHAM_APP_API_KEY`/`VIPHAM_APP_URL`) — đội vipham chỉ cần gửi 2 giá trị này qua kênh liên lạc
   an toàn (không qua chat/email thường), không cần thao tác gì trên DVBH.
2. **Key DVBH cấp CHO hệ vipham để gọi vào `/sync/giai-trinh-vi-pham`** (mục 9.2): liên hệ bên vận
   hành DVBH để được cấp (giống cách cấp key `case-lookup` ở mục 1) — đội vipham lưu bí mật phía
   server của mình, không nhúng vào client/app di động.

## 10. Xuất dữ liệu hàng loạt theo khoảng ngày (`GET /api/partner/cases`)

Khác với `case-lookup` (tra 1 case theo ID, real-time), endpoint này dùng để **quét định kỳ** lấy
nhiều case cùng lúc theo khoảng ngày hoàn thành, trả về **1 file Excel (.xlsx)**, không phải JSON.
Dùng cùng cơ chế xác thực `X-API-Key` (mục 1), nhưng **rate-limit khác hẳn** `case-lookup` — xem
mục 10.4.

### 10.1. Request

```
GET /api/partner/cases?mode=da-dong&tu_ngay=<YYYY-MM-DD>&den_ngay=<YYYY-MM-DD>
X-API-Key: <api_key_cua_doi_tac>
```

| Tham số | Bắt buộc | Mô tả |
|---|---|---|
| `mode` | Có | `da-dong` (case đã hoàn thành trong khoảng ngày `tu_ngay`–`den_ngay`, lọc theo `Thời gian hoàn thành`) hoặc `dang-ton` (toàn bộ case **chưa** hoàn thành hiện tại — bỏ qua `tu_ngay`/`den_ngay` nếu có gửi) |
| `tu_ngay`, `den_ngay` | Có nếu `mode=da-dong` | Dạng `YYYY-MM-DD`, bao gồm cả 2 đầu mút. Khoảng ngày tối đa **31 ngày**. |

### 10.2. Response

- Thành công: HTTP 200, `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`,
  file đính kèm tên `dvbh_da_dong_<tu_ngay>_<den_ngay>.xlsx` hoặc `dvbh_dang_ton_<ngày hôm nay>.xlsx`.
- Lỗi: JSON `{ "error": "<MA_LOI>" }` (xem mục 10.3) — **không** trả file trong trường hợp lỗi.
- Nếu không có case nào khớp điều kiện: vẫn trả về file `.xlsx` hợp lệ, chỉ có dòng tiêu đề, không
  phải lỗi.

### 10.3. Cột dữ liệu trong file Excel

Mỗi dòng là 1 case, cột theo đúng thứ tự sau (đồng bộ với bộ field của `case-lookup` mục 3.4 — xem
mục đó để biết ý nghĩa/kiểu dữ liệu chi tiết từng field, ở đây chỉ liệt kê tên cột hiển thị):

`ID`, `KTV`, `Khách hàng`, `Serial sản phẩm`, `Khu vực`, `Tỉnh`, `Quận/Huyện`, `Hãng`, `Sản phẩm bảo
hành`, `Tiến độ`, `Mô tả lỗi`, `Nhóm sản phẩm`, `Nhóm yêu cầu`, `Loại yêu cầu`, `Hình thức bảo
hành`, `Ngày mua`, `Thời gian tiếp nhận`, `Thời gian hẹn xử lý`, `Thời gian hoàn thành`, `Đối tác`,
`Link CRM`, `Nội dung xử lý`, `Lưu ý lỗi linh kiện`, `Cách thức xử lý`, `Ngành`, `Loại ngành`,
`Nhóm KH`, `DT sản phẩm`, `DT linh kiện`, `DT dịch vụ`, `Lý do quá hạn`, `Ngày import`, `Ngày cập
nhật gần nhất`, `Đúng hạn`, `Nhóm xử lý 24h`, `Lý do huỷ`, `Link hình ảnh`, `Số lần giải trình`,
`Lịch sử giải trình`, `Số lần khảo sát`, `Lịch sử khảo sát`, `Số vi phạm`, `Lịch sử vi phạm` (4 cột
cuối thêm 2026-10-12, nối vào cuối nên vị trí các cột cũ không đổi).

Ghi chú riêng cho file Excel (khác cách JSON của `case-lookup` trả về):
- Các cột thời gian (`Thời gian tiếp nhận`, `Thời gian hẹn xử lý`, `Thời gian hoàn thành`, `Ngày
  import`, `Ngày cập nhật gần nhất`) được **định dạng lại** thành `dd/mm/yyyy HH:mm` (giờ VN địa
  phương, không đổi timezone) — khác định dạng `YYYY-MM-DD HH:MM:SS` thô của `case-lookup`.
- `Link hình ảnh`: nhiều URL trong cùng 1 ô, phân tách bằng ký tự xuống dòng (`\n`) trong ô Excel,
  không phải mảng JSON.
- `Số lần giải trình` / `Lịch sử giải trình`: 2 cột **tổng hợp thêm**, không phải cột gốc của
  `case_dvbh` — lấy từ bảng `giai_trinh` (không phải mục 3.3 `giaiTrinh` của `case-lookup`, tuy cùng
  nguồn dữ liệu). `Lịch sử giải trình` gộp toàn bộ các lượt giải trình thành nhiều dòng trong 1 ô,
  mỗi dòng dạng `<ngày giờ> - <lý do chậm> - <nội dung>`.
- `Số lần khảo sát` / `Lịch sử khảo sát` (thêm 2026-10-12): các cuộc gọi khảo sát CSKH (cùng nguồn
  `khaoSat` của `case-lookup`, mục 3.3.2), cũ trước mới sau, mỗi dòng
  `<ngày giờ> - <loại khảo sát> - <kết quả cuộc gọi> - <diễn giải>`.
- `Số vi phạm` / `Lịch sử vi phạm` (thêm 2026-10-12): các vi phạm của case (cùng nguồn `viPham`), mỗi vi
  phạm 1 dòng `<ngày ghi nhận> - <loại lỗi> - <kết quả cấp 1> - <trạng thái>` (trạng thái:
  `Chua danh gia cap 1` / `Cho QC` / `Xac nhan loi` / `Bo loi`), các lượt giải trình vi phạm nằm ngay
  bên dưới dạng `  + Giải trình <ngày giờ>: <nội dung>`.

### 10.4. Rate limit — khác `case-lookup`

Endpoint này thiết kế cho **quét định kỳ**, không phải tra cứu thời gian thực, nên giới hạn chặt
hơn nhiều và tính khác `case-lookup` (mục 5):

- Tối đa **1000 lần gọi/ngày** (theo ngày lịch Việt Nam) cho mỗi API key.
- Tối thiểu **60 giây** giữa 2 lần gọi liên tiếp (cùng key).
- Tối đa **31 ngày** trong 1 khoảng `tu_ngay`–`den_ngay`.
- Tối đa **20.000 dòng** kết quả cho 1 lần gọi (vượt quá → lỗi, xem mục 10.5) — nếu khoảng ngày cần
  lấy vượt quá giới hạn này, chia nhỏ thành nhiều lần gọi với khoảng ngày hẹp hơn.

### 10.5. Mã lỗi riêng của `/cases`

| HTTP status | `error` | Ý nghĩa |
|---|---|---|
| 400 | `INVALID_MODE` | `mode` không phải `da-dong`/`dang-ton` |
| 400 | `INVALID_DATE_RANGE` | Thiếu/sai định dạng `tu_ngay`/`den_ngay`, hoặc `tu_ngay` sau `den_ngay` |
| 400 | `RANGE_TOO_LARGE` | Khoảng ngày vượt quá 31 ngày |
| 400 | `TOO_MANY_ROWS` | Kết quả vượt quá 20.000 dòng — chia nhỏ khoảng ngày rồi gọi lại |
| 429 | `DAILY_LIMIT_EXCEEDED` | Đã gọi 1000 lần trong ngày (giờ VN) cho key này |
| 429 | `MIN_INTERVAL_NOT_MET` | Gọi lại trước khi đủ 60 giây từ lần gọi thành công gần nhất |

Ngoài ra vẫn áp dụng `MISSING_API_KEY`/`INVALID_API_KEY`/`TOO_MANY_REQUESTS_IP` như mục 4 (lỗi xác
thực chung cho toàn bộ router `/api/partner`).

### 10.6. Ví dụ gọi API

```bash
curl -s "https://dvbh.dichvu3t.workers.dev/api/partner/cases?mode=da-dong&tu_ngay=2026-09-01&den_ngay=2026-09-20" \
  -H "X-API-Key: <api_key_cua_doi_tac>" \
  -o dvbh_export.xlsx
```

## 11. Danh sách ca tồn cần cảnh báo (`GET /api/partner/danh-sach-ton`) — thêm 2026-10-02

Trả JSON (không phải Excel) 1 trong 2 danh sách, chọn bằng tham số `loai`:

| `loai` | Danh sách | Thời điểm số liệu |
|---|---|---|
| `canh-bao-ceo` | Đúng danh sách thẻ **"Cảnh báo tồn · Cấp 2 (CEO)"** ở module Quản lý tồn — 5 nhóm: `ton_tren_20_ngay` (tồn >20 ngày), `vip_svip_tu_4_ngay` (KH VIP/S.VIP tồn ≥4 ngày — đổi từ `vip_svip_tu_7_ngay` ≥7 ngày ngày 2026-11-06), `loc_tong_tu_5_ngay` (Lọc tổng tồn ≥5 ngày), `tranh_chap_tu_5_ngay` (tranh chấp/KN chưa đóng ≥5 ngày), `luong_doi_tra_tu_10_ngay` (luồng đổi trả chưa kết thúc, ca đổi chưa hoàn thành, ≥10 ngày từ lúc phát sinh mail — thêm 2026-10-12) | **Chốt 07:40 giờ VN** mỗi ngày (cùng nguồn UI + ảnh Telegram; trước 2026-11-07 là 08:00) — gọi lại trong ngày ra cùng danh sách. Ca đã đóng/huỷ sau giờ chốt vẫn còn trong danh sách, xem `con_ton` / `da_huy`. |
| `nskx-ton-3-ngay` | Ca **đang tồn** của đối tác NSKX có tuổi tồn ≥ 3 ngày (cùng nghĩa bộ lọc "Tồn trên 3 ngày" + Đối tác NSKX ở Quản lý tồn) | Tính **tại thời điểm gọi** (`chot_luc = null`) |

Tuổi tồn = số ngày từ `thoi_gian_cskh_tiep_nhan` đến 00:00 hôm nay (giờ VN) — cùng công thức toàn hệ thống.

### 11.0. Lịch sử thay đổi (đối tác cần đối chiếu)

| Ngày | Thay đổi | Ảnh hưởng phía đối tác |
|---|---|---|
| 2026-10-12 | Thêm nhóm `luong_doi_tra_tu_10_ngay` + field `luong_doi_tra` | Mảng `tong_hop` có 5 phần tử (trước là 4) |
| 2026-10-22 | `con_ton` tính theo nhóm; thêm `ca_con_ton` | Lọc theo `con_ton` không còn mất 2 nhóm tranh chấp / luồng đổi trả |
| **2026-11-06** | **Đổi mã nhóm `vip_svip_tu_7_ngay` → `vip_svip_tu_4_ngay`** (ngưỡng VIP/S.VIP từ ≥7 ngày xuống ≥4 ngày) | **Đối tác map cứng mã nhóm phải đổi sang mã mới** — mã cũ không còn xuất hiện trong `tong_hop[].ma` lẫn `cases[].nhom`. Nên xử lý mã nhóm lạ một cách mềm (vẫn hiện ca, nhóm hiển thị theo `tong_hop[].ten`) thay vì bỏ qua cả danh sách |
| 2026-11-07 | Giờ chốt chuyển từ 08:00 sang **07:30 (dữ liệu VN) / 07:40 (toàn bộ các nước — nguồn của API này)** | `chot_luc` có dạng `YYYY-MM-DD 07:4x:xx`. Gọi trước giờ chốt: danh sách là số tạm tính, có thể khác bản chốt. Field `mo_ta` vẫn giữ chữ "chốt 08:00" (không đổi để tránh làm hỏng đối tác so chuỗi) |

API trả **tất cả các nước** (VN + ID…) trong cùng 1 danh sách, không lọc theo quốc gia.

### 11.1. Request

```bash
curl -s "https://dvbh.dichvu3t.workers.dev/api/partner/danh-sach-ton?loai=canh-bao-ceo" -H "X-API-Key: <api_key_cua_doi_tac>"
curl -s "https://dvbh.dichvu3t.workers.dev/api/partner/danh-sach-ton?loai=nskx-ton-3-ngay" -H "X-API-Key: <api_key_cua_doi_tac>"
```

### 11.2. Response (200)

```json
{
  "loai": "canh-bao-ceo",
  "mo_ta": "Cảnh báo tồn cấp 2 (CEO) — chốt 08:00 hằng ngày",
  "thoi_diem_lay": "2026-10-02 10:30:40",
  "chot_luc": "2026-10-02 07:41:05",
  "tong_hop": [
    { "ma": "ton_tren_20_ngay", "ten": "Tồn >20 ngày", "so_ca": 120 },
    { "ma": "vip_svip_tu_4_ngay", "ten": "VIP/S.VIP tồn ≥4 ngày", "so_ca": 4 },
    { "ma": "loc_tong_tu_5_ngay", "ten": "Lọc tổng tồn ≥5 ngày", "so_ca": 15 },
    { "ma": "tranh_chap_tu_5_ngay", "ten": "Tranh chấp/KN ≥5 ngày", "so_ca": 1 },
    { "ma": "luong_doi_tra_tu_10_ngay", "ten": "Luồng đổi trả tồn ≥10 ngày", "so_ca": 0 }
  ],
  "so_ca": 131,
  "cases": [
    {
      "id": "1104980", "khu_vuc": "...", "tinh": "...", "quan_huyen": "...", "ky_thuat_vien": "...",
      "khach_hang": "...", "nhom_kh": "...", "doi_tac": "...", "hang": "...", "nhom_san_pham": "...",
      "san_pham_bao_hanh": "...", "seri_san_pham": "...", "mo_ta_loi": "...", "nhom_yeu_cau": "...",
      "loai_yeu_cau": "...", "tien_do_hoan_thanh": "...", "thoi_gian_cskh_tiep_nhan": "2026-04-01",
      "thoi_gian_hen_xu_ly": "2026-05-17", "thoi_gian_hoan_thanh": null, "noi_dung_xu_ly": "...",
      "link_crm": "https://...",
      "tuoi_ton": 184,
      "con_ton": true,
      "ca_con_ton": true,
      "da_huy": false,
      "giai_trinh_gan_nhat": { "ly_do_cham": "...", "noi_dung": "...", "nguoi_giai_trinh": "...", "ngay_giai_trinh": "..." },
      "tranh_chap": { "trang_thai": "CSKH dang xu ly", "ngay_tao": "...", "tuoi_ngay": 6 },
      "luong_doi_tra": null,
      "nhom": ["ton_tren_20_ngay", "loc_tong_tu_5_ngay"]
    }
  ]
}
```

- 1 ca có thể thuộc nhiều nhóm → xuất hiện **1 lần** trong `cases`, mảng `nhom` liệt kê các nhóm. Vì vậy
  `so_ca` (số ca không trùng) có thể nhỏ hơn tổng `tong_hop[].so_ca`. Field `nhom` chỉ có ở `canh-bao-ceo`.
- `giai_trinh_gan_nhat` / `tranh_chap` = `null` nếu ca chưa có. `cases` sắp xếp theo `tuoi_ton` giảm dần.
- `con_ton` = ca **còn cần xử lý** tại thời điểm gọi, tính theo nhóm ca thuộc về (sửa 2026-10-22): ca gốc còn mở,
  HOẶC (nhóm `tranh_chap_tu_5_ngay`) tranh chấp chưa đóng, HOẶC (nhóm `luong_doi_tra_tu_10_ngay`) luồng đổi trả còn
  tồn. Hai nhóm này là ca **đã hoàn thành** (tranh chấp / đổi máy phát sinh sau khi đóng ca) — trước đây `con_ton`
  chỉ xét ca gốc nên luôn `false`, lọc theo `con_ton` sẽ mất cả 2 nhóm. `ca_con_ton` = nghĩa cũ (ca gốc chưa hoàn
  thành, chưa huỷ, chưa lưu trữ).
- `luong_doi_tra` (chỉ ca thuộc nhóm `luong_doi_tra_tu_10_ngay`, còn lại `null`): `con_ton` (true / false = đã kết thúc
  hoặc ca đổi đã hoàn thành sau giờ chốt / null = không lấy được hệ Theo dõi đổi máy, kèm `loi`), `trang_thai` (bước hiện
  tại: `phat_sinh` / `tiep_nhan` / `cho_duyet` / `da_duyet` / `giao_xu_ly` / `da_len_so` / `da_len_do`), `tuoi_ngay`
  (ngày từ lúc phát sinh mail), `phat_sinh_luc`, `mail_gan_nhat` (ISO UTC).
- `da_huy` = ca đã bị Admin huỷ bỏ. Với `canh-bao-ceo`, ca đã đóng hoặc bị huỷ **sau giờ chốt** vẫn giữ trong `cases` (`con_ton: false`,
  ca huỷ thì `da_huy: true`) để `so_ca` luôn khớp số đã chốt ở `tong_hop`.
- Không trả các cột doanh thu (`dt_*`).

### 11.3. Mã lỗi & rate limit

| HTTP | `error` | Ý nghĩa |
|---|---|---|
| 400 | `INVALID_LOAI` | `loai` thiếu/sai — body kèm `loai_hop_le` |
| 401 | `MISSING_API_KEY` / `INVALID_API_KEY` | như mục 4 |
| 429 | `TOO_MANY_REQUESTS_KEY` | Quá **30 request/phút/key** |

Không giới hạn số lần/ngày. Khuyến nghị: `canh-bao-ceo` kéo 1 lần sau **07:50** mỗi ngày (vẫn có thể kéo lại sau 08:05 như cũ — cùng kết quả); `nskx-ton-3-ngay` 15–60 phút/lần.

## 12. Danh sách ca thiếu linh kiện đang tồn (`GET /api/partner/thieu-linh-kien`) — thêm 2026-10-16

Trả JSON đúng danh sách **"Ca thiếu linh kiện › Danh sách chi tiết" (đang tồn)** trên DVBH: ca chưa hoàn thành có **giải
trình gần nhất** thuộc nhóm lý do "thiếu linh kiện" (cài đặt Lý do tồn, cột "Thuộc thiếu linh kiện"). Tính **tại thời điểm
gọi**. Ca đã đóng không có trong API này. Khác menu: API **không ẩn** các khu vực bị ẩn khỏi báo cáo nội bộ (quy ước chung
của API đối tác, xem đầu tài liệu).

### 12.1. Request

| Tham số | Bắt buộc | Ý nghĩa |
|---|---|---|
| `page` | không | Trang, mặc định 1 |
| `pageSize` | không | Số dòng/trang, mặc định 500, tối đa 1000 |
| `khu_vuc` | không | Lọc khu vực (giá trị đúng như cột `khu_vuc`, nhiều giá trị cách nhau dấu phẩy) |
| `doi_tac` | không | Lọc đối tác (đúng giá trị cột `doi_tac`) |
| `ma_lk` | không | Chỉ ca đang báo thiếu đúng mã linh kiện này |
| `tuoi_tu` / `tuoi_den` | không | Khoảng tuổi tồn (ngày) |
| `id` | không | Tìm theo một phần ID ca hoặc serial |

```bash
curl -s "https://dvbh.dichvu3t.workers.dev/api/partner/thieu-linh-kien?pageSize=1000" -H "X-API-Key: <api_key_cua_doi_tac>"
curl -s "https://dvbh.dichvu3t.workers.dev/api/partner/thieu-linh-kien?ma_lk=040-079" -H "X-API-Key: <api_key_cua_doi_tac>"
```

### 12.2. Response (200)

```json
{
  "generated_at": "2026-10-16 09:30:00",
  "page": 1,
  "pageSize": 500,
  "total": 312,
  "rows": [
    {
      "id": "1290001", "khach_hang": "...", "seri_san_pham": "...", "khu_vuc": "...",
      "tinh": "...", "quan_huyen": "...", "tinh_moi": null, "xa_moi": null,
      "ky_thuat_vien": "(abc.mn) Trạm ...", "ktv_trien_khai": null,
      "doi_tac": "...", "nhom_kh": "...", "hang": "...", "nhom_san_pham": "...", "san_pham_bao_hanh": "...",
      "nhom_yeu_cau": "...", "loai_yeu_cau": "...", "tien_do_hoan_thanh": "...",
      "thoi_gian_cskh_tiep_nhan": "2026-09-01 10:00:00", "thoi_gian_hen_xu_ly": "...", "link_crm": "https://...",
      "tuoi_ton": 45,
      "ly_do_cham": "Thiếu linh kiện do công ty",
      "ma_linh_kien_thieu": "040-079",
      "ten_linh_kien_thieu": "LK-BT-12 Bo hiển thị điều khiển 389i (040-079)",
      "ngay_yeu_cau_co_hang": null,
      "ngay_du_kien_hoan_thanh": "2026-10-20"
    }
  ]
}
```

- Sắp xếp: ca KH VIP/S.VIP trước, rồi tuổi tồn giảm dần (giống menu). `total` = tổng số ca khớp bộ lọc → lặp `page` đến hết.
- `ly_do_cham`, `ma_linh_kien_thieu`, `ngay_yeu_cau_co_hang`, `ngay_du_kien_hoan_thanh` lấy từ **giải trình gần nhất**.
  `ten_linh_kien_thieu` = `null` nếu mã không có trong danh mục linh kiện.
- Địa chỉ: `tinh`/`quan_huyen` = địa chỉ cũ; `tinh_moi`/`xa_moi` = địa chỉ mới (chỉ ca Odoo). `ktv_trien_khai` = KTV thực
  tế xử lý khi trạm có nhiều người (null = chính `ky_thuat_vien`).
- Không trả các cột doanh thu (`dt_*`).

### 12.3. Mã lỗi & rate limit

| HTTP | `error` | Ý nghĩa |
|---|---|---|
| 401 | `MISSING_API_KEY` / `INVALID_API_KEY` | như mục 4 |
| 429 | `TOO_MANY_REQUESTS_KEY` | Quá **30 request/phút/key** |

Không giới hạn số lần/ngày. Khuyến nghị kéo 15–60 phút/lần.


## 13. Nhận PO đặt hàng từ app "EO Mua hàng" (`POST /api/partner/sync/po-dat-hang`) — thêm 2026-10-20

Chiều **ghi** (giống mục 8). Bên gọi: Worker `muahang` (app EO Mua hàng) qua Service Binding, key riêng trong
`partner_api_keys` (tên đối tác `muahang`). App đó tự gửi sau mỗi thay đổi ảnh hưởng PO, chỉ các dòng có thay đổi
(`che_do: "delta"`), Admin bên đó có nút gửi lại toàn bộ (`"full"`).

```
POST /api/partner/sync/po-dat-hang
X-API-Key: <key>
{ "nguon": "muahang", "che_do": "delta" | "full", "thoi_diem": "2026-10-20 10:15:00", "rows": [ PoRow, ... ] }   // tối đa 2000 dòng
→ 200 { "received": n, "changed": m }   |  400 INVALID_BODY / TOO_MANY_ROWS / MISSING_ID_DAT_LK  |  401  |  429 (20 req/phút/key)
```

`PoRow` (1 dòng linh kiện trên EO; khóa `id_dat_lk` = `LK-…` dòng cũ hoặc `EOI-<id>` dòng tạo trên app mới): `eo_item_id`,
`eo_id`, `eo_code`, `ma_phe_duyet`, `link`, `trang_thai_eo`, `nguoi_duyet_cuoi`, `ngay_ban_hanh`, `loai_hinh`, `ly_do_ps`,
`phan_loai`, `id_crm` (mã ca, tuỳ chọn), `id_dat_hang`, `ghi_chu`, `kho`, `doi_tac`, `ma_lk`, `ma_lk_goc` (mã trước khi thay
mã tương đương), `ten_lk`, `sl_dat`, `sl_nhap_amis`, `sl_doi_chieu_sai_thua`, `sl_con_thieu`, `trang_thai` (cột "Tất cả"),
`trang_thai_gon` (Đang xử lý / Kết thúc), `canh_bao`, `toc_do_hang_ve`, `thoi_gian_xu_ly`, `so_lan_doi_ngay`,
`ngay_du_kien_lan_dau`, `ngay_du_kien_gan_nhat`, `ngay_ve_theo_eo`, `ngay_ve_dung_kho`, `ngay_ve_toan_quoc` (YYYY-MM-DD),
`ngay_tao`, `ngay_cap_nhat` (giờ VN), `ke_hoach[]` `{loai NGAY|TUAN, ngay, tuan, sl, ngay_nm_cam_ket, ghi_chu}`,
`phieu_nhap[]` `{so_ct, ngay, kho, sl}`. Lưu nguyên JSON (`po_dat_hang_eo.payload`), upsert theo `id_dat_lk`, dòng không
đổi nội dung thì không ghi.

## 14. Thống kê công việc theo KTV (`GET /api/partner/thong-ke-ktv`) — thêm 2026-10-26

Bên gọi: hệ "Giải trình vi phạm" (`vipham`) qua Service Binding, dùng lại key `case-lookup` đã cấp. Trả **số đếm đã tổng
hợp theo tháng cho từng KTV** (không có dữ liệu khách hàng), dùng cho tab "Báo cáo nhanh" của KTV bên vipham.

```
GET /api/partner/thong-ke-ktv?thang=2026-10[&ma_ktv=anhln.dvkh]
X-API-Key: <key>
→ 200 { "thang", "tinh_luc", "rows": [ Row, ... ] }   |  400 INVALID_THANG  |  401  |  429 (30 req/phút/key)
```

`ma_ktv` bỏ trống = tất cả KTV có số liệu trong tháng; không khớp KTV nào → `rows: []`. KTV = mã trong tiền tố `(mã) Tên`
của `ky_thuat_vien` (cùng cột DVBH gửi sang vipham khi báo nghi ngờ, mục 9.1); ca không có tiền tố bị bỏ qua.

Định nghĩa **giống dashboard Tổng quát** (số 2 hệ khớp nhau). Ca hủy không tính. Tháng KPI theo **ngày hoàn thành**,
riêng 2 field tiếp nhận theo **ngày CSKH tiếp nhận**:

| Field | Ý nghĩa |
|---|---|
| `tong_ca_tiep_nhan` / `ca_tiep_nhan_con_ton` | Ca CSKH tiếp nhận trong tháng / trong số đó còn chưa hoàn thành |
| `ca_dong` | Ca đóng trong tháng (`Hoàn thành XLSC` + `Không hoàn thành XLSC`) |
| `ca_hoan_thanh` / `ca_khong_hoan_thanh` | `Hoàn thành XLSC` tính KPI / `Không hoàn thành XLSC` |
| `ca_dung_han` / `ca_tinh_sla` | SLA: `dung_han = 'Đúng hạn'` / có `dung_han` (chỉ ca tính KPI) |
| `ca_dung_han_moi` / `ca_tinh_sla_moi` | SLA mới (không loại trừ, từ 2026-11-20): giờ tiếp nhận → đóng ca so với mốc SLA Odoo; ca không có mốc dùng `dung_han` cũ (chỉ ca tính KPI). Có ý nghĩa từ tháng 11/2026 |
| `ca_duoi_24h` / `ca_tinh_24h` | `xu_ly_24h_bucket = '0. Dưới 24h'` / có bucket (chỉ ca tính KPI) |
| `phan_bo_24h` | `{ "<nhóm xu_ly_24h_bucket>": số ca }` đúng nhãn DVBH |
| `thoi_gian_xu_ly_tb_gio` | Trung bình `so_gio_xu_ly` (giờ) trên ca tính KPI, bỏ giá trị ngoài [0, 8760); `null` nếu không có |
| `nghi_ngo` | `{ loi_120p, hen_qua_24h, lo_ke_hoach, kh_hen_lai, tong }` — tổng các cờ nghi ngờ trên ca đóng trong tháng |
| `vi_pham_da_khao_sat` / `vi_pham_xac_nhan` | Lượt nghi ngờ đã có kết quả gọi / đã xác nhận lỗi (giống `daKhaoSat`/`xacNhan` dashboard) |

Tính 1 lần cho cả tháng rồi cache (`lib/thongKeKtv.ts`, domain `cases`): số mới sau mỗi đợt import CRM; riêng 2 field
`vi_pham_*` có thể chậm tới đợt import kế tiếp. Bên gọi nên tự cache (vipham cache 1 giờ).

## 15. Dữ liệu ca cho Google Sheet (`GET /api/partner/google-sheet-ca`) — thêm 2026-10-29

Bên gọi: Google Sheet (Apps Script `scripts/google-sheet-ca.gs` trong repo DVBH) tự kéo 1 lần/ngày + nút "Làm mới ngay",
ghi vào sheet **theo ID** (trùng ID thì cập nhật, ID mới thêm cuối, không xóa dòng). Key cấp riêng ở Cài đặt → API đối tác.

```
GET /api/partner/google-sheet-ca?khu_vuc=<kv1>,<kv2>,...&so_ngay=3&page=1&pageSize=2000
X-API-Key: <key>
→ 200 { "generated_at", "tu_ngay_hoan_thanh", "page", "pageSize", "total", "columns": [28 tiêu đề], "rows": [[...28 giá trị]] }
  | 401 | 429 (30 req/phút/key)
```

Tập ca = **đang tồn** + **hoàn thành từ (hôm nay giờ VN − `so_ngay`)** (mặc định 3, tối đa 31); ca hủy/đã lưu trữ không có.
`khu_vuc` bỏ trống = mọi khu vực. `columns` đúng 28 cột/thứ tự file mẫu (= tiêu đề file xuất CRM): ID … TBP (= khu vực),
"Bỏ trống" (luôn rỗng), "ĐÚNG SLA" (= `dung_han`), "Kỹ thuật viên" = KTV phụ trách (`ktv_trien_khai`) nếu có,
không thì Trạm phụ trách (`ky_thuat_vien`) — từ 2026-11-05; "Độ ưu tiên" = `muc_do` (chỉ ca Odoo có). Thời gian dạng
`YYYY-MM-DD HH:MM:SS` giờ VN. Sắp theo ID, phân trang (`pageSize` tối đa 5000).

## 16. Cổng trả số cho App Mục tiêu (`GET /api/partner/muc-tieu/bao-hanh`) — thêm 2026-12-06

App Mục tiêu chỉ đọc. Khoá riêng "App Mục tiêu": header `X-API-Key` (bản gốc trong kho `etx87-khoa`, tên `dvbh__MUC_TIEU_API_KEY`; App Tiếp nhận
phản ánh dùng CÙNG khoá). Sai / thiếu khoá → 401. Chỉ số đếm, không số điện thoại, địa chỉ hay chi tiết ca.

```
GET https://dvbh.dichvu3t.workers.dev/api/partner/muc-tieu/bao-hanh?tu=2026-11-01&den=2026-11-30
GET https://dvbh.dichvu3t.workers.dev/api/partner/muc-tieu/bao-hanh?tu=2026-11-01&den=2026-11-30&dinh_dang=day_du   (mẫu chi tiết)
GET https://tiepnhan.dichvu3t.workers.dev/api/partner/muc-tieu/phan-anh?tu=2026-11-01&den=2026-11-30
```

- `tu` / `den` (YYYY-MM-DD, tính cả 2 đầu, tối đa 366 ngày); bỏ trống = từ ngày 1 tháng của hôm qua đến hôm qua. Số **chốt 0h mỗi đêm** (tính lại cả tháng).
  `chot_luc`, `so_lieu_den_het_ngay` cho biết lần chốt gần nhất. Kết quả bảo hành giữ đệm 5 phút.
- **bao-hanh** trả `kpi[]` `{ vung, nganh, nhan, ca_dong, sla_dat, sla_tinh, d24_dat, d24_tinh, rtat_tong_gio, rtat_so_ca }`,
  `hen_120[]` `{ vung, nhan, tiep_nhan, ktv_chu_dong, da_goi_hen }`, `ktv_chu_dong[]` `{ ma_ktv, ten, loai, vung, nhan, tiep_nhan, ktv_chu_dong }`, `dinh_nghia`.
  Vùng = MB1…MN3, B2B MB / MN, KDDV, SCVP MB / MN. Nhãn B2B / KRF; ngành Lọc tổng / Lọc nước / Điện lạnh / Gia dụng lớn / Gia dụng nhỏ / Năng lượng / Khác.
- **phan-anh** trả `hoan_thanh_48h`, `giao_viec_30_phut` = `{ dat, tong }`; `svip_duoc_khao_sat` = null (app chưa lưu khảo sát).
- **Từ v1.733 bao-hanh mặc định trả mẫu App Mục tiêu**: `tinh_luc` ISO 8601 (+07:00), `h24_dat` / `h24_tinh`, `chu_dong` (hen_120 và ktv_chu_dong).
  Mã ngành `loc_tong`, `loc_nuoc`, `dien_lanh`, `gia_dung_lon`, `gia_dung_nho`, `nang_luong`, `khac`. Vùng `MB1…MN3`, `B2B-MB`, `B2B-MN`, `KDDV`,
  còn lại gộp `KHAC`. Loại KTV `KTV` / `CTV` / `Tram`. Thêm `dinh_dang=day_du` để lấy mẫu chi tiết ở trên (tên tiếng Việt, `d24_*`, `ktv_chu_dong`).
  `dinh_dang` khác hoặc ngày không có thật → 400.
- **Khối `ton[]`** (v1.781, đổi nguồn v1.783) `{ vung, nhan, ton_7_ngay, ton_cap_ceo, dang_mo }` — số chốt 08:00 sáng ngày `den` của Quản lý tồn
  (cùng bảng web hiển thị), `null` nếu ngày đó chưa có chốt (ghi từ 12/12/2026). Định nghĩa ở `dinh_nghia.ton`.
- **Khối `svip_nskx[]`** (v1.803, chỉ số NSKX-MK2027-23) — mỗi dòng 1 ngày hoàn thành:
  `{ ngay, khu_vuc, tinh, ktv, loai, khung_tiep_nhan, tong, dat, g_duoi_4, g_4_6, g_6_8, g_8_12, g_12_24, g_tren_24, tong_gio }`.
  Ca NSKX (định nghĩa QL NSKX, chỉ VN), tính KPI, đã hoàn thành; `loai` = `svip` | `vip`; `khung_tiep_nhan` = `truoc_16h` | `tu_16h`; giờ xử lý = giờ lịch
  liên tục CSKH tiếp nhận → hoàn thành; `dat` = SVIP < 6 giờ, VIP < 24 giờ; `khu_vuc` tên ngắn (MB1…MN3…). Định nghĩa ở `dinh_nghia.svip_nskx`.
- **phan-anh (App Khiếu nại v1.101)** trả thêm khoá đúng mẫu: `tinh_luc`, `giao_viec_30p`, `svip_khao_sat` (null) — khoá cũ vẫn giữ.

## 17. Ca DVBH cho app "Mua doanh thu DVBH" (`GET /api/partner/mua-lk/ca`) — thêm 2026-12-14

App "Mua doanh thu DVBH" (`muadoanhthudvbh`) chỉ đọc, gọi qua Service Binding. Khoá riêng: header `X-API-Key` (bản gốc trong kho `etx87-khoa`,
tên `dvbh__MUA_LK_API_KEY`; secret Worker `MUA_LK_API_KEY`). Thiếu khoá → 401 `MISSING_API_KEY`, sai → 401 `INVALID_API_KEY`,
Worker chưa đặt secret → 503 `CHUA_CAU_HINH`.

```
GET https://dvbh.dichvu3t.workers.dev/api/partner/mua-lk/ca?tu=2026-11-26&den=2026-12-25&page=1&pageSize=5000
```

- `tu` / `den` (YYYY-MM-DD, tính cả 2 đầu) **bắt buộc**, tối đa 31 ngày; ngày không có thật → 400 `INVALID_NGAY`, `tu` > `den` → 400 `TU_SAU_DEN`,
  quá 31 ngày → 400 `KHOANG_QUA_DAI`. `pageSize` mặc định và tối đa 5000. Sắp theo `id`. Đọc sống, không đệm.
- Lấy ca có `thoi_gian_hoan_thanh` (giờ VN) trong [`tu` 00:00:00, `den` 23:59:59]; **bỏ ca huỷ và ca lưu trữ** (ca hoàn thành quá 3 tháng được
  lưu trữ ngày 1 hằng tháng — kỳ cũ hơn ~3 tháng không kéo lại được).
- **Chỉ ca Việt Nam** (`quoc_gia = VN`, từ v1.795 — chủ hệ thống: "bỏ qua nguồn PHI"): ca Philippines / nước khác không trả về, nên `nhom_ca` chỉ còn `B2B` / `ĐMX` / `KRF`.
- Trả `{ total, page, pageSize, tu, den, rows: [...] }`, mỗi dòng:

| Trường | Ý nghĩa |
|---|---|
| `id` | Mã ca |
| `ktv` | Cột "Kỹ thuật viên" gốc CRM, dạng "(mã) Tên" (Trạm / tài khoản nhận ca) |
| `ktv_hien_thi` | "KTV hiển thị" (KTV cấp 2 [mã trạm]) — chỉ tham khảo |
| `khu_vuc`, `tinh`, `quan_huyen` | Như trên ca |
| `thoi_gian_tiep_nhan` | Thời gian CSKH tiếp nhận |
| `thoi_gian_hoan_thanh` | `YYYY-MM-DD HH:MM:SS` giờ VN |
| `dt_san_pham`, `dt_linh_kien`, `dt_dich_vu` | Doanh thu đã gồm số sửa ở "Sửa DT · HĐ · BH" |
| `mo_ta_loi` | Mô tả lỗi (cột "Mô tả lỗi" như `/api/partner/cases`), chuỗi; `null` khi trống |
| `nhom_yeu_cau` | Nhóm yêu cầu, chuỗi; `null` khi trống |
| `loai_yeu_cau` | Loại yêu cầu, chuỗi; `null` khi trống |
| `nhom_ca` | `B2B` / `ĐMX` / `KRF` / `Nước khác` (luật nhóm ca chung) |
| `xuat_hoa_don` | 1/0: GS đánh dấu tay nếu có; không thì 1 khi ca có đơn hoá đơn từ app linh kiện chưa huỷ (không tính HĐ xuất cho Trạm) |

### 17.1 Nhận DS sửa doanh thu từ app "Mua doanh thu DVBH" (`POST /api/partner/mua-lk/sua-dt`) — thêm 2026-12-19

Cùng khoá `X-API-Key` với mục 17. App Mua LK gửi các ca đã sửa doanh thu ở màn "Ca DT có vấn đề"; DVBH **ghi thẳng** vào doanh thu ca
(giống import Excel ở "Sửa DT · HĐ · BH", nguồn "App Mua LK", khôi phục theo CRM được).

```
POST https://dvbh.dichvu3t.workers.dev/api/partner/mua-lk/sua-dt
{ "rows": [ { "id": "SC2612...", "dt_san_pham": 0, "dt_linh_kien": 800000, "dt_dich_vu": 0,
              "goc_san_pham": 0, "goc_linh_kien": 922000, "goc_dich_vu": 0, "ly_do": "Mua LK: ...", "nguoi": "email người sửa" } ] }
```

- Tối đa 2.000 dòng / lần (quá → 400 `TOO_MANY_ROWS`); `rows` rỗng → 400 `INVALID_BODY`. Mã ca bỏ khoảng trắng + viết hoa.
- `dt_*` bắt buộc là số ≥ 0 (thiếu = 0). `goc_*` tuỳ chọn: có mà DT hiện tại trên DVBH khác → **không ghi** (có người vừa sửa bên DVBH).
- Trả `{ da_ghi: [id], khong_doi: [id], khong_tim_thay: [id], lech_goc: [{ id, hien_tai: [sp, lk, dv] }], loi: [{ id, loi }] }`. Gửi lại cùng số → `khong_doi`.
