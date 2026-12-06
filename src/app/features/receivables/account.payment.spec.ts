import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { ApiError } from '../../core/api/api-error';
import { Api } from '../../core/api/api.service';
import { Settings } from '../../core/api/models';
import { SettingsStore } from '../../core/format/settings.store';
import { SessionStore } from '../../core/session/session.store';
import { ConfirmService } from '../../core/ui/confirm';
import CustomerAccountPage from './account.page';

const ACCOUNT = {
  customerUid: 'c1',
  customerName: 'Asha Juma',
  creditLimit: 0,
  balance: 40000,
  onHold: false,
};

/** Payments on account: the method is required, and an excess is kept only as a deposit. */
class FakeApi {
  readonly payments: unknown[] = [];
  refusals: ApiError[] = [];

  get<T>(path: string): Promise<T> {
    if (path.endsWith('/statement')) {
      return Promise.resolve({
        account: ACCOUNT,
        from: null,
        to: null,
        openingBalance: 0,
        entries: { items: [], nextCursor: null, total: 0 },
      } as T);
    }
    if (path.startsWith('/receivables/accounts/')) {
      return Promise.resolve(ACCOUNT as T);
    }
    return Promise.resolve({ items: [] } as T);
  }

  post<T>(path: string, body: unknown): Promise<T> {
    if (path === '/receivables/payments') {
      this.payments.push(body);
      const refusal = this.refusals.shift();
      if (refusal) {
        return Promise.reject(refusal);
      }
      return Promise.resolve({ reference: 'RCPT-1', allocations: [] } as T);
    }
    return Promise.reject(new ApiError(404, 'not_found', 'Not found'));
  }
}

interface Page {
  payment: { patchValue(v: object): void; controls: Record<string, { errors: unknown }> };
  openPayment(): void;
  receive(): Promise<void>;
  keepDeposit: { set(v: boolean): void };
}

describe('Customer account: receiving a payment (owner decisions of 6 Dec 2026)', () => {
  let fixture: ComponentFixture<CustomerAccountPage>;
  let api: FakeApi;
  let page: Page;

  async function settle(): Promise<void> {
    for (let i = 0; i < 20; i++) {
      await Promise.resolve();
      TestBed.tick();
    }
  }

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: Api, useValue: (api = new FakeApi()) },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ customerUid: 'c1' }) } },
        },
      ],
    });
    const session = TestBed.inject(SessionStore);
    session.signIn({
      token: 'pcs_abc',
      expiresAt: '2099-01-01T00:00:00Z',
      user: { uid: 'u1', name: 'Amina', email: 'a@x.tz', rootAdmin: true },
      memberships: [],
    });
    const branch = { uid: 'b1', code: 'HQ', name: 'Main' };
    session.enterAsRoot({ uid: 't1', code: 'AFYA', name: 'Afya' } as never, [branch], branch);
    TestBed.inject(SettingsStore).set({ currency: 'TZS', acceptedCurrencies: ['TZS'] } as Settings);
    fixture = TestBed.createComponent(CustomerAccountPage);
    page = fixture.componentInstance as never;
    fixture.detectChanges();
    await settle();
  });

  afterEach(() => fixture?.destroy());

  it('sends no payment until the method is chosen: there is no default', async () => {
    page.openPayment();
    await page.receive();
    expect(api.payments).toEqual([]);
    expect(page.payment.controls['method'].errors).toBeTruthy();

    page.payment.patchValue({ method: 'MOBILE_MONEY' });
    await page.receive();
    expect(api.payments).toEqual([
      expect.objectContaining({ amount: 40000, method: 'MOBILE_MONEY' }),
    ]);
    expect(api.payments[0]).not.toHaveProperty('deposit');
  });

  it('sends a deposit when the excess is to be kept', async () => {
    page.openPayment();
    page.payment.patchValue({ amount: 50000, method: 'CASH' });
    page.keepDeposit.set(true);
    await page.receive();
    expect(api.payments).toEqual([expect.objectContaining({ amount: 50000, deposit: true })]);
  });

  it('asks to keep the excess as a deposit on payment_exceeds_balance, and sends it again', async () => {
    const asked = vi.spyOn(TestBed.inject(ConfirmService), 'ask').mockResolvedValue(true);
    api.refusals = [
      new ApiError(422, 'payment_exceeds_balance', 'Too much.', 'amount', null, null, {
        balance: 40000,
        amount: 50000,
        excess: 10000,
        currency: 'TZS',
      }),
    ];
    page.openPayment();
    page.payment.patchValue({ amount: 50000, method: 'CASH' });
    await page.receive();
    expect(asked).toHaveBeenCalledOnce();
    expect(asked.mock.calls[0][0].text).toContain('TZS');
    expect(api.payments).toEqual([
      expect.not.objectContaining({ deposit: true }),
      expect.objectContaining({ amount: 50000, deposit: true }),
    ]);
  });

  it('shows the refusal on the amount when the excess is not to be kept', async () => {
    vi.spyOn(TestBed.inject(ConfirmService), 'ask').mockResolvedValue(false);
    api.refusals = [
      new ApiError(422, 'payment_exceeds_balance', 'More than the balance.', 'amount', null, null, {
        excess: 10000,
      }),
    ];
    page.openPayment();
    page.payment.patchValue({ amount: 50000, method: 'CASH' });
    await page.receive();
    expect(api.payments).toHaveLength(1);
    expect(page.payment.controls['amount'].errors).toEqual({ api: 'More than the balance.' });
  });
});
