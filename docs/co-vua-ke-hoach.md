# Kế hoạch game thứ 9: Cờ vua

Trạng thái: **ĐÃ DUYỆT Q1–Q18 ngày 19/12/2026**, đúng theo khuyến nghị trong bảng (i). Chỉ là tài liệu, chưa có mã.

Thiết kế gốc đã duyệt 15/12 (tên, luật, gắn câu hỏi, thời gian, bốn điểm, chế độ, hình, kỹ thuật) **giữ nguyên**. Tài liệu này chỉ thêm phần khảo sát mã, cách lắp vào máy chủ, chia PR và các câu cần Đạt quyết.

Mục lục: (a) Luật và cách gắn câu hỏi · (b) Khảo sát mã hiện có · (c) Máy chủ, chấm và chống gian lận · (d) Máy đối thủ · (e) Hình, âm thanh, G01–G17 · (f) Chế độ chơi · (g) Chia PR · (h) Rủi ro · (i) Câu hỏi cho Đạt

---

## (a) Luật và cách gắn câu hỏi (đã duyệt 15/12)

### Tên và mã

- Tên hiển thị: **Cờ vua**. Mã game đề xuất: **`chess`**.
- `GameMode` trong `src/engine/types.ts` là một object hằng (`KAYAK_RUSH_3D: 'kayak_rush'`, …, `FIELD_CLAIM: 'field_claim'`). Thêm `CHESS: 'chess'` đúng kiểu này. `GAME_MODES` trong `gameModes.ts` có thêm một mục với `scenarios: BOSS_SCENARIOS` (`homework`, `in_class`) như Võ Đài, Bánh Mì và Chiếm Ô.

### Luật cờ (đủ luật quốc tế)

- Bàn 8×8 với đủ các luật sau:
  - Nhập thành hai bên.
  - Bắt tốt qua đường.
  - Phong cấp: chọn Hậu, Xe, Tượng hoặc Mã.
  - Chiếu và chiếu hết.
- Hoà trong các trường hợp:
  - Hết nước đi.
  - Lặp lại thế cờ 3 lần.
  - Luật 50 nước.
  - Không đủ quân để chiếu hết.
- Đi quân bằng bấm hoặc kéo thả.
- Trên bàn và quanh bàn:
  - Tô các ô quân đang chọn có thể đi.
  - Tô nước vừa đi.
  - Bảng quân đã bắt.
  - Danh sách nước đi bằng ký hiệu tiếng Anh (SAN).
- Nút: xin hoà, xin thua, lật bàn.

### Gắn câu hỏi vào mỗi lượt

- Đầu mỗi lượt, người chơi trả lời **một câu trắc nghiệm**. Giờ mỗi câu mặc định **5 giây**, gia sư chỉnh được.
- **Đúng** thì được đi 1 nước.
- **Sai hoặc hết giờ** thì **mất lượt đó**, không mất quân (điểm 1). Lượt chuyển sang đối phương, và họ cũng phải trả lời đúng mới được đi.
- **Đang bị chiếu mà mất lượt** (điểm 2): nếu đối phương trả lời đúng ở lượt sau thì **được bắt Vua và thắng**.
- Mỗi nước có **giới hạn nghĩ 60 giây** (điểm 4). Hết 60 giây coi như mất lượt.
- Đầu lượt, nếu bên đi không còn nước hợp lệ thì xét chiếu hết hoặc hết nước đi **trước khi hỏi câu**, không hỏi câu thừa.
- Chuỗi đúng giữ các mốc **3/5/8/15** (`STREAK_MARKS` của `gameKit.ts`), hiệu ứng như G06.
- Không có "Sao thưởng" hay thẻ từ tuỳ chọn.

### Thời gian và kết thúc

- Tối đa **30 phút** mỗi ván; gia sư đặt ngắn hơn.
- Chiếu hết, hoặc bắt Vua theo điểm 2, trước khi hết giờ thì thắng ngay.
- Hết giờ thì cộng điểm quân còn trên bàn:
  - Tốt 1, Tượng 2, Mã 3, Xe 4, Hậu 5.
  - Tốt đã phong cấp tính theo quân mới.
  - Vua không tính.
- Bên nhiều điểm hơn thắng. Bằng điểm thì so số câu đúng (điểm 3), vẫn bằng thì hoà.
- **Lưu ý:** thang điểm quân này (Tượng 2, Mã 3) là thang riêng của TutorCraft, không phải thang 3/3 quen thuộc. Thang này đã được duyệt và giữ nguyên.

### Những chỗ luật pha câu hỏi cần định nghĩa rõ (Q14 đã duyệt; cách làm là **đề xuất, chưa thử**)

Đây là suy luận của Claude: luật cờ chuẩn không có "mất lượt". Đạt đã duyệt hướng này; PR 1 phải chứng minh bằng test riêng (xem PR 1).

- **Mất lượt** là một "nước trống" (pass) trong luật.
  - Quyền bắt tốt qua đường hết hạn sau một pass.
  - Thế cờ để tính lặp 3 lần gồm cả bên được đi.
  - Pass **không** cộng vào bộ đếm 50 nước, chỉ nước đi thật mới cộng.
- **Bắt Vua chỉ có ở điểm 2.** Bên bị chiếu đã mất lượt thì danh sách nước của đối phương có thêm nước bắt Vua. Ngoài trường hợp đó, luật chuẩn vẫn cấm để Vua mình bị chiếu.

---

## (b) Khảo sát mã hiện có (chỉ đọc)

