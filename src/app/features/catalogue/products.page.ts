import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Category, Product } from '../../core/api/models';
import { debounced, loaded, pagedList } from '../../core/data/data';
import { SHARED } from '../../core/shared';
import { productTypeOf } from '../../core/ui/product-types';
import { SessionStore } from '../../core/session/session.store';
import { TranslatePipe } from '../../core/i18n/t.pipe';

@Component({
  selector: 'app-products',
  imports: [TranslatePipe, ...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1>{{ 'catalogue.products' | t }}</h1>
          <p class="sub">{{ 'catalogue.thePharmacySCatalogueSharedBy' | t }}</p>
        </div>
        <div class="actions">
          <app-export [list]="list" />
          <app-import
            path="/products/import"
            permission="catalogue.manage"
            [noBranch]="true"
            title="ui.import.products"
            (imported)="list.reload()"
          />
          @if (session.can('catalogue.manage')) {
            <a class="btn primary" routerLink="new"
              ><app-icon name="plus" [size]="16" /> {{ 'catalogue.addProduct' | t }}</a
            >
          }
        </div>
      </div>
      <div class="card">
        <div class="toolbar">
          <label class="search"
            ><app-icon name="search" [size]="16" /><input
              [placeholder]="'catalogue.nameGenericBrandSkuOrGtin' | t"
              (input)="q.set($any($event.target).value)"
          /></label>
          <!-- Always there, filled when the categories arrive: a filter appearing late moved the
               toolbar and pushed the list down on a phone (QA-PERF-1). -->
          <select
            class="select"
            style="width:auto"
            [attr.aria-label]="'catalogue.category' | t"
            [disabled]="!categories.value()"
            (change)="categoryUid.set($any($event.target).value)"
          >
            <option value="">{{ 'catalogue.allCategories' | t }}</option>
            @for (c of categories.value() ?? []; track c.uid) {
              <option [value]="c.uid">{{ c.path }}</option>
            }
          </select>
          <select
            class="select"
            style="width:auto"
            (change)="active.set($any($event.target).value)"
          >
            <option value="">{{ 'catalogue.activeAndInactive' | t }}</option>
            <option value="true">{{ 'catalogue.active' | t }}</option>
            <option value="false">{{ 'catalogue.inactive' | t }}</option>
          </select>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>{{ 'catalogue.code' | t }}</th>
                <th>{{ 'catalogue.product' | t }}</th>
                <th>{{ 'catalogue.category' | t }}</th>
                <th>{{ 'catalogue.formModel' | t }}</th>
                <th>{{ 'catalogue.manufacturer' | t }}</th>
                <th>{{ 'catalogue.schedule' | t }}</th>
                @if (seesCost()) {
                  <th class="right">{{ 'catalogue.cost' | t }}</th>
                }
                <th class="right">{{ 'catalogue.price' | t }}</th>
                <th>{{ 'catalogue.status' | t }}</th>
              </tr>
            </thead>
            <tbody>
              @for (p of list.items(); track p.uid) {
                <tr class="clickable" appRowLink>
                  <td class="mono">{{ p.sku ?? '—' }}</td>
                  <td>
                    <div class="cell-main">
                      <span
                        class="thumb tone-{{ typeOf(p).tone }}"
                        [title]="'ui.ptype.' + typeOf(p).code | t: null : typeOf(p).label"
                        ><app-icon [name]="typeOf(p).icon" [size]="16"
                      /></span>
                      <div>
                        <a class="row-link" [routerLink]="[p.uid]"
                          ><b>{{ p.name }}</b></a
                        ><small
                          >{{ p.genericName ?? p.brand ?? ''
                          }}{{ p.atcCode ? ' · ' + p.atcCode : '' }}
                          @if (p.tmdaRegistrationNumber) {
                            ·
                            <span [title]="'catalogue.tmdaRegistration' | t"
                              >{{ 'catalogue.tmdaShort' | t }} {{ p.tmdaRegistrationNumber }}</span
                            >
                          }
                        </small>
                      </div>
                      @if (p.trackingMode === 'SERIAL') {
                        <span class="badge purple" [title]="'catalogue.trackedBySerialNumber' | t"
                          >S/N</span
                        >
                      }
                    </div>
                  </td>
                  <td>{{ p.categoryName ?? '—' }}</td>
                  <td class="muted">
                    @if (p.productType === 'MEDICINE' || !p.productType) {
                      {{ p.dosageForm | label }}{{ p.strength ? ' · ' + p.strength : '' }}
                    } @else {
                      {{ p.model ?? (p.unitOfMeasure | label)
                      }}{{
                        p.warrantyMonths
                          ? ' · ' + p.warrantyMonths + ('ui.l.preMoWarranty' | t)
                          : ''
                      }}
                    }
                  </td>
                  <td>{{ p.manufacturerName ?? '—' }}</td>
                  <td><app-status [value]="p.schedule" /></td>
                  @if (seesCost()) {
                    <td class="right">{{ p.costPrice | money }}</td>
                  }
                  <td class="right strong">{{ p.sellingPrice | money }}</td>
                  <td><app-status [value]="p.active ? 'ACTIVE' : 'INACTIVE'" /></td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="9">
                    <app-empty
                      [for]="list"
                      [rowHeight]="60"
                      icon="pill"
                      [title]="'catalogue.noProducts' | t"
                      [text]="'ui.empty.products' | t"
                    />
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-pager [list]="list" />
      </div>
    </div>
  `,
})
export default class ProductsPage {
  protected readonly session = inject(SessionStore);
  /** Cost prices, for those who may see them (QA-AUTH-5). */
  protected readonly seesCost = computed(() => this.session.can('inventory.cost'));
  protected readonly q = signal('');
  protected readonly categoryUid = signal('');
  protected readonly active = signal('');
  private readonly query = debounced(this.q);
  protected readonly categories = loaded<Category[]>(() => ({
    path: '/categories',
    options: { noBranch: true },
  }));
  protected readonly list = pagedList<Product>(() => ({
    path: '/products',
    query: {
      q: this.query(),
      categoryUid: this.categoryUid(),
      active: this.active(),
    },
    options: { noBranch: true },
  }));

  protected typeOf(p: Product) {
    return productTypeOf(p.productType);
  }
}
