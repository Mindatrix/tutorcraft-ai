import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();

const NETWORK_SCREENS: Array<{
  rel: string;
  loadingPattern: RegExp;
  retryPattern: RegExp;
}> = [
  {
    rel: 'src/components/flashcard/ImagePickerPanel.tsx',
    loadingPattern: /Đang tìm ảnh phù hợp/,
    retryPattern: /Thử tìm lại/,
  },
  {
    rel: 'src/components/flashcard/TopicSelector.tsx',
    loadingPattern: /Đang lưu\.\.\.|Đang thử lại\.\.\./,
    retryPattern: /Thử lại/,
  },
  {
    rel: 'src/components/flashcard/home-practice/AssignLessonView.tsx',
    loadingPattern: /Đang tải danh sách lớp/,
    retryPattern: /Thử lại/,
  },
  {
    rel: 'src/components/flashcard/home-practice/ClassRoomsView.tsx',
    loadingPattern: /Đang tải danh sách lớp/,
    retryPattern: /Thử lại/,
  },
  {
    rel: 'src/components/flashcard/home-practice/DuelRoomView.tsx',
    loadingPattern: /Đang tải danh sách bài học/,
    retryPattern: /Thử lại/,
  },
  {
    rel: 'src/components/flashcard/home-practice/HomePracticeReportView.tsx',
    loadingPattern: /Đang tải danh sách lớp/,
    retryPattern: /Thử lại/,
  },
  {
    rel: 'src/components/flashcard/home-practice/HomePracticeView.tsx',
    loadingPattern: /Đang tải bài học và tiến độ/,
    retryPattern: /Thử lại/,
  },
  {
    rel: 'src/components/flashcard/home-practice/QuickPracticeView.tsx',
    loadingPattern: /Đang tải bài luyện nhanh/,
    retryPattern: /Thử lại/,
  },
  {
    rel: 'src/components/flashcard/home-practice/SoloPlayView.tsx',
    loadingPattern: /Đang mở trận của bài/,
    retryPattern: /Thử lại/,
  },
];

test('PR D states: mọi màn hình gọi mạng trong flashcard/ đều có nhãn đang tải, role="alert" khi lỗi và nút Thử lại', () => {
  for (const screen of NETWORK_SCREENS) {
    const src = fs.readFileSync(path.join(ROOT, screen.rel), 'utf8');
    assert.match(
      src,
      screen.loadingPattern,
      `${screen.rel} thiếu nhãn trạng thái đang tải tiếng Việt`,
    );
    assert.match(
      src,
      /role="alert"/,
      `${screen.rel} thiếu vùng role="alert" cho trạng thái lỗi`,
    );
    assert.match(
      src,
      screen.retryPattern,
      `${screen.rel} thiếu nút Thử lại trong nhánh lỗi`,
    );
  }
});

test('PR D room hosts: nhánh lỗi fallback ở cảnh game phòng 1-1 có nút Quay lại >= 44px', () => {
  for (const rel of [
    'src/components/flashcard/home-practice/RoomGameHost.tsx',
    'src/components/flashcard/home-practice/RoomArenaHost.tsx',
    'src/components/flashcard/home-practice/RoomKayakHost.tsx',
  ]) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.match(src, /role="alert"/, `${rel} thiếu role="alert"`);
    assert.match(src, /Quay lại/, `${rel} thiếu nút Quay lại khi phòng không chơi được`);
    assert.match(src, /min-h-(?:11|12|\[44px\])/, `${rel} nút Quay lại cần >= 44px`);
  }
});

test('PR D friendly errors: không hiển thị trực tiếp chuỗi lỗi kỹ thuật (500, fetch failed, HTTP status) cho người dùng', () => {
  const checkedFiles = [
    ...NETWORK_SCREENS.map((s) => s.rel),
    'src/components/flashcard/home-practice/data-source.ts',
    'src/components/flashcard/home-practice/tutor-data-source.ts',
    'src/components/flashcard/home-practice/room-data-source.ts',
    'src/components/flashcard/home-practice/solo-types.ts',
  ];

  // Kiểm tra từng chuỗi thông báo (trên cùng một dòng) không chứa thuật ngữ kỹ thuật lộ cho người dùng
  const badUserMessage = /['"`][^'"`\n]*(?:fetch failed|HTTP\s+\d{3}|Error\s+500|Internal Server Error|NetworkError)[^'"`\n]*['"`]/i;

  for (const rel of checkedFiles) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const match = src.match(badUserMessage);
    assert.equal(
      match,
      null,
      `${rel} có chuỗi lỗi kỹ thuật lộ cho người dùng: ${match?.[0]}`,
    );
  }
});
