// "Trợ giúp tài khoản & bảo mật" for tutors (owner, 08/12/2026): the shield button in the tutor
// header opens it (HelpPanel.tsx). Plain words for tutors who are not technical. Every “quoted” text
// in the steps is the exact label of a real button or heading: tests/helpData.test.ts checks each
// one still exists in the pages, so rename both together.

import { foldVi } from '../../engine/nameKey';
import { helpHref, type HelpTarget } from './helpFocus';

/**
 * A button under one step (owner, 22/12/2026): it goes to the real control. With a target it is a deep
 * link to "Lớp của tôi" that opens the class (and the student's menu) and rings the control; without
 * one it is an ordinary page. No button where the app has no control for the step.
 */
export interface HelpAction {
  /** Index of the step it belongs under. */
  step: number;
  label: string;
  href: string;
  target?: HelpTarget;
}

export interface HelpTopic {
  id: string;
  title: string;
  steps: string[];
  /** Extra words people may search with (accents not needed). */
  keywords: string;
  actions: HelpAction[];
  /** Plain-words way out when the app has no button for (part of) it: who does what, where. */
  noButton?: string;
}

export const NO_BUTTON = 'Hiện chưa có nút cho việc này.';

const go = (step: number, target: HelpTarget, label: string): HelpAction => ({ step, label, href: helpHref(target), target });

