# Kế hoạch Quán Bánh Mì Từ Vựng

Ngày 18/12/2026. Viết sau khi đọc code nhánh `main` (đã có Võ Đài PR 1–4). Tài liệu này chưa viết code nào. Mẫu cấu trúc theo `docs/vo-dai-ke-hoach.md`.

Cập nhật 18/12/2026 theo quyết định của Đạt:
- Bỏ hẳn phòng 1-1. Game chỉ chơi **một mình**.
- Mỗi ván cố định **12 câu**: 4 khách × 3 món.
- Thêm 3 ý tưởng gốc cho chiều sâu (chỉ là hình và hiệu ứng): thanh kiên nhẫn, bánh dày dần, màn "khách khen".
- Còn 4 PR.

Trong repo chưa có ghi chú nào về game "Quán bánh mì". Chữ "bánh mì" chỉ có trong nội dung bài học (`content/scenarios_v2.json`, `docs/listening-review.md`).

Ở trang này, "kit" nghĩa là bộ khung game đã có: `src/engine/gameKit.ts` và `src/components/games/kit/`. "Chuẩn G" là chuẩn chất lượng game G01–G17 mà Võ Đài đã theo (không có file chuẩn riêng trong `docs/`).

---

## (a) Ý tưởng chơi và phương án luật

### Ba phương án

| | Phương án | Cách chơi | Ưu | Nhược |
|---|---|---|---|---|
| **A** | **Làm bánh theo phiếu gọi món** | Khách đưa phiếu có từ (Anh hoặc Việt). Em chọn 1 trong 4 khay nguyên liệu có ghi nghĩa đúng. Đúng thì nguyên liệu được kẹp vào bánh. Mỗi khách gọi 3 món. | Dùng thẳng câu hỏi trắc nghiệm 4 lựa chọn đã có. Hợp mọi chủ đề bài (nguyên liệu chỉ là hình thưởng). Dễ hiểu với trẻ nhỏ. | Phải vẽ khách và nguyên liệu khá nhiều. |
| B | Nghe khách gọi món | Khách nói từ bằng giọng máy, em chọn nghĩa. | Luyện nghe. | Giọng đọc của trình duyệt không đều giữa các máy, iOS hay chặn âm thanh, nhiều bài chưa có tệp âm thanh. |
| C | Xếp câu gọi món | Em xếp các từ thành câu gọi món đúng thứ tự. | Luyện ngữ pháp. | Cần dạng câu hỏi mới, trái quy tắc "không viết lại bộ sinh câu hỏi". |

### Chọn phương án A

1. **Không viết bộ câu hỏi mới.** Phiếu gọi món chính là câu hỏi trắc nghiệm của phiên chơi.
2. **Hợp bài học bất kỳ.** Khay chỉ mang chữ đáp án; hình nguyên liệu (pa-tê, chả, dưa leo, rau thơm, ớt, trứng) là phần thưởng hình ảnh.
3. **Không phạt nặng, hợp trẻ nhỏ.** Sai chỉ để trống một món.
4. **Thắng thua rõ ràng** và khớp sẵn với `starsFor`.

Phương án B để dành làm tuỳ chọn "Nghe phiếu" sau này (Q10).

### Luật

| Mục | Luật |
|---|---|
| Số câu | **12 câu cố định** mỗi ván. Câu nào cũng là một "món". |
| Khách | **4 khách × 3 món**: câu 1–3 là khách 1, câu 4–6 là khách 2, và cứ thế. |
| Đúng | Nguyên liệu bay vào bánh (dưới 100 ms), khách cười, tiếng "keng". |
| Sai hoặc hết giờ | Khay rung nhẹ, hiện "Đáp án đúng: …". Món đó để trống. Không mất gì khác. |
| Khách rời quầy | Đúng 3/3: "Rất ngon!" (3 tim). 2/3: "Ngon!" (2 tim). 0–1: "Lần sau nhé!" (khách vẫn vẫy tay). |
| Chuỗi | Mốc 3/5/8 (`STREAK_MARKS`; ván 12 câu nên mốc 15 không tới): hơi nóng bốc lên, biển "Đắt khách!", đèn lồng sáng. Chỉ là hình. |
| Thắng | **Đúng ít nhất 8 trên 12 món** (≥ 60 %). Thanh "mục tiêu ca" hiện trên cùng. |
| Không đạt | Hiện "Hết ca" nhẹ nhàng, không dùng chữ "thua". |
| Câu quá nhanh | Theo `minPlausibleMs` của máy chủ: vẫn tính đúng, nhưng không có hiệu ứng chuỗi, như Võ Đài. |

