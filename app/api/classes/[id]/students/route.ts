import { classRoutes } from '../../../../../src/server/studentRoutes';

const r = classRoutes();

/** Tutor: one of their classes and its students (no PIN, ever). */
export const GET = (req: Request, ctx: RouteContext<'/api/classes/[id]/students'>) => r.students(req, ctx);
/** Tutor: add students { names } (one per line); each new PIN is in this answer only. */
export const POST = (req: Request, ctx: RouteContext<'/api/classes/[id]/students'>) => r.addStudents(req, ctx);
