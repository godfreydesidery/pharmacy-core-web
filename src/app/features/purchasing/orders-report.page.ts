import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { PurchaseOrder, PurchaseOrderStatus } from '../../core/api/models';
import { pagedList } from '../../core/data/data';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { SessionStore } from '../../core/session/session.store';
import { SHARED } from '../../core/shared';
import { DateRangeComponent, isPeriod, thisMonth } from './date-range.component';
import { OrdersTableComponent } from './orders-table.component';

const STATUSES: PurchaseOrderStatus[] = ['ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'];

/** Every purchase order of the branch made between two days, to open and print. */
@Component({
  selector: 'app-orders-report',
  imports: [TranslatePipe, ...SHARED, DateRangeComponent, OrdersTableComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <a class="muted row" routerLink="/purchasing/orders"
            ><app-icon name="arrow-left" [size]="15" /> {{ 'purchasing.purchaseOrders' | t }}</a
          >
          <h1 style="margin-top:6px">{{ 'purchasing.ordersReport' | t }}</h1>
          <p class="sub">
            {{ 'purchasing.ordersReportSub' | t: { branch: session.branch()?.name ?? '—' } }}
          </p>
        </div>
      </div>
      @if (!session.branch()) {
        <app-branch-required [what]="'ui.what.purchasing' | t" />
      } @else {
        <div class="card">
          <div class="toolbar" style="align-items: flex-end">
            <app-date-range [range]="range()" />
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
          <app-orders-table [list]="list" [from]="range()" />
          <app-pager [list]="list" />
        </div>
      }
    </div>
  `,
})
export default class OrdersReportPage {
  protected readonly session = inject(SessionStore);
  /** The days in the page's address. */
  readonly from = input<string | undefined>();
  readonly to = input<string | undefined>();
  protected readonly range = computed(() => {
    const usual = thisMonth();
    return { from: this.from() || usual.from, to: this.to() || usual.to };
  });
  protected readonly statuses = STATUSES;
  protected readonly status = signal('');
  protected readonly list = pagedList<PurchaseOrder>(() =>
    this.session.branch() && isPeriod(this.range())
      ? { path: '/purchase-orders', query: { ...this.range(), status: this.status() } }
      : null,
  );
}
