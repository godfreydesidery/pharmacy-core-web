import { TestBed } from '@angular/core/testing';
import { Api } from '../api/api.service';
import { PharmacyExportService } from './pharmacy-export';

describe('PharmacyExportService', () => {
  it('the root console exports through the same background job and link (QA-PERF-2)', async () => {
    const sent: string[] = [];
    const api = {
      post: (path: string) => {
        sent.push(`POST ${path}`);
        return Promise.resolve({ uid: 'job1', status: 'PENDING' });
      },
      get: (path: string) => {
        sent.push(`GET ${path}`);
        return Promise.resolve({
          uid: 'job1',
          status: 'READY',
          downloadUrl: 'https://files.example/exports/AFYA-export-1.zip?sig=abc',
        });
      },
    };
    TestBed.configureTestingModule({ providers: [{ provide: Api, useValue: api }] });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    await TestBed.inject(PharmacyExportService).run('/platform/tenants/t1/export');
    expect(sent).toEqual([
      'POST /platform/tenants/t1/export',
      'GET /platform/tenants/t1/export/job1',
    ]);
    expect(click).toHaveBeenCalledTimes(1);
  });
});
