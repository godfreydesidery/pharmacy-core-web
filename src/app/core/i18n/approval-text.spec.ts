import { approvalText } from './approval-text';
import { SW } from './sw';
import { Params, translate } from './translations.store';

const sw = (text: string) =>
  approvalText(text, 'sw', (key: string, params?: Params, fallback?: string) =>
    translate(SW, key, params, fallback, 'sw-TZ'),
  );

describe('approvalText: an approval in the user language (QA-I18N-2, web#91)', () => {
  it('leaves English as the API wrote it', () => {
    const text =
      'SEED Morphine 10mg (P00003): CONTROLLED → OTC and 54 more #abcdefghijklmnopqrstuv';
    expect(approvalText(text, 'en', () => 'never')).toBe(text);
  });

  it("words an import item's class change with the product pages' words", () => {
    expect(sw('SEED Morphine 10mg (P00003): CONTROLLED → OTC')).toBe(
      'SEED Morphine 10mg (P00003): Dawa inayodhibitiwa → Bila cheti',
    );
  });

  it('words one product\'s class change ("OTC to PRESCRIPTION")', () => {
    expect(sw('SEED Paracetamol 500mg: OTC to PRESCRIPTION')).toBe(
      'SEED Paracetamol 500mg: Bila cheti → Kwa cheti cha daktari',
    );
  });

  it('words Normal Sale only before a price, and keeps the numbers', () => {
    expect(sw('SEED ORS Sachet (P00004): Normal Sale 750.00, 73.34%')).toBe(
      'SEED ORS Sachet (P00004): Mauzo ya Kawaida 750.00, 73.34%',
    );
    expect(
      sw('Sale 0b5a6f0e-3f4c-4b8e-9a51-2d7f1c0e9a11: Amoxil: 800.00 (Normal 1,000.00), 20%'),
    ).toBe(
      'Mauzo 0b5a6f0e-3f4c-4b8e-9a51-2d7f1c0e9a11: Amoxil: 800.00 (Mauzo ya Kawaida 1,000.00), 20%',
    );
  });

  it('words "and N more" and keeps the digest byte for byte', () => {
    expect(
      sw(
        '3 controlled: Morphine 10mg (P00003): CONTROLLED → OTC and 2 more #Xb3kqXb3kqXb3kqXb3kq12',
      ),
    ).toBe(
      'Zinazodhibitiwa 3: Morphine 10mg (P00003): Dawa inayodhibitiwa → Bila cheti na 2 zaidi #Xb3kqXb3kqXb3kqXb3kq12',
    );
  });

  it('words the heads of opening stock, branch prices, plan rules, deposits and vouchers', () => {
    expect(sw('Opening stock: Panadol (P1) B-7 × 20 and 54 more #abcdefghijklmnopqrstuv')).toBe(
      'Bidhaa za mwanzo: Panadol (P1) B-7 × 20 na 54 zaidi #abcdefghijklmnopqrstuv',
    );
    expect(sw('Branch price at Kariakoo: Panadol (P1): 100.00, 60%')).toBe(
      'Bei ya tawi la Kariakoo: Panadol (P1): 100.00, 60%',
    );
    expect(sw('Clinics: rule, 30% below Normal')).toBe(
      'Clinics: kanuni, 30% chini ya Mauzo ya Kawaida',
    );
    expect(sw('Rule: 30% below Normal')).toBe('Kanuni: 30% chini ya Mauzo ya Kawaida');
    expect(sw('Deposit for Asha Juma')).toBe('Amana ya Asha Juma');
    expect(sw('Voucher ••••AB12')).toBe('Vocha ••••AB12');
    expect(sw('Debit note on S-HQ-000123, 118000.00')).toBe(
      'Hati ya deni kwa S-HQ-000123, 118000.00',
    );
  });

  it('never translates a medicine, plan or customer name that holds the same words', () => {
    // A plan called "Sale 2026", a medicine named "Normal Saline", a customer "Opening Stock Ltd".
    expect(sw('Sale 2026: Normal Saline 0.9% (P9): 50.00, 50%')).toBe(
      'Sale 2026: Normal Saline 0.9% (P9): 50.00, 50%',
    );
    expect(sw('Deposit for Opening Stock Ltd')).toBe('Amana ya Opening Stock Ltd');
    expect(sw('OTC to PRESCRIPTION Syrup (P5): 10.00, 40%')).toBe(
      'OTC to PRESCRIPTION Syrup (P5): 10.00, 40%',
    );
    // A reference the API words otherwise (an older action) is left as it is.
    expect(sw('S-000123')).toBe('S-000123');
  });
});
