import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ApiError } from '../../core/api/api-error';
import { Api } from '../../core/api/api.service';
import { Membership, MoneyTransfer, Settings } from '../../core/api/models';
import { SettingsStore } from '../../core/format/settings.store';
import { SessionStore } from '../../core/session/session.store';
import { ConfirmService } from '../../core/ui/confirm';
import { ToastService } from '../../core/ui/toast.service';
import MoneyTransfersPage from './money-transfers.page';

const banked: MoneyTransfer = {
  uid: 'mt1',
  number: 'MTR-000001',
  branchUid: 'b1',
  fromAccount: 'CASH',
  fromAccountCode: '1000',
  toAccount: 'BANK',
  toAccountCode: '1010',
  amount: 250000,
  transferDate: '2026-12-05',
  reference: 'Deposit slip 4471',
  createdAt: '2026-12-05T17:00:00Z',
  createdBy: 'Amina',
};

class FakeApi {
  readonly gets: { path: string; query?: unknown }[] = [];
  readonly posts: { path: string; body: unknown }[] = [];
  refusal: ApiError | null = null;
  get<T>(path: string, query?: unknown): Promise<T> {
    this.gets.push({ path, query });
    if (path === '/finance/money-transfers') {
      return Promise.resolve({ items: [banked], nextCursor: null, total: 1 } as T);
    }
    if (path === '/accounts') {
      return Promise.resolve([
        { code: '1000', name: 'Cash on hand', type: 'ASSET', balance: 900000 },
        { code: '1010', name: 'Bank', type: 'ASSET', balance: -50000 },
        { code: '1020', name: 'Mobile money', type: 'ASSET', balance: 30000 },
      ] as T);
    }
    return Promise.reject(new ApiError(404, 'not_found', 'Not found'));
  }
  post<T>(path: string, body?: unknown): Promise<T> {
    this.posts.push({ path, body });
    if (this.refusal) {
      return Promise.reject(this.refusal);
    }
    return Promise.resolve({ ...banked, uid: 'mt2', number: 'MTR-000002' } as T);
  }
}

