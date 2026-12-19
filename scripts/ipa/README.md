# Hướng dẫn sinh âm thanh mẫu IPA bằng Amazon Polly

Thư mục này dùng để tạo **156 file âm thanh mẫu đợt 1** (`MP3`) cho bảng 44 âm IPA (**P1: 88 file**) và 18 cặp âm tối thiểu (**P2: 68 file**, 34 từ duy nhất × 2 giọng Mỹ/Anh) dựa trên `docs/ipa-audio-recording-list.md`.

> **Lưu ý về P1 (44 âm đơn lẻ):** Amazon Polly không đọc tự nhiên được các phụ âm vô thanh đứng rời (dễ bị thêm âm `/ə/`). Vì vậy, ở đợt giọng máy này, mỗi file P1 đọc **từ ví dụ đầu tiên chứa âm đó** kèm thẻ `<phoneme alphabet="ipa">` (ví dụ `ipa-theta` đọc `think` với `/θɪŋk/`). Khi thu giọng người thật sau này, chỉ cần chép đè đúng tên file vào `public/audio/ipa/us/phonemes/` và `uk/phonemes/`.

## 1. Cài AWS CLI (trên macOS)

```bash
brew install awscli
aws --version
```

*(Hoặc tải bộ cài chính thức tại trang chủ AWS CLI.)*

## 2. Cấu hình tài khoản AWS trên máy của bạn

Chạy lệnh sau và tự nhập `AWS Access Key ID`, `AWS Secret Access Key`, và vùng mặc định (ví dụ `us-east-1` — hỗ trợ đầy đủ giọng Neural `Joanna` và `Amy`):

```bash
aws configure
```

- **Tuyệt đối không** dán khóa AWS vào mã nguồn, file `.env` trong repo hay gửi qua tin nhắn.
- Script chỉ đọc thông tin đăng nhập từ cấu hình AWS CLI cục bộ (`~/.aws/`).

## 3. Chạy thử `--dry-run` trước (không gọi AWS, không tốn phí)

```bash
./scripts/ipa/generate-polly-audio.sh --dry-run
```

Kiểm tra danh sách 156 file sẽ tạo và **tổng số ký tự** in ở cuối để ước tính chi phí trước khi chạy thật.

*(Muốn đổi giọng mặc định, sửa `VOICE_US` / `VOICE_UK` / `ENGINE` ở đầu file `generate-polly-audio.sh` hoặc truyền biến môi trường, ví dụ `POLLY_VOICE_US=Matthew`.)*

## 4. Chạy tạo file thật

Nên thử 2 file đầu tiên trước:

```bash
./scripts/ipa/generate-polly-audio.sh --limit 2
```

Nghe thử file trong `scripts/ipa/out/` (thư mục này nằm trong `.gitignore`). Nếu ổn, chạy đủ 156 file (script tự bỏ qua các file đã có; thêm `--force` nếu muốn tạo lại từ đầu):

```bash
./scripts/ipa/generate-polly-audio.sh
```

## 5. Đưa file vào ứng dụng và cập nhật manifest

Chép file vừa tạo sang `public/audio/ipa/` rồi cập nhật `public/audio/ipa/manifest.json` để ứng dụng nhận biết file đã có:

```bash
cp -R scripts/ipa/out/* public/audio/ipa/
node scripts/ipa/build-polly-manifest.mjs --sync-public
```

Sau đó mở `/ipa-demo/review` để nghe thử và đánh dấu **Đạt (đã duyệt)** hoặc **Cần thu âm lại** cho từng mục.
