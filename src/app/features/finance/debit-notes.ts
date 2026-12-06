import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ValidationErrors, Validators } from '@angular/forms';
import { ApiError } from '../../core/api/api-error';
import { Api } from '../../core/api/api.service';
import {
  GoodsReceipt,
  Sale,
  SaleDebitNote,
  SupplierDebitNote,
  TAX_CATEGORIES,
} from '../../core/api/models';
import { loaded } from '../../core/data/data';
import { formatMoney, roundMoney } from '../../core/format/format';
import { SettingsStore } from '../../core/format/settings.store';
import { Translations } from '../../core/i18n/translations.store';
import { SessionStore } from '../../core/session/session.store';
import { SHARED } from '../../core/shared';
import { applyApiError, controlError, validate } from '../../core/ui/forms';
import { ToastService } from '../../core/ui/toast.service';

/** Spaces only are no answer: `required` with the API's trim. */
export function notBlank(control: AbstractControl): ValidationErrors | null {
  const value = control.value;
  return typeof value === 'string' && value.length > 0 && !value.trim() ? { required: true } : null;
}

/** The most VAT a supplier's debit note may carry, in percent of its net (Checks.MAX_VAT_RATE_PERCENT). */
export const MAX_VAT_RATE_PERCENT = 25;

/**
 * Puts a debit note's refusal where it belongs: on the field it names (the amount for
 * `credit_limit_exceeded` and `invalid_amount_precision`, the VAT for `invalid_vat_amount`, the
 * supplier's reference for `supplier_reference_required` and `duplicate_debit_note`), else as the dialog's notice
 * (`debit_note_on_returned_sale`, `account_on_hold`, an approval not given). Returns the notice.
 */
export function debitNoteProblem(
  form: Parameters<typeof applyApiError>[0],
  failure: unknown,
): string | null {
  if (applyApiError(form, failure)) {
    return null;
  }
  return ApiError.from(failure).message;
}

/**
 * A sale's debit notes (web#76, QA-WEB-1): what was charged to the customer after the invoice, and
 * the form to issue one. The API charges the customer's account in the same step, so a note must
 * fit the credit limit (`credit_limit_exceeded`), is refused on a sale returned in full, and above
 * the pharmacy's approval limit a manager approves it (DEBIT_NOTE, asked by the interceptor).
 */
