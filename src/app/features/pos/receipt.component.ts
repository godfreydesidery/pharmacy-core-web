import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Sale } from '../../core/api/models';
import { SettingsStore } from '../../core/format/settings.store';
import { FORMAT_PIPES } from '../../core/format/pipes';
import { LogoComponent } from '../../core/layout/logo.component';
import { SessionStore } from '../../core/session/session.store';
import { TenantLogoStore } from '../../core/files/tenant-logo.store';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { FiscalBlockComponent } from './fiscal-block.component';

/** A printable receipt; `window.print()` prints only `.print-area`. */
@Component({
  selector: 'app-receipt',
  imports: [TranslatePipe, LogoComponent, FiscalBlockComponent, ...FORMAT_PIPES],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="receipt print-area">
      <div class="center">
        @if (logo.url(); as url) {
          <img class="receipt-logo" [src]="url" alt="" />
        } @else {
          <app-logo [size]="36" />
        }
      </div>
      <b class="center block">{{ session.tenant()?.name }}</b>
      <div class="center muted small">{{ sale().branchName }}</div>
      <!-- A VAT-registered seller's TIN and VRN are on every receipt (VAT Act 2014; QA-FIN-3). -->
      @if (settings.settings()?.tin || settings.settings()?.vrn) {
        <div class="center muted small" data-testid="receipt-tax-ids">
          @if (settings.settings()?.tin; as tin) {
            <span>{{ 'receipt.tin' | t }}: {{ tin }}</span>
          }
          @if (settings.settings()?.vrn; as vrn) {
            <span>· {{ 'receipt.vrn' | t }}: {{ vrn }}</span>
          }
        </div>
      }
      <div class="row between small muted">
        <span>{{ sale().number }}</span><span>{{ sale().createdAt | when }}</span>
      </div>
      <div class="small muted">
        {{ 'ui.t.customer' | t: { name: sale().customerName ?? ('ui.l.walkInCustomer' | t) } }} ·
        {{ 'ui.t.cashier' | t: { name: sale().cashierName } }}
      </div>
      @if (sale().priceListName && sale().priceListName !== 'Normal Sale') {
        <div class="small muted" data-testid="receipt-plan">
          {{ 'receipt.pricePlan' | t }}: {{ sale().priceListName }}
        </div>
      }
      <table>
        <thead>
          <tr>
            <th>{{ 'pos.item' | t }}</th>
            <th class="right">{{ 'pos.qty' | t }}</th>
            <th class="right">{{ 'pos.amount' | t }}</th>
          </tr>
        </thead>
        <tbody>
          @for (line of sale().lines; track line.uid) {
            <tr>
              <td>
                {{ line.productName }}
                <div class="faint small">
                  @if (line.serialNumbers.length) {
                    {{ 'receipt.serials' | t: { serials: line.serialNumbers.join(', ') } }}
                  } @else if (line.expiryDate) {
                    {{
                      'receipt.batchExpiry'
                        | t: { batch: line.batchNumber, date: line.expiryDate | day }
                    }}
                  } @else if (line.batchNumber && line.batchNumber !== '-') {
                    {{ 'receipt.batch' | t: { batch: line.batchNumber } }}
                  }
                  @if (line.warrantyEndsOn) {
                    <div>{{ 'ui.t.warrantyUntil' | t: { date: line.warrantyEndsOn | day } }}</div>
                  }
                </div>
              </td>
              <td class="right">{{ line.quantity }}</td>
              <td class="right">{{ line.lineTotal | money }}</td>
            </tr>
          }
        </tbody>
      </table>
      <div class="totals">
        <div class="row between">
          <span class="muted">{{ 'pos.subtotal' | t }}</span><span>{{
            sale().subtotal | money
          }}</span>
        </div>
        @if (sale().discountTotal) {
          <div class="row between">
            <span class="muted">{{ 'pos.discount2' | t }}</span><span
              >− {{ sale().discountTotal | money }}</span
            >
          </div>
        }
        <div class="row between">
          <span class="muted">{{
            (taxIncluded() ? 'pos.vatIncluded' : 'pos.tax') | t
          }}</span><span>{{ sale().taxTotal | money }}</span>
        </div>
        <div class="row between grand">
          <span>{{ 'pos.total' | t }}</span><span>{{ sale().total | money }}</span>
        </div>
        @for (p of sale().payments; track $index) {
          <div class="row between small">
            <span class="muted"
              >{{
                p.channel
                  ? ('till.channel.' + p.channel | t: null : p.channel)
                  : (p.method | label)
              }}{{ p.reference ? ' · ' + p.reference : '' }}</span
            ><span
              >{{ p.amount | money: p.currency ?? undefined }}
              @if (p.currency && p.baseAmount !== undefined && p.amount !== p.baseAmount) {
                <small class="muted">({{ p.baseAmount | money }})</small>
              }
            </span>
          </div>
        }
        @if (sale().changeDue) {
          <div class="row between strong">
            <span>{{ 'pos.change' | t }}</span><span>{{ sale().changeDue | money }}</span>
          </div>
        }
      </div>
      <app-fiscal-block [sale]="sale()" />
      <p class="center muted small footer">
        {{ settings.settings()?.receiptFooter ?? ('ui.l.thankYouGetWellSoon' | t) }}
      </p>
    </div>
  `,
  styles: `
    .receipt-logo {
      max-width: 120px;
      max-height: 56px;
      object-fit: contain;
    }
    .receipt {
      max-width: 360px;
      margin: 0 auto;
      font-size: 13px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .block {
      display: block;
    }
    .small {
      font-size: 11.5px;
    }
    .between {
      justify-content: space-between;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 8px 0;
    }
    th {
      text-align: left;
      font-size: 11.5px;
      color: var(--muted);
      border-bottom: 1px solid var(--border);
      padding: 6px 4px;
    }
    td {
      padding: 6px 4px;
      border-bottom: 1px dashed var(--border);
      vertical-align: top;
    }
    .grand {
      font-size: 16px;
      font-weight: 700;
      border-top: 1px dashed var(--border-strong);
      padding-top: 8px;
      margin-top: 4px;
    }
    .footer {
      margin-top: 10px;
    }
    /*
     * 80 mm thermal printers (UX-15): about 72 mm can be printed. Black on white only (thermal
     * heads print no grey), a narrow column, small margins (the 'receipt' page in styles.scss),
     * and no line split over a cut.
     */
    @media print {
      .receipt {
        page: receipt;
        /* 72 mm of print and the roll's margins, which leave the browser no room for its footer. */
        width: 80mm;
        max-width: 80mm;
        padding: 3mm 4mm !important;
        margin: 0;
        gap: 2mm;
        color: #000;
        font-size: 10pt;
        line-height: 1.25;
      }
      .small {
        font-size: 8.5pt;
      }
      .muted,
      .faint,
      th {
        color: #000;
      }
      .receipt-logo {
        max-width: 40mm;
        max-height: 14mm;
      }
      table {
        margin: 1mm 0;
      }
      th,
      td {
        padding: 1mm 0.5mm;
        border-color: #000;
      }
      tr,
      .row {
        break-inside: avoid;
      }
      .grand {
        font-size: 12pt;
        border-color: #000;
      }
    }
  `,
})
export class ReceiptComponent {
  protected readonly session = inject(SessionStore);
  protected readonly logo = inject(TenantLogoStore);
  protected readonly settings = inject(SettingsStore);
  readonly sale = input.required<Sale>();
  /**
   * The sale's prices included VAT: its total is the subtotal less the discount, the tax inside.
   * Read from the sale itself, so a receipt printed later shows how that sale was priced.
   */
  protected readonly taxIncluded = computed(() => {
    const s = this.sale();
    return s.taxTotal > 0 && Math.abs(s.total - (s.subtotal - s.discountTotal)) < 0.005;
  });
}