export const HELP_TOPICS: HelpTopic[] = [
  {
    id: 'quen-pin',
    title: 'Học sinh quên PIN',
    keywords: 'quen ma pin mat khau hoc sinh cap lai',
    steps: [
      'Vào “Lớp của tôi”, bấm tên lớp để mở.',
      'Bấm “⋯” cạnh tên học sinh → “Cấp lại PIN” → bấm lần nữa để chắc chắn.',
      'PIN mới chỉ hiện một lần: bấm “Sao chép PIN” hoặc ghi lại, rồi đưa riêng cho em.',
      'PIN cũ hết dùng, tài khoản được mở khoá, các máy khác của em bị đăng xuất.',
    ],
    actions: [go(1, 'reset-pin', 'Tới nút “Cấp lại PIN”')],
    noButton: `${NO_BUTTON} (Xem lại một PIN đã đóng.) PIN mới chỉ hiện một lần, ngay sau khi cấp: lỡ đóng thì cấp lại lần nữa.`,
  },
  {
    id: 'bi-khoa',
    title: 'Học sinh bị khoá',
    keywords: 'khoa tai khoan sai pin nhieu lan mo khoa',
    steps: [
      'Nhập sai PIN 5 lần: khoá 15 phút. 10 lần: khoá 60 phút. 15 lần: khoá đến khi thầy/cô mở.',
      'Trong danh sách lớp, dưới tên em có dòng “Đang khoá đến …” hoặc “chờ thầy/cô mở khoá”.',
      'Để mở ngay: bấm “⋯” cạnh tên em → “Mở khoá”.',
      'Nếu em quên PIN thì dùng “Cấp lại PIN” (cũng mở khoá luôn).',
    ],
    actions: [go(1, 'student-list', 'Tới danh sách học sinh'), go(2, 'unlock', 'Tới nút “Mở khoá”'), go(3, 'reset-pin', 'Tới nút “Cấp lại PIN”')],
  },
  {
    id: 'quen-ma-lop',
    title: 'Học sinh quên mã lớp',
    keywords: 'ma lop code quen dang nhap',
    steps: [
      'Mã lớp hiện ngay dưới tên lớp trong “Lớp của tôi”.',
      'Mở lớp, bấm “Sao chép mã lớp” rồi gửi cho em (mã lớp không phải PIN, gửi được).',
      'Máy em đã đăng nhập một lần sẽ tự nhớ mã lớp ở trang đăng nhập.',
    ],
    actions: [go(0, 'class-code', 'Tới mã lớp'), go(1, 'copy-class-code', 'Tới nút “Sao chép mã lớp”')],
  },
  {
    id: 'khac-dau',
    title: 'Em gõ tên khác dấu hoặc khác hoa thường',
    keywords: 'dau khong dau viet hoa chu thuong ten sai',
    steps: [
      'Không sao: khi đăng nhập, tên được so khớp không cần dấu và không phân biệt hoa thường.',
      'Ví dụ tên Bình: em gõ binh, BINH hay Bình đều đúng.',
      'Dấu cách thừa cũng được bỏ qua.',
    ],
    actions: [],
    noButton: `${NO_BUTTON} Cũng không cần: trang đăng nhập học sinh tự bỏ qua dấu, hoa thường và dấu cách thừa. Em vẫn không vào được thì kiểm tra tên trong danh sách lớp rồi dùng “Đổi tên”.`,
  },
  {
    id: 'trung-ten',
    title: 'Hai bạn trùng tên',
    keywords: 'trung ten giong nhau hai ban cung ten',
    steps: [
      'Hai tên giống nhau khi bỏ dấu (như An và Ân) không thể ở cùng một lớp.',
      'Thêm chữ để phân biệt, ví dụ “An B”.',
      'Đổi tên một em đã có: bấm “⋯” → “Đổi tên” → nhập tên mới → “Lưu tên”. PIN giữ nguyên.',
    ],
    actions: [go(1, 'add-students', 'Tới ô “Thêm học sinh”'), go(2, 'rename', 'Tới nút “Đổi tên”')],
  },
  {
    id: 'them-ca-lop',
    title: 'Thêm cả lớp và in thẻ đăng nhập',
    keywords: 'them hoc sinh danh sach in the nhieu em',
    steps: [
      'Mở lớp, tới ô “Thêm học sinh”: dán danh sách, mỗi dòng một tên gọi (chỉ biệt danh).',
      'Bấm “Thêm và tạo PIN”: màn “Thẻ đăng nhập” hiện ra, mỗi em một thẻ có mã lớp, tên, PIN.',
      'Bấm “In thẻ”, cắt rời rồi phát riêng từng em.',
      'Đóng màn này là không xem lại được PIN. Lỡ đóng: dùng “Cấp lại PIN”.',
    ],
    actions: [go(0, 'add-students', 'Tới ô “Thêm học sinh”'), go(1, 'add-students-submit', 'Tới nút “Thêm và tạo PIN”'), go(3, 'reset-pin', 'Tới nút “Cấp lại PIN”')],
    noButton: `${NO_BUTTON} (Mở lại màn “Thẻ đăng nhập”.) “In thẻ” chỉ có trên màn đó, ngay sau khi thêm học sinh hoặc cấp lại PIN.`,
  },
  {
    id: 'cap-lai-ca-lop',
    title: 'Cấp lại PIN cả lớp',
    keywords: 'cap lai pin ca lop tat ca in lai the',
    steps: [
      'Mở lớp, bấm “Cấp lại PIN cả lớp” → bấm lần nữa để chắc chắn.',
      'Mọi PIN cũ hết dùng, cả lớp bị đăng xuất, tài khoản bị khoá cũng được mở.',
      'Màn “Thẻ đăng nhập” hiện ra: bấm “In thẻ” rồi phát lại cho từng em.',
    ],
    actions: [go(0, 'reset-all-pins', 'Tới nút “Cấp lại PIN cả lớp”')],
  },
  {
    id: 'mat-may',
    title: 'Học sinh mất máy hoặc dùng máy chung',
    keywords: 'mat may dien thoai may chung dang xuat moi thiet bi',
    steps: [
      'Bấm “⋯” cạnh tên em → “Đăng xuất mọi thiết bị” → bấm lần nữa. PIN giữ nguyên.',
      'Nếu sợ người khác biết PIN: dùng “Cấp lại PIN” thay vì cách trên.',
      'Máy chung ở lớp: nhắc em bấm “Đăng xuất” ở trang của em sau khi học.',
    ],
    actions: [go(0, 'sign-out-all', 'Tới nút “Đăng xuất mọi thiết bị”'), go(1, 'reset-pin', 'Tới nút “Cấp lại PIN”')],
    noButton: `${NO_BUTTON} (Bước 3.) Học sinh tự bấm “Đăng xuất” ở trang của em trên máy chung; thầy/cô nhắc em cuối buổi.`,
  },
  {
    id: 'tu-doi-pin',
    title: 'Học sinh tự đổi PIN',
    keywords: 'hoc sinh tu doi pin moi',
    steps: [
      'Em đăng nhập, ở trang của em bấm “Đổi PIN”.',
      'Nhập PIN cũ, rồi PIN mới hai lần → “Lưu PIN mới”.',
      'PIN gồm 4 chữ số (PIN 6 số cũ vẫn đăng nhập được). PIN dễ đoán (như 1111, 1234) bị từ chối. Nhập sai PIN cũ cũng tính vào số lần sai.',
      'Đổi xong, các máy khác của em bị đăng xuất.',
    ],
    actions: [{ step: 0, label: 'Xem trang đăng nhập học sinh', href: '/student/login' }],
    noButton: `${NO_BUTTON} (Ở trang gia sư.) Học sinh tự đổi ở trang của em, thầy/cô không bấm thay được. Em quên PIN cũ thì thầy/cô dùng “Cấp lại PIN”.`,
  },
  {
    id: 'roi-lop',
    title: 'Học sinh rời lớp',
    keywords: 'xoa hoc sinh nghi hoc roi lop',
    steps: [
      'Bấm “⋯” cạnh tên em → “Xoá học sinh” → bấm lần nữa để chắc chắn.',
      'Em bị đăng xuất ngay và không đăng nhập vào lớp này được nữa.',
      'Không hoàn tác được: muốn em quay lại thì thêm em như học sinh mới.',
    ],
    actions: [go(0, 'delete-student', 'Tới nút “Xoá học sinh”')],
  },
  {
    id: 'luu-tru',
    title: 'Lưu trữ hoặc khôi phục lớp cũ',
    keywords: 'luu tru lop cu khoi phuc an lop het khoa',
    steps: [
      'Mở lớp, bấm “Lưu trữ lớp” → bấm lần nữa. Học sinh không đăng nhập được, sẽ thấy lời nhắn lớp đã lưu trữ.',
      'Lớp lưu trữ nằm ở mục “Lớp đã lưu trữ” cuối trang, không tính vào giới hạn 50 lớp.',
      'Khôi phục: mở mục đó, bấm tên lớp → “Khôi phục lớp”.',
    ],
    actions: [go(0, 'archive', 'Tới nút “Lưu trữ lớp”'), go(1, 'archived-toggle', 'Tới mục “Lớp đã lưu trữ”'), go(2, 'restore', 'Tới nút “Khôi phục lớp”')],
  },
  {
    id: 'doi-ma-lop',
    title: 'Mã lớp bị lộ',
    keywords: 'lo ma lop doi ma moi bao mat',
    steps: [
      'Mở lớp, bấm “Đổi mã lớp” → bấm lần nữa. Mã cũ hết dùng ngay.',
      'Học sinh đang đăng nhập vẫn tiếp tục học; lần đăng nhập sau dùng mã mới.',
      'Gửi mã mới cho học sinh (bấm “Sao chép mã lớp”).',
    ],
    actions: [go(0, 'new-code', 'Tới nút “Đổi mã lớp”'), go(2, 'copy-class-code', 'Tới nút “Sao chép mã lớp”')],
  },
  {
    id: 'quen-mat-khau',
    title: 'Gia sư quên mật khẩu',
    keywords: 'quen mat khau email dang nhap gia su dat lai',
    steps: [
      'Bạn đăng nhập bằng email và mật khẩu.',
      'Ở trang đăng nhập gia sư, bấm “Quên mật khẩu?” → nhập email → “Gửi thư đặt lại mật khẩu”.',
      'Mở thư, bấm liên kết, nhập mật khẩu mới hai lần → “Lưu mật khẩu mới”. Không thấy thư thì xem mục Spam.',
      'Đang đăng nhập mà muốn đổi mật khẩu: dùng nút bên dưới.',
    ],
    actions: [{ step: 3, label: 'Đi tới trang đặt mật khẩu mới', href: '/tutor/reset-password' }],
    noButton: `${NO_BUTTON} (Mở thẳng ô quên mật khẩu.) Đang đăng nhập thì bấm “Đăng xuất” ở đầu trang: trang đăng nhập gia sư hiện ra, rồi làm bước 2.`,
  },
  {
    id: 'ket-qua',
    title: 'Xem kết quả trận của từng em',
    keywords: 'ket qua tran diem cau dung hoc sinh tai khoan lich su',
    steps: [
      'Em đăng nhập bằng mã lớp, tên gọi và PIN trước khi vào trận lớp của thầy/cô: kết quả được lưu cho em, dù em dùng máy nào.',
      'Vào “Lớp của tôi”, mở lớp, bấm “Xem kết quả trận”: mỗi em có số trận, số câu đúng và lần chơi gần nhất. Bấm “▼” để xem các trận gần đây.',
      'Trong trận, tên em có tài khoản có dấu “✓ TK”. Em chưa đăng nhập vẫn chơi được như cũ, nhưng kết quả không có trong bảng này.',
      'Trận chơi trước khi đăng nhập không được gộp vào tài khoản.',
    ],
    actions: [go(1, 'class-results', 'Tới nút “Xem kết quả trận”')],
    noButton: `${NO_BUTTON} (Bước 1 và 3.) Học sinh tự đăng nhập trên máy của em trước khi vào trận; thầy/cô nhắc cả lớp làm việc này đầu buổi.`,
  },
  {
    id: 'meo',
    title: 'Mẹo bảo mật ngắn',
    keywords: 'meo bao mat an toan pin nhom chung zalo',
    steps: [
      'Không gửi PIN vào nhóm chat chung của lớp. Mỗi em chỉ biết PIN của mình.',
      'In thẻ rồi phát riêng từng em; đóng màn thẻ khi đã in xong.',
      'Mã lớp bị lộ ra ngoài lớp: “Đổi mã lớp”.',
      'Chỉ nhập tên gọi (biệt danh), không nhập họ tên đầy đủ hay thông tin khác của em.',
    ],
    actions: [go(2, 'new-code', 'Tới nút “Đổi mã lớp”'), go(3, 'add-students', 'Tới ô “Thêm học sinh”')],
    noButton: `${NO_BUTTON} (Bước 1 và 2.) Đây là thói quen khi phát PIN và thẻ: gửi riêng từng em, không gửi vào nhóm chung.`,
  },
];

/** Topics whose words contain every word of the query (no accents needed). */
export function filterTopics(topics: HelpTopic[], query: string): HelpTopic[] {
  const words = foldVi(query).split(' ').filter(Boolean);
  if (!words.length) return topics;
  return topics.filter((t) => {
    const hay = foldVi(`${t.title} ${t.keywords} ${t.steps.join(' ')}`);
    return words.every((w) => hay.includes(w));
  });
}
