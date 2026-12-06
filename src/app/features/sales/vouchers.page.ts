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
                  <td>
                    {{ 'vouchers.status.' + v.status | t }}
                    @if (v.replacedByVoucherUid) {
                      <small class="muted block" data-testid="voucher-replaced-by">{{
                        replacedBy(v)
                      }}</small>
                    }
                    @if (v.replacesVoucherUid) {
                      <small class="muted block" data-testid="voucher-replaces">{{
                        replaces(v)
                      }}</small>
                    }
                  </td>
                  <td class="right">
                    @if (v.status === 'ACTIVE' && session.can('sales.refund')) {
                      <div class="row-actions">
                        <button class="btn sm ghost" type="button" (click)="startVoid(v)">
                          {{ 'vouchers.void' | t }}
                        </button>
                        <button
                          class="btn sm ghost"
                          type="button"
                          data-testid="voucher-reissue"
                          (click)="startReissue(v)"
                        >
                          {{ 'vouchers.reissue' | t }}
                        </button>
                      </div>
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
        <app-field
          class="full"
          [label]="'vouchers.code' | t"
          [hint]="'vouchers.codeRule' | t: { minLength: minCodeLength }"
          [error]="codeError()"
        >
          <input
            class="input mono"
            #code
            data-testid="voucher-code"
            [placeholder]="'vouchers.codeAuto' | t"
            (input)="codeError.set(null)"
          />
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
    <app-modal
      [open]="!!issued()"
      [title]="(reissued() ? 'vouchers.reissuedTitle' : 'vouchers.issuedTitle') | t"
      (closed)="closeIssued()"
    >
      @if (issued(); as v) {
        <div class="stack">
          <div class="notice tone-amber">
            <app-icon name="alert" /> {{ 'vouchers.codeOnce' | t }}
          </div>
          <div class="secret issued-code" data-testid="issued-code">{{ v.code }}</div>
          @if (reissued()) {
            <p class="muted" data-testid="reissued-balance">
              {{ 'vouchers.balance' | t }}: <b>{{ v.balance | money }}</b>
              @if (v.expiresOn) {
                · {{ 'vouchers.expires' | t }}: {{ v.expiresOn | day }}
              }
            </p>
            <p class="muted small">{{ 'vouchers.reissuedOldVoid' | t }}</p>
          } @else {
            <p class="muted">
              {{ 'vouchers.value' | t }}:
              <b data-testid="issued-value">{{ v.initialValue | money }}</b>
            </p>
          }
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

    <!-- A lost voucher: the old code stops working and a new one carries its balance. -->
    <app-modal
      [open]="!!reissuing()"
      [title]="'vouchers.reissueTitle' | t: { code: reissuing()?.code ?? '' }"
      (closed)="reissuing.set(null)"
    >
      <form class="stack" [formGroup]="reissueForm" (ngSubmit)="reissue()">
        <p class="muted">{{ 'vouchers.reissueText' | t }}</p>
        <app-field [label]="'vouchers.reissueReason' | t" [error]="reissueError()">
          <textarea
            class="input"
            formControlName="reason"
            maxlength="500"
            data-testid="reissue-reason"
            [placeholder]="'vouchers.reissueReasonHint' | t"
          ></textarea>
        </app-field>
        @if (reissueProblem(); as p) {
          <div class="notice tone-red" role="alert" data-testid="reissue-problem">{{ p }}</div>
        }
      </form>
      <ng-container footer>
        <button class="btn" type="button" (click)="reissuing.set(null)">
          {{ 'vouchers.cancel' | t }}
        </button>
        <button
          class="btn primary"
          type="button"
          data-testid="reissue-save"
          [disabled]="busy()"
          (click)="reissue()"
        >
          {{ 'vouchers.reissue' | t }}
        </button>
      </ng-container>
    </app-modal>
  `,
  styles: `
    .row-actions {
      display: inline-flex;
      gap: 4px;
    }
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
  /** The fewest letters and digits a chosen code may have (weak_voucher_code, minLength). */
  protected readonly minCodeLength = 8;
  /** Why the chosen code was refused, under the code field. */
  protected readonly codeError = signal<string | null>(null);
  /** The code in the one-time dialog is a reissued voucher's, not a sold one's. */
  protected readonly reissued = signal(false);
  /** The lost voucher being reissued: a reason is required. */
  protected readonly reissuing = signal<Voucher | null>(null);
  protected readonly reissueProblem = signal<string | null>(null);
  protected readonly reissueForm = inject(FormBuilder).nonNullable.group({
    reason: ['', [Validators.required, Validators.maxLength(500)]],
  });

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
    this.codeError.set(null);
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
        { headers: { 'Idempotency-Key': this.saleKey }, silent: true },
      );
      this.open.set(false);
      this.saleKey = crypto.randomUUID();
      this.showCode(v, false);
      void this.vouchers.reload();
    } catch (failure) {
      const error = ApiError.from(failure);
      if (error.reason === 'weak_voucher_code' || error.field === 'code') {
        this.codeError.set(this.weakCodeText(error));
      } else {
        if (error.reason === 'idempotency_key_reused') {
          // The key went with other details (another branch, a changed form): a fresh key makes
          // the next click a new sale of a voucher, not a replay.
          this.saleKey = crypto.randomUUID();
        }
        this.toasts.error(error.message);
      }
    } finally {
      this.busy.set(false);
    }
  }

  /** Why a chosen code is too weak, by the API's rule: too short, one character, or a run. */
  private weakCodeText(error: ApiError): string {
    const rule = String(error.extras['rule'] ?? '');
    const minLength = Number(error.extras['minLength'] ?? this.minCodeLength);
    return rule
      ? this.translations.t(`vouchers.weakCode.${rule}`, { minLength }, error.message)
      : error.message;
  }

  /** Shows a voucher's full code once, sold or reissued: closing it uncopied asks first. */
  private showCode(v: Voucher, reissued: boolean): void {
    this.issuedCopied.set(false);
    this.reissued.set(reissued);
    this.issued.set(v);
  }

  /** "Replaced by ••••AB12": the voucher reissued for this lost one, when it is on this page. */
  protected replacedBy(v: Voucher): string {
    const other = this.vouchers.items().find((x) => x.uid === v.replacedByVoucherUid);
    return other
      ? this.translations.t('vouchers.replacedBy', { code: other.code })
      : this.translations.t('vouchers.replacedByOther');
  }

  /** "Replaces ••••CD34": the lost voucher this one was reissued for. */
  protected replaces(v: Voucher): string {
    const other = this.vouchers.items().find((x) => x.uid === v.replacesVoucherUid);
    return other
      ? this.translations.t('vouchers.replaces', { code: other.code })
      : this.translations.t('vouchers.replacesOther');
  }

  protected startReissue(v: Voucher): void {
    this.reissueForm.reset({ reason: '' });
    this.reissueProblem.set(null);
    this.reissuing.set(v);
  }

  protected reissueError(): string | null {
    return controlError(this.reissueForm.controls.reason);
  }

  /**
   * Reissues a lost voucher (owner's decision of 6 Dec 2026): the old code stops working and a new
   * voucher carries its balance, expiry and holder. Above the approval limit a manager approves
   * it (VOUCHER_REISSUE, through the interceptor). The new code comes once, in this answer.
   */
  protected async reissue(): Promise<void> {
    const v = this.reissuing();
    if (!v || this.busy() || !validate(this.reissueForm)) {
      return;
    }
    this.busy.set(true);
    this.reissueProblem.set(null);
    try {
      const reason = this.reissueForm.getRawValue().reason.trim();
      const fresh = await this.api.post<Voucher>(
        `/vouchers/${v.uid}/reissue`,
        { reason },
        { silent: true },
      );
      this.reissuing.set(null);
      this.showCode(fresh, true);
      void this.vouchers.reload();
    } catch (failure) {
      if (!applyApiError(this.reissueForm, failure)) {
        const error = ApiError.from(failure);
        if (error.reason === 'reason_required') {
          this.reissueForm.controls.reason.setErrors({ api: error.message });
          this.reissueForm.controls.reason.markAsTouched();
        } else {
          this.reissueProblem.set(error.message);
        }
      }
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
    this.codeError.set(null);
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
