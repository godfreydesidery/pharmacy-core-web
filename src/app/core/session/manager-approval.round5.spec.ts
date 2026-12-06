import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Translations } from '../i18n/translations.store';
import {
  ApprovalRequest,
  ManagerApprovalComponent,
  ManagerApprovalService,
} from './manager-approval';

describe('ManagerApprovalComponent, round 5', () => {
  let fixture: ComponentFixture<ManagerApprovalComponent>;
  let service: ManagerApprovalService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ManagerApprovalService);
    fixture = TestBed.createComponent(ManagerApprovalComponent);
    fixture.detectChanges();
  });

  function open(request: ApprovalRequest): HTMLElement {
    void service.ask(request);
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('[data-testid="manager-approval"]');
  }

  const find = (dialog: HTMLElement, id: string) =>
    dialog.querySelector<HTMLElement>(`[data-testid="${id}"]`);

  it('names the new actions, and shows a deep price (0 is 100%) as a percent', () => {
    const dialog = open({
      action: 'DEEP_PRICE',
      amount: 100,
      reference: 'Panadol (P1): Normal Sale 0.00',
    });
    expect(dialog.textContent).toContain('a price further below Normal Sale');
    expect(find(dialog, 'approval-amount')?.textContent).toContain('100%');
    service.open()?.answer(null);
    fixture.detectChanges();

    for (const [action, words] of [
      ['DEBIT_NOTE', 'this debit note'],
      ['CUSTOMER_DEPOSIT', 'as a deposit'],
      ['VOUCHER_REISSUE', 'reissuing a lost voucher'],
      ['CONTROLLED_ADJUSTMENT', 'adding stock of a controlled medicine'],
    ]) {
      expect(open({ action, amount: 1000 }).textContent).toContain(words);
      service.open()?.answer(null);
      fixture.detectChanges();
    }
  });

  it('shows how far an exchange rate jumps', () => {
    const dialog = open({
      action: 'FX_RATE_JUMP',
      amount: 28,
      reference: 'USD/TZS 3200',
      rateJump: { previousRate: 2500, rate: 3200, changePercent: 28, maxChangePercent: 20 },
    });
    expect(find(dialog, 'approval-amount')?.textContent).toContain('28%');
    const jump = find(dialog, 'approval-rate-jump')?.textContent ?? '';
    expect(jump).toContain('2,500');
    expect(jump).toContain('3,200');
    expect(jump).toContain('20%');
  });

  it("says a branch-only manager can't approve a change for every branch", async () => {
    const http = TestBed.inject(HttpTestingController);
    const dialog = open({ action: 'DEEP_PRICE', amount: 40, branchUid: null });
    const component = fixture.componentInstance as unknown as {
      loginValue: string;
      passwordValue: string;
      submit(): Promise<void>;
    };
    component.loginValue = 'branch.manager';
    component.passwordValue = 'secret';
    const submitted = component.submit();
    http
      .expectOne('/api/v1/approvals')
      .flush(
        { status: 403, reason: 'all_branches_required', field: 'login', detail: 'All branches.' },
        { status: 403, statusText: 'Forbidden' },
      );
    await submitted;
    fixture.detectChanges();
    expect(dialog.querySelector('#manager-approval-error')?.textContent).toContain(
      'works at some branches only',
    );
  });

  it('shows the items and reference in Swahili, and still asks for the English reference', async () => {
    const translations = TestBed.inject(Translations);
    await translations.load('sw');
    translations.use('sw');
    const reference = 'SEED Paracetamol 500mg: OTC to PRESCRIPTION';
    const dialog = open({
      action: 'SCHEDULE_CHANGE',
      amount: 0,
      reference,
      items: ['SEED Morphine 10mg (P00003): CONTROLLED → OTC'],
      itemCount: 1,
    });
    expect(find(dialog, 'approval-items')?.textContent).toContain(
      'SEED Morphine 10mg (P00003): Dawa inayodhibitiwa → Bila cheti',
    );
    expect(find(dialog, 'approval-reference')?.textContent).toContain(
      'SEED Paracetamol 500mg: Bila cheti → Kwa cheti cha daktari',
    );
    // The approval is bound to the API's own words.
    expect(service.open()?.request.reference).toBe(reference);
  });
});
