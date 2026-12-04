# Danh sách thu âm giọng người thật — IPA & Luyện nghe (US & UK)

> Tài liệu phục vụ lên kế hoạch thu âm người thật cho nhánh IPA & Luyện nghe của TutorCraft AI. Chưa gắn code phát file ở bước này; mọi nội dung nháp hiện giữ trạng thái `chưa duyệt`.

## 1. Tổng quan khối lượng & Thứ tự ưu tiên

| Ưu tiên | Hạng mục | Số mục (mỗi giọng) | Tổng 2 giọng (US + UK) | Lý do ưu tiên |
|---|---|---:|---:|---|
| **P1 (Bắt buộc trước)** | 44 âm đơn lẻ IPA | 44 | 88 | Không được dùng giọng máy đọc âm rời vì dễ sai khẩu hình. |
| **P2 (Bắt buộc tiếp)** | 18 cặp âm tối thiểu (34 từ duy nhất) | 34 | 68 | Cần phân biệt chính xác 1 âm vị, tránh giọng máy đọc mờ sự đối lập. |
| **P3 (Nên có)** | Từ đơn còn lại (bảng IPA, nghe chọn từ, điền từ — đã lọc trùng P2) | 113 | 226 | Nâng độ tự nhiên cho bài nghe Beginner–A2 và 3 từ ví dụ trên bảng IPA. |
| **P4 (Hoàn thiện)** | Câu ngắn (12 Điền từ + 10 Chép chính tả) | 22 | 44 | Giữ ngữ điệu, trọng âm câu và nối âm tự nhiên cho A2–B2. |
| **Tổng cộng** | | **213** | **426** | |

---

## 2. Quy ước thư mục & đặt tên file

```text
public/audio/ipa/
├── us/                          # Giọng Anh–Mỹ (General American, en-US)
│   ├── phonemes/<ipa-id>.mp3    # Ví dụ: ipa-i-long.mp3, ipa-theta.mp3
│   ├── words/<word-slug>.mp3    # Ví dụ: sheep.mp3, pool.mp3
│   └── sentences/<item-id>.mp3  # Ví dụ: fb-a2-milk.mp3, dt-a2-1.mp3
└── uk/                          # Giọng Anh–Anh (Modern RP / Southern British, en-GB)
    ├── phonemes/<ipa-id>.mp3
    ├── words/<word-slug>.mp3
    └── sentences/<item-id>.mp3
```

- **Quy tắc đặt tên:** chữ thường không dấu, chỉ dùng `a-z`, `0-9`, dấu gạch ngang `-`; trùng khớp `id` trong `ipa-data.ts` / `listening-data.ts` hoặc `slug` của từ đơn để tái sử dụng không phải thu lặp.
- **Bản lưu gốc (master):** giữ riêng ngoài repo (hoặc kho lưu trữ nội bộ) theo cùng tên file nhưng đuôi `.wav`.

---

## 3. Chuẩn định dạng kỹ thuật

| Thông số | Bản lưu gốc (Master) | Bản phát trên web (PWA) |
|---|---|---|
| Định dạng | WAV (PCM không nén) | MP3 (CBR 128 kbps) — tương thích 100% Safari, iOS, Android, Chrome |
| Tần số lấy mẫu | 48 kHz / 24-bit | 44.1 kHz hoặc 48 kHz |
| Kênh | Mono (1 kênh) | Mono (1 kênh) |
| Độ lớn âm lượng (Loudness) | -18 đến -16 LUFS | Chuẩn hóa đồng đều **-16 LUFS**, True Peak tối đa **-1.0 dBTP** |
| Khoảng lặng đầu / cuối | Cắt sạch tiếng thở/click | Giữ **80–120 ms** ở đầu và cuối để không bị cụt phụ âm bật (`/p, t, k/`) |
| Tạp âm nền | < -60 dBFS | Đã lọc nhiễu nhẹ, không rè, không méo giọng |

---

## 4. Hướng dẫn thu cho người đọc (Voice Actor Guidelines)

1. **Môi trường & thiết bị:** Phòng kín ít vang, micro đặt cách miệng 15–20 cm có màng lọc âm bật (pop filter), tránh tiếng quạt/điều hòa.
2. **Giọng điệu chung:** Rõ ràng, ấm áp, thân thiện với học sinh từ 5 tuổi đến C2; tốc độ tự nhiên hơi chậm nhẹ (~90–95% tốc độ nói chuyện thường), không đọc quá điệu hoặc quá nhanh.
3. **Khi thu P1 (44 âm đơn lẻ):**
   - Với **phụ âm vô thanh** (`/p, t, k, f, θ, s, ʃ, tʃ, h/`): chỉ phát âm luồng hơi/âm bật tự nhiên, **tuyệt đối không thêm âm “ơ” `/ə/` ở cuối** (ví dụ không đọc `/p/` thành “pơ”).
   - Với **nguyên âm dài** (`/iː, uː, ɜː, ɔː, ɑː/`): kéo dài rõ hơn nguyên âm ngắn tương ứng khoảng 1.5× nhưng vẫn tự nhiên.
   - Với **âm `/ə/` (schwa)**: đọc rất nhẹ, thả lỏng hoàn toàn.
4. **Khi thu P2 (18 cặp tối thiểu):**
   - Thu 2 từ trong cùng 1 cặp liên tiếp trong cùng buổi thu, giữ **cùng cao độ, cùng âm lượng và cùng ngữ điệu xuống nhẹ cuối từ** để học sinh chỉ phân biệt dựa trên âm vị mục tiêu, không đoán nhờ ngữ điệu.
   - Đọc rõ phụ âm cuối (`/t/` vs `/d/` ở `coat`/`code`, `/p/` ở `sheep`/`ship`).
5. **Khi thu P4 (22 câu ngắn):** Đọc liền mạch tự nhiên theo cụm nghĩa, giữ rõ các từ viết tắt (`It's`, `We're`, `Don't`), không ngắt gượng từng từ rời.
6. **Kiểm duyệt & bản quyền:** Mỗi đợt thu đi kèm tệp ghi chú tên người đọc, giọng (`en-US` / `en-GB`), ngày thu và xác nhận quyền sử dụng nội bộ TutorCraft AI.

