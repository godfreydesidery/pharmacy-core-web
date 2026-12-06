import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../core/api/api-error';
import { Api } from '../../core/api/api.service';
import { SaleReturn, Settings } from '../../core/api/models';
import { SettingsStore } from '../../core/format/settings.store';
import { SessionStore } from '../../core/session/session.store';
import { ConfirmOptions, ConfirmService } from '../../core/ui/confirm';
import { ToastService } from '../../core/ui/toast.service';
import SaleDetailPage from './sale-detail.page';

const SALE = {
  uid: 'sale-1',
  number: 'INV-1',
  status: 'COMPLETED',
  customerUid: null as string | null,
  lines: [
    {
      uid: 'l1',
      productUid: 'p1',
      productName: 'Amoxicillin 500mg',
      quantity: 4,
      returnedQuantity: 0,
      lineTotal: 80000,
      serialNumbers: [],
      returnedSerialNumbers: [],
      schedule: 'OTC',
    },
  ],
  payments: [{ method: 'CASH', amount: 80000 }],
  fiscalDocuments: [],
};

/** The sale above; each POST answers with the next refusal or return queued. */
class FakeApi {
  readonly posts: { path: string; body: Record<string, unknown> }[] = [];
  readonly answers: (ApiError | Partial<SaleReturn>)[] = [];
  sale: unknown = SALE;

  get<T>(path: string): Promise<T> {
    // The sale itself; its debit notes, files and the rest are empty lists.
    return Promise.resolve((path === '/sales/sale-1' ? this.sale : []) as T);
  }

  post<T>(path: string, body: Record<string, unknown>): Promise<T> {
    this.posts.push({ path, body });
    const answer = this.answers.shift();
    if (answer instanceof ApiError) {
      return Promise.reject(answer);
    }
    return Promise.resolve(answer as T);
  }
}

function drawerShort(extras: Record<string, unknown>): ApiError {
  return new ApiError(
    422,
    'refund_exceeds_drawer',
    'The drawer holds TZS 20,000.00 in cash, less than the TZS 40,000.00 cash refund.',
    'cashRefundMethod',
    null,
    null,
    { available: 20000, cashRefund: 40000, ...extras },
  );
}

/**
 * api#144 (owner's decision of 6 Dec 2026): a cash refund the drawer cannot pay is refused; the
 * return dialog says what the drawer holds and lets the cashier pay the cash part another way.
 */
