import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Branch, Supplier } from '../../core/api/models';
import { TenantLogoStore } from '../../core/files/tenant-logo.store';
import { SettingsStore } from '../../core/format/settings.store';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { SessionStore } from '../../core/session/session.store';

/** How the purchasing documents (the order, the goods received note) look on A4, black on white. */
export const PRINT_DOCUMENT = `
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
      .whole {
        white-space: nowrap;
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
`;

/** Prints the page; the browser names a saved PDF after {@code name}, the document's number. */
export function printNamed(name: string): void {
  const title = document.title;
  document.title = name;
  window.addEventListener('afterprint', () => (document.title = title), { once: true });
  window.print();
}

/**
 * The heading every purchasing document shares: the pharmacy and its branch, what the document is,
 * the supplier, and in the content the document's own dates and references (a `dl`).
 */
@Component({
  selector: 'app-print-head',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header>
      <div class="who">
        @if (logo.url(); as url) {
          <img [src]="url" alt="" (error)="$any($event.target).hidden = true" />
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
        <h2>{{ title() }}</h2>
        <p class="number">{{ number() }}</p>
        @if (cancelled()) {
          <p class="cancelled">{{ 'purchasing.print.cancelled' | t }}</p>
        }
      </div>
    </header>
    <section class="parties">
      <div>
        <h3>{{ 'purchasing.supplier' | t }}</h3>
        <p class="strong">{{ supplierName() }}</p>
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
      <ng-content />
    </section>
  `,
  styles: [PRINT_DOCUMENT],
})
export class PrintHeadComponent {
  protected readonly session = inject(SessionStore);
  protected readonly settings = inject(SettingsStore);
  protected readonly logo = inject(TenantLogoStore);
  readonly title = input.required<string>();
  readonly number = input.required<string>();
  readonly cancelled = input(false);
  readonly supplierName = input.required<string>();
  /** The document's branch, whose address and phone head the page; null until it is read. */
  readonly branch = input<Branch | null>(null);
  /** The supplier's record; without it the page still has the name the document kept. */
  readonly supplier = input<Supplier | null>(null);
}
