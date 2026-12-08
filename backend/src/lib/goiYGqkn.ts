/**
 * Gợi ý GQKN theo tỉnh (2026-12-08, chủ hệ thống: "thêm nút "Đang chờ người xử lý" vào hiện đề xuất GQKN theo tỉnh thường được chọn"
 * + "tự điền bổ sung các đơn gửi GQKN chưa set ai xử lý").
 *
 * GQKN = tài khoản KSNB đối tác (users.la_ksnb_doi_tac = 1, còn hoạt động) - nhóm "Cần GQKN theo dõi" (KSNB_WATCH_STATUSES).
 * "Thường được chọn" = số lần người đó được chọn "Đang chờ người xử lý" ở log tranh chấp của các ca CÙNG TỈNH (tỉnh mới, không có thì tỉnh cũ);
 * tỉnh chưa có lần nào -> theo cùng khu vực. Chỉ đọc log có dang_cho_nguoi_xu_ly là GQKN.
 *
 * Tự điền: tiến trình đang mở, trạng thái hiện tại "Giam sat chuyen CSKH" (đã gửi GQKN), chưa có người chờ -> điền người đứng đầu gợi ý
 * vào log mới nhất + cache tranh_chap_tien_trinh.dang_cho_nguoi_xu_ly_hien_tai. Chạy ở cron mỗi giờ (index.ts DAILY_SNAPSHOT_CRON) và khi
 * thêm log "chuyển CSKH" để trống (routes/tranhChap.ts).
 */
const TINH = "COALESCE(NULLIF(c.tinh_moi, ''), c.tinh)";
const LA_GQKN = "u.la_ksnb_doi_tac = 1 AND u.bi_khoa = 0 AND u.trang_thai_duyet = 'Da duyet'";
const FROM_LOG_GQKN = `FROM tranh_chap_log l
  JOIN tranh_chap_tien_trinh tt ON tt.id = l.tien_trinh_id
  JOIN case_dvbh c ON c.id = tt.case_id
  JOIN users u ON u.email = l.dang_cho_nguoi_xu_ly AND ${LA_GQKN}`;

export interface GoiYGqkn {
  email: string;
  ten: string | null;
  so_lan: number;
}

/** Gợi ý cho 1 ca (tối đa 3 người, nhiều lần nhất trước). */
export async function goiYGqknTheoCa(db: D1Database, caseId: string): Promise<{ tinh: string | null; khu_vuc: string | null; theo: "tinh" | "khu_vuc" | null; rows: GoiYGqkn[] }> {
  const ca = await db.prepare(`SELECT ${TINH} AS tinh, c.khu_vuc FROM case_dvbh c WHERE c.id = ?`).bind(caseId).first<{ tinh: string | null; khu_vuc: string | null }>();
  if (!ca) return { tinh: null, khu_vuc: null, theo: null, rows: [] };
  const hoi = (dk: string, v: string) =>
    db
      .prepare(`SELECT l.dang_cho_nguoi_xu_ly AS email, MAX(u.ten) AS ten, COUNT(*) AS so_lan ${FROM_LOG_GQKN} WHERE ${dk} = ? GROUP BY 1 ORDER BY so_lan DESC, 1 LIMIT 3`)
      .bind(v)
      .all<GoiYGqkn>();
  if (ca.tinh) {
    const { results } = await hoi(TINH, ca.tinh);
    if (results.length) return { ...ca, theo: "tinh", rows: results };
  }
  if (ca.khu_vuc) {
    const { results } = await hoi("c.khu_vuc", ca.khu_vuc);
    if (results.length) return { ...ca, theo: "khu_vuc", rows: results };
  }
  return { ...ca, theo: null, rows: [] };
}

/** Tự điền GQKN cho tiến trình đã chuyển CSKH mà chưa có người chờ. ids = chỉ xét các tiến trình này (bỏ trống = mọi tiến trình đang mở). */
export async function tuDienGqknChoDonChuaCoNguoi(db: D1Database, ids?: string[]): Promise<{ xet: number; dien: number; khongGoiY: number }> {
  const loc = ids?.length ? " AND tt.id IN (SELECT value FROM json_each(?))" : "";
  const { results: can } = await db
    .prepare(
      `SELECT tt.id, ${TINH} AS tinh, c.khu_vuc FROM tranh_chap_tien_trinh tt JOIN case_dvbh c ON c.id = tt.case_id
       WHERE tt.dang_mo = 1 AND tt.trang_thai_hien_tai = 'Giam sat chuyen CSKH' AND COALESCE(tt.dang_cho_nguoi_xu_ly_hien_tai, '') = ''${loc}`,
    )
    .bind(...(ids?.length ? [JSON.stringify(ids)] : []))
    .all<{ id: string; tinh: string | null; khu_vuc: string | null }>();
  if (!can.length) return { xet: 0, dien: 0, khongGoiY: 0 };

  // 1 lượt đếm cho mọi tỉnh + 1 lượt cho mọi khu vực (không hỏi từng ca).
  const [theoTinh, theoKv] = await db.batch([
    db.prepare(`SELECT ${TINH} AS k, l.dang_cho_nguoi_xu_ly AS email, COUNT(*) AS n ${FROM_LOG_GQKN} WHERE ${TINH} IS NOT NULL GROUP BY 1, 2`),
    db.prepare(`SELECT c.khu_vuc AS k, l.dang_cho_nguoi_xu_ly AS email, COUNT(*) AS n ${FROM_LOG_GQKN} WHERE c.khu_vuc IS NOT NULL GROUP BY 1, 2`),
  ]);
  const dauBang = (rows: { k: string; email: string; n: number }[]) => {
    const m = new Map<string, { email: string; n: number }>();
    for (const r of rows) {
      const cu = m.get(r.k);
      if (!cu || r.n > cu.n || (r.n === cu.n && r.email < cu.email)) m.set(r.k, { email: r.email, n: r.n });
    }
    return m;
  };
  const mTinh = dauBang(theoTinh.results as { k: string; email: string; n: number }[]);
  const mKv = dauBang(theoKv.results as { k: string; email: string; n: number }[]);

  const stmts: D1PreparedStatement[] = [];
  let khongGoiY = 0;
  for (const t of can) {
    const email = (t.tinh ? mTinh.get(t.tinh)?.email : undefined) ?? (t.khu_vuc ? mKv.get(t.khu_vuc)?.email : undefined);
    if (!email) {
      khongGoiY++;
      continue;
    }
    stmts.push(
      db
        .prepare(
          `UPDATE tranh_chap_log SET dang_cho_nguoi_xu_ly = ?
           WHERE id = (SELECT id FROM tranh_chap_log WHERE tien_trinh_id = ? ORDER BY id DESC LIMIT 1) AND COALESCE(dang_cho_nguoi_xu_ly, '') = ''`,
        )
        .bind(email, t.id),
      db
        .prepare("UPDATE tranh_chap_tien_trinh SET dang_cho_nguoi_xu_ly_hien_tai = ? WHERE id = ? AND COALESCE(dang_cho_nguoi_xu_ly_hien_tai, '') = ''")
        .bind(email, t.id),
    );
  }
  for (let i = 0; i < stmts.length; i += 100) await db.batch(stmts.slice(i, i + 100));
  return { xet: can.length, dien: stmts.length / 2, khongGoiY };
}
