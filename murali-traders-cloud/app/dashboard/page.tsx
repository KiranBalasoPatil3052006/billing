'use client';

import React, { useEffect, useState } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Badge } from '@/components/ui/Badge';
import { formatDate } from '@/lib/utils';
import {
  Users,
  KeyRound,
  Laptop,
  AlertTriangle,
  ArrowUpRight,
  RefreshCw,
  Clock,
  CheckCircle,
  Activity,
} from 'lucide-react';
import Link from 'next/link';

export default function DashboardPage() {
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const fetchStats = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/monitoring');
      const data = await res.json();
      if (data.success) {
        setStats(data.stats);
      }
    } catch (err) {
      console.error('Failed to fetch dashboard stats:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  return (
    <DashboardLayout>
      <div className="space-y-8 max-w-7xl mx-auto">
        {/* Header Title */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">System Overview</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Live SaaS Customer Administration & Telemetry Overview
            </p>
          </div>
          <button
            onClick={fetchStats}
            disabled={loading}
            className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shadow-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Telemetry
          </button>
        </div>

        {/* Expiring Soon Alert Banner */}
        {stats && stats.subscriptions.expiringSoon30Days > 0 && (
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-400">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-semibold text-amber-900 dark:text-amber-300">
                  {stats.subscriptions.expiringSoon30Days} Subscription{stats.subscriptions.expiringSoon30Days > 1 ? 's' : ''} Expiring Soon
                </div>
                <div className="text-xs text-amber-700 dark:text-amber-400">
                  {stats.subscriptions.expiringSoon7Days} subscription(s) expiring within the next 7 days.
                </div>
              </div>
            </div>
            <Link
              href="/subscriptions"
              className="px-3.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs hover:bg-amber-400 transition-colors"
            >
              Manage Expiring
            </Link>
          </div>
        )}

        {/* Stat Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {/* Card 1: Total Customers */}
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Software Customers
              </span>
              <div className="p-2 rounded-xl bg-blue-500/10 text-blue-500">
                <Users className="w-4 h-4" />
              </div>
            </div>
            <div className="text-3xl font-bold text-slate-900 dark:text-white">
              {stats ? stats.users.total : '...'}
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span className="text-emerald-500 font-medium">{stats ? stats.users.active : 0} Active</span>
              <span>&bull;</span>
              <span className="text-amber-500 font-medium">{stats ? stats.users.suspended : 0} Suspended</span>
            </div>
          </div>

          {/* Card 2: Active Licenses */}
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Active Licenses
              </span>
              <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-500">
                <KeyRound className="w-4 h-4" />
              </div>
            </div>
            <div className="text-3xl font-bold text-slate-900 dark:text-white">
              {stats ? stats.licenses.active : '...'}
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span className="text-blue-500 font-medium">{stats ? stats.licenses.trial : 0} Trial</span>
              <span>&bull;</span>
              <span className="text-rose-500 font-medium">{stats ? stats.licenses.expired : 0} Expired</span>
            </div>
          </div>

          {/* Card 3: Online Devices */}
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Online Devices
              </span>
              <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-500">
                <Laptop className="w-4 h-4" />
              </div>
            </div>
            <div className="text-3xl font-bold text-emerald-500 flex items-center gap-2">
              {stats ? stats.devices.online : '...'}
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span>{stats ? stats.devices.offline : 0} Offline</span>
              <span>&bull;</span>
              <span className="text-rose-500">{stats ? stats.devices.blocked : 0} Blocked</span>
            </div>
          </div>

          {/* Card 4: Active Subscriptions */}
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Active Subscriptions
              </span>
              <div className="p-2 rounded-xl bg-purple-500/10 text-purple-500">
                <Activity className="w-4 h-4" />
              </div>
            </div>
            <div className="text-3xl font-bold text-slate-900 dark:text-white">
              {stats ? stats.subscriptions.active : '...'}
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span>{stats ? stats.subscriptions.total : 0} Total Issued</span>
            </div>
          </div>
        </div>

        {/* Action Shortcuts & Telemetry Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Quick Actions Panel */}
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Administrative Actions</h3>
            <div className="space-y-2.5">
              <Link
                href="/licenses"
                className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-brand-600/10 hover:border-brand-500/30 border border-slate-200 dark:border-slate-800 text-sm font-medium text-slate-800 dark:text-slate-200 transition-all"
              >
                <div className="flex items-center gap-3">
                  <KeyRound className="w-4 h-4 text-brand-500" />
                  Generate Activation Key
                </div>
                <ArrowUpRight className="w-4 h-4 text-slate-400" />
              </Link>
              <Link
                href="/users"
                className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-brand-600/10 hover:border-brand-500/30 border border-slate-200 dark:border-slate-800 text-sm font-medium text-slate-800 dark:text-slate-200 transition-all"
              >
                <div className="flex items-center gap-3">
                  <Users className="w-4 h-4 text-brand-500" />
                  Register Software Customer
                </div>
                <ArrowUpRight className="w-4 h-4 text-slate-400" />
              </Link>
              <Link
                href="/monitoring"
                className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-brand-600/10 hover:border-brand-500/30 border border-slate-200 dark:border-slate-800 text-sm font-medium text-slate-800 dark:text-slate-200 transition-all"
              >
                <div className="flex items-center gap-3">
                  <Activity className="w-4 h-4 text-brand-500" />
                  Open Real-time Telemetry
                </div>
                <ArrowUpRight className="w-4 h-4 text-slate-400" />
              </Link>
            </div>
          </div>

          {/* Recent Administrative Activity Log */}
          <div className="lg:col-span-2 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">Recent Audit Activity</h3>
              <Link href="/audit-logs" className="text-xs text-brand-500 hover:underline font-medium">
                View All Logs
              </Link>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {stats && stats.recentActivity && stats.recentActivity.length > 0 ? (
                stats.recentActivity.map((log: any) => (
                  <div key={log.id} className="py-3 flex items-center justify-between">
                    <div className="space-y-0.5">
                      <div className="font-semibold text-slate-900 dark:text-slate-200">{log.action}</div>
                      <div className="text-slate-500 dark:text-slate-400">{log.description}</div>
                    </div>
                    <div className="text-right flex-shrink-0 ml-4">
                      <div className="text-slate-400">{formatDate(log.createdAt)}</div>
                      <div className="font-mono text-[10px] text-slate-500">{log.ipAddress}</div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="py-8 text-center text-slate-500">No recent audit log activity found.</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
