import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SUCCESS_TTL, ToastService } from './toast.service';
import { ToasterComponent } from './widgets';

describe('Notifications', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });
  afterEach(() => vi.useRealTimers());

  it('shows a success as one popup that closes by itself and leaves the focus alone', () => {
    const fixture = TestBed.createComponent(ToasterComponent);
    const field = document.body.appendChild(document.createElement('input'));
    field.focus();
    const toasts = TestBed.inject(ToastService);
    const popups = () =>
      Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="success-popup"]'),
      ).map((popup) => popup.textContent!);
    toasts.success('Order placed');
    toasts.success('Price saved');
    toasts.error('No network');
    TestBed.tick();
    expect(popups()).toHaveLength(1);
    expect(popups()[0]).toContain('Price saved');
    expect(fixture.nativeElement.querySelector('.toasts').textContent).toContain('No network');
    expect(document.activeElement).toBe(field);
    vi.advanceTimersByTime(SUCCESS_TTL);
    TestBed.tick();
    expect(popups()).toEqual([]);
    field.remove();
  });
});
