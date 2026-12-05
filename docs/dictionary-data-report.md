# Báo cáo khảo sát nguồn dữ liệu Từ điển Anh–Việt (viwiktionary + CEFR-J)

Ngày khảo sát: `2026-12-05`  
Script tái lập: [`scripts/dictionary/survey-viwiktionary-cefrj.mjs`](../scripts/dictionary/survey-viwiktionary-cefrj.mjs)  
Dữ liệu thô: lưu cục bộ trong `data-raw/` (đã thêm vào `.gitignore`, không commit).

---

## 1. Tổng quan nguồn dữ liệu & Giấy phép (đọc từ trang gốc)

### 1.1. Kaikki.org — Vietnamese Wiktionary (`viwiktionary`)
- **Trang gốc**: `https://kaikki.org/viwiktionary/rawdata.html`
- **File đã tải**: `https://kaikki.org/viwiktionary/raw-wiktextract-data.jsonl.gz`
- **Phiên bản dump**: trích xuất ngày `2026-11-03` từ bản dump `viwiktionary` ngày `2026-10-02` bằng `wiktextract` (`19f9a30` và `6f96ddf`).
- **Thông số thô**:
  - Tổng số dòng JSONL (mọi ngôn ngữ): **425.353** dòng.
  - Số dòng tiếng Anh (`lang_code === "en"`): **133.548** dòng.
  - Số dòng tiếng Anh có ít nhất 1 nghĩa tiếng Việt (không rỗng, không phải `no-gloss`): **133.427** dòng, tương ứng **119.032 từ tiếng Anh duy nhất**.
- **Lưu ý quan trọng trên trang gốc**:
  - Trang `rawdata.html` có thông báo **`DEPRECATED, will be removed in the near future`** (tham chiếu `wiktextract#1178`), khuyến nghị dùng dữ liệu đã hậu xử lý tại `https://kaikki.org/dictionary/` nếu cần ổn định lâu dài.
  - Trang chủ `https://kaikki.org/` ghi rõ đối với các bản Wiktionary không phải tiếng Anh (bao gồm `viwiktionary`): *"These are work in progress and may still contain many errors or omissions."*
- **Giấy phép & Trích dẫn**:
  - Dữ liệu gốc từ **Wiktionary tiếng Việt** (`vi.wiktionary.org`), xuất bản theo giấy phép **Creative Commons Ghi công–Chia sẻ tương tự (CC BY-SA 4.0)** (*"Văn bản được xuất bản theo giấy phép Creative Commons Ghi công–Chia sẻ tương tự; có thể áp dụng điều khoản bổ sung"*).
  - Yêu cầu/khuyến nghị của **kaikki.org**: nếu sử dụng trong nghiên cứu học thuật, trích dẫn *Tatu Ylonen: "Wiktextract: Wiktionary as Machine-Readable Structured Data", Proceedings of the 13th LREC, pp. 1317–1325, Marseille, 20–25 June 2022*; khuyến khích gắn liên kết về `https://kaikki.org`.
  - **Hệ quả pháp lý cho sản phẩm**: CC BY-SA 4.0 **cho phép dùng thương mại**, nhưng bắt buộc ghi công (attribution) tác giả Wiktionary/Kaikki và nếu phân phối lại bản phái sinh của kho từ điển thì phần phái sinh đó phải giữ giấy phép tương thích **CC BY-SA 4.0** (ShareAlike).

### 1.2. Open Language Profiles — CEFR-J (`olp-en-cefrj`)
- **Trang gốc**: `https://github.com/openlanguageprofiles/olp-en-cefrj`
- **Hai file từ vựng đã tải**:
  1. `cefrj-vocabulary-profile-1.5.csv` — **7.799 dòng** (cấp **A1–B2**).
  2. `octanove-vocabulary-profile-c1c2-1.0.csv` — **2.136 dòng** (cấp **C1–C2**).
  - Tổng cộng: **9.935 dòng** (`headword + pos`), gộp theo từ duy nhất (ưu tiên cấp CEFR thấp nhất khi một từ có nhiều từ loại) được **8.653 từ duy nhất**.
- **Giấy phép & Điều khoản sử dụng (trích từ `README.md` gốc)**:
  - **CEFR-J Vocabulary Profile 1.5 (A1–B2)**: *"can be used for research and commercial purposes with no charge, provided that you cite the dataset properly. The copyright belongs to Tono Laboratory at TUFS (Tokyo University of Foreign Studies)."*  
    Trích dẫn yêu cầu: *The CEFR-J Wordlist Version 1.5. Compiled by Yukio Tono, Tokyo University of Foreign Studies. Retrieved from http://www.cefr-j.org/download.html on 1/20/2020.*
  - **Octanove Vocabulary Profile C1/C2 1.0 (C1–C2)**: cấp phép theo **Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)** (`https://creativecommons.org/licenses/by-sa/4.0/`).

---

