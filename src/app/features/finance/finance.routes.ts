import { Routes } from '@angular/router';
import { leaveGuard } from '../../core/session/leave-guard';

export default [
  { path: '', pathMatch: 'full', redirectTo: 'expenses' },
  { path: 'expenses', title: 'Expenses', loadComponent: () => import('./expenses.page') },
  { path: 'accounts', title: 'Chart of accounts', loadComponent: () => import('./accounts.page') },
  { path: 'journal', title: 'Journal', loadComponent: () => import('./journal.page') },
  { path: 'statements', title: 'Statements', loadComponent: () => import('./statements.page') },
  { path: 'z-reports', title: 'Z reports', loadComponent: () => import('./z-reports.page') },
  {
    path: 'exchange-rates',
    title: 'Exchange rates',
    loadComponent: () => import('./fx-rates.page'),
  },
  {
    path: 'opening-balances',
    title: 'Opening balances',
    canDeactivate: [leaveGuard],
    loadComponent: () => import('./opening-balances.page'),
  },
  {
    path: 'period-lock',
    title: 'Period lock',
    loadComponent: () => import('./period-lock.page'),
  },
  {
    path: 'money-transfers',
    title: 'Move money',
    loadComponent: () => import('./money-transfers.page'),
  },
  {
    path: 'supplier-payments',
    title: 'Supplier payments',
    loadComponent: () => import('./supplier-payments.page'),
  },
] satisfies Routes;
