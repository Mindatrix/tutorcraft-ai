import { studentRoutes } from '../../../../src/server/studentRoutes';

const r = studentRoutes();

/** Student: sign out on this device (clears the cookie). */
export const POST = (req: Request) => r.logout(req);
