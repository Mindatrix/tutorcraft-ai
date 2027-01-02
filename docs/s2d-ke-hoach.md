# S2-D: nối game thật vào phòng 1-1 (kế hoạch, chờ duyệt)

Chỉ là kế hoạch. Chưa sửa mã nào. Khảo sát ngày 16/12/2026 trên nhánh `docs/s2d-ke-hoach`.

## 1. Tóm tắt

- **Máy chủ đã đủ** (S2-A/B/C): hàng chờ, ghép cặp, bot, các bước ready/progress/result/leave, ghi `lesson_attempts`.
- **Giao diện phòng của Anti 1 đã chạy trọn luồng** ([DuelRoomView.tsx](../src/components/flashcard/home-practice/DuelRoomView.tsx)): chọn bài → hàng chờ → sẵn sàng → **chơi** → kết quả. Màn "chơi" hiện là bộ thẻ hỏi kiểu Luyện nhanh, không phải game.
- **Việc của S2-D:** thay màn "chơi" bằng cảnh game thật: Kéo co (`TugFight`) và Đua thuyền (`KayakRace`). Mọi thứ khác giữ nguyên.
- **Đề xuất:** 4 PR nhỏ (mục 7). Không đụng `BattleArena`, máy chủ phiên chơi (`/api/session/*`) hay chế độ lớp.

## 2. Hiện trạng (khảo sát)

### 2.1 Game nhận câu hỏi và báo kết quả thế nào

- **Màn game nhận trạng thái từ ngoài vào:** `TugFight` ([src/components/games/tug/TugFight.tsx](../src/components/games/tug/TugFight.tsx)) và `KayakRace` ([src/components/games/kayak/KayakRace.tsx](../src/components/games/kayak/KayakRace.tsx)) chỉ là màn hiển thị. Chúng nhận:
  - `state: BattleState`, `question: PublicQuestion`, `feedback` (trạng thái sau câu trả lời và `AnswerReveal`), `total`, `timeLeft`;
  - các hàm `onAnswer`, `onCast`, `onContinue`, `onLeave`.
- **Ai cấp trạng thái hôm nay:** `BattleArena` cấp các thứ trên từ **máy chủ phiên chơi** qua [src/client/sessionApi.ts](../src/client/sessionApi.ts). Máy chủ giữ đáp án, chấm từng câu, và phiên bị gắn với `battleId` (một "đấu trường" của gia sư).
- **Phòng 1-1 không có battle:** phòng có `words` + `seed` lấy từ **bài** (lesson). Vì vậy không gọi thẳng `/api/session` được.
- **Engine có sẵn phần dùng được ở máy học sinh:**
  - Bộ chuyển trạng thái thuần `battleReducer` / `initialBattleState` ([src/engine/battleState.ts](../src/engine/battleState.ts)). Máy chủ đang dùng nó qua `session.ts` và `classSession.ts`, nên chạy ở máy học sinh cũng được.
  - Kéo co: `tugStep`, `tugSoloLine`, `tugBoard` ([src/engine/tug.ts](../src/engine/tug.ts)).
  - Bot: `botPlan`, `botStepTimes` ([src/engine/race.ts](../src/engine/race.ts)).
- **Kéo co thắng sớm:** khi `state.tug.winner` có giá trị (dây qua vạch), TugFight tự diễn cảnh kết thúc. Riêng khi `classMatch=true` thì nó **không** có màn mở đầu, không có chữ kết thúc, và dây lấy từ `board` (điểm hai đội). Kiểu này hợp với phòng 1-1, vì V1 chấm theo **số câu đúng**, không có thắng sớm.
- **Đua thuyền:** KayakRace nhận `bot: { name, legs, final }`. Có thể đưa đối thủ người thật vào đó (legs = số câu đúng đối thủ, lấy từ lần hỏi tiến độ gần nhất), hoặc dùng `teams`.

### 2.2 Tên game ngắn và dài

- **Quy ước:** `normalizeLessonGame` ([src/server/lessons.ts](../src/server/lessons.ts) dòng 39–61, bảng `LESSON_GAME_ALIASES`) đổi `tug`→`tug_of_war`, `kayak`→`kayak_rush`. Phòng luôn lưu và trả **mã dài**.
- **Giao diện:** dùng `normalizeDuelGameId` trong `room-data-source.ts`.
- **S2-D:** chọn màn game theo `room.game` (mã dài), không tự đổi tên ở chỗ khác.

