import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ApiError } from '../../core/api/api-error';
import { Api, Query, RequestOptions } from '../../core/api/api.service';
import { Membership, PlanCard } from '../../core/api/models';
import { SessionStore } from '../../core/session/session.store';
import PricingPlansPage from './pricing-plans.page';

const NORMAL: PlanCard = {
  uid: null,
  name: 'Normal Sale',
  customerType: null,
  customerUid: null,
  customerName: null,
  payerUid: null,
  payerName: null,
  rulePercent: 0,
  active: true,
  validFrom: null,
  validTo: null,
  priced: 3,
};

const REASON =
  'On its first day, 1 price is past the maximum discount below Normal Sale: Insulin pen' +
  ' (P00001): 55000.00, 16.67%. A manager must approve it.';

/** A stand-in for the API: one plan, held on its start date until it is released. */
class FakeApi {
  held = true;
  posts: { path: string; options?: RequestOptions }[] = [];

  get<T>(path: string, _query?: Query, _options?: RequestOptions): Promise<T> {
    if (path === '/pricing-plans/cards') {
      return Promise.resolve([
        NORMAL,
        {
          ...NORMAL,
          uid: 'pl1',
          name: 'Wholesale',
          customerType: 'WHOLESALE',
          rulePercent: null,
          validFrom: '2026-12-07',
          priced: 1,
          version: 2,
          heldAt: this.held ? '2026-12-07T00:02:00Z' : null,
          heldReason: this.held ? REASON : null,
        },
      ] as T);
    }
    if (path.endsWith('/items')) {
      return Promise.resolve({ items: [], nextCursor: null, total: 0, totalCapped: false } as T);
    }
    if (path === '/categories') return Promise.resolve([] as T);
    return Promise.reject(new ApiError(404, 'not_found', 'Not found'));
  }

  post<T>(path: string, _body?: unknown, options?: RequestOptions): Promise<T> {
    this.posts.push({ path, options });
    this.held = false;
    return Promise.resolve({ uid: 'pl1', heldAt: null } as T);
  }
}

describe('Pricing plans page: a plan held on its start date (api#151)', () => {
  let fixture: ComponentFixture<PricingPlansPage>;
  let api: FakeApi;

  async function settle(): Promise<void> {
    for (let i = 0; i < 20; i++) {
      await Promise.resolve();
      TestBed.tick();
    }
    fixture.detectChanges();
  }

  async function open(plan: string | null, permissions: string[]): Promise<HTMLElement> {
    localStorage.clear();
    api = new FakeApi();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: Api, useValue: api },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap(plan ? { plan } : {})) },
        },
      ],
    });
    const session = TestBed.inject(SessionStore);
    const branch = { uid: 'b1', code: 'HQ', name: 'Main' };
    const membership = {
      uid: 'm1',
      tenantUid: 't1',
      tenantCode: 'AFYA',
      tenantName: 'Afya',
      tenantStatus: 'ACTIVE',
      roleUid: 'r1',
      roleCode: 'ADMIN',
      roleName: 'Admin',
      permissions,
      allBranches: true,
      branches: [branch],
    } as Membership;
    session.signIn({
      token: 'pcs_abc',
      expiresAt: '2099-01-01T00:00:00Z',
      user: { uid: 'u1', name: 'Neema', email: 'n@x.tz', rootAdmin: false },
      memberships: [membership],
    });
    session.enterMembership(membership, [branch], branch);
    fixture = TestBed.createComponent(PricingPlansPage);
    fixture.detectChanges();
    await settle();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => fixture?.destroy());

  it('marks the held plan on its card', async () => {
    const el = await open(null, ['catalogue.view', 'catalogue.manage']);
    const card = el.querySelector('[data-testid="plan-card-Wholesale"]')!;
    expect(card.querySelector('[data-testid="plan-card-held"]')?.textContent?.trim()).toBe('Held');
    expect(card.getAttribute('title')).toContain(REASON);
    const normal = el.querySelector('[data-testid="plan-card-Normal Sale"]')!;
    expect(normal.querySelector('[data-testid="plan-card-held"]')).toBeNull();
  });

  it('shows why it is held and releases it, with no branch named', async () => {
    const el = await open('pl1', ['catalogue.view', 'catalogue.manage']);
    const note = el.querySelector('[data-testid="plan-held"]')!;
    expect(note.textContent).toContain('Held: needs approval');
    expect(note.textContent).toContain(REASON);
    const release = el.querySelector<HTMLButtonElement>('[data-testid="plan-release"]')!;
    release.click();
    await settle();
    expect(api.posts).toEqual([
      { path: '/pricing-plans/pl1/release', options: { noBranch: true } },
    ]);
    expect(el.querySelector('[data-testid="plan-held"]')).toBeNull();
    expect(el.querySelector('[data-testid="plan-release"]')).toBeNull();
  });

  it('offers no Release to someone who may not manage the catalogue', async () => {
    const el = await open('pl1', ['catalogue.view']);
    expect(el.querySelector('[data-testid="plan-held"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="plan-release"]')).toBeNull();
  });
});
