'use client';

import React, { useEffect, useState } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Badge } from '@/components/ui/Badge';
import { formatDate } from '@/lib/utils';
import { CheckCircle2, RefreshCw, Loader2 } from 'lucide-react';

export default function ActivationsPage() {
  const [activationsList, setActivationsList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchActivations = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/licenses');
      const data = await res.json();
      if (data.success) {
        // Collect activations from licenses endpoint
        setActivationsList(data.licenses);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchActivations();
  }, []);

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-7xl mx-auto">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">License Activations</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Historical timeline of client activation key redemptions and IP tracking
            </p>
          </div>
          <button
            onClick={fetchActivations}
            className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-semibold text-slate-300 hover:text-white"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          {loading ? (
            <div className="p-12 text-center text-slate-500 flex flex-col items-center gap-3">
              <Loader2 className="w-6 h-6 animate-spin text-brand-500" />
              <span>Loading activation log...</span>
            </div>
          ) : activationsList.length === 0 ? (
            <div className="p-12 text-center text-slate-500 space-y-2">
              <CheckCircle2 className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="font-semibold text-slate-900 dark:text-white">No activation records found</div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950/50 text-slate-500 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-6 py-3.5">Activation Key</th>
                    <th className="px-6 py-3.5">Customer</th>
                    <th className="px-6 py-3.5">License Type</th>
                    <th className="px-6 py-3.5">Devices Used</th>
                    <th className="px-6 py-3.5">Issued Date</th>
                    <th className="px-6 py-3.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {activationsList.map((item) => {
                    const lic = item.license;
                    const usr = item.user;
                    return (
                      <tr key={lic.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                        <td className="px-6 py-4 font-mono font-bold text-brand-500">{lic.licenseKey}</td>
                        <td className="px-6 py-4 font-semibold text-slate-900 dark:text-white">
                          {usr?.name || 'Unassigned'}
                          <div className="text-[11px] text-slate-500">{usr?.companyName}</div>
                        </td>
                        <td className="px-6 py-4">{lic.licenseType}</td>
                        <td className="px-6 py-4 font-semibold">{lic.activatedDevices} / {lic.maxDevices}</td>
                        <td className="px-6 py-4 text-slate-500">{formatDate(lic.issuedAt)}</td>
                        <td className="px-6 py-4"><Badge status={lic.status} /></td>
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