describe('Bank takings / move money page (api#145)', () => {
  let fixture: ComponentFixture<MoneyTransfersPage>;
  let api: FakeApi;

  async function render(permissions: string[] | 'root' = 'root'): Promise<HTMLElement> {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: Api, useValue: (api = new FakeApi()) }],
    });
    TestBed.inject(SettingsStore).set({ currency: 'TZS' } as Settings);
    const session = TestBed.inject(SessionStore);
    const branch = { uid: 'b1', code: 'HQ', name: 'Main' };
    if (permissions === 'root') {
      session.signIn({
        token: 'pcs_abc',
        expiresAt: '2099-01-01T00:00:00Z',
        user: { uid: 'u1', name: 'Amina', email: 'a@x.tz', rootAdmin: true },
        memberships: [],
      });
      session.enterAsRoot({ uid: 't1', code: 'AFYA', name: 'Afya' } as never, [branch], branch);
    } else {
      const membership = {
        uid: 'm1',
        tenantUid: 't1',
        tenantCode: 'AFYA',
        tenantName: 'Afya',
        tenantStatus: 'ACTIVE',
        roleUid: 'r1',
        roleCode: 'PHARMACIST',
        roleName: 'Pharmacist',
        permissions,
        allBranches: true,
        branches: [branch],
      } as Membership;
      session.signIn({
        token: 'pcs_abc',
        expiresAt: '2099-01-01T00:00:00Z',
        user: { uid: 'u2', name: 'Zawadi', email: 'z@x.tz', rootAdmin: false },
        memberships: [membership],
      });
      session.enterMembership(membership, [branch], branch);
    }
    fixture = TestBed.createComponent(MoneyTransfersPage);
    fixture.detectChanges();
    for (let i = 0; i < 20; i++) {
      await Promise.resolve();
      TestBed.tick();
    }
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => {
    fixture?.destroy();
    localStorage.clear();
  });

  function form() {
    return fixture.componentInstance['form'];
  }

  it('lists the transfers and what each money account holds', async () => {
    const page = await render();
    expect(api.gets.some((g) => g.path === '/finance/money-transfers')).toBe(true);
    const text = page.textContent ?? '';
    expect(text).toContain('MTR-000001');
    expect(text).toContain('Deposit slip 4471');
    expect(text).toContain('Cash on hand');
    expect(text).toContain('1010 Bank');
    expect(text).toContain('1020 Mobile money');
  });

  it('offers moving money only with finance.manage', async () => {
    let page = await render(['finance.view']);
    expect(page.querySelector('[data-testid="move-money"]')).toBeNull();
    fixture.destroy();
    TestBed.resetTestingModule();
    page = await render(['finance.view', 'finance.manage']);
    expect(page.querySelector('[data-testid="move-money"]')).not.toBeNull();
  });

  it('starts as banking the takings: cash to the bank, today', async () => {
    await render();
    fixture.componentInstance['openForm']();
    expect(form().getRawValue()).toMatchObject({ fromAccount: 'CASH', toAccount: 'BANK' });
  });

  it('moves "to" out of the way when "from" is set to the same account', async () => {
    await render();
    fixture.componentInstance['openForm']();
    form().controls.fromAccount.setValue('BANK');
    fixture.componentInstance['fromChanged']();
    expect(form().controls.toAccount.value).not.toBe('BANK');
  });

  it('sends nothing without a reference', async () => {
    await render();
    const asked = vi.spyOn(TestBed.inject(ConfirmService), 'ask').mockResolvedValue(true);
    fixture.componentInstance['openForm']();
    form().patchValue({ amount: 1000, reference: '' });
    await fixture.componentInstance['save']();
    expect(asked).not.toHaveBeenCalled();
    expect(api.posts).toEqual([]);
  });

  it('confirms with the figures, then records the transfer', async () => {
    await render();
    const asked = vi.spyOn(TestBed.inject(ConfirmService), 'ask').mockResolvedValue(true);
    fixture.componentInstance['openForm']();
    form().patchValue({
      fromAccount: 'MOBILE_MONEY',
      toAccount: 'BANK',
      amount: 120000,
      transferDate: '2026-12-05',
      reference: '  MP-QX12  ',
    });
    await fixture.componentInstance['save']();
    const details = asked.mock.calls[0][0].details ?? [];
    expect(details.map((d) => d.value)).toContain('1020 Mobile money');
    expect(details.map((d) => d.value)).toContain('1010 Bank');
    expect(api.posts).toEqual([
      {
        path: '/finance/money-transfers',
        body: {
          fromAccount: 'MOBILE_MONEY',
          toAccount: 'BANK',
          amount: 120000,
          transferDate: '2026-12-05',
          reference: 'MP-QX12',
        },
      },
    ]);
    const toast = TestBed.inject(ToastService).toasts().at(-1);
    expect(toast?.kind).toBe('success');
    expect(toast?.message).toContain('MTR-000002');
    expect(fixture.componentInstance['open']()).toBe(false);
  });

  it('sends nothing when the confirmation is declined', async () => {
    await render();
    vi.spyOn(TestBed.inject(ConfirmService), 'ask').mockResolvedValue(false);
    fixture.componentInstance['openForm']();
    form().patchValue({ amount: 5000, reference: 'Float top-up' });
    await fixture.componentInstance['save']();
    expect(api.posts).toEqual([]);
  });

  it("shows the API's refusal under its field", async () => {
    await render();
    vi.spyOn(TestBed.inject(ConfirmService), 'ask').mockResolvedValue(true);
    api.refusal = new ApiError(
      422,
      'period_locked',
      'The books are closed for that date.',
      'transferDate',
    );
    fixture.componentInstance['openForm']();
    form().patchValue({ amount: 5000, reference: 'Slip 9' });
    await fixture.componentInstance['save']();
    expect(api.posts.length).toBe(1);
    expect(form().controls.transferDate.errors?.['api']).toBe(
      'The books are closed for that date.',
    );
    expect(fixture.componentInstance['open']()).toBe(true);
  });
});
