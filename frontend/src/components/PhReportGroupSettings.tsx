import { tr } from "../i18n/tr";
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { useToast } from "./ui/Toast";
import { NHOM_TRAM_PH_KEY, useNhomTramPh, type CauHinhNhomPh } from "../lib/phReportGroups";
import { BangMay } from "./ui/BangMay";
import { Btn } from "./ui/Btn";
import { Card } from "./ui/Card";
import { fmtDateTime } from "../types";
import { Modal } from "./ui/Modal";
import { Badge, type BadgeTone } from "./ui/Badge";

/**
 * Settings › "Nhóm trạm PH" (v1.760, chủ hệ thống 2026-12-08): tách khu vực PH "MM" theo KTV, cấu hình CHUNG cho mọi người (trước v1.760 chỉ lưu
 * trên trình duyệt). Lưu = áp ngay: khu vực mới ghi vào cột khu vực của ca PH (mọi báo cáo / cột Khu vực / phân quyền theo), người đang phụ trách
 * "MM" được cộng đủ khu vực mới. Backend lib/nhomTramPh.ts. Chỉ Admin sửa; vai trò khác xem.
 */
type Nhap = { ten: string; tram: string };

export function PhReportGroupSettings() {
  const auth = useAuth();
  const laAdmin = auth.status === "authenticated" && auth.user.vai_tro === "Admin";
  const toast = useToast();
  const qc = useQueryClient();
  const { data, isPending, isError } = useNhomTramPh();
  const [nhom, setNhom] = useState<Nhap[]>([]);
  const [conLai, setConLai] = useState("");
  const [loi, setLoi] = useState("");
  useEffect(() => {
    if (!data) return;
    setNhom(data.cau_hinh.nhom.map((n) => ({ ten: n.ten, tram: n.tram.join("\n") })));
    setConLai(data.cau_hinh.conLai);
  }, [data]);

  const luu = useMutation({
    mutationFn: (cfg: CauHinhNhomPh) => api.put<{ xet: number; doi: number; theoKhuVuc: Record<string, number>; nguoiDung: number }>("/settings/nhom-tram-ph", cfg),
    onSuccess: async (kq) => {
      toast(tr("Đã lưu và áp dụng: {0} ca đổi khu vực, {1} người dùng được cập nhật phạm vi.", kq.doi, kq.nguoiDung));
      await qc.invalidateQueries({ queryKey: NHOM_TRAM_PH_KEY });
      qc.invalidateQueries({ queryKey: ["dashboard-filters"] });
    },
    onError: (e) => toast(e instanceof ApiError ? (e.detail ?? e.message) : String(e)),
  });

  function bamLuu() {
    if (!data) return;
    const cfg: CauHinhNhomPh = {
      khuVucGoc: data.cau_hinh.khuVucGoc,
      nhom: nhom.map((n) => ({ ten: n.ten.trim(), tram: n.tram.split("\n").map((s) => s.trim()).filter(Boolean) })).filter((n) => n.ten),
      conLai: conLai.trim(),
    };
    const ten = [cfg.khuVucGoc, cfg.conLai, ...cfg.nhom.map((n) => n.ten)].map((t) => t.toLowerCase());
    if (!cfg.conLai || new Set(ten).size !== ten.length) {
      setLoi(tr("Tên khu vực không được trống hoặc trùng nhau (kể cả trùng \"{0}\").", cfg.khuVucGoc));
      return;
    }
    setLoi("");
    luu.mutate(cfg);
  }

  if (isPending) return <Card className="p-4 mt-4">{tr("Đang tải…")}</Card>;
  if (isError || !data) return <Card className="p-4 mt-4"><span role="alert">{tr("Không tải được cấu hình Nhóm trạm PH.")}</span></Card>;
  const goc = data.cau_hinh.khuVucGoc;

  return (
    <Card className="p-4 mt-4 space-y-4">
      <div>
        <div className="font-bold">{tr("Nhóm trạm PH")}</div>
        <p className="text-sm text-[var(--ink-600)] mt-1">
          {tr("Áp dụng cho mọi người. Ca PH khu vực \"{0}\" được tách theo KTV (Trạm / KTV hoặc KTV triển khai, không phân biệt hoa thường): KTV có trong nhóm nào thì vào khu vực đó, còn lại vào \"{1}\". Khu vực mới hiện thay \"{0}\" ở mọi báo cáo, bộ lọc và cột Khu vực. Khu vực \"Retail\" ẩn khỏi báo cáo.", goc, data.cau_hinh.conLai)}
        </p>
        {data.cap_nhat?.updated_at && (
          <p className="text-xs text-[var(--ink-400)] mt-1">{tr("Cập nhật lần cuối: {0} · {1}", fmtDateTime(data.cap_nhat.updated_at), data.cap_nhat.updated_by ?? "")}</p>
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        {nhom.map((n, i) => (
          <div key={i} className="w-full sm:w-[300px] rounded-2xl bg-[var(--bg)] p-3 space-y-2">
            <div className="flex items-center gap-2">
              <input
                aria-label={tr("Tên khu vực")}
                value={n.ten}
                disabled={!laAdmin}
                maxLength={60}
                onChange={(e) => setNhom(nhom.map((x, j) => (j === i ? { ...x, ten: e.target.value } : x)))}
                className="focus-ring flex-1 rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-sm font-semibold"
              />
              <span className="text-xs text-[var(--ink-400)] whitespace-nowrap">{tr("{0} ca", data.khu_vuc.find((k) => k.khu_vuc === n.ten)?.n ?? 0)}</span>
              {laAdmin && (
                <Btn variant="ghost" size="sm" onClick={() => setNhom(nhom.filter((_, j) => j !== i))}>
                  {tr("Xóa")}
                </Btn>
              )}
            </div>
            <textarea
              aria-label={tr("Danh sách KTV, mỗi dòng 1 người")}
              value={n.tram}
              disabled={!laAdmin}
              rows={8}
              placeholder={tr("Mỗi dòng 1 KTV…")}
              onChange={(e) => setNhom(nhom.map((x, j) => (j === i ? { ...x, tram: e.target.value } : x)))}
              className="focus-ring w-full rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-sm"
            />
          </div>
        ))}
        <div className="w-full sm:w-[300px] rounded-2xl bg-[var(--bg)] p-3 space-y-2">
          <label className="text-xs font-semibold text-[var(--ink-400)]">{tr("Khu vực cho KTV còn lại")}</label>
          <div className="flex items-center gap-2">
            <input
              value={conLai}
              disabled={!laAdmin}
              maxLength={60}
              onChange={(e) => setConLai(e.target.value)}
              className="focus-ring flex-1 rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-sm font-semibold"
            />
            <span className="text-xs text-[var(--ink-400)] whitespace-nowrap">{tr("{0} ca", data.khu_vuc.find((k) => k.khu_vuc === data.cau_hinh.conLai)?.n ?? 0)}</span>
          </div>
          {laAdmin && (
            <Btn variant="ghost" size="sm" onClick={() => setNhom([...nhom, { ten: "", tram: "" }])}>
              {tr("＋ Thêm khu vực")}
            </Btn>
          )}
        </div>
      </div>

      {loi && <p role="alert" className="text-sm text-[var(--coral-600)]">{loi}</p>}
      {laAdmin && (
        <div className="flex items-center gap-3">
          <Btn onClick={bamLuu} disabled={luu.isPending}>
            {luu.isPending ? tr("Đang áp dụng…") : tr("Lưu và áp dụng")}
          </Btn>
          <span className="text-xs text-[var(--ink-400)]">{tr("Ca Admin đã sửa tay khu vực giữ nguyên. Người đang phụ trách khu vực cũ được cộng đủ khu vực mới.")}</span>
        </div>
      )}

      <ChayLaiSoChot laAdmin={laAdmin} />

      <div>
        <div className="text-sm font-semibold mb-1">{tr("Số ca PH theo khu vực")}</div>
        <div className="flex flex-wrap gap-1.5 text-xs">
          {data.khu_vuc.map((k) => (
            <span key={k.khu_vuc ?? "-"} className="rounded-full bg-[var(--bg)] px-2.5 py-1">
              {k.khu_vuc ?? tr("(Trống)")} · <b>{k.n}</b>
              {k.khu_vuc === "Retail" && <span className="text-[var(--ink-400)]"> · {tr("ẩn khỏi báo cáo")}</span>}
            </span>
          ))}
        </div>
      </div>

      <BangMay
        rows={data.ktv}
        rowKey={(r) => `${r.ky_thuat_vien}|${r.ktv_trien_khai}`}
        tieuDe={tr("KTV có ca thuộc khu vực {0} (theo cấu hình đang lưu)", goc)}
        storageKey="settings-nhom-tram-ph-ktv"
        sapMacDinh={{ by: "n", dir: "desc" }}
        emptyText={tr("Chưa có ca PH nào thuộc khu vực này.")}
        cot={[
          { key: "ky_thuat_vien", header: tr("Trạm / KTV"), kieu: "text", render: (r) => r.ky_thuat_vien ?? "—" },
          { key: "ktv_trien_khai", header: tr("KTV triển khai"), kieu: "text", render: (r) => r.ktv_trien_khai ?? "—" },
          { key: "khu_vuc", header: tr("Khu vực"), kieu: "list", render: (r) => <b>{r.khu_vuc}</b> },
          { key: "n", header: tr("Số ca"), kieu: "number", className: "text-right tabular-nums", render: (r) => r.n },
        ]}
      />
    </Card>
  );
}

// ===== v1.793: nút "Chạy lại số chốt giải trình" (backend POST /settings/nhom-tram-ph/tach-so-chot, lib/nhomTramPh.ts tachSoChotLichSuPh) =====
// Chia lại số chốt 17h30 LỊCH SỬ của cả họ khu vực (MM + khu vực con) theo khu vực hiện tại của từng ca - dùng sau khi đổi cấu hình ở trên.
// Luôn XEM TRƯỚC (không ghi) rồi mới cho bấm Ghi; chỉ ngày có tổng khớp số đã chốt mới được ghi.
type SoKv = Record<string, { can: number; da: number }>;
type DongTach = {
  pham_vi: string;
  ngay: string;
  nguon: "ds_id" | "dung_lai" | "khong_co_ds";
  cu: SoKv;
  moi: SoKv;
  khop: boolean;
  doi: boolean;
  da_ghi: boolean;
  ghi_chu?: string;
};
type KqTach = { chay: boolean; cau_hinh: string; ngay: DongTach[]; sao_luu: string | null };

const homNayVn = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const chuoiSo = (o: SoKv) =>
  Object.entries(o)
    .filter(([, v]) => v.can > 0)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([k, v]) => `${k} ${v.da}/${v.can}`)
    .join(" · ") || "—";

function trangThai(d: DongTach): { nhan: string; tone: BadgeTone } {
  if (d.da_ghi) return { nhan: tr("Đã ghi"), tone: "teal" };
  if (d.nguon === "khong_co_ds") return { nhan: tr("Không còn danh sách ca"), tone: "gray" };
  if (!d.khop) return { nhan: tr("Lệch số — giữ nguyên"), tone: "coral" };
  if (d.doi) return { nhan: tr("Sẽ đổi"), tone: "orange" };
  return { nhan: tr("Đã đúng"), tone: "gray" };
}

function ChayLaiSoChot({ laAdmin }: { laAdmin: boolean }) {
  const toast = useToast();
  const qc = useQueryClient();
  const homNay = homNayVn();
  const [tuNgay, setTuNgay] = useState(`${homNay.slice(0, 7)}-01`);
  const [denNgay, setDenNgay] = useState(homNay);
  const [kq, setKq] = useState<KqTach | null>(null);
  const [xacNhan, setXacNhan] = useState(false);

  const goi = useMutation({
    mutationFn: (chay: boolean) => api.post<KqTach>("/settings/nhom-tram-ph/tach-so-chot", { tu_ngay: tuNgay, den_ngay: denNgay, chay }),
    onSuccess: (r) => {
      setKq(r);
      if (r.chay) {
        const n = r.ngay.filter((d) => d.da_ghi).length;
        toast(n ? tr("Đã chạy lại {0} dòng số chốt theo khu vực mới.", n) : tr("Không có ngày nào cần đổi."));
        qc.invalidateQueries();
      }
    },
    onError: (e) => toast(e instanceof ApiError ? (e.detail ?? e.message) : String(e)),
  });

  if (!laAdmin) return null;
  const seDoi = kq && !kq.chay ? kq.ngay.filter((d) => d.khop && d.doi).length : 0;
  const lech = kq ? kq.ngay.filter((d) => !d.khop).length : 0;
  const ngayHopLe = !!tuNgay && !!denNgay && tuNgay <= denNgay;

  return (
    <div className="rounded-2xl bg-[var(--bg)] p-3 space-y-3">
      <div>
        <div className="text-sm font-semibold">{tr("Chạy lại số chốt giải trình theo khu vực mới")}</div>
        <p className="text-xs text-[var(--ink-500)] mt-0.5">
          {tr("Dùng sau khi đổi nhóm KTV ở trên: chia lại số chốt 17h30 các ngày đã qua (bảng \"Tỷ lệ giải trình theo ngày\") theo khu vực hiện tại của từng ca. Bấm Xem trước để đối chiếu; chỉ ngày có tổng cần / đã giải trình khớp số cũ mới được ghi. Có bản lưu trước khi ghi.")}
        </p>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs text-[var(--ink-500)]">
          {tr("Từ ngày")}
          <input type="date" value={tuNgay} max={denNgay || undefined} onChange={(e) => { setTuNgay(e.target.value); setKq(null); }} className="focus-ring block rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-sm" />
        </label>
        <label className="text-xs text-[var(--ink-500)]">
          {tr("Đến ngày")}
          <input type="date" value={denNgay} min={tuNgay || undefined} max={homNay} onChange={(e) => { setDenNgay(e.target.value); setKq(null); }} className="focus-ring block rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-sm" />
        </label>
        <Btn variant="subtle" onClick={() => goi.mutate(false)} disabled={!ngayHopLe || goi.isPending}>
          {goi.isPending && !xacNhan ? tr("Đang xem trước…") : tr("Xem trước")}
        </Btn>
        <Btn onClick={() => setXacNhan(true)} disabled={!seDoi || goi.isPending}>
          {tr("Chạy lại ({0} dòng)", seDoi)}
        </Btn>
      </div>
      {kq && (
        <>
          <p className="text-xs text-[var(--ink-500)]">
            {kq.chay
              ? tr("Đã ghi {0} dòng. Bản lưu: {1}", kq.ngay.filter((d) => d.da_ghi).length, kq.sao_luu ?? "—")
              : tr("Xem trước {0} dòng (ngày × phạm vi): {1} sẽ đổi, {2} lệch số giữ nguyên.", kq.ngay.length, seDoi, lech)}
          </p>
          <BangMay
            rows={kq.ngay}
            rowKey={(r) => `${r.pham_vi}|${r.ngay}`}
            tieuDe={tr("Kết quả chạy lại số chốt")}
            storageKey="settings-nhom-tram-ph-tach-so-chot"
            sapMacDinh={{ by: "ngay", dir: "asc" }}
            emptyText={tr("Không có số chốt nào của các khu vực này trong khoảng ngày đã chọn.")}
            cot={[
              { key: "ngay", header: tr("Ngày"), kieu: "date", render: (r) => r.ngay.split("-").reverse().join("/") },
              { key: "pham_vi", header: tr("Phạm vi"), kieu: "list", render: (r) => r.pham_vi },
              { key: "trang_thai", header: tr("Trạng thái"), kieu: "list", lay: (r) => trangThai(r).nhan, render: (r) => <Badge tone={trangThai(r).tone}>{trangThai(r).nhan}</Badge> },
              { key: "cu", header: tr("Trước (đã / cần)"), kieu: "text", lay: (r) => chuoiSo(r.cu), render: (r) => chuoiSo(r.cu) },
              { key: "moi", header: tr("Sau (đã / cần)"), kieu: "text", lay: (r) => chuoiSo(r.moi), render: (r) => <b>{chuoiSo(r.moi)}</b> },
              { key: "ghi_chu", header: tr("Ghi chú"), kieu: "text", lay: (r) => r.ghi_chu ?? "", render: (r) => r.ghi_chu ?? "" },
            ]}
          />
        </>
      )}
      <Modal
        open={xacNhan}
        onClose={() => setXacNhan(false)}
        title={tr("Chạy lại số chốt?")}
        footer={
          <div className="flex justify-end gap-2 p-3">
            <Btn variant="ghost" onClick={() => setXacNhan(false)}>{tr("Hủy")}</Btn>
            <Btn
              onClick={() => {
                setXacNhan(false);
                goi.mutate(true);
              }}
            >
              {tr("Ghi {0} dòng", seDoi)}
            </Btn>
          </div>
        }
      >
        <p className="text-sm p-4">
          {tr("Số chốt {0} dòng (ngày × phạm vi) từ {1} đến {2} sẽ được chia lại theo khu vực hiện tại. Tổng mỗi ngày không đổi; bản trước khi ghi được lưu lại để khôi phục.", seDoi, tuNgay.split("-").reverse().join("/"), denNgay.split("-").reverse().join("/"))}
        </p>
      </Modal>
    </div>
  );
}
