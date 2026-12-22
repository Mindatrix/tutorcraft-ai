import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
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

test('dictionary credits data contains 4 permitted sources including Octanove and CMU with valid HTTPS links when present', () => {
  assert.equal(DICTIONARY_CREDIT_SOURCES.length, 4);

  const ids = DICTIONARY_CREDIT_SOURCES.map((s) => s.id);
  assert.deepEqual(ids, [
    'viwiktionary-kaikki',
    'cefrj-olp',
    'octanove-c1-c2',
    'cmu-pronouncing-dict',
  ]);

  for (const source of DICTIONARY_CREDIT_SOURCES) {
    assert.ok(source.name.trim().length > 0, `Thiếu tên nguồn: ${source.id}`);
    assert.ok(source.licenseName.trim().length > 0, `Thiếu tên giấy phép: ${source.id}`);
    if (source.sourceUrl) {
      assert.ok(source.sourceUrl.startsWith('https://'), `Link gốc phải là https: ${source.sourceUrl}`);
    }
    if (source.licenseUrl) {
      assert.ok(source.licenseUrl.startsWith('https://'), `Link giấy phép phải là https: ${source.licenseUrl}`);
    }
    assert.ok(source.dataUsedVi.trim().length > 0);
  }

  // Kiểm tra 2 nguồn gốc ban đầu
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

  // Kiểm tra 2 nguồn bổ sung từ meta.json: Octanove và CMU
  const octanove = DICTIONARY_CREDIT_SOURCES.find((s) => s.id === 'octanove-c1-c2');
  assert.ok(octanove, 'Thiếu nguồn Octanove');
  assert.ok(octanove.name.includes('Octanove Vocabulary Profile C1/C2'));
  assert.equal(octanove.licenseName, 'CC BY-SA 4.0');
  assert.equal(octanove.licenseUrl, 'https://creativecommons.org/licenses/by-sa/4.0/');
  assert.equal(octanove.sourceUrl, 'https://github.com/openlanguageprofiles/olp-en-cefrj');
  assert.equal(octanove.citationText, 'Octanove Labs');

  const cmu = DICTIONARY_CREDIT_SOURCES.find((s) => s.id === 'cmu-pronouncing-dict');
  assert.ok(cmu, 'Thiếu nguồn CMU Pronouncing Dictionary');
  assert.equal(cmu.name, 'CMU Pronouncing Dictionary');
  assert.equal(cmu.licenseName, 'BSD-2-Clause');
  assert.equal(cmu.licenseUrl, 'https://opensource.org/license/bsd-2-clause');
  assert.ok(cmu.citationText.includes('Carnegie Mellon University'));
});

test('DictionaryCreditsSection renders all 4 sources, licenses, safe external links, font sizes >= 16px for upgraded text, and error report note', () => {
  const html = renderToStaticMarkup(React.createElement(DictionaryCreditsSection));
  const decodedHtml = html.replace(/&amp;/g, '&');

  // Tiêu đề & đoạn giới thiệu
  assert.ok(decodedHtml.includes('Ghi công dữ liệu Từ điển'));
  assert.ok(decodedHtml.includes(CREDITS_INTRO_SENTENCES));

  // Đủ 4 nguồn kèm tên giấy phép và đường dẫn hợp lệ (khi có)
  for (const source of DICTIONARY_CREDIT_SOURCES) {
    assert.ok(decodedHtml.includes(source.name), `Không render tên nguồn ${source.name}`);
    assert.ok(decodedHtml.includes(source.licenseName), `Không render giấy phép ${source.licenseName}`);
    if (source.sourceUrl) {
      assert.ok(html.includes(`href="${source.sourceUrl}"`), `Thiếu href ${source.sourceUrl}`);
    }
    if (source.licenseUrl) {
      assert.ok(html.includes(`href="${source.licenseUrl}"`), `Thiếu href ${source.licenseUrl}`);
    }
  }

  // Không còn text-xs, text-[15px], hoặc text-sm trên trang Ghi công từ điển
  assert.ok(!html.includes('text-xs'), 'Không được còn class text-xs trên DictionaryCreditsSection');
  assert.ok(!html.includes('text-[15px]'), 'Không được còn class text-[15px] trên DictionaryCreditsSection');
  assert.ok(!html.includes('text-sm'), 'Không được còn class text-sm trên DictionaryCreditsSection');

  // Mọi thẻ <a> ngoài đều có target="_blank" và rel="noopener noreferrer"
  const anchorTags = html.match(/<a\s[^>]*>/g) ?? [];
  assert.equal(
    anchorTags.length,
    8,
    'Phải có 8 liên kết ngoài (3 trang gốc + 4 văn bản giấy phép + 1 link phạm vi CC BY-SA 4.0)',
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

test('DictionaryView does not contain QA demo error trigger and preserves real error state', () => {
  const dictionaryViewPath = path.join(
    process.cwd(),
    'src/components/dictionary/DictionaryView.tsx',
  );
  const source = fs.readFileSync(dictionaryViewPath, 'utf8');

  assert.ok(!source.includes('Demo kiểm thử'), 'Không được còn khối Demo kiểm thử trong DictionaryView');
  assert.ok(!source.includes('Mô phỏng trạng thái lỗi'), 'Không được còn nút mô phỏng lỗi trong DictionaryView');
  assert.ok(source.includes("viewState.status === 'error'"), 'Phải giữ nguyên trạng thái lỗi thật của từ điển');
  assert.ok(source.includes('Thử lại'), 'Phải giữ nguyên nút Thử lại khi tải thất bại');
});
