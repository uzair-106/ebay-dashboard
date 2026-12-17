'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  ExternalLink,
  Package,
  TrendingUp,
  Unplug,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { SyncNowButton } from '@/components/accounts/SyncNowButton';
import {
  ConnectionModeBadge,
  MarketplaceBadge,
  SellerLevelBadge,
  StatusBadge,
} from '@/components/Badges';
import { StatCard } from '@/components/StatCard';
import { ErrorRetryCard, PageSkeleton } from '@/components/ui/StateViews';
import {
  useAccountDetail,
  useAccountProducts,
  useDisconnectAccount,
} from '@/hooks/useDashboard';
import { formatCurrency, formatDateTime, formatRelativeTime } from '@/lib/format';

type SyncLogFilter = 'all' | 'success' | 'failed' | 'skipped_cooldown';

export default function AccountDetailPage() {
  const params = useParams<{ id: string }>();
  const accountId = typeof params?.id === 'string' ? params.id : '';
  const { data, isLoading, isError, error, refetch } = useAccountDetail(accountId);
  const productsQuery = useAccountProducts(accountId);
  const disconnectMutation = useDisconnectAccount();
  const [logFilter, setLogFilter] = useState<SyncLogFilter>('all');

  if (isLoading) {
    return <PageSkeleton cards={5} />;
  }

  if (isError || !data) {
    return (
      <div className="space-y-4">
        <Link
          href="/accounts"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Accounts
        </Link>
        <ErrorRetryCard
          title="Unable to load account details"
          message={
            error instanceof Error ? error.message : 'Account not found or backend unavailable.'
          }
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  const { account, latest_snapshot: snap, snapshot_history, sync_logs } = data;
  const canDisconnect = account.status !== 'disconnected';

  const chronologicalSnapshots = [...snapshot_history].reverse();
  const maxSnapshotSales = Math.max(...chronologicalSnapshots.map((s) => s.sales_today), 1);

  const filteredLogs =
    logFilter === 'all' ? sync_logs : sync_logs.filter((l) => l.status === logFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <Link
            href="/accounts"
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Accounts
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              {account.account_name}
            </h1>
            <MarketplaceBadge marketplace={account.marketplace} />
            <ConnectionModeBadge mode={account.connection_mode} />
            <StatusBadge status={account.status} />
          </div>
          <p className="text-xs text-slate-500">
            User ID: <span className="font-mono text-slate-700">{account.ebay_user_id}</span> · Last
            synced {formatRelativeTime(account.last_synced_at)}
            {account.oauth_authorized_at
              ? ` · Authorized ${formatDateTime(account.oauth_authorized_at)}`
              : ''}
            {account.token_expires_at
              ? ` · Token expires ${formatDateTime(account.token_expires_at)}`
              : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SyncNowButton accountId={account.id} size="md" />
          {canDisconnect ? (
            <button
              type="button"
              disabled={disconnectMutation.isPending}
              onClick={() => disconnectMutation.mutate(account.id)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-medium text-rose-700 shadow-2xs transition hover:bg-rose-50 disabled:opacity-60"
            >
              <Unplug className="h-3.5 w-3.5" />
              <span>{disconnectMutation.isPending ? 'Disconnecting...' : 'Disconnect'}</span>
            </button>
          ) : null}
        </div>
      </div>

      {account.last_sync_error ? (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">Last Sync Error</p>
            <p className="mt-0.5 text-xs text-amber-800">{account.last_sync_error}</p>
          </div>
        </div>
      ) : null}

      {snap?.is_at_risk ? (
        <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <div>
            <p className="font-semibold">Seller Health Risk Detected</p>
            <p className="mt-0.5 text-xs text-rose-800">
              {snap.risk_reason ?? 'Account performance metrics are outside eBay targets.'}
            </p>
          </div>
        </div>
      ) : null}

      {/* Sales KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard
          title="Sales Today"
          value={snap ? formatCurrency(snap.sales_today, account.marketplace) : '—'}
          icon={DollarSign}
          tone="indigo"
          index={0}
        />
        <StatCard
          title="Last 7 Days"
          value={snap ? formatCurrency(snap.sales_7d, account.marketplace) : '—'}
          icon={TrendingUp}
          tone="emerald"
          index={1}
        />
        <StatCard
          title="Last 30 Days"
          value={snap ? formatCurrency(snap.sales_30d, account.marketplace) : '—'}
          icon={Calendar}
          tone="default"
          index={2}
        />
        <StatCard
          title="Year-to-Date"
          value={snap ? formatCurrency(snap.sales_ytd, account.marketplace) : '—'}
          icon={TrendingUp}
          tone="default"
          index={3}
        />
        <StatCard
          title="Awaiting Dispatch"
          value={snap ? snap.awaiting_dispatch : '—'}
          icon={Package}
          tone="amber"
          index={4}
        />
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Active eBay Listings</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {productsQuery.data
                ? `${productsQuery.data.products.length} active listing(s)`
                : 'Synced with the latest account sync'}
            </p>
          </div>
        </div>

        {productsQuery.isError ? (
          <p role="alert" className="px-5 py-6 text-sm text-rose-700">
            Unable to load saved eBay listings. {productsQuery.error.message}
          </p>
        ) : productsQuery.isLoading ? (
          <p className="px-5 py-6 text-sm text-slate-500">Loading listings…</p>
        ) : account.connection_mode !== 'oauth' ? (
          <p className="px-5 py-6 text-sm text-slate-500">
            Live listings are not retrieved for test-mode accounts.
          </p>
        ) : account.status === 'disconnected' ? (
          <p className="px-5 py-6 text-sm text-slate-500">
            This seller is disconnected. Re-authorize the account to retrieve its listings.
          </p>
        ) : account.status === 'token_expired' ? (
          <p className="px-5 py-6 text-sm text-amber-700">
            Seller authorization has expired. Re-authorize the account before syncing listings.
          </p>
        ) : productsQuery.data?.products.length === 0 ? (
          <p className="px-5 py-6 text-sm text-slate-500">
            {account.last_synced_at
              ? 'eBay returned no active listings. The account remains connected.'
              : account.last_sync_error
                ? 'No listing data is available because the latest sync failed. See the Last Sync Error above.'
                : 'No listing sync has run yet. Sync this connected account to retrieve its listings.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Listing</th>
                  <th className="px-4 py-2.5 font-medium">SKU</th>
                  <th className="px-4 py-2.5 text-right font-medium">Price</th>
                  <th className="px-5 py-2.5 text-right font-medium">Available / Sold</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {productsQuery.data?.products.map((product) => (
                  <tr key={product.item_id}>
                    <td className="px-5 py-3">
                      <div className="font-medium text-slate-900">{product.title}</div>
                      <div className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                        Item {product.item_id}
                        {product.listing_url ? (
                          <a
                            href={product.listing_url}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`Open ${product.title} on eBay`}
                            className="text-indigo-600 hover:text-indigo-800"
                          >
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{product.sku ?? '—'}</td>
                    <td className="px-4 py-3 text-right text-sm text-slate-700">
                      {product.current_price === null
                        ? '—'
                        : formatCurrency(product.current_price, account.marketplace)}
                    </td>
                    <td className="px-5 py-3 text-right text-xs text-slate-600">
                      {product.quantity ?? '—'} / {product.quantity_sold ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Seller Performance & Open Issues */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-sm font-semibold text-slate-900">Seller Performance Rates</h2>
            {snap ? (
              <div className="flex items-center gap-1.5 text-xs">
                <SellerLevelBadge level={snap.current_seller_level} />
                <ArrowRight className="h-3 w-3 text-slate-400" />
                <SellerLevelBadge level={snap.projected_seller_level} />
              </div>
            ) : null}
          </div>

          {snap ? (
            <div className="mt-4 space-y-4">
              {[
                { label: 'Transaction Defect Rate', value: snap.defect_rate, limit: 2.0 },
                {
                  label: 'Cases Closed Without Seller Resolution',
                  value: snap.cases_without_resolution_rate,
                  limit: 0.3,
                },
                { label: 'Late Shipment Rate', value: snap.late_shipment_rate, limit: 3.0 },
              ].map((metric) => {
                const overLimit = metric.value > metric.limit;
                const widthPct = Math.min(
                  100,
                  Math.round((metric.value / (metric.limit * 1.5)) * 100)
                );
                return (
                  <div key={metric.label} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">{metric.label}</span>
                      <span
                        className={`font-semibold ${
                          overLimit ? 'text-rose-600' : 'text-slate-900'
                        }`}
                      >
                        {metric.value.toFixed(2)}%{' '}
                        <span className="font-normal text-slate-400">
                          (limit {metric.limit.toFixed(1)}%)
                        </span>
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${
                          overLimit ? 'bg-rose-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="py-6 text-sm text-slate-500">No performance snapshot recorded yet.</p>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <h2 className="border-b border-slate-100 pb-3 text-sm font-semibold text-slate-900">
            Open Post-Order Activity
          </h2>
          {snap ? (
            <div className="grid grid-cols-3 gap-4">
              <div className="rounded-lg border border-slate-100 bg-slate-50 p-4 text-center">
                <p className="text-xs font-medium text-slate-500">Open Cases</p>
                <p className="mt-1 text-2xl font-semibold text-slate-900">{snap.open_cases}</p>
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50 p-4 text-center">
                <p className="text-xs font-medium text-slate-500">Open Returns</p>
                <p className="mt-1 text-2xl font-semibold text-slate-900">{snap.open_returns}</p>
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50 p-4 text-center">
                <p className="text-xs font-medium text-slate-500">Cancellations</p>
                <p className="mt-1 text-2xl font-semibold text-slate-900">
                  {snap.open_cancellations}
                </p>
              </div>
            </div>
          ) : (
            <p className="py-6 text-sm text-slate-500">No post-order counts available.</p>
          )}

          {/* Snapshot History Trend */}
          <div className="border-t border-slate-100 pt-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">
                Snapshot Sales Trend ({chronologicalSnapshots.length})
              </span>
              <span className="text-slate-400">
                Latest: {snap ? formatDateTime(snap.recorded_at) : '—'}
              </span>
            </div>
            {chronologicalSnapshots.length > 0 ? (
              <div className="mt-3 flex h-20 items-end gap-1.5">
                {chronologicalSnapshots.map((s) => {
                  const pct = Math.max(12, Math.round((s.sales_today / maxSnapshotSales) * 100));
                  return (
                    <div
                      key={s.id}
                      title={`${formatDateTime(s.recorded_at)}: ${formatCurrency(
                        s.sales_today,
                        account.marketplace
                      )}`}
                      className="flex flex-1 flex-col items-center justify-end h-full"
                    >
                      <div
                        className="w-full rounded-t bg-indigo-500/80 hover:bg-indigo-600 transition-colors"
                        style={{ height: `${pct}%` }}
                      />
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
        </section>
      </div>

      {/* Sync History Log */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            Sync History Log ({filteredLogs.length})
          </h2>

          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
            {(['all', 'success', 'failed', 'skipped_cooldown'] as SyncLogFilter[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setLogFilter(f)}
                className={`rounded-md px-2.5 py-1 font-medium capitalize transition ${
                  logFilter === f
                    ? 'bg-white text-indigo-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {f === 'skipped_cooldown' ? 'Cooldown' : f}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-2.5 font-medium">Timestamp</th>
                <th className="px-4 py-2.5 font-medium">Type</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-5 py-2.5 font-medium">Message</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/60">
                  <td className="px-5 py-3 text-xs text-slate-600 whitespace-nowrap">
                    {formatDateTime(log.created_at)}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700">
                      {log.sync_type}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {log.status === 'success' ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Success
                      </span>
                    ) : log.status === 'skipped_cooldown' ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                        <Clock className="h-3.5 w-3.5" />
                        Cooldown
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-700">
                        <XCircle className="h-3.5 w-3.5" />
                        Failed
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-xs text-slate-700">{log.message ?? '—'}</td>
                </tr>
              ))}
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-5 py-8 text-center text-xs text-slate-500">
                    No sync logs match this filter.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