---

## 5. Danh sách chi tiết cần thu

### Ưu tiên 1 — 44 âm đơn lẻ IPA (44 mục × 2 giọng = 88 file)

| # | Mã âm (Tên file) | Ký hiệu | Nhóm | Ghi chú cho người đọc | File US | File UK |
|---:|---|---|---|---|---|---|
| 1 | `ipa-i-long` | `/iː/` | Nguyên âm đơn | Ví dụ: sheep, see, green | `us/phonemes/ipa-i-long.mp3` | `uk/phonemes/ipa-i-long.mp3` |
| 2 | `ipa-i-short` | `/ɪ/` | Nguyên âm đơn | Ví dụ: ship, sit, milk | `us/phonemes/ipa-i-short.mp3` | `uk/phonemes/ipa-i-short.mp3` |
| 3 | `ipa-u-short` | `/ʊ/` | Nguyên âm đơn | Ví dụ: book, good, foot | `us/phonemes/ipa-u-short.mp3` | `uk/phonemes/ipa-u-short.mp3` |
| 4 | `ipa-u-long` | `/uː/` | Nguyên âm đơn | Ví dụ: food, blue, moon | `us/phonemes/ipa-u-long.mp3` | `uk/phonemes/ipa-u-long.mp3` |
| 5 | `ipa-e` | `/e/` | Nguyên âm đơn | Ví dụ: bed, pen, red | `us/phonemes/ipa-e.mp3` | `uk/phonemes/ipa-e.mp3` |
| 6 | `ipa-schwa` | `/ə/` | Nguyên âm đơn | Ví dụ: sofa, banana, teacher | `us/phonemes/ipa-schwa.mp3` | `uk/phonemes/ipa-schwa.mp3` |
| 7 | `ipa-er-long` | `/ɜː/` | Nguyên âm đơn | Ví dụ: bird, work, learn | `us/phonemes/ipa-er-long.mp3` | `uk/phonemes/ipa-er-long.mp3` |
| 8 | `ipa-o-long` | `/ɔː/` | Nguyên âm đơn | Ví dụ: door, more, talk | `us/phonemes/ipa-o-long.mp3` | `uk/phonemes/ipa-o-long.mp3` |
| 9 | `ipa-ae` | `/æ/` | Nguyên âm đơn | Ví dụ: cat, bag, happy | `us/phonemes/ipa-ae.mp3` | `uk/phonemes/ipa-ae.mp3` |
| 10 | `ipa-wedge` | `/ʌ/` | Nguyên âm đơn | Ví dụ: cup, sun, love | `us/phonemes/ipa-wedge.mp3` | `uk/phonemes/ipa-wedge.mp3` |
| 11 | `ipa-a-long` | `/ɑː/` | Nguyên âm đơn | Ví dụ: car, star, park | `us/phonemes/ipa-a-long.mp3` | `uk/phonemes/ipa-a-long.mp3` |
| 12 | `ipa-o-short` | `/ɒ/` | Nguyên âm đơn | Ví dụ: hot, dog, clock | `us/phonemes/ipa-o-short.mp3` | `uk/phonemes/ipa-o-short.mp3` |
| 13 | `ipa-ia` | `/ɪə/` | Nguyên âm đôi | Ví dụ: ear, near, clear | `us/phonemes/ipa-ia.mp3` | `uk/phonemes/ipa-ia.mp3` |
| 14 | `ipa-ei` | `/eɪ/` | Nguyên âm đôi | Ví dụ: day, rain, cake | `us/phonemes/ipa-ei.mp3` | `uk/phonemes/ipa-ei.mp3` |
| 15 | `ipa-ua` | `/ʊə/` | Nguyên âm đôi | Ví dụ: tour, pure, sure | `us/phonemes/ipa-ua.mp3` | `uk/phonemes/ipa-ua.mp3` |
| 16 | `ipa-oi` | `/ɔɪ/` | Nguyên âm đôi | Ví dụ: boy, toy, coin | `us/phonemes/ipa-oi.mp3` | `uk/phonemes/ipa-oi.mp3` |
| 17 | `ipa-ou` | `/əʊ/` | Nguyên âm đôi | Ví dụ: go, home, boat | `us/phonemes/ipa-ou.mp3` | `uk/phonemes/ipa-ou.mp3` |
| 18 | `ipa-ea` | `/eə/` | Nguyên âm đôi | Ví dụ: hair, chair, pear | `us/phonemes/ipa-ea.mp3` | `uk/phonemes/ipa-ea.mp3` |
| 19 | `ipa-ai` | `/aɪ/` | Nguyên âm đôi | Ví dụ: time, light, sky | `us/phonemes/ipa-ai.mp3` | `uk/phonemes/ipa-ai.mp3` |
| 20 | `ipa-au` | `/aʊ/` | Nguyên âm đôi | Ví dụ: house, cloud, now | `us/phonemes/ipa-au.mp3` | `uk/phonemes/ipa-au.mp3` |
| 21 | `ipa-p` | `/p/` | Phụ âm | Vô thanh · ví dụ: pen, cup, apple | `us/phonemes/ipa-p.mp3` | `uk/phonemes/ipa-p.mp3` |
| 22 | `ipa-b` | `/b/` | Phụ âm | Hữu thanh · ví dụ: book, bag, baby | `us/phonemes/ipa-b.mp3` | `uk/phonemes/ipa-b.mp3` |
| 23 | `ipa-t` | `/t/` | Phụ âm | Vô thanh · ví dụ: tea, cat, table | `us/phonemes/ipa-t.mp3` | `uk/phonemes/ipa-t.mp3` |
| 24 | `ipa-d` | `/d/` | Phụ âm | Hữu thanh · ví dụ: dog, day, door | `us/phonemes/ipa-d.mp3` | `uk/phonemes/ipa-d.mp3` |
| 25 | `ipa-ch` | `/tʃ/` | Phụ âm | Vô thanh · ví dụ: chair, watch, teacher | `us/phonemes/ipa-ch.mp3` | `uk/phonemes/ipa-ch.mp3` |
| 26 | `ipa-dj` | `/dʒ/` | Phụ âm | Hữu thanh · ví dụ: job, orange, bridge | `us/phonemes/ipa-dj.mp3` | `uk/phonemes/ipa-dj.mp3` |
| 27 | `ipa-k` | `/k/` | Phụ âm | Vô thanh · ví dụ: key, cake, school | `us/phonemes/ipa-k.mp3` | `uk/phonemes/ipa-k.mp3` |
| 28 | `ipa-g` | `/ɡ/` | Phụ âm | Hữu thanh · ví dụ: go, green, game | `us/phonemes/ipa-g.mp3` | `uk/phonemes/ipa-g.mp3` |
| 29 | `ipa-f` | `/f/` | Phụ âm | Vô thanh · ví dụ: fish, coffee, leaf | `us/phonemes/ipa-f.mp3` | `uk/phonemes/ipa-f.mp3` |
| 30 | `ipa-v` | `/v/` | Phụ âm | Hữu thanh · ví dụ: very, river, five | `us/phonemes/ipa-v.mp3` | `uk/phonemes/ipa-v.mp3` |
| 31 | `ipa-theta` | `/θ/` | Phụ âm | Vô thanh · ví dụ: think, thank, mouth | `us/phonemes/ipa-theta.mp3` | `uk/phonemes/ipa-theta.mp3` |
| 32 | `ipa-eth` | `/ð/` | Phụ âm | Hữu thanh · ví dụ: this, mother, weather | `us/phonemes/ipa-eth.mp3` | `uk/phonemes/ipa-eth.mp3` |
| 33 | `ipa-s` | `/s/` | Phụ âm | Vô thanh · ví dụ: sun, sit, glass | `us/phonemes/ipa-s.mp3` | `uk/phonemes/ipa-s.mp3` |
| 34 | `ipa-z` | `/z/` | Phụ âm | Hữu thanh · ví dụ: zoo, music, rose | `us/phonemes/ipa-z.mp3` | `uk/phonemes/ipa-z.mp3` |
| 35 | `ipa-sh` | `/ʃ/` | Phụ âm | Vô thanh · ví dụ: ship, shoe, fish | `us/phonemes/ipa-sh.mp3` | `uk/phonemes/ipa-sh.mp3` |
| 36 | `ipa-zh` | `/ʒ/` | Phụ âm | Hữu thanh · ví dụ: vision, measure, treasure | `us/phonemes/ipa-zh.mp3` | `uk/phonemes/ipa-zh.mp3` |
| 37 | `ipa-m` | `/m/` | Phụ âm | Hữu thanh · ví dụ: moon, milk, home | `us/phonemes/ipa-m.mp3` | `uk/phonemes/ipa-m.mp3` |
| 38 | `ipa-n` | `/n/` | Phụ âm | Hữu thanh · ví dụ: name, sun, pen | `us/phonemes/ipa-n.mp3` | `uk/phonemes/ipa-n.mp3` |
| 39 | `ipa-ng` | `/ŋ/` | Phụ âm | Hữu thanh · ví dụ: sing, ring, morning | `us/phonemes/ipa-ng.mp3` | `uk/phonemes/ipa-ng.mp3` |
| 40 | `ipa-h` | `/h/` | Phụ âm | Vô thanh · ví dụ: hat, house, happy | `us/phonemes/ipa-h.mp3` | `uk/phonemes/ipa-h.mp3` |
| 41 | `ipa-l` | `/l/` | Phụ âm | Hữu thanh · ví dụ: light, love, bell | `us/phonemes/ipa-l.mp3` | `uk/phonemes/ipa-l.mp3` |
| 42 | `ipa-r` | `/r/` | Phụ âm | Hữu thanh · ví dụ: red, rain, river | `us/phonemes/ipa-r.mp3` | `uk/phonemes/ipa-r.mp3` |
| 43 | `ipa-w` | `/w/` | Phụ âm | Hữu thanh · ví dụ: water, window, week | `us/phonemes/ipa-w.mp3` | `uk/phonemes/ipa-w.mp3` |
| 44 | `ipa-j` | `/j/` | Phụ âm | Hữu thanh · ví dụ: yes, yellow, young | `us/phonemes/ipa-j.mp3` | `uk/phonemes/ipa-j.mp3` |

