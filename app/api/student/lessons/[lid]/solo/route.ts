import { studentLessonRoutes } from '../../../../../../src/server/lessonRoutes';

const r = studentLessonRoutes();

/** Student (Chơi một mình, PR S1): the lesson's hidden battle { battleId } to play alone. */
export const POST = (req: Request, ctx: RouteContext<'/api/student/lessons/[lid]/solo'>) => r.solo(req, ctx);
