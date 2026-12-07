import type { Metadata } from 'next';
import { Suspense } from 'react';
import DeckEditorView from '../../../../src/components/flashcard/DeckEditorView';

export const metadata: Metadata = {
  title: 'Soạn bộ thẻ Flashcard | TutorCraft',
  description:
    'Soạn thẻ hai mặt, kéo đổi thứ tự, đảo mặt, xóa và tự lưu bản nháp riêng tư.',
};

async function EditorLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <DeckEditorView deckId={id} />;
}

export default function EditDeckPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-white px-4 py-12 text-center text-sm text-[#6E6E73]">
          Đang mở trình soạn bộ thẻ...
        </div>
      }
    >
      <EditorLoader params={params} />
    </Suspense>
  );
}