### 2.3 Chế độ lớp, phải tránh dùng chung

- **Trận cả lớp chạy qua đâu:** `BattleArena` với `classSession` / `classMatch`, các bảng `matches` / `match_players`, và `/api/match/*`. Màn game nhận `classMatch`, `board`, `myTeam`.
- **Quy tắc cho S2-D:**
  - không truyền token phiên, không gọi `/api/session` hay `/api/match`;
  - không sửa `BattleArena.tsx` hay `sessionService.ts`.
- **Trường hợp phải mượn đường `classMatch=true` của TugFight để tắt thắng sớm:** chỉ mượn cách hiển thị, mọi dữ liệu do cầu nối của phòng tự dựng (mục 5).

### 2.4 Luồng giao diện hiện có (DuelRoomView, Anti 1)

- **Các màn:** `pick → queue → ready (đếm 3 giây) → playing → result | cancelled`.
- **Gọi API:** đã gọi đủ `joinQueue`, `getQueue` (2 giây/lần), `getRoom`, `ready`, `sendProgress` (sau mỗi câu và 1,8 giây/lần), `sendResult`, `leave`. Khi kết quả còn `pending`, màn kết quả tự hỏi lại phòng.
- **Ba điểm cần sửa khi nối game:**
  1. **Đồng hồ:** đếm ngược và giờ trận đang chạy bằng **đồng hồ máy học sinh** (3 giây cố định, `DUEL_MAX_DURATION_SEC`), không theo `startsAt` / `endsAt` / `serverNow` của máy chủ. Máy em chạy nhanh hơn thì câu đầu có thể bị máy chủ trả 400 "quá nhanh" (mỗi câu tối thiểu 1,2 giây tính từ `startedAt`).
  2. **Bộ câu hỏi:** sinh bằng `buildQuickPracticeQuestions` + `makeSeededRng(seed)`, khác với `roomQuestions` của máy chủ. Hai máy học sinh vẫn ra cùng bộ, vì cùng mã và cùng seed. Nhưng có **hai nguồn** câu hỏi cho cùng một phòng, nên cần thống nhất một nguồn (mục 5.1).
  3. **Xử lý 400/409 khi gửi tiến độ:** hiện chỉ bỏ qua. Cần quy tắc rõ (mục 6).

### 2.5 Ràng buộc từ máy chủ (đã có)

- **Câu hỏi và thời gian:** tối đa 10 câu, 15 giây mỗi câu, trận tối đa khoảng 2,5 phút. `progress` chỉ được tăng, không quá `endsAt`, mỗi câu tối thiểu 1,2 giây.
- **Bot:**
  - Dùng level ≤ 4 (dễ = 1, vừa = 2, khó = 4), vì level 5 của engine đúng 94%, vượt trần 90%. Trần 90% do `botSchedule` giữ.
  - Bot chỉ "xong" khi hết kế hoạch của nó (tới khoảng 2,5 phút). Em nộp sớm sẽ thấy `pending` khá lâu.
- **Mất kết nối và hết giờ:**
  - không hỏi máy chủ quá 60 giây thì thua;
  - hết giờ thì máy chủ tự kết thúc sau `endsAt` + 15 giây;
  - rời phòng: trước trận thì phòng huỷ, trong trận thì đối thủ thắng.
- **Trận cả lớp:** đang có trận cả lớp thì vào hàng chờ trả 409 `class-match-open`; phòng đang ở bước sẵn sàng bị huỷ; phòng đang chơi thì chơi nốt.

## 3. Sơ đồ luồng (từ "Đấu với bạn" tới kết quả)

