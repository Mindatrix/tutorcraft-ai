# Báo cáo dữ liệu Từ điển Anh–Việt (A1–C2 · viwiktionary + CEFR-J / Octanove)

Ngày cập nhật: `2026-12-10`  
Script sinh dữ liệu: [`scripts/dictionary/build-static-dictionary.mjs`](../scripts/dictionary/build-static-dictionary.mjs)  
Script sinh báo cáo: [`scripts/dictionary/update-report-b1-c2.mjs`](../scripts/dictionary/update-report-b1-c2.mjs)  
Dữ liệu thô: lưu cục bộ trong `data-raw/` (nằm trong `.gitignore`, không commit).

---

## 1. Nguồn dữ liệu & Giấy phép (từ 2 nguồn được phép)

1. **Wiktionary tiếng Việt qua Kaikki.org (`viwiktionary`)**: `https://kaikki.org/viwiktionary/rawdata.html` (`raw-wiktextract-data.jsonl.gz`, dump `2026-10-02`, trích xuất `2026-11-03`). Giấy phép **CC BY-SA 4.0** (`https://creativecommons.org/licenses/by-sa/4.0/`).
2. **Open Language Profiles — CEFR-J & Octanove (`olp-en-cefrj`)**: `https://github.com/openlanguageprofiles/olp-en-cefrj`
   - `cefrj-vocabulary-profile-1.5.csv` (A1–B2): bản quyền Tono Laboratory (TUFS), dùng miễn phí cho nghiên cứu & thương mại khi ghi công đúng chuẩn.
   - `octanove-vocabulary-profile-c1c2-1.0.csv` (C1–C2): giấy phép **CC BY-SA 4.0**.

Quy tắc lọc dữ liệu:
- Chỉ giữ mục tiếng Anh có **nghĩa tiếng Việt sạch** (đã lọc rác: chỉ dấu câu, lỗi `Nhuấy &.`, raw wiki markup) và có **cấp độ CEFR-J / Octanove**.
- Khi một từ xuất hiện ở nhiều cấp, giữ cấp CEFR thấp nhất.
- Giữ **IPA US và UK** nếu có trong nguồn; thiếu thì để trống (`""`), **không tự bịa**.
- Lưu tĩnh trong `public/data/dictionary/levels/<a1..c2>.json` (chia theo cấp để tải theo nhu cầu) kèm chỉ mục nhẹ `public/data/dictionary/index.json` và giữ lại `public/data/dictionary/shards/*.json` cho tập A1–A2 để tương thích ngược.

---

## 2. Số lượng từ và dung lượng theo từng cấp độ (A1–C2)

| Cấp độ | Nguồn cấp | Tổng từ duy nhất | Đưa vào từ điển | Tỉ lệ phủ | Bị loại | Có IPA (tổng) | Có IPA US | Có IPA UK | Có ví dụ | File tĩnh | Dung lượng (gốc / gzip) |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :--- | ---: |
| **A1** | CEFR-J 1.5 | 1,064 | **1,024** | 96.2% | 38 | 894 | 693 | 212 | 743 | `levels/a1.json` | 862.2 KB / **146.2 KB** |
| **A2** | CEFR-J 1.5 | 1,243 | **1,193** | 96.0% | 49 | 916 | 779 | 114 | 736 | `levels/a2.json` | 924.7 KB / **149.4 KB** |
| **B1** | CEFR-J 1.5 | 2,139 | **2,047** | 95.7% | 91 | 1,305 | 1,173 | 111 | 1,147 | `levels/b1.json` | 1479.3 KB / **222.2 KB** |
| **B2** | CEFR-J 1.5 | 2,417 | **2,327** | 96.3% | 90 | 1,005 | 926 | 79 | 968 | `levels/b2.json` | 1527 KB / **214.2 KB** |
| **C1** | Octanove 1.0 | 914 | **871** | 95.3% | 42 | 238 | 218 | 10 | 296 | `levels/c1.json` | 527 KB / **67.4 KB** |
| **C2** | Octanove 1.0 | 876 | **822** | 93.8% | 53 | 168 | 160 | 14 | 221 | `levels/c2.json` | 463.6 KB / **56.2 KB** |
| **TỔNG A1–C2** | **Cả 2 nguồn** | **8,653** | **8,284** | **95.7%** | **363** | **4,526** | **3,949** | **540** | **4,111** | 6 file `levels/` | 5783.8 KB / **855.5 KB** |

