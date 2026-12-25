'use client';

import React, { useEffect, useState } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Badge } from '@/components/ui/Badge';
import { formatDate } from '@/lib/utils';
import { Laptop, RefreshCw, ShieldAlert, ShieldCheck, Ban, Loader2 } from 'lucide-react';

export default function DevicesPage() {
  const [devicesList, setDevicesList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('ALL');

  const fetchDevices = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/devices');
      const data = await res.json();
      if (data.success) {
        setDevicesList(data.devices);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDevices();
  }, []);

  const handleDeviceStatus = async (deviceId: string, status: string) => {
    try {
      const res = await fetch('/api/admin/devices', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId, status }),
      });
      if (res.ok) fetchDevices();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeviceAction = async (deviceId: string, action: string) => {
    try {
      const res = await fetch('/api/admin/devices', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId, action }),
      });
      if (res.ok) fetchDevices();
    } catch (err) {
      console.error(err);
    }
  };


  const filtered = devicesList.filter((item) => {
    if (filter === 'ALL') return true;
    if (filter === 'ONLINE') return item.device.computedStatus === 'ONLINE';
    if (filter === 'OFFLINE') return item.device.computedStatus === 'OFFLINE';
    if (filter === 'BLOCKED') return item.device.status === 'BLOCKED';
    return true;
  });

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-7xl mx-auto">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Registered Device Hardware</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Remote device status control, fingerprint authorization, and hardware slot enforcement
            </p>
          </div>
          <button
            onClick={fetchDevices}
            className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-semibold text-slate-300 hover:text-white"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Devices
          </button>
        </div>

        {/* Filters */}
        <div className="flex items-center gap-2 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          {['ALL', 'ONLINE', 'OFFLINE', 'BLOCKED'].map((f) => (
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

        {/* Table */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          {loading ? (
            <div className="p-12 text-center text-slate-500 flex flex-col items-center gap-3">
              <Loader2 className="w-6 h-6 animate-spin text-brand-500" />
              <span>Loading hardware devices...</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-12 text-center text-slate-500 space-y-2">
              <Laptop className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="font-semibold text-slate-900 dark:text-white">No registered devices found</div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950/50 text-slate-500 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-6 py-3.5">Device Name</th>
                    <th className="px-6 py-3.5">Customer</th>
                    <th className="px-6 py-3.5">OS / Version</th>
                    <th className="px-6 py-3.5">IP Address</th>
                    <th className="px-6 py-3.5">Last Heartbeat</th>
                    <th className="px-6 py-3.5">Status</th>
                    <th className="px-6 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filtered.map((item) => {
                    const dev = item.device;
                    const usr = item.user;
                    const status = dev.computedStatus || dev.status;
                    return (
                      <tr key={dev.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                        <td className="px-6 py-4 font-semibold text-slate-900 dark:text-white">
                          {dev.deviceName}
                          <div className="font-mono text-[10px] text-slate-500">{dev.deviceFingerprint}</div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="font-medium text-slate-200">{usr?.name || 'Unknown'}</div>
                          <div className="text-[11px] text-slate-500">{usr?.companyName}</div>
                        </td>
                        <td className="px-6 py-4 text-slate-400">
                          {dev.osName} {dev.osVersion} &bull; v{dev.appVersion}
                        </td>
                        <td className="px-6 py-4 font-mono text-slate-400">{dev.ipAddress}</td>
                        <td className="px-6 py-4 text-slate-500">{formatDate(dev.lastSeenAt)}</td>
                        <td className="px-6 py-4"><Badge status={status} /></td>
                        <td className="px-6 py-4 text-right space-x-1.5">
                          {dev.status === 'BLOCKED' ? (
                            <button
                              onClick={() => handleDeviceStatus(dev.id, 'OFFLINE')}
                              className="px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 font-semibold text-[11px] border border-emerald-500/30 transition-colors"
                            >
                              Unblock
                            </button>
                          ) : (
                            <button
                              onClick={() => handleDeviceStatus(dev.id, 'BLOCKED')}
                              className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 font-semibold text-[11px] border border-rose-500/30 transition-colors"
                            >
                              Block
                            </button>
                          )}
                          <button
                            onClick={() => handleDeviceStatus(dev.id, 'DEACTIVATED')}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-[11px] border border-slate-700 transition-colors"
                          >
                            Deactivate
                          </button>
                          <button
                            onClick={() => handleDeviceAction(dev.id, 'RELEASE_SLOT')}
                            className="px-2.5 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 font-semibold text-[11px] border border-amber-500/30 transition-colors"
                          >
                            Release Slot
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
