'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Link2,
  Plus,
  Search,
  Store,
  X,
  XCircle,
} from 'lucide-react';
import { Suspense, useEffect, useRef, useState } from 'react';
import { AddTestAccountModal } from '@/components/accounts/AddTestAccountModal';
import { SyncNowButton } from '@/components/accounts/SyncNowButton';
import {
  ConnectionModeBadge,
  MarketplaceBadge,
  SellerLevelBadge,
  StatusBadge,
} from '@/components/Badges';
import { EmptyState, ErrorRetryCard } from '@/components/ui/StateViews';
import { useAccounts, useOverview, useStartEbayOAuth } from '@/hooks/useDashboard';
import { formatCurrency, formatRelativeTime } from '@/lib/format';

function AccountsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [levelFilter, setLevelFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const { data, isLoading, isError, error, refetch } = useAccounts({
    search,
    status: statusFilter,
    level: levelFilter,
  });
  const { refetch: refetchOverview } = useOverview();
  const oauthMutation = useStartEbayOAuth();

  const handledOAuthRef = useRef<string | null>(null);

  useEffect(() => {
    const oauthStatus = searchParams.get('oauth');
    if (!oauthStatus) return;

    const accountName = searchParams.get('account');
    const message = searchParams.get('message');
    const key = `${oauthStatus}:${accountName ?? ''}:${message ?? ''}`;
    if (handledOAuthRef.current === key) return;
    handledOAuthRef.current = key;

    if (oauthStatus === 'success') {
      setBanner({
        type: 'success',
        text: accountName
          ? `Seller "${accountName}" was authorized, identity verified, and connected via OAuth 2.0.`
          : 'The seller was authorized, identity verified, and connected via OAuth 2.0.',
      });
      refetch();
      refetchOverview();
      router.replace('/accounts', { scroll: false });
    } else if (oauthStatus === 'error') {
      setBanner({
        type: 'error',
        text: message || 'eBay OAuth authorization failed.',
      });
      router.replace('/accounts', { scroll: false });
    }
  }, [searchParams, router, refetch, refetchOverview]);

  useEffect(() => {
    if (!banner || banner.type !== 'success') return;
    const timer = setTimeout(() => setBanner(null), 8000);
    return () => clearTimeout(timer);
  }, [banner]);

  const handleConnectEbay = () => {
    setBanner(null);
    oauthMutation.mutate(undefined, {
      onError: (err) => {
        setBanner({
          type: 'error',
          text:
            err instanceof Error
              ? err.message
              : 'Unable to start eBay OAuth flow. Check Settings.',
        });
      },
    });
  };

  const hasActiveFilters =
    Boolean(search.trim()) || statusFilter !== 'all' || levelFilter !== 'all';

  const resetFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setLevelFilter('all');
  };

  const accounts = data?.accounts ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">eBay Accounts</h1>
          <p className="text-sm text-slate-500">
            Search, filter, authorize real sellers with OAuth, or trigger manual syncs. Test
            accounts use synthetic data and do not validate eBay credentials.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleConnectEbay}
            disabled={oauthMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 shadow-2xs transition hover:bg-indigo-100 disabled:opacity-60"
          >
            <Link2 className="h-3.5 w-3.5" />
            <span>
              {oauthMutation.isPending ? 'Redirecting to eBay...' : 'Connect eBay Account'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white shadow-2xs transition hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Test Account</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by account name, eBay user ID, or marketplace..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="connected">Connected</option>
            <option value="test_mode">Test Mode</option>
            <option value="token_expired">Token Expired</option>
            <option value="disconnected">Disconnected</option>
          </select>

          <select
            aria-label="Filter by seller level"
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="all">All Seller Levels</option>
            <option value="Top Rated">Top Rated</option>
            <option value="Above Standard">Above Standard</option>
            <option value="Below Standard">Below Standard</option>
          </select>

          {hasActiveFilters ? (
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-indigo-600 hover:bg-indigo-50"
            >
              Clear
            </button>
          ) : null}
        </div>
      </div>

      {banner ? (
        <div
          role="status"
          aria-live="polite"
          className={`fixed right-4 top-16 z-50 flex max-w-md items-start justify-between gap-3 rounded-xl border p-4 text-sm shadow-lg backdrop-blur-sm ${
            banner.type === 'success'
              ? 'border-emerald-300 bg-emerald-50/95 text-emerald-950'
              : 'border-rose-300 bg-rose-50/95 text-rose-950'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {banner.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            ) : (
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            )}
            <div>
              <p className="font-semibold">
              {banner.type === 'success' ? 'Seller Account Connected' : 'Authorization Failed'}
              </p>
              <p className="mt-0.5 text-xs">{banner.text}</p>
              {banner.type === 'error' && banner.text.includes('EBAY_CLIENT_ID') ? (
                <p className="mt-1 text-xs text-rose-700">
                  Add <code>EBAY_CLIENT_ID</code> and <code>EBAY_CLIENT_SECRET</code> in{' '}
                  <code>backend/.env</code>, or inspect the{' '}
                  <Link href="/settings" className="font-medium underline">
                    Settings page
                  </Link>
                  .
                </p>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="rounded p-1 opacity-70 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {isLoading ? (
        <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white" />
      ) : isError ? (
        <ErrorRetryCard
          title="Unable to load accounts"
          message={error instanceof Error ? error.message : 'Ensure the backend API is running.'}
          onRetry={() => refetch()}
        />
      ) : accounts.length === 0 ? (
        <EmptyState
          icon={Store}
          title={hasActiveFilters ? 'No matching accounts' : 'No eBay accounts connected'}
          description={
            hasActiveFilters
              ? 'Try adjusting your search query or status/seller-level filters.'
              : 'Click "Connect eBay Account" or "Add Test Account" to start monitoring.'
          }
          action={
            hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Reset Filters
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Account</th>
                  <th className="px-4 py-3 font-medium">Mode / Status</th>
                  <th className="px-4 py-3 font-medium">Current → Projected Level</th>
                  <th className="px-4 py-3 font-medium text-right">Sales Today</th>
                  <th className="px-4 py-3 font-medium text-right">Dispatch</th>
                  <th className="px-4 py-3 font-medium">Last Synced</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {accounts.map((acc) => {
                  const snap = acc.latest_snapshot;
                  return (
                    <tr key={acc.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/accounts/${acc.id}`}
                            className="font-semibold text-slate-900 hover:text-indigo-600"
                          >
                            {acc.account_name}
                          </Link>
                          <MarketplaceBadge marketplace={acc.marketplace} />
                          {snap?.is_at_risk ? (
                            <span title={snap.risk_reason ?? 'Account at risk'}>
                              <AlertTriangle className="h-3.5 w-3.5 text-rose-500" />
                            </span>
                          ) : null}
                        </div>
                        <p className="text-xs font-mono text-slate-500">{acc.ebay_user_id}</p>
                        {acc.last_sync_error ? (
                          <p
                            title={acc.last_sync_error}
                            className="mt-0.5 max-w-xs truncate text-[11px] font-medium text-rose-600"
                          >
                            Error: {acc.last_sync_error}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <ConnectionModeBadge mode={acc.connection_mode} />
                          <StatusBadge status={acc.status} />
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        {snap ? (
                          <div className="flex items-center gap-1.5">
                            <SellerLevelBadge level={snap.current_seller_level} />
                            <ArrowRight className="h-3 w-3 text-slate-400" />
                            <SellerLevelBadge level={snap.projected_seller_level} />
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">No snapshot</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-slate-900">
                        {snap ? formatCurrency(snap.sales_today, acc.marketplace) : '—'}
                      </td>
                      <td className="px-4 py-3.5 text-right font-medium text-slate-700">
                        {snap ? snap.awaiting_dispatch : '—'}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                        {formatRelativeTime(acc.last_synced_at)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <SyncNowButton accountId={acc.id} size="sm" />
                          <Link
                            href={`/accounts/${acc.id}`}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                          >
                            Details
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <AddTestAccountModal open={modalOpen} onClose={() => setModalOpen(false)} />
    </div>
  );
}

export default function AccountsPage() {
  return (
    <Suspense
      fallback={<div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white" />}
    >
      <AccountsContent />
    </Suspense>
  );
}
