# Kế hoạch Võ Đài Từ Vựng

Ngày 17/12/2026. Viết sau khi đọc code nhánh `main`, gồm cả S2-D PR 4b: cảnh game phòng 1-1 bật mặc định. Tài liệu này chưa viết code nào.

Luật đã được Đạt duyệt ngày 10/12:
- Đấu 1 đối 1 với 4 nhân vật gốc.
- 20 câu, mỗi câu 5 giây.
- Trả lời đúng thì chém đối thủ, trả lời sai thì bị đánh; hạ đối thủ là K.O.
- Có nhiều hiệp để chuỗi đúng 8 và 15 đạt được.
- Sao, sát thương và mốc chuỗi lấy theo bộ khung mặc định.
- Chơi với máy trước; đấu 1-1 với bạn cùng lớp làm sau.

Ở trang này, "kit" nghĩa là bộ khung game đã có: `src/engine/gameKit.ts` và `src/components/games/kit/`.

---

## (a) Kit đã có gì, còn thiếu gì

### Dùng được ngay

| Phần | Ở đâu | Dùng cho Võ Đài thế nào |
|---|---|---|
| Luật dùng chung, không phụ thuộc React | `src/engine/gameKit.ts` | Có sẵn: các bước của trận (`KitScreen`); mốc chuỗi `STREAK_MARKS` 3/5/8/15; `streakTier`, `streakMarkReached`; `hitDamage(streak)` = 12 + 4 × số mốc đã qua (12, 16, 20, 24, 28); `starsFor`; `wrongCost` cho kiểu "đánh trả"; `HIT_WORDS`; `COUNTDOWN_BEATS`; `KO_SLOW_MS`/`KO_HOLD_MS`; mức hiệu ứng `FxLevel` (full/lite/still) và `fxFromFps`. |
| 4 nhân vật | `kit/fight/heroes/` | Kiếm Chàm, Thương Đỏ, Cung Xanh, Quyền Vàng. Mỗi nhân vật có 5 tư thế (idle/attack/hit/win/fall), đòn riêng (`blow`), chữ tượng thanh riêng (`hitWords`: XOẸT!/CHÁT!, PHẬP!/VỤT!, VÚT!/PHỤT!…) và màu riêng. Có sẵn `readLastHero` (nhớ nhân vật em chọn lần trước), `pickFoeHero` (chọn đối thủ khác em) và `HeroGallery` (màn chọn nhân vật). |
| Sân đấu | `FightStage`, `Fighter`, `FighterShell` | Vị trí hai người (`fighterSpots`), ra đòn và bị trúng (`FightAct`, `useActPoses`), chớp sáng đòn mạnh (`StrongFlash`), vòng sáng chuỗi dưới chân. |
| Cảnh nền | `ParallaxScene`, `meadowScene` | Cảnh 2D nhiều lớp, trượt theo kiểu parallax, có lá rơi theo mức hiệu ứng. Boss có `stormScene` riêng, Kéo co có `tugScene` riêng. |
| HUD | `FightHud` | `HpBar` hai bên, `FightClock`, `StreakBadge`, `CornerButtons` (nhạc, âm, rời trận). |
| Các màn của luồng chơi | `LobbyScreen`, `FlowOverlays` | Màn sảnh có cấp độ, nhân vật và bảng; màn tìm đối thủ (`MatchingStatus`); `CountdownBeat`; `KoOverlay`; `ResultScreen` có sao. |
| Câu hỏi | `QuestionPanel`, `kit/QuestionScreen`, `useGameControls` | Bảng câu dưới giữa (G11), phím tắt, khoá cuộn, trả focus. |
| Nhạc | `kitMusic` | Mỗi game một chủ đề nhạc (`KitTheme`), không cần file âm thanh. Boss có `bossMusic`, Kéo co có `tugMusic`. |
| Mẫu chia hiệp | `engine/raid.ts`, `BossFight` | `RAID_ROUNDS = 3`, `raidRound(hp, maxHp)` (thanh máu của hiệp), băng rôn "HIỆP 2" (`ROUND_MS`). Chuỗi giữ qua hiệp. |
| Bot | `engine/race.ts` (`botPlan`, `LEVELS[level].bot`) | Mỗi cấp độ có tỉ lệ đúng và tốc độ riêng: cấp 0 khoảng 35 %, cấp 4 khoảng 85 %. Cùng một seed thì kết quả giống nhau ở máy chủ và máy em. |
| Phòng 1-1 (S2) | `room-tug.ts`, `useRoomMatch`, `room-match-driver.ts`, `roomGameSceneOn`, `ROOM_GAMES` | Đã có đủ: đồng hồ máy chủ, gửi tiến độ, tự nộp, xử lý 409, cảnh báo khi rời tab, Bạn Máy. |
| Test mẫu | `tests/gameKit`, `heroes`, `heroRig`, `raid`, `raidRounds`, `raidMatch`, `tugMatch`, `tugStreak`, `room-*` | Dùng làm khuôn cho test Võ Đài. |

