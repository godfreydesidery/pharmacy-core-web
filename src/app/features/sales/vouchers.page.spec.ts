import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ApiError } from '../../core/api/api-error';
import { Api, Query } from '../../core/api/api.service';
import { Membership, Voucher } from '../../core/api/models';
import { TENANT_NAV } from '../../core/layout/nav';
import { ShellComponent } from '../../core/layout/shell.component';
import { SessionStore } from '../../core/session/session.store';
import salesRoutes from './sales.routes';
import VouchersPage from './vouchers.page';

function voucher(n: number, code: string): Voucher {
  return {
    uid: `v${n}`,
    code,
    initialValue: 50000,
    balance: 50000,
    expiresOn: null,
    holderName: 'Asha',
    paidBy: 'CASH',
    status: 'ACTIVE',
    createdAt: '2026-12-05T08:00:00Z',
    createdBy: 'Juma',
  };
}

/** The voucher API after api#114: the list masks the code, only the POST answer carries it whole. */
class FakeApi {
  readonly list = [voucher(1, '••••7Q2K')];
  readonly posts: { path: string; body: unknown }[] = [];
  /** The refusal the next void gets, if any. */
  voidRefusal: ApiError | null = null;

  get<T>(path: string, _query?: Query): Promise<T> {
    if (path === '/vouchers') {
      return Promise.resolve({ items: this.list, nextCursor: null, total: this.list.length } as T);
    }
    return Promise.reject(new ApiError(404, 'not_found', 'Not found'));
  }

  post<T>(path: string, body?: unknown): Promise<T> {
    this.posts.push({ path, body });
    if (path.endsWith('/void')) {
      return this.voidRefusal
        ? Promise.reject(this.voidRefusal)
        : Promise.resolve({ ...this.list[0], status: 'VOID' } as T);
    }
    if (path === '/vouchers') {
      return Promise.resolve(voucher(2, 'GIFT-8XK3-7Q2K') as T);
    }
    return Promise.reject(new ApiError(404, 'not_found', 'Not found'));
  }
}

describe('Vouchers page', () => {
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

  it('scrolls the table inside its own container on a phone (QA-UI-2)', () => {
    const table = el().querySelector('table.table')!;
    expect(table.parentElement?.classList).toContain('table-wrap');
  });

  it('shows the masked code from the list as it is', () => {
    expect(el().querySelector('td.mono')?.textContent?.trim()).toBe('••••7Q2K');
  });

  it('shows the full code and the amount once, in a dialog, from the answer to selling', async () => {
    expect(el().querySelector('[data-testid="issued-code"]')).toBeNull();
    await fixture.componentInstance['issue'](50000, 'CASH', '', '', '');
    await settle();
    expect(el().querySelector('[data-testid="issued-code"]')?.textContent?.trim()).toBe(
      'GIFT-8XK3-7Q2K',
    );
    expect(el().querySelector('[data-testid="issued-value"]')?.textContent).toContain('50,000');
    expect(el().querySelector('.modal')?.textContent).toContain('will not be shown again');
    // The list itself keeps the masked code.
    expect(el().querySelector('td.mono')?.textContent?.trim()).toBe('••••7Q2K');
  });

  function voidButton(): HTMLButtonElement {
    return Array.from(
      el().querySelectorAll<HTMLButtonElement>('.modal footer button, .modal button'),
    )
      .filter((b) => b.textContent?.trim() === 'Void')
      .pop()!;
  }

  it('asks for a reason before voiding, and sends it', async () => {
    el().querySelector<HTMLButtonElement>('td button.btn')!.click();
    await settle();
    const reason = el().querySelector<HTMLTextAreaElement>('.modal textarea')!;
    expect(reason).toBeTruthy();
    voidButton().click();
    await settle();
    expect(api.posts.filter((p) => p.path.endsWith('/void'))).toEqual([]);
    expect(el().querySelector('.modal')?.textContent).toContain('Required');

    reason.value = '  Sold by mistake ';
    reason.dispatchEvent(new Event('input'));
    voidButton().click();
    await settle();
    expect(api.posts).toContainEqual({
      path: '/vouchers/v1/void',
      body: { reason: 'Sold by mistake' },
    });
    expect(el().querySelector('.modal textarea')).toBeNull();
  });

  it('shows the API refusal of a void in the dialog', async () => {
    api.voidRefusal = new ApiError(422, 'reason_required', 'Give a reason for voiding.');
    el().querySelector<HTMLButtonElement>('td button.btn')!.click();
    await settle();
    const reason = el().querySelector<HTMLTextAreaElement>('.modal textarea')!;
    reason.value = 'x';
    reason.dispatchEvent(new Event('input'));
    voidButton().click();
    await settle();
    expect(el().querySelector('.modal')?.textContent).toContain('Give a reason for voiding.');

    // Editing the reason clears the API's message; a refusal that names no field shows below.
    api.voidRefusal = new ApiError(409, 'voucher_not_active', 'That voucher is spent or void.');
    reason.value = 'Customer returned it unused';
    reason.dispatchEvent(new Event('input'));
    voidButton().click();
    await settle();
    expect(el().querySelector('.modal [role="alert"]')?.textContent).toContain(
      'That voucher is spent or void.',
    );
  });

  it('is behind sales.voucher in the menu and the route, as the list is in the API', () => {
    const link = TENANT_NAV.flatMap((item) => item.children ?? []).find(
      (child) => child.path === '/sales/vouchers',
    );
    expect(link?.permission).toBe('sales.voucher');
    const route = salesRoutes.find((r) => r.path === 'vouchers');
    expect(route?.data?.['permission']).toBe('sales.voucher');
  });
});

