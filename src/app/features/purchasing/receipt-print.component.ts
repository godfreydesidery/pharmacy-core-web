import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Branch, GoodsReceipt, Supplier } from '../../core/api/models';
import { FORMAT_PIPES } from '../../core/format/pipes';
import { SettingsStore } from '../../core/format/settings.store';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { PRINT_DOCUMENT, PrintHeadComponent } from './print-document';

/** The goods received note on A4, headed as the purchase order is; the screen never shows it. */
@Component({
  selector: 'app-receipt-print',
  imports: [TranslatePipe, PrintHeadComponent, ...FORMAT_PIPES],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let r = receipt();
    <article class="doc print-area" data-testid="receipt-print">
      <app-print-head
        [title]="'purchasing.grn.title' | t"
        [number]="r.number"
        [supplierName]="r.supplierName"
        [branch]="branch()"
        [supplier]="supplier()"
      >
        <dl>
          <dt>{{ 'purchasing.grn.orderNumber' | t }}</dt>
          <dd>{{ r.purchaseOrderNumber ?? '—' }}</dd>
          <dt>{{ 'purchasing.supplierInvoiceNo' | t }}</dt>
          <dd>{{ r.supplierInvoiceNumber ?? '—' }}</dd>
          <dt>{{ 'purchasing.grn.receivedOn' | t }}</dt>
          <dd>{{ r.createdAt | when }}</dd>
          <dt>{{ 'purchasing.print.currency' | t }}</dt>
          <dd>{{ r.currency }}</dd>
          @if (r.currency !== base()) {
            <dt>{{ 'purchasing.rate' | t }}</dt>
            <dd>1 {{ r.currency }} = {{ r.exchangeRate | num }} {{ base() }}</dd>
          }
        </dl>
      </app-print-head>
      <table>
        <thead>
          <tr>
            <th>{{ 'purchasing.sn' | t }}</th>
            <th class="item">{{ 'purchasing.product' | t }}</th>
            <th>{{ 'purchasing.batch' | t }}</th>
            <th>{{ 'purchasing.expiry' | t }}</th>
            <th class="end">{{ 'purchasing.grn.ordered' | t }}</th>
            <th class="end">{{ 'purchasing.grn.received' | t }}</th>
            <th class="end">{{ 'purchasing.unitCost' | t }}</th>
            <th class="end">{{ 'purchasing.lineTotal' | t }}</th>
          </tr>
        </thead>
        <tbody>
          @for (l of r.lines; track $index) {
            <tr>
              <td>{{ $index + 1 }}</td>
              <td>{{ l.productName }}</td>
              <td>{{ l.batchNumber }}</td>
              <td class="whole">{{ l.expiryDate | day }}</td>
              <td class="end">
                {{
                  l.orderedQuantity === null || l.orderedQuantity === undefined
                    ? '—'
                    : (l.orderedQuantity | num)
                }}
              </td>
              <td class="end">{{ l.quantity | num }}</td>
              <td class="end">{{ l.unitCost | money: r.currency }}</td>
              <td class="end">{{ l.lineTotal | money: r.currency }}</td>
            </tr>
          }
          @if (r.vatTotal) {
            <tr>
              <td colspan="7">{{ 'vat.onTheInvoice' | t }}</td>
              <td class="end">{{ r.vatTotal | money: r.currency }}</td>
            </tr>
          }
          <tr class="total">
            <td colspan="7">{{ 'purchasing.total' | t }}</td>
            <td class="end">{{ r.total | money: r.currency }}</td>
          </tr>
        </tbody>
      </table>
      @if (r.note) {
        <p class="note">{{ 'ui.t.note' | t: { note: r.note } }}</p>
      }
      <p class="by">
        {{ 'purchasing.grn.receivedBy' | t }}: <b>{{ r.createdByName || r.createdBy }}</b>
      </p>
    </article>
  `,
  styles: [
    PRINT_DOCUMENT,
    `
      .item {
        width: 27%;
      }
      th.end {
        white-space: normal;
      }
    `,
  ],
})
export class ReceiptPrintComponent {
  protected readonly base = inject(SettingsStore).currency;
  readonly receipt = input.required<GoodsReceipt>();
  /** The receiving branch, whose address and phone head the page; null until it is read. */
  readonly branch = input<Branch | null>(null);
  /** The supplier's record; without it the page still has the name the receipt kept. */
  readonly supplier = input<Supplier | null>(null);
}
