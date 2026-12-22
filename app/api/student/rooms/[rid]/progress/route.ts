import { roomRoutes } from '../../../../../../src/server/roomRoutes';

const r = roomRoutes();

/** Student: live progress { answered, correct }; answers the opponent's. */
export const POST = (req: Request, ctx: RouteContext<'/api/student/rooms/[rid]/progress'>) => r.progress(req, ctx);
