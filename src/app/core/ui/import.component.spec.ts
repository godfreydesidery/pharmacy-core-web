import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { apiInterceptor } from '../api/api.interceptor';
import { ManagerApprovalService } from '../session/manager-approval';
import { SessionStore } from '../session/session.store';
import { ImportApproval, ImportComponent, ImportReport, onlyApprovals } from './import.component';

const PATH = '/price-lists/plan-1/import';

const deep: ImportApproval = {
  action: 'DEEP_PROMOTION',
  amount: 99.84,
  reference: 'Clinics',
  branchUid: null,
  selfApproval: false,
};

function report(over: Partial<ImportReport> = {}): ImportReport {
  return {
    kind: 'price-list',
    rows: 1,
    creating: 0,
    updating: 1,
    saved: false,
    problemCount: 0,
    problems: [],
    approvals: [],
    ...over,
  };
}

/** A report whose only problems are the approvals given, one row each. */
function needing(...approvals: ImportApproval[]): ImportReport {
  return report({
    problemCount: approvals.length,
    problems: approvals.map((approval) => ({
      row: null,
      column: null,
      reason: 'approval_required',
      message: 'A manager must approve this.',
      approval,
    })),
    approvals,
  });
}

describe('onlyApprovals', () => {
  it('is true only when every problem is an approval a manager can give', () => {
    expect(onlyApprovals(null)).toBe(false);
    expect(onlyApprovals(report())).toBe(false);
    expect(onlyApprovals(needing(deep))).toBe(true);
    // Another problem as well: the file must be corrected first.
    const mixed = needing(deep);
    mixed.problems.push({ row: 2, column: 'Code', reason: 'product_not_found', message: 'No.' });
    mixed.problemCount = 2;
    expect(onlyApprovals(mixed)).toBe(false);
    // More problems than shown: some may not be approvals.
    expect(onlyApprovals({ ...needing(deep), problemCount: 501 })).toBe(false);
    // An older API without approvals: as before, nothing to ask.
    expect(onlyApprovals({ ...needing(deep), approvals: undefined })).toBe(false);
  });
});