| Phần | Mã hiện có | Dùng cho Cờ vua thế nào |
|---|---|---|
| Engine 8 game | `src/engine/*.ts`. Mỗi game có một file luật thuần (`arena.ts` 241 dòng, `banhmi.ts` 260, `fieldclaim.ts` 428), tự dựng lại trạng thái từ nhật ký, bot theo seed | `src/engine/chess.ts` (luật) + `chessBot.ts` (máy), cùng kiểu thuần, không đồng hồ thật, không `Math.random` |
| Phiên máy chủ | `sessionService.ts` (1189 dòng): token 24 giờ (`SESSION_TTL_MS`), nhật ký phiên tối đa 200 mục (`MAX_LOG`); Chiếm Ô nâng lên 2400 (`FIELD_CLAIM_MAX_LOG`). Mỗi lần gọi đều phát lại nhật ký | Thêm `chessSession.ts` theo mẫu `fieldClaimSession.ts` (163 dòng). Nhật ký có hành động mới `move` |
| Câu hỏi | `fieldClaimQuestionSet` lấy câu dần theo seed (số câu đã trả lời + 3), câu lặp có id mới (`REVIEW_ID_STEP`) | Dùng lại y hệt: mỗi lượt một câu, ván dài vẫn đủ câu |
| Chống bấm bừa | `fieldClaimVerdict` (PR 3b): tính theo tỉ lệ và cửa sổ trượt cho trận dài | Dùng lại cho Cờ vua (ván cũng dài tới 30 phút) |
| Cờ game | `gameFlags.ts`: `GAME_FLAGS`, `isGameOn`, `withPlayableGame`, chơi thử `?thu-…=1` | Thêm `chess: false` và `?thu-co-vua=1` |
| Chơi một mình từ Bài | `soloLesson.ts` (`SOLO_GAMES`, trận ẩn của Bài), `solo-types.ts` (`SOLO_GAME_IDS`, `SOLO_GAME_LABELS`), `SoloPlayView` | Chỉ cần thêm `chess` vào hai danh sách + nhãn; ghi kết quả vào `lesson_attempts` có sẵn |
| Phòng 1-1 | `roomService.ts` (505 dòng), `rooms.ts`: 10 câu × 15 giây, `ROOM_GAMES = ['tug_of_war','kayak_rush']` + `word_arena`; `RoomGameHost`, `useRoomMatch` | Không hợp với ván cờ (nước đi theo lượt, 30 phút). Để PR riêng sau (như Chiếm Ô PR 4) |
| Bộ kit | `gameKit.ts`: màn `lobby → matching → countdown → play → ko → result`, `STREAK_MARKS`, `KO_SLOW_MS = 500`, `starsFor`, `formatClock`; 4 nhân vật trong `kit/fight/heroes` (Kiếm Chàm, Thương Đỏ, Cung Xanh, Quyền Vàng) | Dùng luồng màn, đồng hồ, sao, chuỗi đúng; ảnh nhân vật cho hai thanh người chơi |
| Cấp độ | `DifficultyLevel = 0…5` (`levels.ts`, mặc định 3) | Ánh xạ sang 5 mức máy (Q6) |
| Giao bài | `lesson-draft.ts` (`LESSON_GAME_OPTIONS`, ô số phút Chiếm Ô `fieldMinutes`), `lessons.ts` (`LESSON_GAME_ALIASES`) | Thêm lựa chọn Cờ vua + số phút + giây mỗi câu (Q11) |
| G15 | Đã có quy tắc 44px, chữ 16px trong ô nhập, tương phản 4.5:1, không `bg-background`; test đọc mã nguồn như `solo-button.test.ts` | Bàn 8×8 ở 360px: ô ≥ 44px nghĩa là bàn ≥ 352px (xem (e)) |

**Không cần migration** cho các phần trên. Ván cờ chạy trong nhật ký `battle_sessions` có sẵn. Kết quả trận lớp ghi `battle_results`; kết quả chơi một mình ghi `lesson_attempts` nguồn `'solo'` (đã có từ S1).

---

## (c) Máy chủ, chấm và chống gian lận

### Đề xuất: máy chủ chấm cả câu hỏi lẫn nước đi (Q1)

- Máy em chỉ gửi: đáp án câu hỏi; nước đi dạng UCI (`e2e4`, `e7e8q`); xin hoà / xin thua.
- Máy chủ phát lại nhật ký bằng chính `chess.ts` (một nguồn luật cho cả máy em và máy chủ), kiểm nước hợp lệ, tính chiếu hết, hoà, điểm quân, đồng hồ và nước của máy đối thủ.
- Lý do: nếu chỉ chấm câu hỏi thì máy em tự báo kết quả ván, nên sửa được thắng thua bằng DevTools. Luật thuần đã có thì chạy ở máy chủ cũng không tốn thêm công.
- Chi phí: phát lại khoảng 300 nửa nước với sinh nước hợp lệ chỉ tốn vài mili-giây. Phần nặng là máy đối thủ (xem (d)).

### Nhật ký và FEN (Q3)

- Nhật ký phiên ghi:
  - mục `ready`: câu được phát;
  - mục `answer`;
  - mục mới `move` (`{ t:'move', uci }`).
- Nước của máy và câu máy "trả lời" **không ghi**: chúng tính lại được theo seed.
- **FEN không lưu.** Máy chủ tính FEN khi dựng lại và gửi kèm trong `view` cho máy em vẽ bàn.
- Giới hạn nhật ký riêng cho Cờ vua: đề xuất **1600 mục**.
  - Mỗi lượt của em có tối đa 3 mục (phát câu, trả lời, nước đi).
  - Ván 30 phút thực tế dưới 250 lượt của em.
  - Vượt giới hạn thì kết thúc ván theo luật hết giờ (đếm điểm quân).

### Đồng hồ (Q2)

- Đồng hồ ván do máy chủ giữ, như Chiếm Ô: bắt đầu ở câu đầu tiên được phát.
- Mỗi lượt có hai đồng hồ:
  - giờ câu hỏi (5 giây hoặc theo gia sư);
  - 60 giây để đi.
- Quá hạn thì lần gọi kế tiếp của máy em, hoặc lần chốt, ghi "mất lượt".
- Phiên và token sống 24 giờ, đủ cho ván 30 phút cộng sảnh.

### Chống bấm bừa

