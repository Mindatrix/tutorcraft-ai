export interface DictionaryCreditSource {
  id: string;
  name: string;
  sourceUrl: string;
  sourceLabel: string;
  licenseName: string;
  licenseUrl: string;
  dataUsedVi: string;
  modificationsVi: string;
  citationText: string;
  licenseNoteVi: string;
}

export const CREDITS_INTRO_SENTENCES =
  'Trang này ghi nhận đầy đủ nguồn gốc và giấy phép của các bộ dữ liệu từ điển mở đang được sử dụng trong TutorCraft. Mọi đường dẫn bên dưới đều mở tới trang gốc và văn bản giấy phép tương ứng để bạn dễ dàng kiểm chứng.';

export const DICTIONARY_CREDIT_SOURCES: readonly DictionaryCreditSource[] = [
  {
    id: 'viwiktionary-kaikki',
    name: 'Wiktionary tiếng Việt (qua bản trích Kaikki.org / Wiktextract)',
    sourceUrl: 'https://kaikki.org/viwiktionary/rawdata.html',
    sourceLabel: 'kaikki.org/viwiktionary/rawdata.html',
    licenseName: 'Creative Commons Ghi công – Chia sẻ tương tự 4.0 (CC BY-SA 4.0)',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/deed.vi',
    dataUsedVi:
      'Nghĩa tiếng Việt, từ loại, phiên âm IPA (khi có) và câu ví dụ cho các mục từ tiếng Anh cấp A1–C2 (trích từ bản dump viwiktionary ngày 2026-10-02, giải xuất ngày 2026-11-03).',
    modificationsVi:
      'TutorCraft đã lọc bỏ nghĩa rác/lỗi tách mẫu, chuẩn hóa định dạng IPA, xếp hạng lại thứ tự nghĩa chính theo cấp độ, chia nhỏ thành file tĩnh theo cấp độ và chữ cái đầu; ngoài ra một số mục do TutorCraft tự biên tập và bổ sung ví dụ.',
    citationText:
      'Tatu Ylonen: "Wiktextract: Wiktionary as Machine-Readable Structured Data", Proceedings of the 13th LREC, pp. 1317–1325, Marseille, 20–25 June 2022 (https://kaikki.org).',
    licenseNoteVi:
      'Giấy phép CC BY-SA 4.0 của Wiktionary yêu cầu ghi công nguồn gốc và giữ điều kiện chia sẻ tương tự (ShareAlike) cho dữ liệu phái sinh từ Wiktionary.',
  },
  {
    id: 'cefrj-olp',
    name: 'CEFR-J Vocabulary Profile 1.5 (Open Language Profiles)',
    sourceUrl: 'https://github.com/openlanguageprofiles/olp-en-cefrj',
    sourceLabel: 'github.com/openlanguageprofiles/olp-en-cefrj',
    licenseName:
      'Miễn phí cho nghiên cứu & thương mại có trích dẫn (Bản quyền Tono Laboratory, TUFS)',
    licenseUrl:
      'https://github.com/openlanguageprofiles/olp-en-cefrj#terms-of-use',
    dataUsedVi:
      'Danh sách phân loại cấp độ từ vựng tiếng Anh theo khung CEFR-J (cấp A1–B2 cùng thông tin từ loại để gắn nhãn cấp độ cho từ điển).',
    modificationsVi:
      'TutorCraft lọc lấy tập từ cấp A1–B2, chuẩn hóa chữ thường và tách các biến thể cách nhau bằng dấu gạch chéo (/) để ghép với nghĩa tiếng Việt; giữ nguyên hệ thống cấp độ của CEFR-J 1.5.',
    citationText:
      'The CEFR-J Wordlist Version 1.5. Compiled by Yukio Tono, Tokyo University of Foreign Studies. Retrieved from http://www.cefr-j.org/download.html on 1/20/2020.',
    licenseNoteVi:
      'Tập CEFR-J 1.5 (A1–B2) cho phép dùng miễn phí cả mục đích nghiên cứu và thương mại khi trích dẫn đầy đủ; tập mở rộng C1–C2 của Octanove trong cùng kho được ghi công riêng bên dưới theo CC BY-SA 4.0.',
  },
  {
    id: 'octanove-c1-c2',
    name: 'Octanove Vocabulary Profile C1/C2 1.0',
    sourceUrl: 'https://github.com/openlanguageprofiles/olp-en-cefrj',
    sourceLabel: 'github.com/openlanguageprofiles/olp-en-cefrj',
    licenseName: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    dataUsedVi: 'Phân loại cấp độ từ vựng tiếng Anh cấp C1–C2.',
    modificationsVi:
      'Chuẩn hóa chữ thường và tách biến thể để ghép với nghĩa tiếng Việt trong kho từ điển tĩnh.',
    citationText: 'Octanove Labs',
    licenseNoteVi:
      'Phát hành theo giấy phép Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0) trong kho Open Language Profiles.',
  },
  {
    id: 'cmu-pronouncing-dict',
    name: 'CMU Pronouncing Dictionary',
    sourceUrl: '',
    sourceLabel: '',
    licenseName: 'BSD-2-Clause',
    licenseUrl: 'https://opensource.org/license/bsd-2-clause',
    dataUsedVi: 'Chuẩn hóa phiên âm IPA giọng Mỹ (US) cho hơn 7.600 mục từ.',
    modificationsVi:
      'Chuyển đổi ký hiệu ARPABET sang ký tự phiên âm IPA chuẩn và đối chiếu trường hợp nhiều cách đọc.',
    citationText: 'Carnegie Mellon University',
    licenseNoteVi:
      'Đường dẫn trang gốc chính thức của CMU Pronouncing Dictionary đang chờ bổ sung.',
  },
] as const;

export const DERIVATIVE_LICENSE_URL =
  'https://creativecommons.org/licenses/by-sa/4.0/deed.vi';

export const DERIVATIVE_LICENSE_STATEMENT =
  'Dữ liệu từ điển của TutorCraft (phái sinh từ Wiktionary) được phát hành theo giấy phép CC BY-SA 4.0; phần mã nguồn ứng dụng không thuộc phạm vi giấy phép này.';

export const REPORT_CONTENT_ERROR_NOTE =
  'Nếu bạn phát hiện mục từ sai nghĩa, thiếu phiên âm hoặc chưa phù hợp với học sinh, vui lòng ghi lại từ cần sửa và gửi cho giáo viên hoặc đội ngũ TutorCraft để rà soát và cập nhật trong bản biên tập tiếp theo.';
