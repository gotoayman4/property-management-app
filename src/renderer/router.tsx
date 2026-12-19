import React from 'react'
import { createHashRouter, Navigate, Outlet } from 'react-router-dom'
import Layout from './components/Layout'
import RouteLoadingFallback from './components/RouteLoadingFallback'
import Dashboard from './pages/dashboard/Dashboard'

type LazyRouteModule = { Component: React.ComponentType }

/** Wrap a default-exported page module for React Router route-level lazy loading. */
function lazyDefault(
  loader: () => Promise<{ default: React.ComponentType }>
): () => Promise<LazyRouteModule> {
  return async () => ({ Component: (await loader()).default })
}

// Router configuration using React Router 7 Data Router API (HashRouter for Electron offline loading)
export const router = createHashRouter([
  {
    path: '/',
    element: (
      <Layout>
        <Outlet />
      </Layout>
    ),
    HydrateFallback: RouteLoadingFallback,
    children: [
      {
        path: '/',
        element: <Dashboard />
      },
      {
        path: '/properties',
        lazy: lazyDefault(() => import('./pages/properties/PropertyList'))
      },
      {
        path: '/properties/:id',
        lazy: lazyDefault(() => import('./pages/properties/PropertyDetail'))
      },
      {
        path: '/tenants',
        lazy: async () => {
          const { TenantList: Component } = await import('./pages/tenants/TenantList')
          return { Component }
        }
      },
      {
        path: '/tenants/:id',
        lazy: lazyDefault(() => import('./pages/tenants/TenantDetail'))
      },
      {
        path: '/contracts',
        lazy: async () => {
          const { ContractList: Component } = await import('./pages/contracts/ContractList')
          return { Component }
        }
      },
      {
        path: '/contracts/:id',
        lazy: lazyDefault(() => import('./pages/contracts/ContractDetail'))
      },
      {
        path: '/payments',
        lazy: async () => {
          const { PaymentList: Component } = await import('./pages/payments/PaymentList')
          return { Component }
        }
      },
      {
        path: '/dues',
        lazy: async () => {
          const { DuesList: Component } = await import('./pages/dues/DuesList')
          return { Component }
        }
      },
      {
        path: '/expenses',
        lazy: async () => {
          const { ExpenseList: Component } = await import('./pages/expenses/ExpenseList')
          return { Component }
        }
      },
      {
        path: '/recurring-expenses',
        lazy: async () => {
          const { RecurringExpenseList: Component } =
            await import('./pages/expenses/RecurringExpenseList')
          return { Component }
        }
      },
      {
        path: '/ledger',
        lazy: lazyDefault(() => import('./pages/ledger/Ledger'))
      },
      {
        path: '/reports',
        lazy: lazyDefault(() => import('./pages/reports/Reports'))
      },
      {
        path: '/settings',
        lazy: lazyDefault(() => import('./pages/settings/Settings'))
      },
      {
        path: '/currency',
        lazy: lazyDefault(() => import('./pages/currency/ExchangeRateManager'))
      },
      {
        path: '/notifications',
        lazy: lazyDefault(() => import('./pages/notifications/NotificationCenter'))
      },
      {
        path: '/backup',
        element: <Navigate to="/settings?section=backup" replace />
      }
    ]
  }
])
