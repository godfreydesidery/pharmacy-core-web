import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ApiError } from '../../core/api/api-error';
import { Api } from '../../core/api/api.service';
import { GoodsReceipt, Sale, Settings } from '../../core/api/models';
import { SettingsStore } from '../../core/format/settings.store';
import { SessionStore } from '../../core/session/session.store';
import { SaleDebitNotesComponent, SupplierDebitNotesComponent } from './debit-notes';

class FakeApi {
  readonly posts: { path: string; body: unknown }[] = [];
  refusal: ApiError | null = null;
  notes: unknown[] = [];

  get<T>(): Promise<T> {
    return Promise.resolve(this.notes as T);
  }

  post<T>(path: string, body?: unknown): Promise<T> {
    this.posts.push({ path, body });
    if (this.refusal) {
      return Promise.reject(this.refusal);
    }
    return Promise.resolve({ uid: 'd1', number: 'SDN-HQ-000001', total: 118000 } as T);
  }
}

const SALE = {
  uid: 's1',
  number: 'S-HQ-000123',
  customerUid: 'c1',
  customerName: 'Asha Juma',
  status: 'COMPLETED',
} as unknown as Sale;

const RECEIPT = {
  uid: 'g1',
  number: 'GRN-000001',
  supplierName: 'Mega Pharma',
  currency: 'TZS',
} as unknown as GoodsReceipt;

@Component({
  imports: [SaleDebitNotesComponent, SupplierDebitNotesComponent],
  template: `
    <app-sale-debit-notes [sale]="sale()" />
    <app-supplier-debit-notes [receipt]="receipt" />
  `,
})
class Host {
  readonly sale = signal<Sale>(SALE);
  readonly receipt = RECEIPT;
}

