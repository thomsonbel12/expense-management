# Ngân sách theo danh mục, mục tiêu tiết kiệm, nhận xét tháng — thiết kế ngắn

Người dùng chọn (19/12/2026): ngân sách hiện ở Thống kê + nhắc Trang chính; mục tiêu gắn vào ví tiết kiệm; nhận xét tháng do AI viết khi bấm nút.

## 1. Ngân sách theo danh mục
- Mỗi danh mục **chi** có thể có "Ngân sách/tháng" (để trống = không có). Đặt trong Cài đặt → Danh mục, sheet sửa danh mục.
- **Thống kê**, mục theo danh mục: danh mục có ngân sách hiện "đã chi / ngân sách" và một thanh tiến độ (màu như thanh ngân sách tổng: bình thường / ≥80% / vượt).
- **Trang chính**: tháng hiện tại, danh mục nào ≥ 80% thì một dòng nhắc dưới hero: "Ăn uống đã dùng 85% (2,5tr/3tr)", vượt thì "Ăn uống vượt 200k". Nhiều danh mục: mỗi cái một dòng, tối đa 3, nặng nhất trước.
- Ngân sách tổng hiện có giữ nguyên.

## 2. Mục tiêu tiết kiệm (gắn ví tiết kiệm)
- Ví tiết kiệm thêm "Mục tiêu" (số tiền, tuỳ chọn) và "Hạn" (ngày, tuỳ chọn, chỉ khi có mục tiêu). Đặt trong sheet tạo/sửa ví.
- Trang Ví, khối của ví: thanh tiến độ, "Còn thiếu X" (hoặc "Đã đạt mục tiêu"); có hạn thì "cần để dành Y/tháng đến mm/yyyy" (Y = còn thiếu ÷ số tháng còn lại, làm tròn lên nghìn; hạn đã qua thì "Đã quá hạn").
- Tài khoản không có mục tiêu.

## 3. Nhận xét tháng (AI, bấm nút)
- Thống kê có mục "Nhận xét tháng" với nút "Viết nhận xét". Claude viết 3–4 câu tiếng Việt từ **số liệu tổng hợp** của tháng: tổng thu/chi, so tháng trước, chi theo danh mục (tên + số), ngân sách vượt, tiết kiệm ròng. **Không gửi ghi chú, tên người trong Sổ nợ.**
- Kết quả lưu theo (người dùng, tháng); mở lại không tốn lượt. Có nút "Viết lại" (tốn lượt). Hiện "viết ngày dd/mm".
- Dùng chung giới hạn lượt AI hằng ngày (`consumeQuota`); hết lượt báo như ô nhập. `AI_FAKE=1` trả câu cố định.
- Tháng chưa có khoản nào: không hiện nút.

## Cách làm
- Migration 0011: `categories.monthly_budget bigint null` (1..10^12); `wallets.goal_amount bigint null` (1..10^12), `wallets.goal_date date null`, ràng buộc chỉ ví savings có mục tiêu và có hạn thì phải có số tiền; bảng `month_notes (user_id, month 'YYYY-MM', body, created_at, pk(user_id, month))` có RLS chỉ chủ sở hữu. `restore_bundle` thêm ba cột mới (copy từ 0010). Sao lưu giữ ngân sách và mục tiêu; **không** sao lưu `month_notes` (viết lại được).
- Hàm thuần có test: `categoryBudgets(byCategory, budgets)` → trạng thái từng danh mục; `goalProgress(balance, goal, goalDate, today)`; `monthFacts(...)` → dữ liệu gửi AI (test khẳng định không có ghi chú/tên người).
- AI: `src/lib/ai/report.ts`, cùng model và client như parser (`ANTHROPIC_MODEL`, mặc định hiện có).
- E2e: đặt ngân sách → Thống kê và Trang chính hiện; tạo mục tiêu → Ví hiện tiến độ; bấm "Viết nhận xét" với AI_FAKE → hiện và còn sau khi tải lại.

## Không làm
- Ngân sách cho danh mục thu; ngân sách theo tuần; thông báo đẩy.
- Mục tiêu tách khỏi ví, nhiều mục tiêu một ví.
- Tự viết nhận xét đầu tháng (cron).