## 2. Tỉ lệ từ CEFR-J có nghĩa tiếng Việt theo từng cấp độ

Phương pháp ghép: chuẩn hóa chữ thường (`lowercase`), tách các biến thể cách nhau bằng `/` trong CSV (ví dụ `colour/color`, `a.m./A.M./am/AM`) và coi là khớp nếu ít nhất một biến thể có mục tiếng Anh kèm nghĩa tiếng Việt trong `viwiktionary`.

### 2.1. Theo từ duy nhất (xếp theo cấp CEFR thấp nhất của từ)

| Cấp độ | Nguồn | Tổng từ duy nhất | Có nghĩa tiếng Việt | Tỉ lệ phủ | Thiếu nghĩa |
| :--- | :--- | ---: | ---: | ---: | ---: |
| **A1** | CEFR-J 1.5 | 1.064 | 1.028 | **96,6%** | 36 |
| **A2** | CEFR-J 1.5 | 1.243 | 1.195 | **96,1%** | 48 |
| **B1** | CEFR-J 1.5 | 2.139 | 2.048 | **95,7%** | 91 |
| **B2** | CEFR-J 1.5 | 2.417 | 2.327 | **96,3%** | 90 |
| **Tổng A1–B2** | **CEFR-J 1.5** | **6.863** | **6.598** | **96,1%** | **265** |
| **C1** | Octanove 1.0 | 914 | 872 | **95,4%** | 42 |
| **C2** | Octanove 1.0 | 876 | 823 | **93,9%** | 53 |
| **Tổng C1–C2** | **Octanove 1.0** | **1.790** | **1.695** | **94,7%** | **95** |
| **TỔNG A1–C2** | **Cả 2 nguồn** | **8.653** | **8.293** | **95,8%** | **360** |

### 2.2. Theo từng dòng CSV (`headword + pos`, giữ nguyên trùng lặp khác từ loại)

| Cấp độ | Tổng dòng CSV | Khớp headword có nghĩa VI | Tỉ lệ |
| :--- | ---: | ---: | ---: |
| A1 | 1.164 | 1.122 | 96,4% |
| A2 | 1.411 | 1.362 | 96,5% |
| B1 | 2.446 | 2.351 | 96,1% |
| B2 | 2.778 | 2.687 | 96,7% |
| C1 | 1.111 | 1.064 | 95,8% |
| C2 | 1.025 | 970 | 94,6% |
| **Tổng** | **9.935** | **9.556** | **96,2%** |

### 2.3. Vì sao 360 từ CEFR-J không khớp?
Qua kiểm tra mẫu thiếu (`missingSamples`), có 2 nguyên nhân chính:
1. **Lỗi trích xuất `no-gloss` của `wiktextract` trên `viwiktionary`**: Một số từ **cực kỳ cơ bản ở cấp A1** như `eat`, `baby`, `am`, `best`, `his`, `hers` thực sự có trang trên `viwiktionary`, nhưng file raw JSONL chỉ trích ra `senses: [{"tags": ["no-gloss"]}]` nên không có nghĩa.
2. **Cụm từ nhiều chữ hoặc từ ghép hiện đại chưa có mục riêng trên `viwiktionary`**: ví dụ `good morning`, `good afternoon`, `dining room`, `CD player` (A1); `alarm clock`, `bus stop`, `car park`, `digital camera`, `ID card` (A2); `air conditioning`, `bank account`, `blogger`, `climate change` (B1–B2).

---

## 3. Tình trạng phiên âm IPA (US / UK)

Phân loại dựa trên `sounds[].tags` (`US`, `General-American`, `UK`, `Received-Pronunciation`) và `sounds[].raw_tags` (`Mỹ`, `Hoa Kỳ`, `Anh`, `Vương quốc Anh`, `RP`, `SSB`, `SSBE`...). Các IPA không có nhãn vùng miền được tính vào nhóm **IPA chung**.

| Cấp độ | Từ có nghĩa VI | Có IPA bất kỳ | Có IPA US | Có IPA UK | Có **cả US & UK** | Chỉ IPA US | Chỉ IPA UK | Chỉ IPA chung | **Thiếu IPA** | Có link audio |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **A1** | 1.028 | 895 (87,1%) | 694 (67,5%) | 212 (20,6%) | **207 (20,1%)** | 487 | 5 | 196 | 133 (12,9%) | 911 |
| **A2** | 1.195 | 917 (76,7%) | 780 (65,3%) | 114 (9,5%) | **111 (9,3%)** | 669 | 3 | 134 | 278 (23,3%) | 923 |
| **B1** | 2.048 | 1.305 (63,7%) | 1.173 (57,3%) | 111 (5,4%) | **109 (5,3%)** | 1.064 | 2 | 130 | 743 (36,3%) | 1.312 |
| **B2** | 2.327 | 1.005 (43,2%) | 926 (39,8%) | 79 (3,4%) | **77 (3,3%)** | 849 | 2 | 77 | 1.322 (56,8%) | 1.015 |
| **C1** | 872 | 238 (27,3%) | 218 (25,0%) | 10 (1,1%) | **10 (1,1%)** | 208 | 0 | 20 | 634 (72,7%) | 237 |
| **C2** | 823 | 168 (20,4%) | 160 (19,4%) | 14 (1,7%) | **13 (1,6%)** | 147 | 1 | 7 | 655 (79,6%) | 166 |
| **A1–B2** | **6.598** | **4.122 (62,5%)** | **3.573 (54,2%)** | **516 (7,8%)** | **504 (7,6%)** | **3.069** | **12** | **537** | **2.476 (37,5%)** | **4.161** |
| **A1–C2** | **8.293** | **4.528 (54,6%)** | **3.951 (47,6%)** | **540 (6,5%)** | **527 (6,4%)** | **3.424** | **13** | **564** | **3.765 (45,4%)** | **4.564** |