- Dùng `fieldClaimVerdict` (tỉ lệ và cửa sổ trượt) cho phần câu hỏi.
- Không cần luật mới cho nước đi: nước sai luật thì máy chủ từ chối (409), không tính.
- **Sửa Q3 (ĐÃ DUYỆT 20/12):**
  - Vấn đề: bộ nhớ đệm nước máy chỉ sống trong một lần chạy của máy chủ. Vì vậy mỗi lần gọi, khi phát lại nhật ký, máy chủ có thể phải tính lại mọi nước máy (khoảng vài chục ms mỗi nước trên Vercel).
  - Đề xuất: máy chủ tự ghi nước máy vào nhật ký. Mục mới này do máy chủ ghi, học sinh không giả mạo được. Nhật ký vẫn dưới 1600 mục.
  - Đã duyệt 20/12: máy chủ ghi nước máy bằng mục riêng `{t:'bot'}` (xem "Quyết định PR 4" dưới đây).

### Quyết định PR 4 (Đạt duyệt 20/12/2026)

1. Máy chủ ghi nước của máy vào nhật ký bằng mục riêng `{t:'bot'}`: tối đa 4 mục mỗi vòng (phát câu, trả lời, nước đi, nước máy).
2. `MAX_LOG` của Cờ vua = **1600** (`CHESS_MAX_LOG`). Không còn chỗ cho trọn một vòng thì kết thúc ván theo luật hết giờ (điểm quân, rồi số câu đúng).
3. `chessSession.ts` tự phát lại bàn cờ bằng `chess.ts`; `battleState` chỉ lo câu hỏi và tín hiệu kết thúc (ít đụng file chung).
4. Thời gian máy "đang nghĩ…" 1,4 giây (Q16) **không** trừ vào đồng hồ ván 30 phút.
5. Q8 ở máy chủ: quá 60 giây khi đang chọn quân phong cấp thì lấy Hậu. Máy chủ nhận nước phong cấp thiếu chữ quân là Hậu; phần tự chọn ở máy em làm ở PR 4c.
6. Mỗi lần gửi nước đi kèm số thứ tự nước. Gửi trùng (số cũ) thì trả lại trạng thái hiện tại, không báo lỗi.
7. Chơi thử `?thu-co-vua=1`: 10 phút, máy mức 2.
8. Điểm và sao: đề xuất ở PR 4b (xem "Điểm và sao" dưới đây, **CHỜ ĐẠT DUYỆT trước khi merge**).

### PR 4b: phiên chơi trên máy chủ (đã làm 20/12, cờ vẫn TẮT)

- **Nhật ký một vòng:** `ready` (phát câu) → `answer` → `move` (`{t:'move', ply, uci}`; `uci: null` = quá 60 giây, máy chủ ghi) → `bot` (`{t:'bot', uci}`; `uci: null` = máy trả lời sai, mất lượt). Thêm `draw` (máy nhận hoà) và `resign`.
- **Phát lại:** `chessSession.ts` (`chessReplay`) dựng bàn từ nhật ký bằng `chess.ts`; mọi nước, cả nước của máy, đều được kiểm. Nước máy sai luật hoặc không khớp câu trả lời của máy (tính lại theo seed) thì bị bỏ, đánh dấu `tampered`, đi lại như máy chủ sẽ đi. `battleState` chỉ thêm thời gian câu và tín hiệu kết thúc (`ctx.chess.over`).
- **Đồng hồ:** câu 5 giây + 2,5 giây bù mạng; nước 60 giây + 2,5 giây (quá hạn: lần gọi kế tiếp ghi mất lượt và lượt máy); ván 30 phút (thử: 10) tính từ câu đầu, trừ 1,4 giây mỗi lượt máy.
- **Gửi trùng:** số `ply` cũ thì trả lại bàn hiện tại, không ghi gì; số sai, nước sai luật, chưa tới lượt đi = 409.
- **Chống bấm bừa:** dùng `fieldClaimVerdict` (tỉ lệ và cửa sổ trượt) như kế hoạch.
- **Route mới:** `POST /api/session/move` (`action: move | draw | resign`). Câu hỏi vẫn qua `/api/session/ready` và `/api/session/answer`.
- **Cờ TẮT:** trận lưu với Cờ vua tải lên thành trận thường (`withPlayableGame`); phiên Cờ vua chỉ mở qua `tryChess` (chơi thử). Nhánh "trận của chính Cờ vua" chỉ chạy khi cờ BẬT.

### Tốc độ máy chủ (PR tốc độ, 20/12, Đạt duyệt cách 1 và 2)

Đo trên máy cục bộ (`tests/chess-perf.test.ts`), Vercel ước chậm hơn ×3,4. Nhật ký thử là một ván hợp lệ dài 1345 mục (ván dựng sẵn hết nước trước 1600); số "1600 mục" quy đổi theo tỉ lệ. Mỗi lần đọc lấy bản sao mới của nhật ký, như khi đọc từ cơ sở dữ liệu.

| Phép đo | Trước (cục bộ / Vercel) | Sau (cục bộ / Vercel) | Ngưỡng Vercel |
|---|---|---|---|
| Đọc phiên, 1345 mục | 39,2 / 133,4 ms | ≈ 17,3 / 58,8 ms | — |
| Đọc phiên, quy đổi 1600 mục | ≈ 47 / ≈ 160 ms | ≈ 20,6 / ≈ 70 ms (69–75) | < 100 ms |
| Một nước, máy mức 5 | 99,9 / 339,7 ms | ≈ 22 / ≈ 74 ms | < 300 ms |