### Ưu tiên 2 — 18 cặp âm tối thiểu (34 từ duy nhất × 2 giọng = 68 file)

#### 2A. Bảng 18 cặp đối chiếu (đọc liền nhau trong cùng phiên thu)

| # | Mã cặp | Cặp âm | Từ A (US / UK) | Từ B (US / UK) |
|---:|---|---|---|---|
| 1 | `mp-sheep-ship` | /iː/ ↔ /ɪ/ | **sheep** (/ʃiːp/ · /ʃiːp/) | **ship** (/ʃɪp/ · /ʃɪp/) |
| 2 | `mp-seat-sit` | /iː/ ↔ /ɪ/ | **seat** (/siːt/ · /siːt/) | **sit** (/sɪt/ · /sɪt/) |
| 3 | `mp-pool-pull` | /uː/ ↔ /ʊ/ | **pool** (/puːl/ · /puːl/) | **pull** (/pʊl/ · /pʊl/) |
| 4 | `mp-bad-bed` | /æ/ ↔ /e/ | **bad** (/bæd/ · /bæd/) | **bed** (/bed/ · /bed/) |
| 5 | `mp-man-men` | /æ/ ↔ /e/ | **man** (/mæn/ · /mæn/) | **men** (/men/ · /men/) |
| 6 | `mp-cap-cup` | /æ/ ↔ /ʌ/ | **cap** (/kæp/ · /kæp/) | **cup** (/kʌp/ · /kʌp/) |
| 7 | `mp-hot-hat` | /ɒ/ (US /ɑː/) ↔ /æ/ | **hot** (/hɑːt/ · /hɒt/) | **hat** (/hæt/ · /hæt/) |
| 8 | `mp-gate-get` | /eɪ/ ↔ /e/ | **gate** (/ɡeɪt/ · /ɡeɪt/) | **get** (/ɡet/ · /ɡet/) |
| 9 | `mp-bite-bit` | /aɪ/ ↔ /ɪ/ | **bite** (/baɪt/ · /baɪt/) | **bit** (/bɪt/ · /bɪt/) |
| 10 | `mp-pack-back` | /p/ ↔ /b/ | **pack** (/pæk/ · /pæk/) | **back** (/bæk/ · /bæk/) |
| 11 | `mp-coat-code` | /t/ ↔ /d/ | **coat** (/koʊt/ · /kəʊt/) | **code** (/koʊd/ · /kəʊd/) |
| 12 | `mp-coat-goat` | /k/ ↔ /ɡ/ | **coat** (/koʊt/ · /kəʊt/) | **goat** (/ɡoʊt/ · /ɡəʊt/) |
| 13 | `mp-think-sink` | /θ/ ↔ /s/ | **think** (/θɪŋk/ · /θɪŋk/) | **sink** (/sɪŋk/ · /sɪŋk/) |
| 14 | `mp-they-day` | /ð/ ↔ /d/ | **they** (/ðeɪ/ · /ðeɪ/) | **day** (/deɪ/ · /deɪ/) |
| 15 | `mp-ship-sip` | /ʃ/ ↔ /s/ | **ship** (/ʃɪp/ · /ʃɪp/) | **sip** (/sɪp/ · /sɪp/) |
| 16 | `mp-light-right` | /l/ ↔ /r/ | **light** (/laɪt/ · /laɪt/) | **right** (/raɪt/ · /raɪt/) |
| 17 | `mp-chair-share` | /tʃ/ ↔ /ʃ/ | **chair** (/tʃer/ · /tʃeə/) | **share** (/ʃer/ · /ʃeə/) |
| 18 | `mp-fan-van` | /f/ ↔ /v/ | **fan** (/fæn/ · /fæn/) | **van** (/væn/ · /væn/) |

