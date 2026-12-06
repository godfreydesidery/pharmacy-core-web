/** Swahili for money.en.ts: kuweka mapato benki / kuhamisha fedha, na tahadhari ya akaunti chini ya sifuri. */
export const MONEY_SW: Readonly<Record<string, string>> = {
  'nav.finance.money-transfers': 'Hamisha fedha',
  'title.move-money': 'Hamisha fedha',

  'moneyTransfer.title': 'Weka mapato benki / hamisha fedha',
  'moneyTransfer.sub':
    'Peleka mapato ya droo benki, hamisha pesa za simu kwenda benki au ongeza kianzio. Kila uhamisho unaingizwa kwenye vitabu.',
  'moneyTransfer.new': 'Hamisha fedha',
  'moneyTransfer.formTitle': 'Hamisha fedha kati ya akaunti',
  'moneyTransfer.from': 'Kutoka',
  'moneyTransfer.to': 'Kwenda',
  'moneyTransfer.amount': 'Kiasi',
  'moneyTransfer.date': 'Tarehe',
  'moneyTransfer.reference': 'Kumbukumbu',
  'moneyTransfer.referenceHint': 'Hati ya kuweka benki, namba ya muamala au sababu.',
  'moneyTransfer.number': 'Namba',
  'moneyTransfer.by': 'Na',
  'moneyTransfer.account': 'Akaunti',
  'moneyTransfer.allAccounts': 'Akaunti zote',
  'moneyTransfer.none': 'Bado hakuna fedha zilizohamishwa',
  'moneyTransfer.inBooks': 'kwenye vitabu, matawi yote',
  'moneyTransfer.sameAccount': 'Chagua akaunti nyingine ya kupeleka fedha.',
  'moneyTransfer.chooseBranch': 'Chagua tawi la kuhamishia fedha',
  'moneyTransfer.recorded': 'Fedha zimehamishwa: {{number}}.',
  'moneyTransfer.confirm.title': 'Hamisha fedha hizi?',
  'moneyTransfer.confirm.text':
    'Zinaingizwa kwenye vitabu mara moja; uhamisho mwingine tu ndio unaweza kuzirudisha.',
  'moneyTransfer.confirm.ok': 'Hamisha fedha',
  'moneyTransfer.account.CASH': 'Pesa taslimu',
  'moneyTransfer.account.BANK': 'Benki',
  'moneyTransfer.account.MOBILE_MONEY': 'Pesa kwa simu',

  'warnings.account_overdrawn':
    'Imehifadhiwa, lakini {{account}} sasa iko chini ya sifuri kwenye vitabu ({{balance}}). Hakikisha fedha zilitoka wapi.',

  'errors.invalid_money_account': 'Hamisha fedha kati ya pesa taslimu, benki na pesa kwa simu.',
  'errors.same_money_account':
    'Fedha huhamishwa kutoka akaunti moja kwenda nyingine: chagua akaunti mbili tofauti.',
  'errors.transfer_reference_required':
    'Taja hati ya kuweka benki, namba ya muamala au sababu ya uhamisho.',
};