### Còn thiếu

1. **Luật Võ Đài trên máy chủ.** Game thật hiện chạy qua phiên chơi trên máy chủ: máy chủ chấm từng câu, dựng `BattleState` và chống gian lận. `kitReduce` chỉ dùng ở trang thử kit (`KitDemo`). Boss và Kéo co mỗi game có một file luật riêng trong engine (`raid.ts`, `tug.ts`), được cắm vào `battleState.ts`. Võ Đài cần làm giống vậy với một file `arena.ts`.
2. **Thanh máu theo hiệp, đánh trả khi sai, K.O. theo hiệp.** `answerStep` của kit chỉ có một thanh máu cho cả trận. Với HP 100, em K.O. đối thủ ở câu đúng thứ 7 liên tiếp, nên mốc 8 và 15 không bao giờ tới. Đó là lý do phải chia hiệp.
3. **Thời gian 5 giây mỗi câu.** Hiện mỗi câu có 15 giây trở lên (`questionTimeLimit` theo độ khó và cấp độ). Máy chủ phiên chơi phải nhận thời gian riêng cho game này.
4. **Màn chơi `ArenaFight`.** Ghép từ kit; cảnh nền mới là sân võ đài (xem phần b).
5. **Đăng ký game ở 6–7 chỗ:**
   - `GameMode` (`engine/types.ts`) và `GAME_MODES` (`gameModes.ts`);
   - `GAME_FLAGS` (để `false` cho tới khi xong);
   - `CAST_FLOW_GAMES` trong `sessionService`;
   - `LESSON_GAME_ALIASES` (`server/lessons.ts`);
   - `playChoices`;
   - thẻ game trên Landing (`WORLD_ORDER`, `WORLD_ART`);
   - chỗ chọn game trong `BattleArena`, như 5 game đang có;
   - `audioPlan` nếu cần.

   Không cần migration: cột `game` trong DB chỉ giới hạn độ dài, danh sách game do API kiểm. Boss được thêm theo đúng cách này.
6. **Phòng 1-1.** Tiến độ gửi lên phòng hiện chỉ có `answered`/`correct`, không có chuỗi. Vì vậy máy bên kia không tính đúng được sát thương có cộng chuỗi (xem Q9).

---

## (b) Thiết kế màn chơi (G01–G17)

### Cảnh

Sân võ đài gỗ ngoài trời, lúc chiều tà:
- lớp xa: núi và mây;
- lớp giữa: hàng cờ đuôi nheo bốn màu của 4 nhân vật, trống đồng và đèn lồng;
- lớp gần: sàn gỗ có viền dây thừng.

Tất cả tự vẽ bằng SVG/CSS theo cách `meadowScene`/`stormScene` (G17: không lấy hình từ đâu). Hai võ sĩ đứng đối mặt; khi ra đòn thì lao tới (`lunge`) rồi lùi về. Có kiểm tra để khung hình không tụt trên điện thoại tầm trung (G14).

