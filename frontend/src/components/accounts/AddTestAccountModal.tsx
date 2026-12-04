'use client';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { useCreateTestAccount } from '@/hooks/useDashboard';
import { CreateTestAccountPayloadSchema, SellerLevel } from '@/lib/api';

interface AddTestAccountModalProps {
  open: boolean;
  onClose: () => void;
}

export function AddTestAccountModal({ open, onClose }: AddTestAccountModalProps) {
  const shouldReduceMotion = useReducedMotion();
  const [accountName, setAccountName] = useState('');
  const [ebayUserId, setEbayUserId] = useState('');
  const [marketplace, setMarketplace] = useState<'EBAY_GB' | 'EBAY_US' | 'EBAY_DE' | 'EBAY_AU'>(
    'EBAY_GB'
  );
  const [sellerLevel, setSellerLevel] = useState<SellerLevel>('Above Standard');
  const [simulateAtRisk, setSimulateAtRisk] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const mutation = useCreateTestAccount();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsed = CreateTestAccountPayloadSchema.safeParse({
      account_name: accountName,
      ebay_user_id: ebayUserId,
      marketplace,
      current_seller_level: sellerLevel,
      is_at_risk: simulateAtRisk,
    });

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      setFormError(firstIssue?.message || 'Please check the form fields.');
      return;
    }

    try {
      await mutation.mutateAsync(parsed.data);
      setAccountName('');
      setEbayUserId('');
      setSimulateAtRisk(false);
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to add test account');
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
          />

          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.16 }}
            className="relative z-10 w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Add Test eBay Account</h2>
                <p className="text-xs text-slate-500">
                  Creates a sandbox account with encrypted mock tokens &amp; initial metrics.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              {formError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700">Account Name</label>
                <input
                  type="text"
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                  placeholder="e.g. VintageWatches UK"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">eBay User ID</label>
                <input
                  type="text"
                  value={ebayUserId}
                  onChange={(e) => setEbayUserId(e.target.value)}
                  placeholder="e.g. vintage_watches_uk"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Marketplace</label>
                  <select
                    value={marketplace}
                    onChange={(e) =>
                      setMarketplace(
                        e.target.value as 'EBAY_GB' | 'EBAY_US' | 'EBAY_DE' | 'EBAY_AU'
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    <option value="EBAY_GB">EBAY_GB (UK)</option>
                    <option value="EBAY_US">EBAY_US (US)</option>
                    <option value="EBAY_DE">EBAY_DE (DE)</option>
                    <option value="EBAY_AU">EBAY_AU (AU)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">Seller Level</label>
                  <select
                    value={sellerLevel}
                    onChange={(e) => setSellerLevel(e.target.value as SellerLevel)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    <option value="Top Rated">Top Rated</option>
                    <option value="Above Standard">Above Standard</option>
                    <option value="Below Standard">Below Standard</option>
                  </select>
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
                <input
                  type="checkbox"
                  checked={simulateAtRisk}
                  onChange={(e) => setSimulateAtRisk(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <div>
                  <span className="block text-xs font-medium text-slate-800">
                    Simulate At-Risk Metrics
                  </span>
                  <span className="block text-[11px] text-slate-500">
                    Flags defect &amp; late shipment rates above eBay thresholds
                  </span>
                </div>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={mutation.isPending}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {mutation.isPending ? 'Connecting...' : 'Connect Test Account'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
