import {
  ChangeDetectionStrategy,
  Component,
  Injectable,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpContext } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { approvalText } from '../i18n/approval-text';
import { TranslatePipe } from '../i18n/t.pipe';
import { Params, Translations } from '../i18n/translations.store';
import { apiUrl } from '../api/api.service';
import { ApiError } from '../api/api-error';
import { NO_BRANCH, SILENT } from '../api/api.interceptor';
import { SettingsStore } from '../format/settings.store';
import { formatMoney } from '../format/format';
import { DialogDirective } from '../ui/dialog';
import { SessionStore } from './session.store';

/** What needs approving: the API's `approval_required` problem members. */
export interface ApprovalRequest {
  action: string;
  amount: number;
  /**
   * The API's `reference` member: what the approval is for (a sale, a voucher, a document). The
   * approval is bound to it, to this branch and to the amount, and covers nothing else
   * (QA-APPR-1).
   */
  reference?: string | null;
  /**
   * The API's `selfApproval` member: the person asking is the pharmacy's owner and nobody else
   * here could approve, so they may approve it themselves with their own password (recorded as a
   * self-approval).
   */
  selfApproval?: boolean;
  /**
   * The branch the refused request was sent for (its `X-Branch-Id`), or null when it named none.
   * The API binds an approval to its branch, so the approval is asked for the same one: a
   * tenant-wide save (price lists, promotions) gets a tenant-wide approval, not the screen's branch.
   */
  branchUid?: string | null;
  /**
   * What the approval covers, in words a manager reads, when it covers several things (an import's
   * medicines and their changes, QA-IMP-2): such as `Morphine 10mg (P00003): CONTROLLED → OTC`. At
   * most 50; `itemCount` counts them all.
   */
  items?: string[] | null;
  itemCount?: number | null;
  /**
   * A manual exchange rate far from the last one (FX_RATE_JUMP, owner's decision of 6 Dec 2026):
   * the problem's `previousRate`, `rate`, `changePercent` and `maxChangePercent`, so the manager
   * sees how far it moves.
   */
  rateJump?: RateJump | null;
}

/** FX_RATE_JUMP's members: the rate in force, the new one, and the change against the most allowed. */
export interface RateJump {
  previousRate: number;
  rate: number;
  changePercent: number;
  maxChangePercent: number;
}

/** The most items the dialog lists; the rest are counted. */
export const ITEMS_SHOWN = 10;

/**
 * Actions whose amount is a percent, not money: a percent off (a deep discount, promotion or price;
 * a price of 0 is 100), or how far a manual exchange rate moves (FX_RATE_JUMP).
 */
const PERCENT_ACTIONS = new Set(['DEEP_DISCOUNT', 'DEEP_PROMOTION', 'DEEP_PRICE', 'FX_RATE_JUMP']);

interface Granted {
  token: string;
  approvedBy: string;
  selfApproved?: boolean;
}

/**
 * A manager's approval on the same screen (segregation of duties; the owner's rules of 23 Nov
 * 2026). Above the pharmacy's approval limit, and always for some actions, the API refuses with 403
 * `approval_required` naming the `action` and `amount`; the interceptor asks here, a manager (never
 * the person asking) types their sign-in and password, `POST /approvals` hands back a single-use
 * approval, and the request is sent again with it as `X-Approval`.
 */
@Injectable({ providedIn: 'root' })
export class ManagerApprovalService {
  private readonly http = inject(HttpClient);

  /** The open request and how to answer it: the approval's token, or null when cancelled. */
  readonly open = signal<{
    request: ApprovalRequest;
    answer: (token: string | null) => void;
  } | null>(null);
  private pending: Promise<string | null> | null = null;

  /** Asks once at a time; another refused request waits for the dialog to close, then asks. */
  async ask(request: ApprovalRequest): Promise<string | null> {
    while (this.pending) {
      await this.pending;
    }
    this.pending = new Promise<string | null>((resolve) =>
      this.open.set({
        request,
        answer: (token) => {
          this.open.set(null);
          this.pending = null;
          resolve(token);
        },
      }),
    );
    return this.pending;
  }

  /**
   * Checks the manager's sign-in, password and, when their account has an authenticator app, its
   * code (QA-AUTH-1); throws the API's refusal (`approver_code_required` asks for the code).
   */
  async approve(
    request: ApprovalRequest,
    login: string,
    password: string,
    code?: string,
  ): Promise<Granted> {
    try {
      return await firstValueFrom(
        this.http.post<Granted>(
          apiUrl('/approvals'),
          {
            action: request.action,
            amount: request.amount,
            reference: request.reference ?? null,
            login,
            password,
            ...(code ? { code } : {}),
          },
          // The dialog shows the refusal itself (wrong password, not a manager), not a toast. The
          // approval names the branch the refused request named, and none when it named none.
          request.branchUid === undefined
            ? { context: new HttpContext().set(SILENT, true) }
            : request.branchUid
              ? {
                  context: new HttpContext().set(SILENT, true),
                  headers: { 'X-Branch-Id': request.branchUid },
                }
              : { context: new HttpContext().set(SILENT, true).set(NO_BRANCH, true) },
        ),
      );
    } catch (failure) {
      throw ApiError.from(failure);
    }
  }
}