### Sao (theo `starsFor`, không làm cách tính mới)

| Số món đúng / 12 | Tỉ lệ | Thắng? | Sao |
|---|---|---|---|
| 10–12 | ≥ 83 % | Có | 3 |
| 8–9 | 67–75 % | Có | 2 |
| 0–7 | ≤ 58 % | Không | 1 |

### Thời gian và độ khó theo cấp độ

Thời gian giữ nguyên toàn bộ như bản trước: dùng lại hàm `arenaSeconds` của Võ Đài (8/6/5 giây), không bao giờ dưới 5 giây.

| Cấp độ | Thời gian mỗi món | Hướng câu |
|---|---|---|
| 0–2 | 8 giây | Anh → Việt |
| 3–4 | 6 giây | Trộn hai chiều |
| 5 | 5 giây | Trộn hai chiều |

Hướng câu dùng tuỳ chọn có sẵn (`en-vi`, `vi-en`, `mixed`), không thêm loại câu mới.

### Ba ý tưởng gốc cho chiều sâu (chỉ là hình và hiệu ứng)

Đây là thiết kế gốc của TutorCraft. Cả ba **không cộng hay trừ điểm, xu hay sao**; máy chủ không cần biết tới chúng.

| Ý tưởng | Cách hiện | Không ảnh hưởng gì tới |
|---|---|---|
| **Thanh kiên nhẫn của khách** | Một thanh nhỏ trên đầu khách, chạy chậm trong suốt 3 món của khách đó (dài hơn tổng 3 đồng hồ câu). Hết thanh thì khách chỉ đổi nét mặt (ngáp, nhìn đồng hồ), vẫn chờ đủ 3 món. | Điểm, sao, thời gian mỗi câu. |
| **Bánh dày dần** | Ổ bánh của mỗi khách đầy lên theo số món đúng. Có vài kiểu nhân tự vẽ (ví dụ: nhân rau xanh, nhân chả đỏ, nhân trứng vàng), chọn theo thứ tự khách cho đa dạng. 0 món thì ổ bánh trống, vẫn gói lại. | Điểm, sao. |
| **Màn "khách khen" cuối ca** | Trước màn kết quả, khoảng 3 giây (chạm để bỏ qua): 4 khách đứng thành hàng, mỗi người một câu khen ngắn theo số tim của họ ("Bánh giòn quá!", "Mai cô ghé tiếp nhé!"). Khách 0–1 tim nói câu khích lệ. | Điểm, sao, xu. |

Khi máy bật giảm chuyển động thì thanh kiên nhẫn không nhấp nháy, bánh hiện ngay không bay, màn khen chỉ hiện chữ.

---

## (b) Câu hỏi: dùng lại cái đã có

- Câu hỏi do phiên chơi trên máy chủ tạo và chấm, như 6 game đang có (`sessionService`, `battleReducer`). Không thêm bộ sinh câu hỏi.
- Game lấy **12 câu** từ bộ câu hỏi đó. Bài có nhiều hơn 12 câu thì chọn **ngẫu nhiên 12 câu theo hạt giống (seed)** của phiên chơi, không lấy 12 câu đầu; cùng seed thì máy chủ và máy em ra cùng 12 câu. Bài có ít hơn thì xem Q4.
- Câu trắc nghiệm hiện trên 4 "khay" riêng của quán (PR 3b: chữ 16 px, mỗi khay cao ít nhất 44 px, lưới 2×2); các dạng câu khác vẫn dùng `QuestionScreen` của kit.

