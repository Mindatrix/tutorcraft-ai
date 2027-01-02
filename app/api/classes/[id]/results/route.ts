import { classRoutes } from '../../../../../src/server/studentRoutes';

const r = classRoutes();

/** Tutor: each student's class-match results (signed-in games, this tutor's battles only). */
export const GET = (req: Request, ctx: RouteContext<'/api/classes/[id]/results'>) => r.results(req, ctx);
