import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  DICTIONARY_CREDIT_SOURCES,
} from '../src/components/credits/dictionary-credits-data';
import DictionaryCreditsSection from '../src/components/credits/DictionaryCreditsSection';

test('danh sách nguồn dữ liệu thuần: mỗi nguồn có tên, mục đích, giấy phép và liên kết hợp lệ (hoặc ghi chú chờ bổ sung)', () => {
  assert.ok(DICTIONARY_CREDIT_SOURCES.length >= 4);

  for (const source of DICTIONARY_CREDIT_SOURCES) {
    assert.ok(source.name.trim().length > 0, `Thiếu tên nguồn: ${source.id}`);
    assert.ok(source.dataUsedVi.trim().length > 0, `Thiếu mục đích sử dụng: ${source.id}`);
    assert.ok(source.licenseName.trim().length > 0, `Thiếu giấy phép: ${source.id}`);

    const hasSourceLink = source.sourceUrl.startsWith('https://');
    const hasLicenseLink = source.licenseUrl.startsWith('https://');
    const isPending = /đang xác nhận|chờ bổ sung/i.test(
      `${source.licenseName} ${source.licenseNoteVi}`,
    );
    assert.ok(
      hasSourceLink || hasLicenseLink || isPending,
      `Nguồn ${source.id} phải có liên kết https:// hoặc ghi chú đang xác nhận/chờ bổ sung`,
    );
  }
});

test('DictionaryCreditsSection: chữ >= 16px và không còn chuỗi nội bộ (Demo, Nhánh, Mục)', () => {
  const html = renderToStaticMarkup(React.createElement(DictionaryCreditsSection));

  assert.ok(!html.includes('text-xs'), 'Không được dùng text-xs trong phần ghi công');
  assert.ok(!html.includes('text-sm'), 'Không được dùng text-sm trong phần ghi công');
  assert.ok(!html.includes('text-[15px]'), 'Không được dùng text-[15px] trong phần ghi công');

  for (const forbidden of ['Demo', 'Nhánh', 'Mục']) {
    assert.ok(
      !html.includes(forbidden),
      `Không được còn chuỗi nội bộ "${forbidden}" trên DictionaryCreditsSection`,
    );
  }
});

test('DictionaryView: footer ghi công dùng chữ >= 16px, có link tới /credits và không còn chuỗi nội bộ', () => {
  const viewPath = path.join(
    process.cwd(),
    'src/components/dictionary/DictionaryView.tsx',
  );
  const src = fs.readFileSync(viewPath, 'utf8');

  assert.ok(src.includes('href="/credits"'), 'DictionaryView phải có liên kết tới /credits');
  assert.ok(
    !src.includes('rounded-tc-card border border-tc-line bg-tc-paper px-4 py-3.5 text-xs'),
    'Footer nguồn & giấy phép trong DictionaryView phải dùng chữ >= 16px',
  );
  for (const forbidden of ['Demo', 'Nhánh', 'Mục']) {
    assert.ok(
      !src.includes(forbidden),
      `Không được còn chuỗi nội bộ "${forbidden}" trong DictionaryView.tsx`,
    );
  }
});