---

## (c) Đồ hoạ và âm thanh (G01–G17)

### Cảnh

"Xe bánh mì đầu hẻm lúc sáng sớm", tự vẽ bằng SVG, 3 lớp parallax (`ParallaxScene`):
1. xa: mái nhà, dây điện, cây me, trời hồng;
2. giữa: xe bánh mì có tủ kính, lò than nhỏ, đèn lồng;
3. gần: quầy, thớt, khay nguyên liệu, ổ bánh đang kẹp.

Tên xe tự đặt (Q3). Không dùng tên, logo, màu hay cách bày của quán bánh mì thật nào.

### Nhân vật

| Nhân vật | Vai | Tư thế (≥ 5, như G03) |
|---|---|---|
| Em (1 trong 4 nhân vật kit, đeo tạp dề) | Người bán | đứng chờ, kẹp bánh, lúng túng, đưa bánh, ăn mừng |
| 4 khách gốc mới vẽ (bà cụ, chú xe ôm, bạn học sinh, cô nhân viên) | Khách | chờ, cười, nhíu mày, sốt ruột (hết thanh kiên nhẫn), vẫy tay khen |

Khách dùng tên gọi chung, không phải người thật.

### Luồng màn (G10)

Sảnh (chọn cấp độ, nhân vật, luật 3 dòng) → mở quầy (khoảng 1 giây) → đếm "Chuẩn bị, 3, 2, 1" → bán hàng 12 món → "HẾT CA!" → màn khách khen (≈ 3 giây) → kết quả (sao, số món đúng trên 12, số khách rất vui, chuỗi dài nhất, từ sai để ôn, "Bán ca nữa").

### HUD (G12) và điện thoại (G15)

- HUD: thanh "mục tiêu ca" (8 trên 12) trên cùng, "khách 2 trên 4", huy hiệu chuỗi bên trái, nút nhạc/âm/rời quầy.
- Dọc là chính; kiểm ở bề ngang 360, 375 và 414 không tràn ngang.
- Màu cố định, tương phản ít nhất 4,5:1 ở chế độ sáng và tối; không dùng `bg-background`, `text-background`, `text-foreground`.
- Viền focus rõ, lỗi dùng `role="alert"`, phím 1–4 / A–D trên máy tính.

### Âm thanh

Tạo bằng mã qua `kitMusic` (`KitTheme` riêng: nhịp vui, tiếng gảy dây giả lập, không dùng giọng người). Hiệu ứng: "keng" khi đúng, tiếng giấy gói khi đưa bánh, "bụp" nhỏ khi sai. Chỉ bật sau lần chạm đầu, nhớ lựa chọn tắt nhạc.

### Bản quyền (G17)

Tên game, nhân vật, xe, nguyên liệu, chữ, nhạc và ba ý tưởng ở phần (a) đều là thiết kế gốc của TutorCraft. Khi làm không tham khảo, không mô tả lại và không sao chép cơ chế, tên hay hình ảnh của game nấu ăn nào của Blooket, Quizlet, Mochi, cũng như Nhai Kanji (ThocodeTV). Không chép tên, hình, biển hiệu của quán bánh mì thật.

---

## (d) Chế độ chơi

| Chế độ | Trạng thái |
|---|---|
| Một mình | **Chế độ duy nhất.** Em và mục tiêu ca, không có đối thủ. |
| Phòng 1-1 | **Bỏ**, không làm. |
| Trận lớp | Để ngỏ cho sau, chưa lên kế hoạch. Hiện máy chủ từ chối (`409`) như Võ Đài PR 3b. |

---

## (e) Chia PR

