# Danh sách 100 từ A1 thông dụng sau lọc rác (để duyệt)

- Ngày xuất: `2026-12-05`
- Nguồn: chỉ dùng dữ liệu thô đã có trong `data-raw/` (`viwiktionary` + `CEFR-J 1.5`), **không tự bịa nghĩa**.
- Script tạo dữ liệu: [`scripts/dictionary/survey-viwiktionary-cefrj.mjs`](../scripts/dictionary/survey-viwiktionary-cefrj.mjs)
- Chú thích cờ tự động: `missing_no_gloss` (có mục `en` nhưng bị `no-gloss`), `missing_no_en_entry` (không có mục `en` trong file thô), `missing_all_junk` (toàn bộ nghĩa là rác bị lọc), `possible_related_spill` (mục có `related[].senses` dài, cần kiểm tra xem nghĩa chính có bị đẩy nhầm vào thành ngữ không).

| # | Từ | Từ loại (CEFR-J) | Nghĩa chính sau lọc | Nghĩa phụ (nếu có) | Trạng thái / Ghi chú duyệt |
|---:|---|---|---|---|---|
| 1 | `be` | be-verb | [verb] Đang. | [verb] Bị, được. | Nghĩa 1 là nghĩa trợ động từ tiếp diễn ("Đang."); nghĩa "thì, là, ở" nằm sau. |
| 2 | `have` | have-verb | [verb] Có. | [verb] Nhận được, biết được. | Cờ `related_spill` |
| 3 | `do` | do-verb | [verb] Làm, thực hiện. | [verb] Làm, làm cho, gây cho. | Cờ `related_spill` |
| 4 | `go` | noun, verb | [verb] Đi, đi đến, đi tới. | [verb] Thành, thành ra, hoá thành. | Cờ `related_spill` |
| 5 | `come` | verb | [verb] Đến, tới, đi đến, đi tới, đi lại. | [verb] Sắp đến, sắp tới. | Cờ `related_spill` |
| 6 | `get` | verb | [verb] Được, có được, kiếm được, lấy được. | [verb] Nhận được, xin được, hỏi được. | Ổn (chờ duyệt) |
| 7 | `make` | noun, verb | [verb] Làm, chế tạo. | [verb] Sắp đặt, xếp đặt, dọn, thu dọn, sửa soạn, chuẩn bị. | Cờ `related_spill` |
| 8 | `see` | verb | [verb] Thấy, trông thấy, nhìn thấy; xem, quan sát, xem xét. | [verb] Xem, đọc (trang báo chí). | Cờ `related_spill` |
| 9 | `know` | verb | [verb] Biết; hiểu biết. | [verb] Biết, nhận biết; phân biệt được. | Ổn (chờ duyệt) |
| 10 | `want` | noun, verb | [verb] Thiếu, không có. | [verb] Cần, cần có, cần dùng. | Nghĩa 1 trên viwiktionary là nghĩa cổ ("Thiếu, không có."); nghĩa "muốn" nằm sau. |
| 11 | `like` | conjunction, preposition, verb | [prep] Như. | [verb] Thích ưa, chuộng, yêu. | CEFR-J A1 có cả prep/verb; nghĩa 1 lấy theo prep ("Như."). |
| 12 | `love` | noun, verb | [noun] Lòng yêu, tình thương. | [noun] Tình yêu, mối tình, ái tình. | Ổn (chờ duyệt) |
| 13 | `eat` | verb | **(THIẾU — không có nghĩa hợp lệ trong dữ liệu thô)** | — | Thiếu (`no-gloss`) |
| 14 | `drink` | noun, verb | [noun] Đồ uống, thức uống. | [noun] Rượu mạnh ((cũng) strong drink). | Cờ `related_spill` · CEFR-J A1 có cả noun/verb; viwiktionary xếp noun trước. |
| 15 | `read` | verb | [verb] Đọc. | [verb] Học, nghiên cứu. | Ổn (chờ duyệt) |
| 16 | `write` | verb | [verb] Viết. | [verb] Viết thư, giao dịch thư từ. | Cờ `related_spill` |
| 17 | `play` | noun, verb | [noun] Sự vui chơi, sự nô đùa, sự đùa giỡn; trò chơi, trò đùa. | [noun] Sự đấu, sự chơi; trận đấu; cách chơi, lối chơi. | Cờ `related_spill` · CEFR-J A1 có cả noun/verb; viwiktionary xếp noun trước. |
| 18 | `run` | noun, verb | [noun] Sự chạy. | [noun] Cuộc hành trình ngắn, cuộc đi tham quan ngắn; cuộc đi dạo, cuộc đi chơi. | Cờ `related_spill` · CEFR-J A1 có cả noun/verb; viwiktionary xếp noun trước. |
| 19 | `walk` | noun, verb | [noun] Sự đi bộ; sự bước. | [noun] Sự dạo chơi. | Cờ `related_spill` · CEFR-J A1 có cả noun/verb; viwiktionary xếp noun trước. |
| 20 | `work` | noun, verb | [noun] Sự làm việc; việc, công việc, công tác. | [noun] Việc làm; nghề nghiệp. | Cờ `related_spill` · CEFR-J A1 có cả noun/verb; viwiktionary xếp noun trước. |
| 21 | `study` | noun, verb | [verb] Học; nghiên cứu. | [verb] Chăm lo, chăm chú. | Ổn (chờ duyệt) |
| 22 | `live` | adjective, verb | [verb] Sống. | [verb] Ở, trú tại. | Cờ `related_spill` |
| 23 | `can` | modal auxiliary, noun | [verb] Có thể, có khả năng. | [verb] Có thể, được phép. | Ổn (chờ duyệt) |
| 24 | `should` | modal auxiliary | **(THIẾU — không có nghĩa hợp lệ trong dữ liệu thô)** | — | Thiếu (đã lọc rác: .; .; .; .; .) |
| 25 | `family` | noun | [noun] Gia đình, gia quyến. | [noun] Con cái trong gia đình. | Cờ `related_spill` |
| 26 | `mother` | noun | [noun] Mẹ, mẹ đẻ. | [noun] Mẹ. | Cờ `related_spill` |
| 27 | `father` | noun | [noun] Cha, bố. | [noun] người cha, người đẻ ra, người sản sinh ra. | Ổn (chờ duyệt) |
| 28 | `baby` | noun | **(THIẾU — không có nghĩa hợp lệ trong dữ liệu thô)** | — | Thiếu (`no-gloss`) |
| 29 | `grandpa` | noun | **(THIẾU — không có nghĩa hợp lệ trong dữ liệu thô)** | — | Thiếu (đã lọc rác: Nhuấy &.) |
| 30 | `child` | noun | [noun] Đứa bé, đứa trẻ. | [noun] Đứa con. | Ổn (chờ duyệt) |
| 31 | `friend` | noun | [noun] Người bạn. | [noun] Người quen sơ, ông bạn. | Ổn (chờ duyệt) |
| 32 | `man` | noun, verb | [noun] Người, con người; loài người. | [noun] Đàn ông, nam nhi. | Ổn (chờ duyệt) |
| 33 | `woman` | noun | [noun] Đàn bà, phụ nữ. | [noun] Giới đàn bà, nữ giới. | Ổn (chờ duyệt) |
| 34 | `boy` | noun | [noun] Con trai, thiếu niên; con trai (con đẻ ra). | [noun] Học trò trai, học sinh nam. | Cờ `related_spill` |
| 35 | `girl` | noun | [noun] Con gái. | [noun] Cô gái giúp việc (trong gia đình). | Ổn (chờ duyệt) |
| 36 | `name` | noun, verb | [noun] Tên, danh. | [noun] Danh nghĩa. | Ổn (chờ duyệt) |
| 37 | `teacher` | noun | [noun] Giáo viên, cán bộ giảng dạy. | — | Ổn (chờ duyệt) |
| 38 | `student` | noun | [noun] Học sinh đại học, sinh viên. | [noun] Người nghiên cứu (một vấn đề gì). | Ổn (chờ duyệt) |
| 39 | `school` | noun | [noun] Trường học, học đường. | [noun] Trường sở, phòng học. | Ổn (chờ duyệt) |
| 40 | `classroom` | noun | [noun] Phòng đọc. | — | Nghi sai/thiếu nghĩa chính: chỉ có "Phòng đọc.", thiếu "phòng học/lớp học". |
| 41 | `book` | noun, verb | [noun] Sách. | [noun] Sổ sách kế toán. | Ổn (chờ duyệt) |
| 42 | `pen` | noun | [noun] Bút lông chim (ngỗng). | [noun] Bút, ngòi bút. | Nghĩa 1 trên viwiktionary là nghĩa cũ ("Bút lông chim"); nghĩa "cây bút" nằm sau. |
| 43 | `paper` | noun | [noun] Giấy. | [noun] Giấy tờ, giấy má (giấy chứng minh, hồ sơ... ). | Ổn (chờ duyệt) |
| 44 | `class` | noun, verb | [noun] Giai cấp. | [noun] Hạng, loại. | Nghĩa 1 trên viwiktionary là "Giai cấp."; nghĩa "lớp học" nằm sau. |
| 45 | `office` | noun | [noun] Sự giúp đỡ. | [noun] Nhiệm vụ. | Cờ `related_spill` · Nghi rơi nghĩa chính vào related[].senses ("Cơ quan, sở, văn phòng..."). |
| 46 | `job` | noun | [noun] việc, việc làm, công việc; việc làm thuê, việc làm khoán. | [noun] Công ăn việc làm. | Cờ `related_spill` |
| 47 | `doctor` | noun | [noun] Bác sĩ y khoa. | [noun] Tiến sĩ. | Ổn (chờ duyệt) |
| 48 | `people` | noun | [noun] Nhân dân, dân chúng, quần chúng. | [noun] Người. | Ổn (chờ duyệt) |
| 49 | `water` | noun, verb | [noun] Nước. | [verb] Tặng nước (cho động vật). | Ổn (chờ duyệt) |
| 50 | `food` | noun | [noun] Đồ ăn, thức ăn, món ăn. | [noun] Dinh dưỡng. | Ổn (chờ duyệt) |
| 51 | `apple` | noun | [noun] Quả táo, quả táo tây. [từ thế kỷ IX] | [noun] Loại rau quả, hay bất kỳ sản phẩm khác do thực vật tạo ra, giống với quả táo tây; dùng (với các từ được chỉ định) để gọi tên cho loại trái cây cụ thể nào đó, ví dụ như custard apple, rose apple, thorn apple, v.v. [từ thế kỷ IX] | Còn dính nhãn nguồn cũ "[từ thế kỷ IX]". |
| 52 | `banana` | noun | [noun] Cây chuối. | [noun] Quả chuối. | Nghĩa 1 là "Cây chuối."; nghĩa "quả chuối" nằm sau. |
| 53 | `bread` | noun | [noun] Bánh mì. | [noun] Miếng ăn, kế sinh nhai. | Cờ `related_spill` |
| 54 | `milk` | noun | [noun] Sữa. | [noun] Nhựa mủ (cây), nước (dừa... ). | Ổn (chờ duyệt) |
| 55 | `coffee` | noun | [noun] Cà phê. | [noun] Bột cà phê. | Ổn (chờ duyệt) |
| 56 | `house` | noun, verb | [noun] Nhà ở, căn nhà, tòa nhà. | [noun] Nhà, chuồng. | Cờ `related_spill` |
| 57 | `home` | adverb, noun | [noun] Nhà, chỗ ở. | [noun] Nhà, gia đình, tổ ấm. | Cờ `related_spill` |
| 58 | `room` | noun, verb | [noun] Buồng, phòng. | [noun] Cả phòng (những người ngồi trong phòng). | Ổn (chờ duyệt) |
| 59 | `bed` | noun | [noun] Cái giường: cái đồ gỗ cho ngủ. | [noun] Nền. | Cờ `related_spill` |
| 60 | `table` | noun | **(THIẾU — không có nghĩa hợp lệ trong dữ liệu thô)** | — | Thiếu (`no-gloss`) |
| 61 | `chair` | noun | [noun] Ghế. | [noun] Chức giáo sư đại học. | Ổn (chờ duyệt) |
| 62 | `door` | noun | [noun] cửa, cửa ra vào (nhà, xe ô tô... ). | [noun] Cửa ngõ, con đường. | Ổn (chờ duyệt) |
| 63 | `window` | noun | [noun] Cửa sổ. | [noun] Cửa kính (ô tô, xe lửa). | Ổn (chờ duyệt) |
| 64 | `bag` | noun | [noun] Bao, túi, bị, xắc, cặp. | [noun] Va li. | Cờ `related_spill` |
| 65 | `phone` | noun, verb | [noun] Điện thoại, máy điện thoại, dây nói, phôn. | [noun] Âm tỏ lời nói. | Ổn (chờ duyệt) |
| 66 | `computer` | noun | [noun] Máy tính, máy vi tính, máy điện toán, máy tính điện tử | — | Ổn (chờ duyệt) |
| 67 | `car` | noun | [noun] Xe ô tô; xe. | [noun] Toa (xe lửa, xe điện). | Ổn (chờ duyệt) |
| 68 | `bus` | noun | [noun] Xe buýt. | [noun] Máy bay; ô tô; mô tô. | Cờ `related_spill` |
| 69 | `cat` | noun | [noun] Con mèo. | [noun] Thú thuộc giống mèo (sư tử, hổ, báo...). | Ổn (chờ duyệt) |
| 70 | `dog` | noun | [noun] Chó. | [noun] Chó săn. | Cờ `related_spill` |
| 71 | `bird` | noun | [noun] Con chim. | [noun] Gã, thằng cha. | Cờ `related_spill` |
| 72 | `sun` | noun | [noun] Mặt trời, vừng thái dương. | [noun] Ánh nắng, ánh mặt trời. | Ổn (chờ duyệt) |
| 73 | `time` | noun, verb | [noun] Thời gian, thì giờ. | [noun] Thời, thời buổi, mùa. | Cờ `related_spill` |
| 74 | `day` | noun | [noun] Ban ngày. | [noun] Ngày. | Cờ `related_spill` |
| 75 | `morning` | noun | [noun] Buổi sáng. | [noun] Buổi bình minh. | Ổn (chờ duyệt) |
| 76 | `night` | noun | [noun] Đêm, tối, cảnh tối tăm. | — | Ổn (chờ duyệt) |
| 77 | `good` | adjective, noun | [adj] Tốt, hay, tuyệt. | [adj] Tử tế, rộng lượng, thương người; có đức hạnh, ngoan. | Cờ `related_spill` |
| 78 | `bad` | adjective | [adj] xấu | [noun] Hàng xấu. | Ổn (chờ duyệt) |
| 79 | `best` | adjective, adverb | **(THIẾU — không có nghĩa hợp lệ trong dữ liệu thô)** | — | Thiếu (không có mục `en`) |
| 80 | `big` | adjective | [adj] To, lớn. | [adj] Bụng to, có mang, có chửa. | Ổn (chờ duyệt) |
| 81 | `small` | adjective | [adj] Nhỏ, bé, chật. | [adj] Nhỏ, yếu. | Ổn (chờ duyệt) |
| 82 | `new` | adjective | **(THIẾU — không có nghĩa hợp lệ trong dữ liệu thô)** | — | Thiếu (`no-gloss`) |
| 83 | `old` | adjective | [adj] Già. | [adj] Già giặn, có kinh nghiệm, lão luyện. | Ổn (chờ duyệt) |
| 84 | `happy` | adjective | [adj] Vui sướng, vui lòng (một công thức xã giao). | [adj] May mắn, tốt phúc. | Ổn (chờ duyệt) |
| 85 | `hot` | adjective | [adj] Nóng, nóng bức. | [adj] Cay nồng, cay bỏng (ớt, tiêu... ). | Ổn (chờ duyệt) |
| 86 | `cold` | adjective, noun | [adj] Lạnh, lạnh lẽo, nguội. | [adj] Phớt lạnh, lạnh lùng, lạnh nhạt, hờ hững, không nhiệt tình. | Ổn (chờ duyệt) |
| 87 | `nice` | adjective | [adj] Thú vị, dễ chịu; tốt, hấp dẫn. | [adj] Xinh đẹp. | Ổn (chờ duyệt) |
| 88 | `easy` | adjective | [adj] Thoải mái, thanh thản, không lo lắng; thanh thoát, ung dung. | [adj] Dễ, dễ dàng. | Nghĩa 1 là "Thoải mái, thanh thản..."; nghĩa "dễ, dễ dàng" nằm sau. |
| 89 | `fast` | adjective, adverb | [adj] Chắc chắn. | [adj] Thân, thân thiết, keo sơn. | Nghĩa 1 là "Chắc chắn."; nghĩa "nhanh" nằm sau. |
| 90 | `long` | adjective, adverb | [adj] Dài, xa (không gian), lâu (thời gian). | [adj] Kéo dài. | Cờ `related_spill` |
| 91 | `I` | pronoun | [pron] Tôi, ta, tao, tớ. | [noun] Vật hình I. | Ổn (chờ duyệt) |
| 92 | `you` | pronoun | [pron] Anh, chị, ông, bà, ngài, ngươi, mày; các anh, các chị, các ông, các bà, các ngài, các người, chúng mày. | [pron] Ai, người ta. | Ổn (chờ duyệt) |
| 93 | `he` | pronoun | [pron] Nó, anh ấy, ông ấy... (chỉ người và động vật giống đực). | [pron] Đàn ông; con đực. | Ổn (chờ duyệt) |
| 94 | `she` | pronoun | [pron] Nó, bà ấy, chị ấy, cô ấy... | [pron] Nó (chỉ tàu, xe... đã được nhân cách hoá), tàu ấy, xe ấy. | Ổn (chờ duyệt) |
| 95 | `his` | determiner, pronoun | **(THIẾU — không có nghĩa hợp lệ trong dữ liệu thô)** | — | Thiếu (không có mục `en`) |
| 96 | `hers` | pronoun | **(THIẾU — không có nghĩa hợp lệ trong dữ liệu thô)** | — | Thiếu (không có mục `en`) |
| 97 | `this` | determiner, pronoun | [det] Này: | [det] Này: | Ổn (chờ duyệt) |
| 98 | `in` | adverb, preposition | [prep] Ở, tại, trong (nơi chốn, không gian...). | [prep] Về, vào, vào lúc, trong, trong lúc (thời gian). | Cờ `related_spill` |
| 99 | `on` | adverb, preposition | [prep] Trên, ở trên. | [prep] Dựa trên, dựa vào. | Cờ `related_spill` |
| 100 | `of` | preposition | [prep] Của. | [prep] Thuộc, của, ở. | Ổn (chờ duyệt) |