```
[Bài ở nhà] --bấm "Đấu với bạn"--> POST /queue {lessonId, game}
     | 409 class-match-open --> thông báo "Lớp đang có trận cả lớp…" + nút về trận cả lớp
     | 403 / 404 / 429      --> thông báo, quay lại danh sách bài
     v
[Hàng chờ] GET /queue mỗi 2 giây (tối đa ~20 giây, sau đó máy chủ ghép "Bạn Máy")
     | matched {roomId} ---------------------------------------------+
     | bấm Huỷ --> DELETE /queue                                     |
     v                                                               v
[Phòng: chờ sẵn sàng] GET /rooms/[rid] mỗi 2 giây; bấm "Sẵn sàng" --> POST /ready
     | status = cancelled (not-ready / left / class-match-open) --> màn "Phòng bị huỷ"
     v status = ready (có words, seed, startsAt, endsAt, serverNow)
[Đếm ngược] theo startsAt của MÁY CHỦ (bù lệch đồng hồ bằng serverNow)
     v tới startsAt
[CẢNH GAME] RoomGameHost: TugFight hoặc KayakRace (theo room.game)
     | mỗi câu: chấm tại máy học sinh --> POST /progress {answered, correct} (gộp, ≤ 1 lệnh đang chờ)
     | mỗi 1,8 giây: POST /progress (lần gửi lại cũng đánh dấu "còn ở đây") --> tiến độ đối thủ --> dây/thuyền đối thủ
     | trả lời hết câu, HOẶC tới endsAt --> POST /result {correct, total, wrongWordIds, completed}
     | 409 (phòng đã kết thúc: đối thủ rời / mất kết nối / hết giờ) --> GET /rooms/[rid] --> kết quả
     v
[Kết quả] outcome có ngay nếu cả hai xong; nếu `pending` (đối thủ hoặc bot chưa xong):
          "Đang chờ bạn…" + GET /rooms/[rid] mỗi 2 giây tới status = finished --> THẮNG / THUA / HÒA
```

## 4. File sẽ tạo và sửa

| PR | File | Tạo/Sửa | Nội dung |
|---|---|---|---|
| 1 | `src/engine/roomQuiz.ts` (hoặc chỗ khác, xem câu hỏi Q1) | Tạo | Bộ sinh câu hỏi từ `words` + `seed`, dùng chung cho máy chủ và máy học sinh. Chuyển nguyên `roomQuestions` hiện có sang đây, không đổi kết quả. |
| 1 | `src/server/roomQuestions.ts` | Sửa | Chỉ còn `export … from` sang file trên, để đường import cũ vẫn chạy. |
| 1 | `src/components/flashcard/home-practice/room-play.ts` | Tạo | Phần logic thuần (không React), chi tiết bên dưới. |
| 1 | `tests/room-play.test.ts`, `tests/room-contract.test.ts` | Tạo | Test logic thuần; test hợp đồng: `createApiRoomDataSource` gọi thẳng các route thật (kho bộ nhớ) qua `fetch` giả. |
| 2 | `src/components/flashcard/home-practice/RoomGameHost.tsx` | Tạo | Cầu nối React: chọn TugFight hoặc KayakRace theo `room.game`, cấp props từ `room-play.ts`, đổi `onAnswer` thành tiến độ, ngắt mọi bộ hẹn giờ khi rời màn. PR 2 chỉ làm Kéo co. |
| 2 | `DuelRoomView.tsx` (của Anti 1) | Sửa nhỏ | Ở màn `playing`: có cờ bật thì dùng `RoomGameHost`, không thì giữ bộ thẻ hỏi như cũ. Đồng hồ chuyển sang theo máy chủ. |
| 2 | `src/config/gameFlags.ts` | Sửa | Một cờ `roomGameScene` (mặc định TẮT), để bật/tắt cảnh game cho phòng mà không ảnh hưởng game khác. |
| 2 | `tests/room-game-host.test.tsx` | Tạo | Render tĩnh (`renderToStaticMarkup`, như `tests/climbFlow.test.ts`): Kéo co hiện đúng tên hai bên, số câu, không có màn "Đang tìm đối thủ". |
| 3 | `RoomGameHost.tsx` | Sửa | Thêm Đua thuyền (KayakRace với `bot` = đối thủ). |
| 3 | `tests/room-game-host.test.tsx` | Sửa | Các ca của Đua thuyền. |
| 4 | Theo quyết định Q3–Q6 | Sửa | Bot chơi nhanh khi em đã nộp (nếu chọn), tab bị ẩn, chỗ vào thật cho học sinh, tắt trang demo. |

`room-play.ts` (PR 1) gồm:
- **Đồng hồ máy chủ:** lệch = `serverNow` − giờ máy em; `startsAt` và `endsAt` theo giờ máy chủ.
- **Trạng thái theo câu:** từ câu hỏi + câu trả lời, dựng `BattleState`, `feedback` và `AnswerReveal`, dùng `battleReducer` của engine.
- **Quy tắc gửi tiến độ:** gộp các lần gửi, xử lý 400/409, quyết định lúc nộp kết quả.
- **Dữ liệu Kéo co:** dựng `board` từ số câu đúng của em và đối thủ.

