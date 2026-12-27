import { CurrencyRateComponent } from '../../core/ui/currency-rate.component';
import { SettingsStore } from '../../core/format/settings.store';
import { convertMoney, roundMoney } from '../../core/format/format';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormArray, FormBuilder, FormControl, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Api } from '../../core/api/api.service';
import { Page, Product, PurchaseOrder, Supplier, SupplierPrice } from '../../core/api/models';
import { SHARED } from '../../core/shared';
import { SessionStore } from '../../core/session/session.store';
import { guardUnsavedWork } from '../../core/session/leave-guard';
import { applyApiError, controlError, validate } from '../../core/ui/forms';
import { LookupComponent } from '../../core/ui/lookup.component';
import { ToastService } from '../../core/ui/toast.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { Translations } from '../../core/i18n/translations.store';

/** An order being typed, as a draft keeps it. */
interface OrderDraft {
  value: {
    supplierUid?: string;
    expectedDate?: string;
    note?: string;
    lines?: {
      productUid: string;
      productName: string;
      sku?: string;
      packSize?: string;
      costPrice?: number;
      source?: PriceSource;
      quantity: number;
      unitCost: number;
    }[];
  };
  currency: string;
  rate: number;
  supplier: string | null;
}

/** Where a line's unit cost came from: the supplier's price list, the product's cost, or a person. */
type PriceSource = 'list' | 'cost' | 'typed';

/** The most products whose prices are read in one request. */
const PRICES_AT_ONCE = 50;

type LineGroup = FormGroup<{
  productUid: FormControl<string>;
  productName: FormControl<string>;
  sku: FormControl<string>;
  packSize: FormControl<string>;
  /** The product's own cost price, for when the supplier has no price for it. */
  costPrice: FormControl<number>;
  source: FormControl<PriceSource>;
  quantity: FormControl<number>;
  unitCost: FormControl<number>;
}>;

