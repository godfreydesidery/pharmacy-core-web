import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ApiError } from '../../core/api/api-error';
import { Api, Query, RequestOptions } from '../../core/api/api.service';
import { Membership } from '../../core/api/models';
import { SessionStore } from '../../core/session/session.store';
import ProductsPage from './products.page';

/** A stand-in for the API's product list: one product, its cost left out as the API does. */
class FakeApi {
  get<T>(path: string, _query?: Query, _options?: RequestOptions): Promise<T> {
    if (path === '/products') {
      return Promise.resolve({
        items: [
          {
            uid: 'p1',
            productUid: 'p1',
            name: 'Paracetamol 500mg',
            sku: 'PCM',
            sellingPrice: 500,
            active: true,
            productType: 'MEDICINE',
            trackingMode: 'BATCH',
          },
        ],
        nextCursor: null,
        total: 1,
        totalCapped: false,
      } as T);
    }
    if (path === '/categories') return Promise.resolve([] as T);
    return Promise.reject(new ApiError(404, 'not_found', 'Not found'));
  }
}

describe('Products page: cost (QA-AUTH-5)', () => {
  let fixture: ComponentFixture<ProductsPage>;

  async function open(permissions: string[]): Promise<HTMLElement> {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: Api, useValue: new FakeApi() }],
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
      roleCode: 'CASHIER',
      roleName: 'Cashier',
      permissions,
      allBranches: true,
      branches: [branch],
    } as Membership;
    session.signIn({
      token: 'pcs_abc',
      expiresAt: '2099-01-01T00:00:00Z',
      user: { uid: 'u1', name: 'Zawadi', email: 'z@x.tz', rootAdmin: false },
      memberships: [membership],
    });
    session.enterMembership(membership, [branch], branch);
    fixture = TestBed.createComponent(ProductsPage);
    fixture.detectChanges();
    for (let i = 0; i < 20; i++) {
      await Promise.resolve();
      TestBed.tick();
    }
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  afterEach(() => fixture?.destroy());

  const headers = (el: HTMLElement) =>
    Array.from(el.querySelectorAll('th')).map((th) => th.textContent?.trim());

  it('has no Cost column for someone without inventory.cost (the cashier)', async () => {
    const el = await open(['catalogue.view']);
    expect(el.textContent).toContain('Paracetamol 500mg');
    expect(headers(el)).not.toContain('Cost');
  });

  it('shows the Cost column to those who hold inventory.cost', async () => {
    const el = await open(['catalogue.view', 'inventory.cost']);
    expect(headers(el)).toContain('Cost');
  });
});