- **Cách 1, phát lại bàn cờ MỘT lần mỗi lần gọi:** `chessReplay` nhớ vài bàn vừa phát lại (theo đúng các mục nhật ký). Nhật ký dài thêm (nước của em, nước của máy) thì đi tiếp từ bàn đã có, không phát lại từ đầu. Không sửa `sessionService.ts`.
- **Cách 2, bước phát lại nhẹ hơn:** mỗi thế cờ chỉ sinh nước hợp lệ một lần (dùng cho tìm nước, kiểm luật và xét kết thúc theo đúng thứ tự `gameStatus`). SAN không tính khi phát lại, chỉ tính khi gửi danh sách nước cho máy em (`chessViewOf`), mỗi nước một lần.
- **Khi chạy cả `npm test`:** các file test chạy song song làm chậm phép đo (đọc lên ≈ 105 ms). Test đo lại trên phiên mới sau 1 giây, tối đa 20 lần; ngưỡng không đổi. Bộ nhớ đệm của máy được xoá trước mỗi lần đo, như máy chủ mới khởi động.
- **Sàn còn lại:** bàn cờ ≈ 11 ms cho 650 nửa nước. Khoảng một nửa là `applyMove`/`applyPass` tự sinh lại nước hợp lệ bên trong `chess.ts` (không sửa).
- **Kết quả phát lại giống hệt trước:** đã so bản cũ và bản mới trên 11 438 độ dài nhật ký (có nước giả mạo, hết giờ, nhiều kiểu kết thúc). Test golden Cờ vua và `battle-state-golden` giữ nguyên.

### PR 4c: giao diện nối máy chủ (20/12, cờ vẫn TẮT)

- **Chơi thử:** `http://localhost:3000/?thu-co-vua=1` hiện thẻ Cờ vua trên trang chủ. Nút trên thẻ mở `/student/demo?thu-co-vua=1`: trận demo chơi thành Cờ vua cho riêng phiên đó (10 phút, máy mức 2), phiên ở máy chủ.
- **Hai nguồn:**
  - `ChessMatch.tsx` giữ nguyên, chạy ván trên máy em cho trang thử kit.
  - `ChessServerMatch.tsx` dùng đúng bàn, thanh người chơi, khung câu và bảng bên, nhưng mọi lượt đều qua `/api/session` và `/api/session/move`.
  - Phần logic thuần nằm ở `chessServerPlay.ts`, có test.
- **Một lượt:**
  - Câu hỏi 5 giây. Hết giờ mà em chưa bấm thì máy em gửi đáp án −1, máy chủ ghi mất lượt.
  - Đúng thì được đi một nước trong 60 giây. Hết giờ im lặng thì sau 60 + 2,9 giây máy em gọi `ready`: máy chủ ghi mất lượt, lượt của máy, rồi phát câu kế.
  - Lượt của máy về cùng câu trả lời và hiện theo nhịp: "đang nghĩ…" 1,4 giây, rồi đúng/sai 0,8 giây, rồi nước đi. Đồng hồ ván dừng trong lúc đó.
- **Phong cấp:** hết 60 giây khi khung chọn quân đang mở thì máy em gửi nước không có chữ quân, máy chủ lấy Hậu.
- **Tải lại trang:** phiên lưu ở `tc:chess-session:<trận>:<biến thể>`. Một lần đọc dựng lại cả bàn từ danh sách nước, không chạy hiệu ứng.
- **Trùng lặp và 2 tab:**
  - Mỗi nước gửi kèm `ply`. Gửi trùng thì nhận lại bàn hiện tại.
  - Sai `ply` (409) thì đọc lại phiên, không báo lỗi đỏ. Mất mạng thì thử lại sau 2 giây.
- **Thẻ kết quả:** sao do máy chủ tính (`starsFor`), hiện 1–3 sao, số câu đúng, điểm quân.
- **Giao bài:** thêm `covua` vào `PLAY_CHOICES`. `playChoicesOn` lọc cờ nên khi cờ TẮT không hiện; Đạt duyệt sửa 1 dòng `PlayChoiceId`.
- **Tốc độ đo lại** (chạy riêng, ×3,4): đọc phiên 1345 mục 16,6 / 56,4 ms; quy đổi 1600 mục ≈ 67 ms Vercel; một nước máy mức 5 21,5 / 73,1 ms. Vẫn dưới ngưỡng 100 / 300 ms.

### Điểm và sao (ĐỀ XUẤT, CHỜ ĐẠT DUYỆT)

Theo đúng cách Cắm Cờ Đồng Làng và bộ kit (`starsFor` trong `gameKit.ts`):

| Kết quả | Sao |
|---|---|
| Thắng và đúng ≥ 80 % câu | 3 |
| Thắng (đúng < 80 %), **hoặc** hoà/thua mà đúng ≥ 60 % | 2 |
| Còn lại | 1 |

- Hoà tính như "không thắng" (giống Chiếm Ô).
- `battle_results` ghi như mọi game: điểm (`scoreBattle`) chỉ tính trên các câu đã trả lời; `boss_defeated` = thắng ván.
- Phần riêng của Cờ vua (`ChessOutcome`: kết quả, cách kết thúc, số câu đúng của em và của máy, số nửa nước, số nước thật, điểm quân, số phút, mức máy) nằm trong cột `result` của phiên, **không cần migration**.

Chia PR 4 làm 3 bước: **4a** đăng ký game, cờ TẮT (đã làm); **4b** phiên trên máy chủ (`session.ts`, `battleState.ts`, `sessionService.ts`, route `move`, `sessionApi.ts`); **4c** giao diện nối máy chủ (`BattleArena.tsx`, `Landing.tsx`, `playChoices.ts`, `CoVuaTryCard.tsx`).

---

## (d) Máy đối thủ (tự viết, không dùng thư viện GPL)

- **Tìm nước:** alpha-beta + quiescence (chỉ xét nước bắt quân), sắp nước theo MVV-LVA, bảng điểm theo vị trí tự soạn.
  - Không dùng Stockfish, chess.js (BSD-2 nhưng ta tự viết theo thiết kế), hay bảng PST sao chép từ nguồn có giấy phép.
  - Nếu muốn dùng thư viện nào thì kiểm giấy phép trước và hỏi Đạt.
- **Tất định:** giới hạn theo **số nút**, không theo thời gian, để máy chủ phát lại luôn ra cùng một nước. Cùng thế cờ và cùng seed thì cùng nước. Thêm độ ngẫu nhiên theo seed cho mức thấp, để máy không đi y hệt mọi ván.
- **5 mức** (đề xuất; Q6 về cách ánh xạ cấp độ):

