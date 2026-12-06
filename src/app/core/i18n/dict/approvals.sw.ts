/** Idhini ya meneja kwenye skrini hiyo hiyo, na udhibiti wa duka la dawa katika Mipangilio. */
export const APPROVALS_SW: Readonly<Record<string, string>> = {
  'approval.title': 'Idhini ya meneja',
  'approval.text': 'Meneja lazima aidhinishe {{action}}. Mwombe meneja aingie hapa.',
  'approval.amount': 'Kiasi',
  'approval.what': 'Kinachoidhinishwa',
  'approval.reference': 'Kumbukumbu',
  'approval.more': 'na {{count}} zaidi',
  'approval.login': 'Barua pepe au jina la kuingia la meneja',
  'approval.password': 'Nenosiri la meneja',
  'approval.hint':
    'Ni mtu mwenye ruhusa ya kuidhinisha, si wewe, anayeweza kuidhinisha. Inatumika mara moja.',
  'approval.selfText':
    'Ni wewe peke yako hapa unayeweza kuidhinisha {{action}}. Idhinisha mwenyewe kwa nenosiri lako.',
  'approval.selfHint':
    'Inarekodiwa kama idhini ya mwenyewe, na inaonekana hivyo kwenye kumbukumbu za ukaguzi na ripoti za mmiliki. Mtu mwingine akiweza kuidhinisha, ni lazima aidhinishe yeye.',
  'approval.code': 'Msimbo wa programu ya uthibitishaji',
  'approval.approve': 'Idhinisha',
  'approval.action.REFUND': 'marejesho haya ya fedha',
  'approval.action.LATE_RETURN': 'kurudisha bidhaa baada ya muda wa kurudisha',
  'approval.action.STOCK_WRITE_OFF': 'kurekebisha au kufuta bidhaa',
  'approval.action.CONTROLLED_WRITE_OFF': 'kubadilisha akiba ya dawa inayodhibitiwa',
  'approval.action.LATE_OPENING_STOCK': 'bidhaa za mwanzo katika tawi lililokwisha kuuza',
  'approval.action.VOUCHER': 'vocha hii',
  'approval.action.VOUCHER_VOID': 'kufuta vocha hii',
  'approval.action.DEEP_DISCOUNT': 'punguzo zaidi ya kiwango cha juu',
  'approval.action.DEEP_PROMOTION': 'ofa yenye punguzo zaidi ya kiwango cha juu',
  'approval.action.PERIOD_UNLOCK': 'kufungua kipindi kilichofungwa cha hesabu',
  'approval.action.SCHEDULE_CHANGE': 'kubadilisha daraja la utoaji wa dawa',
  'approval.action.CREDIT_WRITE_OFF': 'kufuta deni la mteja',
  'approval.action.SHIFT_VARIANCE': 'kufunga zamu hii yenye tofauti ya fedha',
  'approval.action.TRANSFER_SHORTFALL': 'upungufu wa uhamisho',
  'approval.action.DEEP_PRICE':
    'bei iliyo chini ya Mauzo ya Kawaida kuliko punguzo la juu, au bei ya 0',
  'approval.action.DEBIT_NOTE': 'hati hii ya deni',
  'approval.action.CUSTOMER_DEPOSIT': 'kuweka kiasi kilichozidi cha malipo haya kama amana',
  'approval.action.VOUCHER_REISSUE': 'kutoa upya vocha iliyopotea',
  'approval.action.FX_RATE_JUMP': 'kiwango cha kubadilisha fedha kilicho mbali na cha mwisho',
  'approval.action.CONTROLLED_ADJUSTMENT': 'kuongeza akiba ya dawa inayodhibitiwa',
  'approval.rateJump':
    'Kiwango kinabadilika kutoka {{previousRate}} hadi {{rate}}: mabadiliko ya {{changePercent}}%, zaidi ya {{maxChangePercent}}% yanayoruhusiwa bila idhini.',
  'approval.allBranchesRequired':
    'Meneja huyu anafanya kazi katika baadhi ya matawi tu, kwa hiyo hawezi kuidhinisha mabadiliko ya matawi yote. Mwombe mtu anayefanya kazi katika matawi yote.',
  'controls.title': 'Idhini na udhibiti',
  'controls.approvalLimit': 'Kiwango cha idhini',
  'controls.approvalLimitHint':
    'Zaidi ya kiasi hiki, marejesho ya fedha, kufuta bidhaa, vocha au tofauti ya fedha wakati wa kufunga zamu vinahitaji meneja. Dawa zinazodhibitiwa, marejesho ya kuchelewa, punguzo kubwa, kufungua hesabu na kufuta madeni huhitaji meneja kila mara.',
  'controls.returnWindow': 'Muda wa kurudisha (siku)',
  'controls.returnWindowHint':
    'Bidhaa zinaweza kurudishwa ndani ya siku hizi baada ya mauzo; baadaye zinahitaji meneja.',
  'controls.requireOpenShift': 'Keshia afungue zamu kabla ya kuuza',
  'controls.requireOpenShiftHint':
    'Mauzo, marejesho na vocha vinahitaji zamu iliyo wazi, ili fedha za kila droo ziwe na mwenyewe.',
  'errors.approval_required': 'Meneja lazima aidhinishe hili.',
  'errors.approval_invalid': 'Idhini hiyo imeisha muda, imetumika au hailingani. Omba tena.',
  'errors.approver_is_requester': 'Mtu mwingine lazima aidhinishe: huwezi kuidhinisha ombi lako.',
  'errors.not_an_approver': 'Mtu huyo hana ruhusa ya kuidhinisha hili hapa.',
  'errors.invalid_return_window': 'Muda wa kurudisha lazima uwe kati ya siku 0 na 365.',
  'errors.shift_required': 'Fungua zamu ya droo kwanza.',
  'restock.goesTo': 'Inakwenda',
  'restock.SHELF': 'Kurudi rafuni',
  'restock.QUARANTINE': 'Kuwekwa kando (karantini)',
  'restock.DAMAGED': 'Imeharibika: futa',
  'restock.explain':
    'Chagua kila bidhaa inakwenda wapi. Dawa za cheti na zinazodhibitiwa hazirudishwi rafuni: zinawekwa kando hadi mfamasia aziachilie au azifute.',
  'errors.restock_not_allowed': 'Dawa ya cheti au inayodhibitiwa haiwezi kurudi rafuni.',
  'rolesNotice.title': 'Majukumu yanayopendekezwa',
  'rolesNotice.text':
    'Majukumu sasa yamegawanywa ili mtu mmoja asiweze kuuza, kurejesha fedha na kufuta bidhaa peke yake. Duka lako linabaki na majukumu yake hadi utumie yanayopendekezwa.',
  'rolesNotice.gains': 'linapata',
  'rolesNotice.loses': 'linapoteza',
  'rolesNotice.apply': 'Tumia majukumu yanayopendekezwa',
  'rolesNotice.show': 'Onyesha mabadiliko',
  'rolesNotice.hide': 'Ficha mabadiliko',
  'rolesNotice.keep': 'Baki na majukumu yangu',
  'rolesNotice.appliedToast': 'Majukumu yanayopendekezwa yametumika.',
  'periodLock.unlockNeedsManager':
    'Kurudisha tarehe ya kufunga nyuma, au kuiondoa, kunahitaji idhini ya meneja.',
  'errors.supplier_return_needs_receipt':
    'Chagua stakabadhi ya kupokea bidhaa ambayo marejesho haya ni yake; ni meneja tu anayeweza kurudisha bidhaa bila stakabadhi.',
  'creditLimit.change': 'Badilisha kikomo cha mkopo',
  'creditLimit.hint':
    'Mauzo ya mkopo zaidi ya kikomo yanakataliwa. Mabadiliko yanaandikwa katika kumbukumbu za ukaguzi.',
  'creditLimit.saved': 'Kikomo cha mkopo kimebadilishwa.',
  'creditLimit.notAllowed':
    'Ni mhasibu au meneja tu anayeweza kuweka au kubadilisha kikomo cha mkopo.',
  'errors.credit_limit_not_allowed':
    'Ni mhasibu au meneja tu anayeweza kuweka au kubadilisha kikomo cha mkopo.',
  'pos.deepDiscount': 'Zaidi ya {{max}}%: meneja ataidhinisha unapokamilisha mauzo.',
  'pricing.switchOff': 'Zima',
  'pricing.confirmSwitchOff':
    'Zima “{{name}}”? Itabaki kwenye kumbukumbu na inaweza kuwashwa tena.',
  'errors.invalid_disposition': 'Chagua bidhaa iliyorudishwa inakwenda wapi.',
  'errors.nothing_held': 'Hakuna tena kilichowekwa kando kwa mstari huu.',
  'errors.invalid_outcome': 'Chagua kuirudisha rafuni au kuifuta.',
  'held.title': 'Zilizowekwa kando',
  'held.text':
    'Bidhaa zilizorudishwa zimewekwa kando hadi mfamasia azikague. Dawa za cheti na zinazodhibitiwa zinaweza kufutwa tu.',
  'held.quantity': 'Zilizowekwa',
  'held.toShelf': 'Rudisha rafuni',
  'held.writeOff': 'Futa',
  'held.confirmShelf': 'Rudisha {{quantity}} × {{product}} rafuni ili ziuzwe?',
  'held.confirmWriteOff': 'Futa {{quantity}} × {{product}} kama zilizoharibika?',
  'held.shelved': '{{quantity}} × {{product}} zimerudishwa rafuni.',
  'held.writtenOff': '{{quantity}} × {{product}} zimefutwa.',
  'count.blind': 'Hesabu bila kuona kiasi',
  'count.review': 'Kagua tofauti',
  'count.lossValue': 'Upungufu kwa gharama:',
  'errors.note_required': 'Andika maelezo ya sababu.',
  'errors.invalid_reason_code':
    'Sababu hii hupunguza bidhaa tu: chagua sababu nyingine ya kuongeza bidhaa.',
  'errors.batch_cost_differs':
    'Bechi hii tayari ipo kwa gharama ya {{batchUnitCost}} kwa kipande, na hifadhi yake ya kuanzia huingia kwa gharama hiyo. Iandike kama upokeaji wa bidhaa au tumia namba nyingine ya bechi.',
  'errors.receiver_is_sender': 'Mtu mwingine, si aliyetuma, lazima apokee.',
  'errors.schedule_downgrade':
    'Dawa ya cheti au inayodhibitiwa haiwezi kugeuzwa kuwa bidhaa ya daraja la chini.',
  'errors.no_recipe': 'Bidhaa hii haina kiungo cha pakiti wala fomula ya kuitengeneza.',
  'errors.recipe_mismatch': 'Kiasi hakilingani na kiungo cha pakiti au fomula.',
  'errors.inputs_below_formula': 'Viambato ni pungufu ya vinavyohitajika na fomula.',
  'errors.invalid_days': 'Siku lazima ziwe kati ya 1 na 365.',
  'errors.invalid_received_quantity': 'Kiasi kilichopokelewa hakiwezi kuzidi kilichotumwa.',
  'transfer.overdue': 'Zilizochelewa',
  'transfer.daysInTransit': 'Siku {days, plural, other {#}} njiani',
  'transfer.receiveTitle': 'Pokea {{number}}',
  'transfer.receiveText':
    'Hesabu kilichofika. Kilichopungua kinaandikwa kama hasara ya tawi lililotuma.',
  'transfer.arrived': 'Kilichofika',
  'transfer.shortNote': 'Nini kilitokea kwa vipande vilivyokosekana?',
  'transfer.shortHint':
    '{units, plural, one {Kipande # kimepungua} other {Vipande # vimepungua}}. Hasara kubwa inahitaji idhini ya meneja.',
  'controlled.noLonger': 'haidhibitiwi tena',
  'openShift.title': 'Fungua zamu yako',
  'openShift.text':
    'Duka hili linaunganisha fedha za kila droo na keshia. Hesabu fedha zilizo kwenye droo ili kuanza zamu yako, kisha endelea.',
  'openShift.float': 'Fedha zilizo kwenye droo',
  'openShift.hintLast':
    'Zilizohesabiwa wakati wa kufunga mwisho: {{amount}}. Badilisha kama droo ina kiasi kingine.',
  'openShift.hintNone': 'Andika fedha zilizo kwenye droo, au 0.',
  'openShift.open': 'Fungua zamu na uendelee',
  'data.preparing': 'Tunaandaa nakala yako. Itapakuliwa hapa ikiwa tayari; acha ukurasa huu wazi.',
  'data.ready': 'Nakala yako iko tayari na inapakuliwa.',
  'data.expired': 'Nakala hiyo imeisha muda. Anza nyingine.',
  'data.stillPreparing': 'Nakala bado inaandaliwa. Jaribu tena baada ya dakika chache kuipakua.',
  'errors.export_running': 'Nakala tayari inaandaliwa.',
  'errors.export_not_found': 'Nakala hiyo haipo tena.',
  'errors.file_too_large_uncompressed': 'Faili ni kubwa mno likifunguliwa (zaidi ya MB 50).',
  'errors.file_too_compressed':
    'Faili limebanwa kwa njia isiyoruhusiwa. Lihifadhi upya kutoka programu yako ya jedwali.',
  'errors.file_too_many_entries': 'Faili lina sehemu nyingi mno kuwa jedwali la kawaida.',
  'errors.file_not_allowed': 'Aina hii ya faili hairuhusiwi. Tumia .xlsx au .csv bila nenosiri.',
  'errors.cell_too_long': 'Seli ina herufi zaidi ya 32,767.',
  'errors.too_many_columns': 'Jedwali lina data baada ya safu ya 200.',
  'providers.reenterSecret': 'Seva imebadilika: andika nenosiri tena, la sivyo litafutwa.',
  'providers.port.587': '587 (STARTTLS, inapendekezwa)',
  'providers.port.465': '465 (TLS)',
  'providers.port.2525': '2525 (STARTTLS)',
  'providers.port.2587': '2587 (STARTTLS)',
  'providers.port.25': '25 (STARTTLS)',
  'delivery.smsCapReached':
    'SMS za mwezi huu zimekwisha: ongeza mtoa huduma wako wa SMS au panda mpango.',
  'webhooks.rotate': 'Badilisha siri',
  'webhooks.confirmRotate':
    'Tengeneza siri mpya ya kusaini kwa {{url}}? Ya zamani itaendelea kusaini kwa saa 24, ili usasishe mpokeaji wako.',
  'webhooks.oldUntil': 'Siri ya zamani itaendelea kusaini hadi {{time}}.',
  'webhooks.limit': 'Webhook zisizozidi 10 kwa kila duka.',
  'errors.smtp_host_not_allowed':
    'Anwani hiyo ya seva ya barua hairuhusiwi. Tumia jina la seva ya barua ya umma.',
  'errors.smtp_port_not_allowed': 'Tumia port 587, 465, 2525, 2587 au 25.',
  'errors.sms_cap_reached':
    'SMS za mwezi huu zimekwisha. Ongeza mtoa huduma wako wa SMS au panda mpango.',
  'errors.webhook_limit': 'Webhook zisizozidi 10 kwa kila duka.',
  'errors.adapter_not_available': 'Njia hiyo ya malipo haipatikani hapa.',
  'errors.payment_mismatch': 'Ombi hili la malipo ni la njia nyingine au tawi jingine.',
  'webhooks.signing':
    'Kila utumaji ni POST iliyosainiwa kwa njia ya Standard Webhooks (standardwebhooks.com): vichwa',
  'webhooks.signingMore':
    '(HMAC-SHA256 ya id.timestamp.body kwa siri yako). Kataa muda unaotofautiana zaidi ya dakika 5. X-Pharmacy-Signature bado inakuja kwa sasa lakini itaondolewa.',
};
