import { lessonRoutes } from '../../../../../../src/server/lessonRoutes';

const r = lessonRoutes();

/** Tutor: change { title?, topicId?, settings? } (never the words: they are what was taught). */
export const PATCH = (req: Request, ctx: RouteContext<'/api/classes/[id]/lessons/[lid]'>) => r.update(req, ctx);
/** Tutor: archive the lesson (it is never deleted). */
export const DELETE = (req: Request, ctx: RouteContext<'/api/classes/[id]/lessons/[lid]'>) => r.archive(req, ctx);
