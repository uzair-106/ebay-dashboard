'use client';

import { DashboardOverview } from '@/lib/api';
import { formatCurrency } from '@/lib/format';

export function SellerLevelsCard({
  distribution,
  salesTrend,
}: {
  distribution: DashboardOverview['seller_level_distribution'];
  salesTrend: DashboardOverview['sales_trend'];
}) {
  const totalEvaluated =
    distribution.top_rated + distribution.above_standard + distribution.below_standard;

  const maxSales = Math.max(...salesTrend.map((p) => p.sales_today), 1);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
      <div>
        <h2 className="border-b border-slate-100 pb-3 text-sm font-semibold text-slate-900">
          Seller Level Breakdown
        </h2>
        <div className="mt-4 space-y-3.5">
          {[
            {
              label: 'Top Rated',
              count: distribution.top_rated,
              bar: 'bg-emerald-500',
              badge: 'text-emerald-700 bg-emerald-50',
            },
            {
              label: 'Above Standard',
              count: distribution.above_standard,
              bar: 'bg-sky-500',
              badge: 'text-sky-700 bg-sky-50',
            },
            {
              label: 'Below Standard',
              count: distribution.below_standard,
              bar: 'bg-rose-500',
              badge: 'text-rose-700 bg-rose-50',
            },
          ].map((item) => {
            const pct = totalEvaluated > 0 ? Math.round((item.count / totalEvaluated) * 100) : 0;
            return (
              <div key={item.label} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">{item.label}</span>
                  <span className={`rounded px-1.5 py-0.5 font-semibold ${item.badge}`}>
                    {item.count} ({pct}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${item.bar}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Snapshot Sales Trend */}
      <div className="border-t border-slate-100 pt-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Recent Snapshot Trend
          </h3>
          <span className="text-[11px] text-slate-400">{salesTrend.length} buckets</span>
        </div>

        {salesTrend.length === 0 ? (
          <p className="mt-3 text-xs text-slate-400">No snapshot history recorded yet.</p>
        ) : (
          <div className="mt-3 flex h-24 items-end gap-1.5">
            {salesTrend.map((point) => {
              const heightPct = Math.max(12, Math.round((point.sales_today / maxSales) * 100));
              return (
                <div
                  key={point.recorded_at}
                  title={`${point.label}: ${formatCurrency(point.sales_today)} (${point.snapshot_count} snapshots)`}
                  className="group flex flex-1 flex-col items-center gap-1"
                >
                  <div className="flex w-full flex-1 items-end">
                    <div
                      className="w-full rounded-t bg-indigo-500/85 transition-colors group-hover:bg-indigo-600"
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className="text-[9px] font-mono text-slate-400 truncate max-w-full">
                    {point.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
