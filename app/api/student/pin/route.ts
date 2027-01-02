import { studentRoutes } from '../../../../src/server/studentRoutes';

const r = studentRoutes();

/** Student: change their own PIN { old, pin, again }; other devices are signed out. */
export const POST = (req: Request) => r.changePin(req);
