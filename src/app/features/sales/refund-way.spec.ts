import { describe, expect, it } from 'vitest';
import { ENUM_EN } from '../../core/i18n/dict/enum.en';
import { REFUNDS_EN } from '../../core/i18n/dict/refunds.en';
import { Params } from '../../core/i18n/translations.store';
import { refundWay } from './refund-way';

const WORDS: Record<string, string> = { ...ENUM_EN, ...REFUNDS_EN };

function t(key: string, params?: Params, fallback?: string): string {
  const line = WORDS[key] ?? fallback ?? key;
  return line.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(params?.[name] ?? ''));
}

/** How a return's refund shares read where they are listed (api#144, api#148). */
describe('refundWay', () => {
  it('names the way the share went back', () => {
    expect(refundWay({ method: 'CASH', amount: 1000, reference: null }, t)).toBe('Cash');
  });

  it('says when the cash part was paid another way', () => {
    expect(
      refundWay({ method: 'MOBILE_MONEY', amount: 1000, reference: null, insteadOf: 'CASH' }, t),
    ).toBe('Mobile money (instead of cash)');
  });

  it('names the voucher credited, masked, and the lost one it replaced', () => {
    expect(
      refundWay(
        {
          method: 'VOUCHER',
          amount: 1000,
          reference: '••••7K2Q',
          originalReference: '••••AB12',
        },
        t,
      ),
    ).toBe('Voucher ••••7K2Q (replaced ••••AB12)');
  });
});