### Nhận xét quan trọng về IPA trong `viwiktionary`
1. **Không đủ IPA song song US/UK**: Chỉ **6,4%** (527/8.293) có cả IPA US và UK; ngay cả cấp A1 cũng chỉ đạt **20,1%**. Ở B2–C2, hơn **57%–80%** từ không có IPA.
2. **Nhầm lẫn nhãn US/UK trong bản trích xuất**: Nhiều mục gắn tag `US` nhưng chuỗi IPA thực tế lại là phiên âm kiểu Anh/Oxford hoặc thiếu ký hiệu rhotic (ví dụ `water` gắn tag `US` kèm `ˈwɔːtə(r)` vì cùng khối với file `En-us-water.ogg`; `reader` gắn `US: ˈri.dɜː`; `worry` gắn `US: ˈwɜː.i`).
3. **Định dạng không đồng nhất**: Một số IPA có dấu gạch chéo `/.../`; số khác không có (`ˈfɪt.nəs`, `(ˌ)ɪm.ˈpɑː.sə.bəl`).
4. **Kết luận cho IPA**: `viwiktionary` **không đạt yêu cầu** làm nguồn IPA US/UK chuẩn cho TutorCraft AI. Nếu tích hợp, cần bổ sung IPA US/UK từ nguồn tiếng Anh chuẩn hơn (ví dụ `enwiktionary`, CMUdict, hoặc `open-dict-data/ipa-dict` — cần khảo sát và xin duyệt riêng trước khi tải).

---

## 4. Dung lượng dữ liệu

| Tập dữ liệu | Số mục | Dung lượng thô | Dung lượng nén (`gzip -9`) | Ghi chú |
| :--- | ---: | ---: | ---: | :--- |
| `raw-wiktextract-data.jsonl.gz` (gốc) | 425.353 dòng (mọi ngôn ngữ) | 273,05 MB (giải nén) | **32,83 MB** | File tải từ Kaikki |
| `cefrj-vocabulary-profile-1.5.csv` | 7.799 dòng (A1–B2) | 0,22 MB (233 KB) | — | CSV gốc |
| `octanove-vocabulary-profile-c1c2-1.0.csv` | 2.136 dòng (C1–C2) | 0,04 MB (46 KB) | — | CSV gốc |
| **Tập CEFR A1–C2 có nghĩa VI** (JSON thu gọn, tối đa 5 nghĩa + 1 ví dụ/nghĩa) | **8.293 từ** | **3,48 MB** | **0,69 MB (704 KB)** | Rất nhẹ cho web/PWA |
| **Toàn bộ EN–VI có nghĩa VI** (JSON siêu gọn, tối đa 5 nghĩa, chưa kèm ví dụ) | **119.032 từ** | **11,40 MB** | **2,72 MB** | Nếu chia 26 shard A–Z: ~105 KB/shard gzip |

---

## 5. Mẫu 50 mục ngẫu nhiên để duyệt chất lượng

Lấy mẫu ngẫu nhiên có seed cố định (`20261205`), phân tầng đều theo 6 cấp độ (`9 A1 + 9 A2 + 9 B1 + 9 B2 + 7 C1 + 7 C2 = 50 mục`). Các mục có vấn đề chất lượng dễ thấy được gắn cờ ở cột **Ghi chú rà nhanh**.

