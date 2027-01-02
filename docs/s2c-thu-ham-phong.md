# S2-C: thử hai hàm phòng 1-1 trên Supabase thật

File: [docs/s2c-thu-ham-phong.sql](s2c-thu-ham-phong.sql). File chưa chạy lần nào; Đạt chạy khi muốn kiểm.

Mục đích: gọi thật `room_pair` và `room_match_bot` (migration `20261218_rooms.sql`, đã áp ngày 16/12). Test tự động chỉ mô phỏng hai hàm này bằng JS, nên sai tên cột hay sai kiểu chỉ lộ ra khi gọi thật.

## File làm gì, và vì sao không để lại dữ liệu

- **Dữ liệu thử:** tự tạo 1 lớp thử, 4 học sinh thử, 1 bài thử. Chủ lớp là gia sư đầu tiên trong `profiles`, chỉ ĐỌC. File không sửa dòng thật nào.
- **Game thử:** `s2c_thu`. Không dòng thật nào dùng game này, nên các hàm không bao giờ ghép với một học sinh thật đang chờ.
- **Lớp bảo vệ thứ nhất:** mọi việc ghi nằm trong một khối con của hàm tạm `pg_temp.s2c_thu_ham_phong()`. Cuối khối, hàm tự gây lỗi có chủ đích `s2c-huy`, và Postgres huỷ mọi dòng khối đó đã ghi. Kết quả từng bước đã được giữ trong biến nên vẫn hiện ra. Bước 20 kiểm lại rằng không còn dòng thử nào.
- **Lớp bảo vệ thứ hai:** cả file nằm trong `begin; … rollback;`, nên các hàm tạm `pg_temp.*` cũng bị bỏ.

## Cách chạy

1. Mở Supabase Dashboard, vào **SQL Editor**, bấm **New query**.
2. Dán **toàn bộ** file `docs/s2c-thu-ham-phong.sql`, bấm **Run**.
3. Bảng kết quả có 20 dòng, gồm các cột `buoc`, `viec`, `mong_doi`, `thuc_te`, `dat`. Cột `dat` phải là `true` ở **mọi** dòng.

Nếu khung kết quả chỉ hiện `Success. No rows returned` (tức là kết quả của câu `rollback;` cuối):

1. Bôi đen từ dòng `begin;` đến hết câu `select * from pg_temp.s2c_thu_ham_phong();` rồi bấm **Run**.
2. Sau đó chạy riêng `rollback;`.

Làm vậy vẫn an toàn, vì hàm tự huỷ mọi dòng nó ghi.

Nếu file dừng giữa chừng vì một lỗi khác (không phải bảng kết quả): chép nguyên câu lỗi gửi Claude. Giao dịch bị huỷ nên không có gì được ghi. **Không sửa migration cũ**: nếu hàm sai, sẽ làm một migration sửa riêng.

## Kết quả mong đợi

| buoc | việc | mong_doi |
|---|---|---|
| 1 | room_pair: em 1 vào khi chưa có ai | `waiting` |
| 2 | hàng chờ của em 1 chưa có phòng | `null` |
| 3 | room_pair: máy chủ chưa thấy ai nhưng em 1 đang chờ | `retry` |
| 4 | room_pair: người chờ đã khác | `retry` |
| 5 | sau retry: chưa có phòng nào | `0` |
| 6 | room_pair: ghép em 1 với em 2 | `matched` |
| 7 | hàng chờ em 1, em 2 trỏ tới phòng | `phong1,phong1` |
| 8 | phòng 1: trạng thái/số câu/bot/số từ/số ghế | `waiting/4/false/4/2` |
| 9 | phòng 1: hai ghế | `1:Thử Một:false:0:0,2:Thử Hai:false:0:0` |
| 10 | room_pair: em 3 vào, em 1 và em 2 đã ghép | `waiting` |
| 11 | room_pair: phòng sai lớp | `LỖI: room_pair: room does not fit the pair` |
| 12 | room_pair: ghế không phải hai em | `LỖI: room_pair: room does not fit the pair` |
| 13 | sau hai lỗi: không có phòng 2, em 3 vẫn chờ | `0/null` |
| 14 | room_match_bot: em 3 còn trong hàng chờ | `true` |
| 15 | phòng bot: hàng chờ/độ khó/ghế 2 | `phong3/medium/true:null:Bạn Máy` |
| 16 | room_match_bot: em 3 đã ghép | `false` |
| 17 | room_match_bot: em 1 đã ghép | `false` |
| 18 | sau hai lần false: không có phòng 4 | `0` |
| 19 | room_match_bot: phòng không có bot | `LỖI: room_match_bot: room does not fit the entry` |
| 20 | dữ liệu thử đã huỷ: lớp/học sinh/bài/hàng chờ/phòng | `0/0/0/0/0` |

Dòng nào có `dat = false`: gửi Claude cả dòng đó (cột `thuc_te`).

## Kiểm thêm sau khi chạy (tuỳ chọn, mỗi câu một lần)

Không còn lớp thử nào, phải ra `0`:

```sql
select count(*) from public.classes where name = 'Lớp thử S2-C (tự huỷ)';
```

Không còn hàng chờ hay phòng của game thử, phải ra `0 | 0`:

```sql
select (select count(*) from public.match_queue where game = 's2c_thu') as queue,
       (select count(*) from public.rooms where game = 's2c_thu') as rooms;
```
