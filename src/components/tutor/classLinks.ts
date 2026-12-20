// N3b (21/12/2026): the three links in a class's detail on /tutor/classes. Own small builders
// (the data source's buildAssignLessonHref/buildHomeReportHref are not on this branch yet). The
// class id is always encoded; a page that does not read classId just ignores it.

export const ASSIGN_LESSON_PATH = '/flashcard-demo/giao-bai';
/** ClassRoomsView's real route (app/flashcard-demo/phong-cua-lop): it reads ?source=, not classId. */
export const CLASS_ROOM_PATH = '/flashcard-demo/phong-cua-lop';
export const HOME_REPORT_PATH = '/flashcard-demo/bao-cao-o-nha';

const withClass = (path: string, classId: string) => `${path}?source=api&classId=${encodeURIComponent(classId)}`;

/** "Giao bài" for this class. */
export const assignLessonHref = (classId: string) => withClass(ASSIGN_LESSON_PATH, classId);
/** "Phòng của lớp": the page has no class parameter, so the plain link (real data, ?source=api). */
export const classRoomHref = () => `${CLASS_ROOM_PATH}?source=api`;
/** "Xem kết quả" for this class. */
export const homeReportHref = (classId: string) => withClass(HOME_REPORT_PATH, classId);