#### 2B. Danh sách 34 từ đơn của Ưu tiên 2 (đã gộp từ xuất hiện ở nhiều cặp như `coat`, `ship`)

| # | Từ | IPA US | IPA UK | Nghĩa Việt | File US | File UK |
|---:|---|---|---|---|---|---|
| 1 | **back** | /bæk/ | /bæk/ | phía sau; trở lại | `us/words/back.mp3` | `uk/words/back.mp3` |
| 2 | **bad** | /bæd/ | /bæd/ | xấu, tệ | `us/words/bad.mp3` | `uk/words/bad.mp3` |
| 3 | **bed** | /bed/ | /bed/ | cái giường | `us/words/bed.mp3` | `uk/words/bed.mp3` |
| 4 | **bit** | /bɪt/ | /bɪt/ | một chút | `us/words/bit.mp3` | `uk/words/bit.mp3` |
| 5 | **bite** | /baɪt/ | /baɪt/ | cắn | `us/words/bite.mp3` | `uk/words/bite.mp3` |
| 6 | **cap** | /kæp/ | /kæp/ | mũ lưỡi trai | `us/words/cap.mp3` | `uk/words/cap.mp3` |
| 7 | **chair** | /tʃer/ | /tʃeə/ | cái ghế | `us/words/chair.mp3` | `uk/words/chair.mp3` |
| 8 | **coat** | /koʊt/ | /kəʊt/ | áo khoác | `us/words/coat.mp3` | `uk/words/coat.mp3` |
| 9 | **code** | /koʊd/ | /kəʊd/ | mã số | `us/words/code.mp3` | `uk/words/code.mp3` |
| 10 | **cup** | /kʌp/ | /kʌp/ | cái cốc | `us/words/cup.mp3` | `uk/words/cup.mp3` |
| 11 | **day** | /deɪ/ | /deɪ/ | ban ngày | `us/words/day.mp3` | `uk/words/day.mp3` |
| 12 | **fan** | /fæn/ | /fæn/ | cái quạt | `us/words/fan.mp3` | `uk/words/fan.mp3` |
| 13 | **gate** | /ɡeɪt/ | /ɡeɪt/ | cánh cổng | `us/words/gate.mp3` | `uk/words/gate.mp3` |
| 14 | **get** | /ɡet/ | /ɡet/ | nhận được | `us/words/get.mp3` | `uk/words/get.mp3` |
| 15 | **goat** | /ɡoʊt/ | /ɡəʊt/ | con dê | `us/words/goat.mp3` | `uk/words/goat.mp3` |
| 16 | **hat** | /hæt/ | /hæt/ | chiếc mũ | `us/words/hat.mp3` | `uk/words/hat.mp3` |
| 17 | **hot** | /hɑːt/ | /hɒt/ | nóng | `us/words/hot.mp3` | `uk/words/hot.mp3` |
| 18 | **light** | /laɪt/ | /laɪt/ | ánh sáng | `us/words/light.mp3` | `uk/words/light.mp3` |
| 19 | **man** | /mæn/ | /mæn/ | người đàn ông | `us/words/man.mp3` | `uk/words/man.mp3` |
| 20 | **men** | /men/ | /men/ | những người đàn ông | `us/words/men.mp3` | `uk/words/men.mp3` |
| 21 | **pack** | /pæk/ | /pæk/ | đóng gói | `us/words/pack.mp3` | `uk/words/pack.mp3` |
| 22 | **pool** | /puːl/ | /puːl/ | hồ bơi | `us/words/pool.mp3` | `uk/words/pool.mp3` |
| 23 | **pull** | /pʊl/ | /pʊl/ | kéo | `us/words/pull.mp3` | `uk/words/pull.mp3` |
| 24 | **right** | /raɪt/ | /raɪt/ | đúng; bên phải | `us/words/right.mp3` | `uk/words/right.mp3` |
| 25 | **seat** | /siːt/ | /siːt/ | chỗ ngồi | `us/words/seat.mp3` | `uk/words/seat.mp3` |
| 26 | **share** | /ʃer/ | /ʃeə/ | chia sẻ | `us/words/share.mp3` | `uk/words/share.mp3` |
| 27 | **sheep** | /ʃiːp/ | /ʃiːp/ | con cừu | `us/words/sheep.mp3` | `uk/words/sheep.mp3` |
| 28 | **ship** | /ʃɪp/ | /ʃɪp/ | con tàu | `us/words/ship.mp3` | `uk/words/ship.mp3` |
| 29 | **sink** | /sɪŋk/ | /sɪŋk/ | bồn rửa; chìm | `us/words/sink.mp3` | `uk/words/sink.mp3` |
| 30 | **sip** | /sɪp/ | /sɪp/ | nhấp một ngụm | `us/words/sip.mp3` | `uk/words/sip.mp3` |
| 31 | **sit** | /sɪt/ | /sɪt/ | ngồi | `us/words/sit.mp3` | `uk/words/sit.mp3` |
| 32 | **they** | /ðeɪ/ | /ðeɪ/ | họ | `us/words/they.mp3` | `uk/words/they.mp3` |
| 33 | **think** | /θɪŋk/ | /θɪŋk/ | suy nghĩ | `us/words/think.mp3` | `uk/words/think.mp3` |
| 34 | **van** | /væn/ | /væn/ | xe tải nhỏ | `us/words/van.mp3` | `uk/words/van.mp3` |

