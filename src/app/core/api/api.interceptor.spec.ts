import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionStore } from '../session/session.store';
import { ToastService } from '../ui/toast.service';
import { ApiError } from './api-error';
import { Api } from './api.service';
import { apiInterceptor } from './api.interceptor';
import { ConfirmIdentityService } from '../session/confirm-identity';
import { ManagerApprovalService } from '../session/manager-approval';
import { OpenShiftService } from '../session/open-shift';

describe('apiInterceptor', () => {
  let api: Api;
  let http: HttpTestingController;
  let session: SessionStore;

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
    session = TestBed.inject(SessionStore);
    session.signIn({
      token: 'pcs_abc',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      user: { uid: 'u1', name: 'Amina', email: 'a@x.tz', rootAdmin: true },
      memberships: [],
    });
    session.enterAsRoot(
      { uid: 'tenant-1', code: 'AFYA', name: 'Afya', status: 'ACTIVE' },
      [{ uid: 'branch-1', code: 'HQ', name: 'HQ' }],
      {
        uid: 'branch-1',
        code: 'HQ',
        name: 'HQ',
      },
    );
  });

  afterEach(() => http.verify());

  it('adds the session headers and unwraps the envelope', async () => {
    const result = api.get<{ name: string }>('/settings');
    const request = http.expectOne('/api/v1/settings');
    expect(request.request.headers.get('Authorization')).toBe('Bearer pcs_abc');
    expect(request.request.headers.get('X-Tenant-Id')).toBe('tenant-1');
    expect(request.request.headers.get('X-Branch-Id')).toBe('branch-1');
    expect(request.request.headers.get('X-Correlation-Id')).toMatch(/[0-9a-f-]{36}/);
    request.flush({
      success: true,
      code: 'OK',
      message: 'ok',
      timestamp: '',
      data: { name: 'Afya' },
    });
    expect(await result).toEqual({ name: 'Afya' });
  });

  it('asks for the password on reauthentication_required, then sends the request again', async () => {
    const identity = TestBed.inject(ConfirmIdentityService);
    const asked = vi.spyOn(identity, 'ask').mockResolvedValue(true);
    const result = api.post<{ ok: boolean }>('/auth/passkeys/register/options', {});
    http
      .expectOne('/api/v1/auth/passkeys/register/options')
      .flush(
        { status: 403, reason: 'reauthentication_required', detail: 'Confirm your password.' },
        { status: 403, statusText: 'Forbidden' },
      );
    await Promise.resolve();
    await Promise.resolve();
    expect(asked).toHaveBeenCalledOnce();
    http
      .expectOne('/api/v1/auth/passkeys/register/options')
      .flush({ success: true, data: { ok: true } });
    expect(await result).toEqual({ ok: true });
  });

  it('gives up when the person cancels the password prompt', async () => {
    const identity = TestBed.inject(ConfirmIdentityService);
    vi.spyOn(identity, 'ask').mockResolvedValue(false);
    const result = api.post('/auth/2fa/setup', {});
    http
      .expectOne('/api/v1/auth/2fa/setup')
      .flush(
        { status: 403, reason: 'reauthentication_required', detail: 'Confirm your password.' },
        { status: 403, statusText: 'Forbidden' },
      );
    await expect(result).rejects.toMatchObject({ reason: 'reauthentication_required' });
  });

  it('asks a manager on approval_required, then sends it again with the approval', async () => {
    const approvals = TestBed.inject(ManagerApprovalService);
    const asked = vi.spyOn(approvals, 'ask').mockResolvedValue('pap_token');
    const result = api.post<{ code: string }>('/vouchers', { value: 80000 });
    const first = http.expectOne('/api/v1/vouchers');
    const key = first.request.headers.get('Idempotency-Key');
    first.flush(
      {
        status: 403,
        reason: 'approval_required',
        detail: 'A manager must approve this.',
        action: 'VOUCHER',
        amount: 80000,
        reference: 'Asha',
      },
      { status: 403, statusText: 'Forbidden' },
    );
    // The approval is asked for what the API names (QA-APPR-1): its reference too.
    await vi.waitFor(() =>
      expect(asked).toHaveBeenCalledWith({
        action: 'VOUCHER',
        amount: 80000,
        selfApproval: false,
        reference: 'Asha',
        branchUid: 'branch-1',
      }),
    );
    const again = await vi.waitFor(() => http.expectOne('/api/v1/vouchers'));
    expect(again.request.headers.get('X-Approval')).toBe('pap_token');
    // The same attempt: the refusal was not recorded, so the same key goes again.
    expect(again.request.headers.get('Idempotency-Key')).toBe(key);
    again.flush({ success: true, data: { code: 'V1' } });
    expect(await result).toEqual({ code: 'V1' });
  });

  it('asks a tenant-wide save for a tenant-wide approval, not the screen branch', async () => {
    const approvals = TestBed.inject(ManagerApprovalService);
    const asked = vi.spyOn(approvals, 'ask').mockResolvedValue('pap_token');
    const result = api.post('/promotions', { name: 'Deep' }, { noBranch: true });
    const first = http.expectOne('/api/v1/promotions');
    expect(first.request.headers.has('X-Branch-Id')).toBe(false);
    first.flush(
      { status: 403, reason: 'approval_required', action: 'DEEP_PROMOTION', amount: 30 },
      { status: 403, statusText: 'Forbidden' },
    );
    await vi.waitFor(() =>
      expect(asked).toHaveBeenCalledWith(expect.objectContaining({ branchUid: null })),
    );
    const again = await vi.waitFor(() => http.expectOne('/api/v1/promotions'));
    expect(again.request.headers.has('X-Branch-Id')).toBe(false);
    again.flush({ success: true, data: {} });
    await result;
  });

  it('sends the approval for the branch the refused request named, or for none', async () => {
    const approvals = TestBed.inject(ManagerApprovalService);
    const base = { action: 'DEEP_PROMOTION', amount: 30 };

    const tenantWide = approvals.approve({ ...base, branchUid: null }, 'm@x', 'pw');
    const noBranch = http.expectOne('/api/v1/approvals');
    expect(noBranch.request.headers.has('X-Branch-Id')).toBe(false);
    noBranch.flush({ success: true, data: { token: 't1', approvedBy: 'M' } });
    await tenantWide;

    const elsewhere = approvals.approve({ ...base, branchUid: 'branch-2' }, 'm@x', 'pw');
    const named = http.expectOne('/api/v1/approvals');
    expect(named.request.headers.get('X-Branch-Id')).toBe('branch-2');
    named.flush({ success: true, data: { token: 't2', approvedBy: 'M' } });
    await elsewhere;

    const screen = approvals.approve(base, 'm@x', 'pw');
    const unchanged = http.expectOne('/api/v1/approvals');
    expect(unchanged.request.headers.get('X-Branch-Id')).toBe('branch-1');
    unchanged.flush({ success: true, data: { token: 't3', approvedBy: 'M' } });
    await screen;
  });

  it('tells the dialog when the owner alone may approve it themselves', async () => {
    const approvals = TestBed.inject(ManagerApprovalService);
    const asked = vi.spyOn(approvals, 'ask').mockResolvedValue('pap_self');
    const result = api.post<{ code: string }>('/vouchers', { value: 80000 });
    http.expectOne('/api/v1/vouchers').flush(
      {
        status: 403,
        reason: 'approval_required',
        action: 'VOUCHER',
        amount: 80000,
        selfApproval: true,
      },
      { status: 403, statusText: 'Forbidden' },
    );
    await vi.waitFor(() =>
      expect(asked).toHaveBeenCalledWith({
        action: 'VOUCHER',
        amount: 80000,
        selfApproval: true,
        reference: null,
        branchUid: 'branch-1',
      }),
    );
    const again = await vi.waitFor(() => http.expectOne('/api/v1/vouchers'));
    expect(again.request.headers.get('X-Approval')).toBe('pap_self');
    again.flush({ success: true, data: { code: 'V2' } });
    expect(await result).toEqual({ code: 'V2' });
  });

  it('toasts a refusal of the approved attempt, and does not ask twice', async () => {
    const approvals = TestBed.inject(ManagerApprovalService);
    const asked = vi.spyOn(approvals, 'ask').mockResolvedValue('pap_old');
    const toasts = TestBed.inject(ToastService);
    const result = api.post('/vouchers', {});
    http
      .expectOne('/api/v1/vouchers')
      .flush(
        { status: 403, reason: 'approval_required', action: 'VOUCHER', amount: 1 },
        { status: 403, statusText: 'Forbidden' },
      );
    const again = await vi.waitFor(() => http.expectOne('/api/v1/vouchers'));
    again.flush(
      { status: 403, reason: 'approval_invalid', detail: 'That approval has expired.' },
      { status: 403, statusText: 'Forbidden' },
    );
    await expect(result).rejects.toMatchObject({ reason: 'approval_invalid' });
    expect(asked).toHaveBeenCalledOnce();
    expect(toasts.toasts().at(-1)?.message).toBe('That approval has expired.');
  });

  it('adds a second approval when one request needs two', async () => {
    const approvals = TestBed.inject(ManagerApprovalService);
    const asked = vi
      .spyOn(approvals, 'ask')
      .mockResolvedValueOnce('pap_late')
      .mockResolvedValueOnce('pap_controlled');
    const result = api.post('/sales/s1/returns', {});
    http
      .expectOne('/api/v1/sales/s1/returns')
      .flush(
        { status: 403, reason: 'approval_required', action: 'LATE_RETURN', amount: 5000 },
        { status: 403, statusText: 'Forbidden' },
      );
    const second = await vi.waitFor(() => http.expectOne('/api/v1/sales/s1/returns'));
    expect(second.request.headers.get('X-Approval')).toBe('pap_late');
    second.flush(
      { status: 403, reason: 'approval_required', action: 'CONTROLLED_WRITE_OFF', amount: 900 },
      { status: 403, statusText: 'Forbidden' },
    );
    const third = await vi.waitFor(() => http.expectOne('/api/v1/sales/s1/returns'));
    expect(third.request.headers.get('X-Approval')).toBe('pap_late, pap_controlled');
    third.flush({ success: true, data: { ok: true } });
    expect(await result).toEqual({ ok: true });
    expect(asked).toHaveBeenCalledTimes(2);
  });

  it('does not ask twice for the same action', async () => {
    const asked = vi
      .spyOn(TestBed.inject(ManagerApprovalService), 'ask')
      .mockResolvedValue('pap_1');
    const result = api.post('/vouchers', {});
    const refusal = { status: 403, reason: 'approval_required', action: 'VOUCHER', amount: 1 };
    http.expectOne('/api/v1/vouchers').flush(refusal, { status: 403, statusText: 'Forbidden' });
    const again = await vi.waitFor(() => http.expectOne('/api/v1/vouchers'));
    again.flush(refusal, { status: 403, statusText: 'Forbidden' });
    await expect(result).rejects.toMatchObject({ reason: 'approval_required' });
    expect(asked).toHaveBeenCalledOnce();
  });

  it('opens a shift at the till on shift_required, then sends the sale again', async () => {
    const asked = vi.spyOn(TestBed.inject(OpenShiftService), 'ask').mockResolvedValue(true);
    const result = api.post<{ number: string }>('/sales', {});
    http
      .expectOne('/api/v1/sales')
      .flush(
        { status: 409, reason: 'shift_required', detail: 'Open a till shift first.' },
        { status: 409, statusText: 'Conflict' },
      );
    const again = await vi.waitFor(() => http.expectOne('/api/v1/sales'));
    again.flush({ success: true, data: { number: 'S-1' } });
    expect(await result).toEqual({ number: 'S-1' });
    expect(asked).toHaveBeenCalledOnce();
  });

  it('gives up when the manager approval is cancelled', async () => {
    vi.spyOn(TestBed.inject(ManagerApprovalService), 'ask').mockResolvedValue(null);
    const result = api.post('/vouchers', {});
    http
      .expectOne('/api/v1/vouchers')
      .flush(
        { status: 403, reason: 'approval_required', action: 'VOUCHER', amount: 1 },
        { status: 403, statusText: 'Forbidden' },
      );
    await expect(result).rejects.toMatchObject({ reason: 'approval_required' });
  });

  it('sends an Idempotency-Key on money-moving POSTs, not on sales or reads', () => {
    void api.post('/expenses', {});
    void api.post('/sales/s1/returns', {});
    void api.post('/sales', {});
    void api.get('/expenses');
    const expense = http.expectOne((r) => r.method === 'POST' && r.url === '/api/v1/expenses');
    const ret = http.expectOne('/api/v1/sales/s1/returns');
    const sale = http.expectOne((r) => r.method === 'POST' && r.url === '/api/v1/sales');
    const read = http.expectOne((r) => r.method === 'GET' && r.url === '/api/v1/expenses');
    expect(expense.request.headers.get('Idempotency-Key')).toMatch(/[0-9a-f-]{36}/);
    expect(ret.request.headers.get('Idempotency-Key')).toMatch(/[0-9a-f-]{36}/);
    expect(sale.request.headers.has('Idempotency-Key')).toBe(false);
    expect(read.request.headers.has('Idempotency-Key')).toBe(false);
    for (const r of [expense, ret, sale, read]) r.flush({ success: true, data: {} });
  });

  it('leaves the branch out when asked', () => {
    void api.get('/dashboard', undefined, { noBranch: true });
    const request = http.expectOne('/api/v1/dashboard');
    expect(request.request.headers.has('X-Branch-Id')).toBe(false);
    request.flush({ success: true, data: {} });
  });

  it('turns a problem into an ApiError naming the field, and toasts it', async () => {
    const toasts = TestBed.inject(ToastService);
    const result = api.post('/sales', {});
    http.expectOne('/api/v1/sales').flush(
      {
        status: 422,
        reason: 'insufficient_stock',
        detail: 'Only 2 left',
        field: 'lines[0].quantity',
      },
      { status: 422, statusText: 'Unprocessable' },
    );
    const error = (await result.catch((e: unknown) => e)) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.reason).toBe('insufficient_stock');
    expect(error.controlPath).toBe('lines.0.quantity');
    expect(toasts.toasts().at(-1)?.message).toBe('Only 2 left');
  });

  it('reads the problem of a refused file download (a Blob) like any other refusal', async () => {
    const toasts = TestBed.inject(ToastService);
    const http2 = TestBed.inject(HttpClient);
    const result = firstValueFrom(
      http2.post('/api/v1/customers/c1/data-export', {}, { responseType: 'blob' }),
    ).catch((e: unknown) => e);
    http.expectOne('/api/v1/customers/c1/data-export').flush(
      new Blob(
        [
          JSON.stringify({
            status: 409,
            reason: 'customer_anonymised',
            detail: 'CUS-000001 was anonymised.',
          }),
        ],
        { type: 'application/problem+json' },
      ),
      { status: 409, statusText: 'Conflict' },
    );
    const error = (await result) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.reason).toBe('customer_anonymised');
    expect(error.message).toBe('CUS-000001 was anonymised.');
    expect(toasts.toasts().at(-1)?.message).toBe('CUS-000001 was anonymised.');
  });

  it('signs out and goes to sign-in on 401', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const result = api.get('/auth/me', undefined, { silent: true });
    http
      .expectOne('/api/v1/auth/me')
      .flush(
        { status: 401, reason: 'session_expired' },
        { status: 401, statusText: 'Unauthorized' },
      );
    await result.catch(() => undefined);
    await vi.waitFor(() => expect(session.signedIn()).toBe(false));
    expect(navigate).toHaveBeenCalledWith(['/sign-in'], { queryParams: { expired: 1 } });
  });

  it('says why on 401 session_idle, and records the idle sign-out', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const result = api.get('/settings', undefined, { silent: true });
    http
      .expectOne('/api/v1/settings')
      .flush({ status: 401, reason: 'session_idle' }, { status: 401, statusText: 'Unauthorized' });
    await result.catch(() => undefined);
    await vi
      .waitFor(() => http.expectOne('/api/v1/auth/sign-out'), { interval: 5 })
      .then((req) => {
        expect(req.request.body).toEqual({ reason: 'IDLE' });
        req.flush({ status: 401 }, { status: 401, statusText: 'Unauthorized' });
      });
    await vi.waitFor(() => expect(session.signedIn()).toBe(false));
    expect(navigate).toHaveBeenCalledWith(['/sign-in'], { queryParams: { idle: 1 } });
  });
});
