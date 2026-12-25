'use client';

import React from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Settings, ShieldCheck, Database, Server, Key, Lock, CheckCircle2 } from 'lucide-react';

export default function SettingsPage() {
  return (
    <DashboardLayout>
      <div className="space-y-8 max-w-5xl mx-auto">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Platform Settings & Documentation</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Cloud Platform Configuration & Integration Specification for Murali Traders Desktop Software
          </p>
        </div>

        {/* Database & Security Info */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center gap-3 text-brand-500 font-semibold text-sm">
              <Database className="w-5 h-5" />
              Neon PostgreSQL Connection
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              The platform connects to Neon PostgreSQL serverless database via HTTP pooled connections. Local business data remains 100% stored on the desktop SQLite database.
            </p>
            <div className="p-3 rounded-xl bg-slate-950 font-mono text-[11px] text-slate-300 border border-slate-800">
              DATABASE_URL: postgresql://...neon.tech/neondb
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center gap-3 text-emerald-500 font-semibold text-sm">
              <Lock className="w-5 h-5" />
              Security & Credentials
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Admin sessions are protected via HTTP-Only SameSite JWT cookies. Desktop requests use Zod schemas and cryptographically random 16-character keys.
            </p>
            <div className="p-3 rounded-xl bg-slate-950 font-mono text-[11px] text-slate-300 border border-slate-800">
              AUTH_SECRET: Configured (32+ Chars)
            </div>
          </div>
        </div>

        {/* Desktop API Integration Reference */}
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Server className="w-5 h-5 text-brand-500" />
            Desktop Integration API Endpoints Specification
          </h3>
          <div className="space-y-3 text-xs font-mono">
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
              <div className="text-emerald-400 font-bold">POST /api/desktop/activate</div>
              <div className="text-slate-400 text-[11px]">Validates license, registers hardware fingerprint & activation.</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
              <div className="text-brand-400 font-bold">POST /api/desktop/validate</div>
              <div className="text-slate-400 text-[11px]">Remote validation check during app startup.</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
              <div className="text-purple-400 font-bold">POST /api/desktop/heartbeat</div>
              <div className="text-slate-400 text-[11px]">Lightweight 15-minute online telemetry ping.</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
              <div className="text-amber-400 font-bold">POST /api/desktop/trial</div>
              <div className="text-slate-400 text-[11px]">10-Day Free Trial automatic registration.</div>
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
