-- 0183 (2026-12-02): Cap nhat danh muc ly do giai trinh (settings_ly_do) theo file khai bao "Phan loai ly do (App DVBH).xlsx" cua chu he thong:
--  * them cot phan_loai ('Chủ quan' | 'Khách quan' | NULL) - phan loai ly do qua han;
--  * sua ban dich EN theo cot "Dieu chinh dich thuat";
--  * "Đối tác B2B (ETX) tự động" TAT (an khoi danh sach GS chon) - etxGiaiTrinhSync.ts ghi thang ten ly do, khong kiem bat_tat nen van chay;
--  * them "Do bộ phận bán hàng" (Khách quan).
ALTER TABLE settings_ly_do ADD COLUMN phan_loai TEXT;

UPDATE settings_ly_do SET ban_dich_en = 'Due to technician', phan_loai = 'Chủ quan' WHERE ten_ly_do = 'Do KTV';
UPDATE settings_ly_do SET ban_dich_en = 'Due to weather', phan_loai = 'Khách quan' WHERE ten_ly_do = 'Do thời tiết';
UPDATE settings_ly_do SET ban_dich_en = 'Due to customer', phan_loai = 'Khách quan' WHERE ten_ly_do = 'Do Khách hàng';
UPDATE settings_ly_do SET ban_dich_en = 'Due to partner not delivering machines, materials, components or delivering insufficiently', phan_loai = 'Khách quan' WHERE ten_ly_do = 'Do đối tác chưa giao máy, vật tư, linh kiện hoặc giao thiếu';
UPDATE settings_ly_do SET ban_dich_en = 'Completed but not closed / closed late', phan_loai = 'Chủ quan' WHERE ten_ly_do = 'Đã xong nhưng chưa đóng ca/đóng ca chậm';
UPDATE settings_ly_do SET ban_dich_en = 'Due to slow internal procedures', phan_loai = 'Chủ quan' WHERE ten_ly_do = 'Do thủ tục nội bộ chậm';
UPDATE settings_ly_do SET ban_dich_en = 'Waiting for cancellation approval', phan_loai = 'Khách quan' WHERE ten_ly_do = 'Chờ duyệt hủy ca';
UPDATE settings_ly_do SET ban_dich_en = 'Missing components due to company', phan_loai = 'Khách quan' WHERE ten_ly_do = 'Thiếu linh kiện do công ty';
UPDATE settings_ly_do SET ban_dich_en = 'Waiting for repair at Warranty Department', phan_loai = 'Chủ quan' WHERE ten_ly_do = 'Chờ sửa chữa ở phòng BH';
UPDATE settings_ly_do SET ban_dich_en = 'Machine being repaired at collaborator’s home / station', phan_loai = 'Chủ quan' WHERE ten_ly_do = 'Đang sửa máy tại nhà CTV/Trạm';
UPDATE settings_ly_do SET ban_dich_en = 'Waiting for component return/exchange processing from Spare Parts Department', phan_loai = 'Chủ quan' WHERE ten_ly_do = 'Chờ xử lý đổi trả linh kiện từ phòng PBH';
UPDATE settings_ly_do SET ban_dich_en = 'Missing components due to no backup', phan_loai = 'Chủ quan' WHERE ten_ly_do = 'Thiếu linh kiện do không dự phòng';
UPDATE settings_ly_do SET ban_dich_en = 'Due to difficult terrain', phan_loai = 'Khách quan' WHERE ten_ly_do = 'Do địa hình khó';
UPDATE settings_ly_do SET ban_dich_en = 'Due to coordination', phan_loai = 'Chủ quan' WHERE ten_ly_do = 'Do điều phối';
UPDATE settings_ly_do SET ban_dich_en = 'Due to site not ready', phan_loai = 'Khách quan' WHERE ten_ly_do = 'Do tiến độ công trình';
UPDATE settings_ly_do SET ban_dich_en = 'Others', phan_loai = 'Chủ quan' WHERE ten_ly_do = 'Khác';
UPDATE settings_ly_do SET ban_dich_en = 'Due to delayed shipment from warehouse', phan_loai = 'Khách quan' WHERE ten_ly_do = 'Do kho gửi hàng chậm';
UPDATE settings_ly_do SET ban_dich_en = 'Due to late delivery from carrier', phan_loai = 'Khách quan' WHERE ten_ly_do = 'Do đơn vị vận chuyển chậm';
UPDATE settings_ly_do SET ban_dich_en = 'Parts in transit from 3T to technician', phan_loai = 'Chủ quan' WHERE ten_ly_do = 'Do hàng đang chuyển từ 3T đến KTV';
UPDATE settings_ly_do SET ban_dich_en = 'Solution not yet agreed', phan_loai = 'Chủ quan' WHERE ten_ly_do = 'Chưa thống nhất phương án xử lý';
UPDATE settings_ly_do SET ban_dich_en = 'Customer has not agreed to service quotation', phan_loai = 'Khách quan' WHERE ten_ly_do = 'Khách hàng chưa đồng ý với báo giá';
UPDATE settings_ly_do SET ban_dich_en = 'Dispute case pending resolution', phan_loai = 'Chủ quan' WHERE ten_ly_do = 'Thuộc diện tranh chấp cần xử lý';
UPDATE settings_ly_do SET ban_dich_en = 'KRF software system error', phan_loai = 'Khách quan' WHERE ten_ly_do = 'Do hệ thống phần mềm KRF lỗi';
UPDATE settings_ly_do SET bat_tat = 0 WHERE ten_ly_do = 'Đối tác B2B (ETX) tự động';
INSERT INTO settings_ly_do (ten_ly_do, bat_tat, ban_dich_en, ban_dich_id, phan_loai) VALUES ('Do bộ phận bán hàng', 1, 'Due to sale', 'Karena bagian penjualan', 'Khách quan')
  ON CONFLICT(ten_ly_do) DO UPDATE SET bat_tat = 1, ban_dich_en = excluded.ban_dich_en, phan_loai = excluded.phan_loai;
-- Hash danh muc (FE cache theo /settings/ly-do/version) - xoa de tinh lai.
DELETE FROM content_versions WHERE ten_bang = 'settings_ly_do';
-- Ban dich lua chon (/api/ban-dich, cachedReport domain "settings") - bump de het han.
INSERT INTO data_versions (domain, version, updated_at) VALUES ('settings', 1, datetime('now', '+7 hours'))
  ON CONFLICT(domain) DO UPDATE SET version = data_versions.version + 1, updated_at = excluded.updated_at;
