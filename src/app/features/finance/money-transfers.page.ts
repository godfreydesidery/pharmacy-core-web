import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { Api } from '../../core/api/api.service';
import { Account, MoneyAccount, MoneyTransfer } from '../../core/api/models';
import { loaded, pagedList } from '../../core/data/data';
import { formatMoney, isoDay } from '../../core/format/format';
import { SettingsStore } from '../../core/format/settings.store';
import { Translations } from '../../core/i18n/translations.store';
import { SHARED } from '../../core/shared';
import { SessionStore } from '../../core/session/session.store';
import { ConfirmService } from '../../core/ui/confirm';
import { applyApiError, controlError, validate } from '../../core/ui/forms';
import { ToastService } from '../../core/ui/toast.service';
import { OverdrawWarningComponent } from './overdraw-warning.component';

/** The pharmacy's money accounts, with their account of the chart and how they are shown. */
const ACCOUNTS: readonly { kind: MoneyAccount; code: string; icon: string; tone: string }[] = [
  { kind: 'CASH', code: '1000', icon: 'cash', tone: 'green' },
  { kind: 'BANK', code: '1010', icon: 'building', tone: 'blue' },
  { kind: 'MOBILE_MONEY', code: '1020', icon: 'phone', tone: 'teal' },
];

/**
 * Bank takings / move money (api#145, the owner's decision of 6 Dec 2026): money moved between the
 * pharmacy's cash (1000), bank (1010) and mobile money (1020), each transfer posted to the books.
 * A transfer that leaves the account it came from below zero is saved; the API's warning is shown
 * as a toast (the API interceptor), and the form warns before it is sent.
 */
