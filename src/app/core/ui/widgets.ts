import {
  ChangeDetectionStrategy,
  Component,
  Signal,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { Router } from '@angular/router';
import { Tone, toneOf } from '../format/format';
import { enumLabel } from '../format/pipes';
import { TranslatePipe } from '../i18n/t.pipe';
import { Translations } from '../i18n/translations.store';
import { IconComponent } from './icon.component';
import { Toast, ToastService } from './toast.service';
import { LoadState, PAGE_SIZES, PagedList } from '../data/data';

/** A status as a coloured pill, such as COMPLETED or LOW_STOCK. */
@Component({
  selector: 'app-status',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="badge dot" [class]="toneClass()">{{ text() }}</span>`,
})
export class StatusBadgeComponent {
  readonly value = input.required<string | null | undefined>();
  readonly tone = input<Tone | null>(null);
  readonly label = input<string | null>(null);
  private readonly translations = inject(Translations);
  protected readonly text = computed(
    () => this.label() ?? enumLabel(this.translations, this.value()),
  );
  protected readonly toneClass = computed(() => `badge dot ${this.tone() ?? toneOf(this.value())}`);
}

/** A KPI tile: icon bubble, label, value and the change against the previous period. */
@Component({
  selector: 'app-stat',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="card stat" [class.loading]="loading()" [attr.aria-hidden]="loading() || null">
      <div class="bubble" [class]="'bubble tone-' + tone()">
        <app-icon [name]="icon()" [size]="22" />
      </div>
      <div class="grow">
        <small>{{ label() }}</small>
        <div class="value" [attr.title]="hint()">{{ value() }}</div>
        @if (change() !== null && change() !== undefined) {
          <div class="delta" [class.down]="(change() ?? 0) < 0 !== inverse()">
            {{ (change() ?? 0) >= 0 ? '↑' : '↓' }} {{ abs() }}% <span>{{ caption() }}</span>
          </div>
        } @else if (caption()) {
          <div class="delta">
            <span>{{ caption() }}</span>
          </div>
        }
      </div>
    </div>
  `,
})
export class StatComponent {
  readonly label = input.required<string>();
  readonly value = input.required<string | number>();
  readonly icon = input('chart');
  readonly tone = input<Tone | 'orange' | 'teal'>('blue');
  readonly change = input<number | null | undefined>(null);
  readonly caption = input('vs previous period');
  /** The exact value, shown on hover when {@code value} is compact. */
  readonly hint = input<string | null>(null);
  /** A rise is bad, such as for expenses. */
  readonly inverse = input(false);
  /**
   * A placeholder while the figure loads: the same lines as the loaded tile (so it keeps the
   * loaded height, wrapped caption included), shown as shimmering bars (QA-PERF-1b).
   */
  readonly loading = input(false);
  protected readonly abs = computed(() => Math.abs(this.change() ?? 0).toFixed(1));
}

/** Rows of room a loading list keeps when it is not paged (a `loaded` list or `loading`). */
const DEFAULT_SKELETON_ROWS = 8;
/** The most placeholder rows (a page of 100 keeps room for half of it). */
const MAX_SKELETON_ROWS = 50;

/**
 * The empty, loading or failed state of a list. Given the list (`[for]="list"`, a
 * {@link LoadState} such as a `pagedList` or `loaded` value), it follows its loading and, when
 * the last read failed, says so with the reason and Retry instead of "nothing here".
 */
@Component({
  selector: 'app-empty',
  imports: [IconComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="empty" [class.busy]="busy()" [attr.role]="failure() ? 'alert' : null">
      @if (busy()) {
        <!-- One placeholder per row the list will show, each a row's height: the rows arrive
             into the room kept for them, so the pager and what follows stay put (QA-PERF-1). -->
        <div class="skeleton-rows" aria-hidden="true" [style.--row-h.px]="rowHeight()">
          @for (n of skeletonRows(); track n) {
            <div class="skeleton-row">
              <div class="skeleton" [style.width.%]="widths[n % widths.length]"></div>
            </div>
          }
        </div>
      } @else if (failure(); as error) {
        <app-icon name="alert" [size]="34" [stroke]="1.4" />
        <b>{{ 'state.list.failed' | t }}</b>
        <span>{{ error.message }}</span>
        <button class="btn sm" type="button" data-testid="list-retry" (click)="retry()">
          <app-icon name="refresh" [size]="14" /> {{ 'common.retry' | t }}
        </button>
      } @else {
        <app-icon [name]="icon()" [size]="34" [stroke]="1.4" />
        <b>{{ title() ?? ('ui.empty.nothing' | t) }}</b>
        <span>{{ text() }}</span>
      }
    </div>
  `,
})
export class EmptyComponent {
  /** The list this is the empty state of: its loading and its failure come from it. */
  readonly for = input<LoadState | null>(null);
  readonly loading = input(false);
  readonly icon = input('box');
  readonly title = input<string | null>(null);
  readonly text = input('');
  /** How many rows to keep room for while loading; a paged list's page size when left out. */
  readonly rows = input<number | null>(null);
  /** A loaded row's height in px: 46 for a text row, about 60 for one with a thumbnail. */
  readonly rowHeight = input(46);

  protected readonly widths = [92, 76, 84, 64];
  protected readonly skeletonRows = computed(() => {
    const list = this.for() as (LoadState & { size?: Signal<number> }) | null;
    const wanted = this.rows() ?? list?.size?.() ?? DEFAULT_SKELETON_ROWS;
    const count = Math.min(Math.max(Math.round(wanted), 1), MAX_SKELETON_ROWS);
    return Array.from({ length: count }, (_, i) => i);
  });

  protected readonly busy = computed(() => this.loading() || !!this.for()?.loading());
  protected readonly failure = computed(() => this.for()?.error() ?? null);

  protected retry(): void {
    void this.for()?.reload();
  }
}

/**
 * The foot of a paged table: "Showing 26–50 of 312", rows per page, and first / previous / page
 * numbers / next / last. The page numbers keep the first and last page and those around the
 * current one, with "…" between.
 */
@Component({
  selector: 'app-pager',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="table-foot pager">
      <span class="range">{{
        list().total()
          ? ((list().capped() ? 'ui.pager.rangeMore' : 'ui.pager.range')
            | t: { from: from(), to: to(), total: list().total() })
          : ('ui.pager.none' | t)
      }}</span>
      <label class="size"
        >{{ 'ui.pager.rows' | t }}
        <select
          class="select sm"
          [value]="list().size()"
          (change)="list().setSize(+$any($event.target).value)"
        >
          @for (n of sizes; track n) {
            <option [value]="n" [selected]="n === list().size()">{{ n }}</option>
          }
        </select></label
      >
      @if (list().pages() > 1) {
        <nav class="pages" [attr.aria-label]="'ui.pager.pages' | t">
          <button
            class="btn sm icon"
            type="button"
            [disabled]="busyOr(list().page() === 1)"
            [title]="'ui.pager.first' | t"
            (click)="list().goTo(1)"
          >
            «
          </button>
          <button
            class="btn sm icon"
            type="button"
            [disabled]="busyOr(list().page() === 1)"
            [title]="'ui.pager.previous' | t"
            (click)="list().goTo(list().page() - 1)"
          >
            ‹
          </button>
          @for (n of numbers(); track $index) {
            @if (n === 0) {
              <span class="gap">…</span>
            } @else {
              <button
                class="btn sm num"
                type="button"
                [class.on]="n === list().page()"
                [attr.aria-current]="n === list().page() ? 'page' : null"
                [disabled]="list().loading()"
                (click)="list().goTo(n)"
              >
                {{ n }}
              </button>
            }
          }
          <button
            class="btn sm icon"
            type="button"
            [disabled]="busyOr(list().page() === list().pages())"
            [title]="'ui.pager.next' | t"
            (click)="list().goTo(list().page() + 1)"
          >
            ›
          </button>
          <button
            class="btn sm icon"
            type="button"
            [disabled]="busyOr(list().page() === list().pages())"
            [title]="'ui.pager.last' | t"
            (click)="list().goTo(list().pages())"
          >
            »
          </button>
        </nav>
      }
    </div>
  `,
  styles: `
    .pager {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px 18px;
    }
    .range {
      margin-right: auto;
    }
    .size {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      color: var(--muted);
      font-size: 13px;
    }
    .size .select {
      width: auto;
      padding-top: 4px;
      padding-bottom: 4px;
    }
    .pages {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .num,
    .icon {
      min-width: 32px;
      justify-content: center;
    }
    .num.on {
      background: var(--primary);
      border-color: var(--primary);
      color: var(--on-primary);
    }
    .gap {
      padding: 0 4px;
      color: var(--muted);
    }
  `,
})
export class PagerComponent {
  readonly list = input.required<PagedList<unknown>>();
  protected readonly sizes = PAGE_SIZES;
  protected readonly from = computed(() =>
    this.list().total() ? (this.list().page() - 1) * this.list().size() + 1 : 0,
  );
  protected readonly to = computed(() =>
    Math.min(this.list().page() * this.list().size(), this.list().total() ?? 0),
  );
  /** Page numbers to show, 0 standing for "…": 1 … 4 5 6 … 13. */
  protected readonly numbers = computed(() => {
    const last = this.list().pages();
    const page = this.list().page();
    if (last <= 7) {
      return Array.from({ length: last }, (_, i) => i + 1);
    }
    const around = [page - 1, page, page + 1].filter((n) => n > 1 && n < last);
    if (page <= 3) {
      around.push(2, 3, 4);
    }
    if (page >= last - 2) {
      around.push(last - 3, last - 2, last - 1);
    }
    const shown = [...new Set([1, ...around, last])].sort((a, b) => a - b);
    const out: number[] = [];
    shown.forEach((n, i) => {
      if (i > 0 && n - shown[i - 1] > 1) {
        out.push(0);
      }
      out.push(n);
    });
    return out;
  });

  protected busyOr(disabled: boolean): boolean {
    return disabled || this.list().loading();
  }
}

/**
 * The notifications of {@link ToastService}. A success is a popup like the app's questions ("Are
 * you still there?") that closes by itself; it takes neither the focus nor the clicks beside it, so
 * a cashier types on. The rest are toasts, bottom right.
 */
@Component({
  selector: 'app-toaster',
  imports: [IconComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="stage" aria-live="polite" data-dialog-outside>
      @for (toast of successes(); track toast.id) {
        <div class="toast success" data-testid="success-popup" (click)="open(toast)">
          <div class="tick" aria-hidden="true">
            <svg viewBox="0 0 52 52"><path d="M14 27l8 8 16-17" /></svg>
          </div>
          <b>{{ 'ui.success' | t }}</b>
          <span>{{ toast.message }}</span>
        </div>
      }
    </div>
    <div class="toasts" aria-live="polite" data-dialog-outside>
      @for (toast of others(); track toast.id) {
        <div
          class="toast"
          [class]="'toast ' + toast.kind + (toast.link ? ' linked' : '')"
          (click)="open(toast)"
        >
          <app-icon
            [name]="toast.kind === 'error' || toast.kind === 'warning' ? 'alert' : 'bell'"
          />
          <span>{{ toast.message }}</span>
        </div>
      }
    </div>
  `,
  styles: `
    .toasts {
      position: fixed;
      right: 20px;
      bottom: 20px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      z-index: 200;
      max-width: min(420px, calc(100vw - 40px));
    }
    .toast {
      display: flex;
      align-items: center;
      gap: 10px;
      background: #0f172a;
      color: #fff;
      padding: 12px 16px;
      border-radius: 12px;
      font-size: 13px;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.25);
      cursor: pointer;
      animation: in 0.2s ease;
    }
    .stage {
      position: fixed;
      inset: 0;
      z-index: 330;
      display: grid;
      place-items: center;
      padding: 16px;
      pointer-events: none;
    }
    .stage .toast {
      grid-area: 1 / 1;
      flex-direction: column;
      gap: 0;
      width: min(380px, 100%);
      padding: 28px 24px 26px;
      border-radius: 14px;
      background: var(--surface);
      color: var(--text);
      box-shadow:
        0 0 0 1px var(--border),
        var(--shadow-lg);
      text-align: center;
      pointer-events: auto;
      animation: pop-in 0.3s ease-out;
    }
    .stage b {
      margin-bottom: 8px;
      font-size: 21px;
      font-weight: 650;
    }
    .stage span {
      max-width: 100%;
      overflow-wrap: anywhere;
      color: var(--muted);
      font-size: 14px;
      line-height: 1.5;
    }
    .tick {
      width: 76px;
      height: 76px;
      margin-bottom: 16px;
      border: 4px solid var(--green);
      border-radius: 50%;
      animation: icon-in 0.5s ease-out;
    }
    .tick svg {
      display: block;
      width: 100%;
      height: 100%;
      fill: none;
      stroke: var(--green);
      stroke-width: 5;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .tick path {
      stroke-dasharray: 40;
      animation: draw 0.45s 0.15s ease-out backwards;
    }
    @keyframes draw {
      from {
        stroke-dashoffset: 40;
      }
    }
    @keyframes pop-in {
      0% {
        transform: scale(0.7);
      }
      45% {
        transform: scale(1.05);
      }
      80% {
        transform: scale(0.97);
      }
      100% {
        transform: scale(1);
      }
    }
    @keyframes icon-in {
      from {
        transform: rotateX(100deg);
        opacity: 0;
      }
    }
    .toast.error app-icon {
      color: #f87171;
    }
    .toast.info app-icon {
      color: #93c5fd;
    }
    .toast.warning app-icon {
      color: #fbbf24;
    }
    .toast.linked span {
      text-decoration: underline;
      text-underline-offset: 3px;
    }
    @keyframes in {
      from {
        transform: translateY(8px);
        opacity: 0;
      }
    }
  `,
})
export class ToasterComponent {
  private readonly toasts = inject(ToastService);
  protected readonly successes = computed(() =>
    this.toasts.toasts().filter((toast) => toast.kind === 'success'),
  );
  protected readonly others = computed(() =>
    this.toasts.toasts().filter((toast) => toast.kind !== 'success'),
  );
  private readonly router = inject(Router);

  protected open(toast: Toast): void {
    this.toasts.dismiss(toast.id);
    if (toast.link) {
      void this.router.navigateByUrl(toast.link);
    }
  }
}