| # | Cấp | Từ | Từ loại | IPA (US / UK / Chung) | Nghĩa tiếng Việt đầu tiên (tối đa 2 nghĩa) | Ghi chú rà nhanh |
|---:|:---:|---|---|---|---|---|
| 1 | A1 | `worry` | noun, verb | US: `ˈwɜː.i` | [noun] Sự lo lắng; điều lo nghĩ. / Sự quấy rầy; điều làm phiền, điều khó chịu. | IPA US sai ký hiệu rhotic |
| 2 | A1 | `reader` | noun | US: `ˈri.dɜː` | [noun] Người đọc, độc giả. / Người mê đọc sách. | IPA US sai (non-rhotic) |
| 3 | A1 | `tennis` | noun | Chung: `/ˈtɛnɪs/` | [noun] Quần vợt. | Tốt, thiếu tách US/UK |
| 4 | A1 | `classroom` | noun | — | [noun] Phòng đọc. | **Lỗi nghĩa** (thiếu "phòng học/lớp học"), thiếu IPA |
| 5 | A1 | `of` | prep | US: `əv` | [prep] Của. / Thuộc, của, ở. | Khá ổn, thiếu UK |
| 6 | A1 | `office` | noun | US: `/ˈɔ.fɪs/` \| UK: `/ˈɒf.ɪs/` | [noun] Sự giúp đỡ. / Nhiệm vụ. | **Nghĩa chính ("văn phòng") bị đẩy xuống sau** |
| 7 | A1 | `shelf` | noun | — | [noun] Giá sách; ngăn sách. / Cái xích đông. | Nghĩa 2 khó hiểu, thiếu IPA |
| 8 | A1 | `grandpa` | noun | — | [noun] Nhuấy &. | **Rác / lỗi nghiêm trọng** (thiếu "ông nội/ngoại") |
| 9 | A1 | `should` | verb | US: `/ʃʊd/` | [verb] `.` / `.` | **Lỗi trích xuất** (chỉ có dấu chấm) |
| 10 | A2 | `capital letter` | noun | — | [noun] Chữ hoa. | Tốt, thiếu IPA |
| 11 | A2 | `impossible` | adj | US: `(ˌ)ɪm.ˈpɑː.sə.bəl` | [adj] Không thể làm được. / Không thể có được, không thể xảy ra được. | Tốt, thiếu UK |
| 12 | A2 | `psychologist` | noun | US: `ˌsɑɪ.ˈkɑː.lə.dʒist` | [noun] Nhà tâm lý học. | Tốt, thiếu UK |
| 13 | A2 | `secret` | adj, noun | US: `ˈsi.krɪt` | [adj] Kín đáo, thầm kín, bí mật; riêng tư. / Kín mồm kín miệng. | Tốt, thiếu UK |
| 14 | A2 | `sunglasses` | noun | — | [noun] Kính mát; kính râm. | Tốt, thiếu IPA |
| 15 | A2 | `lover` | noun | US: `ˈlə.vɜː` | [noun] Người yêu, người ham thích, người ham chuộng, người hâm mộ. / Người yêu, người tình. | IPA US sai, nghĩa hơi dài |
| 16 | A2 | `though` | conj, adv | US: `ˈðoʊ` | [conj] Dù, dù cho, mặc dù, dẫu cho. / [adv] Tuy nhiên, tuy thế, tuy vậy; thế nhưng. | Tốt, thiếu UK |
| 17 | A2 | `explanation` | noun | US: `ˌɛk.splə.ˈneɪ.ʃən` | [noun] Sự giảng, sự giảng giải, sự giải nghĩa... / Sự giải thích, sự thanh minh... | Tốt, thiếu UK |
| 18 | A2 | `description` | noun | US: `dɪ.ˈskrɪp.ʃən` | [noun] Sự tả, sự diễn tả, sự mô tả, sự miêu tả. / Diện mạo, tướng mạo, hình dạng. | Tốt, thiếu UK |
| 19 | B1 | `moisture` | noun | US: `ˈmɔɪs.tʃɜː` | [noun] Hơi ẩm; nước ẩm đọng lại; nước ẩm rịn ra. | IPA US sai (non-rhotic) |
| 20 | B1 | `charge` | noun, verb | US: `/t͡ʃɑɹd͡ʒ/` \| UK: `/t͡ʃɑːd͡ʒ/` | [noun] Vật mang, vật chở, vật gánh; gánh nặng... / Số đạn nạp... điện tích... | Có cả US/UK; thiếu nghĩa phổ biến "phí/tính phí" ở đầu |
| 21 | B1 | `opposition` | noun | US: `ˌɑː.pə.ˈzɪ.ʃən` | [noun] Sự đối lập, sự đối nhau. / Vị trị đối nhau. | Lỗi chính tả nhỏ ("Vị trị") |
| 22 | B1 | `undo` | verb | — | [verb] Làm ngược lại hiệu ứng của một hành động. / Cởi trói, mở. | Tốt, thiếu IPA |
| 23 | B1 | `columnist` | noun | — | [noun] Người chuyên giữ một mục báo. / Nhà bình luận. | Tốt, thiếu IPA |
| 24 | B1 | `severely` | adv | — | [adv] Nghiêm khắc; nghiêm nghị. / Ác liệt, nghiêm trọng. | Tốt, thiếu IPA |
| 25 | B1 | `fitness` | noun | US: `ˈfɪt.nəs` | [noun] Sự thích hợp, sự phù hợp, sự vừa vặn; sự xứng dáng. / Sự đúng, sự phải. | Thiếu nghĩa hiện đại ("thể lực/thể hình") ở đầu |
| 26 | B1 | `endanger` | verb | — | [verb] Gây tuyệt chủng. / Gây nguy hiểm | Nghĩa 1 hơi hẹp, thiếu IPA |
| 27 | B1 | `career` | noun, verb | US: `kə.ˈrɪr` | [noun] Nghề, nghề nghiệp. / Sự nghiệp (của một người); đời hoạt động... | Tốt, thiếu UK |
| 28 | B2 | `fiber` | noun | — | [noun] Sợi, thớ. / Sợi phíp. | Tốt, thiếu IPA |
| 29 | B2 | `injection` | noun | — | [noun] Sự tiêm. / Chất tiêm, thuốc tiêm. | Tốt, thiếu IPA |
| 30 | B2 | `well-built` | adj | — | [adj] Chắc nịch, vạm vỡ (người). | Tốt, thiếu IPA |
| 31 | B2 | `weave` | noun, verb | US: `ˈwiv` | [noun] Kiểu, dệt. / [verb] Dệt. | Tốt, thiếu UK |
| 32 | B2 | `furiously` | adv | US: `ˈfjʊr.i.əs.li` | [adv] Điên tiết, cáu tiết. / Hung hăng, dữ dội. | Tốt, thiếu UK |
| 33 | B2 | `chancellor` | noun | US: `/ˈt͡ʃænsələ/` \| UK: `/ˈtʃɑːnsələ/` | [noun] Đại pháp quan; quan chưởng ấn. / Thủ tướng (Áo, Đức). | Tốt, có cả US/UK |
| 34 | B2 | `rip` | verb, noun, adj, name | — | [verb] Lột bỏ, xé rách các vật mỏng như giấy, vải / Trên phần mềm âm thanh của máy tính... | Tốt, thiếu IPA |
| 35 | B2 | `bossy` | adj | — | [adj] Có bướu lồi ra. | **Thiếu nghĩa phổ thông ("hách dịch, hay ra lệnh")** |
| 36 | B2 | `compassionate` | adj, verb | — | [adj] Thương hại, thương xót, động lòng thương, động lòng trắc ẩn. | Tốt (hơi nặng từ "thương hại"), thiếu IPA |
| 37 | C1 | `knowledgeable` | adj | — | [adj] Thông thạo, biết nhiều. | Tốt, thiếu IPA |
| 38 | C1 | `buffer` | noun | US: `ˈbə.fɜː` | [noun] Vật đệm, tăng đệm; cái giảm xóc. / Old buffer ông bạn già... | IPA US sai, lẫn cụm tiếng Anh trong gloss |
| 39 | C1 | `substantially` | adv | — | [adv] Về thực chất, về căn bản. | Tốt, thiếu IPA |
| 40 | C1 | `demise` | noun | Chung: `/dɪˈmaɪz/` | [noun] Sự sụp đổ, suy vong, suy tàn. / Sự chết, sự qua đời, sự băng hà... | Tốt, thiếu tách US/UK |
| 41 | C1 | `occupant` | noun | — | [noun] Người chiếm giữ, kẻ chiếm đóng. / Người ở (trong một ngôi nhà) người thuê (nhà). | Tốt, thiếu IPA |
| 42 | C1 | `ingenious` | adj | US: `ɪn.ˈdʒin.jəs` | [adj] Khéo léo. / Tài tình, mưu trí. | Tốt, thiếu UK |
| 43 | C1 | `gadget` | noun | US: `ˈɡædʒ.ɪt` | [noun] Bộ phận cải tiến (trong máy móc); máy cải tiến. / Đồ dùng, đồ vật, công cụ, thiết bị đặc biệt. | Tốt, thiếu UK |
| 44 | C2 | `athleticism` | noun | — | [noun] Xem athletic | **Chỉ có dẫn chiếu chéo**, không có nghĩa trực tiếp |
| 45 | C2 | `pressurization` | noun | — | [noun] Sự gây sức ép, sự gây áp lực. / Sự điều áp. | Tốt, thiếu IPA |
| 46 | C2 | `perch` | noun, verb | US: `ˈpɜːtʃ` | [noun] Cá pecca. / Sào để chim đậu, cành để chim đậu. | Tốt, IPA US non-rhotic |
| 47 | C2 | `timidity` | noun | US: `ˈtɪ.mə.də.ti` | [noun] Tính rụt rè nhút nhát, tính bẽn lẽn e lệ. | Tốt, thiếu UK |
| 48 | C2 | `surrealism` | noun | — | [noun] Chủ nghĩa siêu hiện thực. | Tốt, thiếu IPA |
| 49 | C2 | `annex` | verb, noun | — | [verb] Phụ vào, phụ thêm, thêm vào. / Sáp nhập, thôn tính (lãnh thổ...). | Tốt, thiếu IPA |
| 50 | C2 | `revulsion` | noun | — | [noun] Sự thay đổi đột ngột (ý kiến, tính nết...). / Sự gây chuyển bệnh, sự lùa bệnh. | **Thiếu nghĩa phổ biến ("sự ghê tởm")** |

