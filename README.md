# Phổi Party 🫁

App giải trí chạy trên máy, mô phỏng **rít khói**, **thở oxi**, **thổi/hút bóng** và chơi chung với các máy khác trong **cùng mạng Wi‑Fi/LAN**. App tự cập nhật thẳng từ GitHub.

Từ bản **1.1**, Phổi Party là **đồ chơi trên desktop, góc nhìn thứ nhất**: điếu thuốc, mặt nạ oxi và quả bóng hiện thẳng trên màn hình nền, như đang cầm trước mặt bạn. Không có khung cửa sổ, hình nền vẫn giữ nguyên, app không cướp focus. Chuột chỉ bị "bắt" khi bạn trỏ vào món đồ.

| Món | Làm gì |
|---|---|
| **Điếu thuốc** | Đi vào từ cạnh dưới. Giữ chuột lên điếu để rít (than đỏ, tàn dài ra), thả để nhả khói. Rít đầy rồi nhấp nhanh để thổi **vòng khói**. Các nút: Điếu mới · Thổi sang · Gạt tàn. |
| **Mặt nạ oxi** | Bình oxi ở góc trái, có đồng hồ và bình tạo ẩm. Đeo mặt nạ, giữ để hít. Các nút: Nạp bình · Chia oxi · Thở theo nhịp 4‑4‑4‑4. |
| **Bóng bay** | Thổi (căng quá thì **BÙM!**), hút bóng (cười khúc khích), hoặc thả bay sang máy người khác. |

Phong cách vẽ: truyện tranh viễn Tây cổ điển (nét mực, đổ bóng cel, hạt giấy), toàn bộ vẽ bằng canvas, không dùng emoji hay ảnh 3D.

### Ba phần của app
- **Lớp phủ desktop**: trong suốt, luôn nằm trên, bỏ qua chuột ở mọi chỗ trừ món đồ, mỗi màn hình một lớp. Có **bảng chọn nổi** nhỏ (kéo đi đâu cũng được, thu gọn thành huy hiệu).
- **Truy cập nhanh**: biểu tượng mũ trên **thanh menu (macOS) / khay hệ thống (Windows)** và phím tắt toàn cục:
  - `⌘/Ctrl+⌥/Alt+1/2/3`: bật/tắt Điếu thuốc / Mặt nạ / Bóng
  - `⌘/Ctrl+⌥/Alt+Space`: rít một hơi
  - `⌘/Ctrl+⌥/Alt+0`: cất món đồ
  - `⌘/Ctrl+⌥/Alt+P`: mở cửa sổ chính

  Phím tắt đổi được trong Cài đặt.
- **Cửa sổ chính**: chỉ để quản lý Kho đồ, Người trong mạng, Cài đặt (kích thước, vị trí, độ đậm khói, âm thanh, quyền nhận) và Cập nhật. Cửa sổ tự thu lại khi bạn dùng một món đồ.

### Quyền nhận và chống spam
Bạn chọn được ai được gửi cho mình: **Mọi người**, **Chỉ cảm xúc** hoặc **Không ai**. Ngoài ra có **Không làm phiền**, **Tắt tiếng** và **Chặn** từng người, cùng giới hạn số lượt nhận trong mỗi 10 giây.

## Chơi chung trong mạng

- Mở app trên nhiều máy cùng Wi‑Fi → các máy **tự thấy nhau** (cột “Trong mạng”).
- Chọn người nhận trong tab **Người** của cửa sổ chính, trên bảng chọn nổi hoặc trong menu khay (hoặc chọn **Mọi người**), rồi:
  - 💨 **Thổi sang**: khói tràn vào màn hình họ (họ vẩy chuột/vuốt để xua)
  - 🫧 **Chia oxi**: bơm thêm 20% bình cho họ
  - 🎈 **Chuyền**: quả bóng bay lên trên màn hình họ, bấm vào để bắt
  - 👋 😂 ❤️ 🔥: thả cảm xúc
- Thấy người khác đang làm gì theo thời gian thực (đang rít, đang hút bóng…).
- **Điện thoại (iOS/Android)**: không cần cài, quét mã QR ở cột phải (hoặc gõ địa chỉ `http://IP:47800`). Có thể “Thêm vào màn hình chính” để dùng như app.
- Không tự thấy nhau (mạng công ty/khách sạn chặn phát sóng)? Gõ IP máy kia vào ô **“Nhập IP máy kia”**.

> Lần đầu mở, macOS/Windows sẽ hỏi cho phép mạng nội bộ / tường lửa → chọn **Cho phép**.

## Cài đặt

### Cách 1 — Bộ cài (khuyên dùng)
Vào tab **Releases** của repo, tải:
- macOS: `PhoiParty-x.y.z-arm64.dmg` (Mac M1/M2/M3…) hoặc `-x64.dmg` (Mac Intel)
- Windows: `PhoiParty-Setup-x.y.z.exe`

