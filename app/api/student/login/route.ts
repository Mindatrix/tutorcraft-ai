import { studentRoutes } from '../../../../src/server/studentRoutes';

const r = studentRoutes();

/** Student: sign in with { code, name, pin }; sets the HttpOnly cookie. */
export const POST = (req: Request) => r.login(req);
