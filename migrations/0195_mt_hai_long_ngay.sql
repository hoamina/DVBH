-- Sua bug: khoi "hai_long" cua GET /api/partner/muc-tieu/bao-hanh (muc 1 "chi Hoa" yeu cau) phai gom
-- theo NGAY DONG CA (nhu khoi kpi - xem trang yeu cau goc muctieu.web.app/thiet-ke/
-- yeu-cau-bo-sung-cong-bao-hanh.html: "theo ngay DONG CA, nhu khoi kpi"), KHONG phai ngay khao sat
-- (ngay_cap_nhat_odoo) nhu ban dau lam nham (chot lai voi chu he thong 2026-12-11).
-- Giong (1) kpi: ca dong theo ngay hoan thanh x vung x nhan, JOIN case_khao_sat_hai_long_odoo
-- (migration 0156/0194) - chi can nhan='KRF'. Tinh lai moi lan chot thang (lib/mucTieu.ts).
CREATE TABLE mt_hai_long_ngay (
    ngay            TEXT NOT NULL,
    khu_vuc         TEXT NOT NULL,
    nhan            TEXT NOT NULL,
    hai_long        INTEGER NOT NULL DEFAULT 0,
    da_khao_sat     INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (ngay, khu_vuc, nhan)
);
