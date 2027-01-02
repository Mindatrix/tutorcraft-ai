import { studentLessonRoutes } from '../../../../../../src/server/lessonRoutes';

const r = studentLessonRoutes();

/** Student: one home attempt { correct, total, wrongWordIds, completed } (checked, not graded again). */
export const POST = (req: Request, ctx: RouteContext<'/api/student/lessons/[lid]/attempts'>) => r.attempt(req, ctx);
