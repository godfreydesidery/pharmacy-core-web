import type { Lang, Params } from './translations.store';

type T = (key: string, params?: Params, fallback?: string) => string;

/** The dispensing classes the API names in a class change, by their code. */
const CLASSES = new Set(['OTC', 'PRESCRIPTION', 'CONTROLLED']);
const CLASS = '(OTC|PRESCRIPTION|CONTROLLED)';
/** A plain number as the API writes one: 750.00, 73.34, 1200. */
const NUMBER = '-?\\d+(?:[.,]\\d+)*';

/**
 * An approval's item or reference in the user's language (QA-I18N-2, web#91). The API writes them
 * in English, around names it copies from the records: `Morphine 10mg (P00003): CONTROLLED → OTC`,
 * `ORS Sachet (P00004): Normal Sale 750.00, 73.34%`, `Opening stock: … and 54 more #<digest>`.
 *
 * Only the API's own words are translated, and only where the API puts them: a prefix it starts a
 * reference with, the class change it ends an item with, "Normal Sale" right before a price, "and N
 * more" right before the digest. A medicine, customer, plan or branch name is never touched, even
 * when it holds one of those words elsewhere. English is returned as it came.
 *
 * Display only: the approval is bound to the reference byte for byte, so what is sent back to
 * `POST /approvals` is always the API's own text, never this.
 */
export function approvalText(text: string, lang: Lang, t: T): string {
  if (lang === 'en' || !text) {
    return text;
  }
  // " #<digest>" (22 base64url characters) ends a reference covering several items: kept.
  let rest = text;
  let digest = '';
  const hash = / #[A-Za-z0-9_-]{22}$/.exec(rest);
  if (hash) {
    digest = hash[0];
    rest = rest.slice(0, hash.index);
  }
  let more = '';
  const counted = / and (\d+) more$/.exec(rest);
  if (counted) {
    more = ` ${t('approval.more', { count: Number(counted[1]) })}`;
    rest = rest.slice(0, counted.index);
  }
  return prefix(rest, t) + more + digest;
}

/** The reference's head, when it is one the API starts a reference with; then its body. */
function prefix(text: string, t: T): string {
  let m: RegExpExecArray | null;
  if ((m = /^(\d+) controlled: /.exec(text))) {
    return `${t('approvalText.controlled', { count: Number(m[1]) })}: ${body(text.slice(m[0].length), t)}`;
  }
  if ((m = /^Opening stock:? /.exec(text))) {
    return `${t('approvalText.openingStock')}: ${body(text.slice(m[0].length), t)}`;
  }
  if ((m = /^Branch price at (.+?): /.exec(text))) {
    return `${t('approvalText.branchPriceAt', { branch: m[1] })}: ${body(text.slice(m[0].length), t)}`;
  }
  // "Sale <idempotency key>" (a UUID), alone or before the line it names; "Sale discount".
  if ((m = /^Sale ([0-9a-fA-F-]{36})(: |$)/.exec(text))) {
    const head = t('approvalText.sale', { key: m[1] });
    return m[2] ? `${head}: ${body(text.slice(m[0].length), t)}` : head;
  }
  if (text === 'Sale discount') {
    return t('approvalText.saleDiscount');
  }
  if ((m = new RegExp(`^Debit note on (\\S+), (${NUMBER})$`).exec(text))) {
    return t('approvalText.debitNote', { number: m[1], total: m[2] });
  }
  if ((m = /^Deposit for (.+)$/.exec(text))) {
    return t('approvalText.deposit', { customer: m[1] });
  }
  if ((m = /^Voucher (•{4}\S*)$/.exec(text))) {
    return t('approvalText.voucher', { code: m[1] });
  }
  if ((m = new RegExp(`^Rule: (${NUMBER})% below Normal$`).exec(text))) {
    return t('approvalText.rule', { percent: m[1] });
  }
  return body(text, t);
}

/** The words the API puts after a name: a class change, "Normal Sale <price>", a plan's rule. */
function body(text: string, t: T): string {
  let out = text;
  // "…: CONTROLLED → OTC" (an import's item) or "…: OTC to PRESCRIPTION" (one product's save).
  const change = new RegExp(`: ${CLASS} (→|to) ${CLASS}$`).exec(out);
  if (change && CLASSES.has(change[1]) && CLASSES.has(change[3])) {
    out = `${out.slice(0, change.index)}: ${dispensing(change[1], t)} → ${dispensing(change[3], t)}`;
  }
  // "…: rule, 30% below Normal" (a plan whose rule alone is deep).
  out = out.replace(
    new RegExp(`: rule, (${NUMBER})% below Normal$`),
    (_all, percent: string) => `: ${t('approvalText.planRule', { percent })}`,
  );
  // "…: Normal Sale 750.00" and "(Normal 1,000.00)": only right before a price.
  out = out.replace(new RegExp(`: Normal Sale (?=${NUMBER})`), () => `: ${t('plans.normal')} `);
  out = out.replace(
    new RegExp(`\\(Normal (${NUMBER})\\)`),
    (_all, price: string) => `(${t('plans.normal')} ${price})`,
  );
  return out;
}

function dispensing(code: string, t: T): string {
  return t(`enum.${code}`, undefined, code);
}
