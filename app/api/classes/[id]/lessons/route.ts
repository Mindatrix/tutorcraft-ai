import { lessonRoutes } from '../../../../../src/server/lessonRoutes';

const r = lessonRoutes();

/** Tutor: the class's lessons (?archived=none|include|only) and its home-practice switch. */
export const GET = (req: Request, ctx: RouteContext<'/api/classes/[id]/lessons'>) => r.list(req, ctx);
/** Tutor: a new lesson { title, topicId, game, words, settings? }; the topic name is the server's. */
export const POST = (req: Request, ctx: RouteContext<'/api/classes/[id]/lessons'>) => r.create(req, ctx);