### Nhân vật

- Em chọn 1 trong 4 nhân vật ở sảnh (`HeroGallery`); lần sau mặc định là nhân vật đã chọn lần trước.
- Đối thủ máy lấy từ `pickFoeHero`, không trùng nhân vật của em, và đeo nhãn "🤖 Máy".
- Mỗi đòn đánh dùng đúng tư thế `attack` và chữ tượng thanh của nhân vật đó.

### Luồng màn (G10)

Sảnh → tìm đối thủ → đếm 3-2-1 → chơi → K.O. → kết quả.
- **Sảnh:** chọn cấp độ, chọn nhân vật, xem luật ngắn (3 dòng), xem bảng.
- **Tìm đối thủ:** chơi với máy thì ghép ngay, chỉ là nhịp chuyển cảnh khoảng 1 giây.
- **Đếm:** `COUNTDOWN_BEATS` "Chuẩn bị, 3, 2, 1".
- **Kết quả:** sao, số câu đúng, chuỗi dài nhất, các từ sai để ôn, nút "Đấu lại" và "Đổi cấp độ".

### Nhiều hiệp (đề xuất)

- **3 hiệp, mỗi hiệp mỗi bên có 100 máu.** K.O. đối thủ là thắng hiệp đó; sang hiệp mới thì cả hai hồi đầy máu và hiện băng rôn "HIỆP 2" khoảng 1,7 giây như Boss.
- **Chuỗi giữ nguyên qua hiệp.** Chỉ một câu sai hoặc hết giờ mới đặt lại chuỗi.
- **Tính thử một em đúng hết** (sát thương 12, 12, 16, 16, 20, 20, 20, rồi 24 từ câu thứ 8, rồi 28 từ câu thứ 15):
  - Hiệp 1: K.O. ở câu 7.
  - Hiệp 2: chuỗi 8 nằm ở câu 8; K.O. ở câu 12.
  - Hiệp 3: chuỗi 15 nằm ở câu 15; K.O. ở câu 16.

  Như vậy **cả mốc 8 và mốc 15 đều đạt được**, và trận kết thúc trước câu 20.
- **Trận kết thúc khi** một bên thắng đủ 3 hiệp (K.O. cuối), hoặc khi hết 20 câu.
- **Hết câu mà chưa ai thắng đủ 3 hiệp:** bên thắng nhiều hiệp hơn thắng trận. Nếu số hiệp bằng nhau thì xét bên còn nhiều máu hơn ở hiệp đang dở. Vẫn bằng nhau thì hoà.
- **Không cắt sớm ở 2-0.** Em được chơi tiếp tới hiệp 3 để có cơ hội đạt chuỗi 15 (Q2).

### Trả lời sai

- Đối thủ phản đòn: hiện tư thế `hit` của em, kèm chữ "Ối!" nhỏ, không có hiệu ứng mạnh.
- Mất **12 máu cố định** (`wrongCost`, Q3). Hết giờ cũng tính như sai.
- Em có thể bị K.O. một hiệp sau 9 câu sai trong cùng hiệp.
- Nhắc nhẹ dưới bảng câu hỏi: "Đáp án đúng: …" (đúng tinh thần TutorCraft là không phạt nặng).

### K.O.

- Mỗi K.O. hiệp: đòn cuối chiếu chậm (`KO_SLOW_MS`), bên thua ngã (`fall`), bên thắng ăn mừng (`win`).
- K.O. kết thúc trận thì dùng `KoOverlay` "K.O.!" rồi `KO_HOLD_MS` mới sang màn kết quả.
- Hết câu mà không có K.O. thì hiện "HẾT GIỜ" (`ending: 'out'`).

### Bảng câu hỏi (G11) và HUD (G12)

