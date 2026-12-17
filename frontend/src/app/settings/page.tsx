'use client';

import {
  CheckCircle2,
  Clock,
  Database,
  KeyRound,
  Play,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { ErrorRetryCard } from '@/components/ui/StateViews';
import { useAccounts, useRunDueSyncs, useSystemStatus } from '@/hooks/useDashboard';
import { formatDateTime } from '@/lib/format';

export default function SettingsPage() {
  const { data: status, isLoading, isError, error, refetch } = useSystemStatus();
  const accountsQuery = useAccounts();
  const accountsData = accountsQuery.data;
  const runDueMutation = useRunDueSyncs();
  const oauthAccounts =
    accountsData?.accounts.filter((account) => account.connection_mode === 'oauth') ?? [];
  const authorizedAccounts = oauthAccounts.filter(
    (account) => Boolean(account.oauth_authorized_at)
  ).length;
  const connectedAccounts = oauthAccounts.filter(
    (account) => account.status === 'connected'
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            System & OAuth Settings
          </h1>
          <p className="text-sm text-slate-500">
            Inspect Neon DB health, eBay OAuth 2.0 configuration, cooldown rules, and run due
            background syncs.
          </p>
        </div>

        <button
          type="button"
          onClick={() => runDueMutation.mutate()}
          disabled={runDueMutation.isPending}
          className="inline-flex items-center gap-2 self-start rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-60"
        >
          {runDueMutation.isPending ? (
            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Play className="h-3.5 w-3.5" />
          )}
          <span>{runDueMutation.isPending ? 'Running Due Syncs...' : 'Run Due Syncs Now'}</span>
        </button>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="h-48 animate-pulse rounded-xl border border-slate-200 bg-white" />
          <div className="h-48 animate-pulse rounded-xl border border-slate-200 bg-white" />
        </div>
      ) : isError || !status ? (
        <ErrorRetryCard
          title="Unable to load system status"
          message={
            error instanceof Error ? error.message : 'Ensure the backend API is running on port 4000.'
          }
          onRetry={() => refetch()}
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Database & OAuth Checklist */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <KeyRound className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-semibold text-slate-900">
                Connectivity & eBay OAuth Checklist
              </h2>
            </div>

            <div className="space-y-3 text-sm">
              <div className="rounded-lg border border-indigo-100 bg-indigo-50/60 px-3.5 py-2.5 text-xs text-indigo-900">
                Backend OAuth configuration only enables authorization. A real seller account is
                connected separately through OAuth; test accounts use synthetic data and do not
                verify eBay credentials.
              </div>
              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <Database className="h-4 w-4 text-slate-500" />
                  <span className="font-medium text-slate-700">Neon PostgreSQL</span>
                </div>
                {status.database.connected ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                    Connected ({status.database.latency_ms}ms)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700">
                    <XCircle className="h-4 w-4" />
                    Disconnected
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3.5 py-2.5">
                <span className="font-medium text-slate-700">eBay OAuth configuration</span>
                {status.oauth.configured ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                    Configured
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                    <XCircle className="h-4 w-4" />
                    Incomplete
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3.5 py-2.5">
                <span className="font-medium text-slate-700">eBay Client ID</span>
                {status.oauth.has_client_id ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                    Configured
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                    <XCircle className="h-4 w-4" />
                    Not configured
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3.5 py-2.5">
                <span className="font-medium text-slate-700">eBay Client Secret</span>
                {status.oauth.has_client_secret ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                    Configured
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                    <XCircle className="h-4 w-4" />
                    Not configured
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3.5 py-2.5">
                <span className="font-medium text-slate-700">Live test connection</span>
                <span className="text-xs font-semibold text-slate-600">
                  Not run by this application
                </span>
              </div>

              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3.5 py-2.5">
                <span className="font-medium text-slate-700">Seller accounts authorized</span>
                <span className="text-xs font-semibold text-slate-900">
                  {accountsQuery.isError
                    ? 'Unavailable'
                    : accountsData
                      ? authorizedAccounts
                      : 'Loading'}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3.5 py-2.5">
                <span className="font-medium text-slate-700">Seller accounts connected</span>
                <span className="text-xs font-semibold text-slate-900">
                  {accountsQuery.isError
                    ? 'Unavailable'
                    : accountsData
                      ? connectedAccounts
                      : 'Loading'}
                </span>
              </div>
              {accountsQuery.isError ? (
                <p role="alert" className="text-xs text-rose-700">
                  Could not load seller authorization status.
                </p>
              ) : null}

              <div className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-700">eBay Environment</span>
                  <span className="rounded bg-indigo-50 px-2 py-0.5 font-mono font-semibold uppercase text-indigo-700">
                    {status.oauth.environment}
                  </span>
                </div>
                <p className="mt-2 font-medium text-slate-500">eBay RuName (OAuth redirect ID)</p>
                <p className="mt-0.5 font-mono text-slate-700 break-all">
                  {status.oauth.redirect_uri}
                </p>
              </div>
            </div>
          </section>

          {/* Sync & Cooldown Config */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Clock className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-semibold text-slate-900">
                Scheduler & Rate-Limit Protection
              </h2>
            </div>

            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3.5 py-2.5">
                <span className="font-medium text-slate-700">Background Cron</span>
                <span
                  className={`rounded px-2 py-0.5 text-xs font-semibold ${
                    status.sync.scheduler.enabled
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {status.sync.scheduler.enabled ? 'Enabled' : 'Manual / External Trigger'}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3.5 py-2.5">
                <span className="font-medium text-slate-700">Sync Interval</span>
                <span className="font-mono text-xs font-semibold text-slate-900">
                  Every {status.sync.interval_minutes} minutes
                </span>
              </div>

              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3.5 py-2.5">
                <span className="font-medium text-slate-700">Manual Sync Cooldown</span>
                <span className="font-mono text-xs font-semibold text-slate-900">
                  {status.sync.manual_cooldown_seconds} seconds
                </span>
              </div>

              {status.sync.scheduler.lastRun ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-600">
                  Last run at {formatDateTime(status.sync.scheduler.lastRun.ranAt)}: checked{' '}
                  <strong>{status.sync.scheduler.lastRun.checked}</strong>, synced{' '}
                  <strong>{status.sync.scheduler.lastRun.synced}</strong>, failed{' '}
                  <strong>{status.sync.scheduler.lastRun.failed}</strong>.
                </div>
              ) : null}
            </div>
          </section>
        </div>
      )}

      {/* Result from Run Due Syncs Now */}
      {runDueMutation.data ? (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-sm font-semibold text-slate-900">Latest Due Sync Run</h2>
            <span className="text-xs text-slate-500">
              Checked {runDueMutation.data.checked} · Synced {runDueMutation.data.synced} · Failed{' '}
              {runDueMutation.data.failed}
            </span>
          </div>

          {runDueMutation.data.results.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              No accounts were due for scheduled sync (all active accounts synced within the last{' '}
              {status?.sync.interval_minutes ?? 30} minutes).
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100 text-xs">
              {runDueMutation.data.results.map((item) => (
                <li key={item.accountId} className="flex items-center justify-between py-2.5">
                  <div>
                    <span className="font-semibold text-slate-900">{item.accountName}</span>
                    <p className="text-slate-500">{item.message}</p>
                  </div>
                  <span
                    className={`rounded px-2 py-0.5 font-medium ${
                      item.status === 'success'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {item.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}
