import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { SINGLE_FACTOR_MIN_PASSWORD, passwordValidators } from '../../core/session/password-rule';
import { ActivatedRoute, Router } from '@angular/router';
import { Api } from '../../core/api/api.service';
import { RegisterTenant, Tenant } from '../../core/api/models';
import { debounced, pagedList } from '../../core/data/data';
import { SHARED } from '../../core/shared';
import { applyApiError, controlError, validate } from '../../core/ui/forms';
import { ToastService } from '../../core/ui/toast.service';
import { PHARMACY_CODE, suggestPharmacyCode } from './pharmacy-code';
import { Translations } from '../../core/i18n/translations.store';

const ZONES = [
  'Africa/Dar_es_Salaam',
  'Africa/Nairobi',
  'Africa/Kampala',
  'Africa/Kigali',
  'Africa/Lagos',
  'Africa/Johannesburg',
  'UTC',
];
const CURRENCIES = ['TZS', 'KES', 'UGX', 'RWF', 'NGN', 'ZAR', 'USD'];

@Component({
  selector: 'app-tenants',
  imports: [...SHARED],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1>{{ 'platform.tenants' | t }}</h1>
          <p class="sub">
            {{ 'platform.pharmacyBusinessesOnThePlatform' | t }}
          </p>
        </div>
        <div class="actions">
          <button class="btn primary" type="button" (click)="open()">
            <app-icon name="plus" [size]="16" /> {{ 'platform.registerPharmacy' | t }}
          </button>
        </div>
      </div>
      <div class="card">
        <div class="toolbar">
          <label class="search"
            ><app-icon name="search" [size]="16" /><input
              [placeholder]="'platform.searchNameOrCode' | t"
              (input)="q.set($any($event.target).value)"
          /></label>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>{{ 'platform.pharmacy' | t }}</th>
                <th>{{ 'platform.country' | t }}</th>
                <th>{{ 'platform.currency' | t }}</th>
                <th>{{ 'platform.timeZone' | t }}</th>
                <th class="right">{{ 'platform.branches' | t }}</th>
                <th>{{ 'platform.registered2' | t }}</th>
                <th>{{ 'platform.status' | t }}</th>
              </tr>
            </thead>
            <tbody>
              @for (t of list.items(); track t.uid) {
                <tr class="clickable" appRowLink>
                  <td>
                    <div class="cell-main">
                      <span class="thumb tone-blue strong">{{ t.code.slice(0, 2) }}</span>
                      <div>
                        <a class="row-link" [routerLink]="[t.uid]"
                          ><b>{{ t.name }}</b></a
                        ><small>{{ t.code }}{{ t.legalName ? ' · ' + t.legalName : '' }}</small>
                      </div>
                    </div>
                  </td>
                  <td>{{ t.country }}</td>
                  <td>{{ t.currency }}</td>
                  <td class="muted">{{ t.timezone }}</td>
                  <td class="right">{{ t.branchCount }}</td>
                  <td class="muted">{{ t.createdAt | day }}</td>
                  <td><app-status [value]="t.status" /></td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="7">
                    <app-empty
                      [for]="list"
                      icon="building"
                      [title]="'platform.noPharmacies' | t"
                      [text]="'ui.empty.tenants' | t"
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

    <app-modal
      [open]="creating()"
      [title]="'platform.registerPharmacy' | t"
      [wide]="true"
      (closed)="creating.set(false)"
    >
      <form [formGroup]="form" class="stack" (ngSubmit)="create()">
        <h4 class="muted">{{ 'platform.business' | t }}</h4>
        <div class="form-grid three">
          <app-field [label]="'platform.tradingName' | t" [error]="err('name')">
            <input class="input" formControlName="name" (input)="suggestCode()" />
          </app-field>
          <app-field
            [label]="'platform.code' | t"
            [hint]="
              'platform.codeRule'
                | t: { example: (form.controls.code.value || 'afya').toLowerCase() }
            "
            [error]="err('code')"
          >
            <input
              class="input"
              formControlName="code"
              placeholder="AFYA"
              maxlength="12"
              autocapitalize="characters"
              spellcheck="false"
              style="text-transform:uppercase"
              (input)="codeTyped.set(true)"
            />
          </app-field>
          <app-field [label]="'platform.legalName' | t">
            <input class="input" formControlName="legalName" />
          </app-field>
          <app-field [label]="'platform.countryIso' | t" [error]="err('country')">
            <input
              class="input"
              formControlName="country"
              maxlength="2"
              style="text-transform:uppercase"
            />
          </app-field>
          <div class="field">
            <label>{{ 'platform.currency' | t }}</label><select
              class="select"
              formControlName="currency"
            >
              @for (c of currencies; track c) {
                <option [value]="c">{{ c }}</option>
              }
            </select>
          </div>
          <div class="field">
            <label>{{ 'platform.timeZone' | t }}</label><select
              class="select"
              formControlName="timezone"
            >
              @for (z of zones; track z) {
                <option [value]="z">{{ z }}</option>
              }
            </select>
          </div>
        </div>
        <h4 class="muted">{{ 'platform.headOfficeBranch' | t }}</h4>
        <div class="form-grid" formGroupName="headOffice">
          <app-field [label]="'platform.branchCode' | t">
            <input class="input" formControlName="code" style="text-transform:uppercase" />
          </app-field>
          <app-field [label]="'platform.branchName' | t">
            <input class="input" formControlName="name" />
          </app-field>
          <app-field [label]="'platform.address' | t">
            <input class="input" formControlName="address" />
          </app-field>
          <app-field [label]="'platform.phone' | t">
            <input class="input" formControlName="phone" />
          </app-field>
        </div>
        <h4 class="muted">{{ 'platform.firstAdministrator' | t }}</h4>
        <div class="form-grid three" formGroupName="admin">
          <app-field [label]="'platform.name' | t">
            <input class="input" formControlName="name" />
          </app-field>
          <app-field [label]="'platform.email' | t" [error]="adminErr('email')">
            <input class="input" type="email" formControlName="email" />
          </app-field>
          <app-field [label]="'platform.password' | t" [error]="adminErr('password')">
            <input
              class="input"
              type="password"
              formControlName="password"
              autocomplete="new-password"
            />
          </app-field>
        </div>
      </form>
      <ng-container footer>
        <button class="btn" type="button" (click)="creating.set(false)">
          {{ 'common.cancel' | t }}
        </button>
        <button class="btn primary" type="button" [disabled]="busy()" (click)="create()">
          <app-icon name="check" [size]="16" /> {{ 'platform.register' | t }}
        </button>
      </ng-container>
    </app-modal>
  `,
})
export default class TenantsPage implements OnInit {
  private readonly api = inject(Api);
  private readonly toasts = inject(ToastService);
  private readonly translations = inject(Translations);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly zones = ZONES;
  protected readonly currencies = CURRENCIES;
  protected readonly q = signal('');
  private readonly query = debounced(this.q);
  protected readonly list = pagedList<Tenant>(() => ({
    path: '/platform/tenants',
    query: { q: this.query() },
    options: { noBranch: true },
  }));
  protected readonly creating = signal(false);
  /** Once the administrator types a code, the trading name stops suggesting one. */
  protected readonly codeTyped = signal(false);
  protected readonly busy = signal(false);

  private readonly fb = inject(FormBuilder).nonNullable;
  protected readonly form = this.fb.group({
    code: ['', [Validators.required, Validators.pattern(PHARMACY_CODE)]],
    name: ['', Validators.required],
    legalName: [''],
    country: ['TZ', [Validators.required, Validators.pattern(/^[A-Za-z]{2}$/)]],
    currency: ['TZS', Validators.required],
    timezone: ['Africa/Dar_es_Salaam', Validators.required],
    headOffice: this.fb.group({
      code: ['HQ', Validators.required],
      name: ['Head Office', Validators.required],
      address: [''],
      phone: [''],
    }),
    admin: this.fb.group({
      name: ['', Validators.required],
      email: ['', [Validators.required, Validators.email]],
      password: ['', passwordValidators(SINGLE_FACTOR_MIN_PASSWORD)],
    }),
  });

  ngOnInit(): void {
    if (this.route.snapshot.queryParamMap.has('create')) {
      this.open();
    }
  }

  protected err(name: 'code' | 'name' | 'country'): string | null {
    return controlError(this.form.controls[name]);
  }

  protected adminErr(name: 'email' | 'password'): string | null {
    return controlError(this.form.controls.admin.controls[name]);
  }

  protected open(): void {
    this.form.reset();
    this.codeTyped.set(false);
    this.creating.set(true);
  }

  protected suggestCode(): void {
    if (!this.codeTyped()) {
      this.form.controls.code.setValue(suggestPharmacyCode(this.form.controls.name.value));
    }
  }

  protected async create(): Promise<void> {
    if (!validate(this.form)) {
      return;
    }
    this.busy.set(true);
    try {
      const value = this.form.getRawValue();
      const body: RegisterTenant = {
        ...value,
        code: value.code.toUpperCase(),
        country: value.country.toUpperCase(),
        headOffice: { ...value.headOffice, code: value.headOffice.code.toUpperCase() },
      };
      const tenant = await this.api.post<Tenant & { adminInvited?: boolean }>(
        '/platform/tenants',
        body,
        { silent: true, noBranch: true },
      );
      this.toasts.success(this.translations.t('toast.tenantRegistered', { name: tenant.name }));
      if (tenant.adminInvited) {
        // The administrator's email already had an account: they join by accepting.
        this.toasts.info(this.translations.t('join.adminInvited', { email: body.admin.email }));
      }
      this.creating.set(false);
      await this.router.navigate(['/platform/tenants', tenant.uid]);
    } catch (failure) {
      if (!applyApiError(this.form, failure)) {
        this.toasts.error((failure as Error).message);
      }
    } finally {
      this.busy.set(false);
    }
  }
}
