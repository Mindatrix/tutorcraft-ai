import { topicRoutes } from '../../../src/server/lessonRoutes';

const r = topicRoutes();

/** Tutor: topic groups, built-in topics and the tutor's own topics. */
export const GET = (req: Request) => r.list(req);
/** Tutor: a topic of the tutor's own { name, groupId }. */
export const POST = (req: Request) => r.create(req);
