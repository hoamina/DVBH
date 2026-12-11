-- "Ngày cần giải trình nhưng không giải trình" (v1.785, chu he thong 2026-12-11): luong giai trinh theo ngay o chi tiet ca can biet
-- NGAY NAO ca thuc su nam trong danh sach "can giai trinh" cua so chot sang (daily_snapshot chi giu 7 ngay, payload theo khu vuc).
-- Moi lan chot sang (lib/chotTon.ts chotNhom, moi pham vi nuoc "tat_ca") ghi 1 dong / ca thuoc tonCanGiaiTrinh cua dong khac|all.
-- Nguoi dung (Giam sat / TBP DVBH / Admin) ghi ly do vi sao ngay do khong giai trinh vao ly_do_khong_gt (log, khong tinh la da giai trinh).
-- Khong FK toi case_dvbh (tranh rang buoc khi xoa / tao lai ca, xem luat migration so 10).
CREATE TABLE gt_can_ngay (
    case_id          TEXT NOT NULL,
    ngay             TEXT NOT NULL,            -- 'YYYY-MM-DD' ngay chot (gio VN)
    quoc_gia         TEXT NOT NULL,
    chot_luc         TEXT NOT NULL,            -- generated_at cua so chot (gio VN) - giai trinh SAU moc nay moi tinh la da giai trinh trong ngay
    ly_do_khong_gt   TEXT,
    nguoi_ghi        TEXT,
    ghi_luc          TEXT,
    PRIMARY KEY (case_id, ngay)
);
CREATE INDEX idx_gt_can_ngay_ngay ON gt_can_ngay(ngay, quoc_gia);

-- Lap tu so chot 7 ngay con giu o bang goc (dong khac|all = moi nuoc). Ca khong tim thay -> 'VN'.
INSERT OR IGNORE INTO gt_can_ngay (case_id, ngay, quoc_gia, chot_luc)
SELECT CAST(j.value AS TEXT), s.ngay, COALESCE((SELECT c.quoc_gia FROM case_dvbh c WHERE c.id = CAST(j.value AS TEXT)), 'VN'), s.generated_at
FROM daily_snapshot s, json_each(s.payload, '$.tonCanGiaiTrinh.ids') j
WHERE s.scope_key = 'khac|all' AND json_valid(s.payload);
