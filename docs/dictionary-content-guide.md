# Hướng dẫn viết file lớp nội dung Từ điển (`scripts/dictionary/content/`)

Tài liệu này dành cho các agent (Claude Code, Anti 1, Anti 2) và biên tập viên cùng viết lại nghĩa, ví dụ và phiên âm cho kho từ điển TutorCraft mà **không xung đột file**.

---

## 1. Quy ước tên file & phân chia công việc
- **Thư mục:** `scripts/dictionary/content/`
- **Quy tắc đặt tên:** `<cap>-<agent>-<so-thu-tu-3-chu-so>.json`
  - Ví dụ: `a1-claude-001.json`, `a1-anti1-002.json`, `b1-anti2-001.json`
  - `<cap>`: `beginner`, `a1`, `a2`, `b1`, `b2`, `c1`, `c2`
  - `<agent>`: tên ngắn không dấu, chữ thường (`claude`, `anti1`, `anti2`, `tutor`, ...)
  - `<so-thu-tu-3-chu-so>`: `001`, `002`, `003`, ...
- **Giới hạn mỗi file:** **tối đa 100 mục** để dễ rà duyệt và tránh xung đột merge.
- **Không trùng `id`:** mỗi `id` chỉ được xuất hiện ở **đúng một file** trong toàn bộ `scripts/dictionary/content/`. Script build (`build-static-dictionary.mjs`) và bộ test (`tests/dictionary-content-layer.test.ts`) sẽ báo lỗi ngay nếu phát hiện trùng `id` hoặc `id` không tồn tại trong kho.
- **Lấy danh sách cần sửa:** đọc hàng đợi đã xếp ưu tiên (nhiều lỗi nhất đứng đầu) tại `tmp/audit/queue-<cap>.json` (chạy `node scripts/dictionary/audit-store.mjs` để tạo mới).

---

## 2. Định dạng JSON bắt buộc

Mỗi file `*.json` là một **mảng JSON** gồm các đối tượng có cấu trúc:

```json
[
  {
    "id": "viwikt-reality",
    "word": "reality",
    "action": "rewrite",
    "ipa": "/riˈæl.ə.ti/",
    "senses": [
      {
        "partOfSpeech": "noun",
        "vietnamese": "Thực tế, sự thật; hiện thực",
        "englishDef": "",
        "exampleEn": "Dreams do not always become reality.",
        "exampleVi": "Ước mơ không phải lúc nào cũng thành hiện thực."
      }
    ]
  }
]
```

### Ý nghĩa từng trường
- `id` *(bắt buộc)*: phải khớp chính xác `id` đang có trong `public/data/dictionary/levels/*.json` (vd `viwikt-reality`, `tc-phrase-get-up`).
- `word` *(bắt buộc)*: khớp từ/cụm của mục tương ứng.
- `action` *(bắt buộc)* — chỉ dùng 1 trong 3 giá trị:
  - `"rewrite"`: viết lại toàn bộ nghĩa và ví dụ.
  - `"keep-meaning-add-example"`: giữ tinh thần nghĩa cũ đã ổn, bổ sung/chuẩn hoá ví dụ Anh–Việt.
  - `"flag-remove"`: đề xuất loại bỏ khỏi bộ từ học (từ quá cổ/hiếm hoặc dạng chia động từ thừa). **Không xoá khỏi kho ngay** — script build tự ghi ra `tmp/audit/flagged-remove.json` để chủ sản phẩm duyệt.
- `ipa` *(tuỳ chọn)*: chuỗi IPA giọng Mỹ bọc trong dấu `/.../` (vd `"/ˈhɑː.spɪ.təl/"`). **Chỉ ghi khi chắc chắn 100%; không chắc thì bỏ trống hoặc không ghi trường này, tuyệt đối không bịa.**
- `senses` *(bắt buộc với `rewrite` và `keep-meaning-add-example`)*: mảng **1 đến 3 nét nghĩa**, mỗi nét gồm:
  - `partOfSpeech`: chỉ dùng 1 trong 8 giá trị hợp lệ của `PartOfSpeech`: `noun`, `verb`, `adjective`, `adverb`, `phrase`, `preposition`, `conjunction`, `other`.
  - `vietnamese`: nghĩa tiếng Việt tự nhiên, ngắn gọn, rõ ràng.
  - `englishDef`: có thể để `""` hoặc giải thích tiếng Anh ngắn gọn.
  - `exampleEn`: câu ví dụ tiếng Anh hoàn chỉnh.
  - `exampleVi`: bản dịch tiếng Việt tự nhiên của `exampleEn`.

---

## 3. Quy tắc viết nội dung tối thiểu
1. **Thứ tự và số lượng nghĩa:**
   - Nghĩa phổ biến / nghĩa gốc trong giao tiếp hiện đại đứng **đầu tiên**, nghĩa mở rộng/liên quan đứng sau.
   - **Tối đa 3 nét nghĩa** cho mỗi mục (tránh nhồi 5–10 nghĩa cổ/chuyên ngành làm học sinh rối).
   - Không để nghĩa dạng dẫn chiếu (`"Xem ..."`, `"Quá khứ của ..."`, `"Phân từ của ..."`).
2. **Câu ví dụ (`exampleEn` & `exampleVi`):**
   - Mỗi nét nghĩa chính có **1 câu ví dụ dài 6–16 từ**, tự nhiên, ngữ cảnh gần gũi đời sống/học tập.
   - Câu `exampleEn` **bắt buộc chứa từ đang xét hoặc dạng biến thể hợp lệ của nó** (số nhiều, chia thì, so sánh...).
   - Từ vựng xung quanh trong câu ví dụ **đơn giản hơn hoặc ngang cấp độ** của từ đang viết (từ A1 không dùng từ vựng C1 trong ví dụ).
   - Không viết câu cụt (1–4 từ hoặc kết thúc lửng bằng giới từ/mạo từ như `by`, `a`, `the`, `of`).
   - Bản dịch `exampleVi` phải tự nhiên như tiếng Việt nói hằng ngày, không dịch máy từng chữ.
3. **Bản quyền — Tuyệt đối không sao chép:**
   - **Không sao chép** câu ví dụ hay định nghĩa từ Wiktionary, Cambridge, Oxford, Longman, Merriam-Webster hay bất kỳ từ điển/app nào khác. Mọi câu ví dụ phải tự sáng tác mới.
4. **Trạng thái duyệt:**
   - Khi build, mọi mục áp từ lớp nội dung tự động giữ nguyên `source` gốc, gắn `contentOrigin: "ai-rewrite"` và **luôn giữ `reviewStatus: "draft"` (`"chưa duyệt"`)** cho tới khi gia sư thật duyệt.

---

## 4. Quy trình chạy kiểm tra sau khi viết file
```bash
node scripts/dictionary/build-static-dictionary.mjs
node scripts/dictionary/audit-store.mjs
npm test
```
Kiểm tra:
- `build-static-dictionary.mjs` chạy thành công (không trùng `id`, không sai `id`).
- `npm test` xanh toàn bộ (bao gồm test kiểm tra schema, không trùng `id`, và ví dụ chứa từ hoặc biến thể).
- Xem số lỗi giảm trong `tmp/audit/report.md`.
- Khi thêm test mới trong `tests/`, **KHÔNG** sửa `tsconfig.test.json` (đã có `"tests/**/*.ts"`).
