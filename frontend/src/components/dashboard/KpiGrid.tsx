'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { Calendar, DollarSign, LucideIcon, Package, TrendingUp } from 'lucide-react';
import { DashboardOverview } from '@/lib/api';
import { formatCurrency } from '@/lib/format';

interface KpiItem {
  title: string;
  value: string | number;
  subtitle: string;
  icon: LucideIcon;
  tone: 'default' | 'indigo' | 'emerald' | 'amber';
}

const TONE_STYLES = {
  default: 'bg-slate-100 text-slate-600',
  indigo: 'bg-indigo-50 text-indigo-600',
  emerald: 'bg-emerald-50 text-emerald-600',
  amber: 'bg-amber-50 text-amber-600',
};

export function KpiGrid({ totals }: { totals: DashboardOverview['totals'] }) {
  const shouldReduceMotion = useReducedMotion();

  const items: KpiItem[] = [
    {
      title: 'Sales Today',
      value: formatCurrency(totals.sales_today),
      subtitle: 'Live daily total',
      icon: DollarSign,
      tone: 'indigo',
    },
    {
      title: 'Last 7 Days',
      value: formatCurrency(totals.sales_7d),
      subtitle: 'Rolling 7-day volume',
      icon: TrendingUp,
      tone: 'emerald',
    },
    {
      title: 'Last 30 Days',
      value: formatCurrency(totals.sales_30d),
      subtitle: 'Monthly run-rate',
      icon: Calendar,
      tone: 'default',
    },
    {
      title: 'Year-to-Date',
      value: formatCurrency(totals.sales_ytd),
      subtitle: 'Cumulative YTD',
      icon: TrendingUp,
      tone: 'default',
    },
    {
      title: 'Awaiting Dispatch',
      value: totals.awaiting_dispatch,
      subtitle: 'Orders to ship',
      icon: Package,
      tone: totals.awaiting_dispatch > 40 ? 'amber' : 'default',
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
      {items.map((item, idx) => {
        const Icon = item.icon;
        return (
          <motion.div
            key={item.title}
            initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.18, delay: shouldReduceMotion ? 0 : idx * 0.03 }}
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  {item.title}
                </p>
                <p className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">
                  {item.value}
                </p>
                <p className="mt-1 text-xs text-slate-500">{item.subtitle}</p>
              </div>
              <div className={`rounded-lg p-2 ${TONE_STYLES[item.tone]}`}>
                <Icon className="h-4 w-4" />
              </div>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
