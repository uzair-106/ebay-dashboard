'use client';

import { motion, useReducedMotion } from 'framer-motion';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Activity, BarChart3, Layers, Settings, Users } from 'lucide-react';
import { useHealth } from '@/hooks/useDashboard';

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const shouldReduceMotion = useReducedMotion();
  const { data: health, isLoading, isError } = useHealth();

  const isHealthy = health?.status === 'ok' && health.database.connected;

  const navItems = [
    { href: '/', label: 'Overview', icon: BarChart3 },
    { href: '/accounts', label: 'Accounts', icon: Users },
    { href: '/settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-sm">
                <Layers className="h-4 w-4" />
              </div>
              <div className="leading-tight">
                <span className="text-sm font-semibold tracking-tight text-slate-900">
                  eBay Seller Monitor
                </span>
                <span className="ml-2 hidden rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 sm:inline-block">
                  Multi-Account
                </span>
              </div>
            </Link>

            <nav className="flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                      active
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <div
              title={
                isError
                  ? 'Backend API unreachable'
                  : health?.database.error || `Neon DB latency: ${health?.database.latency_ms ?? 0}ms`
              }
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                isLoading
                  ? 'border-slate-200 bg-slate-50 text-slate-500'
                  : isHealthy
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-rose-200 bg-rose-50 text-rose-700'
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              <span>
                {isLoading
                  ? 'Checking API...'
                  : isHealthy
                  ? `API & Neon DB OK (${health.database.latency_ms}ms)`
                  : 'API / DB Offline'}
              </span>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <motion.div
          key={pathname}
          initial={shouldReduceMotion ? false : { opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.15 }}
        >
          {children}
        </motion.div>
      </main>
    </div>
  );
}