@Component({
  selector: 'app-manager-approval',
  imports: [FormsModule, TranslatePipe, DialogDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (service.open(); as open) {
      <div class="backdrop" (click)="cancel()">
        <form
          class="popup"
          role="dialog"
          appDialog
          appDialogFocus="#manager-approval-login"
          (dialogEscape)="cancel()"
          aria-labelledby="manager-approval-title"
          aria-describedby="manager-approval-text"
          data-testid="manager-approval"
          (click)="$event.stopPropagation()"
          (ngSubmit)="submit()"
          autocomplete="off"
        >
          <h2 id="manager-approval-title">{{ 'approval.title' | t }}</h2>
          <p id="manager-approval-text">
            @if (open.request.selfApproval) {
              {{ 'approval.selfText' | t: { action: actionLabel() } }}
            } @else {
              {{ 'approval.text' | t: { action: actionLabel() } }}
            }
          </p>
          @if (amountLabel(); as amount) {
            <p class="amount" data-testid="approval-amount">
              {{ 'approval.amount' | t }}: <b>{{ amount }}</b>
            </p>
          }
          @if (open.request.rateJump; as jump) {
            <p class="amount" data-testid="approval-rate-jump">
              {{
                'approval.rateJump'
                  | t
                    : {
                        previousRate: number(jump.previousRate),
                        rate: number(jump.rate),
                        changePercent: number(jump.changePercent),
                        maxChangePercent: number(jump.maxChangePercent),
                      }
              }}
            </p>
          }
          @if (shownItems().length || open.request.reference) {
            <div class="what" data-testid="approval-what">
              <span class="what-label">{{ 'approval.what' | t }}</span>
              @if (shownItems().length) {
                <ul data-testid="approval-items">
                  @for (item of shownItems(); track $index) {
                    <li>{{ item }}</li>
                  }
                  @if (moreItems() > 0) {
                    <li class="more">{{ 'approval.more' | t: { count: moreItems() } }}</li>
                  }
                </ul>
                @if (open.request.reference) {
                  <span class="reference" data-testid="approval-reference">
                    {{ 'approval.reference' | t }}: {{ referenceText() }}
                  </span>
                }
              } @else {
                <b class="subject" data-testid="approval-reference">{{ referenceText() }}</b>
              }
            </div>
          }
          <div class="field">
            <label for="manager-approval-login">{{ 'approval.login' | t }}</label>
            <input
              id="manager-approval-login"
              name="login"
              class="input"
              autocomplete="off"
              autocapitalize="none"
              spellcheck="false"
              [(ngModel)]="loginValue"
              required
            />
          </div>
          <div class="field">
            <label for="manager-approval-password">{{ 'approval.password' | t }}</label>
            <input
              id="manager-approval-password"
              name="password"
              class="input"
              type="password"
              autocomplete="off"
              [(ngModel)]="passwordValue"
              [attr.aria-invalid]="error() ? 'true' : null"
              aria-describedby="manager-approval-error"
              required
            />
          </div>
          @if (codeNeeded()) {
            <div class="field">
              <label for="manager-approval-code">{{ 'approval.code' | t }}</label>
              <input
                id="manager-approval-code"
                name="code"
                class="input"
                inputmode="numeric"
                autocomplete="one-time-code"
                maxlength="12"
                data-testid="approval-code"
                [(ngModel)]="codeValue"
                required
              />
            </div>
          }
          <p class="hint" data-testid="approval-hint">
            {{ (open.request.selfApproval ? 'approval.selfHint' : 'approval.hint') | t }}
          </p>
          <p id="manager-approval-error" class="error" role="alert">{{ error() }}</p>
          <div class="actions">
            <button type="button" class="btn ghost" (click)="cancel()">
              {{ 'common.cancel' | t }}
            </button>
            <button
              type="submit"
              class="btn primary"
              [disabled]="busy() || !loginValue || !passwordValue || (codeNeeded() && !codeValue)"
            >
              {{ 'approval.approve' | t }}
            </button>
          </div>
        </form>
      </div>
    }
  `,
  styles: `
    .backdrop {
      position: fixed;
      inset: 0;
      z-index: 310;
      display: grid;
      place-items: center;
      padding: 16px;
      background: rgba(15, 23, 42, 0.45);
    }
    .popup {
      width: min(420px, 100%);
      padding: 24px;
      border-radius: 14px;
      background: var(--surface);
      color: var(--text);
      box-shadow: var(--shadow-lg);
    }
    h2 {
      margin: 0 0 6px;
      font-size: 1.15rem;
    }
    p {
      margin: 0 0 14px;
      color: var(--muted);
    }
    .amount {
      color: var(--text);
    }
    .what {
      display: grid;
      gap: 4px;
      margin: 0 0 14px;
      padding: 10px 12px;
      border-radius: 10px;
      background: var(--surface-2, rgba(15, 23, 42, 0.04));
      color: var(--text);
      font-size: 0.92rem;
      max-height: 220px;
      overflow: auto;
    }
    .what-label {
      color: var(--muted);
      font-size: 0.8rem;
    }
    .what ul {
      margin: 0;
      padding-left: 18px;
    }
    .what .more {
      color: var(--muted);
      list-style: none;
      margin-left: -18px;
    }
    .reference {
      color: var(--muted);
      font-size: 0.78rem;
      word-break: break-all;
    }
    .subject {
      overflow-wrap: anywhere;
    }
    .hint {
      font-size: 0.85rem;
      margin-bottom: 6px;
    }
    .field {
      display: grid;
      gap: 6px;
      margin-bottom: 12px;
    }
    .error {
      min-height: 1.2em;
      margin: 0 0 8px;
      color: var(--red);
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
  `,
})
export class ManagerApprovalComponent {
  protected readonly service = inject(ManagerApprovalService);
  private readonly translations = inject(Translations);
  private readonly settings = inject(SettingsStore);
  private readonly session = inject(SessionStore);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  /** The approver's account has an authenticator app: its code is asked for too (QA-AUTH-1). */
  protected readonly codeNeeded = signal(false);
  protected loginValue = '';
  protected passwordValue = '';
  protected codeValue = '';

  protected readonly actionLabel = computed(() => {
    const action = this.service.open()?.request.action ?? '';
    return this.translations.t(
      `approval.action.${action}`,
      undefined,
      action.toLowerCase().replace(/_/g, ' '),
    );
  });

  /**
   * What the approval covers, the first {@link ITEMS_SHOWN} of them, in the user's language: the
   * API words them in English around the medicines' names (QA-I18N-2).
   */
  protected readonly shownItems = computed(() => {
    const lang = this.translations.lang();
    const t = this.tr;
    return (this.service.open()?.request.items ?? [])
      .slice(0, ITEMS_SHOWN)
      .map((item) => approvalText(item, lang, t));
  });

  /** The reference as shown; the approval is still asked for the API's own text. */
  protected readonly referenceText = computed(() =>
    approvalText(this.service.open()?.request.reference ?? '', this.translations.lang(), this.tr),
  );

  private readonly tr = (key: string, params?: Params, fallback?: string) =>
    this.translations.t(key, params, fallback);

  /** A rate or percent in the language's digits, up to 6 decimals (a rate such as 0.000385). */
  protected number(value: number): string {
    return Number(value).toLocaleString(this.translations.locale(), {
      maximumFractionDigits: 6,
    });
  }

  /** How many it covers beyond those listed (the API lists at most 50 and counts them all). */
  protected readonly moreItems = computed(() => {
    const request = this.service.open()?.request;
    const total = Math.max(request?.itemCount ?? 0, request?.items?.length ?? 0);
    return Math.max(total - this.shownItems().length, 0);
  });

  protected readonly amountLabel = computed(() => {
    const request = this.service.open()?.request;
    const amount = request?.amount ?? 0;
    if (amount <= 0) {
      return '';
    }
    // A deep discount or promotion is approved as a percent, the rest as money.
    return PERCENT_ACTIONS.has(request?.action ?? '')
      ? `${amount}%`
      : formatMoney(amount, this.settings.currency());
  });

  constructor() {
    effect(() => {
      const open = this.service.open();
      if (open) {
        // Alone able to approve here: the owner approves with their own sign-in and password.
        this.loginValue = open.request.selfApproval ? this.session.signInName() : '';
        this.passwordValue = '';
        this.codeValue = '';
        this.codeNeeded.set(false);
        this.error.set('');
      }
    });
  }

  protected async submit(): Promise<void> {
    const open = this.service.open();
    if (!open || this.busy() || !this.loginValue || !this.passwordValue) {
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      const granted = await this.service.approve(
        open.request,
        this.loginValue.trim(),
        this.passwordValue,
        this.codeNeeded() ? this.codeValue.trim() : undefined,
      );
      this.close(granted.token);
    } catch (failure) {
      const error = failure as ApiError;
      this.error.set(
        // The approver works at some branches only, and this approval covers every branch
        // (a tenant-wide price or setting, owner's decision of 6 Dec 2026, api#131).
        error.reason === 'all_branches_required'
          ? this.translations.t('approval.allBranchesRequired')
          : this.translations.t(`errors.${error.reason}`, undefined, error.message) ||
              error.message,
      );
      if (error.reason === 'approver_code_required' || error.reason === 'invalid_code') {
        // The password was right: keep it, and ask for the authenticator code.
        this.codeNeeded.set(true);
        this.codeValue = '';
      } else {
        this.passwordValue = '';
      }
    } finally {
      this.busy.set(false);
    }
  }

  protected cancel(): void {
    this.close(null);
  }

  private close(token: string | null): void {
    const open = this.service.open();
    this.loginValue = '';
    this.passwordValue = '';
    this.codeValue = '';
    this.codeNeeded.set(false);
    open?.answer(token);
  }
}
