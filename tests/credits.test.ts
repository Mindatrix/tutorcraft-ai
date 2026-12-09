import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  CREDITS_INTRO_SENTENCES,
  DERIVATIVE_LICENSE_STATEMENT,
  DERIVATIVE_LICENSE_URL,
  DICTIONARY_CREDIT_SOURCES,
  REPORT_CONTENT_ERROR_NOTE,
} from '../src/components/credits/dictionary-credits-data';
import DictionaryCreditsSection from '../src/components/credits/DictionaryCreditsSection';

test('dictionary credits data contains exactly 2 permitted sources with valid HTTPS links and licenses', () => {
  assert.equal(DICTIONARY_CREDIT_SOURCES.length, 2);

  const ids = DICTIONARY_CREDIT_SOURCES.map((s) => s.id);
  assert.deepEqual(ids, ['viwiktionary-kaikki', 'cefrj-olp']);

  for (const source of DICTIONARY_CREDIT_SOURCES) {
    assert.ok(source.name.trim().length > 0, `Thiếu tên nguồn: ${source.id}`);
    assert.ok(source.licenseName.trim().length > 0, `Thiếu tên giấy phép: ${source.id}`);
    assert.ok(source.sourceUrl.startsWith('https://'), `Link gốc phải là https: ${source.sourceUrl}`);
    assert.ok(source.licenseUrl.startsWith('https://'), `Link giấy phép phải là https: ${source.licenseUrl}`);
    assert.ok(source.dataUsedVi.trim().length > 0);
    assert.ok(source.modificationsVi.trim().length > 0);
    assert.ok(source.citationText.trim().length > 0);
  }

  // Kiểm tra đúng 2 nguồn đã được phép
  assert.equal(
    DICTIONARY_CREDIT_SOURCES[0].sourceUrl,
    'https://kaikki.org/viwiktionary/rawdata.html',
  );
  assert.equal(
    DICTIONARY_CREDIT_SOURCES[1].sourceUrl,
    'https://github.com/openlanguageprofiles/olp-en-cefrj',
  );
  assert.ok(
    DICTIONARY_CREDIT_SOURCES[0].modificationsVi.includes('một số mục do TutorCraft tự biên tập'),
    'Phải ghi rõ phần mục từ do TutorCraft tự biên tập',
  );
});

test('DictionaryCreditsSection renders both sources, licenses, safe external links, and error report note', () => {
  const html = renderToStaticMarkup(React.createElement(DictionaryCreditsSection));
  const decodedHtml = html.replace(/&amp;/g, '&');

  // Tiêu đề & đoạn giới thiệu
  assert.ok(decodedHtml.includes('Ghi công dữ liệu Từ điển'));
  assert.ok(decodedHtml.includes(CREDITS_INTRO_SENTENCES));

  // Đủ 2 nguồn kèm tên giấy phép và đường dẫn hợp lệ mở tab mới với rel="noopener noreferrer"
  for (const source of DICTIONARY_CREDIT_SOURCES) {
    assert.ok(decodedHtml.includes(source.name), `Không render tên nguồn ${source.name}`);
    assert.ok(decodedHtml.includes(source.licenseName), `Không render giấy phép ${source.licenseName}`);
    assert.ok(html.includes(`href="${source.sourceUrl}"`), `Thiếu href ${source.sourceUrl}`);
    assert.ok(html.includes(`href="${source.licenseUrl}"`), `Thiếu href ${source.licenseUrl}`);
  }

  // Mọi thẻ <a> ngoài đều có target="_blank" và rel="noopener noreferrer"
  const anchorTags = html.match(/<a\s[^>]*>/g) ?? [];
  assert.equal(
    anchorTags.length,
    5,
    'Phải có 5 liên kết ngoài (2 trang gốc + 2 văn bản giấy phép + 1 link phạm vi CC BY-SA 4.0)',
  );
  for (const tag of anchorTags) {
    assert.ok(tag.includes('href="https://'), `Liên kết phải là https: ${tag}`);
    assert.ok(tag.includes('target="_blank"'), `Thiếu target="_blank": ${tag}`);
    assert.ok(
      tag.includes('rel="noopener noreferrer"'),
      `Thiếu rel="noopener noreferrer": ${tag}`,
    );
  }

  // Câu phân định phạm vi CC BY-SA 4.0 cho dữ liệu phái sinh vs mã nguồn ứng dụng
  assert.ok(decodedHtml.includes(DERIVATIVE_LICENSE_STATEMENT));
  assert.ok(html.includes(`href="${DERIVATIVE_LICENSE_URL}"`));
  assert.ok(decodedHtml.includes('mã nguồn ứng dụng không thuộc phạm vi giấy phép này'));

  // Dòng cuối Báo lỗi nội dung
  assert.ok(html.includes('Báo lỗi nội dung'));
  assert.ok(html.includes(REPORT_CONTENT_ERROR_NOTE));
});
