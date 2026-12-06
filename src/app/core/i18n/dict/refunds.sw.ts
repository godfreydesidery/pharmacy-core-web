/** Swahili for refunds.en.ts: refunds on the web, round 6 (owner's decisions of 6 Dec 2026). */
export const REFUNDS_SW: Readonly<Record<string, string>> = {
  'refund.drawerShort.title': 'Hakuna pesa taslimu za kutosha kwenye droo.',
  'refund.drawerShort.text':
    'Droo ina pesa taslimu {{available}}, pungufu ya marejesho ya pesa taslimu {{cash}}. Chagua njia nyingine ya kulipa sehemu ya pesa taslimu, kisha rekodi marejesho tena.',
  'refund.cashInstead': 'Lipa sehemu ya pesa taslimu kwa',
  'refund.pickInstead': 'Chagua jinsi ya kulipa sehemu ya pesa taslimu: droo haiwezi kuilipa.',
  'refund.insteadHint.MOBILE_MONEY': 'Tuma pesa kwenye simu ya mteja.',
  'refund.insteadHint.VOUCHER':
    'Vocha mpya inabeba sehemu ya pesa taslimu; namba yake inaonyeshwa mara moja, umpe mteja.',
  'refund.insteadHint.ACCOUNT_CREDIT': 'Sehemu ya pesa taslimu inaingia kwenye akaunti ya mteja.',
  'refund.mobileReference': 'Namba ya simu ya mteja au namba ya muamala wa M-Pesa',
  'refund.mobileReferenceHint':
    'Namba ambayo pesa zinatumwa, au namba ya muamala kutoka kwenye ujumbe wa M-Pesa.',
  'refund.mobileReferencePlaceholder': 'mfano 0712 345 678 au QK7H2M9XLP',
  'refund.mobileReferenceRequired':
    'Weka namba ya simu ya mteja au namba ya muamala wa M-Pesa kwa marejesho ya pesa kwa simu.',
  'refund.insteadOfCash': 'badala ya pesa taslimu',
  'refund.insteadOf': 'badala ya {{method}}',
  'refund.replacedVoucher': 'imechukua nafasi ya {{code}}',
  'refund.recordedInstead': '{{number}} imerekodiwa · marejesho {{amount}} · {{way}}',
  'refund.voucherTitle': 'Vocha ya marejesho',

  'errors.refund_exceeds_drawer':
    'Droo ina pesa taslimu {{available}}, pungufu ya marejesho ya pesa taslimu {{cashRefund}}. Rejesha kwa pesa kwa simu, vocha au akaunti ya mteja badala yake.',
  'errors.cash_refund_method_not_needed':
    'Droo inaweza kulipa marejesho haya ya pesa taslimu {{cashRefund}}, kwa hiyo yanalipwa kwa pesa taslimu. Njia nyingine ni kwa pesa taslimu ambazo droo haiwezi kulipa tu.',
  'errors.refund_reference_required':
    'Weka namba ya simu ya mteja au namba ya muamala wa M-Pesa kwa marejesho ya pesa kwa simu.',
  'errors.cash_refund_method_not_allowed':
    'Badala ya pesa taslimu, marejesho hulipwa kwa pesa kwa simu, vocha au akaunti ya mteja (kwa mauzo ya mteja tu, kwa sarafu ya msingi).',
  'errors.supplier_reference_required':
    'Weka kumbukumbu ya msambazaji: namba iliyo kwenye hati yake ya deni.',
};