### Tóm tắt đánh giá chất lượng từ 50 mẫu
- **Đạt ở mức dùng tham khảo được**: ~38/50 mục (76%) có nghĩa tiếng Việt đúng và đọc hiểu được.
- **Có lỗi nghĩa nghiêm trọng hoặc thiếu nghĩa chính**: ~8/50 mục (~16%) — đáng lo nhất là xuất hiện ngay ở **A1** (`grandpa`, `should`, `classroom`, `office`) do nguồn gốc từ điển cũ hoặc lỗi tách template của `wiktextract`.
- **Chất lượng IPA**: Không đồng đều, thiếu nhiều ở B2–C2 và nhiều mục gắn nhãn `US` bị sai chuẩn rhotic.

---

## 6. Đề xuất cách lưu trữ (File tĩnh vs Supabase)

### So sánh nhanh

| Tiêu chí | File tĩnh (JSON / Shards trên CDN) | Supabase (Postgres) |
| :--- | :--- | :--- |
| **Dung lượng** | Tập CEFR A1–C2 chỉ **0,69 MB gzip** (tách 26 file A–Z: ~27 KB/file). Quá nhẹ cho Next.js + Vercel CDN. | Không lo dung lượng client, nhưng mỗi lần tra từ đều cần gọi mạng + query DB. |
| **Tốc độ tra cứu** | Tức thì (< 5–20 ms từ memory/Service Worker), không tốn cold-start API. | 50–250 ms tùy vùng mạng; tốn kết nối DB khi nhiều học sinh tra cùng lúc. |
| **Hỗ trợ PWA / Offline** | Tự nhiên, cache thẳng được qua Service Worker. | Khó dùng offline nếu không đồng bộ ngược về IndexedDB. |
| **Chi phí vận hành** | Gần như **0** (static asset trên Vercel CDN). | Tính vào băng thông/compute Supabase nếu traffic lớn. |
| **Biên tập & duyệt nội dung** | Phải sửa file JSON/PR rồi deploy lại (bất tiện cho giáo viên không biết Git). | Rất thuận tiện: lưu trạng thái `draft` / `reviewed` / `approved`, lịch sử sửa của giáo viên, tìm kiếm mờ (`pg_trgm`) trên toàn bộ 119k từ. |