| Mức | Độ sâu / nút | Lỗi cố ý | Tỉ lệ máy trả lời đúng |
|---|---|---|---|
| 1 | 1 nước, 1 000 nút | thường đi nước ngẫu nhiên hợp lệ (40 %) | 50 % |
| 2 | 2 nước, 3 000 nút | 20 % | 60 % |
| 3 | 3 nước + quiescence, 6 000 nút | 10 % | 70 % |
| 4 | 4 nước, 12 000 nút | 3 % | 80 % |
| 5 | tối đa 5 nước, 25 000 nút | 0 % | 90 % |

Ngân sách nút **cuối cùng** (PR 2, 20/12/2026) đã thay số cũ trong kế hoạch: mức 4 ~20 nghìn và mức 5 ~60 nghìn nút. Lý do: ở 60 nghìn nút, mức 5 vượt cổng 300 ms.

- **Thời gian chạy:** mức 5 phải dưới khoảng 300 ms trên máy chủ. Đây là **cổng nghiệm thu của PR 2** (xem PR 2). **Đã đạt** với ngân sách nút cuối cùng ở trên (mức 5: 25 000 nút): trên Vercel Preview, mức 5 chậm nhất 104 ms.
- **Lưu tạm nước của máy (đề xuất):** khoá = seed phiên + số nửa nước + FEN. Khi máy chủ phát lại nhật ký, nước máy đã tính được lấy lại thay vì tìm lại. Kết quả vẫn tất định, vì đệm chỉ lưu đúng cái hàm tìm nước sẽ trả về.
- Câu trả lời của máy theo xác suất của mức, rút theo seed của phiên (như `botPlan` của các game khác).

---

## (e) Hình, âm thanh, G01–G17

- **Bàn:**
  - Hai tông cổ điển (ô sáng / ô tối tự chọn màu, tương phản đủ để thấy quân).
  - Viền gỗ với hoa văn trống đồng vẽ bằng SVG.
  - Nền "sân đình làng" nhiều lớp.
  - Cảnh vẽ bằng mã trong `src/components/games/chess/`, **không** import từ `_canh-viet-nam/`.
- **Quân:**
  - Kiểu Staunton **vẽ gốc bằng SVG**, rõ ràng là ưu tiên số một.
  - Không dùng bộ quân của Chess.com, Lichess hay bất kỳ bộ có bản quyền nào (G17).
  - 6 loại × 2 màu, có viền tối để quân trắng vẫn rõ trên ô sáng.
- **Hai thanh người chơi** (trên và dưới bàn): ảnh nhân vật, đồng hồ, quân đã bắt, 5 trạng thái phản ứng nhỏ (chờ, nghĩ, vui, buồn, thắng). Lấy từ 4 nhân vật của kit (Q7).
- **Hiệu ứng tiết chế:**
  - Tia mực nhỏ khi bắt quân.
  - Chữ **CHIẾU HẾT** to, làm chậm 0,5 giây (`KO_SLOW_MS`), Vua ngã.
  - Có chế độ "giảm chuyển động".
- **Khung câu hỏi** ở dưới (G11). Lúc đang trả lời thì bàn mờ nhẹ, không cho đi quân.
- **G15:**
  - Ô cờ ≥ 44px ở màn 360px: bàn 8 × 44 = 352px, chỉ còn 4px mỗi bên. Viền gỗ phải co lại ở màn hẹp, hoặc bàn tràn sát mép.
  - Hai thanh người chơi và danh sách nước đi gọn lại hoặc gập ở màn hẹp.
  - Không tràn ngang ở 360/375/414; tương phản ≥ 4.5:1 ở sáng và tối.
- **Cổng nghiệm thu G15 cho bàn ở 360px** (PR 3, nhắc lại ở PR 5): xem mục "Cổng nghiệm thu G15" ở PR 3.
- **G03/G04/G15 (lệch chuẩn có chủ đích, ghi rõ):**
  - G03 "≥ 4 nhân vật × 5 trạng thái": nhân vật chỉ ở hai thanh người chơi; quân cờ không phải nhân vật.
  - G04 "camera thấp + rung/zoom": bàn cờ nhìn từ trên xuống để đọc thế cờ rõ. Chỉ rung hoặc zoom rất nhẹ khi chiếu hết.
  - G15 "lề an toàn quanh khung chơi": ở màn 360px bàn 352px chỉ còn 4px mỗi bên, nên viền gỗ mỏng hoặc bỏ ở màn hẹp. Ô cờ vẫn ≥ 44px, ưu tiên hơn viền.
- **Nhạc:** sáo và đàn bầu tổng hợp bằng mã (Web Audio, kiểu `fieldClaimMusic.ts`), có nút tắt; tiếng gõ quân nhẹ.
- Không sao chép giao diện, tên hay nhân vật của Chess.com, Lichess, Quizlet, Blooket, Mochi.

---

## (f) Chế độ chơi

| Chế độ | Khi nào | Ghi chú |
|---|---|---|
| **Một mình đấu máy** (5 mức) | **Làm trước** (PR 1–5) | Vào qua "Chơi một mình từ Bài" (S1–S3 đã có) và `?thu-co-vua=1` |
| Hai học sinh qua phòng 1-1 | PR sau (PR 6) | Hạ tầng phòng hiện chỉ cho 10 câu × 15 giây; cần chế độ lượt riêng |
| Hai người chung máy, giải đấu lớp | Đợt sau | Ngoài phạm vi |
| Trận lớp | Không có ở bản đầu | Trả 409 `co-vua-no-class` như Chiếm Ô |

---

## (g) Chia PR

Mỗi PR liệt kê **file dùng chung** cần Đạt cấp quyền riêng. File riêng của game (`src/engine/chess*.ts`, `src/components/games/chess/*`, `src/server/chessSession.ts`, test mới) không cần hỏi.

### PR docs (PR này)

`docs/co-vua-ke-hoach.md`. Không có mã.

### PR 1: luật thuần + perft (không giao diện)

