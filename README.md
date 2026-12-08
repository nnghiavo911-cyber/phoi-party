# Phổi Party 🫁

App giải trí chạy trên máy, mô phỏng **rít khói**, **thở oxi**, **thổi/hút bóng** và chơi chung với các máy khác trong **cùng mạng Wi‑Fi/LAN**. App tự cập nhật thẳng từ GitHub.

| Trạm | Làm gì |
|---|---|
| 🚬 **Khói** | Giữ để rít (than đỏ rực, điếu ngắn dần), thả ra để nhả khói. Rít đầy rồi nhấp nhanh để thổi **vòng khói**. |
| 🫁 **Oxi** | Bình oxi, bình tạo ẩm sủi bọt, quả cầu nhịp thở. Chế độ **Thở theo nhịp** 4‑4‑4‑4 có chấm điểm đúng nhịp. |
| 🎈 **Bóng** | **Thổi bóng** (căng quá là nổ, có confetti), **Hút bóng** (màn hình méo, đổi màu, chữ cười bay lên). |

**Giữ** bằng: nút tròn, phím **Space**, hoặc **thổi vào micro** (bật nút micro trên thanh trên cùng).

## Chơi chung trong mạng

- Mở app trên nhiều máy cùng Wi‑Fi → các máy **tự thấy nhau** (cột “Trong mạng”).
- Bấm vào một người (hoặc **Mọi người**) để chọn người nhận, rồi:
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

- Mọi thứ trong `core/` (giao diện, 3 trạm, lõi mạng) **tự cập nhật** trên mọi máy.
- Điện thoại đang mở trang cũng tự tải lại khi máy chủ của nó lên bản mới.
- `shell/` (vỏ Electron) hiếm khi đổi; nếu đổi thì tăng `version` trong `package.json`, đặt `minShell` trong `core/version.json`, và đẩy tag mới để có bộ cài mới. Máy cũ sẽ hiện nút “cần cài lại app”.
- Bấm ảnh đại diện → **Kiểm tra cập nhật** để kiểm tra ngay.

### Phát hành bản mới
```bash
# sửa code trong core/ rồi:
bash scripts/bump.sh "Mô tả thay đổi"      # tăng version, commit, push
```
Xong — các máy đang mở app sẽ tự lên bản mới trong vài phút.

### Đẩy lên GitHub lần đầu
```bash
brew install gh && gh auth login     # Windows: winget install GitHub.cli
bash scripts/publish.sh              # tạo repo public "phoi-party", đẩy code, dựng bộ cài
```
Repo cần **public** để các máy tải cập nhật không cần đăng nhập.

## Cấu trúc

```
core/                 ← tự cập nhật
  version.json        phiên bản lõi (+ minShell)
  server.js           HTTP + WebSocket + tìm máy qua UDP 47801 + chuyển tin giữa các máy
  web/                giao diện (desktop & điện thoại dùng chung)
    js/stations/      smoke.js · oxygen.js · balloon.js
shell/                ← vỏ app, theo bộ cài
  main.js             Electron
  headless.js         chạy không cửa sổ
  bootstrap.js        nạp lõi + nạp lại nóng
  updater.js          tải core/ từ GitHub
  config.json         repo GitHub để lấy cập nhật
scripts/              publish.sh · bump.sh
.github/workflows/    dựng .dmg / .exe khi đẩy tag v*
```

Quy tắc khi sửa `core/`: chỉ dùng module có sẵn của Node; thư viện ngoài thì thêm vào `shell/bootstrap.js` và truyền qua `deps`.

Cổng: HTTP/WebSocket `47800` (tự nhảy sang cổng kế nếu bận), tìm máy UDP `47801`.

---
Đây là app mô phỏng cho vui — không có khói, oxi hay khí thật nào cả.
