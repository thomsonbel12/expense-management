# Thẻ & trả sau — Thiết kế

Ngày: 2026-12-17

## 1. Mục đích và lý do

Chủ app dùng thẻ tín dụng HSBC và SPaylater. Hiện mỗi lần mua phải ghi hai lần (một khoản chi, rồi một khoản "Đi mượn" trong Sổ nợ), dễ quên một trong hai hoặc ghi trùng khi trả. Mỗi món mua thành một dòng nợ riêng (hai dòng SPaylater), không có ngày đến hạn, và số dư Tài khoản bị trừ ngay lúc mua nên lệch với số tiền thật trong ngân hàng.

Phần này làm cho thẻ và ví trả sau thành một thứ rõ ràng trong Sổ nợ: mua bằng thẻ là ghi một lần, nợ gộp theo thẻ, có nhắc hạn, và Tài khoản khớp với ngân hàng.

## 2. Mục tiêu

- Thêm mục **"Thẻ & trả sau"** trong Sổ nợ. Mỗi thẻ một dòng: tên, tổng đang nợ, ngày đến hạn kế tiếp (nếu có).
- Tạo, sửa, xoá thẻ. Mỗi thẻ có: **tên** (HSBC, SPaylater), **ngày đến hạn trong tháng** (1–31, có thể để trống), **lãi khi trễ hạn** (%/tháng, mặc định 0, chỉ để hiển thị).
- Khi ghi **khoản chi** (gõ, chụp hoá đơn hay nhập tay), có dòng **"Trả bằng"**: Tài khoản (mặc định) hoặc một thẻ. Chọn thẻ thì một lần Lưu ghi cả khoản chi lẫn khoản nợ của thẻ.
- **Trả thẻ**: nhập số tiền và ngày. Số tiền được trừ vào các món của thẻ đó, món cũ trước (dùng lại cách Sổ nợ đang chia).
- **Lãi khi bị tính**: nút "Ghi lãi / phí" trên thẻ. Thực chất là một khoản chi nhóm "Lãi đi vay", trả bằng thẻ đó (cộng vào nợ thẻ).
- **Nhắc hạn**: trên Trang chính, từ 3 ngày trước ngày đến hạn đến hết ngày đến hạn, nếu thẻ còn nợ thì hiện một dòng "HSBC đến hạn 10/1: 1.204.384đ" kèm nút **Trả**.
- **Tài khoản giảm lúc trả thẻ (lựa chọn B)**: khoản chi trả bằng thẻ không trừ vào số dư Tài khoản; phần gốc của mỗi lần trả thẻ thì trừ. Chi tiêu trong Thống kê, Lịch và Số dư tháng vẫn tính vào **ngày mua**.
- **Gắn nợ cũ**: khi tạo thẻ, nếu có khoản "Đi mượn" còn mở mà tên người trùng tên thẻ (không phân biệt hoa thường), hỏi "Gắn 2 khoản nợ SPaylater đang có vào thẻ này?".

## 3. Không làm

- Tự đọc sao kê, kết nối ngân hàng, hay tự tính lãi theo ngày cho thẻ. Lãi chỉ ghi khi thật sự bị tính.
- Kỳ sao kê, hạn mức thẻ, số tiền tối thiểu phải trả.
- Trả góp chia kỳ cố định cho từng món (SPaylater trả tuỳ lúc, ghi như trả thẻ bình thường).
- Khoản cố định hằng tháng trả bằng thẻ (khoản cố định vẫn trừ Tài khoản như cũ). *(Claude quyết: để sau, ít dùng)*
- AI tự nhận ra "bằng thẻ HSBC" trong câu gõ. Người dùng chọn ở dòng "Trả bằng". *(Claude quyết: để sau)*
- Khoản thu trả vào thẻ (hoàn tiền). Ghi như trả thẻ nếu cần.

## 4. Coi là thất bại nếu…

- Ghi một món mua bằng thẻ mất nhiều bước hơn ghi một khoản chi thường (chỉ được thêm đúng một lựa chọn "Trả bằng").
- Một món bị tính hai lần trong chi tiêu, hoặc Tài khoản bị trừ hai lần (lúc mua và lúc trả).
- Tổng "Mình nợ họ" không khớp với tổng nợ các thẻ cộng các khoản Đi mượn khác.
- Ba khoản nợ đang có (HSBC, SPaylater ×2) bị mất, bị nhân đôi, hoặc làm Tài khoản nhảy số sau khi gắn vào thẻ.
- Deploy làm hỏng dữ liệu trên production (migration chạy tự động khi build).