describe('Vouchers in the menu', () => {
  const branch = { uid: 'b1', code: 'HQ', name: 'Main' };

  function membership(permissions: string[]): Membership {
    return {
      uid: 'm1',
      tenantUid: 't1',
      tenantCode: 'AFYA',
      tenantName: 'Afya',
      tenantStatus: 'ACTIVE',
      roleUid: 'r1',
      roleCode: 'ROLE',
      roleName: 'Role',
      permissions,
      allBranches: true,
      branches: [branch],
    };
  }

  async function vouchersLink(permissions: string[]): Promise<Element | null> {
    window.matchMedia ??= ((query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      onchange: null,
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
    const refuse = () => Promise.reject(new ApiError(404, 'not_found', 'Not found'));
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: Api, useValue: { get: refuse, post: refuse } }],
    });
    const session = TestBed.inject(SessionStore);
    const m = membership(permissions);
    session.signIn({
      token: 'pcs_abc',
      expiresAt: '2099-01-01T00:00:00Z',
      user: { uid: 'u2', name: 'Juma', email: 'juma@AFYA', rootAdmin: false },
      memberships: [m],
    });
    session.enterMembership(m, [branch], branch);
    const shell = TestBed.createComponent(ShellComponent);
    shell.detectChanges();
    await shell.whenStable();
    shell.detectChanges();
    const nav = (shell.nativeElement as HTMLElement).querySelector('.nav')!;
    const sales = (shell.nativeElement as HTMLElement).querySelector('a[href="/sales"]');
    expect(sales).not.toBeNull(); // the Sales group itself is there
    const link = nav.querySelector('a[href="/sales/vouchers"]');
    shell.destroy();
    return link;
  }

  afterEach(() => localStorage.clear());

  it('hides Vouchers from a cashier without sales.voucher', async () => {
    expect(await vouchersLink(['sales.sell', 'sales.view'])).toBeNull();
  });

  it('shows Vouchers to a role with sales.voucher', async () => {
    expect(await vouchersLink(['sales.sell', 'sales.view', 'sales.voucher'])).not.toBeNull();
  });
});