- Bảng câu nằm dưới giữa màn, tối đa 4 lựa chọn, mỗi nút cao ít nhất 44 px.
- Đồng hồ 5 giây là một vòng tròn cạnh câu hỏi.
- HUD ít chữ:
  - hai thanh máu trên cùng, mỗi thanh có tên và chân dung;
  - các chấm hiệp (●○○) giữa hai thanh;
  - huy hiệu chuỗi bên trái, hiện từ mốc 3;
  - nút góc: nhạc, âm, rời trận.

### Hiệu ứng chuỗi (như G06)

- **Mốc 3:** hiện huy hiệu.
- **Mốc 5:** 3 viên ngọc xoay quanh nhân vật.
- **Mốc 8:** vòng sáng dưới chân.
- **Mốc 15:** vòng sáng rực và 5 viên ngọc.

Tất cả theo `streakLook`. Đòn chạm mốc chuỗi là "đòn mạnh": rung màn, chớp sáng dưới 300 ms, chữ tượng thanh to. Ở mức `still` (máy bật giảm chuyển động) thì không có gì chuyển động.

### Điện thoại (G15)

- Dọc là chính, kiểm ở bề ngang 360, 375 và 414 không tràn ngang.
- Ô nhập chữ 16 px (nếu có dạng câu gõ chữ).
- Màu cố định, độ tương phản ít nhất 4,5:1 ở cả chế độ sáng và tối của máy.
- Không dùng `bg-background`, `text-background`, `text-foreground`.
- Có viền focus rõ; lỗi dùng `role="alert"`.

### Bản quyền (G17)

- Tên game, nhân vật, chữ, hình và nhạc đều tự làm.
- Không mô phỏng giao diện hay luật cụ thể của Nhai Kanji (ThocodeTV), Quizlet, Blooket, Mochi hay game nào khác.
- Thể thức "hiệp + K.O." là quy ước chung của thể loại đối kháng; cách thể hiện là của TutorCraft.

---

## (c) Chấm điểm và sao

- **Câu đúng/sai do máy chủ chấm,** như 5 game hiện có (`battleReducer`, chống gian lận `minPlausibleMs`). Một câu đúng nhanh hơn mức người đọc kịp vẫn được tính đúng, nhưng không gây sát thương và không cộng chuỗi, giống Boss.
- **Sao** theo `starsFor`, tính trên số câu đã trả lời (trận có thể dừng ở câu 16):
  - 3 sao: thắng trận và đúng ít nhất 80 %;
  - 2 sao: thắng trận, hoặc đúng ít nhất 60 %;
  - 1 sao: các trường hợp còn lại.
- **Sát thương:** `hitDamage(streak)` = 12, cộng 4 cho mỗi mốc chuỗi đã qua.
- **Điểm và xu** tính như game hiện có (`scoring.ts`, `coins.ts`), không làm cách tính mới. Kết quả lưu lại gồm số câu đúng, các từ sai, số hiệp thắng/thua và chuỗi dài nhất.
- **Bot khi chơi một mình:** máy không trả lời câu nào, chỉ là đối thủ phản đòn khi em sai (Q4). Cấp độ chỉ đổi thời gian mỗi câu và sức phản đòn (Q5).

---

## (d) Chia PR

Thứ tự bắt buộc: 1 → 2 → 3 → 4. Mỗi PR để toàn bộ test cũ qua.

### PR 1: luật thuần và bot (không có giao diện)

**Code:**
- `src/engine/arena.ts`:
  - hằng số: `ARENA_ROUNDS = 3`, `ARENA_HP = 100`, `ARENA_SECONDS = 5`, `ARENA_WRONG_COST`;
  - `arenaStep(progress, right, timeout)`;
  - `arenaProgress(questions, answers)`, dùng cho `BattleState.arena`;
  - `arenaOutcome` (theo hiệp, máu, hoà);
  - `arenaStars`, bọc `starsFor`;
  - thời gian mỗi câu theo cấp độ;
  - (để dành cho PR 4) `arenaBotPlan`: lấy từ `botPlan`, rồi đổi ra số câu đúng theo thời gian.