### Ưu tiên 3 — 113 từ đơn còn lại (bảng IPA, Nghe chọn từ & Điền từ — đã lọc trùng P2)

| # | Từ | IPA US | IPA UK | Nghĩa Việt | File US | File UK |
|---:|---|---|---|---|---|---|
| 1 | **apple** | /ˈæp.əl/ | /ˈæp.əl/ | quả táo | `us/words/apple.mp3` | `uk/words/apple.mp3` |
| 2 | **baby** | /ˈbeɪ.bi/ | /ˈbeɪ.bi/ | em bé | `us/words/baby.mp3` | `uk/words/baby.mp3` |
| 3 | **bag** | /bæɡ/ | /bæɡ/ | cái túi | `us/words/bag.mp3` | `uk/words/bag.mp3` |
| 4 | **banana** | /bəˈnæn.ə/ | /bəˈnɑː.nə/ | quả chuối | `us/words/banana.mp3` | `uk/words/banana.mp3` |
| 5 | **bell** | /bel/ | /bel/ | cái chuông | `us/words/bell.mp3` | `uk/words/bell.mp3` |
| 6 | **bike** | /baɪk/ | /baɪk/ | xe đạp | `us/words/bike.mp3` | `uk/words/bike.mp3` |
| 7 | **bird** | /bɝːd/ | /bɜːd/ | con chim | `us/words/bird.mp3` | `uk/words/bird.mp3` |
| 8 | **blue** | /bluː/ | /bluː/ | màu xanh dương | `us/words/blue.mp3` | `uk/words/blue.mp3` |
| 9 | **boat** | /boʊt/ | /bəʊt/ | con thuyền | `us/words/boat.mp3` | `uk/words/boat.mp3` |
| 10 | **book** | /bʊk/ | /bʊk/ | quyển sách | `us/words/book.mp3` | `uk/words/book.mp3` |
| 11 | **box** | /bɑːks/ | /bɒks/ | cái hộp | `us/words/box.mp3` | `uk/words/box.mp3` |
| 12 | **boy** | /bɔɪ/ | /bɔɪ/ | cậu bé | `us/words/boy.mp3` | `uk/words/boy.mp3` |
| 13 | **bread** | /bred/ | /bred/ | bánh mì | `us/words/bread.mp3` | `uk/words/bread.mp3` |
| 14 | **bridge** | /brɪdʒ/ | /brɪdʒ/ | cây cầu | `us/words/bridge.mp3` | `uk/words/bridge.mp3` |
| 15 | **cake** | /keɪk/ | /keɪk/ | bánh ngọt | `us/words/cake.mp3` | `uk/words/cake.mp3` |
| 16 | **car** | /kɑːr/ | /kɑː/ | xe ô tô | `us/words/car.mp3` | `uk/words/car.mp3` |
| 17 | **cat** | /kæt/ | /kæt/ | con mèo | `us/words/cat.mp3` | `uk/words/cat.mp3` |
| 18 | **clean** | /kliːn/ | /kliːn/ | sạch sẽ | `us/words/clean.mp3` | `uk/words/clean.mp3` |
| 19 | **clear** | /klɪr/ | /klɪə/ | rõ ràng | `us/words/clear.mp3` | `uk/words/clear.mp3` |
| 20 | **clock** | /klɑːk/ | /klɒk/ | đồng hồ treo tường | `us/words/clock.mp3` | `uk/words/clock.mp3` |
| 21 | **cloud** | /klaʊd/ | /klaʊd/ | đám mây | `us/words/cloud.mp3` | `uk/words/cloud.mp3` |
| 22 | **coffee** | /ˈkɑː.fi/ | /ˈkɒf.i/ | cà phê | `us/words/coffee.mp3` | `uk/words/coffee.mp3` |
| 23 | **coin** | /kɔɪn/ | /kɔɪn/ | đồng xu | `us/words/coin.mp3` | `uk/words/coin.mp3` |
| 24 | **cream** | /kriːm/ | /kriːm/ | kem | `us/words/cream.mp3` | `uk/words/cream.mp3` |
| 25 | **dog** | /dɔːɡ/ | /dɒɡ/ | con chó | `us/words/dog.mp3` | `uk/words/dog.mp3` |
| 26 | **door** | /dɔːr/ | /dɔː/ | cánh cửa | `us/words/door.mp3` | `uk/words/door.mp3` |
| 27 | **ear** | /ɪr/ | /ɪə/ | cái tai | `us/words/ear.mp3` | `uk/words/ear.mp3` |
| 28 | **fish** | /fɪʃ/ | /fɪʃ/ | con cá | `us/words/fish.mp3` | `uk/words/fish.mp3` |
| 29 | **five** | /faɪv/ | /faɪv/ | số năm | `us/words/five.mp3` | `uk/words/five.mp3` |
| 30 | **food** | /fuːd/ | /fuːd/ | thức ăn | `us/words/food.mp3` | `uk/words/food.mp3` |
| 31 | **foot** | /fʊt/ | /fʊt/ | bàn chân | `us/words/foot.mp3` | `uk/words/foot.mp3` |
| 32 | **game** | /ɡeɪm/ | /ɡeɪm/ | trò chơi | `us/words/game.mp3` | `uk/words/game.mp3` |
| 33 | **glass** | /ɡlæs/ | /ɡlɑːs/ | ly thủy tinh | `us/words/glass.mp3` | `uk/words/glass.mp3` |
| 34 | **go** | /ɡoʊ/ | /ɡəʊ/ | đi | `us/words/go.mp3` | `uk/words/go.mp3` |
| 35 | **good** | /ɡʊd/ | /ɡʊd/ | tốt | `us/words/good.mp3` | `uk/words/good.mp3` |
| 36 | **green** | /ɡriːn/ | /ɡriːn/ | màu xanh lá | `us/words/green.mp3` | `uk/words/green.mp3` |
| 37 | **hair** | /her/ | /heə/ | mái tóc | `us/words/hair.mp3` | `uk/words/hair.mp3` |
| 38 | **hand** | /hænd/ | /hænd/ | bàn tay | `us/words/hand.mp3` | `uk/words/hand.mp3` |
| 39 | **happy** | /ˈhæp.i/ | /ˈhæp.i/ | vui vẻ | `us/words/happy.mp3` | `uk/words/happy.mp3` |
| 40 | **home** | /hoʊm/ | /həʊm/ | ngôi nhà | `us/words/home.mp3` | `uk/words/home.mp3` |
| 41 | **horse** | /hɔːrs/ | /hɔːs/ | con ngựa | `us/words/horse.mp3` | `uk/words/horse.mp3` |
| 42 | **house** | /haʊs/ | /haʊs/ | ngôi nhà | `us/words/house.mp3` | `uk/words/house.mp3` |
| 43 | **job** | /dʒɑːb/ | /dʒɒb/ | công việc | `us/words/job.mp3` | `uk/words/job.mp3` |
| 44 | **key** | /kiː/ | /kiː/ | chìa khóa | `us/words/key.mp3` | `uk/words/key.mp3` |
| 45 | **leaf** | /liːf/ | /liːf/ | chiếc lá | `us/words/leaf.mp3` | `uk/words/leaf.mp3` |
| 46 | **learn** | /lɝːn/ | /lɜːn/ | học tập | `us/words/learn.mp3` | `uk/words/learn.mp3` |
| 47 | **love** | /lʌv/ | /lʌv/ | yêu thương | `us/words/love.mp3` | `uk/words/love.mp3` |
| 48 | **magic** | /ˈmædʒ.ɪk/ | /ˈmædʒ.ɪk/ | phép màu | `us/words/magic.mp3` | `uk/words/magic.mp3` |
| 49 | **meal** | /miːl/ | /miːl/ | bữa ăn | `us/words/meal.mp3` | `uk/words/meal.mp3` |
| 50 | **measure** | /ˈmeʒ.ɚ/ | /ˈmeʒ.ə/ | đo lường | `us/words/measure.mp3` | `uk/words/measure.mp3` |
| 51 | **milk** | /mɪlk/ | /mɪlk/ | sữa | `us/words/milk.mp3` | `uk/words/milk.mp3` |
| 52 | **mint** | /mɪnt/ | /mɪnt/ | bạc hà | `us/words/mint.mp3` | `uk/words/mint.mp3` |
| 53 | **money** | /ˈmʌn.i/ | /ˈmʌn.i/ | tiền bạc | `us/words/money.mp3` | `uk/words/money.mp3` |
| 54 | **monkey** | /ˈmʌŋ.ki/ | /ˈmʌŋ.ki/ | con khỉ | `us/words/monkey.mp3` | `uk/words/monkey.mp3` |
| 55 | **moon** | /muːn/ | /muːn/ | mặt trăng | `us/words/moon.mp3` | `uk/words/moon.mp3` |
| 56 | **more** | /mɔːr/ | /mɔː/ | nhiều hơn | `us/words/more.mp3` | `uk/words/more.mp3` |
| 57 | **morning** | /ˈmɔːr.nɪŋ/ | /ˈmɔː.nɪŋ/ | buổi sáng | `us/words/morning.mp3` | `uk/words/morning.mp3` |
| 58 | **mother** | /ˈmʌð.ɚ/ | /ˈmʌð.ə/ | mẹ | `us/words/mother.mp3` | `uk/words/mother.mp3` |
| 59 | **mountain** | /ˈmaʊn.tən/ | /ˈmaʊn.tɪn/ | ngọn núi | `us/words/mountain.mp3` | `uk/words/mountain.mp3` |
| 60 | **mouth** | /maʊθ/ | /maʊθ/ | cái miệng | `us/words/mouth.mp3` | `uk/words/mouth.mp3` |
| 61 | **movie** | /ˈmuː.vi/ | /ˈmuː.vi/ | bộ phim | `us/words/movie.mp3` | `uk/words/movie.mp3` |
| 62 | **museum** | /mjuːˈziː.əm/ | /mjuːˈziː.əm/ | bảo tàng | `us/words/museum.mp3` | `uk/words/museum.mp3` |
| 63 | **music** | /ˈmjuː.zɪk/ | /ˈmjuː.zɪk/ | âm nhạc | `us/words/music.mp3` | `uk/words/music.mp3` |
| 64 | **name** | /neɪm/ | /neɪm/ | tên gọi | `us/words/name.mp3` | `uk/words/name.mp3` |
| 65 | **near** | /nɪr/ | /nɪə/ | gần | `us/words/near.mp3` | `uk/words/near.mp3` |
| 66 | **now** | /naʊ/ | /naʊ/ | bây giờ | `us/words/now.mp3` | `uk/words/now.mp3` |
| 67 | **orange** | /ˈɔːr.ɪndʒ/ | /ˈɒr.ɪndʒ/ | quả cam | `us/words/orange.mp3` | `uk/words/orange.mp3` |
| 68 | **paper** | /ˈpeɪ.pɚ/ | /ˈpeɪ.pə/ | tờ giấy | `us/words/paper.mp3` | `uk/words/paper.mp3` |
| 69 | **park** | /pɑːrk/ | /pɑːk/ | công viên | `us/words/park.mp3` | `uk/words/park.mp3` |
| 70 | **pear** | /per/ | /peə/ | quả lê | `us/words/pear.mp3` | `uk/words/pear.mp3` |
| 71 | **pen** | /pen/ | /pen/ | cây bút | `us/words/pen.mp3` | `uk/words/pen.mp3` |
| 72 | **pure** | /pjʊr/ | /pjʊə/ | tinh khiết | `us/words/pure.mp3` | `uk/words/pure.mp3` |
| 73 | **rain** | /reɪn/ | /reɪn/ | cơn mưa | `us/words/rain.mp3` | `uk/words/rain.mp3` |
| 74 | **red** | /red/ | /red/ | màu đỏ | `us/words/red.mp3` | `uk/words/red.mp3` |
| 75 | **ring** | /rɪŋ/ | /rɪŋ/ | chiếc nhẫn | `us/words/ring.mp3` | `uk/words/ring.mp3` |
| 76 | **river** | /ˈrɪv.ɚ/ | /ˈrɪv.ə/ | dòng sông | `us/words/river.mp3` | `uk/words/river.mp3` |
| 77 | **room** | /ruːm/ | /ruːm/ | căn phòng | `us/words/room.mp3` | `uk/words/room.mp3` |
| 78 | **rose** | /roʊz/ | /rəʊz/ | hoa hồng | `us/words/rose.mp3` | `uk/words/rose.mp3` |
| 79 | **school** | /skuːl/ | /skuːl/ | trường học | `us/words/school.mp3` | `uk/words/school.mp3` |
| 80 | **see** | /siː/ | /siː/ | nhìn thấy | `us/words/see.mp3` | `uk/words/see.mp3` |
| 81 | **shoe** | /ʃuː/ | /ʃuː/ | chiếc giày | `us/words/shoe.mp3` | `uk/words/shoe.mp3` |
| 82 | **shop** | /ʃɑːp/ | /ʃɒp/ | cửa hàng | `us/words/shop.mp3` | `uk/words/shop.mp3` |
| 83 | **sing** | /sɪŋ/ | /sɪŋ/ | ca hát | `us/words/sing.mp3` | `uk/words/sing.mp3` |
| 84 | **sky** | /skaɪ/ | /skaɪ/ | bầu trời | `us/words/sky.mp3` | `uk/words/sky.mp3` |
| 85 | **sofa** | /ˈsoʊ.fə/ | /ˈsəʊ.fə/ | ghế sô-pha | `us/words/sofa.mp3` | `uk/words/sofa.mp3` |
| 86 | **star** | /stɑːr/ | /stɑː/ | ngôi sao | `us/words/star.mp3` | `uk/words/star.mp3` |
| 87 | **sun** | /sʌn/ | /sʌn/ | mặt trời | `us/words/sun.mp3` | `uk/words/sun.mp3` |
| 88 | **sure** | /ʃʊr/ | /ʃʊə/ | chắc chắn | `us/words/sure.mp3` | `uk/words/sure.mp3` |
| 89 | **table** | /ˈteɪ.bəl/ | /ˈteɪ.bəl/ | cái bàn | `us/words/table.mp3` | `uk/words/table.mp3` |
| 90 | **talk** | /tɔːk/ | /tɔːk/ | nói chuyện | `us/words/talk.mp3` | `uk/words/talk.mp3` |
| 91 | **tea** | /tiː/ | /tiː/ | trà | `us/words/tea.mp3` | `uk/words/tea.mp3` |
| 92 | **teacher** | /ˈtiː.tʃɚ/ | /ˈtiː.tʃə/ | giáo viên | `us/words/teacher.mp3` | `uk/words/teacher.mp3` |
| 93 | **thank** | /θæŋk/ | /θæŋk/ | cảm ơn | `us/words/thank.mp3` | `uk/words/thank.mp3` |
| 94 | **this** | /ðɪs/ | /ðɪs/ | cái này | `us/words/this.mp3` | `uk/words/this.mp3` |
| 95 | **time** | /taɪm/ | /taɪm/ | thời gian | `us/words/time.mp3` | `uk/words/time.mp3` |
| 96 | **tour** | /tʊr/ | /tʊə/ | chuyến du lịch | `us/words/tour.mp3` | `uk/words/tour.mp3` |
| 97 | **toy** | /tɔɪ/ | /tɔɪ/ | đồ chơi | `us/words/toy.mp3` | `uk/words/toy.mp3` |
| 98 | **train** | /treɪn/ | /treɪn/ | tàu hỏa | `us/words/train.mp3` | `uk/words/train.mp3` |
| 99 | **treasure** | /ˈtreʒ.ɚ/ | /ˈtreʒ.ə/ | kho báu | `us/words/treasure.mp3` | `uk/words/treasure.mp3` |
| 100 | **very** | /ˈver.i/ | /ˈver.i/ | rất | `us/words/very.mp3` | `uk/words/very.mp3` |
| 101 | **vision** | /ˈvɪʒ.ən/ | /ˈvɪʒ.ən/ | tầm nhìn | `us/words/vision.mp3` | `uk/words/vision.mp3` |
| 102 | **watch** | /wɑːtʃ/ | /wɒtʃ/ | đồng hồ đeo tay | `us/words/watch.mp3` | `uk/words/watch.mp3` |
| 103 | **water** | /ˈwɔː.tɚ/ | /ˈwɔː.tə/ | nước | `us/words/water.mp3` | `uk/words/water.mp3` |
| 104 | **weather** | /ˈweð.ɚ/ | /ˈweð.ə/ | thời tiết | `us/words/weather.mp3` | `uk/words/weather.mp3` |
| 105 | **week** | /wiːk/ | /wiːk/ | tuần lễ | `us/words/week.mp3` | `uk/words/week.mp3` |
| 106 | **welcome** | /ˈwel.kəm/ | /ˈwel.kəm/ | chào mừng | `us/words/welcome.mp3` | `uk/words/welcome.mp3` |
| 107 | **window** | /ˈwɪn.doʊ/ | /ˈwɪn.dəʊ/ | cửa sổ | `us/words/window.mp3` | `uk/words/window.mp3` |
| 108 | **winter** | /ˈwɪn.tɚ/ | /ˈwɪn.tə/ | mùa đông | `us/words/winter.mp3` | `uk/words/winter.mp3` |
| 109 | **work** | /wɝːk/ | /wɜːk/ | làm việc | `us/words/work.mp3` | `uk/words/work.mp3` |
| 110 | **yellow** | /ˈjel.oʊ/ | /ˈjel.əʊ/ | màu vàng | `us/words/yellow.mp3` | `uk/words/yellow.mp3` |
| 111 | **yes** | /jes/ | /jes/ | vâng, có | `us/words/yes.mp3` | `uk/words/yes.mp3` |
| 112 | **young** | /jʌŋ/ | /jʌŋ/ | trẻ trung | `us/words/young.mp3` | `uk/words/young.mp3` |
| 113 | **zoo** | /zuː/ | /zuː/ | sở thú | `us/words/zoo.mp3` | `uk/words/zoo.mp3` |

