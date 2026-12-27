import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Api, Query } from '../api/api.service';
import { Page } from '../api/models';
import { TranslatePipe } from '../i18n/t.pipe';
import { uniqueId } from './dialog';
import { IconComponent } from './icon.component';

/**
 * A filterable dropdown over a paged list route: it opens with the first results and narrows them
 * (`q`) as the user types, such as a customer at the POS or a product on a purchase order line.
 * Arrow keys move through the results, Enter picks one, Escape closes them.
 */
@Component({
  selector: 'app-lookup',
  imports: [IconComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:click)': 'outside($event)', '(focusout)': 'left($event)' },
  template: `
    <div class="lookup">
      <label class="search" [class.sm]="small()" [class.pill]="pill()">
        <span class="lens"><app-icon name="search" [size]="15" /></span>
        <input
          #box
          role="combobox"
          autocomplete="off"
          aria-autocomplete="list"
          [attr.aria-expanded]="open()"
          [attr.aria-controls]="open() ? listId : null"
          [attr.aria-activedescendant]="open() && results().length ? listId + '-' + active() : null"
          [attr.id]="inputId()"
          [placeholder]="placeholder() ?? ('ui.lookup.search' | t)"
          [value]="text()"
          (input)="type($any($event.target).value)"
          (focus)="focus()"
          (click)="reopen()"
          (keydown.arrowDown)="$event.preventDefault(); move(1)"
          (keydown.arrowUp)="$event.preventDefault(); move(-1)"
          (keydown.escape)="escape($event)"
          (keydown.enter)="$event.preventDefault(); enter()"
        />
        @if (text()) {
          <button
            type="button"
            class="icon-btn sm"
            (click)="clear()"
            [attr.aria-label]="'ui.clear' | t"
          >
            <app-icon name="x" [size]="14" />
          </button>
        }
        <app-icon class="caret" [class.up]="open()" name="chevron" [size]="14" />
      </label>
      @if (open()) {
        <div
          class="results"
          [class.pill]="pill()"
          role="listbox"
          [id]="listId"
          (mousedown)="$event.preventDefault()"
        >
          @for (item of results(); track $index; let i = $index) {
            <button
              type="button"
              role="option"
              tabindex="-1"
              [id]="listId + '-' + i"
              [class.active]="i === active()"
              [attr.aria-selected]="i === active()"
              (click)="pick(item)"
            >
              <b>{{ display()(item) }}</b>
              @if (detail()(item); as d) {
                <small>{{ d }}</small>
              }
            </button>
          } @empty {
            <div class="none">
              {{ (loading() ? 'ui.lookup.searching' : 'ui.lookup.noMatch') | t }}
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .lookup {
      position: relative;
    }
    .search {
      min-width: 0;
      width: 100%;
    }
    .search.sm {
      height: 32px;
    }
    .search.pill {
      height: 34px;
      padding: 0 10px 0 4px;
      border-color: transparent;
      border-radius: 999px;
      background: var(--primary-soft);
      box-shadow: inset 0 0 0 1.5px var(--primary);
      transition:
        background 0.15s,
        box-shadow 0.15s;
    }
    .search.pill:hover {
      background: var(--primary-soft-2);
    }
    .search.pill:focus-within {
      background: var(--surface);
      box-shadow: var(--ring);
    }
    .lens {
      display: contents;
    }
    .search.pill .lens {
      display: grid;
      place-items: center;
      flex: none;
      width: 26px;
      height: 26px;
      border-radius: 50%;
      background: var(--primary);
    }
    .search.pill .lens app-icon {
      color: var(--surface);
    }
    .search.pill .caret {
      color: var(--primary);
    }
    .results {
      position: absolute;
      left: 0;
      right: 0;
      top: calc(100% + 4px);
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      box-shadow: var(--shadow);
      max-height: 280px;
      overflow-y: auto;
      z-index: 60;
      padding: 4px;
    }
    /* The box is short; the names in its results still read whole. */
    .results.pill {
      right: auto;
      width: max(100%, min(380px, calc(100vw - 64px)));
    }
    .results button {
      display: block;
      width: 100%;
      text-align: left;
      border: 0;
      background: none;
      padding: 8px 10px;
      border-radius: 8px;
      cursor: pointer;
    }
    .caret {
      transition: transform 0.15s;
    }
    .caret.up {
      transform: rotate(180deg);
    }
    .results button.active,
    .results button:hover {
      background: var(--surface-hover);
    }
    .results b {
      display: block;
      font-weight: 550;
      font-size: 13px;
    }
    .results small {
      color: var(--muted);
      font-size: 11.5px;
    }
    .none {
      padding: 10px;
      color: var(--faint);
      font-size: 12.5px;
    }
  `,
})
export class LookupComponent {
  private readonly api = inject(Api);
  private readonly host = inject(ElementRef<HTMLElement>);
  readonly path = input.required<string>();
  readonly query = input<Query>({});
  readonly placeholder = input<string | null>(null);
  /** The search box's id, so a label outside the lookup can name it (its for attribute). */
  readonly inputId = input<string | null>(null);
  readonly small = input(false);
  /** A short, rounded box in the app's own colour, for the main searches of a page. */
  readonly pill = input(false);
  readonly display = input<(item: any) => string>((item) => String(item?.name ?? ''));
  readonly detail = input<(item: any) => string | null>(() => null);
  /** Keeps the chosen item's label in the box after a pick. */
  readonly keepText = input(true);
  /** The most results shown at once; typing narrows them. */
  readonly limit = input(12);
  /**
   * The box always shows the chosen item: text typed over it without picking another is put back
   * on leaving, and an emptied box clears the choice.
   */
  readonly strict = input(false);
  readonly picked = output<any>();