- **File riêng:** `src/engine/chess.ts`.
  - Biểu diễn bàn (mảng 0x88 hoặc 64 ô), sinh nước hợp lệ, đi/huỷ nước.
  - FEN đọc/ghi; SAN; nhập thành, bắt tốt qua đường, phong cấp; chiếu, chiếu hết.
  - Hoà: hết nước, lặp 3 lần, 50 nước, thiếu quân.
  - Pass (mất lượt), bắt Vua theo điểm 2, điểm quân khi hết giờ.
- **Test:** `tests/chess-rules.test.ts`.
  - Perft thế ban đầu độ sâu 1–4: **20, 400, 8902, 197281**.
  - Perft Kiwipete độ sâu 1–3: **48, 2039, 97862**.
  - Thêm vài thế perft chuẩn khác cho phong cấp, bắt tốt qua đường và chiếu.
  - Các ca riêng: lặp 3 lần, 50 nước, thiếu quân, pass, bắt Vua, điểm quân.
  - **BẮT BUỘC (Q14), mỗi ca một test riêng.** Cách làm là đề xuất, chưa thử; nếu test lộ ra mâu thuẫn thì dừng và hỏi Đạt:
    1. **Mất lượt lúc đang bị chiếu:** bên bị chiếu trả lời sai → lượt chuyển sang đối phương; Vua vẫn bị chiếu; ván chưa kết thúc.
    2. **Bắt Vua theo điểm 2:** ngay sau (1), đối phương trả lời đúng → nước bắt Vua có trong danh sách nước, đi nước đó thì thắng. Ngoài tình huống này không bao giờ có nước bắt Vua, và nước để Vua mình bị chiếu vẫn bị cấm.
    3. **Bắt tốt qua đường sau lượt bị mất:** tốt vừa đi 2 ô, bên kia mất lượt → quyền bắt tốt qua đường hết hạn, lượt sau không còn nước đó.
    4. **Luật 50 nước với nước trống:** pass không cộng vào bộ đếm, nên 100 nửa nước thật không bắt/không đi tốt mới hoà; pass xen giữa không làm hoà sớm.
    5. Thêm: lặp 3 lần chỉ tính thế sau nước đi thật, thế sau mất lượt không đếm (Đạt duyệt 20/12). Hai bên mất lượt liên tiếp nhiều lần không làm hoà; lặp thật bằng nước đi thật vẫn hoà đúng lúc.
  - Perft độ sâu 4 phải chạy dưới vài giây; nếu chậm thì đánh dấu test chậm.
- **File dùng chung:** không có.
- **Rủi ro:** thấp (không chạm game khác). **Ước tính: 1,5–2 ngày.**

### PR 2: máy đối thủ

- **File riêng:** `src/engine/chessBot.ts` (tìm nước, 5 mức, seed, ngân sách nút, xác suất trả lời).
- **Test:** `tests/chess-bot.test.ts`.
  - Tất định (cùng seed ra cùng nước).
  - Thấy được chiếu hết 1 nước ở mức 3 trở lên, không bỏ Hậu ở mức 4 trở lên.
  - Đo thời gian mức 5.
  - Tỉ lệ trả lời đúng theo mức.
- **Cổng nghiệm thu PR 2 (bắt buộc, không qua thì không merge):**
  - **Đo thật**, không ước lượng: mức 5 tìm một nước **dưới khoảng 300 ms**, trên máy cục bộ **và** trên Vercel Preview (một route hoặc trang đo tạm, chỉ ở Preview, gỡ trước khi merge). Báo cáo số trung bình và số chậm nhất trên một bộ thế cờ cố định (khai cuộc, trung cuộc, tàn cuộc).
  - Có lưu tạm nước của máy (khoá seed + số nửa nước + FEN). Đo cả lần đầu (chưa có đệm) và lần phát lại (có đệm).
  - Nếu vượt ngưỡng thì giảm độ sâu, hoặc dùng giới hạn số thế cờ xét (ngân sách nút) thấp hơn, cho tới khi đạt. Ghi lại con số cuối vào tài liệu. Không đổi sang giới hạn theo thời gian, vì phải tất định.
- **Kết quả cổng nghiệm thu: ĐẠT.** Đo trên Vercel Preview ngày 20/12/2026, sau khi viết lại phần tìm kiếm (nhanh hơn khoảng 10 lần):
  - Mức 5, trung bình / chậm nhất: khai cuộc 74 / 104 ms; trung cuộc 33 / 47 ms; tàn cuộc 8 / 14 ms.
  - Lần lấy từ đệm: dưới 1 ms.
  - Trước khi tối ưu: khai cuộc 545 / 658 ms, không đạt.
  - Ngân sách nút cuối cùng: mức 1–5 lần lượt 1 000 / 3 000 / 6 000 / 12 000 / 25 000 nút.
  - Route đo tạm `app/api/dev-chess-bench` đã gỡ.
- **File dùng chung:** không có. **Ước tính: 1–1,5 ngày.**

### PR 3: giao diện trên `/game-kit-demo`

- **File riêng:** `src/components/games/chess/*`:
  - bàn, quân SVG Staunton tự vẽ, bấm và kéo thả;
  - tô nước, bảng quân bắt, danh sách SAN, chọn quân khi phong cấp;
  - hai thanh người chơi, khung câu hỏi, đồng hồ;
  - cảnh sân đình, nhạc, hiệu ứng.
  - Chạy với luật và máy thật trên máy em (chưa qua máy chủ).
