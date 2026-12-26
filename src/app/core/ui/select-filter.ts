import { DOCUMENT, DestroyRef, Injectable, inject } from '@angular/core';
import { NavigationStart, Router } from '@angular/router';
import { Translations } from '../i18n/translations.store';
import { uniqueId } from './dialog';

interface Choice {
  readonly index: number;
  readonly label: string;
  readonly disabled: boolean;
}

/** Lower case and without accents, so "cafe" finds "Café". */
function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Makes every drop-down (`<select>`) in the app filterable: instead of the browser's list it opens
 * a panel with a box to type in, which narrows the options.
 *
 * It listens once, for the whole document, and keeps the page's own `<select>` as the control: it
 * still shows and holds the value, has the label and the validation, and tells the page of a choice
 * with its usual `input` and `change` events. So pages write a plain `<select>` and need nothing
 * else. On a touch screen the device's own picker is kept. `data-native` on a select opts it out.
 */
@Injectable({ providedIn: 'root' })
export class SelectFilter {
  private readonly document = inject(DOCUMENT);
  private readonly translations = inject(Translations);
  private select: HTMLSelectElement | null = null;
  private panel: HTMLElement | null = null;
  private box: HTMLInputElement | null = null;
  private list: HTMLElement | null = null;
  private shown: Choice[] = [];
  private active = -1;
  private started = false;

  constructor() {
    const navigation = inject(Router).events.subscribe((event) => {
      if (event instanceof NavigationStart) {
        this.close();
      }
    });
    inject(DestroyRef).onDestroy(() => {
      navigation.unsubscribe();
      this.stop();
    });
  }

  /** Starts listening; called once, when the app starts. */
  start(): void {
    if (this.started) {
      return;
    }
    this.started = true;
    this.document.addEventListener('mousedown', this.onMouseDown);
    this.document.addEventListener('keydown', this.onKeyDown);
    const window = this.document.defaultView;
    window?.addEventListener('blur', this.onBlur, true);
    window?.addEventListener('scroll', this.onScroll, true);
    window?.addEventListener('resize', this.onResize);
  }

  private stop(): void {
    this.close();
    this.started = false;
    this.document.removeEventListener('mousedown', this.onMouseDown);
    this.document.removeEventListener('keydown', this.onKeyDown);
    const window = this.document.defaultView;
    window?.removeEventListener('blur', this.onBlur, true);
    window?.removeEventListener('scroll', this.onScroll, true);
    window?.removeEventListener('resize', this.onResize);
  }

  private readonly onMouseDown = (event: MouseEvent) => {
    const select = this.selectOf(event);
    const open = this.select;
    if (open) {
      this.close();
      if (select === open) {
        event.preventDefault();
        open.focus();
        return;
      }
      // Left for another part of the page: the control was visited, as after any blur.
      open.dispatchEvent(new FocusEvent('blur'));
    }
    if (select && event.button === 0 && !this.touch()) {
      event.preventDefault(); // not the browser's own list
      select.focus({ preventScroll: true });
      this.show(select);
    }
  };

  private readonly onKeyDown = (event: KeyboardEvent) => {
    const select = this.selectOf(event);
    if (!select || event.ctrlKey || event.metaKey) {
      return;
    }
    const typed = event.key.length === 1 && event.key !== ' ' && !event.altKey;
    if (typed || event.key === ' ' || event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.show(select, typed ? event.key : '');
    }
  };

  /**
   * Going from the select to its own panel is not leaving it: without this the form would call the
   * field touched, and show it invalid, while the person is still choosing.
   */
  private readonly onBlur = (event: FocusEvent) => {
    if (this.select && event.target === this.select && this.inPanel(event.relatedTarget)) {
      event.stopImmediatePropagation();
    }
  };