@Component({
  selector: 'app-order-form',
  imports: [TranslatePipe, ...SHARED, LookupComponent, CurrencyRateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <a class="muted row" routerLink="/purchasing/orders"
            ><app-icon name="arrow-left" [size]="15" /> {{ 'purchasing.purchaseOrders' | t }}</a
          >
          <h1 style="margin-top:6px">{{ 'purchasing.newPurchaseOrder' | t }}</h1>
          <p class="sub">{{ 'ui.t.forBranch' | t: { branch: session.branch()?.name ?? '—' } }}</p>
        </div>
      </div>
      @if (!session.branch()) {
        <app-branch-required [what]="'ui.what.ordering' | t" />
      } @else {
        <form [formGroup]="form" class="stack">
          <div class="card entry-head short">
            <app-field
              class="wide"
              [label]="'purchasing.supplier' | t"
              [error]="err('supplierUid')"
            >
              <app-lookup
                path="/suppliers"
                [pill]="true"
                [strict]="true"
                [placeholder]="'purchasing.searchSuppliers' | t"
                [display]="supplierName"
                [detail]="supplierDetail"
                #supplierLookup
                (picked)="
                  form.controls.supplierUid.setValue($event?.uid ?? '');
                  pickedSupplier.set($event?.name ?? null);
                  reprice()
                "
              />
            </app-field>
            <app-field class="narrow" [label]="'purchasing.expectedDelivery' | t">
              <input class="input sm" type="date" formControlName="expectedDate" />
            </app-field>
            <app-field [label]="'purchasing.note' | t">
              <input class="input sm" formControlName="note" />
            </app-field>
            <app-field class="auto" [label]="'purchasing.currency' | t">
              <app-currency-rate [compact]="true" [(currency)]="currency" [(rate)]="rate" />
            </app-field>
            <div class="row-break"></div>
            <app-field class="wide" [label]="'purchasing.addProductLabel' | t">
              <app-lookup
                #productLookup
                data-testid="order-product"
                path="/products"
                [pill]="true"
                [placeholder]="'purchasing.addAProduct' | t"
                [display]="productName"
                [detail]="productDetail"
                [keepText]="false"
                (picked)="addLine($event)"
              />
            </app-field>
          </div>
          @if (lines.length) {
            <div class="card">
              <div class="table-wrap">
                <table class="table entry" formArrayName="lines">
                  <thead>
                    <tr>
                      <th class="sn">{{ 'purchasing.sn' | t }}</th>
                      <th>{{ 'purchasing.code' | t }}</th>
                      <th>{{ 'purchasing.product' | t }}</th>
                      <th>{{ 'catalogue.packSize' | t }}</th>
                      <th class="right">{{ 'purchasing.quantity' | t }}</th>
                      <th class="right">{{ 'purchasing.unitCost' | t }}</th>
                      <th class="right">{{ 'purchasing.lineTotal' | t }}</th>
                      <th class="right">{{ 'purchasing.action' | t }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (line of lines.controls; track line; let i = $index) {
                      <tr [formGroupName]="i">
                        <td class="sn">{{ i + 1 }}</td>
                        <td class="muted">{{ line.value.sku || '—' }}</td>
                        <td class="item strong">{{ line.value.productName }}</td>
                        <td class="muted">{{ line.value.packSize || '—' }}</td>
                        <td class="right">
                          <input
                            class="input sm right quantity"
                            style="width:90px"
                            type="number"
                            min="1"
                            formControlName="quantity"
                            [attr.aria-label]="cell('purchasing.quantity', line)"
                            (input)="touch()"
                            (keydown.enter)="$event.preventDefault(); productLookup.focusBox()"
                          />
                        </td>
                        <td class="right">
                          <input
                            class="input sm right"
                            style="width:120px"
                            type="number"
                            min="0"
                            step="any"
                            formControlName="unitCost"
                            [attr.aria-label]="cell('purchasing.unitCost', line)"
                            (input)="line.controls.source.setValue('typed'); touch()"
                            (keydown.enter)="$event.preventDefault(); productLookup.focusBox()"
                          />
                          @if (line.value.source === 'list') {
                            <small class="block text-green" data-testid="listed-price">{{
                              'purchasing.listedPrice' | t
                            }}</small>
                          }
                        </td>
                        <td class="right strong">
                          {{ lineTotal(line) | money: currency() }}
                        </td>
                        <td class="right">
                          <button
                            class="icon-btn sm"
                            type="button"
                            (click)="removeLine(i)"
                            [title]="'common.remove' | t"
                            [attr.aria-label]="cell('common.remove', line)"
                          >
                            <app-icon name="trash" [size]="14" />
                          </button>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          }
          <div class="sticky-actions">
            <div class="entry-total">
              <span>{{ 'purchasing.itemsCount' | t: { count: lines.length } }}</span>
              <span
                >{{ 'purchasing.total' | t }}
                <b data-testid="order-total">{{ total() | money: currency() }}</b></span
              >
              @if (currency() !== base()) {
                <span
                  >{{ 'ui.t.inBaseAt' | t: { base: base(), rate: rate() | num } }}
                  {{ baseTotal() | money }}</span
                >
              }
            </div>
            <a class="btn" routerLink="/purchasing/orders">{{ 'purchasing.cancel' | t }}</a>
            <button class="btn primary" type="button" [disabled]="busy()" (click)="save()">
              <app-icon name="check" [size]="16" /> {{ 'purchasing.placeOrder' | t }}
            </button>
          </div>
        </form>
      }
    </div>
  `,
})
export default class OrderFormPage {
  protected readonly session = inject(SessionStore);
  private readonly api = inject(Api);
  private readonly toasts = inject(ToastService);
  private readonly translations = inject(Translations);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly busy = signal(false);
  private readonly version = signal(0);
  protected readonly base = inject(SettingsStore).currency;
  /** The order's currency and its rate (base units per unit), locked when the order is placed. */
  protected readonly currency = signal('');
  protected readonly rate = signal(1);
  /** Settles on the base currency once the settings have loaded (never before). */
  private readonly defaultCurrency = effect(() => {
    const base = this.base();
    if (base && !untracked(this.currency)) {
      this.currency.set(base);
    }
  });

  protected readonly form = this.fb.group({
    supplierUid: ['', Validators.required],
    expectedDate: [''],
    note: [''],
    lines: this.fb.array<LineGroup>([]),
  });
  protected get lines(): FormArray<LineGroup> {
    return this.form.controls.lines;
  }
  /**
   * A line's total in the document's currency, as the API works it: the unit cost rounded to the
   * currency's minor units, times the quantity, rounded again (half-up, USD 2 decimals, UGX none).
   */
  protected lineTotal(line: LineGroup): number {
    const currency = this.currency();
    const unitCost = roundMoney(line.value.unitCost ?? 0, currency);
    return roundMoney(unitCost * (line.value.quantity ?? 0), currency);
  }
  protected readonly total = computed(() => {
    this.version();
    return roundMoney(
      this.lines.controls.reduce((sum, l) => sum + this.lineTotal(l), 0),
      this.currency(),
    );
  });

  protected readonly baseTotal = computed(() =>
    convertMoney(this.total(), this.rate(), this.base()),
  );

  /** The supplier picked in the box, kept with a draft. */
  protected readonly pickedSupplier = signal<string | null>(null);
  private readonly supplierLookup = viewChild<LookupComponent>('supplierLookup');

  /** Leaving with an order half typed asks first (UX-4); a forced sign-out keeps a draft. */
  private readonly unsaved = guardUnsavedWork<OrderDraft>(
    () => this.form.dirty || this.lines.length > 0 || !!this.form.controls.supplierUid.value,
    {
      id: () => 'purchasing.order',
      save: () => ({
        value: this.form.getRawValue(),
        currency: this.currency(),
        rate: this.rate(),
        supplier: this.pickedSupplier(),
      }),
      restore: (draft) => {
        this.lines.clear();
        for (const l of draft.value.lines ?? []) {
          const line = this.line();
          // A draft kept before prices had a source: its costs stay as they were.
          line.patchValue({ ...l, source: l.source ?? 'typed' });
          this.lines.push(line);
        }
        const { lines: _lines, ...rest } = draft.value;
        this.form.patchValue(rest);
        if (draft.currency) this.currency.set(draft.currency);
        this.rate.set(draft.rate || 1);
        if (draft.supplier) {
          this.pickedSupplier.set(draft.supplier);
          this.supplierLookup()?.setText(draft.supplier);
        }
        this.form.markAsDirty();
        this.reprice();
      },
    },
  );
  private readonly offerOnOpen = afterNextRender(() => void this.unsaved.offerDraft());
  protected readonly supplierName = (s: Supplier) => s.name;
  protected readonly supplierDetail = (s: Supplier) => [s.code, s.paymentTerms].join(' · ');
  protected readonly productName = (p: Product) => p.name;
  protected readonly productDetail = (p: Product) =>
    [p.genericName, p.packSize, p.sku].filter(Boolean).join(' · ');

  private line(product?: Product): LineGroup {
    return this.fb.group({
      productUid: [product?.uid ?? '', Validators.required],
      productName: [product?.name ?? ''],
      sku: [product?.sku ?? ''],
      packSize: [product?.packSize ?? ''],
      costPrice: [product?.costPrice ?? 0],
      source: ['cost' as PriceSource],
      quantity: [1, [Validators.required, Validators.min(1)]],
      unitCost: [product?.costPrice ?? 0, [Validators.required, Validators.min(0)]],
    });
  }

  protected err(name: string): string | null {
    return controlError(this.form.get(name));
  }

  protected touch(): void {
    this.version.update((v) => v + 1);
  }

  protected addLine(product: Product | null): void {
    if (!product) {
      return;
    }
    let index = this.lines.controls.findIndex((l) => l.value.productUid === product.uid);
    if (index < 0) {
      this.lines.push(this.line(product));
      index = this.lines.length - 1;
      this.reprice();
    }
    // Straight to the quantity, of the line already there when the product was added before.
    afterNextRender(
      () => {
        const box =
          this.host.nativeElement.querySelectorAll<HTMLInputElement>('input.quantity')[index];
        box?.focus();
        box?.select();
      },
      { injector: this.injector },
    );
  }

  /** The chosen supplier's prices read so far, by product; null for one not on their list. */
  private listed = { supplierUid: '', costs: new Map<string, number | null>() };
  /** The latest reading of prices; an order is not saved before it is done. */
  private pricing: Promise<void> = Promise.resolve();

  /** Another currency or rate shows the same prices in it. */
  private readonly repriceInCurrency = effect(() => {
    this.currency();
    this.rate();
    untracked(() => this.applyPrices());
  });

  /** Prices the lines at the supplier's price list; a cost a person typed stays. */
  protected reprice(): void {
    this.applyPrices();
    this.pricing = this.readPrices();
  }

  private async readPrices(): Promise<void> {
    const supplierUid = this.form.controls.supplierUid.value;
    if (this.listed.supplierUid !== supplierUid) {
      this.listed = { supplierUid, costs: new Map() };
    }
    const listed = this.listed;
    const wanted = this.lines
      .getRawValue()
      .map((line) => line.productUid)
      .filter((uid) => !listed.costs.has(uid));
    if (!supplierUid || !wanted.length || !this.session.can('purchasing.view')) {
      this.applyPrices();
      return;
    }
    try {
      for (let i = 0; i < wanted.length; i += PRICES_AT_ONCE) {
        const productUid = wanted.slice(i, i + PRICES_AT_ONCE);
        const page = await this.api.get<Page<SupplierPrice>>(
          `/suppliers/${supplierUid}/prices`,
          { productUid, limit: PRICES_AT_ONCE },
          { silent: true, noBranch: true },
        );
        for (const uid of productUid) {
          listed.costs.set(
            uid,
            page.items.find((price) => price.productUid === uid)?.unitCost ?? null,
          );
        }
      }
    } catch {
      this.toasts.warning(this.translations.t('purchasing.pricesNotRead'));
    }
    this.applyPrices();
  }

  private applyPrices(): void {
    const currency = this.currency();
    const rate = this.rate();
    // Prices are kept in the base currency; the order may be in another.
    const inOrder = (cost: number) =>
      !currency || currency === this.base() || !(rate > 0)
        ? cost
        : roundMoney(cost / rate, currency);
    const supplierUid = this.form.controls.supplierUid.value;
    for (const line of this.lines.controls) {
      const { productUid, costPrice, source, unitCost } = line.controls;
      if (source.value === 'typed') {
        continue;
      }
      const agreed =
        supplierUid && this.listed.supplierUid === supplierUid
          ? (this.listed.costs.get(productUid.value) ?? null)
          : null;
      source.setValue(agreed === null ? 'cost' : 'list');
      unitCost.setValue(inOrder(agreed ?? costPrice.value));
    }
    this.touch();
  }

  /** The name of a cell's control: "Quantity — Paracetamol 500mg". */
  protected cell(key: string, line: LineGroup): string {
    return `${this.translations.t(key)} — ${line.value.productName}`;
  }

  protected removeLine(index: number): void {
    this.lines.removeAt(index);
    this.touch();
  }

  protected async save(): Promise<void> {
    if (!this.base() || !this.currency()) {
      this.toasts.error(this.translations.t('toast.settingsLoading'));
      return;
    }
    if (this.currency() !== this.base() && !(this.rate() > 0)) {
      this.toasts.error(this.translations.t('toast.rateNeeded', { currency: this.currency() }));
      return;
    }
    if (!validate(this.form)) {
      this.toasts.error(this.translations.t('toast.chooseSupplier'));
      return;
    }
    if (!this.lines.length) {
      this.toasts.error(this.translations.t('toast.addLine'));
      return;
    }
    this.busy.set(true);
    try {
      await this.pricing;
      const value = this.form.getRawValue();
      const order = await this.api.post<PurchaseOrder>(
        '/purchase-orders',
        {
          supplierUid: value.supplierUid,
          expectedDate: value.expectedDate || null,
          note: value.note || null,
          lines: value.lines.map(({ productUid, quantity, unitCost }) => ({
            productUid,
            quantity,
            unitCost,
          })),
          currency: this.currency() || this.base(),
          exchangeRate: this.currency() === this.base() ? null : this.rate(),
        },
        { silent: true },
      );
      this.toasts.success(this.translations.t('toast.orderPlaced', { number: order.number }));
      this.unsaved.done();
      await this.router.navigate(['/purchasing/orders', order.uid]);
    } catch (failure) {
      if (!applyApiError(this.form, failure)) {
        this.toasts.error((failure as Error).message);
      }
    } finally {
      this.busy.set(false);
    }
  }
}
