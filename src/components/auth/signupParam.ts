// "Đăng ký" from the home page (trang bìa v2, 23/12/2026): /tutor/create?dang-ky=1 opens TutorGate on
// its sign-up form instead of the sign-in one. Pure, so it is tested without a browser.

export const SIGNUP_PARAM = 'dang-ky';

/** True when the page was opened with ?dang-ky=1. */
export function signupAsked(search: string): boolean {
  return new URLSearchParams(search).get(SIGNUP_PARAM) === '1';
}
