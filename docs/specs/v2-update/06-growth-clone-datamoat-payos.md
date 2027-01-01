# SPEC 06: payOS, thư viện clone, kho tag (DỜI)

## payOS (làm trước khi hết 2 tháng dùng thử, trước W5-05)
- Bảng `tutor_subscriptions`, `payment_events` thêm khi làm. `POST /api/v2/payments/create-link`, `payos-webhook`.
- Kiểm HMAC-SHA256 bằng `timingSafeEqual`, sai trả 401. Cùng `orderCode` chỉ cộng 30 ngày một lần.
- Giá Pro chưa chốt (149.000đ trong tệp chuẩn, 99.000đ trong kế hoạch tiền bạc). Gói "Free 5 học sinh" trái quyết định không gọi là miễn phí, phải bàn lại.

## Thư viện clone
Chưa làm. Bản gốc yêu cầu chơi thử không đăng nhập, trái cổng đăng nhập hiện tại.

## 13 tag lỗi Việt (cho đợt nạp kho)
ipa_final_consonant, ipa_ed_ending, ipa_s_es_ending, ipa_word_stress, gram_tense_present_simple, gram_although_despite, gram_ed_ing_adj, gram_prepositions, gram_passive_voice, gram_conditionals, vocab_spelling_silent, vocab_word_by_word, vocab_collocation.
CSV: segment, item_type, prompt_text, answer_key_json, cached_explanation, vietnamese_trap_tag, oral_check_hint, base_expected_ms. Cần người duyệt nội dung và vai trò admin.
