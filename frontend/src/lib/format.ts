export function formatCurrency(value: number, marketplace = 'EBAY_GB'): string {
  const safeValue = Number.isFinite(value) ? value : 0;
  const currencyMap: Record<string, { currency: string; locale: string }> = {
    EBAY_GB: { currency: 'GBP', locale: 'en-GB' },
    EBAY_US: { currency: 'USD', locale: 'en-US' },
    EBAY_DE: { currency: 'EUR', locale: 'de-DE' },
    EBAY_FR: { currency: 'EUR', locale: 'fr-FR' },
    EBAY_AU: { currency: 'AUD', locale: 'en-AU' },
    EBAY_CA: { currency: 'CAD', locale: 'en-CA' },
  };
  const cfg = currencyMap[marketplace] ?? currencyMap.EBAY_GB;
  return new Intl.NumberFormat(cfg.locale, {
    style: 'currency',
    currency: cfg.currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safeValue);
}

export function formatRelativeTime(isoString: string | null): string {
  if (!isoString) return 'Never';
  const date = new Date(isoString);
  const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);

  if (diffSeconds < 10) return 'Just now';
  if (diffSeconds < 60) return `${diffSeconds}s ago`;

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

export function formatDateTime(isoString: string | null): string {
  if (!isoString) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(isoString));
}
