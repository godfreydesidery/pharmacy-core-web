/**
 * The owner's decisions of 6 Dec 2026 on the web (round 5): debit notes, deposits, lost vouchers,
 * the till's "No sale", warnings on saves, busy prices, the VAT rate cap and the approval dialog in
 * the user's language.
 */
export const ROUND5_EN: Readonly<Record<string, string>> = {
  // An approval's reference and items, worded in the user's language (QA-I18N-2).
  'approvalText.controlled': '{{count}} controlled',
  'approvalText.openingStock': 'Opening stock',
  'approvalText.branchPriceAt': 'Branch price at {{branch}}',
  'approvalText.sale': 'Sale {{key}}',
  'approvalText.saleDiscount': 'Sale discount',
  'approvalText.debitNote': 'Debit note on {{number}}, {{total}}',
  'approvalText.deposit': 'Deposit for {{customer}}',
  'approvalText.voucher': 'Voucher {{code}}',
  'approvalText.rule': 'Rule: {{percent}}% below Normal Sale',
  'approvalText.planRule': 'rule, {{percent}}% below Normal Sale',

  // A save's warnings (the success envelope's `warnings`).
  'warnings.below_cost':
    'Saved, but {{product}} now sells at {{price}}, below its cost of {{cost}}.',
  'warnings.below_cost.plan':
    'Saved, but {{product}} now sells at {{price}} on {{plan}}, below its cost of {{cost}}.',
  'warnings.more': '(and {{count}} more)',
  'warnings.generic': 'Saved, with a warning.',

  // Debit notes (web#76).
  'debitNote.title': 'Debit notes',
  'debitNote.supplierTitle': 'Supplier debit notes',
  'debitNote.issue': 'Issue debit note',
  'debitNote.issueTitle': 'Issue a debit note',
  'debitNote.record': 'Record debit note',
  'debitNote.recordTitle': 'Record a supplier debit note',
  'debitNote.number': 'Number',
  'debitNote.date': 'Date',
  'debitNote.reason': 'Reason',
  'debitNote.taxCategory': 'VAT',
  'debitNote.net': 'Net amount',
  'debitNote.vat': 'VAT',
  'debitNote.total': 'Total',
  'debitNote.none': 'No debit notes',
  'debitNote.saleHint':
    'Charges {{customer}} more for this sale, on their account, with VAT. It must fit their credit limit; above the approval limit a manager approves it.',
  'debitNote.saleReasonHint': 'Such as an item charged too low on the invoice',
  'debitNote.estimate': 'VAT at {{rate}}%: about {{tax}}. Total about {{total}}.',
  'debitNote.issued': 'Debit note {{number}} issued: {{total}} charged to the account.',
  'debitNote.needsCustomer': 'A debit note is charged to the sale’s customer: this sale has none.',
  'debitNote.returnedSale':
    'This sale was returned in full: a debit note cannot charge more on it.',
  'debitNote.supplierHint':
    'Raises what is owed to {{supplier}} for this receipt, with its input VAT.',
  'debitNote.vatHint': 'At most {{max}} ({{percent}}% of the net).',
  'debitNote.supplierReference': 'Supplier’s reference',
  'debitNote.supplierReferenceHint':
    'The number on the supplier’s debit note; one note per reference.',
  'debitNote.supplierReasonHint': 'Such as transport charged after the invoice',
  'debitNote.recorded': 'Supplier debit note {{number}} recorded: {{total}} more owed.',

  // Receivables payments: method required, deposits.
  'receivables.chooseMethod': 'Choose how it was paid',
  'receivables.keepAsDeposit': 'Keep the excess of {{amount}} as a deposit on the account',
  'receivables.depositHint':
    'The excess stays on the account for later purchases. Above the approval limit a manager approves it.',
  'receivables.overpayRefused':
    'More than is owed is refused unless the excess is kept as a deposit.',
  'receivables.depositAsk.title': 'Keep the excess as a deposit?',
  'receivables.depositAsk.text':
    'This payment is {{excess}} more than {{customer}} owes. Keep the excess on the account as a deposit?',
  'receivables.depositAsk.balance': 'Owed',
  'receivables.depositAsk.amount': 'Paid',
  'receivables.depositAsk.excess': 'Deposit',
  'receivables.depositAsk.ok': 'Keep as deposit',
  'receivables.depositAsk.no': 'Change the amount',

  // Vouchers: lost vouchers reissued, chosen codes.
  'vouchers.reissue': 'Reissue (lost)',
  'vouchers.reissueTitle': 'Reissue lost voucher {{code}}?',
  'vouchers.reissueText':
    'The lost code stops working at once. A new voucher with a new code carries its balance, expiry and holder.',
  'vouchers.reissueReason': 'Reason',
  'vouchers.reissueReasonHint': 'Such as: the holder lost the printed voucher',
  'vouchers.reissuedTitle': 'Voucher reissued',
  'vouchers.reissuedOldVoid': 'The lost voucher is void; only this new code can be spent.',
  'vouchers.replacedBy': 'Replaced by {{code}}',
  'vouchers.replacedByOther': 'Replaced by a reissued voucher',
  'vouchers.replaces': 'Replaces lost voucher {{code}}',
  'vouchers.replacesOther': 'Reissued for a lost voucher',
  'vouchers.codeRule':
    'At least {{minLength}} letters or digits, not one repeated, not a run such as 12345678.',
  'vouchers.weakCode.too_short': 'Use at least {{minLength}} letters or digits.',
  'vouchers.weakCode.one_character': 'Not one character repeated: anyone could guess it.',
  'vouchers.weakCode.sequential': 'Not a run up or down such as 12345678: anyone could guess it.',

  // The till's "No sale" (web#77).
  'pos.noSale.button': 'No sale',
  'pos.noSale.hint': 'Record opening the drawer without a sale (F8)',
  'pos.noSale.title': 'No sale',
  'pos.noSale.text':
    'Opening the cash drawer without a sale is recorded for the managers’ no-sale report.',
  'pos.noSale.reason': 'Reason (optional)',
  'pos.noSale.reasonHint': 'Such as change for another till',
  'pos.noSale.record': 'Record no sale',
  'pos.noSale.recorded': 'No sale recorded.',

  // Exchange rates: how far a manual rate moves.
  'fx.change': 'Rate in force {{previous}}: a change of {{percent}}%.',
  'fx.changeLarge':
    'Rate in force {{previous}}: a change of {{percent}}%. A change this big needs a manager’s approval when you save.',

  // Imports refused because another change held the records.
  'ui.import.busy':
    'Another change to the same records was saving, so nothing was saved. Check the file again in a moment.',
  'ui.import.checkAgain': 'Check again',

  // Stock received at no cost (a supplier's bonus), and pack sizes (R5 stock).
  'stock.noCost.label': 'Bonus, no cost',
  'stock.noCost.lines':
    '{lines, plural, one {# line} other {# lines}}, {units, plural, one {# unit} other {# units}}',
  'stock.noCost.column': 'Bonus, no cost',
  'stock.noCost.batches':
    '{batches, plural, one {# batch} other {# batches}}, {units, plural, one {# unit} other {# units}}',
  'stock.noCost.batchesColumn': 'No-cost batches',
  'stock.noCost.unitsColumn': 'No-cost units',
  'stock.noCost.caption':
    '{batches, plural, one {# batch} other {# batches}} at no cost ({units, plural, one {# unit} other {# units}})',
  'repack.tooManyUnits': 'A pack holds at most {{max}} units.',

  // The API's refusals of round 5.
  'errors.receipt_cost_not_exact':
    'Batch {{batch}} of {{product}} already holds stock at {{batchUnitCost}}, and these units would not average to a whole cost with it. Receive them under another batch number.',
  'errors.units_per_pack_too_large': 'A pack holds at most {{maxUnitsPerPack}} units.',
  'errors.all_branches_required':
    'This changes every branch, so only someone who works at all branches can do it.',
  'errors.debit_note_on_returned_sale':
    'Sale {{saleNumber}} was returned in full: a debit note cannot charge more on it.',
  'errors.duplicate_debit_note':
    'The supplier’s reference {{supplierReference}} is already on debit note {{number}}.',
  'errors.invalid_vat_amount':
    'The VAT cannot be more than {{max}} ({{maxRatePercent}}% of the net amount).',
  'errors.invalid_vat_rate': 'The VAT rate must be between {{min}}% and {{max}}%.',
  'errors.payment_exceeds_balance':
    'The payment is {{currency}} {{excess}} more than the balance of {{currency}} {{balance}}. Keep the excess as a deposit, or lower the amount.',
  'errors.payment_method_required': 'Choose how the payment was made.',
  'errors.prices_busy': 'Another price change for these medicines is still saving.',
  'errors.server_busy': 'The server is busy; wait a moment and try again.',
  'errors.voucher_attempts_exceeded':
    'Too many wrong voucher codes at this till ({{limit}} in {{windowMinutes}} minutes).',
  'errors.weak_voucher_code':
    'That code is too easy to guess: use at least {{minLength}} letters or digits, not one repeated or a run.',
};