- **Chỉ mục nhẹ `index.json`**: 654.2 KB (gzip: **190.1 KB**) cho toàn bộ **8,284 từ** (cộng thêm 23 từ mẫu đã biên tập sẵn trong ứng dụng).
- **Lý do bị loại (363 mục)**: không có mục tiếng Anh trong `viwiktionary` (353), lỗi `no-gloss` (7), toàn nghĩa rác sau lọc (3).

---

## 3. Mẫu 50 mục ngẫu nhiên mỗi cấp B1, B2, C1, C2 để gia sư duyệt

Mỗi cấp lấy ngẫu nhiên đúng **50 mục** bằng hạt giống cố định (tái lập được 100%), giữ nguyên nghĩa và IPA trích từ nguồn (thiếu IPA ghi `—`, không tự bịa).

### 3.1. Cấp B1 — 50 mục ngẫu nhiên (trên tổng 2,047 từ · seed `202612101`)

| STT | Từ | Từ loại | IPA (US / UK) | Nghĩa tiếng Việt (chính) | Duyệt |
|---:|---|---|---|---|---|
| 1 | `reality` | noun | US/Chung: `/ɹiˈæləti/` · UK: `/ɹiːˈælɪti/` | Sự thực, thực tế, thực tại; sự vật có thực. | [ ] |
| 2 | `construction` | noun | US/Chung: `/kən.ˈstrək.ʃən/` | Sự xây dựng. | [ ] |
| 3 | `unheard` | adjective | — | Không nghe thấy, không ai nghe. | [ ] |
| 4 | `giggle` | noun | US/Chung: `/ˈɡɪ.ɡəl/` | Tiếng cười rúc rích, tiếng cười khúc khích. | [ ] |
| 5 | `spirit` | noun | US/Chung: `/ˈspɪɹɪt/` | Tinh thần. | [ ] |
| 6 | `assignment` | noun | US/Chung: `/ə.ˈsɑɪn.mənt/` | Sự giao việc, sự phân công; (từ Mỹ, nghĩa Mỹ) việc được giao, việc được phân công. | [ ] |
| 7 | `assistance` | noun | US/Chung: `/ə.ˈsɪs.tən(t)s/` | Sự giúp đỡ. | [ ] |
| 8 | `unfit` | adjective | — | Không dùng được; làm cho không thích hợp; không đủ năng lực, thiếu khả năng, thiếu tư cách. | [ ] |
| 9 | `luxury` | noun | US/Chung: `/ˈlək.ʃə.ri/` | Sự xa xỉ, sự xa hoa. | [ ] |
| 10 | `bacon` | noun | — | Thịt lưng lợn muối xông khói; thịt hông lợn muối xông khói. | [ ] |
| 11 | `ward` | noun | US/Chung: `/ˈwɔrd/` | phường (đơn vị hành chính) | [ ] |
| 12 | `theft` | noun | — | Sự ăn trộm, sự trộm cắp. | [ ] |
| 13 | `baker` | noun | US/Chung: `/ˈbeɪ.kɜː/` | Người làm bánh mì. | [ ] |
| 14 | `glorious` | adjective | US/Chung: `/ˈɡlɔr.i.əs/` | Vinh quang, vẻ vang, vinh dự. | [ ] |
| 15 | `graphics` | noun | — | Môn đồ họa, môn đồ hình; thiết bị đồ họa/đồ hình. | [ ] |
| 16 | `innovator` | noun | — | Người đưa vào những cái mới; người có sáng kiến về (cái gì). | [ ] |
| 17 | `remembrance` | noun | US/Chung: `/rɪ.ˈmɛm.brənts/` | Sự nhớ, sự hồi tưởng; trí nhớ, ký ức. | [ ] |
| 18 | `bedside` | noun | US/Chung: `/ˈbɛd.ˌsɑɪd/` | Cạnh giường. | [ ] |
| 19 | `grouping` | noun | US/Chung: `/ˈɡɹuːpɪŋ/` | Sự họp thành nhóm. | [ ] |
| 20 | `celebrity` | noun | — | Sự nổi danh, sự nổi tiếng, danh tiếng. | [ ] |
| 21 | `minimize` | verb | — | Giảm đến mức tối thiểu. | [ ] |
| 22 | `alternative` | adjective | US/Chung: `/ɔl.ˈtɜː.nə.tɪv/` | Xen nhau; thay đổi nhau, thay phiên nhau. | [ ] |
| 23 | `Englishman` | noun | — | Người Anh (đàn ông). | [ ] |
| 24 | `anti` | adjective | — | Chống lại. | [ ] |
| 25 | `electron` | noun | US/Chung: `/ɪ.ˈlɛk.ˌtrɑːn/` | Một hạt hạ nguyên tử, hay hạt sơ cấp, mang điện tích âm và quay xung quanh hạt nhân. | [ ] |
| 26 | `accurately` | adverb | — | Đúng đắn, chính xác, xác đáng. | [ ] |
| 27 | `location` | noun | US/Chung: `/loʊ.ˈkeɪ.ʃən/` | Vị trí. | [ ] |
| 28 | `elbow` | noun | US/Chung: `/ˈɛɫ.ˌboʊ/` | Khuỷu tay; khuỷu tay áo. | [ ] |
| 29 | `disaster` | noun | US/Chung: `/dɪ.ˈzæs.tɜː/` | Tai hoạ, thảm hoạ, tai ách. | [ ] |
| 30 | `scenic` | adjective | — | Sân khấu; (thuộc) kịch trường. | [ ] |
| 31 | `needle` | noun | US/Chung: `/ˈni.dᵊl/` | Cái kim; kim (la bàn... ). | [ ] |
| 32 | `fright` | noun | — | Sự hoảng sợ. | [ ] |
| 33 | `arrangement` | noun | US/Chung: `/ə.ˈreɪndʒ.mənt/` | Sự sắp xếp, sự sắp đặt, cái được sắp xếp, cái được sắp đặt. | [ ] |
| 34 | `accessible` | adjective | — | Có thể tới được, có thể gần được. | [ ] |
| 35 | `summarize` | verb | US/Chung: `/ˈsə.mə.ˌrɑɪz/` | Tóm tắt, tổng kết. | [ ] |
| 36 | `practical` | adjective | US/Chung: `/ˈpræk.tɪ.kəl/` | Thực hành (đối với lý thuyết). | [ ] |
| 37 | `heavenly` | adjective | US/Chung: `/ˈhɛ.vən.li/` | Trời; ở trên trời, ở thiên đường. | [ ] |
| 38 | `secure` | adjective | US/Chung: `/sə.ˈkjʊr/` | Chắc chắn, bảo đảm. | [ ] |
| 39 | `reduction` | noun | — | Sự thu nhỏ, sự giảm bớt. | [ ] |
| 40 | `distribution` | noun | US/Chung: `/ˌdɪs.trə.ˈbjuː.ʃən/` | Sự phân bổ hay sự phân bố, sự phân phối, sự phân phát. | [ ] |
| 41 | `garment` | noun | — | Áo quần. | [ ] |
| 42 | `unable` | adjective | US/Chung: `/ˌən.ˈeɪ.bəl/` | Không có năng lực, không có khả năng, bất tài. | [ ] |
| 43 | `pineapple` | noun | US/Chung: `/ˈpɑɪ.ˌnæ.pəl/` | Quả dứa; cây dứa. | [ ] |
| 44 | `harbour` | noun | — | Bến tàu, cảng. | [ ] |
| 45 | `debris` | noun | — | Mảnh vỡ, mảnh vụn. | [ ] |
| 46 | `exploration` | noun | — | Sự thăm dò, sự thám hiểm. | [ ] |
| 47 | `sponge` | noun | US/Chung: `/ˈspəndʒ/` | Bọt biển. | [ ] |
| 48 | `requirement` | noun | — | Nhu cầu, sự đòi hỏi. | [ ] |
| 49 | `upper` | adjective | US/Chung: `/ˈə.pɜː/` | Trên, cao, thượng. | [ ] |
| 50 | `initially` | adverb | — | Vào lúc đầu, ban đầu. | [ ] |

