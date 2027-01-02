import { classRoutes } from '../../../../../../src/server/studentRoutes';

const r = classRoutes();

/** Tutor: { action: 'reset-pin' | 'unlock' | 'sign-out' | 'rename', name? } on one student. */
export const POST = (req: Request, ctx: RouteContext<'/api/classes/[id]/students/[sid]'>) => r.studentAction(req, ctx);
/** Tutor: remove the student from the class. */
export const DELETE = (req: Request, ctx: RouteContext<'/api/classes/[id]/students/[sid]'>) => r.removeStudent(req, ctx);
