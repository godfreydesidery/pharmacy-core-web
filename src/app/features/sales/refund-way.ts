import { SaleRefund } from '../../core/api/models';
import { Params } from '../../core/i18n/translations.store';

type T = (key: string, params?: Params, fallback?: string) => string;

/**
 * How one refund share went back, in words: "Mobile money (instead of cash)", "Voucher ••••7K2Q",
 * "Voucher ••••7K2Q (replaced ••••AB12)". Voucher codes come masked from the API and stay so.
 */
export function refundWay(refund: SaleRefund, t: T): string {
  let way = t('enum.' + refund.method, undefined, refund.method);
  if (refund.reference) {
    way += ` ${refund.reference}`;
  }
  if (refund.originalReference) {
    way += ` (${t('refund.replacedVoucher', { code: refund.originalReference })})`;
  }
  if (refund.insteadOf === 'CASH') {
    way += ` (${t('refund.insteadOfCash')})`;
  } else if (refund.insteadOf) {
    way += ` (${t('refund.insteadOf', {
      method: t('enum.' + refund.insteadOf, undefined, refund.insteadOf),
    })})`;
  }
  return way;
}