### 3.2. Cấp B2 — 50 mục ngẫu nhiên (trên tổng 2,327 từ · seed `202612102`)

| STT | Từ | Từ loại | IPA (US / UK) | Nghĩa tiếng Việt (chính) | Duyệt |
|---:|---|---|---|---|---|
| 1 | `curl` | noun | — | Món tóc quăn. | [ ] |
| 2 | `mutter` | noun | US/Chung: `/ˈmə.tɜː/` | Sự thì thầm; tiếng thì thầm. | [ ] |
| 3 | `prefect` | noun | — | Quận trưởng. | [ ] |
| 4 | `hybrid` | adjective | US/Chung: `/ˈhɑɪ.brəd/` | Lai. | [ ] |
| 5 | `furious` | adjective | US/Chung: `/ˈfjʊr.i.əs/` | Giận dữ, điên tiết. | [ ] |
| 6 | `recession` | noun | — | Sự lùi lại, sự thụt lại, sự lùi vào, sự thụt vào; chỗ thụt vào, chỗ lõm vào (ở tường). | [ ] |
| 7 | `bookish` | adjective | — | Ham đọc sách. | [ ] |
| 8 | `inborn` | adjective | US/Chung: `/ˈɪn.ˈbɔrn/` | Bẩm sinh. | [ ] |
| 9 | `rural` | adjective | — | Nông thôn, thôn dã. | [ ] |
| 10 | `relieved` | adjective | — | Cảm thấy bớt căng thẳng, thể hiện bớt căng thẳng. | [ ] |
| 11 | `well-built` | adjective | — | Chắc nịch, vạm vỡ (người). | [ ] |
| 12 | `impolite` | adjective | US/Chung: `/ˌɪm.pə.ˈlɑɪt/` | Vô lễ. | [ ] |
| 13 | `billion` | noun | US/Chung: `/bĭl'yən/` | Tỉ. | [ ] |
| 14 | `rub` | verb | US/Chung: `/ˈrəb/` | Cọ xát, chà xát; xoa, xoa bóp. | [ ] |
| 15 | `liner` | noun | — | Lớp lót hoặc bao bì có thể bỏ đi được. | [ ] |
| 16 | `immigrant` | noun | — | Dân nhập cư. | [ ] |
| 17 | `desirable` | adjective | US/Chung: `/dɪ.ˈzɑɪ.rə.bəl/` | Đáng thèm muốn; đáng ao ước, đáng khát khao. | [ ] |
| 18 | `compile` | verb | — | Biên soạn, sưu tập tài liệu. | [ ] |
| 19 | `stagger` | noun | — | Sự lảo đảo; bước đi loạng choạng. | [ ] |
| 20 | `iceman` | noun | — | Người giỏi đi băng, người tài leo núi băng. | [ ] |
| 21 | `determined` | adjective | US/Chung: `/dɪ.ˈtɜː.mənd/` | Đã được xác định, đã được định rõ. | [ ] |
| 22 | `stiff` | adjective | US/Chung: `/ˈstɪf/` | Cứng, cứng đơ, ngay đơ. | [ ] |
| 23 | `thoughtful` | adjective | US/Chung: `/ˈθɔt.fəl/` | Ngẫm nghĩ, trầm tư, tư lự. | [ ] |
| 24 | `pebble` | noun | — | Đá cuội, sỏi. | [ ] |
| 25 | `patch` | noun | US/Chung: `/ˈpætʃ/` | Miếng vá. | [ ] |
| 26 | `modest` | adjective | US/Chung: `/ˈmɑː.dəst/` | Khiêm tốn, nhún nhường, nhũn nhặn. | [ ] |
| 27 | `indispensable` | adjective | — | Rất cần thiết, không thể thiếu được. | [ ] |
| 28 | `ignorance` | noun | US/Chung: `/ˈɪɡ.nə.rənts/` | Sự ngu dốt, sự không biết. | [ ] |
| 29 | `preferably` | adverb | — | Hơn, thích hơn, ưa hơn. | [ ] |
| 30 | `adaptable` | adjective | — | Có thể tra vào, có thể lắp vào. | [ ] |
| 31 | `subculture` | noun | — | Văn hoá nhóm; tiểu văn hoá (nền văn hoá nằm trong một nền văn hoá khác). | [ ] |
| 32 | `repetition` | noun | US/Chung: `/ˌrɛ.pə.ˈtɪ.ʃən/` | Sự nhắc lại, sự lặp lại; điều nhắc lại, điều lặp lại. | [ ] |
| 33 | `deceptive` | adjective | — | Dối trá, lừa dối, lừa bịp, đánh lừa; dễ làm cho lầm lẫn. | [ ] |
| 34 | `anguish` | noun | US/Chung: `/ˈæŋ.ɡwɪʃ/` | Nỗi đau đớn, nỗi thống khổ, nỗi khổ não (thể xác và tinh thần). | [ ] |
| 35 | `endorse` | verb | — | Chứng thực đằng sau (séc... ); viết đằng sau, ghi đằng sau (một văn kiện). | [ ] |
| 36 | `vocalist` | noun | — | Người hát. | [ ] |
| 37 | `addict` | noun | — | Người nghiện. | [ ] |
| 38 | `impatiently` | adverb | — | Nóng lòng, nôn nóng, sốt ruột. | [ ] |
| 39 | `crab` | noun | US/Chung: `/ˈkræb/` | Quả táo dại ((cũng) crab apple); cây táo dại ((cũng) crab tree). | [ ] |
| 40 | `breakdown` | noun | — | Sự hỏng máy (ô tô, xe lửa). | [ ] |
| 41 | `alphabetical` | adjective | — | Xem alphabetic | [ ] |
| 42 | `finely` | adverb | US/Chung: `/ˈfɑɪn.li/` | Đẹp đẽ. | [ ] |
| 43 | `manufacturer` | noun | — | Người chế tạo, người sản xuất. | [ ] |
| 44 | `jeopardize` | verb | — | Nguy hại, gây nguy hiểm; liều (mạng). | [ ] |
| 45 | `booklet` | noun | — | Cuốn sách nhỏ. | [ ] |
| 46 | `pine` | noun | US/Chung: `/paɪn/` | (đếm được, không đếm được) Cây thông. | [ ] |
| 47 | `overshadow` | verb | — | Che bóng, che mắt. | [ ] |
| 48 | `tumor` | noun | — | Khối u, u, bướu. | [ ] |
| 49 | `tack` | verb | US/Chung: `/ˈtæk/` | Đóng bằng đinh đầu bẹt, đóng bằng đinh bấm. | [ ] |
| 50 | `globally` | adverb | — | Toàn bộ, tổng thể. | [ ] |

