# Quản lý giải cầu lông nội bộ — Hội cầu lông Nguyễn Công Trứ

Ứng dụng web PWA ưu tiên điện thoại, xây dựng bằng **React + TypeScript + Vite + Tailwind CSS**, lưu trữ dùng chung qua **Netlify Functions + Netlify Blobs** (Strong Consistency).

## 1. Tính năng chính
- **Phân quyền rõ ràng**: Người xem chỉ cần mở link để xem lịch, tỉ số, bảng xếp hạng; Ban tổ chức đăng nhập bằng mã PIN lưu trên biến môi trường server (`ADMIN_PIN`). Danh sách VĐV (mã, giới tính, trình độ) được lọc ở server, không trả về cho Người xem.
- **Quản lý Vận động viên**: Thêm/sửa/xóa, tìm kiếm, lọc theo trình (A–H, tùy biến thêm/bớt/đổi tên/đặt điểm) và giới tính. Nhập/xuất Excel (`.xlsx`) và CSV tiếng Việt chuẩn có file mẫu, xem trước, bắt lỗi từng dòng, xử lý trùng (Gộp/Bỏ qua/Thay thế).
- **Tổ chức giải đấu**: Tạo nhiều giải, chọn nội dung (Đơn nam/nữ, Đôi nam/nữ/nam nữ), ghép cặp tự động cân bằng điểm trình hoặc theo quy tắc trình của Admin hoặc bốc thăm ngẫu nhiên. Chia bảng có hạt giống, xử lý đội lẻ (`BYE`), xếp lịch tự động tránh một VĐV đánh 2 trận cùng lúc, và kiểm tra chống trùng giờ/trùng sân/trùng VĐV khi chỉnh sửa lịch thủ công.
- **Thi đấu, Xếp hạng & Loa thông báo**: Nhập điểm nhanh trên điện thoại, kiểm tra luật cầu lông, bỏ cuộc, tự động đưa đội thắng vào vòng sau, bảng xếp hạng tự động xử lý 3+ đội đồng hạng. Hỗ trợ phát loa thông báo (Thử loa, Bốc thăm, Chuẩn bị vào trận, Kết quả trận đấu), xuất Excel/PDF.
- **Đồng bộ & Offline PWA**: Tự kiểm tra phiên bản mới mỗi 7 giây và khi mở lại app; phát hiện xung đột 409; lưu hàng đợi thao tác khi mất mạng; sao lưu/khôi phục JSON.

---

## 2. Hướng dẫn chạy thử trên máy tính (cho người mới)

**Yêu cầu:** Cài sẵn [Node.js phiên bản 20 trở lên](https://nodejs.org/).

1. Mở Terminal / Command Prompt tại thư mục dự án và cài đặt thư viện:
   ```bash
   npm install
   ```
2. Tạo file `.env` từ file mẫu `.env.example`:
   - Trên Mac/Linux: `cp .env.example .env`
   - Trên Windows PowerShell: `Copy-Item .env.example .env`
   - Mở file `.env` và đổi `ADMIN_PIN` thành mã PIN bạn muốn (ví dụ `246810`).
3. Chạy ứng dụng kèm Netlify Functions & Blobs giả lập tại máy:
   ```bash
   npx netlify-cli dev
   ```
4. Mở trình duyệt truy cập địa chỉ hiển thị trên màn hình (thường là `http://localhost:8888`).

### Chạy kiểm thử tự động (Unit Tests)
Kiểm tra thuật toán chia bảng, xếp lịch chống trùng và tính điểm/xếp hạng:
```bash
npm test
```

---

## 3. Hướng dẫn đưa lên GitHub và triển khai lên Netlify

### Bước 1: Đưa mã nguồn lên GitHub
1. Đăng nhập [GitHub](https://github.com) và nhấn **New repository** (đặt tên ví dụ `cau-long-nct`, chọn **Create repository**).
2. Tại thư mục dự án trên máy tính, chạy lần lượt các lệnh sau (thay `TEN_TAI_KHOAN` bằng tên GitHub của bạn):
   ```bash
   git init
   git add .
   git commit -m "Khoi tao ung dung quan ly giai cau long NCT"
   git branch -M main
   git remote add origin https://github.com/TEN_TAI_KHOAN/cau-long-nct.git
   git push -u origin main
   ```

### Bước 2: Triển khai lên Netlify
1. Đăng nhập [Netlify](https://app.netlify.com) (có thể đăng nhập bằng tài khoản GitHub).
2. Chọn **Add new site** → **Import an existing project** → chọn **GitHub** → chọn repository `cau-long-nct`.
3. Kiểm tra thông số build (Netlify tự nhận từ `netlify.toml`):
   - **Build command:** `npm run build`
   - **Publish directory:** `dist`
4. Nhấn **Deploy site** để triển khai lần đầu.

### Bước 3: Cài đặt mã PIN bảo mật (Bắt buộc)
1. Trong trang quản trị site trên Netlify, vào **Site configuration** → **Environment variables** → **Add a variable**.
2. Thêm 2 biến sau:
   - `ADMIN_PIN`: Mã PIN đăng nhập Ban tổ chức (ví dụ `246810`).
   - `SESSION_SECRET`: Một chuỗi ký tự bí mật dài ngẫu nhiên bất kỳ.
3. Vào tab **Deploys** → nhấn **Trigger deploy** → **Deploy site** để áp dụng biến môi trường mới.

---

## 4. Cài đặt lên màn hình chính điện thoại (PWA)
- **iPhone (Safari):** Mở link web trên Safari → nhấn nút **Chia sẻ** (biểu tượng ô vuông có mũi tên lên) → chọn **Thêm vào MH chính (Add to Home Screen)**.
- **Android (Chrome):** Mở link web trên Chrome → nhấn dấu **3 chấm** góc trên phải → chọn **Cài đặt ứng dụng** hoặc **Thêm vào màn hình chính**.
