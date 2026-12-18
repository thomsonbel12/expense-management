# Sổ nợ: cờ "Tiền đi qua tài khoản" — thiết kế ngắn

## Vì sao
Luồng nợ đang rối vì số dư Tài khoản không khớp tiền thật. Luật mới: **tiền thật ra/vào tài khoản thì số dư đổi, chỉ ghi sổ thì không.**

## Hành vi (người dùng đã duyệt)
- Mỗi khoản nợ (lúc mở: cho mượn / đi mượn) và mỗi lần trả có cờ **"Tiền đi qua tài khoản"**.
  - Cho mượn + cờ → trừ số dư ngày đó. Đi mượn + cờ → cộng.
  - Nhận trả + cờ → cộng. Trả nợ + cờ → trừ. Chỉ phần **gốc**; phần lãi vẫn là giao dịch thu/chi lãi như nay.
- Mặc định cờ:
  - Gõ ở ô nhập Trang chính → **bật** ("trả dùm Tuấn 100k", "Tuấn chuyển trả 100k").
  - Câu có "trả bằng đồ" / "mua dùm" / "mua lại" → **tắt**.
  - Thêm trên trang Sổ nợ (ghi lại nợ cũ) → **tắt**.
  - Người dùng luôn đổi được cờ trong ConfirmCard / sheet trước khi lưu, và trong sheet sửa lịch sử.
- Lần trả **không** qua tài khoản mà có lãi: giao dịch lãi vẫn ghi (thống kê thấy) nhưng **không đụng số dư**.
- Sửa/xoá: khoản có cờ thì số dư điều chỉnh theo; không cờ thì không. Khi sửa một lần trả, các lần sau được tính lại nhưng **giữ nguyên cờ của chúng**.
- Bỏ lãi / bỏ gốc: không bao giờ qua tài khoản.
- Thẻ & trả sau: giữ nguyên (mua không trừ, thanh toán thẻ mới trừ gốc). Khoản nợ thẻ không có cờ (đã tính qua thanh toán thẻ).
- **Trang chính và trang Ví** thêm dòng **"Sắp trừ: X · hạn dd/mm"**: X = tổng gốc còn nợ trên mọi thẻ/ví trả sau, hạn = ngày đến hạn gần nhất. Ẩn khi X = 0.
- Khoản cũ (trước bản này) đều **không cờ** → số dư hiện tại không đổi sau khi deploy.
- Thu/chi theo tháng không đổi: tiền cho mượn/đi mượn không phải chi tiêu/thu nhập.

## Cách làm (đã chọn A)
- Migration 0010: `debts.cash boolean not null default false`, `debt_events.cash boolean not null default false`, `transactions.off_balance boolean not null default false` (giao dịch lãi của lần trả không qua tài khoản). Cập nhật `commit_entry`, `replace_debt_events`, `restore_bundle`, `reset_demo_user`, sao lưu/xuất.
- `accountBalance` nhận thêm danh sách dòng tiền nợ (gốc có cờ, có dấu) và bỏ qua giao dịch `off_balance`.
- Plan (`planCommit`, `planPaymentGroup`, `planRewrite`) mang cờ.

**Đã cân nhắc B** (sinh giao dịch thu/chi "Cho mượn"): bỏ vì làm đội chi tiêu tháng và phải đồng bộ hai nơi khi sửa/xoá.

## Không làm
- Không đổi luật thẻ. Không chuyển đổi khoản nợ cũ sang có cờ (người dùng tự bật trong sheet sửa nếu muốn).
- Không thêm báo cáo dòng tiền nợ riêng.

## Để builder quyết
- Chỗ đặt ô cờ trong UI (checkbox/switch theo component sẵn có), chữ hiển thị trong lịch sử ("qua tài khoản").
- Từ khoá nhận diện "trả bằng đồ" trong parser (cả Claude prompt và fake parser).
