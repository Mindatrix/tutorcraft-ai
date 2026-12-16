import { roomRoutes } from '../../../../../src/server/roomRoutes';

const r = roomRoutes();

/** Tutor: the class's open and recent 1-1 rooms (own classes only). */
export const GET = (req: Request, ctx: RouteContext<'/api/classes/[id]/rooms'>) => r.classRooms(req, ctx);
