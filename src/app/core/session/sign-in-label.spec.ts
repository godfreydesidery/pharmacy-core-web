import { signInLabel } from './sign-in-label';

describe('signInLabel', () => {
  it('shows a staff login in lower case, pharmacy code included', () => {
    expect(signInLabel('juma@dawa')).toBe('juma@dawa');
    expect(signInLabel('juma@DAWA')).toBe('juma@dawa');
  });

  it('shows an email in lower case', () => {
    expect(signInLabel('rehema.admin@dawabora.test')).toBe('rehema.admin@dawabora.test');
  });

  it('is empty without a sign-in', () => {
    expect(signInLabel(null)).toBe('');
  });
});