- **File dùng chung:** `app/game-kit-demo` (thêm mục, add-only), như PR 2 của Chiếm Ô.
- **Cổng nghiệm thu G15 (bắt buộc):**
  - Ở 360px: bàn **352px** (8 ô × 44px), không tràn ngang. Viền gỗ **mỏng** (≤ 4px mỗi bên) hoặc **bỏ** ở màn hẹp; viền đầy đủ chỉ từ 375px trở lên nếu còn chỗ.
  - Ở 375/414px: ô ≥ 44px, không tràn ngang.
  - Mọi nút (xin hoà, xin thua, lật bàn, chọn quân phong cấp, đáp án) cao ≥ 44px. Chữ ô nhập (nếu có) 16px. Tương phản ≥ 4.5:1 ở OS sáng và tối, kể cả ký hiệu ô (a–h, 1–8) trên ô sáng/tối. Không dùng `bg-background`/`text-background`/`text-foreground`.
  - Hai thanh người chơi và danh sách nước đi gập lại ở 360px.
  - Test đọc mã nguồn cho các quy tắc trên (theo mẫu `tests/solo-button.test.ts`), cộng ảnh chụp thật 360/375/414 sáng/tối gửi Đạt.
  - Các chỗ lệch chuẩn có chủ đích (G03, G04, G15) ghi ở mục (e); Đạt duyệt khi xem ảnh.
- **Việc Đạt tự làm:** duyệt hình quân, bàn và cảnh; đo G15 360/375/414 sáng/tối; xem video 60 s.
- **Ước tính: 2–3 ngày** (vẽ 12 quân SVG + bàn + cảnh tốn nhiều nhất).

### PR 4: đăng ký game sau cờ TẮT, chạy trên máy chủ

- **File riêng:**
  - `src/server/chessSession.ts`: dựng câu, đồng hồ, `MAX_LOG` riêng, chấm nước, chốt ván.
  - `CoVuaTryCard.tsx`.
  - `tests/chess-session.test.ts`.
- **File dùng chung (cần quyền, add-only):**
  - `src/engine/types.ts` (`CHESS`, `chessMinutes?` giống `fieldMinutes?`), `gameModes.ts`, `battleState.ts` (hành động `CHESS_MOVE`), `session.ts`.
  - `src/config/gameFlags.ts` (`chess: false`, `?thu-co-vua=1`), `playChoices.ts`.
  - `src/server/sessionService.ts` (nhánh `chess`: hành động `move`, chốt, nhật ký).
  - `app/api/session/answer/route.ts` hoặc route mới `app/api/session/move/route.ts` (đề xuất route mới, đỡ đụng route cũ).
  - `src/server/matchService.ts` (409 `co-vua-no-class`).
  - `src/client/sessionApi.ts` (`move`), `BattleArena.tsx` (nhánh vẽ Cờ vua).
  - `audioPlan.ts`, `game_guides.json`, `Landing.tsx` (thẻ thử sau `WORLDS_ON`, như Chiếm Ô).
- **Test bắt buộc:**
  - `tests/battle-state-golden.test.ts` **không sửa** và phải qua; thêm golden riêng của Cờ vua (một ván phát lại ra đúng FEN cuối).
  - Test cô lập: phiên Cờ vua chạy xen kẽ với từng game trong 8 game kia, kết quả của chúng giống hệt khi chạy một mình (mẫu PR 3b Chiếm Ô).
  - Test cũ chỉ được thêm `chess` vào danh sách kỳ vọng; liệt kê từng dòng.
- **Rủi ro:** cao nhất (chạm `sessionService` và `BattleArena`). **Ước tính: 2 ngày.**

### PR 5: hoàn thiện (Giao bài, Chơi một mình, ván bỏ dở)

- **File dùng chung (cần quyền, add-only):**
  - `lessons.ts` (`LESSON_GAME_ALIASES`: `covua → chess`).
  - `lesson-draft.ts` + `AssignLessonView.tsx` (số phút, giây mỗi câu, mức máy).
  - `soloLesson.ts` + `solo-types.ts` (thêm `chess` vào `SOLO_GAMES` / `SOLO_GAME_IDS` / nhãn).
  - `attempt-sources.ts` (tên game trong báo cáo).
  - Ván bỏ dở theo cách S4 đã chọn (Q9).
- **Ước tính: 1 ngày.**

### PR 6 (tuỳ chọn, sau): phòng 1-1

- `roomService.ts`, `rooms.ts`, `RoomGameHost`/host mới, `useRoomMatch`; có thể cần migration (Đạt chạy). Ước tính riêng khi tới.

**Tổng PR 1–5: khoảng 8–10 ngày Claude Code**, khớp ước tính cũ 8–10 ngày. Chia nhỏ để mỗi PR qua được Vercel và để Đạt duyệt hình ở PR 3 trước khi đụng máy chủ. **Khoảng 60–80 ca test mới**, phần lớn ở PR 1.

---

## (h) Rủi ro

| Rủi ro | Mức | Cách giảm | Cách thử |
|---|---|---|---|
| Luật sai ở ca hiếm (nhập thành qua ô bị chiếu, bắt tốt qua đường để lộ Vua) | Trung bình | Perft chuẩn (thế ban đầu, Kiwipete và vài thế khác) | Perft khớp số chuẩn |
| Máy đối thủ chậm trên máy chủ (mỗi lượt máy phải tìm nước khi phát lại) | Cao → **đã xử lý** (PR 2) | Ngân sách nút cố định (mức 5: 25 000 nút); viết lại tìm kiếm nhanh hơn khoảng 10 lần; lưu tạm nước máy (seed + số nửa nước + FEN) | **Đã đạt cổng PR 2** trên Vercel Preview 20/12/2026: mức 5 chậm nhất 104 ms (khai cuộc), 47 ms (trung cuộc), 14 ms (tàn cuộc); có đệm dưới 1 ms |
| Phát lại toàn bộ ván mỗi lần gọi (ván dài) | Trung bình | Nhật ký chỉ ghi nước của em; nước máy tính lại có đệm | Test 250 lượt dưới 1 giây |
| Đụng hành vi game cũ | Cao | Add-only, cờ TẮT, golden không sửa, test chạy xen kẽ | Như PR 3b Chiếm Ô |
| Bàn 8×8 ở 360px (G15) | Trung bình | Viền co lại, bàn ≥ 352px, chữ ký hiệu ô nhỏ trong ô | Đo thật 360/375/414 |
| Trẻ nhỏ không hiểu ký hiệu SAN | Thấp | Kèm hình quân nhỏ trước ký hiệu (Q5) | Đạt thử với học sinh |
| Bản quyền hình quân / nhạc | Thấp | Tự vẽ SVG, nhạc tổng hợp bằng mã, ghi nguồn (G17) | Đạt duyệt ở PR 3 |
| Ván bỏ dở 30 phút không có kết quả | Trung bình | Dùng cách đã chọn cho S4 | Test chốt muộn |