Không sửa: `BattleArena.tsx`, `sessionService.ts`, `app/api/session/*`, `app/api/match/*`, `matchService.ts`, các route phòng (S2-C), migration. TugFight và KayakRace chỉ được **dùng**. Nếu cần thêm một prop tuỳ chọn (ví dụ tắt màn mở đầu), prop đó phải có giá trị mặc định giữ đúng hành vi cũ, và Đạt chuyển cho Anti (phần hình ảnh là của Anti).

## 5. Cách nối

### 5.1 Câu hỏi: một nguồn duy nhất

- **Bộ câu hỏi:** cả hai máy học sinh dựng cùng bộ câu từ `room.words` + `room.seed`, bằng **một** hàm dùng chung với máy chủ (`roomQuestions`). Hàm này chạy được ở trình duyệt vì không có Node API.
- **Dạng câu:** trắc nghiệm 4 lựa chọn, 15 giây mỗi câu, `difficulty: 'easy'`.
- **Chấm:** V1 chấm tại máy học sinh, đúng như thiết kế đã chốt ("học sinh tự báo điểm"; máy chủ kiểm số hợp lý). Máy chủ chấm từng câu để dành cho S3, xem Q2.

### 5.2 Cảnh game: cầu nối `RoomGameHost`

- **Phần dùng lại của Anti 1:** toàn bộ DuelRoomView (hàng chờ, sẵn sàng, huỷ, kết quả, chờ `pending`). Chỉ khung "playing" được thay.
- **Kéo co:**
  - Dùng đường hiển thị kiểu `classMatch` (không có màn "Đang tìm đối thủ", không thắng sớm; DuelRoomView đã có màn chờ và màn kết quả).
  - `board` = `tugBoard` dựng từ hai "đội": đội em và đội đối thủ, mỗi đội một người, điểm = số câu đúng.
  - Dây lệch theo chênh lệch câu đúng. Đối thủ trả lời đúng thì dây giật về phía đối thủ ngay khi có tiến độ mới (trễ tối đa ~2 giây).
  - Chữ kết thúc lớn ("THẮNG!", "THUA", "HÒA") hiện ở màn kết quả của phòng, theo `outcome` của máy chủ.
- **Đua thuyền:** `bot = { name: tên đối thủ (hoặc "Bạn Máy"), legs: số câu đúng của đối thủ, final: tổng câu }`, thuyền đối thủ tiến theo tiến độ hỏi được. Kết quả cũng theo `outcome` của máy chủ.
- **Nhân vật:** `heroId` của em lấy theo lựa chọn cũ (`readLastHero`); `foeId` dùng `pickFoeHero`. Bot hiện tên "Bạn Máy" kèm 🤖, theo quyết định S2.

### 5.3 Đồng bộ tiến độ

- **Đồng hồ:**
  - lệch = `serverNow` − giờ máy em, đo lại ở mỗi lần đọc phòng;
  - trận bắt đầu ở `startsAt` và dừng ở `endsAt`, đều tính theo giờ máy chủ;
  - đồng hồ trên màn = `endsAt` − (giờ máy em + lệch).
- **Gửi tiến độ:**
  - sau mỗi câu, gửi ngay `{answered, correct}` (đúng số đã chấm);
  - lúc nào cũng chỉ một lệnh đang chờ; lệnh mới gộp vào lệnh sau, để không vượt 120 lệnh/phút;
  - thêm một lần gửi định kỳ mỗi 1,8 giây (đồng thời là "em vẫn ở đây").
- **Khi đang chờ đối thủ hoặc kết quả:** hỏi `GET /rooms/[rid]` mỗi 2 giây.
- **Dọn hẹn giờ:** mọi `setTimeout` / `setInterval` dọn khi đổi màn hay rời trang.

## 6. Mất kết nối, rời phòng, hết giờ, đối thủ bỏ đi