Thứ tự bắt buộc: 1 → 2 → 3 → 4. Mỗi PR để toàn bộ test cũ qua; golden test `tests/battle-state-golden.test.ts` không sửa.

| PR | Nội dung | Code chính | Test |
|---|---|---|---|
| **1** | Luật thuần + bot + test (không có giao diện) | `src/engine/banhmi.ts`: `BANH_MI_QUESTIONS = 12`, `BANH_MI_CUSTOMERS = 4`, `BANH_MI_ITEMS_PER_CUSTOMER = 3`, `BANH_MI_WIN_RIGHT = 8`; `banhMiStep`, `banhMiProgress`, `banhMiOutcome`, `banhMiStars` (bọc `starsFor`), `banhMiSeconds(level)` (gọi `arenaSeconds`). Bot = `banhMiBotPlan` lấy từ `botPlan`: **máy tự chơi thay em** theo cấp độ, chỉ dùng cho test và trang thử kit, không phải đối thủ. `battleState.ts` thêm trường tuỳ chọn `banhMi?`. | `tests/banh-mi.test.ts`, khoảng 12–15 ca: chia 4 khách × 3 món; tim 3/2/1; ranh giới thắng 7/8 trên 12; ranh giới sao 9/10 trên 12; hết giờ như sai; câu quá nhanh; bot cùng seed cùng kết quả; `BattleState` của 6 game cũ không đổi. |
| **2** | Giao diện trên trang thử kit (chưa có đường vào) | `src/components/games/banhmi/`: `BanhMiShop.tsx`, `banhMiScene.tsx`, `banhMiFigures.tsx` (người bán, 4 khách, nguyên liệu, các kiểu nhân), `banhMiWords.ts` (câu khen), `banhMiMusic.ts`, `BanhMiCardArt.tsx`. Chỉ thêm vào trang thử kit (`kitDemoEnabled`). | `tests/banh-mi-ui.test.ts` dựng tĩnh: phiếu, 4 khay, "món 1 trên 12", thanh kiên nhẫn hết chỉ đổi nét mặt, bánh dày theo số món đúng, màn khen có 4 câu, kết quả có sao, G15 (nút ≥ 44 px, không có lớp màu cấm). |
| **3** | Đăng ký game, cờ TẮT | Thêm `GameMode` (Q1), `GAME_MODES`, `GAME_FLAGS` = `false`, `PLAY_CHOICES`, `LESSON_GAME_ALIASES`, `game_guides.json`, `audioPlan` (nếu cần), nhánh trong `BattleArena` và `sessionService` (lấy 12 câu, lưu tiến độ). Bật thử trên Preview khi cờ còn tắt (Q11). | `tests/banh-mi-pr3.test.ts`: cờ tắt thì không có đường vào; cờ bật thì vào được, chấm và lưu đúng; chọn 12 câu: bài nhiều hơn 12 câu thì chọn ngẫu nhiên theo seed (cùng seed cùng bộ, khác seed khác bộ, không trùng câu, không cố định 12 câu đầu), bài ít hơn 12 câu thì lặp lại theo seed cho đủ 12. |
| **4** | Hoàn thiện | Trận lớp bị từ chối (`matchService`, `409`); Giao bài có lọc cờ (`lesson-draft`); thẻ trang chủ (`Landing` `WORLD_ART`); sửa gửi lại kết quả và `finalizeRecord`. | `tests/banh-mi-pr4.test.ts`: từ chối trận lớp; Giao bài ẩn khi cờ tắt; **test cô lập giữa các game** (7 game chạy cạnh nhau không ảnh hưởng nhau). |

---

## (f) File sẽ tạo và file dùng chung sẽ sửa

### File tạo mới

| PR | File |
|---|---|
| 1 | `src/engine/banhmi.ts`, `tests/banh-mi.test.ts` |
| 2 | `src/components/games/banhmi/*` (6 file ở trên), `tests/banh-mi-ui.test.ts` |
| 3 | `tests/banh-mi-pr3.test.ts` |
| 4 | `tests/banh-mi-pr4.test.ts` |

