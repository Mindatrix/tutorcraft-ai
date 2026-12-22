# Kế hoạch Chiếm Ô

Ngày 18/12/2026. Đây là game thứ 8 trong 8 game. **Đạt đã chốt kế hoạch ngày 18/12** (Q1–Q19 duyệt theo đề xuất, kèm các thay đổi ghi trong tài liệu). Tài liệu viết sau khi đọc code nhánh `main` (gồm Võ Đài PR 4 và Quán Bánh Mì PR 3b) và theo khuôn của `docs/vo-dai-ke-hoach.md`, `docs/banh-mi-ke-hoach.md`. Chưa viết code nào.

**Luật Đạt đã duyệt ngày 10/12 (bản tóm tắt):**
- Bản đồ 6×6.
- 2–4 đội, hoặc đấu với máy.
- Trận dài 5 phút. *(Đổi 18/12: gia sư chọn 5/10/15/30 phút, mặc định 10; xem phần d.)*
- Trả lời đúng thì chiếm một ô kề bên.
- Ô của đội khác phải đánh 2 lần mới chiếm được.
- Đúng 3 câu liền thì ô thành pháo đài.

Trong repo không có tài liệu nào ghi luật chi tiết hơn. Mọi chỗ luật chưa nói rõ đã được đưa thành câu hỏi ở phần (g) và Đạt đã duyệt ngày 18/12.

"Kit" ở trang này nghĩa là bộ khung game đã có: `src/engine/gameKit.ts` và `src/components/games/kit/`.

---

## (a) Tóm tắt luật

### Phần đã duyệt (giữ nguyên)

| Luật | Ghi chú |
|---|---|
| Bản đồ 6×6 = 36 ô | Ô kề = 4 hướng (trên, dưới, trái, phải); không tính đường chéo (Q5). |
| 2–4 đội hoặc đấu máy | Xem phần (c): chế độ nào làm trước. |
| Thời lượng | Gia sư chọn 5/10/15/30 phút, **mặc định 10, tối đa 30**. Đồng hồ ở máy chủ. Có hiệp quyết định (phần d). |
| Đúng thì chiếm 1 ô kề | Ô kề với bất kỳ ô nào đội đang giữ. |
| Ô đội khác cần 2 lần đánh | Lần đúng thứ nhất làm ô "lung lay", lần thứ hai thì đổi chủ. |
| Chuỗi 3 đúng thành pháo đài | Ô vừa chiếm bằng câu đúng thứ 3 liên tiếp trở thành pháo đài. |

### Phần bổ sung, đã duyệt 18/12

- Mỗi đội bắt đầu với 1 ô ở góc; ô nhà không bị chiếm (Q4).
- Ô kề tính 4 hướng (Q5).
- Chuỗi đúng 3, 6, 9… biến **ô vừa chiếm** thành pháo đài; pháo đài cần 3 lần đánh mới hạ (Q6).
- Ô "lung lay" tự lành sau 2 câu nếu không bị đánh tiếp (Q7).
- Trả lời sai không mất gì, chỉ mất chuỗi (Q9).
- Thắng thua, hiệp quyết định và kết thúc sớm: phần (d) (Q8).
- Mỗi câu 8/6/5 giây theo cấp độ (Q10). Bài ít từ thì lặp câu theo seed (Q11).

---

## (b) Thiết kế gốc của TutorCraft

Mọi thứ dưới đây là ý tưởng của ta. Không lấy tên, hình, bố cục bàn cờ, luật hay cách thắng của bất kỳ game nào có sẵn, kể cả các game chiếm đất, cờ hay chiến thuật nổi tiếng, và các game học tập (Blooket, Quizlet, Kahoot, Mochi, Nhai Kanji…) (G17).

### Tên hiển thị

Đề xuất **"Cắm Cờ Đồng Làng"**. Tên phụ ở thẻ game: "Chiếm ô từ vựng". Phương án khác: "Chiếm Ô Đồng Quê". Tên trong code: xem Q1.

### Cảnh (G01, G02)

"Cánh đồng làng nhìn từ trên cao lúc sáng". **Cảnh được vẽ bằng mã (SVG) trong `src/components/games/chiemo/`, giống cảnh võ đài của Võ Đài.** Không nhập gì từ `_canh-viet-nam/`: thư mục đó chưa được git theo dõi, nên nhập vào sẽ làm hỏng bản build trên Vercel. Cảnh `dongque` ở đó chỉ dùng để tham khảo ý. Ba lớp:
1. **Xa** (viền trên, trượt chậm): luỹ tre, mái đình, khói bếp, đàn cò bay.
2. **Giữa**: bàn 6×6 là **36 thửa ruộng**, ngăn bởi bờ đất. Ô trống là ruộng nước xanh nhạt. Ô có chủ là lúa đã cấy theo màu đội, có cắm cờ đuôi nheo.
3. **Gần** (viền dưới): bờ mương, đám lục bình, con trâu và cánh diều. Các vật này chỉ trang trí, không che bàn.

