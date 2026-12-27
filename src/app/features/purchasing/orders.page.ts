import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { PurchaseOrder, PurchaseOrderStatus } from '../../core/api/models';
import { pagedList } from '../../core/data/data';
import { SHARED } from '../../core/shared';
import { SessionStore } from '../../core/session/session.store';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { OrdersTableComponent } from './orders-table.component';

/** The everyday list has no cancelled order: those are in the orders report. */
const STATUSES: PurchaseOrderStatus[] = ['ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED'];

@Component({
  selector: 'app-purchase-orders',
  imports: [TranslatePipe, ...SHARED, OrdersTableComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1>{{ 'purchasing.purchaseOrders' | t }}</h1>
          <p class="sub">
            {{ 'ui.t.ordersSub' | t: { branch: session.branch()?.name ?? '—' } }}
          </p>
        </div>
        <div class="actions">
          <a class="btn" routerLink="/purchasing/orders/report" data-testid="orders-report"
            ><app-icon name="calendar" [size]="16" /> {{ 'purchasing.ordersReport' | t }}</a
          >
          <a class="btn" routerLink="/purchasing/receipts"
            ><app-icon name="download" [size]="16" /> {{ 'purchasing.goodsReceipts' | t }}</a
          >
          @if (session.can('purchasing.manage') && session.branch()) {
            <a class="btn primary" routerLink="/purchasing/orders/new"
              ><app-icon name="plus" [size]="16" /> {{ 'purchasing.newOrder' | t }}</a
            >
          }
        </div>
      </div>
      @if (!session.branch()) {
        <app-branch-required [what]="'ui.what.purchasing' | t" />
      } @else {
        <div class="card">
          <div class="toolbar">
            <div class="chips">
              <button
                type="button"
                class="chip"
                [class.active]="!status()"
                (click)="status.set('')"
              >
                {{ 'purchasing.all' | t }}
              </button>
              @for (s of statuses; track s) {
                <button
                  type="button"
                  class="chip"
                  [class.active]="status() === s"
                  (click)="status.set(s)"
                >
                  {{ s | label }}
                </button>
              }
            </div>
          </div>
          <app-orders-table [list]="list" />
          <app-pager [list]="list" />
          <p class="card-pad muted small">{{ 'purchasing.recentOrders' | t }}</p>
        </div>
      }
    </div>
  `,
})
export default class OrdersPage {
  protected readonly session = inject(SessionStore);
  protected readonly statuses = STATUSES;
  protected readonly status = signal('');
  protected readonly list = pagedList<PurchaseOrder>(() =>
    this.session.branch()
      ? { path: '/purchase-orders', query: { recent: true, status: this.status() } }
      : null,
  );
}