  protected readonly listId = uniqueId('lookup');
  /** The result the arrow keys are on. */
  protected readonly active = signal(0);
  private readonly box = viewChild.required<ElementRef<HTMLInputElement>>('box');
  private chosen = '';
  private quiet = false;

  protected readonly text = signal('');
  protected readonly results = signal<unknown[]>([]);
  protected readonly loading = signal(false);
  protected readonly open = signal(false);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private generation = 0;

  /** Shows a label without searching, such as the customer already chosen. */
  setText(value: string): void {
    this.chosen = value;
    this.text.set(value);
  }

  /** Puts the cursor in the box, such as after a line is filled in; quietly, with no results yet. */
  focusBox(quietly = false): void {
    this.quiet = quietly;
    this.box().nativeElement.focus();
    this.quiet = false;
  }

  /** What the box shows now: typed, or the chosen item's label. */
  typed(): string {
    return this.text();
  }

  protected focus(): void {
    if (this.quiet) {
      return;
    }
    this.open.set(true);
    if (this.keepText()) {
      this.box().nativeElement.select();
    }
    void this.search(this.keepText() ? '' : this.text());
  }

  /** A click in the box that already has the cursor opens the results again. */
  protected reopen(): void {
    if (!this.open()) {
      this.focus();
    }
  }

  protected move(step: number): void {
    if (!this.open()) {
      this.focus();
      return;
    }
    const count = this.results().length;
    if (count) {
      this.active.set((this.active() + step + count) % count);
      document
        .getElementById(`${this.listId}-${this.active()}`)
        ?.scrollIntoView?.({ block: 'nearest' });
    }
  }

  /** Escape closes the results; with them closed it is left to the dialog around, if any. */
  protected escape(event: Event): void {
    if (this.open()) {
      event.preventDefault();
      this.open.set(false);
    }
  }

  protected type(value: string): void {
    this.text.set(value);
    this.open.set(true);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = undefined;
      void this.search(value);
    }, 220);
  }

  protected pick(item: unknown): void {
    this.setText(this.keepText() ? this.display()(item) : '');
    this.open.set(false);
    this.picked.emit(item);
  }

  /** Picks the result the arrows are on; text just typed (or scanned) is searched for first. */
  protected async enter(): Promise<void> {
    if (this.timer !== undefined) {
      clearTimeout(this.timer);
      this.timer = undefined;
      await this.search(this.text());
    }
    const item = this.results()[this.active()];
    if (this.open() && item !== undefined) {
      this.pick(item);
    }
  }

  protected clear(): void {
    this.setText('');
    this.results.set([]);
    this.picked.emit(null);
  }

  /** Tab to another field closes the results. */
  protected left(event: FocusEvent): void {
    const to = event.relatedTarget as Node | null;
    if (to && !(this.host.nativeElement as HTMLElement).contains(to)) {
      this.close();
    }
  }

  private close(): void {
    this.open.set(false);
    if (this.strict() && this.text() !== this.chosen) {
      clearTimeout(this.timer);
      this.timer = undefined;
      if (this.text().trim()) {
        this.text.set(this.chosen);
      } else {
        this.clear();
      }
    }
  }

  protected outside(event: MouseEvent): void {
    if (!(this.host.nativeElement as HTMLElement).contains(event.target as Node)) {
      this.close();
    }
  }

  private async search(q: string): Promise<void> {
    const mine = ++this.generation;
    this.loading.set(true);
    try {
      const page = await this.api.get<Page<unknown>>(
        this.path(),
        { ...this.query(), q, limit: this.limit() },
        { silent: true },
      );
      if (mine === this.generation) {
        this.results.set(page.items);
        this.active.set(0);
      }
    } catch {
      if (mine === this.generation) {
        this.results.set([]);
      }
    } finally {
      if (mine === this.generation) {
        this.loading.set(false);
      }
    }
  }
}
