import { requireTutor } from '../../../../src/server/auth';
import { rateLimit } from '../../../../src/server/rateLimit';
import { serverSupabase } from '../../../../src/server/supabase-server';
import { myBattlesHandler, type DbLike } from '../../../../src/server/tutorBattles';

/** Tutor: "Đấu trường của tôi", the signed-in tutor's own battles only (newest 50). */
export const GET = myBattlesHandler({
  tutor: requireTutor,
  db: () => serverSupabase() as unknown as DbLike | null,
  limit: (id) => rateLimit(`my-battles:${id}`, 60, 60_000).ok,
});