## 5. Ràng buộc

- Next.js + Supabase như hiện tại. Thay đổi cơ sở dữ liệu là **migration 0008**; bản build Production trên Vercel tự chạy migration (`scripts/migrate.mjs`), nên migration phải chạy được trên dữ liệu thật đang có và không xoá gì.
- Mọi bảng mới có RLS theo `user_id` như các bảng khác, và được thêm vào realtime (0006), sao lưu/khôi phục (0003 `restore_bundle`, `src/lib/export.ts`) và reset demo (0004).
- Ghi khoản chi + khoản nợ phải nằm trong **một** lần gọi `commit_entry` (một giao dịch Postgres), như các bút toán hiện tại.
- Giao diện theo `docs/design/DESIGN.md`: dải xanh than ở tiêu đề, dòng kẻ, chữ số mono, màu nhóm.

## 6. Các cách đã cân nhắc

1. **Dựa trên Sổ nợ hiện có, thêm bảng thẻ** — *đã chọn.* Mỗi món mua bằng thẻ là một khoản nợ (`debts`) gắn với thẻ và với khoản chi của nó. Trả thẻ dùng lại `allocatePayment`/`splitPayment`. Được: dùng lại phần tính nợ đã có test, nợ cũ chỉ cần gắn `card_id`, tổng "Mình nợ họ" tự đúng. Mất: nhiều dòng nợ nhỏ trong dữ liệu (người dùng chỉ thấy tổng theo thẻ).
2. **Thẻ có sổ riêng** (bảng thẻ + bảng giao dịch thẻ). Gọn, giống sao kê, nhưng phải viết lại trả/lãi/sửa/xoá và Sổ nợ phải cộng hai nguồn.
3. **Thẻ là một loại ví âm trong Ví.** Hợp với lựa chọn B, nhưng thẻ rời khỏi Sổ nợ, tổng "Mình nợ họ" không tính thẻ, không có lãi.

Chủ app chọn cách 1.

## 7. Thiết kế

### 7.1 Dữ liệu (migration 0008)

- Bảng **`cards`**: `id`, `user_id`, `name` (1–40 ký tự, duy nhất theo người dùng, không phân biệt hoa thường), `due_day` (int 1–31, null = không có hạn), `late_rate_bp` (int ≥ 0, mặc định 0, theo tháng như `debts.rate_bp`), `created_at`. `unique (id, user_id)`.
- **`debts.card_id`** (uuid, null): khoản nợ thuộc thẻ nào. Chỉ cho phép khi `direction = 'borrowed'`. Khoá ngoại `(card_id, user_id) → cards`, **`on delete restrict`** (không xoá được thẻ còn nợ; xoá thẻ đã hết nợ thì trước đó gỡ `card_id`, xem 7.6).
- **`debts.purchase_transaction_id`** (uuid, null): khoản chi đã sinh ra món nợ này. Khoá ngoại tới `transactions (id, user_id)` **`on delete cascade`**: xoá khoản chi thì xoá luôn món nợ (và các lần trả của nó, theo cascade sẵn có). Duy nhất (một khoản chi sinh tối đa một món nợ).
- Migration không đổi dữ liệu đang có: hai cột mới đều null.
- Dữ liệu demo (`reset_demo`): thêm một thẻ "Thẻ tín dụng" (hạn ngày 10) với hai món mua và một lần trả, để trang thẻ có nội dung khi xem demo. *(Claude quyết)*
- Thêm `cards` vào publication realtime, vào `restore_bundle` (xoá/khôi phục, cùng `card_id`, `purchase_transaction_id` trên `debts`) và `reset_demo`.
- `commit_entry` nhận thêm: `cards` không cần (tạo thẻ là action riêng); `debts` trong plan có thêm `card_id` và tham chiếu tới khoản chi trong cùng plan (ví dụ `purchase_ref: 0` = khoản chi thứ 0 của plan) để hàm Postgres điền `purchase_transaction_id` sau khi chèn khoản chi.

### 7.2 Ghi món mua bằng thẻ

