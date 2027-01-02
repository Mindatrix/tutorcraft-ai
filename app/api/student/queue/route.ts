import { roomRoutes } from '../../../../src/server/roomRoutes';

const r = roomRoutes();

/** Student: join the 1-1 queue { lessonId, game } (pairs with a classmate on the same lesson and game). */
export const POST = (req: Request) => r.joinQueue(req);
/** Student: the queue (after 20 s alone, a room with the bot "Bạn Máy"). */
export const GET = (req: Request) => r.queueState(req);
/** Student: leave the queue (a room already made stays). */
export const DELETE = (req: Request) => r.leaveQueue(req);