### Khuyến nghị cho TutorCraft AI: **Static-first (giai đoạn 1) → Hybrid (giai đoạn 2)**

1. **Trước mắt (Giai đoạn 1 — Khởi chạy từ điển học thuật A1–C2)**:
   - Dùng **file tĩnh** chia nhỏ theo chữ cái đầu (`a.json` … `z.json`) hoặc chỉ mục nhẹ (`index.json` + shard chi tiết) đặt trong `public/data/dictionary/` (chỉ nạp từ đã qua bước làm sạch + duyệt).
   - Tổng tập CEFR A1–C2 sau khi nén chỉ **~0,7 MB**, phù hợp hoàn hảo với kiến trúc PWA offline-first, độ trễ gần như bằng 0 và không gây áp lực lên Supabase.
2. **Về lâu dài (Giai đoạn 2 — Khi có luồng giáo viên duyệt/sửa nội dung và mở rộng ngoài CEFR)**:
   - Lưu bảng biên tập từ điển (và trạng thái duyệt `chưa duyệt` / `đã duyệt`, kèm `source_license`) trên **Supabase**, sau đó chạy bước **export/build ra file tĩnh có version** cho ứng dụng học sinh.
   - Chỉ gọi Supabase API làm **fallback** khi học sinh tra từ hiếm nằm ngoài tập CEFR 8.293 từ (phần còn lại trong 119.032 từ).
3. **Điều kiện bắt buộc trước khi đưa dữ liệu này vào giao diện**:
   - **Không dùng thẳng `viwiktionary` thô**: cần script hậu kiểm tự động loại bỏ nghĩa rác (`"."`, `< 2 ký tự`, `"Xem ..."`, `no-gloss`).
   - **Ưu tiên rà thủ công tập A1–A2 (~2.300 từ)** (bổ sung các từ A1 bị `no-gloss` như `eat`, `baby`, `best`, `his`, `hers` và sửa các mục nhiễu như `classroom`, `grandpa`, `office`, `should`).
   - **Tách riêng nguồn IPA US/UK**: không phụ thuộc vào IPA của `viwiktionary`; nên khảo sát thêm nguồn IPA chuẩn US/UK (ví dụ `enwiktionary` hoặc `ipa-dict` / CMUdict) ở bước tiếp theo.
   - **Ghi công giấy phép đầy đủ** (Wiktionary CC BY-SA 4.0, Kaikki.org, CEFR-J 1.5 TUFS, Octanove C1/C2 CC BY-SA 4.0) trong trang giới thiệu/footer từ điển.

