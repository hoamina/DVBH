// Phan khoi dong that cua app - main.tsx nap tu dien ngon ngu (i18n/tr.ts) XONG moi import file nay, de moi tr() (ke ca
// hang so cap module) deu dich dung ngay tu dau.
import "./i18n";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "./auth/AuthContext";
import { ToastProvider } from "./components/ui/Toast";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import "./styles/tokens.css";
import "./i18n";
import { CuaSoThongTin } from "./components/CuaSoThongTin";

const queryClient = new QueryClient({
  defaultOptions: {
    // staleTime mac dinh 2 phut - truoc day la 0 (moi lan component mount lai, vd chuyen qua lai
    // giua cac tab Dashboard/Backlog/Ca lap, deu goi lai TOAN BO API tu dau du du lieu chua doi gi).
    // Voi 1 he thong bao cao noi bo, "cham" 2 phut la chap nhan duoc, doi lai giam manh chi phi D1
    // rows-read (xem phan tich chi phi D1 2026-07-22) - cac cho can du lieu tuc thi sau khi ghi
    // (giai trinh, chot vi pham...) da tu goi qc.invalidateQueries() rieng, KHONG bi anh huong boi
    // staleTime nay (invalidateQueries luon buoc refetch bat ke con "fresh" hay khong).
    queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 2 * 60_000 },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ToastProvider>
          {/* Router (04/12/2026, chuyen giao dien Apple GD1): moi module 1 duong dan /<khoa-module>, ca mo bang ?ca=<id> */}
          <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <App />
          </BrowserRouter>
          <CuaSoThongTin />
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
);
