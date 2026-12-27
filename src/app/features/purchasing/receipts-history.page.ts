import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { GoodsReceipt } from '../../core/api/models';
import { pagedList } from '../../core/data/data';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { SessionStore } from '../../core/session/session.store';
import { SHARED } from '../../core/shared';
import { DateRangeComponent, isPeriod, thisMonth } from './date-range.component';
import { ReceiptsTableComponent } from './receipts-table.component';

/** Every goods received note of the branch made between two days, to open and print. */
@Component({
  selector: 'app-receipts-history',
  imports: [TranslatePipe, ...SHARED, DateRangeComponent, ReceiptsTableComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <a class="muted row" routerLink="/purchasing/receipts"
            ><app-icon name="arrow-left" [size]="15" /> {{ 'purchasing.goodsReceipts' | t }}</a
          >
          <h1 style="margin-top:6px">{{ 'purchasing.grnHistory' | t }}</h1>
          <p class="sub">
            {{ 'purchasing.grnHistorySub' | t: { branch: session.branch()?.name ?? '—' } }}
          </p>
        </div>
      </div>
      @if (!session.branch()) {
        <app-branch-required [what]="'ui.what.purchasing' | t" />
      } @else {
        <div class="card">
          <div class="toolbar" style="align-items: flex-end">
            <app-date-range [range]="range()" />
          </div>
          <app-receipts-table [list]="list" [from]="range()" />
          <app-pager [list]="list" />
        </div>
      }
    </div>
  `,
})
export default class ReceiptsHistoryPage {
  protected readonly session = inject(SessionStore);
  /** The days in the page's address. */
  readonly from = input<string | undefined>();
  readonly to = input<string | undefined>();
  protected readonly range = computed(() => {
    const usual = thisMonth();
    return { from: this.from() || usual.from, to: this.to() || usual.to };
  });
  protected readonly list = pagedList<GoodsReceipt>(() =>
    this.session.branch() && isPeriod(this.range())
      ? { path: '/goods-receipts', query: { ...this.range() } }
      : null,
  );
}