describe('Debit notes (web#76)', () => {
  let fixture: ComponentFixture<Host>;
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

  function section(id: string): HTMLElement {
    return el().querySelector(`[data-testid="${id}"]`)!;
  }

  function type(selector: string, value: string): void {
    const input = el().querySelector<HTMLInputElement | HTMLTextAreaElement>(
      `.modal [data-testid="${selector}"]`,
    )!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  function save(): HTMLButtonElement {
    return el().querySelector<HTMLButtonElement>('.modal [data-testid="debit-note-save"]')!;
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
    TestBed.inject(SettingsStore).set({
      currency: 'TZS',
      vatRegistered: true,
      defaultTaxRatePercent: 18,
    } as Settings);
    fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    await settle();
  });

  afterEach(() => fixture?.destroy());

  it('issues a sales debit note with the amount, VAT category and reason', async () => {
    section('sale-debit-notes')
      .querySelector<HTMLButtonElement>('[data-testid="debit-note-open"]')!
      .click();
    await settle();
    save().click();
    await settle();
    expect(api.posts).toEqual([]);

    type('debit-note-net', '100000');
    type('debit-note-reason', ' Under-charged on the invoice ');
    await settle();
    expect(el().querySelector('[data-testid="debit-note-estimate"]')?.textContent).toContain('18');
    save().click();
    await settle();
    expect(api.posts).toEqual([
      {
        path: '/sales/s1/debit-notes',
        body: {
          netAmount: 100000,
          taxCategory: 'STANDARD',
          reason: 'Under-charged on the invoice',
        },
      },
    ]);
    expect(el().querySelector('.modal')).toBeNull();
  });

  it('shows credit_limit_exceeded on the amount, and a returned sale as a notice', async () => {
    section('sale-debit-notes')
      .querySelector<HTMLButtonElement>('[data-testid="debit-note-open"]')!
      .click();
    await settle();
    type('debit-note-net', '900000');
    type('debit-note-reason', 'Missed item');
    api.refusal = new ApiError(422, 'credit_limit_exceeded', 'Over the credit limit.', 'netAmount');
    save().click();
    await settle();
    expect(el().querySelector('.modal app-field')?.textContent).toContain('Over the credit limit.');
    expect(el().querySelector('[data-testid="debit-note-problem"]')).toBeNull();

    api.refusal = new ApiError(
      422,
      'debit_note_on_returned_sale',
      'Sale S-HQ-000123 was returned in full.',
      'saleUid',
    );
    type('debit-note-net', '1000');
    save().click();
    await settle();
    expect(el().querySelector('[data-testid="debit-note-problem"]')?.textContent).toContain(
      'returned in full',
    );
  });

  it('offers no form on a sale without a customer or returned in full', async () => {
    fixture.componentInstance.sale.set({ ...SALE, customerUid: null } as unknown as Sale);
    await settle();
    expect(section('sale-debit-notes').querySelector('[data-testid="debit-note-open"]')).toBeNull();
    expect(el().querySelector('[data-testid="debit-note-blocked"]')?.textContent).toContain(
      'has none',
    );
    fixture.componentInstance.sale.set({ ...SALE, status: 'RETURNED' } as unknown as Sale);
    await settle();
    expect(el().querySelector('[data-testid="debit-note-blocked"]')?.textContent).toContain(
      'returned in full',
    );
  });

  it("records a supplier's debit note, and puts its refusals on the VAT and reference", async () => {
    section('supplier-debit-notes')
      .querySelector<HTMLButtonElement>('[data-testid="debit-note-open"]')!
      .click();
    await settle();
    type('debit-note-net', '10000');
    type('debit-note-vat', '3000');
    type('debit-note-reference', 'DN-77');
    type('debit-note-reason', 'Transport');
    api.refusal = new ApiError(
      422,
      'invalid_vat_amount',
      'VAT above 2,500.00.',
      'vatAmount',
      null,
      null,
      {
        max: 2500,
        maxRatePercent: 25,
      },
    );
    save().click();
    await settle();
    const fields = Array.from(el().querySelectorAll('.modal app-field'));
    expect(fields[1].textContent).toContain('VAT above 2,500.00.');

    api.refusal = new ApiError(
      422,
      'duplicate_debit_note',
      'DN-77 is already on PDN-000003.',
      'supplierReference',
    );
    type('debit-note-vat', '1800');
    save().click();
    await settle();
    expect(fields[2].textContent).toContain('DN-77 is already on PDN-000003.');

    api.refusal = null;
    type('debit-note-reference', 'DN-78');
    save().click();
    await settle();
    expect(api.posts.at(-1)).toEqual({
      path: '/goods-receipts/g1/debit-notes',
      body: { netAmount: 10000, vatAmount: 1800, supplierReference: 'DN-78', reason: 'Transport' },
    });
  });

  it("requires the supplier's reference, and shows supplier_reference_required on it", async () => {
    section('supplier-debit-notes')
      .querySelector<HTMLButtonElement>('[data-testid="debit-note-open"]')!
      .click();
    await settle();
    const reference = () => Array.from(el().querySelectorAll('.modal app-field'))[2];
    expect(reference().querySelector('.req')).not.toBeNull();

    type('debit-note-net', '10000');
    type('debit-note-reason', 'Transport');
    save().click();
    await settle();
    expect(api.posts).toEqual([]);
    expect(reference().textContent).toContain('Required');

    // Spaces only are no reference either.
    type('debit-note-reference', '   ');
    save().click();
    await settle();
    expect(api.posts).toEqual([]);
    expect(reference().textContent).toContain('Required');

    // The API's refusal (an older form, another client) lands on the same field.
    type('debit-note-reference', 'DN-90');
    api.refusal = new ApiError(
      422,
      'supplier_reference_required',
      "Enter the supplier's reference: the number on their debit note.",
      'supplierReference',
    );
    save().click();
    await settle();
    expect(reference().textContent).toContain("Enter the supplier's reference");
    expect(el().querySelector('[data-testid="debit-note-problem"]')).toBeNull();

    api.refusal = null;
    type('debit-note-reference', ' DN-90 ');
    save().click();
    await settle();
    expect(api.posts.at(-1)).toEqual({
      path: '/goods-receipts/g1/debit-notes',
      body: { netAmount: 10000, vatAmount: null, supplierReference: 'DN-90', reason: 'Transport' },
    });
  });
});