Camera thấp, cố định. Rung nhẹ khi đánh ô (G04). Phóng to nhẹ khi dựng pháo đài.

### Hình ô

- Ô vuông bo góc 6 px, giữa các ô có rãnh bờ đất 3 px.
- Trạng thái của một ô:
  - **trống**: nước, có gợn;
  - **của đội**: lúa màu đội, cờ đứng thẳng;
  - **lung lay**: cờ nghiêng, lúa rạp, có vết nứt bờ;
  - **pháo đài**: chòi canh tre mái rơm, cờ to;
  - **ô nhà**: cổng tre nhỏ.
- Ô em có thể chiếm (kề lãnh thổ) có viền chấm nhấp nháy chậm; ô đang nhắm có viền đậm và mũi tên.
- Không dùng chữ trong hình. Số ô của từng đội nằm ở HUD.

### Màu đội và nhân vật

Bốn đội lấy theo **4 nhân vật gốc** của kit (`kit/fight/heroes/`), mỗi người làm "trưởng làng" của một đội:

| Đội | Nhân vật | Màu | Hoạ tiết cờ (để không chỉ dựa vào màu) |
|---|---|---|---|
| 1 | Kiếm Chàm | chàm `#3730a3` | sọc ngang |
| 2 | Thương Đỏ | đỏ gạch `#b91c1c` | chấm tròn |
| 3 | Cung Xanh | xanh lá đậm `#166534` (lúa dùng sắc xanh lam ngọc để khỏi lẫn ruộng) | tam giác |
| 4 | Quyền Vàng | vàng nghệ `#b45309` | ô caro |

- Mỗi màu dùng trên nền ruộng sáng và cũng đạt tương phản ≥ 3:1 cho hình (G15). Hoạ tiết cờ giúp em mù màu vẫn phân biệt được đội.
- Đội em mang màu của nhân vật em chọn ở sảnh. Bạn Máy lấy một nhân vật khác (`pickFoeHero`).
- Nhân vật đứng ở góc ô nhà của đội, có 5 tư thế sẵn: idle, attack (cắm cờ), hit (bị đánh ô), win, fall (G03).

### Hiệu ứng (G05, G06, G07, G08)

- **Chiếm ô trống**: cờ bay từ nhân vật tới ô, cắm xuống; lúa mọc lên theo màu đội. Phản hồi dưới 100 ms (G05).
- **Đánh ô đội khác**: lần 1 cờ đối thủ nghiêng, đất bắn, chữ tượng thanh của nhân vật (`hitWords`). Lần 2 cờ đổ và đổi màu.
- **Dựng pháo đài** (chuỗi 3): chòi canh dựng lên, trống làng "tùng", khung hình phóng nhẹ (G07).
- **Mốc chuỗi 3/5/8/15** (`STREAK_MARKS`, G06): huy hiệu chuỗi cạnh HUD; ở 8 và 15 có cánh diều bay qua bàn.
- **Hiệp quyết định**: băng rôn "HIỆP QUYẾT ĐỊNH" và đồng hồ đổi màu khi vào 60 giây cuối (phần d).
- **Kết trận** (G08): "HẾT GIỜ!", các ô đếm lần lượt theo đội (đếm nhanh, lite thì hiện ngay), rồi chữ to "ĐỒNG LÀNG CỦA EM!" khi thắng, "HOÀ MÙA" khi hoà, "MÙA SAU NHÉ" khi thua.
- Giảm chuyển động (`prefers-reduced-motion`): chỉ đổi trạng thái ô, không bay, không rung.

### Nhạc và tiếng (G09)

- Chủ đề nhạc riêng tạo bằng mã qua `kitMusic`: sáo trúc và mõ, nhịp vừa, có lớp trống khi còn dưới 60 giây.
- Tiếng ngắn: "phập" khi cắm cờ, "cộc" khi đánh ô, "tùng" khi dựng pháo đài, chuông khi hết giờ.
- Mặc định bật; nút tắt nhạc và tắt âm có sẵn ở `CornerButtons`.

### Luồng màn (G10)

Sảnh (chọn cấp độ, nhân vật, luật 3 dòng) → ghép đối thủ (Bạn Máy) → đếm "Chuẩn bị, 3, 2, 1" → chơi (5/10/15/30 phút, có thể vào hiệp quyết định) → "HẾT GIỜ!" → đếm ô → kết quả: sao, số ô, số pháo đài, chuỗi dài nhất, từ sai để ôn, nút "Chơi ván nữa".

