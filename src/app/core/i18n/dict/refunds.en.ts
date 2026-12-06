/**
 * Refunds on the web, round 6 (owner's decisions of 6 Dec 2026): a cash refund the drawer cannot
 * pay goes back another way (api#144), the voucher a refund actually credited (api#148), and the
 * supplier's reference required on a supplier debit note.
 */
export const REFUNDS_EN: Readonly<Record<string, string>> = {
  // The drawer cannot pay the refund's cash part (api#144).
  'refund.drawerShort.title': 'Not enough cash in the drawer.',
  'refund.drawerShort.text':
    'The drawer holds {{available}} in cash, less than the {{cash}} cash refund. Choose another way to pay the cash part, then record the return again.',
  'refund.cashInstead': 'Pay the cash part by',
  'refund.pickInstead': 'Choose how to pay the cash part: the drawer cannot pay it.',
  'refund.insteadHint.MOBILE_MONEY': 'Send the money to the customer’s phone.',
  'refund.insteadHint.VOUCHER':
    'A new voucher holds the cash part; its code is shown once, to hand to the customer.',
  'refund.insteadHint.ACCOUNT_CREDIT': 'The cash part goes onto the customer’s account.',
  // A mobile money refund names where the money went (api#154).
  'refund.mobileReference': 'Customer’s phone number or M-Pesa code',
  'refund.mobileReferenceHint':
    'The number the money is sent to, or the transaction code from the M-Pesa message.',
  'refund.mobileReferencePlaceholder': 'e.g. 0712 345 678 or QK7H2M9XLP',
  'refund.mobileReferenceRequired':
    'Enter the customer’s phone number or the M-Pesa transaction code for the mobile money refund.',
  'refund.insteadOfCash': 'instead of cash',
  'refund.insteadOf': 'instead of {{method}}',
  'refund.replacedVoucher': 'replaced {{code}}',
  'refund.recordedInstead': '{{number}} recorded · refund {{amount}} · {{way}}',
  'refund.voucherTitle': 'Refund voucher',

  // API refusals.
  'errors.refund_exceeds_drawer':
    'The drawer holds {{available}} in cash, less than the {{cashRefund}} cash refund. Refund by mobile money, a voucher or the customer’s account instead.',
  'errors.cash_refund_method_not_needed':
    'The drawer can pay this {{cashRefund}} cash refund, so it is paid in cash. Another way is only for cash the drawer cannot pay.',
  'errors.refund_reference_required':
    'Enter the customer’s phone number or the M-Pesa transaction code for the mobile money refund.',
  'errors.cash_refund_method_not_allowed':
    'Instead of cash, a refund is paid by mobile money, a voucher or the customer’s account (only for a customer’s sale, in the base currency).',
  'errors.supplier_reference_required':
    'Enter the supplier’s reference: the number on their debit note.',
};
