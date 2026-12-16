import { roomRoutes } from '../../../../../../src/server/roomRoutes';

const r = roomRoutes();

/** Student: the result { correct, total, wrongWordIds, completed }, saved once as a lesson attempt. */
export const POST = (req: Request, ctx: RouteContext<'/api/student/rooms/[rid]/result'>) => r.result(req, ctx);