### Bảng câu hỏi (G11) và HUD (G12)

- Bàn ở trên, bảng câu ở dưới. Câu trắc nghiệm dùng 4 nút riêng như khay của Quán Bánh Mì (chữ 16 px, nút ≥ 44 px, lưới 2×2); các dạng câu khác dùng `QuestionScreen` của kit.
- HUD một dòng:
  - đồng hồ trận (mm:ss);
  - số ô của mỗi đội (thanh chia màu dọc theo cạnh trên);
  - huy hiệu chuỗi;
  - `CornerButtons`.
- **Chọn ô**: game tự nhắm sẵn một ô hợp lệ (ô trống gần nhất, nếu hết thì ô đội khác yếu nhất). Em chạm ô khác để đổi trong lúc câu đang hiện. Câu trả lời đúng sẽ dùng ô đang nhắm. Như vậy mỗi câu không thêm bước chạm, giữ nhịp 5 giây (Q3).

---

## (c) Chế độ chơi

| Chế độ | Có hợp không | Dựa vào code nào | Khuyến nghị |
|---|---|---|---|
| **Một mình với Bạn Máy** (em là 1 đội, máy là 1 đội) | Hợp nhất. Phiên chơi trên máy chủ đã có đủ: chấm câu, dựng `BattleState`, chống gian lận, bot theo `botPlan`. | `sessionService`, `battleState.ts`, `BattleArena`, mẫu `ArenaBattle`/`BanhMiBattle` | **Làm trước** (PR 1–3b). |
| **Một mình với 3 đội máy** (4 góc) | Hợp, vui hơn, nhưng HUD và bàn đông hơn, và máy phải tính đường đi của 3 bot. | như trên | Để sau, sau khi Đạt chơi thử 1 đối 1 (Q2). |
| **Phòng 1-1** (S2, hai em ở nhà) | Hợp về ý, nhưng phòng hiện chỉ gửi số câu đã trả lời và số câu đúng (`answered`/`correct`). Chiếm Ô cần biết **ô nào** bị chiếm, nên phải thêm danh sách nước đi vào tiến độ, có thể cả cột mới trong DB. Đây là việc ở hạ tầng dùng chung. | `rooms.ts` (`ROOM_GAMES`), `useRoomMatch`, `RoomGameHost`, `room-match-driver` | Làm sau, **PR 4 riêng**, nếu Đạt muốn. ⚠ công lớn (Q14). |
| **Trận lớp chia 2 đội** | Hợp về ý (cả lớp góp câu đúng cho đội, máy chiếu hiện bàn), nhưng không thể để 15 em cùng chọn ô. Máy chủ phải tự chọn ô cho đội theo luật. Cần thêm trạng thái bàn trong `matchService` và màn máy chiếu mới. | `matchService`, `balanceTeams` (`engine/teams.ts`), mẫu Kéo co lớp | Làm sau cùng (PR 5). Cho tới lúc đó, tạo trận lớp sẽ trả 409 `chiem-o-no-class`, giống Võ Đài và Quán Bánh Mì. ⚠ công lớn (Q15). |
| **Trận lớp 3–4 đội** | Chỉ có nghĩa ở trận lớp; `balanceTeams` hiện chia 2. | như trên | Gộp vào PR 5 nếu Đạt cần, không làm riêng. |

**Khuyến nghị tóm tắt:** làm chế độ một mình đấu 1 Bạn Máy trước, đi hết luồng như Quán Bánh Mì: luật thuần → giao diện trên trang thử kit → đăng ký sau cờ TẮT → hoàn thiện. Bật cờ xong, Đạt chơi thử, rồi mới quyết có làm 4 góc, phòng 1-1 hay trận lớp. Cả ba đều đụng hạ tầng dùng chung. (Đã duyệt 18/12.)

---

## (d) Máy chủ, chấm điểm và sao

### Ai tính bàn

**Máy chủ tính hết.** Bàn 6×6 là một phần của `BattleState` (trường tuỳ chọn `chiemO?`), dựng lại từ nhật ký phiên (session log) như mọi game:
- Máy em gửi câu trả lời kèm **ô đang nhắm**: một trường tuỳ chọn mới `cell` trong hành động `answer`, và trong mục `answer` của nhật ký.
- Máy chủ kiểm tra:
  - ô có trong bàn;
  - ô kề lãnh thổ của em;
  - ô không phải ô nhà được bảo vệ (Q4).
- Ô sai luật thì máy chủ **tự chọn ô hợp lệ** theo đúng quy tắc nhắm sẵn, chứ không từ chối câu trả lời (em không mất câu vì lỗi mạng hay chạm trễ).
- Nước của Bạn Máy tính theo seed của phiên (`botPlan` theo cấp độ, cách chọn ô cố định). Đề xuất máy đi **một nước sau mỗi câu của em** (như Kéo co: "bot kéo ở bước thứ k"), không chạy theo giờ thật, để phát lại nhật ký luôn ra cùng một bàn (Q12).