- `battleState.ts` thêm trường tuỳ chọn `arena?` (không đụng tới game khác).

**Test:**
- Bảng sát thương; chuỗi giữ qua hiệp.
- Em đúng hết: K.O. ở câu 7, 12, 16; chạm mốc 8 và 15.
- Sai thì mất máu; 9 câu sai liền thì bị K.O. một hiệp; bị K.O. thì sang hiệp mới.
- Hết câu: xét hiệp, rồi máu, rồi hoà.
- Ranh giới sao 79/80 % và 59/60 %.
- Hết giờ tính như sai; câu quá nhanh không gây sát thương.
- Bot cùng seed thì cùng kết quả.
- Ảnh chụp `BattleState` của 5 game cũ không đổi.

Khoảng 12–16 ca.

### PR 2: cảnh và giao diện trên kit (chưa có đường vào)

**Code:**
- `src/components/games/arena/`:
  - `ArenaFight.tsx`, nhận cùng kiểu props như `TugFight`/`BossFight`;
  - `arenaScene.tsx` (sân võ đài);
  - `arenaWords.ts` (chữ băng rôn, chữ kết quả);
  - `arenaMusic.ts` (`KitTheme` riêng).
- Thêm vào trang thử kit (chỉ mở khi `kitDemoEnabled`) để Đạt xem trên Preview.

**Test (dựng tĩnh `renderToStaticMarkup`):**
- Vào thẳng cảnh, có tên hai bên, chấm hiệp, "câu 1 trên 20".
- Băng rôn "HIỆP 2" khi đổi hiệp.
- Chuỗi 8 có vòng sáng, chuỗi 15 có vòng sáng rực.
- Màn kết quả có sao.
- Kiểm mã nguồn theo G15: không dùng token theme; nút có `min-h-11`; có `role="alert"`.
- Mức `still` không có hoạt ảnh.

Khoảng 8–10 ca.

### PR 3: đăng ký game, cờ mặc định TẮT

**Code:**
- Thêm `GameMode.WORD_ARENA` (id `word_arena`, Q1) vào `GAME_MODES`.
- `GAME_FLAGS.word_arena = false`.
- Thêm vào `CAST_FLOW_GAMES`, alias `arena` trong `LESSON_GAME_ALIASES`, và `playChoices`.
- Thẻ trên Landing có hình `ArenaCardArt`; ẩn khi cờ tắt nhờ `gamesOn()`.
- Thêm vào danh sách chọn game ở màn Giao bài (lấy từ `lessonGames()`).
- Máy chủ phiên chơi dùng 5 giây mỗi câu cho game này.
- Trong `BattleArena`, thêm một nhánh `arenaGame` giống các nhánh `tugGame`/`raidGame` (cần Đạt cho phép, xem rủi ro).
- Có thể bật thử trên Preview bằng tham số URL, như S2-D đã làm (Q12).

**Test:**
- Cờ tắt: không có trong `gamesOn`, không có thẻ trên Landing, không có trong Giao bài; một bài tên `word_arena` được chơi như Boss thường (`withPlayableGame`).
- Cờ bật: có mặt ở cả ba chỗ.
- Hợp đồng phiên chơi: trọn một trận qua `sessionService` bằng kho bộ nhớ, đúng 5 giây mỗi câu, kết quả và sao đúng.
- Hành vi của 5 game cũ không đổi.

Khoảng 8–10 ca.

### PR 4: phòng 1-1 trên hạ tầng S2

**Code:**
- Thêm `word_arena` vào `ROOM_GAMES` (máy chủ) và `ROOM_SCENE_GAMES`.
- `room-arena.ts` (luật thuần, như `room-kayak.ts`).
- `RoomArenaHost.tsx` dùng `useRoomMatch`. Nếu cần thì tổng quát hoá `room-match-driver` cho kiểu "play" của game mới, mà không đổi hành vi Kéo co/Đua thuyền.
- `DuelRoomView` chọn host theo game.
- Bạn Máy dùng `botSchedule` có sẵn ở máy chủ.

