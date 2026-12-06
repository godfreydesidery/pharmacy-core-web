import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ApiError } from '../../core/api/api-error';
import { Api } from '../../core/api/api.service';
import { Voucher } from '../../core/api/models';
import { SessionStore } from '../../core/session/session.store';
import { ConfirmService } from '../../core/ui/confirm';
import { ToastService } from '../../core/ui/toast.service';
import VouchersPage from './vouchers.page';

function voucher(uid: string, code: string, extra: Partial<Voucher> = {}): Voucher {
  return {
    uid,
    code,
    initialValue: 50000,
    balance: 30000,
    expiresOn: '2027-06-30',
    holderName: 'Asha',
    paidBy: 'CASH',
    status: 'ACTIVE',
    createdAt: '2026-12-05T08:00:00Z',
    createdBy: 'Juma',
    ...extra,
  };
}

/** Lost vouchers reissued and chosen codes refused (owner's decisions of 6 Dec 2026). */
class FakeApi {
  list: Voucher[] = [
    voucher('v1', '••••7Q2K'),
    voucher('v0', '••••AAAA', { status: 'VOID', replacedByVoucherUid: 'v1' }),
  ];
  readonly posts: { path: string; body: unknown }[] = [];
  refusal: ApiError | null = null;

  get<T>(): Promise<T> {
    return Promise.resolve({ items: this.list, nextCursor: null, total: this.list.length } as T);
  }

  post<T>(path: string, body?: unknown): Promise<T> {
    this.posts.push({ path, body });
    if (this.refusal) {
      const refusal = this.refusal;
      this.refusal = null;
      return Promise.reject(refusal);
    }
    if (path.endsWith('/reissue')) {
      return Promise.resolve(
        voucher('v2', 'NEW9-ZX4P-77QA', { replacesVoucherUid: 'v1', paidBy: 'REISSUE' }) as T,
      );
    }
    return Promise.resolve(voucher('v3', 'GIFT-1234-ABCD') as T);
  }
}

describe('Vouchers page: lost vouchers and chosen codes', () => {
  let fixture: ComponentFixture<VouchersPage>;
  let api: FakeApi;

  async function settle(): Promise<void> {
    for (let i = 0; i < 20; i++) {
      await Promise.resolve();
      TestBed.tick();
    }
  }

  function el(): HTMLElement {
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: Api, useValue: (api = new FakeApi()) }],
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
    fixture = TestBed.createComponent(VouchersPage);
    fixture.detectChanges();
    await settle();
  });

  afterEach(() => fixture?.destroy());

  function reissueButton(): HTMLButtonElement {
    return el().querySelector<HTMLButtonElement>('[data-testid="reissue-save"]')!;
  }

  it('says which voucher replaced a lost one', () => {
    expect(el().querySelector('[data-testid="voucher-replaced-by"]')?.textContent).toContain(
      'Replaced by ••••7Q2K',
    );
  });

  it('reissues a lost voucher with a reason and shows the new code once', async () => {
    el().querySelector<HTMLButtonElement>('[data-testid="voucher-reissue"]')!.click();
    await settle();
    reissueButton().click();
    await settle();
    expect(api.posts).toEqual([]);
    expect(el().querySelector('.modal')?.textContent).toContain('Required');

    const reason = el().querySelector<HTMLTextAreaElement>('[data-testid="reissue-reason"]')!;
    reason.value = ' Holder lost it ';
    reason.dispatchEvent(new Event('input'));
    reissueButton().click();
    await settle();
    expect(api.posts).toEqual([
      { path: '/vouchers/v1/reissue', body: { reason: 'Holder lost it' } },
    ]);
    expect(el().querySelector('[data-testid="issued-code"]')?.textContent?.trim()).toBe(
      'NEW9-ZX4P-77QA',
    );
    expect(el().querySelector('.modal')?.textContent).toContain('Voucher reissued');
    expect(el().querySelector('[data-testid="reissued-balance"]')?.textContent).toContain('30,000');

    // Closing the code before it is copied asks first, as after selling (QA-UI-4).
    const confirm = TestBed.inject(ConfirmService);
    const asked = vi.spyOn(confirm, 'ask').mockResolvedValue(false);
    await fixture.componentInstance['closeIssued']();
    expect(asked).toHaveBeenCalledOnce();
    expect(el().querySelector('[data-testid="issued-code"]')).toBeTruthy();
  });

  it('shows a refusal of the reissue in the dialog', async () => {
    api.refusal = new ApiError(422, 'voucher_expired', 'Voucher ••••7Q2K has expired.', 'uid');
    el().querySelector<HTMLButtonElement>('[data-testid="voucher-reissue"]')!.click();
    await settle();
    const reason = el().querySelector<HTMLTextAreaElement>('[data-testid="reissue-reason"]')!;
    reason.value = 'Lost';
    reason.dispatchEvent(new Event('input'));
    reissueButton().click();
    await settle();
    expect(el().querySelector('[data-testid="reissue-problem"]')?.textContent).toContain(
      'has expired',
    );
  });

  it('shows a weak chosen code on the code field, by its rule', async () => {
    fixture.componentInstance['startSale']();
    api.refusal = new ApiError(422, 'weak_voucher_code', 'Too weak.', 'code', null, null, {
      rule: 'sequential',
      minLength: 8,
    });
    await fixture.componentInstance['issue'](50000, 'CASH', '', '', '12345678');
    await settle();
    expect(el().querySelector('.modal')?.textContent).toContain('Not a run up or down');
    expect(el().querySelector('[data-testid="issued-code"]')).toBeNull();
  });

  it('starts a new key after idempotency_key_reused, and says why', async () => {
    const page = fixture.componentInstance;
    page['startSale']();
    const before = page['saleKey'];
    api.refusal = new ApiError(422, 'idempotency_key_reused', 'Sent with other details.');
    await page['issue'](50000, 'CASH', '', '', '');
    expect(page['saleKey']).not.toBe(before);
    expect(TestBed.inject(ToastService).toasts().at(-1)?.message).toBe('Sent with other details.');
  });
});