### Chống gian lận

- Đáp án và kết quả câu do máy chủ chấm.
- **Luật "trả lời quá nhanh" riêng cho Chiếm Ô (PR 3b, `fieldClaimVerdict` trong `src/server/fieldClaimSession.ts`).** Luật chung (`assessTimings`: cứ 3 câu quá nhanh là gắn cờ) dành cho trận ngắn; trận 10–30 phút có hàng trăm câu nên vài cú bấm vội rải rác sẽ bị gắn cờ oan. Chiếm Ô gắn cờ khi có MỘT trong các điều sau:
  1. Có câu trả lời trước khi câu kịp hiện (giống luật chung).
  2. Ít nhất **3** câu quá nhanh **và** chúng chiếm từ **30 %** số câu đã trả lời thật trở lên (câu hết giờ không tính vào mẫu số).
  3. Một **cửa sổ trượt**: trong 10 câu liên tiếp bất kỳ có từ **6** câu quá nhanh trở lên (bắt kiểu chơi đàng hoàng rồi bấm bừa một đoạn).
  4. Câu viết dài mà gõ nhanh hơn sức người (giống luật chung).
  5. Từ 5 câu trở lên, trung bình dưới 1 giây một câu (giống luật chung).
- Luật chung `assessTimings` KHÔNG đổi; 7 game khác vẫn dùng nó. Phiên Chiếm Ô bị gắn cờ thì không lưu kết quả, như mọi game.
- Máy em không gửi bàn, không gửi số ô; chỉ gửi đáp án và ô nhắm.
- Phiên thử khi cờ còn tắt (`?thu-chiem-o=1`) được ghi dấu trong nhật ký, giống PR 3b của Quán Bánh Mì. Nhờ đó lần chốt thứ hai và lượt quét gửi lại vẫn chấm theo luật Chiếm Ô, và không trả điểm hai lần.

### Thời lượng, hiệp quyết định và kết thúc (đã duyệt 18/12; hiệp quyết định ĐÃ DUYỆT 19/12, thay quyết định 18/12)

- **Thời lượng**: gia sư chọn 5, 10, 15 hoặc 30 phút **ở Giao bài** (N1; Studio làm sau, cùng trận lớp ở PR 5). Bài giao trước đó tính 10 phút. Chơi thử (`?thu-chiem-o=1`, trang thử kit) luôn 5 phút (N2). **Mặc định 10, tối đa 30.** Giá trị khác bị máy chủ đưa về 10.
- **Đồng hồ ở máy chủ**, tính từ lúc bắt đầu câu đầu tiên. Máy em chỉ hiện giờ.
- **Hiệp quyết định** (ĐÃ DUYỆT 19/12, thay quyết định 18/12): luôn là **60 giây cuối** của mỗi ván, dù bàn đã kín hay chưa. Ván 5 phút thì hiệp bắt đầu ở phút thứ 4; ván 30 phút thì ở phút thứ 29. Ván dài 60 giây trở xuống thì không có hiệp riêng. Bàn kín **không** còn làm cắt thời gian. Hết hiệp thì đếm ô để phân thắng thua.
- **Xét thắng khi hết giờ** (kể cả hết hiệp quyết định):
  1. đội nhiều ô hơn thắng;
  2. bằng ô thì đội nhiều pháo đài hơn thắng;
  3. vẫn bằng thì đội nhiều câu đúng hơn thắng;
  4. vẫn bằng thì hoà.
- **Kết thúc sớm**: khi một đội chỉ còn ô nhà, đội kia thắng ngay.

### Phiên dài, rớt mạng và giờ máy chủ

- **Phiên và token trên máy chủ phải sống ít nhất 35 phút** (30 phút chơi, cộng sảnh, đếm ngược và lúc chốt). Token phiên hiện sống 24 giờ (`SESSION_TTL_MS`). PR 3 vẫn phải kiểm mọi giới hạn khác trên đường đi: nơi lưu phiên, lượt quét gửi lại, luật "trả lời quá nhanh/quá chậm", và giới hạn số câu trong một phiên.
- **Rớt mạng**: đồng hồ máy chủ vẫn chạy. Em vào lại (cùng token) thì chơi tiếp với bàn và giờ còn lại do máy chủ tính. Thời gian mất kết nối không được trả lại. Hết giờ trong lúc em vắng thì máy chủ chốt trận theo bàn lúc đó.
- **Phòng 1-1 (PR 4)**: hạn 10 phút của phòng chỉ là thời gian **chờ ghép**. Trận đang chơi không bị đóng theo hạn đó; nó chạy theo thời lượng gia sư chọn (tối đa 30 phút).