### File dùng chung sẽ sửa

| File | PR | Thay đổi dự kiến |
|---|---|---|
| `src/engine/battleState.ts` | 1 | Thêm trường tuỳ chọn `banhMi?` và một nhánh tính; không đổi nhánh cũ. |
| `src/engine/types.ts` | 3 | Thêm một giá trị `GameMode`. |
| `src/engine/gameModes.ts` | 3 | Thêm một mục `GAME_MODES`. |
| `src/config/gameFlags.ts` | 3 | Thêm `false` cho game mới. |
| `src/config/playChoices.ts` | 3 | Thêm một lựa chọn (chỉ hiện khi cờ bật). |
| `src/server/lessons.ts` | 3 | Thêm bí danh vào `LESSON_GAME_ALIASES`. |
| `content/game_guides.json` | 3 | Thêm hướng dẫn game mới (mỗi phần ≤ 6 dòng). |
| `src/engine/audioPlan.ts` | 3 | Chỉ nếu cần, để nhạc kit phát một mình (như Đua thuyền). |
| `src/components/BattleArena.tsx` | 3 | Thêm một nhánh chọn `BanhMiShop` (tải `dynamic`). |
| `src/server/sessionService.ts` | 3, 4 | Thêm nhánh lấy 12 câu, lưu tiến độ, `finalizeRecord` cho game mới. |
| `src/server/matchService.ts` | 4 | Thêm game mới vào danh sách từ chối trận lớp. |
| `src/components/flashcard/home-practice/lesson-draft.ts` | 4 | Lựa chọn Giao bài có lọc cờ. |
| `src/components/landing/Landing.tsx` | 4 | Thẻ thế giới (`WORLD_ORDER`, `WORLD_ART`), chỉ khi cờ bật. |
| `src/components/games/GameScenePreview.tsx` | 4 | Hình xem trước (tuỳ Q12). |

Không sửa file phòng 1-1 nào (`rooms.ts`, `roomService.ts`, `room-types.ts`, `RoomGameHost.tsx`) và không có cờ phòng riêng.

### Điều kiện an toàn (như Võ Đài)

1. **Chỉ thêm nhánh,** không sửa nhánh cũ. Dòng cũ nào buộc phải đổi (ví dụ một kiểu hợp `A | B`) thì dừng và hỏi Đạt, ghi rõ từng dòng trong báo cáo.
2. **Cờ mặc định tắt** (`GAME_FLAGS`). Tắt cờ thì mọi đường vào biến mất, máy chủ trả `bad-game`.
3. **Golden test không sửa.** Test cũ chỉ được thêm game mới vào danh sách kỳ vọng; mỗi dòng như vậy ghi rõ trong báo cáo.
4. **Không migration:** cột `game` chỉ giới hạn độ dài, danh sách game do API kiểm.
5. **Không đổi chấm điểm, chống gian lận, `scoring.ts`, `coins.ts`.** Ba ý tưởng ở phần (a) chỉ nằm ở giao diện.
6. **Không đụng 6 game đang có** (giao diện, luật, nhạc).

---

## (g) Rủi ro và cách thử

