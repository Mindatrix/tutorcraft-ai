import { roomRoutes } from '../../../../../src/server/roomRoutes';

const r = roomRoutes();

/** Student: the 1-1 room as this player sees it (404 for anyone not seated in it). */
export const GET = (req: Request, ctx: RouteContext<'/api/student/rooms/[rid]'>) => r.room(req, ctx);
