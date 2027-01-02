import { studentRoutes } from '../../../../src/server/studentRoutes';

const r = studentRoutes();

/** Student: who is signed in on this device, or { me: null }. */
export const GET = (req: Request) => r.me(req);
