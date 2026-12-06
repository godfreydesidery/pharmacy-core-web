import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SettingsStore } from '../format/settings.store';
import { Translations } from '../i18n/translations.store';
import { SessionStore } from '../session/session.store';
import { ToastService } from '../ui/toast.service';
import { Api } from './api.service';
import { ApiWarning, apiInterceptor, warningText } from './api.interceptor';
import { Settings } from './models';

/** Bank takings / move money (api#145): the overdraw warning and the transfer's idempotency. */
describe('apiInterceptor, money accounts', () => {
  let api: Api;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([apiInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    api = TestBed.inject(Api);
    http = TestBed.inject(HttpTestingController);
    const session = TestBed.inject(SessionStore);
    session.signIn({
      token: 'pcs_abc',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      user: { uid: 'u1', name: 'Amina', email: 'a@x.tz', rootAdmin: true },
      memberships: [],
    });
    session.enterAsRoot(
      { uid: 'tenant-1', code: 'AFYA', name: 'Afya', status: 'ACTIVE' },
      [{ uid: 'branch-1', code: 'HQ', name: 'HQ' }],
      { uid: 'branch-1', code: 'HQ', name: 'HQ' },
    );
    TestBed.inject(SettingsStore).set({ currency: 'TZS' } as Settings);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  const overdrawn: ApiWarning = {
    reason: 'account_overdrawn',
    message: '1020 Mobile Money is below zero in the books after this: -20000.00. Saved.',
    field: 'paymentMethod',
    productUid: null,
    product: null,
    plan: null,
    price: null,
    cost: null,
    account: '1020',
    balance: -20000,
  };

  const t = (key: string, params?: Record<string, unknown>, fallback?: string) =>
    TestBed.inject(Translations).t(key, params as never, fallback);

  for (const [path, body] of [
    ['/expenses', { amount: 50000 }],
    ['/finance/supplier-payments', { amount: 50000 }],
    ['/finance/money-transfers', { fromAccount: 'MOBILE_MONEY', toAccount: 'BANK' }],
  ] as const) {
    it(`shows an overdrawn account after POST ${path} as a warning toast`, async () => {
      const toasts = TestBed.inject(ToastService);
      const result = api.post(path, body, { silent: true });
      http
        .expectOne(`/api/v1${path}`)
        .flush({ success: true, data: { uid: 'x1' }, warnings: [overdrawn] });
      expect(await result).toEqual({ uid: 'x1' });
      const toast = toasts.toasts().at(-1);
      expect(toast?.kind).toBe('warning');
      expect(toast?.message).toContain('1020 Mobile money');
      expect(toast?.message).toContain('below zero');
      expect(toast?.message).toMatch(/-\s?TZS\s?20,000|TZS\s?-20,000|-20,000/);
    });
  }

  it('words the warning in Swahili', async () => {
    const translations = TestBed.inject(Translations);
    translations.use('sw');
    await translations.load('sw');
    const text = warningText([overdrawn], 'TZS', t);
    translations.use('en');
    expect(text).toContain('1020 Pesa kwa simu');
    expect(text).toContain('chini ya sifuri');
  });

  it('names cash and the bank, and keeps an unknown account code as it is', () => {
    expect(warningText([{ ...overdrawn, account: '1000' }], 'TZS', t)).toContain(
      '1000 Cash on hand',
    );
    expect(warningText([{ ...overdrawn, account: '1010' }], 'TZS', t)).toContain('1010 Bank');
    expect(warningText([{ ...overdrawn, account: '1099' }], 'TZS', t)).toContain('1099 is now');
  });

  it('sends a money transfer with a fresh Idempotency-Key', async () => {
    const result = api.post('/finance/money-transfers', { amount: 1 });
    const sent = http.expectOne('/api/v1/finance/money-transfers');
    expect(sent.request.headers.get('Idempotency-Key')).toBeTruthy();
    sent.flush({ success: true, data: { uid: 'mt1' } });
    await result;
  });
});