@Component({
  selector: 'app-sale-debit-notes',
  imports: [...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: ':host { display: block; }',
  template: `
    @if (visible()) {
      <div class="card mt" data-testid="sale-debit-notes">
        <div class="card-head">
          <h3>{{ 'debitNote.title' | t }}</h3>
          @if (canIssue()) {
            <button class="btn sm" type="button" data-testid="debit-note-open" (click)="openForm()">
              <app-icon name="plus" [size]="14" /> {{ 'debitNote.issue' | t }}
            </button>
          }
        </div>
        @if (blockedReason(); as why) {
          <p class="card-pad muted small" data-testid="debit-note-blocked">{{ why | t }}</p>
        }
        <div class="table-wrap">
          <table class="table compact">
            <thead>
              <tr>
                <th>{{ 'debitNote.number' | t }}</th>
                <th>{{ 'debitNote.date' | t }}</th>
                <th>{{ 'debitNote.reason' | t }}</th>
                <th>{{ 'debitNote.taxCategory' | t }}</th>
                <th class="right">{{ 'debitNote.net' | t }}</th>
                <th class="right">{{ 'debitNote.vat' | t }}</th>
                <th class="right">{{ 'debitNote.total' | t }}</th>
              </tr>
            </thead>
            <tbody>
              @for (n of notes.value() ?? []; track n.uid) {
                <tr>
                  <td class="mono strong">{{ n.number }}</td>
                  <td class="muted">{{ n.createdAt | when }}</td>
                  <td style="white-space:normal">{{ n.reason }}</td>
                  <td>{{ 'enum.' + n.taxCategory | t }}</td>
                  <td class="right">{{ n.net | money }}</td>
                  <td class="right">{{ n.tax | money }}</td>
                  <td class="right strong">{{ n.total | money }}</td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="7">
                    <app-empty [for]="notes" icon="file" [title]="'debitNote.none' | t" />
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>

      <app-modal [open]="open()" [title]="'debitNote.issueTitle' | t" (closed)="open.set(false)">
        <form class="form-grid" [formGroup]="form" (ngSubmit)="issue()">
          <p class="muted full">
            {{ 'debitNote.saleHint' | t: { customer: sale().customerName ?? '' } }}
          </p>
          <app-field [label]="'debitNote.net' | t" [error]="err('netAmount')" [required]="true">
            <input
              class="input"
              type="number"
              min="0.01"
              step="0.01"
              formControlName="netAmount"
              data-testid="debit-note-net"
            />
          </app-field>
          <app-field [label]="'debitNote.taxCategory' | t" [error]="err('taxCategory')">
            <select class="select" formControlName="taxCategory">
              @for (c of categories; track c) {
                <option [value]="c">{{ 'enum.' + c | t }}</option>
              }
            </select>
          </app-field>
          <app-field
            class="full"
            [label]="'debitNote.reason' | t"
            [error]="err('reason')"
            [required]="true"
          >
            <textarea
              class="input"
              formControlName="reason"
              maxlength="500"
              data-testid="debit-note-reason"
              [placeholder]="'debitNote.saleReasonHint' | t"
            ></textarea>
          </app-field>
          @if (estimate(); as e) {
            <p class="full muted small" data-testid="debit-note-estimate">
              {{ 'debitNote.estimate' | t: e }}
            </p>
          }
          @if (problem(); as p) {
            <div class="notice tone-red full" role="alert" data-testid="debit-note-problem">
              {{ p }}
            </div>
          }
        </form>
        <ng-container footer>
          <button class="btn" type="button" (click)="open.set(false)">
            {{ 'common.cancel' | t }}
          </button>
          <button
            class="btn primary"
            type="button"
            [disabled]="busy()"
            data-testid="debit-note-save"
            (click)="issue()"
          >
            {{ 'debitNote.issue' | t }}
          </button>
        </ng-container>
      </app-modal>
    }
  `,
})
export class SaleDebitNotesComponent {
  readonly sale = input.required<Sale>();
  protected readonly session = inject(SessionStore);
  private readonly api = inject(Api);
  private readonly toasts = inject(ToastService);
  private readonly translations = inject(Translations);
  private readonly settings = inject(SettingsStore);
  protected readonly categories = TAX_CATEGORIES;
  protected readonly open = signal(false);
  protected readonly busy = signal(false);
  protected readonly problem = signal<string | null>(null);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    netAmount: [null as number | null, [Validators.required, Validators.min(0.01)]],
    taxCategory: ['STANDARD'],
    reason: ['', [Validators.required, Validators.maxLength(500)]],
  });
  private readonly net = signal(0);
  private readonly category = signal('STANDARD');

  /** Only those who read the books see a sale's debit notes (finance.view). */
  protected readonly visible = computed(() => this.session.can('finance.view'));
  protected readonly notes = loaded<SaleDebitNote[]>(() =>
    this.visible()
      ? { path: `/sales/${this.sale().uid}/debit-notes`, options: { noBranch: true } }
      : null,
  );

  /** Why a note cannot be issued on this sale, or null when it can. */
  protected readonly blockedReason = computed(() => {
    if (!this.session.can('finance.manage')) {
      return null;
    }
    const sale = this.sale();
    if (!sale.customerUid) {
      return 'debitNote.needsCustomer';
    }
    return sale.status === 'RETURNED' ? 'debitNote.returnedSale' : null;
  });
  protected readonly canIssue = computed(
    () => this.session.can('finance.manage') && !this.blockedReason(),
  );

  /** VAT and total as the API works them out (standard rate when registered), for the person. */
  protected readonly estimate = computed(() => {
    const net = this.net();
    if (!(net > 0)) {
      return null;
    }
    const settings = this.settings.settings();
    const currency = this.settings.currency();
    const rate =
      this.category() === 'STANDARD' && settings?.vatRegistered
        ? (settings.defaultTaxRatePercent ?? 0)
        : 0;
    const tax = roundMoney((net * rate) / 100, currency);
    return {
      rate,
      tax: formatMoney(tax, currency),
      total: formatMoney(roundMoney(net + tax, currency), currency),
    };
  });

  constructor() {
    this.form.controls.netAmount.valueChanges.subscribe((v) => this.net.set(Number(v) || 0));
    this.form.controls.taxCategory.valueChanges.subscribe((v) => this.category.set(v));
  }

  protected err(name: string): string | null {
    return controlError(this.form.get(name));
  }

  protected openForm(): void {
    this.form.reset({ netAmount: null, taxCategory: 'STANDARD', reason: '' });
    this.net.set(0);
    this.category.set('STANDARD');
    this.problem.set(null);
    this.open.set(true);
  }

  protected async issue(): Promise<void> {
    if (this.busy() || !validate(this.form)) {
      return;
    }
    const v = this.form.getRawValue();
    this.busy.set(true);
    this.problem.set(null);
    try {
      const note = await this.api.post<SaleDebitNote>(
        `/sales/${this.sale().uid}/debit-notes`,
        { netAmount: Number(v.netAmount), taxCategory: v.taxCategory, reason: v.reason.trim() },
        { silent: true, noBranch: true },
      );
      this.open.set(false);
      this.toasts.success(
        this.translations.t('debitNote.issued', {
          number: note.number,
          total: formatMoney(note.total, this.settings.currency()),
        }),
      );
      await this.notes.reload();
    } catch (failure) {
      this.problem.set(debitNoteProblem(this.form, failure));
    } finally {
      this.busy.set(false);
    }
  }
}

