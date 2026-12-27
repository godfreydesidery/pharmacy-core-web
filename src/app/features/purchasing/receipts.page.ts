import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { GoodsReceipt } from '../../core/api/models';
import { pagedList } from '../../core/data/data';
import { SHARED } from '../../core/shared';
import { SessionStore } from '../../core/session/session.store';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { ReceiptsTableComponent } from './receipts-table.component';

@Component({
  selector: 'app-receipts',
  imports: [TranslatePipe, ...SHARED, ReceiptsTableComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1>{{ 'purchasing.goodsReceipts' | t }}</h1>
          <p class="sub">
            {{ 'ui.t.receiptsSub' | t: { branch: session.branch()?.name ?? '—' } }}
          </p>
        </div>
        <div class="actions">
          <a class="btn" routerLink="/purchasing/receipts/history" data-testid="grn-history"
            ><app-icon name="calendar" [size]="16" /> {{ 'purchasing.grnHistory' | t }}</a
          >
          <a class="btn" routerLink="/purchasing/orders"
            ><app-icon name="bag" [size]="16" /> {{ 'purchasing.purchaseOrders' | t }}</a
          >
          @if (session.can('purchasing.receive') && session.branch()) {
            <a class="btn primary" routerLink="/purchasing/receipts/new"
              ><app-icon name="plus" [size]="16" /> {{ 'purchasing.receiveGoods' | t }}</a
            >
          }
        </div>
      </div>
      @if (!session.branch()) {
        <app-branch-required [what]="'ui.what.receiving' | t" />
      } @else {
        <div class="card">
          <app-receipts-table [list]="list" />
          <app-pager [list]="list" />
          <p class="card-pad muted small">{{ 'purchasing.recentReceipts' | t }}</p>
        </div>
      }
    </div>
  `,
})
export default class ReceiptsPage {
  protected readonly session = inject(SessionStore);
  protected readonly list = pagedList<GoodsReceipt>(() =>
    this.session.branch() ? { path: '/goods-receipts', query: { recent: true } } : null,
  );
}
