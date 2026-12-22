import { safeNextPath } from '../auth/safeNext';
import { routeKind, STUDENT_SIGN_IN } from '../../server/loginGate';

/** Where the student goes after signing in: ?next= when it is a page of this site a student may open
 *  (a learner or public page, not the sign-in page itself), else "của em". */
export function studentNextPath(raw: string): string {
  const next = safeNextPath(raw);
  if (!next || next.split(/[?#]/)[0] === STUDENT_SIGN_IN || routeKind(next.split(/[?#]/)[0]) === 'tutor') return '/student/me';
  return next;
}