| Tình huống | Máy chủ (đã có) | Máy học sinh (S2-D) |
|---|---|---|
| Mạng chập chờn | Chưa quá 60 giây thì vẫn chơi | Lỗi mạng: thử lại khi tới chu kỳ sau, hiện dòng "Mất kết nối, đang thử lại…". Không mất câu đã trả lời, vì lần gửi sau mang số mới nhất. |
| Mất kết nối quá 60 giây | Người mất kết nối thua (`endReason: disconnect`) | Lần gọi kế tiếp nhận 409 hoặc `status: finished` → màn kết quả. |
| Em bấm "Rời phòng" | Trước trận: huỷ phòng; trong trận: đối thủ thắng | Hỏi lại "Rời phòng sẽ tính là thua. Em chắc chứ?" rồi gọi `leave`. |
| Đối thủ rời hoặc mất kết nối | Phòng `finished`, em thắng | Lần hỏi tiến độ thấy `status: finished` (hoặc 409) → đọc phòng → "Bạn đã rời phòng, em thắng!". |
| Hết giờ (`endsAt`) | Nhận kết quả tới `endsAt` + 15 giây, sau đó tự kết thúc theo số câu đúng | Tới `endsAt` thì tự nộp `{correct, total = số đã trả lời, completed: false}`. |
| Tiến độ bị 400 (quá nhanh hoặc lùi) | Từ chối | Không hiện lỗi cho em. Giữ số của mình, gửi lại ở chu kỳ sau; lỗi do lệch đồng hồ tự hết vì đồng hồ đã theo máy chủ. |
| Tab bị ẩn hoặc máy khoá màn hình | 60 giây không hỏi = thua | Trình duyệt hãm hẹn giờ của tab ẩn (có thể còn 1 lần/phút), nên em dễ bị xử thua. Xem Q4. |
| Có trận cả lớp khi đang chơi | Phòng chơi nốt | Không làm gì thêm. Màn kết quả có nút "Vào trận cả lớp" nếu lớp đang có trận. |

## 7. Chia PR (mỗi PR kiểm thử được riêng)

1. **PR 1: logic thuần, chưa có giao diện**
   - Gồm `roomQuiz` dùng chung, `room-play.ts` và test.
   - Rủi ro thấp: không đổi màn nào, kết quả `roomQuestions` giữ nguyên (test so khớp với ảnh chụp kết quả cũ).
2. **PR 2: Kéo co trong phòng, sau cờ `roomGameScene` (mặc định tắt)**
   - Gồm `RoomGameHost` (chỉ Kéo co) và sửa nhỏ DuelRoomView.
   - Cờ tắt thì mọi thứ y như hôm nay. Kiểm thử: render tĩnh; chơi thật trên hai máy với Supabase thật.
3. **PR 3: Đua thuyền trong phòng.**
4. **PR 4: hoàn thiện theo quyết định của Đạt**
   - Tuỳ chọn: bot chơi nhanh khi em đã nộp, xử lý tab ẩn, chỗ vào thật cho học sinh (thay trang `app/flashcard-demo/dau-voi-ban`), bật cờ mặc định.

Thứ tự bắt buộc: 1 → 2 → 3 → 4. PR 3 có thể làm song song với các sửa nhỏ của PR 2 sau khi Đạt chơi thử.

## 8. Rủi ro và cách giảm

| Rủi ro | Mức | Cách giảm |
|---|---|---|
| Làm hỏng game cũ hoặc chế độ lớp | **Cao nhất** | Không sửa `BattleArena`, máy chủ phiên chơi, `/api/match`. TugFight và KayakRace chỉ được dùng; prop mới (nếu có) là tuỳ chọn, mặc định giữ hành vi cũ. Cờ `roomGameScene` mặc định tắt. Toàn bộ test cũ (≈ 956) phải qua. |
| TugFight và KayakRace gắn chặt với dữ liệu máy chủ phiên (`BattleState`, `feedback`, `AnswerReveal`, `tapFlow`…) | Cao | Dựng các trạng thái này bằng chính `battleReducer` của engine trong `room-play.ts`, không tự chế. Test so sánh với cách `session.ts` dựng. Chọn `tapFlow = false` (câu kế tự hiện) cho đơn giản. |
| Dây Kéo co hiển thị khác kết quả thật (V1 chấm theo số câu đúng) | Vừa | Dùng đường `board` (không thắng sớm); chữ thắng/thua chỉ lấy từ `outcome` của máy chủ. |
| Lệch đồng hồ làm tiến độ bị 400 | Vừa | Mọi mốc thời gian theo `serverNow`. Test lệch ±5 giây. |
| Tab ẩn làm em thua vì "mất kết nối" | Vừa | Q4. |
| Chờ bot tới ~2,5 phút sau khi em xong | Vừa (trải nghiệm) | Q3. |
| Tiến độ dồn dập vượt 120 lệnh/phút | Thấp | Một lệnh đang chờ mỗi lúc, chu kỳ 1,8 giây (~33 lệnh/phút) + mỗi câu một lệnh (≤ 10). |
| Hai nguồn câu hỏi lệch nhau | Thấp | PR 1 gộp về một hàm, test so ảnh chụp. |
| Lộ đáp án (chấm ở máy học sinh) | Đã chấp nhận ở V1 | Máy chủ vẫn kiểm số hợp lý (≤ số câu, ≥ 1,2 giây/câu, chỉ tăng). Máy chủ chấm từng câu là việc của S3 (Q2). |

