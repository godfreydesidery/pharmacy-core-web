import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  ApprovalRequest,
  ITEMS_SHOWN,
  ManagerApprovalComponent,
  ManagerApprovalService,
} from './manager-approval';

describe('ManagerApprovalComponent shows what is approved (QA-UI-5)', () => {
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

  /** Opens the dialog for {@code request} and returns its text. */
  function open(request: ApprovalRequest): HTMLElement {
    void service.ask(request);
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('[data-testid="manager-approval"]');
  }

  function find(dialog: HTMLElement, id: string): HTMLElement | null {
    return dialog.querySelector(`[data-testid="${id}"]`);
  }

  it('names the reference of any approval under the action', () => {
    const dialog = open({ action: 'REFUND', amount: 75_000, reference: 'S-000123' });
    expect(dialog.textContent).toContain('A manager must approve this refund.');
    expect(find(dialog, 'approval-reference')?.textContent?.trim()).toBe('S-000123');
    expect(dialog.textContent).toContain('What is approved');
    // A refund is money.
    expect(find(dialog, 'approval-amount')?.textContent).toContain('75,000');
    expect(find(dialog, 'approval-items')).toBeNull();
  });

  it('shows a deep promotion as a percent and no amount for a class change', () => {
    let dialog = open({ action: 'DEEP_PROMOTION', amount: 99.84, reference: 'Clinics' });
    expect(find(dialog, 'approval-amount')?.textContent).toContain('99.84%');
    service.open()?.answer(null);
    fixture.detectChanges();

    dialog = open({
      action: 'SCHEDULE_CHANGE',
      amount: 0,
      reference: 'Codeine 30mg: CONTROLLED to OTC',
    });
    expect(find(dialog, 'approval-amount')).toBeNull();
    expect(find(dialog, 'approval-reference')?.textContent).toContain(
      'Codeine 30mg: CONTROLLED to OTC',
    );
  });

  it("lists an import's medicines and changes, with its reference", () => {
    const dialog = open({
      action: 'SCHEDULE_CHANGE',
      amount: 0,
      reference: '1 controlled: Morphine 10mg (P00003): CONTROLLED → OTC #Xb3kq',
      items: ['Morphine 10mg (P00003): CONTROLLED → OTC'],
      itemCount: 1,
    });
    expect(dialog.textContent).toContain(
      "A manager must approve changing a medicine's dispensing class.",
    );
    const items = find(dialog, 'approval-items');
    expect(items?.querySelectorAll('li').length).toBe(1);
    expect(items?.textContent).toContain('Morphine 10mg (P00003): CONTROLLED → OTC');
    expect(find(dialog, 'approval-reference')?.textContent).toContain(
      'Reference: 1 controlled: Morphine 10mg (P00003): CONTROLLED → OTC #Xb3kq',
    );
  });

  it('lists the first items of a long file and counts the rest, money formatted', () => {
    const items = Array.from({ length: 50 }, (_, i) => `Item ${i + 1} (P${i + 1}) × 1 = 100.00`);
    const dialog = open({
      action: 'LATE_OPENING_STOCK',
      amount: 12_000,
      reference: 'Opening stock: Item 1 (P1) × 1 and 119 more #abc',
      items,
      itemCount: 120,
    });
    const listed = find(dialog, 'approval-items')?.querySelectorAll('li') ?? [];
    expect(listed.length).toBe(ITEMS_SHOWN + 1);
    expect(listed[0].textContent).toContain('Item 1 (P1)');
    expect(listed[listed.length - 1].textContent?.trim()).toBe(`and ${120 - ITEMS_SHOWN} more`);
    expect(find(dialog, 'approval-amount')?.textContent).toContain('12,000');
  });
});
