import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Type } from '@angular/core';
import { provideRouter } from '@angular/router';
import { ApiError } from '../../core/api/api-error';
import { Api } from '../../core/api/api.service';
import { Settings } from '../../core/api/models';
import { SettingsStore } from '../../core/format/settings.store';
import { LeaveGuard } from '../../core/session/leave-guard';
import { SessionStore } from '../../core/session/session.store';
import { ConfirmService } from '../../core/ui/confirm';
import OrderFormPage from './order-form.page';
import ReceiptFormPage from './receipt-form.page';

const line = (n: number, quantity: number, receivedQuantity: number) => ({
  uid: `l${n}`,
  productUid: `p${n}`,
  productName: `Product ${n}`,
  quantity,
  receivedQuantity,
  unitCost: 100,
  lineTotal: 100 * quantity,
});

const ORDER = {
  uid: 'o1',
  number: 'PO-HQ-000001',
  supplierUid: 's1',
  supplierName: 'Kariakoo Pharma',
  status: 'PARTIALLY_RECEIVED',
  createdAt: '2026-12-20T08:00:00Z',
  currency: 'TZS',
  exchangeRate: 1,
  lines: [line(1, 10, 4), line(2, 5, 5), line(3, 8, 0)],
};

class FakeApi {
  readonly gets: { path: string; query?: Record<string, unknown> }[] = [];
  readonly posts: { path: string; body: any }[] = [];
  refusal: ApiError | null = null;
  /** The suppliers the box offers first, one per search. */
  suppliers: { uid: string; name: string }[] = [];
  prices: Record<string, { productUid: string; unitCost: number }[]> = {};

  get<T>(path: string, query?: Record<string, unknown>): Promise<T> {
    this.gets.push({ path, query });
    if (path === '/purchase-orders') return Promise.resolve({ items: [ORDER] } as T);
    if (path.startsWith('/purchase-orders/')) return Promise.resolve(ORDER as T);
    if (path === '/products') return Promise.resolve({ items: [this.product('p1')] } as T);
    if (path === '/suppliers') {
      return Promise.resolve({ items: this.suppliers.splice(0, 1) } as T);
    }
    const priced = /^\/suppliers\/(\w+)\/prices$/.exec(path);
    if (priced) return Promise.resolve({ items: this.prices[priced[1]] ?? [] } as T);
    if (path.startsWith('/products/')) return Promise.resolve(this.product(path.slice(10)) as T);
    return Promise.resolve({ items: [] } as T);
  }

  post<T>(path: string, body: unknown): Promise<T> {
    this.posts.push({ path, body });
    return this.refusal
      ? Promise.reject(this.refusal)
      : Promise.resolve({ uid: 'r1', number: 'GRN-HQ-000001' } as T);
  }

  private product(uid: string) {
    return {
      uid,
      name: `Product ${uid.slice(1)}`,
      sku: `SKU-${uid}`,
      costPrice: 100,
      packSize: 'Box of 100',
      trackingMode: 'BATCH_EXPIRY',
    };
  }
}

