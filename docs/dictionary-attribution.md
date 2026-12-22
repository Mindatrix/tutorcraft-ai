# Ghi công & Giấy phép dữ liệu Từ điển Anh–Việt

> Tài liệu này chuẩn bị sẵn nội dung ghi công chuẩn theo đúng trang gốc để chủ sản phẩm đưa vào trang **Ghi công (Attribution / Credits)** của TutorCraft. Không tự sửa trực tiếp trang Ghi công của ứng dụng trong bước này.

---

## 1. Văn bản gợi ý hiển thị trên trang Ghi công (bản tiếng Việt)

> **Dữ liệu từ điển Anh – Việt (cấp độ A1–C2)**
>
> - **Nghĩa tiếng Việt, phiên âm IPA và ví dụ**: trích xuất từ **Wiktionary tiếng Việt** (`https://vi.wiktionary.org`), phát hành theo giấy phép **Creative Commons Ghi công – Chia sẻ tương tự 4.0 Quốc tế (CC BY-SA 4.0)** (`https://creativecommons.org/licenses/by-sa/4.0/`). Dữ liệu được chuyển đổi sang dạng cấu trúc máy đọc được thông qua **Kaikki.org** (`https://kaikki.org/viwiktionary/rawdata.html`) bằng công cụ **Wiktextract** (Tatu Ylonen, LREC 2022).
> - **Phân loại cấp độ từ vựng CEFR (A1–B2)**: sử dụng **The CEFR-J Wordlist Version 1.5**, biên soạn bởi Yukio Tono, Tono Laboratory, Tokyo University of Foreign Studies (TUFS), phân phối qua Open Language Profiles (`https://github.com/openlanguageprofiles/olp-en-cefrj`).
> - **Phân loại cấp độ từ vựng CEFR (C1–C2)**: sử dụng **Octanove Vocabulary Profile C1/C2 1.0** (Octanove Labs), phát hành theo giấy phép **CC BY-SA 4.0** trong kho Open Language Profiles (`https://github.com/openlanguageprofiles/olp-en-cefrj`).
> - **Phát âm (IPA giọng Mỹ)**: CMU Pronouncing Dictionary, Carnegie Mellon University, giấy phép BSD-2-Clause (URL trang gốc chính thức chờ bổ sung).
> - **Nội dung biên tập & mẫu tự soạn**: các mục từ mẫu, phân loại cụm từ và bản chỉnh sửa đã duyệt thuộc bản quyền nội bộ dự án TutorCraft (phần phái sinh từ Wiktionary kế thừa CC BY-SA 4.0).

---

## 2. Văn bản trích dẫn nguyên bản (tiếng Anh — theo đúng yêu cầu từ trang gốc)

### 2.1. Wiktionary tiếng Việt & Kaikki.org / Wiktextract
- **Nguồn gốc dữ liệu**: Vietnamese Wiktionary (`viwiktionary` dump ngày `2026-10-02`, trích xuất ngày `2026-11-03` tại `https://kaikki.org/viwiktionary/rawdata.html`).
- **Giấy phép Wiktionary**: Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0) — `https://creativecommons.org/licenses/by-sa/4.0/`.
- **Trích dẫn khuyến nghị bởi Kaikki.org**:
  > Tatu Ylonen: *Wiktextract: Wiktionary as Machine-Readable Structured Data*, Proceedings of the 13th Conference on Language Resources and Evaluation (LREC), pp. 1317–1325, Marseille, 20–25 June 2022. Link: `https://kaikki.org`.

### 2.2. CEFR-J Vocabulary Profile (Version 1.5 — A1–A2)
- **Nguồn gốc dữ liệu**: `https://github.com/openlanguageprofiles/olp-en-cefrj` (`cefrj-vocabulary-profile-1.5.csv`).
- **Điều khoản sử dụng từ `README.md` gốc**: Miễn phí cho mục đích nghiên cứu và thương mại với điều kiện trích dẫn đầy đủ; bản quyền thuộc Tono Laboratory, Tokyo University of Foreign Studies (TUFS).
- **Trích dẫn bắt buộc**:
  > The CEFR-J Wordlist Version 1.5. Compiled by Yukio Tono, Tokyo University of Foreign Studies. Retrieved from `http://www.cefr-j.org/download.html` on 1/20/2020.

---

## 3. Lưu ý tuân thủ giấy phép cho chủ sản phẩm
1. **Ghi công (BY)**: Giữ đủ liên kết về `vi.wiktionary.org`, `kaikki.org`, và dòng trích dẫn **CEFR-J Wordlist Version 1.5 (TUFS)** trên trang Ghi công.
2. **Chia sẻ tương tự (SA)**: Các file dữ liệu từ điển phái sinh từ `viwiktionary` trong `public/data/dictionary/` kế thừa giấy phép **CC BY-SA 4.0**. Nếu phân phối lại bộ dữ liệu từ điển này, cần giữ giấy phép tương thích CC BY-SA 4.0 và nêu rõ đã có bước lọc rác / chuẩn hóa từ bản gốc.
3. **Lưu ý khi mở rộng lên C1–C2 sau này**: Nếu về sau tích hợp thêm `octanove-vocabulary-profile-c1c2-1.0.csv`, cần bổ sung dòng ghi công cho **Octanove Labs** theo giấy phép **CC BY-SA 4.0**.