describe('ImportComponent approvals (QA-IMP-1)', () => {
  let fixture: ComponentFixture<ImportComponent>;
  let component: ImportComponent;
  let http: HttpTestingController;
  let ask: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([apiInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const session = TestBed.inject(SessionStore);
    session.signIn({
      token: 'pcs_abc',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      user: { uid: 'u1', name: 'Amina', email: 'a@x.tz', rootAdmin: true },
      memberships: [],
    });
    session.enterAsRoot(
      { uid: 'tenant-1', code: 'AFYA', name: 'Afya', status: 'ACTIVE' },
      [{ uid: 'branch-1', code: 'HQ', name: 'HQ' }],
      { uid: 'branch-1', code: 'HQ', name: 'HQ' },
    );
    ask = vi.spyOn(TestBed.inject(ManagerApprovalService), 'ask');
    fixture = TestBed.createComponent(ImportComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('path', PATH);
    fixture.componentRef.setInput('permission', 'catalogue.manage');
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  /** Opens the dialog, picks a file and answers its check with {@code checked}. */
  async function check(checked: ImportReport): Promise<void> {
    component['show']();
    const file = new File(['Code,Price\nP1,1\n'], 'prices.csv', { type: 'text/csv' });
    const picking = component['picked']({
      target: { files: [file], value: '' },
    } as unknown as Event);
    const request = await vi.waitFor(() =>
      http.expectOne((r) => r.url.startsWith(`/api/v1${PATH}/check`)),
    );
    expect(request.request.headers.has('X-Approval')).toBe(false);
    request.flush({ success: true, data: checked });
    await picking;
    fixture.detectChanges();
  }

  function importRequest() {
    return vi.waitFor(() =>
      http.expectOne((r) => r.url.startsWith(`/api/v1${PATH}?`) && r.method === 'POST'),
    );
  }

  function saveButton(): HTMLButtonElement {
    return fixture.nativeElement.querySelector('[data-testid="import-save"]');
  }

  it('keeps Import disabled while the file has other problems', async () => {
    const mixed = needing(deep);
    mixed.problems.push({ row: 2, column: 'Code', reason: 'product_not_found', message: 'No.' });
    mixed.problemCount = 2;
    await check(mixed);
    expect(saveButton().disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('[data-testid="import-problems"]')).not.toBeNull();
  });

  it('asks a manager for exactly the approval the report names, then imports with it', async () => {
    await check(needing(deep));
    // Not disabled: it offers to ask a manager, and says why.
    expect(saveButton().disabled).toBe(false);
    expect(saveButton().textContent?.trim()).toBe('Ask a manager');
    expect(fixture.nativeElement.querySelector('[data-testid="import-approval"]')).not.toBeNull();
    // The row says what a manager approves, in the user's language.
    expect(fixture.nativeElement.querySelector('.problems td:last-child').textContent).toContain(
      'a promotion deeper than the maximum discount',
    );

    ask.mockResolvedValue('pap_one');
    const imported = vi.fn();
    component.imported.subscribe(imported);
    const saving = component['save']();
    // Asked with the report's action, amount, reference and branch (none: tenant-wide).
    await vi.waitFor(() =>
      expect(ask).toHaveBeenCalledWith({
        action: 'DEEP_PROMOTION',
        amount: 99.84,
        reference: 'Clinics',
        selfApproval: false,
        branchUid: null,
      }),
    );
    const sent = await importRequest();
    expect(sent.request.headers.get('X-Approval')).toBe('pap_one');
    sent.flush({ success: true, data: report({ saved: true }) });
    await saving;
    expect(imported).toHaveBeenCalledOnce();
    expect(component['open']()).toBe(false);
  });

  it('asks the approval for the branch the report names', async () => {
    await check(needing({ ...deep, branchUid: 'branch-1', selfApproval: true }));
    ask.mockResolvedValue('pap_one');
    const saving = component['save']();
    await vi.waitFor(() =>
      expect(ask).toHaveBeenCalledWith(
        expect.objectContaining({ branchUid: 'branch-1', selfApproval: true }),
      ),
    );
    (await importRequest()).flush({ success: true, data: report({ saved: true }) });
    await saving;
  });

  it('sends nothing when the manager does not approve', async () => {
    const checked = needing(deep);
    await check(checked);
    ask.mockResolvedValue(null);
    await component['save']();
    http.expectNone((r) => r.url.startsWith(`/api/v1${PATH}?`));
    // The report stays, so it can be asked again.
    expect(component['report']()).toBe(checked);
    expect(component['busy']()).toBe(false);
  });

  it('asks for each action once and sends every approval in one list header', async () => {
    const classChange: ImportApproval = {
      action: 'SCHEDULE_CHANGE',
      amount: 0,
      reference: 'Codeine: OTC to PRESCRIPTION',
      branchUid: null,
      selfApproval: false,
    };
    await check(needing(deep, classChange));
    ask.mockResolvedValueOnce('pap_a').mockResolvedValueOnce('pap_b');
    const saving = component['save']();
    const sent = await importRequest();
    expect(ask).toHaveBeenCalledTimes(2);
    expect(sent.request.headers.get('X-Approval')).toBe('pap_a, pap_b');
    sent.flush({ success: true, data: report({ saved: true }) });
    await saving;
  });

  it('asks again when the import names an approval the check did not, and sends both', async () => {
    const late: ImportApproval = {
      action: 'LATE_OPENING_STOCK',
      amount: 5000,
      reference: 'Opening stock OPENING',
      branchUid: 'branch-1',
      selfApproval: false,
    };
    await check(needing(deep));
    ask.mockResolvedValueOnce('pap_a').mockResolvedValueOnce('pap_b');
    const saving = component['save']();
    const first = await importRequest();
    expect(first.request.headers.get('X-Approval')).toBe('pap_a');
    first.flush({ success: true, data: needing(late) });
    const second = await importRequest();
    expect(ask).toHaveBeenLastCalledWith(
      expect.objectContaining({ action: 'LATE_OPENING_STOCK', branchUid: 'branch-1' }),
    );
    expect(second.request.headers.get('X-Approval')).toBe('pap_a, pap_b');
    second.flush({ success: true, data: report({ saved: true }) });
    await saving;
  });

  it('shows the report when the import is refused for something else', async () => {
    await check(needing(deep));
    ask.mockResolvedValue('pap_one');
    const saving = component['save']();
    const refused = report({
      problemCount: 1,
      problems: [{ row: 2, column: 'Code', reason: 'product_not_found', message: 'No.' }],
    });
    (await importRequest()).flush({ success: true, data: refused });
    await saving;
    expect(component['report']()).toEqual(refused);
    expect(component['open']()).toBe(true);
  });
});

describe('ImportComponent names what is approved (QA-UI-5, QA-IMP-2)', () => {
  let fixture: ComponentFixture<ImportComponent>;
  let component: ImportComponent;
  let http: HttpTestingController;
  let ask: ReturnType<typeof vi.spyOn>;

  const morphine: ImportApproval = {
    action: 'SCHEDULE_CHANGE',
    amount: 0,
    reference: '1 controlled: Morphine 10mg (P00003): CONTROLLED → OTC #d1',
    branchUid: null,
    selfApproval: false,
    items: ['Morphine 10mg (P00003): CONTROLLED → OTC'],
    itemCount: 1,
  };
  const others: ImportApproval = {
    action: 'SCHEDULE_CHANGE',
    amount: 0,
    reference: 'Aspirin (P00001): OTC → PRESCRIPTION and 4 more #d2',
    branchUid: null,
    selfApproval: false,
    items: [
      'Aspirin (P00001): OTC → PRESCRIPTION',
      'Codeine (P00002): OTC → PRESCRIPTION',
      'Ibuprofen (P00004): OTC → PRESCRIPTION',
      'Paracetamol (P00005): OTC → PRESCRIPTION',
      'Tramadol (P00006): OTC → PRESCRIPTION',
    ],
    itemCount: 5,
  };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([apiInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const session = TestBed.inject(SessionStore);
    session.signIn({
      token: 'pcs_abc',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      user: { uid: 'u1', name: 'Amina', email: 'a@x.tz', rootAdmin: true },
      memberships: [],
    });
    session.enterAsRoot(
      { uid: 'tenant-1', code: 'AFYA', name: 'Afya', status: 'ACTIVE' },
      [{ uid: 'branch-1', code: 'HQ', name: 'HQ' }],
      { uid: 'branch-1', code: 'HQ', name: 'HQ' },
    );
    ask = vi.spyOn(TestBed.inject(ManagerApprovalService), 'ask');
    fixture = TestBed.createComponent(ImportComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('path', '/products/import');
    fixture.componentRef.setInput('permission', 'catalogue.manage');
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  async function check(checked: ImportReport): Promise<void> {
    component['show']();
    const file = new File(['Code,Name\nP1,A\n'], 'products.csv', { type: 'text/csv' });
    const picking = component['picked']({
      target: { files: [file], value: '' },
    } as unknown as Event);
    const request = await vi.waitFor(() =>
      http.expectOne((r) => r.url.startsWith('/api/v1/products/import/check')),
    );
    request.flush({ success: true, data: checked });
    await picking;
    fixture.detectChanges();
  }

  it('names the medicines and changes on each approval row', async () => {
    await check(needing(morphine, others));
    const rows = [...fixture.nativeElement.querySelectorAll('.problems td:last-child')].map(
      (cell: HTMLElement) => cell.textContent?.trim(),
    );
    expect(rows[0]).toBe(
      "A manager must approve changing a medicine's dispensing class: Morphine 10mg (P00003): CONTROLLED → OTC.",
    );
    // The first few, and how many more.
    expect(rows[1]).toBe(
      "A manager must approve changing a medicine's dispensing class: Aspirin (P00001): OTC → PRESCRIPTION; Codeine (P00002): OTC → PRESCRIPTION; Ibuprofen (P00004): OTC → PRESCRIPTION and 2 more.",
    );
  });

  it('names the reference when an approval lists no items', async () => {
    await check(
      needing({ ...morphine, reference: 'Clinics', items: undefined, itemCount: undefined }),
    );
    expect(fixture.nativeElement.querySelector('.problems td:last-child').textContent).toContain(
      "changing a medicine's dispensing class: Clinics.",
    );
  });

  it('asks for two approvals of one action, each with its items, and sends both', async () => {
    await check(needing(morphine, others));
    ask.mockResolvedValueOnce('pap_a').mockResolvedValueOnce('pap_b');
    const saving = component['save']();
    const sent = await vi.waitFor(() =>
      http.expectOne((r) => r.url.startsWith('/api/v1/products/import?') && r.method === 'POST'),
    );
    expect(ask).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        reference: morphine.reference,
        items: morphine.items,
        itemCount: 1,
      }),
    );
    expect(ask).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ reference: others.reference, items: others.items, itemCount: 5 }),
    );
    // Not one per action: the controlled medicine's approval is kept beside the others'.
    expect(sent.request.headers.get('X-Approval')).toBe('pap_a, pap_b');
    sent.flush({ success: true, data: report({ saved: true }) });
    await saving;
  });

  it('sends the branch by default (a stock or customer import)', async () => {
    component['show']();
    const file = new File(['Code,Price\nP1,1\n'], 'prices.csv', { type: 'text/csv' });
    const picking = component['picked']({
      target: { files: [file], value: '' },
    } as unknown as Event);
    const request = await vi.waitFor(() =>
      http.expectOne((r) => r.url.startsWith('/api/v1/products/import/check')),
    );
    expect(request.request.headers.get('X-Branch-Id')).toBe('branch-1');
    request.flush({ success: true, data: report({}) });
    await picking;
  });

  it('QA-APPR-4: an import for every branch (products, price lists) names no branch', async () => {
    fixture.componentRef.setInput('noBranch', true);
    fixture.detectChanges();
    component['show']();
    const file = new File(['Code,Price\nP1,1\n'], 'prices.csv', { type: 'text/csv' });
    const picking = component['picked']({
      target: { files: [file], value: '' },
    } as unknown as Event);
    const request = await vi.waitFor(() =>
      http.expectOne((r) => r.url.startsWith('/api/v1/products/import/check')),
    );
    expect(request.request.headers.has('X-Branch-Id')).toBe(false);
    request.flush({ success: true, data: needing(deep) });
    await picking;
    fixture.detectChanges();
    ask.mockResolvedValueOnce('pap_1');
    const saving = component['save']();
    const sent = await vi.waitFor(() =>
      http.expectOne((r) => r.url.startsWith('/api/v1/products/import?') && r.method === 'POST'),
    );
    expect(sent.request.headers.has('X-Branch-Id')).toBe(false);
    expect(sent.request.headers.get('X-Approval')).toBe('pap_1');
    sent.flush({ success: true, data: report({ saved: true }) });
    await saving;
  });
});
