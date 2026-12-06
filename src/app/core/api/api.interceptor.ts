import { Router } from '@angular/router';
import {
  HttpContextToken,
  HttpErrorResponse,
  HttpEvent,
  HttpInterceptorFn,
  HttpRequest,
  HttpResponse,
} from '@angular/common/http';
import { Injector, inject } from '@angular/core';
import { Observable, catchError, from, map, switchMap, throwError, timer } from 'rxjs';
import { SettingsStore } from '../format/settings.store';
import { formatMoney } from '../format/format';
import { ConfirmIdentityService } from '../session/confirm-identity';
import { ManagerApprovalService, RateJump } from '../session/manager-approval';
import { OpenShiftService } from '../session/open-shift';
import { Params, Translations } from '../i18n/translations.store';
import { SessionStore } from '../session/session.store';
import { SignOutService } from '../session/sign-out';
import { ToastService } from '../ui/toast.service';
import { ApiError, localizeError } from './api-error';
import { isStaleWrite } from './concurrency';

/** Do not show a toast for a failure: the caller shows it itself, such as a form field error. */
export const SILENT = new HttpContextToken<boolean>(() => false);
/** Do not send `X-Branch-Id`, such as for a report across all branches. */
export const NO_BRANCH = new HttpContextToken<boolean>(() => false);
/** Already sent again after the person confirmed their password: do not ask a second time. */
const CONFIRMED = new HttpContextToken<boolean>(() => false);
/** A shift was opened at the till for this request: do not ask again. */
const SHIFT_OPENED = new HttpContextToken<boolean>(() => false);
/** The actions a manager already approved for this request: never asked for twice. */
const APPROVED = new HttpContextToken<readonly string[]>(() => []);
/** Already sent again after 409 prices_busy: a second refusal is shown, not retried. */
const RETRIED_BUSY = new HttpContextToken<boolean>(() => false);
/** The caller shows the success envelope's `warnings` itself: no warning toast. */
export const OWN_WARNINGS = new HttpContextToken<boolean>(() => false);

/** The longest the interceptor waits before sending a busy request again (Retry-After). */
const MAX_BUSY_WAIT_SECONDS = 3;

export const API_PREFIX = '/api/';

/** A manager's single-use approval of the request (see ManagerApprovalService). */
const APPROVAL_HEADER = 'X-Approval';

/**
 * The money-moving POSTs the API keeps idempotent (IETF Idempotency-Key header): each request
 * carries a fresh key, so a request the network repeats (a proxy retry, the request sent again
 * after "Confirm it is you") is recorded once. POST /sales carries its own key in the body.
 */
const IDEMPOTENT =
  /^\/api\/v1\/(receivables\/(payments|write-offs)|finance\/(supplier-payments|money-transfers)|expenses|sales\/[^/]+\/returns|sales\/returns\/[^/]+\/lines\/[^/]+\/release|vouchers(\/[^/]+\/(void|reissue))?|stock\/(adjustments|opening)|transfers(\/[^/]+\/receive)?|insurance\/remittances|goods-receipts|destructions|supplier-returns(\/[^/]+\/credit-note)?|pos\/payment-requests)$/;

/**
 * A save sent with `If-Match` that crossed someone else's change (412, or the product's 409
 * stale_version): the form that sent it explains it in its reload dialog (StaleRecordService), so
 * a toast as well would say it twice.
 */
function explainedByForm(request: HttpRequest<unknown>, error: ApiError): boolean {
  return request.headers.has('If-Match') && isStaleWrite(error);
}

interface Envelope {
  success: boolean;
  data: unknown;
  /**
   * Saved, with something to know (owner's decisions of 6 Dec 2026): `below_cost` (a price),
   * `account_overdrawn` (a payment or transfer leaving cash, the bank or mobile money below zero).
   */
  warnings?: ApiWarning[];
}

