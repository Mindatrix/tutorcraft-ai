import { roomRoutes } from '../../../../../../src/server/roomRoutes';

const r = roomRoutes();

/** Student: leave the room (cancelled before the match, a loss during it). */
export const POST = (req: Request, ctx: RouteContext<'/api/student/rooms/[rid]/leave'>) => r.leave(req, ctx);
