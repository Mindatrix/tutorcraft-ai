import type { Metadata } from 'next';
import LegalPage, { LegalSection } from '../../src/components/site/LegalPage';
import { CONTACT_EMAIL } from '../../src/components/site/siteLinks';

export const metadata: Metadata = {
  title: 'Chính sách quyền riêng tư | TutorCraft',
  description: 'TutorCraft thu những dữ liệu nào, lưu ở đâu, dùng để làm gì và cách yêu cầu xoá.',
};

// N5 (21/12/2026): written from the app's own code (what it stores and sends), not from a template.
// What the code does not settle is left out here and listed for Đạt in the PR report.

const mail = `mailto:${CONTACT_EMAIL}`;
const a = 'inline-flex min-h-11 items-center font-semibold text-[#005BB5] underline break-all';

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Chính sách quyền riêng tư"
      intro="TutorCraft là công cụ giúp gia sư soạn bài, tạo lớp và cho học sinh luyện tiếng Anh qua trò chơi. Trang này nói rõ chúng tôi giữ những dữ liệu nào và dùng chúng ra sao."
    >
      <LegalSection title="Ai dùng TutorCraft">
        <p>Gia sư tạo tài khoản, soạn bài và tạo lớp. Học sinh vào lớp bằng mã lớp do gia sư đưa, hoặc vào một trận bằng mã trận. Học sinh không cần email.</p>
        <p>Khi cho học sinh nhỏ tuổi dùng TutorCraft, gia sư chịu trách nhiệm xin phép phụ huynh của các em.</p>
      </LegalSection>

      <LegalSection title="Dữ liệu của gia sư">
        <ul className="list-disc space-y-2 pl-5">
          <li>Đăng nhập bằng email: địa chỉ email, mật khẩu và tên hiển thị bạn nhập khi đăng ký. Mật khẩu do Supabase (dịch vụ đăng nhập của chúng tôi) quản lý; TutorCraft không xem được mật khẩu.</li>
          <li>Đăng nhập bằng Google: Google gửi cho chúng tôi địa chỉ email và tên trong tài khoản Google của bạn. Chúng tôi dùng chúng để nhận ra bạn và chào bạn trên trang.</li>
          <li>Hồ sơ gia sư: vai trò gia sư và tên hiển thị.</li>
          <li>Những gì bạn tạo: bài học, câu hỏi, trận đấu, lớp và danh sách học sinh.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Dữ liệu của học sinh">
        <ul className="list-disc space-y-2 pl-5">
          <li>Học sinh có tài khoản lớp: tên gọi do gia sư đặt, lớp, mã PIN và thời điểm đăng nhập gần nhất. Mã PIN chỉ được lưu dưới dạng mã hoá một chiều (không ai đọc lại được PIN gốc).</li>
          <li>Học sinh vào trận bằng mã: tên tự đặt và hình đại diện chọn trong trận, cùng một mã ngẫu nhiên của thiết bị (không chứa thông tin cá nhân) để nhận ra lượt chơi.</li>
          <li>Kết quả học: câu trả lời, số câu đúng, độ chính xác, điểm thưởng, chủ đề đã luyện, những câu cần ôn lại, và kết quả bài luyện ở nhà (số câu đúng, từ trả lời sai). Gia sư của lớp xem được các kết quả này.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Dữ liệu được lưu ở đâu">
        <ul className="list-disc space-y-2 pl-5">
          <li>Cơ sở dữ liệu và đăng nhập: Supabase.</li>
          <li>Trang web chạy trên Vercel.</li>
          <li>Trí tuệ nhân tạo Google Gemini: nhận nội dung bài và tài liệu gia sư đưa vào để soạn câu hỏi, và nhận câu trả lời viết (bài luận) của học sinh để chấm điểm.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Cookie và bộ nhớ trình duyệt">
        <ul className="list-disc space-y-2 pl-5">
          <li>Cookie đăng nhập của học sinh: chỉ để giữ học sinh đăng nhập trong lớp, hết hạn sau 14 ngày.</li>
          <li>Bộ nhớ trình duyệt (localStorage) giữ phiên đăng nhập của gia sư, mã lớp dùng lần trước, mã ngẫu nhiên của thiết bị, cài đặt âm thanh và giọng đọc, lịch sử tra từ điển, tiến độ luyện tập, và kết quả trận chờ gửi lại khi mất mạng.</li>
          <li>Ghi âm khi luyện phát âm IPA chỉ phát lại ngay trên máy, không gửi đi. Âm thanh gia sư thêm vào bài nghe được lưu trong trình duyệt của gia sư.</li>
          <li>Địa chỉ IP được dùng để giới hạn số lần thử (ví dụ chống đoán mã PIN).</li>
        </ul>
      </LegalSection>

      <LegalSection title="Những điều chúng tôi không làm">
        <ul className="list-disc space-y-2 pl-5">
          <li>Không bán dữ liệu của bạn.</li>
          <li>Không hiện quảng cáo.</li>
          <li>Không dùng dịch vụ thống kê hay quảng cáo của bên thứ ba. Máy chủ (Vercel) có nhật ký truy cập kỹ thuật thông thường.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Thời hạn lưu">
        <p>Dữ liệu được lưu cho tới khi bạn yêu cầu xoá; hiện chưa có cơ chế tự động xoá.</p>
      </LegalSection>

      <LegalSection title="Xem hoặc xoá dữ liệu">
        <p>Gia sư có thể xoá học sinh khỏi lớp ngay trong trang Lớp. Để yêu cầu xem hoặc xoá dữ liệu của bạn (hoặc của con bạn), hãy gửi email tới:</p>
        <p>
          <a href={mail} className={a}>
            {CONTACT_EMAIL}
          </a>
        </p>
      </LegalSection>

      <LegalSection title="Thay đổi">
        <p>Khi chính sách này thay đổi, chúng tôi cập nhật trang này và ghi ngày cập nhật ở trên cùng.</p>
        <p>Đây là bản nháp, chưa qua thẩm định pháp lý.</p>
      </LegalSection>
    </LegalPage>
  );
}
