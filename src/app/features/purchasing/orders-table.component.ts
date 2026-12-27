import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Params } from '@angular/router';
import { PurchaseOrder } from '../../core/api/models';
import { PagedList } from '../../core/data/data';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { SHARED } from '../../core/shared';

/** The rows of a list of purchase orders: the everyday list's and the history's. */
@Component({
  selector: 'app-orders-table',
  imports: [TranslatePipe, ...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>{{ 'purchasing.order' | t }}</th>
            <th>{{ 'purchasing.supplier' | t }}</th>
            <th>{{ 'purchasing.ordered' | t }}</th>
            <th>{{ 'purchasing.expected' | t }}</th>
            <th class="right">{{ 'purchasing.lines' | t }}</th>
            <th class="right">{{ 'purchasing.total' | t }}</th>
            <th>{{ 'purchasing.status' | t }}</th>
          </tr>
        </thead>
        <tbody>
          @for (o of list().items(); track o.uid) {
            <tr class="clickable" appRowLink>
              <td>
                <div class="cell-main">
                  <span class="thumb tone-green"><app-icon name="bag" [size]="16" /></span>
                  <div>
                    <a
                      class="row-link"
                      [routerLink]="['/purchasing/orders', o.uid]"
                      [queryParams]="from()"
                      ><b>{{ o.number }}</b></a
                    ><small class="block">{{ 'ui.t.by' | t: { name: o.createdBy } }}</small>
                  </div>
                </div>
              </td>
              <td>{{ o.supplierName }}</td>
              <td class="muted">{{ o.createdAt | day }}</td>
              <td class="muted">{{ o.expectedDate | day }}</td>
              <td class="right">{{ o.lines.length }}</td>
              <td class="right">
                <span class="strong">{{ o.total | money: o.currency }}</span>
                @if (o.currency && o.baseTotal !== undefined && o.total !== o.baseTotal) {
                  <small class="muted block">{{ o.baseTotal | money }}</small>
                }
              </td>
              <td><app-status [value]="o.status" /></td>
            </tr>
          } @empty {
            <tr>
              <td colspan="7">
                <app-empty [for]="list()" icon="bag" [title]="'purchasing.noPurchaseOrders' | t" />
              </td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class OrdersTableComponent {
  readonly list = input.required<PagedList<PurchaseOrder>>();
  /** The history's dates, which the document's page needs to lead back to them. */
  readonly from = input<Params | null>(null);
}
