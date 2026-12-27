import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Api } from '../../core/api/api.service';
import { Product, Supplier, SupplierPrice } from '../../core/api/models';
import { debounced, loaded, pagedList } from '../../core/data/data';
import { SettingsStore } from '../../core/format/settings.store';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { Translations } from '../../core/i18n/translations.store';
import { SessionStore } from '../../core/session/session.store';
import { SHARED } from '../../core/shared';
import { ConfirmService } from '../../core/ui/confirm';
import { LookupComponent } from '../../core/ui/lookup.component';
import { ToastService } from '../../core/ui/toast.service';

/** One supplier's own prices, which their purchase orders start from. */
@Component({
  selector: 'app-supplier-prices',
  imports: [TranslatePipe, ...SHARED, LookupComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <a class="muted row" routerLink="/suppliers"
            ><app-icon name="arrow-left" [size]="15" /> {{ 'partners.suppliers' | t }}</a
          >
          <h1 style="margin-top:6px">
            {{ 'purchasing.prices.title' | t: { supplier: supplier.value()?.name ?? '' } }}
          </h1>
          <p class="sub">{{ 'purchasing.prices.sub' | t: { currency: base() } }}</p>
        </div>
      </div>
      @if (canEdit()) {
        <form class="card entry-head short mb" (submit)="$event.preventDefault(); add()">
          <app-field class="wide" [label]="'purchasing.product' | t">
            <app-lookup
              #lookup
              path="/products"
              data-testid="price-product"
              [pill]="true"
              [strict]="true"
              [placeholder]="'purchasing.addAProduct' | t"
              [display]="productName"
              [detail]="productDetail"
              (picked)="choose($event)"
            />
          </app-field>
          <app-field class="narrow" [label]="'purchasing.prices.price' | t">
            <input
              #price
              class="input sm right"
              type="number"
              min="0"
              step="any"
              data-testid="price-new"
            />
          </app-field>
          <button class="btn primary add" type="submit" [disabled]="busy() || !chosen()">
            <app-icon name="plus" [size]="16" /> {{ 'purchasing.prices.add' | t }}
          </button>
        </form>
      }
      <div class="card">
        <div class="toolbar">
          <label class="search"
            ><app-icon name="search" [size]="16" /><input
              [placeholder]="'purchasing.prices.search' | t"
              (input)="q.set($any($event.target).value)"
          /></label>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>{{ 'purchasing.product' | t }}</th>
                <th>{{ 'purchasing.code' | t }}</th>
                <th>{{ 'catalogue.packSize' | t }}</th>
                <th class="right">{{ 'purchasing.prices.price' | t }}</th>
                <th>{{ 'purchasing.prices.changed' | t }}</th>
                @if (canEdit()) {
                  <th class="right">{{ 'purchasing.action' | t }}</th>
                }
              </tr>
            </thead>
            <tbody>
              @for (p of list.items(); track p.uid) {
                <tr>
                  <td class="strong">{{ p.productName }}</td>
                  <td class="muted">{{ p.sku || '—' }}</td>
                  <td class="muted">{{ p.packSize || '—' }}</td>
                  <td class="right">
                    @if (canEdit()) {
                      <input
                        class="input sm right"
                        style="width:130px"
                        type="number"
                        min="0"
                        step="any"
                        data-testid="price"
                        [value]="p.unitCost"
                        [attr.aria-label]="('purchasing.prices.price' | t) + ' — ' + p.productName"
                        (change)="change(p, $any($event.target))"
                      />
                    } @else {
                      {{ p.unitCost | money }}
                    }
                  </td>
                  <td class="muted">
                    {{ p.updatedAt | when }}
                    <small class="block">{{ 'ui.t.by' | t: { name: p.updatedBy } }}</small>
                  </td>
                  @if (canEdit()) {
                    <td class="right">
                      <button
                        class="icon-btn sm"
                        type="button"
                        (click)="remove(p)"
                        [title]="'common.remove' | t"
                        [attr.aria-label]="('common.remove' | t) + ' — ' + p.productName"
                      >
                        <app-icon name="trash" [size]="14" />
                      </button>
                    </td>
                  }
                </tr>
              } @empty {
                <tr>
                  <td colspan="6">
                    <app-empty
                      [for]="list"
                      icon="bag"
                      [title]="'purchasing.prices.none' | t"
                      [text]="'purchasing.prices.noneText' | t"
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
  styles: `
    .add {
      align-self: flex-end;
    }
  `,
})
export default class SupplierPricesPage {
  private readonly api = inject(Api);
  private readonly session = inject(SessionStore);
  private readonly toasts = inject(ToastService);
  private readonly translations = inject(Translations);
  private readonly confirm = inject(ConfirmService);
  protected readonly base = inject(SettingsStore).currency;
  readonly uid = input.required<string>();
  /** Those who may not see cost would overwrite prices they cannot read. */
  protected readonly canEdit = computed(
    () => this.session.can('purchasing.manage') && this.session.can('inventory.cost'),
  );
  protected readonly supplier = loaded<Supplier>(() =>
    this.session.can('partners.view')
      ? { path: `/suppliers/${this.uid()}`, options: { noBranch: true } }
      : null,
  );
  protected readonly q = signal('');
  private readonly query = debounced(this.q);
  protected readonly list = pagedList<SupplierPrice>(() => ({
    path: `/suppliers/${this.uid()}/prices`,
    query: { q: this.query() },
    options: { noBranch: true },
  }));
  protected readonly busy = signal(false);
  protected readonly chosen = signal<Product | null>(null);
  private readonly lookup = viewChild<LookupComponent>('lookup');
  private readonly price = viewChild<ElementRef<HTMLInputElement>>('price');
  protected readonly productName = (p: Product) => p.name;
  protected readonly productDetail = (p: Product) =>
    [p.genericName, p.packSize, p.sku].filter(Boolean).join(' · ');

  protected choose(product: Product | null): void {
    this.chosen.set(product);
    if (product) {
      this.price()?.nativeElement.focus();
    }
  }

  protected async add(): Promise<void> {
    const product = this.chosen();
    const box = this.price()?.nativeElement;
    if (!product || !box || this.busy()) {
      return;
    }
    if (await this.save(product.uid, box.value)) {
      box.value = '';
      this.chosen.set(null);
      this.lookup()?.setText('');
      this.lookup()?.focusBox(true);
      await this.list.reload();
    }
  }

  protected async change(price: SupplierPrice, box: HTMLInputElement): Promise<void> {
    if (!(await this.save(price.productUid, box.value))) {
      box.value = String(price.unitCost ?? '');
      return;
    }
    await this.list.reload();
  }

  private async save(productUid: string, typed: string): Promise<boolean> {
    const unitCost = Number(typed);
    if (!typed.trim() || !(unitCost >= 0)) {
      this.toasts.error(this.translations.t('purchasing.prices.needed'));
      return false;
    }
    this.busy.set(true);
    try {
      const saved = await this.api.put<SupplierPrice>(
        `/suppliers/${this.uid()}/prices/${productUid}`,
        { unitCost },
        { noBranch: true },
      );
      this.toasts.success(
        this.translations.t('purchasing.prices.saved', { product: saved.productName }),
      );
      return true;
    } catch {
      return false; // The API layer has said why.
    } finally {
      this.busy.set(false);
    }
  }

  protected async remove(price: SupplierPrice): Promise<void> {
    const sure = await this.confirm.ask({
      icon: 'danger',
      title: this.translations.t('purchasing.prices.removeTitle'),
      text: this.translations.t('purchasing.prices.removeText', { product: price.productName }),
      confirmText: this.translations.t('common.remove'),
    });
    if (!sure) {
      return;
    }
    await this.api.delete(`/suppliers/${this.uid()}/prices/${price.productUid}`, {
      noBranch: true,
    });
    this.toasts.success(
      this.translations.t('purchasing.prices.removed', { product: price.productName }),
    );
    await this.list.reload();
  }
}