describe('Purchase order and goods receipt entry', () => {
  let api: FakeApi;
  let fixture: ComponentFixture<unknown>;
  let questions: { title: string; details?: { label: string; value: string }[] }[];
  let answer: boolean;

  const el = () => fixture.nativeElement as HTMLElement;
  const all = <E extends HTMLElement>(selector: string) =>
    Array.from(el().querySelectorAll<E>(selector));

  async function settle(): Promise<void> {
    for (let i = 0; i < 30; i++) {
      await Promise.resolve();
      TestBed.tick();
    }
  }

  function type(input: HTMLInputElement, value: string): void {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  async function open<T>(page: Type<T>): Promise<void> {
    fixture = TestBed.createComponent(page);
    document.body.appendChild(fixture.nativeElement);
    fixture.autoDetectChanges();
    await settle();
  }

  /** Opens a dropdown and picks its first result with Enter. */
  async function pickFirst(selector: string): Promise<void> {
    const box = el().querySelector<HTMLInputElement>(`${selector} input`)!;
    box.blur(); // picking again in the same box
    box.focus();
    await settle();
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await settle();
  }

  async function press(selector: string): Promise<void> {
    el().querySelector<HTMLButtonElement>(selector)!.click();
    await settle();
  }

  const batches = () => all<HTMLInputElement>('input.batch');
  const quantities = () => all<HTMLInputElement>('input.quantity');
  const expiries = () => all<HTMLInputElement>('tbody input[type="date"]');
  const save = () => press('.sticky-actions .btn.primary');

  beforeEach(() => {
    localStorage.clear();
    questions = [];
    answer = true;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        { provide: Api, useValue: (api = new FakeApi()) },
        {
          provide: ConfirmService,
          useValue: {
            ask: (q: { title: string }) => {
              questions.push(q);
              return Promise.resolve(answer);
            },
          },
        },
      ],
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
    TestBed.inject(SettingsStore).set({ currency: 'TZS', acceptedCurrencies: ['TZS'] } as Settings);
  });

  afterEach(() => {
    fixture?.destroy();
  });

  it('lists the orders awaiting goods and, once chosen, what is left on the order', async () => {
    await open(ReceiptFormPage);
    await pickFirst('[data-testid="receipt-order"]');
    expect(api.gets.find((g) => g.path === '/purchase-orders')?.query).toMatchObject({
      awaitingGoods: true,
    });
    // Product 2 is received in full.
    expect(all('td.item').map((c) => c.textContent)).toHaveLength(2);
    expect(quantities().map((q) => q.value)).toEqual(['', '']);
    const box = el().querySelector<HTMLInputElement>('[data-testid="receipt-order"] input')!;
    expect(box.value).toContain('PO-HQ-000001');
  });

  it('receives only what arrived and says what did not', async () => {
    await open(ReceiptFormPage);
    await pickFirst('[data-testid="receipt-order"]');
    await save();
    expect(api.posts).toEqual([]);

    // The first item did not arrive; the second did.
    type(quantities()[1], '8');
    await save();
    expect(api.posts).toEqual([]); // batch and expiry are missing

    type(batches()[1], 'B9');
    type(expiries()[1], '2030-01-31');
    await save();
    expect(questions[0].details?.some((d) => d.value.startsWith('1 item'))).toBe(true);
    expect(api.posts).toHaveLength(1);
    expect(api.posts[0].body).toMatchObject({ purchaseOrderUid: 'o1', supplierUid: 's1' });
    expect(api.posts[0].body.lines).toEqual([
      {
        productUid: 'p3',
        batchNumber: 'B9',
        expiryDate: '2030-01-31',
        quantity: 8,
        unitCost: 100,
        serialNumbers: null,
      },
    ]);
  });

  it('shows a refusal on the line it is about, though earlier lines were left out', async () => {
    await open(ReceiptFormPage);
    await pickFirst('[data-testid="receipt-order"]');
    type(quantities()[1], '1');
    type(batches()[1], 'B9');
    type(expiries()[1], '2030-01-31');
    api.refusal = new ApiError(
      422,
      'receipt_cost_not_exact',
      'Use another batch',
      'lines[0].batchNumber',
    );
    await save();
    const rows = all('tbody tr');
    expect(rows[0].querySelector('[data-testid="batch-error"]')).toBeNull();
    expect(rows[1].querySelector('[data-testid="batch-error"]')).not.toBeNull();
  });

  it('splits an item into batches, fills the rest and refuses more than is left', async () => {
    await open(ReceiptFormPage);
    await pickFirst('[data-testid="receipt-order"]');
    await press('button.split');
    expect(quantities()).toHaveLength(3);
    expect(document.activeElement).toBe(batches()[1]);

    type(quantities()[0], '2');
    await press('[data-testid="receive-all"]');
    expect(quantities().map((q) => q.value)).toEqual(['2', '4', '8']);

    type(quantities()[1], '5');
    await settle();
    expect(all('[data-testid="over-receipt"]')).toHaveLength(2);
    batches().forEach((b, i) => type(b, `B${i}`));
    expiries().forEach((e) => type(e, '2030-01-31'));
    await save();
    expect(api.posts).toEqual([]);

    type(quantities()[1], '4');
    await save();
    expect(api.posts[0].body.lines.map((l: any) => [l.productUid, l.quantity])).toEqual([
      ['p1', 2],
      ['p1', 4],
      ['p3', 8],
    ]);
  });

  for (const from of ['the dropdown', "the order's own page"]) {
    it(`gives a half-typed receipt back after a forced sign-out: order from ${from}`, async () => {
      const start = async () => {
        fixture = TestBed.createComponent(ReceiptFormPage);
        if (from !== 'the dropdown') fixture.componentRef.setInput('po', 'o1');
        document.body.appendChild(fixture.nativeElement);
        fixture.autoDetectChanges();
        await settle();
      };
      await start();
      if (from === 'the dropdown') await pickFirst('[data-testid="receipt-order"]');
      type(quantities()[1], '6');
      type(batches()[1], 'B9');
      // The inactivity limit: nobody can be asked, so the work is kept.
      expect(await TestBed.inject(LeaveGuard).canLeave(false)).toBe(true);
      fixture.destroy();

      await start();
      expect(questions).toHaveLength(1);
      expect(quantities().map((q) => q.value)).toEqual(['', '6']);
      expect(batches()[1].value).toBe('B9');
      const box = el().querySelector<HTMLInputElement>('[data-testid="receipt-order"] input')!;
      expect(box.value).toContain('PO-HQ-000001');
    });
  }

  it('asks before throwing typed lines away', async () => {
    await open(ReceiptFormPage);
    await pickFirst('[data-testid="receipt-order"]');
    type(quantities()[0], '3');
    answer = false;
    await press('[data-testid="receipt-direct"]');
    expect(quantities()[0].value).toBe('3');
    answer = true;
    await press('[data-testid="receipt-direct"]');
    expect(quantities()).toHaveLength(0);
    expect(el().querySelector('[data-testid="receipt-order"]')).toBeNull();
  });

  it('adds a product to an order once and goes to its quantity', async () => {
    await open(OrderFormPage);
    await pickFirst('[data-testid="order-product"]');
    expect(quantities()).toHaveLength(1);
    expect(document.activeElement).toBe(quantities()[0]);
    // The search box is empty for the next product; the line keeps the name and the pack size.
    expect(all<HTMLInputElement>('[data-testid="order-product"] input')[0].value).toBe('');
    expect(all('tbody tr')[0].textContent).toContain('Product 1');
    expect(all('tbody tr')[0].textContent).toContain('Box of 100');
    await pickFirst('[data-testid="order-product"]');
    expect(quantities()).toHaveLength(1);
    expect(document.activeElement).toBe(quantities()[0]);
  });

  const costs = () =>
    all<HTMLInputElement>('tbody td:nth-child(6) input').map((input) => input.value);
  const supplierBox = '.entry-head app-field:first-child app-lookup';

  it('shows no table until a product is added', async () => {
    await open(OrderFormPage);
    expect(el().querySelector('table')).toBeNull();
    await pickFirst('[data-testid="order-product"]');
    expect(el().querySelector('table')).not.toBeNull();
    await press('tbody .icon-btn');
    expect(el().querySelector('table')).toBeNull();
  });

  it("starts from the chosen supplier's price, and follows a change of supplier", async () => {
    api.suppliers = [
      { uid: 's1', name: 'Kariakoo' },
      { uid: 's2', name: 'Msimbazi' },
      { uid: 's3', name: 'Without prices' },
    ];
    api.prices = {
      s1: [{ productUid: 'p1', unitCost: 85 }],
      s2: [{ productUid: 'p1', unitCost: 92 }],
    };
    await open(OrderFormPage);
    // The product first: its own cost until there is a supplier.
    await pickFirst('[data-testid="order-product"]');
    expect(costs()).toEqual(['100']);
    await pickFirst(supplierBox);
    expect(costs()).toEqual(['85']);
    expect(el().querySelector('[data-testid="listed-price"]')).not.toBeNull();
    await pickFirst(supplierBox);
    expect(costs()).toEqual(['92']);
    await pickFirst(supplierBox);
    expect(costs()).toEqual(['100']);
    expect(el().querySelector('[data-testid="listed-price"]')).toBeNull();
  });

  it('keeps a unit cost a person typed when the supplier changes', async () => {
    api.suppliers = [{ uid: 's1', name: 'Kariakoo' }];
    api.prices = { s1: [{ productUid: 'p1', unitCost: 85 }] };
    await open(OrderFormPage);
    await pickFirst('[data-testid="order-product"]');
    type(all<HTMLInputElement>('tbody td:nth-child(6) input')[0], '70');
    await pickFirst(supplierBox);
    expect(costs()).toEqual(['70']);
    await save();
    expect(api.posts[0].body.lines).toEqual([{ productUid: 'p1', quantity: 1, unitCost: 70 }]);
  });
});
