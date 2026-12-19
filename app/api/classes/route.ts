import { classRoutes } from '../../../src/server/studentRoutes';

const r = classRoutes();

/** Tutor: "Lớp của tôi", the signed-in tutor's classes only. */
export const GET = (req: Request) => r.list(req);
/** Tutor: a new class { name } with its class code. */
export const POST = (req: Request) => r.create(req);