/** One of a success envelope's `warnings`: saved, but worth knowing, such as a price below cost. */
export interface ApiWarning {
  reason: string;
  message?: string;
  field?: string | null;
  productUid?: string | null;
  product?: string | null;
  plan?: string | null;
  price?: number | null;
  cost?: number | null;
  /** The money account a payment left below zero (`account_overdrawn`), such as "1020". */
  account?: string | null;
  /** That account's balance once the payment is booked: below zero. */
  balance?: number | null;
}

/** The money accounts of the chart a payment can overdraw (api#145), by their code. */
const MONEY_ACCOUNTS: Readonly<Record<string, string>> = {
  '1000': 'CASH',
  '1010': 'BANK',
  '1020': 'MOBILE_MONEY',
};

function isEnvelope(body: unknown): body is Envelope {
  return !!body && typeof body === 'object' && 'success' in body && 'data' in body;
}

/**
 * Adds the session's headers to every API request, unwraps the success envelope so callers get
 * `data` directly, and turns failures into {@link ApiError}s in the user's language: a toast by
 * default, and back to sign-in on 401 (saying why when the session ended for want of use).
 */
export const apiInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith(API_PREFIX)) {
    return next(request);
  }
  const session = inject(SessionStore);
  const toasts = inject(ToastService);
  const injector = inject(Injector);
  const translations = inject(Translations);

  let headers = request.headers;
  if (!headers.has('X-Correlation-Id')) {
    headers = headers.set('X-Correlation-Id', crypto.randomUUID());
  }
  if (!headers.has('Accept-Language')) {
    // The language of messages the API sends this user, such as an SMS receipt.
    headers = headers.set('Accept-Language', translations.lang());
  }
  if (
    request.method === 'POST' &&
    !headers.has('Idempotency-Key') &&
    IDEMPOTENT.test(request.url.split('?')[0])
  ) {
    headers = headers.set('Idempotency-Key', crypto.randomUUID());
  }
  const token = session.token();
  if (token && !headers.has('Authorization')) {
    headers = headers.set('Authorization', `Bearer ${token}`);
  }
  // Platform routes act above every tenant: the workspace the root administrator is in must not
  // scope them (the platform audit trail would otherwise show that tenant's entries).
  const platform = request.url.includes('/v1/platform/');
  const tenant = session.tenant();
  if (tenant && !platform && !headers.has('X-Tenant-Id')) {
    headers = headers.set('X-Tenant-Id', tenant.uid);
  }
  const branch = session.branch();
  if (branch && !platform && !headers.has('X-Branch-Id') && !request.context.get(NO_BRANCH)) {
    headers = headers.set('X-Branch-Id', branch.uid);
  }

  // A save the API accepted with warnings (a price below cost) says so, in the user's language,
  // whichever page sent it: every save shows them without each page knowing about them.
  const warn = (warnings: unknown, attempt: HttpRequest<unknown>): void => {
    if (!Array.isArray(warnings) || !warnings.length || attempt.context.get(OWN_WARNINGS)) {
      return;
    }
    const currency = injector.get(SettingsStore).currency();
    toasts.warning(
      warningText(warnings as ApiWarning[], currency, (key, params, fallback) =>
        translations.t(key, params, fallback),
      ),
    );
  };

  const unwrap = (attempt: HttpRequest<unknown>) =>
    map((event: HttpEvent<unknown>) => {
      if (event instanceof HttpResponse && isEnvelope(event.body)) {
        warn(event.body.warnings, attempt);
        return event.clone({ body: event.body.data });
      }
      return event;
    });

  // Sends the request; after "Confirm it is you" or a manager's approval it is sent again through
  // here, so a refusal of the second attempt is handled (and shown) like any other.
  const send = (attempt: HttpRequest<unknown>): Observable<HttpEvent<unknown>> =>
    next(attempt).pipe(
      unwrap(attempt),
      catchError((failure: unknown) =>
        // A file download's refusal arrives as a Blob: read its problem first, so its reason
        // and words are shown like any other refusal's.
        failure instanceof HttpErrorResponse && failure.error instanceof Blob
          ? from(problemOfBlob(failure)).pipe(switchMap((read) => fail(read, attempt)))
          : fail(failure, attempt),
      ),
    );

  const fail = (
    failure: unknown,
    attempt: HttpRequest<unknown>,
  ): Observable<HttpEvent<unknown>> => {
    const error = localizeError(
      ApiError.from(failure),
      translations.lang(),
      (key, params, fallback) => translations.t(key, params, fallback),
    );
    if (error.reason === 'reauthentication_required' && !attempt.context.get(CONFIRMED)) {
      // A sensitive account change after a while: ask for the password, then send it again.
      return from(injector.get(ConfirmIdentityService).ask()).pipe(
        switchMap((confirmed) =>
          confirmed
            ? send(attempt.clone({ context: attempt.context.set(CONFIRMED, true) }))
            : throwError(() => error),
        ),
      );
    }
    if (error.reason === 'shift_required' && !attempt.context.get(SHIFT_OPENED)) {
      // The pharmacy requires an open shift: the cashier opens one here, then it goes again.
      return from(injector.get(OpenShiftService).ask()).pipe(
        switchMap((opened) =>
          opened
            ? send(attempt.clone({ context: attempt.context.set(SHIFT_OPENED, true) }))
            : throwError(() => error),
        ),
      );
    }
    const approved = attempt.context.get(APPROVED);
    const action = String(error.extras['action'] ?? '');
    if (error.reason === 'approval_required' && !approved.includes(action)) {
      // Above the pharmacy's limit: a manager approves on this screen, then it goes again.
      // One request may need two (a late return of a damaged controlled medicine): each
      // approval is added to the list header, and an action is never asked for twice.
      const amount = Number(error.extras['amount'] ?? 0);
      // The owner alone able to approve here may approve it themselves (selfApproval).
      const selfApproval = error.extras['selfApproval'] === true;
      // The approval is bound to what it is for (QA-APPR-1): the reference the API named.
      const reference = (error.extras['reference'] as string | undefined) ?? null;
      // Asked for the branch the request named (or none): the API binds an approval to it.
      const branchUid = attempt.headers.get('X-Branch-Id');
      // What it covers, when the API lists it (several medicines at once, QA-IMP-2).
      const items = Array.isArray(error.extras['items'])
        ? (error.extras['items'] as unknown[]).map(String)
        : null;
      const rateJump = rateJumpOf(error);
      return from(
        injector.get(ManagerApprovalService).ask({
          action,
          amount,
          selfApproval,
          reference,
          branchUid,
          ...(items?.length
            ? { items, itemCount: Number(error.extras['itemCount'] ?? items.length) }
            : {}),
          ...(rateJump ? { rateJump } : {}),
        }),
      ).pipe(
        switchMap((token) => {
          if (!token) {
            return throwError(() => error);
          }
          const sent = attempt.headers.get(APPROVAL_HEADER);
          return send(
            attempt.clone({
              headers: attempt.headers.set(APPROVAL_HEADER, sent ? `${sent}, ${token}` : token),
              context: attempt.context.set(APPROVED, [...approved, action]),
            }),
          );
        }),
      );
    }
    if (
      error.reason === 'prices_busy' &&
      !attempt.context.get(RETRIED_BUSY) &&
      (attempt.method === 'PUT' || attempt.method === 'DELETE')
    ) {
      // Another price change for the same medicines was still saving and nothing was written
      // (409, Retry-After): a PUT or DELETE says the whole state it wants, so sending it once more
      // after the wait cannot do it twice. A POST is never repeated here; its page says to try again.
      const wait = Math.min(Math.max(error.retryAfterSeconds ?? 1, 1), MAX_BUSY_WAIT_SECONDS);
      return timer(wait * 1000).pipe(
        switchMap(() => send(attempt.clone({ context: attempt.context.set(RETRIED_BUSY, true) }))),
      );
    }
    const signingIn = attempt.url.includes('/auth/sign-in');
    const signingOut = attempt.url.includes('/auth/sign-out');
    if (error.status === 401 && !signingIn) {
      if (!signingOut) {
        // Looked up here, not above: the service itself sends requests through this interceptor.
        void injector.get(SignOutService).end(error.reason === 'session_idle' ? 'idle' : 'expired');
      }
    } else if (error.reason === 'two_factor_required_by_pharmacy') {
      // G16: this pharmacy requires a second factor; set one up, then come back.
      toasts.error(error.message);
      void injector.get(Router).navigateByUrl('/account?setup=2fa');
    } else if (!attempt.context.get(SILENT) && !explainedByForm(attempt, error)) {
      toasts.error(error.message);
    }
    return throwError(() => error);
  };

  return send(request.clone({ headers }));
};

