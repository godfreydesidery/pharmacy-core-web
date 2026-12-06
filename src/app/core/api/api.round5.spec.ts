import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SettingsStore } from '../format/settings.store';
import { Translations } from '../i18n/translations.store';
import { ManagerApprovalService } from '../session/manager-approval';
import { SessionStore } from '../session/session.store';
import { ToastService } from '../ui/toast.service';
import { ApiError, localizeError } from './api-error';
import { Api } from './api.service';
import { apiInterceptor, warningText } from './api.interceptor';
import { Settings } from './models';

/** The owner's decisions of 6 Dec 2026 in the API layer: warnings, busy prices, new approvals. */
describe('apiInterceptor, round 5', () => {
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
    vi.useRealTimers();
    http.verify();
  });

  const belowCost = {
    reason: 'below_cost',
    message: 'Panadol is now priced 940.00, below its cost 950.00.',
    field: 'price',
    productUid: 'p1',
    product: 'Panadol 500mg',
    plan: null,
    price: 940,
    cost: 950,
  };

  it("shows a save's warnings as a warning toast, in the user's words", async () => {
    const toasts = TestBed.inject(ToastService);
    const result = api.put('/pricing-plans/normal/prices/p1', { price: 940 });
    http
      .expectOne((r) => r.url.startsWith('/api/v1/pricing-plans/normal/prices/p1'))
      .flush({ success: true, data: { ok: true }, warnings: [belowCost] });
    expect(await result).toEqual({ ok: true });
    const toast = toasts.toasts().at(-1);
    expect(toast?.kind).toBe('warning');
    expect(toast?.message).toContain('Panadol 500mg');
    expect(toast?.message).toContain('TZS');
    expect(toast?.message).toContain('950');
  });

  it('words a plan warning and counts the rest', () => {
    const t = (key: string, params?: Record<string, unknown>, fallback?: string) =>
      TestBed.inject(Translations).t(key, params as never, fallback);
    const text = warningText([{ ...belowCost, plan: 'Clinics' }, belowCost, belowCost], 'TZS', t);
    expect(text).toContain('on Clinics');
    expect(text).toContain('(and 2 more)');
    // A reason the web does not know keeps the API's sentence.
    expect(warningText([{ reason: 'new_kind', message: 'Look at this.' }], 'TZS', t)).toBe(
      'Look at this.',
    );
  });

  it('sends a PUT refused with prices_busy once more after the wait, and nothing else', async () => {
    vi.useFakeTimers();
    const result = api.put('/products/p1', { sellingPrice: 900 });
    http.expectOne('/api/v1/products/p1').flush(
      {
        status: 409,
        reason: 'prices_busy',
        detail: 'Another price change for these medicines is still saving.',
        retryAfterSeconds: 1,
      },
      { status: 409, statusText: 'Conflict' },
    );
    http.expectNone('/api/v1/products/p1');
    await vi.advanceTimersByTimeAsync(1000);
    http.expectOne('/api/v1/products/p1').flush({ success: true, data: { uid: 'p1' } });
    expect(await result).toEqual({ uid: 'p1' });
  });

  it('does not repeat a busy POST, and says when to try again', async () => {
    const toasts = TestBed.inject(ToastService);
    const result = api.post('/price-lists', { name: 'Clinics' });
    http
      .expectOne('/api/v1/price-lists')
      .flush(
        { status: 409, reason: 'prices_busy', detail: 'Busy.', retryAfterSeconds: 1 },
        { status: 409, statusText: 'Conflict' },
      );
    await expect(result).rejects.toMatchObject({ reason: 'prices_busy' });
    http.expectNone('/api/v1/price-lists');
    expect(toasts.toasts().at(-1)?.message).toBe(
      'Another price change for these medicines is still saving. Try again in 1 seconds.',
    );
  });

  it('gives a busy PUT one retry only', async () => {
    vi.useFakeTimers();
    const result = api.put('/products/p1', {});
    const busy = { status: 409, reason: 'prices_busy', retryAfterSeconds: 1 };
    http.expectOne('/api/v1/products/p1').flush(busy, { status: 409, statusText: 'Conflict' });
    await vi.advanceTimersByTimeAsync(1000);
    http.expectOne('/api/v1/products/p1').flush(busy, { status: 409, statusText: 'Conflict' });
    await expect(result).rejects.toMatchObject({ reason: 'prices_busy' });
    await vi.advanceTimersByTimeAsync(5000);
    http.expectNone('/api/v1/products/p1');
  });

  it('shows the manager how far a manual exchange rate jumps (FX_RATE_JUMP)', async () => {
    const asked = vi.spyOn(TestBed.inject(ManagerApprovalService), 'ask').mockResolvedValue('pap');
    const result = api.post('/fx/rates', { base: 'USD', quote: 'TZS', rate: 3200 });
    http.expectOne('/api/v1/fx/rates').flush(
      {
        status: 403,
        reason: 'approval_required',
        action: 'FX_RATE_JUMP',
        amount: 28,
        reference: 'USD/TZS 3200',
        previousRate: 2500,
        rate: 3200,
        changePercent: 28,
        maxChangePercent: 20,
      },
      { status: 403, statusText: 'Forbidden' },
    );
    await vi.waitFor(() =>
      expect(asked).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'FX_RATE_JUMP',
          amount: 28,
          rateJump: { previousRate: 2500, rate: 3200, changePercent: 28, maxChangePercent: 20 },
        }),
      ),
    );
    const again = await vi.waitFor(() => http.expectOne('/api/v1/fx/rates'));
    expect(again.request.headers.get('X-Approval')).toBe('pap');
    again.flush({ success: true, data: {} });
    await result;
  });

  it('asks for a controlled gain and a controlled loss in a row on one stock-take post', async () => {
    const asked = vi
      .spyOn(TestBed.inject(ManagerApprovalService), 'ask')
      .mockResolvedValueOnce('pap_gain')
      .mockResolvedValueOnce('pap_loss');
    const result = api.post('/stock-counts/c1/post', {});
    http
      .expectOne('/api/v1/stock-counts/c1/post')
      .flush(
        { status: 403, reason: 'approval_required', action: 'CONTROLLED_ADJUSTMENT', amount: 1 },
        { status: 403, statusText: 'Forbidden' },
      );
    const second = await vi.waitFor(() => http.expectOne('/api/v1/stock-counts/c1/post'));
    expect(second.request.headers.get('X-Approval')).toBe('pap_gain');
    second.flush(
      { status: 403, reason: 'approval_required', action: 'CONTROLLED_WRITE_OFF', amount: 1 },
      { status: 403, statusText: 'Forbidden' },
    );
    const third = await vi.waitFor(() => http.expectOne('/api/v1/stock-counts/c1/post'));
    expect(third.request.headers.get('X-Approval')).toBe('pap_gain, pap_loss');
    third.flush({ success: true, data: {} });
    await result;
    expect(asked).toHaveBeenCalledTimes(2);
  });

  it('keys a lost voucher reissue, so a repeated request reissues once', () => {
    void api.post('/vouchers/v1/reissue', { reason: 'Lost' }).catch(() => undefined);
    const request = http.expectOne('/api/v1/vouchers/v1/reissue');
    expect(request.request.headers.get('Idempotency-Key')).toMatch(/[0-9a-f-]{36}/);
    request.flush({ success: true, data: {} });
  });
});

describe('localizeError: waits said in words', () => {
  const t = (key: string, params?: Record<string, unknown>, fallback?: string) =>
    TestBed.inject(Translations).t(key, params as never, fallback);

  beforeEach(() => TestBed.configureTestingModule({}));

  it('says how long the till waits after too many wrong voucher codes', () => {
    const error = new ApiError(
      429,
      'voucher_attempts_exceeded',
      'Too many wrong voucher codes; try again in 15 minute(s).',
      'payments[0].reference',
      null,
      900,
      { limit: 5, windowMinutes: 15 },
    );
    expect(localizeError(error, 'en', t).message).toBe(
      'Too many wrong voucher codes at this till (5 in 15 minutes). Try again in 15 minutes.',
    );
  });
});