  /**
   * The panel follows its select, and closes once that is scrolled out of sight. It must not close
   * on just any scroll: one still settling when the select is clicked would close it at once.
   */
  private readonly onScroll = (event: Event) => {
    const window = this.document.defaultView;
    if (!this.select || !window || this.inPanel(event.target)) {
      return;
    }
    const at = this.select.getBoundingClientRect();
    const x = (at.left + at.right) / 2;
    const y = (at.top + at.bottom) / 2;
    const scrolled = event.target;
    const view =
      scrolled instanceof Element && scrolled.contains(this.select)
        ? scrolled.getBoundingClientRect()
        : { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
    if (x < view.left || x > view.right || y < view.top || y > view.bottom) {
      this.close(true);
    } else {
      this.place();
    }
  };

  private readonly onResize = () => this.close(true);

  /** The enabled, single-choice select an event is about, unless something handled it already. */
  private selectOf(event: Event): HTMLSelectElement | null {
    const target = event.target instanceof Element ? event.target.closest('select') : null;
    return target &&
      !event.defaultPrevented &&
      !target.disabled &&
      !target.multiple &&
      target.size <= 1 &&
      !target.hasAttribute('data-native')
      ? target
      : null;
  }

  private touch(): boolean {
    return !!this.document.defaultView?.matchMedia?.('(pointer: coarse)').matches;
  }

  private inPanel(target: EventTarget | null): boolean {
    return target instanceof Node && !!this.panel?.contains(target);
  }

  private show(select: HTMLSelectElement, text = ''): void {
    this.close();
    const listId = uniqueId('select-list');
    const panel = this.document.createElement('div');
    panel.className = 'select-panel';
    // A dialog's focus trap lets focus go here, as it does to the toasts.
    panel.setAttribute('data-dialog-outside', '');

    const box = this.document.createElement('input');
    box.type = 'text';
    box.autocomplete = 'off';
    box.className = 'input sm';
    box.placeholder = this.translations.t('ui.lookup.search');
    box.setAttribute('role', 'combobox');
    box.setAttribute('aria-expanded', 'true');
    box.setAttribute('aria-autocomplete', 'list');
    box.setAttribute('aria-controls', listId);
    const label = select.labels?.[0]?.cloneNode(true) as HTMLElement | undefined;
    label?.querySelectorAll('select').forEach((inside) => inside.remove());
    const name = select.getAttribute('aria-label') ?? label?.textContent?.trim();
    box.setAttribute('aria-label', name || box.placeholder);
    box.value = text;

    const list = this.document.createElement('div');
    list.className = 'select-options';
    list.id = listId;
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', name || box.placeholder);

    panel.append(box, list);
    // The page behind must not take these as its own (its shortcuts, "clicked outside").
    for (const type of ['mousedown', 'click', 'keydown']) {
      panel.addEventListener(type, (event) => event.stopPropagation());
    }
    list.addEventListener('mousedown', (event) => event.preventDefault());
    list.addEventListener('click', (event) => {
      const option = (event.target as Element).closest<HTMLElement>('[data-at]');
      if (option) {
        this.choose(this.shown[Number(option.dataset['at'])]);
      }
    });
    box.addEventListener('input', () => this.render(box.value));
    box.addEventListener('keydown', (event) => this.onBoxKey(event));

    this.select = select;
    this.panel = panel;
    this.box = box;
    this.list = list;
    this.document.body.appendChild(panel);
    this.render(text);
    this.place();
    box.focus({ preventScroll: true });
  }

  private onBoxKey(event: KeyboardEvent): void {
    switch (event.key) {
      case 'ArrowDown':
        this.move(1);
        break;
      case 'ArrowUp':
        this.move(-1);
        break;
      case 'Enter':
        this.choose(this.shown[this.active]);
        break;
      case 'Escape':
        this.close(true);
        break;
      case 'Tab':
        // Back on the select, from where Tab goes on as usual.
        this.close(true);
        return;
      default:
        return;
    }
    event.preventDefault();
  }

  /** Lists the options holding every word typed; the arrows start on the chosen one. */
  private render(text: string): void {
    const select = this.select;
    const list = this.list;
    if (!select || !list) {
      return;
    }
    const words = plain(text).split(/\s+/).filter(Boolean);
    this.shown = Array.from(select.options)
      .map((option, index) => ({
        index,
        label: option.text,
        disabled: option.disabled,
        hidden: option.hidden,
      }))
      .filter((o) => !o.hidden && words.every((word) => plain(o.label).includes(word)));
    list.replaceChildren(
      ...this.shown.map((choice, at) => {
        const option = this.document.createElement('div');
        option.id = `${list.id}-${at}`;
        option.dataset['at'] = String(at);
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', String(choice.index === select.selectedIndex));
        if (choice.disabled) {
          option.setAttribute('aria-disabled', 'true');
        }
        option.textContent = choice.label || '—';
        return option;
      }),
    );
    if (!this.shown.length) {
      const none = this.document.createElement('div');
      none.className = 'none';
      none.textContent = this.translations.t('ui.lookup.noMatch');
      list.append(none);
    }
    const chosen = this.shown.findIndex((o) => o.index === select.selectedIndex && !o.disabled);
    this.activate(chosen >= 0 ? chosen : this.shown.findIndex((o) => !o.disabled));
  }

  private move(step: number): void {
    const count = this.shown.length;
    for (let i = 1; i <= count; i++) {
      const at = (this.active + step * i + count * i) % count;
      if (!this.shown[at].disabled) {
        this.activate(at);
        return;
      }
    }
  }

  private activate(at: number): void {
    this.active = at;
    const options = Array.from(this.list?.querySelectorAll<HTMLElement>('[data-at]') ?? []);
    options.forEach((option, i) => option.classList.toggle('active', i === at));
    if (options[at]) {
      this.box?.setAttribute('aria-activedescendant', options[at].id);
      options[at].scrollIntoView?.({ block: 'nearest' });
    } else {
      this.box?.removeAttribute('aria-activedescendant');
    }
  }

  private choose(choice: Choice | undefined): void {
    const select = this.select;
    if (!select || !choice || choice.disabled) {
      return;
    }
    this.close(true);
    if (select.selectedIndex !== choice.index) {
      select.selectedIndex = choice.index;
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  /** Under the select, or above it when there is more room there. */
  private place(): void {
    const window = this.document.defaultView;
    if (!this.select || !this.panel || !this.list || !window) {
      return;
    }
    const at = this.select.getBoundingClientRect();
    const below = window.innerHeight - at.bottom - 12;
    const above = at.top - 12;
    const up = below < 220 && above > below;
    const width = Math.min(Math.max(at.width, 200), window.innerWidth - 16);
    const style = this.panel.style;
    style.width = `${width}px`;
    style.left = `${Math.max(8, Math.min(at.left, window.innerWidth - width - 8))}px`;
    style.top = up ? 'auto' : `${at.bottom + 4}px`;
    style.bottom = up ? `${window.innerHeight - at.top + 4}px` : 'auto';
    this.list.style.maxHeight = `${Math.max(96, Math.min(280, (up ? above : below) - 52))}px`;
  }

  private close(refocus = false): void {
    const { select, panel } = this;
    if (!panel) {
      return;
    }
    // Focus goes back first, so that it is never lost to the page with the panel.
    if (refocus && select?.isConnected) {
      select.focus({ preventScroll: true });
    }
    this.select = null;
    this.panel = null;
    this.box = null;
    this.list = null;
    this.shown = [];
    this.active = -1;
    panel.remove();
  }
}
