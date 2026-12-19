import { studentRoutes } from '../../../../src/server/studentRoutes';

const r = studentRoutes();

/** Anyone with a class code: the nicknames to pick from at sign-in, or { enabled: false }. */
export const GET = (req: Request) => r.roster(req);
