import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ApiError } from '../../core/api/api-error';
import { Api, Query, RequestOptions } from '../../core/api/api.service';
import { Dashboard, Membership } from '../../core/api/models';
import { SessionStore } from '../../core/session/session.store';
import DashboardPage, { rememberedCredit } from './dashboard.page';

const kpi = (value: number) => ({ value, previous: value, changePercent: 0 });

function dashboard(extra: Partial<Dashboard> = {}): Dashboard {
  return {
    currency: 'TZS',
    periodDays: 30,
    sales: kpi(1_000_000),
    purchases: kpi(600_000),
    grossProfit: kpi(400_000),
    transactions: kpi(80),
    customers: 10,
    stock: { inStock: 20, lowStock: 2, outOfStock: 1, expiringSoon: 1, expired: 0 },
    salesTrend: [],
    topProducts: [],
    paymentMix: [],
    expiringBatches: [],
    recentSales: [],
    credit: {
      receivables: 50_000,
      overdue: 0,
      customerCredit: 0,
      accountsWithBalance: 1,
      pendingClaims: 0,
      pendingClaimsAmount: 0,
    },
    ...extra,
  };
}

/**
 * A stand-in for the API. The dashboard answers only when {@link answerDashboard} is called, so a
 * test can look at the page while it loads; the roles recommendations answer at once.
 */
class FakeApi {
  private pending: ((value: Dashboard) => void)[] = [];
  next: Dashboard = dashboard();

  answerDashboard(): void {
    for (const resolve of this.pending.splice(0)) resolve(this.next);
  }

  get<T>(path: string, _query?: Query, _options?: RequestOptions): Promise<T> {
    if (path === '/dashboard') {
      return new Promise<Dashboard>((resolve) => this.pending.push(resolve)) as Promise<T>;
    }
    if (path === '/roles/recommendations') {
      return Promise.resolve({
        presetsVersion: '6',
        showNotice: true,
        dismissed: false,
        decision: null,
        roles: [
          {
            roleUid: 'r2',
            code: 'PHARMACIST',
            name: 'Pharmacist',
            add: ['inventory.transfer'],
            remove: [],
          },
        ],
      } as T);
    }
    if (path === '/permissions') return Promise.resolve([] as T);
    return Promise.reject(new ApiError(404, 'not_found', 'Not found'));
  }
  post<T>(): Promise<T> {
    return Promise.resolve({} as T);
  }
}

describe('Dashboard: nothing moves while it loads (QA-PERF-1b)', () => {
  let api: FakeApi;
  let fixture: ComponentFixture<DashboardPage> | undefined;

  async function settle(): Promise<void> {
    for (let i = 0; i < 20; i++) {
      await Promise.resolve();
      TestBed.tick();
    }
  }

  function el(): HTMLElement {
    fixture!.detectChanges();
    return fixture!.nativeElement as HTMLElement;
  }

  function signIn(permissions: string[]): void {
    const branch = { uid: 'b1', code: 'HQ', name: 'Main' };
    const membership = {
      uid: 'm1',
      tenantUid: 't1',
      tenantCode: 'UZIMA',
      tenantName: 'Uzima',
      tenantStatus: 'ACTIVE',
      roleUid: 'r1',
      roleCode: 'ADMIN',
      roleName: 'Administrator',
      permissions,
      allBranches: true,
      branches: [branch],
    } as Membership;
    const session = TestBed.inject(SessionStore);
    session.signIn({
      token: 'pcs_abc',
      expiresAt: '2099-01-01T00:00:00Z',
      user: { uid: 'u1', name: 'Amina', email: 'a@x.tz', rootAdmin: false },
      memberships: [membership],
    });
    session.enterMembership(membership, [branch], null);
  }

  async function open(
    permissions = ['dashboard.view', 'users.manage', 'inventory.cost'],
  ): Promise<void> {
    fixture?.destroy();
    signIn(permissions);
    fixture = TestBed.createComponent(DashboardPage);
    fixture.detectChanges();
    await settle();
  }

  async function load(): Promise<void> {
    api.answerDashboard();
    await settle();
  }

  beforeEach(() => {
    localStorage.clear();
    api = new FakeApi();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: Api, useValue: api }],
    });
  });

  afterEach(() => {
    fixture?.destroy();
    fixture = undefined;
  });

  it('shows the roles notice below the key figures and the main grid, never above them', async () => {
    await open();
    // Loading: the recommendations have answered, but the notice is not put above the skeleton.
    expect(el().querySelector('[data-testid="dashboard-loading"]')).not.toBeNull();
    expect(el().querySelector('[data-testid="roles-notice"]')).toBeNull();

    await load();
    const page = el();
    const notice = page.querySelector('[data-testid="roles-notice"]')!;
    const kpis = page.querySelector('[data-testid="dashboard-kpis"]')!;
    const credit = page.querySelector('[data-testid="dashboard-credit"]')!;
    const main = page.querySelector('[data-testid="dashboard-main"]')!;
    expect(notice).not.toBeNull();
    for (const above of [kpis, credit, main]) {
      expect(above.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    // Still usable: its buttons are there.
    expect(notice.querySelectorAll('button').length).toBe(3);
  });

  it('keeps one placeholder tile per key figure that will come, with its label and caption', async () => {
    await open(['dashboard.view', 'inventory.cost']);
    let tiles = el().querySelectorAll('[data-testid="dashboard-skeleton"] .stat.loading');
    expect(tiles.length).toBe(5);
    expect(tiles[0].getAttribute('aria-hidden')).toBe('true');
    expect(tiles[0].textContent).toContain('vs previous period');

    await open(['dashboard.view']);
    tiles = el().querySelectorAll('[data-testid="dashboard-skeleton"] .stat.loading');
    expect(tiles.length).toBe(3);
  });

  it('keeps room for the credit figures only when they are expected, as the last answer had', async () => {
    // Nothing known yet: the API sends them to everyone who sees the dashboard.
    await open();
    expect(rememberedCredit('t1')).toBe(true);
    expect(el().querySelectorAll('[data-testid="dashboard-credit-skeleton"] .stat').length).toBe(4);

    // An answer without them: the loaded page has no credit row, and the next load keeps none.
    api.next = dashboard({ credit: null });
    await load();
    expect(el().querySelector('[data-testid="dashboard-credit"]')).toBeNull();
    expect(rememberedCredit('t1')).toBe(false);
    await open();
    expect(el().querySelector('[data-testid="dashboard-loading"]')).not.toBeNull();
    expect(el().querySelector('[data-testid="dashboard-credit-skeleton"]')).toBeNull();

    // They come back: so does the room for them.
    api.next = dashboard();
    await load();
    expect(el().querySelector('[data-testid="dashboard-credit"]')).not.toBeNull();
    expect(rememberedCredit('t1')).toBe(true);
    await open();
    expect(el().querySelector('[data-testid="dashboard-credit-skeleton"]')).not.toBeNull();
  });

  it('remembers credit per pharmacy', () => {
    localStorage.setItem('pharmacy-core.dashboard.credit.t1', 'no');
    expect(rememberedCredit('t1')).toBe(false);
    expect(rememberedCredit('t2')).toBe(true);
    expect(rememberedCredit(null)).toBe(true);
  });
});
