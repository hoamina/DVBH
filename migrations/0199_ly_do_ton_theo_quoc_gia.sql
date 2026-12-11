-- 0199 (2026-12-11): Danh muc "Ly do ton / ly do qua han" (settings_ly_do) theo QUOC GIA - chu he thong: "them va sua cac ly do nay
-- trong danh sach ly do ton cua PH" (file "Copy of 3. Reasons 09122026.xlsx", sheet "Overdue reason", 26 ly do LDQH, co Reason Group).
--   quoc_gia = danh sach ma nuoc noi dau phay ("VN,ID", "PH", "VN,ID,PH"); NULL / '' = ap dung moi nuoc.
--   Ly do cu: ap cho moi nuoc dang co TRU PH (VN / ID giu nguyen danh sach). PH chi con dung 26 ly do trong file.
--   Ly do trung ten voi ly do cu (vd "Do thời tiết") dung CHUNG 1 dong -> them PH vao quoc_gia; ban dich EN lay theo file, ID dich them.
ALTER TABLE settings_ly_do ADD COLUMN quoc_gia TEXT;

UPDATE settings_ly_do SET quoc_gia = (SELECT group_concat(ma) FROM quoc_gia WHERE ma <> 'PH');

INSERT INTO settings_ly_do (ten_ly_do, bat_tat, thuoc_thieu_linh_kien, thuoc_tranh_chap, phan_loai, ban_dich_en, ban_dich_id, quoc_gia) VALUES
  ('Chưa thống nhất phương án xử lý', 1, 0, 0, 'Chủ quan', 'Solution not yet agreed', 'Solusi penanganan belum disepakati', 'PH'),
  ('Do KTV/CTV/Trạm quá tải', 1, 0, 0, 'Chủ quan', 'Due to Technician/Collaborator/ASP over load', 'Teknisi/Kolaborator/ASP kelebihan beban kerja', 'PH'),
  ('Do thời tiết', 1, 0, 0, 'Khách quan', 'Due to weather', 'Karena cuaca', 'PH'),
  ('Khách hàng chưa đồng ý với báo giá', 1, 0, 0, 'Khách quan', 'Customer has not yet agreed with the service quotation', 'Pelanggan belum menyetujui penawaran harga layanan', 'PH'),
  ('KTV/CTV/Trạm tự nạp gas, làm block', 1, 0, 0, 'Chủ quan', 'Technician/collaborator/ASP self-refilled gas, replace compressor', 'Teknisi/kolaborator/ASP mengisi gas sendiri, mengganti kompresor', 'PH'),
  ('Lý do khác', 1, 0, 0, 'Khách quan', 'Other reason', 'Alasan lain', 'PH'),
  ('Mang máy về TTBH của hãng', 1, 0, 0, 'Chủ quan', 'Take machine back to the Service Centre for repair', 'Mesin dibawa ke Pusat Servis untuk diperbaiki', 'PH'),
  ('Mang máy về tự sửa tại nhà KTV/CTV/Trạm', 1, 0, 0, 'Chủ quan', 'Machine taken back and repaired at technician/collaborator/ASP location', 'Mesin dibawa dan diperbaiki di lokasi teknisi/kolaborator/ASP', 'PH'),
  ('Do khách hàng yêu cầu hẹn lại lịch', 1, 0, 0, 'Khách quan', 'Due to customer rescheduled', 'Pelanggan meminta penjadwalan ulang', 'PH'),
  ('Do không liên lạc được với Khách hàng', 1, 0, 0, 'Khách quan', 'Due continuously unable to reach the customer', 'Pelanggan terus-menerus tidak dapat dihubungi', 'PH'),
  ('Quá hạn do lỗi App KTV Karofi', 1, 0, 0, 'Khách quan', 'Due Karofi Technical Service app faulty', 'Aplikasi Teknisi Karofi mengalami gangguan', 'PH'),
  ('Thiếu linh kiện do Hãng', 1, 1, 0, 'Khách quan', 'Lack of spare parts due from Karofi', 'Kekurangan suku cadang dari Karofi', 'PH'),
  ('Thiếu linh kiện do KTV/CTV/Trạm', 1, 1, 0, 'Chủ quan', 'Lack of spare parts due to technician/collaborator/ASP', 'Kekurangan suku cadang dari pihak teknisi/kolaborator/ASP', 'PH'),
  ('Do bộ phận bán hàng', 1, 0, 0, 'Khách quan', 'Due to sales', 'Karena bagian penjualan', 'PH'),
  ('Kỹ thuật viên thay đổi lịch/tự hẹn lại với Khách hàng', 1, 0, 0, 'Chủ quan', 'Technician reschedule/change appointment with customer', 'Teknisi mengubah jadwal/menjadwalkan ulang janji dengan pelanggan', 'PH'),
  ('Do đối tác chưa giao máy, vật tư, linh kiện hoặc giao thiếu', 1, 0, 0, 'Khách quan', 'Due to partner not delivering machines, materials, components or delivering insufficiently', 'Mitra belum mengirim mesin, material, komponen atau pengiriman kurang', 'PH'),
  ('Đã xong việc nhưng chưa đóng ca/đóng ca chậm', 1, 0, 0, 'Chủ quan', 'Completed service but not closed / closed late job', 'Layanan selesai tetapi belum ditutup / terlambat ditutup', 'PH'),
  ('Do thủ tục nội bộ chậm', 1, 0, 0, 'Chủ quan', 'Due to slow internal procedures', 'Karena prosedur internal yang lambat', 'PH'),
  ('Chờ duyệt hủy ca', 1, 0, 0, 'Khách quan', 'Waiting for cancellation approval', 'Menunggu persetujuan pembatalan', 'PH'),
  ('Chờ xử lý đổi trả linh kiện từ phòng PBH', 1, 0, 0, 'Chủ quan', 'Waiting for component return/exchange processing from Spare Parts Department', 'Menunggu proses retur/penukaran komponen dari Departemen Suku Cadang', 'PH'),
  ('Do địa hình khó', 1, 0, 0, 'Khách quan', 'Due to difficult terrain', 'Karena medan yang sulit', 'PH'),
  ('Do điều phối dịch vụ', 1, 0, 0, 'Chủ quan', 'Due to service coordination', 'Karena koordinasi layanan', 'PH'),
  ('Do kho gửi hàng chậm', 1, 0, 0, 'Khách quan', 'Due to delayed shipment from warehouse', 'Karena pengiriman dari gudang terlambat', 'PH'),
  ('Do đơn vị vận chuyển chậm', 1, 0, 0, 'Khách quan', 'Due to late delivery from carrier', 'Karena keterlambatan jasa pengiriman', 'PH'),
  ('Thuộc diện tranh chấp cần xử lý', 1, 0, 1, 'Chủ quan', 'Dispute case pending resolution', 'Kasus sengketa menunggu penyelesaian', 'PH'),
  ('Vị trí lắp đặt chưa sẵn sàng để lắp máy', 1, 0, 0, 'Khách quan', 'Due to installation site is not ready', 'Lokasi pemasangan belum siap', 'PH')
ON CONFLICT(ten_ly_do) DO UPDATE SET
  bat_tat = 1,
  thuoc_thieu_linh_kien = MAX(settings_ly_do.thuoc_thieu_linh_kien, excluded.thuoc_thieu_linh_kien),
  thuoc_tranh_chap = MAX(settings_ly_do.thuoc_tranh_chap, excluded.thuoc_tranh_chap),
  phan_loai = excluded.phan_loai,
  ban_dich_en = excluded.ban_dich_en,
  ban_dich_id = excluded.ban_dich_id,
  quoc_gia = CASE
    WHEN settings_ly_do.quoc_gia IS NULL OR settings_ly_do.quoc_gia = '' THEN 'PH'
    WHEN (',' || settings_ly_do.quoc_gia || ',') LIKE '%,PH,%' THEN settings_ly_do.quoc_gia
    ELSE settings_ly_do.quoc_gia || ',PH'
  END,
  updated_at = datetime('now', '+7 hours');

-- Hash noi dung danh muc (cache trinh duyet, GET /settings/ly-do/version) -> tinh lai o lan doc sau.
DELETE FROM content_versions WHERE ten_bang = 'settings_ly_do';