- `EntryDraft` loại `transaction` có thêm `cardId?: string` (chỉ khi `kind = "expense"`).
- `planCommit` với `cardId`: chèn khoản chi như cũ, cộng một `PlannedDebt` `{ direction: "borrowed", person: <tên thẻ>, principal: amount, rate_bp: 0, start_date: date, note, card_id, purchase_ref }`.
- `ConfirmCard`: dưới dòng nhóm, với khoản chi, thêm dòng **"Trả bằng"** dạng chọn: "Tài khoản" và các thẻ (theo thứ tự tạo). Không có thẻ nào thì không hiện dòng này. Mặc định "Tài khoản".
- Danh sách giao dịch: món mua bằng thẻ có dòng phụ in nghiêng "bằng HSBC" (cùng chỗ với "Trong Sổ nợ" hiện tại).

### 7.3 Sửa và xoá món mua bằng thẻ

- Xoá khoản chi → món nợ bị xoá theo (cascade). Nếu món nợ đã có lần trả, **từ chối xoá** với lời nhắn "Món này đã trả một phần qua thẻ HSBC. Xoá lần trả trong thẻ trước." *(Claude quyết: tránh làm sai lệch số đã trả)*
- Sửa số tiền hoặc ngày của khoản chi khi món nợ **chưa có lần trả**: cập nhật `principal` / `start_date` của món nợ theo. Đã có lần trả: chỉ cho sửa ghi chú và nhóm, báo lý do như trên.
- Đổi "Trả bằng" khi sửa (Tài khoản ↔ thẻ, thẻ ↔ thẻ): cùng quy tắc; tạo/xoá/chuyển món nợ tương ứng.

### 7.4 Trả thẻ

- Sheet "Trả thẻ HSBC": số tiền (mặc định = tổng đang nợ), ngày, ghi chú. Lưu → dùng `allocatePayment` trên các món nợ của thẻ, cũ trước; mỗi món một `debt_event` loại `payment`. Phần lãi (nếu có, chỉ xảy ra với nợ cũ có `rate_bp > 0`) sinh khoản chi lãi như hiện tại.
- Vượt quá tổng nợ → báo "Số tiền vượt quá số còn nợ (…)", như Sổ nợ.
- Mở được từ: dòng thẻ trong Sổ nợ, trang chi tiết thẻ, nút **Trả** ở lời nhắc trên Trang chính.

### 7.5 Lãi và phí

- Trang chi tiết thẻ hiện "Lãi khi trễ hạn: 2,5%/tháng" (nếu > 0) chỉ để tham khảo.
- Nút **"Ghi lãi / phí"** mở `ConfirmCard` với khoản chi nhóm "Lãi đi vay", "Trả bằng" đặt sẵn thẻ đó. Không tự tính.

### 7.6 Sổ nợ và trang thẻ

```
┌──────────── dải xanh than ───────────┐
│ Sổ nợ                                 │
│ Họ nợ mình 20.000đ │ Mình nợ họ 2,66tr│  ← tổng vẫn gồm cả thẻ
└───────────────────────────────────────┘
Thẻ & trả sau                    Thêm thẻ
───────────────────────────────────────────
HSBC              1.204.384đ  hạn 10/1  ›
SPaylater         1.453.965đ            ›
───────────────────────────────────────────
Cho mượn 1   Đi mượn 0                      ← các khoản không thuộc thẻ
```

- Mục "Thẻ & trả sau" nằm trên hai tab. Chưa có thẻ nào: một dòng "Thêm thẻ tín dụng hoặc ví trả sau" (ghost link).
- Tab "Đi mượn" **không** hiện các khoản đã gắn thẻ (tránh hiện hai lần); số đếm trên tab cũng không tính chúng.
- Trang chi tiết thẻ `/so-no/the/[id]`: tiêu đề tên thẻ trên dải, tổng đang nợ (stat), hạn kế tiếp; nút **Trả thẻ** (primary) và **Ghi lãi / phí** (secondary); danh sách món còn nợ (ngày, ghi chú, còn lại); lịch sử trả; liên kết **Sửa thẻ** (tên, ngày đến hạn, lãi khi trễ) và **Xoá thẻ** (chỉ khi hết nợ: gỡ `card_id` khỏi các món đã trả xong rồi xoá thẻ; các món đó trở về tab Đi mượn ở trạng thái đã trả).
- Đổi tên thẻ: cập nhật luôn `person` của mọi món nợ thuộc thẻ, để trả nợ bằng câu gõ ("trả HSBC 1tr", chia theo tên người như hiện tại) vẫn trúng thẻ. *(Claude quyết)*
- Mở một món nợ thuộc thẻ ở trang nợ cũ (`/so-no/[id]`, ví dụ từ liên kết cũ): hiện dòng "Thuộc thẻ HSBC" dẫn tới trang thẻ.
- Tạo thẻ: sheet với tên, ngày đến hạn (trống được), lãi khi trễ. Sau khi tạo, nếu có khoản Đi mượn còn mở cùng tên (không phân biệt hoa thường, bỏ khoảng trắng thừa): hỏi gắn vào. Đồng ý → đặt `card_id` cho các khoản đó (không đặt `purchase_transaction_id`).

