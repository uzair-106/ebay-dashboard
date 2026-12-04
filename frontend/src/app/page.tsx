'use client';

import Link from 'next/link';
import { ArrowRight, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { MarketplaceBadge, SellerLevelBadge, StatusBadge } from '@/components/Badges';
import { KpiGrid } from '@/components/dashboard/KpiGrid';
import { RiskAlertsPanel } from '@/components/dashboard/RiskAlertsPanel';
import { SellerLevelsCard } from '@/components/dashboard/SellerLevelsCard';
import { EmptyState, ErrorRetryCard, PageSkeleton } from '@/components/ui/StateViews';
import { useOverview, useRunDueSyncs } from '@/hooks/useDashboard';
import { formatCurrency } from '@/lib/format';

type TimeRange = 'today' | '7d' | '30d' | 'ytd';

const RANGE_LABELS: Record<TimeRange, string> = {
  today: 'Today',
  '7d': '7 Days',
  '30d': '30 Days',
  ytd: 'YTD',
};

export default function OverviewPage() {
  const { data, isLoading, isError, error, refetch } = useOverview();
  const runDueMutation = useRunDueSyncs();
  const [range, setRange] = useState<TimeRange>('today');

  if (isLoading) {
    return <PageSkeleton cards={5} />;
  }

  if (isError || !data) {
    return (
      <ErrorRetryCard
        title="Unable to load dashboard overview"
        message={
          error instanceof Error
            ? error.message
            : 'Ensure the Express backend is running on port 4000 and Neon DB is reachable.'
        }
        onRetry={() => refetch()}
      />
    );
  }

  const { totals, seller_level_distribution, at_risk_accounts, top_accounts_today, sales_trend } =
    data;

  const rankedAccounts = [...top_accounts_today].sort((a, b) => {
    if (range === '7d') return b.sales_7d - a.sales_7d;
    if (range === '30d') return b.sales_30d - a.sales_30d;
    if (range === 'ytd') return b.sales_ytd - a.sales_ytd;
    return b.sales_today - a.sales_today;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Multi-Account Overview
          </h1>
          <p className="text-sm text-slate-500">
            Aggregated performance across {totals.active_accounts} active eBay seller account
            {totals.active_accounts === 1 ? '' : 's'}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => runDueMutation.mutate()}
            disabled={runDueMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${runDueMutation.isPending ? 'animate-spin text-indigo-600' : ''}`}
            />
            <span>{runDueMutation.isPending ? 'Syncing Due...' : 'Sync All Due'}</span>
          </button>

          {runDueMutation.data ? (
            <span className="rounded-md bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700">
              Checked {runDueMutation.data.checked} · Synced {runDueMutation.data.synced}
            </span>
          ) : null}

          <Link
            href="/accounts"
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white shadow-2xs transition hover:bg-indigo-700"
          >
            <span>Manage Accounts</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <KpiGrid totals={totals} />

      {/* Risk Alerts & Seller Level Breakdown + Sales Trend */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <RiskAlertsPanel accounts={at_risk_accounts} />
        <SellerLevelsCard distribution={seller_level_distribution} salesTrend={sales_trend} />
      </div>

      {/* Top Performing Accounts */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Top Performing Accounts ({RANGE_LABELS[range]})
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
              {(['today', '7d', '30d', 'ytd'] as TimeRange[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    range === r
                      ? 'bg-white text-indigo-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {RANGE_LABELS[r]}
                </button>
              ))}
            </div>

            <Link href="/accounts" className="text-xs font-medium text-indigo-600 hover:underline">
              View all
            </Link>
          </div>
        </div>

        {rankedAccounts.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No active accounts"
              description="Connect an eBay account or add a test account to start monitoring."
              action={
                <Link
                  href="/accounts"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  Go to Accounts
                </Link>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Account</th>
                  <th className="px-4 py-2.5 font-medium">Marketplace</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Seller Level</th>
                  <th className="px-4 py-2.5 font-medium text-right">Awaiting Dispatch</th>
                  <th className="px-4 py-2.5 font-medium text-right">7d Sales</th>
                  <th className="px-5 py-2.5 font-medium text-right">
                    Sales ({RANGE_LABELS[range]})
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rankedAccounts.map((acc) => {
                  const selectedSales =
                    range === '7d'
                      ? acc.sales_7d
                      : range === '30d'
                      ? acc.sales_30d
                      : range === 'ytd'
                      ? acc.sales_ytd
                      : acc.sales_today;

                  return (
                    <tr key={acc.account_id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3">
                        <Link
                          href={`/accounts/${acc.account_id}`}
                          className="font-medium text-slate-900 hover:text-indigo-600"
                        >
                          {acc.account_name}
                        </Link>
                        <p className="text-xs font-mono text-slate-500">{acc.ebay_user_id}</p>
                      </td>
                      <td className="px-4 py-3">
                        <MarketplaceBadge marketplace={acc.marketplace} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={acc.status} />
                      </td>
                      <td className="px-4 py-3">
                        <SellerLevelBadge level={acc.current_seller_level} />
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-slate-700">
                        {acc.awaiting_dispatch}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600">
                        {formatCurrency(acc.sales_7d, acc.marketplace)}
                      </td>
                      <td className="px-5 py-3 text-right font-semibold text-slate-900">
                        {formatCurrency(selectedSales, acc.marketplace)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