### Sao và điểm

- Sao (Q13, đã duyệt): `starsFor` tính trên **cả ván** (mọi câu đã trả lời, gồm câu lặp), cộng điều kiện thắng: thắng thì ít nhất 2 sao; 3 sao khi thắng và đúng ≥ 80%.
- Điểm lưu như mọi game (`scoreBattle`; `boss_defeated` = thắng). Không cần bảng mới, không cần migration.

### Cờ game, Giao bài và các chỗ đăng ký

- `GAME_FLAGS.<id> = false` cho tới khi Đạt chơi thử xong. Khi cờ tắt, game không hiện ở trang chủ, ở Giao bài hay ở trận lớp.
- Giao bài: lựa chọn chỉ có khi cờ bật (giống `arenaLessonOption`, `banhMiLessonOption`); thêm alias trong `LESSON_GAME_ALIASES`.
- Thứ tự trong danh sách game: sau Quán Bánh Mì (cuối danh sách).
- Thử trên Preview khi cờ còn tắt: `?thu-chiem-o=1` (giống `?thu-banh-mi=1`).

---

## (e) Chia PR

Mỗi PR liệt kê **file dùng chung** cần Đạt cấp quyền riêng. File của riêng game (`src/engine/chiemo.ts`, `src/components/games/chiemo/*`, test mới) không cần hỏi.

### PR docs: XONG

`docs/chiem-o-ke-hoach.md`. Không có code.

### PR 1: luật thuần, bot và test (không có giao diện): XONG (#135)

- **File riêng:** `src/engine/chiemo.ts`:
  - bàn 6×6 và ô kề;
  - chiếm ô, lung lay, pháo đài, ô nhà;
  - nước tự nhắm;
  - nước của bot theo seed và cấp độ;
  - kết thúc, người thắng, sao;
  - dựng lại bàn từ danh sách câu trả lời.
- **File dùng chung:** `src/engine/battleState.ts`, chỉ thêm trường tuỳ chọn `chiemO?`. `tests/battle-state-golden.test.ts` phải qua, không sửa.
- **Test:** `tests/chiemo.test.ts`, khoảng 18–22 ca:
  - ô kề ở góc, cạnh, giữa bàn;
  - đánh 2 lần mới đổi chủ;
  - pháo đài ở câu đúng thứ 3;
  - ô sai luật thì tự chọn ô hợp lệ;
  - hết giờ, kết thúc sớm, hoà;
  - bot cùng seed cùng nước;
  - `BattleState` của 7 game kia không đổi.
- **Rủi ro:** thấp. Chỉ thêm, chưa có đường vào.

### PR 2: giao diện trên `/game-kit-demo`: XONG (#136)

- **File riêng:** `src/components/games/chiemo/`:
  - `ChiemOBoard.tsx` (bàn SVG);
  - `chiemOScene.tsx` (cảnh 3 lớp);
  - `chiemOFlow.ts`, `chiemOMusic.ts`, `chiemOWords.ts`;
  - `ChiemODemo.tsx`.
- **File dùng chung:** `KitDemo.tsx` (chỉ thêm nút "Thử Chiếm Ô").
- **Test:** `tests/chiemo-flow.test.ts`:
  - cỡ ô ≥ 44 px ở 360/375/414;
  - không tràn ngang;
  - không dùng `bg-background`/`text-foreground`;
  - luồng sảnh → kết quả.
- **Rủi ro:** G14 khung hình (36 ô cùng hiệu ứng), G15 màn nhỏ (xem phần f).

### PR 3: đăng ký game sau cờ TẮT: XONG (#137)

**Các quyết định nhỏ của PR 3 (đã duyệt):**

- Thời lượng gia sư chọn lưu trong `settings.extra.fieldMinutes` của Bài; trận đọc `config.fieldMinutes`, thiếu hoặc lạ thì 10 phút; chơi thử luôn 5 phút.
- Đồng hồ trận chạy từ câu đầu tiên máy chủ phát (luồng cast: lần `ready` đầu), không tính sảnh.
- Câu hỏi dựng dần theo seed của phiên: số câu đã trả lời cộng 3 câu đón trước; câu lặp lại là bản sao có id mới.
- Câu đúng nhưng trả lời quá nhanh không cắm cờ ô nào.
- Hoà mùa: kết quả lưu như thua, màn kết hiện chữ "Hoà mùa".
- Nhật ký phiên Chiếm Ô giữ tới 2400 mục (game khác vẫn 200).
- Sao và điểm chỉ tính trên các câu đã trả lời.
- Trang chủ: thẻ game thêm SAU `WORLDS_ON`, chỉ khi cờ bật.
- Trận lớp trả 409 `chiem-o-no-class`.
- Sửa thêm `app/api/session/answer/route.ts` (1 dòng) và `src/server/matchService.ts` (add-only), Đạt duyệt khi làm.

