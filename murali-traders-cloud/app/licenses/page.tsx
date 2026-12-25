'use client';

import React, { useEffect, useState } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { formatDate } from '@/lib/utils';
import { KeyRound, Plus, Copy, Check, ShieldAlert, Loader2, RefreshCw } from 'lucide-react';

export default function LicensesPage() {
  const [licensesList, setLicensesList] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Generate Key Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [licenseType, setLicenseType] = useState('SUBSCRIPTION');
  const [planType, setPlanType] = useState('YEARLY');
  const [maxDevices, setMaxDevices] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fetchLicenses = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/licenses');
      const data = await res.json();
      if (data.success) {
        setLicensesList(data.licenses);
      }
    } catch (err) {
      console.error('Failed to fetch licenses:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchCustomers = async () => {
    try {
      const res = await fetch('/api/admin/users');
      const data = await res.json();
      if (data.success) {
        setCustomers(data.users);
      }
    } catch (err) {
      console.error('Failed to fetch customers:', err);
    }
  };

  useEffect(() => {
    fetchLicenses();
    fetchCustomers();
  }, []);

  const handleCopyKey = (key: string) => {
    navigator.clipboard.writeText(key);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleGenerateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId) {
      setFormError('Please select a customer.');
      return;
    }
    setSubmitting(true);
    setFormError(null);

    try {
      const res = await fetch('/api/admin/licenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: selectedUserId,
          licenseType,
          planType,
          maxDevices: Number(maxDevices),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setFormError(data.error || 'Failed to generate license key.');
        setSubmitting(false);
        return;
      }

      setIsModalOpen(false);
      setSelectedUserId('');
      fetchLicenses();
    } catch (err: any) {
      setFormError('Network error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLicenseAction = async (licenseId: string, action: string, extra = {}) => {
    try {
      const res = await fetch(`/api/admin/licenses/${licenseId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...extra }),
      });
      if (res.ok) fetchLicenses();
    } catch (err) {
      console.error(err);
    }
  };

  const handleUpdateStatus = async (licenseId: string, newStatus: string) => {
    try {
      const res = await fetch(`/api/admin/licenses/${licenseId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) fetchLicenses();
    } catch (err) {
      console.error(err);
    }
  };


  const filtered = statusFilter === 'ALL'
    ? licensesList
    : licensesList.filter((item) => item.license.status === statusFilter);

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">License Management</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Issue activation keys, manage device limits, and handle remote license revocations
            </p>
          </div>
          <button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-semibold text-xs shadow-md shadow-brand-600/20 transition-all"
          >
            <Plus className="w-4 h-4" />
            Generate Activation Key
          </button>
        </div>

        {/* Filter Bar */}
        <div className="flex items-center justify-between p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center gap-2">
            {['ALL', 'ACTIVE', 'EXPIRED', 'REVOKED', 'SUSPENDED'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  statusFilter === st
                    ? 'bg-brand-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <button
            onClick={fetchLicenses}
            className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-white transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Licenses Table */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          {loading ? (
            <div className="p-12 text-center text-slate-500 flex flex-col items-center gap-3">
              <Loader2 className="w-6 h-6 animate-spin text-brand-500" />
              <span>Loading license database...</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-12 text-center text-slate-500 space-y-2">
              <KeyRound className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="font-semibold text-slate-900 dark:text-white">No licenses found</div>
              <p className="text-xs">Generate a new license key to activate client installations.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950/50 text-slate-500 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-6 py-3.5">Activation Key</th>
                    <th className="px-6 py-3.5">Customer / Company</th>
                    <th className="px-6 py-3.5">Type</th>
                    <th className="px-6 py-3.5">Devices Used</th>
                    <th className="px-6 py-3.5">Status</th>
                    <th className="px-6 py-3.5">Expires At</th>
                    <th className="px-6 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filtered.map((item) => {
                    const lic = item.license;
                    const usr = item.user;
                    return (
                      <tr key={lic.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="px-6 py-4 font-mono font-bold text-brand-500 flex items-center gap-2">
                          <span>{lic.licenseKey}</span>
                          <button
                            onClick={() => handleCopyKey(lic.licenseKey)}
                            title="Copy Key"
                            className="p-1 text-slate-400 hover:text-white rounded-md hover:bg-slate-800 transition-colors"
                          >
                            {copiedKey === lic.licenseKey ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        </td>
                        <td className="px-6 py-4">
                          <div className="font-semibold text-slate-900 dark:text-white">{usr?.name || 'Unassigned'}</div>
                          <div className="text-[11px] text-slate-500">{usr?.companyName}</div>
                        </td>
                        <td className="px-6 py-4 font-medium text-slate-300">{lic.licenseType}</td>
                        <td className="px-6 py-4 font-semibold text-slate-200">
                          {lic.activatedDevices} / {lic.maxDevices}
                        </td>
                        <td className="px-6 py-4"><Badge status={lic.status} /></td>
                        <td className="px-6 py-4 text-slate-500">{formatDate(lic.expiresAt)}</td>
                        <td className="px-6 py-4 text-right space-x-1.5">
                          {lic.status === 'ACTIVE' ? (
                            <button
                              onClick={() => handleUpdateStatus(lic.id, 'REVOKED')}
                              className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 font-semibold text-[11px] border border-rose-500/30 transition-colors"
                            >
                              Revoke
                            </button>
                          ) : (
                            <button
                              onClick={() => handleUpdateStatus(lic.id, 'ACTIVE')}
                              className="px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 font-semibold text-[11px] border border-emerald-500/30 transition-colors"
                            >
                              Reactivate
                            </button>
                          )}
                          <button
                            onClick={() => handleLicenseAction(lic.id, 'EXTEND', { extendDays: 30 })}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-[11px] border border-slate-700 transition-colors"
                          >
                            +30 Days
                          </button>
                          <button
                            onClick={() => handleLicenseAction(lic.id, 'REPLACE_KEY')}
                            className="px-2.5 py-1 rounded-lg bg-brand-500/10 hover:bg-brand-500/20 text-brand-400 font-semibold text-[11px] border border-brand-500/30 transition-colors"
                          >
                            Replace Key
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

        {/* Generate Key Modal */}
        <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Generate Activation License Key">
          <form onSubmit={handleGenerateKey} className="space-y-4">
            {formError && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs">
                {formError}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
                Select Customer Account
              </label>
              <select
                required
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brand-500"
              >
                <option value="">-- Select Customer --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} &bull; {c.companyName} ({c.customerCode})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
                  License Type
                </label>
                <select
                  value={licenseType}
                  onChange={(e) => setLicenseType(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-brand-500"
                >
                  <option value="SUBSCRIPTION">SUBSCRIPTION</option>
                  <option value="TRIAL">TRIAL</option>
                  <option value="LIFETIME">LIFETIME</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
                  Plan Validity
                </label>
                <select
                  value={planType}
                  onChange={(e) => setPlanType(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-brand-500"
                >
                  <option value="MONTHLY">MONTHLY (30 Days)</option>
                  <option value="QUARTERLY">QUARTERLY (90 Days)</option>
                  <option value="YEARLY">YEARLY (365 Days)</option>
                  <option value="LIFETIME">LIFETIME (Permanent)</option>
                  <option value="TRIAL">TRIAL (10 Days)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
                Max Allowed Devices
              </label>
              <input
                type="number"
                min="1"
                max="50"
                value={maxDevices}
                onChange={(e) => setMaxDevices(Number(e.target.value))}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-brand-500"
              />
            </div>

            <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-slate-400 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-semibold text-xs flex items-center gap-2 disabled:opacity-50"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Generate Secure Key
              </button>
            </div>
          </form>
        </Modal>
      </div>
    </DashboardLayout>
  );
}
