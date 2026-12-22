import { classRoutes } from '../../../../src/server/studentRoutes';

const r = classRoutes();

/** Tutor: { action: 'new-code' | 'archive' | 'restore' } on one of their classes. */
export const POST = (req: Request, ctx: RouteContext<'/api/classes/[id]'>) => r.update(req, ctx);
