/** Swahili for round5.en.ts: the owner's decisions of 6 Dec 2026 on the web. */
export const ROUND5_SW: Readonly<Record<string, string>> = {
  'approvalText.controlled': 'Zinazodhibitiwa {{count}}',
  'approvalText.openingStock': 'Bidhaa za mwanzo',
  'approvalText.branchPriceAt': 'Bei ya tawi la {{branch}}',
  'approvalText.sale': 'Mauzo {{key}}',
  'approvalText.saleDiscount': 'Punguzo la mauzo',
  'approvalText.debitNote': 'Hati ya deni kwa {{number}}, {{total}}',
  'approvalText.deposit': 'Amana ya {{customer}}',
  'approvalText.voucher': 'Vocha {{code}}',
  'approvalText.rule': 'Kanuni: {{percent}}% chini ya Mauzo ya Kawaida',
  'approvalText.planRule': 'kanuni, {{percent}}% chini ya Mauzo ya Kawaida',

  'warnings.below_cost':
    'Imehifadhiwa, lakini {{product}} sasa inauzwa kwa {{price}}, chini ya gharama yake ya {{cost}}.',
  'warnings.below_cost.plan':
    'Imehifadhiwa, lakini {{product}} sasa inauzwa kwa {{price}} kwenye {{plan}}, chini ya gharama yake ya {{cost}}.',
  'warnings.more': '(na {{count}} zaidi)',
  'warnings.generic': 'Imehifadhiwa, pamoja na tahadhari.',

  'debitNote.title': 'Hati za deni',
  'debitNote.supplierTitle': 'Hati za deni za msambazaji',
  'debitNote.issue': 'Toa hati ya deni',
  'debitNote.issueTitle': 'Toa hati ya deni',
  'debitNote.record': 'Rekodi hati ya deni',
  'debitNote.recordTitle': 'Rekodi hati ya deni ya msambazaji',
  'debitNote.number': 'Namba',
  'debitNote.date': 'Tarehe',
  'debitNote.reason': 'Sababu',
  'debitNote.taxCategory': 'VAT',
  'debitNote.net': 'Kiasi halisi',
  'debitNote.vat': 'VAT',
  'debitNote.total': 'Jumla',
  'debitNote.none': 'Hakuna hati za deni',
  'debitNote.saleHint':
    'Inamtoza {{customer}} zaidi kwa mauzo haya, kwenye akaunti yake, pamoja na VAT. Lazima itoshee kikomo chake cha mkopo; zaidi ya kikomo cha idhini meneja anaidhinisha.',
  'debitNote.saleReasonHint': 'Kwa mfano bidhaa iliyotozwa bei ndogo kwenye ankara',
  'debitNote.estimate': 'VAT kwa {{rate}}%: takriban {{tax}}. Jumla takriban {{total}}.',
  'debitNote.issued': 'Hati ya deni {{number}} imetolewa: {{total}} imetozwa kwenye akaunti.',
  'debitNote.needsCustomer': 'Hati ya deni humtoza mteja wa mauzo: mauzo haya hayana mteja.',
  'debitNote.returnedSale':
    'Mauzo haya yalirudishwa yote: hati ya deni haiwezi kutoza zaidi juu yake.',
  'debitNote.supplierHint':
    'Inaongeza kinachodaiwa na {{supplier}} kwa upokeaji huu, pamoja na VAT ya manunuzi.',
  'debitNote.vatHint': 'Isizidi {{max}} ({{percent}}% ya kiasi halisi).',
  'debitNote.supplierReference': 'Kumbukumbu ya msambazaji',
  'debitNote.supplierReferenceHint':
    'Namba iliyo kwenye hati ya deni ya msambazaji; hati moja kwa kila kumbukumbu.',
  'debitNote.supplierReasonHint': 'Kwa mfano usafiri uliotozwa baada ya ankara',
  'debitNote.recorded':
    'Hati ya deni ya msambazaji {{number}} imerekodiwa: {{total}} zaidi zinadaiwa.',

  'receivables.chooseMethod': 'Chagua jinsi ilivyolipwa',
  'receivables.keepAsDeposit': 'Weka kiasi kilichozidi cha {{amount}} kama amana kwenye akaunti',
  'receivables.depositHint':
    'Kiasi kilichozidi kinabaki kwenye akaunti kwa manunuzi yajayo. Zaidi ya kikomo cha idhini meneja anaidhinisha.',
  'receivables.overpayRefused':
    'Malipo zaidi ya deni yanakataliwa isipokuwa kiasi kilichozidi kiwekwe kama amana.',
  'receivables.depositAsk.title': 'Weka kiasi kilichozidi kama amana?',
  'receivables.depositAsk.text':
    'Malipo haya yanazidi deni la {{customer}} kwa {{excess}}. Weka kiasi kilichozidi kwenye akaunti kama amana?',
  'receivables.depositAsk.balance': 'Deni',
  'receivables.depositAsk.amount': 'Kilicholipwa',
  'receivables.depositAsk.excess': 'Amana',
  'receivables.depositAsk.ok': 'Weka kama amana',
  'receivables.depositAsk.no': 'Badilisha kiasi',

  'vouchers.reissue': 'Toa upya (imepotea)',
  'vouchers.reissueTitle': 'Toa upya vocha iliyopotea {{code}}?',
  'vouchers.reissueText':
    'Namba iliyopotea inaacha kufanya kazi mara moja. Vocha mpya yenye namba mpya inabeba salio lake, tarehe ya kuisha na mmiliki.',
  'vouchers.reissueReason': 'Sababu',
  'vouchers.reissueReasonHint': 'Kwa mfano: mmiliki alipoteza vocha iliyochapishwa',
  'vouchers.reissuedTitle': 'Vocha imetolewa upya',
  'vouchers.reissuedOldVoid':
    'Vocha iliyopotea imebatilishwa; namba hii mpya pekee ndiyo inatumika.',
  'vouchers.replacedBy': 'Imebadilishwa na {{code}}',
  'vouchers.replacedByOther': 'Imebadilishwa na vocha iliyotolewa upya',
  'vouchers.replaces': 'Inachukua nafasi ya vocha iliyopotea {{code}}',
  'vouchers.replacesOther': 'Imetolewa upya kwa vocha iliyopotea',
  'vouchers.codeRule':
    'Herufi au tarakimu {{minLength}} au zaidi, si herufi moja inayojirudia, si mfuatano kama 12345678.',
  'vouchers.weakCode.too_short': 'Tumia herufi au tarakimu {{minLength}} au zaidi.',
  'vouchers.weakCode.one_character': 'Si herufi moja inayojirudia: yeyote angeweza kuikisia.',
  'vouchers.weakCode.sequential':
    'Si mfuatano wa kupanda au kushuka kama 12345678: yeyote angeweza kuikisia.',

  'pos.noSale.button': 'Bila mauzo',
  'pos.noSale.hint': 'Rekodi kufungua droo bila mauzo (F8)',
  'pos.noSale.title': 'Bila mauzo',
  'pos.noSale.text':
    'Kufungua droo ya fedha bila mauzo kunarekodiwa kwa ripoti ya mameneja ya bila mauzo.',
  'pos.noSale.reason': 'Sababu (si lazima)',
  'pos.noSale.reasonHint': 'Kwa mfano chenji kwa kaunta nyingine',
  'pos.noSale.record': 'Rekodi bila mauzo',
  'pos.noSale.recorded': 'Bila mauzo imerekodiwa.',

  'fx.change': 'Kiwango kinachotumika {{previous}}: mabadiliko ya {{percent}}%.',
  'fx.changeLarge':
    'Kiwango kinachotumika {{previous}}: mabadiliko ya {{percent}}%. Mabadiliko makubwa hivi yanahitaji idhini ya meneja unapohifadhi.',

  'ui.import.busy':
    'Badiliko jingine la rekodi hizo hizo lilikuwa likihifadhiwa, kwa hiyo hakuna kilichohifadhiwa. Kagua faili tena baada ya muda mfupi.',
  'ui.import.checkAgain': 'Kagua tena',

  'stock.noCost.label': 'Bonasi, bila gharama',
  'stock.noCost.lines': 'Mistari {lines, plural, other {#}}, vipande {units, plural, other {#}}',
  'stock.noCost.column': 'Bonasi, bila gharama',
  'stock.noCost.batches': 'Bechi {batches, plural, other {#}}, vipande {units, plural, other {#}}',
  'stock.noCost.batchesColumn': 'Bechi bila gharama',
  'stock.noCost.unitsColumn': 'Vipande bila gharama',
  'stock.noCost.caption':
    'Bechi {batches, plural, other {#}} bila gharama (vipande {units, plural, other {#}})',
  'repack.tooManyUnits': 'Paketi moja inabeba vipande visivyozidi {{max}}.',

  'errors.receipt_cost_not_exact':
    'Bechi {{batch}} ya {{product}} tayari ina bidhaa kwa {{batchUnitCost}}, na vipande hivi havitaleta wastani wa gharama kamili pamoja nayo. Vipokee kwa namba nyingine ya bechi.',
  'errors.units_per_pack_too_large': 'Paketi moja inabeba vipande visivyozidi {{maxUnitsPerPack}}.',
  'errors.all_branches_required':
    'Hili linabadilisha matawi yote, kwa hiyo mtu anayefanya kazi katika matawi yote pekee ndiye anayeweza kulifanya.',
  'errors.debit_note_on_returned_sale':
    'Mauzo {{saleNumber}} yalirudishwa yote: hati ya deni haiwezi kutoza zaidi juu yake.',
  'errors.duplicate_debit_note':
    'Kumbukumbu ya msambazaji {{supplierReference}} tayari iko kwenye hati ya deni {{number}}.',
  'errors.invalid_vat_amount': 'VAT haiwezi kuzidi {{max}} ({{maxRatePercent}}% ya kiasi halisi).',
  'errors.invalid_vat_rate': 'Kiwango cha VAT lazima kiwe kati ya {{min}}% na {{max}}%.',
  'errors.payment_exceeds_balance':
    'Malipo yanazidi deni la {{currency}} {{balance}} kwa {{currency}} {{excess}}. Weka kiasi kilichozidi kama amana, au punguza kiasi.',
  'errors.payment_method_required': 'Chagua jinsi malipo yalivyofanywa.',
  'errors.prices_busy': 'Badiliko jingine la bei za dawa hizi bado linahifadhiwa.',
  'errors.server_busy': 'Seva ina kazi nyingi; subiri kidogo kisha ujaribu tena.',
  'errors.voucher_attempts_exceeded':
    'Namba nyingi mno za vocha zisizo sahihi kwenye kaunta hii ({{limit}} ndani ya dakika {{windowMinutes}}).',
  'errors.weak_voucher_code':
    'Namba hiyo ni rahisi mno kukisia: tumia herufi au tarakimu {{minLength}} au zaidi, si moja inayojirudia wala mfuatano.',
};
