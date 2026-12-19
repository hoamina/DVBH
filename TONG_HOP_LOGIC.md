# Tổng hợp logic — Hệ DVBH (Quản lý giải trình tồn DVBH, Worker `dvbh`)

> Mô tả logic **đang chạy thật** (theo code + `CLAUDE.md`, `HANDOFF.md`, `SRS_tong_hop.md` tới 17/11/2026). Yêu cầu đã chốt và lịch sử
> thiết kế: `SRS_tong_hop.md`; nhật ký: `nhat_ky_lam_viec.md`; chi tiết kỹ thuật (D1, R2, cron, giới hạn): `CLAUDE.md`. File này là bản
> tóm tắt nghiệp vụ để nắm nhanh — logic đổi thì sửa đè đúng mục. Không ghi tài khoản, mật khẩu, khoá.

## 1. Hệ thống là gì

- Quản lý **ca dịch vụ bảo hành (DVBH)** nhập từ CRM / Odoo: SLA, ca tồn và giải trình tồn, khảo sát CSKH & chốt vi phạm, doanh thu,
  ca lặp, nạp gas, tranh chấp, thiếu linh kiện, báo cáo NSKX…
- 1 Worker (Hono) phục vụ API + React build; D1 là CSDL duy nhất; R2 cho ảnh chụp JSON lớn chỉ-đọc (ca đã đóng theo ngày); Cron Triggers.
  Google OAuth tự triển khai, tài khoản mới chờ Admin duyệt + gán vai trò / khu vực. Đa ngôn ngữ VI / EN / ID, đa quốc gia (VN, ID…).
  File Excel tải về (v1.682): tiêu đề cột VÀ giá trị lựa chọn hệ thống (lý do tồn / quá hạn / giải trình, trạng thái CRM… — cùng bản dịch `gt()` của màn hình,
  ô ghép "A; B" dịch từng phần) theo ngôn ngữ người tải; chữ tự do / tên / mã giữ nguyên. Giữ tiếng Việt: Mẫu tính lương, Mẫu tính báo cáo, 52 cột mẫu Form tồn,
  file mẫu để điền rồi tải lên lại (Loại trừ khảo sát, Sửa DT · HĐ · BH).
  **KTV triển khai trống (v1.801):** mọi file tải về có cột "KTV triển khai" (danh sách ca, file Chất lượng TG cột "Người triển khai") — ô trống thì ghi
  tên tài khoản trạm ("Trạm triển khai", `ky_thuat_vien`) (`ktvTrienKhaiXuat`, `lib/ktvHienThi.ts`). Chỉ khi ghi file; màn hình / dữ liệu không đổi.
  Từ v1.724 MỌI file Excel tải về đi qua 1 điểm ghi (`ghiFileExcel`): (1) dịch mọi ô chữ có trong từ điển / bản dịch lựa chọn theo ngôn ngữ đang
  chọn (kể cả 3 file BC KPIs tháng; nhãn đánh số "1. Dưới 4h" dịch phần sau số); (2) sheet chưa tự tô thì tô kiểu báo cáo: dòng tiêu đề nền xanh
  chữ trắng đậm xuống dòng, viền mọi ô, dòng xen kẽ xám nhạt, dòng "Tổng…" đậm nền xanh nhạt, độ rộng cột theo nội dung, lọc trên tiêu đề.
  File rất lớn (> 400 nghìn ô) chỉ tô dòng tiêu đề + độ rộng cột để trình duyệt không treo. 3 file BC KPIs tháng giữ kiểu riêng sẵn có.
  Từ v1.773 MỌI file danh sách ca có thêm 2 cột cuối (`lib/exportCotPoCa.ts`). Ngày linh kiện PO về so với ngày dự kiến: PO của ca (bỏ PO huỷ) = PO ghi đúng mã ca (ID CRM) hoặc "ID đặt hàng" trùng ID đơn LK gần nhất của ca, cộng PO cùng mã LK
  thiếu gần nhất (kể cả mã gốc trước khi thay mã) TẠO từ ngày tiếp nhận ca trở đi. Mỗi PO: đã về (có "Ngày về") sau ngày dự kiến gần nhất = Quá hạn, còn lại Đúng hạn;
  chưa về mà đã qua ngày dự kiến = Quá hạn; chưa về, chưa tới / chưa có dự kiến = Chưa về. Nhiều PO: có PO Quá hạn → Quá hạn; còn PO Chưa về → Chưa về; còn lại
  Đúng hạn; ca không có PO để trống. (v1.811 tách thành 2 cột, thay cột "Tốc độ đặt hàng") Tốc độ đặt đơn LK (ngày) = ngày đặt đơn LK gần nhất của ca − Thời gian tiếp nhận; Tốc độ ra PO (ngày) = "Ngày tạo" PO SỚM NHẤT ghi đúng mã ca / ID đơn − ngày đặt đơn LK (không có đơn → tiếp nhận), PO có sẵn trước đó = 0; số ngày 1 số lẻ, trống = chưa có. Cũ: Tốc độ đặt hàng (ngày, 1 số lẻ) = ngày đặt hàng gần nhất (muộn nhất giữa đơn LK gần nhất "Ngày đặt hàng" và "Ngày tạo" các PO
  ghi đúng mã ca / ID đơn) − Thời gian tiếp nhận; chưa đặt để trống. Lấy theo lô: PO từ cache trình duyệt (cùng nguồn tab PO), đơn LK từ cột server đã trả kèm
  (bảng don_lk_gan_nhat — chỉ Quản lý tồn có; danh sách khác chỉ tính theo PO) — không thêm truy vấn D1.

## 2. Vai trò

| Vai trò | Quyền chính |
|---|---|
| Admin | Toàn quyền |
| Viewer | Xem toàn bộ |
| QC | Như Viewer + chốt / bỏ vi phạm cấp 2 |
| Giám sát | Xem + giải trình theo khu vực phụ trách |
| TBP DVBH | Quản lý nhiều Giám sát |
| CSKH | Khảo sát + chốt vi phạm cấp 1 |
| TN CSKH | Như CSKH + phân công khảo sát, sửa dữ liệu khảo sát nhầm |
| TBP CSKH | Như TN CSKH + xem toàn bộ |
| KSNB Đối tác | Phạm vi đối tác riêng |

KTV không có tài khoản, chỉ là dữ liệu trên ca. Phạm vi xem theo khu vực, quốc gia và "Phạm vi báo cáo" (Tất cả / NSKX / Không NSKX).

## 3. Import ca hằng ngày

- So khớp theo ID ca, 4 nhánh mỗi dòng: **GHI_MOI** (ID mới) / **BO_QUA** (ca đã hoàn thành + không đổi) / **CAP_NHAT_MOC_THOI_GIAN**
  (ca tồn không đổi — chỉ cập nhật mốc + ratchet) / **GHI_DE** (có thay đổi).