- **File dùng chung** (giống PR 3 của Quán Bánh Mì):
  - `src/engine/types.ts` (`GameMode`, thứ tự; thêm thời lượng trận tuỳ chọn vào cấu hình trận, mặc định 10 phút);
  - chỗ chuẩn hoá cấu hình trận (`normalizeConfig`): chỉ nhận 5/10/15/30;
  - Giao bài: chỗ gia sư chọn thời lượng 5/10/15/30 (`lesson-draft.ts`, màn Giao bài `AssignLessonView.tsx`, kiểm ở `src/server/lessons.ts`); bài giao trước đó tính 10 phút. **Chưa làm ở Studio** (N1);
  - chơi thử (`?thu-chiem-o=1`) luôn 5 phút (N2);
  - `src/engine/gameModes.ts`;
  - `src/config/gameFlags.ts` (cờ, tham số thử);
  - `src/engine/session.ts` (thêm `cell?` vào mục `answer`, add-only);
  - `src/server/sessionService.ts`:
    - ctx;
    - nhận `cell` trong `act`;
    - chốt điểm;
    - `CAST_FLOW_GAMES`;
  - `src/server/lessons.ts` (alias);
  - `src/config/playChoices.ts`;
  - `src/content/game_guides.json`;
  - `src/components/BattleArena.tsx` (nhánh chọn màn chơi).
- **File riêng:** `ChiemOBattle.tsx`, `ChiemOScreens.tsx`.
- **Test cũ có thể phải sửa:** danh sách game trong `tests/gameModes.test.ts` và `tests/arena-session.test.ts` (thêm id mới vào cuối danh sách). Sẽ liệt kê từng dòng khi làm.
- **Test mới:** `tests/chiemo-session.test.ts`:
  - chấm trên máy chủ;
  - ô gửi sai luật;
  - phát lại nhật ký ra cùng bàn;
  - hết giờ do máy chủ (5/10/15/30, mặc định 10, giá trị lạ về 10);
  - hiệp quyết định là 60 giây cuối (19/12); xét thắng ô → pháo đài → câu đúng → hoà;
  - phiên sống qua 35 phút; rớt mạng rồi vào lại thì chơi tiếp, giờ không được trả lại;
  - cờ tắt thì không có đường vào;
  - cô lập với 7 game kia.
- **Rủi ro:** cao nhất. Chạm vào sessionService và hành động `answer` mà mọi game dùng. Cách giảm: chỉ thêm, trường `cell` tuỳ chọn, golden test và test cô lập.

### PR 3b: hoàn thiện trước khi bật cờ

Đã làm sẵn ở PR 3: 409 trận lớp, dấu thử trong nhật ký, Giao bài lọc theo cờ, thẻ thử trên trang chủ.

**Đã làm trong PR 3b:**

- Luật "trả lời quá nhanh" theo tỉ lệ và cửa sổ trượt (xem mục Chống gian lận).
- Test cô lập trong `tests/fieldclaim-session.test.ts`: một phiên Chiếm Ô chạy xen kẽ, cùng máy chủ và cùng kho phiên, với từng game trong 7 game kia và trận Đấu Boss. Kết quả và bàn cuối phải giống hệt lúc game đó chạy một mình. Cờ TẮT thì game không lộ ở trang chủ, Giao bài hay trận lớp.

**Còn lại, chờ Đạt:**

- **Đường vào trận từ Bài.** Hiện Bài chỉ có "Luyện nhanh" (thẻ trên máy em) và "Đấu với bạn" (phòng S2). Chưa có đường nào từ Bài vào phiên máy chủ (`sessionService`), nên `fieldMinutes` của Bài chưa tới được trận. Làm đường này cần sửa file ngoài danh sách được phép.
- **Ván bỏ dở.** Chọn một trong các cách đã đề xuất (chốt khi em vào lại; hạn chót riêng; hàng quét riêng). Cách 2 và 3 phải sửa `sessionStore.ts`.
- G15 đo thật ở 360/375/414, sáng và tối.

### PR 4 (tuỳ chọn): phòng 1-1 trên hạ tầng S2

- **File dùng chung:**
  - `src/server/rooms.ts` (`ROOM_GAMES`, tiến độ có danh sách nước đi);
  - `roomService.ts`;
  - route `progress`;
  - `useRoomMatch`, `room-match-driver.ts`, `DuelRoomView.tsx`;
  - có thể cần **migration** (cột lưu nước đi của phòng).