**Test:**
- Hợp đồng: trọn một trận trên hai máy qua `runRoomMatch`.
- Bạn Máy.
- Q3 của S2 (đối thủ máy về đích ngay khi em nộp).
- Thanh máu bên kia tính từ tiến độ (theo Q9).

Khoảng 6–8 ca.

Ước tính tổng cộng **35–45 ca test mới**.

---

## (e) Rủi ro

| Rủi ro | Mức | Cách giảm |
|---|---|---|
| Làm hỏng 5 game đang chạy (đăng ký game đụng `BattleArena`, `sessionService`, `battleState`) | **Cao nhất** | Chỉ thêm nhánh mới, không sửa nhánh cũ. Trường `arena` là tuỳ chọn. Cờ để tắt tới khi Đạt thử xong. Có test ảnh chụp `BattleState` của 5 game. PR 3 cần Đạt cho phép sửa nhỏ `BattleArena`/`sessionService` (các nhiệm vụ gần đây cấm sửa hai file này). |
| 5 giây mỗi câu quá gắt với lớp nhỏ, và mạng chậm làm câu bị tính hết giờ | Cao | Thời gian theo cấp độ (Q5). Máy chủ giữ `TIMEOUT_GRACE_MS`. Đồng hồ hiện số nguyên giây. Chỉ đếm giờ từ lúc câu thực sự hiện ra. |
| Khung hình trên điện thoại tầm trung (hai võ sĩ SVG, parallax, hạt hiệu ứng) | Cao | Dùng sẵn `useFxLevel` và `fxBudget`: tự xuống mức lite khi dưới 45 khung hình/giây. Chỉ animate `transform`/`opacity`. Đo khung hình trên Preview bằng máy thật. |
| Âm thanh: iOS chặn tự phát; 20 câu × 5 giây làm tiếng đòn dồn dập | Vừa | Chỉ bật nhạc sau lần chạm đầu (như kit). Đòn thường tiếng nhỏ, đòn mạnh mới có tiếng to. Có nút tắt nhạc/âm. Tạo nhạc bằng mã, không dùng file. |
| Kích thước bundle | Vừa | Không thêm thư viện, không dùng ảnh bitmap. Nạp màn chơi bằng `dynamic(..., { ssr: false })` như phòng 1-1. Kiểm kích thước trong báo cáo build. |
| Test yếu đi (sửa test cũ cho dễ qua) | Vừa | Không sửa test cũ, trừ khi test đó cố định một hằng số cần đổi; mỗi lần như vậy ghi rõ trong báo cáo. |
| Phòng 1-1 không biết chuỗi của bên kia | Vừa (PR 4) | Q9. |
| Bản quyền (G17) | Thấp | Tự vẽ, tự đặt chữ. Không mở hay tham khảo hình của game mẫu khi làm. |

---

## (f) Câu hỏi cho Đạt

Mỗi câu có đề xuất sẵn; Đạt chỉ cần trả "đồng ý" hoặc ghi lựa chọn khác.

1. **Q1: tên trong code.** `word_arena` (cùng kiểu đặt tên với `boss_raid`, `tug_of_war`), hay `vo_dai`?
   - Đề xuất: `word_arena`. Tên hiển thị là "Võ Đài Từ Vựng".
2. **Q2: số hiệp.** 3 hiệp × 100 máu, đánh đủ 3 hiệp (không dừng ở 2-0), hay "thắng 2 trong 3"?
   - Đề xuất: 3 hiệp và không dừng sớm. Nếu dừng ở 2-0 thì em giỏi nhất cũng chỉ tới chuỗi 12, không bao giờ chạm mốc 15.
