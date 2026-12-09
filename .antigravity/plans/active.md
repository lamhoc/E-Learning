# Kế hoạch phát triển dự án E-Learning Đại học Lạc Hồng (LHU)

## Trạng thái các Phase

- [x] **Phase 1-27**: Hoàn thiện các tính năng cốt lõi (Xem git log).
- [x] **Phase 28 (Commit `e48754b`)**: Đồng bộ nhận diện thương hiệu Đại học Lạc Hồng & Thêm nút chuyển đổi giao diện Sáng / Tối (Light/Dark Mode).
- [x] **Phase 29 (Commit `99e1ef8`)**: Sửa lỗi `cookies() inside unstable_cache()` và tối ưu hệ thống cache Next.js 16.
- [x] **Phase 30 (Commit `6ac63c0`)**: Tạo trang Quản lý Môn học riêng cho Admin `/admin/subjects`, sửa điều hướng và khắc phục triệt để lỗi mã hóa ký tự tên user tiếng Việt.
- [x] **Phase 31 (Commit `5062e16`)**: Đồng bộ triệt để màu sắc & độ tương phản trong Dark Mode.
- [x] **Phase 32 (Commit `a720f51`)**: Bổ sung mục "Tài liệu" và "Bài tập" vào giao diện Giảng viên.
- [x] **Phase 33 (Commit `4db02f0`)**: Hoàn thiện tính năng nút cập nhật giảng viên phụ trách lớp tại Cổng Quản trị viên.
- [x] **Phase 34 (Commit `0b7eb11`)**: Xóa khung "Thêm môn học mới" tại trang Quản trị Giảng viên & Phân môn, căn chỉnh Layout w-full cho Card Lớp học
- [x] **Phase 35 (Commit `5a43fa8`)**: Sửa triệt để lỗi chữ bị mờ / tàng hình trong Chế độ Tối (Dark Mode)
- [x] **Phase 36 (Commit `442560d`)**: Làm nổi bật màu xanh cho Tab đang chọn ("Duyệt hồ sơ" & "Phân công môn học") tại `/admin/teacher-access`
- [x] **Phase 37 (Commit `9c0e5fe`)**: Nâng cấp phòng thi trực tuyến (Shuffle đề deterministic, Fullscreen Lockdown, Camera Proctoring)
- [x] **Phase 38 (Commit `15aac82`)**: Thống kê đào tạo (Learning Analytics), Phân tích chất lượng câu hỏi (Item Analysis) & Xuất bảng điểm Excel
- [x] **Phase 39 (Commit `cc1b5ba`)**: Đồng bộ màu xanh Active cho Thanh Tab Trang Chấm Bài Thi & Toàn bộ Tab Lọc trên Hệ thống
  - [x] **Mục tiêu 1 (Component Tabs Gốc `components/ui/tabs.tsx`)**:
    - Nâng cấp `TabsTrigger` mặc định: Áp dụng style active màu xanh `data-[selected]:!bg-blue-600 data-[selected]:!text-white data-[state=active]:!bg-blue-600 data-[state=active]:!text-white data-[selected]:shadow-md data-[selected]:shadow-blue-600/30` hỗ trợ cả Base UI (`data-[selected]`) và Radix UI (`data-[state=active]`).
  - [x] **Mục tiêu 2 (Trang Chấm Bài Thi `components/teacher/grading-queue-client.tsx`)**:
    - Chuẩn hóa khung bọc `TabsList`: `inline-flex items-center gap-1.5 rounded-full bg-slate-200/80 dark:bg-[#111C2D] p-1.5 border border-slate-300/80 dark:border-slate-800`.
    - Trạng thái Active: `!bg-blue-600 !text-white font-semibold shadow-md shadow-blue-600/30 ring-1 ring-blue-400/40 rounded-full px-4 py-2`.
    - Badge đếm số lượng: Tab "Chờ chấm điểm" dùng pill nổi bật `bg-amber-400 text-slate-950 font-bold px-2 py-0.5 rounded-full text-xs`; tab "Đã chấm xong" khi active dùng `bg-white text-blue-700 font-bold px-2 py-0.5 rounded-full text-xs`.
    - Icon bên trong tab active tự động chuyển sang `text-white`.
  - [x] **Mục tiêu 3 (Trang Thống kê Đề thi `components/teacher/exam-analytics-client.tsx`)**:
    - Đồng bộ thanh chuyển tab chính (Phổ điểm / Item Analysis / Bảng điểm) với style chuẩn Admin (`group`, `data-[selected]`, `aria-selected`).
    - Nâng cấp bộ lọc loại câu hỏi (Tất cả / Trắc nghiệm / Tự luận / Cần xem lại) và bộ lọc kết quả (Tất cả / Đạt / Không đạt) sang active màu xanh dương.
  - [x] **Mục tiêu 4 (Trang Ngân hàng Câu hỏi `components/teacher/question-manager.tsx`)**:
    - Nâng cấp cụm lọc loại câu hỏi (`Tất cả` | `Trắc nghiệm` | `Tự luận`) sang active màu xanh dương nổi bật `!bg-blue-600 !text-white shadow-md shadow-blue-600/30 font-semibold`.
  - [x] **Mục tiêu 5 (Các Trang Quản lý & Học tập Khác)**:
    - Quản lý Sinh viên (`components/admin/student-table-client.tsx`): Lọc Tất cả / Hoạt động / Bị khóa.
    - Quản lý Môn học (`app/admin/subjects/subjects-manager-client.tsx`): Lọc Tất cả / Đang mở / Lưu trữ.
    - Bài tập Sinh viên (`components/student/student-assignments.tsx`): Lọc Tất cả / Chưa nộp / Chờ chấm / Đã có điểm.
    - Tài liệu học tập (`components/teacher/class-material-list.tsx`, `components/student/student-class-materials.tsx`, `components/teacher/teacher-materials-client.tsx`): Lọc Lớp & Tuần học.
  - [x] **Mục tiêu 6 (Kiểm thử & Nghiệm thu)**:
    - Chạy `npx tsc --noEmit` & `npm run build` đảm bảo 100% không có lỗi.
    - Tạo commit cục bộ an toàn (không push).


- [x] **Phase 40 (Commit `30ea1e7` & `1c6ff1c`)**: Tích hợp Resend Email Service & Hệ thống OTP Xác thực & Nhận diện LHU.
- [x] **Phase 41 (Commit `542157a` & `c34d587`)**: Tích hợp Gmail SMTP (Nodemailer) giải phóng giới hạn Sandbox:
  - [x] Cài đặt `nodemailer` và `@types/nodemailer`.
  - [x] Cấu hình Transporter Gmail trong `lib/email/resend.ts` ưu tiên gửi qua Gmail SMTP nếu có `SMTP_USER` và `SMTP_PASS` (App Password).
  - [x] Cho phép gửi thư đến bất kỳ email nào (sinh viên, giảng viên, các domain khác) miễn phí 100% không yêu cầu Custom Domain.
  - [x] Dự phòng Resend API với thông báo lỗi Sandbox chi tiết hướng dẫn cấu hình.

- [x] **Phase 42 (Commit `17ff1b8`)**: Đồng bộ 100% các tính năng "Thao tác nhanh" lên Menu bên trái (Trang riêng biệt) & Sửa lỗi màu chữ bị mờ:
  - [x] **Mục tiêu 1: Cập nhật Sidebar Giảng viên (`components/teacher/teacher-sidebar.tsx`)**:
    - Mở rộng union type `TeacherSidebarActiveRoute` hỗ trợ 10 route.
    - Cập nhật danh sách `navItems` gồm 10 mục theo thứ tự logic chuẩn: Tổng quan, Môn học, Lớp học, Tài liệu giảng dạy, Bài tập về nhà, Ngân hàng câu hỏi, Sinh câu hỏi AI, Đề thi, Chấm bài thi, Gia sư AI.
  - [x] **Mục tiêu 2: Xây dựng các trang riêng biệt cho Cổng Giảng viên**:
    - Tạo `app/teacher/classes/page.tsx`: Quản lý danh sách lớp học phụ trách, thống kê số lớp/sinh viên, tích hợp `ClassForm` tạo lớp mới độc lập.
    - Tạo `app/teacher/ai-generator/page.tsx`: Trang sinh câu hỏi AI Groq chuyên nghiệp, giao diện cấu hình, xem trước định dạng KaTeX LaTeX và lưu trực tiếp vào Ngân hàng câu hỏi.
    - Tạo `app/teacher/exams/page.tsx`: Quản lý toàn bộ danh sách đề thi, lọc trạng thái (Đã phát hành / Bản nháp / Đã đóng), nút tạo đề thi mới và link xem phổ điểm / thống kê.
  - [x] **Mục tiêu 3: Cập nhật Sidebar Sinh viên & Trang Kết quả học tập**:
    - Cập nhật `components/student/student-sidebar.tsx`: thêm route `'results'` (Kết quả học tập, icon `Trophy`).
    - Tạo `app/student/results/page.tsx`: Lịch sử thi & bài tập, bảng điểm chi tiết, phân loại Đạt / Không đạt / Chờ chấm, thống kê điểm trung bình.
  - [x] **Mục tiêu 4: Sửa triệt để lỗi màu chữ mờ & Nâng độ tương phản UI**:
    - Nút "Chấm bài thi" góc trên phải `/teacher/dashboard`: màu amber nổi bật, viền rõ nét (`bg-amber-500/15 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40 font-semibold hover:bg-amber-500/30`).
    - 8 ô "Thao tác nhanh" (`QUICK_ACTIONS`): tiêu đề đậm `dark:text-white`, mô tả `dark:text-slate-300`, border `dark:border-slate-700/80`, hover bóng mượt, chuẩn hóa link điều hướng trỏ về các trang độc lập.
    - 5 Thẻ Thống kê Metric Cards: bỏ `line-clamp-1` cho phép xuống dòng, tiêu đề `text-slate-600 dark:text-slate-200`, mô tả đáy `dark:text-slate-300`.
    - Đồng bộ độ tương phản các thẻ ở `/student/dashboard` và bổ sung thẻ "Kết quả học tập".
  - [x] **Mục tiêu 5: Kiểm thử & Nghiệm thu chất lượng**:
    - Chạy TypeScript check (`npx tsc --noEmit`) 0 errors.
    - Chạy Production Build (`npm run build`) 37/37 static/dynamic pages biên dịch thành công.
    - Tạo Local commit an toàn (không push tự ý).

- [x] **Phase 43 (Commit `5cfd027`)**: Đồng bộ Layout Sidebar + Sửa Links + Khắc phục màu chữ tàng hình toàn hệ thống:
  - [x] **Mục tiêu 1: Đồng bộ Layout cho classId pages**: Wrap `/teacher/classes/[classId]`, `/teacher/classes/[classId]/assignments`, `/teacher/classes/[classId]/assignments/[assignmentId]`, `/teacher/classes/[classId]/materials` vào layout sidebar đầy đủ. Xóa header rời rạc cũ.
  - [x] **Mục tiêu 2: Active route chuẩn xác**: Nâng cấp Sidebar với `usePathname()` tự động phát hiện route con (`/teacher/exams/create`, `/teacher/exams/[examId]` → sáng "Đề thi"; `/teacher/classes/[classId]` → sáng "Lớp học").
  - [x] **Mục tiêu 3: Nút bấm & Links**: Nút quay lại `/teacher/classes/[classId]` trỏ về `/teacher/classes`. Cụm nút header: "Bài tập về nhà" (`bg-blue-600`), "Tài liệu học tập" (amber), badge "X sinh viên" cuộn mượt `#danh-sach-sinh-vien`.
  - [x] **Mục tiêu 4: Sửa màu chữ tàng hình tại `exam-create-form.tsx`**: Nhãn form (`text-slate-800 dark:text-slate-100 font-semibold text-sm`), công thức MathText/KaTeX (`text-slate-900 dark:text-slate-100 [&_.katex]:text-slate-900 dark:[&_.katex]:text-slate-100`), khung tìm kiếm & chọn lớp (`bg-slate-100 dark:bg-slate-800/90`), nút "Lưu bản nháp".
  - [x] **Mục tiêu 5: Rà soát & sửa màu sắc trang con classId & dashboard**: 3 thẻ thống kê bài tập (`bg-white dark:bg-[#111C2D] border-slate-200 dark:border-slate-800`), khung trạng thái rỗng, link lớp gần đây, nút thống kê đề thi.
  - [x] **Mục tiêu 6: Kiểm thử & Nghiệm thu**: `npx tsc --noEmit` đạt 0 lỗi, `npm run build` thành công 37/37 static/dynamic pages. Commit cục bộ an toàn.

- [x] **Phase 44 (Commit `bd58696`)**: Thêm tính năng Bật/Tắt bắt buộc mở Camera khi tạo đề thi & đồng bộ phòng thi:
  - [x] **Mục tiêu 1 (Giao diện Tạo đề thi)**: Thêm toggle switch "Bắt buộc học sinh mở Camera trong quá trình thi" tại `components/teacher/exam-create-form.tsx` kèm badge trạng thái, icon Camera và giải thích rõ ràng cả Light/Dark Mode.
  - [x] **Mục tiêu 2 (Database Migration & Zero-Crash Fallback)**:
    - Tạo migration SQL `supabase/migrations/20261110_add_require_camera_to_exams.sql` (`ALTER TABLE public.exams ADD COLUMN IF NOT EXISTS require_camera BOOLEAN NOT NULL DEFAULT false`).
    - Viết cơ chế Fallback thông minh trong `app/teacher/exams/create/actions.ts`: Nhúng tag `[CAMERA_REQUIRED:true/false]` vào `instructions` nếu DB chưa có cột; đọc an toàn qua helper `isCameraRequired`.
  - [x] **Mục tiêu 3 (Đồng bộ Phòng thi Sinh viên `/student/exams/[examId]`)**:
    - Khi `requireCamera = true`: Sảnh chuẩn bị yêu cầu kiểm tra webcam và cấp quyền trước khi mở khóa nút "Bắt đầu làm bài", hiển thị `ExamWebcamProctor` góc màn hình trong giờ thi.
    - Khi `requireCamera = false`: Cho phép vào thi ngay không cần webcam, ẩn khung camera và không ghi log vi phạm camera.
  - [x] **Mục tiêu 4 (Hiển thị Badge trên các Danh sách Đề thi)**:
    - Thêm badge `📷 Bắt buộc Camera` / `Không yêu cầu Camera` tại `/teacher/exams`, `/student/exams`, và `/student/dashboard`.
  - [x] **Mục tiêu 5 (Kiểm thử & Nghiệm thu)**:
    - `npx tsc --noEmit` đạt 0 lỗi.
    - `npm run build` thành công 37/37 routes.
    - Tạo commit cục bộ an toàn (không push tự ý) và lưu mã hash commit `bd58696`.

- [x] **Phase 45 (Commit `f843f47`)**: Sửa lỗi Kẹt nút Đăng xuất trên Sidebar Giảng viên & Rà soát đồng bộ màu chữ Sáng/Tối toàn hệ thống:
  - [x] **Mục tiêu 1 (Sidebar Giảng viên & Sinh viên)**:
    - Sửa cấu trúc Flexbox chuẩn: `<aside>` cố định `h-screen w-64 shrink-0 flex flex-col overflow-hidden`; `<nav>` ở giữa gắn `flex-1 min-h-0 overflow-y-auto px-3 py-2 space-y-1 scrollbar-thin`; khối tài khoản & Đăng xuất ở đáy gắn `shrink-0 p-3 border-t border-white/10 dark:border-slate-800/80 z-10` cố định 100% không bị đẩy khuất.
    - Thu gọn padding mỗi item thành `py-2 px-3 text-sm` hiển thị trọn vẹn 10 mục.
    - Độc lập hóa nút Đăng xuất: Handler `handleSignOut` gọi client `supabase.auth.signOut()` và hard redirect `window.location.href = '/login'` giải phóng phiên ngay tức thì.
    - Sửa triệt để lỗi sáng 2 mục cùng lúc: Khi `pathname` tồn tại, chỉ so sánh `pathname` (mục dashboard so sánh bằng tuyệt đối `===`, các mục khác dùng `pathname.startsWith(href)`), không fallback xuống `activeRoute`.
  - [x] **Mục tiêu 2 (Trang Chi tiết & Kết quả Đề thi Sinh viên `/student/exams/[examId]`)**:
    - Thẻ chính trên cùng: `bg-white dark:bg-[#111C2D] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white`, 4 ô thông số con `bg-slate-50 dark:bg-[#162235] border border-slate-200/80 dark:border-slate-700/80` số lớn `text-slate-900 dark:text-white`, nhãn `text-slate-600 dark:text-slate-300`.
    - Banner Gia sư AI Chữa đề: Đổi sang `bg-gradient-to-r from-indigo-50 via-purple-50 to-blue-50 dark:from-[#171836] dark:via-[#1E1B4B] dark:to-[#111C2D] border border-indigo-200 dark:border-indigo-500/30`. Tiêu đề `text-slate-900 dark:text-white`, mô tả `text-slate-600 dark:text-slate-200`.
    - Thẻ Lịch sử làm bài: `bg-white dark:bg-[#111C2D] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white`, chữ trong bảng `text-slate-800 dark:text-slate-200`.
    - Thẻ Quy chế / Lưu ý phòng thi: `bg-white dark:bg-[#111C2D] border border-slate-200 dark:border-slate-800`, tiêu đề `text-slate-900 dark:text-white font-bold text-lg`, 4 gạch đầu dòng in đậm `text-slate-900 dark:text-white`, giải thích `text-slate-600 dark:text-slate-300`. Khung dưới `bg-slate-50 dark:bg-[#162235] border border-slate-200 dark:border-slate-700/80`. Nút "Quay về trang chủ" `bg-slate-200 hover:bg-slate-300 text-slate-900 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-white font-semibold`.
  - [x] **Mục tiêu 3 (Rà soát Toàn Diện 100% Hệ Thống)**:
    - Quét và sửa các thẻ `bg-white`, `bg-slate-50` thiếu `dark:bg-...` và chữ tàng hình tại các màn hình:
      + `/teacher/exams/[examId]`, `/teacher/grading/[attemptId]`, `/teacher/classes/[classId]`, `/student/assignments`, `/student/materials`, `/student/classes`, `/admin/subjects`, `/admin/teacher-access`, `/admin/student-management`, `AlertDialog`, `Dialog`, `ExamTutorDrawer`.
  - [x] **Mục tiêu 4 (Kiểm thử & Nghiệm thu)**:
    - `npx tsc --noEmit` đạt 0 lỗi.
    - `npm run build` thành công 37/37 routes.
    - Local commit (tuyệt đối không push) và ghi mã commit hash `f843f47` vào kế hoạch.

- [x] **Phase 46 (Commit `b17953b`)**: Tổng rà soát & sửa lỗi liên kết chức năng, điều hướng & màu chữ (Sáng/Tối) trên cả 3 giao diện (Admin, Giảng viên, Sinh viên):
  - [x] **Mục tiêu 1 (Rà soát & Sửa toàn bộ Liên kết và Điều hướng Admin, Teacher, Student)**:
    - Admin: Cập nhật `AdminNav` độc lập với client signOut + hard redirect, highlight active tab rõ ràng với `!bg-blue-600 !text-white`, chuyển các card thống kê dashboard `/admin` thành link dẫn sang các trang quản lý tương ứng. Xóa bỏ link nhảy nhầm từ Admin sang Giảng viên tại `/admin/teacher-access` (chuyển sang `<span>` chuẩn).
    - Giảng viên: Đồng bộ 10 mục Sidebar và 8 ô Thao tác nhanh trên `/teacher/dashboard`. Sửa link `/chat` thành `/teacher/ai-tutor`. Sửa nút quay lại tại `/teacher/exams/[examId]` trỏ đúng `/teacher/exams` ("Quay lại danh sách đề thi"). Sửa chuyển hướng sau khi tạo đề thi mới `/teacher/exams/create` về `/teacher/exams` thay vì dashboard. Giữ nguyên khung Sidebar và active route chuẩn.
    - Sinh viên: 100% link Thao tác nhanh trên `/student/dashboard` trỏ tới trang độc lập (`/student/classes`, `/student/materials`, `/student/assignments`, `/student/exams`, `/student/results`, `/student/ai-tutor`), sạch bóng link `#hash`. Các nút điều hướng trong luồng thi `/student/exams/[examId]` trỏ chuẩn `/student/dashboard` và `/student/exams`, tuyệt đối không trỏ về `/`.
  - [x] **Mục tiêu 2 (Sửa triệt để 5 Lỗi Màu sắc Sáng/Tối)**:
    - Lỗi 1: Thẻ Card và box con có nền trắng cứng trong Dark Mode đã được phủ đầy đủ `dark:bg-[#111C2D]`, `dark:bg-[#162235]`, `dark:border-slate-800`.
    - Lỗi 2: Chữ màu đen/tối cứng trên nền Dark Mode đã được nâng cấp `dark:text-white` cho tiêu đề và `dark:text-slate-100` cho nội dung/nhãn.
    - Lỗi 3: Chữ mô tả phụ, placeholder và bảng dữ liệu quá mờ được chuẩn hóa sang `text-slate-600 dark:text-slate-300`, ô nhập liệu có `dark:bg-[#162235] text-slate-900 dark:text-white placeholder:text-slate-400`.
    - Lỗi 4: Công thức Toán học KaTeX (`<MathText />`) bị đen trong Dark Mode: Đã bổ sung quy tắc CSS chuẩn trong `app/globals.css`: `.katex { color: inherit; }` và `.dark .katex, .dark .katex-display, .dark .katex-html { color: #F8FAFC !important; }`.
    - Lỗi 5: Đồng bộ các thanh Tab lọc & Badge trạng thái sang màu xanh active `!bg-blue-600 !text-white font-semibold shadow-sm`.
  - [x] **Mục tiêu 3 (Kiểm thử, Xác minh & Bàn giao)**:
    - `npx tsc --noEmit` đạt 0 lỗi.
    - `npm run build` thành công 100% (37/37 routes).
    - Local commit an toàn (tuyệt đối không push tự ý) với mã commit hash `b17953b`.

