import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Api } from '../../core/api/api.service';
import { Membership, PendingRate, Settings } from '../../core/api/models';
import { SettingsStore } from '../../core/format/settings.store';
import { SessionStore } from '../../core/session/session.store';
import { ConfirmService } from '../../core/ui/confirm';
import FxRatesPage from './fx-rates.page';

const HELD: PendingRate = {
  uid: 'p1',
  base: 'USD',
  quote: 'TZS',
  rate: 3125,
  previousRate: 2500,
  changePercent: 25,
  maxChangePercent: 20,
  source: 'OPENEXCHANGERATES',
  arrivedOn: '2026-12-06',
  arrivedAt: '2026-12-06T03:00:00Z',
  status: 'PENDING',
  decidedAt: null,
  decidedBy: null,
};

class FakeApi {
  readonly posts: string[] = [];
  pending: PendingRate[] = [HELD];

  get<T>(path: string): Promise<T> {
    if (path === '/fx/rates/pending') {
      return Promise.resolve(this.pending as T);
    }
    if (path === '/fx/rates/latest') {
      return Promise.resolve({
        base: 'USD',
        quote: 'TZS',
        rate: 2500,
        effectiveOn: '2026-12-05',
        source: 'MANUAL',
        stale: false,
      } as T);
    }
    return Promise.resolve({ items: [], nextCursor: null } as T);
  }

  post<T>(path: string): Promise<T> {
    this.posts.push(path);
    this.pending = [];
    return Promise.resolve({} as T);
  }
}

function member(permissions: string[]): Membership {
  return {
    uid: 'm1',
    tenantUid: 't1',
    tenantCode: 'AFYA',
    tenantName: 'Afya Pharmacy',
    tenantStatus: 'ACTIVE',
    roleUid: 'r1',
    roleCode: 'X',
    roleName: 'X',
    permissions,
    allBranches: true,
    branches: [{ uid: 'b1', code: 'HQ', name: 'Head Office' }],
  } as Membership;
}

describe('Exchange rates: held rates (api#151)', () => {
  let fixture: ComponentFixture<FxRatesPage>;
  let api: FakeApi;
  let confirm: ConfirmService;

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

  async function open(permissions: string[]): Promise<void> {
    const session = TestBed.inject(SessionStore);
    const membership = member(permissions);
    session.signIn({
      token: 'pcs_abc',
      expiresAt: '2099-01-01T00:00:00Z',
      user: { uid: 'u1', name: 'Juma', email: 'j@x.tz', rootAdmin: false },
      memberships: [membership],
    });
    session.enterMembership(membership, membership.branches, membership.branches[0]);
    TestBed.inject(SettingsStore).set({
      currency: 'TZS',
      acceptedCurrencies: ['TZS', 'USD'],
    } as Settings);
    fixture = TestBed.createComponent(FxRatesPage);
    fixture.detectChanges();
    await settle();
  }

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: Api, useValue: (api = new FakeApi()) }],
    });
    confirm = TestBed.inject(ConfirmService);
  });

  afterEach(() => fixture?.destroy());

  it('shows the held rate: old, new, change and when it arrived', async () => {
    await open(['finance.view', 'finance.manage', 'approvals.grant']);
    const row = el().querySelector('[data-testid="fx-held-p1"]')!;
    expect(row).not.toBeNull();
    const text = row.textContent!.replace(/\s+/g, ' ');
    expect(text).toContain('USD/TZS');
    expect(text).toContain('2,500');
    expect(text).toContain('3,125');
    expect(text).toContain('+25%');
    expect(el().querySelector('[data-testid="fx-held"]')!.textContent).toContain('20%');
  });

  it('accepts a held rate only after the animated confirm says yes', async () => {
    await open(['finance.view', 'finance.manage', 'approvals.grant']);
    const ask = vi.spyOn(confirm, 'ask').mockResolvedValueOnce(false);
    el().querySelector<HTMLButtonElement>('[data-testid="fx-held-accept"]')!.click();
    await settle();
    expect(ask).toHaveBeenCalledTimes(1);
    expect(ask.mock.calls[0][0].title).toContain('USD/TZS');
    expect(api.posts).toEqual([]);

    ask.mockResolvedValueOnce(true);
    el().querySelector<HTMLButtonElement>('[data-testid="fx-held-accept"]')!.click();
    await settle();
    expect(api.posts).toEqual(['/fx/rates/pending/p1/accept']);
    expect(el().querySelector('[data-testid="fx-held"]')).toBeNull();
  });

  it('rejects a held rate with a danger confirm', async () => {
    await open(['finance.view', 'finance.manage', 'approvals.grant']);
    const ask = vi.spyOn(confirm, 'ask').mockResolvedValue(true);
    el().querySelector<HTMLButtonElement>('[data-testid="fx-held-reject"]')!.click();
    await settle();
    expect(ask.mock.calls[0][0].icon).toBe('danger');
    expect(api.posts).toEqual(['/fx/rates/pending/p1/reject']);
  });

  it('offers no buttons to someone who is not a manager', async () => {
    await open(['finance.view', 'finance.manage']);
    expect(el().querySelector('[data-testid="fx-held-p1"]')).not.toBeNull();
    expect(el().querySelector('[data-testid="fx-held-accept"]')).toBeNull();
    expect(el().querySelector('[data-testid="fx-held-reject"]')).toBeNull();
  });

  it('shows nothing when no rate is held', async () => {
    api.pending = [];
    await open(['finance.view', 'finance.manage', 'approvals.grant']);
    expect(el().querySelector('[data-testid="fx-held"]')).toBeNull();
  });
});
