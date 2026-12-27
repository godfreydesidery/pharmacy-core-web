import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Params } from '@angular/router';
import { GoodsReceipt } from '../../core/api/models';
import { PagedList } from '../../core/data/data';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { SHARED } from '../../core/shared';

/** The rows of a list of goods receipts: the everyday list's and the history's. */
@Component({
  selector: 'app-receipts-table',
  imports: [TranslatePipe, ...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>{{ 'purchasing.receipt' | t }}</th>
            <th>{{ 'purchasing.supplier' | t }}</th>
            <th>{{ 'purchasing.supplierInvoice' | t }}</th>
            <th>{{ 'purchasing.purchaseOrder' | t }}</th>
            <th>{{ 'purchasing.received' | t }}</th>
            <th class="right">{{ 'purchasing.lines' | t }}</th>
            <th class="right">{{ 'purchasing.total' | t }}</th>
          </tr>
        </thead>
        <tbody>
          @for (r of list().items(); track r.uid) {
            <tr class="clickable" appRowLink>
              <td>
                <div class="cell-main">
                  <span class="thumb tone-teal"><app-icon name="download" [size]="16" /></span>
                  <div>
                    <a
                      class="row-link"
                      [routerLink]="['/purchasing/receipts', r.uid]"
                      [queryParams]="from()"
                      ><b>{{ r.number }}</b></a
                    ><small class="block">{{ 'ui.t.by' | t: { name: r.createdBy } }}</small>
                  </div>
                </div>
              </td>
              <td>{{ r.supplierName }}</td>
              <td>{{ r.supplierInvoiceNumber ?? '—' }}</td>
              <td>{{ r.purchaseOrderNumber ?? '—' }}</td>
              <td class="muted">{{ r.createdAt | when }}</td>
              <td class="right">{{ r.lines.length }}</td>
              <td class="right">
                <span class="strong">{{ r.total | money: r.currency }}</span>
                @if (r.currency && r.baseTotal !== undefined && r.total !== r.baseTotal) {
                  <small class="muted block">{{ r.baseTotal | money }}</small>
                }
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="7">
                <app-empty
                  [for]="list()"
                  icon="download"
                  [title]="'purchasing.noGoodsReceivedYet' | t"
                />
              </td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class ReceiptsTableComponent {
  readonly list = input.required<PagedList<GoodsReceipt>>();
  /** The history's dates, which the document's page needs to lead back to them. */
  readonly from = input<Params | null>(null);
}
