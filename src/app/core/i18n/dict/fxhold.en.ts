/**
 * Held exchange rates (owner's decision of 6 Dec 2026, api#151): an automatic refresh that moves a
 * rate more than 20% is held until a manager accepts or rejects it.
 */
export const FXHOLD_EN: Readonly<Record<string, string>> = {
  'fxHold.title': 'Held exchange rates',
  'fxHold.intro':
    'The rate provider sent a rate more than {{max}}% away from the rate in use. It is not used until a manager accepts it; the till keeps the old rate meanwhile.',
  'fxHold.inUse': 'In use',
  'fxHold.new': 'New rate',
  'fxHold.change': 'Change',
  'fxHold.arrived': 'Arrived',
  'fxHold.source': 'From',
  'fxHold.accept': 'Accept',
  'fxHold.reject': 'Reject',
  'fxHold.managerOnly': 'A manager accepts or rejects it.',
  'fxHold.acceptTitle': 'Use {{pair}} {{rate}}?',
  'fxHold.acceptText':
    'From now on 1 {{base}} = {{rate}} {{quote}} on new sales, purchases and payments, instead of {{previous}}. Documents already saved keep their rate.',
  'fxHold.acceptConfirm': 'Yes, use the new rate',
  'fxHold.rejectTitle': 'Reject {{pair}} {{rate}}?',
  'fxHold.rejectText':
    'The new rate is not used and {{previous}} stays in use. A later refresh may bring a new rate to review.',
  'fxHold.rejectConfirm': 'Yes, reject it',
  'fxHold.accepted': '1 {{base}} = {{rate}} {{quote}} is now in use',
  'fxHold.rejected': '{{pair}} {{rate}} rejected; {{previous}} stays in use',
  'fxHold.heldToast':
    '{count, plural, one {# rate was held: it is too far from the rate in use} other {# rates were held: they are too far from the rates in use}}. A manager reviews them below.',
  'tpl.tenant.fx_rate_held': 'Exchange rate held',
  'errors.pending_rate_not_found': 'That held exchange rate no longer exists.',
  'errors.pending_rate_settled':
    'That held exchange rate was already settled ({{outcome}}). Refresh the page.',
};
