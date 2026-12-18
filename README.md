# Ví Hiểu Ý

Sổ thu chi cá nhân bằng tiếng Việt, cài được lên điện thoại như một app (PWA). Gõ một câu như
"ăn phở 45k" hoặc chụp hoá đơn, Claude hiểu và đưa ra thẻ xác nhận; bấm lưu mới ghi vào sổ.
Có lịch, thống kê, ngân sách tháng, sổ nợ có lãi đơn, khoản cố định, xuất dữ liệu, tài khoản
dùng thử và sao lưu hằng tuần.

Công nghệ: Next.js 15 (App Router), Supabase (Postgres + đăng nhập + Storage), Claude API,
Vercel (chạy web và tác vụ theo lịch). Tất cả dùng gói miễn phí, chỉ AI là tốn tiền.

## 1. Chạy trên máy (local)

Cần: Node.js 22, Docker.

```bash
npm install
npx supabase start          # bật Supabase local (Postgres, Auth, Storage) và chạy migration
cp .env.example .env.local  # rồi điền các giá trị bên dưới
npx tsx --env-file=.env.local scripts/create-local-users.ts   # tạo tài khoản chủ app + demo
npm run dev                 # mở http://localhost:3000
```

Điền `.env.local` cho máy local:

- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`: lấy từ
  `npx supabase status` (API URL, anon key, service_role key).
- `OWNER_EMAIL`, `OWNER_PASSWORD`: tài khoản của bạn trên máy local (script ở trên tạo nó).
- `DEMO_EMAIL`, `DEMO_PASSWORD`: tài khoản dùng thử (script tạo và đánh dấu `is_demo`).
- `CRON_SECRET`: một chuỗi ngẫu nhiên bất kỳ, ví dụ `openssl rand -hex 32`.
- `AI_FAKE=1` nếu muốn chạy không cần Claude (bộ hiểu câu giả, đủ để thử giao diện).
  Để `AI_FAKE=0` thì cần khoá Anthropic (xem mục 4).

Sau mỗi lần `npx supabase db reset`, chạy lại script `create-local-users.ts`.

Kiểm tra:

```bash
npm test                 # unit test (Vitest)
npx supabase test db     # test database (pgTAP): RLS, các hàm SQL
npx tsc --noEmit && npm run lint && npm run build
```

Gọi thử tác vụ theo lịch trên máy (cần `CRON_SECRET` trong môi trường):

```bash
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/reset-demo
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/backup
```

## 2. Tạo project Supabase (bản thật)

1. Tạo project mới trên [supabase.com](https://supabase.com) (gói Free). Chọn vùng gần
   Việt Nam (ví dụ Singapore).
2. **Tắt đăng ký công khai**: Authentication → Sign In / Providers → tắt "Allow new users to sign up".
   App chỉ có đăng nhập và nút "Dùng thử", không có trang đăng ký.
3. **Chạy migration** từ máy của bạn:

   ```bash
   npx supabase login
   npx supabase link --project-ref <mã-project>
   npx supabase db push
   ```

   Migration tạo bảng, Row Level Security, hàm SQL, hai bucket Storage (`receipts`, `backups`)
   và trigger tự tạo hồ sơ + 16 danh mục mặc định cho mỗi tài khoản mới.
4. **Tạo tài khoản chủ app SAU khi chạy migration** (để trigger kịp tạo hồ sơ và danh mục):
   Authentication → Users → Add user → Create new user, điền email + mật khẩu, tích
   "Auto Confirm User".
5. **Tạo tài khoản demo** cũng như trên (email và mật khẩu này sẽ là `DEMO_EMAIL`,
   `DEMO_PASSWORD`), rồi đánh dấu nó là demo trong SQL Editor:

   ```sql
   update public.profiles set is_demo = true
   where user_id = (select id from auth.users where email = '<email-demo>');
   ```

   Tài khoản demo không xuất dữ liệu và mỗi ngày tự về dữ liệu mẫu. App không có chỗ đổi mật
   khẩu, nhưng người đang dùng thử vẫn có thể gọi thẳng Auth API để đổi. Khi đó tác vụ reset
   hằng ngày đặt lại mật khẩu về `DEMO_PASSWORD`, và nút "Dùng thử" cũng tự đặt lại một lần
   rồi thử đăng nhập lại. Nên bật thêm Authentication → Providers → Email → "Secure password
   change": phiên đăng nhập đã quá 24 giờ thì muốn đổi mật khẩu phải nhập mã gửi về email
   (hộp thư demo không ai đọc). Phiên mới vẫn đổi được, nên hai cơ chế tự đặt lại ở trên vẫn cần.
   Đừng bao giờ đặt `is_demo` cho tài khoản thật: tác vụ reset sẽ xoá sạch dữ liệu của nó.
6. Lấy khoá ở Project Settings → API: Project URL, anon key, service_role key.

## 3. Biến môi trường

| Biến | Dùng ở đâu | Ghi chú |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | trình duyệt + server | URL project Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | trình duyệt + server | anon key (công khai được, RLS bảo vệ dữ liệu) |
| `SUPABASE_SERVICE_ROLE_KEY` | **chỉ server** | bỏ qua RLS, tuyệt đối không để lộ |
| `DEMO_EMAIL` | **chỉ server** | email tài khoản dùng thử |
| `DEMO_PASSWORD` | **chỉ server** | mật khẩu tài khoản dùng thử (nút "Dùng thử" đăng nhập hộ) |
| `CRON_SECRET` | **chỉ server** | khoá bảo vệ hai tác vụ theo lịch |
| `ANTHROPIC_API_KEY` | **chỉ server** | khoá Claude API |
| `ANTHROPIC_MODEL` | chỉ server | mặc định `claude-haiku-5-5` |
| `AI_FAKE` | chỉ server | `1` = dùng bộ hiểu câu giả, không gọi Claude; bản thật để `0` |
| `OWNER_EMAIL`, `OWNER_PASSWORD` | chỉ script local | dùng cho `scripts/create-local-users.ts`, không cần trên Vercel |

Biến không có tiền tố `NEXT_PUBLIC_` không bao giờ được gửi xuống trình duyệt.

## 4. Khoá Anthropic (Claude)

- Trên máy: đăng nhập bằng `ant auth login`, hoặc đặt `ANTHROPIC_API_KEY` trong `.env.local`.
- Trên Vercel: đặt `ANTHROPIC_API_KEY` trong Environment Variables.
- Giới hạn có sẵn: tài khoản thật 100 lần gọi AI/ngày; demo 300 lần/ngày tổng và 15 lần mỗi
  trình duyệt.

## 5. Đưa lên Vercel

1. Đẩy code lên GitHub, rồi trên [vercel.com](https://vercel.com) chọn Add New → Project và
   import repo (gói Hobby). Framework tự nhận là Next.js.
2. Settings → Environment Variables: thêm tất cả biến ở bảng trên (trừ `OWNER_*`), với
   `AI_FAKE=0`. `CRON_SECRET` là một chuỗi ngẫu nhiên dài, ví dụ `openssl rand -hex 32`.
   Vercel tự gửi `Authorization: Bearer <CRON_SECRET>` khi chạy tác vụ theo lịch.
3. Deploy. Tác vụ theo lịch trong `vercel.json` (giờ UTC):
   - `/api/cron/reset-demo` lúc `0 17 * * *` = 00:00 giờ Việt Nam mỗi ngày: đưa tài khoản demo
     về dữ liệu mẫu (khoảng 3 tháng, tính theo ngày hôm nay) và xoá ảnh hoá đơn của demo.
   - `/api/cron/backup` lúc `0 18 * * 0` = 01:00 sáng thứ Hai giờ Việt Nam: lưu bản sao lưu
     JSON của mỗi tài khoản thật vào Storage `backups/<user_id>/<ngày>.json`, giữ 4 bản mới
     nhất. Tác vụ này cũng giữ project Supabase Free không bị tạm dừng vì 7 ngày không hoạt động.
4. Chạy reset demo lần đầu (không cần chờ tới nửa đêm): Vercel → Settings → Cron Jobs → Run,
   hoặc dùng `curl` như ở mục 1 với địa chỉ thật.

Lấy lại bản sao lưu: Supabase → Storage → `backups` → tải file JSON, rồi vào app → Cài đặt →
"Khôi phục" để nhập lại. App chỉ nhận file tới 4 MB (Vercel giới hạn mỗi yêu cầu 4,5 MB). File
lớn hơn: chạy app trên máy, trỏ `.env.local` vào project thật, nâng `MAX_RESTORE_BYTES`
(`src/lib/restore-limit.ts`) và `bodySizeLimit` (`next.config.ts`), rồi khôi phục từ đó.

## 6. Đồng bộ trực tiếp giữa các tab/thiết bị (Realtime)

Mở app ở hai tab (hoặc điện thoại + máy tính) cùng một tài khoản: lưu ở tab này, tab kia tự cập nhật, không cần tải lại.

**Cách hoạt động.** `src/components/LiveSync.tsx` (gắn một lần trong layout của app) mở một kênh Supabase Realtime (`postgres_changes`) cho các bảng `transactions`, `debts`, `debt_events`, `categories`, `recurring_items`, `profiles`, `wallets`, `savings_moves`, lọc theo `user_id` của người đang đăng nhập và dùng JWT của họ. Sự kiện chỉ là tín hiệu "có thay đổi": nội dung bị bỏ qua, app gọi `router.refresh()` để lấy lại dữ liệu qua đường server/RLS bình thường (gộp trong 300 ms, tối đa một lần mỗi 3 giây). Quy tắc "bận" (`src/lib/live-sync.ts`): nếu đang mở sheet/hộp thoại, đang gõ vào ô nhập, hoặc ô ghi nhanh còn chữ thì **không** làm mới, đợi xong mới làm mới. Khi tab hiện lại sau hơn 10 giây ẩn, khi có mạng lại, hoặc khi kết nối lại kênh, app cũng làm mới một lần (cùng quy tắc bận). Tài khoản dùng thử (một tài khoản chung) không bật tính năng này. Vì DELETE không lọc được theo người, mọi lần xoá (kể cả lần đặt lại hằng ngày của tài khoản dùng thử) đều đánh thức các tab của bạn để làm mới một lần (đã gộp và giới hạn 3 giây).

Về quyền riêng tư: INSERT/UPDATE được RLS lọc theo từng người. DELETE thì Realtime không lọc được theo người và chỉ mang khoá chính (một uuid ngẫu nhiên; riêng bảng `profiles` là uuid tài khoản, chỉ phát ra khi xoá tài khoản), nên app **không** đặt `replica identity full` (sẽ làm lộ nội dung dòng bị xoá cho người khác); xem chú thích trong `supabase/migrations/0006_realtime.sql`.

**Bật trên project Supabase thật (chủ app tự chạy).** Realtime mặc định đã bật trên project hosted; chỉ cần đưa các bảng vào publication:

1. Từ máy của bạn, đã `npx supabase link --project-ref <ref>`: chạy `npx supabase db push` (áp dụng `0006_realtime.sql`). Hoặc dán nội dung file `supabase/migrations/0006_realtime.sql` vào **SQL Editor** của dashboard và chạy (chạy lại nhiều lần vẫn an toàn).
2. Kiểm tra: Dashboard → Database → Publications → `supabase_realtime` có đủ 6 bảng trên (sau migration 0007 là 8, thêm `wallets` và `savings_moves`) (hoặc **Realtime** → Inspector; trong **Table Editor**, mỗi bảng có nút "Enable Realtime" tương đương).
3. Không cần biến môi trường mới, không cần deploy thêm ngoài bản app này.

Giới hạn gói Free: 200 kết nối đồng thời và 2 triệu tin nhắn mỗi tháng (mỗi tab mở = 1 kết nối). Hai con số này lấy từ tài liệu Supabase, hãy xem lại trên trang giá của họ. Dùng một mình thì thường đủ; nếu vượt, app vẫn chạy bình thường, chỉ là không tự cập nhật (vẫn làm mới khi tab hiện lại).

## 7. Ví: tài khoản và ví tiết kiệm (migration 0007)

Màn **Ví** (`/vi`, mở từ dòng dưới số dư ở Trang chính hoặc từ Cài đặt → Ví) ghi số dư tài khoản và các ví tiết kiệm, mỗi cái với số dư lúc tạo ví. Gửi vào tiết kiệm trừ tài khoản, rút từ tiết kiệm ("rút ruột công trình") cộng lại vào tài khoản; bảng theo tháng cho biết mỗi tháng gửi vào, rút ra và tiết kiệm ròng bao nhiêu. Số dư không được lưu mà tính lại từ số dư ban đầu + các khoản gửi/rút + thu chi trong sổ (mua bằng thẻ trừ vào tài khoản khi trả thẻ, xem mục 7.1; khoản ở Sổ nợ chỉ tính khi bật "Tiền đi qua tài khoản", xem mục 7.2). Mọi thứ cũ (tổng tháng, sổ nợ, thống kê, ngân sách) giữ nguyên.

**Chủ app tự chạy migration `0007_wallets.sql` trên Supabase thật, TRƯỚC khi đưa bản app mới lên Vercel (hãy chạy migration xong rồi mới deploy bản mới):**

1. Từ máy của bạn: `npx supabase link --project-ref <ref>` (nếu chưa), rồi `npx supabase db push`. Hoặc mở Dashboard → **SQL Editor**, dán toàn bộ nội dung `supabase/migrations/0007_wallets.sql` và bấm Run (chạy một lần là đủ, đừng chạy lại).
2. Kiểm tra: Dashboard → Table Editor có hai bảng `wallets` và `savings_moves`; Database → Publications → `supabase_realtime` có thêm hai bảng này (để hai tab tự cập nhật).
3. Deploy bản app mới. Không cần biến môi trường mới.

Nếu lỡ deploy trước: đồng bộ trực tiếp của các bảng cũ vẫn chạy bình thường (ví dùng kênh Realtime riêng, lỗi thì im lặng thử lại vài lần rồi thôi), Trang chính vẫn chạy bình thường (chỉ không có dòng Ví) và xuất dữ liệu vẫn được; màn Ví báo lỗi cho tới khi chạy migration.

Migration cũng cập nhật hai hàm: khôi phục từ file sao lưu giữ cả ví và khoản gửi/rút (file sao lưu cũ không có ví thì ví hiện tại được giữ nguyên), và tài khoản dùng thử được xoá ví mỗi ngày cùng dữ liệu mẫu. Realtime: mục 6 nay có 8 bảng (9 với bảng `cards` của migration 0008).

### 7.1 Thẻ & trả sau (migration 0008)

Trong **Sổ nợ**, mục **Thẻ & trả sau** (trên hai tab) giữ thẻ tín dụng và ví trả sau (HSBC, SPaylater…): tên, ngày đến hạn trong tháng (có thể để trống) và lãi khi trễ hạn (chỉ để xem, app không tự tính). Khi ghi một khoản chi, dòng **Trả bằng** chọn "Tài khoản" hoặc một thẻ; mua bằng thẻ thì khoản chi vẫn vào tổng tháng như thường, đồng thời thành một món nợ của thẻ. Trang thẻ (`/so-no/the/<id>`) có **Trả thẻ** (trả các món cũ trước), **Ghi lãi / phí** (một khoản chi nhóm "Lãi đi vay" trả bằng thẻ), **Sửa thẻ**, **Xoá thẻ** (khi hết nợ). Số dư Tài khoản chỉ giảm khi trả thẻ, đúng bằng phần gốc của các món mua. Trang chính nhắc từ 3 ngày trước hạn; Lịch có dấu thẻ ở ngày đến hạn. Thẻ mới có thể nhận các khoản "Đi mượn" cùng tên đang mở (ví dụ khoản SPaylater ghi từ trước). Món mua đã được trả một phần thì không sửa số tiền, ngày, thẻ hay xoá được nữa.

Migration chạy tự động khi deploy (mục 8). Nó thêm bảng `cards` (vào cả Realtime), hai cột `card_id`, `purchase_transaction_id` trên `debts` (dữ liệu cũ để trống), và cập nhật `commit_entry`, khôi phục sao lưu (file cũ không có thẻ thì thẻ hiện tại được giữ) và dữ liệu dùng thử (một "Thẻ tín dụng" hạn ngày 10).

### 7.2 Tiền đi qua tài khoản (migration 0010)

Mỗi khoản cho mượn / đi mượn và mỗi lần trả nợ có ô **Tiền đi qua tài khoản**. Bật thì phần gốc cộng trừ vào số dư Tài khoản đúng ngày đó (cho mượn trừ, nhận trả cộng; đi mượn cộng, trả nợ trừ); tắt thì chỉ ghi sổ. Gõ ở ô nhập thì ô bật sẵn, trừ khi câu có "bằng đồ" hoặc "mua dùm/giùm/hộ/lại"; ghi trả trên trang Sổ nợ thì tắt sẵn. Lãi của một lần trả không qua tài khoản vẫn vào thu chi tháng nhưng không đụng số dư. Bỏ lãi / bỏ gốc và nợ thẻ không có ô này (thẻ trừ khi trả thẻ). Khoản cũ trước bản này đều tắt, nên số dư không đổi khi cập nhật; muốn tính thì sửa khoản hoặc lần trả và bật ô. Trang chính và Ví có dòng **Sắp trừ** = tổng các thẻ đang nợ, kèm hạn gần nhất.

### 7.3 Ngân sách theo nhóm, mục tiêu tiết kiệm, nhận xét tháng (migration 0011)

- **Ngân sách theo nhóm**: Cài đặt → bấm một danh mục chi → ô *Ngân sách/tháng* (để trống là bỏ). Thống kê có mục *Ngân sách theo nhóm*; Trang chính có khung *Ngân sách tháng* với mọi nhóm đã đặt (đổi màu khi từ 80%, ghi số vượt); từ 3 nhóm trở lên khung gọn lại thành một dòng *Tổng* nêu tên nhóm vượt hoặc sắp hết, bấm để mở từng nhóm. Khi đã có ngân sách nhóm, *Ngân sách tháng* (ở Trang chính và Cài đặt) tự bằng tổng các nhóm; bỏ hết ngân sách nhóm thì quay về số tự nhập.
- **Mục tiêu tiết kiệm**: khi tạo/sửa ví tiết kiệm, nhập *Mục tiêu* và *Hạn* (tuỳ chọn). Trang Ví hiện phần trăm, số còn thiếu và cần để dành bao nhiêu mỗi tháng tới hạn; Trang chính có khung *Mục tiêu tiết kiệm* (ẩn số tiền khi bấm mắt ẩn số dư).
- **Nhận xét tháng**: Thống kê → *Viết nhận xét*. Claude viết 3–4 câu từ tổng thu chi, chi theo nhóm và ngân sách của tháng (không gửi ghi chú hay tên người trong Sổ nợ). Lưu theo tháng; *Viết lại* tốn thêm một lượt AI trong giới hạn hằng ngày.

Migration thêm cột `categories.monthly_budget`, `wallets.goal_amount`, `wallets.goal_date`, bảng `month_notes`, và cập nhật khôi phục sao lưu cùng dữ liệu dùng thử (reset xoá nhận xét và ngân sách nhóm).

## 8. Tự chạy migration khi deploy

Từ nay mỗi lần deploy lên **Production**, Vercel tự áp dụng các migration còn thiếu vào Supabase thật (script `scripts/migrate.mjs`, chạy tự động trước `next build` qua `prebuild`). Bạn không cần dán SQL vào SQL Editor nữa. Làm một lần như sau:

1. Supabase Dashboard → nút **Connect** → chọn **Session pooler** (IPv4, cổng 5432) và copy chuỗi kết nối, thay `[YOUR-PASSWORD]` bằng mật khẩu database. Đừng dùng "Direct connection": nó chỉ có IPv6, máy build của Vercel không kết nối được.
2. Vercel → Project → Settings → Environment Variables, thêm cho môi trường **Production** (chỉ Production, bỏ chọn Preview và Development):
   - `SUPABASE_DB_URL` = chuỗi ở bước 1. Bật **Sensitive**.
   - `MIGRATE_BASELINE` = `0006`. Database của bạn đã được chạy tay tới `0006`, biến này bảo script ghi nhận 0001 đến 0006 là đã xong (không chạy lại) và chỉ áp dụng từ `0007` trở đi. **Đừng dán `0007_wallets.sql` bằng tay** khi dùng cách này. Nếu đã dán rồi thì đặt `MIGRATE_BASELINE=0007`.
3. Redeploy (Deployments → ⋯ → Redeploy). Trong build log sẽ thấy `baseline: marked ... as applied`, `applied: 0007_wallets.sql`, các lần sau chỉ còn `migrations: up to date`.

`MIGRATE_BASELINE` chỉ có tác dụng ở lần đầu, khi bảng ghi nhận `public.app_migrations` còn trống; sau đó có thể xoá biến này hoặc để nguyên. Database mới tinh (chưa có bảng nào) thì chạy từ 0001, không cần baseline. Nếu `app_migrations` trống mà database đã có dữ liệu mà thiếu `MIGRATE_BASELINE`, script từ chối chạy và báo lỗi, để không chạy lại migration cũ trên dữ liệu thật.

**Khi migration lỗi:** mỗi file chạy trong một transaction riêng cùng với dòng ghi nhận; lỗi thì hoàn tác file đó, in tên file và lỗi, build **thất bại**, và bản deploy cũ vẫn tiếp tục chạy. Mở Vercel → Deployments → build lỗi → Build Logs để đọc nguyên nhân. Hai build chạy cùng lúc không migrate song song (script giữ một khoá advisory của Postgres).

**Preview và máy local không bao giờ đụng vào database thật:** script thoát ngay với dòng `migrations skipped: ...` khi không có `SUPABASE_DB_URL` hoặc khi `VERCEL_ENV` khác `production`. `npm run build` trên máy bạn vì vậy chạy bình thường. Xem trước mà không đổi gì: `SUPABASE_DB_URL=... node scripts/migrate.mjs --dry-run`.

**Thêm migration mới sau này:** tạo `supabase/migrations/0008_ten.sql` (số tăng dần, tên chữ thường), kiểm tra bằng `npx supabase db reset` trên máy, commit và merge vào `main`; lần deploy Production kế tiếp tự chạy. Migration chỉ đi tới, **không có rollback tự động**: muốn sửa hoặc huỷ một thay đổi thì viết migration mới (ví dụ `0009_...` để gỡ), đừng sửa file đã chạy. Thứ tự chạy là thứ tự tên file.

**Bảo mật.** `SUPABASE_DB_URL` không có tiền tố `NEXT_PUBLIC_` nên chỉ dùng lúc build, không bao giờ gửi xuống trình duyệt, và không được commit vào git (đặt trong Vercel, hoặc `.env.local` nếu thử trên máy). Chuỗi này cho toàn quyền với database, ai đọc được Environment Variables của project Vercel là có quyền đó; script che chuỗi kết nối và mật khẩu trong mọi thông báo lỗi. Bảng `app_migrations` bật RLS và không có policy nên API/anon không đọc được. Với kết nối `*.supabase.com`/`*.supabase.co` script dùng SSL nhưng không kiểm tra chuỗi chứng chỉ (`rejectUnauthorized: false`, vì pooler dùng CA riêng); các host khác dùng mặc định của `pg`. Đổi mật khẩu database ở Supabase thì nhớ cập nhật lại biến này.

Kiểm thử script trên Supabase local (không đụng database thật): `npx supabase start` rồi `npm run test:migrate` (xoá schema `public` local, xong chạy `npx supabase db reset` để khôi phục). Phần logic thuần có test trong `npx vitest run`.

## 9. Cài lên điện thoại

- iPhone (Safari): mở trang web → nút Chia sẻ → "Thêm vào MH chính".
- Android (Chrome): mở trang web → menu ⋮ → "Cài đặt ứng dụng" (hoặc "Thêm vào màn hình chính").

App mở toàn màn hình như app thường, có icon riêng.