/**
 * A goods receipt's supplier debit notes (web#76): a supplier's extra charge after the invoice,
 * raising what is owed for the receipt with its input VAT. The VAT is at most 25% of the net
 * (`invalid_vat_amount`). The supplier's reference is required (`supplier_reference_required`,
 * owner's decision of 6 Dec 2026) and may be on one note only (`duplicate_debit_note`); both
 * refusals show on that field.
 */
@Component({
  selector: 'app-supplier-debit-notes',
  imports: [...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: ':host { display: block; }',
  template: `
    @if (visible()) {
      <div class="card mt" data-testid="supplier-debit-notes">
        <div class="card-head">
          <h3>{{ 'debitNote.supplierTitle' | t }}</h3>
          @if (canRecord()) {
            <button class="btn sm" type="button" data-testid="debit-note-open" (click)="openForm()">
              <app-icon name="plus" [size]="14" /> {{ 'debitNote.record' | t }}
            </button>
          }
        </div>
        @if (foreign() && session.can('finance.manage')) {
          <p class="card-pad muted small">{{ 'errors.debit_note_base_currency_only' | t }}</p>
        }
        <div class="table-wrap">
          <table class="table compact">
            <thead>
              <tr>
                <th>{{ 'debitNote.number' | t }}</th>
                <th>{{ 'debitNote.date' | t }}</th>
                <th>{{ 'debitNote.supplierReference' | t }}</th>
                <th>{{ 'debitNote.reason' | t }}</th>
                <th class="right">{{ 'debitNote.net' | t }}</th>
                <th class="right">{{ 'debitNote.vat' | t }}</th>
                <th class="right">{{ 'debitNote.total' | t }}</th>
              </tr>
            </thead>
            <tbody>
              @for (n of notes.value() ?? []; track n.uid) {
                <tr>
                  <td class="mono strong">{{ n.number }}</td>
                  <td class="muted">{{ n.createdAt | when }}</td>
                  <td class="mono">{{ n.supplierReference ?? '—' }}</td>
                  <td style="white-space:normal">{{ n.reason }}</td>
                  <td class="right">{{ n.net | money }}</td>
                  <td class="right">{{ n.vat | money }}</td>
                  <td class="right strong">{{ n.total | money }}</td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="7">
                    <app-empty [for]="notes" icon="file" [title]="'debitNote.none' | t" />
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>

      <app-modal [open]="open()" [title]="'debitNote.recordTitle' | t" (closed)="open.set(false)">
        <form class="form-grid" [formGroup]="form" (ngSubmit)="record()">
          <p class="muted full">
            {{ 'debitNote.supplierHint' | t: { supplier: receipt().supplierName } }}
          </p>
          <app-field [label]="'debitNote.net' | t" [error]="err('netAmount')" [required]="true">
            <input
              class="input"
              type="number"
              min="0.01"
              step="0.01"
              formControlName="netAmount"
              data-testid="debit-note-net"
            />
          </app-field>
          <app-field
            [label]="'debitNote.vat' | t"
            [hint]="'debitNote.vatHint' | t: { max: maxVat(), percent: maxRate }"
            [error]="err('vatAmount')"
          >
            <input
              class="input"
              type="number"
              min="0"
              step="0.01"
              formControlName="vatAmount"
              data-testid="debit-note-vat"
            />
          </app-field>
          <app-field
            class="full"
            [label]="'debitNote.supplierReference' | t"
            [hint]="'debitNote.supplierReferenceHint' | t"
            [error]="err('supplierReference')"
            [required]="true"
          >
            <input
              class="input mono"
              formControlName="supplierReference"
              maxlength="64"
              data-testid="debit-note-reference"
            />
          </app-field>
          <app-field
            class="full"
            [label]="'debitNote.reason' | t"
            [error]="err('reason')"
            [required]="true"
          >
            <textarea
              class="input"
              formControlName="reason"
              maxlength="500"
              data-testid="debit-note-reason"
              [placeholder]="'debitNote.supplierReasonHint' | t"
            ></textarea>
          </app-field>
          @if (problem(); as p) {
            <div class="notice tone-red full" role="alert" data-testid="debit-note-problem">
              {{ p }}
            </div>
          }
        </form>
        <ng-container footer>
          <button class="btn" type="button" (click)="open.set(false)">
            {{ 'common.cancel' | t }}
          </button>
          <button
            class="btn primary"
            type="button"
            [disabled]="busy()"
            data-testid="debit-note-save"
            (click)="record()"
          >
            {{ 'debitNote.record' | t }}
          </button>
        </ng-container>
      </app-modal>
    }
  `,
})
export class SupplierDebitNotesComponent {
  readonly receipt = input.required<GoodsReceipt>();
  protected readonly session = inject(SessionStore);
  private readonly api = inject(Api);
  private readonly toasts = inject(ToastService);
  private readonly translations = inject(Translations);
  private readonly settings = inject(SettingsStore);
  protected readonly maxRate = MAX_VAT_RATE_PERCENT;
  protected readonly open = signal(false);
  protected readonly busy = signal(false);
  protected readonly problem = signal<string | null>(null);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    netAmount: [null as number | null, [Validators.required, Validators.min(0.01)]],
    vatAmount: [null as number | null, [Validators.min(0)]],
    // Required (owner's decision of 6 Dec 2026): the number on the supplier's own debit note, so
    // each supplier document is recorded once. Blank is refused: supplier_reference_required.
    supplierReference: ['', [Validators.required, notBlank, Validators.maxLength(64)]],
    reason: ['', [Validators.required, Validators.maxLength(500)]],
  });
  private readonly net = signal(0);

  protected readonly visible = computed(() => this.session.can('finance.view'));
  /** A debit note is recorded in the base currency only (debit_note_base_currency_only). */
  protected readonly foreign = computed(() => {
    const base = this.settings.currency();
    return !!base && this.receipt().currency !== base;
  });
  protected readonly canRecord = computed(
    () => this.session.can('finance.manage') && !this.foreign(),
  );
  protected readonly notes = loaded<SupplierDebitNote[]>(() =>
    this.visible()
      ? { path: `/goods-receipts/${this.receipt().uid}/debit-notes`, options: { noBranch: true } }
      : null,
  );

  /** The most VAT the API takes on this net: round(net × 25%), as the API rounds it. */
  protected readonly maxVat = computed(() => {
    const currency = this.settings.currency();
    return formatMoney(roundMoney((this.net() * MAX_VAT_RATE_PERCENT) / 100, currency), currency);
  });

  constructor() {
    this.form.controls.netAmount.valueChanges.subscribe((v) => this.net.set(Number(v) || 0));
  }

  protected err(name: string): string | null {
    return controlError(this.form.get(name));
  }

  protected openForm(): void {
    this.form.reset({ netAmount: null, vatAmount: null, supplierReference: '', reason: '' });
    this.net.set(0);
    this.problem.set(null);
    this.open.set(true);
  }

  protected async record(): Promise<void> {
    if (this.busy() || !validate(this.form)) {
      return;
    }
    const v = this.form.getRawValue();
    this.busy.set(true);
    this.problem.set(null);
    try {
      const note = await this.api.post<SupplierDebitNote>(
        `/goods-receipts/${this.receipt().uid}/debit-notes`,
        {
          netAmount: Number(v.netAmount),
          vatAmount: v.vatAmount === null || `${v.vatAmount}` === '' ? null : Number(v.vatAmount),
          supplierReference: v.supplierReference.trim(),
          reason: v.reason.trim(),
        },
        { silent: true, noBranch: true },
      );
      this.open.set(false);
      this.toasts.success(
        this.translations.t('debitNote.recorded', {
          number: note.number,
          total: formatMoney(note.total, this.settings.currency()),
        }),
      );
      await this.notes.reload();
    } catch (failure) {
      this.problem.set(debitNoteProblem(this.form, failure));
    } finally {
      this.busy.set(false);
    }
  }
}
