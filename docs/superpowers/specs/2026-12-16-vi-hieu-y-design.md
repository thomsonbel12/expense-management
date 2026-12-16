# Ví Hiểu Ý — Thiết kế

Ngày: 2026-12-16

## 1. Mục đích và lý do

Một sổ tiền cá nhân ghi lại **mọi thứ liên quan đến tiền**: chi tiêu, thu nhập, cho mượn, đi mượn, lãi. Nhập nhanh đến mức không lười được: gõ câu tự nhiên ("trà sữa 35k") hoặc chụp hoá đơn, app tự hiểu.

Có hai mục tiêu song song:
1. Chủ app dùng thật hằng ngày để biết tiền đi đâu, ai đang nợ mình bao nhiêu.
2. Là project chính để khoe trong portfolio cá nhân (làm sau), nên cần có link công khai, giao diện chỉn chu và demo được.

Người dùng: chủ yếu là chủ app. Sau này có thể mời người nhà, nhưng không làm trong bản đầu.

## 2. Mục tiêu

- Ghi giao dịch bằng **gõ tự nhiên** hoặc **chụp hoá đơn**. AI đề xuất kết quả, người dùng xác nhận hoặc sửa rồi mới lưu.
- Ghi **tiền ra** (chi tiêu, tiền trọ, tiền điện, gửi gia đình…), **tiền vào** (lương, lãi tiết kiệm, lãi cho mượn, nhận trả nợ…), và **cho mượn / đi mượn**.
- **Sổ nợ** theo từng người, hai chiều. Có lãi tính tự động (quy tắc ở mục 6).
- **Lịch tháng**: mỗi ngày hiện tổng chi/thu, bấm vào ngày để xem chi tiết. Ngày đến hạn khoản cố định cũng hiện trên lịch.
- **Tổng quan tháng**: tổng vào, tổng ra, còn lại, biểu đồ theo danh mục.
- **Ngân sách tháng** với cảnh báo khi sắp vượt. Bản đầu chỉ có **một tổng ngân sách cho cả tháng**, chưa chia theo danh mục. Cảnh báo ở mức 80% và 100%. *(Claude quyết)*
- **Khoản cố định hằng tháng** (tuỳ chọn): người dùng tự khai nếu muốn, đến ngày app nhắc kèm nút "ghi luôn". Không khai thì vẫn gõ tay bình thường.
- Sửa và xoá mọi giao dịch.
- Dùng được trên điện thoại (cài lên màn hình chính) và máy tính.

## 3. Không làm (bản đầu)

- Cho người lạ đăng ký đại trà hoặc thu phí.
- Dùng chung giữa nhiều người hoặc chia sẻ sổ với gia đình.
- Kết nối tài khoản ngân hàng hay tự đọc tin nhắn SMS ngân hàng.
- Nhiều loại tiền tệ: chỉ dùng VND.
- Theo dõi số dư nhiều ví hoặc nhiều tài khoản riêng. Chỉ có một dòng tiền chung.
- Lãi kép, theo dõi sổ tiết kiệm. Lãi tiết kiệm chỉ ghi như một khoản tiền vào.
- App native trên store.
- Nhập khi không có mạng. Bản đầu cần có mạng để nhập. Service worker chỉ dùng để cài được lên màn hình chính và lưu sẵn giao diện. *(Claude quyết)*

## 4. Coi là thất bại nếu…

- Ghi một khoản mất hơn ~5 giây trong trường hợp thường gặp.
- AI lưu sai mà người dùng không được xem lại trước (luôn phải có bước xác nhận).
- Số nợ hoặc lãi tính ra không khớp khi người dùng tự tính tay theo quy tắc ở mục 6.
- Dữ liệu tiền của người này lộ sang người khác, hoặc bị mất.

## 5. Cách nhập

### Gõ tự nhiên
Ô nhập luôn nằm ở đáy màn hình, kiểu ô chat, có nút 📷 bên cạnh. Ví dụ:

| Gõ | Hiểu thành |
|---|---|
| trà sữa 35k | Ra · Ăn uống · 35.000 · hôm nay |
| đổ xăng 50k hôm qua | Ra · Đi lại · 50.000 · hôm qua |
| lương 12tr | Vào · Lương · 12.000.000 |
| lãi tiết kiệm 150k | Vào · Lãi tiết kiệm · 150.000 |
| gửi mẹ 2tr | Ra · Gia đình · 2.000.000 |
| cho Tuấn mượn 2tr lãi 2% | Mở khoản cho mượn: Tuấn, gốc 2tr, 2%/tháng |
| Tuấn trả 500k | Trả nợ cho khoản của Tuấn |
| mượn Lan 1tr | Mở khoản đi mượn: Lan, 1tr |