@Component({
  selector: 'app-money-transfers',
  imports: [...SHARED, OverdrawWarningComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1>{{ 'moneyTransfer.title' | t }}</h1>
          <p class="sub">{{ 'moneyTransfer.sub' | t }}</p>
        </div>
        <div class="actions">
          @if (session.can('finance.manage')) {
            <button
              class="btn primary"
              type="button"
              data-testid="move-money"
              [disabled]="!session.branch()"
              (click)="openForm()"
              [title]="session.branch() ? '' : ('moneyTransfer.chooseBranch' | t)"
            >
              <app-icon name="transfer" [size]="16" /> {{ 'moneyTransfer.new' | t }}
            </button>
          }
        </div>
      </div>
      <div class="grid kpis mb">
        @for (a of accounts; track a.kind) {
          <app-stat
            [label]="a.code + ' ' + ('moneyTransfer.account.' + a.kind | t)"
            [value]="balanceOf(a.code) | compactMoney"
            [hint]="balanceOf(a.code) | money"
            [icon]="a.icon"
            [tone]="balanceOf(a.code) < 0 ? 'red' : $any(a.tone)"
            [caption]="'moneyTransfer.inBooks' | t"
          />
        }
      </div>
      <div class="card">
        <div class="toolbar">
          <select
            class="select"
            style="width:auto"
            [attr.aria-label]="'moneyTransfer.account' | t"
            (change)="account.set($any($event.target).value)"
          >
            <option value="">{{ 'moneyTransfer.allAccounts' | t }}</option>
            @for (a of accounts; track a.kind) {
              <option [value]="a.kind">{{ 'moneyTransfer.account.' + a.kind | t }}</option>
            }
          </select>
          <input
            class="input"
            style="width:auto"
            type="date"
            (change)="from.set($any($event.target).value)"
            [attr.aria-label]="'finance.from' | t"
          />
          <input
            class="input"
            style="width:auto"
            type="date"
            (change)="to.set($any($event.target).value)"
            [attr.aria-label]="'finance.to' | t"
          />
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>{{ 'moneyTransfer.number' | t }}</th>
                <th>{{ 'moneyTransfer.date' | t }}</th>
                <th>{{ 'moneyTransfer.from' | t }}</th>
                <th>{{ 'moneyTransfer.to' | t }}</th>
                <th class="right">{{ 'moneyTransfer.amount' | t }}</th>
                <th>{{ 'moneyTransfer.reference' | t }}</th>
                <th>{{ 'moneyTransfer.by' | t }}</th>
              </tr>
            </thead>
            <tbody>
              @for (m of list.items(); track m.uid) {
                <tr>
                  <td class="mono">{{ m.number }}</td>
                  <td class="muted">{{ m.transferDate | day }}</td>
                  <td>
                    <span class="muted mono">{{ m.fromAccountCode }}</span>
                    {{ 'moneyTransfer.account.' + m.fromAccount | t }}
                  </td>
                  <td>
                    <span class="muted mono">{{ m.toAccountCode }}</span>
                    {{ 'moneyTransfer.account.' + m.toAccount | t }}
                  </td>
                  <td class="right strong">{{ m.amount | money }}</td>
                  <td style="white-space:normal">{{ m.reference }}</td>
                  <td>{{ m.createdBy ?? '—' }}</td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="7">
                    <app-empty [for]="list" icon="transfer" [title]="'moneyTransfer.none' | t" />
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-pager [list]="list" />
      </div>
    </div>
    <app-modal [open]="open()" [title]="'moneyTransfer.formTitle' | t" (closed)="open.set(false)">
      <form class="form-grid" [formGroup]="form" (ngSubmit)="save()">
        <app-field [label]="'moneyTransfer.from' | t" [error]="err('fromAccount')">
          <select class="select" formControlName="fromAccount" (change)="fromChanged()">
            @for (a of accounts; track a.kind) {
              <option [value]="a.kind">
                {{ a.code }} {{ 'moneyTransfer.account.' + a.kind | t }}
              </option>
            }
          </select>
        </app-field>
        <app-field [label]="'moneyTransfer.to' | t" [error]="err('toAccount')">
          <select class="select" formControlName="toAccount">
            @for (a of accounts; track a.kind) {
              <option [value]="a.kind">
                {{ a.code }} {{ 'moneyTransfer.account.' + a.kind | t }}
              </option>
            }
          </select>
        </app-field>
        <app-field [label]="'moneyTransfer.amount' | t" [error]="err('amount')">
          <input class="input" type="number" min="0" step="0.01" formControlName="amount" />
        </app-field>
        <app-field [label]="'moneyTransfer.date' | t" [error]="err('transferDate')">
          <input class="input" type="date" formControlName="transferDate" [max]="today" />
        </app-field>
        <app-overdraw-warning
          class="full"
          [amount]="+form.controls.amount.value"
          [method]="form.controls.fromAccount.value"
        />
        <app-field class="full" [label]="'moneyTransfer.reference' | t" [error]="err('reference')">
          <input
            class="input"
            formControlName="reference"
            maxlength="200"
            [placeholder]="'moneyTransfer.referenceHint' | t"
          />
        </app-field>
      </form>
      <ng-container footer>
        <button class="btn" type="button" (click)="open.set(false)">
          {{ 'common.cancel' | t }}
        </button>
        <button class="btn primary" type="button" [disabled]="busy()" (click)="save()">
          {{ 'moneyTransfer.new' | t }}
        </button>
      </ng-container>
    </app-modal>
  `,
})
export default class MoneyTransfersPage {
  protected readonly session = inject(SessionStore);
  private readonly api = inject(Api);
  private readonly toasts = inject(ToastService);
  private readonly translations = inject(Translations);
  private readonly confirm = inject(ConfirmService);
  private readonly settings = inject(SettingsStore);
  protected readonly accounts = ACCOUNTS;
  protected readonly today = isoDay();
  protected readonly account = signal('');
  protected readonly from = signal('');
  protected readonly to = signal('');
  protected readonly list = pagedList<MoneyTransfer>(() => ({
    path: '/finance/money-transfers',
    query: { account: this.account(), from: this.from(), to: this.to() },
  }));
  /** The chart's balances: what each money account holds in the books, across the branches. */
  private readonly chart = loaded<Account[]>(() => ({
    path: '/accounts',
    options: { noBranch: true, silent: true },
  }));
  private readonly balances = computed(
    () => new Map((this.chart.value() ?? []).map((a) => [a.code, a.balance])),
  );
  protected readonly open = signal(false);
  protected readonly busy = signal(false);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    fromAccount: ['CASH' as MoneyAccount],
    toAccount: ['BANK' as MoneyAccount],
    amount: [0, [Validators.required, Validators.min(0.01)]],
    transferDate: [isoDay(), Validators.required],
    reference: ['', [Validators.required, Validators.maxLength(200)]],
  });

  protected balanceOf(code: string): number {
    return this.balances().get(code) ?? 0;
  }

  protected err(name: string): string | null {
    return controlError(this.form.get(name));
  }

  /** Banking the till's takings is the usual move: cash to the bank. */
  protected openForm(): void {
    this.form.reset({
      fromAccount: 'CASH',
      toAccount: 'BANK',
      amount: 0,
      transferDate: isoDay(),
      reference: '',
    });
    this.open.set(true);
  }

  /** Money cannot go to the account it comes from: the other side moves out of the way. */
  protected fromChanged(): void {
    const { fromAccount, toAccount } = this.form.getRawValue();
    if (fromAccount === toAccount) {
      const other = ACCOUNTS.find((a) => a.kind !== fromAccount)!.kind;
      this.form.controls.toAccount.setValue(other);
    }
  }

  private name(kind: MoneyAccount): string {
    const code = ACCOUNTS.find((a) => a.kind === kind)?.code ?? '';
    return `${code} ${this.translations.t('moneyTransfer.account.' + kind)}`.trim();
  }

  protected async save(): Promise<void> {
    if (!validate(this.form)) {
      return;
    }
    const v = this.form.getRawValue();
    if (v.fromAccount === v.toAccount) {
      this.form.controls.toAccount.setErrors({
        api: this.translations.t('moneyTransfer.sameAccount'),
      });
      this.form.controls.toAccount.markAsTouched();
      return;
    }
    // Money is moved and booked at once: confirmed with its figures (UX-12).
    const t = (key: string) => this.translations.t(key);
    const sure = await this.confirm.ask({
      title: t('moneyTransfer.confirm.title'),
      text: t('moneyTransfer.confirm.text'),
      icon: 'question',
      confirmText: t('moneyTransfer.confirm.ok'),
      details: [
        { label: t('moneyTransfer.from'), value: this.name(v.fromAccount) },
        { label: t('moneyTransfer.to'), value: this.name(v.toAccount) },
        {
          label: t('moneyTransfer.amount'),
          value: formatMoney(Number(v.amount), this.settings.currency()),
        },
        { label: t('moneyTransfer.date'), value: v.transferDate },
        { label: t('moneyTransfer.reference'), value: v.reference.trim() },
      ],
    });
    if (!sure || this.busy()) {
      return;
    }
    this.busy.set(true);
    try {
      const saved = await this.api.post<MoneyTransfer>(
        '/finance/money-transfers',
        {
          fromAccount: v.fromAccount,
          toAccount: v.toAccount,
          amount: Number(v.amount),
          transferDate: v.transferDate || null,
          reference: v.reference.trim(),
        },
        { silent: true },
      );
      this.toasts.success(
        this.translations.t('moneyTransfer.recorded', { number: saved?.number ?? '' }),
      );
      this.open.set(false);
      await Promise.all([this.list.reload(), this.chart.reload()]);
    } catch (failure) {
      if (!applyApiError(this.form, failure)) {
        this.toasts.error((failure as Error).message);
      }
    } finally {
      this.busy.set(false);
    }
  }
}
