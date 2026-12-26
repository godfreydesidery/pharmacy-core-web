import { CurrencyRateComponent } from '../../core/ui/currency-rate.component';
import { SettingsStore } from '../../core/format/settings.store';
import { convertMoney, formatDate, formatMoney, roundMoney } from '../../core/format/format';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  OnInit,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import {
  AbstractControl,
  FormArray,
  FormBuilder,
  FormControl,
  FormGroup,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { Api } from '../../core/api/api.service';
import {
  GoodsReceipt,
  Product,
  PurchaseOrder,
  PurchaseOrderLine,
  Supplier,
  TrackingMode,
} from '../../core/api/models';
import { isoDay } from '../../core/format/format';
import { SHARED } from '../../core/shared';
import { SessionStore } from '../../core/session/session.store';
import { guardUnsavedWork } from '../../core/session/leave-guard';
import { ApiError } from '../../core/api/api-error';
import { applyApiError, controlError, validate } from '../../core/ui/forms';
import { LookupComponent } from '../../core/ui/lookup.component';
import { TRACKING_MODES, defaultTracking, parseSerials } from '../../core/ui/product-types';
import { ToastService } from '../../core/ui/toast.service';
import { ConfirmService } from '../../core/ui/confirm';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { Translations } from '../../core/i18n/translations.store';

/** Where the goods come from: an order still awaiting goods, or a purchase without one. */
type Source = 'order' | 'direct';

/** Batch, expiry and serial numbers are needed only for a line that is being received. */
function neededWhenReceived(control: AbstractControl): ValidationErrors | null {
  const quantity = Number(control.parent?.get('quantity')?.value) || 0;
  return quantity > 0 && !String(control.value ?? '').trim() ? { required: true } : null;
}

/** A line with a batch or expiry typed but no quantity was not finished (0 is an answer). */
function neededWhenStarted(control: AbstractControl): ValidationErrors | null {
  const started = ['batchNumber', 'expiryDate', 'serials'].some(
    (name) => !!String(control.parent?.get(name)?.value ?? '').trim(),
  );
  return started && control.value === null ? { required: true } : null;
}

/** A receipt being typed, as a draft keeps it (no names of people, no health details). */
interface ReceiptDraft {
  value: {
    purchaseOrderUid?: string;
    supplierUid?: string;
    supplierInvoiceNumber?: string;
    note?: string;
    vatAmount?: number;
    lines?: ReturnType<ReceiptLine['getRawValue']>[];
  };
  currency: string;
  rate: number;
  supplier: string | null;
}

type ReceiptLine = FormGroup<{
  productUid: FormControl<string>;
  productName: FormControl<string>;
  sku: FormControl<string>;
  /** The product's tracking: what the line must carry (batch, expiry, serial numbers). */
  tracking: FormControl<TrackingMode>;
  batchNumber: FormControl<string>;
  expiryDate: FormControl<string>;
  /** SERIAL products: the units' serial numbers, one per line (pasted or scanned). */
  serials: FormControl<string>;
  /** Against an order: empty until counted; empty or 0 means it did not arrive. */
  quantity: FormControl<number | null>;
  unitCost: FormControl<number>;
}>;

@Component({
  selector: 'app-receipt-form',
  imports: [TranslatePipe, ...SHARED, LookupComponent, CurrencyRateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <a class="muted row" routerLink="/purchasing/receipts"
            ><app-icon name="arrow-left" [size]="15" /> {{ 'purchasing.goodsReceipts' | t }}</a
          >
          <h1 style="margin-top:6px">{{ 'purchasing.receiveGoods' | t }}</h1>
          <p class="sub">
            {{ order() ? ('ui.l.againstSp' | t) + order()!.number + ' · ' : '' }}
            {{ 'ui.t.receiveInto' | t: { branch: session.branch()?.name ?? '—' } }}
          </p>
        </div>
      </div>
      @if (!session.branch()) {
        <app-branch-required [what]="'ui.what.receiving' | t" />
      } @else {
        <form [formGroup]="form" class="stack">
          <div class="card entry-head">
            @if (canChooseOrder()) {
              <div
                class="segmented"
                role="group"
                [attr.aria-label]="'purchasing.receivingFrom' | t"
              >
                <button
                  type="button"
                  [class.active]="source() === 'order'"
                  [attr.aria-pressed]="source() === 'order'"
                  (click)="switchTo('order')"
                >
                  {{ 'purchasing.fromOrder' | t }}
                </button>
                <button
                  type="button"
                  [class.active]="source() === 'direct'"
                  [attr.aria-pressed]="source() === 'direct'"
                  data-testid="receipt-direct"
                  (click)="switchTo('direct')"
                >
                  {{ 'purchasing.withoutOrder' | t }}
                </button>
              </div>
              <div class="row-break"></div>
            }
            @if (source() === 'order') {
              <app-field
                class="wide"
                [label]="'purchasing.selectOrder' | t"
                [error]="err('supplierUid')"
              >
                <app-lookup
                  #orderLookup
                  data-testid="receipt-order"
                  path="/purchase-orders"
                  [query]="{ awaitingGoods: true }"
                  [limit]="50"
                  [small]="true"
                  [strict]="true"
                  [placeholder]="'purchasing.searchOrders' | t"
                  [display]="orderName"
                  [detail]="orderDetail"
                  (picked)="chooseOrder($event)"
                />
              </app-field>
            } @else {
              <app-field
                class="wide"
                [label]="'purchasing.supplier' | t"
                [error]="err('supplierUid')"
              >
                <app-lookup
                  #supplierLookup
                  path="/suppliers"
                  [small]="true"
                  [strict]="true"
                  [placeholder]="'purchasing.searchSuppliers' | t"
                  [display]="supplierName"
                  (picked)="
                    form.controls.supplierUid.setValue($event?.uid ?? '');
                    pickedSupplier.set($event?.name ?? null)
                  "
                />
              </app-field>
            }
            <app-field
              [label]="'purchasing.supplierInvoiceNo' | t"
              [error]="err('supplierInvoiceNumber')"
            >
              <input class="input sm" formControlName="supplierInvoiceNumber" />
            </app-field>
            <app-field [label]="'purchasing.note' | t">
              <input class="input sm" formControlName="note" />
            </app-field>
            @if (vatRegistered()) {
              <app-field [label]="'vat.onTheInvoice' | t" [error]="err('vatAmount')">
                <input
                  class="input sm"
                  type="number"
                  min="0"
                  step="any"
                  formControlName="vatAmount"
                  data-testid="receipt-vat"
                  [title]="'vat.onTheInvoiceHint' | t"
                />
              </app-field>
            }
            <app-field class="auto" [label]="'purchasing.currency' | t">
              <app-currency-rate
                [compact]="true"
                [(currency)]="currency"
                [(rate)]="rate"
                [lockCurrency]="source() === 'order'"
              />
              @if (order(); as o) {
                @if (o.currency !== base()) {
                  <span class="hint muted">{{
                    'ui.t.orderLocked'
                      | t: { rate: o.exchangeRate | num, base: base(), currency: o.currency }
                  }}</span>
                }
              }
            </app-field>
            @if (source() === 'direct') {
              <div class="row-break"></div>
              <app-field class="wide" [label]="'purchasing.addProductLabel' | t">
                <app-lookup
                  path="/products"
                  [small]="true"
                  [placeholder]="'purchasing.addAProduct' | t"
                  [display]="productName"
                  [detail]="productDetail"
                  [keepText]="false"
                  (picked)="addProduct($event)"
                />
              </app-field>
            }
          </div>
          <div class="card">
            <div class="card-head">
              <h3>{{ 'purchasing.itemsReceived' | t }}</h3>
              @if (order() && lines.length) {
                <button
                  class="btn sm"
                  type="button"
                  data-testid="receive-all"
                  (click)="receiveAll()"
                >
                  <app-icon name="check" [size]="14" /> {{ 'purchasing.receiveAll' | t }}
                </button>
              }
            </div>
            <div class="table-wrap">
              <table class="table entry" formArrayName="lines">
                <thead>
                  <tr>
                    <th class="sn">{{ 'purchasing.sn' | t }}</th>
                    <th>{{ 'purchasing.product' | t }}</th>
                    @if (order()) {
                      <th class="right">{{ 'purchasing.ordered' | t }}</th>
                      <th class="right">{{ 'purchasing.alreadyReceived' | t }}</th>
                    }
                    <th>{{ 'purchasing.batchNumber' | t }}</th>
                    <th>{{ 'purchasing.expiry' | t }}</th>
                    <th class="right">
                      {{ (order() ? 'purchasing.receivingNow' : 'purchasing.quantity') | t }}
                    </th>
                    <th class="right">{{ 'purchasing.unitCost' | t }}</th>
                    <th class="right">{{ 'purchasing.lineTotal' | t }}</th>
                    <th class="right">{{ 'purchasing.action' | t }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (line of lines.controls; track line; let i = $index) {
                    <tr [formGroupName]="i" [class.skipped]="line.value.quantity === 0">
                      <td class="sn">{{ i + 1 }}</td>
                      <td class="item strong">
                        {{ line.value.productName }}
                        <small>
                          {{ line.value.sku ? line.value.sku + ' · ' : ''
                          }}{{ trackingLabel(line.value.tracking) }}
                        </small>
                      </td>
                      @if (order()) {
                        <td class="right">{{ orderLine(line)?.quantity | num }}</td>
                        <td class="right">{{ orderLine(line)?.receivedQuantity | num }}</td>
                      }
                      <td>
                        @if (line.value.tracking === 'QUANTITY') {
                          <span class="faint">—</span>
                        } @else {
                          <input
                            class="input sm batch"
                            style="width:104px"
                            formControlName="batchNumber"
                            [attr.aria-label]="cell('purchasing.batchNumber', line)"
                            [placeholder]="
                              line.value.tracking === 'SERIAL' ? ('purchasing.optional' | t) : ''
                            "
                            [class.invalid]="
                              line.controls.batchNumber.touched && line.controls.batchNumber.invalid
                            "
                          />
                          @if (line.controls.batchNumber.errors?.['api']; as m) {
                            <!-- Such as receipt_cost_not_exact: receive under another batch. -->
                            <small class="error block line-error" data-testid="batch-error">{{
                              m
                            }}</small>
                          }
                        }
                      </td>
                      <td>
                        @if (line.value.tracking === 'BATCH_EXPIRY') {
                          <input
                            class="input sm"
                            style="width:132px"
                            type="date"
                            [min]="today"
                            formControlName="expiryDate"
                            [attr.aria-label]="cell('purchasing.expiry', line)"
                            [class.invalid]="
                              line.controls.expiryDate.touched && line.controls.expiryDate.invalid
                            "
                          />
                        } @else {
                          <span class="faint">{{ 'purchasing.noExpiry' | t }}</span>
                        }
                      </td>
                      <td class="right">
                        <input
                          class="input sm right quantity"
                          style="width:76px"
                          type="number"
                          [min]="order() ? 0 : 1"
                          step="1"
                          formControlName="quantity"
                          [attr.aria-label]="
                            cell(order() ? 'purchasing.receivingNow' : 'purchasing.quantity', line)
                          "
                          [readonly]="line.value.tracking === 'SERIAL'"
                          [class.invalid]="overBy(line) > 0"
                          (input)="touch()"
                        />
                        @if (overBy(line) > 0) {
                          <small class="error block line-error" data-testid="over-receipt">{{
                            'purchasing.onlyLeft' | t: { count: outstanding(line) }
                          }}</small>
                        } @else if (line.controls.quantity.errors?.['api']; as m) {
                          <small class="error block line-error">{{ m }}</small>
                        }
                      </td>
                      <td class="right">
                        <input
                          class="input sm right"
                          style="width:100px"
                          type="number"
                          min="0"
                          step="any"
                          formControlName="unitCost"
                          [attr.aria-label]="cell('purchasing.unitCost', line)"
                          (input)="touch()"
                        />
                      </td>
                      <td class="right strong">
                        {{ lineTotal(line) | money: currency() }}
                      </td>
                      <td class="right">
                        @if (
                          line.value.tracking === 'BATCH_EXPIRY' || line.value.tracking === 'BATCH'
                        ) {
                          <button
                            class="icon-btn sm split"
                            type="button"
                            (click)="splitBatch(i)"
                            [title]="'purchasing.splitBatch' | t"
                            [attr.aria-label]="cell('purchasing.splitBatch', line)"
                          >
                            <app-icon name="copy" [size]="14" />
                          </button>
                        }
                        @if (removable(line)) {
                          <button
                            class="icon-btn sm"
                            type="button"
                            (click)="removeLine(i)"
                            [title]="'common.remove' | t"
                            [attr.aria-label]="cell('common.remove', line)"
                          >
                            <app-icon name="trash" [size]="14" />
                          </button>
                        }
                      </td>
                    </tr>
                    @if (line.value.tracking === 'SERIAL') {
                      <tr class="serial-row" [formGroupName]="i">
                        <td [attr.colspan]="order() ? 10 : 8">
                          <div class="serial-entry">
                            <app-icon name="barcode" [size]="16" />
                            <textarea
                              class="input mono"
                              rows="2"
                              formControlName="serials"
                              [attr.aria-label]="
                                cell('purchasing.serialNumbersOnePerLineScan', line)
                              "
                              [placeholder]="'purchasing.serialNumbersOnePerLineScan' | t"
                              (input)="syncSerials(line)"
                              [class.invalid]="
                                line.controls.serials.touched && line.controls.serials.invalid
                              "
                            ></textarea>
                            <span class="badge purple">{{
                              'ui.t.units' | t: { count: serialCount(line) }
                            }}</span>
                          </div>
                        </td>
                      </tr>
                    }
                  } @empty {
                    <tr>
                      <td [attr.colspan]="order() ? 10 : 8">
                        @if (source() === 'order') {
                          <app-empty
                            icon="download"
                            [title]="'purchasing.chooseOrderTitle' | t"
                            [text]="'purchasing.chooseOrderText' | t"
                          />
                        } @else {
                          <app-empty
                            icon="download"
                            [title]="'purchasing.noItems' | t"
                            [text]="'ui.empty.receiptLines' | t"
                          />
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
          <div class="sticky-actions">
            <div class="entry-total">
              <span>{{ 'purchasing.itemsCount' | t: { count: counted().items } }}</span>
              <span>{{ 'purchasing.unitsCount' | t: { count: counted().units } }}</span>
              <span
                >{{ 'purchasing.total' | t }}
                <b data-testid="receipt-total">{{ total() | money: currency() }}</b></span
              >
              @if (vat() > 0) {
                <span data-testid="receipt-owed"
                  >{{ 'vat.owed' | t }} <b>{{ total() + vat() | money: currency() }}</b></span
                >
              }
              @if (currency() !== base()) {
                <span
                  >{{ 'ui.t.stockCostAt' | t: { base: base(), rate: rate() | num } }}
                  {{ baseTotal() | money }}</span
                >
              }
            </div>
            <a class="btn" routerLink="/purchasing/receipts">{{ 'purchasing.cancel' | t }}</a>
            <button class="btn primary" type="button" [disabled]="busy()" (click)="save()">
              <app-icon name="check" [size]="16" /> {{ 'purchasing.recordReceipt' | t }}
            </button>
          </div>
        </form>
      }
    </div>
  `,
  styles: `
    .line-error {
      max-width: 160px;
      margin-top: 4px;
      white-space: normal;
      color: var(--red);
      font-size: 11.5px;
    }
    .serial-row td {
      padding-top: 0;
      border-top: 0;
    }
    .serial-entry {
      display: flex;
      align-items: center;
      gap: 10px;
      color: var(--muted);
    }
    .serial-entry textarea {
      flex: 1;
      min-height: 42px;
    }
  `,
})
export default class ReceiptFormPage implements OnInit {
  protected readonly session = inject(SessionStore);
  private readonly api = inject(Api);
  private readonly toasts = inject(ToastService);
  private readonly translations = inject(Translations);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly po = input<string | undefined>();
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  /** Without `purchasing.view` the orders cannot be listed: goods are received without one. */
  protected readonly canChooseOrder = computed(() => this.session.can('purchasing.view'));
  private readonly chosenSource = signal<Source>('order');
  protected readonly source = computed<Source>(() =>
    this.order() || (this.canChooseOrder() && this.chosenSource() === 'order') ? 'order' : 'direct',
  );
  /** The supplier picked in the box (an order brings its own), for the confirmation. */
  protected readonly pickedSupplier = signal<string | null>(null);
  protected readonly order = signal<PurchaseOrder | null>(null);
  /** The latest order being read, so a slower earlier one is dropped. */
  private loading = 0;
  protected readonly busy = signal(false);
  protected readonly today = isoDay();
  private readonly version = signal(0);
  protected readonly base = inject(SettingsStore).currency;
  /** The receipt's currency (the order's, when against one) and its rate in base units. */
  protected readonly currency = signal('');
  protected readonly rate = signal(1);
  /** Settles on the base currency once the settings have loaded (never before). */
  private readonly defaultCurrency = effect(() => {
    const base = this.base();
    if (base && !untracked(this.currency)) {
      this.currency.set(base);
    }
  });
  private readonly supplierLookup = viewChild<LookupComponent>('supplierLookup');
  private readonly orderLookup = viewChild<LookupComponent>('orderLookup');

  protected readonly form = this.fb.group({
    purchaseOrderUid: [''],
    supplierUid: ['', Validators.required],
    supplierInvoiceNumber: [''],
    note: [''],
    /** The invoice's input VAT, on top of the lines (VAT-registered pharmacies only). */
    vatAmount: [0, Validators.min(0)],
    lines: this.fb.array<ReceiptLine>([]),
  });
  private readonly settingsStore = inject(SettingsStore);
  protected readonly vatRegistered = computed(
    () => this.settingsStore.settings()?.vatRegistered ?? false,
  );
  private readonly vatValue = toSignal(this.form.controls.vatAmount.valueChanges, {
    initialValue: 0,
  });
  protected readonly vat = computed(() =>
    this.vatRegistered() ? Number(this.vatValue()) || 0 : 0,
  );
  protected get lines(): FormArray<ReceiptLine> {
    return this.form.controls.lines;
  }
  /**
   * A line's total in the document's currency, as the API works it: the unit cost rounded to the
   * currency's minor units, times the quantity, rounded again (half-up, USD 2 decimals, UGX none).
   */
  protected lineTotal(line: ReceiptLine): number {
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
  /** What is being received: lines with a quantity, and their units. */
  protected readonly counted = computed(() => {
    this.version();
    const received = this.lines.controls.filter((l) => Number(l.value.quantity) > 0);
    return {
      items: new Set(received.map((l) => l.value.productUid)).size,
      units: received.reduce((sum, l) => sum + Number(l.value.quantity), 0),
    };
  });
  protected readonly baseTotal = computed(() =>
    convertMoney(this.total(), this.rate(), this.base()),
  );
  /** Leaving with a receipt half typed asks first (UX-4). */
  private readonly unsaved = guardUnsavedWork<ReceiptDraft>(
    () =>
      this.form.dirty ||
      (!this.order() && (this.lines.length > 0 || !!this.form.controls.supplierUid.value)),
    {
      // Kept over a forced sign-out and offered back after the next sign-in (Batch 8 leftover).
      id: () => `purchasing.receipt.${this.po() ?? 'new'}`,
      save: () => ({
        value: this.form.getRawValue(),
        currency: this.currency(),
        rate: this.rate(),
        supplier: this.order()?.supplierName ?? this.pickedSupplier(),
      }),
      restore: (draft) => this.restoreDraft(draft),
    },
  );

  /** Puts a kept draft back: its lines (as typed), supplier, currency and rate. */
  private async restoreDraft(draft: ReceiptDraft): Promise<void> {
    const orderUid = draft.value.purchaseOrderUid;
    if (orderUid) {
      const order = await this.api.get<PurchaseOrder>(`/purchase-orders/${orderUid}`);
      this.order.set(order);
      this.showOrder();
    } else {
      this.chosenSource.set('direct');
    }
    this.lines.clear();
    for (const l of draft.value.lines ?? []) {
      const line = this.line(
        l.productUid,
        l.productName,
        l.sku,
        l.quantity,
        l.unitCost,
        l.tracking,
      );
      line.patchValue(l);
      this.lines.push(line);
    }
    const { lines: _lines, ...rest } = draft.value;
    this.form.patchValue(rest);
    if (draft.currency) this.currency.set(draft.currency);
    this.rate.set(draft.rate || 1);
    if (draft.supplier && !this.order()) {
      this.pickedSupplier.set(draft.supplier);
      const supplier = draft.supplier;
      this.afterRender(() => this.supplierLookup()?.setText(supplier));
    }
    this.form.markAsDirty();
    this.touch();
  }
  protected readonly supplierName = (s: Supplier) => s.name;
  protected readonly productName = (p: Product) => p.name;
  protected readonly productDetail = (p: Product) =>
    [p.genericName, p.sku].filter(Boolean).join(' · ');
  protected readonly orderName = (o: PurchaseOrder) => `${o.number} · ${o.supplierName}`;
  protected readonly orderDetail = (o: PurchaseOrder) =>
    [
      formatDate(o.createdAt),
      this.translations.t('purchasing.itemsCount', { count: o.lines.length }),
      this.translations.t(`enum.${o.status}`),
    ].join(' · ');

  async ngOnInit(): Promise<void> {
    const uid = this.po();
    if (!uid) {
      await this.unsaved.offerDraft();
      return;
    }
    // A draft kept for this order brings the order with it.
    if (!(await this.unsaved.offerDraft())) {
      await this.loadOrder(uid);
    }
  }

  /** Reads the order afresh (what is left on it may have changed) and lists what is outstanding. */
  private async loadOrder(uid: string): Promise<void> {
    const mine = ++this.loading;
    const order = await this.api.get<PurchaseOrder>(`/purchase-orders/${uid}`);
    const outstanding = order.lines.filter((line) => line.quantity > line.receivedQuantity);
    const products = await Promise.all(
      outstanding.map((line) =>
        this.api
          .get<Product>(`/products/${line.productUid}`, undefined, { noBranch: true, silent: true })
          .catch(() => null),
      ),
    );
    if (mine !== this.loading) {
      return; // Another order was chosen meanwhile.
    }
    this.resetLines();
    this.order.set(order);
    this.currency.set(order.currency ?? this.base());
    this.rate.set(order.exchangeRate ?? 1);
    this.form.patchValue({ purchaseOrderUid: order.uid, supplierUid: order.supplierUid });
    outstanding.forEach((line, i) =>
      this.lines.push(
        this.line(
          line.productUid,
          line.productName,
          products[i]?.sku ?? '',
          null,
          line.unitCost,
          products[i]?.trackingMode ?? defaultTracking(products[i]?.productType),
          true,
        ),
      ),
    );
    this.showOrder();
    this.touch();
  }

  /** Shows the order in the box, once the box is there. */
  private showOrder(): void {
    this.afterRender(() => {
      const order = this.order();
      this.orderLookup()?.setText(order ? this.orderName(order) : '');
    });
  }

  private afterRender(run: () => void): void {
    afterNextRender(run, { injector: this.injector });
  }

  private resetLines(): void {
    this.lines.clear();
    this.lines.markAsPristine();
    this.order.set(null);
    this.pickedSupplier.set(null);
    this.form.patchValue({ purchaseOrderUid: '', supplierUid: '' });
    this.currency.set(this.base());
    this.rate.set(1);
    this.touch();
  }

  /** Lines already typed on are not thrown away without asking. */
  private async mayDiscard(): Promise<boolean> {
    if (!this.lines.dirty) {
      return true;
    }
    return this.confirm.ask({
      icon: 'warning',
      title: this.translations.t('purchasing.discard.title'),
      text: this.translations.t('purchasing.discard.text'),
      confirmText: this.translations.t('purchasing.discard.ok'),
      focus: 'cancel',
    });
  }

  protected async chooseOrder(order: PurchaseOrder | null): Promise<void> {
    if (order && order.uid === this.order()?.uid) {
      return;
    }
    if (!(await this.mayDiscard())) {
      this.showOrder();
      return;
    }
    if (!order) {
      this.loading++;
      this.resetLines();
      return;
    }
    try {
      await this.loadOrder(order.uid);
    } catch {
      // The API layer has said why; the box goes back to the order on the page, if any.
      this.showOrder();
    }
  }

  protected async switchTo(source: Source): Promise<void> {
    if (source === this.source() || !(await this.mayDiscard())) {
      return;
    }
    this.loading++;
    this.resetLines();
    this.chosenSource.set(source);
  }

  private line(
    productUid: string,
    productName: string,
    sku: string,
    quantity: number | null,
    unitCost: number,
    tracking: TrackingMode = 'BATCH_EXPIRY',
    ordered = !!this.order(),
  ): ReceiptLine {
    const batched = tracking === 'BATCH_EXPIRY' || tracking === 'BATCH';
    const line: ReceiptLine = this.fb.group({
      productUid: [productUid, Validators.required],
      productName: [productName],
      sku: [sku],
      tracking: [tracking],
      batchNumber: ['', batched ? neededWhenReceived : []],
      expiryDate: ['', tracking === 'BATCH_EXPIRY' ? neededWhenReceived : []],
      serials: ['', tracking === 'SERIAL' ? neededWhenReceived : []],
      quantity: this.fb.control<number | null>(
        quantity,
        ordered
          ? [neededWhenStarted, Validators.min(0), Validators.pattern(/^\d+$/)]
          : [Validators.required, Validators.min(1), Validators.pattern(/^\d+$/)],
      ),
      unitCost: [unitCost, [Validators.required, Validators.min(0)]],
    });
    // Each of them decides whether the others are needed.
    const { batchNumber, expiryDate, serials, quantity: count } = line.controls;
    count.valueChanges.subscribe(() => {
      for (const control of [batchNumber, expiryDate, serials]) {
        control.updateValueAndValidity({ emitEvent: false });
      }
    });
    for (const control of [batchNumber, expiryDate, serials]) {
      control.valueChanges.subscribe(() => count.updateValueAndValidity({ emitEvent: false }));
    }
    return line;
  }

  /** The order's line for this product (an order names each product once). */
  protected orderLine(line: ReceiptLine): PurchaseOrderLine | undefined {
    return this.order()?.lines.find((l) => l.productUid === line.value.productUid);
  }

  protected outstanding(line: ReceiptLine): number {
    const ordered = this.orderLine(line);
    return ordered ? Math.max(0, ordered.quantity - ordered.receivedQuantity) : 0;
  }

  /** The product's lines on the receipt: several when it came in several batches. */
  private sameProduct(line: ReceiptLine): ReceiptLine[] {
    return this.lines.controls.filter((l) => l.value.productUid === line.value.productUid);
  }

  /** How many more than what is left on the order, over all the product's batches. */
  protected overBy(line: ReceiptLine): number {
    if (!this.order() || !(Number(line.value.quantity) > 0)) {
      return 0;
    }
    const typed = this.sameProduct(line).reduce((sum, l) => sum + Number(l.value.quantity ?? 0), 0);
    return Math.max(0, typed - this.outstanding(line));
  }

  /** An ordered item stays listed (0 means it did not arrive); its extra batches may go. */
  protected removable(line: ReceiptLine): boolean {
    return !this.order() || this.sameProduct(line).length > 1;
  }

  /** The name of a cell's control: "Quantity — Paracetamol 500mg". */
  protected cell(key: string, line: ReceiptLine): string {
    return `${this.translations.t(key)} — ${line.value.productName}`;
  }

  /** Fills each quantity not typed yet with what is left; serial numbers must be scanned. */
  protected receiveAll(): void {
    for (const line of this.lines.controls) {
      if (line.value.quantity !== null || line.value.tracking === 'SERIAL') {
        continue;
      }
      const typed = this.sameProduct(line).reduce(
        (sum, l) => sum + Number(l.value.quantity ?? 0),
        0,
      );
      const left = this.outstanding(line) - typed;
      if (left > 0) {
        line.controls.quantity.setValue(left);
      }
    }
    this.lines.markAsDirty();
    this.touch();
  }

  /** Another line for the same product: the delivery holds it in more than one batch. */
  protected splitBatch(index: number): void {
    const from = this.lines.at(index).getRawValue();
    this.lines.insert(
      index + 1,
      this.line(
        from.productUid,
        from.productName,
        from.sku,
        this.order() ? null : 1,
        from.unitCost,
        from.tracking,
      ),
    );
    this.lines.markAsDirty();
    this.touch();
    this.afterRender(() =>
      this.host.nativeElement
        .querySelectorAll<HTMLInputElement>('input.batch')
        [
          this.lines.controls.slice(0, index + 1).filter((l) => l.value.tracking !== 'QUANTITY')
            .length
        ]?.focus(),
    );
  }

  protected trackingLabel(mode: TrackingMode | undefined): string {
    const label = TRACKING_MODES.find((m) => m.code === mode)?.label ?? '';
    return this.translations.t(`ui.tracking.${mode}`, undefined, label);
  }

  protected serialCount(line: ReceiptLine): number {
    return parseSerials(line.controls.serials.value).length;
  }

  /** The quantity of a SERIAL line is the number of serial numbers entered. */
  protected syncSerials(line: ReceiptLine): void {
    line.controls.quantity.setValue(this.serialCount(line) || (this.order() ? null : 1));
    this.touch();
  }

  protected err(name: string): string | null {
    return controlError(this.form.get(name));
  }

  protected touch(): void {
    this.version.update((v) => v + 1);
  }

  protected addProduct(product: Product | null): void {
    if (product) {
      this.lines.push(
        this.line(
          product.uid,
          product.name,
          product.sku ?? '',
          1,
          product.costPrice,
          product.trackingMode ?? defaultTracking(product.productType),
        ),
      );
      this.touch();
    }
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
      this.toasts.error(this.translations.t('toast.completeLines'));
      return;
    }
    if (!this.lines.length) {
      this.toasts.error(this.translations.t('toast.addItem'));
      return;
    }
    const value = this.form.getRawValue();
    // The lines that arrived, with their place on the page: a refusal names the place sent.
    const sent = value.lines
      .map((line, index) => ({ ...line, index }))
      .filter((line) => Number(line.quantity) > 0);
    if (!sent.length) {
      this.toasts.error(this.translations.t('purchasing.noneReceived'));
      return;
    }
    if (this.lines.controls.some((line) => this.overBy(line) > 0)) {
      this.toasts.error(this.translations.t('purchasing.tooMany'));
      return;
    }
    const missing = new Set(value.lines.map((l) => l.productUid));
    sent.forEach((l) => missing.delete(l.productUid));
    // Receiving adds stock and what the pharmacy owes at once: it is confirmed with its figures
    // (UX-12).
    const t = (key: string, params?: Record<string, string | number>) =>
      this.translations.t(key, params);
    const units = sent.reduce((sum, l) => sum + (Number(l.quantity) || 0), 0);
    const supplier = this.order()?.supplierName ?? this.pickedSupplier();
    const sure = await this.confirm.ask({
      title: t('ux.confirm.receipt.title'),
      text: t('ux.confirm.receipt.text'),
      icon: 'question',
      confirmText: t('ux.confirm.receipt.ok'),
      details: [
        ...(supplier ? [{ label: t('ux.confirm.supplier'), value: supplier }] : []),
        {
          label: t('ux.confirm.items'),
          value: t('pos.linesAndUnits', { lines: sent.length, units }),
        },
        ...(missing.size
          ? [
              {
                label: t('purchasing.notArrived'),
                value: t('purchasing.itemsCount', { count: missing.size }),
              },
            ]
          : []),
        { label: t('ux.confirm.total'), value: formatMoney(this.total(), this.currency()) },
        ...(this.vat() > 0
          ? [{ label: t('ux.confirm.vat'), value: formatMoney(this.vat(), this.currency()) }]
          : []),
      ],
    });
    if (!sure || this.busy()) {
      return;
    }
    this.busy.set(true);
    try {
      const receipt = await this.api.post<GoodsReceipt>(
        '/goods-receipts',
        {
          purchaseOrderUid: value.purchaseOrderUid || null,
          supplierUid: value.supplierUid,
          supplierInvoiceNumber: value.supplierInvoiceNumber || null,
          note: value.note || null,
          lines: sent.map(
            ({ productUid, tracking, batchNumber, expiryDate, serials, quantity, unitCost }) => ({
              productUid,
              batchNumber: tracking === 'QUANTITY' ? null : batchNumber.trim() || null,
              expiryDate: tracking === 'BATCH_EXPIRY' ? expiryDate || null : null,
              quantity: Number(quantity),
              unitCost,
              serialNumbers: tracking === 'SERIAL' ? parseSerials(serials) : null,
            }),
          ),
          currency: this.currency() || this.base(),
          exchangeRate: this.currency() === this.base() ? null : this.rate(),
          vatAmount: this.vat() > 0 ? this.vat() : null,
        },
        { silent: true },
      );
      this.toasts.success(this.translations.t('toast.receiptRecorded', { number: receipt.number }));
      this.unsaved.done();
      await this.router.navigate(['/purchasing/receipts', receipt.uid]);
    } catch (failure) {
      const onField = applyApiError(
        {
          get: (path) =>
            this.form.get(
              path.replace(/^lines\.(\d+)/, (_, n: string) => `lines.${sent[+n]?.index ?? n}`),
            ),
        },
        failure,
      );
      // A batch whose average cost would not be exact (receipt_cost_not_exact) is shown on its
      // batch number, which may be far down a long receipt: said in a toast as well.
      if (!onField || ApiError.from(failure).reason === 'receipt_cost_not_exact') {
        this.toasts.error((failure as Error).message);
      }
    } finally {
      this.busy.set(false);
    }
  }
}
