import { roomRoutes } from '../../../../../../src/server/roomRoutes';

const r = roomRoutes();

/** Student: "Sẵn sàng" (both ready: a 3 s countdown, then the match). */
export const POST = (req: Request, ctx: RouteContext<'/api/student/rooms/[rid]/ready'>) => r.ready(req, ctx);
