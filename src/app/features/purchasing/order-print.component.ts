import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Branch, PurchaseOrder, Supplier } from '../../core/api/models';
import { TenantLogoStore } from '../../core/files/tenant-logo.store';
import { FORMAT_PIPES } from '../../core/format/pipes';
import { SettingsStore } from '../../core/format/settings.store';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { SessionStore } from '../../core/session/session.store';

/**
 * The purchase order as the supplier gets it, on A4: `window.print()` prints it (or saves it as a
 * PDF), and the screen never shows it. Black on white whatever the app's theme.
 */
@Component({
  selector: 'app-order-print',
  imports: [TranslatePipe, ...FORMAT_PIPES],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let o = order();
    <article class="doc print-area" data-testid="order-print">
      <header>
        <div class="who">
          @if (logo.url(); as url) {
            <img [src]="url" alt="" />
          }
          <div>
            <p class="name">{{ session.tenant()?.name }}</p>
            <p>{{ branch()?.name ?? session.branch()?.name }}</p>
            @if (branch()?.address; as address) {
              <p>{{ address }}</p>
            }
            @if (branch()?.phone; as phone) {
              <p>{{ 'purchasing.print.phone' | t }}: {{ phone }}</p>
            }
            @if (settings.settings()?.tin; as tin) {
              <p>{{ 'receipt.tin' | t }}: {{ tin }}</p>
            }
            @if (settings.settings()?.vrn; as vrn) {
              <p>{{ 'receipt.vrn' | t }}: {{ vrn }}</p>
            }
            @if (branch()?.licenceNumber; as licence) {
              <p>{{ 'purchasing.print.licence' | t }}: {{ licence }}</p>
            }
          </div>
        </div>
        <div class="what">
          <h2>{{ 'purchasing.purchaseOrder' | t }}</h2>
          <p class="number">{{ o.number }}</p>
          @if (o.status === 'CANCELLED') {
            <p class="cancelled">{{ 'purchasing.print.cancelled' | t }}</p>
          }
        </div>
      </header>
      <section class="parties">
        <div>
          <h3>{{ 'purchasing.supplier' | t }}</h3>
          <p class="strong">{{ o.supplierName }}</p>
          @if (supplier(); as s) {
            @if (s.contactPerson) {
              <p>{{ s.contactPerson }}</p>
            }
            @if (s.address) {
              <p>{{ s.address }}</p>
            }
            @if (s.phone) {
              <p>{{ 'purchasing.print.phone' | t }}: {{ s.phone }}</p>
            }
            @if (s.email) {
              <p>{{ s.email }}</p>
            }
            @if (s.tin) {
              <p>{{ 'receipt.tin' | t }}: {{ s.tin }}</p>
            }
          }
        </div>
        <dl>
          <dt>{{ 'purchasing.print.orderDate' | t }}</dt>
          <dd>{{ o.createdAt | day }}</dd>
          <dt>{{ 'purchasing.print.expected' | t }}</dt>
          <dd>{{ o.expectedDate | day }}</dd>
          <dt>{{ 'purchasing.print.currency' | t }}</dt>
          <dd>{{ o.currency }}</dd>
        </dl>
      </section>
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
  styles: `
    .doc {
      display: none;
    }
    @media print {
      .doc {
        display: block;
        color: #000;
        background: #fff;
        font-size: 10pt;
        line-height: 1.4;
      }
      h2,
      h3,
      p,
      dl,
      dd {
        margin: 0;
        color: #000;
      }
      .name {
        font-size: 16pt;
        font-weight: 700;
        line-height: 1.25;
      }
      h2 {
        font-size: 14pt;
        text-transform: uppercase;
      }
      h3 {
        font-size: 8.5pt;
        text-transform: uppercase;
        color: #444;
      }
      header,
      .parties {
        display: flex;
        justify-content: space-between;
        gap: 10mm;
      }
      header {
        border-bottom: 0.6mm solid #000;
        padding-bottom: 4mm;
      }
      .who {
        display: flex;
        gap: 4mm;
      }
      img {
        max-width: 32mm;
        max-height: 22mm;
        object-fit: contain;
      }
      .what {
        text-align: right;
        white-space: nowrap;
      }
      .number {
        font-size: 12pt;
        font-weight: 600;
      }
      .cancelled {
        display: inline-block;
        margin-top: 1mm;
        padding: 0.5mm 3mm;
        border: 0.5mm solid #000;
        font-weight: 700;
        text-transform: uppercase;
      }
      .strong {
        font-weight: 600;
      }
      .parties {
        margin: 5mm 0;
      }
      dl {
        display: grid;
        grid-template-columns: auto auto;
        gap: 0.5mm 4mm;
        align-content: start;
      }
      dt {
        color: #444;
      }
      dd {
        text-align: right;
        font-weight: 600;
      }
      table {
        width: 100%;
        border-collapse: collapse;
      }
      th,
      td {
        border: 0.2mm solid #888;
        padding: 1.6mm 2mm;
        text-align: left;
        vertical-align: top;
        color: #000;
      }
      th {
        font-size: 9pt;
        border-bottom: 0.5mm solid #000;
      }
      .wide {
        width: 36%;
      }
      .end {
        text-align: right;
        white-space: nowrap;
      }
      .total td {
        font-weight: 700;
        border-top: 0.5mm solid #000;
      }
      tr,
      .by,
      .note {
        break-inside: avoid;
      }
      .note {
        margin-top: 4mm;
        white-space: pre-line;
      }
      .by {
        margin-top: 8mm;
      }
    }
  `,
})
export class OrderPrintComponent {
  protected readonly session = inject(SessionStore);
  protected readonly settings = inject(SettingsStore);
  protected readonly logo = inject(TenantLogoStore);
  readonly order = input.required<PurchaseOrder>();
  /** The ordering branch, whose address and phone head the page; null until it is read. */
  readonly branch = input<Branch | null>(null);
  /** The supplier's record; without it the page still has the name the order kept. */
  readonly supplier = input<Supplier | null>(null);
}
