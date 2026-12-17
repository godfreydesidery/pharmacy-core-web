/**
 * A sign-in as it is shown. Logins are stored and shown in lower case: an email as it is, and a
 * pharmacy's staff login as username@code (juma@dawa), even when the pharmacy's code is shown as
 * DAWA elsewhere. Sign-in accepts either case.
 */
export function signInLabel(signIn: string | null | undefined): string {
  return (signIn ?? '').toLowerCase();
}