### 7.7 Ngày đến hạn và nhắc

- Hạn kế tiếp: ngày `due_day` của tháng này (nếu `due_day` > số ngày trong tháng thì là ngày cuối tháng); nếu đã qua hôm nay thì sang tháng sau. Hàm thuần trong `src/lib`, có test (31 → 28/2, 29/2 năm nhuận, ngày đúng hôm nay).
- Trang chính: hiện lời nhắc khi `hạn kế tiếp − hôm nay ≤ 3 ngày` và thẻ còn nợ > 0; đặt cùng chỗ và cùng kiểu với `RecurringBanner`. Thẻ không có `due_day` thì không nhắc.
- Lịch: ngày đến hạn của thẻ có một glyph `CreditCard` (lucide) nhỏ, cạnh chỗ glyph `Repeat` của khoản cố định. *(Claude quyết: glyph riêng để phân biệt)*

- Trả bằng câu gõ ("trả SPaylater 500k") vẫn đi qua `debt_payment` theo tên như hiện tại; vì tên món nợ = tên thẻ, tiền được chia vào các món của thẻ, cũ trước. Không cần đổi phần AI.

### 7.8 Số dư Tài khoản (lựa chọn B)

`accountBalance` đổi thành: số dư đầu + thu − chi **không trả bằng thẻ** − (gửi tiết kiệm − rút) − **phần gốc các lần trả vào món nợ có `purchase_transaction_id`** (kể từ `opened_on`).

- Khoản chi trả bằng thẻ = khoản chi có món nợ trỏ tới nó (`debts.purchase_transaction_id`). `loadAccountFlows` đọc thêm danh sách id khoản chi này và các `debt_events` loại `payment` của những món nợ đó.
- Nợ cũ được gắn vào thẻ (không có `purchase_transaction_id`): lần trả **không** trừ Tài khoản, vì lúc mua khoản chi của chúng (nếu có ghi) đã trừ rồi. Đây là điều kiện "không nhảy số" ở mục 4.
- Phần lãi của lần trả đã là một khoản chi (source `debt`) nên đã bị trừ qua phần "chi", không trừ lần nữa.
- Trang Ví: dòng ghi chú "Sổ nợ không tính vào Tài khoản" đổi thành "Mua bằng thẻ trừ vào Tài khoản khi bạn trả thẻ; các khoản nợ khác không tính."

### 7.9 Kiểm thử

- Unit: `planCommit` với `cardId` (một khoản chi + một món nợ đúng trường); `accountBalance` với chi bằng thẻ, trả thẻ, trả có lãi, nợ cũ được gắn; hạn kế tiếp; quy tắc sửa/xoá khi đã có lần trả; ẩn khoản gắn thẻ khỏi tab Đi mượn.
- Migration: chạy trên Supabase local với dữ liệu đang có (có nợ, có ví) rồi kiểm tra không đổi số liệu; `restore_bundle` khôi phục được sao lưu cũ (không có `cards`) và mới.
- E2E (Playwright): tạo thẻ, gắn nợ cũ, ghi món mua bằng thẻ, kiểm tra Tài khoản không đổi, trả thẻ, kiểm tra Tài khoản giảm đúng.

## 8. Để người xây quyết

- Bố cục chi tiết sheet và trang thẻ trong khuôn `DESIGN.md`.
- Cách `commit_entry` nhận tham chiếu khoản chi trong plan (chỉ số mảng hay id tạo sẵn phía client).
- Có cần index cho `debts.card_id` (nên có).