- Hạn 10 phút của phòng chỉ là thời gian chờ ghép; trận đang chơi không bị đóng (phần d).
- **Rủi ro:** cao. Đụng Kéo co, Đua thuyền và Võ Đài trong phòng. ⚠ Cần Đạt duyệt riêng (Q14).

### PR 5 (tuỳ chọn): trận lớp chia đội

- **File dùng chung:**
  - `matchService.ts`, trạng thái trận;
  - `engine/teams.ts` (chia 3–4 đội);
  - màn máy chiếu;
  - màn gia sư;
  - Studio (form tạo trận): thêm chỗ chọn thời lượng 5/10/15/30 cho trận lớp (N1).
- **Rủi ro:** cao nhất trong các PR tuỳ chọn. ⚠ (Q15).

Ước tính PR 1–3b: **45–55 ca test mới**.

---

## (f) Rủi ro và cách thử

| Rủi ro | Mức | Cách giảm | Cách thử |
|---|---|---|---|
| Làm hỏng 7 game đang chạy khi đăng ký và thêm `cell` vào câu trả lời | **Cao nhất** | Chỉ thêm; trường tuỳ chọn; cờ tắt. | Golden test; test cô lập giữa các game; so `BattleState` trước/sau. |
| G15: bàn 6×6 trên 360 px | Cao | Bàn rộng 344 px → ô 55 px (rãnh 3 px), trên ngưỡng 44 px. Máy cao dưới 700 px thì bàn thu về 6 × 46 = 276 px khi câu hỏi hiện. Không bao giờ dưới 44 px; nếu thiếu chỗ thì thu bảng câu chứ không thu ô. | Test tĩnh cỡ ô ở 360/375/414; chụp màn sáng và tối; không tràn ngang. |
| G15: bàn + bảng câu + HUD không vừa chiều cao (iPhone SE còn khoảng 560 px sau thanh trình duyệt) | Cao | HUD một dòng 44 px; bàn 276 px; bảng câu khoảng 230 px với 4 nút 2×2. Câu dài thì bảng cuộn trong, bàn không bị che. | Chụp ở 360×640 và 375×667. |
| G15: chạm nhầm ô khi đổi ô nhắm | Vừa | Ô ≥ 44 px; chỉ ô hợp lệ mới nhận chạm; ô đang nhắm có viền đậm. Chạm nhầm cũng không mất gì vì chưa trả lời. | Thử tay trên máy thật. |
| G14: khung hình khi 36 ô có hiệu ứng | Vừa | Bàn là một SVG tĩnh. Mỗi lần chỉ diễn hoạt ô vừa đổi. Gợn nước và lúa lay chạy bằng CSS, tắt ở chế độ lite. `useFxLevel` tự xuống lite dưới 45 khung hình/giây. | Đo khung hình trên điện thoại tầm trung; video 60 giây cho Đạt (G16). |
| Màu đội: xanh lá lẫn với ruộng, em mù màu | Vừa | Cờ có hoạ tiết riêng; viền ô đậm theo đội; tương phản ≥ 3:1 cho hình, chữ ≥ 4,5:1. | Kiểm bằng bộ giả lập mù màu; ảnh chụp cho Đạt. |
| Ván dài: 10 phút khoảng 80–100 câu, 30 phút có thể tới 300 câu, bài thường chỉ 10–20 từ | Vừa | Lặp câu theo seed như Quán Bánh Mì (bản sao có id `id + REVIEW_ID_STEP × n`); nhật ký phiên lớn dần nên phải đo kích thước và thời gian phát lại. | Test bài 5 từ với ván 30 phút; đo thời gian phát lại nhật ký. |
| Phiên hoặc token hết hạn giữa ván 30 phút; rớt mạng | Vừa | Phiên sống ≥ 35 phút; giờ máy chủ; vào lại thì chơi tiếp. | Test đồng hồ giả qua 35 phút; test rớt mạng rồi vào lại. |
| Trẻ nhỏ thấy luật khó (kề, lung lay, pháo đài) | Vừa | Game tự nhắm sẵn; luật 3 dòng ở sảnh; trận đầu có gợi ý chạm. | Thử với 1–2 em lớp nhỏ. |
| Âm thanh iOS bị chặn, tiếng dồn dập | Thấp | Bật sau lần chạm đầu; tiếng ngắn và nhỏ. | Thử iPhone, chế độ im lặng bật/tắt. |
| Bản quyền, giống game có sẵn | Thấp | Tên, hình, luật chi tiết và cảnh là của ta (G17). | Đạt duyệt hình ở PR 2. |

---

## (g) Câu hỏi cho Đạt: ĐÃ DUYỆT 18/12

Q1–Q19 đã được Đạt duyệt theo đề xuất ngày 18/12. Những câu bị thay đổi ghi rõ bên dưới. ⚠ = ảnh hưởng lớn tới công sửa.

