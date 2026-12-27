import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Branch, PurchaseOrder, Supplier } from '../../core/api/models';
import { FORMAT_PIPES } from '../../core/format/pipes';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { PRINT_DOCUMENT, PrintHeadComponent } from './print-document';

/**
 * The purchase order as the supplier gets it, on A4: `window.print()` prints it (or saves it as a
 * PDF), and the screen never shows it. Black on white whatever the app's theme.
 */
@Component({
  selector: 'app-order-print',
  imports: [TranslatePipe, PrintHeadComponent, ...FORMAT_PIPES],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let o = order();
    <article class="doc print-area" data-testid="order-print">
      <app-print-head
        [title]="'purchasing.purchaseOrder' | t"
        [number]="o.number"
        [cancelled]="o.status === 'CANCELLED'"
        [supplierName]="o.supplierName"
        [branch]="branch()"
        [supplier]="supplier()"
      >
        <dl>
          <dt>{{ 'purchasing.print.orderDate' | t }}</dt>
          <dd>{{ o.createdAt | day }}</dd>
          <dt>{{ 'purchasing.print.expected' | t }}</dt>
          <dd>{{ o.expectedDate | day }}</dd>
          <dt>{{ 'purchasing.print.currency' | t }}</dt>
          <dd>{{ o.currency }}</dd>
        </dl>
      </app-print-head>
      <table>
        <thead>
          <tr>
            <th>{{ 'purchasing.sn' | t }}</th>
            <th class="wide">{{ 'purchasing.product' | t }}</th>
            <th>{{ 'catalogue.packSize' | t }}</th>
            <th class="end">{{ 'purchasing.print.quantity' | t }}</th>
            <th class="end">{{ 'purchasing.unitCost' | t }}</th>
            <th class="end">{{ 'purchasing.lineTotal' | t }}</th>
          </tr>
        </thead>
        <tbody>
          @for (l of o.lines; track l.uid) {
            <tr>
              <td>{{ $index + 1 }}</td>
              <td>{{ l.productName }}</td>
              <td>{{ l.packSize || '—' }}</td>
              <td class="end">{{ l.quantity | num }}</td>
              <td class="end">{{ l.unitCost | money: o.currency }}</td>
              <td class="end">{{ l.lineTotal | money: o.currency }}</td>
            </tr>
          }
          <tr class="total">
            <td colspan="5">{{ 'purchasing.total' | t }}</td>
            <td class="end">{{ o.total | money: o.currency }}</td>
          </tr>
        </tbody>
      </table>
      @if (o.note) {
        <p class="note">{{ 'ui.t.note' | t: { note: o.note } }}</p>
      }
      <p class="by">
        {{ 'purchasing.print.preparedBy' | t }}: <b>{{ o.createdByName || o.createdBy }}</b>
      </p>
    </article>
  `,
  styles: [PRINT_DOCUMENT],
})
export class OrderPrintComponent {
  readonly order = input.required<PurchaseOrder>();
  /** The ordering branch, whose address and phone head the page; null until it is read. */
  readonly branch = input<Branch | null>(null);
  /** The supplier's record; without it the page still has the name the order kept. */
  readonly supplier = input<Supplier | null>(null);
}