App chưa ký số nên lần đầu mở:
- **macOS**: chuột phải vào app → **Open** → **Open**. Nếu báo “bị hỏng”, chạy `xattr -cr "/Applications/Phoi Party.app"`.
- **Windows**: SmartScreen → **More info** → **Run anyway**.

### Cách 2 — Chạy từ mã nguồn
```bash
git clone https://github.com/<bạn>/phoi-party.git
cd phoi-party
npm install
npm start          # mở app desktop
npm run serve      # hoặc chạy không cửa sổ (máy chủ phụ, Linux, Raspberry Pi)
```

## Tự cập nhật hoạt động thế nào

```
GitHub (nhánh main)                    Mỗi máy
  core/version.json  ── 5 phút/lần ──▶  so phiên bản
  core/  (giao diện + lõi mạng)  ────▶  tải zip, bung vào thư mục dữ liệu,
                                         nạp lại nóng — không cần cài lại
```

- Mọi thứ trong `core/` (lớp phủ, món đồ, cửa sổ chính, khay, lõi mạng) **tự cập nhật** trên mọi máy.
- Mỗi bản lõi đều được **ký Ed25519** (`core/manifest.json` chứa sha256 của từng tệp, `core/manifest.sig` là chữ ký). App chỉ nhận bản cập nhật có chữ ký khớp khóa công khai trong `shell/config.json`, mọi tệp khớp hash và không có tệp thừa. Bản bị sửa sẽ bị từ chối với trạng thái "không tin cậy".
- Điện thoại đang mở trang cũng tự tải lại khi máy chủ của nó lên bản mới.
- `shell/` (vỏ Electron) hiếm khi đổi; nếu đổi thì tăng `version` trong `package.json`, đặt `minShell` trong `core/version.json`, và đẩy tag mới để có bộ cài mới. Máy cũ sẽ hiện nút “cần cài lại app”.
- Bấm ảnh đại diện → **Kiểm tra cập nhật** để kiểm tra ngay.

### Phát hành bản mới
```bash
# sửa code trong core/ rồi:
bash scripts/bump.sh "Mô tả thay đổi"      # tăng version, ký lõi, commit, push
```
Khóa ký riêng nằm ở `~/.phoi-party/signing-key.pem` (tạo bằng `node scripts/keygen.js`). **Sao lưu khóa này và không bao giờ commit nó.** Mất khóa thì các máy đã cài sẽ không nhận được bản lõi mới nữa, phải phát hành vỏ mới có khóa công khai mới. Nếu chỉ muốn ký lại sau khi sửa tay: `node scripts/sign-core.js`.
Xong — các máy đang mở app sẽ tự lên bản mới trong vài phút.

### Đẩy lên GitHub lần đầu
```bash
brew install gh && gh auth login     # Windows: winget install GitHub.cli
bash scripts/publish.sh              # tạo repo public "phoi-party", đẩy code, dựng bộ cài
```
Repo cần **public** để các máy tải cập nhật không cần đăng nhập.

## Cấu trúc

```
core/                    ← tự cập nhật (có ký)
  version.json           phiên bản lõi (+ minShell)
  manifest.json/.sig     hash từng tệp + chữ ký Ed25519
  server.js              HTTP + WebSocket + tìm máy UDP + người chơi desktop ảo + quyền nhận
  desktop.js             lớp phủ từng màn hình, cửa sổ chính, khay/menu bar, phím tắt
  assets/                biểu tượng khay
  web/
    overlay.html         lớp phủ trong suốt (overlay/overlay.js, .css)
    desk.html            cửa sổ chính (desk/desk.js, .css)
    items/               engine.js (máy trạng thái Enter/Idle/Active/Effect/Exit/Receive)
                         art.js (bảng màu, nét mực, ống phối cảnh) · particles.js
                         cigarette.js · oxygen.js · balloon.js · index.js
    index.html, js/      giao diện điện thoại / trình duyệt
shell/                   ← vỏ app, đi theo bộ cài
  main.js · headless.js · bootstrap.js · updater.js (xác minh chữ ký) · config.json
scripts/                 publish.sh · bump.sh · keygen.js · sign-core.js · render-assets.js
.github/workflows/       dựng .dmg / .exe khi đẩy tag v*
```

Xem thử một món đồ trong trình duyệt (không cần mạng): `http://127.0.0.1:47800/overlay.html?demo=smoke` (hoặc `oxygen`, `balloon`).

Chạy bản dev song song với app đã cài:
```bash
PHOI_USER_DIR=/tmp/phoi-dev PHOI_PORT=47910 npx electron .
```

Quy tắc khi sửa `core/`: chỉ dùng module có sẵn của Node; thư viện ngoài thì thêm vào `shell/bootstrap.js` và truyền qua `deps`.

Cổng: HTTP/WebSocket `47800` (tự nhảy sang cổng kế nếu bận), tìm máy UDP `47801`.

---
Đây là app mô phỏng cho vui — không có khói, oxi hay khí thật nào cả.