Cách viết số tiền phải hiểu được: `35k`, `35.000`, `2tr`, `2 triệu`, `1tr2` (= 1.200.000), `1,5tr`.

### Chụp hoá đơn
Chụp hoặc chọn ảnh, AI đọc ra tổng tiền, tên cửa hàng, ngày, rồi đoán danh mục. Ảnh được lưu kèm giao dịch để xem lại.

### Thẻ xác nhận
Sau khi AI hiểu, app hiện một thẻ cho xem trước: loại, danh mục, số tiền, ngày, ghi chú, người (nếu là nợ). Người dùng có thể bấm **Lưu**, sửa từng trường, hoặc huỷ. Nếu AI không chắc, ví dụ tên người trùng hoặc không đọc được số tiền, thẻ sẽ hỏi lại hoặc đánh dấu trường cần kiểm tra.

## 6. Quy tắc nợ và lãi

Áp dụng giống nhau cho **cho mượn** và **đi mượn**, chỉ khác chiều tiền.

- Mỗi khoản nợ gồm: người, gốc ban đầu, ngày bắt đầu, lãi suất %/tháng (được phép là 0).
- **Lãi đơn** tính trên **gốc còn lại**. Lãi không cộng vào gốc.
- Cách đếm thời gian *(Claude quyết)*: mỗi **tháng tròn theo lịch** tính là 1 tháng, phần ngày lẻ còn lại tính theo ngày. Ví dụ 1/2 → 1/3 là đúng 1 tháng (2%). 1/2 → 16/3 là 1 tháng + 15 ngày, tức 2% + 15/30 × 2%. Số ngày đếm theo hiệu hai ngày, không tính ngày bắt đầu.
- Sau mỗi lần trả, lãi **tính lại từ ngày trả** trên gốc còn lại mới. *(Claude quyết)*
- Nếu tiền trả ít hơn lãi đang có, phần lãi chưa trả được **giữ riêng thành "lãi còn nợ"**, cộng vào lần trả sau, và **không sinh thêm lãi**. *(Claude quyết)*
- Tiền lãi làm tròn tới đồng **tại mỗi lần trả**. Còn số lãi đang chạy chỉ làm tròn khi hiển thị. *(Claude quyết)*
- Có thao tác **"Điều chỉnh / bỏ qua"** để xoá phần lãi hoặc phần gốc còn lại khi chủ app muốn cho qua. Thao tác này không tạo dòng tiền, chỉ ghi lại để xem lịch sử. *(Claude quyết)*
- Khi trả nợ, tiền trả **trừ vào lãi đang chạy trước, phần dư mới trừ vào gốc**.
  - Ví dụ: Tuấn mượn 2.000.000, lãi 2%/tháng. Sau 30 ngày Tuấn trả 500.000 → 40.000 là lãi, 460.000 trừ gốc, gốc còn lại 1.540.000.
- Phần lãi thu được tự ghi thành tiền vào, danh mục "Lãi cho mượn". Với đi mượn thì lãi đã trả ghi thành tiền ra, danh mục "Lãi đi vay".
- Màn hình sổ nợ hiện từng người: gốc còn lại, lãi đang chạy tới hôm nay, lãi suất. Cuối danh sách có tổng "người khác nợ mình" và "mình nợ người khác".
- Khi gốc và lãi đều về 0 thì khoản nợ chuyển sang "đã xong", vẫn xem lại được.
- Một người có thể có nhiều khoản nợ cùng lúc. Nếu người đó trả mà không rõ trả cho khoản nào, mặc định trừ vào khoản cũ nhất.
- Việc cho mượn hoặc đi mượn có tính vào tổng "tiền ra/vào" của tháng không: bản đầu **không tính**. Gốc cho mượn và gốc nhận lại là dòng tiền riêng, hiện ở sổ nợ. Chỉ phần lãi mới tính vào thu/chi. (Đây là đề xuất, chủ app có thể đổi ý.)

## 7. Màn hình

1. **Trang chính**: thanh ngân sách tháng, danh sách giao dịch gần nhất, ô nhập ở đáy.
2. **Lịch**: lưới tháng, mỗi ô ngày hiện tổng ra/vào và biểu tượng các khoản nổi bật. Đầu trang hiện Vào / Ra / Còn lại của tháng.
3. **Thống kê**: biểu đồ theo danh mục và so sánh các tháng.
4. **Sổ nợ**: chia hai tab, cho mượn và đi mượn.
5. **Cài đặt**: danh mục, ngân sách, khoản cố định, đăng xuất.

## 8. Cách làm (đã chọn)

Đã cân nhắc ba cách:

