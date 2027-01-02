// Topics on the server, S1 part A (owner, 16/12/2026). The built-in topics are the ones in
// src/components/flashcard/topics.ts (same ids, so a lesson's topicId matches what the flashcard
// page shows); a tutor's own topics are rows (`topics`, tutor_id set) with ids `custom-<code>`
// so two tutors' topics never share an id. Pure: the random source is passed in.

import { randomBytes as nodeRandomBytes } from 'node:crypto';
import {
  BUILT_IN_TOPICS,
  MAX_TOPIC_NAME_LENGTH,
  normalizeTopicSearch,
  OFFICIAL_TOPICS,
  TOPIC_GROUPS,
  UNCLASSIFIED_TOPIC_ID,
  type Topic,
  type TopicGroupId,
} from '../components/flashcard/topics';

export const CUSTOM_TOPIC_PREFIX = 'custom-';
/** 8 characters from 32: about 1.1 × 10^12 codes. */
export const CUSTOM_TOPIC_CODE_LENGTH = 8;
/** No l, o, 0, 1: easy to read out. 32 characters, so one byte & 31 picks one without bias. */
const CODE_ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';
const MAX_ID_TRIES = 5;
const CONTROL_RE = /[\u0000-\u001f\u007f-\u009f]/;

export type RandomBytes = (n: number) => Uint8Array;

/** One row of `topics` that belongs to a tutor. */
export interface CustomTopicRow {
  id: string;
  tutorId: string;
  name: string;
  groupId: TopicGroupId;
  createdAt: string;
}

export function isTopicGroupId(v: unknown): v is TopicGroupId {
  return typeof v === 'string' && TOPIC_GROUPS.some((g) => g.id === v);
}

export function isCustomTopicId(id: string): boolean {
  return new RegExp(`^${CUSTOM_TOPIC_PREFIX}[${CODE_ALPHABET}]{${CUSTOM_TOPIC_CODE_LENGTH}}$`).test(id);
}

/** A fresh `custom-<code>` id from `random`. */
export function newCustomTopicId(random: RandomBytes = nodeRandomBytes): string {
  const bytes = random(CUSTOM_TOPIC_CODE_LENGTH);
  let code = '';
  for (let i = 0; i < CUSTOM_TOPIC_CODE_LENGTH; i++) code += CODE_ALPHABET[bytes[i] & 31];
  return CUSTOM_TOPIC_PREFIX + code;
}

/**
 * Every topic the server knows, without the tutor's own: the 42 official topics the pages show
 * first (topic-catalog.ts order), then the older built-in ones whose id is not among them, so a
 * lesson saved with an old id still opens.
 */
const SERVER_TOPICS: readonly Topic[] = (() => {
  const official: Topic[] = OFFICIAL_TOPICS.map((t) => ({ id: t.id, name: t.name, groupId: t.groupId }));
  const ids = new Set(official.map((t) => t.id));
  return [...official, ...BUILT_IN_TOPICS.filter((t) => !ids.has(t.id)).map((t) => ({ ...t }))];
})();

/** Official topics first, then the older built-in ones not already listed, then the tutor's own, oldest first. */
export function listTopicsForTutor(custom: readonly CustomTopicRow[]): Topic[] {
  const own = [...custom]
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((t) => ({ id: t.id, name: t.name, groupId: t.groupId, isCustom: true }));
  return [...SERVER_TOPICS.map((t) => ({ ...t })), ...own];
}

/** The topic a lesson may use: built-in or the tutor's own, never "Chưa phân loại". */
export function findLessonTopic(topicId: string, custom: readonly CustomTopicRow[]): Topic | null {
  if (topicId === UNCLASSIFIED_TOPIC_ID) return null;
  return listTopicsForTutor(custom).find((t) => t.id === topicId) ?? null;
}

export type TopicNameCheck = { ok: true; name: string } | { ok: false; message: string };

export function validateTopicName(raw: unknown): TopicNameCheck {
  if (typeof raw !== 'string') return { ok: false, message: 'Tên chủ đề không hợp lệ.' };
  const name = raw.replace(/\s+/g, ' ').trim();
  if (!name) return { ok: false, message: 'Tên chủ đề không được để trống.' };
  if (CONTROL_RE.test(name)) return { ok: false, message: 'Tên chủ đề có ký tự không hợp lệ.' };
  if ([...name].length > MAX_TOPIC_NAME_LENGTH) {
    return { ok: false, message: `Tên chủ đề tối đa ${MAX_TOPIC_NAME_LENGTH} ký tự.` };
  }
  return { ok: true, name };
}

export type CreateTopicResult =
  | { ok: true; topic: { id: string; name: string; groupId: TopicGroupId } }
  | { ok: false; code: 'invalid-name' | 'invalid-group' | 'id-exhausted'; message: string }
  | { ok: false; code: 'duplicate'; message: string; existing: Topic };

/**
 * A new topic for a tutor. `existing` is that tutor's own topics. A name equal to a built-in or
 * an own topic once accents, đ and case are folded ("Gia dinh" = "Gia đình") is refused with the
 * topic that already has it, so the page can offer that one instead.
 */
export function createCustomTopic(
  input: { name: unknown; groupId: unknown },
  existing: readonly CustomTopicRow[],
  random: RandomBytes = nodeRandomBytes,
): CreateTopicResult {
  const checked = validateTopicName(input.name);
  if (!checked.ok) return { ok: false, code: 'invalid-name', message: checked.message };
  if (!isTopicGroupId(input.groupId)) {
    return { ok: false, code: 'invalid-group', message: 'Nhóm chủ đề không hợp lệ.' };
  }
  const key = normalizeTopicSearch(checked.name);
  const all = listTopicsForTutor(existing);
  const same = all.find((t) => normalizeTopicSearch(t.name) === key);
  if (same) {
    return { ok: false, code: 'duplicate', message: `Đã có chủ đề "${same.name}".`, existing: same };
  }
  const taken = new Set(all.map((t) => t.id));
  for (let i = 0; i < MAX_ID_TRIES; i++) {
    const id = newCustomTopicId(random);
    if (!taken.has(id)) return { ok: true, topic: { id, name: checked.name, groupId: input.groupId } };
  }
  return { ok: false, code: 'id-exhausted', message: 'Chưa tạo được mã chủ đề, thử lại sau.' };
}
