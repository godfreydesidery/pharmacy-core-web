import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The e2e suite's own test pharmacy (QA-TEST-1): created once per run through the API by a root
 * administrator, so the specs never depend on the owner's demo data (AFYA) nor on a sign-in being
 * a member of one pharmacy only. Everything it creates is named `SEED E2E …`.
 *
 * Needs, in the environment: E2E_ROOT_EMAIL and E2E_ROOT_PASSWORD (a root administrator of the
 * API behind APP_URL, which the production build proxies at /api). Run it against a local QA
 * database or the simulated world, never a shared environment.
 */
export interface Seed {
  tenantName: string;
  tenantCode: string;
  admin: { email: string; password: string };
  cashier: { email: string; password: string };
  root: { email: string; password: string };
  product: string;
}

const FILE = join(__dirname, '..', 'docs', '.qa', 'e2e-seed.json');

/** The seed written by the global set-up; the root administrator's login comes from the environment. */
export function seed(): Seed {
  const written = JSON.parse(readFileSync(FILE, 'utf8')) as Omit<Seed, 'root'>;
  return {
    ...written,
    root: {
      email: process.env['E2E_ROOT_EMAIL'] ?? '',
      password: process.env['E2E_ROOT_PASSWORD'] ?? '',
    },
  };
}

const PASSWORD = 'E2e#Kivuko-2026-strong';

async function call<T>(
  base: string,
  method: string,
  path: string,
  body?: unknown,
  token?: string,
  tenant?: string,
  branch?: string,
): Promise<T> {
  const response = await fetch(`${base}/api/v1${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(tenant ? { 'X-Tenant-Id': tenant } : {}),
      ...(branch ? { 'X-Branch-Id': branch } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`e2e seed: ${method} ${path} -> ${response.status} ${text.slice(0, 300)}`);
  }
  return (text ? (JSON.parse(text) as { data: T }).data : undefined) as T;
}

export default async function globalSetup(): Promise<void> {
  const base = process.env['APP_URL'] ?? 'http://localhost:4300';
  const rootEmail = process.env['E2E_ROOT_EMAIL'];
  const rootPassword = process.env['E2E_ROOT_PASSWORD'];
  if (!rootEmail || !rootPassword) {
    throw new Error(
      'e2e: set E2E_ROOT_EMAIL and E2E_ROOT_PASSWORD (a root administrator of a local QA API);' +
        ' the suite seeds its own pharmacy.',
    );
  }
  const signIn = async (email: string, password: string) =>
    (await call<{ token: string }>(base, 'POST', '/auth/sign-in', { email, password })).token;
  const root = await signIn(rootEmail, rootPassword);
  // A pharmacy code is letters only and must hold no blocked word; these consonants spell none.
  const safe = 'BCDGJKLMNPQSTVWXZ';
  const code = `EE${Array.from({ length: 4 }, () => safe[Math.floor(Math.random() * safe.length)]).join('')}`;
  const tenantName = `SEED E2E ${code}`;
  const adminEmail = `${code.toLowerCase()}.owner@e2e.test`;
  const created = await call<{ uid: string }>(
    base,
    'POST',
    '/platform/tenants',
    {
      code,
      name: tenantName,
      legalName: `${tenantName} Ltd`,
      country: 'TZ',
      currency: 'TZS',
      timezone: 'Africa/Dar_es_Salaam',
      headOffice: { code: 'HQ', name: 'Head Office' },
      admin: { name: 'SEED Owner', email: adminEmail, password: PASSWORD },
    },
    root,
  );
  const tenant = created.uid;
  const admin = await signIn(adminEmail, PASSWORD);
  const me = await call<{ memberships: { branches: { uid: string }[] }[] }>(
    base,
    'GET',
    '/auth/me',
    undefined,
    admin,
  );
  const branch = me.memberships[0].branches[0].uid;
  // Sell at once (no till shift to open in the spec); a second currency, so Settings shows a chip.
  await call(
    base,
    'PUT',
    '/settings',
    { requireOpenShift: false, acceptedCurrencies: ['TZS', 'USD'] },
    admin,
    tenant,
  );
  // A pharmacy that takes dollars records their rate, as the setup checklist asks.
  await call(
    base,
    'POST',
    '/fx/rates',
    { base: 'USD', quote: 'TZS', rate: 2500, effectiveOn: new Date().toISOString().slice(0, 10) },
    admin,
    tenant,
  );

  // A cashier with a managed login, who sets their own password at first sign-in.
  const roles = await call<{ uid: string; code: string }[]>(
    base,
    'GET',
    '/roles',
    undefined,
    admin,
    tenant,
  );
  const cashierRole = roles.find((r) => r.code === 'CASHIER')!.uid;
  const managed = await call<{ signIn: string; temporaryPassword: string }>(
    base,
    'POST',
    '/users/managed',
    { username: 'seed.cashier', name: 'SEED Cashier', roleUid: cashierRole, allBranches: true },
    admin,
    tenant,
  );
  const temporary = await signIn(managed.signIn, managed.temporaryPassword);
  await call(
    base,
    'POST',
    '/auth/change-password',
    { currentPassword: managed.temporaryPassword, newPassword: PASSWORD },
    temporary,
  );

  // One product in stock.
  const product = 'SEED Paracetamol 500mg';
  const item = await call<{ uid: string }>(
    base,
    'POST',
    '/products',
    {
      name: product,
      genericName: 'Paracetamol',
      dosageForm: 'TABLET',
      schedule: 'OTC',
      sellingPrice: 500,
      costPrice: 200,
      taxRatePercent: 0,
    },
    admin,
    tenant,
  );
  const expiry = new Date(Date.now() + 2 * 365 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  await call(
    base,
    'POST',
    '/stock/opening',
    {
      productUid: item.uid,
      batchNumber: 'SEED-1',
      expiryDate: expiry,
      quantity: 100,
      unitCost: 200,
    },
    admin,
    tenant,
    branch,
  );

  // The root administrator's password is never written down: specs read it from the environment.
  const written: Omit<Seed, 'root'> = {
    tenantName,
    tenantCode: code,
    admin: { email: adminEmail, password: PASSWORD },
    cashier: { email: managed.signIn, password: PASSWORD },
    product,
  };
  writeFileSync(FILE, JSON.stringify(written, null, 2));
}
