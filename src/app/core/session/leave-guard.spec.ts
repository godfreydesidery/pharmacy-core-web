import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { ConfirmService } from '../ui/confirm';
import { LeaveGuard, UnsavedWork, guardUnsavedWork, leaveGuard } from './leave-guard';
import { SessionStore } from './session.store';
import { SignOutService } from './sign-out';

@Component({ template: '' })
class FormPage {
  readonly changed = signal(false);
  readonly unsaved: UnsavedWork = guardUnsavedWork(() => this.changed());
}

describe('LeaveGuard with guardUnsavedWork', () => {
  let guard: LeaveGuard;
  let confirm: ConfirmService;
  let page: FormPage;
  let fixture: ReturnType<typeof TestBed.createComponent<FormPage>>;

  beforeEach(() => {
    fixture = TestBed.createComponent(FormPage);
    page = fixture.componentInstance;
    guard = TestBed.inject(LeaveGuard);
    confirm = TestBed.inject(ConfirmService);
  });

  it('leaves at once when nothing changed', async () => {
    expect(await guard.canLeave()).toBe(true);
    expect(confirm.current()).toBeNull();
    expect(guard.hasUnsaved()).toBe(false);
  });

  it('asks in the app dialog before unsaved work is lost, starting on "Stay"', async () => {
    page.changed.set(true);
    expect(guard.hasUnsaved()).toBe(true);
    const leaving = guard.canLeave();
    const question = confirm.current()!;
    expect(question.icon).toBe('warning');
    expect(question.focus).toBe('cancel');
    confirm.settle(false);
    expect(await leaving).toBe(false);

    const again = guard.canLeave();
    confirm.settle(true);
    expect(await again).toBe(true);
  });

  it('does not ask when nobody can answer (the inactivity sign-out)', async () => {
    page.changed.set(true);
    expect(await guard.canLeave(false)).toBe(true);
    expect(confirm.current()).toBeNull();
  });

  it('leaves without asking once the work is saved, and stops guarding when the page closes', async () => {
    page.changed.set(true);
    page.unsaved.done();
    expect(await guard.canLeave()).toBe(true);
    expect(guard.hasUnsaved()).toBe(false);

    const other = TestBed.createComponent(FormPage);
    other.componentInstance.changed.set(true);
    other.destroy();
    expect(await guard.canLeave()).toBe(true);
  });

  it('asks the browser before a reload while work is unsaved', () => {
    page.changed.set(true);
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    fixture.destroy();
    const after = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(after);
    expect(after.defaultPrevented).toBe(false);
  });
});

@Component({ template: '' })
class PlainPage {}

describe('leaveGuard on a route, with the real router', () => {
  let page: FormPage;
  let router: Router;
  let confirm: ConfirmService;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'form', component: FormPage, canDeactivate: [leaveGuard] },
          { path: '**', component: PlainPage },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    TestBed.inject(SessionStore).signIn({
      token: 'pcs_abc',
      expiresAt: '2099-01-01T00:00:00Z',
      user: { uid: 'u1', name: 'Amina', email: 'a@x.tz', rootAdmin: false },
      memberships: [],
    });
    router = TestBed.inject(Router);
    confirm = TestBed.inject(ConfirmService);
    page = await (await RouterTestingHarness.create()).navigateByUrl('/form', FormPage);
    page.changed.set(true);
  });

  it('still asks someone signed in who follows a link', async () => {
    const leaving = router.navigateByUrl('/elsewhere');
    await vi.waitFor(() => expect(confirm.current()).not.toBeNull());
    confirm.settle(false);
    expect(await leaving).toBe(false);
    expect(router.url).toBe('/form');
  });

  it('reaches the sign-in page after the inactivity limit, with nobody there to answer', async () => {
    const ending = TestBed.inject(SignOutService).end('idle');
    const http = TestBed.inject(HttpTestingController);
    await vi.waitFor(() => http.expectOne('/api/v1/auth/sign-out').flush({ success: true }));
    await vi.waitFor(() => expect(router.url).toMatch(/^\/sign-in/));
    expect(confirm.current()).toBeNull();
    expect(await ending).toBe(true);
  });

  it('asks only once when the person signs out themselves', async () => {
    const ending = TestBed.inject(SignOutService).end('user');
    await vi.waitFor(() => expect(confirm.current()).not.toBeNull());
    confirm.settle(true);
    const http = TestBed.inject(HttpTestingController);
    await vi.waitFor(() => http.expectOne('/api/v1/auth/sign-out').flush({ success: true }));
    await vi.waitFor(() => expect(router.url).toMatch(/^\/sign-in/));
    expect(await ending).toBe(true);
  });
});
