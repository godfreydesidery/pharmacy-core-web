/**
 * The rule for a new pharmacy's code, as the API checks it: 3 to 12 letters A to Z, no digits,
 * spaces or symbols. It is part of every staff login (juma@dawa) and never changes. The API also
 * refuses offensive words, other people's brands and the platform's own words.
 */
export const PHARMACY_CODE = /^[A-Za-z]{3,12}$/;

/** Words that say what the business is, not which one it is: left out of a suggested code. */
const GENERIC = new Set([
  'AND',
  'CHEMIST',
  'CHEMISTS',
  'CO',
  'COMPANY',
  'DRUG',
  'DRUGS',
  'DUKA',
  'ENTERPRISE',
  'ENTERPRISES',
  'FAMASIA',
  'LA',
  'LIMITED',
  'LTD',
  'MEDICAL',
  'OF',
  'PHARMA',
  'PHARMACEUTICAL',
  'PHARMACEUTICALS',
  'PHARMACIES',
  'PHARMACY',
  'SHOP',
  'STORE',
  'STORES',
  'THE',
  'WA',
  'YA',
]);

/**
 * A code suggested from a trading name: its first distinctive word ("Dawa Bora Pharmacy" → DAWA),
 * joined with the next ones while it is shorter than 3 letters, at most 12 letters. Empty when the
 * name has no letters.
 */
export function suggestPharmacyCode(name: string | null | undefined): string {
  const words = (name ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .split(/[^A-Z]+/)
    .filter((word) => word.length > 0);
  const distinctive = words.filter((word) => !GENERIC.has(word));
  const chosen = distinctive.length > 0 ? distinctive : words;
  let code = '';
  for (const word of chosen) {
    code += word;
    if (code.length >= 3) {
      break;
    }
  }
  return code.slice(0, 12);
}
