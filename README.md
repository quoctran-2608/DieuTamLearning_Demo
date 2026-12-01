# Diệu Tâm Learning — Pilot Nội Bộ (QLT108)

Ứng dụng web học Luật Quản lý thuế 108 (Diệu Tâm Academy) ở giai đoạn **thử nghiệm nội bộ (Internal Pilot)**. Toàn bộ nội dung bài học, sơ đồ, ví dụ, flashcard, trắc nghiệm và bài tập thực hành được nạp hoàn toàn theo hướng **data-driven** từ gói JSON đã xác thực.

## Trạng thái kiểm duyệt & giới hạn phạm vi

- **Trạng thái pháp lý (`QLT-002`)**: Đã đối chiếu nguồn văn bản, **chưa duyệt chuyên gia pháp lý** (`source_checked_not_expert_approved`).
- **Trạng thái video YouTube (`5gnUUE0-5KM`)**: Chưa đối chiếu với tệp MP4/SRT cũ (`unreviewed`, `transcriptStatus: missing`). Các biên bản QA R01/R02 trước đây chỉ áp dụng cho bản video cũ và không phải bằng chứng phê duyệt cho video YouTube mới.
- **Trạng thái xuất bản**: **Đang khóa (`publication: blocked`)**. Không triển khai công khai (public deployment) cho tới khi hoàn tất nghiệm thu và phê duyệt chuyên môn.
- **Kiến trúc bảo mật & quyền riêng tư**:
  - Chạy thuần phía trình duyệt (React + TypeScript + Vite), không có backend, không Firebase/Supabase, không đăng nhập, không thu thập dữ liệu cá nhân (PII), không analytics.
  - **Không** gọi Gemini/LLM API và **không** sử dụng API key trong luồng học.
  - Tính năng ẩn bài giảng/đáp án khi đang làm trắc nghiệm/thực hành chỉ phục vụ tự học nghiêm túc phía client, **không** tuyên bố là hệ thống chống gian lận thi cử.

---

## Cài đặt & Chạy cục bộ (Local Development)

Yêu cầu môi trường: **Node.js >= 20** và **npm**.

```bash
# 1. Cài đặt dependencies
npm install

# 2. Chạy máy chủ phát triển tại http://localhost:3000
npm run dev

# 3. Kiểm tra kiểu TypeScript (lint)
npm run lint

# 4. Build bản production (tự động loại public/assets/aistudio khỏi dist/)
npm run build

# 5. Xem trước bản production build cục bộ
npm run preview
```

### Chạy bộ kiểm thử nghiệm thu (Gate 01 / Gate 02 / Gate 03 / Patch 5C R1)

```bash
npx tsx scripts/verify-gate01.ts
npx tsx scripts/verify-gate02.ts
npx tsx scripts/verify-gate03.ts
npx tsx scripts/verify-patch5c.ts
```

---

## Cấu trúc thư mục & Phân lớp kiến trúc

```text
├── data/
│   ├── course.catalog.json        # Danh mục 35 bài QLT108 (1 khả dụng, 2 chưa đóng gói, 32 đang chuẩn bị)
│   ├── lesson.schema.json         # JSON Schema Draft 2020-12 (hỗ trợ schema v1.0.0 & v1.1.0)
│   └── QLT-002/
│       └── lesson.json            # Gói bài học mẫu QLT-002 (10 phần, 3 nguồn SHA-256, 12 tham chiếu)
├── scripts/
│   ├── verify-gate01.ts           # Kiểm thử Gate 01 (Schema, SHA-256, nợ VND, danh mục, import an toàn)
│   ├── verify-gate02.ts           # Kiểm thử Gate 02 (Ví dụ M, Flashcard, Quiz, Thực hành N, video & dist hygiene)
│   ├── verify-gate03.ts           # Kiểm thử Gate 03 (Route guard, validator sâu, lịch ôn D0-D30, export/import, SSR)
│   └── verify-patch5c.ts          # Kiểm thử Patch 5C R1 (chặn ôn trước hạn, ngày đạt đầu tiên, merge an toàn, contentVersion)
├── src/
│   ├── content/                   # Nạp & kiểm định gói bài học (Ajv 2020 + SHA-256 + tham chiếu + lưu gói nhập thêm)
│   ├── domain/                    # Nghiệp vụ thuần (nợ VND nguyên, video YouTube, flashcard, quiz, thực hành, lịch ôn, route guard)
│   ├── storage/                   # localStorage namespace, validator sâu + migration, lưu gói nhập, export/import tiến độ
│   ├── ui/                        # Giao diện React + Tailwind (Home, Catalog, Review, Settings, LessonWorkspace 9 tab)
│   ├── App.tsx                    # Điều phối trung tâm + Route Guard cấp ứng dụng
│   ├── index.css                  # Design tokens & Tailwind CSS v4
│   └── main.tsx                   # Entry point
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts                 # Cấu hình Vite + plugin loại bỏ dist/assets/aistudio
```

### Phạm vi Xuất / Nhập / Đặt lại tiến độ (`contentVersion`)

- Chức năng **Xuất JSON tiến độ**, **Nhập JSON tiến độ** và **Đặt lại tiến độ** chỉ áp dụng cho **`contentVersion` đang hoạt động** của các gói bài học đang nạp — **không phải** bản sao lưu toàn bộ mọi phiên bản lịch sử cũ.
- Các bản ghi tiến độ của phiên bản nội dung cũ trong `localStorage` luôn được giữ tách biệt, không ghi đè và không cộng điểm sang phiên bản mới.

---

## Hướng dẫn đồng bộ GitHub & xuất tệp ZIP sạch (sau Patch 5C R1)

1. Mở project hiện tại trong **Google AI Studio Build** và nhấp **Save / Sync to GitHub** trên thanh công cụ để đồng bộ mã nguồn lên repository GitHub.
2. Nhấp **Download / Export project (ZIP)** để tải mã nguồn về máy.
3. Khi đóng gói ZIP gửi rà soát, cần loại trừ `node_modules/`, tệp `.env` (nếu có), thông tin xác thực và tài liệu đầu vào nội bộ (`public/assets/aistudio/`). Plugin trong `vite.config.ts` cũng tự động loại `public/assets/aistudio/` khỏi bản build `dist/`.

