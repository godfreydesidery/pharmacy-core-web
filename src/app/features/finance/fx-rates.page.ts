import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { Api } from '../../core/api/api.service';
import { ExchangeRate, LatestRate, PendingRate } from '../../core/api/models';
import { pagedList } from '../../core/data/data';
import { formatDateTime, formatNumber, isoDay } from '../../core/format/format';
import { SettingsStore } from '../../core/format/settings.store';
import { SHARED } from '../../core/shared';
import { SessionStore } from '../../core/session/session.store';
import { ConfirmService } from '../../core/ui/confirm';
import { applyApiError, controlError, validate } from '../../core/ui/forms';
import { ToastService } from '../../core/ui/toast.service';
import { Translations } from '../../core/i18n/translations.store';

/**
 * The API's default pharmacy.fx.max-rate-change-percent: past it a manual rate needs FX_RATE_JUMP.
 * Only a hint: the API decides, and its approval names the limit in force (maxChangePercent).
 */
const FX_JUMP_HINT_PERCENT = 20;

interface RateCard {
  code: string;
  latest: LatestRate | null;
  missing: boolean;
}

/** The tenant's exchange rates: what each accepted currency is worth in the base today. */
@Component({
  selector: 'app-fx-rates',
  imports: [...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1>{{ 'finance.exchangeRates' | t }}</h1>
          <p class="sub">
            {{ 'finance.baseCurrency' | t }} <b>{{ base() }}</b>{{
              'finance.foreignCurrencySalesAndPurchases' | t
            }}
            {{ base() }}.
          </p>
        </div>
        <div class="actions">
          @if (session.can('finance.manage')) {
            <button class="btn" type="button" [disabled]="refreshing()" (click)="refresh()">
              <app-icon name="refresh" [size]="16" />
              {{ refreshing() ? ('ui.l.refreshing' | t) : ('ui.l.refreshFromProvider' | t) }}
            </button>
            <button class="btn primary" type="button" (click)="openForm()">
              <app-icon name="plus" [size]="16" /> {{ 'finance.recordRate' | t }}
            </button>
          }
        </div>
      </div>

      @if (pending().length) {
        <div class="card card-pad mb fx-held" data-testid="fx-held">
          <h3 class="fx-held-title">
            <app-icon name="alert" [size]="16" /> {{ 'fxHold.title' | t }}
          </h3>
          <p class="hint">
            {{ 'fxHold.intro' | t: { max: pending()[0].maxChangePercent } }}
            @if (!canDecide()) {
              {{ 'fxHold.managerOnly' | t }}
            }
          </p>
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>{{ 'finance.pair' | t }}</th>
                  <th class="right">{{ 'fxHold.inUse' | t }}</th>
                  <th class="right">{{ 'fxHold.new' | t }}</th>
                  <th class="right">{{ 'fxHold.change' | t }}</th>
                  <th>{{ 'fxHold.arrived' | t }}</th>
                  <th>{{ 'fxHold.source' | t }}</th>
                  @if (canDecide()) {
                    <th></th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (p of pending(); track p.uid) {
                  <tr [attr.data-testid]="'fx-held-' + p.uid">
                    <td class="mono strong">{{ p.base }}/{{ p.quote }}</td>
                    <td class="right mono">{{ p.previousRate | num }}</td>
                    <td class="right mono strong">{{ p.rate | num }}</td>
                    <td class="right mono">
                      <span class="badge amber">{{ signedChange(p) }}</span>
                    </td>
                    <td class="muted">{{ p.arrivedAt | when }}</td>
                    <td>{{ p.source | label }}</td>
                    @if (canDecide()) {
                      <td class="right nowrap">
                        <button
                          class="btn sm primary"
                          type="button"
                          data-testid="fx-held-accept"
                          [disabled]="deciding() === p.uid"
                          (click)="accept(p)"
                        >
                          {{ 'fxHold.accept' | t }}
                        </button>
                        <button
                          class="btn sm"
                          type="button"
                          data-testid="fx-held-reject"
                          [disabled]="deciding() === p.uid"
                          (click)="reject(p)"
                        >
                          {{ 'fxHold.reject' | t }}
                        </button>
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      @if (foreign().length === 0) {
        <div class="card card-pad mb">
          <app-empty
            icon="globe"
            title="Only {{ base() }} is accepted"
            [text]="'ui.empty.noForeign' | t"
          />
        </div>
      } @else {
        <div class="grid kpis mb">
          @for (card of cards(); track card.code) {
            <div class="card stat fx-card" [class.warn]="card.missing || card.latest?.stale">
              <div class="bubble tone-blue">
                <span class="fx-code">{{ card.code }}</span>
              </div>
              <div class="grow">
                <small>1 {{ card.code }} =</small>
                @if (card.latest; as r) {
                  <div class="value">
                    {{ r.rate | num }} <span class="unit">{{ base() }}</span>
                  </div>
                  <div class="delta">
                    @if (r.stale) {
                      <span class="badge amber dot"
                        >{{ 'finance.stale' | t }} {{ r.effectiveOn | day }}</span
                      >
                    } @else {
                      <span>{{ r.source | label }} · {{ r.effectiveOn | day }}</span>
                    }
                  </div>
                } @else {
                  <div class="value muted">—</div>
                  <div class="delta">
                    <span class="badge red dot">{{ 'finance.noRate' | t }}</span>
                  </div>
                }
              </div>
            </div>
          }
        </div>
      }

      <div class="card">
        <div class="toolbar">
          <select class="select" style="width:auto" (change)="quote.set($any($event.target).value)">
            <option value="">{{ 'finance.allCurrencies' | t }}</option>
            @for (c of foreign(); track c) {
              <option [value]="c">{{ c }}</option>
            }
          </select>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>{{ 'finance.effective' | t }}</th>
                <th>{{ 'finance.pair' | t }}</th>
                <th class="right">{{ 'finance.rate' | t }}</th>
                <th>{{ 'finance.means' | t }}</th>
                <th>{{ 'finance.source' | t }}</th>
                <th>{{ 'finance.recorded' | t }}</th>
              </tr>
            </thead>
            <tbody>
              @for (r of list.items(); track r.uid) {
                <tr>
                  <td>{{ r.effectiveOn | day }}</td>
                  <td class="mono strong">{{ r.base }}/{{ r.quote }}</td>
                  <td class="right mono">{{ r.rate | num }}</td>
                  <td class="muted">1 {{ r.base }} = {{ r.rate | num }} {{ r.quote }}</td>
                  <td>
                    <span
                      class="badge"
                      [class.blue]="r.source !== 'MANUAL'"
                      [class.gray]="r.source === 'MANUAL'"
                      >{{ r.source | label }}</span
                    >
                  </td>
                  <td class="muted">{{ r.createdAt | when }}</td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="6">
                    <app-empty
                      [for]="list"
                      icon="trend"
                      [title]="'finance.noRatesYet' | t"
                      [text]="'ui.empty.rates' | t"
                    />
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-pager [list]="list" />
      </div>
    </div>

    <app-modal
      [open]="open()"
      [title]="'finance.recordExchangeRate' | t"
      (closed)="open.set(false)"
    >
      <form class="form-grid" [formGroup]="form" (ngSubmit)="save()">
        <div class="field">
          <label>{{ 'finance.currency' | t }}</label>
          <select class="select" formControlName="base">
            @for (c of foreign(); track c) {
              <option [value]="c">{{ c }}</option>
            }
          </select>
        </div>
        <app-field [label]="'finance.effectiveOn' | t">
          <input class="input" type="date" formControlName="effectiveOn" [max]="today" />
        </app-field>
        <div class="field full">
          <label>1 {{ form.controls.base.value }} {{ 'finance.howMany' | t }} {{ base() }}?</label>
          <input class="input lg mono" type="number" min="0" step="any" formControlName="rate" />
          @if (err('rate'); as m) {
            <span class="error">{{ m }}</span>
          }
          <span class="hint">{{ 'finance.baseUnitsPer1Foreign' | t }}</span>
          @if (change(); as c) {
            <span class="hint" [class.jump]="c.large" data-testid="fx-rate-change">{{
              (c.large ? 'fx.changeLarge' : 'fx.change')
                | t: { previous: (c.previous | num), percent: c.percent }
            }}</span>
          }
        </div>
      </form>
      <div footer>
        <button class="btn" type="button" (click)="open.set(false)">
          {{ 'common.cancel' | t }}
        </button>
        <button class="btn primary" type="button" [disabled]="busy()" (click)="save()">
          {{ busy() ? ('ui.l.saving' | t) : ('ui.l.saveRate' | t) }}
        </button>
      </div>
    </app-modal>
  `,
  styles: [
    `
      .fx-code {
        font-weight: 750;
        font-size: 12px;
        letter-spacing: 0.04em;
      }
      .fx-card.warn {
        border-color: color-mix(in srgb, var(--amber, #d97706) 45%, var(--border));
      }
      .unit {
        font-size: 12px;
        font-weight: 600;
        color: var(--muted);
      }
      .hint {
        font-size: 12px;
        color: var(--muted);
      }
      .hint.jump {
        color: var(--amber, #b45309);
        font-weight: 550;
      }
      .fx-held {
        border-color: color-mix(in srgb, var(--amber, #d97706) 45%, var(--border));
      }
      .fx-held-title {
        display: flex;
        align-items: center;
        gap: 6px;
        margin: 0 0 4px;
        font-size: 15px;
      }
      .nowrap {
        white-space: nowrap;
      }
      .nowrap .btn + .btn {
        margin-left: 6px;
      }
    `,
  ],
})
export default class FxRatesPage {
  protected readonly session = inject(SessionStore);
  private readonly api = inject(Api);
  private readonly toasts = inject(ToastService);
  private readonly translations = inject(Translations);
  private readonly confirm = inject(ConfirmService);
  private readonly settings = inject(SettingsStore);
  protected readonly today = isoDay();
  protected readonly base = this.settings.currency;
  protected readonly foreign = computed(() =>
    (this.settings.settings()?.acceptedCurrencies ?? []).filter((c) => c !== this.base()),
  );
  protected readonly quote = signal('');
  protected readonly list = pagedList<ExchangeRate>(() => ({
    path: '/fx/rates',
    query: { quote: this.quote() },
    options: { noBranch: true },
  }));
  protected readonly cards = signal<RateCard[]>([]);
  protected readonly open = signal(false);
  protected readonly busy = signal(false);
  protected readonly refreshing = signal(false);
  /**
   * Rates the automatic refresh held: more than 20% from the rate in use, so not used until a
   * manager accepts one (owner's decision of 6 Dec 2026, api#151).
   */
  protected readonly pending = signal<PendingRate[]>([]);
  /** The held rate being accepted or rejected. */
  protected readonly deciding = signal<string | null>(null);
  /** A manager decides: finance.manage and approvals.grant, as the API asks. */
  protected readonly canDecide = computed(
    () => this.session.can('finance.manage') && this.session.can('approvals.grant'),
  );
  protected readonly form = inject(FormBuilder).nonNullable.group({
    base: [''],
    rate: [0, [Validators.required, Validators.min(0.0000001)]],
    effectiveOn: [isoDay(), Validators.required],
  });

  private readonly formBase = signal('');
  private readonly formRate = signal(0);

  /**
   * How far the rate typed is from the rate in force, so a big jump is no surprise: a manual rate
   * more than the API's limit away (20% unless the server is set otherwise) needs a manager's
   * approval, FX_RATE_JUMP, asked when it is saved (owner's decision of 6 Dec 2026, QA-FX-1).
   */
  protected readonly change = computed(() => {
    const previous = this.cards().find((c) => c.code === this.formBase())?.latest?.rate;
    const rate = this.formRate();
    if (!previous || !(rate > 0)) {
      return null;
    }
    const percent = Math.round(((rate - previous) / previous) * 1000) / 10;
    if (percent === 0) {
      return null;
    }
    return {
      previous,
      percent: `${percent > 0 ? '+' : ''}${percent}`,
      large: Math.abs(percent) > FX_JUMP_HINT_PERCENT,
    };
  });

  constructor() {
    effect(() => {
      void this.loadCards(this.foreign());
    });
    void this.loadPending();
    this.form.controls.base.valueChanges.subscribe((v) => this.formBase.set(v));
    this.form.controls.rate.valueChanges.subscribe((v) => this.formRate.set(Number(v) || 0));
  }

  protected err(name: string): string | null {
    return controlError(this.form.get(name));
  }

  protected openForm(): void {
    this.form.reset({ base: this.foreign()[0] ?? '', rate: 0, effectiveOn: isoDay() });
    this.formBase.set(this.form.controls.base.value);
    this.formRate.set(0);
    this.open.set(true);
  }

  protected async save(): Promise<void> {
    if (!validate(this.form)) {
      return;
    }
    const v = this.form.getRawValue();
    this.busy.set(true);
    try {
      await this.api.post(
        '/fx/rates',
        { base: v.base, quote: this.base(), rate: Number(v.rate), effectiveOn: v.effectiveOn },
        { silent: true, noBranch: true },
      );
      this.toasts.success(
        this.translations.t('toast.rateRecorded', {
          base: v.base,
          rate: v.rate,
          quote: this.base(),
        }),
      );
      this.open.set(false);
      await Promise.all([this.list.reload(), this.loadCards(this.foreign())]);
    } catch (failure) {
      if (!applyApiError(this.form, failure)) {
        this.toasts.error((failure as Error).message);
      }
    } finally {
      this.busy.set(false);
    }
  }

  protected async refresh(): Promise<void> {
    this.refreshing.set(true);
    try {
      const rates = await this.api.post<ExchangeRate[]>(
        '/fx/rates/refresh',
        {},
        { noBranch: true },
      );
      const held = await this.loadPending();
      if (rates.length) {
        this.toasts.success(this.translations.t('toast.ratesRefreshed', { count: rates.length }));
      } else if (!held.length) {
        this.toasts.success(this.translations.t('toast.noRateProvider'));
      }
      if (held.length) {
        this.toasts.warning(this.translations.t('fxHold.heldToast', { count: held.length }));
      }
      await Promise.all([this.list.reload(), this.loadCards(this.foreign())]);
    } finally {
      this.refreshing.set(false);
    }
  }

  /** "+25%" or "−25%": the API's change is always positive; the direction is the rates'. */
  protected signedChange(p: PendingRate): string {
    return `${p.rate >= p.previousRate ? '+' : '−'}${formatNumber(p.changePercent)}%`;
  }

  protected async accept(p: PendingRate): Promise<void> {
    const params = this.params(p);
    const sure = await this.confirm.ask({
      icon: 'warning',
      title: this.translations.t('fxHold.acceptTitle', params),
      text: this.translations.t('fxHold.acceptText', params),
      details: this.details(p),
      confirmText: this.translations.t('fxHold.acceptConfirm'),
      key: `fx-held-${p.uid}`,
    });
    if (sure) {
      await this.decide(p, 'accept', this.translations.t('fxHold.accepted', params));
    }
  }

  protected async reject(p: PendingRate): Promise<void> {
    const params = this.params(p);
    const sure = await this.confirm.ask({
      icon: 'danger',
      title: this.translations.t('fxHold.rejectTitle', params),
      text: this.translations.t('fxHold.rejectText', params),
      details: this.details(p),
      confirmText: this.translations.t('fxHold.rejectConfirm'),
      focus: 'cancel',
      key: `fx-held-${p.uid}`,
    });
    if (sure) {
      await this.decide(p, 'reject', this.translations.t('fxHold.rejected', params));
    }
  }

  private async decide(p: PendingRate, action: 'accept' | 'reject', done: string): Promise<void> {
    this.deciding.set(p.uid);
    try {
      await this.api.post(`/fx/rates/pending/${p.uid}/${action}`, {}, { noBranch: true });
      this.toasts.success(done);
    } catch {
      // The API's refusal (already settled, not a manager…) is shown by the interceptor; the
      // list is reloaded below either way.
    } finally {
      this.deciding.set(null);
      await Promise.all([this.loadPending(), this.list.reload(), this.loadCards(this.foreign())]);
    }
  }

  private params(p: PendingRate): Record<string, string> {
    return {
      pair: `${p.base}/${p.quote}`,
      base: p.base,
      quote: p.quote,
      rate: formatNumber(p.rate),
      previous: formatNumber(p.previousRate),
    };
  }

  private details(p: PendingRate): { label: string; value: string }[] {
    const t = (key: string) => this.translations.t(key);
    return [
      {
        label: t('fxHold.inUse'),
        value: `1 ${p.base} = ${formatNumber(p.previousRate)} ${p.quote}`,
      },
      { label: t('fxHold.new'), value: `1 ${p.base} = ${formatNumber(p.rate)} ${p.quote}` },
      { label: t('fxHold.change'), value: this.signedChange(p) },
      { label: t('fxHold.arrived'), value: formatDateTime(p.arrivedAt) },
    ];
  }

  /** The held rates; none when they cannot be read. */
  private async loadPending(): Promise<PendingRate[]> {
    try {
      const rows = await this.api.get<PendingRate[]>('/fx/rates/pending', undefined, {
        silent: true,
        noBranch: true,
      });
      this.pending.set(rows ?? []);
    } catch {
      this.pending.set([]);
    }
    return this.pending();
  }

  private async loadCards(codes: string[]): Promise<void> {
    const base = this.base();
    const cards = await Promise.all(
      codes.map(async (code): Promise<RateCard> => {
        try {
          const latest = await this.api.get<LatestRate>(
            '/fx/rates/latest',
            { base: code, quote: base },
            { silent: true, noBranch: true },
          );
          return { code, latest, missing: false };
        } catch {
          return { code, latest: null, missing: true };
        }
      }),
    );
    this.cards.set(cards);
  }
}
