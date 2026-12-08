-- 2026-12-08 (chủ hệ thống): "Đối tác" chuẩn của ca, chốt chung toàn hệ thống: tự tính NSKX (điều kiện menu QL NSKX) → B2B (luật nhóm ca)
-- → còn lại Karofi; Admin sửa tay được ở chi tiết ca (giống sửa khu vực) và lựa chọn của Admin được ưu tiên.
-- Ghi đè để ở bảng 1-1 riêng (case_dvbh dành chỗ cho cột import - trần D1 100 cột). 1 dòng / ca ĐANG sửa tay; "Bỏ sửa tay" = xoá dòng.
CREATE TABLE IF NOT EXISTS case_doi_tac_sua (
  case_id  TEXT PRIMARY KEY,   -- = case_dvbh.id; KHÔNG FK (giống case_dt_sua: tránh khoá recreate-table case_dvbh)
  doi_tac  TEXT NOT NULL,      -- tên trong danh_muc_doi_tac
  sua_at   TEXT NOT NULL,      -- giờ VN
  sua_by   TEXT,
  ly_do    TEXT
);

-- Danh mục đối tác Admin chọn khi sửa tay; Admin thêm được tên mới. 3 giá trị tự tính luôn có sẵn.
CREATE TABLE IF NOT EXISTS danh_muc_doi_tac (
  ten        TEXT PRIMARY KEY,
  thu_tu     INTEGER NOT NULL DEFAULT 100,
  created_by TEXT,
  created_at TEXT NOT NULL
);
INSERT OR IGNORE INTO danh_muc_doi_tac (ten, thu_tu, created_by, created_at) VALUES
  ('NSKX', 1, 'Hệ thống', datetime('now', '+7 hours')),
  ('B2B', 2, 'Hệ thống', datetime('now', '+7 hours')),
  ('Karofi', 3, 'Hệ thống', datetime('now', '+7 hours'));
