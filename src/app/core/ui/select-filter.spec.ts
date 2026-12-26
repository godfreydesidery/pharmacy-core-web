import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { provideRouter } from '@angular/router';
import { SelectFilter } from './select-filter';

@Component({
  imports: [ReactiveFormsModule],
  template: `
    <label for="fruit">Fruit</label>
    <select id="fruit" [formControl]="fruit">
      <option value="">Choose</option>
      <option value="apple">Apple</option>
      <option value="acai">Açaí berry</option>
      <option value="old" disabled>Old apple</option>
    </select>
    <select id="off" disabled>
      <option>One</option>
    </select>
    <select id="native" data-native>
      <option>One</option>
    </select>
  `,
})
class Host {
  readonly fruit = new FormControl('', Validators.required);
}

describe('Filterable drop-downs', () => {
  let fixture: ComponentFixture<Host>;
  let select: HTMLSelectElement;

  const panel = () => document.querySelector<HTMLElement>('.select-panel');
  const box = () => panel()!.querySelector('input')!;
  const options = () =>
    Array.from(panel()!.querySelectorAll('[role="option"]')).map((o) => o.textContent);
  const press = (target: Element, key: string) => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
  };
  const mouse = (target: Element) => {
    const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 });
    target.dispatchEvent(event);
    return event;
  };
  const type = (text: string) => {
    box().value = text;
    box().dispatchEvent(new Event('input', { bubbles: true }));
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    TestBed.inject(SelectFilter).start();
    fixture = TestBed.createComponent(Host);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    select = fixture.nativeElement.querySelector('#fruit');
  });

  afterEach(() => {
    fixture.destroy();
    TestBed.resetTestingModule();
    expect(panel()).toBeNull();
  });

  it('opens on a click, filters without accents and gives the choice to the form', () => {
    expect(mouse(select).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(box());
    expect(box().getAttribute('aria-label')).toBe('Fruit');
    expect(options()).toHaveLength(4);
    type('acai');
    expect(options()).toEqual(['Açaí berry']);
    press(box(), 'Enter');
    expect(fixture.componentInstance.fruit.value).toBe('acai');
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(select);
  });

  it('opens with the letter typed, and the arrows pass over a disabled option', () => {
    select.focus();
    press(select, 'a');
    expect(box().value).toBe('a');
    expect(options()).toEqual(['Apple', 'Açaí berry', 'Old apple']);
    press(box(), 'ArrowUp');
    press(box(), 'Enter');
    expect(fixture.componentInstance.fruit.value).toBe('acai');
  });

  it('Escape changes nothing, stays in the panel and does not call the field touched', () => {
    const seen = vi.fn();
    document.addEventListener('keydown', seen);
    mouse(select);
    expect(fixture.componentInstance.fruit.touched).toBe(false);
    press(box(), 'Escape');
    document.removeEventListener('keydown', seen);
    expect(seen).not.toHaveBeenCalled();
    expect(panel()).toBeNull();
    expect(fixture.componentInstance.fruit.value).toBe('');
    expect(document.activeElement).toBe(select);
  });

  it('a click elsewhere closes it, and the field then counts as visited', () => {
    mouse(select);
    mouse(document.body);
    expect(panel()).toBeNull();
    expect(fixture.componentInstance.fruit.touched).toBe(true);
  });

  it('a click on a disabled option does nothing; with no match it says so', () => {
    mouse(select);
    panel()!.querySelectorAll<HTMLElement>('[role="option"]')[3].click();
    expect(panel()).not.toBeNull();
    type('zzz');
    expect(options()).toEqual([]);
    expect(panel()!.querySelector('.none')).not.toBeNull();
    press(box(), 'Enter');
    expect(fixture.componentInstance.fruit.value).toBe('');
  });

  it('follows its select while the page scrolls, and closes once that is out of sight', () => {
    const at = vi.spyOn(select, 'getBoundingClientRect');
    at.mockReturnValue(new DOMRect(10, 100, 200, 40));
    mouse(select);
    expect(panel()!.style.top).toBe('144px');
    at.mockReturnValue(new DOMRect(10, 60, 200, 40));
    document.dispatchEvent(new Event('scroll'));
    expect(panel()!.style.top).toBe('104px');
    at.mockReturnValue(new DOMRect(10, -90, 200, 40));
    document.dispatchEvent(new Event('scroll'));
    expect(panel()).toBeNull();
  });

  it('leaves disabled and opted-out selects alone', () => {
    for (const id of ['#off', '#native']) {
      expect(mouse(fixture.nativeElement.querySelector(id)).defaultPrevented).toBe(false);
      expect(panel()).toBeNull();
    }
  });
});
