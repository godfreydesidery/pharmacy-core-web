import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Api } from '../../core/api/api.service';
import { Settings } from '../../core/api/models';
import { isoDay } from '../../core/format/format';
import { SettingsStore } from '../../core/format/settings.store';
import { SessionStore } from '../../core/session/session.store';
import OrdersPage from './orders.page';
import OrdersReportPage from './orders-report.page';
import ReceiptDetailPage from './receipt-detail.page';
import ReceiptsHistoryPage from './receipts-history.page';
import ReceiptsPage from './receipts.page';

const RECEIPT = {
  uid: 'r1',
  number: 'GRN-HQ-000001',
  branchUid: 'b1',
  purchaseOrderUid: 'o1',
  purchaseOrderNumber: 'PO-HQ-000007',
  supplierUid: 's1',
  supplierName: 'Kariakoo Pharma',
  supplierInvoiceNumber: 'INV-9',
  note: null,
  total: 600,
  createdAt: '2026-12-20T08:00:00Z',
  createdBy: 'juma@dawa',
  createdByName: 'Juma Ali',
  currency: 'TZS',
  exchangeRate: 1,
  baseTotal: 600,
  lines: [
    {
      productUid: 'p1',
      productName: 'Paracetamol',
      batchNumber: 'B1',
      expiryDate: '2028-01-31',
      quantity: 4,
      orderedQuantity: 10,
      unitCost: 150,
      lineTotal: 600,
      serialNumbers: [],
    },
  ],
};

class FakeApi {
  readonly gets: { path: string; query?: Record<string, unknown> }[] = [];

  get<T>(path: string, query?: Record<string, unknown>): Promise<T> {
    this.gets.push({ path, query });
    const answers: Record<string, unknown> = {
      '/goods-receipts': { items: [RECEIPT], total: 1 },
      '/purchase-orders': { items: [], total: 0 },
      '/goods-receipts/r1': RECEIPT,
      '/branches/b1': { uid: 'b1', name: 'Head Office', address: 'Uhuru Street', phone: '0222' },
      '/suppliers/s1': { uid: 's1', phone: '0713', address: 'Msimbazi' },
    };
    return Promise.resolve((answers[path] ?? []) as T);
  }
}

describe('Purchasing lists, their history and the printed GRN', () => {
  let api: FakeApi;
  let fixture: ComponentFixture<unknown>;
  const el = () => fixture.nativeElement as HTMLElement;
  const asked = (path: string) => api.gets.filter((g) => g.path === path).at(-1)?.query;

  async function open<T>(page: Type<T>, inputs: Record<string, unknown> = {}): Promise<void> {
    fixture = TestBed.createComponent(page);
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    for (let i = 0; i < 30; i++) {
      await Promise.resolve();
      TestBed.tick();
    }
  }

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: Api, useValue: (api = new FakeApi()) }],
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
    TestBed.inject(SettingsStore).set({ currency: 'TZS' } as Settings);
  });

  it('asks for the everyday lists only, and leads to the history', async () => {
    await open(OrdersPage);
    expect(asked('/purchase-orders')).toMatchObject({ recent: true });
    expect(el().querySelector('[data-testid="orders-report"]')).not.toBeNull();
    await open(ReceiptsPage);
    expect(asked('/goods-receipts')).toMatchObject({ recent: true });
    expect(el().querySelector('[data-testid="grn-history"]')).not.toBeNull();
  });

  it('shows this month up to today until other days are chosen', async () => {
    await open(OrdersReportPage);
    expect(asked('/purchase-orders')).toMatchObject({
      from: `${isoDay().slice(0, 8)}01`,
      to: isoDay(),
    });
    expect(asked('/purchase-orders')).not.toHaveProperty('recent');
  });

  it('keeps the chosen days on the way to a document and back', async () => {
    const days = { from: '2026-12-01', to: '2026-12-20' };
    await open(ReceiptsHistoryPage, days);
    expect(asked('/goods-receipts')).toMatchObject(days);
    expect(el().querySelector('tbody a')!.getAttribute('href')).toBe(
      '/purchasing/receipts/r1?from=2026-12-01&to=2026-12-20',
    );
    await open(ReceiptDetailPage, { uid: 'r1', ...days });
    expect(el().querySelector('.page-head a')!.getAttribute('href')).toBe(
      '/purchasing/receipts/history?from=2026-12-01&to=2026-12-20',
    );
  });

  it('keeps both days when one is changed right after the other, and waits for an emptied one', async () => {
    await open(OrdersReportPage);
    const went = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const set = (id: string, value: string) => {
      const box = el().querySelector<HTMLInputElement>(`[data-testid="${id}"]`)!;
      box.value = value;
      box.dispatchEvent(new Event('change'));
      return box;
    };
    set('from', '2026-12-05');
    set('to', '2026-12-06');
    expect(went.mock.lastCall![1]!.queryParams).toEqual({ from: '2026-12-05', to: '2026-12-06' });
    went.mockClear();
    const box = set('from', '');
    expect(went).not.toHaveBeenCalled();
    box.dispatchEvent(new Event('blur'));
    expect(box.value).toBe(`${isoDay().slice(0, 8)}01`);
  });

  it('does not ask for days that end before they start, and says why', async () => {
    await open(OrdersReportPage, { from: '2026-12-20', to: '2026-12-01' });
    expect(asked('/purchase-orders')).toBeUndefined();
    expect(el().querySelector('[data-testid="bad-range"]')).not.toBeNull();
  });

  it('prints the GRN with the pharmacy, the order, ordered and received, and who received', async () => {
    await open(ReceiptDetailPage, { uid: 'r1' });
    const doc = el().querySelector<HTMLElement>('[data-testid="receipt-print"]')!;
    for (const part of [
      'Dawa Pharmacy',
      'Uhuru Street',
      'GRN-HQ-000001',
      'PO-HQ-000007',
      'Kariakoo Pharma',
      'Msimbazi',
      'INV-9',
      'Juma Ali',
    ]) {
      expect(doc.textContent).toContain(part);
    }
    const cells = Array.from(doc.querySelectorAll('tbody tr:first-child td')).map((cell) =>
      cell.textContent!.trim(),
    );
    expect(cells.slice(0, 3)).toEqual(['1', 'Paracetamol', 'B1']);
    expect(cells.slice(4, 6)).toEqual(['10', '4']);
    // Only the note prints, not the page around it.
    expect(el().querySelectorAll('.print-area')).toHaveLength(1);
  });
});
