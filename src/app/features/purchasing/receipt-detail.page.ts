import { SettingsStore } from '../../core/format/settings.store';
import { ChangeDetectionStrategy, Component, input, inject } from '@angular/core';
import { AttachmentsComponent } from '../../core/files/attachments.component';
import { SessionStore } from '../../core/session/session.store';
import { Branch, GoodsReceipt, Supplier } from '../../core/api/models';
import { loaded } from '../../core/data/data';
import { SHARED } from '../../core/shared';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { SupplierDebitNotesComponent } from '../finance/debit-notes';
import { printNamed } from './print-document';
import { ReceiptPrintComponent } from './receipt-print.component';

@Component({
  selector: 'app-receipt-detail',
  imports: [
    TranslatePipe,
    ...SHARED,
    AttachmentsComponent,
    SupplierDebitNotesComponent,
    ReceiptPrintComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      @if (receipt.value(); as r) {
        <app-receipt-print [receipt]="r" [branch]="branch.value()" [supplier]="supplier.value()" />
        <div class="page-head no-print">
          <div>
            @if (from() || to()) {
              <a
                class="muted row"
                routerLink="/purchasing/receipts/history"
                [queryParams]="{ from: from(), to: to() }"
                ><app-icon name="arrow-left" [size]="15" /> {{ 'purchasing.grnHistory' | t }}</a
              >
            } @else {
              <a class="muted row" routerLink="/purchasing/receipts"
                ><app-icon name="arrow-left" [size]="15" /> {{ 'purchasing.goodsReceipts' | t }}</a
              >
            }
            <h1 style="margin-top:6px">{{ r.number }}</h1>
            <p class="sub">
              {{ r.supplierName }} ·
              {{
                'ui.t.receivedBy'
                  | t: { when: r.createdAt | when, by: r.createdByName || r.createdBy }
              }}
            </p>
          </div>
          <div class="actions">
            @if (r.purchaseOrderUid) {
              <a class="btn" [routerLink]="['/purchasing/orders', r.purchaseOrderUid]"
                ><app-icon name="bag" [size]="16" /> {{ r.purchaseOrderNumber }}</a
              >
            }
            <button
              class="btn"
              type="button"
              data-testid="print-receipt"
              [disabled]="branch.loading() || supplier.loading()"
              (click)="print(r.number)"
            >
              <app-icon name="printer" [size]="16" /> {{ 'purchasing.printPdf' | t }}
            </button>
          </div>
        </div>
        <div class="card no-print">
          <div class="card-pad dl">
            <div>
              <dt>{{ 'purchasing.supplier' | t }}</dt>
              <dd>{{ r.supplierName }}</dd>
            </div>
            <div>
              <dt>{{ 'purchasing.supplierInvoice' | t }}</dt>
              <dd>{{ r.supplierInvoiceNumber ?? '—' }}</dd>
            </div>
            <div>
              <dt>{{ 'purchasing.purchaseOrder' | t }}</dt>
              <dd>{{ r.purchaseOrderNumber ?? '—' }}</dd>
            </div>
            <div>
              <dt>{{ 'purchasing.total' | t }}</dt>
              <dd>{{ r.total | money: r.currency }}</dd>
            </div>
            @if (r.noCostLines) {
              <div>
                <dt>{{ 'stock.noCost.label' | t }}</dt>
                <dd data-testid="receipt-no-cost">
                  {{
                    'stock.noCost.lines' | t: { lines: r.noCostLines, units: r.noCostQuantity ?? 0 }
                  }}
                </dd>
              </div>
            }
            @if (r.vatTotal) {
              <div>
                <dt>{{ 'vat.onTheInvoice' | t }}</dt>
                <dd data-testid="receipt-vat-total">{{ r.vatTotal | money: r.currency }}</dd>
              </div>
            }
            @if (r.currency !== base()) {
              <div>
                <dt>{{ 'purchasing.rate' | t }}</dt>
                <dd>1 {{ r.currency }} = {{ r.exchangeRate | num }} {{ base() }}</dd>
              </div>
              <div>
                <dt>{{ 'ui.t.inBase' | t: { base: base() } }}</dt>
                <dd class="strong">{{ r.baseTotal | money }}</dd>
              </div>
            }
          </div>
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>{{ 'purchasing.product' | t }}</th>
                  <th>{{ 'purchasing.batch' | t }}</th>
                  <th>{{ 'purchasing.expiry' | t }}</th>
                  <th class="right">{{ 'purchasing.ordered' | t }}</th>
                  <th class="right">{{ 'purchasing.received' | t }}</th>
                  <th class="right">{{ 'purchasing.unitCost' | t }}</th>
                  <th class="right">{{ 'purchasing.lineTotal' | t }}</th>
                </tr>
              </thead>
              <tbody>
                @for (l of r.lines; track $index) {
                  <tr>
                    <td class="strong">
                      {{ l.productName }}
                      @if (l.noCost) {
                        <span class="badge green" data-testid="no-cost-line">{{
                          'stock.noCost.label' | t
                        }}</span>
                      }
                    </td>
                    <td class="mono">{{ l.batchNumber }}</td>
                    <td>{{ l.expiryDate | day }}</td>
                    <td class="right">{{ l.orderedQuantity ?? '—' }}</td>
                    <td class="right">{{ l.quantity }}</td>
                    <td class="right">
                      {{ l.unitCost | money: r.currency }}
                      @if (r.currency !== base()) {
                        <small class="muted block">{{ l.baseUnitCost | money }}</small>
                      }
                    </td>
                    <td class="right strong">{{ l.lineTotal | money: r.currency }}</td>
                  </tr>
                }
              </tbody>
              <tfoot>
                <tr>
                  <td colspan="6">{{ 'purchasing.total' | t }}</td>
                  <td class="right">{{ r.total | money: r.currency }}</td>
                </tr>
                @if (r.currency !== base()) {
                  <tr class="muted">
                    <td colspan="6">{{ 'ui.t.stockCostIn' | t: { base: base() } }}</td>
                    <td class="right">{{ r.baseTotal | money }}</td>
                  </tr>
                }
              </tfoot>
            </table>
          </div>
          @if (r.note) {
            <div class="card-pad muted">{{ 'ui.t.note' | t: { note: r.note } }}</div>
          }
        </div>
        <!-- The supplier's extra charges on this receipt (web#76). -->
        <app-supplier-debit-notes class="no-print" [receipt]="r" />
        <app-attachments
          class="block mt no-print"
          ownerType="GOODS_RECEIPT"
          [ownerUid]="r.uid"
          purpose="INVOICE"
          [canManage]="session.can('purchasing.receive')"
        />
      } @else {
        <app-empty
          [for]="receipt"
          icon="download"
          [title]="'purchasing.goodsReceiptNotFound' | t"
        />
      }
    </div>
  `,
})
export default class ReceiptDetailPage {
  protected readonly base = inject(SettingsStore).currency;
  protected readonly session = inject(SessionStore);
  readonly uid = input.required<string>();
  /** The days of the history the receipt was opened from, to go back to it. */
  readonly from = input<string | undefined>();
  readonly to = input<string | undefined>();
  protected readonly receipt = loaded<GoodsReceipt>(() => ({
    path: `/goods-receipts/${this.uid()}`,
  }));

  /** Who received the goods and from whom, in full, for the printed copy. */
  protected readonly branch = loaded<Branch>(() => {
    const branch = this.receipt.value()?.branchUid;
    return branch ? { path: `/branches/${branch}` } : null;
  });
  protected readonly supplier = loaded<Supplier>(() => {
    const supplier = this.receipt.value()?.supplierUid;
    return supplier && this.session.can('partners.view')
      ? { path: `/suppliers/${supplier}` }
      : null;
  });
  protected readonly print = printNamed;
}
