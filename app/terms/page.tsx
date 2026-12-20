import type { Metadata } from 'next';
import Link from 'next/link';
import LegalPage, { LegalSection } from '../../src/components/site/LegalPage';
import { CONTACT_EMAIL } from '../../src/components/site/siteLinks';

export const metadata: Metadata = {
  title: 'Điều khoản sử dụng | TutorCraft',
  description: 'Điều khoản ngắn khi gia sư và học sinh dùng TutorCraft.',
};

// N5 (21/12/2026): a short, practical draft for tutors and students. Not legal advice.

const a = 'inline-flex min-h-11 items-center font-semibold text-[#005BB5] underline break-all';

export default function TermsPage() {
  return (
    <LegalPage
      title="Điều khoản sử dụng"
      intro="Đây là bản nháp điều khoản ngắn gọn cho gia sư và học sinh. Bản này viết để dễ hiểu, không phải là tư vấn pháp lý."
    >
      <LegalSection title="Mục đích">
        <p>TutorCraft dùng cho việc dạy và học tiếng Anh: gia sư soạn bài, tạo lớp, giao bài; học sinh luyện tập và chơi trò chơi học tập.</p>
      </LegalSection>

      <LegalSection title="Trách nhiệm của gia sư">
        <ul className="list-disc space-y-2 pl-5">
          <li>Gia sư chịu trách nhiệm về nội dung mình tạo hoặc tải lên (bài học, câu hỏi, tài liệu, âm thanh) và phải có quyền dùng nội dung đó.</li>
          <li>Gia sư giữ mã lớp và mã PIN của học sinh cẩn thận, chỉ đưa cho đúng học sinh của lớp.</li>
          <li>Câu hỏi và điểm chấm do trí tuệ nhân tạo tạo ra có thể sai: gia sư nên xem lại trước khi dùng.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Không lạm dụng">
        <ul className="list-disc space-y-2 pl-5">
          <li>Không đăng nội dung vi phạm pháp luật, xúc phạm, bạo lực hoặc không phù hợp với học sinh.</li>
          <li>Không dò mã PIN, không vào lớp hay tài khoản không phải của mình.</li>
          <li>Không làm quá tải, phá hoại hay gian lận kết quả (ví dụ dùng công cụ tự động trả lời).</li>
        </ul>
        <p>Chúng tôi có thể tạm khoá tài khoản hoặc gỡ nội dung vi phạm.</p>
      </LegalSection>

      <LegalSection title="Dịch vụ như hiện có">
        <p>TutorCraft được cung cấp như hiện có. Chúng tôi cố gắng giữ trang chạy ổn định và dữ liệu an toàn, nhưng không cam kết trang luôn hoạt động hay không bao giờ có lỗi.</p>
      </LegalSection>

      <LegalSection title="Quyền riêng tư">
        <p>
          Cách chúng tôi giữ và dùng dữ liệu được nói ở trang{' '}
          <Link href="/privacy" className={a}>
            Chính sách quyền riêng tư
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection title="Thay đổi điều khoản">
        <p>Điều khoản có thể thay đổi khi TutorCraft thay đổi. Ngày cập nhật luôn ghi ở đầu trang này.</p>
      </LegalSection>

      <LegalSection title="Liên hệ">
        <p>
          Câu hỏi về điều khoản: gửi email tới{' '}
          <a href={`mailto:${CONTACT_EMAIL}`} className={a}>
            {CONTACT_EMAIL}
          </a>
          .
        </p>
      </LegalSection>
    </LegalPage>
  );
}
