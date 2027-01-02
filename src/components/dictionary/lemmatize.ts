import { IRREGULAR_LEMMA_MAP } from './irregular-data';

const POSSESSIVE_PRONOUNS = new Set([
  'my',
  'your',
  'his',
  'her',
  'its',
  'our',
  'their',
]);

const OBJECT_PRONOUNS = new Set(['me', 'him', 'her', 'them', 'us', 'you']);

const DOUBLED_CONSONANT_RE = /([bcdfghjklmnpqrstvwxz])\1$/;

/**
 * Chuẩn hoá chuỗi tra cứu: bỏ dấu câu ở đầu/cuối, gộp khoảng trắng thừa, chuyển chữ thường.
 * Giữ dấu nháy đơn nội bộ (don't, one's) và dấu gạch nối (get-up, take-off).
 */
export function cleanLookupQuery(raw: string): string {
  return String(raw || '')
    .replace(/[’‘]/g, "'")
    .trim()
    .replace(/^[\s.,!?;:"()[\]{}…—–-]+|[\s.,!?;:"()[\]{}…—–-]+$/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/**
 * Tách truy vấn thành danh sách token (tách theo khoảng trắng và dấu gạch nối)
 * để tra từng từ thành phần khi không tìm thấy nguyên cụm.
 */
export function extractQueryTokens(raw: string): string[] {
  const cleaned = cleanLookupQuery(raw);
  if (!cleaned) return [];
  return cleaned
    .split(/[\s-]+/)
    .map((tok) => tok.replace(/^'+|'+$/g, ''))
    .filter((tok) => tok.length > 0);
}

/**
 * Trả về danh sách ứng viên dạng gốc (lemma) cho MỘT từ tiếng Anh, xếp theo độ tin cậy giảm dần.
 * Không chứa lại chính `word` đầu vào (trừ khi đã bỏ sở hữu cách `'s`).
 * Caller chỉ nên giữ ứng viên thực sự có trong kho từ.
 */
export function getLemmaCandidates(rawWord: string): string[] {
  const word = cleanLookupQuery(rawWord);
  if (!word || word.length < 2) return [];

  const out: string[] = [];
  const push = (candidate: string) => {
    const c = candidate.trim().toLowerCase();
    if (c.length >= 2 && c !== word && !out.includes(c)) {
      out.push(c);
    }
  };

  // 1. Sở hữu cách 's / s'
  if (word.endsWith("'s") && word.length > 3) {
    const stem = word.slice(0, -2);
    push(stem);
    for (const sub of getLemmaCandidates(stem)) push(sub);
  } else if (word.endsWith("s'") && word.length > 3) {
    const stem = word.slice(0, -1);
    push(stem);
    for (const sub of getLemmaCandidates(stem)) push(sub);
  }

  // 2. Bảng bất quy tắc (độ tin cậy cao nhất)
  const irregulars = IRREGULAR_LEMMA_MAP.get(word);
  if (irregulars) {
    for (const base of irregulars) push(base);
  }

  // 3. Quy tắc đuôi -ing (running -> run, making -> make, lying -> lie, playing -> play)
  if (word.endsWith('ing') && word.length > 4) {
    const stem = word.slice(0, -3);
    if (stem.endsWith('y') && stem.length <= 3) {
      // lying -> lie, dying -> die, tying -> tie
      push(`${stem.slice(0, -1)}ie`);
    }
    if (DOUBLED_CONSONANT_RE.test(stem) && stem.length >= 3) {
      // running -> run, getting -> get, stopping -> stop
      push(stem.slice(0, -1));
    }
    push(stem);
    if (!stem.endsWith('e')) {
      // making -> make, taking -> take, writing -> write
      push(`${stem}e`);
    }
  }

  // 4. Quy tắc đuôi -ied / -ed (studied -> study, stopped -> stop, loved -> love, walked -> walk)
  if (word.endsWith('ied') && word.length > 4) {
    push(`${word.slice(0, -3)}y`);
  }
  if (word.endsWith('ed') && word.length > 3) {
    const stem = word.slice(0, -2);
    if (DOUBLED_CONSONANT_RE.test(stem) && stem.length >= 3) {
      // stopped -> stop, planned -> plan
      push(stem.slice(0, -1));
    }
    push(stem);
    // loved -> love, used -> use
    push(`${stem}e`);
  }

  // 5. Quy tắc đuôi số nhiều / ngôi 3 số ít: -ies, -ves, -es, -s
  if (word.endsWith('ies') && word.length > 4) {
    push(`${word.slice(0, -3)}y`);
  }
  if (word.endsWith('ves') && word.length > 4) {
    const stem = word.slice(0, -3);
    push(`${stem}f`);
    push(`${stem}fe`);
  }
  if (word.endsWith('es') && word.length > 3) {
    const stem = word.slice(0, -2);
    push(stem);
    push(`${stem}e`);
  }
  if (word.endsWith('s') && !word.endsWith('ss') && word.length > 2) {
    push(word.slice(0, -1));
  }

  // 6. Quy tắc so sánh -ier / -iest / -er / -est (happier -> happy, bigger -> big, larger -> large)
  if (word.endsWith('iest') && word.length > 5) {
    push(`${word.slice(0, -4)}y`);
  } else if (word.endsWith('est') && word.length > 4) {
    const stem = word.slice(0, -3);
    if (DOUBLED_CONSONANT_RE.test(stem) && stem.length >= 3) {
      push(stem.slice(0, -1));
    }
    push(stem);
    push(`${stem}e`);
  }

  if (word.endsWith('ier') && word.length > 4) {
    push(`${word.slice(0, -3)}y`);
  } else if (word.endsWith('er') && word.length > 3) {
    const stem = word.slice(0, -2);
    if (DOUBLED_CONSONANT_RE.test(stem) && stem.length >= 3) {
      push(stem.slice(0, -1));
    }
    push(stem);
    push(`${stem}e`);
  }

  return out;
}

/**
 * Sinh các dạng cụm ứng viên cho một truy vấn (1 từ hoặc nhiều từ),
 * theo thứ tự ưu tiên: biến thể dấu gạch nối/khoảng trắng -> biến thể về gốc từng token ->
 * chuẩn hoá đại từ sở hữu (`your/my/his...` -> `one's`) và tân ngữ (`me/him/them...` -> `someone`).
 * Không chứa lại đúng chuỗi `cleanLookupQuery(rawQuery)` ban đầu.
 */
export function buildPhraseCandidates(
  rawQuery: string,
  options: { includeJoined?: boolean } = {},
): string[] {
  const { includeJoined = false } = options;
  const cleaned = cleanLookupQuery(rawQuery);
  if (!cleaned) return [];

  const out: string[] = [];
  const push = (candidate: string) => {
    const c = candidate.trim().replace(/\s+/g, ' ').toLowerCase();
    if (c && c !== cleaned && !out.includes(c)) {
      out.push(c);
    }
  };

  // 1. Biến thể dấu gạch nối <-> khoảng trắng (vd: get-up <-> get up, take-off <-> take off)
  if (cleaned.includes('-')) {
    push(cleaned.replace(/-/g, ' '));
    if (includeJoined) push(cleaned.replace(/-/g, ''));
  }
  if (cleaned.includes(' ')) {
    push(cleaned.replace(/\s+/g, '-'));
    if (includeJoined) {
      const parts = cleaned.split(' ');
      if (parts.length === 2) {
        push(parts.join(''));
      }
    }
  }

  // 2. Truy vấn đơn từ: lấy trực tiếp ứng viên lemma
  const tokens = cleaned.split(/[\s-]+/).filter(Boolean);
  if (tokens.length === 1) {
    for (const lemma of getLemmaCandidates(tokens[0])) {
      push(lemma);
    }
    return out;
  }

  // 3. Truy vấn nhiều từ: lấy tổ hợp dạng gốc cho từng token (giới hạn an toàn tối đa 32 tổ hợp)
  const tokenOptions: string[][] = tokens.map((tok, idx) => {
    const opts = [tok];
    // Chỉ mở rộng lemma mạnh cho động từ/từ nội dung (giữ tối đa 3 ứng viên mỗi token)
    const maxPerToken = idx === 0 ? 3 : 2;
    for (const lem of getLemmaCandidates(tok).slice(0, maxPerToken)) {
      if (!opts.includes(lem)) opts.push(lem);
    }
    return opts;
  });

  const baseCombos: string[][] = [[]];
  const MAX_COMBOS = 32;
  for (const opts of tokenOptions) {
    const nextCombos: string[][] = [];
    for (const prefix of baseCombos) {
      for (const opt of opts) {
        nextCombos.push([...prefix, opt]);
        if (nextCombos.length >= MAX_COMBOS) break;
      }
      if (nextCombos.length >= MAX_COMBOS) break;
    }
    baseCombos.length = 0;
    baseCombos.push(...nextCombos);
  }

  for (const combo of baseCombos) {
    const spaced = combo.join(' ');
    push(spaced);
    if (combo.length === 2) {
      push(combo.join('-'));
      if (includeJoined) push(combo.join(''));
    }
  }

  // 4. Chuẩn hoá đại từ sở hữu (-> one's) và đại từ tân ngữ (-> someone) trên các tổ hợp
  for (const combo of baseCombos.slice(0, 12)) {
    let hasPossessive = false;
    const withOnes = combo.map((tok) => {
      if (POSSESSIVE_PRONOUNS.has(tok)) {
        hasPossessive = true;
        return "one's";
      }
      return tok;
    });
    if (hasPossessive) {
      push(withOnes.join(' '));
    }

    let hasObject = false;
    const withSomeone = combo.map((tok) => {
      if (OBJECT_PRONOUNS.has(tok)) {
        hasObject = true;
        return 'someone';
      }
      return tok;
    });
    if (hasObject) {
      push(withSomeone.join(' '));
    }
  }

  return out;
}
