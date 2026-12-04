import { AccountStatus, ConnectionMode, SellerLevel } from '@/lib/api';

const STATUS_STYLES: Record<AccountStatus, { label: string; classes: string }> = {
  connected: {
    label: 'Connected',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  sandbox_test: {
    label: 'Sandbox Test',
    classes: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  token_expired: {
    label: 'Token Expired',
    classes: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  disconnected: {
    label: 'Disconnected',
    classes: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

const LEVEL_STYLES: Record<SellerLevel, string> = {
  'Top Rated': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Above Standard': 'bg-sky-50 text-sky-700 border-sky-200',
  'Below Standard': 'bg-rose-50 text-rose-700 border-rose-200',
};

export function StatusBadge({ status }: { status: AccountStatus }) {
  const cfg = STATUS_STYLES[status] ?? STATUS_STYLES.disconnected;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${cfg.classes}`}
    >
      {cfg.label}
    </span>
  );
}

export function SellerLevelBadge({ level }: { level: SellerLevel }) {
  const classes = LEVEL_STYLES[level] ?? LEVEL_STYLES['Above Standard'];
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${classes}`}
    >
      {level}
    </span>
  );
}

export function MarketplaceBadge({ marketplace }: { marketplace: string }) {
  return (
    <span className="inline-flex items-center rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-700">
      {marketplace}
    </span>
  );
}

export function ConnectionModeBadge({ mode = 'test' }: { mode?: ConnectionMode }) {
  const isOAuth = mode === 'oauth';
  return (
    <span
      className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
        isOAuth ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
      }`}
    >
      {isOAuth ? 'OAuth 2.0' : 'Test Mode'}
    </span>
  );
}
