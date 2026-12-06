/**
 * Bank takings / move money (api#145, the owner's decision of 6 Dec 2026): money moved between
 * cash, the bank and mobile money, and the warning when a payment leaves one of them below zero.
 */
export const MONEY_EN: Readonly<Record<string, string>> = {
  'nav.finance.money-transfers': 'Move money',
  'title.move-money': 'Move money',

  'moneyTransfer.title': 'Bank takings / move money',
  'moneyTransfer.sub':
    "Bank the till's takings, sweep mobile money to the bank or top up a float. Each transfer is posted to the books.",
  'moneyTransfer.new': 'Move money',
  'moneyTransfer.formTitle': 'Move money between accounts',
  'moneyTransfer.from': 'From',
  'moneyTransfer.to': 'To',
  'moneyTransfer.amount': 'Amount',
  'moneyTransfer.date': 'Date',
  'moneyTransfer.reference': 'Reference',
  'moneyTransfer.referenceHint': 'The deposit slip, the transaction code or the reason.',
  'moneyTransfer.number': 'Number',
  'moneyTransfer.by': 'By',
  'moneyTransfer.account': 'Account',
  'moneyTransfer.allAccounts': 'All accounts',
  'moneyTransfer.none': 'No money moved yet',
  'moneyTransfer.inBooks': 'in the books, all branches',
  'moneyTransfer.sameAccount': 'Choose another account to move the money to.',
  'moneyTransfer.chooseBranch': 'Choose a branch to move money at',
  'moneyTransfer.recorded': 'Money moved: {{number}}.',
  'moneyTransfer.confirm.title': 'Move this money?',
  'moneyTransfer.confirm.text':
    'It is posted to the books at once; only another transfer can move it back.',
  'moneyTransfer.confirm.ok': 'Move money',
  'moneyTransfer.account.CASH': 'Cash on hand',
  'moneyTransfer.account.BANK': 'Bank',
  'moneyTransfer.account.MOBILE_MONEY': 'Mobile money',

  // A payment or transfer that leaves cash, the bank or mobile money below zero (a save's warning).
  'warnings.account_overdrawn':
    'Saved, but {{account}} is now below zero in the books ({{balance}}). Check where the money came from.',

  // The API's refusals of a transfer.
  'errors.invalid_money_account': 'Move money between cash, the bank and mobile money.',
  'errors.same_money_account':
    'Money is moved from one account to another: choose two different accounts.',
  'errors.transfer_reference_required':
    'Give the deposit slip, the transaction code or the reason for the transfer.',
};