/** FX_RATE_JUMP's members, when the refusal carries them all. */
function rateJumpOf(error: ApiError): RateJump | null {
  const e = error.extras;
  const names = ['previousRate', 'rate', 'changePercent', 'maxChangePercent'] as const;
  if (
    !names.every((name) => e[name] !== undefined && e[name] !== null && !isNaN(Number(e[name])))
  ) {
    return null;
  }
  return {
    previousRate: Number(e['previousRate']),
    rate: Number(e['rate']),
    changePercent: Number(e['changePercent']),
    maxChangePercent: Number(e['maxChangePercent']),
  };
}

/**
 * The words of a save's warnings: the first in full (`warnings.<reason>`, with the product, price,
 * cost and plan it names, or the money account and its balance), and how many more. A reason the web does not know keeps the API's
 * sentence.
 */
export function warningText(
  warnings: readonly ApiWarning[],
  currency: string,
  t: (key: string, params?: Params, fallback?: string) => string,
): string {
  const first = warnings[0];
  const params: Params = {
    product: first.product ?? '',
    plan: first.plan ?? '',
    price:
      first.price === null || first.price === undefined ? '' : formatMoney(first.price, currency),
    cost: first.cost === null || first.cost === undefined ? '' : formatMoney(first.cost, currency),
    account: accountName(first.account, t),
    balance:
      first.balance === null || first.balance === undefined
        ? ''
        : formatMoney(first.balance, currency),
  };
  const key = `warnings.${first.reason}${first.plan ? '.plan' : ''}`;
  const fallback = first.message ?? t('warnings.generic');
  let text = t(
    key,
    params,
    first.plan ? t(`warnings.${first.reason}`, params, fallback) : fallback,
  );
  if (warnings.length > 1) {
    text = `${text} ${t('warnings.more', { count: warnings.length - 1 })}`;
  }
  return text;
}

/** "1020 Mobile money": a money account's code and its name in the user's language. */
function accountName(
  code: string | null | undefined,
  t: (key: string, params?: Params, fallback?: string) => string,
): string {
  if (!code) {
    return '';
  }
  const kind = MONEY_ACCOUNTS[code];
  return kind ? `${code} ${t(`moneyTransfer.account.${kind}`, undefined, kind)}` : code;
}

/** The failure with its Blob body read as the problem JSON it holds (or no body if it is not). */
async function problemOfBlob(failure: HttpErrorResponse): Promise<HttpErrorResponse> {
  let error: unknown = null;
  try {
    error = JSON.parse(await blobText(failure.error as Blob));
  } catch {
    error = null;
  }
  return new HttpErrorResponse({
    error,
    headers: failure.headers,
    status: failure.status,
    statusText: failure.statusText,
    url: failure.url ?? undefined,
  });
}

function blobText(blob: Blob): Promise<string> {
  if (typeof blob.text === 'function') {
    return blob.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}
