import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { ApiError } from '../../core/api/api-error';
import { Api } from '../../core/api/api.service';
import { Voucher } from '../../core/api/models';
import { pagedList } from '../../core/data/data';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { Translations } from '../../core/i18n/translations.store';
import { SessionStore } from '../../core/session/session.store';
import { SHARED } from '../../core/shared';
import { ConfirmService } from '../../core/ui/confirm';
import { applyApiError, controlError, validate } from '../../core/ui/forms';
import { ToastService } from '../../core/ui/toast.service';

/** Sales → Vouchers: sell prepaid vouchers and gift cards, and see their balances. */
@Component({
  selector: 'app-vouchers',
  imports: [TranslatePipe, ...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1>{{ 'vouchers.title' | t }}</h1>
          <p class="sub">{{ 'vouchers.sub' | t }}</p>
        </div>
        @if (session.can('sales.voucher') && session.branch()) {
          <div class="actions">
            <button class="btn primary" type="button" (click)="startSale()">
              <app-icon name="plus" [size]="16" /> {{ 'vouchers.sell' | t }}
            </button>
          </div>
        }
      </div>
      <div class="card">
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>{{ 'vouchers.code' | t }}</th>
                <th>{{ 'vouchers.holder' | t }}</th>
                <th class="right">{{ 'vouchers.value' | t }}</th>
                <th class="right">{{ 'vouchers.balance' | t }}</th>
                <th>{{ 'vouchers.expires' | t }}</th>
                <th>{{ 'vouchers.status' | t }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (v of vouchers.items(); track v.uid) {
                <tr>
                  <td class="mono strong">{{ v.code }}</td>
                  <td>{{ v.holderName ?? '—' }}</td>
                  <td class="right">{{ v.initialValue | money }}</td>
                  <td class="right">{{ v.balance | money }}</td>
                  <td>{{ v.expiresOn ?? '—' }}</td>
                  <td>{{ 'vouchers.status.' + v.status | t }}</td>
                  <td class="right">
                    @if (v.status === 'ACTIVE' && session.can('sales.refund')) {
                      <button class="btn sm ghost" type="button" (click)="startVoid(v)">
                        {{ 'vouchers.void' | t }}
                      </button>
                    }
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="7" class="empty">{{ 'vouchers.none' | t }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
      <app-pager [list]="vouchers" />
    </div>

    <app-modal [open]="open()" [title]="'vouchers.sell' | t" (closed)="open.set(false)">
      <div class="form-grid">
        <app-field [label]="'vouchers.value' | t">
          <input class="input" type="number" min="0" step="any" #value />
        </app-field>
        <app-field [label]="'vouchers.paidBy' | t">
          <select class="select" #paidBy>
            @for (m of paidByOptions; track m) {
              <option [value]="m">{{ 'ui.pay.' + m | t: null : m }}</option>
            }
          </select>
        </app-field>
        <app-field [label]="'vouchers.holder' | t">
          <input class="input" #holder />
        </app-field>
        <app-field [label]="'vouchers.expires' | t">
          <input class="input" type="date" #expires />
        </app-field>
        <app-field class="full" [label]="'vouchers.code' | t">
          <input class="input mono" #code [placeholder]="'vouchers.codeAuto' | t" />
        </app-field>
      </div>
      <ng-container footer>
        <button class="btn" type="button" (click)="open.set(false)">
          {{ 'vouchers.cancel' | t }}
        </button>
        <button
          class="btn primary"
          type="button"
          [disabled]="busy()"
          (click)="issue(+value.value, paidBy.value, holder.value, expires.value, code.value)"
        >
          {{ 'vouchers.sell' | t }}
        </button>
      </ng-container>
    </app-modal>

    <!-- The full code comes only in the answer to POST /vouchers: the list shows it masked. -->
    <app-modal [open]="!!issued()" [title]="'vouchers.issuedTitle' | t" (closed)="closeIssued()">
      @if (issued(); as v) {
        <div class="stack">
          <div class="notice tone-amber">
            <app-icon name="alert" /> {{ 'vouchers.codeOnce' | t }}
          </div>
          <div class="secret issued-code" data-testid="issued-code">{{ v.code }}</div>
          <p class="muted">
            {{ 'vouchers.value' | t }}:
            <b data-testid="issued-value">{{ v.initialValue | money }}</b>
          </p>
        </div>
      }
      <ng-container footer>
        <button class="btn" type="button" (click)="closeIssued()">
          {{ 'vouchers.done' | t }}
        </button>
        <button class="btn primary" type="button" (click)="copyIssued()">
          <app-icon name="copy" [size]="16" /> {{ 'admin.copy' | t }}
        </button>
      </ng-container>
    </app-modal>

    <app-modal
      [open]="!!voiding()"
      [title]="'vouchers.confirmVoid' | t: { code: voiding()?.code ?? '' }"
      (closed)="voiding.set(null)"
    >
      <form class="stack" [formGroup]="voidForm" (ngSubmit)="voidVoucher()">
        <app-field [label]="'vouchers.voidReason' | t" [error]="voidError()">
          <textarea
            class="input"
            formControlName="reason"
            maxlength="500"
            [placeholder]="'vouchers.voidReasonHint' | t"
          ></textarea>
        </app-field>
        @if (voidProblem(); as p) {
          <div class="notice tone-red" role="alert">{{ p }}</div>
        }
      </form>
      <ng-container footer>
        <button class="btn" type="button" (click)="voiding.set(null)">
          {{ 'vouchers.cancel' | t }}
        </button>
        <button class="btn danger" type="button" [disabled]="busy()" (click)="voidVoucher()">
          {{ 'vouchers.void' | t }}
        </button>
      </ng-container>
    </app-modal>
  `,
  styles: `
    .issued-code {
      font-size: 24px;
      font-weight: 600;
      letter-spacing: 0.08em;
      text-align: center;
    }
  `,
})
export default class VouchersPage {
  protected readonly session = inject(SessionStore);
  private readonly api = inject(Api);
  private readonly toasts = inject(ToastService);
  private readonly translations = inject(Translations);
  private readonly confirm = inject(ConfirmService);
  protected readonly paidByOptions = ['CASH', 'MOBILE_MONEY', 'CARD', 'BANK_TRANSFER'];
  protected readonly open = signal(false);
  protected readonly busy = signal(false);
  /** The voucher just sold, from the POST answer: the only one that carries the full code. */
  protected readonly issued = signal<Voucher | null>(null);
  /** Whether the code just sold was copied: closing before that asks first (QA-UI-4). */
  private readonly issuedCopied = signal(false);
  /**
   * One Idempotency-Key per sale of a voucher, made when the form opens: a second click, or the
   * request sent again, is the same sale to the API, so it is recorded once (QA-UI-3).
   */
  private saleKey = crypto.randomUUID();
  /** The voucher being voided: the API wants a reason (QA-FIN-2). */
  protected readonly voiding = signal<Voucher | null>(null);
  /** A refusal of the void that names no field, shown in the dialog. */
  protected readonly voidProblem = signal<string | null>(null);
  protected readonly voidForm = inject(FormBuilder).nonNullable.group({
    reason: ['', [Validators.required, Validators.maxLength(500)]],
  });
  protected readonly vouchers = pagedList<Voucher>(() => ({ path: '/vouchers' }));

  protected async issue(
    value: number,
    paidBy: string,
    holderName: string,
    expiresOn: string,
    code: string,
  ): Promise<void> {
    // A second click lands before the button is disabled: it must not sell a second voucher.
    if (this.busy()) {
      return;
    }
    if (!(value > 0)) {
      this.toasts.error(this.translations.t('vouchers.valueNeeded'));
      return;
    }
    this.busy.set(true);
    try {
      const v = await this.api.post<Voucher>(
        '/vouchers',
        {
          value,
          paidBy,
          holderName: holderName || null,
          expiresOn: expiresOn || null,
          code: code || null,
        },
        { headers: { 'Idempotency-Key': this.saleKey } },
      );
      this.open.set(false);
      this.saleKey = crypto.randomUUID();
      this.issuedCopied.set(false);
      this.issued.set(v);
      void this.vouchers.reload();
    } finally {
      this.busy.set(false);
    }
  }

  protected async copyIssued(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.issued()?.code ?? '');
      this.issuedCopied.set(true);
      this.toasts.success(this.translations.t('vouchers.codeCopied'));
    } catch {
      this.toasts.error(this.translations.t('toast.copyFailed'));
    }
  }

  /** Opens the sale form with a new Idempotency-Key for this sale. */
  protected startSale(): void {
    this.saleKey = crypto.randomUUID();
    this.open.set(true);
  }

  /**
   * Closes the sold code's dialog. The code is never shown again, so closing it (Done, ×, Escape, a
   * click beside it) before it was copied asks first (QA-UI-4).
   */
  protected async closeIssued(): Promise<void> {
    if (!this.issuedCopied()) {
      const close = await this.confirm.ask({
        icon: 'warning',
        title: this.translations.t('vouchers.closeUncopied.title'),
        text: this.translations.t('vouchers.closeUncopied.text'),
        confirmText: this.translations.t('vouchers.closeUncopied.ok'),
        cancelText: this.translations.t('vouchers.closeUncopied.keep'),
        focus: 'cancel',
      });
      if (!close) {
        return;
      }
    }
    this.issued.set(null);
  }

  protected startVoid(v: Voucher): void {
    this.voidForm.reset({ reason: '' });
    this.voidProblem.set(null);
    this.voiding.set(v);
  }

  protected voidError(): string | null {
    return controlError(this.voidForm.controls.reason);
  }

  protected async voidVoucher(): Promise<void> {
    const v = this.voiding();
    if (!v || this.busy() || !validate(this.voidForm)) {
      return;
    }
    this.busy.set(true);
    this.voidProblem.set(null);
    try {
      const reason = this.voidForm.getRawValue().reason.trim();
      await this.api.post(`/vouchers/${v.uid}/void`, { reason }, { silent: true });
      this.voiding.set(null);
      this.toasts.success(this.translations.t('till.voucherVoided', { code: v.code }));
      void this.vouchers.reload();
    } catch (failure) {
      if (!applyApiError(this.voidForm, failure)) {
        const error = ApiError.from(failure);
        if (error.reason === 'reason_required') {
          this.voidForm.controls.reason.setErrors({ api: error.message });
          this.voidForm.controls.reason.markAsTouched();
        } else {
          this.voidProblem.set(error.message);
        }
      }
    } finally {
      this.busy.set(false);
    }
  }
}