| Câu | Nội dung đã duyệt | Trạng thái |
|---|---|---|
| Q1 | Tên hiển thị "Cắm Cờ Đồng Làng" (tên phụ "Chiếm ô từ vựng"); tên trong code `field_claim`. | ĐÃ DUYỆT 18/12 |
| Q2 ⚠ | Chơi một mình: 1 đối 1 với Bạn Máy trước; 4 góc làm sau khi Đạt chơi thử. | ĐÃ DUYỆT 18/12 |
| Q3 | Game tự nhắm sẵn một ô, em chạm để đổi. | ĐÃ DUYỆT 18/12 |
| Q4 | Mỗi đội bắt đầu với 1 ô góc; ô nhà không bị chiếm. | ĐÃ DUYỆT 18/12 |
| Q5 | Ô kề 4 hướng. | ĐÃ DUYỆT 18/12 |
| Q6 ⚠ | Chuỗi đúng 3, 6, 9… biến **ô vừa chiếm** thành pháo đài; pháo đài cần 3 lần đánh mới hạ. | ĐÃ DUYỆT 18/12 |
| Q7 | Ô lung lay tự lành sau 2 câu nếu không bị đánh tiếp. | ĐÃ DUYỆT 18/12 |
| Q8 ⚠ | **Thay đổi:** thời lượng do gia sư chọn 5/10/15/30 phút, mặc định 10, đồng hồ ở máy chủ. Hiệp quyết định luôn là 60 giây cuối của ván (ĐÃ DUYỆT 19/12, thay "hết ô trống thì cắt còn 60 giây" của 18/12). Xét thắng: ô → pháo đài → câu đúng → hoà. Kết thúc sớm khi một đội chỉ còn ô nhà. Chi tiết ở phần (d). | ĐÃ DUYỆT 18/12 |
| Q9 | Trả lời sai không mất gì, chỉ mất chuỗi. | ĐÃ DUYỆT 18/12 |
| Q10 ⚠ | Mỗi câu 8/6/5 giây theo cấp độ, áp dụng cho mọi thời lượng (5–30 phút). | ĐÃ DUYỆT 18/12 |
| Q11 | Bài ít từ thì lặp câu theo seed cho cả ván dài (10 phút có thể 80–100 câu), không ưu tiên từ sai. | ĐÃ DUYỆT 18/12 |
| Q12 | Bạn Máy đi một nước sau mỗi câu của em. Độ chính xác theo cấp độ là hằng số riêng `FIELD_BOT_ACCURACY`: cấp 4–5 là 75–80 %, các cấp thấp giảm cùng tỉ lệ (ĐÃ DUYỆT 19/12). Máy chủ phát lại chắc chắn. Khi em rớt mạng thì máy cũng đứng; đồng hồ vẫn chạy. | ĐÃ DUYỆT 18/12 |
| Q13 | Sao: `starsFor` trên cả ván, thắng thì ít nhất 2 sao, 3 sao khi thắng và đúng ≥ 80%. | ĐÃ DUYỆT 18/12 |
| Q14 ⚠ | Phòng 1-1 (PR 4) để sau khi bật cờ; hạn 10 phút của phòng chỉ là thời gian chờ ghép. | ĐÃ DUYỆT 18/12 |
| Q15 ⚠ | Trận lớp (PR 5) để sau cùng, 2 đội trước; cho tới lúc đó trả 409 `chiem-o-no-class`. | ĐÃ DUYỆT 18/12 |
| Q16 | Cảnh đồng làng, **vẽ bằng mã trong `src/`**; không nhập từ `_canh-viet-nam/`. | ĐÃ DUYỆT 18/12 |
| Q17 | Màu đội theo 4 nhân vật, có hoạ tiết cờ riêng. | ĐÃ DUYỆT 18/12 |
| Q18 | Nhạc sáo trúc và mõ, thêm trống khi còn dưới 60 giây, mặc định bật. | ĐÃ DUYỆT 18/12 |
| Q19 | Thử trên Preview bằng `?thu-chiem-o=1` khi cờ còn tắt. | ĐÃ DUYỆT 18/12 |

### Câu hỏi bổ sung: ĐÃ DUYỆT 18/12

| Câu | Nội dung đã duyệt | Trạng thái |
|---|---|---|
| N1 | Gia sư chọn thời lượng **chỉ ở Giao bài** (PR 3). Studio chỉ thêm khi có trận lớp (PR 5). Bài giao trước đó tính 10 phút. | ĐÃ DUYỆT 18/12 |
| N2 | Chơi thử (`?thu-chiem-o=1` và trang thử kit) luôn 5 phút. | ĐÃ DUYỆT 18/12 |

**Không còn câu hỏi mở.**