### Ưu tiên 4 — 22 câu ngắn (12 Điền từ + 10 Chép chính tả = 44 file)

| # | Mã câu (Tên file) | Dạng & Cấp độ | Câu tiếng Anh cần đọc | File US | File UK |
|---:|---|---|---|---|---|
| 1 | `fb-a2-milk` | Điền từ A2 (chọn) | She drinks warm milk before school. | `us/sentences/fb-a2-milk.mp3` | `uk/sentences/fb-a2-milk.mp3` |
| 2 | `fb-a2-rain` | Điền từ A2 (chọn) | Take an umbrella in the rain today. | `us/sentences/fb-a2-rain.mp3` | `uk/sentences/fb-a2-rain.mp3` |
| 3 | `fb-a2-chair` | Điền từ A2 (chọn) | Put your bag on the chair please. | `us/sentences/fb-a2-chair.mp3` | `uk/sentences/fb-a2-chair.mp3` |
| 4 | `fb-a2-sheep` | Điền từ A2 (chọn) | We saw five white sheep on the hill. | `us/sentences/fb-a2-sheep.mp3` | `uk/sentences/fb-a2-sheep.mp3` |
| 5 | `fb-a2-water` | Điền từ A2 (chọn) | Please bring a bottle of water to class. | `us/sentences/fb-a2-water.mp3` | `uk/sentences/fb-a2-water.mp3` |
| 6 | `fb-a2-pool` | Điền từ A2 (chọn) | The kids swim in the pool every Sunday. | `us/sentences/fb-a2-pool.mp3` | `uk/sentences/fb-a2-pool.mp3` |
| 7 | `fb-b1-think` | Điền từ B1 (gõ) | Take a moment to think before you answer. | `us/sentences/fb-b1-think.mp3` | `uk/sentences/fb-b1-think.mp3` |
| 8 | `fb-b1-weather` | Điền từ B1 (gõ) | The cool weather makes our morning walk fun. | `us/sentences/fb-b1-weather.mp3` | `uk/sentences/fb-b1-weather.mp3` |
| 9 | `fb-b1-light` | Điền từ B1 (gõ) | Turn on the desk light when you read. | `us/sentences/fb-b1-light.mp3` | `uk/sentences/fb-b1-light.mp3` |
| 10 | `fb-b1-morning` | Điền từ B1 (gõ) | Birds sing outside every morning at six. | `us/sentences/fb-b1-morning.mp3` | `uk/sentences/fb-b1-morning.mp3` |
| 11 | `fb-b1-teacher` | Điền từ B1 (gõ) | Our English teacher reads stories very clearly. | `us/sentences/fb-b1-teacher.mp3` | `uk/sentences/fb-b1-teacher.mp3` |
| 12 | `fb-b1-bridge` | Điền từ B1 (gõ) | We walked across the wooden bridge together. | `us/sentences/fb-b1-bridge.mp3` | `uk/sentences/fb-b1-bridge.mp3` |
| 13 | `dt-a2-1` | Chép chính tả A2 | The green apple is sweet. | `us/sentences/dt-a2-1.mp3` | `uk/sentences/dt-a2-1.mp3` |
| 14 | `dt-a2-2` | Chép chính tả A2 | My blue book is on the desk. | `us/sentences/dt-a2-2.mp3` | `uk/sentences/dt-a2-2.mp3` |
| 15 | `dt-a2-3` | Chép chính tả A2 | It's sunny and warm today. | `us/sentences/dt-a2-3.mp3` | `uk/sentences/dt-a2-3.mp3` |
| 16 | `dt-a2-4` | Chép chính tả A2 | The little ship sails near the shore. | `us/sentences/dt-a2-4.mp3` | `uk/sentences/dt-a2-4.mp3` |
| 17 | `dt-b1-1` | Chép chính tả B1 | We're learning three new words today. | `us/sentences/dt-b1-1.mp3` | `uk/sentences/dt-b1-1.mp3` |
| 18 | `dt-b1-2` | Chép chính tả B1 | Don't forget to turn off the light. | `us/sentences/dt-b1-2.mp3` | `uk/sentences/dt-b1-2.mp3` |
| 19 | `dt-b1-3` | Chép chính tả B1 | White clouds float slowly across the sky. | `us/sentences/dt-b1-3.mp3` | `uk/sentences/dt-b1-3.mp3` |
| 20 | `dt-b1-4` | Chép chính tả B1 | Soft music helps me focus while reading. | `us/sentences/dt-b1-4.mp3` | `uk/sentences/dt-b1-4.mp3` |
| 21 | `dt-b2-1` | Chép chính tả B2 | Practicing ten minutes every morning builds strong habits. | `us/sentences/dt-b2-1.mp3` | `uk/sentences/dt-b2-1.mp3` |
| 22 | `dt-b2-2` | Chép chính tả B2 | She carefully measured the paper before folding it. | `us/sentences/dt-b2-2.mp3` | `uk/sentences/dt-b2-2.mp3` |