- 4 cột nghi vi phạm (Lỗi 120', Quá hẹn 24h, Lỡ kế hoạch, KH hẹn lại) do CRM tính sẵn; **ratchet 1 chiều**: đã true thì giữ true, false
  thì nhận true từ import; rỗng = false.
- Cột "TBP" của file = Khu vực. Link ảnh tách thành mảng URL lúc import (≤ 30 ảnh / ca).
- Ca huỷ (`huy_bo_at`) bị loại ở mọi nơi qua VIEW `case_hieu_luc`. Báo cáo KTV gom theo MÃ KTV, hiện tên mới nhất.
- **Tên KTV hiển thị của ca (v1.736, `lib/ktvHienThi.ts`)**: ca có KTV cấp 2 (`ktv_trien_khai`, Odoo) khác trạm / tài khoản nhận ca (`ky_thuat_vien`,
  khác mã) → tên = "<tên chuẩn KTV cấp 2> [<mã trong ngoặc của trạm>]", vd "(hieutx.vthcm) VT Trạm DV Hồ Chí Minh-Trương Xuân Hiếu [bhptdv.mn]"
  (trạm không có mã → cả tên trạm trong ngoặc vuông). Tên chuẩn KTV cấp 2: mã "(ma)" đầu chuỗi; không có thì tra email "(…@…)" cuối chuỗi qua
  danh bạ KTV (`ktv_lien_he.gmail`) → tên mới nhất của mã; không ra mã thì bỏ phần email. Áp cho MỌI ca như vậy (cả tài khoản nhận ca B2B,
  Trung tâm BH, KTV PH…), ở mọi chỗ hiện tên KTV của ca VÀ mọi báo cáo gom theo KTV (Tổng quát, doanh thu, khảo sát, vi phạm, ca lặp, tồn KTV,
  tuổi tồn, lý do giải trình, QL NSKX, báo cáo tháng hẹn 120', App Mục tiêu `ktv_chu_dong`, cột KTV Google Sheet đối tác / danh sách tồn đối tác):
  1 dòng trạm tách thành nhiều dòng KTV, tổng không đổi. Bộ lọc KTV lọc theo tên này. Chỉ đổi lúc hiển thị / gom số — dữ liệu import giữ nguyên.
  KHÔNG áp: loại trừ khảo sát (vẫn theo mã trạm), phân quyền / API tra cứu ca cho app khác (`/case-lookup`, `/cases`, `thong-ke-ktv`), dữ liệu đẩy
  sang hệ thống vi phạm, mẫu tính lương.
- **Danh sách giá trị bộ lọc theo khu vực** (`dashboard-filters-by-kv-v2`, nguồn bộ lọc của mọi người có phạm vi khu vực như Giám sát): dựng bằng các câu
  chạy TUẦN TỰ (không song song) — danh sách KTV gom cặp thô (khu vực, trạm, KTV cấp 2) trước rồi mới tính tên hiển thị (v1.740).
  **Ai tính (v1.751):** import có ghi ca mới / ghi đè chỉ ghi dấu "bộ lọc cần tính lại" (`dashboard-filters-can-tinh-lai`); cron mỗi giờ 8h–18h VN thấy dấu
  (hoặc bảng gốc chưa có) thì quét 1 lượt 9 câu tuần tự, nhóm thêm theo nước + NSKX, rồi ghi bảng bộ lọc cho GỐC và MỌI bản sao phạm vi (NSKX, Không NSKX,
  từng nước, VN NSKX…). Không có dấu → 1 câu đọc rồi thôi. Hệ quả: giá trị mới (KTV / tỉnh mới…) xuất hiện trong bộ lọc chậm tối đa ~1 giờ sau import.
  Lý do: 1 câu quét ~7,5 s → 9 câu ~60 s, vượt 30 s của tác vụ nền sau import nên từ 03/11 bị cắt ngang không báo lỗi.
  Lớp phòng vệ phía đọc vẫn giữ: bản cũ dùng ngay; chưa có bản nào thì 1 lượt tính, lượt khác chờ ≤ 8 s rồi trả rỗng (v1.741–v1.749).

## 4. Ca tồn & giải trình

- **Lịch sử tỷ lệ giải trình sau khi tách khu vực PH (v1.765)**: ngày trước khi tách hiện ở dòng khu vực gốc "MM"; người phụ trách khu vực con (MM-KRF / MM-Brills /
  Sales team) vẫn thấy dòng này (kể cả bấm ô ngày xem chi tiết). Từ lần chốt sau khi tách, số ghi theo khu vực con.
  Áp cho mọi báo cáo lịch sử theo khu vực: tồn theo KTV, xu hướng Cảnh báo tồn, báo cáo tháng, tồn bình quân theo ngành, số ca tồn theo mốc (v1.766).

- **Tải màn Quản lý tồn (v1.761)**: số chính "Cần giải trình" (số chốt 08:00 + đã xử lý trong ngày) tải trước; số phụ (VIP / ĐMX / lọc tổng…, tồn theo tuổi, xu hướng,
  tồn theo mốc, tồn theo KTV) tải lần lượt sau; khối lỗi hiện "Chưa tải được · Tải lại", không hiện 0. Tab không xem không tải. Danh sách giá trị bộ lọc chỉ đọc
  bản cron tính sẵn (request không tự quét). Số chính / số phụ tự thử lại 3 lần (2 / 4 / 8 s) khi D1 quá tải tạm thời (v1.762).

- Ca tồn = chưa có thời gian hoàn thành. Giám sát giải trình định kỳ; mỗi lần 1 dòng log, không ghi đè, lưu vĩnh viễn.
- **Popup chúc mừng "Giải trình xong"** (v1.743): Giám sát gửi giải trình trong chi tiết ca mà "Tổng cần giải trình" khu vực mình (số chốt 08:00 > 0) còn 0 →
  popup phủ 100% màn hình (v1.745) chạy hiệu ứng chủ hệ thống gửi (file trên R2, máy tải 1 lần, chỉ tải lại khi có bản mới). Tối đa 1 lần / người / ngày.
- **Danh mục lý do giải trình** (`settings_ly_do`, Cài đặt › Lý do chậm): GS chỉ chọn được lý do đang Bật. Mỗi lý do có **Phân loại** Chủ quan / Khách quan
  (v1.689, migration 0183, theo file khai báo 02/12/2026: 12 chủ quan, 12 khách quan). Lý do hệ thống tự ghi để Tắt (ẩn khỏi danh sách GS, luồng tự động vẫn
  ghi được): "Đối tác B2B (ETX) tự động", "Case đã được kết thúc", "Giải trình qua tranh chấp" — 3 lý do này chưa phân loại.
  **Theo quốc gia (v1.786, migration 0199):** mỗi lý do có phạm vi nước (`quoc_gia` = "VN,ID" / "PH" / "ID,VN,PH"; rỗng = mọi nước). Ô chọn lý do trong
  chi tiết ca chỉ hiện lý do của nước của ca (ca chưa có nước = VN). PH dùng đúng 26 lý do quá hạn LDQH theo file Odoo 09/12/2026, Reason Group cập nhật theo file "Phân loại lý do (updated)" 12/12/2026 (migration 0200: "Lý do khác" của PH = **Chủ quan**) (11 lý do trùng tên dùng
  chung dòng với VN/ID, 15 lý do chỉ PH); VN/ID giữ nguyên bộ cũ. Bật/Tắt, Thiếu LK, Tranh chấp, Phân loại vẫn chung cho mọi nước của dòng đó.
  Cài đặt › Lý do chậm: cột Quốc gia bấm từng nước để thêm / bỏ (không được bỏ hết); lý do thêm mới mặc định thuộc nước đang xem.
- **Giải trình thiếu linh kiện bắt buộc mã đơn của LK thiếu (v1.677, mở rộng v1.680)**: lý do thuộc nhóm thiếu LK → ngoài mã LK thiếu + ngày yêu cầu
  có hàng, GS phải có mã đơn, 2 nguồn: **`DDH-…`** (đơn app Đặt linh kiện) hoặc **`DH-…`** (đơn gửi bảo hành, app Bảo hành đổi trả — LK thiếu vì chờ
  phòng BH trả LK cho KTV). Danh sách gộp đơn của ca ở cả 2 app + (v1.681) **đơn CHƯA XONG cùng mã LK thiếu của chính KTV xử lý ca** (mã KTV trong ngoặc
  của "KTV triển khai", không có thì "Kỹ thuật viên"; ≤ 30 đơn / app, 180 ngày; nhãn "cùng KTV · ca X"); đơn của ca lên đầu, rồi đơn đúng mã LK; bỏ đơn trả
  hàng và (v1.700) đơn **đã huỷ / bị từ chối** — DDH-: trạng thái đơn Đã huỷ / Kế toán huỷ / TN từ chối / Từ chối; DH-: thùng bị huỷ, hoặc
  mọi đơn vị (đơn chưa tách: giai đoạn) "Từ chối / huỷ bảo hành". Đơn không có trong danh sách → **nhập tay**. Đơn **đã nhận hàng** → chặn, ghi rõ ai xác nhận: DDH- = **KTV đã nhận hàng** / **Hệ thống tự xác nhận đã nhận**
  (quá 10 ngày) / **Kho đã kết thúc / trừ kho**; DH- = mọi đơn vị có phiếu trả "KTV đã nhận" → **KTV đã nhận linh kiện trả** / **Hệ thống tự xác nhận KTV
  đã nhận** (quá 14 ngày, người thao tác "Hệ thống"). Server kiểm khi lưu: sai dạng / mã không tồn tại trên app tương ứng / đã nhận → từ chối kèm lý do;
  app ngoài không trả lời được → chỉ kiểm đúng dạng. Lưu vào cột cũ `ma_xuat_hang_lien_quan`. Import CSV giải trình cũ / ETX / log tự động không áp luật này.
- **Tổng cần giải trình** (`needGiaiTrinh.ts NEED_TONG`, 7 nhánh nối HOẶC, 1 ca đếm 1 lần): lỡ kế hoạch · tái giải trình (≥3 ngày từ lần GT
  gần nhất) · khách ĐMX chưa GT ≥3 ngày · chưa GT ≥ mốc của nước (VN 5) · Điều hòa chưa GT ≥1 ngày · VIP/S.VIP chưa GT ≥24h thực ·
  **Lọc tổng chưa GT ≥1 ngày** (thêm 20/11/2026, v1.649). Tuổi = 0h hôm nay − giờ CSKH tiếp nhận, làm tròn xuống. B2B ≥1 ngày (ca B2B theo luật nhóm ca chung, mục 7) và NSKX ≥2 ngày
  là chỉ tiêu phụ, không cộng vào Tổng. Tỷ lệ giải trình theo ngày lấy Tổng này làm mẫu số.
  **Riêng Philippines (PH, v1.785)**: MỌI ca còn tồn lúc chốt sáng đều thuộc Tổng cần giải trình (không xét tuổi / nhánh) — nhánh thứ 8
  `NEED_MOI_CA_TON_THEO_NUOC` (`QUOC_GIA_GT_MOI_CA_TON = ["PH"]`); áp chung cho số chốt, thẻ, danh sách "cần giải trình", tỷ lệ theo ngày, badge. VN giữ 7 nhánh.
  **VIP/S.VIP giải trình hằng ngày (v1.804, 17/12/2026)**: ca có nhóm KH chứa "VIP" (gồm SVIP, S.VIP, GT Vip 1/2) còn tồn lúc chốt sáng thuộc
  Tổng cần giải trình MỌI ngày, từ ngày đầu mở ca (không cần đủ 24h, không xét đã GT hôm trước) — nhánh `NEED_VIP_GT_HANG_NGAY`;
  ca đã giải trình từ 0h hôm nay thì rời danh sách / thẻ "đang mở" ngay (v1.806).
- **Danh sách "cần giải trình" khớp thẻ tab Báo cáo (v1.807)**: khi thẻ đang dùng số chốt sáng (bộ lọc mặc định / 1 khu vực / Tất cả DVBH / nhiều khu vực),
  danh sách mọi nhóm "cần giải trình" luôn đọc tập ca chốt sáng trừ ca đã giải trình sau mốc chốt — dù vào bằng bấm thẻ, chọn ô "Nhóm" hay tải lại trang.
  Chỉ drill-down bảng tổng hợp theo chiều khác khu vực (tỉnh, đối tác…) mới đọc số đang mở.
  v1.808: danh sách "Đã giải trình hôm nay" lấy đúng tập "Tổng tồn hiện tại" chốt sáng (cùng tập thẻ đếm); ca đã vào số chốt rồi bị huỷ / lưu trữ trong ngày
  vẫn hiện trong danh sách cần GT / đã GT (nhãn "Đã hủy" / "Đã lưu trữ") để khớp thẻ. Thẻ / bộ lọc / cột Excel
  "VIP/S.VIP cần GT hôm nay" (v1.805, khoá cũ `vip_24h`) và tin Telegram 12:00 / 17:30 "GIẢI TRÌNH CA VIP/S.VIP HÔM NAY" đếm cùng tập ca này.
- **Ngày cần giải trình của từng ca (v1.785, bảng `gt_can_ngay`, migration 0198)**: mỗi lần chốt sáng (từng nước, phạm vi "tất cả") ghi 1 dòng / ca thuộc
  "Tổng cần giải trình" của số chốt (đọc lại từ dòng `khac|all` vừa ghi; chốt bù giữ dòng cũ; Admin "Làm mới báo cáo" ghi lại, giữ dòng đã có lý do).
  Chi tiết ca › GT tồn › luồng ngày: ngày nằm trong danh sách mà không có giải trình = **vòng trắng X đỏ**; hôm nay còn cần GT = viền cam nét đứt;
  từ ngày có dữ liệu, ngày không trong danh sách = viền xám (không bắt buộc); trước ngày có dữ liệu = "bỏ sót" như cũ; Chủ nhật / sau ngày đóng ca không tính.
  Giám sát / TBP DVBH / Admin ghi được **lý do không giải trình** cho ngày X (`PUT /api/cases/:id/gt-can-ngay/:ngay`, đúng khu vực) — chỉ là log, không tính đã giải trình.
- **(v1.805: lượt bổ sung 13:30 + lưới an toàn 14:00–17:00 thôi chạy — mọi ca VIP/S.VIP tồn đã vào số chốt sáng; tin 12:00 đổi tiêu đề "GIẢI TRÌNH CA VIP/S.VIP HÔM NAY".)**
- **VIP/S.VIP ≥24h — 2 việc định kỳ (v1.669, `lib/vipTon24h.ts`)**:
  - **13:30 bổ sung**: ca VIP/S.VIP (`nhom_kh LIKE '%VIP%'`) CSKH tiếp nhận HÔM QUA từ 00:00 đến trước 12:00, lúc chốt sáng chưa đủ 24h thực nên
    chưa vào danh sách, đến 13:30 hôm nay VẪN TỒN (chưa hoàn thành / huỷ / lưu trữ) và không có giải trình trước mốc chốt → thêm vào nhóm
    "VIP/SVIP ≥24h" VÀ "Tổng cần giải trình" (+ theo khu vực) của mọi số chốt hôm nay; giữ nguyên mốc chốt nên giải trình sau mốc chốt (kể cả
    trước 13:30) tính "đã giải trình". Dấu `bo_sung_vip_1330|all` (danh sách ID đã thêm) chặn chạy lại; 14:00–17:00 mỗi giờ chạy bù nếu 13:30 lỗi (không chạy sau chốt 17:30).
  - **12:00 Telegram**: tin nhắn chữ vào nhóm Telegram của từng nước: số cần giải trình (chốt sáng) / đã giải trình / còn lại + %, theo khu vực,
    danh sách ca chưa giải trình (tối đa 40, ca tồn lâu nhất trước). Ca bổ sung 13:30 có trong số 17:30 (log + ảnh) của cùng ngày.
- **NSKX tồn ≥1 ngày** (Cảnh báo tồn Cấp 1 · TP DVBH, v1.722): ca NSKX theo đúng điều kiện menu QL NSKX (đối tác NSKX / tên KH hoặc mô tả có
  "nskx", chỉ VN) còn tồn ≥1 ngày lúc chốt sáng; tách số VIP (nhóm KH có VIP, không SVIP) và SVIP (định nghĩa QL NSKX: mua trong 2 tháng tới ngày tiếp
  nhận hoặc nhóm KH có SVIP). Giải trình 1 lần/ngày là đủ; hệ thống **chốt số 2 lần** lúc 12:00 và 17:30 (cộng dồn từ sáng): KT = hoàn thành / huỷ
  trong ngày, GT = có giải trình trong ngày mà chưa KT, Còn = phần còn lại. Thẻ hiện thêm "Chốt 12h00 / 17h30". Telegram: ảnh 08:00 / 17:30 vào nhóm chung của nước;
  tin NSKX + tin VIP/S.VIP ≥24h (12:00 và 17:30) vào **nhóm NSKX riêng** của nước (VN: "Báo cáo NSKX 3T", Cài đặt → Quốc gia → "Nhóm Telegram NSKX";
  trống = gửi nhóm chung). Mỗi mốc chỉ gửi 1 lần. Ca NSKX ≥1 ngày tính là "Tồn TBP"
  (lọc Cấp tồn, nhật ký chuyển cấp). Đổi điều kiện NSKX toàn app (nút Phạm vi NSKX, chỉ tiêu "NSKX ≥2n") làm đợt riêng sau.
- Danh sách chi tiết, nhóm **Cảnh báo tồn** (Cấp 1/2, kể cả Luồng đổi trả): luôn là tập ca đã chốt 08:00, không tính sống. Ô tuổi tồn chỉ có với
  nhóm "Tổng tồn hiện tại" (các nhóm khác lọc tuổi qua bộ lọc cột "Tuổi tồn (ngày)").
- **Tuổi tồn TB** (Quản lý tồn) và **Tồn bình quân / ngày** (Báo cáo theo ngành) cùng đọc sổ chốt tồn 08:00 (`backlog_age_daily_<phạm vi>`) nhưng
  đo 2 thứ khác nhau: Tồn bình quân = tổng lượt ca tồn ÷ số ngày có số chốt (đơn vị **ca**); Tuổi tồn TB = tổng tuổi ÷ tổng lượt ca (đơn vị **ngày**).
  Ngày chốt lỗi được tính bù từ giờ tiếp nhận / đóng ca (khu vực, KTV… theo giá trị hiện tại của ca) — tháng 11/2026 đã đủ 21 ngày ở mọi chiều.
- Báo cáo tồn chốt 08:00 mỗi ngày (theo mốc tuổi tồn, theo KTV × ngày trong tháng), lũy kế tháng đã / cần giải trình (Chủ nhật và ngày
  loại trừ không tính), lý do giải trình theo tháng (lấy dòng cuối trong tháng).
- Danh sách chi tiết có thêm cột gửi bảo hành (v1.626): **Hạn BH** (ngày mua +24T / ngày SX +36T, mốc đến trước; chỉ ca tiếp nhận từ
  01/11/2026; GS sửa tay thắng), **Số LK Odoo báo gửi BH** (tổng SL đơn bảo hành Odoo của ca, bỏ huỷ / từ chối / lưu trữ), **Số LK thực tế đã
  gửi**, **Trạng thái đổi trả BH** (giai đoạn THẤP NHẤT trong các LK) + diễn giải ("2 LK Hoàn tất, 1 LK Thùng nháp"), **Tốc độ tồn đổi trả** =
  0h hôm nay − lần KTV bấm gửi xe cuối; ca đã xong hết thì = thời gian xử lý lâu nhất (gửi xe → kết thúc). 3 cột sau lấy từ app Gửi bảo hành
  (suachua): bỏ đơn huỷ / từ chối, đơn chưa tách = SL KTV khai; suachua tự đẩy tóm tắt theo ca 15 phút/lần (chỉ ca có thay đổi) cùng lần đẩy
  trạng thái đơn Odoo.

## 5. Khảo sát & chốt vi phạm 2 cấp

- **Tải tab Báo cáo (v1.772)**: bảng khảo sát theo khu vực tải trước, rồi phễu vi phạm, top KTV, top Giám sát (lần lượt, mỗi phần tự thử lại); phần lỗi báo riêng
  "Chưa tải được · Tải lại". Vẫn chỉ tự tải 1 lần khi mở tab (hoặc báo cáo quá 1 ngày), còn lại bấm "Cập nhật báo cáo".

CSKH gọi khảo sát (1 cuộc có thể nhiều loại lỗi) → chốt cấp 1 → QC chốt / bỏ cấp 2 (final). Không nhảy cấp.
Tỷ lệ vi phạm = cấp 2 nếu có, không thì cấp 1 (khác "Không lỗi"). Có danh sách loại trừ khảo sát.
**Điểm thẻ** (Báo cáo vi phạm, v1.728): mỗi vi phạm QC đã chốt cộng điểm theo loại lỗi (Cài đặt › loại vi phạm, đa số 0,5; thiếu loại = 0,25). Mọi tab (Tổng quan,
Đa chiều, Điểm thẻ, Tất cả vi phạm) tính tháng theo **ngày ghi nhận** vi phạm (QC chốt muộn vẫn cộng về tháng ghi nhận). Quy đổi: **1 điểm = 1 thẻ hồng**,
4 hồng = 1 vàng (4 điểm), 4 vàng = 1 đỏ (16 điểm); hiện đủ số đỏ / vàng / hồng. Tab Điểm thẻ cộng cả vi phạm import không gắn ca (`vi_pham_ktv`), Đa chiều thì không.

## 6. Mô-đun liên quan

- **Ca lặp** (cùng serial), **nạp gas**, **tranh chấp** (log riêng), **doanh thu** (sửa doanh thu có kiểm soát).
- **Tranh chấp — người chờ khi gửi GQKN / log CSKH (v1.759, v1.763)**: GQKN = tài khoản KSNB đối tác còn hoạt động. Log "Giám sát chuyển CSKH",
  "CSKH chưa tiếp nhận", "CSKH đang xử lý" BẮT BUỘC chọn "Đang chờ người xử lý" (frontend + backend `MISSING_DANG_CHO_NGUOI_XU_LY_CSKH`); 2 trạng thái đóng CSKH không cần.
  Gợi ý tối đa 3 GQKN hay được chọn làm người chờ ở log của các ca CÙNG TỈNH CŨ (vd Nam Định), chưa có thì cùng tỉnh mới, rồi cùng khu vực; tự điền người
  đứng đầu nếu ô trống / đang là người không phải GQKN. Tự điền bổ sung (cron mỗi giờ 8h–18h): tiến trình đang mở ở "Giám sát chuyển CSKH" chưa có người chờ
  → điền người đứng đầu gợi ý vào log mới nhất + cache tiến trình (`lib/goiYGqkn.ts`).
  **Gán lại** (v1.763): log mới nhất của tiến trình chưa đóng có nút "✎ Gán lại" cạnh "→ Đang chờ" — đổi người chờ không giới hạn 24h, không đổi trạng thái,
  ghi 1 log con "Gán lại người xử lý: A → B". Quyền: người ghi được log chính, tác giả log, người đang được gán (`POST /tranh-chap/log/:id/gan-lai`).
  Ô chọn tháng ở Ca lặp / Nạp gas / Khảo sát nhớ theo trình duyệt (dùng chung mọi nước): tháng đã nhớ không có dữ liệu ở nước đang xem → tự về
  tháng hiện tại (hoặc tháng mới nhất) (v1.662) — tránh trang trống trong khi badge menu (đếm tháng hiện tại) vẫn có số.
  **Xuất Excel Danh sách ca lặp** (v1.738): các ca lặp của tháng (theo tab trạng thái đang chọn) + "Ca gốc" (ca trước bị lặp lại, chỉ khi hoàn thành
  cùng tháng). Mỗi ID đúng 1 dòng: ca vừa là ca lặp vừa là ca gốc của lần lặp sau → cột "Loại dòng" = "Ca lặp + Ca gốc". Thứ tự theo chuỗi serial:
  serial có ca VIP trước, chuỗi có ca hoàn thành mới nhất lên trên, trong chuỗi xếp thời gian tăng dần (gốc → lặp lần 1 → lặp lần 2…).
  Tab **"Tất cả"** (màn hình + file xuất) chỉ gồm ca lặp ≤ 45 ngày (v1.739); ca "Quá hạn lặp" (ca trước cùng serial cách > 45 ngày, vd ca trước từ
  nhiều tháng trước) chỉ xem / xuất ở tab "Quá hạn lặp".
- **Nạp gas — ca cần đánh giá** = cờ `nghi_ngo_nap_gas` = 1 (pipeline auto qs tính, app chỉ ratchet) VÀ "Hoàn thành XLSC", theo tháng hoàn thành.
  Luật cờ (CRM và Odoo như nhau): lý do quá hạn "KTV/CTV/Trạm tự nạp gas, làm block" HOẶC "Cách thức xử lý" chứa ga / nạp / sạc / nap / sac
  (phân biệt hoa thường). Odoo bị tắt cờ 04/10–18/11/2026; ca VN hoàn thành từ 01/10 đã được bật bù bằng migration 0175.
- **Ca NSKX** (menu QL NSKX, đặt lõi, BC chất lượng kênh TG — v1.701, v1.704): đối tác NSKX / [NSKX] HOẶC tên KH HOẶC mô tả có "nskx" (không phân biệt
  hoa thường, vd mô tả "NSKX báo ca: …"), chỉ VN.
  Nút "Phạm vi báo cáo: NSKX" vẫn chỉ theo đối tác.
  **SVIP (QL NSKX, v1.705)**: ngày mua ≥ cùng ngày 2 tháng LỊCH trước ngày CSKH tiếp nhận, HOẶC nhóm KH CRM/Odoo có "SVIP" hoặc "S.VIP" (từ v1.803, vd "14. KH S.VIP (NSKX)"); không có ngày mua (và không
  thuộc nhóm SVIP) → không SVIP. Lọc ở tab Danh sách (cột / lọc nhanh) và tab Báo cáo (ô chọn + cột "Ca SVIP").
- **Thiếu linh kiện**: tồn kho MB / MN / KTV kéo từ app Đặt linh kiện (mỗi giờ 8h–18h T2–T7, 1 phiên bản), tình trạng từng mã
  (kho có hàng → KTV giữ → hết hàng chưa / trễ / chờ PO), hồ sơ linh kiện. Menu Linh kiện (v1.797) tách thành mục riêng: **Ca thiếu linh kiện** (tab Báo cáo + Danh sách chi tiết),
  **Linh kiện thiếu**, **Tồn trên tay KTV**, **Cấu hình kho**, Danh mục linh kiện — 3 mục giữa đi theo quyền "Ca thiếu linh kiện". Tồn trên tay KTV (v1.796): mỗi dòng = 1 KTV × 1 mã đang giữ
  (tồn cuối kỳ > 0, cùng bảng `ton_kho_lk`), cột "Ca đang thiếu mã" = số ca thiếu LK đang mở cần đúng mã đó theo bộ lọc khu vực / Model / Đối tác.
- **PO đặt hàng**: nhận từ app EO mua hàng (mỗi dòng EO = 1 PO). PO **hủy** = trạng thái EO / trạng thái gọn / trạng thái đầy đủ có "hủy" / "từ chối"
  HOẶC SL đặt = 0 (một hàm `poBiHuy` dùng chung: Hồ sơ linh kiện mặc định ẩn PO hủy, nút "▾ Xem N PO hủy / SL 0" hiện chúng ở cuối bảng, dòng đỏ (v1.799); bảng Linh kiện thiếu mặc định bỏ PO hủy khỏi cột PO / PO mới nhất (kho, ngày dự kiến, SL) / Tình trạng — mã chỉ có PO hủy = "Hết hàng, chưa có PO"; nút "▾ Xem PO hủy / SL 0 (N mã)" trên thanh lọc tính lại cả PO hủy, cột PO ghi "· N hủy" (v1.800); Ca thiếu linh kiện › Danh sách chi tiết (Đang tồn) có cột "PO" của mã LK thiếu: "N PO · k chờ hàng · N hủy", bấm mở Hồ sơ linh kiện, nút "▾ Xem PO hủy / SL 0" trên thanh trên tính cả PO hủy; Excel thêm "Số PO (còn hiệu lực)" + "Số PO hủy / SL 0" (v1.802); thẻ PO ở Chi tiết ca hiện đỏ kèm trạng thái đầy đủ, vd "Đơn trên EO bị hủy",
  luồng ngang dừng ở mốc đỏ — v1.798). Lưu ý app EO gửi trạng thái gọn "Kết thúc" cho cả đơn bị hủy nên không được chỉ đọc trạng thái gọn.
- **QL NSKX**: báo cáo ca đối tác NSKX theo tháng tiếp nhận, đánh giá lõi lọc (Có / Không thay), đặt lõi sang app Đặt linh kiện bằng tài
  khoản người bấm (đơn "HỖ TRỢ NGOÀI BẢO HÀNH TG12-NSKX"), đồng bộ trạng thái đơn lõi.
  Báo cáo (v1.723) thêm phân bổ giờ xử lý như sheet Excel "10.Tỷ lệ SVIP": Dưới 4h · 4–6h · 6–8h · 8–12h · 12–24h · Trên 24h, Trong 6h (= dưới 6h) và
  Tỷ lệ trong 6h = Trong 6h / tổng 6 mốc. Chỉ đếm ca tính KPI, đã hoàn thành, có số giờ xử lý hợp lệ; SLA cũ dùng số giờ có loại trừ, SLA mới số giờ
  không loại trừ (theo công tắc SLA). Kết hợp ô chọn SVIP = đúng sheet "Tỷ lệ SVIP". Các cột giờ là số thuần (không bấm xem danh sách).
  2 cột cuối (v1.755): "Đóng ≥96h" = số ca có số giờ xử lý ≥ 96 (cùng điều kiện đếm + công tắc SLA cũ/mới như các mốc giờ) và
  "Tỷ lệ đóng ≥96h" = Đóng ≥96h / tổng 6 mốc (cùng mẫu số Tỷ lệ trong 6h).
- QL NSKX › Danh sách (v1.756): cột gửi bảo hành theo ca dùng chung Quản lý tồn (`components/cotGuiBh.tsx`, số thô `lib/guiBhCa.ts layGuiBhTheoCa`
  từ bảng `gui_bh_ca` app Gửi bảo hành đẩy 15 phút/lần); "Số LK thực tế đã gửi BH" = mọi trạng thái trừ đơn huỷ / từ chối.
- Chi tiết ca, tab PO: PO theo ID CRM / mã LK thiếu + PO có "ID đặt hàng" trùng mã đặt hàng của ca (đơn LK, mã xuất hàng trong giải trình,
  ID Lada). PO liên quan trực tiếp (ID CRM = ID ca hoặc trùng ID đặt hàng) xếp trên cùng kèm lý do; còn lại là PO cùng mã LK thiếu.
- Chi tiết ca › GT tồn › khối "Linh kiện liên quan" (v1.809): hàng chip nhanh dưới mỗi mã LK chỉ hiện ID gắn với CHÍNH ca — đơn LK của ca (DDH-), phiếu
  Thiếu hàng (TLK-) của đơn đó, mã xuất hàng ghi trong giải trình, PO liên quan trực tiếp (cùng luật tab PO: ID CRM = ca hoặc ID đặt hàng = mã đặt
  hàng của ca, và PO cùng mã LK đó hoặc ghi mã đơn của thẻ). PO chỉ cùng mã LK (đơn ca khác) gom sau nút "▾ +N ID khác cùng mã LK" (bấm mới xổ, tối đa
  12 chip, còn lại mở tab PO đặt hàng). Mã xuất hàng không giống mã (< 4 ký tự hoặc không có chữ số, vd "1") không vẽ chip (v1.810).
- Hồ sơ linh kiện, cột "PO cho ca này" / ô "Ca thiếu đã có PO riêng" (v1.648): tách mọi mã trong "ID CRM" + "ID đặt hàng" của PO (ô có thể ghi
  nhiều mã), ghép về ca khi là mã ca; mã đơn `DDH-…` của ca (đơn ghi mã ca bên app linh kiện, hoặc đơn của ca trong `don_lk_gan_nhat` — khớp
  ID Lada / ghi trong giải trình); mã ticket `TLK-…` → đơn của ticket → ca. Ghi rõ đường ghép cạnh PO. Dữ liệu đơn/ticket = 200 đơn gần nhất
  của mã LK (gọi app linh kiện lúc mở hồ sơ). Mua hàng không ghi mã nào của ca trên EO thì ca vẫn hiện "—" (PO đặt chung theo mã LK).
- File tải về Danh sách chi tiết (Quản lý tồn): DT sản phẩm / linh kiện / dịch vụ = số SAU sửa tay; kèm "DT đã sửa tay" + 3 số CRM gốc
  + lý do (bảng `case_dt_sua`), Hạn bảo hành (Còn / Hết / Không tính). Tiêu đề file theo ngôn ngữ người dùng.
  Đơn LK gần nhất: ID, trạng thái, ngày đặt / duyệt / xuất / KTV nhận, mã LK của đơn, đơn đúng mã LK thiếu, cách khớp đơn, số đơn của ca.
  File chỉ giữ trường có nhãn (không bao giờ ra tên trường thô).
- **Import Excel sửa DT / HĐ / BH — ô trống (v1.812)**: ô để trống = không sửa, ca giữ dữ liệu mặc định. Doanh thu khoá THEO TỪNG Ô (`case_dt_sua.sua_mask`
  bit 1 DT SP · 2 DT LK · 4 DT DV, migration 0202): chỉ ô có ghi số mới giữ số sửa trước import CRM; ô trống vẫn cập nhật theo CRM. Sửa tay trên chi tiết ca
  khoá cả 3 ô (như cũ); dòng sửa trước v1.812 = khoá cả 3. Xuất hóa đơn / Bảo hành trống = không đổi (giữ tự động hoặc giá trị đã chọn).
  Mã ca trong file tự bỏ khoảng trắng + viết hoa ("sc 2612…" → "SC2612…", v1.813).
- Chi tiết giải trình theo ngày (v1.721): bấm 1 ô ngày (khu vực hoặc Tổng cộng, mọi vai trò xem được báo cáo) → popup liệt kê TỪNG ca trong danh sách
  "cần giải trình" chốt 08:00 của ngày đó. Danh sách ID lưu vĩnh viễn lúc chốt 17:30 (`giai_trinh_ds_id_ngay`, theo phạm vi quốc gia / NSKX); ngày cũ chưa có
  thì lấy từ báo cáo 08:00 còn giữ (7 ngày) và lưu bù. Đánh giá mỗi ca theo log giải trình đầu tiên SAU mốc 08:00: ≤ lúc chốt 17:30 = **Đã giải trình**,
  sau 17:30 = **Giải trình muộn** (kèm trễ bao lâu, xét tối đa 31 ngày sau), không có = **Chưa giải trình**. Hiện giờ, người, lý do, nội dung, số lần
  giải trình trong ngày; đối chiếu "Tính lại từ log" với số trên bảng (lệch khi Admin sửa tay / log bị xoá / ca đổi khu vực). Admin sửa số qua nút
  "✎ Sửa số" trong popup (trước đây bấm ô là mở thẳng popup sửa). Hôm nay chưa chốt = tạm tính đến 17:30.
- Tỷ lệ giải trình theo ngày (Quản lý tồn): ngày loại trừ (Chủ nhật + ngày Admin thêm ở Cài đặt) hiện "Loại trừ" + lý do ngắn
  ("chủ nhật" / ghi chú Admin nhập / "ngày nghỉ"), không cộng vào lũy kế / tỷ lệ tháng. Màn Cài đặt › "Ngày loại trừ giải trình" có cột "Ngày tạo"
  (giờ VN; DB lưu UTC) và mặc định xếp ngày tạo mới nhất lên đầu; bấm tiêu đề Ngày / Ngày tạo để đổi chiều (v1.656).
  Tick "Tất cả khu vực" chỉ áp cho **quốc gia đang xem** lúc khai (v1.662; lưu `__ALL__:<mã nước>`, cột Khu vực ghi "Tất cả khu vực (VN)") —
  khai nghỉ lễ VN không làm PH (PLP) bị "Loại trừ". Ngày loại trừ chọn khu vực cụ thể vẫn theo tên khu vực (mỗi nước tên khác nhau).
  Số chốt theo ngày (Tỷ lệ giải trình, Cảnh báo tồn theo ngày) hiển thị đúng khu vực ghi lúc chốt: dòng của tài khoản CTV/TEST bị ghi nhầm
  vào cột khu vực (vd "CTV Bắc Ninh", "GS Khu Vực-TEST", KTV PH "Denver Y. Maniclang") KHÔNG gộp vào khu vực chuẩn (MB3 / KRF) — lúc chốt Giám sát khu vực chuẩn không thấy
  ca đó, Telegram 17:30 cũng không tính — và từ v1.654 bị ẨN hẳn (không dòng riêng), nên Tổng cộng / lũy kế (cộng từ các dòng) cũng không tính,
  khớp ảnh Telegram. Mã B2B cũ/mới vẫn gộp. Báo cáo đọc dữ liệu ca hiện tại vẫn gộp CTV/TEST về khu vực chuẩn.
  Kỳ xem: chọn tháng HOẶC "Từ – đến" ngày (cả 2 ngày hợp lệ thì thay tháng, tối đa 93 ngày; chọn lại tháng xoá khoảng; bảng Cảnh báo tồn theo
  ngày vẫn theo tháng). Cột "Tổng" khoá cứng sau Khu vực = đã GT / cần GT cộng cả kỳ đang xem, bỏ ngày loại trừ của từng khu vực (dòng Tổng cộng
  = lũy kế của kỳ); file tải thêm 3 cột "Tổng - Đã GT / Cần GT / Tỷ lệ %".
  Màu ô (v1.658, cả ô ngày, cột Tổng, dòng Tổng cộng; nền nhạt + chữ đậm cùng tông): 100% xanh nhạt, 95–<100% vàng, 80–<95% cam, <80% đỏ; không có
  ca không tô; cột Tổng + dòng Tổng cộng có viền tím riêng;
  Sửa tay số chốt (v1.659, CHỈ Admin): bấm ô khu vực × ngày → sửa "đã giải trình" (0..cần, cần giữ nguyên), bắt buộc lý do; sửa đúng sổ chốt của
  phạm vi đang xem (quốc gia / NSKX — phạm vi khác không tự đổi theo); mỗi lần sửa ghi `giai_trinh_daily_log_sua` (trước/sau, ai, lúc nào, lý do),
  ô đã sửa có ✎ + tooltip gốc → mới, nền xanh dương nhạt (khác xanh lá của ô 100%) + lý do in nghiêng dưới số (v1.660).
  Popup sửa có nút "⊘ Loại trừ ngày này" (v1.661, Admin): thêm ngày loại trừ cho khu vực đó (mọi mã gốc của dòng đã gộp) qua API Cài đặt, lý do = ghi
  chú; loại trừ áp cho MỌI phạm vi, bỏ ở Settings › Ngày loại trừ giải trình.
  Ngày lễ PH tự thêm (v1.667, `lib/ngayLeTuDong.ts`): mỗi ngày 03:00 VN lấy lịch lễ toàn quốc PH năm nay + năm sau từ Nager.Date, ghi dòng
  "Tất cả khu vực (PH)" ghi chú "Lễ PH (tự động): …"; ngày đã tự thêm mà Admin xoá thì không thêm lại; lễ Hồi giáo PH công bố từng năm có thể thiếu → thêm tay.
  Admin đang xem PH có nút "↻ Cập nhật ngày lễ PH" chạy ngay.
  Ô Chủ nhật = xám đậm nền trơn; ngày loại trừ Admin thêm (nghỉ phép, đào tạo…) = xám nhạt kẻ sọc (v1.660). Lũy kế / Tổng / Báo cáo tồn theo khu vực dùng số đã sửa; ảnh Telegram đã gửi không đổi. "Loại trừ" = xám kẻ sọc chéo, chữ xám (v1.657, trước là be — dễ lẫn với ô vàng/cam); ngày Tổng cộng có 1 số khu vực bị loại trừ = viền nét đứt sẫm (trước là nền hồng). Có chú thích màu trên bảng.
- Lý do giải trình cuối cùng theo tháng (Quản lý tồn): bảng + 2 biểu đồ (tỷ lệ từng lý do; từng lý do chia theo khu vực / nhóm PH),
  tính trên trình duyệt từ cùng dữ liệu bảng. Tên lý do hiện theo ngôn ngữ người xem (bản dịch EN/ID ở Cài đặt › Lý do, v1.663); file Excel cũng dịch theo ngôn ngữ người tải (v1.682).
  **Chủ quan / Khách quan (v1.690):** phân loại lấy từ danh mục lý do (Cài đặt › Lý do chậm), lý do chưa phân loại / không còn trong danh mục = "Chưa phân loại".
  Báo cáo có ô tổng % + số ca từng loại (bấm ô = lọc), biểu đồ thanh chồng 100% theo khu vực (hoặc nhóm PH), cột Phân loại trong bảng + Excel, bộ lọc
  Phân loại chọn nhiều (lọc bảng + 2 biểu đồ lý do; ô tổng + biểu đồ phân loại luôn tính đủ cả 2 phía). Tính trên trình duyệt, không đọc thêm D1.
  Dòng hệ thống tự ghi "Case đã được kết thúc" (lib/autoLogCaKetThuc.ts) KHÔNG phải lý do giải trình → bỏ qua, mỗi ca lấy giải trình cuối cùng còn lại
  trong tháng; ca chỉ có dòng tự động thì không tính (v1.664).
- **Chi tiết ca — ca trước / ca sau (v1.790)**: mở ca bằng cách bấm 1 dòng của bảng dùng chung → popup có cụm "‹ vị trí/tổng ›" (và phím ← / →) đi qua các
  ca theo đúng thứ tự đang hiển thị (đã lọc / sắp, trang hiện tại; bảng phân trang thì chỉ trong trang). Chuyển = thay ca đang mở (không thêm lịch sử
  trình duyệt), giữ tab + chế độ xem. Mở từ tìm nhanh / link / nút lẻ, hoặc đã đi sang ca liên quan (có "← Quay lại") thì không hiện.
- **Chi tiết ca — 2 giao diện (v1.673)**: **v2 "8 bước quy trình" là mặc định**, nút **v1 | v2** trên thanh tiêu đề popup, lựa chọn lưu riêng từng máy
  (localStorage `case-detail-ui`). Luồng 8 bước hiện 1 lần: v2 ở dải 8 ô đầu popup (tab Tiến trình chung của v2 không lặp lại), v1 ở đầu tab Tiến trình
  chung. Điện thoại / popup hẹp ≤ 700px: dải 8 ô cuộn ngang tự tới bước đang xử lý, nút thao tác ghim đáy, popup mở dạng bottom-sheet (v1.678). Tab Tiến trình chung có nút Rút gọn | Đầy đủ (v2 mặc định Rút gọn: mỗi mốc 1 dòng ngày giờ + tiêu đề; v1.679). 8 bước: 1 Khởi tạo (giờ CSKH tiếp nhận) · 2 Xác nhận lịch hẹn (lần hẹn Odoo đầu tiên; không có thì "thời gian hẹn
  xử lý") · 3 Đặt linh kiện (đơn đầu tiên app Đặt mua LK) · 4 Mua hàng (yêu cầu thiếu LK / PO; xong khi mọi yêu cầu có ngày hàng về; có đơn LK mà
  không thiếu = bỏ qua "Kho có sẵn"; chỉ có PO mà mọi PO đã đóng (v1.798): có PO đủ hàng = xong lúc hàng về muộn nhất, toàn PO hủy / SL 0 = bỏ qua "PO đã hủy / SL 0") · 5 Giao LK cho KTV (phiếu xuất kho) · 6 Đóng ca (thời gian hoàn thành) · 7–8 lấy từ App Bảo hành đổi trả (chốt 2026-11-28, v1.676):
  **7 Trả xác = quá trình gửi sửa / đổi mới bảo hành** (chốt lại 2026-12-02, v1.686): bám luồng bảo hành từng đơn vị do App Bảo hành tính (KTV tạo đơn → gửi xe →
  Kho nhận → Admin BH nhận → phân loại → NV sửa chữa / đổi mới → phiếu trả → Kế toán duyệt → Kho gửi trả → KTV nhận; hoặc kết thúc huỷ / chuyển kho / không
  gửi); đang = "Đang chờ: <mốc đang chờ>", xong khi MỌI đơn vị hết luồng (còn đơn chưa tách đơn vị — trừ thùng huỷ — thì chưa xong, v1.687). **8 XN xác = trả xác cho ĐỐI TÁC** (không phải trả KTV — trả KTV thuộc bước 7; hoặc tiêu huỷ / không trả…): "Chờ xử lý xác (n/m)" →
  vào thùng "Chờ trả xác cho đối tác" → kế toán duyệt thùng = xong "Trả xác thành công"; xác kết thúc ngoài thùng — tiêu huỷ / thất lạc / lưu kho / không có /
  xử lý ngoài — cũng là xong; chỉ xong khi bước 7 đã xong (bảo hành chưa xong → "Chờ hoàn tất bảo hành để xác định xác"). Chưa có đơn gửi BH → cả 2 bước
  "Chưa có linh kiện bảo hành gửi nên chưa có xác"; bước 7 xong mà không có xác → 8 bỏ qua "Không có xác". Xác = xác đơn vị Đổi mới / Trừ công nợ + xác
  linh kiện sau sửa chữa. Ca đã đóng không có đơn LK → bỏ qua 3–5; app LK / Bảo hành chưa tải được → "Chưa tải được dữ liệu",
  KHÔNG kết luận bỏ qua. Popup chi tiết (Mở rộng) = 98% × 98% màn hình ở cả v1 và v2. **SLA từng bước** (chốt 2026-11-28, v1.679, chỉ hiển thị — chưa trừ điểm): giờ hành chính (BO / Kho / Mua hàng / Admin BH) = T2–T6 8:00–12:00 +
  13:30–17:30, T7 8:00–12:00, nghỉ chiều T7 + Chủ nhật; giờ KTV = 7:00–19:00 mọi ngày (12h, không trừ chiều T7 / Chủ nhật); cả hai trừ "Ngày loại trừ giải
  trình" của khu vực / nước của ca. Hẹn 2 giờ KTV (nhận ca → lần hẹn đầu) · Đặt LK 8 giờ hành chính (KTV tạo đơn → BO duyệt) · Mua hàng 8 giờ hành chính
  (báo thiếu → Kho/Mua hàng cập nhật thông tin hoặc xác nhận hàng về) · Giao LK 8 giờ hành chính (BO duyệt — hoặc hàng về nếu thiếu → phiếu xuất kho) ·
  Đóng ca 3 ngày làm việc KTV = 36 giờ KTV (KTV nhận LK — hoặc giao LK / hẹn nếu không cần LK → đóng ca) · Trả xác 7 ngày lịch (đóng ca → hoàn tất
  sửa / đổi mới bảo hành) · XN xác 30 ngày lịch (hoàn tất bảo hành → xử lý xác xong). Bước đang chạy tính tới hiện tại ("Trong hạn · còn …" / "Quá SLA …"); câu tóm tắt
  có "N bước quá SLA". v1 và v2 hiện CÙNG thông tin (cùng bộ tính, cùng câu tóm tắt "Đang ở bước … — chờ …", x/8 xong, tổng thời gian) — chỉ khác cách trình bày. Bước "đang xử
  lý" = bước chưa xong đầu tiên (1–6 khi ca mở; 7–8 sau khi đóng). Chỉ HIỂN THỊ: chưa có SLA từng bước, chưa có mã lỗi theo bước. Bộ tính dùng
  chung `lib/buocQuyTrinh.ts`; nội dung từng bước v2 là nguyên khối của v1 (không đổi quyền / thao tác); khoá tab cũ (module ngoài mở ca
  thẳng 1 tab, chip "nhảy tab") được chuyển tới đúng bước / mục ngoài 8 bước. v1: đầu tab Tiến trình chung có luồng ngang 8 bước + "Xem chi
  tiết", mỗi sự kiện gắn nhãn bước (B1…B8), thêm sự kiện lịch hẹn Odoo và mốc gửi xác / kho nhận / admin nhận. Bảng kiểm kê nội dung v1 → v2:
  `docs/kiem-ke-chi-tiet-ca-v1-v2.md`.
- Chi tiết ca: tab "Tiến trình chung" (gộp log nhiều nguồn; đầu tab là luồng xử lý ca dạng ngang, mốc liền nhau cùng đối tượng — 1 đơn
  linh kiện / đơn bảo hành / luồng đổi trả / tranh chấp / cuộc gọi khảo sát + vi phạm — gộp 1 thẻ có luồng ngang mini; log chỉ ghi dữ liệu
  của phiếu xuất kho là log phụ, ẩn mặc định và rút thành chip; chia theo ngày; lọc theo nguồn), tab Mua hàng / Thiếu hàng (từ app Đặt linh kiện; ticket thiếu hàng xong khi có ngày hàng về HOẶC đã "Kết thúc" — không làm ca hết tồn), luồng gửi bảo hành (từ app Bảo hành đổi trả).

## 7. Tổng quát & báo cáo

- **BC KPIs tháng (v1.691; tên menu "BC KPIs tháng" từ v1.696, trước là "Báo cáo tháng"; nhóm Tổng quan)** — chỉ để tải Excel; quyền Admin / TBP DVBH / Giám sát (khu vực phụ trách) / Viewer.
  Server (`routes/baoCaoThang.ts`) trả JSON lấy bằng ĐÚNG hàm + khoá cache của màn gốc, trình duyệt dựng file (`lib/baoCaoThangExcel.ts`):
  - **Hẹn lịch 120'** (theo tháng tiếp nhận): theo KTV (gộp theo mã, tên mới nhất; khu vực / tỉnh = giá trị gặp nhiều nhất trong ca của KTV) —
    % KTV chủ động = (tiếp nhận − nghi ngờ 120') / tiếp nhận; % đã gọi hẹn = (tiếp nhận − (nghi ngờ − gọi được & "Đã hẹn KH")) / tiếp nhận; ca bị tính
    lỗi = dòng vi phạm "Lỗi 120 phút" mới nhất của ca đã xác nhận (QC chốt lỗi, hoặc QC chưa xét mà CSKH kết luận ≠ Không lỗi). Sheet chi tiết: ngày tạo
    log hẹn đầu tiên = `ngay_tao` nhỏ nhất trong `lich_hen` Odoo. Sheet hướng dẫn. Thứ tự sheet (v1.692): Theo khu vực (chỉ MB1..MN3 + tổng DVBH) ·
    Theo KTV (KTV trong từng khu vực DVBH — tính theo khu vực của ca, KTV 2 khu vực có 2 dòng; tổng = tổng sheet khu vực) · Số liệu (mọi KTV) · Chi tiết · Hướng dẫn.
  - **Chỉ số KPI** theo khu vực (cột = khu vực, Toàn bộ = tổng tử / tổng mẫu): SLA + 24h (kỳ trước 12/2026: KRF / B2B = Hãng khác / toàn bộ; từ 12/2026: B2B / KRF / ĐMX / toàn bộ theo luật nhóm ca, cũ + mới) và RTAT
    (từ 12/2026 thêm RTAT + % KTV chủ động 120' + % đã gọi hẹn 120' riêng từng nhóm ca, theo khu vực) từ
    Báo cáo theo ngành; doanh thu LK + DV (điều kiện Báo cáo doanh thu); tỷ lệ lỗi lặp (Ca lặp); hẹn lịch 120' + vi phạm (Quản lý khảo sát); giải trình
    tồn = cộng sổ chốt 17:30 đã/cần, bỏ Chủ nhật + ngày loại trừ. Chi phí lương / hài lòng / khiếu nại / hoàn thành công việc: "Chưa có nguồn".
  - **BC chất lượng kênh trả góp** (v1.698; v1.714 thêm "LK sửa" = mọi linh kiện lỗi KTV khai Odoo, "Linh kiện gửi BH" = mọi đơn bảo hành
    Odoo của ca kèm trạng thái): ca NSKX (đúng điều kiện QL NSKX) + Minh Thành "Hoàn thành XLSC" trong tháng (kể cả ca đã lưu trữ). Cột tính: Nguồn = NSKX / MT, thêm
    "- hết 1 năm" nếu tiếp nhận − ngày lắp (ngày mua, không có thì ngày SX) ≥ 365 ngày; ĐH/LN: tên sản phẩm (không dấu) có "dieu hoa", trừ quạt điều hòa; Tuần = WEEKNUM(ngày HT, 15); Phân loại KH (tên có "kho" → Kho
    NSKX); nguồn gốc lỗi Odoo gộp Lỗi sản xuất (+ nhà máy) / Lỗi lắp đặt / Lỗi khách quan (+ khách hàng, vận chuyển); Nguồn chịu phí: NSKX tra bảng
    (Tại nhà KH / Tại kho × Không / ĐHKK × loại lỗi ưu tiên sản xuất > lắp đặt > khách quan), MT: chỉ Lỗi sản xuất → KRF chịu phí, còn lại MT chịu phí.
  - Số cố định (v1.694, v1.697): mỗi file / tháng / phạm vi lưu 1 bản `precomputed_cache` (khoá `bct:`, không bị dọn). Tháng hiện tại: tính 1 lần / ngày
    (lần tải đầu), cả ngày giữ nguyên. Tháng đã qua: giữ bản đã lưu mãi, chỉ tính lại khi có người bấm Tính lại. Không đổi theo import; nút "↻ Tính lại" tính mới (bản vừa tính < 2 phút thì giữ). File 120' chỉ 1 lần tính khảo sát nhóm khu vực × KTV,
    3 sheet cộng ra từ đó; bước nặng tự thử lại khi D1 báo quá tải. Mỗi thẻ hiện "Báo cáo gần nhất" (giờ + người tạo, v1.695); Tính lại khi số
    hôm nay đã có phải xác nhận trước.
  - Định dạng (v1.693, gói `xlsx-js-style`): tiêu đề xanh chữ trắng, viền mảnh, dòng tổng nền xanh nhạt; tỷ lệ 120' ≥ 90% xanh lá / 54–90% cam /
    < 54% đỏ; số ca lỗi > 0 chữ đỏ; cột Độ khớp KPI xanh lá / cam / xám.
- Kỳ xem Tổng quát: chọn "Theo tháng" (1 tháng) HOẶC "Theo tuần" (tuần ISO, thứ 2 → CN, tính theo ngày hoàn thành; mặc định tuần hiện tại),
  không xem chồng 2 loại; ô kỳ tự ghi đầy đủ kỳ đang xem ("Tháng 11/2026 (hiện tại)" / "Tuần 47/2026 · 17/11–23/11 (tuần này)").
- Bố cục Tổng quát (v1.644): phần điều khiển ~3 dòng — dải "Hôm nay" (số chốt trong ngày: tồn >3 ngày cần GT, thiếu LK, ca lặp, cần
  khảo sát, doanh thu tháng; KHÔNG theo bộ lọc; bấm sang màn tương ứng, rê chuột xem đầu ngày / đã xử lý) · 1 dòng bộ lọc (Khu vực, Hãng,
  Model, Ngành, Tháng/Tuần + kỳ; từ màn tablet trở lên dính dưới thanh trên cùng khi cuộn) · công tắc SLA + 5 thẻ KPI thu gọn. Không có tiêu đề trang.
KPI, pivot theo nhiều chiều (khu vực, KTV, nhóm yêu cầu…), chọn tháng / tuần ISO, SLA ≤8h / ≤24h / ≤48h / ≤72h / ≤168h (= 7×24h, v1.767–1.768; cùng mẫu số ca có giờ hợp lệ, SLA cũ `so_gio_xu_ly` / SLA mới giờ không loại trừ) cạnh tỷ lệ ≤24h CRM,
top 10. **SLA cũ / SLA mới** (2026-11-20): SLA cũ = `dung_han` / `so_gio_xu_ly` từ pipeline (có loại trừ: QuickSight tra ma trận
và tính từ giờ hẹn khi KH hẹn lại; Odoo theo cờ "Trễ SLA khi đóng ca"). SLA mới (không loại trừ) = giờ từ tiếp nhận → đóng ca (liền 24/7)
so với mốc "SLA (giờ)" Odoo 18/30/42/90h, < mốc = Đúng hạn; ca không có mốc dùng SLA cũ → `COALESCE(dung_han_klt, dung_han)`, giờ
`COALESCE(so_gio_xu_ly_klt, so_gio_xu_ly)`; pipeline tính và gửi. Cùng mẫu số (ca tính KPI đã đóng), chỉ từ 11/2026. Công tắc SLA cũ/mới ở
Tổng quát (thẻ, Top 10 KTV, pivot) và QL NSKX; bảng "So sánh SLA cũ / SLA mới" ở Tổng quát; API `thong-ke-ktv` trả cả hai. Lũy kế chỉ SLA cũ.
Hãng (Tổng quát + Doanh thu) và Model (Tổng quát) chọn nhiều từ v1.645: tham số `hang` / `nhom_san_pham` nối "|" → `multiValueAdHocClause` (1 giá trị vẫn `= ?`, bộ lọc / link cũ giữ nguyên), giá trị lưu trên máy vẫn "Tất cả hãng" / "Tất cả Model" hoặc các giá trị nối "|"; hãng đã lưu không còn trong danh sách nước đang xem tự bỏ.
Tổng quát có bộ lọc Ngành (chọn nhiều, tham số `nganh` nối "|", `buildDashboardFilterClause` → `nganh IN (...)`, có lọc thì không dùng số chốt 08:00, giống Model) áp cho KPI, Top 10 KTV, pivot, so sánh SLA; thẻ Báo cáo nhanh 08:00 không đổi theo lọc.
"Báo cáo đúng hạn theo ngành" (từ v1.789 là mục riêng "Báo cáo theo ngành" ở menu Tổng quan › Báo cáo, đường dẫn `/bao-cao-nganh`, quyền theo Tổng quát — trước là tab trong Tổng quát; tuần/tháng chọn ngay trên báo cáo, lọc Khu vực + Ngành + Hãng, kỳ + bộ lọc lưu trên máy): 24h đối tác KRF (Đối tác Karofi/Korihome/Livotec/NSKX/
Purastar/Simple Home) / Hãng khác (kỳ bắt đầu từ 12/2026: 24h KRF / B2B / ĐMX theo luật nhóm ca), SLA, RTAT (giờ TB), tồn bình quân = TB số ca tồn 08:00 mỗi ngày (sổ chốt `backlog_age_daily` dim `nganh_hang` = Ngành × Hãng × Khu vực).
Khu vực lúc import: CRM/Odoo đôi khi ghi TÀI KHOẢN người (CTV/TEST/KTV) vào cột khu vực → import tự đổi về khu vực chuẩn theo mã "(…)" đầu chuỗi
(`lib/khuVucTheoKtv.ts` `MA_KHU_VUC_TAI_KHOAN`: CTV Bắc Ninh / Hải Dương → MB3, GS TEST → KRF bán lẻ, KTV PH Denver `denverym.svph` → MM); ca cũ chuyển bằng
migration (0177, 0182), đánh dấu như sửa tay (`khu_vuc_crm` giữ giá trị CRM). Tài khoản mới bị ghi nhầm → thêm mã vào đây + `KHU_VUC_GOP` + 1 migration.
Thứ tự khu vực cố định trên mọi báo cáo: MB1–3, MN1–3, B2B, KDDV, SCVP, còn lại A-Z (`soSanhNhom`). Mọi báo cáo nhóm theo khu vực gộp mã lạ về khu vực chuẩn trên trình duyệt (`lib/khuVucShortLabel.ts` `khuVucGop` / `gopTheoKhuVuc` / `gopMapTheoKhuVuc`: 2 mã B2B cũ/mới, tài khoản CTV/TEST/KTV, giá trị ghi bằng tên rút gọn), tính lại tỷ lệ từ tổng, bấm dòng đã gộp thì lọc theo mọi mã gốc (nối dấu phẩy). Mọi danh sách ca (từ v1.699, trước chỉ Quản lý tồn) có mẫu cố định
"Báo cáo hài lòng" (v1.787; từ v1.788 là mục riêng ở menu Tổng quan › Báo cáo, dưới "BC KPIs tháng", đường dẫn `/bao-cao-hai-long`, ai thấy Tổng quát thì thấy): khảo sát hài lòng Odoo (`case_khao_sat_hai_long_odoo`) của ca ĐÓNG trong kỳ, theo ngày đóng ca
(giống khối hài lòng của cổng App Mục tiêu); kỳ tuần / tháng; dữ liệu theo nước đang xem + khu vực người xem (D1 bọc phạm vi). Tỷ lệ hài lòng = (Hài lòng + Rất hài
lòng) / số ca có 1 trong 5 mức đánh giá; "KH không đánh giá" / "KH không làm việc trực tiếp" đếm riêng "Không khảo sát được", không vào tỷ lệ. Gồm: 5 thẻ số, xu hướng
theo ngày trong kỳ + 6 tháng gần nhất, bảng theo vùng × nhãn (KRF/B2B từ pipeline), bảng theo KTV hoặc theo trạm, lý do không hài lòng (biểu đồ + bảng), danh sách ca
không hài lòng (tối đa 2.000 ca, bấm mở chi tiết ca). Lọc Khu vực / Nhãn / Trạm chọn nhiều (lọc trên trình duyệt); Excel = bảng theo vùng.
"Form tồn" (52 cột) + nối các cột hệ thống đang tích phía sau (không tích = nối tất cả); file không có cột Quản lý tồn (tuổi tồn, giải trình, PO, đơn LK…) thì các cột đó để trống.
Mọi danh sách ca có 2 mẫu cố định "Mẫu tính lương" (32 cột + Tỉnh mới, Phường / xã mới, cột cuối "Đối tác" = Đối tác chuẩn của ca, xem mục "Đối tác chuẩn" bên dưới) và "Mẫu tính báo cáo" (67 cột = tiêu đề file xuất CRM, v1.651, `lib/exportMauTinhBaoCao.ts`): đọc dòng ca thô, tiêu đề tiếng Việt, ngày/số là ô Excel thật; Tên/Mã linh kiện, Nhóm lỗi, Nguyên nhân lỗi gộp từ "Linh kiện lỗi" Odoo (bỏ trùng, "; "); "Lý do không trả phí" = thu phí Odoo; checkin_time = check-in đầu tiên; Bộ phận xử lý = Khu vực; cột app không lưu (điện thoại, ảnh, CoreDB…) để trống.

**Đối tác chuẩn của ca** (chốt chung toàn hệ thống 2026-12-08, `frontend/src/lib/doiTacChuan.ts` + `routes/doiTac.ts`, migration 0193):
1. Admin đã sửa tay → lấy lựa chọn của Admin (ưu tiên cao nhất). Lưu ở bảng 1-1 `case_doi_tac_sua` (không đụng `case_dvbh` nên import CRM không ghi đè);
   Admin chọn từ `danh_muc_doi_tac` (sẵn NSKX / B2B / Karofi, thêm được tên mới, trùng không phân biệt hoa thường thì dùng tên sẵn có). "Bỏ sửa tay" = xoá dòng.
2. NSKX = điều kiện menu QL NSKX (đối tác NSKX/[NSKX], hoặc tên KH / mô tả lỗi có "nskx", chỉ VN).
3. B2B = luật nhóm ca (VN và mã ca có chữ T hoặc đối tác CRM có "B2B").
4. Còn lại Karofi (kể cả ca nước ngoài).
Hiện ở Chi tiết ca › Phân loại & nguồn gốc › "Đối tác" (nút ✎ chỉ Admin; dòng phụ: Sửa tay / Tự tính, người – giờ – lý do, giá trị tự tính, đối tác CRM gốc) và
cột cuối file Mẫu tính lương. Các luật riêng khác (nút Phạm vi NSKX, nhóm ca báo cáo, menu QL NSKX) chưa đọc đối tác chuẩn / ghi đè của Admin.
Báo cáo chốt ngày ghi sẵn (1 lần đọc nguồn rồi lọc theo từng phạm vi trong bộ nhớ). Ảnh báo cáo hằng ngày gửi Telegram theo phạm vi.

**Phạm vi chốt (v1.646):** người dùng luôn xem 1 nước nên số chốt cho người xem chỉ ghi ở bảng theo nước (VN, VN × NSKX / Không NSKX, PH, ID…).
Phạm vi gốc "Tất cả quốc gia" chỉ còn dòng hệ thống: `canh_bao_ton|all` (giữ hết — nhật ký chuyển cấp TBP/CEO so với ngày trước), `khac|all` +
`chot_xong|all` (giữ 7 ngày — tự ghi log "Case đã được kết thúc", giải trình qua tranh chấp). Không chốt tuổi tồn / tồn KTV cho phạm vi gốc; 2 phạm
vi NSKX / Không NSKX không gắn nước thôi chốt. Cache báo cáo `rpt:%` quá 7 ngày (giữ ≤ 1000 khoá mới nhất) được dọn ở bảng gốc **và mọi bản sao
theo phạm vi** sau mỗi lần import.

**Lưu số chốt 08:00 (v1.647):** giữ đầy đủ 35 ngày gần nhất. Ngày cũ hơn được thu gọn lúc 03:00 VN (`lib/thuGonSnapshot.ts`): chỉ còn tổng
tồn, tồn trên 3/5/7/14 ngày và số theo khu vực (đủ cho biểu đồ "Số ca tồn theo mốc thời gian"), bỏ danh sách ID ca; dòng `canh_bao_ton|all`
giữ nguyên. Không tra lại được danh sách ca của một ngày quá 35 ngày.

**Danh sách tháng (ô chọn tháng, v1.684):** lưu sẵn trong `precomputed_cache` theo từng phạm vi / quốc gia, tính lại sau import. Lưới an toàn: bản lưu
cũ hơn hôm nay (giờ VN) → vẫn trả bản cũ ngay, 1 request duy nhất / ngày / phạm vi bổ sung tháng mới ở nền (chỉ đọc ca đóng từ đầu tháng mới nhất đã có).
Giá trị bộ lọc khu vực / hãng vẫn chỉ tính lại sau import (KHÔNG tự hết hạn — thử ở v1.683 gây quá tải D1, đã rollback).

### Luật nhóm ca B2B / ĐMX / KRF (chốt 05/12/2026, áp dụng từ kỳ 12/2026)

Nơi định nghĩa duy nhất: `backend/src/lib/phanLoaiCa.ts` (`b2bExpr`, `dmxExpr`, `nhomCaExpr`, bản JS `phanLoaiCa`); frontend `lib/nhomCa.ts` (mốc kỳ).
Xét theo thứ tự, dừng ở nhóm đầu tiên khớp:
1. **B2B** = quốc gia VN và (mã ca có chữ "T" — mã TSC… của Odoo và T+số của CRM 3T cũ — hoặc Đối tác có "B2B").
2. **ĐMX** (tên cũ "KHO ĐMX") = Nhóm yêu cầu "XLSC kho ĐMX" hoặc Nhóm KH có "ĐMX", HOẶC Tên KH / Mô tả lỗi / Loại yêu cầu có "đmx" (không phân biệt hoa thường, cả "dmx").
3. **KRF** = ca VN còn lại. 4. **Nước khác** = ca ngoài VN còn lại (chỉ cộng vào Toàn bộ).

Dùng ở: Lũy kế (cột Phân loại: B2B / ĐMX / SỰ CỐ; tháng cũ "KHO ĐMX" hiện thành "ĐMX"; "Tốc độ theo miền" bỏ ca ĐMX), Báo cáo theo ngành và
Chỉ số KPI tháng (kỳ từ 12/2026), Quản lý khảo sát › Báo cáo (nhóm theo "Nhóm ca" / "Khu vực × Nhóm ca", không bấm xuống danh sách được),
Quản lý tồn "B2B ≥1 ngày" (áp ngay, không theo kỳ). Kỳ trước 12/2026 giữ cách tính cũ của từng báo cáo. Chưa đổi: hàng đợi khảo sát loại ca ĐMX
theo tên KH, nhóm "KH ĐMX" ở cảnh báo / tổng cần giải trình.

### Khiếu nại từ App Khiếu nại — tỷ lệ xong trong 48h (v1.730, 05/12/2026)

- Bảng `khieu_nai_ca` (1 dòng / 1 khiếu nại, khoá = mã khiếu nại bên App Khiếu nại; `case_id` = ID CRM liên kết, có thể trống). Chỉ lưu trạng thái và
  kết quả (trạng thái, ngày tiếp nhận / kết thúc / huỷ, nguồn, nhóm yêu cầu / vấn đề, mức độ, kết luận, 4 mục lỗi, đánh giá QL, giờ xử lý hệ thống),
  không lưu tên / SĐT khách. Bản cũ hơn (ngày thay đổi bên App Khiếu nại nhỏ hơn bản đang lưu) không ghi đè.
- 3 đường cập nhật: (1) App Khiếu nại **tự bắn** `POST /api/partner/khieu-nai` sau mọi thao tác ghi (tạo, sửa, tiếp nhận, đóng, chốt, mở lại, huỷ…),
  dùng khoá đối tác sẵn có của App Khiếu nại; (2) nút **"Kiểm tra với App Khiếu nại"** ở BC KPIs tháng › tab Khiếu nại kéo cả tháng
  (`GET /api/ngoai/khieu-nai?thang=` bên App Khiếu nại, Service Binding `KHIEU_NAI_APP` → Worker `tiepnhan`, secret `KHIEU_NAI_APP_API_KEY`);
  (3) mở chi tiết ca có khiếu nại → tự kéo theo ID CRM (bỏ qua nếu vừa đồng bộ < 60 giây).
- **Tỷ lệ xong trong 48h** (giống màn SLA của App Khiếu nại): tập tháng = khác "Huy" và (ngày kết thúc trong tháng, hoặc tháng hiện tại còn mở);
  mẫu số = khiếu nại "Da ket thuc"; tử số = "Da ket thuc" có ngày kết thúc − ngày tiếp nhận ≤ 2 ngày (giờ lịch liên tục). Chia khu vực (gộp mã như
  mọi báo cáo) × nhóm ca B2B / ĐMX / KRF theo ca DVBH liên kết; khiếu nại không có ID CRM / ca chưa về DVBH nằm ở dòng "(Chưa liên kết ca DVBH)".
  Giám sát chỉ thấy khiếu nại của ca thuộc khu vực mình. Cache `khieu-nai/bao-cao-v1`, domain `khieu_nai` + `cases`.
- Chi tiết ca (v1 cột thông tin, v2 đầu trang): khối "Khiếu nại" chỉ hiện khi ca có khiếu nại — luồng ngang Tiếp nhận → Đang xử lý → Chờ chốt kết thúc →
  Đã kết thúc (huỷ = mốc đỏ), huy hiệu "Xử lý N ngày · trong / quá 48h" hoặc "Tồn N ngày", "▾ Xem chi tiết" xổ đủ kết quả.

### Cổng trả số cho App Mục tiêu (v1.732, 06/12/2026 — thay cổng /api/muc-tieu/kpi của v1.731)

- Từ v1.737: tháng trong khoảng hỏi mà chưa từng chốt (vd tháng 10 trở về trước) được chốt ngay ở lần gọi đầu, sau đó dùng số đã chốt; cron 0h vẫn chốt lại tháng của hôm qua + tháng trước.
- Từ v1.733 cổng MẶC ĐỊNH trả đúng mẫu JSON của App Mục tiêu: `tinh_luc`, ngành `loc_tong | loc_nuoc | dien_lanh | gia_dung_lon | gia_dung_nho |
  nang_luong | khac`, vùng `MB1…MN3, B2B-MB, B2B-MN, KDDV, KHAC` (khu vực khác như SCVP gộp KHAC), `h24_dat/h24_tinh`, `chu_dong`, loại KTV `KTV | CTV | Tram`.
  Thêm `&dinh_dang=day_du` để lấy mẫu chi tiết (tên ngành / vùng tiếng Việt, `d24_*`, `ktv_chu_dong`). `tinh_luc` lấy theo các tháng trong kỳ hỏi.
  Cách tính và nhãn KRF / B2B không đổi.

- `GET /api/partner/muc-tieu/bao-hanh?tu=YYYY-MM-DD&den=YYYY-MM-DD`, khoá riêng "App Mục tiêu" (secret `MUC_TIEU_API_KEY`, không cần đăng nhập),
  chỉ số đếm (tử / mẫu), không trả %. Mount trước router `/api/partner`. Hướng dẫn: PARTNER_API_GUIDE mục 16.
- Phạm vi: ca VN, bỏ lưu trữ / huỷ, bỏ 3 khu vực ẩn khỏi báo cáo; cách tính MỚI (SLA / 24h / RTAT không loại trừ). Nhãn: **B2B** = mã ca chứa "T"
  hoặc đối tác chứa "B2B"; **KRF** = còn lại (kể cả ĐMX, hãng khác). Ngành: Lọc tổng (nhóm sản phẩm "Lọc tổng", tách khỏi Lọc nước), Lọc nước,
  Điện lạnh, Gia dụng lớn, Gia dụng nhỏ, Năng lượng, Khác.
- 3 bảng: `kpi` (vùng × ngành × nhãn, theo ngày hoàn thành: ca đóng, SLA đạt / tính, 24h đạt / tính, RTAT tổng giờ / số ca); `hen_120` (vùng × nhãn,
  theo ngày tiếp nhận: tiếp nhận, KTV chủ động = tiếp nhận − nghi ngờ 120', đã gọi hẹn = chủ động + gọi được & KH xác nhận đã hẹn);
  `ktv_chu_dong` (từng KTV: mã, tên, loại KTV / CTV / Trạm theo danh bạ KTV, vùng, nhãn, tiếp nhận, chủ động).
- Chốt đêm 0h VN (giờ 17 UTC trong trigger 03:00 sẵn có, vẫn 4 trigger): tính lại cả tháng của hôm qua vào `mt_kpi_ngay`, `mt_hen120_ngay`,
  `mt_ktv_ngay`, `mt_chot_thang`; tháng trước thêm trong 3 ngày đầu tháng / khi chưa chốt; mỗi tháng bọc lỗi riêng. Admin: `POST /api/partner/muc-tieu/chot-lai`.
- Khối `ton` (từ v1.783 — một nguồn chung với web): đọc bảng `mt_ton_ngay` ghi lúc chốt sáng VN (07:30, "chốt 08:00"), cùng dữ liệu đã cho ra các số
  của Quản lý tồn. Cổng trả số chốt **sáng ngày `den`**; ngày chưa có chốt → `ton` = null (bảng bắt đầu ghi từ 12/12/2026). Theo khu vực (gộp mã cũ / mới)
  × nhãn KRF / B2B: `dang_mo` = ca VN còn tồn lúc chốt (= "Tổng tồn"), bỏ lưu trữ / huỷ + khu vực ẩn; `ton_7_ngay` = tuổi ≥ 7 (= "Tồn trên 7 ngày");
  `ton_cap_ceo` = ca Cảnh báo tồn Cấp 2 gộp đủ 5 chỉ tiêu (tồn > 20 ngày, VIP/S.VIP ≥ 4, Lọc tổng ≥ 5, tranh chấp ≥ 5, luồng đổi trả ≥ 10), 1 ca đếm 1 lần
  (= thẻ "CEO cần giải trình (cảnh báo cấp 2)") — gồm ca đã đóng còn tranh chấp / đổi trả nên có thể > `dang_mo`.
  Web: Quản lý tồn › Báo cáo › thẻ "Tồn theo nhãn KRF / B2B (chốt 08:00)" (chọn ngày chốt, lọc khu vực, Excel) đọc cùng bảng → số web = số API.
- Khối `svip_nskx` (v1.803, chỉ số NSKX-MK2027-23 "Tỷ lệ đạt VIP, SVIP ca của NSKX", Giám đốc chốt 16/12/2026): ca NSKX theo định nghĩa QL NSKX
  (`DK_NSKX`, chỉ VN — KHÔNG bỏ 3 khu vực ẩn), tính KPI, đã hoàn thành, không lưu trữ / huỷ, giờ xử lý 0–8760. Giờ xử lý = giờ lịch liên tục từ "CSKH tiếp nhận"
  tới "hoàn thành" (cả ngoài giờ, không trừ gì). Loại: `svip` = SVIP của QL NSKX; `vip` = nhóm KH có "VIP" mà không SVIP. Đạt: SVIP < 6 giờ, VIP < 24 giờ.
  Mỗi dòng = ngày hoàn thành × khu vực (tên ngắn MB1…) × tỉnh (mới, không có thì cũ) × KTV hiển thị × loại × khung tiếp nhận (`truoc_16h` / `tu_16h`):
  `tong`, `dat`, `g_duoi_4`, `g_4_6`, `g_6_8`, `g_8_12`, `g_12_24`, `g_tren_24`, `tong_gio`. Trả từng dòng theo ngày (không cộng gộp), chốt vào `mt_svip_nskx_ngay`
  cùng lúc các bảng `mt_*` khác. Tháng đã chốt bằng bản cũ (`mt_chot_thang.ban` < 2) được tính lại 1 lần ở lần gọi cổng đầu tiên.
- Từ v1.782 khối `plp` dùng đúng phạm vi trang Tổng quát (bỏ ca lưu trữ / huỷ + khu vực ẩn khỏi báo cáo, gồm "Retail" của PH) → 24h điều chỉnh
  khớp web: Tổng quát, phạm vi PH, chế độ SLA "Cũ", cột ≤24h.
- Nghiệm thu tháng 11 (D1 thật): 6 vùng tiếp nhận 19.380, KTV chủ động 15.405, đã gọi hẹn 16.853, RTAT mới 37,38 giờ (số của trợ lý: 19.378 / 15.403 /
  16.851 / 37,4 — chênh 2 ca về muộn).

### Cổng ca cho app "Mua doanh thu DVBH" (v1.794, 14/12/2026)

- `GET /api/partner/mua-lk/ca?tu&den&page&pageSize` (routes/muaLk.ts), khoá riêng secret `MUA_LK_API_KEY` (so khớp thời gian hằng số), mount trước router
  `/api/partner`. Chỉ đọc, đọc sống. Hướng dẫn: PARTNER_API_GUIDE mục 17.
- Ca hoàn thành (giờ VN) trong [tu, den], tối đa 31 ngày, **chỉ ca VN** (`quoc_gia = 'VN'`, v1.795 — bỏ nguồn PH), bỏ ca huỷ (`huy_bo_at`) + lưu trữ (`archived_at`) như Báo cáo doanh thu; sắp theo id, tối đa 5000 / trang.
- `dt_*` = `case_dvbh.dt_*` (đã gồm số sửa), `nhom_ca` = `nhomCaExpr` (lib/phanLoaiCa.ts), `xuat_hoa_don` = COALESCE(`case_hd_bh.xuat_hoa_don`,
  1 nếu có `don_hoa_don_lk` chưa huỷ, 0), `ktv` = `ky_thuat_vien` gốc "(mã) Tên" (KTV hiển thị trả riêng ở `ktv_hien_thi`).
- Kèm `mo_ta_loi`, `nhom_yeu_cau`, `loai_yeu_cau` (cột gốc của ca, chuỗi rỗng → null) — chủ hệ thống bổ sung 14/12/2026.
- **Nhận DS sửa doanh thu** (19/12/2026, chủ hệ thống chọn *ghi thẳng*): `POST /api/partner/mua-lk/sua-dt` (cùng khoá). App Mua LK soát "Ca DT có vấn đề", sửa DT
  rồi gửi `{id, dt_san_pham, dt_linh_kien, dt_dich_vu, goc_*, ly_do, nguoi}` (tối đa 2.000 ca / lần). DVBH ghi thẳng `dt_*` y như import Excel của
  "Sửa DT · HĐ · BH": bản CRM gốc giữ ở `case_dt_sua` (lần sửa đầu), khoá cả 3 ô trước import CRM (`sua_mask` 7), nhật ký `case_sua_log` nguồn
  "App Mua LK" (`mua-lk`), người = `mua-lk:<email người sửa bên Mua LK>`; "Khôi phục theo CRM" như thường; bump `doanh_thu`. Không xét khu vực.
  **Chặn ghi đè**: `goc_*` (số DVBH app Mua LK thấy lúc sửa) khác DT hiện tại → không ghi, trả `lech_goc`. Số đã trùng → `khong_doi`.

## 8. Lịch chạy tự động (UTC, `wrangler.smarttrade.jsonc`)

| Lịch | Việc |
|---|---|
| `0 1-11 * * *` (8h–18h VN) | Tự chữa ảnh chụp R2 ca đã đóng, làm mới ca lặp, làm ấm cache báo cáo, kéo tồn kho LK |
| `30,40 0,10 * * *`, `15,20,25 10 * * *` | Chốt báo cáo ngày / các đợt thử lại |
| `0 20 * * *` (03:00 VN) | Đồng bộ vi phạm từ Sheet QC; tự thêm ngày lễ PH vào ngày loại trừ giải trình; thu gọn số chốt 08:00 cũ hơn 35 ngày; ngày 1: lưu trữ ca hoàn thành quá 3 tháng (ca tồn giữ vĩnh viễn, log giữ vĩnh viễn) |
| 3 lần / ngày | Đồng bộ 4 Google Sheet cũ (giải trình, giải trình lặp, khảo sát, nạp gas) |

## 9. Kết nối hệ khác

App Đặt linh kiện (tra ca cho đơn, tồn kho, lịch sử LK, đơn theo ca — khớp mã ca trên đơn + mã `DDH-xxxxxx` ghi ở ô "Mã xuất hàng liên quan" của mọi giải trình của ca (v1.665, đơn trạm đặt không chọn ca vẫn hiện ở chi tiết ca); trạng thái đơn hiện ở mọi nơi (chi tiết ca: GT tồn, Mua hàng, Thiếu hàng, NSKX; Hồ sơ linh kiện) = trạng thái MỚI NHẤT: đơn đã duyệt có phiếu xuất kho → trạng thái phiếu (vd "Chờ KTV chuyển tiền"), đơn còn chờ duyệt / chờ hàng → trạng thái đơn — cùng luật cột "ID đặt hàng gần nhất" (v1.666), đặt lõi) · App Bảo hành đổi trả · App EO mua hàng (PO) · App Khiếu nại
(tra ca CRM) · Vi phạm (`vipham`, Service Binding) · Pipeline QuickSight (import tự động + làm mới báo cáo) · Odoo. API đối tác: `PARTNER_API_GUIDE.md`.

`GET /api/partner/case-lookup` trả kèm `preview.lich_hen` = log hẹn lịch Odoo đã chuẩn hoá (tạo lúc, hẹn lúc, lý do = KTV hẹn / KH hẹn lại lịch, trạng thái,
ghi chú, ảnh), sắp theo thời điểm tạo — app Vi phạm hiện "Lịch sử hẹn lịch" cho KTV khi giải trình (v1.685).

**Ảnh & video Odoo trong chi tiết ca** (`anh_video_odoo`, v1.717): mỗi file có `url` = link `/ts/media/` cố định (phải đăng nhập OCRM) và, khi pipeline
bật `ODOO_SEND_MEDIA_SHARE`, `share_url` = link công khai có hạn (Odoo ký, mở không cần đăng nhập). Có `share_url` → ô ảnh tải ảnh thật làm xem trước, bấm mở ảnh gốc
công khai; ảnh tải lỗi (hết hạn) → hình minh hoạ theo loại + bấm mở `/ts/media/`. Video không tải trước: mở link công khai khi ít nhất 1 ảnh cùng ca tải được (cả ca
ký cùng lúc), ngược lại mở `/ts/media/`. Ca chưa có `share_url` hiện như cũ. Import lưu nguyên mảng JSON (không đổi backend).

## 10. Quy ước bắt buộc

Mọi thời gian lưu giờ Việt Nam (`nowVN()`), không dựa vào DEFAULT UTC của schema. D1: ≤ 100 tham số / câu, ≤ 100 cột / bảng, tính phí theo
dòng quét — giữ ngân sách đọc (`KE_HOACH_TOI_UU_D1.md`).

**Giao diện (gam màu + phông chữ)** là tuỳ chọn riêng từng máy (localStorage `theme-config`, Cài đặt cá nhân → Giao diện), mặc định **"Apple"** từ v1.672
(máy đã từng lưu gam khác giữ nguyên lựa chọn; trước đó mặc định "Đại dương").
Gam **Apple** (v1.671, phong cách sếp chọn — skill `giao-dien-apple`): ngoài màu còn bật lớp kiểu dáng `html[data-ui-style="apple"]` trong
`tokens.css` — bảng màu iOS, phông hệ thống kiểu San Francisco (chỉ khi đang để phông mặc định Inter), thẻ trắng bỏ viền thay bằng bóng mềm,
bo góc lớn hơn, nút chính viên thuốc, thanh trên kính mờ, menu bên sáng. Vòng viền tím của ô nhập giữ nguyên. Gam khác không bị ảnh hưởng.

**Khung giao diện Apple 3 cột (v1.706, Giám đốc duyệt demo 04/12/2026 — giai đoạn 1 chuyển giao diện)**: mặc định mọi máy dùng **khung mới**
(`layout/KhungMoi.tsx`): cột 1 thanh icon xanh (`#4aa0f6 → #2275d6`) = 7 nhóm (Tổng quan · Quản lý tồn · Tranh chấp · Khảo sát · Linh kiện · Vận hành ·
Hệ thống — `layout/navMoi.ts`, chỉ xếp lại module sẵn có, quyền module không đổi); cột 2 = module của nhóm kèm số đếm (cùng `/notifications/count` như menu
cũ); thanh trên = tiêu đề module + chỗ bộ lọc riêng của module (headerExtra) + ô tìm ca ID/Serial + tra tồn LK + ≡ BỘ LỌC (Quốc gia / Phạm vi / Địa giới;
màn ≥ 1600px hiện thẳng trên thanh); Thông báo, Tài khoản (ngôn ngữ, cài app, đăng xuất, đổi giao diện) là tấm trượt. **Huy hiệu Thông báo** (v1.725,
cả giao diện cũ / mới) chỉ đếm phần TĂNG THÊM của (cần giải trình + chờ QC chốt) so với lần mở bảng Thông báo gần nhất ("+N"); mở bảng = đã xem → mất số;
tổng giảm thì mốc hạ theo (localStorage `dvbh_tb_da_xem:<email>`, theo tài khoản + máy); điện thoại < 980px: thanh ứng dụng
xanh + tấm lưới chuyển mục. Nội dung 21 module và popup chi tiết ca **giữ nguyên** (chuyển dần ở giai đoạn sau). CSS khung (`gd/demo.css`, `gd/bo-sung.css`
của kit + `gd/xanh-dvbh.css`) chỉ nạp khi đang ở khung mới.
**Cờ Giao diện mới / cũ** lưu theo máy (localStorage `dvbh_giao_dien_khung` = `moi` | `cu`, `lib/giaoDienKhung.ts`; đổi ở Tài khoản, menu tài khoản bản cũ,
Cài đặt cá nhân): ở bản mới **gam màu / phông cá nhân không áp dụng** (luôn gam Apple), bản cũ dùng như trước.
**Đường dẫn (router, cả 2 bản)**: mỗi module 1 đường dẫn `/<khoá module>` (vd `/backlog`, `/survey`); ca đang mở = `?ca=<ID>` — nút Back trình duyệt quay
lại ca trước / đóng popup, tải lại trang hoặc gửi link vẫn mở đúng ca; khoá không có quyền → module đã lưu trên máy / module đầu tiên. Worker trả index.html
cho mọi đường dẫn ngoài `/api/*` (`not_found_handling: single-page-application`).
**Bảng dùng chung kiểu Apple (v1.707, GĐ2)**: ở khung mới, `PaginatedTable` (bảng phân trang chung, ~20 màn) vẽ theo kit — khung bo tròn, tiêu đề
dính khi cuộn, mũi tên sắp xếp, nút phễu lọc, cột đang lọc tô cam; **bảng chính** của màn đưa "tên bảng · x / y dòng · Cột ▾" lên dải mỏng dưới thanh
trên (máy tính); chip "Cột: giá trị ×" của cột đang lọc nằm trên bảng; phân trang « ‹ Trang x / y › ». Lọc / sắp xếp / phân trang **vẫn gửi lên server**
như cũ; ẩn-hiện / kéo đổi vị trí / đổi độ rộng cột lưu đúng khoá cũ `col-config:*`, `col-widths:*`. Ô không xuống dòng như bảng cũ (`table.dense`).
Điện thoại: dạng thẻ (cột 1 = tiêu đề, 2 cột kế = dòng phụ, 3 cột sau = ô nhỏ có nhãn) + hàng chip lọc từng cột; nút "▦ Dạng bảng" xem đủ mọi cột.
Bản cũ: bảng giữ nguyên.
**GĐ3 — chuyển từng màn (từ v1.708)**: khung mới có **dải 2** dưới thanh trên = bộ lọc riêng của màn (headerExtra, trước ở hàng 1) + công cụ bảng chính;
hàng 1 chừa chỗ cho **tab chữ** của màn (`Tabs lenTren`); màn có tab thì 2 ô tìm thu thành nút 🔍 (bấm mở, tạm ẩn tab) và < 1600px ẩn tiêu đề hàng 1.
**Thanh việc đáy** (`components/ThanhViec`, kit) cố định sát đáy: viên đen = việc / nhóm đang xem, vai trò, mô tả 1 dòng, 1 nút chính, nút phụ (⋯).
Bảng chung nhận `locTren` / `congCuTren` (bộ lọc, ⬇ Excel) để đưa lên dải 2.
- **Quản lý tồn (v1.708)**: 6 tab lên thanh trên; Danh sách chi tiết: Nhóm / tuổi tồn / ô tìm ID + ⬇ Xuất Excel lên dải 2, "⟳ Đồng bộ trước khi tải" + trạng thái
  đồng bộ ở thanh việc đáy (nhóm "Ca đã đóng" giữ hộp cũ vì không dùng bảng phân trang); Báo cáo: "🔄 Kiểm tra hôm nay" (tạm tính tỷ lệ GT) ở thanh việc đáy.
  Nút Excel của từng thẻ báo cáo giữ cạnh thẻ. Bản cũ không đổi.
- **Đang chờ ai (v1.752)**: bước đang dừng của luồng 8 bước ghi rõ vai trò đang chờ, suy từ trạng thái đơn / phiếu xuất / ticket thiếu hàng của app Đặt mua LK:
  bước 3 có đơn nhưng mọi đơn còn chờ duyệt → bước 3 CHƯA xong, "Chờ Trạm duyệt / TBP xác nhận / Tác nghiệp (TN) duyệt đơn LK"; chưa có đơn → "Chờ KTV / Giám sát
  đặt linh kiện"; bước 4 theo sự kiện cuối của ticket thiếu: "Chờ Kho tiếp nhận yêu cầu thiếu LK" → "Chờ Mua hàng báo ngày hàng về" → "Chờ Mua hàng: hàng chưa về
  (dự kiến về dd/mm)", Kho từ chối → "Chờ KTV sửa thông tin"; bước 5 chỉ xong khi KTV đã nhận hàng (hoặc kho kết thúc / trừ kho) — trước đó "Chờ Kho tạo phiếu
  xuất kho" / "Chờ Kế toán duyệt phiếu xuất" / "Chờ Kho gửi hàng cho KTV" / "Chờ KTV nhận hàng" (SLA bước 5 vẫn tính tới mốc phiếu xuất); bước 6 "Chờ KTV / Trạm
  xử lý và đóng ca"; 7–8 lấy ghi chú "Đang chờ: …". Chưa tải được dữ liệu đơn LK → "chưa rõ đang chờ ai" (không đoán). Hiện ở câu tóm tắt, ô bước, thẻ bước
  ("⏳ Đang chờ: …"), luồng ngang v1 và chip vai trò trên thanh việc đáy popup.
- **Chi tiết ca (v1.709)**: vẫn là popup (Mở rộng 98% / Ngắn gọn trượt phải, v1 tab / v2 8 bước) nhưng ở khung mới: thanh tiêu đề kính mờ (tiêu đề + huy hiệu;
  v1/v2, Ngắn gọn/Mở rộng, ✕); **thanh việc đáy popup** = "Bước N · tên ngắn" (bước hiện tại của 8 bước, hoặc "✓ Đã đóng ca") + vai trò thường làm bước đó + câu
  tóm tắt; nút chính "+ Thêm giải trình" (người có quyền giải trình); nút phụ / ⋯: Tạo vi phạm thủ công, 🔗 Link CRM, 🔄 Đồng bộ lại (ca đã đóng, dữ liệu lưu
  máy), Hủy ca / Bỏ hủy ca (Admin). Các nút này không còn ở thanh tiêu đề / thẻ tóm tắt v2 / hàng "Lịch sử giải trình". Tấm ⋯ lớp 70 (trên popup 50).
- **Thanh trên (v1.752)**: màn có tab chữ vẫn hiện sẵn ô "Tra cứu ID/Serial" (tìm ca); ô tra tồn LK nằm sau nút 🔍. Chip bộ lọc riêng của màn
  (Quản lý tồn › danh sách, QL NSKX — `components/BoLocMan.tsx`) nằm trong tấm "≡ BỘ LỌC" mục "Bộ lọc của màn này" (trên "Phạm vi chung"); nút BỘ LỌC hiện số
  bộ lọc đang bật. Bản cũ giữ dải chip tại chỗ.
- **Quản lý khảo sát (v1.710)**: tab chính (Báo cáo · Danh sách chi tiết · Nhập Excel · Danh sách loại trừ · Theo dõi KTV loại trừ) lên thanh trên; bộ lọc khu vực
  lên dải 2 (module nay nhận headerExtra); ⬇ Xuất Excel của danh sách lên dải công cụ bảng (cả 3 bảng: Cần gọi / Quá hạn, Chờ QC · Đã xử lý · Vi phạm đã chốt,
  Lịch sử khảo sát); thanh việc đáy: nút chính "🎧 Vào chế độ gọi" (CSKH / TN CSKH / TBP CSKH / Admin), nút phụ "⇄ Gán CSKH hàng loạt" (TN / TBP CSKH, Admin;
  chỉ tab con Cần gọi). Tab con, thanh lọc nhanh và nút từng dòng (Báo cáo cuộc gọi, Phân công) giữ trong trang; màn Chế độ gọi giữ nguyên.
- **Menu nhánh cột 2 (v1.757)**: màn có tab trên thanh trên bật `menuNhanh` (hiện: Quản lý tồn) thì các tab hiện thêm thành mục con thụt vào dưới
  module ở cột 2 (máy tính, cột 2 đang mở); tab trên thanh trên vẫn giữ. v1.758 bật thêm Khảo sát, Tranh chấp, KN.
- **Tranh chấp, KN (v1.711)**: 7 tab lên thanh trên (v1.756: nhãn ngắn Chờ xử lý · Đổi máy · Chờ AI · Đổi trả · Luồng đổi trả · Tiến trình · Bỏ qua,
  rê chuột thấy nhãn đầy đủ; mọi màn có tab trên thanh trên: tràn thì nút ‹ › + mép mờ; mọi thẻ số trong màn kiểu gọn);
  tab Tiến trình (v1.757): bảng kiểu Excel (lọc chọn nhiều / sắp xếp trên tiêu đề, gửi `loc_cot` / `gia_tri_cot` / `sortBy` lên `/tranh-chap/tien-trinh`;
  lọc cột Trạng thái thì bỏ mặc định "chỉ đang mở"), Hạn chọn nhiều (HOẶC) trong Lọc thêm, thẻ số bấm = đặt lọc trạng thái / hạn (thẻ đang bật tô viền),
  dòng "Đang lọc" (chip × từng lọc ngoài cột + số dòng khớp / đang mở + Xoá tất cả lọc); bỏ ô chọn 1 giá trị Phân loại / Mức độ / Trạng thái / Người xử lý; bộ chọn tháng dùng chung ở dải 2 (như trước, headerExtra); tab "Chờ xử lý": khu vực / tỉnh / nhóm KH / tìm
  ID + "📥 Tải danh sách chi tiết" lên dải công cụ bảng, "📥 Import tranh chấp theo ID" (người có quyền import) ở thanh việc đáy. Tab Quản lý tiến trình và các tab
  khác giữ hàng lọc / thẻ số trong trang. Dải 2 nhiều bộ lọc tự xuống dòng (không bóp chữ).
- **Ca thiếu linh kiện (v1.712)**: 4 tab (Báo cáo · Danh sách chi tiết · Linh kiện thiếu · Cấu hình kho) lên thanh trên; bộ lọc chung (tuổi tồn: tất cả / trên 1·3·5·7·14 ngày (14 từ v1.771) / tùy chỉnh…) ở dải 2 như trước;
  Danh sách: ⬇ Xuất Excel lên dải công cụ bảng; Linh kiện thiếu: "🔄 Đồng bộ PO" + giờ đồng bộ ở thanh việc đáy. Excel của thẻ báo cáo / bảng linh kiện giữ cạnh thẻ.
- **Danh mục linh kiện (v1.712)**: ô tìm mã / tên + bộ lọc Đặc thù / Only sửa chữa / Hiển thị + ⬇ Xuất Excel lên dải công cụ bảng; khi danh mục KHÔNG khoá:
  thanh việc đáy "+ Thêm linh kiện" (chính), "🔄 Đồng bộ từ Google Sheet", "📥 Nhập ảnh demo hàng loạt" (phụ). Hiện danh mục đang khoá (đồng bộ từ app Đặt mua LK)
  nên không có thanh việc. Đặt mua LK / Đơn trả hàng đang tạm ẩn cho mọi người — chưa chuyển.
- **Nhóm Vận hành (v1.713)** — tab chính của cả 5 màn lên thanh trên; Excel của bảng chính lên dải công cụ bảng (Excel của thẻ báo cáo giữ cạnh thẻ):
  Nạp gas (bảng "Ca đánh giá nạp gas"); Ca lặp (bảng "Danh sách ca lặp"; thanh việc "⬆ Import giải trình lặp" — người có quyền; tab Blacklist: "+ Thêm serial");
  QL NSKX (thanh việc "⟳ Đồng bộ đơn lõi lọc" + lần đồng bộ gần nhất — người được xác nhận; "🛒 Đặt lõi hàng loạt" giữ cạnh bảng vì có hộp hỏi riêng);
  Danh sách tổng (2 bảng "Ca đang tồn" / "Theo tháng" — v1.747 bảng ca đã đóng có ô chọn kỳ "Tháng | Tuần | Từ – Đến", cả 3 lọc theo NGÀY HOÀN THÀNH
  (`thoi_gian_hoan_thanh`, khoá file R2 từng ngày); Tuần = tuần ISO thứ 2 → CN (◀ ▶, Tuần này); Từ – Đến tính cả 2 đầu, tối đa 2 tháng lịch (v1.756: Đến ≤ Từ +
  2 tháng − 1 ngày, ô Đến ngày chặn sẵn; dài hơn thì cắt và báo); Từ > Đến thì đổi chỗ. Số dòng + Xuất Excel theo đúng kỳ + Khu vực / Hãng / ID đang lọc. Không gọi `/cases/tong-hop`, không đọc
  thêm D1 ngoài manifest tháng (đã cache) — khoảng vắt nhiều tháng gọi manifest từng tháng; v1.748 dải lọc gọn: Khu vực + Hãng vào "≡ Lọc thêm", tiêu đề bảng "Ca đã đóng"); Sửa DT · HĐ · BH (thanh việc "⇩ Import Excel sửa DT / HĐ / BH"; chọn tháng ngay dưới tab; nút
  "＋ … thủ công" / Đồng bộ đơn hóa đơn giữ trong từng tab).
- **Nhóm Tổng quan / báo cáo (v1.715)**: Tổng quát (Tổng quát · Báo cáo theo ngành), BC lũy kế (Tổng quan · Tốc độ theo miền · Nhập dữ liệu), BC vi phạm (Tổng quan ·
  Đa chiều · Điểm thẻ · Tất cả vi phạm) — tab lên thanh trên. BC vi phạm: bộ lọc chung (khu vực, KTV, nhóm KH, nguồn CRM, tháng) lên dải 2 (module nhận headerExtra);
  tab Tất cả vi phạm: ô Trạng thái + ⬇ Xuất Excel lên dải công cụ bảng; nút Chốt / Bỏ từng dòng giữ trong bảng. BC doanh thu (không có tab, Excel theo từng thẻ) và
  BC KPIs tháng (1 thẻ chọn tháng + Tải Excel / Tính lại — chính là nội dung màn) giữ nguyên bố cục trong khung mới. "Nhập RTAT" (lũy kế) là nút từng dòng, giữ tại chỗ.
- **Nhóm Hệ thống (v1.716)**: Import data — thanh việc đáy "🔄 Làm mới báo cáo" (chính) + "🩹 Tự vá ngay" (Admin; 2 thẻ giải thích giữ lại), 7 tab tên dài giữ trong
  trang (không vừa thanh trên); Quản lý User — 5 tab lên thanh trên, ô tìm email / tên + vai trò + màn hình + ⬇ Xuất Excel lên dải công cụ bảng, Duyệt / Từ chối /
  Phân quyền giữ trên từng dòng; Settings — ~27 tab giữ trong trang (tự xuống dòng), nút Excel của từng mục cấu hình giữ trong mục, nút "+ Thêm …" xuống thanh việc đáy (Đợt B); Cài đặt cá nhân — không đổi.
- **Tình trạng GĐ3 (v1.716)**: mọi màn trên menu đã chạy trong khung mới theo khuôn trên; còn Đặt mua LK / Đơn trả hàng (tạm ẩn toàn hệ thống — chuyển khi bật lại).
- **Đợt A "da chung" (v1.718, sau đánh giá theo skill giao-dien-apple 05/12/2026)** — chỉ khung mới, bản cũ không đổi: ô nhập / select / textarea trong nội dung
  module, dải 2, tấm trượt, popup và chi tiết ca: không viền, nền xám, bo 10px, focus nền trắng + vòng xanh; 2 ô tìm trên thanh trên kiểu viên thuốc. Tab con trong trang
  (`Tabs` không `lenTren`): viên thuốc, tab chọn nền đen, tự xuống dòng (Settings hết bị cắt). `StatCard` cỡ thường số 21px, đệm gọn; spotlight = nền tím nhạt
  (bỏ gradient + quầng sáng); thẻ "Cảnh báo tồn" của Quản lý tồn = thẻ trắng số 21px tô cam / đỏ (bỏ khối gradient đặc). Popup (`Modal`) + chi tiết ca: lớp phủ đen 28%
  + mờ 8px, tiêu đề kính mờ, nút đóng tròn 30px. Thanh việc đáy (`ThanhViec`, không `trong`) gắn thẳng vào `#gd-goc > .app` (portal) — không còn nháy sai chỗ khi mở màn.
- **Đợt B "lọc chọn nhiều" (v1.719)** — cả 2 bản giao diện: các bộ lọc theo danh sách còn chọn 1 nay dùng `MultiSelectFilter` (tìm không dấu, Chọn tất cả /
  Bỏ chọn tất cả, số đã chọn, nút × xoá ngay trên ô, tóm tắt "Giá trị A +2"; khung mới = ô viên thuốc, đang lọc tô xanh). Giá trị nối `|`, nhiều giá trị = HOẶC,
  giá trị đơn cũ (đã lưu trên máy) vẫn chạy. Danh sách tổng: Hãng (server `/cases/tong-hop` lọc IN; tab tháng lọc trên máy). Ca thiếu linh kiện: Model, Đối tác
  (`dimAdHocClause` nhận nhiều giá trị -> mọi chỗ khoan theo 1 chiều cũng nhận được). Báo cáo vi phạm: KTV (`ktvLocClause` HOẶC từng KTV, mỗi KTV vẫn khớp mọi tên
  cùng mã; tối đa 25 KTV / lần lọc), Nhóm KH, Trạng thái (danh sách — HOẶC các điều kiện trạng thái, cả nhánh vi phạm gán KTV). Theo dõi loại trừ (khảo sát): Loại lỗi.
  Lý do giải trình (PH): Nhóm PH. Giữ chọn 1 (ngoại lệ của luật): tháng / tuần / kỳ, "xem theo / nhóm theo / sắp xếp", bộ lọc có / không, ngưỡng "Trên N ngày",
  "Nhóm" của Quản lý tồn (chọn nguồn dữ liệu — snapshot 08:00 hay tính sống), Tỉnh → Huyện lồng nhau ở Khảo sát. Settings khung mới: nút "+ Thêm …" của tab đang
  mở xuống thanh việc đáy (nút đầu = nút chính, còn lại = thao tác phụ), bản cũ giữ tại chỗ.
- **Đợt C "bảng dùng chung" (v1.720)** — cả 2 bản giao diện: bảng đã tải hết về trình duyệt dùng `components/ui/BangMay.tsx` (bọc `PaginatedTable` + lọc / sắp
  xếp kiểu Excel phía trình duyệt `lib/locCotClient.ts`, 20–100 dòng / trang, "Cột ▾", thẻ trên điện thoại). `PaginatedTable` thêm `dongTong` (dòng Tổng cộng ghim
  đầu bảng, BangMay tính lại theo các dòng SAU lọc cột — cộng tử / mẫu rồi mới ra %, cột không cộng được giữ "—") và `khongLenTren` (bảng phụ không chiếm dải công
  cụ thanh trên; BangMay mặc định là bảng phụ, `chinh` = bảng chính). Bấm dòng / bấm ô số giữ nguyên hành vi cũ (lọc khu vực, mở danh sách ca, tick tỉnh…).
  Đã chuyển 24 bảng: Import (lịch sử import, ca đã hủy), Khảo sát › Danh sách loại trừ, Ca thiếu LK (linh kiện đang thiếu, báo cáo theo chiều), BC vi phạm
  (phân tích đa chiều, điểm thẻ KTV), Tồn kho LK › Cấu hình kho, BC doanh thu (theo tỉnh, theo KTV), Ca lặp (khu vực, top 10 KTV), Tranh chấp (báo cáo
  khu vực, nhân sự tồn ×2, đòi đổi máy theo khu vực), Tổng quát (pivot, so sánh SLA cũ / mới, báo cáo ngành), Nạp gas (báo cáo), QL NSKX (báo cáo),
  Quản lý tồn (báo cáo tồn theo chiều, số ca tồn theo mốc); Sửa DT · HĐ · BH bỏ bản chép riêng, dùng BangMay. Giữ bảng tự viết (không hợp khuôn bảng
  danh sách): bảng ma trận theo ngày (Quản lý tồn: tồn theo khu vực × ngày, tỷ lệ giải trình theo ngày; Tồn theo KTV; Lũy kế tốc độ miền), bảng tiêu đề
  2 tầng của Khảo sát, bảng nhập liệu cấu hình (Quốc gia, Quy đổi tỉnh, option Mua hàng trong Settings), bảng xem trước trong popup (Đặt lõi NSKX),
  kết quả ô tìm tồn kho, bảng phân tầng Khu vực / Nhóm / Trạm của Lý do giải trình, các bảng phụ trong Hồ sơ linh kiện / LK tương đương / NSKX của chi tiết ca.
  Gỡ bản cũ (GĐ4) chỉ khi bảng kiểm `docs/chuyen-doi-giao-dien/BANG_KIEM_CHUC_NANG.md` tick đủ (kiểm tay từng chức năng nghiệp vụ trên khung mới).
- **Đợt D "thành phần chung" (v1.726, sau đánh giá lần 2 theo skill 05/12/2026)** — chỉ khung mới, bản cũ không đổi: `Btn` = viên thuốc không viền (thường nền
  rgba(0,0,0,.05) chữ đen 500; chính #0071e3; nguy hiểm nền đỏ nhạt; bấm co .97); `Badge` viên thuốc, bỏ kiểu khối màu đặc chữ trắng (`solid`); emoji đầu nhãn
  nút (⬇ 🔄 🗑 ✏️ ＋ ✓ ⏳…) của `Btn` + thanh việc đổi thành icon nét của `lib/icons.tsx` (`lib/iconNut.tsx`, chuỗi tr() giữ nguyên). Ô chọn iOS dùng chung
  `components/ui/ONhom.tsx` (rãnh xám, mục chọn nền trắng) thay 9 nhóm nút tự viết (SLA cũ / mới, Tháng / Tuần, Theo tuần / tháng, Số ca / %, Số ca tồn / Biến
  động, Còn hiệu lực / Tất cả, v1 / v2 + Kiểu 1-3 của chi tiết ca) và 14 ô chọn chế độ ≤ 4 lựa chọn (`<Select seg>`: cách xem, nguồn CRM, có / không, trạng
  thái 2 chiều…); 3 ô chọn trên thanh trên (Địa giới, Quốc gia, Ngôn ngữ) theo kiểu iOS bằng CSS. Nút ◀ ▶ chọn tuần = nút tròn. Biểu đồ (`ChartCanvas`): bảng
  màu cũ tự đổi sang màu hệ thống iOS theo nghĩa (chuỗi chính xanh dương, xong xanh lá, đang xử lý cam, lỗi đỏ, đặc biệt chàm / tím, khác xám), phông hệ
  thống, số trên cột xám #6e6e73, biểu đồ không có số hiện "Chưa có dữ liệu". `HeroStat` bỏ vạch màu trái 4px. Bảng trống ẩn dải phân trang.

## Cửa sổ thông tin eOffice (popup Giám đốc)

`GET /api/cua-so` (không cần đăng nhập) → Worker gọi `csApi` eOffice bằng secret `CUA_SO_KHOA`, đệm 60 giây, kèm tranh SVG. Frontend `CuaSoThongTin` hiện mỗi lần mở app (và khi quay lại sau ≥ 10 phút ẩn), nút "Vào app" khoá theo `khoaNutGiay`. Lỗi / chậm / chưa có khoá → không hiện, vào app bình thường. Cùng 1 bộ mã ở mọi app hệ DVBH (bản gốc ở linh-kien-app).
- **Đợt E "công cụ lên trên, tác động xuống dưới" (v1.727)** — chỉ khung mới, máy tính (điện thoại vẽ tại chỗ 1 hàng gọn), bản cũ không đổi:
  `components/LocTren.tsx` đưa khối bộ lọc của màn lên dải 2 dưới thanh trên (ô `.dai2 .tb-module`); bộ lọc phụ (`them` hoặc bọc `<LocPhu dangLoc>`) vào nút
  "≡ Lọc thêm (n)" mở tấm trượt. Áp: `FilterBar` (Tổng quát, Doanh thu: Khu vực + kỳ trên dải 2; Hãng / Model / Ngành vào Lọc thêm), Lũy kế (Tháng / Khu vực /
  Hãng trên; 8 chiều còn lại + chọn nhanh + Xóa lọc vào Lọc thêm), Tranh chấp 7 tab (Khu vực, trạng thái, Của tôi, ID trên; tỉnh / nhóm KH / phân loại / mức độ
  / hạn / người xử lý / bước vào Lọc thêm), Khảo sát (Báo cáo: chiều xem + tháng; Danh sách: tháng + ID; còn lại vào Lọc thêm), Nạp gas, Ca lặp, Danh sách tổng,
  Sửa DT, BC KPIs tháng, Users › Lịch sử đăng nhập, Theo dõi KTV loại trừ. 14 bảng báo cáo chính của tab (`BangMay chinh`) đưa tên + số dòng + Cột lên dải
  trên; hàng công cụ của thẻ (nhóm theo, tìm, ↓ Excel) lên theo. Thanh việc: `useViecThem(id, viec)` cho component con thêm nút vào thanh việc của màn —
  "Đặt lõi hàng loạt" (QL NSKX), "Thêm HĐ thủ công" + "Đồng bộ đơn hóa đơn" (Sửa DT), "Đồng bộ tồn kho" (Ca thiếu LK, Cấu hình kho có thanh việc riêng),
  "Cập nhật báo cáo" (Khảo sát). Giữ tại chỗ: nút của từng thẻ nguồn (Import "Đồng bộ ngay" theo từng sheet, "Tính lại" từng báo cáo KPIs) và nút lưu của form.
  Settings: 17–21 mục cấu hình vào CỘT 2 (`components/MucCon.tsx`, ô `#side-con` trong KhungMoi; cột 2 thu gọn / điện thoại -> tab như cũ), tên bảng = tên mục.

## Khu vực PH — Nhóm trạm PH (v1.760, 2026-12-08)

- Khu vực PH "MM" được TÁCH theo KTV thành khu vực con ghi thẳng vào cột khu vực của ca (mọi báo cáo, bộ lọc, cột Khu vực, phân quyền theo):
  MM-KRF, MM-Brills (danh sách KTV cấu hình), KTV còn lại → "Sales team". So khớp mỗi dòng cấu hình với "Trạm / KTV" và "KTV triển khai": CÙNG TÊN (bỏ "(mã)"
  đầu và "(email)" cuối, không phân biệt hoa thường / khoảng trắng) HOẶC CÙNG EMAIL; dòng cấu hình thiếu ngoặc / chỉ có email vẫn khớp (v1.769). Cấu hình chung ở Settings › Nhóm trạm PH (Admin sửa, lưu = áp ngay); bảng `cai_dat_he_thong` khoá `nhom_tram_ph`.
- Áp dụng: lúc import (dòng khu vực "MM" → khu vực con); lúc lưu cấu hình (ca PH thuộc họ MM — MM + tên khu vực con cũ / mới — được gán lại, bỏ ca Admin
  sửa tay khu vực); lần đầu sau deploy cron mỗi giờ lưu cấu hình mặc định + áp. Người phụ trách / được xem khu vực họ MM được cộng đủ khu vực con mới.
- "Retail" (PH) ẩn khỏi báo cáo (thêm vào `KHU_VUC_AN_KHOI_BAO_CAO`). Tổng quát "Thu gọn theo nhóm PH" và báo cáo Lý do giải trình dùng cùng cấu hình
  (nhóm mặc định = khu vực còn lại).
- Số chốt giải trình 17h30 lịch sử của cả họ MM (dòng "MM" trước khi tách, dòng "Sales team"… chốt theo cấu hình cũ) được CHIA LẠI theo khu vực hiện tại (v1.791–1.792; từ v1.793 có nút ở Settings › Nhóm trạm PH › "Chạy lại số chốt giải trình theo khu vực mới", route `POST /api/settings/nhom-tram-ph/tach-so-chot`,
  xem trước rồi mới ghi): danh sách ca cần GT của ngày (đã lưu lúc chốt) chia theo khu vực hiện tại của từng ca; đã GT = có giải trình từ mốc 08:00 tới
  lúc chốt. Ngày không còn danh sách chỉ tách được khi ngày đó đạt 100% (dựng lại từ giải trình trong ngày, phải đếm đúng số cần GT). Tổng cần / đã
  mỗi ngày phải khớp số cũ, lệch thì giữ nguyên. Ca vẫn mang khu vực "MM" ở lại dòng "MM". Có bản lưu trước khi ghi (`cai_dat_he_thong` khoá `tach_so_chot_ph:<lúc>`).
- Giới hạn: file R2 "Ca đã đóng" đã ghi giữ khu vực cũ tới lần import kế tiếp ghi lại ngày đó; số "Cảnh báo tồn cho QL" lịch sử không có danh sách ca nên giữ "MM".
- Bộ lọc khu vực lưu trên trình duyệt (dùng chung mọi màn, `KhuVucFilterControl`): khi danh sách khu vực (theo phạm vi người xem) đã tải mà giá trị
  đang lưu có khu vực không còn trong danh sách (vd "MM" cũ) → tự bỏ khu vực đó, hết thì về "Tất cả khu vực" (v1.764) — tránh 403 "Không tải được".
