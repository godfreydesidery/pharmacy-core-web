import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ApiError } from '../../core/api/api-error';
import { Api } from '../../core/api/api.service';
import { SessionStore } from '../../core/session/session.store';
import AdjustmentsPage from './adjustments.page';

/** Only what the page reads on open; a save is not sent in these tests. */
class FakeApi {
  readonly posts: { path: string; body: unknown }[] = [];
  get<T>(path: string): Promise<T> {
    if (path === '/stock/movements') {
      return Promise.resolve({ items: [], nextCursor: null, total: 0 } as T);
    }
    return Promise.reject(new ApiError(404, 'not_found', 'Not found'));
  }
  post<T>(path: string, body?: unknown): Promise<T> {
    this.posts.push({ path, body });
    return Promise.reject(new ApiError(404, 'not_found', 'Not found'));
  }
}

describe('Stock adjustments page (api#121)', () => {
  let fixture: ComponentFixture<AdjustmentsPage>;
  let api: FakeApi;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: Api, useValue: (api = new FakeApi()) }],
    });
    const session = TestBed.inject(SessionStore);
    session.signIn({
      token: 'pcs_abc',
      expiresAt: '2099-01-01T00:00:00Z',
      user: { uid: 'u1', name: 'Amina', email: 'a@x.tz', rootAdmin: true },
      memberships: [],
    });
    const branch = { uid: 'b1', code: 'HQ', name: 'Main' };
    session.enterAsRoot({ uid: 't1', code: 'AFYA', name: 'Afya' } as never, [branch], branch);
    fixture = TestBed.createComponent(AdjustmentsPage);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => {
    fixture?.destroy();
    localStorage.clear();
  });

  function form() {
    return fixture.componentInstance['form'];
  }

  it('offers loss reasons only when stock is taken away', () => {
    const page = fixture.componentInstance;
    form().controls.quantityChange.setValue(-3);
    expect(page['reasonsFor']()).toContain('THEFT_LOSS');
    form().controls.quantityChange.setValue(5);
    expect(page['reasonsFor']()).not.toContain('DAMAGE');
    expect(page['reasonsFor']()).not.toContain('THEFT_LOSS');
    expect(page['reasonsFor']()).not.toContain('EXPIRED_WRITE_OFF');
    expect(page['reasonsFor']()).toContain('COUNT_CORRECTION');
  });

  it('moves a loss reason to a count correction when the change becomes an increase', () => {
    form().controls.reasonCode.setValue('DAMAGE');
    form().controls.quantityChange.setValue(5);
    expect(form().controls.reasonCode.value).toBe('COUNT_CORRECTION');
  });

  it('asks for a note on an increase too, before sending anything', async () => {
    form().patchValue({
      productUid: 'p1',
      batchUid: 'b1',
      reasonCode: 'COUNT_CORRECTION',
      quantityChange: 5,
      note: '  ',
    });
    await fixture.componentInstance['save']();
    expect(form().controls.note.errors?.['api']).toBe('Write a note saying why.');
    expect(api.posts).toEqual([]);
  });
});
