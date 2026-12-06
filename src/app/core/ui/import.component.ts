import { HttpClient, HttpContext, HttpResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { SILENT } from '../api/api.interceptor';
import { Api, apiUrl, toParams } from '../api/api.service';
import { approvalText } from '../i18n/approval-text';
import { TranslatePipe } from '../i18n/t.pipe';
import { Params, Translations } from '../i18n/translations.store';
import { ManagerApprovalService } from '../session/manager-approval';
import { SessionStore } from '../session/session.store';
import { IconComponent } from './icon.component';
import { ModalComponent } from './overlay.components';
import { ToastService } from './toast.service';

/**
 * A manager's approval an import needs (QA-IMP-1): the members of a request's 403
 * `approval_required`, and the branch the approval is bound to (the import's own `X-Branch-Id`, or
 * null when it named none).
 */
export interface ImportApproval {
  action: string;
  amount: number;
  reference: string | null;
  branchUid: string | null;
  selfApproval: boolean;
  /**
   * What the approval covers, in words a manager reads (QA-IMP-2): the medicines and their changes,
   * such as `Morphine 10mg (P00003): CONTROLLED → OTC` (at most 50; `itemCount` counts them all).
   * Absent when the reference alone names it.
   */
  items?: string[];
  itemCount?: number;
}

/** A problem the API found in an upload: its row (headings are row 1), column and words. */
export interface ImportProblem {
  row: number | null;
  column: string | null;
  reason: string;
  message: string;
  /** Only on `approval_required` (or `approval_invalid`): the approval it needs. */
  approval?: ImportApproval;
}

/** The API's answer to a check or an import. */
export interface ImportReport {
  kind: string;
  rows: number;
  creating: number;
  updating: number;
  saved: boolean;
  problemCount: number;
  problems: ImportProblem[];
  /**
   * The approvals the import needs, each once; empty when it needs none. Each covers exactly what
   * the file does (QA-IMP-2): the whole file's amount, a reference naming what it covers and bound
   * to the file's content, its `items`. A file may need two of one action (class changes of
   * controlled medicines are approved apart from the others).
   */
  approvals?: ImportApproval[];
}

/**
 * Another change held the records the import needed (QA-PRICE-7): `prices_busy` for prices,
 * `busy_try_again` for any other lost lock. Nothing was saved; the same file may go again.
 */
const BUSY_REASONS = new Set(['prices_busy', 'busy_try_again']);

/** The most items an approval row names; the rest are counted. */
const ROW_ITEMS = 3;

/** More rounds of asking than this means the API keeps asking for something new: stop. */
const MAX_APPROVAL_ROUNDS = 4;

/**
 * Whether the report's only problems are approvals a manager can give: then the file imports once
 * they are given, so Import asks for them instead of staying disabled.
 */
export function onlyApprovals(report: ImportReport | null): boolean {
  return (
    !!report &&
    report.problemCount > 0 &&
    report.problemCount === report.problems.length &&
    (report.approvals?.length ?? 0) > 0 &&
    report.problems.every((p) => !!p.approval)
  );
}

/**
 * The Import button of a list and its dialog: download the template, choose an Excel or CSV file,
 * see every problem by row and column (nothing is saved), then import — all rows or none. The API
 * routes are {@code <path>/template}, {@code <path>/check} and {@code <path>} itself.
 *
 * A file whose only problems are a manager's approvals (a deep price, a change of a medicine's
 * class, late opening stock) is imported as any other request needing approval is sent: Import
 * asks a manager on this screen for each approval the report names, then sends the file again with
 * them as `X-Approval` (QA-IMP-1).
 */
@Component({
  selector: 'app-import',
  imports: [TranslatePipe, IconComponent, ModalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (allowed()) {
      <button class="btn" [class.sm]="small()" type="button" (click)="show()">
        <app-icon name="upload" [size]="small() ? 14 : 16" /> {{ 'ui.import.button' | t }}
      </button>
      <app-modal [open]="open()" [title]="title() | t" [wide]="true" (closed)="close()">
        <ol class="steps">
          <li>
            {{ 'ui.import.step1' | t }}
            <button class="btn sm" type="button" [disabled]="busy()" (click)="template()">
              <app-icon name="download" [size]="14" /> {{ 'ui.import.template' | t }}
            </button>
          </li>
          <li>{{ step2() | t }}</li>
          <li>
            {{ 'ui.import.step3' | t }}
            <label class="btn sm">
              <app-icon name="upload" [size]="14" /> {{ 'ui.import.choose' | t }}
              <input
                type="file"
                hidden
                accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                (change)="picked($event)"
              />
            </label>
            @if (file(); as f) {
              <span class="file">{{ f.name }}</span>
            }
          </li>
        </ol>

        @if (busy()) {
          <div class="notice tone-blue">{{ 'ui.import.checking' | t }}</div>
        } @else if (failure()) {
          <div class="notice tone-red"><app-icon name="alert" /> {{ failure() }}</div>
        } @else if (report(); as r) {
          @if (r.problemCount === 0) {
            <div class="notice tone-green" data-testid="import-ready">
              <app-icon name="check" />
              {{
                'ui.import.ready' | t: { rows: r.rows, creating: r.creating, updating: r.updating }
              }}
            </div>
          } @else if (needsApproval()) {
            <div class="notice tone-amber" data-testid="import-approval">
              <app-icon name="alert" />
              {{ 'ui.import.approvalNeeded' | t }}
            </div>
          } @else if (onlyBusy()) {
            <!-- Another change held the same records (prices_busy, busy_try_again): nothing was
                 saved, and the same file may go through a moment later. -->
            <div class="notice tone-amber" data-testid="import-busy">
              <app-icon name="alert" />
              {{ 'ui.import.busy' | t }}
              <button class="btn sm" type="button" data-testid="import-recheck" (click)="recheck()">
                <app-icon name="refresh" [size]="14" /> {{ 'ui.import.checkAgain' | t }}
              </button>
            </div>
          } @else {
            <div class="notice tone-amber" data-testid="import-problems">
              <app-icon name="alert" />
              {{ 'ui.import.problems' | t: { count: r.problemCount } }}
            </div>
          }
          @if (r.problemCount > 0) {
            <div class="table-wrap problems">
              <table class="table">
                <thead>
                  <tr>
                    <th>{{ 'ui.import.row' | t }}</th>
                    <th>{{ 'ui.import.column' | t }}</th>
                    <th>{{ 'ui.import.problem' | t }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (p of r.problems; track $index) {
                    <tr>
                      <td class="mono">{{ p.row ?? '—' }}</td>
                      <td>{{ p.column ?? '—' }}</td>
                      <td>{{ problemText(p) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            @if (r.problemCount > r.problems.length) {
              <p class="sub">
                {{ 'ui.import.more' | t: { count: r.problemCount - r.problems.length } }}
              </p>
            }
          }
        }

        <div footer>
          <button class="btn" type="button" (click)="close()">{{ 'ui.import.cancel' | t }}</button>
          <button
            class="btn primary"
            type="button"
            data-testid="import-save"
            [disabled]="!ready() || busy()"
            (click)="save()"
          >
            {{ (needsApproval() ? 'ui.import.askManager' : 'ui.import.save') | t }}
          </button>
        </div>
      </app-modal>
    }
  `,
  styles: `
    /* Opened from a table row, the dialog must not take the cell's alignment or no-wrap. */
    app-modal {
      text-align: left;
      white-space: normal;
      font-weight: normal;
    }
    .problems th,
    .problems td {
      text-align: left;
    }
    .steps {
      margin: 0 0 14px;
      padding-left: 20px;
      display: grid;
      gap: 10px;
      font-size: 14px;
    }
    .steps li > .btn {
      margin-left: 8px;
      vertical-align: middle;
    }
    .file {
      margin-left: 8px;
      font-family: var(--mono);
      font-size: 13px;
    }
    .problems {
      max-height: 320px;
      overflow: auto;
      margin-top: 10px;
    }
    .problems td {
      white-space: normal;
      vertical-align: top;
    }
    .problems td:last-child {
      min-width: 280px;
    }
    .notice {
      margin-top: 4px;
    }
  `,
})
export class ImportComponent {
  private readonly api = inject(Api);
  private readonly http = inject(HttpClient);
  private readonly translations = inject(Translations);
  private readonly toasts = inject(ToastService);
  private readonly session = inject(SessionStore);
  private readonly approvals = inject(ManagerApprovalService);

  /** The import route, such as /products/import. */
  readonly path = input.required<string>();
  /** The permission that adds these records by hand; without it there is no button. */
  readonly permission = input.required<string>();
  /** The dialog's title, a dictionary key. */
  readonly title = input('ui.import.title');
  /** What one row is, a dictionary key. */
  readonly step2 = input('ui.import.step2');
  /** A small button, for a table row. */
  readonly small = input(false);
  /**
   * Records that apply at every branch (products, price lists): the import, its check and its
   * approvals name no branch, so an approval comes from someone who works at every branch, or the
   * owner alone may give it (QA-APPR-4, web#93; api#149).
   */
  readonly noBranch = input(false);
  /** After rows were saved, so the list can reload. */
  readonly imported = output<ImportReport>();

  protected readonly open = signal(false);
  protected readonly busy = signal(false);
  protected readonly file = signal<File | null>(null);
  protected readonly report = signal<ImportReport | null>(null);
  protected readonly failure = signal<string | null>(null);
  protected readonly allowed = computed(() => this.session.can(this.permission()));
  /** Every problem is an approval a manager can give here. */
  protected readonly needsApproval = computed(() => onlyApprovals(this.report()));
  protected readonly ready = computed(() => {
    const r = this.report();
    return !!this.file() && !!r && r.rows > 0 && (r.problemCount === 0 || this.needsApproval());
  });

  /**
   * A problem's words: the API's sentence, but an approval in the user's language, naming what a
   * manager approves (the API words it in English).
   */
  protected problemText(problem: ImportProblem): string {
    const approval = problem.approval;
    if (!approval) {
      return BUSY_REASONS.has(problem.reason)
        ? this.translations.t(`errors.${problem.reason}`, undefined, problem.message)
        : problem.message;
    }
    if (problem.reason === 'approval_invalid') {
      return this.translations.t('errors.approval_invalid', undefined, problem.message);
    }
    const action = this.translations.t(
      `approval.action.${approval.action}`,
      undefined,
      approval.action.toLowerCase().replace(/_/g, ' '),
    );
    // QA-UI-5: name what is approved, the medicines and their changes, not only the action.
    const what = this.approvalSubject(approval);
    return what
      ? this.translations.t('ui.import.approvalRowWhat', { action, what }, problem.message)
      : this.translations.t('ui.import.approvalRow', { action }, problem.message);
  }

  /**
   * What an approval covers, for its row: the first few items and how many more, else its
   * reference; empty when it names neither.
   */
  protected approvalSubject(approval: ImportApproval): string {
    // The API words them in English around the medicines' names (QA-I18N-2): shown in the user's
    // language, while the approval is still asked for the API's own reference.
    const lang = this.translations.lang();
    const t = (key: string, params?: Params, fallback?: string) =>
      this.translations.t(key, params, fallback);
    const items = (approval.items ?? []).map((item) => approvalText(item, lang, t));
    if (!items.length) {
      return approvalText(approval.reference ?? '', lang, t);
    }
    const more = Math.max(approval.itemCount ?? items.length, items.length) - ROW_ITEMS;
    const shown = items.slice(0, ROW_ITEMS).join('; ');
    return more > 0 ? `${shown} ${this.translations.t('approval.more', { count: more })}` : shown;
  }

  protected show(): void {
    this.file.set(null);
    this.report.set(null);
    this.failure.set(null);
    this.open.set(true);
  }

  protected close(): void {
    if (!this.busy()) {
      this.open.set(false);
    }
  }

  protected async template(): Promise<void> {
    try {
      const response = await firstValueFrom(
        this.http.get(apiUrl(`${this.path()}/template`), {
          params: toParams({ lang: this.translations.lang() }),
          responseType: 'blob',
          observe: 'response',
          context: new HttpContext().set(SILENT, true),
        }),
      );
      save(response);
    } catch {
      this.toasts.error(this.translations.t('ui.import.templateFailed'));
    }
  }

  /** Every problem is another change holding the same records: the file may simply go again. */
  protected readonly onlyBusy = computed(() => {
    const r = this.report();
    return !!r && r.problems.length > 0 && r.problems.every((p) => BUSY_REASONS.has(p.reason));
  });

  /** Checks the same file again, after a busy refusal. */
  protected async recheck(): Promise<void> {
    const chosen = this.file();
    if (chosen && !this.busy()) {
      await this.check(chosen);
    }
  }

  /** A chosen file is checked at once; nothing is saved. */
  protected async picked(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const chosen = input.files?.[0] ?? null;
    input.value = '';
    if (!chosen) {
      return;
    }
    await this.check(chosen);
  }

  private async check(chosen: File): Promise<void> {
    this.file.set(chosen);
    this.report.set(null);
    this.failure.set(null);
    this.busy.set(true);
    try {
      this.report.set(await this.send('/check', chosen));
    } catch (failure) {
      this.failure.set((failure as Error)?.message ?? this.translations.t('ui.import.failed'));
    } finally {
      this.busy.set(false);
    }
  }

  /**
   * Imports the file. When the report names approvals, a manager gives each on this screen first,
   * and the file goes with them as `X-Approval`. If the import then names an approval the check
   * could not foresee (or one given no longer fits, such as an expired one), it is asked for and
   * the file sent again with every approval, a few rounds at most.
   */
  protected async save(): Promise<void> {
    const chosen = this.file();
    if (!chosen) {
      return;
    }
    this.busy.set(true);
    try {
      const current = this.report();
      let needed = onlyApprovals(current) ? (current?.approvals ?? []) : [];
      const tokens = new Map<string, string>();
      for (let round = 0; ; round++) {
        for (const approval of needed) {
          const token = await this.approvals.ask({
            action: approval.action,
            amount: approval.amount,
            reference: approval.reference,
            selfApproval: approval.selfApproval,
            // Bound to the import's branch, or none when the import named none (QA-APPR-1).
            branchUid: approval.branchUid ?? null,
            // The manager sees what they approve: the medicines and their changes (QA-UI-5).
            ...(approval.items?.length
              ? { items: approval.items, itemCount: approval.itemCount ?? approval.items.length }
              : {}),
          });
          if (!token) {
            // Not approved: nothing was sent, the report stays as it is.
            return;
          }
          // One per approval, not per action: a file may need two class-change approvals.
          tokens.set(`${approval.action}|${approval.reference ?? ''}`, token);
        }
        const report = await this.send('', chosen, [...tokens.values()]);
        if (report.saved) {
          this.toasts.success(
            this.translations.t('ui.import.done', {
              creating: report.creating,
              updating: report.updating,
            }),
          );
          this.open.set(false);
          this.imported.emit(report);
          return;
        }
        if (!onlyApprovals(report) || round + 1 >= MAX_APPROVAL_ROUNDS) {
          // Something changed since the check (another person's edit): show what stopped it.
          this.report.set(report);
          return;
        }
        needed = report.approvals ?? [];
      }
    } catch (failure) {
      this.failure.set((failure as Error)?.message ?? this.translations.t('ui.import.failed'));
    } finally {
      this.busy.set(false);
    }
  }

  private send(suffix: string, file: File, approvals: string[] = []): Promise<ImportReport> {
    const form = new FormData();
    form.append('file', file, file.name);
    return this.api.post<ImportReport>(
      `${this.path()}${suffix}?lang=${encodeURIComponent(this.translations.lang())}`,
      form,
      // Several approvals go in one list header, as for any request that needs two.
      approvals.length
        ? {
            silent: true,
            noBranch: this.noBranch(),
            headers: { 'X-Approval': approvals.join(', ') },
          }
        : { silent: true, noBranch: this.noBranch() },
    );
  }
}

/** Saves the answer under the name the API gave it. */
function save(response: HttpResponse<Blob>): void {
  const disposition = response.headers.get('Content-Disposition') ?? '';
  const name = /filename="?([^";]+)"?/.exec(disposition)?.[1] ?? 'template.xlsx';
  const url = URL.createObjectURL(response.body as Blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