3. **Q3: sai thì mất bao nhiêu máu.** 12 cố định, hay tăng theo cấp độ?
   - Đề xuất: 12 cố định (9 câu sai trong một hiệp mới bị K.O.).
4. **Q4: máy có tự trả lời không** (để đánh em cả khi em đúng)?
   - Đề xuất: **không**. Đúng như luật đã duyệt: em đúng thì chém, em sai thì bị đánh. Máy chỉ là đối thủ hiển thị. Máy tự trả lời để dành cho phòng 1-1 (Bạn Máy).
5. **Q5: 5 giây cho mọi cấp độ, hay theo cấp độ?**
   - Đề xuất theo cấp độ: lớp 1–2 được 8 giây, lớp 3–4 được 6 giây, từ lớp 5 trở lên 5 giây. Không bao giờ dưới 5 giây.
6. **Q6: độ khó của máy theo cấp độ.** Vì máy không trả lời (Q4), cấp độ chỉ đổi thời gian và loại câu hỏi.
   - Đề xuất: giữ như vậy.
7. **Q7: chữ tượng thanh.** Đòn thường và đòn mạnh dùng chữ của từng nhân vật như đã có trong `heroData`: Kiếm Chàm XOẸT!/CHÁT!, Thương Đỏ PHẬP!/VỤT!, Cung Xanh VÚT!/PHỤT!, Quyền Vàng BỐP!/UỲNH!. Đòn K.O. dùng chung một chữ cho cả 4 nhân vật?
   - Đề xuất: chữ K.O. là "RẦM!". Chữ này có trong `HIT_WORDS` của kit nhưng không nhân vật nào dùng riêng.
8. **Q8: chỗ hiện chuỗi.** Huy hiệu bên trái cạnh thanh máu của em, kèm ngọc và vòng sáng quanh nhân vật (`streakLook`), giống Boss và Kéo co?
   - Đề xuất: đồng ý, không thêm chữ "COMBO".
9. **Q9: phòng 1-1 (PR 4).** Tiến độ hiện chỉ gửi số câu đúng, không gửi chuỗi.
   - (a) Thanh máu bên kia tính sát thương phẳng 12 mỗi câu đúng (gần đúng, không cần sửa máy chủ).
   - (b) Thêm `streak` vào tiến độ (sửa máy chủ phòng, có thể cần migration).
   - Trong phòng 1-1, câu sai của em không tự trừ máu em; chỉ câu đúng của bên kia mới đánh em.
   - Đề xuất: (a) cho bản đầu, ghi rõ trên màn kết quả là thắng thua theo số câu đúng như Kéo co.
10. **Q10: nhạc.** Một chủ đề nhạc riêng tạo bằng mã (trống và sáo, nhịp nhanh), mặc định bật, nhớ lựa chọn tắt nhạc của em?
    - Đề xuất: đồng ý. Không dùng file nhạc nên không lo bản quyền hay dung lượng.
11. **Q11: cảnh.** Sân võ đài gỗ lúc chiều tà, có cờ bốn màu, hay một cảnh khác (sân đình, sân trường)?
    - Đề xuất: võ đài chiều tà. Màu ấm, khác với cảnh bão của Boss và đồng cỏ của Kéo co.
12. **Q12: bật thử trên Preview.** Tham số URL `?thu-vo-dai=1` khi cờ còn tắt (như `canh-game` ở S2-D), hay chỉ qua trang thử kit?
    - Đề xuất: trang thử kit ở PR 2; tham số URL ở PR 3; bỏ tham số khi bật cờ.
13. **Q13: thứ tự trong danh sách game** (Landing, Giao bài).
    - Đề xuất: đặt cuối, sau Boss, cho tới khi bật cờ.
14. **Q14: chế độ lớp** (cả lớp cùng đấu một lúc).
    - Đề xuất: chưa làm. Ngoài 4 PR này; tính sau khi phòng 1-1 chạy ổn.
