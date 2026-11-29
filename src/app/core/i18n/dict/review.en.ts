/** The fixes of the regression and adversarial review of 29 Nov 2026. */
export const REVIEW_EN: Readonly<Record<string, string>> = {
  'errors.amount_required': 'Enter the amount paid, as on the receipt.',
  'errors.approval_attempts_locked':
    'Too many wrong approvals from this screen. Wait a few minutes before asking a manager again.',
  'errors.approver_code_required':
    "The manager's account uses an authenticator app: enter its code too.",
  'errors.as_of_in_future':
    'The billing cycle runs as of today or an earlier day, not a later one.',
  'errors.content_mismatch':
    'The file is not what its name says (for example an HTML page named .png). Choose the real file.',
  'errors.invalid_amount_precision':
    'An amount has more decimal places than the currency has. Round it to the cent.',
  'errors.paid_on_in_future': 'A payment cannot be dated after today.',
  'errors.payment_over':
    'The invoice is {{currency}} {{total}} but {{paid}} was entered. Record the invoice amount and refund or credit the rest.',
  'errors.reason_required': 'Write why.',
  'errors.stock_expired':
    'Only {{available}} of {{product}} can be sold: {{expired}} have reached their expiry date. A batch may not be sold on or after its expiry date.',
  'errors.tin_required': 'A VAT-registered pharmacy needs its TIN.',
  'errors.value_out_of_range': 'A number is too large or a text too long. Check what you entered.',
  'errors.vrn_required': 'A VAT-registered pharmacy needs its VAT registration number (VRN).',
};
