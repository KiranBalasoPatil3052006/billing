'use client';

import React, { useEffect, useState } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Badge } from '@/components/ui/Badge';
import { formatDate } from '@/lib/utils';
import { CreditCard, RefreshCw, Loader2, Calendar } from 'lucide-react';

export default function SubscriptionsPage() {
  const [subsList, setSubsList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('ALL');

  const fetchSubscriptions = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/subscriptions');
      const data = await res.json();
      if (data.success) {
        setSubsList(data.subscriptions);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSubscriptions();
  }, []);

  const handleRenew = async (userId: string, planType: string) => {
    try {
      const res = await fetch('/api/admin/subscriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, planType }),
      });
      if (res.ok) fetchSubscriptions();
    } catch (err) {
      console.error(err);
    }
  };

  const handleSubAction = async (subId: string, action: string) => {
    try {
      const res = await fetch(`/api/admin/subscriptions/${subId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      if (res.ok) fetchSubscriptions();
    } catch (err) {
      console.error(err);
    }
  };


  const filtered = subsList.filter((item) => {
    if (filter === 'ALL') return true;
    if (filter === 'ACTIVE') return item.subscription.status === 'ACTIVE';
    if (filter === 'EXPIRED') return item.subscription.status === 'EXPIRED';
    if (filter === 'TRIAL') return item.subscription.planType === 'TRIAL';
    return true;
  });

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-7xl mx-auto">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Subscription Monitoring</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Monitor SaaS plan validity, track upcoming expirations, and process manual renewals
            </p>
          </div>
          <button
            onClick={fetchSubscriptions}
            className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-semibold text-slate-300 hover:text-white"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {/* Filter Controls */}
        <div className="flex items-center gap-2 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          {['ALL', 'ACTIVE', 'EXPIRED', 'TRIAL'].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                filter === f
                  ? 'bg-brand-600 text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        {/* Subscriptions Table */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          {loading ? (
            <div className="p-12 text-center text-slate-500 flex flex-col items-center gap-3">
              <Loader2 className="w-6 h-6 animate-spin text-brand-500" />
              <span>Loading subscriptions...</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-12 text-center text-slate-500 space-y-2">
              <CreditCard className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="font-semibold text-slate-900 dark:text-white">No subscriptions found</div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950/50 text-slate-500 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-6 py-3.5">Customer</th>
                    <th className="px-6 py-3.5">Plan Name</th>
                    <th className="px-6 py-3.5">Type</th>
                    <th className="px-6 py-3.5">Status</th>
                    <th className="px-6 py-3.5">Starts At</th>
                    <th className="px-6 py-3.5">Expires At</th>
                    <th className="px-6 py-3.5 text-right">Renew Plan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filtered.map((item) => {
                    const sub = item.subscription;
                    const usr = item.user;
                    return (
                      <tr key={sub.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                        <td className="px-6 py-4 font-semibold text-slate-900 dark:text-white">
                          {usr?.name || 'Unknown'}
                          <div className="text-[11px] text-slate-500">{usr?.companyName}</div>
                        </td>
                        <td className="px-6 py-4 font-medium">{sub.planName}</td>
                        <td className="px-6 py-4">{sub.planType}</td>
                        <td className="px-6 py-4"><Badge status={sub.status} /></td>
                        <td className="px-6 py-4 text-slate-500">{formatDate(sub.startsAt)}</td>
                        <td className="px-6 py-4 text-slate-500">{formatDate(sub.expiresAt)}</td>
                        <td className="px-6 py-4 text-right space-x-1.5">
                          <button
                            onClick={() => handleRenew(sub.userId, 'YEARLY')}
                            className="px-2.5 py-1 rounded-lg bg-brand-600/10 hover:bg-brand-600/20 text-brand-400 font-semibold text-[11px] border border-brand-500/30 transition-colors"
                          >
                            + 1 Year
                          </button>
                          <button
                            onClick={() => handleSubAction(sub.id, 'MARK_LIFETIME')}
                            className="px-2.5 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 font-semibold text-[11px] border border-amber-500/30 transition-colors"
                          >
                            Lifetime
                          </button>
                          <button
                            onClick={() => handleSubAction(sub.id, 'CANCEL')}
                            className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 font-semibold text-[11px] border border-rose-500/30 transition-colors"
                          >
                            Cancel
                          </button>
                        </td>

                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
