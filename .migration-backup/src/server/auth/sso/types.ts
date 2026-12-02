/**
 * Future NxtWave SSO (AUTHENTICATION.md §5, D-016, TD-01, Q-11). INTERFACE ONLY.
 *
 * The protocol, endpoints, client credentials and claim names are not known yet, so no provider exists in
 * production code and no SSO route is exposed. When the specification arrives, a provider implements this
 * interface; `completeStudentSignIn` then upserts the student (read-only profile, FR-05) and creates the SAME
 * database session as staff, so authorization is identical for every role.
 */
export interface SsoIdentity {
  /** Stable unique id from NxtWave. */
  subject: string;
  name: string;
  /** FR-05: "email or ID". */
  email: string | null;
  studentId: string | null;
  collegeId: string | null;
  collegeName: string | null;
}

export interface SsoProvider {
  /** Begin sign-in; returns where to send the browser and a state cookie to bind the callback. */
  start(params: { returnTo: string }): Promise<{ redirectUrl: string; stateCookie: string }>;
  /** Complete sign-in from the callback; must verify signatures and state before returning claims. */
  complete(request: Request, stateCookie: string): Promise<SsoIdentity>;
}
