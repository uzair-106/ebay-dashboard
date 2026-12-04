'use client';

import Link from 'next/link';
import { AlertTriangle, ArrowRight, ShieldAlert, ShieldCheck } from 'lucide-react';
import { MarketplaceBadge, SellerLevelBadge } from '@/components/Badges';
import { DashboardOverview } from '@/lib/api';

export function RiskAlertsPanel({
  accounts,
}: {
  accounts: DashboardOverview['at_risk_accounts'];
}) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          {accounts.length > 0 ? (
            <ShieldAlert className="h-4 w-4 text-rose-600" />
          ) : (
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
          )}
          <h2 className="text-sm font-semibold text-slate-900">Accounts at Risk</h2>
        </div>
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-medium ${
            accounts.length > 0
              ? 'bg-rose-50 text-rose-700'
              : 'bg-emerald-50 text-emerald-700'
          }`}
        >
          {accounts.length} flagged
        </span>
      </div>

      {accounts.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-500">
          All active accounts are within eBay seller performance thresholds.
        </div>
      ) : (
        <div className="mt-2 divide-y divide-slate-100">
          {accounts.map((acc) => (
            <div
              key={acc.account_id}
              className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/accounts/${acc.account_id}`}
                    className="text-sm font-semibold text-slate-900 hover:text-indigo-600"
                  >
                    {acc.account_name}
                  </Link>
                  <MarketplaceBadge marketplace={acc.marketplace} />
                  <div className="flex items-center gap-1 text-xs">
                    <SellerLevelBadge level={acc.current_seller_level} />
                    <ArrowRight className="h-3 w-3 text-slate-400" />
                    <SellerLevelBadge level={acc.projected_seller_level} />
                  </div>
                </div>

                <p className="flex items-center gap-1.5 text-xs text-rose-700">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>{acc.risk_reason ?? 'Seller metrics approaching eBay threshold'}</span>
                </p>

                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                  <span>
                    Defect:{' '}
                    <strong className={acc.defect_rate > 2.0 ? 'text-rose-600' : 'text-slate-700'}>
                      {acc.defect_rate.toFixed(2)}%
                    </strong>
                  </span>
                  <span>
                    Unresolved Cases:{' '}
                    <strong
                      className={
                        acc.cases_without_resolution_rate > 0.3 ? 'text-rose-600' : 'text-slate-700'
                      }
                    >
                      {acc.cases_without_resolution_rate.toFixed(2)}%
                    </strong>
                  </span>
                  <span>
                    Late Ship:{' '}
                    <strong
                      className={acc.late_shipment_rate > 3.0 ? 'text-rose-600' : 'text-slate-700'}
                    >
                      {acc.late_shipment_rate.toFixed(2)}%
                    </strong>
                  </span>
                </div>
              </div>

              <Link
                href={`/accounts/${acc.account_id}`}
                className="self-start rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 sm:self-center"
              >
                Inspect
              </Link>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
