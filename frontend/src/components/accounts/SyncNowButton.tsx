'use client';

import { Check, Clock, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSyncAccount } from '@/hooks/useDashboard';
import { SyncResponse } from '@/lib/api';

interface SyncNowButtonProps {
  accountId: string;
  size?: 'sm' | 'md';
  onSynced?: (result: SyncResponse) => void;
}

export function SyncNowButton({ accountId, size = 'sm', onSynced }: SyncNowButtonProps) {
  const { mutate, isPending } = useSyncAccount();
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [status, setStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  const handleClick = () => {
    setStatus('idle');
    setErrorText(null);
    mutate(accountId, {
      onSuccess: (res) => {
        if (res.skipped) {
          setCooldownSeconds(res.cooldownRemainingSeconds ?? 0);
        } else {
          setStatus('success');
          setTimeout(() => setStatus('idle'), 3000);
        }
        onSynced?.(res);
      },
      onError: (err) => {
        setStatus('error');
        setErrorText(err instanceof Error ? err.message : 'Sync failed');
      },
    });
  };

  return (
    <div className="inline-flex items-center gap-1.5">
      <button
        type="button"
        onClick={handleClick}
        disabled={isPending}
        className={`inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white font-medium text-slate-700 shadow-2xs transition hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-60 ${
          size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-2 text-sm'
        }`}
      >
        <RefreshCw className={`h-3.5 w-3.5 ${isPending ? 'animate-spin text-indigo-600' : ''}`} />
        <span>{isPending ? 'Syncing...' : 'Sync Now'}</span>
      </button>

      {cooldownSeconds > 0 ? (
        <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
          <Clock className="h-3 w-3" />
          <span>{cooldownSeconds}s</span>
        </span>
      ) : status === 'success' ? (
        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
          <Check className="h-3 w-3" />
          <span>Synced</span>
        </span>
      ) : status === 'error' && errorText ? (
        <span
          title={errorText}
          className="inline-flex max-w-[140px] truncate rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700"
        >
          {errorText}
        </span>
      ) : null}
    </div>
  );
}
