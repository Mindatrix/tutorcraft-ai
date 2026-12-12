import { classRoutes } from '../../../../../src/server/studentRoutes';

const r = classRoutes();

/** Tutor: a new PIN for every student of the class (shown once, as cards to print). */
export const POST = (req: Request, ctx: RouteContext<'/api/classes/[id]/pins'>) => r.resetAll(req, ctx);