## 9. Câu hỏi cần Đạt quyết định

1. **Q1: chỗ đặt bộ sinh câu hỏi dùng chung.** `src/engine/roomQuiz.ts` (engine là logic, không phải hình) hay một thư mục mới `src/shared/`? Đề xuất: `src/engine/`.
2. **Q2: V1 chấm ở máy học sinh (như thiết kế đã chốt), hay làm luôn máy chủ chấm từng câu?** Máy chủ chấm an toàn hơn nhưng phải thêm API trả lời từng câu và sửa luồng game, khoảng gấp đôi khối lượng. Đề xuất: V1 chấm ở máy học sinh, máy chủ chấm để S3.
3. **Q3: khi em đã nộp mà còn bot,** bot có "chơi nhanh" xong ngay (máy chủ tính nốt kế hoạch bot tức thì) để em biết kết quả luôn không? Đề xuất: **có**, sửa nhỏ ở `roomService` (PR 4). Đối thủ người thật thì vẫn chờ.
4. **Q4: tab bị ẩn.**
   - (a) Giữ luật 60 giây như hiện nay.
   - (b) Khi tab ẩn, gửi một lệnh "tạm vắng" và nới thành 120 giây.
   - (c) Chỉ cảnh báo em "Đừng rời màn hình khi đang đấu".

   Đề xuất: (c) cho V1.
5. **Q5: chỗ vào thật cho học sinh.** Nút "Đấu với bạn" đặt trong màn bài ở nhà của học sinh (đã đăng nhập), hay chỉ giữ trang demo `app/flashcard-demo/dau-voi-ban` tới khi thử xong?
6. **Q6: chạm để kéo hay câu tự hiện.** Kéo co trong phòng dùng "chạm để kéo" như chơi một mình (`tapFlow`), hay câu kế tự hiện? Đề xuất: tự hiện (đồng hồ trận đã chạy, không chờ em chạm).
7. **Q7: ai sửa DuelRoomView.** Do Claude sửa nhỏ, hay Đạt chuyển cho Anti 1 sửa theo hướng dẫn? File này của Anti 1. Đề xuất: Claude chỉ thêm chỗ cắm `RoomGameHost` sau cờ, không đổi giao diện khác.

## 10. Ước lượng test cần thêm

| PR | Test | Số ca (ước) |
|---|---|---|
| 1 | Bộ câu hỏi: cùng seed cùng bộ ở máy chủ và máy học sinh; giữ đúng ảnh chụp kết quả cũ | 4–5 |
| 1 | Đồng hồ máy chủ: lệch ±, bắt đầu và kết thúc đúng mốc, không gửi trước `startsAt` | 5–6 |
| 1 | Dựng trạng thái theo câu (`battleReducer`): đúng/sai/hết giờ, số câu, câu sai → `wrongWordIds` | 6–8 |
| 1 | Quy tắc gửi tiến độ: gộp, một lệnh đang chờ, 400/409/mạng lỗi, tự nộp lúc `endsAt` | 6–8 |
| 1 | Hợp đồng: `createApiRoomDataSource` ↔ route thật (kho bộ nhớ): hàng chờ → ghép → sẵn sàng → tiến độ → kết quả → chờ `pending` | 3–4 |
| 2 | Render tĩnh Kéo co trong phòng: tên hai bên, số câu, không màn "Đang tìm đối thủ", dây theo `board`; cờ tắt thì vẫn là bộ thẻ hỏi | 4–5 |
| 3 | Render tĩnh Đua thuyền: thuyền đối thủ theo `legs`, bot hiện "Bạn Máy" | 3–4 |
| 4 | Tuỳ quyết định (bot chơi nhanh, tab ẩn) | 3–6 |

Tổng khoảng **35–45 ca mới**. Ngoài ra cần chơi thật trên hai máy với Supabase thật trước khi bật cờ.