| Rủi ro | Mức | Cách giảm | Cách thử |
|---|---|---|---|
| Làm hỏng 6 game đang chạy khi đăng ký game | **Cao nhất** | Chỉ thêm nhánh, cờ tắt. | Golden test; test cô lập giữa các game (PR 4); so `BattleState` trước/sau. |
| Hiệu năng: 3 lớp parallax, khách, thanh kiên nhẫn, hơi nóng, nguyên liệu bay, bánh dày dần | Cao | `useFxLevel`/`fxBudget`, tự xuống lite dưới 45 khung hình/giây; thanh kiên nhẫn chạy bằng CSS, không render lại mỗi khung; giảm chuyển động thì tắt hạt. | Đo khung hình trên điện thoại tầm trung; video 60 giây cho Đạt. |
| G15: 4 khay + phiếu + quầy + thanh kiên nhẫn tràn ngang ở 360 px | Cao | Khay xếp lưới 2×2 trên điện thoại; chữ dài xuống dòng; thanh kiên nhẫn nằm trong khung khách. | Test tĩnh nút ≥ 44 px; chụp màn ở 360/375/414, sáng và tối. |
| Trẻ nhỏ: 5–8 giây quá gắt, chữ khó đọc, thanh kiên nhẫn làm em hoảng | Cao | Cấp 0–2 có 8 giây; sai không mất gì; hết thanh chỉ đổi nét mặt, không có tiếng báo; chữ ≥ 18 px trên phiếu. | Thử với 1–2 em lớp nhỏ trên điện thoại thật. |
| Bài ít hơn 12 câu | Vừa | Theo Q4. | Test bài 5 từ và bài 30 từ đều ra đúng 12 món; bài 30 từ: cùng seed ra cùng 12 câu, khác seed ra bộ khác, 12 câu không trùng nhau và không phải luôn là 12 câu đầu. |
| Âm thanh: iOS chặn, nhiều tiếng "keng" dồn | Vừa | Bật sau lần chạm đầu; tiếng ngắn, nhỏ. | Thử trên iPhone với chế độ im lặng bật/tắt. |
| Bản quyền / giống game hoặc quán thật | Thấp | Tên, hình, cơ chế tự làm. | Đạt duyệt hình ở PR 2. |

---

## (h) Câu hỏi cho Đạt

1. **Q1: tên trong code.** Đề xuất: `banh_mi_shop`.
2. **Q2: tên hiện cho học sinh.** Đề xuất: "Quán Bánh Mì Từ Vựng".
3. **Q3: tên xe trong cảnh.** Đề xuất: "Xe Bánh Mì Nhà Mình" (không trùng tên quán thật).
4. **Q4: bài có ít hơn 12 câu.** 12 câu = 4 khách × 3 món là cố định. Đã chốt (PR 3b): lặp lại câu đã có cho đủ 12, thứ tự lặp theo seed của phiên chơi; không ưu tiên từ em vừa sai. Bài nhiều hơn 12 câu thì chọn ngẫu nhiên 12 câu theo seed của phiên chơi (đã chốt), không lấy 12 câu đầu.
5. **Q5: thời gian mỗi món.** Đề xuất: giữ 8/6/5 giây như Võ Đài cho cả 12 món, không đổi giữa các khách.
6. **Q6: điều kiện thắng.** Đề xuất: đúng ít nhất 8 trên 12; 3 sao từ 10 trên 12 (theo `starsFor`); không đạt thì ghi "Hết ca", không ghi "thua".
7. **Q7: sai thì sao.** Đề xuất: chỉ trống món, hiện đáp án đúng, không trừ gì khác.
8. **Q8: hiệu ứng chuỗi.** Đề xuất: mốc 3/5/8 (hơi nóng, biển "Đắt khách!", đèn lồng); chỉ là hình, không cộng điểm hay xu.
9. **Q9: hướng câu theo cấp độ.** Đề xuất: cấp 0–2 Anh → Việt, cấp 3–5 trộn hai chiều.
10. **Q10: chế độ "Nghe phiếu" (phương án B).** Đề xuất: để sau, làm thành tuỳ chọn riêng khi bài có tệp âm thanh.
11. **Q11: bật thử trên Preview.** Đề xuất: tham số URL `?thu-banh-mi=1` khi cờ còn tắt, như Võ Đài.
12. **Q12: thứ tự trong danh sách game và hình xem trước.** Đề xuất: đứng sau Võ Đài ở trang chủ và Giao bài; có hình xem trước như các game khác.
13. **Q13: màn "khách khen".** Đề xuất: khoảng 3 giây, chạm để bỏ qua, luôn hiện (kể cả khi "Hết ca", với câu khích lệ).
