'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Badge } from '@/components/ui/Badge';
import { formatDate } from '@/lib/utils';
import {
  ArrowLeft,
  Building,
  Mail,
  Phone,
  KeyRound,
  Laptop,
  CreditCard,
  CheckCircle2,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import Link from 'next/link';

export default function UserDetailPage() {
  const params = useParams();
  const router = useRouter();
  const userId = params.id as string;

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [updating, setUpdating] = useState(false);

  const fetchCustomerDetails = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/users/${userId}`);
      const result = await res.json();
      if (result.success) {
        setData(result);
      }
    } catch (err) {
      console.error('Failed to load user details:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (userId) fetchCustomerDetails();
  }, [userId]);

  const handleUpdateStatus = async (newStatus: string) => {
    setUpdating(true);
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      const resData = await res.json();
      if (resData.success) {
        fetchCustomerDetails();
      }
    } catch (err) {
      console.error('Status update failed:', err);
    } finally {
      setUpdating(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="p-12 text-center text-slate-500 flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-brand-500" />
          <span>Loading customer details...</span>
        </div>
      </DashboardLayout>
    );
  }

  if (!data || !data.user) {
    return (
      <DashboardLayout>
        <div className="p-12 text-center text-slate-500 space-y-3">
          <div className="font-semibold text-slate-900 dark:text-white">Customer not found</div>
          <Link href="/users" className="text-xs text-brand-500 hover:underline">
            Back to Customer Directory
          </Link>
        </div>
      </DashboardLayout>
    );
  }

  const { user, licenses: userLicenses, devices: userDevices, subscriptions: userSubs, activations: userActivations } = data;

  const handleLicenseAction = async (licenseId: string, action: string, extra = {}) => {
    setUpdating(true);
    try {
      const res = await fetch(`/api/admin/licenses/${licenseId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...extra }),
      });
      if (res.ok) fetchCustomerDetails();
    } catch (err) {
      console.error('License action failed:', err);
    } finally {
      setUpdating(false);
    }
  };

  const handleDeviceAction = async (deviceId: string, action: string) => {
    setUpdating(true);
    try {
      const res = await fetch(`/api/admin/devices`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId, action }),
      });
      if (res.ok) fetchCustomerDetails();
    } catch (err) {
      console.error('Device action failed:', err);
    } finally {
      setUpdating(false);
    }
  };

  const handleSubscriptionAction = async (subscriptionId: string, action: string, extra = {}) => {
    setUpdating(true);
    try {
      const res = await fetch(`/api/admin/subscriptions/${subscriptionId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...extra }),
      });
      if (res.ok) fetchCustomerDetails();
    } catch (err) {
      console.error('Subscription action failed:', err);
    } finally {
      setUpdating(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-7xl mx-auto">
        {/* Navigation Top Bar */}
        <div className="flex items-center justify-between">

          <Link
            href="/users"
            className="flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Customers Directory
          </Link>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-semibold uppercase mr-2">Account Status:</span>
            {['ACTIVE', 'SUSPENDED', 'DEACTIVATED'].map((st) => (
              <button
                key={st}
                disabled={updating || user.status === st}
                onClick={() => handleUpdateStatus(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  user.status === st
                    ? 'bg-brand-600 text-white shadow-xs'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {/* Customer Profile Header Card */}
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <span className="px-2.5 py-1 rounded-lg bg-brand-600/10 text-brand-500 font-mono font-bold text-xs">
                {user.customerCode}
              </span>
              <Badge status={user.status} />
            </div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{user.name}</h1>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1.5">
                <Building className="w-4 h-4 text-slate-400" />
                {user.companyName}
              </span>
              <span className="flex items-center gap-1.5">
                <Mail className="w-4 h-4 text-slate-400" />
                {user.email}
              </span>
              <span className="flex items-center gap-1.5">
                <Phone className="w-4 h-4 text-slate-400" />
                {user.phone}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 w-full md:w-auto">
            <Link
              href={`/licenses?userId=${user.id}`}
              className="flex-1 md:flex-none text-center px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-semibold text-xs shadow-xs transition-all"
            >
              Issue License Key
            </Link>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 gap-8">
          {[
            { id: 'overview', label: 'Overview', icon: Building, count: null },
            { id: 'licenses', label: 'Licenses', icon: KeyRound, count: userLicenses.length },
            { id: 'devices', label: 'Devices', icon: Laptop, count: userDevices.length },
            { id: 'subscriptions', label: 'Subscriptions', icon: CreditCard, count: userSubs.length },
            { id: 'activations', label: 'Activations', icon: CheckCircle2, count: userActivations.length },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`pb-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition-all ${
                  isActive
                    ? 'border-brand-500 text-brand-500'
                    : 'border-transparent text-slate-500 hover:text-slate-300'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
                {tab.count !== null && (
                  <span className="px-1.5 py-0.5 rounded-full bg-slate-800 text-[10px] text-slate-300">
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Tab Content Panels */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white uppercase tracking-wider">
                Customer Details
              </h3>
              <div className="space-y-3 text-xs">
                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500">Address / Location</span>
                  <span className="font-medium text-slate-900 dark:text-white">{user.address || 'N/A'}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500">Customer Notes</span>
                  <span className="font-medium text-slate-900 dark:text-white">{user.notes || 'None'}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500">Created On</span>
                  <span className="font-medium text-slate-900 dark:text-white">{formatDate(user.createdAt)}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'licenses' && (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950/50 text-slate-500 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-6 py-3.5">License Key</th>
                  <th className="px-6 py-3.5">Type</th>
                  <th className="px-6 py-3.5">Status</th>
                  <th className="px-6 py-3.5">Devices Used</th>
                  <th className="px-6 py-3.5">Issued Date</th>
                  <th className="px-6 py-3.5">Expiry Date</th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {userLicenses.map((lic: any) => (
                  <tr key={lic.id}>
                    <td className="px-6 py-4 font-mono font-bold text-brand-500">{lic.licenseKey}</td>
                    <td className="px-6 py-4">{lic.licenseType}</td>
                    <td className="px-6 py-4"><Badge status={lic.status} /></td>
                    <td className="px-6 py-4 font-semibold">{lic.activatedDevices} / {lic.maxDevices}</td>
                    <td className="px-6 py-4 text-slate-500">{formatDate(lic.issuedAt)}</td>
                    <td className="px-6 py-4 text-slate-500">{formatDate(lic.expiresAt)}</td>
                    <td className="px-6 py-4 text-right space-x-1.5">
                      {lic.status === 'REVOKED' ? (
                        <button
                          disabled={updating}
                          onClick={() => handleLicenseAction(lic.id, 'REACTIVATE')}
                          className="px-2 py-1 rounded bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 font-semibold text-[10px]"
                        >
                          Reactivate
                        </button>
                      ) : (
                        <button
                          disabled={updating}
                          onClick={() => handleLicenseAction(lic.id, 'REVOKED')}
                          className="px-2 py-1 rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 font-semibold text-[10px]"
                        >
                          Revoke
                        </button>
                      )}
                      <button
                        disabled={updating}
                        onClick={() => handleLicenseAction(lic.id, 'EXTEND', { extendDays: 30 })}
                        className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-[10px]"
                      >
                        +30 Days
                      </button>
                      <button
                        disabled={updating}
                        onClick={() => handleLicenseAction(lic.id, 'REPLACE_KEY')}
                        className="px-2 py-1 rounded bg-brand-500/10 hover:bg-brand-500/20 text-brand-400 font-semibold text-[10px]"
                      >
                        Replace Key
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'devices' && (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950/50 text-slate-500 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-6 py-3.5">Device Name</th>
                  <th className="px-6 py-3.5">Fingerprint</th>
                  <th className="px-6 py-3.5">OS / App Version</th>
                  <th className="px-6 py-3.5">IP Address</th>
                  <th className="px-6 py-3.5">Last Seen</th>
                  <th className="px-6 py-3.5">Status</th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {userDevices.map((dev: any) => (
                  <tr key={dev.id}>
                    <td className="px-6 py-4 font-semibold text-slate-900 dark:text-white">{dev.deviceName}</td>
                    <td className="px-6 py-4 font-mono text-[11px] text-slate-400">{dev.deviceFingerprint}</td>
                    <td className="px-6 py-4 text-slate-400">{dev.osName} {dev.osVersion} &bull; v{dev.appVersion}</td>
                    <td className="px-6 py-4 font-mono text-slate-400">{dev.ipAddress}</td>
                    <td className="px-6 py-4 text-slate-500">{formatDate(dev.lastSeenAt)}</td>
                    <td className="px-6 py-4"><Badge status={dev.status} /></td>
                    <td className="px-6 py-4 text-right space-x-1.5">
                      {dev.status === 'BLOCKED' ? (
                        <button
                          disabled={updating}
                          onClick={() => handleDeviceAction(dev.id, 'UNBLOCK')}
                          className="px-2 py-1 rounded bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 font-semibold text-[10px]"
                        >
                          Unblock
                        </button>
                      ) : (
                        <button
                          disabled={updating}
                          onClick={() => handleDeviceAction(dev.id, 'BLOCK')}
                          className="px-2 py-1 rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 font-semibold text-[10px]"
                        >
                          Block
                        </button>
                      )}
                      <button
                        disabled={updating}
                        onClick={() => handleDeviceAction(dev.id, 'RELEASE_SLOT')}
                        className="px-2 py-1 rounded bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 font-semibold text-[10px]"
                      >
                        Release Slot
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'subscriptions' && (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950/50 text-slate-500 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-6 py-3.5">Plan Name</th>
                  <th className="px-6 py-3.5">Type</th>
                  <th className="px-6 py-3.5">Status</th>
                  <th className="px-6 py-3.5">Starts At</th>
                  <th className="px-6 py-3.5">Expires At</th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {userSubs.map((sub: any) => (
                  <tr key={sub.id}>
                    <td className="px-6 py-4 font-semibold text-slate-900 dark:text-white">{sub.planName}</td>
                    <td className="px-6 py-4">{sub.planType}</td>
                    <td className="px-6 py-4"><Badge status={sub.status} /></td>
                    <td className="px-6 py-4 text-slate-500">{formatDate(sub.startsAt)}</td>
                    <td className="px-6 py-4 text-slate-500">{formatDate(sub.expiresAt)}</td>
                    <td className="px-6 py-4 text-right space-x-1.5">
                      <button
                        disabled={updating}
                        onClick={() => handleSubscriptionAction(sub.id, 'RENEW', { planType: sub.planType })}
                        className="px-2 py-1 rounded bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 font-semibold text-[10px]"
                      >
                        Renew
                      </button>
                      <button
                        disabled={updating}
                        onClick={() => handleSubscriptionAction(sub.id, 'MARK_LIFETIME')}
                        className="px-2 py-1 rounded bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 font-semibold text-[10px]"
                      >
                        Mark Lifetime
                      </button>
                      <button
                        disabled={updating}
                        onClick={() => handleSubscriptionAction(sub.id, 'CANCEL')}
                        className="px-2 py-1 rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 font-semibold text-[10px]"
                      >
                        Cancel
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'activations' && (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950/50 text-slate-500 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-6 py-3.5">Key Used</th>
                  <th className="px-6 py-3.5">Activated At</th>
                  <th className="px-6 py-3.5">Deactivated At</th>
                  <th className="px-6 py-3.5">IP Address</th>
                  <th className="px-6 py-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {userActivations.map((act: any) => (
                  <tr key={act.id}>
                    <td className="px-6 py-4 font-mono font-bold text-brand-500">{act.activationKeyUsed}</td>
                    <td className="px-6 py-4 text-slate-500">{formatDate(act.activatedAt)}</td>
                    <td className="px-6 py-4 text-slate-500">{formatDate(act.deactivatedAt)}</td>
                    <td className="px-6 py-4 font-mono text-slate-400">{act.ipAddress}</td>
                    <td className="px-6 py-4"><Badge status={act.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