**Việc làm sau:** `chessBot.ts` và `chess.ts` đang có hai bản sinh nước. Nếu hai bản lệch nhau, test perft so sánh sẽ báo ngay. Nên cân nhắc cho `chess.ts` xuất hàm đi nước nhanh để bỏ bản chép trong `chessBot.ts`.

---

## (i) Câu hỏi cho Đạt: ĐÃ DUYỆT 19/12/2026

Đạt duyệt Q1–Q18 **đúng theo khuyến nghị** dưới đây.

⚠ = ảnh hưởng lớn · 🗄 = cần migration

| # | Câu hỏi | Khuyến nghị (đã duyệt) |
|---|---|---|
| Q1 ⚠ | Máy chủ chấm cả nước đi hay chỉ chấm câu hỏi? | **Chấm cả nước đi** (phát lại bằng cùng `chess.ts`). Chống gian lận; luật thuần đã có thì không tốn thêm nhiều |
| Q2 | Phiên sống bao lâu? | Giữ token 24 giờ có sẵn; đồng hồ ván ≤ 30 phút + 60 giây/nước do máy chủ giữ, như Chiếm Ô |
| Q3 ⚠ | Lưu thế cờ thế nào? | Nhật ký chỉ ghi nước của em (UCI) + câu hỏi; **không lưu FEN** (tính lại); `MAX_LOG` riêng 1600 |
| Q4 ⚠ | Rớt mạng, ván bỏ dở | Mở lại thì chơi tiếp bằng token đã lưu (`BattleArena` có sẵn). Ván bỏ dở theo cách Đạt chọn cho S4 (A ngay, B trước khi bật cho cả trung tâm) |
| Q5 | Ký hiệu nước đi tiếng Anh (SAN) có hợp với trẻ nhỏ? | Giữ SAN (đã duyệt), kèm **hình quân nhỏ** trước ký hiệu (♘f3 vẽ bằng SVG riêng); danh sách gập được ở màn hẹp |
| Q6 | 5 mức máy ánh xạ với cấp độ 0–5 của game khác thế nào? | Cấp 0 và 1 → Mức 1; cấp 2 → 2; 3 → 3; 4 → 4; 5 → 5. Gia sư chọn cấp như mọi game |
| Q7 | Nhân vật trên hai thanh người chơi | Em chọn 1 trong 4 nhân vật kit ở sảnh; máy lấy một nhân vật khác (cách chọn đối thủ có sẵn của kit) |
| Q8 | Chọn quân khi phong cấp | Hiện bảng 4 quân, Hậu chọn sẵn; thời gian chọn tính vào 60 giây của nước đó; hết giờ thì lấy Hậu |
| Q9 | Nhạc | Sáo/đàn bầu tổng hợp bằng mã, mặc định bật nhỏ, nút tắt nhớ theo máy (`tc:muted`) |
| Q10 ⚠ | Cờ game và thứ tự bật | `chess: false` mặc định; bật **sau** Võ Đài, Bánh Mì, Chiếm Ô; chỉ bật khi PR 5 xong và Đạt xem video |
| Q11 | Đưa vào Giao bài? | Có (PR 5): gia sư chọn **10/15/20/30 phút** (bỏ 5 phút vì ván cờ quá ngắn) và giây mỗi câu **5/8/10**. Lưu trong `settings.extra` của Bài (ví dụ `chessMinutes`, `chessSeconds`), như `fieldMinutes` của Chiếm Ô. `settings.extra` đã nhận số (tối đa 20 khoá) nên **không cần cột mới**. Nếu khi làm thấy cần cột mới hay migration thì **DỪNG và hỏi Đạt**, không tự thêm |
| Q12 | Đưa vào "Chơi một mình" (danh sách S2)? | Có (PR 5), thêm `chess` vào `SOLO_GAMES` và `SOLO_GAME_IDS` |
| Q13 ⚠ | Test cô lập và golden | `battle-state-golden` không sửa; thêm golden riêng (một ván phát lại ra đúng FEN); test xen kẽ với 8 game |
| Q14 ⚠ | Luật "mất lượt" pha câu hỏi (xem (a)) | Pass hết hạn quyền bắt tốt qua đường; không cộng vào 50 nước; lặp 3 lần chỉ tính thế sau nước đi thật, thế sau mất lượt không đếm (Đạt duyệt 20/12); bắt Vua chỉ sau khi bên bị chiếu mất lượt. **Đề xuất, chưa thử**: PR 1 bắt buộc có test riêng cho 4 ca (xem PR 1) |
| Q15 | Trận lớp | Bản đầu không có (409 `co-vua-no-class`), như Chiếm Ô |
| Q16 | Máy trả lời câu hỏi có hiện cho em thấy không? | Có: thanh máy hiện "đang nghĩ…" 1–2 giây rồi "đúng/sai", để em hiểu vì sao máy mất lượt |
| Q17 🗄 | Có lưu lại cả ván (PGN) cho gia sư xem lại không? | **Chưa** ở bản đầu (cần cột hoặc bảng mới → migration). Kết quả chỉ ghi như các game khác |
| Q18 | Xin hoà với máy | Máy nhận hoà khi điểm quân hai bên chênh ≤ 1 và đã qua 20 nước; xin thua thì thua ngay |

**Việc Đạt phải tự làm:**
- Duyệt hình quân, bàn và cảnh (PR 3).
- Đo G15 trên điện thoại thật; xem video 60 s mỗi PR có giao diện.
- Quyết bật cờ (Q10).
- Chạy migration nếu chọn Q17 hoặc PR 6 (agent không chạy SQL).