---

## 7. Cải thiện chất lượng dữ liệu (chỉ dùng file đã có trong `data-raw/`)

### 7.1. Nguyên nhân `eat`, `baby`, `best`, `his`, `hers` bị thiếu nghĩa
Kiểm tra trực tiếp từng bản ghi trong `data-raw/raw-wiktextract-data.jsonl.gz` (kể cả mọi `lang_code`, `raw_glosses`, `form_of`, `related`):

1. **`eat` và `baby`** (cùng 4 từ A1 khác: `machine`, `new`, `table`, `white`, và 1 từ A2: `digital camera`):
   - **Có bản ghi `lang_code: "en"`**, thuộc nhóm `"Mục từ dùng cấu trúc mục từ Wiktionary cũ"`.
   - `wiktextract` không parse được phần định nghĩa của các mục dùng cấu trúc cũ này và xuất ra duy nhất `senses: [{"tags": ["no-gloss"]}]` (toàn bộ kho EN có 121 dòng `no-gloss`).
   - **Kết luận**: Trong file thô `raw-wiktextract-data.jsonl.gz` **không có bất kỳ chuỗi nghĩa tiếng Việt nào** ở bất kỳ trường nào cho các từ này → không thể sửa script để trích ra, và tuyệt đối không tự bịa nghĩa.
2. **`best`, `his`, `hers`** (cùng `am` và 26 từ A1 khác):
   - **Hoàn toàn không có bản ghi `lang_code: "en"` nào** trong file thô (`best` chỉ xuất hiện ở `nl`/`no`, `his` chỉ có tiếng Bố Y, `am` chỉ có tiếng Việt và vài ngôn ngữ thiểu số, `hers` không xuất hiện ở ngôn ngữ nào).
   - **Kết luận**: Bản dump/extract `viwiktionary` thiếu hoàn toàn mục tiếng Anh của các từ này → không thể cứu từ file thô.
3. **Phát hiện thêm — lỗi `related_spill` (như `office`)**:
   - Ở **470 từ CEFR** (trong đó **219 từ A1**), `wiktextract` đẩy nhầm các nghĩa chính phía sau một thành ngữ vào mảng `related[].senses` (ví dụ `office`: `"Cơ quan, sở, văn phòng, phòng giấy."` nằm ở phần tử thứ 2 trong `related[0].senses` của `"Office for the Dead"`). Script **không tự ý trộn mù `related[].senses`** (vì phần tử đầu vẫn là nghĩa thành ngữ) mà gắn cờ `possible_related_spill` để người duyệt rà.

### 7.2. Quy tắc làm sạch, lọc nghĩa rác & chọn nghĩa chính
Đã cập nhật trực tiếp trong [`scripts/dictionary/survey-viwiktionary-cefrj.mjs`](../scripts/dictionary/survey-viwiktionary-cefrj.mjs):

1. **Chuẩn hóa hình thức (không bịa nghĩa)**:
   - Bỏ token wiki rỗng `[[|]]` ở đầu chuỗi (cứu được `timetable`, `unstoppable`).
   - Bỏ dấu `, `/`; `/`: ` mồ côi ở đầu chuỗi (cứu được `buddy`, `dude`, `flu`, `workout`, `pa`, `yummy`, `terrain`).
2. **Lọc nghĩa rác (Hard Filter)** — tổng cộng loại bỏ **103 nghĩa rác** trên toàn bộ kho tiếng Anh:
   - `punct_only` (**51**): chỉ gồm dấu câu/ký hiệu/khoảng trắng (ví dụ `"."` ở `should`).
   - `corrupted_ampersand` (**12**): lỗi cắt cụt/mã hóa cũ kết thúc bằng `&.` / `&` (ví dụ `"Nhuấy &."` ở `grandpa`, `granddad`; loại trừ trường hợp hợp lệ `ampersand` / `"ký hiệu &"`).
   - `raw_wiki_markup` (**40**): còn sót `{{...}}`, `[[...]]` hỏng sau khi đã bỏ `[[|]]`.
3. **Quy tắc chọn nghĩa chính (Primary Sense Ranking)** trên các nghĩa đã sạch (điểm thấp hơn xếp trước):
   - **Ưu tiên 1**: Đẩy nghĩa dẫn chiếu chéo (`Xem <từ tiếng Anh>`, `Như <từ tiếng Anh>`, `Dạng số nhiều/quá khứ/... của ...`) xuống cuối (`+1000`); không bắt nhầm nghĩa tiếng Việt thật như `"Xem được, vừa vừa"` (`all right`) hay `"Như giấy..."` (`papery`).
   - **Ưu tiên 2**: Khớp từ loại (`pos`) của cấp CEFR thấp nhất (`+0` nếu khớp, `+200` nếu khác `pos`); với `modal auxiliary` ưu tiên mục có tag `auxiliary` (`+50` nếu không phải `auxiliary` — giúp `can` chọn đúng `"Có thể, có khả năng."` thay vì `"Đóng hộp"`).
   - **Ưu tiên 3**: Đẩy nghĩa cổ / lóng / nghĩa bóng / chuyên ngành hẹp (`obsolete`, `archaic`, `slang`, `dialectal`, `rare`, nhãn `(từ cổ`, `(từ lóng`, `(nhiếp ảnh`, `(nghĩa bóng)`...) xuống sau (`+100`), và nghĩa lặp lại 1 ký tự (`+80`).
   - **Ưu tiên 4 (Hòa điểm)**: **Giữ nguyên thứ tự gốc trên Wiktionary** (không cộng điểm cho nghĩa có ví dụ, vì trên `viwiktionary` nghĩa chính thường rất ngắn không có ví dụ trong khi nghĩa bóng/phụ lại có ví dụ).

