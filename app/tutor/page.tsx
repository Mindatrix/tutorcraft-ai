import type { Metadata } from 'next';
import TutorHome from '../../src/components/tutor/TutorHome';

export const metadata: Metadata = {
  title: 'Bàn làm việc (Gia sư) | TutorCraft',
};

// Bàn làm việc (N2, 21/12/2026): the tutor's home page (it used to redirect to the Game Studio).
export default function TutorPage() {
  return <TutorHome />;
}
