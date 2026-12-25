'use client';

import React, { useEffect, useState } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Badge } from '@/components/ui/Badge';
import { formatDate } from '@/lib/utils';
import { Activity, RefreshCw, Laptop, Wifi, WifiOff, Loader2 } from 'lucide-react';

export default function MonitoringPage() {
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const fetchTelemetry = async () => {
    try {
      const res = await fetch('/api/admin/monitoring');
      const data = await res.json();
      if (data.success) {
        setStats(data.stats);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTelemetry();
    const interval = setInterval(fetchTelemetry, 30000); // Poll every 30s
    return () => clearInterval(interval);
  }, []);

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-7xl mx-auto">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
              <Activity className="w-6 h-6 text-brand-500 animate-pulse" />
              Live Telemetry & Device Monitoring
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Auto-refreshing device health monitor & app version distribution (30s polling)
            </p>
          </div>
          <button
            onClick={fetchTelemetry}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-semibold text-slate-300 hover:text-white"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Now
          </button>
        </div>

        {/* Real-time Status Overview Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Online Devices</span>
              <Wifi className="w-5 h-5 text-emerald-400 animate-pulse" />
            </div>
            <div className="text-3xl font-bold text-emerald-400">
              {stats ? stats.devices.online : '...'}
            </div>
            <p className="text-xs text-slate-500">Heartbeat within last 30 minutes</p>
          </div>

          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Offline Devices</span>
              <WifiOff className="w-5 h-5 text-amber-500" />
            </div>
            <div className="text-3xl font-bold text-amber-500">
              {stats ? stats.devices.offline : '...'}
            </div>
            <p className="text-xs text-slate-500">Inactive for &gt; 30 minutes</p>
          </div>

          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">App Versions</span>
              <Laptop className="w-5 h-5 text-purple-400" />
            </div>
            <div className="text-3xl font-bold text-white">
              {stats ? Object.keys(stats.appVersions).length : '...'}
            </div>
            <p className="text-xs text-slate-500">Unique builds detected in field</p>
          </div>
        </div>

        {/* Application Version Matrix */}
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white uppercase tracking-wider">
            Desktop Application Version Distribution
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {stats && stats.appVersions && Object.keys(stats.appVersions).length > 0 ? (
              Object.entries(stats.appVersions).map(([ver, count]) => (
                <div key={ver} className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                  <div className="text-xs font-mono text-brand-400 font-bold">v{ver}</div>
                  <div className="text-lg font-bold text-white">{count as number} Device(s)</div>
                </div>
              ))
            ) : (
              <div className="col-span-4 text-center py-6 text-slate-500 text-xs">
                No active device telemetry reported yet.
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