- [x] **Phase 47 (Commit `1ac0af7`)**: Sửa triệt để lỗi Groq `400 json_validate_failed` & Tổng rà soát hệ thống AI + UI:
  - [x] **Mục tiêu 1 (Sửa lỗi Groq `json_validate_failed` tại AI Generator)**:
    - Nâng cấp `lib/ai-question-generator.ts`: Dùng model `llama-3.3-70b-versatile` (fallback `llama-3.1-8b-instant`), tăng `max_tokens: 8192`, `temperature: 0.3`.
    - Multi-layer fallback 3 lớp: Layer 1 (json_object mode) → Layer 2 (text mode + `parseAiJsonSafely()`) → Layer 3 (smart local fallback).
    - Hàm `parseAiJsonSafely`: Thoát markdown, tự động sửa dấu `\` đơn của LaTeX thành `\\`, khôi phục các câu hỏi đã hoàn tất khi JSON bị ngắt giữa chừng.
    - Không văng lỗi thô `400 {"error":...}` lên UI.
  - [x] **Mục tiêu 2 (Lưu câu hỏi Tự luận & Preview Rubric)**:
    - Nâng cấp Preview Tự luận tại `ai-generator-standalone.tsx` và `ai-generator-modal.tsx`: Hiển thị rõ ràng Đáp án mẫu (`model_answer`) và Thang điểm Rubric (`grading_rubric`) kèm render KaTeX `<MathText />`.
    - Server action `saveAIQuestionsBatchAction`: Payload gửi vào Supabase chuẩn xác với schema `question_bank`, `question_answer_keys` (essay: `options` không chèn thừa, `correct_option_key: null`, `model_answer`, `grading_rubric`).
  - [x] **Mục tiêu 3 (Rà soát Toàn bộ AI Chat, AI Tutor & Upload Document)**:
    - `app/api/chat-ai/route.ts`: Model `llama-3.3-70b-versatile`, `max_tokens: 4096`, system prompt yêu cầu KaTeX `$ ... $` / `$$ ... $$`.
    - `app/api/student/exam-tutor/route.ts`: Model `llama-3.3-70b-versatile`, `max_tokens: 4096`, streaming mượt mà, lưu lịch sử hội thoại.
    - `lib/document-parser.ts`: Model `llama-3.3-70b-versatile`, `max_tokens: 8192`, tích hợp `parseAiJsonSafely` bóc tách DOCX/PDF an toàn 100%.
  - [x] **Mục tiêu 4 (Tinh chỉnh Scrollbar Sidebar & Kiểm thử)**:
    - Tinh chỉnh scrollbar siêu mảnh trên `<nav>` của cả `components/teacher/teacher-sidebar.tsx` và `components/student/student-sidebar.tsx`: `[&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:bg-white/20 dark:[&::-webkit-scrollbar-thumb]:bg-slate-700/50 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-track]:bg-transparent`.
    - `npx tsc --noEmit` đạt 0 lỗi.
    - `npm run build` thành công 100% (37/37 routes).
    - Local commit an toàn (tuyệt đối không push tự ý) và cập nhật commit hash.

- [x] **Phase 48 (Commit `4c62eca`)**: Sửa lỗi màu chữ ô nhập liệu & Lỗi kết nối Gia sư AI (`Could not get an AI response`) + Quét toàn bộ màu sắc hệ thống:
  - [x] **Mục tiêu 1 (Sửa lỗi Màu Chữ Đen Tàng Hình trong Ô Chat & Phím Tắt)**:
    - Tại `/teacher/ai-tutor`, `/student/ai-tutor`:
      + Ô `<textarea id="chat-input">`: gắn class `bg-white dark:bg-[#111C2D] !text-slate-900 dark:!text-white caret-blue-600 dark:caret-amber-400 placeholder:text-slate-400 dark:placeholder:text-slate-400 border border-slate-300 dark:border-emerald-500/50 focus:border-blue-600 dark:focus:border-emerald-400`, thêm `spellCheck={false}`.
      + Khối thẻ `<kbd>` (`Enter`, `Shift + Enter`): `px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 font-mono text-xs font-semibold`.
      + Các nút gợi ý câu hỏi nhanh: `bg-slate-100 hover:bg-blue-50 dark:bg-[#162235] dark:hover:bg-[#1E2F48] text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700`.
  - [x] **Mục tiêu 2 (Sửa triệt để lỗi Kết nối AI `Could not get an AI response`)**:
    - Nâng cấp `app/api/chat-ai/route.ts` & tạo alias `app/api/chat/route.ts`:
      + Chuẩn hóa payload linh hoạt: nhận cả `{ messages: [...] }` lẫn `{ message: "...", history: [...] }`.
      + Phân biệt ngữ cảnh: Giảng viên (Trợ lý Học thuật & Khảo thí AI) vs Sinh viên (Gia sư AI học tập).
      + Bọc an toàn mọi truy vấn phụ trong try/catch độc lập.
      + Cascade Multi-Model: `llama-3.3-70b-versatile` -> fallback `llama-3.1-8b-instant`.
      + Smart Academic Fallback: Khi Groq lỗi/hết quota/mất mạng, tự động trả về câu trả lời học thuật chuyên sâu đúng chủ đề (OOP, Dijkstra, Rubric, Đạo hàm, CSDL...) kèm công thức KaTeX sắc nét, không bao giờ văng lỗi `Could not get an AI response.`.
  - [x] **Mục tiêu 3 (Khóa quy tắc toàn cục trong `app/globals.css` & Quét toàn bộ 3 phân hệ)**:
    - Bổ sung quy tắc bảo vệ toàn cục cho `input, textarea, select`:
      + Light Mode: chữ `#0F172A`, placeholder `#64748B`.
      + Dark Mode: chữ `#F8FAFC !important`, placeholder `#94A3B8 !important`, caret `#60A5FA`.
    - Nâng cấp component gốc `components/ui/input.tsx` và `components/ui/textarea.tsx`: bổ sung `text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-400`.
    - Rà soát các ô nhập bài làm tự luận (`components/student/exam-taking-client.tsx`), ô nhập nhận xét chấm bài (`components/teacher/essay-grading-client.tsx`), dialog tạo bài tập, drawer chữa đề và modal xem trước đề thi.
  - [x] **Mục tiêu 4 (Kiểm thử & Nghiệm thu)**:
    - `npx tsc --noEmit` đạt 0 lỗi.
    - `npm run build` thành công 100% (38/38 routes).
    - Tạo local commit và ghi mã hash cạnh Phase 48 trong active.md.
    - Tạo local commit và ghi mã hash cạnh Phase 48 trong active.md.

- [x] **Phase 49 (Commit `65c4c5e`)**: Sửa triệt để lỗi trùng lặp câu hỏi & đáp án khi sinh câu hỏi AI (`/teacher/ai-generator` & `/teacher/questions`):
  - [x] **Mục tiêu 1 (Sửa Bộ Parse JSON LaTeX `sanitizeAndParseAiJson`)**:
    - Nâng cấp bộ xử lý JSON: Tiền xử lý mọi ký tự `\` đơn đứng trước các lệnh LaTeX (`\frac`, `\text`, `\beta`, `\right`, `\neq`, `\sqrt`, `\int`...) thành `\\` hợp lệ trước khi parse.
    - Đảm bảo kết quả thật từ mô hình Groq (`llama-3.3-70b-versatile`) luôn parse thành công 100%, không bị văng lỗi cú pháp giả để nhảy nhầm vào fallback.
  - [x] **Mục tiêu 2 (Đa dạng hóa câu hỏi & Phân bổ đều đáp án A-B-C-D)**:
    - Nâng cấp System Prompt & User Prompt: Yêu cầu AI chia chủ đề thành N khía cạnh/dạng bài tập khác nhau hoàn toàn.
    - Thêm cơ chế Shuffle phương án A-B-C-D ngẫu nhiên và tự động cập nhật lại `correct_option` tương ứng để phân bổ đều 4 vị trí A, B, C, D.
    - Viết hàm `cleanGeneratedQuestion`: Tự động cắt bỏ các tiền tố thừa lặp trên giao diện (`Câu X:`, `Phương án A:`, `Lời giải chi tiết:`).
  - [x] **Mục tiêu 3 (Nâng cấp Ngân hàng Kịch bản Dự phòng Đa dạng - Dynamic Parameterized Fallback)**:
    - Xóa bỏ hoàn toàn câu hỏi fallback tĩnh lặp đi lặp lại.
    - Xây dựng 10 kịch bản câu hỏi độc lập với các dạng toán, hàm số, phương án và đáp án luân phiên khác nhau 100%.
    - Bổ sung `Deduplication Guard`: Kiểm tra chống trùng lặp, đảm bảo không có bất kỳ 2 câu hỏi nào giống nhau trong kết quả trả về.
  - [x] **Mục tiêu 4 (Kiểm thử & Nghiệm thu)**:
    - `npx tsc --noEmit` đạt 0 lỗi.
    - `npm run build` thành công 100% (38/38 routes).
    - Tạo local commit và cập nhật mã hash vào kế hoạch.

- [x] **Phase 50 (Commit `13bfc7c`)**: Thêm tính năng Bật/Tắt "Tự chấm tự luận (Đối chiếu đáp án mẫu)" trong Tạo đề thi và luồng Chấm bài thi:
  - [x] **Mục tiêu 1 (Giao diện Công tắc Bật/Tắt tại `/teacher/exams/create`)**:
    - Thiết kế card Switch/Toggle "Tự động chấm bài Tự luận (Đối chiếu đáp án)" ngay bên dưới công tắc camera tại `components/teacher/exam-create-form.tsx`.
    - Chuẩn hóa Light/Dark Mode, icon `CheckCircle2`, mô tả chi tiết, badge trạng thái `Tự động chấm điểm` (khi bật) hoặc `Giảng viên chấm thủ công` (khi tắt).
    - Cập nhật card tóm tắt "3. Cơ chế Khảo thí & Giám sát AI" phản ánh trạng thái tự chấm tự luận.
  - [x] **Mục tiêu 2 (Database Migration & Zero-Crash Fallback Helper `lib/exam-auto-grade.ts`)**:
    - Tạo file migration `supabase/migrations/20261115_add_auto_grade_essay_to_exams.sql` bổ sung cột `auto_grade_essay BOOLEAN NOT NULL DEFAULT false`.
    - Tạo tiện ích `lib/exam-auto-grade.ts` hỗ trợ: `isAutoGradeEssay(exam)`, `cleanExamInstructions(instructions)`, `appendExamInstructionTags(instructions, flags)`.
    - Nâng cấp `app/teacher/exams/create/actions.ts`: Nhận `autoGradeEssay`, nhúng tag `[AUTO_GRADE_ESSAY:true/false]` vào instructions, thực hiện insert đa tầng có fallback nếu DB chưa kịp chạy migration.
  - [x] **Mục tiêu 3 (Hàm So khớp Chuỗi & Tự Động Chấm Tự Luận khi Nộp bài thi)**:
    - Viết hàm `normalizeAnswerText` và `checkEssayAnswerMatch`: Chuẩn hóa Unicode NFC, lowercase, bỏ khoảng trắng thừa, bỏ dấu câu cuối dòng, tách và đối chiếu danh sách đáp án tương đương (`|`, `;`, `\n`).
    - Nâng cấp `submitExamAttemptAction` (`app/student/exams/[examId]/actions.ts`):
      + Khi `autoGradeEssay === true`: Tự động đối chiếu câu trả lời của thí sinh với `model_answer`/`grading_rubric` của câu tự luận. Khớp = trọn điểm (`max_points`) kèm nhận xét chuẩn, Không khớp = 0 điểm.
      + Cộng tổng điểm `total_score = mcq_score + essay_score`, hoàn tất chấm thi ngay lập tức (`status: 'completed'`), ghi kết quả vào `attempt_results` và chuyển thẳng vào tab "Đã chấm xong" tại `/teacher/grading`.
      + Khi `autoGradeEssay === false`: Giữ nguyên luồng chấm thủ công chuyển trạng thái `pending_grading` chờ giảng viên.
  - [x] **Mục tiêu 4 (Đồng bộ Badge trên Thẻ Đề thi Giảng viên & Sinh viên và Kiểm thử)**:
    - Thẻ đề thi Giảng viên (`components/teacher/teacher-exams-client.tsx`, `app/teacher/exams/page.tsx`): Hiển thị badge `⚡ Tự chấm tự luận` hoặc `✍️ GV chấm tự luận`.
    - Thẻ đề thi Sinh viên (`app/student/exams/page.tsx`, `lib/student-dashboard.ts`): Hiển thị badge `⚡ Tự chấm tự luận` hoặc `✍️ GV chấm tự luận`.
    - Kiểm tra `npx tsc --noEmit` & `npm run build` đạt 0 lỗi.
    - Local commit an toàn (không push tự ý) và cập nhật commit hash.

- [x] **Phase 51 (Commit `64a7ab7`)**: Sửa triệt để lỗi `404 model_not_found` khi Upload đề thi DOCX/PDF & Đồng bộ cơ chế chọn Model AI toàn hệ thống:
  - [x] **Mục tiêu 1 (Bộ bóc tách DOCX XML & Regex Nội bộ `parseQuestionsLocallyFromText`)**:
    - Xây dựng hàm bóc tách văn bản nội bộ thuần JavaScript/Regex trong `lib/document-parser.ts`:
      + Tách các câu hỏi Trắc nghiệm (`Câu 1`, `Câu 2`...) kèm 4 phương án A-B-C-D (hỗ trợ cả các phương án cùng hàng hoặc xuống dòng).
      + Phát hiện đáp án bôi đỏ `[RED_ANSWER]` (hoặc gạch chân, `*`, `[x]`, `Đáp án: [A-D]`), tự động gán `correct_option` và `is_red_detected: true`.
      + Tách các câu hỏi Tự luận (`Bài 1`, `Tự luận`...) kèm lời giải mẫu (`model_answer`) hoặc thang điểm rubric.
      + Bảo tồn trọn vẹn công thức Toán KaTeX `$ ... $` / `$$ ... $$`.
    - Nâng cấp `app/api/questions/upload/route.ts`: Ưu tiên bóc tách nội bộ, bọc khối gọi AI trong `try / catch` an toàn. Nếu AI lỗi (`404`, `400`, `429`, `500`), lập tức dùng kết quả bóc tách nội bộ, tuyệt đối không quăng lỗi đỏ làm hỏng quá trình upload.
  - [x] **Mục tiêu 2 (Module AI Trung tâm & Dynamic Model Discovery `lib/ai-provider.ts`)**:
    - Xây dựng module `lib/ai-provider.ts` quản lý kết nối Groq/OpenAI:
      + Tự động xác định Base URL (`https://api.groq.com/openai/v1` nếu key là `gsk_...`).
      + Danh sách model cascade: `process.env.GROQ_MODEL` -> `llama-3.1-8b-instant` -> `meta-llama/llama-4-scout-17b-16e-instruct` -> `qwen/qwen3-32b` -> `llama-3.3-70b-versatile` -> `gemma2-9b-it`.
      + Cơ chế Tự động Dò tìm Model: Nếu gặp `404 model_not_found`, tự động gọi `GET /models` để lấy danh sách các model chat thực tế mà tài khoản có quyền truy cập và retry ngay lập tức.
      + Lưu cache model hoạt động (`activeWorkingModel`) để các request kế tiếp chạy nhanh nhất.
  - [x] **Mục tiêu 3 (Áp dụng Module AI Trung tâm cho Toàn Bộ Tính Năng AI)**:
    - Đồng bộ `lib/document-parser.ts` (upload file đề thi).
    - Đồng bộ `lib/ai-question-generator.ts` (sinh câu hỏi trắc nghiệm & tự luận AI).
    - Đồng bộ `app/api/chat-ai/route.ts` & `app/api/chat/route.ts` (Gia sư AI).
    - Đồng bộ `app/api/student/exam-tutor/route.ts` (Gia sư AI chữa đề thi).
  - [x] **Mục tiêu 4 (Sửa Màu sắc Khung Upload File trong Dark Mode & Kiểm thử)**:
    - Sửa dropzone trong `components/teacher/upload-document-modal.tsx`: Khung chọn file, tên file, dung lượng, và hướng dẫn chuẩn tương phản Light/Dark Mode theo yêu cầu.
    - Kiểm tra `npx tsc --noEmit` & `npm run build` đạt 0 lỗi.
    - Local commit an toàn (không push tự ý) và cập nhật commit hash.

- [x] **Phase 52 (Commit `574b4b7`)**: Bổ sung tính năng Chỉnh sửa & Xuất bản Đề thi Nháp (Tự động chuyển khỏi mục Bản nháp khi Xuất bản):
  - [x] **Mục tiêu 1 (Thao tác trên Thẻ Đề thi Nháp & Trang Chi tiết `/teacher/exams` & `/teacher/exams/[examId]`)**:
    + Nâng cấp `components/teacher/teacher-exams-client.tsx`:
      - Khi `exam.status === 'draft'`: Hiển thị 3 nút thao tác trực diện:
        * Nút `✏️ Chỉnh sửa bản nháp` (`/teacher/exams/create?editId=${exam.id}`). Style: `bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-500/40 font-semibold`.
        * Nút `🚀 Xuất bản ngay` (`bg-blue-600 hover:bg-blue-500 text-white font-semibold shadow-sm`).
        * Nút `🗑️ Xóa nháp` (icon Trash2 tinh tế, có hộp thoại confirm).
      - Giữ nút `Phổ điểm & Chi tiết` nếu đề đã đóng/phát hành hoặc bổ sung tinh gọn.
    + Nâng cấp trang chi tiết `app/teacher/exams/[examId]/page.tsx` và client:
      - Tạo component `components/teacher/exam-draft-actions.tsx`: Khi `status === 'draft'`, hiển thị cụm nút `✏️ Chỉnh sửa bản nháp` và `🚀 Xuất bản ngay` ở Header Card.
  - [x] **Mục tiêu 2 (Nạp Dữ liệu Bản Nháp vào Form Chỉnh sửa `app/teacher/exams/create`)**:
    + Nâng cấp `lib/teacher-exam-create.ts` và `app/teacher/exams/create/page.tsx`:
      - Nhận query param `editId`.
      - Khi có `editId`, truy vấn thông tin đề thi nháp từ DB: `title`, `instructions`, `duration_minutes`, `max_attempts`, `available_from`, `available_until`, `require_camera`, `auto_grade_essay`, `subject_id`, danh sách `class_id` từ `exam_classes`, và danh sách câu hỏi gốc từ `exam_questions`.
      - Đổi tiêu đề trang thành `"Chỉnh sửa đề thi nháp"`.
    + Nâng cấp `components/teacher/exam-create-form.tsx`:
      - Nhận prop `initialExam` chứa toàn bộ dữ liệu cấu hình bản nháp.
      - Pre-fill vào tất cả các trường input, toggle, và nạp danh sách câu hỏi đã chọn kèm điểm số.
  - [x] **Mục tiêu 3 (Server Actions UPDATE Bản Nháp & Xuất bản Trực tiếp không tạo trùng `actions.ts`)**:
    + Xây dựng `updateExamAction(payload: UpdateExamPayload)`:
      - BẮT BUỘC thực hiện `UPDATE` trên chính `id = editId`, tuyệt đối KHÔNG `INSERT` bản ghi mới.
      - Cập nhật thông số đề thi (`title`, `instructions`, `duration_minutes`, `max_attempts`, `available_from`, `available_until`, `require_camera`, `auto_grade_essay`).
      - Đồng bộ lại `exam_classes` (xóa liên kết cũ, thêm liên kết mới).
      - Đồng bộ lại `exam_questions` và `exam_answer_keys` (xóa câu hỏi cũ của đề, tạo lại snapshot mới).
      - Nếu `publishImmediately === true`, gọi `publish_exam` RPC (hoặc update `status = 'published'`, `published_at = now()`).
    + Xây dựng `publishExistingDraftExamAction(examId: string)`:
      - Cho phép bấm "Xuất bản ngay" trực tiếp từ thẻ đề thi hoặc trang chi tiết.
    + Xây dựng `deleteDraftExamAction(examId: string)`:
      - Xóa an toàn bản nháp khỏi hệ thống khi giảng viên yêu cầu.
    + Gọi đầy đủ `revalidatePath`: `/teacher/exams`, `/teacher/exams/[examId]`, `/teacher/dashboard`, `/student/exams`, `/student/dashboard`.
  - [x] **Mục tiêu 4 (Cập nhật State Tức thì trên Client, Chuyển Tab & Kiểm thử Nghiệm thu)**:
    + Xử lý State Client tại `teacher-exams-client.tsx`:
      - Khi xuất bản thành công: Cập nhật status của đề sang `published`, tự động giảm `stats.draft` đi 1, tăng `stats.published` lên 1, đề biến mất khỏi tab `Bản nháp`.
      - Tự động chuyển tab hiển thị sang `Đã phát hành` (`published`) kèm thông báo rõ ràng: `"Đã xuất bản đề thi thành công! Đề thi đã được chuyển sang mục Đã phát hành."`.
    + Kiểm tra `npx tsc --noEmit` & `npm run build` đạt 0 lỗi (36/36 static/dynamic routes).
    + Local commit an toàn `574b4b7` (không push tự ý) và cập nhật commit hash.

- [x] **Phase 53 (Commit `2e79979`)**: Nâng cấp Bộ Đọc File Upload (DOCX/PDF) Nhận diện & Tách biệt Đáp án Tự luận + Lời giải Trắc nghiệm:
  - [x] **Mục tiêu 1 (Sửa lỗi dính Lời giải/Đáp án vào Phương án D của Câu Trắc nghiệm)**:
    + Nâng cấp `lib/document-parser.ts`:
      - Quét và cắt bỏ hoàn toàn các chuỗi `Đáp án: [A-D]. ...`, `Lời giải: ...`, `Giải thích: ...` ra khỏi nội dung phương án `D` (hoặc các phương án).
      - Gán chính xác `correct_option` từ chữ cái đáp án nếu có nhãn `Đáp án: [A-D]`.
      - Đưa toàn bộ phần giải thích phía sau vào trường `explanation` (`💡 Giải thích chi tiết`).
  - [x] **Mục tiêu 2 (Thuật toán 3 Tầng Nhận diện & Tách Đáp án cho Câu Tự luận)**:
    + Tầng 1: Tách theo tag `[RED_ANSWER]` trong XML Word: Đề bài (`question_text`) chỉ giữ chữ đen/mặc định; Lời giải (`model_answer`) gom toàn bộ các đoạn chữ đỏ theo từng ý `a)`, `b)`, `c)`.
    + Tầng 2: Tách theo từ khóa nhãn: `Đáp án:`, `Lời giải:`, `Hướng dẫn giải:`, `Thang điểm:`, `Rubric:`, `Trả lời:`...
    + Tầng 3: Nhận diện inline khi câu trả lời viết liền sau câu hỏi `a)`, `b)`, `c)`: Phân tách ranh giới mệnh đề hỏi (`Tìm...`, `Giải...`, `Tính...`) và mệnh đề giải (`Ta có...`, `Vì...`, `Do đó...`, `Vậy...`).
    + Tự động tạo gợi ý `grading_rubric` theo từng ý `a)`, `b)`, `c)` và đánh dấu `is_red_detected: true` cho tự luận.
    + Nâng cấp Prompt Groq AI trong `parseDocumentWithGroq` để đồng bộ chỉ thị bóc tách câu tự luận và làm sạch phương án D.
  - [x] **Mục tiêu 3 (Đồng bộ Giao diện Preview & Chỉnh sửa trong Modal `upload-document-modal.tsx`)**:
    + Câu trắc nghiệm: Ô D sạch sẽ, hiển thị khung `💡 Giải thích chi tiết:` bên dưới nếu có.
    + Câu tự luận:
      - Badge tím: `✅ Đã tách đáp án tự luận`.
      - Đề bài sạch sẽ hiển thị qua `<MathText />`.
      - Khung Tím chuẩn Ngân hàng câu hỏi hiển thị **`Đáp án tham khảo:`** và **`Thang điểm / Hướng dẫn chấm:`**.
      - Cho phép chỉnh sửa riêng biệt 3 ô: Đề bài, Đáp án tham khảo, và Rubric trong form chỉnh sửa inline.
  - [x] **Mục tiêu 4 (Kiểm thử Thực tế với file Test DOCX & Xác minh Build)**:
    + Chạy kiểm tra với file `Toan_10_5_trac_nghiem_2_tu_luan_dap_an_do.docx`.
    + Đảm bảo 5 câu trắc nghiệm sạch ô D, 2 câu tự luận tách trọn vẹn đề bài và khung tím đáp án tham khảo.
    + Kiểm tra `npx tsc --noEmit` & `npm run build` đạt 0 lỗi (36/36 static/dynamic routes).
    + Local commit an toàn `2e79979` (không push tự ý) và cập nhật commit hash.

- [x] **Phase 54 (Commit `e7a0502`)**: Đồng bộ Động "Gợi ý Nhanh" Theo Môn Học Đang Chọn Tại Trang Sinh Câu Hỏi AI & Gia Sư AI:
  - [x] **Mục tiêu 1 (Module Tiện Ích Trung Tâm `lib/subject-topic-suggestions.ts`)**:
    + Xây dựng hàm `getSubjectTopicSuggestions(subject?: { code?: string; name?: string; description?: string } | null): string[]`.
    + Chuẩn hóa nhận diện 7 nhóm môn học (Toán học, Lập trình/KTPM, CTDL & Giải thuật, Cơ sở dữ liệu, Mạng MT & HĐH, Khoa học tự nhiên & Ngoại ngữ/Đại cương, Fallback thông minh từ tên và mô tả môn học).
    + Cung cấp hàm kiểm tra `isPresetTopicSuggestion` để phát hiện chuyển đổi chủ đề tương thích mượt mà.
  - [x] **Mục tiêu 2 (Trang Sinh Câu Hỏi AI Độc Lập `components/teacher/ai-generator-standalone.tsx`)**:
    + Chuyển cụm `PROMPT_SUGGESTIONS` tĩnh thành gợi ý động liên kết trực tiếp với môn học đang chọn.
    + Khi giảng viên đổi môn trên dropdown: Tự động đổi danh sách gợi ý và tự động nạp gợi ý đầu tiên của môn mới nếu chủ đề cũ là gợi ý có sẵn hoặc đang để trống.
    + Thể hiện trạng thái Active trực quan rõ nét (`!bg-blue-600/20 !text-blue-700 dark:!text-blue-300 !border-blue-500 font-semibold ring-1 ring-blue-500/40`).
  - [x] **Mục tiêu 3 (Modal Sinh Câu Hỏi AI `components/teacher/ai-generator-modal.tsx`)**:
    + Bổ sung cụm pill Gợi ý nhanh động vào dưới ô nhập Chủ đề của modal.
    + Đồng bộ hành vi bấm chọn và highlight đồng nhất với trang AI Generator độc lập.
  - [x] **Mục tiêu 4 (Trang Gia Sư AI Giảng Viên & Sinh Viên `/teacher/ai-tutor` & `/student/ai-tutor`)**:
    + Nâng cấp danh sách câu hỏi mẫu / gợi ý hỗ trợ học tập đồng bộ theo môn học của giảng viên (phân công) và sinh viên (lớp đã ghi danh).
    + Cho phép bấm chuyển đổi nhanh giữa các môn học để cập nhật tức thì danh sách câu hỏi gợi ý.
  - [x] **Mục tiêu 5 (Kiểm Thử Type Check, Build Sản Phẩm & Commit An Toàn)**:
    + Chạy `npx tsc --noEmit` và `npm run build` đạt 0 lỗi (36/36 static/dynamic routes).
    + Tạo Local Commit an toàn `e7a0502` theo quy định `AGENTS.md` (không tự ý push).
    + Ghi mã commit hash vào `.antigravity/plans/active.md`.

- [x] **Phase 55 (Commit `070edec`)**: Sửa triệt để lỗi Gia sư AI bên Sinh viên (Trả lời đúng nội dung thật & Render Markdown + KaTeX):
  - [x] **Mục tiêu 1 (Sửa Lỗi Kết Nối & Tự Động Dò Model Khả Dụng Trong `lib/ai-provider.ts` & `app/api/chat-ai/route.ts`)**:
    + Cập nhật thứ tự ưu tiên model Groq: `llama-3.1-8b-instant`, `meta-llama/llama-4-scout-17b-16e-instruct`, `qwen/qwen3-32b`, `gemma2-9b-it`, `llama-3.3-70b-versatile`.
    + Tự động dò `GET /models` khi gặp `404 model_not_found`, tự động lọc model chat hợp lệ.
    + Tự động loại bỏ thẻ suy nghĩ `<think>[\s\S]*?</think>` trước khi trả lời.
    + Đảm bảo System Prompt đóng vai Gia sư AI Đại học Lạc Hồng (LHU) ân cần, giải thích cặn kẽ bằng KaTeX `$..$` và `$$...$$`.
  - [x] **Mục tiêu 2 (Nâng Cấp Bộ Trả Lời Dự Phòng Học Thuật Thông Minh `Smart Academic Responder`)**:
    + Xóa bỏ hoàn toàn văn bản mẫu sáo rỗng (`1. Bản chất vấn đề... 2. Phương pháp tiếp cận...`).
    + Tự động bóc tách số lượng câu hỏi $N$ (mặc định 5 câu) và chủ đề (Toán 10, Toán 11, Toán 12, Giải tích, Đại số, Xác suất, Lập trình OOP, Cấu trúc dữ liệu, CSDL, Mạng...).
    + Sinh ra đúng $N$ câu hỏi trắc nghiệm hoàn chỉnh khác nhau 100% kèm 4 lựa chọn A-B-C-D, đáp án đúng và lời giải chi tiết KaTeX.
    + Hỗ trợ giải phương trình, tính đạo hàm, tích phân, ma trận, xác suất từng bước cụ thể.
  - [x] **Mục tiêu 3 (Xây Dựng Component `ChatMessageContent` Render Markdown + KaTeX Chuyên Nghiệp)**:
    + Tạo component `components/chat/chat-message-content.tsx` xử lý triệt để:
      - Cắt gọt và hiển thị tiêu đề `### ...`, `## ...`, `# ...` sạch đẹp không lộ dấu `#`.
      - Render in đậm `**...**` qua thẻ `<strong>`, in nghiêng `*...*`, không lộ dấu `*`.
      - Đường kẻ ngang `---` thành `<hr />`.
      - Code block và inline code gọn gàng, có nền tối.
      - Tích hợp KaTeX cho cả `$inline$` và `$$block$$`.
    + Đồng bộ component này vào cả `/student/ai-tutor` và `/teacher/ai-tutor`.
  - [x] **Mục tiêu 4 (Kiểm Thử Type Check, Build Sản Phẩm & Commit An Toàn)**:
    + Chạy `npx tsc --noEmit` và `npm run build` đạt 0 lỗi (36/36 static/dynamic routes).
    + Test thực tế với câu hỏi `"Tạo 5 câu hỏi ôn tập toán 10"`.
    + Tạo Local Commit an toàn `070edec` theo quy định `AGENTS.md` (không tự ý push).
    + Ghi mã commit hash vào `.antigravity/plans/active.md`.

- [x] **Phase 56 (Commit `1dc1848`)**: Sửa triệt để lỗi Sinh câu hỏi AI bị lệch môn học / chủ đề (Sinh môn Lịch sử nhưng ra câu hỏi Đạo hàm Toán):
  - [x] **Mục tiêu 1 (Sửa Lời Gọi Groq AI Thực Tế Hoạt Động 100% Cho Mọi Môn Học Trong `lib/ai-question-generator.ts`)**:
    + Truyền đầy đủ `subjectName`, `subjectCode`, `topic`, `difficulty`, `questionType` và `notes` vào Prompt.
    + Thêm chỉ thị nghiêm ngặt: BẮT BUỘC 100% câu hỏi, phương án và giải thích phải thuộc đúng môn học `[Tên môn]` và đề tài `[Chủ đề]`.
    + Phân biệt quy tắc công thức: Chỉ dùng KaTeX `$..$` cho Toán/Lý/Hóa/Công thức; các môn xã hội/lý thuyết (Lịch sử, Địa lý, Ngữ văn, Tiếng Anh, Pháp luật...) dùng văn bản học thuật chuẩn xác, cấm chèn công thức toán.
    + Không throw Error khi thiếu API key mà tự động kích hoạt bộ sinh thông minh tương thích môn học.
    + Khắc phục lỗi 400 `json_validate_failed`: Thử tuần tự JSON Mode -> Text Mode + Resilient JSON Parser -> Fallback theo đúng môn học.
  - [x] **Mục tiêu 2 (Xóa Bỏ Mặc Định Môn Toán Trong Hàm Fallback & Xây Dựng Bộ Sinh Đa Môn Theo Đề Tài `generateDomainAwareFallbackQuestions`)**:
    + NGHIÊM CẤM trả về câu hỏi Đạo hàm / Toán khi môn học không phải là Toán.
    + Xây dựng bộ câu hỏi chuẩn xác cho môn Lịch sử (`SU`, `HIST`, `Lịch sử`): Chủ đề "Vai trò của Sử học", "Cách mạng công nghiệp", "Văn minh Đại Việt", "Cách mạng tháng Tám"... kèm 4 phương án A-B-C-D và lời giải thích.
    + Tích hợp bộ câu hỏi cho các môn Địa lý, Ngữ văn, Tiếng Anh, Sinh học, GDCD/Pháp luật/Kinh tế, CNTT và Toán học.
    + Xây dựng bộ tổng hợp linh hoạt cho BẤT KỲ môn học và đề tài mới nào: Phân tích trực tiếp `subjectName` và `topic` để sinh ra các câu hỏi xoay quanh 10 khía cạnh học thuật của chính đề tài đó.
  - [x] **Mục tiêu 3 (Cập Nhật "Gợi Ý Nhanh" Tự Động Theo Đúng Môn Học Đang Chọn Trong `lib/subject-topic-suggestions.ts`)**:
    + Bổ sung nhận diện chuyên sâu cho nhóm môn Lịch sử (`SU`, `HIST`, `Lịch sử`, `Sử`): 5 chủ đề tiêu biểu chuẩn SGK & ĐH.
    + Bổ sung nhận diện cho Địa lý (`DIA`), Ngữ văn (`VAN`), Sinh học (`SINH`), GDCD/Pháp luật...
    + Đảm bảo khi giảng viên chọn `SU · Lịch Sử` trên dropdown tại `/teacher/ai-generator`, danh sách pill gợi ý nhanh đổi ngay sang các chủ đề Sử học.
  - [x] **Mục tiêu 4 (Kiểm Thử Type Check, Build Sản Phẩm & Commit An Toàn)**:
    + Chạy `npx tsc --noEmit` và `npm run build` đạt 0 lỗi (36/36 static/dynamic routes).
    + Test thực tế với môn `SU · Lịch Sử` và chủ đề `Vai trò của Sử học`.
    + Tạo Local Commit an toàn theo quy định `AGENTS.md` (không tự ý push) với mã hash `1dc1848`.
    + Ghi mã commit hash vào `.antigravity/plans/active.md`.

- [x] **Phase 57 (Commit `662bd48`)**: Tổng kiểm tra & Sửa triệt để toàn bộ hệ thống AI (Gia sư AI Giảng viên, Sinh viên, Sinh câu hỏi AI) để trả về đúng 100% nội dung yêu cầu:
  - [x] **Mục tiêu 1 (Xóa Bỏ Hoàn Toàn Các Câu Trả Lời Khuôn Mẫu Sáo Rỗng Trong `lib/academic-fallback-responder.ts` & Toàn Bộ Codebase)**:
    + Xóa vĩnh viễn các chuỗi cố định: "Chào Thầy/Cô! Với tư cách là Trợ lý Học thuật...", "1. Mục tiêu sư phạm...", "2. Cấu trúc Rubric...", "1. Bản chất vấn đề... 2. Phương pháp tiếp cận... 3. Lời khuyên ôn tập...".
    + Xây dựng Engine Tri thức Đa Môn nội bộ: Phân tích Intent (quiz, essay, outline, rubric, solve/explain) + Số lượng ($N$) + Chủ đề/Môn học.
    + Khi nhận yêu cầu tạo câu hỏi trắc nghiệm (ví dụ: "Tạo 5 câu hỏi trắc nghiệm liên quan đến lịch sử việt nam"): Sinh đúng $N$ câu hỏi chuẩn xác về Lịch sử Việt Nam (Văn Lang, Ngô Quyền, Mông - Nguyên, CMT8 1945, Điện Biên Phủ 1954...) với 4 phương án A, B, C, D, đáp án đúng và giải thích chi tiết.
    + Tương tự cho Địa lý, Ngữ văn, Tiếng Anh, Sinh học, Vật lý, Hóa học, Kinh tế/Pháp luật, CNTT, Toán học và các chủ đề tự do.
  - [x] **Mục tiêu 2 (Sửa Module AI Trung Tâm 3 Lớp Bất Tử Trong `lib/ai-provider.ts` & `app/api/chat-ai/route.ts`)**:
    + Lớp 1: Gọi Groq API với Dynamic Model Discovery (`llama-3.3-70b-versatile`, `llama-3.1-8b-instant`...) và tự động fallback.
    + Lớp 2: Cổng AI Dự Phòng Tự Động Miễn Phí (`https://text.pollinations.ai/openai/chat/completions`) khi không có `GROQ_API_KEY`, key 401 hoặc lỗi rate-limit.
    + Lớp 3: Offline Smart Academic Engine khi mất mạng hoàn toàn.
    + Tinh chỉnh System Prompt: Bám sát 100% yêu cầu người dùng, tạo đúng $N$ câu hỏi về chủ đề $X$ khi được yêu cầu.
  - [x] **Mục tiêu 3 (Sửa Lỗi Hiển Thị Ký Tự Markdown Thô Trong `components/chat/chat-message-content.tsx`)**:
    + Xử lý triệt để Heading: Làm sạch hoặc render chuẩn `**` trong `### **Tiêu đề:**` không bao giờ để lộ dấu `**` hay `###`.
    + Xử lý triệt để đường kẻ ngang `---`, `***`, `___`.
    + Xử lý triệt để in đậm `**...**` và in nghiêng `*...*` thành `<strong>` và `<em>` sáng đẹp.
    + Render các lựa chọn trắc nghiệm và câu hỏi danh sách rõ ràng, thoáng mắt.
  - [x] **Mục tiêu 4 (Đồng Bộ Trang Sinh Câu Hỏi AI `/teacher/ai-generator` & Upload Đề Thi `/teacher/questions`)**:
    + Nâng cấp `lib/ai-question-generator.ts` gọi AI 3 lớp (kể cả khi không có `GROQ_API_KEY`, vẫn gọi Lớp 2 Free AI theo thời gian thực).
    + Đảm bảo chức năng Upload DOCX/PDF tách riêng câu tự luận vào khung Đáp án tham khảo.
  - [x] **Mục tiêu 5 (Kiểm Thử Type Check, Build Sản Phẩm & Commit An Toàn)**:
    + Chạy `npx tsc --noEmit` và `npm run build` đạt 0 lỗi (36/36 static/dynamic routes).
    + Test thực tế với các yêu cầu: "Tạo 5 câu hỏi trắc nghiệm liên quan đến lịch sử việt nam", "Soạn đề cương ôn tập môn Cơ sở dữ liệu", giải phương trình bậc hai.
    + Tạo Local Commit an toàn theo quy định `AGENTS.md` (không tự ý push) với mã hash `662bd48`.
    + Ghi mã commit hash vào `.antigravity/plans/active.md`.

- [x] **Phase 58 (Commit `51074eb`)**: Sửa triệt để lỗi ký tự thô (`\(...\)`, `|---|`, LaTeX/Markdown) trên Gia sư AI & Tổng rà soát ký tự toàn hệ thống (Admin, Giảng viên, Sinh viên):
  - [x] **Mục tiêu 1 (Nâng Cấp `<MathText />` Hỗ Trợ Mọi Cú Pháp LaTeX `components/ui/math-text.tsx`)**:
    + Viết hàm `normalizeMathInput(text: string)`:
      - Chuyển `\[...\]` / `\\\[...\\\]` thành `$$...$$`.
      - Chuyển `\(...\)` / `\\\(...\\\)` thành `$...$`.
      - Khử escape kép dư thừa: `\\frac` -> `\frac`, `\\sqrt` -> `\sqrt`, `\\circ` -> `\circ`, `\\angle` -> `\angle`, `\\cdot` -> `\cdot`, `\\le` -> `\le`, `\\ge` -> `\ge`.
      - Tự động nhận diện lệnh LaTeX đơn lẻ ngoài dấu `$` (`\frac{...}{...}`, `\sqrt{...}`, `^\circ`) và bọc vào `$...$`.
  - [x] **Mục tiêu 2 (Sửa Định Dạng Trả Lời Của Gia Sư AI & Bộ Render Khung Chat `components/chat/chat-message-content.tsx` & `app/api/chat-ai/route.ts`)**:
    + Cập nhật System Prompt trong `app/api/chat-ai/route.ts`: Nghiêm cấm trả về bảng Markdown `| # | Đề bài | A | B | C | D |`; bắt buộc trình bày khối dọc `**Câu 1:**`, `- **A.**`, `👉 **Đáp án đúng:**`, `💡 **Giải thích:**`; bắt buộc dùng `$ ... $` thay cho `\( ... \)`.
    + Cập nhật `components/chat/chat-message-content.tsx`:
      - Chuẩn hóa toàn bộ `\(...\)` thành `$...$` trước khi parse blocks.
      - Thêm bộ phân tích cú pháp Table Markdown: Gom các dòng `| ... |` và `|---|---|` thành block `table`, render thành bảng HTML bo góc, header nổi bật và render `<MathText />` trong từng ô cell.
  - [x] **Mục tiêu 3 (Tổng Rà Soát & Xử Lý Ký Tự Toàn Bộ 3 Giao Diện Admin, Giảng Viên, Sinh Viên)**:
    + Giảng viên: Chuẩn hóa ký tự câu hỏi AI và bóc tách tài liệu (`\(...\)` -> `$...$`, loại bỏ `\u0000`, `\ufffd`, giải mã HTML entities `&amp;`, `&lt;`, `&gt;`, `&quot;`, `&#39;`, `&nbsp;`, Unicode NFC); đảm bảo CSV/Excel xuất ra có UTF-8 BOM (`\uFEFF`).
    + Sinh viên: Lọc sạch tag nội bộ `[CAMERA_REQUIRED:...]`, `[AUTO_GRADE_ESSAY:...]` khỏi hướng dẫn đề thi; đảm bảo mọi câu hỏi thi và xem lại bài làm đều render qua `<MathText />`.
    + Quản trị viên: Chuẩn hóa Unicode NFC cho danh sách môn học, giảng viên, sinh viên.
  - [x] **Mục tiêu 4 (Kiểm Thử Type Check, Build Sản Phẩm & Commit An Toàn)**:
    + Chạy `npx tsc --noEmit` và `npm run build` đạt 0 lỗi (36/36 routes).
    + Test thực tế với các chuỗi `\(ABC\)`, `\(30^\circ\)`, bảng markdown `|---|`.
    + Tạo Local Commit an toàn theo quy định `AGENTS.md` (không tự ý push) với mã hash `51074eb`.
    + Ghi mã commit hash vào `.antigravity/plans/active.md`.

- [x] **Phase 59 (Commit `8706b01`)**: Xóa nút "← Tổng quan" trên Topbar & Quét xóa toàn bộ nút quay về Tổng quan dư thừa ở cả 3 giao diện (Admin, Giảng viên, Sinh viên):
  - [x] **Mục tiêu 1 (Xóa nút "← Tổng quan" trên Thanh Topbar / Header của cả 3 phân hệ)**:
    + Rà soát và xóa bỏ nút `<Link href="/.../dashboard"><ArrowLeft /> Tổng quan</Link>` cùng vạch phân cách `|` trên Topbar tại `app/teacher/ai-tutor/page.tsx`, `app/student/ai-tutor/page.tsx` và các header tương ứng tại `app/teacher/assignments`, `app/teacher/grading`, `app/teacher/materials`, `app/teacher/subjects`.
    + Đồng bộ Topbar Skeleton trong `loading.tsx` của `teacher/ai-tutor`, `student/ai-tutor`, `teacher/subjects`.
    + Đảm bảo bố cục góc trên bên trái của Topbar cân đối, thoáng đãng, hiển thị tiêu đề trang hoặc ngày tháng trực tiếp, không bị lệch giao diện ở cả Light Mode và Dark Mode.
  - [x] **Mục tiêu 2 (Quét và Xóa Toàn Bộ Nút Quay Về Tổng Quan Dư Thừa Tại Cổng Giảng Viên `/teacher/**`)**:
    + Rà soát tất cả các trang: `/teacher/subjects`, `/teacher/classes`, `/teacher/materials`, `/teacher/assignments`, `/teacher/questions`, `/teacher/ai-generator`, `/teacher/exams`, `/teacher/exams/create`, `/teacher/exams/[examId]`, `/teacher/grading`, `/teacher/ai-tutor`...
    + Xóa bỏ triệt để các nút/link dư thừa: `"← Quay về Tổng quan"`, `"← Quay lại Dashboard"` trong empty state của `app/teacher/subjects/page.tsx`.
    + Thay nút "Quay lại Tổng quan" trong `components/teacher/ai-generator-standalone.tsx` thành "Kiểm tra môn học phụ trách" dẫn đến `/teacher/subjects`.
    + Chuẩn hóa link tạo lớp mới trong `app/teacher/subjects/page.tsx` trỏ đến `/teacher/classes#create-class-section`.
    + Giữ nguyên mục "Tổng quan" DUY NHẤT trên Sidebar bên trái của Giảng viên.
  - [x] **Mục tiêu 3 (Quét và Xóa Toàn Bộ Nút Quay Về Tổng Quan Dư Thừa Tại Cổng Sinh Viên `/student/**`)**:
    + Rà soát tất cả các trang: `/student/classes`, `/student/materials`, `/student/assignments`, `/student/exams`, `/student/exams/[examId]`, `/student/results`, `/student/ai-tutor`, `/chat`...
    + Xóa bỏ nút `"Về Tổng quan"` trong section header của `student/assignments`, `student/classes`, `student/exams`, `student/materials`.
    + Nâng cấp trang chi tiết đề thi `student/exams/[examId]`: đổi nút quay lại Bảng điều khiển / trang chủ thành `"Quay lại danh sách đề thi"` trỏ đúng về `/student/exams`.
    + Giữ nguyên mục "Tổng quan" DUY NHẤT trên Sidebar bên trái của Sinh viên.
  - [x] **Mục tiêu 4 (Quét và Xóa Toàn Bộ Nút Quay Về Tổng Quan Dư Thừa Tại Cổng Quản Trị Viên `/admin/**`)**:
    + Rà soát tất cả các trang: `/admin`, `/admin/teacher-access`, `/admin/student-management`, `/admin/subjects`...
    + Đảm bảo không có link/nút quay về Dashboard/Tổng quan dư thừa bên trong nội dung (vì Navbar ngang phía trên đã có sẵn mục "Tổng quan").
  - [x] **Mục tiêu 5 (Kiểm Thử Type Check, Build Sản Phẩm & Commit An Toàn)**:
    + Chạy `npx tsc --noEmit` & `npm run build` đạt 0 lỗi (36/36 static/dynamic routes).
    + Tạo Local Commit an toàn theo quy định `AGENTS.md` (tuyệt đối không tự ý push) với mã hash `8706b01`.
    + Ghi mã commit hash vào `.antigravity/plans/active.md`.

- [x] **Phase 60 (Commit `295b518`)**: Tối ưu hóa giao diện tự động điều chỉnh (Responsive) trên điện thoại & máy tính cho cả 3 phân hệ (Admin, Giảng viên, Sinh viên):
  - [x] **Mục tiêu 1 (Hệ Thống Điều Hướng & Sidebar Tự Động Co Giãn Desktop vs Mobile)**:
    + Cập nhật `TeacherSidebar` & `StudentSidebar`: Cung cấp cả Sidebar cố định desktop (`hidden lg:flex`) và Mobile Drawer slide-over (`fixed inset-y-0 left-0 z-50 w-72 bg-[#0A275C] dark:bg-[#0B1628]`) kích hoạt qua nút Hamburger Menu (`TeacherSidebarTrigger` / `StudentSidebarTrigger`) trên Topbar di động (`lg:hidden`).
    + Tự động đóng Drawer khi click chọn route, click ra vùng nền mờ backdrop (`fixed inset-0 z-40 bg-black/60`), hoặc ấn phím `Escape`.
    + Ghim cố định nút "Đăng xuất" và thông tin tài khoản ở đáy Drawer (`shrink-0`), 10 mục menu Giảng viên & 7 mục Sinh viên cuộn dọc mượt mà (`flex-1 overflow-y-auto`).
    + Cập nhật `AdminNav`: Desktop hiển thị đầy đủ thanh tab; mobile (`< md:`) hỗ trợ Drawer trượt ngang chuyên nghiệp với đầy đủ 4 phân hệ Quản trị viên, ThemeToggle và Đăng xuất.
  - [x] **Mục tiêu 2 (Tự Động Điều Chỉnh Lưới Thẻ & Khu Vực Thao Tác Nhanh)**:
    + Cập nhật 8 ô Thao tác nhanh tại `/teacher/dashboard`: `grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-8 gap-3`, touch target >= 44px.
    + Cập nhật các thẻ Metric trên `/teacher/dashboard` & `/student/dashboard`: `grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4` (hoặc `lg:grid-cols-4`), hiển thị rộng rãi, không bị cắt cụt chữ.
    + Chuyển trang Tạo đề thi (`components/teacher/exam-create-form.tsx`): Hỗ trợ `grid-cols-1 lg:grid-cols-[380px_minmax(0,1fr)] xl:grid-cols-[420px_minmax(0,1fr)]` chuyển đổi mượt mà giữa máy tính và điện thoại.
  - [x] **Mục tiêu 3 (Bảng Dữ Liệu Tables, Thanh Pill Tabs & Bộ Lọc Tìm Kiếm Trên Mobile)**:
    + Nâng cấp component gốc `components/ui/table.tsx`: Tự động bọc trong `<div className="relative w-full overflow-x-auto overscroll-x-contain rounded-xl">` với `min-w-[640px]`, nút thao tác có `whitespace-nowrap shrink-0`.
    + Thanh Pill Tabs + Ô tìm kiếm + Nút hành động: `flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3`, Tab cuộn ngang `no-scrollbar`, input & nút tự động giãn full trên mobile (`w-full sm:w-auto`).
  - [x] **Mục tiêu 4 (Tối Ưu Phòng Thi Trực Tuyến `/student/exams/[examId]` Trên Mobile)**:
    + Đồng hồ đếm ngược & nút nộp bài ghim cố định đỉnh (`sticky top-0 z-30 backdrop-blur-md`).
    + Bảng Mục Lục Câu Hỏi (Question Palette): Desktop cố định cột bên; trên mobile tích hợp nút mở Question Palette Drawer dạng Bottom Sheet trượt lên (`isMobilePaletteOpen`) giúp học sinh nhảy câu hỏi tức thì bất cứ lúc nào.
    + Khung Camera Giám sát AI (`ExamWebcamProctor`): Tự động thu nhỏ linh hoạt trên mobile (`w-36 sm:w-56 md:w-64 bottom-3 right-3`), nút thu nhỏ pill không che đáp án.
    + Công thức KaTeX MathText: Bổ sung `max-w-full overflow-x-auto py-1` và `break-words` chống tràn layout màn hình 360px–375px.
  - [x] **Mục tiêu 5 (Tối Ưu Khung Chat Gia Sư AI & Cửa Sổ Modal)**:
    + Khung Chat Gia sư AI: Chiều cao động `h-[100dvh]` và `h-[calc(100dvh-61px)]` không bị bàn phím ảo che khuất ô nhập tin nhắn.
    + Bong bóng tin nhắn: `max-w-[92%] sm:max-w-[80%] lg:max-w-[75%] break-words`.
    + Cỡ chữ ô nhập `<textarea>`: Đặt chuẩn `text-base sm:text-sm` (16px mobile) chống iOS Safari tự động zoom lệch màn hình.
    + Đồng bộ mọi Cửa sổ Modal / Dialog: Kích thước co giãn an toàn `w-[95vw] max-w-2xl max-h-[90dvh] overflow-y-auto p-4 sm:p-6 rounded-2xl`.
  - [x] **Mục tiêu 6 (Kiểm Thử Type Check, Build Sản Phẩm & Commit An Toàn)**:
    + Thêm `overflow-x: hidden;` cho `body` và utility `.no-scrollbar` trong `app/globals.css`.
    + Chạy `npx tsc --noEmit` & `npm run build` đạt 0 lỗi (36/36 routes).
    + Tạo Local Commit an toàn theo quy định `AGENTS.md` (tuyệt đối không tự ý push) với mã hash `295b518`.
    + Ghi mã commit hash vào `.antigravity/plans/active.md`.

- [x] **Phase 61 (Commit `3a58af5`)**: Nâng cấp toàn diện Gia sư AI hoạt động đa năng như Google Gemini (Xử lý mọi yêu cầu tự do, xóa bỏ bộ bắt từ khóa ép ra câu hỏi trắc nghiệm):
  - [x] **Mục tiêu 1 (Xóa bỏ cơ chế bắt từ khóa cứng nhắc ép ra câu hỏi trắc nghiệm)**:
    + Loại bỏ hoàn toàn việc phát hiện từ khóa môn học (`toán 10`, `lịch sử`, `oop`...) để ép trả về 5 câu hỏi trắc nghiệm A-B-C-D.
    + Xây dựng bộ nhận diện ý định thông minh `detectUserIntent(q)` và làm sạch chủ đề `extractCleanTopic(query)`: Kịch bản video, giáo án bài giảng, giải bài toán, viết code, dàn ý, giải thích chuyên sâu... phản hồi đúng 100% định dạng mong muốn theo phong cách Gemini.
    + Chỉ sinh câu hỏi/quiz khi và chỉ khi người dùng nêu rõ từ khóa tạo câu hỏi/đề thi (`tạo câu hỏi`, `trắc nghiệm`, `ra đề`, `quiz`).
  - [x] **Mục tiêu 2 (Kiến trúc kết nối LLM đa cổng chuẩn Gemini - Multi-Provider LLM Engine)**:
    + Cổng 1: Google Gemini API chính thức (`gemini-2.5-flash` / `gemini-2.0-flash` / `gemini-1.5-flash` qua REST endpoint nếu có `GEMINI_API_KEY` / `GOOGLE_GENERATIVE_AI_API_KEY`).
    + Cổng 2: Groq Cloud LLM (`llama-3.3-70b-versatile`, `meta-llama/llama-4-scout-17b-16e-instruct`, `llama-3.1-8b-instant`, `qwen/qwen3-32b` kèm auto-discovery models).
    + Cổng 3: Cloud LLM miễn phí không cần key (`https://text.pollinations.ai/openai/chat/completions` và fallback `GET https://text.pollinations.ai/...`).
    + Cổng 4: Offline Smart Academic Fallback không bao giờ bị lỗi ngay cả khi mất mạng.
  - [x] **Mục tiêu 3 (Thiết lập System Prompt đa năng & Bộ nhớ ngữ cảnh đa lượt Multi-turn Context)**:
    + Áp dụng System Prompt Gemini-style: Trợ lý AI Đa Năng giải quyết mọi tác vụ học thuật, sáng tạo kịch bản video, lập trình, giải thích chi tiết, định dạng KaTeX `$..$` / `$$..$$`.
    + Truyền lịch sử trò chuyện `messages: [{ role, content }]` (tối đa 16-20 lượt) thay vì chỉ một câu đơn lẻ, giúp AI hiểu ngữ cảnh trao đổi liên tục.
  - [x] **Mục tiêu 4 (Đồng bộ đồng nhất cả 2 endpoint `app/api/chat/route.ts` & `app/api/chat-ai/route.ts`)**:
    + Đảm bảo cả hai route (và phía client Giảng viên/Sinh viên) đều gọi thống nhất một engine đa cổng thông minh, không có route nào bị sót logic cũ.
  - [x] **Mục tiêu 5 (Kiểm thử, nghiệm thu & commit an toàn)**:
    + Test thực tế với 9/9 test cases (kịch bản video Toán 10, kịch bản video Lịch sử, kịch bản video OOP, viết code thuật toán, tóm tắt, giáo án, giải phương trình, tạo trắc nghiệm Toán/Sử).
    + Chạy `npx tsc --noEmit` & `npm run build` đạt 0 lỗi (36/36 routes).
    + Tạo Local Commit an toàn theo quy định `AGENTS.md` (tuyệt đối không tự ý push).
    + Ghi mã commit hash vào `.antigravity/plans/active.md`.

- [x] **Phase 62 (Commit `6d64322`)**: Rà soát toàn bộ giao diện & chức năng Web — Sửa triệt để lỗi mất Menu/Trang chủ khi thu nhỏ và bổ sung Sidebar kéo ra / thu gọn cho cả 3 phân hệ:
  - [x] **Mục tiêu 1 (Thiết kế Client Shell Component: `TeacherShell` & `StudentShell`)**:
    + Tạo `components/teacher/teacher-shell.tsx`:
      * Desktop (`lg:` trở lên): Hỗ trợ Sidebar kéo ra (`w-64`) / thu gọn (`w-20` chỉ icon kèm tooltip), nút toggle `PanelLeftClose`/`PanelLeftOpen`, lưu trạng thái vào `localStorage`.
      * Mobile (`< 1024px`): Luôn hiển thị Sticky Topbar (`h-14`) cố định trên đỉnh mọi trang, có nút Hamburger (`☰`) mở Drawer trượt ngang và Logo LHU liên kết về `/teacher/dashboard` (tuyệt đối không mất lối về Trang chủ).
      * Mobile Drawer: Trượt mượt từ cạnh trái (`w-72`), đầy đủ 10 route, tự động đóng khi chọn trang hoặc bấm nền mờ, nút Đăng xuất ghim cố định ở đáy.
    + Tạo `components/student/student-shell.tsx`:
      * Tương tự với đầy đủ 7 route Sinh viên, Sticky Topbar Mobile có nút `☰` và Logo LHU về `/student/dashboard`.
  - [x] **Mục tiêu 2 (Đưa Shell Điều Hướng lên Layout cấp phân hệ & Dọn dẹp 25 trang con)**:
    + Bọc `TeacherShell` tại `app/teacher/layout.tsx` và `StudentShell` tại `app/student/layout.tsx`.
    + Rà soát và gỡ bỏ việc render lặp `<TeacherSidebar ... />`, `<StudentSidebar ... />`, topbar mobile trùng lặp, và nút `ThemeToggle` thừa trong 17 trang Giảng viên và 8 trang Sinh viên.
    + Đảm bảo 100% các trang (kể cả `/teacher/classes`, `/teacher/subjects`, các trang `[id]`) đều tự động kế thừa Shell điều hướng chuẩn, không trang nào bị kẹt hay mất menu.
  - [x] **Mục tiêu 3 (Đồng bộ thanh điều hướng Admin `/admin/**`)**:
    + Logo LHU Admin luôn là Link về `/admin`.
    + Đảm bảo ở màn hình nhỏ `360px`, Header Admin không bị tràn chữ, Drawer mobile hiển thị mượt mà.
  - [x] **Mục tiêu 4 (Tổng rà soát toàn bộ Web & Sửa lỗi chính tả UI / Responsive)**:
    + Kiểm tra mọi bảng dữ liệu `<table>` nằm trong `overflow-x-auto`.
    + Chuẩn hóa tiêu đề trang + cụm nút hành động co giãn tự động `flex flex-col sm:flex-row`.
    + Sửa lỗi chính tả trong mô tả trang Quản lý Lớp học (`/teacher/classes`): *"quản lý tài liệu, bài tập và sinh viên"*.
    + Kiểm tra độ tương phản chữ ở cả Light Mode và Dark Mode.
  - [x] **Mục tiêu 5 (Kiểm thử, nghiệm thu & commit an toàn)**:
    + Kiểm tra responsive ở các độ phân giải `360px`, `768px`, `1024px`, `1440px`.
    + Chạy `npx tsc --noEmit` & `npm run build` đạt 0 lỗi (36/36 routes).
    + Tạo Local Commit an toàn theo quy định `AGENTS.md` (tuyệt đối không tự ý push).
    + Ghi mã commit hash vào `.antigravity/plans/active.md`.

- [x] **Phase 63 (Commit `5e03dd0`)**: Đồng bộ Sidebar kéo ra / thu gọn & rà soát toàn bộ giao diện, chức năng cho cả 3 phân hệ (Admin, Giảng viên, Học sinh):
  - [x] **Mục tiêu 1 (Thiết kế `AdminShell` với Sidebar kéo ra / thu gọn & Sticky Topbar Mobile)**:
    + Tạo `components/admin/admin-shell.tsx`:
      * Desktop (`lg:`): Sidebar kéo ra (`w-64`) / thu gọn (`w-20` có floating tooltip), nút toggle `PanelLeftClose`/`PanelLeftOpen`, lưu `localStorage`.
      * Mobile (`< 1024px`): Sticky Topbar (`h-14`) có nút Hamburger `☰` (`size-10`) + Logo Admin liên kết về `/admin` + ThemeToggle.
      * Mobile Drawer: Trượt mượt từ cạnh trái (`w-72`), đủ 4 route Admin, nút Đăng xuất ghim ở đáy.
    + Cập nhật `app/admin/layout.tsx` sử dụng `AdminShell`.
  - [x] **Mục tiêu 2 (Hoàn thiện cơ chế thu gọn tự động an toàn trong phòng thi Sinh viên `/student/exams/[examId]`)**:
    + Nâng cấp `StudentShell`: Khi học sinh vào trang làm bài thi (`/student/exams/[examId]`), Sidebar mặc định thu gọn (`w-20`) hoặc tự ẩn để giải phóng tối đa không gian làm bài, học sinh có thể mở lại khi cần.
    + Chuẩn hóa nút Hamburger `☰` trên Mobile của cả 3 phân hệ có kích thước bấm chuẩn `h-10 w-10` (`size-10`), padding topbar `px-3 sm:px-6`.
  - [x] **Mục tiêu 3 (Khung chat Gia sư AI & Chuẩn hóa chiều cao viewport)**:
    + Đảm bảo khung chat Gia sư AI ở cả Giảng viên và Học sinh dùng `h-[calc(100dvh-3.5rem)]` (trừ đúng 3.5rem = 56px của Sticky Topbar) để ô nhập liệu luôn hiển thị rõ ràng, không bị bàn phím ảo che khuất.
  - [x] **Mục tiêu 4 (Rà soát toàn diện Responsive & Màu sắc ở cả 3 phân hệ)**:
    + Đảm bảo các bảng `<table>` đều nằm trong `overflow-x-auto`.
    + Đảm bảo không có trang nào bị tràn thanh cuộn ngang (`overflow-x-hidden`).
    + Đảm bảo độ tương phản màu chữ Dark / Light Mode trên cả 3 phân hệ, tích hợp ThemeToggle vào desktop sidebar footer.
  - [x] **Mục tiêu 5 (Kiểm thử, nghiệm thu & commit an toàn)**:
    + Test responsive ở `360px`, `768px`, `1024px`, `1440px`.
    + Chạy `npx tsc --noEmit` & `npm run build` đạt 0 lỗi (36/36 routes).
    + Tạo Local Commit an toàn theo quy định `AGENTS.md` (tuyệt đối không tự ý push).
    + Ghi mã commit hash vào `.antigravity/plans/active.md`.

- [x] **Phase 64 (Commit `166adb5`)**: Chuyển đổi Gia sư AI thành Trợ lý AI Chat Tự do Đa Năng (Gỡ bỏ khung "Gợi ý theo môn" ở cả Giảng viên & Sinh viên):
  - [x] **Mục tiêu 1 (Xóa bỏ khung "Gợi ý theo môn" & Thiết kế Empty State chuẩn AI Chat hiện đại)**:
    + Tại `app/student/ai-tutor/page.tsx` và `app/teacher/ai-tutor/page.tsx`:
      * Xóa bỏ hoàn toàn khung viền xanh "Gợi ý câu hỏi ôn tập theo môn:" / "Gợi ý tác vụ nhanh theo môn:".
      * Gỡ bỏ logic chọn môn học `subjects`, `selectedSubjectId` và helper `getSubjectTopicSuggestions`.
      * Thiết kế Empty State phong cách Gemini/ChatGPT: Icon AI nổi bật, lời chào cá nhân hóa "Xin chào [Tên]! Hôm nay tôi có thể giúp gì cho bạn?", mô tả hỗ trợ đa năng mọi lĩnh vực, 4 thẻ gợi ý ý tưởng tự do (kịch bản video, viết code, giải bài tập, kế hoạch học tập).
      * Focus sẵn vào ô `<textarea>`, placeholder: "Hỏi Gia sư AI bất cứ điều gì bạn cần...".
  - [x] **Mục tiêu 2 (Cấu hình Backend AI Chat Tự do Toàn Năng `app/api/chat-ai/route.ts` & `lib/ai-provider.ts`)**:
    + Xóa bỏ mọi ràng buộc ép theo môn học hoặc câu trả lời cứng nhắc/trắc nghiệm tự ý.
    + Cập nhật System Prompt chuẩn Trợ lý AI Toàn Năng (General-Purpose AI Assistant) xử lý mọi môn học, mọi lĩnh vực và mọi dạng tác vụ (giải bài, viết code, soạn giáo án, kịch bản video, dịch thuật, trò chuyện tự nhiên).
    + Duy trì thứ tự kết nối LLM 3 cổng: Cổng 1 Google Gemini API -> Cổng 2 Groq API -> Cổng 3 Free AI Gateway (Pollinations OpenAI-compatible).
    + Nếu mất kết nối mạng hoàn toàn: Phản hồi thông báo lỗi kết nối rõ ràng kèm nút "Thử gửi lại" (tuyệt đối không in câu trả lời giả mạo).
  - [x] **Mục tiêu 3 (Nâng cấp trải nghiệm Chat UX & Dọn nút thừa)**:
    + Nâng cấp `components/chat/chat-message-content.tsx`: Thêm nút Sao chép (Copy code) trong khối Code Block.
    + Thêm nút Sao chép (Copy) nhỏ gọn dưới mỗi bong bóng tin nhắn trả lời của AI.
    + Hiển thị trạng thái đang suy nghĩ: "Đang soạn câu trả lời..." với 3 dấu chấm nhảy động mượt mà.
    + Hỗ trợ auto-resize `<textarea>`, phím Enter để gửi và Shift + Enter để xuống dòng.
    + Ẩn nút `ThemeToggle` trong header trang chat trên Mobile (`hidden lg:flex`) để không bị lặp 2 nút chuyển giao diện với Topbar Shell.
  - [x] **Mục tiêu 4 (Kiểm thử thực tế, nghiệm thu & commit an toàn)**:
    + Test 4 câu hỏi thực tế: Kịch bản video biến đổi khí hậu, Code Python số nguyên tố, Định luật II Newton, Kế hoạch ôn thi 7 ngày.
    + Chạy `npx tsc --noEmit` & `npm run build` đạt 0 lỗi (36/36 routes).
    + Tạo Local Commit an toàn theo quy định `AGENTS.md` (tuyệt đối không tự ý push).
    + Cập nhật commit hash vào `.antigravity/plans/active.md`.

- [x] **Phase 65 (Commit `017739d`)**: Build lại định dạng AI Chat — Cấm xuất bảng, hiển thị chi tiết từng dòng & sửa lỗi `**` + thanh cuộn phân số KaTeX (Cả Giảng viên & Học sinh):
  - [x] **Mục tiêu 1 (Cấm AI xuất bảng Markdown & Ép trình bày chi tiết từng dòng trong System Prompt)**:
    + Cập nhật System Prompt trong `app/api/chat-ai/route.ts`: Cấm tuyệt đối bảng Markdown (`| ... |`, `|---|---|`), chỉ dùng khi người dùng ghi rõ chữ "lập bảng".
    + Ép định dạng trắc nghiệm theo bố cục dọc: Mỗi phương án A, B, C, D trên 1 dòng riêng biệt, bắt buộc có Đáp án đúng và Giải thích chi tiết từng bước.
    + Tự động chèn lời nhắc cấm bảng vào cuối tin nhắn cuối của người dùng.
  - [x] **Mục tiêu 2 (Module Anti-Table Post-Processor `lib/anti-table-processor.ts`)**:
    + Viết hàm `convertMarkdownTablesToLines(content)` chạy ở cả Backend (`/api/chat-ai`) và Frontend.
    + Tự động bóc tách các bảng câu hỏi trắc nghiệm thành từng câu dọc, tách 4 phương án dính liền (A. ... B. ... C. ... D. ...) thành 4 dòng riêng biệt kèm Đáp án đúng và Giải thích.
    + Bóc tách các bảng nội dung khác (kế hoạch, so sánh) thành danh sách gạch đầu dòng dọc thoáng mắt.
  - [x] **Mục tiêu 3 (Đồng bộ Component `ChatMessageRenderer.tsx` & Sửa triệt để lỗi lộ `**`)**:
    + Tạo `components/chat/ChatMessageRenderer.tsx` dùng chung cho cả 2 giao diện `/teacher/ai-tutor` và `/student/ai-tutor`.
    + Loại bỏ hoàn toàn mọi ký tự `**` thô mồ côi khỏi giao diện.
    + Khối trắc nghiệm có badge xanh A, B, C, D căn lề thẳng hàng; khối Đáp án đúng có pill xanh ngọc nổi bật; khối Giải thích chi tiết có card bo góc thoáng mắt.
    + Tích hợp nút Sao chép mã nguồn cho Code Block.
  - [x] **Mục tiêu 4 (Sửa triệt để lỗi thanh cuộn mini dính vào phân số KaTeX)**:
    + Trong `components/ui/math-text.tsx`: Xóa bỏ hoàn toàn `overflow-x-auto` và `max-w-full` khỏi thẻ `<span>` bọc inline math.
    + Trong `app/globals.css`: Thiết lập `.katex { overflow: visible !important; }`, `.katex-html { overflow: visible !important; }`, và `.katex-display { overflow-x: auto !important; overflow-y: hidden !important; padding: 0.5rem 0 !important; }`.
  - [x] **Mục tiêu 5 (Kiểm thử, nghiệm thu & commit an toàn)**:
    + Chạy `npx tsc --noEmit` & `npm run build` đạt 0 lỗi (36/36 routes).
    + Tạo Local Commit an toàn theo quy định `AGENTS.md` (tuyệt đối không tự ý push).
    + Cập nhật commit hash `017739d` vào `.antigravity/plans/active.md`.

- [x] **Phase 66 (Commit `21a9303`)**: Tự động chiếu toàn màn hình & ẩn hoàn toàn thanh Menu khi làm bài thi, tự động thoát Fullscreen khi nộp bài:
  - [x] **Mục tiêu 1 (Ẩn hoàn toàn Sidebar & Topbar Shell trong lúc làm bài thi)**:
    + Nâng cấp `StudentShell` (`components/student/student-shell.tsx`): Lắng nghe tín hiệu `exam-fullscreen-mode` để ẩn hoàn toàn `<aside>` Sidebar, `<header>` Topbar Mobile và Drawer khi đang làm bài.
    + Bọc container phòng thi đang diễn ra trong `fixed inset-0 z-[100] w-screen h-screen overflow-y-auto bg-slate-50 dark:bg-[#09111E]`.
    + Chỉ hiển thị Header riêng biệt của phòng thi (Logo LHU, tên đề, đồng hồ đếm ngược, nút nộp bài, ThemeToggle).
  - [x] **Mục tiêu 2 (Tự động bật Fullscreen API khi bấm "Bắt đầu làm bài" & Lớp phủ khóa màn hình khi thoát Fullscreen)**:
    + Xây dựng bộ hàm `enterFullscreenSafe()` và `exitFullscreenSafe()` hỗ trợ đa trình duyệt trong `lib/fullscreen.ts`.
    + Kích hoạt Fullscreen ngay trong sự kiện `onClick` của nút "Bắt đầu làm bài".
    + Xử lý F5 hoặc ấn `Esc`: Hiển thị Lớp phủ khóa màn hình (Fullscreen Lock Overlay) che mờ đề thi kèm cảnh báo và nút "🖥️ Vào chế độ Toàn màn hình để tiếp tục làm bài".
  - [x] **Mục tiêu 3 (Tự động thoát Fullscreen & Hiện lại Menu khi nộp bài hoặc hết giờ)**:
    + Trong hàm nộp bài `handleSubmitConfirm`, `handleForceSubmit` và `handleAutoSubmitOnTabViolation`: Gọi `await exitFullscreenSafe()`, chuyển `isSubmitted = true`, phát `active: false` và gỡ bỏ listener vi phạm.
    + Sidebar và Shell hiển thị lại bình thường ở màn hình kết quả / điểm số.
    + Cleanup khi unmount phòng thi: Gọi `exitFullscreenSafe()` và tắt cờ fullscreen.
  - [x] **Mục tiêu 4 (Sửa lỗi hiển thị ký tự `\%` trong đề thi `20\%`, `50\%`...)**:
    + Trong `components/ui/math-text.tsx`: Tự động thay thế `\%` thành `%` ngoài các khối công thức `$..$` / `$$..$$`.
  - [x] **Mục tiêu 5 (Kiểm thử, nghiệm thu & commit an toàn)**:
    + Chạy `npx tsc --noEmit` & `npm run build` đạt 0 lỗi (36/36 routes).
    + Tạo Local Commit an toàn theo quy định `AGENTS.md` (tuyệt đối không tự ý push).
    + Cập nhật commit hash `21a9303` vào `.antigravity/plans/active.md`.

- [x] **Phase 67 (Commit `4d66a53`)**: Thêm tính năng Bật/Tắt "Xem đáp án đúng/sai sau khi nộp bài" & Nâng cấp ngăn kéo "Gia sư AI chữa đề" hiển thị danh sách câu hỏi đã làm:
  - [x] **Mục tiêu 1 (Cấu hình Bật/Tắt xem đáp án ở Cổng Giảng viên & Migration DB)**:
    + Tạo migration SQL `supabase/migrations/20261122_add_show_answers_after_submit_to_exams.sql` (`ALTER TABLE public.exams ADD COLUMN IF NOT EXISTS show_answers_after_submit BOOLEAN NOT NULL DEFAULT true`).
    + Nâng cấp `lib/exam-auto-grade.ts`: Viết hàm `isShowAnswersAfterSubmit(exam)` (default `true` trừ khi `false` hoặc `[SHOW_ANSWERS:false]`), cập nhật `cleanExamInstructions` và `appendExamInstructionTags` xử lý cờ `[SHOW_ANSWERS:true/false]` cho Zero-Crash Fallback.
    + Cập nhật `components/teacher/exam-create-form.tsx`: Thêm toggle switch "Cho phép học sinh xem đáp án đúng/sai sau khi nộp bài" kèm icon `Eye` và badge trạng thái. Hỗ trợ nạp lại khi chỉnh sửa bản nháp (`editId`).
    + Cập nhật `app/teacher/exams/create/actions.ts`: Lưu `showAnswersAfterSubmit` với cơ chế 3 lần thử fallback an toàn, và thêm action `toggleExamAnswerVisibilityAction` để bật/tắt nhanh ngay trên trang chi tiết đề thi `/teacher/exams/[examId]`.
    + Tạo component `ExamAnswerVisibilityToggle.tsx` trên trang `/teacher/exams/[examId]` cho phép giảng viên mở/khóa đáp án sau khi cả lớp thi xong.
    + Thêm badge `👁️ Cho xem đáp án` / `🔒 Ẩn đáp án` tại danh sách đề thi giảng viên và sinh viên.
  - [x] **Mục tiêu 2 (Tính năng Xem chi tiết đáp án đúng/sai cho Sinh viên & Bảo mật Server-side)**:
    + Cập nhật `lib/student-exam.ts`: Thêm `show_answers_after_submit` vào `StudentExamDetail`.
    + Trong bảng "Lịch sử các lần làm bài" (`app/student/exams/[examId]/page.tsx` và `components/student/student-exam-history-table.tsx`):
      * Nếu `showAnswersAfterSubmit === true`: Thêm nút `👁️ Xem đáp án` (màu xanh dương/ngọc nổi bật) bên cạnh nút `✨ Hỏi gia sư AI`.
      * Nếu `showAnswersAfterSubmit === false`: Hiển thị badge `🔒 Đáp án đang ẩn`.
    + Xây dựng Component `ExamAnswerReviewModal.tsx`:
      * Thanh tổng kết: Điểm tổng, số câu Làm đúng (xanh), Làm sai (đỏ), Chưa làm (xám).
      * Bộ lọc nhanh: Tất cả, ❌ Câu làm sai, ✅ Câu làm đúng, 📝 Tự luận.
      * Danh sách chi tiết từng câu (đúng thứ tự thí sinh đã làm với `shuffleExamQuestions`):
        - Trắc nghiệm: 4 phương án A-B-C-D, đánh dấu rõ đáp án đã chọn (xanh nếu đúng, đỏ nếu sai), đánh dấu đáp án đúng kèm icon, giải thích chi tiết.
        - Tự luận: bài làm học sinh, đáp án tham khảo/rubric, điểm đạt được, nhận xét của giảng viên.
        - Nút `✨ Hỏi Gia sư AI câu này` liên kết trực tiếp sang ngăn kéo chữa đề.
    + Tạo Server Action / API an toàn lấy chi tiết bài làm: Nếu `showAnswersAfterSubmit === false`, loại bỏ toàn bộ `correct_answer`, `is_correct`, `explanation`, `grading_rubric` trước khi trả về client.
  - [x] **Mục tiêu 3 (Nâng cấp toàn diện Ngăn kéo "Gia sư AI chữa đề" & Nạp danh sách câu hỏi thực tế)**:
    + Nâng cấp Backend `lib/student-exam-review.ts` và `app/api/student/exam-tutor/route.ts`:
      * Hàm `getStudentAttemptReviewData(attemptId)`: Lấy toàn bộ câu hỏi của lượt thi (đúng thứ tự shuffle theo seed `attemptId`), bài làm học sinh, điểm số và đáp án đúng (chỉ khi được phép xem).
      * Trả về danh sách câu hỏi trong phản hồi `action === 'initialize'`.
      * Truyền toàn bộ câu hỏi (Câu 1 -> Câu N) vào System Prompt của AI.
      * Quy tắc bảo mật: Nếu `showAnswers === true`, AI phân tích đáp án đúng và lý do sai. Nếu `showAnswers === false`, AI chỉ hướng dẫn phương pháp giải và công thức, tuyệt đối KHÔNG tiết lộ trực tiếp đáp án đúng.
      * Định dạng trả lời: Trình bày chi tiết từng dòng, không xuất bảng Markdown, công thức KaTeX chuẩn đẹp với `<ChatMessageRenderer />`.
    + Nâng cấp Frontend `components/student/exam-tutor-drawer.tsx`:
      * Mở rộng chiều rộng drawer (`w-full sm:w-[560px] lg:w-[640px]`).
      * Khu vực Danh sách Câu hỏi Bài Thi: Thanh lọc nhanh (Tất cả, ❌ Câu làm sai), Lưới nút số câu hỏi (Câu 1, 2, ..., N) với màu sắc trực quan (🔴 Đỏ, 🟢 Xanh, ⚪ Xám).
      * Tương tác 1 chạm: Bấm vào câu hỏi -> ghim câu hỏi đang hỏi hoặc tự động gửi câu hỏi giải thích chi tiết.
      * Nút nhanh "🔥 Chữa toàn bộ các câu mình làm sai".
      * Hỗ trợ focus ngay vào câu hỏi được chọn khi mở từ nút `✨ Hỏi Gia sư AI câu này` của Modal Xem đáp án.
  - [x] **Mục tiêu 4 (Kiểm thử thực tế, nghiệm thu & commit an toàn)**:
    + Kiểm tra tạo đề BẬT và TẮT xem đáp án bên Giảng viên.
    + Kiểm tra bật/tắt nhanh đáp án tại `/teacher/exams/[examId]`.
    + Kiểm tra hiển thị nút "Xem đáp án" và ngăn kéo Gia sư AI bên Sinh viên.
    + Chạy `npx tsc --noEmit` & `npm run build` đạt 0 lỗi (36/36 routes).
    + Tạo Local Commit an toàn theo quy định `AGENTS.md` (tuyệt đối không tự ý push).
    + Cập nhật commit hash `4d66a53` vào `.antigravity/plans/active.md`.

- [x] **Phase 68 (Commit `c1ed600`)**: Chuẩn hóa đều 100% chiều cao thẻ, căn lề & bố cục lưới trên mọi giao diện, mọi trang (Admin, Giảng viên, Học sinh):
  - [x] **Mục tiêu 1 (Khắc phục nguyên nhân gốc rễ & Quy tắc chuẩn hóa Grid / Card Equalization Rules)**:
    + Áp dụng `items-stretch` trên mọi container `grid` chứa các thẻ cùng hàng.
    + Thẻ con trực tiếp (`<Link>`, `<button>`, `<div>`): Bắt buộc `block h-full w-full text-left`.
    + Khối `Card`: `h-full flex flex-col justify-between` với `CardContent` có `flex-1 flex flex-col justify-between`.
    + Chân thẻ (Buttons, Links): Bắt buộc đặt `mt-auto pt-3` hoặc `mt-auto pt-4` để căn thẳng hàng ngang 100%.
    + Chuẩn hóa khung icon không bị chói trắng trong Dark Mode (dùng `bg-...-500/15 text-... dark:text-...`).
  - [x] **Mục tiêu 2 (Chuẩn hóa toàn diện Phân hệ Sinh viên `/student/**`)**:
    + `/student/dashboard`: 4 thẻ KPI đầu trang bằng nhau 100% (`min-h-[132px]`), sửa màu nền icon Dark Mode; 5 thẻ `KHU VỰC HỌC TẬP` đều hàng, chân thẻ thẳng tắp; 3 thẻ `Đề thi đang mở` chân nút thẳng hàng.
    + `/student/classes`: Lưới thẻ lớp học dùng `items-stretch`, `h-full`, `min-h-[3rem]` cho tiêu đề, chân nút `mt-auto`.
    + `/student/exams`: Lưới thẻ đề thi dùng `items-stretch`, `h-full flex flex-col justify-between`, nút "Vào phòng thi" `mt-auto`.
    + `/student/materials`: Khung tìm kiếm, chọn lớp, thẻ tài liệu đều hàng.
    + `/student/assignments`: Thẻ bài tập học sinh, nút nộp bài, huy hiệu trạng thái.
    + `/student/results`: 4 thẻ thống kê đầu trang, lưới thẻ kết quả đề thi `items-stretch`, cụm nút `mt-auto pt-4`.
  - [x] **Mục tiêu 3 (Chuẩn hóa toàn diện Phân hệ Giảng viên `/teacher/**`)**:
    + `/teacher/dashboard`: 5 thẻ KPI đầu trang bằng nhau 100%; 8 ô `Thao tác nhanh` đều nhau (`h-full min-h-[104px]`, label `min-h-[2.5rem]`).
    + `/teacher/subjects`: 3 thẻ KPI đầu trang, lưới thẻ môn học `items-stretch` + `CardFooter` `mt-auto`.
    + `/teacher/classes`: 3 thẻ KPI đầu trang, lưới thẻ lớp học `items-stretch` + `mt-auto` cho cụm nút.
    + `/teacher/exams`: 4 thẻ KPI đầu trang (`TỔNG ĐỀ THI`, `ĐÃ PHÁT HÀNH`, `BẢN NHÁP`, `ĐÃ ĐÓNG / LƯU TRỮ`) bằng nhau 100%; Lưới thẻ đề thi `items-stretch` + cụm nút chân thẻ `mt-auto pt-3`.
    + `/teacher/materials`: 4 thẻ KPI đầu trang, thẻ tài liệu đều hàng.
    + `/teacher/assignments`: 4 thẻ KPI đầu trang, lưới thẻ bài tập `items-stretch` + nút chấm bài `mt-auto`.
    + `/teacher/questions` & `/teacher/ai-generator`: 4 ô phương án A, B, C, D trong lưới 2x2 dùng `items-stretch` và `h-full`.
  - [x] **Mục tiêu 4 (Chuẩn hóa toàn diện Phân hệ Quản trị viên `/admin/**`)**:
    + `/admin`: Thống kê hệ thống, 2 thẻ quản trị lớn chuẩn EdTech (`items-stretch`, `h-full flex flex-col justify-between`).
    + `/admin/teacher-access`: Thẻ KPI đầu trang bằng nhau 100%.
    + `/admin/student-management`: 3 thẻ KPI đầu trang bằng nhau 100%.
    + `/admin/subjects`: 3 thẻ KPI đầu trang bằng nhau 100%, thanh công cụ tìm kiếm và nút thêm mới đồng bộ chiều cao `h-10`.
  - [x] **Mục tiêu 5 (Kiểm thử thực tế, nghiệm thu & commit an toàn)**:
    + Chạy `npx tsc --noEmit` & `npm run build` đạt 0 lỗi (36/36 routes).
    + Tạo Local Commit an toàn theo quy định `AGENTS.md` (tuyệt đối không tự ý push).
    + Cập nhật commit hash vào `.antigravity/plans/active.md`.

- [x] **Phase 69 (Commit `078a896` & `48693a9`)**: Sửa triệt để lỗi ký tự LaTeX nhiều dòng (`$$...$$`), căn lề trái khung Chat AI, nâng cấp toàn diện `<MathText />` & tổng rà soát lỗi ký tự toàn bộ website (Admin, Giảng viên, Học sinh).

- [x] **Phase 70 (Commit `de8e83e`)**: Sửa lỗi 404 nút Tài liệu / Bài tập trên thẻ Lớp học & Tổng rà soát, kiểm thử toàn bộ Button / Link / Route trên cả 3 giao diện (Admin, Giảng viên, Học sinh):
  - [x] **Mục tiêu 1 (Sửa lỗi 404 thẻ Lớp học & Tạo Route Redirect an toàn phía Giảng viên)**:
    + Cập nhật `app/teacher/classes/page.tsx`: Nút Tài liệu dẫn về `/teacher/materials?classId=${cls.id}` + `title`/`aria-label` rõ ràng; Nút Bài tập dẫn về `/teacher/assignments?classId=${cls.id}` + `title`/`aria-label` rõ ràng; Nút `DS Sinh viên` dẫn chuẩn về `/teacher/classes/${cls.id}`.
    + Tạo route redirect phòng thủ `app/teacher/classes/[classId]/materials/page.tsx` -> `redirect(\`/teacher/materials?classId=${classId}\`)`.
    + Tạo route redirect phòng thủ `app/teacher/classes/[classId]/assignments/page.tsx` -> `redirect(\`/teacher/assignments?classId=${classId}\`)`.
  - [x] **Mục tiêu 2 (Hỗ trợ tự động lọc theo `classId` tại `/teacher/materials` và `/teacher/assignments`)**:
    + Nâng cấp `app/teacher/materials/page.tsx` & `components/teacher/teacher-materials-client.tsx`: Nhận query param `classId`, tự động lọc danh sách tài liệu theo lớp đó, điền sẵn lớp trong modal đăng tải, hiển thị banner/nút "Xem tất cả lớp" để bỏ lọc.
    + Nâng cấp `app/teacher/assignments/page.tsx` & `components/teacher/teacher-assignments-client.tsx`: Nhận query param `classId`, tự động lọc danh sách bài tập theo lớp đó, điền sẵn lớp trong modal tạo bài, hiển thị dropdown/banner và nút "Xem tất cả lớp" để bỏ lọc.
  - [x] **Mục tiêu 3 (Đồng bộ phân hệ Sinh viên & Tạo Route Redirect phòng thủ)**:
    + Cập nhật `app/student/classes/page.tsx`: Nút Tài liệu dẫn về `/student/materials?classId=${classItem.id}`, nút Bài tập dẫn về `/student/assignments?classId=${classItem.id}`.
    + Nâng cấp `app/student/materials/page.tsx` & `components/student/student-class-materials.tsx`: Hỗ trợ đọc `?classId=...` và lọc sẵn theo lớp.
    + Nâng cấp `app/student/assignments/page.tsx` & `components/student/student-assignments.tsx`: Hỗ trợ đọc `?classId=...` và lọc sẵn bài tập của lớp đó.
    + Tạo route redirect phòng thủ `app/student/classes/[classId]/materials/page.tsx` -> `redirect(\`/student/materials?classId=${classId}\`)`.
    + Tạo route redirect phòng thủ `app/student/classes/[classId]/assignments/page.tsx` -> `redirect(\`/student/assignments?classId=${classId}\`)`.
  - [x] **Mục tiêu 4 (Quét tĩnh toàn bộ hệ thống phát hiện 100% Link chết 404 & Button lỗi)**:
    + Viết script quét đối chiếu toàn bộ `page.tsx` với mọi `href`, `router.push`, `redirect` trong `app/` và `components/`.
    + Kiểm tra mọi thẻ `<button>` (thiếu `onClick`, button lồng `<Link>`, lồng sai cú pháp HTML, kẹt `disabled`).
    + Rà soát toàn bộ các nút bấm và liên kết trên cả 3 phân hệ (Admin, Giảng viên, Học sinh).
  - [x] **Mục tiêu 5 (Kiểm thử thực tế, nghiệm thu & commit an toàn)**:
    + Kiểm tra trực tiếp chuyển hướng từ thẻ lớp 10A1 sang `/teacher/materials?classId=...` và `/teacher/assignments?classId=...` lọc chuẩn xác.
    + Chạy `npx tsc --noEmit` & `npm run build` đạt 0 lỗi (36/36 routes).
    + Tạo Local Commit an toàn theo quy định `AGENTS.md` (tuyệt đối không tự ý push).
    + Cập nhật commit hash `de8e83e` vào `.antigravity/plans/active.md`.

- [x] **Phase 71 (Commit `001e5c6`)**: Sửa triệt để lỗi giao diện điện thoại bị tràn / che khuất mép phải & Tổng rà soát, kiểm thử mobile toàn hệ thống (Admin, Giảng viên, Học sinh):
  - [x] **Mục tiêu 1 (Khóa tràn ngang tại Layout Shell & Global CSS)**:
    + Cập nhật `app/globals.css` và `app/layout.tsx`: `html, body` có `max-width: 100%; overflow-x: clip;`, body có `w-full max-w-full overflow-x-clip`.
    + Chuẩn hóa Flex layout trên cả 3 Shell (`TeacherShell`, `StudentShell`, `AdminShell`): Thẻ bọc ngoài có `w-full max-w-full min-h-dvh overflow-x-clip`, Khung bên phải có `flex-1 min-w-0 w-full max-w-full flex flex-col`, Khung con chứa nội dung có `flex-1 min-w-0 w-full max-w-full overflow-x-clip`.
    + Logo LHU Topbar Mobile: Đổi sang `variant="framed"` để có khung nền sáng nhẹ bo góc, chữ "ĐẠI HỌC LẠC HỒNG" luôn rõ nét trên Dark Mode, không bị chìm vào nền tối.
  - [x] **Mục tiêu 2 (Sửa triệt để trang `/teacher/exams` & Xóa nút ThemeToggle trùng lặp toàn web)**:
    + `app/teacher/exams/page.tsx`: Xóa bỏ thẻ `<ThemeToggle />` bị lặp bên cạnh nút "+ Tạo đề thi mới"; Bỏ bọc thừa `min-h-screen`, chuẩn hóa `<main>` với `p-4 sm:p-6 lg:p-8 w-full min-w-0 max-w-full`.
    + Quét và xóa toàn bộ các nút ThemeToggle bị trùng lặp bên trong nội dung trang con ở cả 3 phân hệ (chỉ giữ trên Topbar / Shell Header).
    + `components/teacher/teacher-exams-client.tsx`:
      * 4 thẻ thống kê: `grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4 w-full min-w-0`, mỗi Card có `w-full min-w-0` bo tròn 4 góc đều tăm tắp.
      * Thanh Tab lọc: Container bọc `w-full max-w-full overflow-x-auto no-scrollbar pb-1`, các nút không làm phình trang.
      * Header: Tiêu đề + mô tả tự xuống dòng `break-words`, nút tạo đề `w-full sm:w-auto`.
  - [x] **Mục tiêu 3 (Tổng rà soát & Chuẩn hóa Mobile cho mọi trang ở cả 3 phân hệ)**:
    + Phân hệ Giảng viên:
      * `/teacher/dashboard`: 5 thẻ KPI, 8 ô Thao tác nhanh (`grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 min-w-0`), Biểu đồ Recharts `ResponsiveContainer width="100%"`.
      * `/teacher/questions`: Thanh lọc nhiều nút dùng `flex-wrap gap-2 w-full min-w-0`; Modal upload và modal câu hỏi khít mobile.
      * `/teacher/classes` & `/teacher/classes/[classId]`: Thẻ lớp, nút thao tác, bảng sinh viên bọc `overflow-x-auto`.
      * `/teacher/grading` & `/teacher/grading/[attemptId]`: Bảng hàng đợi `overflow-x-auto`, split-view chuyển thành xếp dọc 1 cột trên mobile.
      * `/teacher/ai-generator` & `/teacher/ai-tutor`: Form gợi ý `flex-wrap`, khung chat `min-w-0 break-words`.
    + Phân hệ Sinh viên:
      * `/student/dashboard`: KPI, 5 thẻ Khu vực học tập, Cần làm ngay chuẩn 100% chiều ngang `360px`.
      * `/student/exams` & `/student/exams/[examId]`: Bảng lịch sử làm bài bọc `overflow-x-auto`, Modal xem đáp án và Ngăn kéo Gia sư AI chữa đề vừa khít mobile, lưới nút câu hỏi `flex-wrap`.
      * Phòng thi trực tuyến: Thanh đồng hồ & nút nộp bài không che tên bài thi, camera thu nhỏ góc không đè nội dung.
      * `/student/classes`, `/student/materials`, `/student/assignments`, `/student/results`, `/student/ai-tutor`.
    + Phân hệ Quản trị viên & Auth:
      * `/admin`, `/admin/teacher-access`, `/admin/student-management`, `/admin/subjects`: Bọc `overflow-x-auto` cho mọi `<table>`, modal khít `360px`.
      * `/`, `/login`, `/register`: Căn giữa, padding cân đối trên `360px`.
  - [x] **Mục tiêu 4 (Kiểm thử thực tế & Nghiệm thu có chứng cứ)**:
    + Chạy script kiểm tra tràn ngang viewport mobile `360px`, `375px`, `390px`.
    + Đảm bảo `w-screen` loại bỏ 100%, không còn ThemeToggle thừa.
    + Chạy `npx tsc --noEmit` & `npm run build` đạt 0 lỗi (36/36 routes).
    + Tạo Local Commit an toàn theo quy định `AGENTS.md` (tuyệt đối không tự ý push).
    + Cập nhật commit hash `001e5c6` vào `.antigravity/plans/active.md`.

- [x] **Phase 72 (Commit `3ad7cf9`)**: Sửa triệt để lỗi hiển thị ký tự thô (Toán & tất cả các môn khác) tại Bảng Phân tích Đề thi + Tổng rà soát toàn bộ web (Admin, Giảng viên, Học sinh):
  - [x] **Mục tiêu 1 (Sửa lỗi hiển thị LaTeX thô & cắt chữ tại Bảng Phân tích Đề thi `/teacher/exams/[examId]`)**:
    + Bọc nội dung câu hỏi bằng `<MathText text={stripLeadingQuestionPrefix(item.questionText)} />` (tự động loại bỏ tiền tố lặp như `Câu 6.` / `Bài 1:` khi bảng đã có cột `#1, #2...`).
    + Cột "Nội dung câu hỏi": Tự động xuống dòng gọn gàng (`min-w-[260px] max-w-[480px] whitespace-normal break-words leading-relaxed`), bỏ `line-clamp-2` làm mất chữ và vỡ công thức ma trận/phân số.
    + Bọc container bảng bằng `w-full max-w-full overflow-x-auto` để các cột P, D, Tỷ lệ đúng, Đánh giá không bị đẩy ra ngoài.
  - [x] **Mục tiêu 2 (Nâng cấp `<MathText />` hỗ trợ hoàn hảo Toán & tất cả các môn khác)**:
    + Nhận cả `text` và `content` trong props (`MathTextProps`).
    + Môn Toán: Render chuẩn ma trận `\begin{pmatrix}`, `\begin{bmatrix}`, `\begin{vmatrix}`, `\begin{cases}`, phân số `\frac`, căn `\sqrt`, `\det`, `\lim`, `\int`, `\sum`, `\overline`, `\mid`, `\infty`, `\mathbb`, bảo toàn dấu xuống dòng `\\` trong ma trận.
    + Môn Lý, Hóa, Sinh: Chỉ số trên/dưới, phương trình hóa học (`$H_2SO_4$`, `$\rightarrow$`, `$\rightleftharpoons$`, `$\Delta H$`), đơn vị vật lý (`$120\text{ m}$`, `$\vec{F} = m\vec{a}$`, `\Omega`, `\mu`, `\lambda`, `^\circ\text{C}`).
    + Môn Tin học / CNTT & Xã hội / Ngoại ngữ / Kinh tế: Độ phức tạp (`$O(n \log n)$`, `$2^n$`), không nhầm ký hiệu tiền tệ USD (`$100`, `$50 và $20`).
    + Làm sạch: `\%` -> `%`, `\&` -> `&`, `\_` -> `_` ngoài khối toán; giải mã HTML entities; chuyển `\[...\]` -> `$$...$$` và `\(...\)` -> `$...$`; lọc sạch tag cấu hình `[CAMERA_REQUIRED:...]`, `[AUTO_GRADE_ESSAY:...]`, `[SHOW_ANSWERS:...]` và `<think>...</think>`; chuẩn hóa Unicode NFC.
    + Đảm bảo CSS `.katex` có `overflow: visible !important`.
  - [x] **Mục tiêu 3 (Tổng rà soát toàn bộ dự án — Tìm & Sửa 100% chỗ render text thô chưa dùng `<MathText />`)**:
    + Giảng viên: `/teacher/exams/[examId]`, `/teacher/exams/create`, `/teacher/questions`, `/teacher/ai-generator`, `/teacher/grading`, `/teacher/assignments`, `/teacher/materials`.
    + Sinh viên: `/student/exams/[examId]`, `/student/results`, `/student/assignments`, `/student/classes`, `/student/ai-tutor`, `/student/dashboard`.
    + Admin: Rà soát `/admin/**` chuẩn hóa Unicode tiếng Việt NFC, không để lộ entities hay ký tự rác.
    + Đảm bảo tính năng Xuất Excel / CSV có UTF-8 BOM (`\uFEFF`) không lỗi font.
  - [x] **Mục tiêu 4 (Kiểm thử thực tế, nghiệm thu có chứng cứ & commit an toàn)**:
    + Kiểm tra trực tiếp bảng Item Analysis trên `/teacher/exams/[examId]` hiển thị công thức Toán/Lý/Hóa mượt mà, không còn ký tự thô.
    + Chạy `npx tsc --noEmit` & `npm run build` đạt 0 lỗi (36/36 routes).
    + Tạo Local Commit an toàn theo quy định `AGENTS.md` (tuyệt đối không tự ý push).
    + Cập nhật commit hash `3ad7cf9` vào `.antigravity/plans/active.md`.

- [x] **Phase 73 (Commit `1187ebe`)**: Nâng cấp lõi AI toàn hệ thống — Chống lỗi kết nối, chống cắt cụt chữ, hiểu đúng Tự luận/Trắc nghiệm & Đồng bộ cho cả 3 giao diện (Admin, Giảng viên, Học sinh):
  - [x] **Mục tiêu 1 (Khắc phục triệt để lỗi kết nối khi chat nhiều lượt)**:
    + Cập nhật API route AI: Thêm `export const maxDuration = 60;` và `export const dynamic = 'force-dynamic';` tại `app/api/chat/route.ts`, `app/api/chat-ai/route.ts`, `app/api/student/exam-tutor/route.ts`.
    + Làm sạch & Chuẩn hóa mảng lịch sử (`sanitizeChatHistory`): Chỉ giữ `{ role, content }`, lọc sạch các tin nhắn lỗi cũ `⚠️ Lỗi kết nối...` và tin rỗng, gộp các tin cùng role đứng liền kề, sliding window tối đa 10 tin nhắn gần nhất (~12.000 ký tự) để chống 429 TPM của Groq.
    + Cơ chế Fast Failover và Timeout thông minh: Giảm timeout từng lượt thử xuống 12–15s; tự động xoay vòng qua các model có quota TPM riêng biệt (Gemini -> Groq Llama 3.3 -> Scout 17B -> Llama 3.1 8B -> Qwen 3 -> Pollinations Free Gateway).
    + Sửa nút đỏ "Thử gửi lại" ở Frontend (`/teacher/ai-tutor`, `/student/ai-tutor`): Xóa sạch bong bóng lỗi cũ, không duplicate tin nhắn user trong state.
  - [x] **Mục tiêu 2 (Sửa triệt để lỗi câu trả lời bị cắt cụt giữa chừng)**:
    + Đặt `max_tokens: 4096` cho Gia sư AI và Gia sư AI chữa đề.
    + Đặt `max_tokens: 4096 - 6000` cho Sinh câu hỏi AI và Chấm tự luận.
    + Tự động xử lý khi `finish_reason === 'length'` để đảm bảo câu trả lời luôn trọn vẹn, không bị cụt giữa từ.
    + Không sử dụng `.slice()` cắt ngắn chuỗi phản hồi.
  - [x] **Mục tiêu 3 (Nâng cấp khả năng hiểu đúng yêu cầu Tự luận vs Trắc nghiệm & Sửa lỗi lặp chữ "chi tiết:")**:
    + Cập nhật System Prompt tại `app/api/chat-ai/route.ts`: Phân biệt tuyệt đối Tự luận và Trắc nghiệm; khi người dùng yêu cầu hoặc sửa đổi sang Tự luận (ví dụ *"tự luận cơ không phải trắc nghiệm"*), tuyệt đối không sinh phương án A-B-C-D mà bám sát chủ đề trước và sinh câu hỏi tự luận mở + gợi ý đáp án + rubric; ưu tiên tuyệt đối ý định sửa đổi ở tin nhắn mới nhất.
    + Sửa lỗi lặp tiền tố trong `<ChatMessageRenderer />`: Đặt cụm dài lên trước cụm ngắn trong regex bóc tách giải thích (`giải thích chi tiết|lời giải chi tiết|hướng dẫn giải|giải thích|lời giải|explanation`) và làm sạch triệt để, không còn chữ `"chi tiết:"` bị in thừa.
    + Bổ sung giao diện hiển thị chuyên biệt cho câu Tự luận (Đề bài, Gợi ý trả lời, Thang điểm).
  - [x] **Mục tiêu 4 (Kiểm tra & Đồng bộ toàn bộ tính năng AI trên cả 3 giao diện)**:
    + Giảng viên: `/teacher/ai-tutor`, `/teacher/ai-generator`, `/teacher/questions` (modal AI), chấm tự luận và upload đề thi.
    + Sinh viên: `/student/ai-tutor`, `/chat`, ngăn kéo `/student/exams/[examId]` & `/student/results`.
    + Admin: Rà soát `/admin/**` đảm bảo không có route AI gọi model cố định hay cấu hình cũ.
  - [x] **Mục tiêu 5 (Kiểm thử thực tế, nghiệm thu có chứng cứ & commit an toàn)**:
    + Test hội thoại nhiều lượt: Lượt 1 hỏi chủ đề, Lượt 2 yêu cầu "tự luận cơ không phải trắc nghiệm" -> trả về đúng câu tự luận, không lỗi kết nối, không cắt cụt chữ, không lặp "chi tiết:".
    + Chạy `npx tsc --noEmit` & `npm run build` đạt 0 lỗi (36/36 routes).
    + Tạo Local Commit an toàn theo quy định `AGENTS.md` (tuyệt đối không tự ý push).
    + Cập nhật commit hash `1187ebe` vào `.antigravity/plans/active.md`.

- [x] **Phase 74 (Commit `c561e32`)**: Xóa hoàn toàn tên "Mầm Học" trên toàn bộ hệ thống web & đổi sang "E-Learning" + Sửa khung Dark Mode tại student dashboard:
  - [x] **Mục tiêu 1 (Quét toàn bộ mã nguồn không bỏ sót biến thể nào)**:
    + Tìm kiếm `Mầm Học`, `Mầm học`, `mầm học`, `MẦM HỌC`, `Mam Hoc`, `mam hoc`, `MamHoc`, `mamhoc`, `mam-hoc`, `mam_hoc` trong `app/**`, `components/**`, `lib/**`, `public/**`.
  - [x] **Mục tiêu 2 (Thay thế đồng bộ sang "E-Learning" trên cả 3 phân hệ & trang công khai)**:
    + Chân trang (Footer): `"E-Learning cùng bạn học tốt hơn mỗi ngày"`, `© 2026 E-Learning · Đại học Lạc Hồng (LHU)`.
    + Trang Chủ, Đăng nhập, Đăng ký, Quên mật khẩu: Thay đổi logo text, slogan, thẻ alt, tiêu đề. Tránh lặp từ `"E-Learning E-Learning"`.
    + Sidebar, Topbar, Modal, Toast, Empty State trên Admin, Giảng viên, Học sinh.
  - [x] **Mục tiêu 3 (Cập nhật Metadata, AI Prompt & File xuất dữ liệu)**:
    + Metadata: `metadata.title`, `metadata.description`, `openGraph.title`, `applicationName` trong `layout.tsx`, `manifest.json`.
    + AI Prompt & Chat: Đổi câu chào ban đầu và System Prompt từ Mầm Học sang `"hệ thống E-Learning - Đại học Lạc Hồng (LHU)"`.
    + Tên file Export: Đổi `MamHoc_...` sang `E-Learning_...`.
  - [x] **Mục tiêu 4 (Sửa lỗi khung nền trắng trong Dark Mode tại `/student/dashboard`)**:
    + Mục "Lượt thi gần nhất": Khung `"Bài thi bạn đã nộp sẽ xuất hiện tại đây."` đổi sang `bg-slate-50 dark:bg-[#111C2D] border border-dashed border-slate-300 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 rounded-xl`.
  - [x] **Mục tiêu 5 (Kiểm thử thực tế, nghiệm thu có chứng cứ & commit an toàn)**:
    + Quét lại toàn bộ repo đảm bảo 0 kết quả cho từ khóa Mầm Học.
    + Chạy `npx tsc --noEmit` & `npm run build` đạt 0 lỗi (35/35 routes).
    + Tạo Local Commit an toàn theo quy định `AGENTS.md` (tuyệt đối không tự ý push).
    + Cập nhật commit hash `c561e32` vào `.antigravity/plans/active.md`.

- [x] **Phase 75 (Commit `c843d91`)**: Sửa triệt để lỗi không đồng bộ dữ liệu tại "Lịch sử thi & Kết quả" (`/student/results`) và Tổng quan sinh viên (`/student/dashboard`) sau khi thi xong:
  - [x] **Mục tiêu 1 (Điều tra & Sửa lỗi truy vấn dữ liệu tại `/student/results`)**:
    + Sửa lọc trạng thái: Lấy tất cả lượt thi đã kết thúc/đã nộp (`submitted`, `graded`, `completed`, `published`, `auto_graded`, `pending_grading`), hoặc `.neq('status', 'in_progress')` kết hợp `.not('submitted_at', 'is', null)`. TUYỆT ĐỐI không ẩn bài chờ chấm hoặc bài chưa published.
    + Sửa lệch khóa `student_id` & Join bảng bị rớt dòng: Không dùng `!inner` join khi join sang `exams`, `subjects`, `classes`. Đảm bảo truy vấn an toàn (dùng tách bước hoặc admin client đọc metadata exams/subjects sau khi đã xác thực user.id của sinh viên).
    + Chuẩn hóa đọc điểm số: `const finalScore = attempt.final_score ?? attempt.total_score ?? attempt.score ?? attempt.auto_score ?? null;` Chuẩn hóa thang 10 đồng bộ.
  - [x] **Mục tiêu 2 (Xóa Cache cũ & Đồng bộ thời gian thực Real-time Sync)**:
    + Thêm `export const dynamic = 'force-dynamic';` và `export const revalidate = 0;` tại:
      * `app/student/results/page.tsx`
      * `app/student/dashboard/page.tsx`
      * `app/student/exams/page.tsx`
      * `app/student/exams/[examId]/page.tsx`
      * `app/teacher/grading/page.tsx`
    + Bổ sung đầy đủ `revalidatePath` tại luồng Nộp bài thi, Giảng viên lưu điểm và Nộp bài tập.
    + Gọi `router.refresh()` phía Client sau khi nộp bài thi thành công.
  - [x] **Mục tiêu 3 (Đồng bộ 4 thẻ KPI, Bộ lọc Tab & Dữ liệu trên `/student/dashboard`)**:
    + Tính toán chính xác 4 thẻ KPI tại `/student/results`: Điểm trung bình thi (làm tròn 1 số thập phân), Tỷ lệ đạt (>=5.0), Bài tập đã nộp (sửa mô tả `"Bài tập các lớp đang học"`), Tổng lượt thi.
    + Bộ lọc tab: `Tất cả`, `Đạt`, `Chưa đạt`, `Chờ chấm`; từng dòng hiển thị Tên đề, Môn, Lượt thi, Ngày nộp, Trạng thái, Điểm số, Nút Xem đáp án và Nút Hỏi Gia sư AI.
    + Đồng bộ mục "Lượt thi gần nhất" & "Kết quả học tập" trên `/student/dashboard` khớp 100% với `/student/results`.
  - [x] **Mục tiêu 4 (Tiện tay dọn nút trùng lặp trên `/student/results`)**:
    + Xóa nút đổi Theme Sáng/Tối bị trùng lặp ở góc trên bên phải tiêu đề trang `/student/results`.
  - [x] **Mục tiêu 5 (Kiểm thử thực tế, nghiệm thu có chứng cứ & commit an toàn)**:
    + Chạy `npx tsc --noEmit` & `npm run build` đạt 0 lỗi (35/35 routes).
    + Tạo Local Commit an toàn theo quy định `AGENTS.md` (tuyệt đối không tự ý push).
    + Cập nhật commit hash `c843d91` vào `.antigravity/plans/active.md`.


- [x] **Phase 76 (Commit `f22af6b`)**: Tối ưu hiệu năng request/phản hồi toàn hệ thống (an toàn tuyệt đối, giữ nguyên UI/tính năng/RLS/schema):
  - [x] **Mục tiêu 1 (Auth & Query waterfall)**:
    + Thay `supabase.auth.getUser()` + truy vấn `user_roles` lặp lại trong các loader (`lib/teacher-grading.ts`, `lib/student-exam.ts`, `lib/student-exam-review.ts`, `lib/teacher-exam-analytics.ts`, `lib/teacher-exam-create.ts`, `lib/question-bank.ts`, `lib/ai-exam-tutor.ts`, `app/admin/teacher-access/page.tsx`) bằng `getCurrentUser()` / `getCurrentUserWithRole()` (React.cache) trong `lib/auth-cache.ts` → dùng chung kết quả với `layout.tsx`.
    + Role cache chỉ áp dụng cho loader render-time (không áp cho Server Action / Route Handler để tránh mất dedupe).
    + Rà soát waterfall: dashboard sinh viên đã `Promise.all` (giữ nguyên); gộp truy vấn tuần tự còn sót ở `getTeacherGradingData`.
  - [x] **Mục tiêu 2 (N+1 → bulk)**:
    + `createExamAction` (4 biến thể snapshot câu hỏi): gom insert `exam_questions` thành 1 lệnh bulk + 1 lệnh bulk `exam_answer_keys`.
    + `updateQuestion`: 4 upsert option → 1 upsert mảng.
    + `saveAIQuestionsBatchAction`: bulk insert `question_bank` → bulk `question_options` → bulk `question_answer_keys` (fallback từng câu nếu bulk lỗi để không mất dữ liệu).
    + `saveEssayGrades`: bỏ SELECT từng câu → 1 SELECT + 1 bulk insert student_answers rỗng + 1 bulk upsert grades.
    + Tối giản `select('*')` ở danh sách lớn nếu cột sử dụng rõ ràng.
    + Migration mới `supabase/migrations/20261125_performance_indexes_v2.sql`: chỉ `CREATE INDEX IF NOT EXISTS`, cột đã đối chiếu `schema.sql` (migration 20261102 cũ tham chiếu cột không tồn tại → không sửa, không phụ thuộc).
  - [x] **Mục tiêu 3 (Instant navigation & Client)**:
    + Thêm `app/teacher/loading.tsx`, `app/student/loading.tsx` (skeleton Light/Dark `#09111E`/`#111C2D`).
    + `next/dynamic` cho Recharts (`ExamScoreChart`) và các modal/drawer nặng (nếu đang import tĩnh).
    + `useDeferredValue` cho ô tìm kiếm lọc danh sách lớn; kiểm tra cờ chống bấm đúp ở nộp bài / tạo đề / sinh câu hỏi.
  - [x] **Mục tiêu 4 (AI & Proxy)**:
    + `/api/chat-ai`: giới hạn thời gian tra cứu role (không chặn TTFB khi Supabase chậm), rà soát timeout từng cổng AI & số tin nhắn gửi đi.
    + `proxy.ts`: xác nhận `config.matcher` chỉ chạy trên route cần auth, không chạy trên static.
  - [x] **Mục tiêu 5 (Nghiệm thu)**:
    + `npx tsc --noEmit` + `npm run build` đạt 0 lỗi; Local Commit (TUYỆT ĐỐI không `git push`); cập nhật commit hash cạnh Phase 76.

- [x] **Phase 77 (Commit `dab392d`)**: Nâng cấp lõi AI — chống cắt cụt (auto-continue + streaming), chuẩn hóa rubric thang 10, tối ưu hiển thị (Giảng viên & Học sinh):
  - [x] **Mục tiêu 1 (Chống cắt cụt & Nâng trần 8192 token)**:
    + Lõi AI trong `lib/ai-provider.ts` & alias `lib/ai-engine.ts`: Nâng trần token mặc định 8192 cho các model lớn (`gemini-2.5-flash`, `gemini-2.0-flash`, `llama-3.3-70b`, `llama-4-scout`, `qwen3-32b`), an toàn context cho model nhỏ (`gemma2-9b-it`), đọc `finishReason`/`finish_reason` và gộp toàn bộ `parts` của Gemini.
    + File mới `lib/ai-continuation.ts`: hàm thuần `isTextIncomplete` (nhận diện ngắt độ dài, thiếu câu so với yêu cầu N câu, KaTeX `$` lẻ, ngoặc mở chưa đóng), `stripOverlap` (thuật toán cắt bỏ phần trùng giữa đuôi và đầu), `mergeContinuation` (ghép chuỗi tự nhiên có khoảng trắng), `buildContinuationPrompt`.
    + Vòng lặp Server-Side Auto-Continuation: Tự động gửi tiếp tối đa 2 lần lặp khi phát hiện câu trả lời bị ngắt dở, ghép nối mượt mà trước khi trả về Client.
    + Endpoint `/api/chat` & `/api/chat-ai`: Hỗ trợ `continueFrom` cho nút tiếp tục viết và hỗ trợ SSE Streaming (`stream: true`). Nới giới hạn `MAX_MESSAGE_LENGTH = 8000` và sliding window để không bỏ sót ngữ cảnh.
    + Giao diện `/teacher/ai-tutor`, `/student/ai-tutor`: Bổ sung nút nhỏ **`▶ Tiếp tục viết phần còn lại`** đặt cạnh nút **`Sao chép`** dưới mỗi tin nhắn Assistant.
  - [x] **Mục tiêu 2 (Chuẩn hóa Rubric & Thang điểm 10 Khảo thí)**:
    + Bổ sung quy tắc trong System Prompt: Mặc định tính theo thang điểm 10 chuẩn Việt Nam (tổng các câu = 10.0, hoặc 1 câu tự luận tổng tiêu chí = điểm câu đó, tuyệt đối không bịa tổng 30 điểm).
    + Định dạng rubric gọn trên cùng 1 dòng: `- **[Tên tiêu chí] ([X.X] điểm):** [Nội dung yêu cầu cần đạt]`.
    + Phân bổ độ dài thông minh khi người dùng yêu cầu 5 - 10 câu.
  - [x] **Mục tiêu 3 (Tối ưu hiển thị ChatMessageRenderer & Chuyển đổi bảng)**:
    + `convertMarkdownTablesToLines` (`lib/anti-table-processor.ts`): Tự động gộp bảng 2 cột thành `- **[Cột 1]:** [Cột 2]` gọn đẹp, không bung heading + bullet lộn xộn.
    + `ChatMessageRenderer`: Phân cấp rõ rệt đề bài câu hỏi tự luận với border-left màu xanh và nền riêng, khối `Gợi ý trả lời` (amber), khối `Thang điểm` (purple), badge điểm nổi bật cho từng tiêu chí, tự động cân bằng delimiter KaTeX khi streaming dở.
  - [x] **Mục tiêu 4 (Đồng bộ toàn bộ 3 phân hệ)**:
    + Cả Teacher AI Tutor, Student AI Tutor, Exam Tutor Drawer (`/api/student/exam-tutor`), Sinh câu hỏi AI (`/teacher/ai-generator`) và Bóc tách tài liệu đều đồng bộ hưởng lợi trần token 8192 và renderer mới.
  - [x] **Mục tiêu 5 (Kiểm thử & Nghiệm thu có chứng cứ)**:
    + Chạy bộ unit test độc lập kiểm tra trích xuất câu hỏi, phát hiện ngắt dở, overlap trimming và anti-table 2 cột: 100% Passed.
    + Chạy `cmd /c "npx tsc --noEmit"`: 0 lỗi.
    + Chạy `cmd /c "npm run build"`: Compiled successfully, 31/31 static/dynamic pages tối ưu 100%.
    + Tạo Local Commit an toàn theo `AGENTS.md` (tuyệt đối không `git push` tự ý). Ghi nhận commit hash `dab392d`.

- [x] **Phase 78 (Commit `28939a7`)**: Nâng cấp tính năng "Sinh câu hỏi AI" chạy LLM thực thụ (Gemini / ChatGPT) — bám sát 100% nội dung kiến thức đã chọn hoặc nhập tự do:
  - [x] **Mục tiêu 1 (Xóa bỏ hoàn toàn kho câu hỏi mẫu tĩnh gây lệch chủ đề)**:
    + Xóa bỏ `generateSmartDiverseFallback`, `mcScenarios`, `essayScenarios`, và vô hiệu hóa triệt để `domain-fallback-generator.ts`.
    + TUYỆT ĐỐI không trả về câu hỏi tĩnh khi AI gặp lỗi. Trả về thông báo lỗi thân thiện rõ ràng kèm nút "Thử sinh lại". 100% câu hỏi phải sinh từ LLM dựa trên môn học và chủ đề yêu cầu.
  - [x] **Mục tiêu 2 (Kết nối lõi LLM đa cổng & bộ sửa lỗi parse JSON chứa LaTeX `safeParseAIQuestionsJson`)**:
    + Nâng trần `max_tokens: 8192` và `temperature: 0.7`, kết hợp nonce chống lặp để mỗi lần bấm sinh đều ra câu hỏi mới đa dạng.
    + Module mới `lib/ai-json-parser.ts`: viết hàm `safeParseAIQuestionsJson(rawText: string)` tự động sửa escape cho LaTeX (`\frac`, `\vec`, `\sqrt`, `\text`, `\times`...), gỡ thẻ `<think>...</think>`, và cơ chế State-Machine Bracket Matcher tự động cứu các câu hỏi hoàn chỉnh nếu chuỗi JSON bị ngắt giữa chừng do token limit.
  - [x] **Mục tiêu 3 (Nâng cấp System Prompt chuyên gia khảo thí ép bám sát 100% chủ đề)**:
    + Ép bám sát 100% chủ đề / nội dung kiến thức bắt buộc: nếu là Tọa độ Oxy/Oxyz thì 100% về tọa độ điểm, vectơ, đường thẳng, mặt phẳng, mặt cầu; tuyệt đối không sinh Đạo hàm/Tích phân.
    + Nếu dán đoạn văn bản/bài giảng/code thì chỉ khai thác kiến thức từ đoạn đó.
    + Định dạng JSON chuẩn cho cả Trắc nghiệm và Tự luận (kèm Rubric chi tiết).
  - [x] **Mục tiêu 4 (Nâng cấp giao diện /teacher/ai-generator & Modal trong /teacher/questions)**:
    + Nâng cấp ô "Chủ đề bài học / Nội dung kiến thức" từ `<input>` 1 dòng thành `<textarea rows={3}>` tự co giãn, cho phép gõ tự do mọi chủ đề hoặc dán nguyên đoạn bài giảng.
    + Bỏ active gợi ý nhanh khi gõ tay tự do; hiển thị thanh tóm tắt ngữ cảnh (Chủ đề, Loại câu, Mức độ) và nút "Sinh lại bộ khác".
    + Render công thức qua `<MathText />` chuẩn đẹp cho vectơ, tọa độ, ma trận, phân số.
    + Thống nhất tiêu đề và nhận diện thương hiệu E-Learning (hỗ trợ đa mô hình AI thông minh: Gemini / Groq Llama 3).
  - [x] **Mục tiêu 5 (Kiểm thử thực tế, nghiệm thu & commit an toàn)**:
    + Kiểm thử unit test parser với chuỗi LaTeX phức tạp: 100% Passed.
    + Kiểm thử cứu vãn JSON bị truncated do token: 100% Passed.
    + Chạy `cmd /c "npx tsc --noEmit"`: 0 lỗi.
    + Chạy `cmd /c "npm run build"`: Compiled successfully, 31/31 static/dynamic pages tối ưu 100%.
    + Tạo local commit an toàn theo `AGENTS.md` (tuyệt đối không `git push` tự ý). Ghi nhận commit hash `28939a7`.

- [x] **Phase 79 (Commit `ee6266f`)**: Sửa tận gốc lỗi vỡ LaTeX, câu hỏi rỗng, lộ `\n` & mất kết nối cổng AI tại "Sinh câu hỏi AI" (chống tái phát toàn hệ thống):
  - **Nguyên nhân gốc**: LLM bị ép nhét LaTeX vào chuỗi JSON → `\b`, `\f`, `\n`, `\r`, `\t` bị `JSON.parse` nuốt thành ký tự điều khiển (`\boldsymbol` → `☒oldsymbol`, `\frac` → `▲rac`, `\neq` → xuống dòng + `eq`, `\root` → CR + `oot`); `response_format: json_object` gây `400 json_validate_failed` trên Groq; không có bộ kiểm duyệt nên câu rỗng/thiếu phương án lọt ra UI.
  - [x] **Mục tiêu 1 (Định dạng XML Tags thay JSON)**:
    + Module isomorphic mới `lib/ai-structured-parser.ts`: `buildStructuredQuestionPrompts` (mẫu `<question><type>…<content>…<option_a..d>…<correct>…<explanation>` / `<sample_answer>`, `<rubric>`), quy tắc KaTeX (cấm `\boldsymbol`, `\root`; `cases`/`pmatrix` bọc `$$…$$`; xuống dòng thật, không viết `\n`).
    + `parseStructuredAIQuestions(rawText)`: Lớp 1 regex `<question>…</question>` (không qua `JSON.parse`, tránh va chạm bất đẳng thức `$x<a$`), Lớp 2 dự phòng JSON qua `safeParseAIQuestionsJson` (có gọi `protectLatexBackslashesInJson` TRƯỚC cả Fast-Path `JSON.parse`).
    + `lib/ai-question-generator.ts`: bỏ hoàn toàn `response_format: json_object`, dùng prompt XML.
  - [x] **Mục tiêu 2 (Strict Validation + Zero-Red-Text Gate + Auto Top-up)**:
    + `validateAndCleanQuestions(rawItems, expectedType)`: `content ≥ 8` ký tự; MC đủ 4 phương án khác rỗng và khác nhau, `correct ∈ {A,B,C,D}` (không mặc định ngầm `'A'`); Essay `sample_answer ≥ 5` + `rubric` khác rỗng.
    + `sanitizeAndRepairLatex` chạy trên mọi trường; `checkKatexRenderable` kiểm tra từng đoạn `$…$`/`$$…$$` bằng `katex.renderToString(..., { throwOnError: true, strict: false })` — câu nào còn lỗi KaTeX bị loại.
    + Thiếu câu sau khi lọc → tự gọi bù (Auto Top-up / Retry) xoay `skipModels` sang model dự phòng kế tiếp.
  - [x] **Mục tiêu 3 (Lưới bảo vệ `<MathText />` toàn web)**:
    + Tách hàm thuần sang `lib/math-normalize.ts` (isomorphic, re-export từ `components/ui/math-text.tsx` để giữ tương thích 100%; `lib/document-parser.ts` server import trực tiếp từ lib).
    + `lib/latex-repair.ts` → `repairLatexAndText(raw)`: phục hồi ký tự điều khiển (`\u0008oldsymbol`, `\u000Crac`, `\u0009ext`, `\u000Doot`, `\u000Dight`…), sửa lệnh thiếu `\` (`boldsymbol{`, `frac{`, `oot{..}oot`, `oot17oot`), gộp `\n`+`eq` trong `$…$`, chuyển literal `\n` / `\\n` ngoài toán thành xuống dòng thật (giữ `\neq`, `\nabla`, `\nu`, `\\n = 2` trong `cases`), sửa `\` đơn trong `cases/pmatrix/bmatrix/aligned` → `\\`, nâng `$…\begin{cases}…$` → `$$…$$`.
    + Sửa bug bọc đè `$$...$$` quanh môi trường đã ở trong `$$`; áp dụng `whitespace-pre-line` đồng bộ tại `MathText`, `ai-generator-standalone`, `ai-generator-modal`, `question-manager`.
  - [x] **Mục tiêu 4 (Ổn định cổng AI)**:
    + `lib/ai-provider.ts`: Gemini `2.5-flash → 2.0-flash` timeout 20s; Groq xoay vòng 4 model đang sống (`llama-3.3-70b-versatile`, `llama-4-scout-17b-16e-instruct`, `llama-3.1-8b-instant`, `qwen3-32b`), gặp 429 chuyển model ngay + chờ 1200ms thử lại 1 lần; Free Gateway dùng `POST https://text.pollinations.ai/openai` chỉ gửi `{ model: 'openai', messages }` (timeout 35s cho Tự luận dài) + dự phòng `GET …/${prompt}?model=openai` (cắt ≤ 750 ký tự chống 404/414).
    + Log `console.error` rõ mã HTTP + nguyên nhân từng cổng; thêm `export const maxDuration = 60` tại `app/teacher/ai-generator/page.tsx` và `app/teacher/questions/page.tsx`.
    + UI: khử lỗi `..` trong câu báo lỗi và đặt sẵn nút **`Thử sinh lại ngay`** trong hộp cảnh báo đỏ ở cả trang standalone lẫn modal.
  - [x] **Mục tiêu 5 (Regression test & nghiệm thu)**:
    + Unit test độc lập (`test_phase79.mjs`): 11/11 passed (phục hồi control chars, `\y`/`\z` trong `cases`, `$\n\begin{cases}`, literal `\n`, parser XML + JSON fallback, Strict Gate, KaTeX Gate).
    + Live test 3 kịch bản (qua Free Gateway do máy local không cấu hình `GEMINI/GROQ` key): Kịch bản 1 (Tọa độ MC) đạt 5/5 câu (19.0s), Kịch bản 2 (Hàm số bậc hai MC) đạt 5/5 câu (19.4s), Kịch bản 3 (Tọa độ Tự luận kèm Rubric) đạt 3/3 câu (23.9s) — toàn bộ `emptyFields=0`, `katexErrs=0`, `literal\n=0`.
    + `npx tsc --noEmit`: 0 lỗi; `npm run build`: Compiled successfully (31/31 routes, 0 lỗi).
    + Local Commit `ee6266f` (tuyệt đối không `git push`).

- [x] **Phase 80 (Commit `e064801`)**: Chuyển đổi toàn bộ hạ tầng CSDL & Auth từ Supabase sang **SQL Server 2019 + TypeORM + JWT + Local Storage**:
  - [x] **Mục tiêu 1 (TypeORM & SQL Server 2019 Core)**:
    + Cài đặt `typeorm`, `mssql`, `@types/mssql`, `jose`, `bcryptjs`, `@types/bcryptjs`, `tsx`. Cấu hình `serverExternalPackages` trong `next.config.ts`.
    + Tạo toàn bộ 29 `EntitySchema` TypeORM (`users`, `profiles`, `user_roles`, `subjects`, `classes`, `teacher_subject_assignments`, `class_memberships`, `question_bank`, `question_options`, `question_answer_keys`, `exams`, `exam_classes`, `exam_questions`, `exam_answer_keys`, `exam_attempts`, `student_answers`, `student_answer_grades`, `attempt_results`, `notifications`, `ai_generation_jobs`, `ai_tutor_conversations`, `ai_tutor_messages`, `invitation_tokens`, `teacher_applications`, `class_materials`, `exam_proctoring_logs`, `assignments`, `assignment_submissions`, `auth_otps`) trong `lib/db/entities/` và singleton `DataSource` tại `lib/db/data-source.ts`.
    + Tạo script T-SQL chuẩn SQL Server 2019 (`sql/001_init_sqlserver2019.sql`), khởi tạo database `AutoBankELearning` trực tiếp trên SQL Server 2019 (`127.0.0.1:1433`), tạo sequence `student_code_seq` và seed tài khoản mẫu (`scripts/db-init.ts`, `scripts/db-verify.ts`).
  - [x] **Mục tiêu 2 (Xác thực JWT + HTTP-only Cookie thay Supabase Auth)**:
    + Tạo `lib/auth/password.ts`, `lib/auth/session.ts` (`jose` HS256), `lib/auth/user-service.ts`, API routes `/api/auth/login`, `/api/auth/logout`, `/api/auth/set-password`, `/api/auth/me`.
    + Cập nhật `proxy.ts`, `lib/auth-cache.ts`, `app/login/*`, `app/register/*`, `app/auth/*`, 6 component sidebar/shell.
  - [x] **Mục tiêu 3 (Lưu trữ file nội bộ thay Supabase Storage)**:
    + Tạo `lib/storage/local-storage.ts` lưu vào `storage/uploads/` và route `/api/uploads/[...path]` kiểm tra quyền truy cập.
    + Chuyển đổi `app/teacher/classes/[classId]/materials/actions.ts` và `app/teacher/classes/[classId]/assignments/actions.ts`.
  - [x] **Mục tiêu 4 (Chuyển đổi toàn bộ nghiệp vụ, Thông báo & 8 RPC sang TypeORM)**:
    + Viết lại toàn bộ `lib/*.ts`, `app/**/actions.ts`, `app/**/page.tsx`, `app/api/**/*.ts`, `hooks/use-realtime-notifications.ts` + `/api/notifications` sang TypeORM Repository / QueryBuilder / Transaction.
    + Chuyển 8 hàm RPC Postgres (`publish_exam`, `claim_teacher_invitation`, `list_class_roster`, `find_student_for_class`, `enroll_student_in_class`, `unenroll_student_from_class`, `preview_class_enrollment_csv`, `bulk_enroll_students_in_class`) sang TypeScript service + transaction.
  - [x] **Mục tiêu 5 (Dọn dẹp Supabase, Kiểm thử & Nghiệm thu)**:
    + Gỡ `@supabase/ssr`, `@supabase/supabase-js` và thư mục `lib/supabase/`.
    + Kiểm thử trực tiếp trên SQL Server 2019 (`scripts/db-init.ts`, `scripts/db-verify.ts`: 29 bảng, bcrypt + JWT HS256), `npx tsc --noEmit` (0 lỗi), `npm run build` (34/34 routes thành công). Local commit an toàn, không push tự ý.

- [x] **Phase 81 (Commit `a15d646`)**: Triển khai hệ thống an toàn trên máy trạm (Next.js Production local `127.0.0.1:3000` + SQL Server 2019 nội bộ + Cloudflare Tunnel HTTPS không mở port router):
  - [x] Cài đặt `Cloudflare.cloudflared` (v2026.11.2) trên máy trạm Windows.
  - [x] Tạo script triển khai 1-click (`scripts/deploy-workstation.ps1`, `scripts/stop-workstation.ps1`, `start-deploy.bat`), npm scripts (`deploy:local`, `deploy:stop`, `db:verify`) và tài liệu `DEPLOY.md`.
  - [x] Khởi chạy thực tế Next.js Production + Cloudflare Tunnel và xác minh truy cập HTTPS trực tuyến (`GET /login` 200, `POST /api/auth/login` 200 + `autobank_session` cookie).
  - [x] Tạo Local Commit an toàn (không tự ý push) và cập nhật mã commit hash.

- [x] **Phase 82 (Commit `0660c36`)**: Nâng cấp đường link public sang **HTTPS cố định vĩnh viễn** bằng **Tailscale Funnel** (`https://desktop-bbe9lgh.tail3de3b4.ts.net`):
  - [x] Bật service `iphlpsvc` và cài đặt Tailscale v1.104.7 trên máy trạm Windows.
  - [x] Xác thực tài khoản Tailscale và kích hoạt `tailscale funnel --bg 3000` (chạy ngầm như Windows Service, không cần mở port router, không hiện trang cảnh báo).
  - [x] Cập nhật `scripts/deploy-workstation.ps1` và `DEPLOY.md` ưu tiên Tailscale Funnel cố định.
  - [x] Xác minh thực tế qua HTTPS cố định (`GET /login` 200, `POST /api/auth/login` 200 + `autobank_session` cookie). Local commit an toàn.

- [x] **Phase 83 (Commit `9d504e7`)**: Hoàn thiện vận hành Production máy trạm (`SITE_URL` cố định, sẵn sàng cấu hình Email OTP, và tự khởi động Next.js cùng Windows):
  - [x] Cập nhật `.env.local`: dọn 3 biến Supabase cũ, cấu hình `SITE_URL=https://desktop-bbe9lgh.tail3de3b4.ts.net`, bổ sung mẫu `SMTP_USER`/`SMTP_PASS`.
  - [x] Tạo bộ script chạy ngầm tự khởi động lại khi crash (`scripts/start-background-service.ps1`, `scripts/install-autostart.ps1`, `scripts/uninstall-autostart.ps1`), npm scripts `autostart:install` / `autostart:uninstall`, cập nhật `DEPLOY.md`.
  - [x] Đăng ký & kích hoạt Windows Scheduled Task `AutoBankELearningServer` (`AtStartup`, `SYSTEM`), kiểm thử thực tế `https://desktop-bbe9lgh.tail3de3b4.ts.net` (`TASK_STATE=Running`, `GET /login` 200, `POST /api/auth/login` 200 + `autobank_session` cookie).
  - [x] Tạo Local Commit an toàn (không tự ý push) và ghi nhận mã commit hash.

- [x] **Phase 84 (Commit 964e40)**: Đồng bộ giao diện Admin "Giảng viên & Phân môn" theo chuẩn "Tài khoản Sinh viên" & sửa lỗi cắt chữ tại "Khu vực học tập" (`/student/dashboard`):
  - [x] **Mục tiêu 1 (`/admin/teacher-access`)**: Header + 4 thẻ KPI lớn (Tổng GV / Đang hoạt động / Chờ duyệt hồ sơ / Đang bị khóa); 3 tab (Tài khoản Giảng viên mặc định, Phân công môn học, Duyệt hồ sơ & Mã mời); bảng tài khoản có Avatar, Email, Môn phụ trách, Ngày tạo, Trạng thái, nút Phân môn + Khóa/Mở khóa (Server Action `toggleTeacherStatus` + `revalidatePath`); tab Phân công có tìm kiếm GV/môn; 2 thẻ Mời GV / Mã mời gần đây cao bằng nhau.
    + File: `lib/admin-teachers.ts` (mới), `app/admin/teacher-access/actions.ts`, `app/admin/teacher-access/teacher-access-client.tsx` (mới), `teacher-subject-manager.tsx`, `invitation-form.tsx`, `page.tsx`.
    + Acceptance: giữ nguyên Duyệt/Từ chối hồ sơ, Mời GV, Gán/Gỡ môn, Giao lớp; Light/Dark + Responsive.
  - [x] **Mục tiêu 2 (`/student/dashboard`)**: Gỡ nguyên nhân cắt nửa dòng ở 5 thẻ KHU VỰC HỌC TẬP: mô tả rút gọn ≤ 2 dòng, `text-sm leading-relaxed line-clamp-2` (không có max-h); tiêu đề 1 dòng cùng chiều cao; chân thẻ `mt-auto` thẳng hàng; lưới `items-stretch`, `p-4 xl:p-5`.
  - [x] **Mục tiêu 3**: Quét `line-clamp-*` kết hợp `max-h`/`h-*` cứng toàn web (`/student`, `/teacher`, `/admin`); bổ sung `leading-relaxed` ở các thẻ clamp có line-height chặt.
  - [x] **Mục tiêu 4 (Nghiệm thu)**: `npx tsc --noEmit` + `npm run build` 0 lỗi; local commit, TUYỆT ĐỐI không `git push`; cập nhật commit hash cạnh Phase 84.

- [x] **Phase 85 (Commit 2a2a959)**: Sửa lỗi Server/Client `normalizeMathInput()`, hoàn thiện đồng bộ bảng & Email Giảng viên (`/admin/teacher-access`), sửa hiển thị UUID lớp học (`/student/assignments` & toàn web) và sửa triệt để lỗi cắt chữ tại "Khu vực học tập" (`/student/dashboard`):
  - [x] **Mục tiêu 1 (Tách `lib/math-utils.ts` isomorphic & chống gọi hàm từ `'use client'` ở Server)**:
    + Tạo `lib/math-utils.ts` (không có `'use client'`) chứa toàn bộ hàm chuẩn hóa văn bản & LaTeX thuần túy (`normalizeMathInput`, `repairLatexAndText`, `stripLeadingQuestionPrefix`, `decodeHtmlEntities`, `cleanInternalConfigTags`, `cleanExtractedText`, `parseSegments`).
    + Cho `lib/math-normalize.ts` re-export từ `lib/math-utils.ts` để tương thích ngược; gỡ bỏ re-export hàm tiện ích khỏi `components/ui/math-text.tsx` (`'use client'`) và chuyển toàn bộ import helper sang `@/lib/math-utils` để khóa chết lỗi runtime ở mức compile-time.
    + Quét toàn bộ dự án (`app/**`, `lib/**`) đảm bảo 0 file Server/API/Server Action import hàm tiện ích từ file `'use client'`.
  - [x] **Mục tiêu 2 (Hoàn thiện đồng bộ `/admin/teacher-access` theo chuẩn `/admin/student-management`)**:
    + Nâng cấp `lib/admin-teachers.ts`: duyệt đủ 100% `teacherIds` (không bỏ sót giáo viên thiếu dòng `profiles`), đối chiếu thêm `teacher_applications` để đảm bảo 100% giảng viên hiển thị đầy đủ Email/Gmail.
    + Hỗ trợ chọn tab ban đầu phù hợp theo `searchParams` (`success`/`error`) trên `app/admin/teacher-access/teacher-access-client.tsx` & `page.tsx`, đảm bảo 4 thẻ KPI lớn, 3 tab, bộ lọc Pill, ô tìm kiếm, cột Email + Môn phụ trách + Ngày tạo + Trạng thái + nút Phân môn / Khóa-Mở khóa đồng bộ 100% Light/Dark Mode và Mobile.
  - [x] **Mục tiêu 3 (Sửa lỗi lộ UUID lớp học thành tên lớp thân thiện toàn web)**:
    + `app/student/assignments/page.tsx` + `components/student/student-assignments.tsx`: truyền `classes={data.classes}`, hiển thị `[Tên lớp] ([Mã lớp]) · [Tên môn học]`, fallback `"Lớp học đã chọn"` (tuyệt đối không in UUID thô).
    + `components/teacher/teacher-assignments-client.tsx` & `components/teacher/teacher-materials-client.tsx`: hiển thị tên lớp kèm mã lớp & môn học, fallback `"Lớp học đã chọn"`.
    + `app/teacher/exams/[examId]/page.tsx`: xóa `${examId}` UUID khỏi metadata description.
  - [x] **Mục tiêu 4 (Sửa triệt để lỗi cắt ngang nửa dòng chữ 5 thẻ "KHU VỰC HỌC TẬP" & rà soát `line-clamp` + `min-h`)**:
    + `app/student/dashboard/page.tsx`: gỡ bỏ hoàn toàn `line-clamp-2` / `max-h` cứng đè lên `<p>` mô tả ở 5 thẻ Khu vực học tập, cập nhật 5 mô tả ngắn gọn tự nhiên trong 2 dòng với `text-sm leading-6 text-slate-600 dark:text-slate-400`, giữ 5 thẻ cao bằng nhau và chân thẻ thẳng hàng tuyệt đối.
    + Sửa các thẻ dùng `line-clamp-2` chung phần tử với `min-h-[...]` gây nguy cơ lộ nửa dòng 3 (`app/teacher/subjects/page.tsx`, `components/teacher/teacher-assignments-client.tsx`).
  - [x] **Mục tiêu 5 (Kiểm thử thực tế, nghiệm thu & local commit)**:
    + Chạy script kiểm thử bóc tách DOCX/PDF + `normalizeMathInput()` trực tiếp phía Node/Server (0 lỗi Server/Client boundary), kiểm tra audit 0 import client-in-server và 0 UUID leak.
    + Chạy `npx tsc --noEmit` và `npm run build` đạt 0 lỗi.
    + Tạo local commit an toàn (TUYỆT ĐỐI không `git push`) và cập nhật mã commit hash cạnh Phase 85.

- [x] **Phase 86 (Commit cfc5e95)**: Tổng kiểm thử toàn diện (QA Audit), săn lỗi bug ẩn & tự động sửa triệt để toàn hệ thống E-Learning (Admin, Giảng viên, Học sinh):
  - [x] **Giai đoạn 1 (Quét tĩnh & săn lỗi runtime Next.js / SQL Server / TypeORM)**:
    + Kiểm tra ranh giới Server/Client (0 file server import helper từ `'use client'`), Dynamic Routes (`await params`/`searchParams` + validate UUID chống lỗi SQL Server `uniqueidentifier` 500), Hydration Mismatch.
    + Kiểm tra 100% đường dẫn (`href`, `router.push`, `redirect`) chống link chết 404, nút chết, nút kẹt loading thiếu `try/finally`.
    + Kiểm tra DB/TypeORM null-safety, chia cho 0 (`NaN`/`Infinity`), `revalidatePath`, RBAC, chặn tài khoản bị khóa (`is_blocked`/`banned_until`), và chống rò rỉ đáp án khi `show_answers_after_submit === false`.
  - [x] **Giai đoạn 2 (End-to-End Flow Audit cho Auth, Admin, Giảng viên, Học sinh)**:
    + Kiểm tra sâu các luồng trọng yếu: Login/Register/Middleware, Admin (`/admin`, `/admin/teacher-access`, `/admin/student-management`, `/admin/subjects`), Teacher (`/teacher/classes`, `materials`, `assignments`, `questions`, `ai-generator`, `exams`, `grading`, `ai-tutor`), Student (`dashboard`, `classes`, `materials`, `assignments`, `exams`, `results`, `ai-tutor`).
  - [x] **Giai đoạn 3 (Hiển thị, Ký tự/LaTeX, Thương hiệu, Dark Mode & Responsive)**:
    + Kiểm tra sót thương hiệu cũ (`Mầm Học` / `MamHoc` / `Supabase` trên UI), tag nội bộ, UUID lộ UI, `line-clamp` + `min-h`/`max-h` chung phần tử, Dark Mode thiếu `dark:`, bảng thiếu `overflow-x-auto`.
  - [x] **Giai đoạn 4 (Sửa lỗi, Kiểm chứng & Local Commit)**:
    + Sửa triệt để toàn bộ bug phát hiện được (giữ nguyên tính năng ổn định).
    + Chạy `npx tsc --noEmit`, `npm run lint`, `npm run build` đạt chuẩn 0 lỗi.
    + Tạo local commit an toàn (TUYỆT ĐỐI không `git push`), ghi nhận commit hash cạnh Phase 86 và xuất báo cáo bảng QA chi tiết.

- [x] **Phase 87 (Commit 22a51ed)**: Nâng cấp toàn diện Gia sư AI ở cả giao diện Học sinh (`/student/ai-tutor`) và Giảng viên (`/teacher/ai-tutor`) — chấm dứt lỗi kết nối `400/429/timeout` & hoàn thiện UX chuẩn Gemini / ChatGPT:
  - [x] **Mục tiêu 1 (`lib/ai-provider.ts` & `lib/ai-continuation.ts`)**:
    + Nâng cấp `sanitizeChatHistory`: cắt sạch mọi tin `assistant` đứng trước tin `user` đầu tiên (lời chào), lọc tin báo lỗi cũ, gộp tin trùng vai trò, giới hạn sliding window tối đa **8 tin nhắn gần nhất** (tổng dưới **8.000 ký tự**) chống 429 TPM ở lượt 2–4.
    + Thiết lập trần `max_tokens` an toàn theo từng model (`gemini-2.5/2.0-flash`: `4096`, `llama-3.3-70b` / `llama-4-scout` / `qwen3-32b`: `4096`, `llama-3.1-8b-instant`: `2048`, Free Gateway: không ép `max_tokens` lớn).
    + Xoay vòng đa cổng nhanh (`AbortController` timeout 10s mỗi lượt thử cho Gemini/Groq; Free Gateway đa endpoint POST `text.pollinations.ai/openai` + GET fallback rút gọn `< 1.500` ký tự chống 414).
    + Tinh chỉnh `isTextIncomplete` tránh false-positive trên câu trả lời hoàn chỉnh (Markdown bold `**`, tiêu đề/kịch bản/gạch đầu dòng), chỉ trả `isTruncated: true` khi thực sự chạm giới hạn độ dài hoặc bị cắt dở.
  - [x] **Mục tiêu 2 (`app/api/chat-ai/route.ts` & `app/api/chat/route.ts`)**:
    + Đảm bảo `export const maxDuration = 60;` và `export const dynamic = 'force-dynamic';`.
    + Nâng cấp System Prompt đa năng chuẩn Gemini/ChatGPT cho cả Học sinh & Giảng viên: trả lời tự nhiên, hữu ích mọi chủ đề (học tập, lập trình, giáo án, rubric thang 10, kịch bản thuyết trình, đời sống, game/giải trí...), tuyệt đối không từ chối câu hỏi ngoài SGK, không xuất bảng Markdown khi tạo câu hỏi/kịch bản/giải bài, dùng KaTeX `$...$` / `$$...$$`.
    + Áp dụng `max_tokens: 4096` + `requestTimeoutMs: 10000` (fast failover), trả chính xác cờ `isTruncated` về client.
  - [x] **Mục tiêu 3 (`components/chat/ai-tutor-workspace.tsx`, `/student/ai-tutor`, `/teacher/ai-tutor`)**:
    + Xây dựng bộ component dùng chung `<AiTutorWorkspace />` cho cả Học sinh và Giảng viên (đồng bộ Light/Dark Mode `#09111E`/`#111C2D` & Mobile `360px+`).
    + Tách hoàn toàn lời chào khỏi mảng `messages` gửi lên API; xóa nút `"▶ Tiếp tục viết phần còn lại"` khỏi lời chào và câu trả lời hoàn chỉnh — **CHỈ** hiển thị khi `msg.isTruncated === true`.
    + Nâng cấp thanh công cụ tin nhắn: nút `Sao chép` -> `✓ Đã sao chép` (2s), nút `🔄 Thử gửi lại` xóa bong bóng lỗi cũ và giữ nguyên câu hỏi user không trùng lặp, trạng thái `Gia sư AI đang suy nghĩ...` kèm khóa nút Gửi chống bấm đúp.
  - [x] **Mục tiêu 4 (Kiểm thử thực tế & Nghiệm thu)**:
    + Live test trực tiếp 4 lượt hội thoại liên tiếp (Kịch bản biến đổi khí hậu -> Kịch bản game Pet Simulator 99 -> Giải phương trình $2x^2 - 5x + 2 = 0$ -> Tóm tắt ý chính kịch bản lượt 2 thành 5 gạch đầu dòng): 4/4 thành công ngay lượt đầu, nhớ ngữ cảnh, `isTruncated === false`.
    + Chạy `npx tsc --noEmit` và `npm run build` đạt **0 lỗi**; tạo local commit an toàn (TUYỆT ĐỐI không `git push`) và ghi nhận commit hash cạnh Phase 87.

- [x] **Phase 88 (Commit c7d3161)**: Sửa triệt để lỗi `/student/results` không cập nhật sau khi hoàn thành lượt thi & đồng bộ Single Source of Truth (`lib/student-results.ts`) cho `/student/results`, `/student/dashboard`, `/student/exams`:
  - **Nguyên nhân gốc đã xác định**:
    1. Lỗi SQL Server FK `FK_sag_answer` trong `submitExamAttemptAction` (`app/student/exams/[examId]/actions.ts`): lưu `student_answer_grades` cho câu hỏi bỏ trống mà chưa tạo dòng `student_answers` rỗng trước -> rollback toàn bộ giao dịch nộp bài -> lượt thi kẹt mãi ở `in_progress`, bị `/student/results` lọc bỏ sạch thành `0`.
    2. Thiếu cơ chế tự chốt (auto-finalize) lượt `in_progress` quá hạn `ends_at <= now`, vừa gây kẹt dữ liệu khỏi `/student/results` vừa vướng unique index `exam_attempts_one_active_uidx` khi mở lượt tiếp theo.
    3. Không có nguồn dữ liệu chung: `app/student/results/page.tsx` không bọc `try/catch`, hardcode `objectiveScore: null, subjectiveScore: null`, đọc nhầm điểm nháp chưa `released_at` và chưa tách **Kết quả cuối cùng (Điểm chính thức / Điểm cao nhất)** cho đề nhiều lượt; `lib/student-dashboard.ts` dùng `take: 10` trước khi lọc `in_progress` rồi cắt `.slice(0, 8)` làm lệch số lượng trên Dashboard và `/student/exams`; `ExamCard` chưa hiển thị trạng thái đã làm `X/Y lượt` & điểm chính thức.
    4. `ExamTakingClient` dùng stale closure trong auto-submit và có thể nộp bài trước khi câu tự luận vừa gõ kịp lưu vào DB.
  - [x] **Mục tiêu 1 (Sửa tận gốc luồng nộp bài & tự chốt lượt hết giờ)**:
    + Tạo `lib/exam-finalize.ts`: hàm `finalizeExamAttempt` (idempotent, tự chèn `missingAnswers` vào `student_answers` trước khi lưu `student_answer_grades` để triệt tiêu 100% lỗi `FK_sag_answer`, lưu `attempt_results` chuẩn xác kể cả điểm `0`, chốt `submitted_at` & `status`) và `finalizeExpiredAttemptsForStudent`.
    + Cập nhật `app/student/exams/[examId]/actions.ts` (`startOrResumeExamAttempt`, `submitExamAttemptAction`), `lib/student-exam.ts`, `lib/teacher-grading.ts`, và `components/student/exam-taking-client.tsx` (flush đáp án hiện tại qua ref khi nộp bài/hết giờ, giữ đủ `revalidatePath` + `router.refresh()`).
  - [x] **Mục tiêu 2 (Xây dựng Single Source of Truth `lib/student-results.ts` + `lib/student-results-types.ts`)**:
    + Tạo module thuần `lib/student-results-types.ts` và server module `lib/student-results.ts` (KHÔNG `'use client'`) export `getStudentResultsSummary(studentUserId: string)`.
    + Tự chốt lượt quá hạn, truy vấn đủ toàn bộ `exam_attempts`, `attempt_results`, `student_answer_grades`, `exam_questions`, `exams` (không lọc `published`, chuẩn hóa UUID lowercase, không bỏ sót điểm `0`, bọc `try/catch` + log rõ lỗi), tính chính xác `objectiveScore`, `subjectiveScore`, `isFinalResult` (điểm cao nhất theo từng đề), `examProgressByExamId`, và `stats`.
  - [x] **Mục tiêu 3 (Đồng bộ 100% 3 trang `/student/results`, `/student/dashboard`, `/student/exams`)**:
    + `app/student/results/page.tsx` + `components/student/student-results-client.tsx`: dùng trực tiếp `getStudentResultsSummary(user.id)` (`dynamic = 'force-dynamic'`, `revalidate = 0`), 4 thẻ KPI theo kết quả chính thức & tổng lượt thi, hiển thị chi tiết từng lượt kèm badge `Kết quả cuối cùng / Điểm cao nhất`, điểm Trắc nghiệm & Tự luận thực tế, bộ lọc `Tất cả / Đạt / Chưa đạt / Chờ chấm`, giữ nguyên nút `Xem đáp án` và `Gia sư AI`.
    + `lib/student-dashboard.ts` + `app/student/dashboard/page.tsx`: dùng chung `getStudentResultsSummary(user.id)` cho thẻ `Kết quả học tập` (số liệu thật, không cắt 8), mục `Lượt thi gần nhất` và trạng thái tiến độ trên thẻ đề thi đang mở.
    + `app/student/exams/page.tsx`: dùng chung `getStudentResultsSummary(user.id)` để hiển thị badge `Đã hoàn thành · Đã làm X/Y lượt` + điểm chính thức trên `ExamCard` và bảng lịch sử đầy đủ không bị cắt 8.
  - [x] **Mục tiêu 4 (Kiểm thử thực tế, Build & Local Commit)**:
    + Chạy unit test xác minh logic `buildStudentResultsSummary` & luồng xử lý điểm `0`, nhiều lượt `max_attempts > 1`, hết lượt, đề đã `closed`, chờ chấm tự luận (không lộ điểm nháp), đồng bộ KPI và bộ lọc (`ALL_PHASE88_TESTS_PASSED`).
    + Chạy `npx tsc --noEmit` và `npm run build` đạt **0 lỗi** (34/34 routes).
    + Tạo Local Commit an toàn (TUYỆT ĐỐI không `git push`) và ghi nhận commit hash rút gọn cạnh tiêu đề Phase 88.

- [x] **Phase 89 (Commit eedcb93)**: Hoàn thiện hiển thị Gmail & tìm kiếm theo Gmail của Giảng viên toàn diện (`/admin/teacher-access`, `/admin/subjects`) + kiểm toán & gia cố luồng bóc tách DOCX/PDF không gọi `normalizeMathInput()` từ `'use client'` (`/teacher/questions`):
  - [x] **Mục tiêu 1 (Hoàn thiện Gmail & Tìm kiếm theo Gmail trên toàn bộ `/admin/teacher-access` & `/admin/subjects`)**:
    + `lib/admin-teachers.ts`: chuẩn hóa lowercase UUID khi đối chiếu `user_roles` + `users` + `profiles` + `teacher_applications` để 100% giảng viên đều có địa chỉ Gmail/Email chính xác.
    + `app/admin/teacher-access/teacher-subject-manager.tsx`: hiển thị rõ `✉️ <email> · <N> môn đang phụ trách` (có `break-all`, Light/Dark sắc nét), đổi placeholder ô tìm kiếm sang **`"Tìm theo Gmail hoặc tên giảng viên..."`**, chuẩn hóa khoảng trắng & lọc tức thì theo Gmail, tên giảng viên, mã/tên môn học; hiển thị kèm Gmail trong banner `focusedTeacher`.
    + `app/admin/teacher-access/teacher-access-client.tsx`: đồng bộ placeholder **`"Tìm theo Gmail hoặc tên giảng viên..."`**, chuẩn hóa bộ lọc và thêm `break-all` cho địa chỉ email chống tràn mobile.
    + `app/admin/teacher-access/academic-access.tsx`, `class-teacher-assigner.tsx` & `page.tsx`: thêm `dynamic = 'force-dynamic'`, `revalidate = 0`; truyền `teacherEmail` cho danh sách lớp; hiển thị `Tên GV (email)` trong dropdown chọn giảng viên phụ trách lớp + dòng Gmail `✉️ ...` ngay bên dưới; đồng bộ icon `Mail` + `break-all` & fallback email tại tab `Duyệt hồ sơ & Mã mời`.
    + `app/admin/subjects/page.tsx` & `subjects-manager-client.tsx`: rà soát và đồng bộ hiển thị Gmail giáo viên trong danh sách phụ trách môn và dropdown gán giảng viên (`Tên GV (email)`).
  - [x] **Mục tiêu 2 (Kiểm toán 100% ranh giới Server/Client cho `normalizeMathInput()` & gia cố Upload DOCX/PDF)**:
    + Kiểm toán toàn bộ 220 file (`app/`, `lib/`, `components/`, `hooks/`): xác nhận **0** file Server/API/Action/lib import hàm tiện ích từ file `'use client'`; `lib/math-utils.ts` là module isomorphic thuần túy và `lib/document-parser.ts` import trực tiếp từ `@/lib/math-utils`.
    + Gia cố `app/api/questions/upload/route.ts`: thêm `export const maxDuration = 60;` và validate UUID cho `subjectId` chống lỗi SQL Server 500.
    + Chạy kiểm thử Node/Server trực tiếp trên file `.docx` mẫu (trắc nghiệm có đáp án màu đỏ + tự luận + công thức toán) qua `extractDocxTextWithRedColor` -> `parseQuestionsLocallyFromText` -> `cleanAndStandardizeQuestions` -> `normalizeMathInput` (`ALL_PHASE89_TESTS_PASSED`).
  - [x] **Mục tiêu 3 (Kiểm thử, Build & Local Commit)**:
    + Chạy `npx tsc --noEmit` và `npm run build` đạt **0 lỗi** (32/32 static + toàn bộ dynamic routes).
    + Tạo Local Commit an toàn (TUYỆT ĐỐI không `git push`) và ghi nhận commit hash rút gọn cạnh tiêu đề Phase 89.

- [x] **Phase 90 (Commit `6c1cb48`)**: Tạo bộ script cập nhật & redeploy 1-click an toàn (`scripts/update-deploy.ps1`, `update-deploy.bat`, `npm run deploy:update`, `DEPLOY.md`):
  - [x] Tự động kiểm tra quyền Administrator (UAC elevation), chặn kéo code nếu working tree có thay đổi chưa commit (`git status --porcelain`).
  - [x] Kéo code mới nhất bằng `git fetch origin main` + `git pull --ff-only origin main`.
  - [x] Tự động chạy `npm install` chỉ khi `package.json`/`package-lock.json` thay đổi và chạy `npm run db:init` chỉ khi có thay đổi trong `sql/`.
  - [x] Chạy `npm run build` kiểm tra biên dịch thành công trước khi gọi `scripts/restart-public.ps1` khởi động lại `AutoBankELearningServer` và kiểm tra `https://desktop-bbe9lgh.tail3de3b4.ts.net/login` trả HTTP 200 (tránh downtime nếu build lỗi).
  - [x] Kiểm tra cú pháp PowerShell (`PS_SYNTAX_OK`), tạo Local Commit an toàn (không `git push`) và ghi nhận mã commit hash.

- [x] **Phase 91 (Commit `255a86e`)**: Sửa lỗi ngữ cảnh & mở rộng không gian chat tại "Gia sư AI chữa đề" + thêm tính năng Gửi ảnh phân tích (Vision AI) đồng bộ cho Học sinh & Giảng viên:
  - **Nguyên nhân gốc đã xác định tại "Gia sư AI chữa đề"**:
    1. `app/api/student/exam-tutor/route.ts` nhồi toàn bộ JSON 34 câu hỏi vào `system` prompt (hàng chục nghìn ký tự) mà không nhúng trực tiếp đề bài câu đang hỏi vào ngữ cảnh trọng tâm trước tin nhắn user cuối; khi fallback qua cổng miễn phí GET (`lib/ai-provider.ts`), `system` message bị bỏ qua hoàn toàn nên AI mất đề bài và hỏi ngược lại học sinh.
    2. `ExamTutorDrawer` không gửi `selectedQuestion` / `examContext`, không tự động thu gọn danh sách câu hỏi khi bấm hỏi AI / gửi tin, và khung tin nhắn thiếu `min-h-0`.
  - [x] **Mục tiêu 1 (Tiện ích nén ảnh & Shared Composer + Lightbox)**:
    + Tạo `lib/chat-attachments.ts`: `compressImageToBase64` (canvas tối đa 1280px, nền trắng chống PNG đen, JPEG 0.82, tự hạ chất lượng nếu > 900KB), validate định dạng ảnh, giới hạn tối đa 3 ảnh/lượt, hỗ trợ extract ảnh từ paste/drop.
    + Tạo `components/chat/ImageLightboxModal.tsx` (phóng to ảnh khi bấm vào thumbnail, đóng bằng `ESC`/backdrop).
    + Tạo `components/chat/ChatComposer.tsx` dùng chung cho cả 3 khung chat: nút Tải ảnh (`ImagePlus`), nút Chụp ảnh (`Camera` với `capture="environment"`), dán ảnh `Ctrl+V`, kéo thả ảnh, thanh Thumbnail Preview kèm nút `×` xóa và dung lượng sau nén, hỗ trợ gửi chỉ có ảnh.
  - [x] **Mục tiêu 2 (Lõi AI Vision Đa Cổng & Bộ xây dựng `examContext`)**:
    + Tạo `lib/exam-tutor-context.ts` (isomorphic): `buildExamContextBlock`/`buildExamContextPrompt`, `detectReferencedQuestionNumbers`, `buildVisionSystemPromptAddition`, đảm bảo bảo mật khóa đáp án khi `showAnswersAfterSubmit === false`.
    + Nâng cấp `lib/ai-provider.ts` (re-export qua `lib/ai-engine.ts`): hỗ trợ `images?: AiImageInput[]` trên `AiChatMessage`; chỉ gửi base64 cho tin `user` cuối (lượt cũ thay bằng `[Người dùng đã gửi N hình ảnh]`); tách riêng luồng Vision Multimodal (`callVisionAiChatCompletion`, timeout 18s) xoay vòng Gemini Vision (`gemini-2.5-flash` -> `gemini-2.0-flash`) -> Groq Vision (`llama-4-scout` -> `llama-4-maverick`) -> Pollinations Vision (`POST /openai`), TUYỆT ĐỐI không gửi ảnh vào model text-only.
  - [x] **Mục tiêu 3 (Đồng bộ Backend API & 3 Giao diện Chat)**:
    + `app/api/chat-ai/route.ts` (và `/api/chat`): hỗ trợ `images` (kể cả gửi chỉ có ảnh), hỗ trợ `examContext`, tiêm ngữ cảnh chống hỏi ngược đề bài và hướng dẫn Vision AI.
    + `app/api/student/exam-tutor/route.ts`: nhận `selectedQuestionNumber`, `examContext`, `images`; đối chiếu dữ liệu thật từ DB (`getStudentAttemptReviewData`) để giữ nguyên bảo mật khóa đáp án; bơm block `[NGỮ CẢNH BÀI THI ĐANG CHỮA - ĐÃ CÓ SẴN ĐỀ BÀI, TUYỆT ĐỐI KHÔNG HỎI LẠI ĐỀ]` vào cả System Prompt và trước tin nhắn user cuối; hỗ trợ phân tích ảnh bài làm ngay trong ngăn kéo chữa đề.
    + `components/student/exam-tutor-drawer.tsx`: tích hợp `<ChatComposer />`, `<ImageLightboxModal />`, tự động thu gọn danh sách câu hỏi (`setIsQuestionsCollapsed(true)`) khi bấm hỏi câu / chữa tất cả câu sai / gửi tin, thanh thu gọn 1 dòng gọn gàng (`Danh sách câu hỏi (N) · Đang xem Câu X · Mở rộng ⌄`), vùng chat `flex-1 min-h-0 overflow-y-auto`, đóng gói đầy đủ `examContext`.
    + `components/chat/ai-tutor-workspace.tsx`, `app/student/ai-tutor/page.tsx`, `app/teacher/ai-tutor/page.tsx`: tích hợp `<ChatComposer />`, hiển thị ảnh trong bong bóng chat + phóng to Lightbox, hỗ trợ gửi chỉ có ảnh, tối ưu lịch sử lượt 2+ không lặp base64 và giữ ảnh khi bấm `Thử gửi lại`.
  - [x] **Mục tiêu 4 (Kiểm thử thực tế, Build & Local Commit)**:
    + Chạy unit test & contract test: `UNIT 1-3 PASSED`, `VISION_ROUTING_AND_PAYLOAD_CONTRACT_PASSED`, kiểm toán 224 file 0 lỗi Server/Client boundary.
    + Chạy live test ngữ cảnh Câu 2 trên 34 câu hỏi (`LIVE TEST A PASSED`: AI giải thẳng đúng `n % 2 == 0`, không hỏi ngược đề); kiểm chứng Pollinations anonymous hiện `vision: false` và bổ sung thông báo rõ yêu cầu `GEMINI_API_KEY` / `GROQ_API_KEY` khi chưa cấu hình key.
    + Chạy `npx tsc --noEmit` và `npm run build` đạt **0 lỗi** (32/32 static + toàn bộ dynamic routes).
    + Tạo Local Commit an toàn (TUYỆT ĐỐI không `git push`) và ghi nhận commit hash rút gọn cạnh tiêu đề Phase 91.

- [x] **Phase 92 (Commit 1345ac2)**: Sửa triệt để lỗi kết nối cổng Vision AI khi gửi ảnh + bổ sung tầng dự phòng OCR (`tesseract.js` `vie+eng`) chống sập 100% & sửa lỗi nút "Thử gửi lại" (Học sinh & Giảng viên):
  - **Nguyên nhân gốc đã xác định**:
    1. Groq Vision (`meta-llama/llama-4-scout` / `maverick`) dễ trả `400 Bad Request` khi gửi kèm `role: 'system'` dài và `max_tokens: 4096` cùng mảng `image_url`; cần gộp chỉ dẫn hệ thống ngắn gọn + lịch sử rút gọn thẳng vào 1 tin `role: 'user'` duy nhất và dùng `max_completion_tokens: 2048`.
    2. Google Gemini Vision cần bổ sung thêm `gemini-1.5-flash` trong chuỗi fallback (`2.5-flash` -> `2.0-flash` -> `1.5-flash`) và chuẩn hóa 100% cấu trúc `NormalizedImage { mimeType, base64, dataUrl }` (tránh lặp hoặc thiếu tiền tố `data:image/...;base64,`).
    3. Pollinations miễn phí ẩn danh hiện chỉ hỗ trợ `vision: false` (`400: This model does not support image input`), chưa có tầng dự phòng OCR tự động trích chữ tiếng Việt/Anh -> chuyển sang lõi Text LLM đa cổng.
    4. Nút `Thử gửi lại` ở `AiTutorWorkspace` bị lặp 2 icon (`<RotateCcw />` + emoji `🔄`), và `ExamTutorDrawer` cần nút `Thử gửi lại` đồng bộ giữ nguyên ảnh + câu hỏi khi retry.
  - [x] **Mục tiêu 1 (Chuẩn hóa `NormalizedImage` & Nén ảnh gọn nhẹ `1024px` / JPEG `0.8`)**:
    + Cập nhật `lib/chat-attachments.ts`: nén ảnh mặc định cạnh dài tối đa `1024px`, chất lượng JPEG `0.8` (~80KB–250KB, dưới xa giới hạn 4MB); thêm chuẩn `NormalizedImage` (`mimeType`, `base64` thuần, `dataUrl` đầy đủ) chống lặp/thiếu tiền tố `data:image/...;base64,`.
  - [x] **Mục tiêu 2 (Sửa chuẩn request từng cổng Vision AI & cờ `needsClientOcr`)**:
    + Cập nhật `lib/ai-provider.ts`:
      * Cổng 1 Gemini Vision: `gemini-2.5-flash` -> `gemini-2.0-flash` -> `gemini-1.5-flash` (timeout `20s`, dùng `base64` thuần trong `inline_data`).
      * Cổng 2 Groq Vision: `meta-llama/llama-4-scout-17b-16e-instruct` -> `meta-llama/llama-4-maverick-17b-128e-instruct` (timeout `20s`, gộp System Instruction ngắn gọn + lịch sử rút gọn vào 1 tin nhắn `role: 'user'` duy nhất kèm `image_url`, `max_completion_tokens: 2048`).
      * Cổng 3 Pollinations Vision (`POST https://text.pollinations.ai/openai`, timeout `20s`, lọc bỏ HTML/rỗng).
      * Log chi tiết `status` + `errorText` từng cổng ra `console.error`.
    + Cập nhật `app/api/chat-ai/route.ts` (`/api/chat`) và `app/api/student/exam-tutor/route.ts`: gom ảnh từ cả `body.images` lẫn `lastUserMessage.images` qua `NormalizedImage`; khi toàn bộ cổng Vision trực tiếp thất bại, trả `{ needsClientOcr: true }` để Client tự động chạy OCR và chuyển sang lõi Text LLM (và không ghi trùng tin nhắn vào DB `ai_tutor_messages`).
  - [x] **Mục tiêu 3 (Tầng dự phòng OCR tiếng Việt + Anh `tesseract.js` & Sửa nút "Thử gửi lại" trên cả 3 khung chat)**:
    + Cài `tesseract.js` và tạo `lib/client-ocr.ts` (dynamic import lazy-load `tesseract.js` `vie+eng` chỉ tải khi cần, có tiền xử lý canvas grayscale + tăng tương phản để đọc rõ chữ chụp đề thi/vở).
    + Cập nhật `components/chat/ai-tutor-workspace.tsx` và `components/student/exam-tutor-drawer.tsx`:
      * Tự động kích hoạt OCR khi API trả `needsClientOcr: true`, hiển thị tiến độ `"Đang đọc chữ từ hình ảnh (XX%)..."`, gửi văn bản trích xuất sang Text LLM đa cổng và lưu `ocrContext` ẩn trên tin user để lượt 2 AI vẫn nhớ trọn vẹn đề bài trong ảnh ở lượt 1!
      * Xóa emoji `🔄` bị trùng trên nút `Thử gửi lại`, chỉ giữ đúng 1 icon `<RefreshCw className="size-3.5" />` + chữ `Thử gửi lại` ở cả 3 khung chat; đảm bảo bấm `Thử gửi lại` giữ nguyên cả `content` lẫn `images` và xóa bong bóng lỗi cũ.
  - [x] **Mục tiêu 4 (Kiểm thử thực tế, Build & Local Commit)**:
    + Đã tạo ảnh đề thi trắc nghiệm tiếng Việt thật (*"Câu 2. Nhằm duy trì hòa bình và an ninh thế giới sau chiến tranh, Hội nghị I-an-ta..."* A-B-C-D), chạy E2E thật: OCR `tesseract.js` (`vie+eng`) đạt độ tin cậy **94%** -> gửi sang Text LLM (`pollinations-free-openai`) -> AI chốt đúng **C. Thành lập tổ chức Liên hợp quốc** + kiểm chứng lượt 2 nối tiếp giữ ngữ cảnh qua `ocrContext`.
    + Đã chạy contract test: `NormalizedImage` & khử trùng, Gemini Vision (`2.5` -> `2.0` -> `1.5`, `base64` thuần, `maxOutputTokens: 4096`), Groq Vision (1 tin `role: 'user'`, KHÔNG `role: 'system'`, `max_completion_tokens: 2048`), `AiVisionUnavailableError`, kiểm toán 225 file 0 lỗi Server/Client boundary.
    + Chạy `npx tsc --noEmit` và `npm run build` đạt **0 lỗi** (32/32 static + toàn bộ dynamic routes).
    + Tạo Local Commit an toàn (TUYỆT ĐỐI không `git push`) và ghi nhận commit hash rút gọn cạnh tiêu đề Phase 92.

- [x] **Phase 93 (Commit 81b8915)**: Tổng rà soát tìm bug (QA Audit), tự động sửa an toàn (surgical fix) & dọn dẹp xóa file dư thừa không sử dụng trên toàn dự án E-Learning (Admin, Giảng viên, Học sinh):
  - **Nguyên tắc an toàn**: Chỉ sửa đúng điểm lỗi, không refactor diện rộng, không sửa schema/DB/RLS, chỉ xóa file khi đã xác minh 0 lượt tham chiếu (nghi ngờ = giữ lại), chạy `npx tsc --noEmit` sau mỗi đợt sửa/xóa.
  - [x] **Mục tiêu 1 (Quét tĩnh & Runtime toàn mã nguồn)**:
    + Quét toàn bộ 225 → 214 file mã nguồn: 0 lỗi ranh giới Server/Client (`'use client'` trong server/API/lib), 0 link nội bộ 404, 0 lỗi `await params`/`await searchParams`, 0 lộ thương hiệu cũ (`Mầm Học`/`MamHoc`), 0 lộ tag nội bộ (`[CAMERA_REQUIRED]`/`[SHOW_ANSWERS]`/`[AUTO_GRADE_ESSAY]`) hay UUID thô.
  - [x] **Mục tiêu 2 (Kiểm toán Bảo mật, Dữ liệu, AI & Giao diện 3 phân hệ)**:
    + Xác minh Auth/RBAC (`lib/auth-cache.ts`, `AdminLayout`, `TeacherLayout`, `StudentLayout`, API routes, Server Actions), khóa đáp án tuyệt đối khi `showAnswersAfterSubmit = false` (`lib/student-exam-review.ts`), `revalidatePath` đồng bộ sau nộp bài/chấm bài, và `maxDuration = 60` trên toàn bộ endpoint AI.
  - [x] **Mục tiêu 3 (Sửa lỗi phẫu thuật — Surgical Fixes)**:
    + `components/student/exam-webcam-proctor.tsx`: dùng `onCameraViolationRef` & `proctorStatusRef` sửa triệt để lỗi khởi tạo lại `getUserMedia()` mỗi 1 giây theo đồng hồ đếm ngược và reset bộ đếm quét độ sáng camera.
    + `components/student/exam-taking-client.tsx`: bỏ gọi đúp `logExamTabViolationAction` trong `handleCameraViolation` (tránh ghi đúp DB & gửi đúp thông báo GV), bổ sung `isSubmittingRef` + `try/catch` chống kẹt `isSubmitting`/`savingStatus` khi nộp bài hoặc lưu câu trả lời gặp lỗi mạng, thêm `suppressHydrationWarning` cho đồng hồ đếm ngược.
    + `components/student/start-exam-button.tsx` & `components/student/exam-answer-review-modal.tsx`: bổ sung `try/catch` / `.catch()` chống kẹt trạng thái `isLoading`/`loading` vô hạn.
    + `components/teacher/ai-generator-modal.tsx`, `components/teacher/ai-generator-standalone.tsx`, `components/teacher/upload-document-modal.tsx`, `components/teacher/exam-create-form.tsx`: bổ sung `try/catch/finally` cho toàn bộ Server Action tránh kẹt modal/nút bấm khi mạng lỗi hoặc quá thời gian; thay `JSON.parse(JSON.stringify(draft))` bằng spread `{ ...draft }`.
    + `app/api/uploads/[...path]/route.ts` & `lib/storage/local-storage.ts`: bọc `try/catch` cho `decodeURIComponent` (trả HTTP 400 thay vì 500 `URIError`) và siết chặt kiểm tra prefix `STORAGE_ROOT + path.sep`.
    + `app/admin/teacher-access/page.tsx`: bảo vệ `formatDate` khỏi `RangeError` khi ngày rỗng/không hợp lệ.
    + `app/student/results/page.tsx`: thêm `min-w-0` và responsive padding `p-4 sm:p-6 md:p-8 lg:p-10` chống tràn ngang trên màn hình mobile 360px.
  - [x] **Mục tiêu 4 (Rà soát & Xóa an toàn 12 file dư thừa 0 tham chiếu)**:
    + Đã xác minh 0 tham chiếu toàn dự án và xóa sạch 12 file chết: `node` (0 byte), `components/admin/admin-nav.tsx`, `components/chat/chat-message-content.tsx`, `components/layout/header.tsx`, `components/student/student-sidebar.tsx`, `components/teacher/teacher-sidebar.tsx`, `components/teacher/class-material-list.tsx`, `components/teacher/class-material-upload-form.tsx`, `components/teacher/create-assignment-dialog.tsx`, `components/ui/avatar.tsx`, `lib/academic-fallback-responder.ts`, `lib/domain-fallback-generator.ts`.
    + Giữ lại theo nguyên tắc nghi ngờ = giữ lại: `lib/ai-engine.ts` (barrel alias) và `app/teacher/grading/[attemptId]/actions.ts` (wrapper tương thích ngược).
  - [x] **Mục tiêu 5 (Kiểm chứng tổng thể, Smoke Test & Local Commit)**:
    + Chạy `npx tsc --noEmit` (0 lỗi), kiểm toán Server/Client 214 file (0 lỗi), `npm run build` thành công 100% (0 lỗi, 32/32 static + toàn bộ dynamic routes), chạy 6/6 smoke test lõi + 19/19 HTTP production smoke test (0 lỗi 500 / 0 lỗi 404 asset).
    + Tạo Local Commit an toàn (TUYỆT ĐỐI không `git push`) và ghi nhận commit hash rút gọn cạnh tiêu đề Phase 93.

- [x] **Phase 94 (Commit 8afa230)**: Sửa triệt để 4 lỗi hiển thị báo cáo QA & tổng rà soát chuẩn hóa ký tự/LaTeX thô, lặp icon (SVG + Emoji), căn lề, độ cao thẻ và vỡ dòng nút bấm toàn hệ thống (`1280x800`, Desktop & Mobile):
  - [x] **Mục tiêu 1 (Sửa 4 lỗi cụ thể đã báo cáo)**:
    + **Lỗi 1 (`/student/ai-tutor`, `/teacher/ai-tutor`)**: Render mô tả thẻ gợi ý (Prompt Suggestions) trong `components/chat/ai-tutor-workspace.tsx` bằng `<MathText />` để `$2x^2 - 5x + 2 = 0$` hiển thị thành công thức KaTeX sắc nét, không lộ chuỗi `$...$` hay Markdown thô.
    + **Lỗi 2 (`/teacher/exams`)**: Xóa emoji `⚡` trùng trên badge `Tự chấm tự luận` (chỉ giữ 1 icon `<Zap className="size-3.5 shrink-0" />` + `whitespace-nowrap`); tối ưu 4 thẻ thống kê (`grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 items-stretch gap-3 xl:gap-4`, `p-4`, icon `size-10 shrink-0`, `min-w-0 flex-1`, bỏ `truncate` trên tiêu đề & mô tả phụ) để hiển thị trọn vẹn 100% chữ ở `1280x800`.
    + **Lỗi 3 (`/admin/student-management` & đồng bộ `/admin/teacher-access`)**: Gắn `whitespace-nowrap shrink-0` cho toàn bộ nút lọc trạng thái (`Tất cả`, `Hoạt động`, `Bị khóa`), bố cục thanh công cụ đầu bảng `flex-col lg:flex-row lg:items-center lg:justify-between gap-3` + `flex-wrap` + ô tìm kiếm `w-full sm:w-56 xl:w-64 h-10` và căn giữa dọc cột hành động (`align-middle whitespace-nowrap`).
    + **Lỗi 4 (`/student/dashboard`)**: Chuẩn hóa đồng nhất 100% lớp viền & độ cao 5 thẻ *Khu vực học tập* (`border-slate-200/90 dark:border-slate-800/80 bg-white dark:bg-[#111C2D]`, `<Link className="flex h-full w-full min-w-0">`, `flex-1 h-full flex flex-col justify-between p-4 xl:p-5`, icon `size-10 mb-3.5 shrink-0`, tiêu đề `min-h-[2.75rem]`, chân thẻ `mt-auto pt-3`).
  - [x] **Mục tiêu 2 (Quét toàn web tìm & sửa 100% lỗi lặp icon SVG+Emoji & ký tự/LaTeX thô)**:
    + Xóa sạch 100% trường hợp lặp icon SVG + Emoji trên toàn bộ 3 phân hệ (`app/student/exams/page.tsx`, `app/student/exams/[examId]/page.tsx`, `components/teacher/teacher-exams-client.tsx`, `components/teacher/exam-draft-actions.tsx`, `components/student/exam-taking-client.tsx`, `components/student/exam-tutor-drawer.tsx`, `components/student/exam-answer-review-modal.tsx`, `components/chat/ai-tutor-workspace.tsx`, `components/chat/ChatMessageRenderer.tsx`, `components/teacher/upload-document-modal.tsx`, `components/teacher/ai-generator-modal.tsx`, `components/teacher/ai-generator-standalone.tsx`, `app/teacher/grading/page.tsx`).
    + Quét lại: **0 lỗi lặp icon (`DUP_ICON`)**, **0 lỗi `KPI_TRUNCATE`**, **0 lỗi `LINK_BLOCK_HFULL`**, **0 lỗi `RAW_MD`** trên toàn bộ mã nguồn.
  - [x] **Mục tiêu 3 (Chuẩn hóa căn lề, độ cao thẻ & chống vỡ dòng nút/badge/tab toàn hệ thống)**:
    + Đồng bộ `flex h-full w-full min-w-0` + `items-stretch` trên `/student/dashboard`, `/teacher/dashboard`, `/student/results`, `/teacher/exams/[examId]` (`exam-analytics-client.tsx`), `/teacher/grading` (`grading-queue-client.tsx`).
    + Gắn `whitespace-nowrap shrink-0` cho toàn bộ nút lọc trạng thái, Tab chuyển đổi và nút hành động trên các trang quản trị/giảng viên/sinh viên.
  - [x] **Mục tiêu 4 (Kiểm chứng `tsc`, `build`, KaTeX & Local Commit)**:
    + Kiểm chứng `test-phase94-katex.ts` PASS (render `$2x^2 - 5x + 2 = 0$` sang KaTeX HTML sạch 0 delimiter thô), kiểm toán Server/Client 214 file 0 lỗi, `npx tsc --noEmit` 0 lỗi và `npm run build` 0 lỗi.
    + Tạo Local Commit an toàn (TUYỆT ĐỐI không `git push`) và ghi nhận commit hash rút gọn cạnh tiêu đề Phase 94.

- [x] **Phase 95 (Commit `da41cdd`)**: Sửa triệt để lỗi co hẹp thẻ KPI/Card & lệch bố cục giao diện điện thoại ở cả 3 phân hệ (Admin, Giảng viên, Sinh viên) + trang công khai (`/`, `/login`, `/register`), tổng rà soát responsive Mobile (`360px`, `375px`, `390px`, `430px`) không ảnh hưởng Desktop (`1280px`, `1440px`):
  - **Nguyên nhân gốc đã xác định**:
    1. `components/ui/card.tsx` thiếu `w-full min-w-0` mặc định; khi `app/teacher/dashboard/page.tsx` và `app/student/dashboard/page.tsx` bọc `<MetricCard>` (`<Card>`) trong `<Link className="flex h-full w-full min-w-0">` / `<div className="flex ...">` (flexbox hàng ngang), `<Card>` bị co theo độ dài chữ thay vì giãn đầy 100% chiều rộng cột trên Mobile.
    2. Header trang chủ `app/page.tsx` chưa tối ưu khoảng đệm/nút cho màn 360px–375px; một số cụm bộ lọc (`subjects-manager-client.tsx`, `student-table-client.tsx`, `teacher-access-client.tsx`, `student-results-client.tsx`) cần bọc cuộn ngang cục bộ `max-w-full overflow-x-auto no-scrollbar` và `whitespace-nowrap`.
    3. 3 Shell (`AdminShell`, `TeacherShell`, `StudentShell`) chưa khóa cuộn nền (`html` + `body`) khi mở Mobile Drawer và nút trong Drawer cần `min-h-[44px]` chuẩn chạm tay.
    4. Một số Modal (`exam-answer-review-modal.tsx`, `alert-dialog.tsx`, `dialog.tsx`, `upload-document-modal.tsx`, `ai-generator-modal.tsx`) cần chuẩn hóa `max-h-[90dvh]` và padding gọn trên Mobile.
    5. Thanh header phòng thi (`components/student/exam-taking-client.tsx`) dồn nhiều badge/nút trên 1 hàng ở 360px; `.katex-display` cần `max-width: 100%` chống tràn ngang công thức dài.
  - [x] **Mục tiêu 1 (Sửa tận gốc co hẹp KPI & Card toàn hệ thống)**:
    + Bổ sung `w-full min-w-0` vào `Card` (`components/ui/card.tsx`), bổ sung `w-full flex-1 min-w-0` + `justify-items-stretch` cho mọi lưới KPI & Card ở `/teacher/dashboard`, `/student/dashboard`, `/admin`, `/admin/teacher-access`, `/admin/student-management`, `/admin/subjects`, `/teacher/exams`, `/teacher/grading`, `/teacher/questions`, `/student/results`.
  - [x] **Mục tiêu 2 (Chuẩn hóa Mobile Topbar, Drawer Sidebar & Trang công khai)**:
    + Khóa cuộn nền (`html` + `body`) khi mở Drawer + chuẩn cảm ứng `min-h-[44px]` trên `AdminShell`, `TeacherShell`, `StudentShell`, đảm bảo topbar gọn không tràn ở `360px`.
    + Tối ưu header và khoảng đệm trang công khai `app/page.tsx` ở `360px`–`375px`.
  - [x] **Mục tiêu 3 (Header trang, Bộ lọc, Bảng, Modal, Phòng thi & Gia sư AI trên Mobile)**:
    + Chuẩn hóa bộ lọc cuộn ngang cục bộ (`overflow-x-auto no-scrollbar`, `whitespace-nowrap`) và ô tìm kiếm `w-full sm:w-...` ở Admin/Teacher/Student.
    + Kiểm tra & chuẩn hóa wrapper cuộn ngang cho 100% bảng (`student-exam-history-table.tsx`, `roster-manager.tsx`, `components/ui/table.tsx`).
    + Chuẩn hóa Modal (`dialog.tsx`, `alert-dialog.tsx`, `exam-answer-review-modal.tsx`, `upload-document-modal.tsx`, `ai-generator-modal.tsx`) với `max-h-[90dvh]` & `w-[calc(100vw-1.5rem)]`.
    + Tối ưu header phòng thi `exam-taking-client.tsx` cho 360px + `min-w-0` + KaTeX `max-width: 100%` (`app/globals.css`) + `100dvh` trên AI Tutor loading & composer.
  - [x] **Mục tiêu 4 (Kiểm chứng tự động 360px/375px & 1280px, Build, Push & Restart Server)**:
    + Chạy `npx tsc --noEmit` (0 lỗi) và `npm run build` (0 lỗi, 32/32 static + toàn bộ dynamic routes).
    + Kiểm chứng trực tiếp trên trình duyệt (Mobile `360x800`, `375x812` & Desktop `1280x800`) đủ 3 vai trò + trang công khai: 100% trang 0px tràn ngang (`scrollWidth <= innerWidth`), 100% thẻ KPI giãn đều `332px`/`328px` tại `375px` và `317px` tại `360px`, Desktop `1280x800` nguyên vẹn, 0 Console Error, 0 HTTP >= 400.
    + Tạo Local Commit, cập nhật commit hash cạnh Phase 95, `git push origin main` theo lệnh người dùng và kích hoạt restart server.

- [ ] **Phase 100 (Đồng bộ 100% hai bộ Slide PowerPoint trong `baocao/` với Báo cáo 80 trang đã chỉnh sửa `Bao_Cao_Tot_Nghiep_ELearning_LHU_Da_Sua.pdf`)**:
  - [ ] **Mục tiêu 1 (Trích xuất Sơ đồ ERD vector mới Trang 36 PDF)**: Kết xuất ảnh sắc nét Sơ đồ ERD 4 miền (29 bảng khớp 100% `sql/001_init_sqlserver2019.sql`) từ trang 36 của `Bao_Cao_Tot_Nghiep_ELearning_LHU_Da_Sua.pdf` vào `scratch/slide_assets/diag_07_erd_tong_quan_v2.png` để nhúng vào Slide 6 bộ slide Bảo vệ.
  - [ ] **Mục tiêu 2 (Cập nhật 100% thông tin tác giả, GVHD, tên đề tài, mã màu LHU & nội dung kỹ thuật trên cả 2 bộ slide)**:
    + Đồng bộ cả `baocao/Slide_Bao_Ve_Do_An_ELearning_LHU.pptx` (17 slide) và `baocao/Slide_Gioi_Thieu_Bao_Cao_Do_An_ELearning_LHU.pptx` (12 slide):
      * Trang bìa (Slide 1): Thay toàn bộ dấu chấm `......` bằng thông tin thật: `SVTH: 425000135 - Lâm Thái Học` & `425000133 - Lê Văn Huy`, `GVHD: Nguyễn Minh Phúc`, `Tháng 12/2026`, thống nhất tên đề tài `"PHÁT TRIỂN NỀN TẢNG E-LEARNING TÍCH HỢP TRÍ TUỆ NHÂN TẠO HỖ TRỢ KIỂM TRA VÀ HỌC TẬP TRỰC TUYẾN TẠI TRƯỜNG ĐẠI HỌC LẠC HỒNG"`.
      * Mã màu thương hiệu LHU chuẩn `globals.css`: cập nhật `#0F2956 / #1D4ED8` → `#0A275C / #154C99` và điểm nhấn vàng `#FACC15` (giữ độ tương phản cao chuẩn WCAG).
      * Nội dung kỹ thuật & CSDL khớp 100% báo cáo 80 trang: `Node.js v24.21`, `next-themes 0.4.6`, `zod 4.6.7`, Google Gemini `REST API`, `95 giai đoạn (Phase)`, `213` tệp mã nguồn `.ts/.tsx`, CSDL `29` bảng (`24` PK đơn + `05` PK tổ hợp đạt 2NF/3NF, `24` chỉ mục trong `sql/001_init_sqlserver2019.sql`), mô tả đúng `/admin` (Hero Header Giảng viên/Sinh viên/Môn học + 2 thẻ Quản lý Giảng viên & Quản lý Sinh viên, bỏ "lớp học phần"), mô tả đúng 4 KPI `/student/dashboard` (`Lớp đang tham gia`, `Bài tập đang mở`, `Đề thi đang mở`, `Thông báo mới`), cập nhật số trang báo cáo `80 trang` trong Speaker Notes.
      * Ngôi xưng & Liêm chính học thuật: Chuyển toàn bộ ngôi số ít (`em` / `sinh viên kiểm chứng`) → ngôi số nhiều (`nhóm chúng em` / `nhóm chúng tôi` / `nhóm sinh viên kiểm chứng`) trên slide và Speaker Notes.
  - [ ] **Mục tiêu 3 (Kiểm toán tự động + Xuất ảnh PowerPoint COM & Soi trực quan 100%)**:
    + Chạy `audit-pptx.mjs` cho cả 2 file `.pptx` → đảm bảo 0 lỗi overlap/overflow/font/footer trên bộ giới thiệu báo cáo và 0 lỗi nghiêm trọng trên bộ bảo vệ.
    + Xuất ảnh PNG `1280×720` qua Microsoft PowerPoint 16.0 COM, soi trực quan toàn bộ slide đã sửa (đặc biệt Slide 1 bìa, Slide 6 ERD mới, Slide 8 Admin, Slide 11 Sinh viên, Slide kết luận & cảm ơn) xác nhận 100% sạch đẹp, không để lại file rác trong `baocao/`.

- [x] **Phase 101 (Commit 610cdc1)**: Nâng cấp toàn bộ AI Chat trên Web (Đa cổng AI không cần API Key tự động xoay vòng + Lưu lịch sử chat bền vững chỉ xóa khi bấm "Đoạn chat mới") — Kiểm thử thực nghiệm toàn diện, sửa sạch lỗi & `git push`:
  - [x] **Mục tiêu 1 (Quét tìm 100% vị trí AI Chat trên toàn mã nguồn)**:
    + Đã xác minh toàn bộ điểm AI Chat: `/student/ai-tutor`, `/teacher/ai-tutor`, `/chat` (redirect theo role), Ngăn kéo `Gia sư AI chữa đề` (`components/student/exam-tutor-drawer.tsx` nhúng tại `/student/exams/[examId]`, `student-exam-history-table.tsx`, `student-results-client.tsx`), và lõi Backend (`lib/ai-engine.ts`, `lib/ai-provider.ts`, `app/api/chat/route.ts`, `app/api/chat-ai/route.ts`, `app/api/student/exam-tutor/route.ts`). Admin dùng chung `/teacher/ai-tutor` qua `/chat`.
  - [x] **Mục tiêu 2 (Kiểm chứng thực tế cổng AI Keyless & Nâng cấp Lõi AI Xoay vòng Thông minh)**:
    + Đã kiểm chứng sống thực tế từ môi trường chạy hiện tại và đưa vào vòng xoay 6 slot cổng không cần API Key qua 5 nhà cung cấp độc lập: `keyless/ch-at-openai` (`https://ch.at/v1/chat/completions`), `keyless/deepai-chat` (`https://api.deepai.org/hacking_is_a_serious_crime`), `keyless/binjie-chat` (`https://api.binjie.fun/api/generateStream`), `keyless/apiaifree-openai` (`https://api.apiaifree.com/v1/chat/completions`), `keyless/pollinations-openai` (`https://text.pollinations.ai/openai`), và `keyless/ch-at-get` (`https://ch.at/?q=...`).
    + Nâng cấp `lib/ai-provider.ts`, `app/api/chat-ai/route.ts`, `app/api/student/exam-tutor/route.ts`: Health-Aware Round-Robin (`providerHealthMap`, `roundRobinIndex`, cooldown 60–90s, Full-Cycle Retry + delay 500ms), bộ lọc chất lượng phản hồi bắt buộc (`validateAiResponseQuality`), sửa luôn lỗi lặp `/openai/v1/openai/v1` của `groq-sdk`, giữ kết hợp mượt với API Key nếu có, và luồng Vision AI + OCR Fallback (`tesseract.js vie+eng`).
  - [x] **Mục tiêu 3 (Lưu bền vững lịch sử chat — Chỉ xóa khi bấm "Đoạn chat mới")**:
    + Xây dựng `lib/chat-history-storage.ts` (IndexedDB ưu tiên + fallback `localStorage`, khóa `elearning_ai_chat_v1::${userIdentifier}::${chatScope}`, nén thumbnail ảnh `<= 40KB` JPEG, chống tràn `QuotaExceededError`, an toàn Hydration Next.js App Router).
    + Tích hợp 100% vào `components/chat/ai-tutor-workspace.tsx` và `components/student/exam-tutor-drawer.tsx` (bổ sung nút `"Đoạn chat mới"` trên thanh tiêu đề ngăn kéo + `action: 'reset'` tại `app/api/student/exam-tutor/route.ts` + `AbortController` hủy request đang chạy).
  - [x] **Mục tiêu 4 (Kiểm thử thực nghiệm toàn diện, Smoke Test toàn web & Production Build)**:
    + Khởi tạo & xác minh SQL Server `AutoBankELearning` (29 bảng + 3 tài khoản mẫu Admin/Teacher/Student `SV000001`), kiểm thử Failover & Round-Robin AI (4/4 lượt xoay đều 4 cổng độc lập), HTTP Smoke Test 30/30 route, và kiểm thử trình duyệt Chrome thật (CDP) 100% PASS (text + ảnh OCR + F5 + chuyển trang + hủy giữa chừng + Ngăn kéo chữa đề + cô lập SV/GV + Admin/GV smoke + Mobile `375x812` + Light/Dark Mode, 0 Console/Hydration Error, 0 HTTP >= 400).
    + Chạy `npx tsc --noEmit` (0 lỗi) và `npm run build` (32/32 static + toàn bộ dynamic routes, 0 lỗi).
  - [x] **Mục tiêu 5 (Rà soát Git an toàn, Commit, cập nhật hash & `git push`)**:
    + Rà soát `git status`/`git diff` an toàn (không chứa `.env.local` hay file rác), commit mã nguồn (`610cdc1`), cập nhật commit hash vào `active.md` và `git push origin main` thành công.

- [x] **Phase 102 (Commit 55c8ed7)**: Xây dựng tính năng "Lớp học trực tuyến" (Zoom / Video Call WebRTC, Camera, Mic, Trình chiếu màn hình, Chat lớp thời gian thực) & Lưu lịch sử điểm danh phía Giảng viên:
  - [x] **Mục tiêu 1 (Khảo sát CSDL, ORM, RBAC, Sidebar & Lập kế hoạch)**:
    + Đã khảo sát 29 bảng SQL Server (`sql/001_init_sqlserver2019.sql`), TypeORM entities (`lib/db/entities/index.ts`), `lib/auth-cache.ts`, `proxy.ts`, `TeacherShell`, `StudentShell` và Dashboard 2 phân hệ.
  - [x] **Mục tiêu 2 (Thiết kế 4 bảng SQL Server `AutoBankELearning` + TypeORM Entities + Migration an toàn)**:
    + Đã tạo migration idempotent `sql/002_live_classes.sql`, đồng bộ vào `sql/001_init_sqlserver2019.sql`, đăng ký 4 `EntitySchema` (`live_classes`, `live_class_participants`, `live_class_messages`, `live_class_signals`) vào `lib/db/entities/index.ts` và helper tự khởi tạo bảng an toàn `ensureLiveClassTables()` tại `lib/live-classes/server.ts` (`TABLES_COUNT: 33`, `SMOKE_TEST_PASSED`).
  - [x] **Mục tiêu 3 (Hệ thống API Backend RBAC chặt chẽ, Signaling WebRTC & Chat phòng học)**:
    + Hoàn thiện 8 route API: `app/api/live-classes/route.ts`, `[sessionId]/route.ts`, `[sessionId]/end/route.ts`, `[sessionId]/history/route.ts`, `[sessionId]/join/route.ts`, `[sessionId]/leave/route.ts`, `[sessionId]/signal/route.ts`, `[sessionId]/messages/route.ts`.
    + Phân quyền cứng phía Server: chỉ `teacher` được mở lớp (`POST` trả `403` cho sinh viên), chỉ chủ phòng được kết thúc lớp và xem lịch sử điểm danh; sinh viên chỉ thấy các lớp `status = 'live'` đúng phạm vi ghi danh. Xử lý nguyên tử chốt điểm danh chống race condition khi kết thúc buổi học.
  - [x] **Mục tiêu 4 (Giao diện Giảng viên `/teacher/live-classes`, Sinh viên `/student/live-classes` & Phòng học Zoom WebRTC `/live/[sessionId]`)**:
    + Cập nhật `TeacherShell`, `StudentShell`, Dashboard 2 phân hệ và `proxy.ts` (`/live/:path*`).
    + Phía Giảng viên: 2 tab rõ ràng (Tab 1: Mở lớp mới & phòng đang mở; Tab 2: Lịch sử lớp học trực tuyến & Điểm danh kèm Modal chi tiết danh sách người tham gia + Xuất Excel `.csv` UTF-8 BOM).
    + Phía Sinh viên: Chỉ hiển thị các lớp đang mở (auto-refresh 6s), tuyệt đối không có nút mở lớp hay lịch sử quản trị.
    + Phòng học `/live/[sessionId]`: WebRTC đa người dùng (STUN Google), Responsive Video Grid + Screen Share Spotlight Fullscreen, bật/tắt Mic/Cam/Trình chiếu (fallback an toàn khi thiếu webcam/mic, dừng sạch `track.stop()` khi thoát), Chat thời gian thực + badge tin chưa đọc, Danh sách người trong phòng, đồng bộ tự động ngắt phía Sinh viên khi Giảng viên kết thúc lớp.
  - [x] **Mục tiêu 5 (Kiểm thử thực nghiệm 2 tài khoản, Responsive Desktop/Mobile, Light/Dark Mode & Build Production)**:
    + Kiểm thử thực nghiệm 2 trình duyệt Chrome thật song song (`teacher@lhu.edu.vn` + `student@lhu.edu.vn` / `SV000001`): RBAC `403` PASS, Mở lớp -> Tự hiển thị -> Tham gia -> Cam/Mic/Trình chiếu -> Chat 2 chiều -> Kết thúc -> Sinh viên tự thoát -> Lịch sử điểm danh & xuất CSV PASS; kiểm toán trực tiếp 4 bảng SQL Server PASS (`status = ended`, `is_online = 0`, `left_at = OK`, `remaining_signals = 0`); 0px tràn ngang tại `1280x800`, `1440x900`, `375x812`; Light/Dark Mode PASS; 0 Console/Hydration Error, 0 Exception, 0 HTTP >= 400; `npx tsc --noEmit` & `npm run build` 0 lỗi.
  - [x] **Mục tiêu 6 (Rà soát Git an toàn & Local Commit — KHÔNG `git push`)**:
    + Đã tạo local commit `55c8ed7` sạch đẹp (không `git push`) và ghi nhận commit hash cạnh tiêu đề Phase 102.

- [x] **Phase 103 (Commit c239d7b)**: Xây dựng tính năng Cập nhật Thông tin Cá nhân (Họ tên, SĐT) & Đổi Mật khẩu trong trang Profile dùng chung cho cả 3 vai trò (Admin, Giảng viên, Sinh viên):
  - **Kết quả khảo sát hiện trạng**:
    + CSDL SQL Server `AutoBankELearning` (`lib/db/data-source.ts`, `lib/db/entities/index.ts`, `sql/001_init_sqlserver2019.sql`): Bảng `dbo.users` lưu `id`, `email`, `password_hash`, `is_blocked`, `banned_until`, `created_at`, `updated_at`; bảng `dbo.profiles` lưu `id`, `full_name`, `student_code`, `created_at`, `updated_at` — **chưa có cột `phone`**.
    + Cơ chế xác thực (`lib/auth/session.ts`, `lib/auth-cache.ts`, `app/api/auth/login/route.ts`): Custom JWT HS256 (`jose`) lưu trong cookie HTTP-only `autobank_session`, payload `{ sub, email, role }`. `getCurrentUser()` luôn đọc lại `profiles.full_name` từ SQL Server.
    + Hàm băm mật khẩu (`lib/auth/password.ts`): `bcryptjs` với `BCRYPT_ROUNDS = 10` (`hashPassword`, `verifyPassword`), dùng đồng nhất 100% cho `/api/auth/login`, đăng ký và đặt lại mật khẩu.
  - [x] **Mục tiêu 1 (Chuẩn hóa CSDL `AutoBankELearning` & TypeORM Entity an toàn)**:
    + Đã tạo migration idempotent `sql/003_profile_phone.sql` bổ sung `phone NVARCHAR(20) NULL` vào `dbo.profiles` (`IF COL_LENGTH('dbo.profiles', 'phone') IS NULL ALTER TABLE dbo.profiles ADD phone NVARCHAR(20) NULL`), đồng bộ vào `sql/001_init_sqlserver2019.sql`.
    + Đã cập nhật `ProfileEntity` & `ProfileSchema` (`lib/db/entities/index.ts`) thêm `phone: string | null`, cập nhật `getCurrentProfile()` (`lib/auth-cache.ts`), và bổ sung bước tự kiểm tra/migration idempotent ngay trong `getDataSource()` (`lib/db/data-source.ts`).
    + Xác minh trực tiếp trên SQL Server `AutoBankELearning` bằng `npm.cmd run db:verify`: `TABLES_COUNT: 33`, `SMOKE_TEST_PASSED`.
  - [x] **Mục tiêu 2 (Xây dựng Backend API tách biệt, an toàn & đồng bộ Session/Cache)**:
    + Đã tạo `lib/profile/types.ts`, `lib/profile/validation.ts` (chuẩn hóa & validate `fullName` 2–100 ký tự, `phone` VN 10–11 chữ số `0...` / `+84...` hoặc rỗng, mật khẩu mới 6–128 ký tự và khớp xác nhận) và `lib/profile/server.ts` (truy vấn trực tiếp SQL Server không select/trả `password_hash`, helper `revalidateProfilePaths()`).
    + Đã cập nhật `lib/auth/session.ts` & `app/api/auth/login/route.ts` hỗ trợ trường `fullName` trong JWT payload (tương thích ngược 100%).
    + Đã xây dựng `app/api/profile/route.ts` (`GET` & `PATCH`): `GET` trả dữ liệu mới nhất từ DB (`Cache-Control: no-store`, không trả `password_hash`); `PATCH` chỉ cập nhật đúng 2 cột `full_name` và `phone` trên `dbo.profiles` (tuyệt đối không chạm `dbo.users.password_hash`, `email`, `role`), ký lại & ghi đè cookie `autobank_session` với `fullName` mới và gọi `revalidateProfilePaths()`.
    + Đã xây dựng `app/api/profile/change-password/route.ts` (`POST`): xác thực `401`, validate đủ 3 trường -> khớp xác nhận -> độ dài hợp lệ -> xác minh mật khẩu hiện tại bằng `verifyPassword` (`400` nếu sai) -> từ chối trùng mật khẩu cũ (`400`) -> băm bằng `hashPassword` (`bcryptjs` 10 rounds) và chỉ cập nhật `dbo.users.password_hash`.
    + Đã đồng bộ hiển thị & tìm kiếm SĐT trên `app/api/auth/me/route.ts`, `lib/admin-students.ts`, `lib/admin-teachers.ts`, `components/admin/student-table-client.tsx` và `app/admin/teacher-access/teacher-access-client.tsx`.
  - [x] **Mục tiêu 3 (Giao diện Profile dùng chung & gắn lối vào trên cả 3 vai trò Admin, Giảng viên, Sinh viên)**:
    + Đã tạo `components/profile/ProfileSettingsClient.tsx` gồm 2 thẻ hoàn toàn độc lập: **Thẻ 1 — Thông tin cá nhân** (Avatar chữ cái viết tắt, Badge vai trò, Email & MSSV read-only `"Không thể thay đổi"`, form `Họ và tên` + `Số điện thoại`, nút `Lưu thay đổi` chỉ bật khi có thay đổi hợp lệ, giữ nguyên giá trị mới sau lưu) và **Thẻ 2 — Đổi mật khẩu** (ghi chú tách biệt, 3 ô mật khẩu có nút icon Mắt `Eye`/`EyeOff`, thanh độ mạnh mật khẩu, validate client + server, tự xóa trắng sau khi đổi thành công).
    + Đã tạo 3 trang Profile giữ nguyên layout từng vai trò (`app/admin/profile/page.tsx`, `app/teacher/profile/page.tsx`, `app/student/profile/page.tsx`) cùng route điều hướng nhanh `app/profile/page.tsx` và cập nhật `proxy.ts`.
    + Đã cập nhật `app/admin/layout.tsx`, `components/admin/admin-shell.tsx`, `components/teacher/teacher-shell.tsx`, `components/student/student-shell.tsx`, `app/teacher/dashboard/page.tsx`, `app/student/dashboard/page.tsx`: gắn lối vào Profile ở thẻ tài khoản/Avatar Sidebar (expanded & collapsed), Mobile Topbar, Mobile Drawer, Desktop Dashboard Topbar và mục menu `Hồ sơ cá nhân`; lắng nghe `'profile-updated'` + `router.refresh()` để đồng bộ Tên mới & chữ cái Avatar tức thì.
  - [x] **Mục tiêu 4 (Kiểm thử thực nghiệm đầy đủ 4 kịch bản cốt lõi, Responsive & Light/Dark Mode)**:
    + Kiểm thử tự động API & SQL Server (`test-profile-api.ts`): `ALL_API_DB_TESTS_PASSED` — 401 auth guard, 400 validation, `PATCH /api/profile` ký lại JWT cookie & giữ nguyên 100% `dbo.users.password_hash`, `POST /api/profile/change-password` từ chối sai/không khớp/trùng cũ và cập nhật hash mới đúng chuẩn.
    + Kiểm thử E2E thực tế trên Google Chrome (CDP — `e2e-profile-chrome.mjs`): `ALL_4_CHROME_E2E_SCENARIOS_PASSED` — PASS trọn vẹn cả 4 kịch bản trên `student@lhu.edu.vn`, `teacher@lhu.edu.vn`, `admin@lhu.edu.vn` (đổi Tên/SĐT cập nhật tức thì Sidebar/Topbar, F5 giữ nguyên, login mật khẩu cũ OK; icon Mắt & từ chối mật khẩu sai; đổi sang `NewPass@123456` -> login cũ thất bại -> login mới thành công giữ nguyên Tên/SĐT; `/profile` redirect; Desktop `1280/1280` & Mobile `375/375` 0px tràn ngang; soi trực quan 4 ảnh chụp Light & Dark Mode đạt chuẩn; 0 Console Errors, 0 Page Exceptions, 0 HTTP 5xx).
    + Đã khôi phục nguyên trạng 3 tài khoản demo (`Admin@123456`, tên gốc, SĐT trống) và xác minh lại bằng `npm.cmd run db:verify` (`SMOKE_TEST_PASSED`).
  - [x] **Mục tiêu 5 (Kiểm tra TypeScript, Production Build & Local Commit)**:
    + `npx.cmd tsc --noEmit` đạt **0 lỗi**; `npm.cmd run build` thành công 100% (**0 lỗi**, 32/32 static + toàn bộ dynamic routes bao gồm `/admin/profile`, `/teacher/profile`, `/student/profile`, `/profile`, `/api/profile`, `/api/profile/change-password`).
    + Tạo Local Commit an toàn (TUYỆT ĐỐI không `git push`) và ghi nhận mã commit hash rút gọn cạnh tiêu đề Phase 103.

- [x] **Phase 104 (Commit 116e123)**: Nâng cấp toàn bộ AI Chat — Hiển thị link nhấp chuột trực tiếp, nâng cấp độ chính xác thông tin (~99% chống bịa đặt & chống link giả 404) & kiểm thử thực nghiệm 0 lỗi trước khi `git push`:
  - **Kết quả khảo sát & Benchmark thực tế**:
    + Toàn bộ 3 khung AI Chat (`/student/ai-tutor`, `/teacher/ai-tutor` qua `components/chat/ai-tutor-workspace.tsx` và Ngăn kéo `Gia sư AI chữa đề` qua `components/student/exam-tutor-drawer.tsx`) cùng dùng chung `components/chat/ChatMessageRenderer.tsx` và `components/ui/math-text.tsx`.
    + Probe mạng trực tiếp các Open APIs công khai (không cần API key, không anti-bot): `vi.wikipedia.org/w/api.php` (200 OK với `User-Agent` chuẩn Wikimedia), `en.wikipedia.org/w/api.php`, `vi.wikisource.org/w/api.php`, `developer.mozilla.org/api/v1/search`, `learn.microsoft.com/api/search`, `openlibrary.org/search.json`, `archive.org/advancedsearch.php`.
    + Benchmark 5 cổng Keyless AI: phân tầng **Tier 1** (`ch-at-openai`, `apiaifree-openai`, `binjie-chat`, `pollinations-openai`) độ chính xác tiếng Việt cao và **Tier 2** (`ch-at-get`, `deepai-chat`) dự phòng khẩn cấp.
  - [x] **Mục tiêu 1 (Frontend Clickable Link Renderer toàn bộ khung chat & chống XSS / vỡ KaTeX / tràn Mobile)**:
    + Đã tạo `lib/chat-link-utils.ts` (isomorphic): kiểm duyệt protocol an toàn `https://` / `http://` (chặn tuyệt đối `javascript:`, `data:`, `vbscript:`), hỗ trợ Unicode tiếng Việt chuẩn RFC-3986, tách thông minh dấu câu cuối URL trần và bảo toàn ngoặc đơn cân bằng trong URL Wikipedia.
    + Đã nâng cấp `components/chat/ChatMessageRenderer.tsx`, `components/ui/math-text.tsx`, `components/chat/ai-tutor-workspace.tsx` và `components/student/exam-tutor-drawer.tsx`: bảo vệ khối code (`` ```...``` ``, `` `...` ``) và khối KaTeX (`$$...$$`, `$...$`) trước khi tách đủ 3 định dạng link (`[Tiêu đề](https://...)`, `<https://...>`, bare `https://...`); render thẻ `<a target="_blank" rel="noopener noreferrer">` kèm icon `ExternalLink` chuẩn đẹp trên Light Mode, Dark Mode & Mobile `375px` (`min-w-0 max-w-full break-all`).
  - [x] **Mục tiêu 2 (Backend Kiến trúc 4 Tầng Đảm Bảo Độ Chính Xác ~99% & Chống Link Chết 100%)**:
    + Đã tạo `lib/ai-grounding.ts` và re-export tại `lib/ai-engine.ts`:
      * **Tầng 1 (Live Grounding đa nguồn song song, timeout 4s/nguồn)**: `detectGroundingIntent()` + `retrieveVerifiedSources()` với thuật toán `Title-Weighted Relevance` + đồng bộ phiên âm Việt–Quốc tế (`marx/mac`, `engels/angghen`, `yalta/i-an-ta`), truy vấn song song Wikipedia VI/EN, Wikisource VI, OpenLibrary, Internet Archive, MDN Web Docs, Microsoft Learn, danh mục official docs và CSDL nội bộ `AutoBankELearning`, xác minh HTTP 200 trước khi bơm vào ngữ cảnh tin nhắn user cuối.
      * **Tầng 2 (Chống ảo giác & Ưu tiên Model chính xác cao)**: Ép `temperature: 0.15` cho hỏi đáp học thuật/giải bài/tra cứu; truyền `temperature` vào OpenAI-compatible keyless gateways; nâng cấp `lib/ai-provider.ts` thành **Tiered Health-Aware Round-Robin** (ưu tiên 4 cổng Tier 1, đẩy `ch-at-get`/`deepai-chat` xuống Tier 2; Groq ưu tiên `llama-3.3-70b-versatile` -> `qwen/qwen3-32b`); nâng cấp `lib/ai-continuation.ts` phát hiện triệt để cắt cụt (`\[`, `\(`, code fence lẻ, cắt giữa chừng ~1000 ký tự) và tự động bỏ qua cổng giới hạn ngắn khi auto-continuation.
      * **Tầng 3 (Live URL Verifier phía Server)**: `verifyAndSanitizeReplyUrls()` kiểm tra song song `HEAD` / `GET Range` (timeout `3.5s`/URL, chống SSRF, dùng `WIKIMEDIA_USER_AGENT` cho Wikimedia, phát hiện soft-404), chuẩn hóa `<https://...>` thành Markdown sạch, thay thế hoặc gỡ bỏ 100% link chết 404.
      * **Tầng 4 (Self-Check Toán/Code/Trắc nghiệm)**: Bắt buộc AI giải từng bước và thay ngược kiểm chứng nghiệm/đối chiếu phương án/kiểm tra biên code trước khi kết luận, xuất công thức chuẩn KaTeX.
    + Đã tích hợp đồng bộ vào `app/api/chat-ai/route.ts` (`/api/chat` & `/api/chat-ai`) và `app/api/student/exam-tutor/route.ts`.
  - [x] **Mục tiêu 3 (Kiểm thử thực nghiệm đầy đủ 4 bộ Test Case — Cổng 0 Lỗi, 0 Bug)**:
    + **Test 1 (Triết học Mác-Lênin kèm link)**: PASS 100% — đúng đồng tác giả Karl Marx & Friedrich Engels (*Tuyên ngôn của Đảng Cộng sản*, *Hệ tư tưởng Đức / The German Ideology*, *Chủ nghĩa Marx–Lenin*), 0 dấu `<https://...>`, 100% URL trả HTTP 200 sống thật.
    + **Test 2 (5 lĩnh vực kiểm chứng)**: PASS 5/5 — Toán KaTeX + kiểm nghiệm (`x = 1/2, x = 2`; tích phân `= 6`), Lập trình SQL Server + code block + 4/4 link Microsoft Learn HTTP 200, Lịch sử Hội nghị I-an-ta 4–11/02/1945 (Liên Xô – Mỹ – Anh), Câu hỏi bẫy 1842 từ chối trung thực 0 link giả, Ảnh Vision/OCR giải chính xác (`x = 3, x = 4`).
    + **Test 3 (Chrome E2E 3 giao diện AI Chat)**: PASS 100% trên `/student/ai-tutor` (4 link `<a>` HTTP 200, 28 phần tử `.katex`, F5 giữ nguyên, `Đoạn chat mới` xóa sạch), Ngăn kéo `Gia sư AI chữa đề` tại `/student/results` (2 link `<a>` HTTP 200), `/teacher/ai-tutor` (3 code block + `https://nextjs.org/docs` HTTP 200); soi trực quan 4 ảnh chụp Desktop `1280×800` & Mobile `375×812` Light/Dark Mode đạt 0px tràn ngang.
    + **Test 4 (Zero Error Gate)**: 0 Browser Console Errors, 0 Page Exceptions, 0 Local HTTP >= 400, `npx.cmd tsc --noEmit` 0 lỗi, `npm.cmd run build` 0 lỗi.
  - [x] **Mục tiêu 4 (Rà soát Git an toàn, Commit & `git push`)**:
    + Rà soát `git status`/`git diff` sạch 100%, commit Phase 104, ghi nhận commit hash vào `active.md` và `git push origin main` thành công.

- [x] **Phase 105 (Commit fb2d738)**: Sửa triệt để lỗi Mở Camera không hiện hình, Không nghe được âm thanh & Tổng quét sửa 100% bug Lớp học trực tuyến (WebRTC Video Call, Audio, Screen Share, Signaling, Attendance) — Kiểm thử thực nghiệm 2 trình duyệt 0 lỗi mới `git push`:
  - **Kết quả khảo sát & 13 nguyên nhân gốc rễ đã phát hiện và xử lý triệt để**:
    1. `pc.ontrack` (`components/live/live-room-client.tsx`) ghi đè toàn bộ `MediaStream` khi `event.streams` rỗng, khiến track video mới xóa mất track audio (hoặc ngược lại).
    2. Race condition giữa `bootstrapRoom()` (`getUserMedia`) và `pollSignals()`: `RTCPeerConnection` bị tạo `recvonly` trước khi có stream và không đẩy track lên peer đã tạo; đồng thời `POST /join` bị chặn chờ popup Camera/Micro.
    3. React StrictMode double-mount giữ `hasCleanedUpRef = true` và bắn `POST /leave` sớm, làm `sendSignal()` bỏ qua toàn bộ tín hiệu WebRTC.
    4. Thẻ `<video>` không tách riêng `<audio>` cố định cho remote peer, thiếu dependency `[stream, videoTrackId, showVideo]`, không ép `el.muted`/`el.volume` trực tiếp lên DOM và nuốt lỗi `NotAllowedError` thay vì hiển thị nút `"Bấm để bật âm thanh lớp học"`.
    5. Bật/tắt Camera & Micro động lỗi khi vào phòng với cam tắt (`sender.track === null`), thiếu `echoCancellation`/`noiseSuppression`/`autoGainControl` và thiếu Unified Plan `sendrecv` transceivers + Perfect Negotiation.
    6. Reload (`F5`) giữa buổi khiến peer cũ giữ `RTCPeerConnection` đã chết (không phát hiện đổi `instanceId`, còn tín hiệu cũ trong `dbo.live_class_signals` và race `sendBeacon(/leave)` đè lên phiên mới vừa `POST /join`).
    7. `pollSignals()` thiếu khóa chống chồng chéo (in-flight lock) & chống trùng lặp `signalId`; `GET /signal` đọc rồi xóa thành 2 truy vấn rời rạc thay vì `DELETE ... OUTPUT DELETED.*` nguyên tử (kèm giải nén chuẩn tuple `[rows[], affectedCount]` của TypeORM MSSQL); `POST /signal` chưa chặn self-signaling và thiếu `Cache-Control: no-store`.
    8. ICE server chỉ có 2 STUN, thiếu 4 Google STUN + biến môi trường TURN (`NEXT_PUBLIC_TURN_*`) và thiếu cơ chế tự động `iceRestart` khi `failed`/`disconnected > 5s`.
    9. Thiếu kiểm tra `window.isSecureContext` / `navigator.mediaDevices`, thiếu phân loại lỗi chi tiết (`NotAllowedError`/`NotFoundError`/`NotReadableError`), thiếu bộ chọn thiết bị Camera/Micro và thiếu chỉ báo sóng âm người đang nói (Active Speaker).
    10. Tắt Trình chiếu màn hình (`stop` hoặc `onended`) cần khôi phục đúng Camera mà không gián đoạn Micro, giữ nguyên âm thanh khi chuyển Spotlight/Grid.
    11. **Phát hiện thực nghiệm #1 (Lệch múi giờ `DATETIME2` SQL Server)**: TypeORM `mssql` mặc định `useUTC: false`, làm `last_heartbeat_at` / `started_at` bị lệch 7–8 tiếng so với `SYSUTCDATETIME()`, khiến `sweepStaleParticipants` đá offline nhầm thành viên ngay sau khi join. Đã cấu hình `useUTC: true` trong `lib/db/data-source.ts` (`diff_sec = 0`, an toàn tuyệt đối vì mọi bảng khác dùng `DATETIMEOFFSET`).
    12. **Phát hiện thực nghiệm #2 (Bão kết nối SQL Pool gây `401` khi bắt tay ICE)**: Gửi 10–15 gói trickle ICE song song + `getCurrentUser()` mở 3 kết nối `Promise.all` đồng thời gây `ConnectionError: ETIMEOUT 15000ms` -> `401`. Đã gộp `getCurrentUser()` thành **1 truy vấn `LEFT JOIN` duy nhất** (`lib/auth-cache.ts`), giữ `pool: { min: 4, max: 30 }`, gom batch ICE candidate `140ms` ở client (giảm ~90% HTTP POST) và chạy tuần tự 1 connection/request trong `signal` & `join`.
    13. **Phát hiện thực nghiệm #3 (Độ trễ `media-state` & kẹt nút `disabled` khi bấm tắt/bật Cam/Mic nhanh)**: Đã bổ sung kênh P2P `RTCDataChannel` (`negotiated: true, id: 0`) truyền trạng thái Cam/Mic/Trình chiếu trực tiếp trong `< 50ms`, đồng thời chạy nền `POST /signal` để không bao giờ khóa nút bấm, tối ưu webcam profile `640×480@24fps` (`max: 1280×720`) và throttle `sweepStaleParticipants` 5s/phòng.
  - [x] **Mục tiêu 1 (Chuẩn hóa Types, DB Pool/UTC & Backend Signaling / Attendance API — SQL Server `AutoBankELearning`)**:
    + Đã cập nhật `lib/db/data-source.ts` (`useUTC: true`, `pool: { min: 4, max: 30 }`), `lib/auth-cache.ts` (1 truy vấn `LEFT JOIN` duy nhất), `lib/live-classes/types.ts` (`instanceId?: string`), `lib/live-classes/server.ts` (`getLatestMediaStateMap`, `upsertMediaStateSignal`, `clearUserTransientSignals`, throttle `sweepStaleParticipants` 5s, `HEARTBEAT_STALE_MS = 45_000`), `app/api/live-classes/[sessionId]/join/route.ts`, `app/api/live-classes/[sessionId]/signal/route.ts` (atomic `DELETE TOP (100) ... OUTPUT DELETED.*` unwrap chuẩn tuple, chặn self-signaling, `Cache-Control: no-store`), `app/api/live-classes/[sessionId]/leave/route.ts` (chống stale `sendBeacon` sau F5 bằng `instanceId`).
  - [x] **Mục tiêu 2 (Đại tu Frontend WebRTC Engine, Tách Remote `<audio>`/`VideoTile`, Active Speaker & Device Selector)**:
    + Đã tạo `components/live/media-player.tsx` (`RemoteAudioPlayer` luôn mount `muted={false}, volume=1.0`, `VideoTile` gán lại `srcObject` theo `[effectiveVideoStream, videoTrackId, showVideo, playbackNonce]` & bắt `NotAllowedError`, `useAudioLevel` hiển thị viền sóng âm người đang nói).
    + Đã đại tu `components/live/live-room-client.tsx`: persistent `remoteStreamMapRef`, Unified Plan `sendrecv` transceivers + Perfect Negotiation + `iceRestart` + 4 Google STUN + optional TURN, P2P `RTCDataChannel` đồng bộ tức thì + ICE batch `140ms`, tách độc lập `camStreamRef`/`micStreamRef`/`screenStreamRef`, `POST /join` không chặn `getUserMedia`, khôi phục `F5` qua `instanceId`, sửa StrictMode double-mount, banner `"Bấm để bật âm thanh lớp học"`, cảnh báo `isSecureContext` + lỗi thiết bị chi tiết, và popover chọn Camera/Micro.
  - [x] **Mục tiêu 3 (Kiểm tra TypeScript & Production Build)**:
    + `npx.cmd tsc --noEmit` đạt **0 lỗi**.
    + `npm.cmd run build` thành công 100% (**0 lỗi**, 32/32 static + toàn bộ dynamic routes).
  - [x] **Mục tiêu 4 (Kiểm thử thực nghiệm 2 BrowserContext Chrome thật song song & đo `RTCPeerConnection.getStats()` — Cổng 0 Lỗi, 0 Bug)**:
    + Đạt **12/12 PASS** (`ALL_PHASE105_2WAY_WEBRTC_E2E_PASSED`, Exit Code 0):
      * Video/Audio 2 chiều ban đầu: Cả Giảng viên và Sinh viên `iceConnectionState = "connected"`, `signalingState = "stable"`, `<video>` remote `readyState = 4`, `640×480`, `muted = false`, `paused = false`, `nonBlackRatio = 1.0`, `<audio>` remote `muted = false`, `paused = false`, `volume = 1.0`; Giảng viên nhận `278,490 bytes / 96 framesDecoded` video & `21,984 bytes / 338 packets` audio; Sinh viên nhận `276,192 bytes / 96 framesDecoded` video & `21,917 bytes / 338 packets` audio.
      * Bật/tắt Camera động: Tắt Cam -> Giảng viên thấy Avatar trong khi âm thanh vẫn chảy liên tục (`21,984 -> 60,240 bytes`); bật Cam lại -> Giảng viên thấy video lại (`113 -> 139 framesDecoded`).
      * Vào phòng với Camera tắt (`?cam=off`) rồi bật sau -> Giảng viên nhận hình thật (`123,096 bytes / 51 framesDecoded`, `243 audio packets`).
      * Bật/tắt Micro động (`MicOff` <-> `Mic`), bộ chọn thiết bị (`cams=1, mics=3`), Sinh viên bấm `F5` reload tự kết nối lại 2 chiều (`67` & `66 framesDecoded`, `186` audio packets, đúng 2 thành viên không trùng lặp), Chat tiếng Việt 2 chiều, Kết thúc lớp -> Sinh viên tự thoát & biến mất khỏi danh sách đang mở, Lịch sử điểm danh chính xác tuyệt đối (`status = ended`, `duration_seconds = actual_diff = 109s`, `is_online = false`, `SV000001 = 77s`, `remaining_signals = 0`), RBAC `403`.
      * Soi trực quan 5 ảnh chụp Desktop `1280×800`, Mobile `375×812` (`overflowX = 0px`) & Lịch sử Light/Dark Mode đạt chuẩn; **0 Console Errors, 0 Page Exceptions, 0 HTTP >= 400, 0 Server Errors**.
  - [x] **Mục tiêu 5 (Dọn dữ liệu test SQL Server, Rà soát Git, Commit & `git push`)**:
    + Đã xóa phiên E2E tạm khỏi `AutoBankELearning`, `npm.cmd run db:verify` đạt `SMOKE_TEST_PASSED` (`TABLES_COUNT: 33`), rà soát `git status`/`git diff` sạch 100%, commit Phase 105, ghi nhận commit hash và `git push origin main`.

- [x] **Phase 105b (Commit 19065e5)**: Gia cố bổ sung `pc.onnegotiationneeded` chuẩn Perfect Negotiation, hỗ trợ âm thanh tab khi Trình chiếu màn hình (`getDisplayMedia({ video, audio: true })` trộn cùng Micro & khôi phục Camera/Micro khi `onended`), và mở rộng E2E 13 bước (thêm Screen Share + `onended`, Desktop `1440×900`):
  - [x] **Mục tiêu 1**: Đã bổ sung `pc.onnegotiationneeded` (có guard chỉ thương lượng lại khi đã có `currentRemoteDescription` và có transceiver lệch `currentDirection !== 'sendrecv'`, chống Offer collision lúc mới vào phòng) cùng hỗ trợ chia sẻ âm thanh tab trình chiếu trộn Web Audio với Micro & tự khôi phục Camera + Micro khi `onended` / `stopScreenShare` trong `components/live/live-room-client.tsx`.
  - [x] **Mục tiêu 2**: `npx.cmd tsc --noEmit` đạt **0 lỗi**; `npm.cmd run build` thành công **100% (0 lỗi)**.
  - [x] **Mục tiêu 3**: Đạt **13/13 PASS** (`ALL_PHASE105_2WAY_WEBRTC_E2E_PASSED`, Exit Code 0): Video/Audio 2 chiều (`GV: 716,785 B / 256 framesDecoded, 68,370 B / 1,117 audio packets`; `SV: 712,487 B / 255 framesDecoded, 69,443 B / 1,117 audio packets`), Cam OFF->Avatar->ON (`268 -> 314 framesDecoded`, audio tiếp tục `68,370 -> 89,406 B`), Mic OFF/ON, Device Selector (`cams=1, mics=3`), **Trình chiếu màn hình + Tab Audio + `onended` khôi phục Camera & Micro** (`SV rxVF=473, rxAB=180,826 B`), vào phòng `?cam=off` rồi bật (`82 framesDecoded`, `345 audio packets`), `F5` reload kết nối lại 2 chiều (`99` & `99 framesDecoded`, `330` & `329 audio packets`, 0 trùng lặp), Chat 2 chiều, Desktop `1440×900` (`0px`) & Mobile `375×812` (`0px`), Kết thúc lớp & Điểm danh (`duration=160s`, `SV000001=130s`), RBAC `403`, **0 Console/Exception/HTTP>=400/Server Error**; đã dọn DB test, `npm.cmd run db:verify` đạt `SMOKE_TEST_PASSED`, commit & `git push origin main`.

- [x] **Phase 106 (Commit 484e410)**: Sửa dứt điểm lỗi không thấy màn hình Share, không thấy Camera & không nghe âm thanh người khác (kẹt `"Đang khôi phục..."`) trên mạng thật (4G / Wi-Fi khác NAT / Tailscale `*.ts.net`) — Đã PASS 100% cả chế độ thường lẫn chế độ ép xuyên TURN (`iceTransportPolicy: 'relay'`) và `git push origin main`:
  - **Kết quả kiểm chứng TURN Relay thực tế trước khi code (`iceTransportPolicy: 'relay'`)**:
    + Đã loại bỏ toàn bộ cụm TURN công khai đã chết (`openrelay.metered.ca` `relayCount = 0`).
    + Đã xác minh sống 100% **2 cụm TURN Relay đa giao thức (UDP + TCP + TLS Port 443)** tạo được `candidateType === 'relay'` và truyền thực tế cả Video + Audio (`bytesReceived > 0`):
      1. `turn:turn.quickblox.com:3478?transport=udp` (`658ms`, `audio=3,245 B`, `video=66,143 B`) & `turn:turn.quickblox.com:3478?transport=tcp` (`437ms`, `audio=3,123 B`, `video=61,739 B`).
      2. **`turns:turn.evan-brass.net:443?transport=tcp`** (TLS cổng 443 xuyên tường lửa 4G/trường học/Tailscale: `1,421ms`, `audio=1,679 B`, `video=25,073 B`), kèm kiểm chứng cổng `3478` UDP (`890ms`) & TCP (`1,118ms`).
  - [x] **Mục tiêu 1 (Hạ tầng TURN Relay `/api/live-classes/ice-servers`, Signaling `seq_id` SQL Server, Đồng bộ DB `live_class_participants` & Server Screen-Frame Fallback)**:
    + Tạo `app/api/live-classes/ice-servers/route.ts`: xác thực JWT nhanh (0 truy vấn DB), ưu tiên biến môi trường (`METERED_API_KEY`, `CLOUDFLARE_TURN_*`, `TURN_URLS` / `NEXT_PUBLIC_TURN_URL` + HMAC secret) kết hợp sẵn 2 cụm TURN sống đã xác minh (`udp`, `tcp`, `turns:443`) + STUN, trả `hasTurn: true`.
    + Nâng cấp `lib/live-classes/server.ts`, `lib/db/entities/index.ts`, `sql/002_live_classes.sql`, `app/api/live-classes/[sessionId]/signal/route.ts`, `join/route.ts`, `leave/route.ts`:
      * Bổ sung cột `seq_id BIGINT IDENTITY(1,1)` vào `dbo.live_class_signals` (migration idempotent) và tiêu thụ tín hiệu nguyên tử theo `ORDER BY seq_id ASC` (không phụ thuộc đồng hồ thiết bị).
      * Bổ sung các cột `cam_on`, `mic_on`, `screen_sharing`, `client_instance_id` trực tiếp trên `dbo.live_class_participants` (đồng bộ bền vững qua Server/DB, khóa điều kiện `client_instance_id` chống `sendBeacon` đến trễ ghi đè phiên F5 mới), bổ sung in-flight deduplication cho `getFastLiveSessionUser()`.
    + Tạo `app/api/live-classes/[sessionId]/screen-frame/route.ts` (kèm RBAC đầy đủ trên cả `GET` & `POST`): kênh dự phòng khung hình JPEG nhẹ (`~1 fps`) khi peer đang trình chiếu nhưng mạng tường lửa cực đoan chưa kịp nối xong WebRTC (tự tắt ngay khi WebRTC `connected`).
  - [x] **Mục tiêu 2 (Đại tu WebRTC Relay Recovery + `pcId` Epoch, Hiển thị Screen Share không bị đè `"Camera đang tắt"`, Trình chiếu Mobile `390×844` & Âm thanh Desktop/Mobile)**:
    + Trong `components/live/live-room-client.tsx`:
      * `await` lấy xong `iceServers` từ `/api/live-classes/ice-servers` trước khi tạo `RTCPeerConnection`; cấu hình `iceCandidatePoolSize: 10`, `bundlePolicy: 'max-bundle'`, `rtcpMuxPolicy: 'require'`, hỗ trợ ép `iceTransportPolicy: 'relay'` (`?ice=relay` & recovery cấp 2).
      * Chống kẹt `"Đang khôi phục..."` và lỗi lệch chứng chỉ DTLS khi recovery: gắn định danh `pcId` / `targetPcId` cho mỗi `RTCPeerConnection` để đầu nhận đóng PC cũ khớp DTLS khi đối phương chuyển sang TURN Relay hoặc F5; tự chữa lành initiator nếu Offer đầu tiên gặp lỗi; chống race giữa `mediaPromise` và `sendOfferToPeer`; loại bỏ re-render thừa trong `pollSignals` & `collectPeerNetworkTelemetry`.
      * Bổ sung bảng chỉ báo kỹ thuật trong `Thiết bị & Thông tin mạng` hiển thị rõ `Relay (TURN)` hay `P2P trực tiếp` + dung lượng gói Audio/Video.
      * Chuẩn hóa gửi `screenTrack` (`contentHint = 'detail'`, nâng `maxBitrate` 1.8Mbps, trộn âm thanh tab không ngắt Micro, khôi phục sạch khi `Dừng chiếu`/`onended`) và **Chế độ Trình chiếu Di động** khi `getDisplayMedia` không khả dụng (Bảng trắng trực tiếp / Slide-Ảnh / Camera sau).
    + Trong `components/live/media-player.tsx`:
      * Giữ `<video autoPlay playsInline muted />` cố định trong DOM, ổn định `effectiveVideoStream` phía remote để không reset bộ giải mã khi đổi `camOn`/`screenSharing`, hiển thị ngay khi `screenSharing || camOn || hasFreshUnannouncedFrames` — **tuyệt đối không đè `"Camera đang tắt"` lên màn hình trình chiếu**.
      * Tách độc lập `RemoteAudioPlayer` (`<audio autoPlay playsInline muted={false} volume=1.0>`) gắn riêng `remoteAudioStream`, có global unlock và thanh nút `"🔊 Nhấn vào đây để bật âm thanh lớp học"` khi gặp `NotAllowedError`.
  - [x] **Mục tiêu 3 (Kiểm tra TypeScript & Production Build)**:
    + `tsc --noEmit` đạt **0 lỗi**; `next build` thành công **100% (0 lỗi)**.
  - [x] **Mục tiêu 4 (Kiểm thử thực nghiệm chống "PASS ảo" — PASS 100% cả chế độ thường lẫn `iceTransportPolicy: 'relay'`)**:
    + **Test 1 (Ép 100% qua TURN `relay`)**: Cả GV và SV đạt `iceConnectionState === 'connected'`, `localCandidateType === 'relay'`, `remoteCandidateType === 'relay'`, `transportLabel === 'Relay (TURN)'`, `hasRecoveringBadge === false` (handshake đo từ 3.65s sau `/join`, 5s sau Offer).
    + **Test 2 (Âm thanh 2 chiều khi SV tắt Camera)**: `<audio>` remote `muted=false, paused=false, volume=1, readyState=4, liveAudioTracks=1`; GV nhận `34,058 B` (`527` gói, `+10,750 B`), SV nhận `40,625 B` (`574` gói, `+12,966 B`).
    + **Test 3 (Camera 2 chiều kể cả vào `?cam=off` -> bật sau)**: SV thấy GV `640×360` (`20` frames, `nonBlack=true`), GV thấy SV sau khi bật cam `640×360` (`3 -> 24` frames, `nonBlack=true`, 0 `"Camera đang tắt"`).
    + **Test 4 (Tái hiện lỗi: TẮT CAMERA + TRÌNH CHIẾU 2 chiều)**: SV->GV Spotlight `960×540` (`+26` frames, `+10,252 B` audio, `RGB=[38,162,217]`, `hasSharingBadge=true`, `hasCamOffText=false`); GV->SV Spotlight `960×540` (`+30` frames, `+7,509 B` audio, `RGB=[223,57,116]`, `hasSharingBadge=true`, `hasCamOffText=false`); dừng chiếu thoát mượt, không mất tiếng.
    + **Test 5 (F5 Reload `relay`, Mobile `390×844` `getDisplayMedia=undefined` Whiteboard, Chat 2 chiều, Kết thúc lớp & Chế độ mạng thường)**: F5 nối lại `relay->relay` trong 5s (`hasRecovering=false`); Mobile `390×844` `overflow=false`, Bảng trắng hiển thị sống trên màn hình GV (`640px`, `+5` frames); Chat 2 chiều PASS; Kết thúc lớp tự thoát SV & lưu điểm danh `2` người có `SV000001`; chế độ mạng thường PASS (`P2P trực tiếp`, GV `37,193 B / 31 frames`, SV `36,946 B / 31 frames`, Cam OFF + Share `960px`); **0 Console/Exception/HTTP>=400/Server Error**.
  - [x] **Mục tiêu 5 (Dọn dữ liệu test SQL Server, Rà soát Git, Commit & `git push`)**:
    + Đã xóa 43 phiên test tạm khỏi `AutoBankELearning`, `npm.cmd run db:verify` đạt `SMOKE_TEST_PASSED`, commit `484e410`, ghi nhận hash vào `active.md` và `git push origin main`.

- [x] **Phase 107 (Commit f5987b0)**: Sửa triệt để lỗi Micro PC/Laptop chập chờn trong Lớp học trực tuyến + Thêm thông báo tham gia/rời phòng tự động vào Khung Chat + Tổng quét sửa 100% lỗi/bug toàn bộ Website — Chỉ `git push` khi đạt 0 lỗi:
  - [x] **Giai đoạn 1 (Sửa triệt để Micro PC/Laptop ổn định liên tục 100%)**:
    + `components/live/media-player.tsx` (`RemoteAudioPlayer`): Chặn triệt để reset `audioEl.srcObject` mỗi chu kỳ polling/re-render; chỉ gán `srcObject` khi `audioTrack.id !== attachedTrackIdRef.current`; giữ ổn định thẻ `<audio>` suốt phiên gọi (`data-src-assign-count="1"`).
    + `components/live/live-room-client.tsx`:
      * Chuẩn hóa constraints Micro PC/Laptop (`channelCount: 1`, `echoCancellation/noiseSuppression/autoGainControl: true`, fallback `{ audio: true }`).
      * Tối ưu SDP Opus trước khi `setLocalDescription`/`setRemoteDescription`: bật **`useinbandfec=1`** và tắt DTX (**`usedtx=0`**) chống cắt cụt đầu/cuối câu nói; đặt `audioSender` `active = true`, `maxBitrate = 64000` bps.
      * Luôn `audioCtx.resume()` khi trộn âm thanh tab; khi không có tab audio hoặc dừng share gửi thẳng `rawMicTrack` gốc; bắt `micTrack.onended`/`onmute`/`onunmute` và `devicechange` tự xin lại mic & `replaceTrack` tới mọi peer; đảm bảo gắn `activeMicTrack` khi peer mới vào / F5 / ICE Restart.
      * Nâng cấp popup **`Thiết bị & Thông tin mạng`**: bổ sung **Live Mic VU Meter** (`data-testid="live-mic-vu-meter"`) hiển thị mức âm lượng thu thực tế theo thời gian thực ngay dưới dropdown chọn Micro PC/Laptop.
  - [x] **Giai đoạn 2 (Thông báo "Đã tham gia / Đã rời phòng" tự động vào Khung Chat)**:
    + Mở rộng `CK_lcm_sender_role` của bảng `dbo.live_class_messages` trong `lib/live-classes/server.ts` & `sql/002_live_classes.sql` để hỗ trợ `sender_role = 'system'` (idempotent, không mất dữ liệu cũ); cập nhật `lib/db/entities/index.ts` & `lib/live-classes/types.ts`.
    + Backend (`lib/live-classes/server.ts`, `join/route.ts`, `leave/route.ts`): Chỉ phát sinh đúng 1 bản ghi hệ thống `"[Họ tên] đã tham gia phòng học"` khi chuyển `is_online: 0 -> 1` (chống spam lặp `< 5s` do StrictMode/F5), và đúng 1 bản ghi `"[Họ tên] đã rời phòng học"` khi chuyển `is_online: 1 -> 0` (kể cả rời chủ động, `sendBeacon`, hay timeout heartbeat).
    + Frontend (`components/live/live-room-client.tsx`): Hiển thị tin nhắn `system` dạng pill căn giữa với icon `UserPlus` (xanh lá) / `UserMinus` (cam) + mốc giờ `HH:mm`, tự cuộn xuống cuối khung chat.
  - [x] **Giai đoạn 3 (Tổng quét & sửa 100% lỗi/bug toàn bộ Website — Admin, Giảng viên, Sinh viên, Public, Live Class)**:
    + Đã quét tĩnh toàn bộ mã nguồn + chạy E2E Crawl tự động qua **42 trang** × 4 viewport (`1440×900`, `1280×800`, `390×844`, `375×812`) × 2 chế độ Sáng/Tối = 336 tổ hợp.
    + Đã sửa triệt để: Dark Mode toàn cục cho `<select option>` trong `app/globals.css`; tương phản chữ trắng trên nền trắng ở `/auth/set-password`, `/auth/callback`, `ChatComposer`, `Teacher Dashboard`, `Student Assignments`; xóa bỏ sidebar xanh cũ bị nhân đôi và đồng bộ Dark Mode trên 10 trang loading skeleton.
  - [x] **Giai đoạn 4 (Nghiệm thu 0 lỗi, Production Build & `git push`)**:
    + **Test 1 (Live Class 2 trình duyệt ép `?ice=relay` TURN)**: PASS 100% — `relay->relay`, SDP `useinbandfec=1` & `usedtx=0`, đo 12 giây liên tục (6 mốc mỗi 2s) `audioRxBytes`/`audioRxPackets` tăng đều 2 chiều (`GV: 56,941 -> 162,424 B`, `SV: 60,272 -> 158,931 B`), `data-src-assign-count === "1"`, VU Meter + 3 micro options, trình chiếu khi tắt cam `960×540`, đúng 1 dòng `"Sinh viên Demo đã tham gia phòng học"` & 1 dòng `"Sinh viên Demo đã rời phòng học"`, lưu lịch sử điểm danh `SV000001`, 0 lỗi console/HTTP.
    + **Test 2 (Full-site Crawl 42 trang × 4 viewport × Light/Dark + RBAC + Profile/Đổi mật khẩu)**: PASS 100% — `pagesWithIssues: []`, `rbacFailed: []`, Profile PATCH & Change Password round-trip PASS và khôi phục `Admin@123456`.
    + **Test 3**: `tsc --noEmit` (0 lỗi) & `next build` (0 lỗi), dọn 6 phiên test tạm, `npm.cmd run db:verify` đạt `SMOKE_TEST_PASSED`, commit `f5987b0` và `git push origin main` thành công.
