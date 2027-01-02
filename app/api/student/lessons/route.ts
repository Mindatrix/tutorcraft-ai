import { studentLessonRoutes } from '../../../../src/server/lessonRoutes';

const r = studentLessonRoutes();

/** Student: the own class's lessons and own progress (empty when home practice is off). */
export const GET = (req: Request) => r.list(req);
