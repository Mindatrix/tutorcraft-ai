# TutorCraft V2 Big Update: mục lục và cách giao việc

Nguồn: 4 tệp chuẩn trên Drive, đã sửa theo gói gỡ nghẽn được duyệt ngày 01/01/2027.
Khi thư mục này khác tệp Drive, làm theo thư mục này. Khi khác mã thật, dừng và báo.

## Mục tiêu Mốc A (Pilot)
Học sinh đăng nhập PIN chơi bài, máy chủ ghi kết quả, gia sư thấy Top 5 câu "đúng mà do dự" và gửi thẻ Zalo.

## File
| File | Nội dung | Khi nào |
| --- | --- | --- |
| `00-roadmap-and-rules.md` | Luật, đường dẫn, audit | Mốc A |
| `01-db-schema-rls-rpc.md` | 4 bảng, cột thêm, RLS, 2 RPC | Mốc A |
| `02-hesitation-engine.md` | Điểm H, ghi số liệu | Mốc A |
| `03-fsrs-injection-brief.md` | FSRS, câu ôn, Brief | Mốc A |
| `04-zalo-parent-reports.md` | Thẻ Zalo | Mốc A |
| `05-writing-ai-voice-note.md` | Writing, voice | Dời |
| `06-growth-clone-datamoat-payos.md` | payOS, clone, kho tag | Dời |
| `07-flashcard-smart-images.md` | Ảnh flashcard | Dời |
| `08-four-skills-colearning.md` | 4 kỹ năng (Mốc B) | Sau Pilot |

## Thứ tự giao (mỗi việc một phiên)
| Việc | Nội dung | Spec |
| --- | --- | --- |
| A1 | Audit chỉ đọc + câu SQL kiểm bảng | 00 |
| A2 | Nền: CI cho `feat/gop`, gói `zod` và `server-only`, cờ Pilot | 00 |
| A3 | Migration + RLS + RPC | 01 |
| A4 | Công thức H, FSRS, lọc Top 5, có test | 02, 03 |
| A5 | Ghi số liệu khi học sinh chơi | 02 |
| A6 | Khối Brief ở trang lớp | 03 |
| A7 | Thẻ Zalo + màn xem trước | 04 |
| A8 | Câu ôn trong chơi một mình | 03 |
| A9 | Đồng ý phụ huynh + xóa dữ liệu học sinh | 00 |

Việc của chủ dự án: 2FA; project Supabase thử; `pg_dump` bản thật; chạy SQL; Vercel Pro trước khi mời gia sư.

## Prompt mẫu
```
Đọc CLAUDE.md, docs/specs/v2-update/README.md và <file spec>. Chỉ làm việc <mã>.
Chưa viết code. Trình bày: file tạo mới, file sửa và lý do, vùng không đụng, cách kiểm.
Chỗ nào spec khác mã thật thì nói rõ. Chờ tôi gõ "OK triển khai".
```