### 3.3. Cấp C1 — 50 mục ngẫu nhiên (trên tổng 871 từ · seed `202612103`)

| STT | Từ | Từ loại | IPA (US / UK) | Nghĩa tiếng Việt (chính) | Duyệt |
|---:|---|---|---|---|---|
| 1 | `blister` | noun | — | Vết bỏng giộp; chỗ giộp da; chỗ phồng da. | [ ] |
| 2 | `animatedly` | adverb | — | Xem animated | [ ] |
| 3 | `primitively` | adverb | — | Nguyên thuỷ, ban sơ. | [ ] |
| 4 | `intellect` | noun | US/Chung: `/ˈɪn.tᵊl.ˌɛkt/` | Khả năng hiểu biết, khả năng lập luận; trí tuệ, trí năng. | [ ] |
| 5 | `compliant` | adjective | — | Phục tùng mệnh lệnh, chiều theo. | [ ] |
| 6 | `individuality` | noun | — | Tính chất cá nhân. | [ ] |
| 7 | `posture` | noun | — | Tư thế; dáng điệu, dáng bộ. | [ ] |
| 8 | `impersonation` | noun | — | Sự thể hiện dưới dạng người, sự nhân cách hoá. | [ ] |
| 9 | `woo` | verb | US/Chung: `/ˈwuː/` | Tán, ve, chim (gái). | [ ] |
| 10 | `crumb` | noun | US/Chung: `/ˈkrəm/` | Miếng, mẫu, mảnh vụn. | [ ] |
| 11 | `irony` | noun | — | Sự trớ trêu. | [ ] |
| 12 | `exhilaration` | noun | — | Niềm vui vẻ, niềm hồ hởi. | [ ] |
| 13 | `faction` | noun | — | Bè phái, bè cánh. | [ ] |
| 14 | `inexplicable` | adjective | US/Chung: `/ˌɪ.nɪk.ˈsplɪ.kə.bəl/` | Không thể giải nghĩa được, không thể giải thích được. | [ ] |
| 15 | `pendulum` | noun | — | Quả lắc, con lắc. | [ ] |
| 16 | `aimless` | adjective | — | Không mục đích, vu vơ, bâng quơ. | [ ] |
| 17 | `remorse` | noun | — | Sự ăn năn, sự hối hận. | [ ] |
| 18 | `plaque` | noun | US/Chung: `/ˈplæk/` | Tấm, bản (bằng đồng, sứ... ). | [ ] |
| 19 | `organizational` | adjective | — | Tổ chức, cơ quan. | [ ] |
| 20 | `gape` | verb | — | Ngáp. | [ ] |
| 21 | `cost-effective` | adjective | — | Có hiệu quả kinh tế, có hiệu quả chi phí. | [ ] |
| 22 | `allege` | verb | — | Cho là, khẳng định. | [ ] |
| 23 | `gnaw` | verb | US/Chung: `/ˈnɔ/` | Gặm, ăn mòn. | [ ] |
| 24 | `offspring` | noun | — | Con, con cái, con cháu, con đẻ. | [ ] |
| 25 | `tranquil` | adjective | US/Chung: `/ˈtræŋ.kwəl/` | Lặng lẽ, yên lặng, yên tĩnh; thanh bình. | [ ] |
| 26 | `tangle` | noun | US/Chung: `/ˈtæŋ.ɡəl/` | Tảo bẹ. | [ ] |
| 27 | `dutiful` | adjective | — | Biết vâng lời, biết nghe lời. | [ ] |
| 28 | `claustrophobia` | noun | — | Nỗi lo sợ mình bị giam giữ. | [ ] |
| 29 | `meaninglessly` | adverb | — | Xem meaningless | [ ] |
| 30 | `peacock` | noun | US/Chung: `/ˈpi.ˌkɑːk/` | Con công (trống). | [ ] |
| 31 | `untangled` | verb | — | Quá khứ và phân từ quá khứ của untangle | [ ] |
| 32 | `customary` | adjective | US/Chung: `/ˈkəs.tə.ˌmɛr.i/` | Thông thường, theo lệ thường, thành thói quen. | [ ] |
| 33 | `unconvincing` | adjective | — | Không làm cho người ta tin, không có sức thuyết phục. | [ ] |
| 34 | `billiards` | noun | — | Trò chơi bi da, trò chơi bi-a. | [ ] |
| 35 | `battered` | adjective | US/Chung: `/ˈbæ.tɜːd/` | Méo mó, mòn vẹt. | [ ] |
| 36 | `jersey` | noun | — | Áo nịt len (đan tay hoặc dệt kim). | [ ] |
| 37 | `transatlantic` | adjective | — | Bên kia Đại tây dương. | [ ] |
| 38 | `adjoin` | verb | — | Nối liền, tiếp vào. | [ ] |
| 39 | `candidly` | adverb | — | Thật thà, thẳng thắn. | [ ] |
| 40 | `bribery` | noun | — | Sự đút lót, sự hối lộ, sự mua chuộc. | [ ] |
| 41 | `depiction` | noun | — | Thuật vẽ, hoạ. | [ ] |
| 42 | `purity` | noun | — | Sự sạch, sự trong sạch, sự tinh khiết, sự nguyên chất. | [ ] |
| 43 | `portrayal` | noun | — | Sự vẽ chân dung; bức chân dung. | [ ] |
| 44 | `abound` | verb | US/Chung: `/ə.ˈbɑʊnd/` | Có rất nhiều, có thừa, nhan nhản, lúc nhúc, đầy dẫy. | [ ] |
| 45 | `ghostly` | adjective | US/Chung: `/ˈɡoʊst.li/` | Ma quỷ; như một bóng ma. | [ ] |
| 46 | `conjure` | verb | — | Làm trò ảo thuật. | [ ] |
| 47 | `gourmet` | noun | — | Người sành ăn, người sành rượu. | [ ] |
| 48 | `sarcasm` | noun | US/Chung: `/ˈsɑːr.ˌkæ.zəm/` | Lời chế nhạo, lời mỉa mai. | [ ] |
| 49 | `creamy` | adjective | — | Có nhiều kem. | [ ] |
| 50 | `collaboration` | noun | US/Chung: `/kəˌlæbəˈɹeɪʃən/` | Sự cộng tác. | [ ] |

