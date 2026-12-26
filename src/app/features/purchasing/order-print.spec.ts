import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Api } from '../../core/api/api.service';
import { Settings } from '../../core/api/models';
import { SettingsStore } from '../../core/format/settings.store';
import { SessionStore } from '../../core/session/session.store';
import OrderDetailPage from './order-detail.page';

const ORDER = {
  uid: 'o1',
  number: 'PO-HQ-000001',
  branchUid: 'b1',
  supplierUid: 's1',
  supplierName: 'Kariakoo Pharma',
  status: 'ORDERED',
  expectedDate: '2026-12-30',
  note: 'Morning delivery',
  total: 1900,
  createdAt: '2026-12-20T08:00:00Z',
  createdBy: 'juma@dawa',
  createdByName: 'Juma Ali',
  currency: 'TZS',
  exchangeRate: 1,
  baseTotal: 1900,
  lines: [
    {
      uid: 'l1',
      productUid: 'p1',
      productName: 'Paracetamol',
      packSize: 'Box of 100',
      quantity: 10,
      receivedQuantity: 0,
      unitCost: 150,
      lineTotal: 1500,
    },
    {
      uid: 'l2',
      productUid: 'p2',
      productName: 'Cetirizine',
      quantity: 4,
      receivedQuantity: 0,
      unitCost: 100,
      lineTotal: 400,
    },
  ],
};

class FakeApi {
  get<T>(path: string): Promise<T> {
    const answers: Record<string, unknown> = {
      '/purchase-orders/o1': ORDER,
      '/branches/b1': { uid: 'b1', name: 'Head Office', address: 'Uhuru Street', phone: '0222' },
      '/suppliers/s1': { uid: 's1', phone: '0713', email: 'sales@k.tz', address: 'Msimbazi' },
    };
    return Promise.resolve((answers[path] ?? []) as T);
  }
}

describe('Printing a purchase order', () => {
  let fixture: ComponentFixture<OrderDetailPage>;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: Api, useValue: new FakeApi() }],
    });
    const session = TestBed.inject(SessionStore);
    session.signIn({
      token: 'pcs_abc',
      expiresAt: '2099-01-01T00:00:00Z',
      user: { uid: 'u1', name: 'Root', email: 'r@x.tz', rootAdmin: true },
      memberships: [],
    });
    const branch = { uid: 'b1', code: 'HQ', name: 'Head Office' };
    session.enterAsRoot(
      { uid: 't1', code: 'DAWA', name: 'Dawa Pharmacy', status: 'ACTIVE' } as never,
      [branch] as never,
      branch as never,
    );
    TestBed.inject(SettingsStore).set({ currency: 'TZS', tin: '100-200-300' } as Settings);
    fixture = TestBed.createComponent(OrderDetailPage);
    fixture.componentRef.setInput('uid', 'o1');
    for (let i = 0; i < 30; i++) {
      await Promise.resolve();
      TestBed.tick();
    }
  });

  const doc = () =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      '[data-testid="order-print"]',
    )!;

  it('heads the page with the pharmacy, then the supplier, and names who placed it', () => {
    const text = doc().textContent!;
    for (const part of [
      'Dawa Pharmacy',
      'Uhuru Street',
      '0222',
      '100-200-300',
      'PO-HQ-000001',
      'Kariakoo Pharma',
      'Msimbazi',
      '0713',
      'sales@k.tz',
      'Morning delivery',
      'Juma Ali',
    ]) {
      expect(text).toContain(part);
    }
    expect(text).not.toContain('juma@dawa');
  });

  it('numbers the products and gives quantity, unit cost and line total', () => {
    const rows = Array.from(doc().querySelectorAll('tbody tr')).map((row) =>
      Array.from(row.querySelectorAll('td')).map((cell) => cell.textContent!.trim()),
    );
    expect(rows[0].slice(0, 4)).toEqual(['1', 'Paracetamol', 'Box of 100', '10']);
    expect(rows[0][4]).toContain('150');
    expect(rows[0][5]).toContain('1,500');
    expect(rows[1].slice(0, 4)).toEqual(['2', 'Cetirizine', '—', '4']);
    expect(rows[2].at(-1)).toContain('1,900');
  });

  it('prints under the order number, so a saved PDF is named after it', () => {
    document.title = 'Purchase order';
    let titled = '';
    const print = vi.spyOn(window, 'print').mockImplementation(() => {
      titled = document.title;
    });
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('[data-testid="print-order"]')!
      .click();
    expect(print).toHaveBeenCalledOnce();
    expect(titled).toBe('PO-HQ-000001');
    window.dispatchEvent(new Event('afterprint'));
    expect(document.title).toBe('Purchase order');
    print.mockRestore();
  });
});