describe('return dialog: a cash refund the drawer cannot pay (api#144)', () => {
  let api: FakeApi;
  let fixture: ComponentFixture<SaleDetailPage>;
  let asked: ConfirmOptions[];
  let errors: string[];

  type Page = {
    openReturn(): void;
    submitReturn(): Promise<void>;
    quantities: { set(v: Record<string, number>): void };
    reason: { set(v: string): void };
    sale: { reload(): Promise<void> };
    returning(): boolean;
  };
  const page = () => fixture.componentInstance as unknown as Page;

  function el(): HTMLElement {
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const q = (id: string) => el().querySelector<HTMLElement>(`[data-testid="${id}"]`);

  function typeReference(value: string): void {
    const input = q('refund-reference') as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  async function settle(): Promise<void> {
    for (let i = 0; i < 10; i++) {
      await Promise.resolve();
      fixture.detectChanges();
    }
  }

  async function startReturn(): Promise<void> {
    await page().sale.reload();
    page().openReturn();
    page().quantities.set({ l1: 2 });
    page().reason.set('Wrong strength');
    await settle();
  }

  beforeEach(async () => {
    api = new FakeApi();
    asked = [];
    errors = [];
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: Api, useValue: api }],
    });
    const session = TestBed.inject(SessionStore);
    session.signIn({
      token: 'pcs_abc',
      expiresAt: '2099-01-01T00:00:00Z',
      user: { uid: 'u1', name: 'Amina', email: 'a@x.tz', rootAdmin: true },
      memberships: [],
    });
    const branch = { uid: 'b1', code: 'HQ', name: 'Main' };
    session.enterAsRoot(
      { uid: 't1', code: 'AFYA', name: 'Afya', status: 'ACTIVE' } as never,
      [branch] as never,
      branch as never,
    );
    TestBed.inject(SettingsStore).set({ currency: 'TZS', acceptedCurrencies: ['TZS'] } as Settings);
    vi.spyOn(TestBed.inject(ConfirmService), 'ask').mockImplementation((options) => {
      asked.push(options);
      return Promise.resolve(true);
    });
    vi.spyOn(TestBed.inject(ToastService), 'error').mockImplementation((text: string) => {
      errors.push(text);
    });
    fixture = TestBed.createComponent(SaleDetailPage);
    fixture.componentRef.setInput('uid', 'sale-1');
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => {
    fixture.destroy();
    vi.restoreAllMocks();
  });

  it('says what the drawer holds, offers the other ways, and sends the one chosen', async () => {
    await startReturn();
    api.answers.push(drawerShort({ alternatives: ['MOBILE_MONEY', 'VOUCHER'] }));
    await page().submitReturn();
    await settle();

    // Refused: the dialog stays open, in plain words, with no toast on top.
    expect(page().returning()).toBe(true);
    expect(api.posts).toHaveLength(1);
    expect(api.posts[0].body['cashRefundMethod']).toBeUndefined();
    const notice = q('drawer-short')!.textContent!;
    expect(notice).toContain('Not enough cash in the drawer');
    expect(notice).toContain('20,000');
    expect(notice).toContain('40,000');
    expect(errors).toEqual([]);
    const ways = Array.from(q('cash-instead')!.querySelectorAll('button')).map((b) =>
      b.textContent!.trim(),
    );
    expect(ways).toEqual(['Mobile money', 'Voucher']);

    // Sending again before choosing asks for a choice and sends nothing.
    await page().submitReturn();
    expect(api.posts).toHaveLength(1);
    expect(errors).toEqual(['Choose how to pay the cash part: the drawer cannot pay it.']);

    q('cash-instead-MOBILE_MONEY')!.click();
    await settle();
    expect(q('cash-instead-MOBILE_MONEY')!.getAttribute('aria-checked')).toBe('true');
    expect(q('cash-instead-hint')!.textContent).toContain('phone');

    // api#154: mobile money names where the money went; without it nothing is sent.
    expect(q('refund-reference')).not.toBeNull();
    await page().submitReturn();
    expect(api.posts).toHaveLength(1);
    expect(errors.at(-1)).toContain('phone number or the M-Pesa transaction code');
    typeReference(' QK7H2M9XLP ');
    await settle();
    api.answers.push({
      uid: 'r1',
      number: 'SRN-HQ-000001',
      refundMethod: 'MOBILE_MONEY',
      refundTotal: 40000,
      refunds: [
        { method: 'MOBILE_MONEY', amount: 40000, reference: 'QK7H2M9XLP', insteadOf: 'CASH' },
      ],
      voucherCode: null,
    });
    await page().submitReturn();
    await settle();

    expect(api.posts).toHaveLength(2);
    expect(api.posts[1].path).toBe('/sales/sale-1/returns');
    expect(api.posts[1].body).toMatchObject({
      reason: 'Wrong strength',
      refundCurrency: null,
      cashRefundMethod: 'MOBILE_MONEY',
      refundReference: 'QK7H2M9XLP',
    });
    // The second confirmation names the way chosen, and where the money goes.
    const last = asked.at(-1)!.details!.map((d) => `${d.label}: ${d.value}`);
    expect(last).toContain('Pay the cash part by: Mobile money');
    expect(last).toContain('Customer’s phone number or M-Pesa code: QK7H2M9XLP');
    expect(page().returning()).toBe(false);
  });

  it('offers the customer account only for a customer sale when the API lists no ways', async () => {
    api.sale = { ...SALE, customerUid: 'c1', customerName: 'Asha Juma' };
    await startReturn();
    api.answers.push(drawerShort({}));
    await page().submitReturn();
    await settle();
    const ways = Array.from(q('cash-instead')!.querySelectorAll('button')).map((b) =>
      b.textContent!.trim(),
    );
    expect(ways).toEqual(['Mobile money', 'Voucher', 'Account credit']);
  });

  it('shows the code of the voucher issued for the cash part, once', async () => {
    await startReturn();
    api.answers.push(drawerShort({ alternatives: ['MOBILE_MONEY', 'VOUCHER'] }));
    await page().submitReturn();
    await settle();
    q('cash-instead-VOUCHER')!.click();
    await settle();
    api.answers.push({
      uid: 'r1',
      number: 'SRN-HQ-000002',
      refundMethod: 'VOUCHER',
      refundTotal: 40000,
      refunds: [{ method: 'VOUCHER', amount: 40000, reference: '••••7K2Q', insteadOf: 'CASH' }],
      voucherCode: 'RF7-ABCD-7K2Q',
    });
    await page().submitReturn();
    await settle();
    expect(api.posts[1].body['cashRefundMethod']).toBe('VOUCHER');
    // A voucher needs no phone number or M-Pesa code.
    expect(api.posts[1].body['refundReference']).toBeUndefined();
    expect(q('refund-voucher-code')!.textContent).toContain('RF7-ABCD-7K2Q');
  });

  it('shows a way the API does not allow in the dialog', async () => {
    await startReturn();
    api.answers.push(drawerShort({ alternatives: ['MOBILE_MONEY', 'VOUCHER'] }));
    await page().submitReturn();
    await settle();
    q('cash-instead-VOUCHER')!.click();
    await settle();
    api.answers.push(
      new ApiError(
        422,
        'cash_refund_method_not_allowed',
        'Instead of cash, a refund is paid by mobile money, a voucher or the customer’s account.',
        'cashRefundMethod',
      ),
    );
    await page().submitReturn();
    await settle();
    expect(q('return-problem')!.textContent).toContain('Instead of cash');
    expect(page().returning()).toBe(true);
    expect(errors).toEqual([]);
  });

  it('starts every return in cash, with no way chosen', async () => {
    await startReturn();
    api.answers.push(drawerShort({ alternatives: ['MOBILE_MONEY', 'VOUCHER'] }));
    await page().submitReturn();
    await settle();
    q('cash-instead-VOUCHER')!.click();
    page().openReturn();
    await settle();
    expect(q('drawer-short')).toBeNull();
    expect(q('cash-instead')).toBeNull();
  });

  it('shows a mobile money refund the API refuses for want of a reference in the dialog', async () => {
    await startReturn();
    api.answers.push(drawerShort({ alternatives: ['MOBILE_MONEY', 'VOUCHER'] }));
    await page().submitReturn();
    await settle();
    q('cash-instead-MOBILE_MONEY')!.click();
    await settle();
    typeReference('0712345678');
    api.answers.push(
      new ApiError(
        422,
        'refund_reference_required',
        'A mobile money refund names where the money went.',
        'refundReference',
      ),
    );
    await page().submitReturn();
    await settle();
    expect(api.posts[1].body['refundReference']).toBe('0712345678');
    expect(q('return-problem')).not.toBeNull();
    expect(page().returning()).toBe(true);
    expect(errors).toEqual([]);
  });

  it('goes back to cash when the API says another way is not needed (api#154)', async () => {
    await startReturn();
    api.answers.push(drawerShort({ alternatives: ['MOBILE_MONEY', 'VOUCHER'] }));
    await page().submitReturn();
    await settle();
    q('cash-instead-MOBILE_MONEY')!.click();
    await settle();
    typeReference('0712345678');
    api.answers.push(
      new ApiError(
        422,
        'cash_refund_method_not_needed',
        'The drawer holds TZS 60,000.00, enough for the TZS 40,000.00 cash refund.',
        'cashRefundMethod',
        null,
        null,
        { method: 'MOBILE_MONEY', cashRefund: 40000, available: 60000 },
      ),
    );
    await page().submitReturn();
    await settle();
    // The choice is gone: the next send pays the cash part in cash.
    expect(q('drawer-short')).toBeNull();
    expect(q('cash-instead')).toBeNull();
    expect(q('refund-reference')).toBeNull();
    expect(q('return-problem')!.textContent).toContain('enough');
    expect(page().returning()).toBe(true);
    api.answers.push({
      uid: 'r1',
      number: 'SRN-HQ-000003',
      refundMethod: 'CASH',
      refundTotal: 40000,
      refunds: [{ method: 'CASH', amount: 40000, reference: null, insteadOf: null }],
      voucherCode: null,
    });
    await page().submitReturn();
    await settle();
    expect(api.posts[2].body['cashRefundMethod']).toBeUndefined();
    expect(api.posts[2].body['refundReference']).toBeUndefined();
    expect(page().returning()).toBe(false);
  });
});