| Cách | Ưu | Nhược |
|---|---|---|
| **A. Web app cài lên điện thoại (PWA)** ✅ | Làm một lần, dùng mọi nơi; có link để khoe portfolio | Thông báo trên iPhone kén hơn; cảm giác chạm kém app thật một chút |
| B. App native (React Native) | Mượt, camera và thông báo tốt nhất | Phải lên store; khó khoe bằng link; bản máy tính gần như phải làm lại |
| C. Bot Telegram + web xem | Nhập nhanh nhất, thông báo có sẵn | Hai thứ phải quản lý; phụ thuộc Telegram; trông giống công cụ hơn sản phẩm |

**Chủ app đã chọn A.** Lý do: vừa dùng hằng ngày được, vừa là thứ đẹp nhất để khoe. Sau này có thể gắn thêm bot Telegram mà không phải làm lại.

Công nghệ (Claude đề xuất, chủ app không phản đối):
- **Next.js** (TypeScript) cho giao diện và phần máy chủ, kèm cấu hình PWA (manifest, service worker, cài lên màn hình chính).
- **Supabase**: Postgres, đăng nhập bằng email, lưu ảnh hoá đơn. Bật Row Level Security để mỗi người chỉ thấy dữ liệu của mình.
- **Claude API** (gọi từ phía máy chủ, không lộ key ra trình duyệt) để hiểu cả chữ gõ lẫn ảnh hoá đơn, trả về dữ liệu có cấu trúc.
- Triển khai lên Vercel (hoặc tương đương) để có link công khai.

## 9. Ràng buộc

- Giao diện tiếng Việt, tiền VND, định dạng `35.000đ`, múi giờ Việt Nam.
- Tối ưu cho điện thoại trước, máy tính sau.
- Chi phí AI phải nhỏ. Vì đăng ký không mở cho người lạ, giới hạn số lần gọi AI mỗi ngày cho mỗi tài khoản ở mức hào phóng là đủ.
- Tiền lưu dạng số nguyên đồng, không dùng số thực.

## 10. Tài khoản demo (chủ app đã chọn)

- Trên trang đăng nhập có nút **"Dùng thử"**. Bấm vào là vào một tài khoản demo dùng chung, đã có sẵn khoảng 2–3 tháng dữ liệu mẫu: chi tiêu, lương, vài khoản cho mượn có lãi, khoản cố định.
- Người xem làm được mọi thứ như người dùng thật, kể cả gõ và chụp hoá đơn bằng AI.
- Dữ liệu demo **tự reset về bản mẫu mỗi ngày**. Dữ liệu mẫu gắn theo ngày hiện tại, để lịch và sổ nợ lúc nào cũng trông "đang chạy".
- Dữ liệu demo nằm trong một tài khoản riêng. Row Level Security bảo đảm tài khoản demo không bao giờ thấy được dữ liệu thật.
- Giới hạn số lần gọi AI riêng cho tài khoản demo, chặt hơn tài khoản thật (cả theo ngày và theo từng phiên). Hết lượt thì hiện thông báo thân thiện.
- Tài khoản demo không được đổi mật khẩu, không được xuất dữ liệu, không được xoá tài khoản.

## 11. Chi phí và sao lưu (chủ app đã chọn)

- Dùng **gói miễn phí** (Supabase free, Vercel hobby). Chi phí duy nhất là AI, ở mức vài chục nghìn đồng/tháng.
- Có nút **"Xuất dữ liệu"** trong Cài đặt, tải về toàn bộ giao dịch và sổ nợ dưới dạng JSON (đầy đủ, nhập lại được) và CSV (mở bằng Excel).
- Mỗi tuần tự động sao lưu một bản, cách làm do người làm tự chọn (ví dụ một tác vụ theo lịch xuất ra Supabase Storage hoặc gửi email). Giữ vài bản gần nhất. *(Claude quyết)*
- Gói miễn phí của Supabase sẽ tạm dừng dự án nếu 7 ngày không có hoạt động. Cần có cách giữ dự án luôn chạy, ví dụ tác vụ sao lưu theo lịch ở trên cũng đủ để tính là có hoạt động.

## 12. Để người làm tự quyết

- Bộ danh mục mặc định cụ thể và biểu tượng của từng danh mục.
- Cấu trúc bảng dữ liệu chi tiết.
- Thư viện biểu đồ và thư viện giao diện.
- Cách cài đặt nhắc nhở cho khoản cố định (thông báo đẩy, hoặc hiện trong app khi mở ra).
- Câu lệnh gửi cho AI và cách xử lý khi AI trả về kết quả không hợp lệ.
- Thứ tự làm các tính năng.
