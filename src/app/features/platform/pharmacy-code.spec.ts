import { PHARMACY_CODE, suggestPharmacyCode } from './pharmacy-code';

describe('suggestPharmacyCode', () => {
  it('takes the first distinctive word of the trading name', () => {
    expect(suggestPharmacyCode('Dawa Bora Pharmacy')).toBe('DAWA');
    expect(suggestPharmacyCode('The Afya Chemist Ltd')).toBe('AFYA');
    expect(suggestPharmacyCode('Duka la Dawa Uzima')).toBe('DAWA');
  });

  it('joins short words until the code has 3 letters', () => {
    expect(suggestPharmacyCode('JK Bora Pharmacy')).toBe('JKBORA');
    // Too short even with every word: the admin types a longer code.
    expect(suggestPharmacyCode('M & K Pharmacy')).toBe('MK');
  });

  it('drops digits, symbols and accents and keeps at most 12 letters', () => {
    expect(suggestPharmacyCode('Shifa-24 Pharmacy')).toBe('SHIFA');
    expect(suggestPharmacyCode('Pharmacie Éclair')).toBe('PHARMACIE');
    expect(suggestPharmacyCode('Kilimanjarohealthcare')).toBe('KILIMANJAROH');
  });

  it('falls back to the generic words when nothing else is left, and is empty without letters', () => {
    expect(suggestPharmacyCode('Pharmacy Store')).toBe('PHARMACY');
    expect(suggestPharmacyCode('2024')).toBe('');
    expect(suggestPharmacyCode(null)).toBe('');
  });

  it('suggests codes that pass the rule', () => {
    for (const name of ['Dawa Bora Pharmacy', 'JK Bora Pharmacy', 'Shifa-24 Pharmacy']) {
      expect(PHARMACY_CODE.test(suggestPharmacyCode(name))).toBe(true);
    }
  });
});
