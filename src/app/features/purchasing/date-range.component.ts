import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { isoDay } from '../../core/format/format';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { FieldComponent } from '../../core/ui/field';

/** The first day of this month and today: what a history shows until other dates are chosen. */
export function thisMonth(): { from: string; to: string } {
  const to = isoDay();
  return { from: `${to.slice(0, 8)}01`, to };
}

/** Whether the days are a period at all: from is not after to. */
export function isPeriod(range: { from: string; to: string }): boolean {
  return !range.from || !range.to || range.from <= range.to;
}

/**
 * The days a history covers, kept in the page's address, so going back to the history from a
 * document shows the same days again.
 */
@Component({
  selector: 'app-date-range',
  imports: [TranslatePipe, FieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="range">
      <app-field [label]="'purchasing.from' | t">
        <input
          #first
          class="input"
          type="date"
          data-testid="from"
          [value]="range().from"
          [max]="range().to"
          (change)="go(first.value, last.value)"
          (blur)="first.value = first.value || range().from"
        />
      </app-field>
      <app-field [label]="'purchasing.to' | t">
        <input
          #last
          class="input"
          type="date"
          data-testid="to"
          [value]="range().to"
          [min]="range().from"
          (change)="go(first.value, last.value)"
          (blur)="last.value = last.value || range().to"
        />
      </app-field>
    </div>
    @if (!valid()) {
      <p class="error" role="alert" data-testid="bad-range">{{ 'errors.invalid_period' | t }}</p>
    }
  `,
  styles: `
    .range {
      display: flex;
      flex-wrap: wrap;
      gap: 10px 14px;
    }
    .error {
      margin: 8px 0 0;
      color: var(--red);
      font-size: 12.5px;
    }
  `,
})
export class DateRangeComponent {
  private readonly router = inject(Router);
  readonly range = input.required<{ from: string; to: string }>();
  protected readonly valid = computed(() => isPeriod(this.range()));

  /** Both boxes as they stand; one emptied, or half typed, is waited for and put back on leaving. */
  protected go(from: string, to: string): void {
    if (!from || !to) {
      return;
    }
    void this.router.navigate([], {
      queryParams: { from, to },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