### 7.3. Đo lại độ phủ theo cấp độ (Trước lọc → Sau lọc rác)

| Cấp độ | Tổng từ duy nhất | Trước lọc rác | Sau lọc rác | Thiếu: không có mục `en` | Thiếu: `no-gloss` | Thiếu: toàn nghĩa rác | Nghi sai: chỉ dẫn chiếu | Nghi sai: chỉ cổ/chuyên ngành | Cờ `related_spill` |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **A1** | 1.064 | 1.028 (96,6%) | **1.026 (96,4%)** | 30 | 6 | 2 | 7 | 1 | 219 |
| **A2** | 1.243 | 1.195 (96,1%) | **1.194 (96,1%)** | 47 | 1 | 1 | 9 | 4 | 98 |
| **B1** | 2.139 | 2.048 (95,7%) | **2.048 (95,7%)** | 91 | 0 | 0 | 16 | 6 | 91 |
| **B2** | 2.417 | 2.327 (96,3%) | **2.327 (96,3%)** | 90 | 0 | 0 | 35 | 6 | 56 |
| **C1** | 914 | 872 (95,4%) | **872 (95,4%)** | 42 | 0 | 0 | 29 | 3 | 3 |
| **C2** | 876 | 823 (93,9%) | **823 (93,9%)** | 53 | 0 | 0 | 35 | 3 | 3 |
| **TỔNG A1–C2** | **8.653** | **8.293 (95,8%)** | **8.290 (95,8%)** | **353** | **7** | **3** | **131** | **23** | **470** |

### 7.4. Danh sách từ vẫn thiếu hoặc nghi sai (không tự bịa nghĩa)

- **38 từ A1 vẫn thiếu nghĩa hoàn toàn**:
  - **Không có mục `en` (30 từ)**: `am`, `best`, `burger`, `CD`, `CD player`, `dining room`, `good afternoon`, `good morning`, `good night`, `grandparent`, `haircut`, `hers`, `his`, `hometown`, `last name`, `living room`, `'m`, `o'clock`, `off`, `Olympics`, `opera`, `ours`, `problem`, `'re`, `rose`, `'s`, `these`, `which`, `whose`, `yourself`.
  - **Bị `no-gloss` (6 từ)**: `baby`, `eat`, `machine`, `new`, `table`, `white`.
  - **Bị loại vì toàn nghĩa rác (2 từ)**: `grandpa` (`"Nhuấy &."`), `should` (`"."`).
- **A2 thiếu do `no-gloss` / toàn nghĩa rác (2 từ)**: `digital camera` (`no-gloss`), `granddad` (`"Nhuấy &."`) + 47 từ không có mục `en`.
- **7 từ A1 chỉ có nghĩa dẫn chiếu chéo (`only_cross_ref`)**: `cafe` (`Xem café`), `did`, `gray`, `had`, `is` (`Xem be`), `neighbor`, `those`.
- **Các từ A1 thông dụng có nghĩa nhưng nghi lệch nghĩa chính do thứ tự/lỗi nguồn gốc trên `viwiktionary`** (cần người duyệt chỉnh tay khi biên tập):
  - `classroom` (chỉ có `"Phòng đọc."`), `office` (`"Sự giúp đỡ."` do nghĩa `"văn phòng"` bị rơi vào `related[].senses`), `want` (nghĩa 1 là `"Thiếu, không có."`), `pen` (nghĩa 1 là `"Bút lông chim"`), `class` (nghĩa 1 là `"Giai cấp."`), `fast` (nghĩa 1 là `"Chắc chắn."`), `easy` (nghĩa 1 là `"Thoải mái, thanh thản..."`), `be` (nghĩa 1 là `"Đang."`), `banana` (nghĩa 1 là `"Cây chuối."`).

### 7.5. Bảng 100 từ A1 thông dụng để duyệt
Xem toàn bộ bảng 100 từ A1 thông dụng (kèm nghĩa chính, nghĩa phụ và ghi chú rà soát) tại:
- [`docs/dictionary-a1-review-100.md`](dictionary-a1-review-100.md)
