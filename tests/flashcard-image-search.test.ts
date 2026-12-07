import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_UPLOAD_IMAGE_BYTES,
  normalizeImageSearchText,
  resizeImageFileToDataUrl,
  searchImages,
} from '../src/components/flashcard/image-search';

test('searchImages: không giả lỗi với từ khóa "error" hoặc "loi", chỉ giả lỗi qua options.simulateError', async () => {
  const resError = await searchImages('error');
  assert.ok(Array.isArray(resError));

  const resLoi = await searchImages('loi');
  assert.ok(Array.isArray(resLoi));

  const resLoiDiacritic = await searchImages('lỗi');
  assert.ok(Array.isArray(resLoiDiacritic));

  await assert.rejects(
    () => searchImages('sunlight', { simulateError: true }),
    /Không thể tải danh sách ảnh/,
  );
});

test('normalizeImageSearchText & searchImages: chuẩn hóa đ/Đ thành d để khớp từ khóa tiếng Việt', async () => {
  assert.equal(normalizeImageSearchText('đồng cỏ'), 'dong co');
  assert.equal(normalizeImageSearchText('Đô thị xanh'), 'do thi xanh');

  const meadowResults = await searchImages('đồng cỏ');
  assert.ok(meadowResults.length > 0);
  assert.equal(meadowResults[0].id, 'img-meadow');

  const cityResults = await searchImages('Đô thị');
  assert.ok(cityResults.length > 0);
  assert.equal(cityResults[0].id, 'img-city');
});

test('resizeImageFileToDataUrl: từ chối ảnh vượt quá giới hạn dung lượng 5 MB', async () => {
  const oversized = {
    name: 'large-photo.jpg',
    type: 'image/jpeg',
    size: MAX_UPLOAD_IMAGE_BYTES + 1,
  } as unknown as File;

  await assert.rejects(
    () => resizeImageFileToDataUrl(oversized),
    /vượt quá dung lượng tối đa 5 MB/,
  );
});