### 3.4. Cấp C2 — 50 mục ngẫu nhiên (trên tổng 822 từ · seed `202612104`)

| STT | Từ | Từ loại | IPA (US / UK) | Nghĩa tiếng Việt (chính) | Duyệt |
|---:|---|---|---|---|---|
| 1 | `archetypal` | adjective | — | Nguyên mẫu, (thuộc) nguyên hình. | [ ] |
| 2 | `posturing` | noun | — | Việc làm dáng, làm điệu bộ; sự giả vờ (cư xử không chân thật). | [ ] |
| 3 | `astringent` | noun | — | Chất làm se. | [ ] |
| 4 | `pressurize` | verb | — | Điều áp (làm điều hoà áp suất, nhiệt độ... trong máy bay... ) (thường ở dạng bị động). | [ ] |
| 5 | `salivary` | adjective | — | Nước bọt, (thuộc) nước dãi. | [ ] |
| 6 | `unadulterated` | adjective | — | Không pha. | [ ] |
| 7 | `pervasive` | adjective | US/Chung: `/pɜː.ˈveɪ.sɪv/` | Toả khắp. | [ ] |
| 8 | `brimstone` | noun | — | Lưu huỳnh. | [ ] |
| 9 | `melodious` | adjective | — | Du dương, êm tai. | [ ] |
| 10 | `surreptitious` | adjective | — | Bí mật, kín đáo. | [ ] |
| 11 | `consignment` | noun | — | Sự gửi (hàng hoá); sự gửi hàng để bán. | [ ] |
| 12 | `ravish` | verb | — | Cướp đoạt, cướp giật, cuỗm đi, cướp (người, vật) mang đi. | [ ] |
| 13 | `turret` | noun | — | Tháp nhỏ. | [ ] |
| 14 | `philanthropically` | adverb | — | Thương người, nhân từ, bác ái. | [ ] |
| 15 | `cinematographer` | noun | — | Người chuyên về điện ảnh, Nhà điện ảnh. | [ ] |
| 16 | `side-step` | verb | — | Tránh sang bên, né (đen & bóng). | [ ] |
| 17 | `synthesis` | noun | — | Sự tổng hợp. | [ ] |
| 18 | `colloquially` | adverb | — | Thông tục. | [ ] |
| 19 | `disparage` | verb | — | Làm mất uy tín, làm mất thể diện, làm mang tai mang tiếng, làm ô danh. | [ ] |
| 20 | `seismic` | adjective | — | Động đất, (thuộc) địa chấn. | [ ] |
| 21 | `coax` | verb | — | Dỗ, dỗ ngọt, nói ngọt, vỗ về, tán tỉnh. | [ ] |
| 22 | `abundantly` | adverb | US/Chung: `/.dənt.li/` | Nhiều. | [ ] |
| 23 | `genomic` | adjective | — | Thuộc hệ gen; bộ gen. | [ ] |
| 24 | `consternation` | noun | US/Chung: `/ˌkɑːn(t).stɜː.ˈneɪ.ʃən/` | Sự kinh hoàng, sự kinh ngạc, sự thất kinh, sự khiếp đảm, sự sửng sốt, sự rụng rời. | [ ] |
| 25 | `totter` | verb | — | Lung lay, sắp đổ. | [ ] |
| 26 | `solicit` | verb | US/Chung: `/sə.ˈlɪ.sət/` | Khẩn khoản, nài xin. | [ ] |
| 27 | `hoist` | verb | — | Kéo (cờ) lên; nhấc bổng lên (bằng cần trục, tời... ). | [ ] |
| 28 | `proportional` | adjective | — | Cân xứng, cân đối. | [ ] |
| 29 | `connotation` | noun | — | Nghĩa rộng; ý nghĩa, hàm ý (của một từ). | [ ] |
| 30 | `thicket` | noun | — | Bụi cây. | [ ] |
| 31 | `frolic` | verb | US/Chung: `/ˈfrɑː.lɪk/` | Vui đùa, nô đùa, đùa giỡn. | [ ] |
| 32 | `milieu` | noun | — | Môi trường, hoàn cảnh. | [ ] |
| 33 | `carbonize` | verb | — | Đốt thành than. | [ ] |
| 34 | `recluse` | noun | — | Người sống ẩn dật. | [ ] |
| 35 | `confabulation` | noun | — | sự nói chuyện; sự nói chuyện phiếm, sự tán phét. | [ ] |
| 36 | `ore` | noun | US/Chung: `/ˈɔr/` | Quặng. | [ ] |
| 37 | `hindsight` | noun | — | Thước ngắm (ở súng). | [ ] |
| 38 | `unnervingly` | adverb | — | Trạng từ. | [ ] |
| 39 | `engender` | verb | — | Sinh ra, gây ra, đem lại. | [ ] |
| 40 | `resoundingly` | adverb | US/Chung: `/rɪ.ˈzɑʊn.diɳ.li/` | vang rền; có âm thanh lớn, có tiếng vang lớn. | [ ] |
| 41 | `nascent` | adjective | — | Mới sinh, mới mọc. | [ ] |
| 42 | `derelict` | adjective | — | Bị bỏ rơi, không ai nhìn nhận, vô chủ. | [ ] |
| 43 | `prone` | adjective | — | Úp, sấp; nằm sóng soài. | [ ] |
| 44 | `dubiously` | adverb | — | Hồ nghi, ngờ vực. | [ ] |
| 45 | `leavening` | noun | — | Sự làm lên men. | [ ] |
| 46 | `hotelier` | noun | — | Chủ khách sạn. | [ ] |
| 47 | `ostensible` | adjective | — | Bề ngoài là, làm ra vẻ là, nói ra vẻ là (để che giấu sự thật). | [ ] |
| 48 | `commode` | noun | — | Tủ nhiều ngăn, tủ commôt. | [ ] |
| 49 | `instantaneously` | adverb | — | Ngay lập tức, tức thời. | [ ] |
| 50 | `eccentricity` | noun | — | Tính lập dị, tính kỳ cục. | [ ] |

---

## Nhật ký duyệt phân loại cụm từ (`phrase-kinds.json`)

- **Ngày 20/12/2026:** Bản phân loại **995 cụm từ** trong `scripts/dictionary/content/phrase-kinds.json` (`collocation: 429`, `phrasal-verb: 265`, `expression: 190`, `idiom: 111`) đã được **Đạt (gia sư)** rà soát mẫu và kiểm tra tự động qua `build-static-dictionary.mjs` + `tests/dictionary-phrase-kinds.test.ts`, chuyển `reviewStatus` sang `"reviewed"`.
- **Lưu ý:** Trạng thái `source.reviewStatus` của từng mục từ lẻ trong kho (9.282 mục) vẫn giữ nguyên `"draft"` chờ duyệt riêng.

