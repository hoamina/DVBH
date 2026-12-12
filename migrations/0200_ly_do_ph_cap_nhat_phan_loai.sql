-- 0200 (2026-12-12): Cap nhat danh muc ly do ton / qua han PH theo file "Phân loại lý do (updated).xlsx" (26 ly do, chu he thong:
-- "fix lại lý do quá hạn theo bảng mới"). So voi 0199 chi khac 3 cho (3 dong deu CHI ap PH, khong anh huong VN / ID):
--   - "Lý do khác": Reason Group Khách quan -> Chủ quan
--   - Ban dich EN them "to": "Due to continuously unable to reach the customer", "Due to Karofi Technical Service app faulty"
UPDATE settings_ly_do SET phan_loai = 'Chủ quan', updated_at = datetime('now', '+7 hours')
  WHERE ten_ly_do = 'Lý do khác' AND quoc_gia = 'PH';
UPDATE settings_ly_do SET ban_dich_en = 'Due to continuously unable to reach the customer', updated_at = datetime('now', '+7 hours')
  WHERE ten_ly_do = 'Do không liên lạc được với Khách hàng';
UPDATE settings_ly_do SET ban_dich_en = 'Due to Karofi Technical Service app faulty', updated_at = datetime('now', '+7 hours')
  WHERE ten_ly_do = 'Quá hạn do lỗi App KTV Karofi';

-- Hash danh muc (cache trinh duyet) + domain "settings" (cache bao cao) -> tinh lai o lan doc sau.
DELETE FROM content_versions WHERE ten_bang = 'settings_ly_do';
INSERT INTO data_versions (domain, version, updated_at) VALUES ('settings', 1, datetime('now', '+7 hours'))
  ON CONFLICT(domain) DO UPDATE SET version = data_versions.version + 1, updated_at = excluded.updated_at;
