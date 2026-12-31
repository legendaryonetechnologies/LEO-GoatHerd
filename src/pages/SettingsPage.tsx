import React, { useState } from 'react';
import { Download, Upload, RotateCcw, Plus, ShieldCheck } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { dataRepository } from '@/data/repository';
import { PERMISSIONS_MATRIX, ROLES } from '@/lib/permissions';
import { downloadBlob, formatDateTime, todayISO } from '@/lib/utils';
import {
  Badge,
  BrandLogo,
  Button,
  Card,
  ConfirmDialog,
  FormField,
  PageHeader,
  Tabs,
} from '@/components/ui/Primitives';

export const SettingsPage: React.FC = () => {
  const store = useAppStore();
  const { settings, branches, auditLog, activeRole, updateSettings, addBranch, restoreFromBackup, resetDemoData } = store;

  const [tab, setTab] = useState<'profile' | 'branches' | 'roles' | 'backup' | 'audit'>('profile');
  const [profileForm, setProfileForm] = useState({ ...settings });
  const [newBranch, setNewBranch] = useState({ code: '', name: '', locationLabel: '', managerAlias: '', capacity: 50 });
  const [resetOpen, setResetOpen] = useState(false);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings(profileForm);
  };

  const handleDownloadBackup = () => {
    const json = dataRepository.exportJSON({
      schemaVersion: store.schemaVersion,
      lastUpdated: store.lastUpdated,
      activeRole: store.activeRole,
      activeBranchId: store.activeBranchId,
      settings: store.settings,
      branches: store.branches,
      herds: store.herds,
      animals: store.animals,
      breedingRecords: store.breedingRecords,
      careRecords: store.careRecords,
      feedItems: store.feedItems,
      feedTransactions: store.feedTransactions,
      salesTransfers: store.salesTransfers,
      costEntries: store.costEntries,
      communications: store.communications,
      auditLog: store.auditLog,
    });
    downloadBlob(new Blob([json], { type: 'application/json' }), `LEO-GoatHerd-Backup-${todayISO()}.json`);
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    restoreFromBackup(text);
    e.target.value = '';
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings, Roles & Data Management"
        description="Configure brand profile, farm branches, tax/print defaults, backup/restore, and view local activity audit logs."
      />

      <Tabs
        tabs={[
          { id: 'profile', label: 'Company & Print' },
          { id: 'branches', label: 'Branches', count: branches.length },
          { id: 'roles', label: 'Demo Roles Matrix' },
          { id: 'backup', label: 'Backup & Reset' },
          { id: 'audit', label: 'Activity Audit', count: auditLog.length },
        ]}
        active={tab}
        onChange={(id) => setTab(id as typeof tab)}
      />

      {tab === 'profile' && (
        <Card>
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-[var(--border-subtle)]">
              <BrandLogo size="lg" />
              <div>
                <h2 className="font-serif text-lg font-semibold">{settings.productName}</h2>
                <p className="text-xs text-[var(--text-muted)]">{settings.tagline} · Powered by Legendary One</p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <FormField label="Company / Farm Display Name">
                <input className="input-field" value={profileForm.companyName} onChange={(e) => setProfileForm({ ...profileForm, companyName: e.target.value })} />
              </FormField>
              <FormField label="GSTIN Placeholder (Demo)">
                <input className="input-field font-mono" value={profileForm.gstinPlaceholder} onChange={(e) => setProfileForm({ ...profileForm, gstinPlaceholder: e.target.value })} />
              </FormField>
              <FormField label="Default Tax Label">
                <input className="input-field" value={profileForm.defaultTaxLabel} onChange={(e) => setProfileForm({ ...profileForm, defaultTaxLabel: e.target.value })} />
              </FormField>
              <FormField label="Default Tax Rate (%) — user entered">
                <input type="number" min="0" max="50" step="0.5" className="input-field" value={profileForm.defaultTaxPercent} onChange={(e) => setProfileForm({ ...profileForm, defaultTaxPercent: Number(e.target.value) })} />
              </FormField>
              <FormField label="Currency Symbol">
                <input className="input-field" value={profileForm.currencySymbol} onChange={(e) => setProfileForm({ ...profileForm, currencySymbol: e.target.value })} />
              </FormField>
              <FormField label="Date Format">
                <select className="input-field" value={profileForm.dateFormat} onChange={(e) => setProfileForm({ ...profileForm, dateFormat: e.target.value as typeof profileForm.dateFormat })}>
                  <option value="dd MMM yyyy">31 Dec 2026</option>
                  <option value="dd/MM/yyyy">31/12/2026</option>
                  <option value="yyyy-MM-dd">2026-12-31</option>
                </select>
              </FormField>
              <FormField label="Appearance Theme">
                <select className="input-field" value={profileForm.theme} onChange={(e) => setProfileForm({ ...profileForm, theme: e.target.value as 'light' | 'dark' })}>
                  <option value="light">Light (Warm Parchment &amp; Olive)</option>
                  <option value="dark">Dark (Charcoal &amp; Olive)</option>
                </select>
              </FormField>
              <FormField label="Contact Placeholder">
                <input className="input-field" value={profileForm.contactPlaceholder} onChange={(e) => setProfileForm({ ...profileForm, contactPlaceholder: e.target.value })} />
              </FormField>
              <FormField label="Printable Demo Invoice Footer" className="sm:col-span-2">
                <textarea rows={2} className="input-field" value={profileForm.invoiceFooterNote} onChange={(e) => setProfileForm({ ...profileForm, invoiceFooterNote: e.target.value })} />
              </FormField>
            </div>
            <div className="flex justify-end">
              <Button type="submit">Save Settings</Button>
            </div>
          </form>
        </Card>
      )}

      {tab === 'branches' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {branches.map((b) => (
              <Card key={b.id} className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-[var(--accent-olive)]">{b.code}</span>
                  <Badge tone={b.active ? 'success' : 'neutral'}>{b.active ? 'Active' : 'Inactive'}</Badge>
                </div>
                <h3 className="font-serif text-base font-semibold">{b.name}</h3>
                <p className="text-xs text-[var(--text-muted)]">{b.locationLabel}</p>
                <p className="text-xs text-[var(--text-secondary)]">Manager: {b.managerAlias} · Capacity: {b.capacity}</p>
              </Card>
            ))}
          </div>
          <Card>
            <h3 className="font-serif text-base font-semibold mb-3">Add Branch / Farm Unit</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newBranch.code.trim() || !newBranch.name.trim()) return;
                const res = addBranch({ ...newBranch, active: true });
                if (res.ok) setNewBranch({ code: '', name: '', locationLabel: '', managerAlias: '', capacity: 50 });
              }}
              className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
            >
              <FormField label="Code" required>
                <input className="input-field font-mono" value={newBranch.code} onChange={(e) => setNewBranch({ ...newBranch, code: e.target.value })} placeholder="e.g., SLM" required />
              </FormField>
              <FormField label="Branch Name" required>
                <input className="input-field" value={newBranch.name} onChange={(e) => setNewBranch({ ...newBranch, name: e.target.value })} placeholder="Salem Grazing Shed" required />
              </FormField>
              <FormField label="Location Label">
                <input className="input-field" value={newBranch.locationLabel} onChange={(e) => setNewBranch({ ...newBranch, locationLabel: e.target.value })} placeholder="Salem, TN" />
              </FormField>
              <FormField label="Manager Alias">
                <input className="input-field" value={newBranch.managerAlias} onChange={(e) => setNewBranch({ ...newBranch, managerAlias: e.target.value })} placeholder="Staff Name" />
              </FormField>
              <FormField label="Capacity">
                <input type="number" min="1" className="input-field" value={newBranch.capacity} onChange={(e) => setNewBranch({ ...newBranch, capacity: Number(e.target.value) })} />
              </FormField>
              <Button type="submit"><Plus className="h-3.5 w-3.5" /> Add Branch</Button>
            </form>
          </Card>
        </div>
      )}

      {tab === 'roles' && (
        <Card className="space-y-3">
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <ShieldCheck className="h-4 w-4 text-[var(--accent-olive)]" />
            <span><strong>Demo roles — not secure authentication.</strong> Current active role: <strong>{activeRole}</strong></span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[var(--bg-muted)]/70 text-left uppercase tracking-wide text-[var(--text-muted)]">
                <tr>
                  <th className="p-2.5">Role</th>
                  <th className="p-2.5">Animals</th>
                  <th className="p-2.5">Breeding</th>
                  <th className="p-2.5">Care</th>
                  <th className="p-2.5">Feed</th>
                  <th className="p-2.5">Sales</th>
                  <th className="p-2.5">Costs</th>
                  <th className="p-2.5">Settings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {ROLES.map((r) => (
                  <tr key={r.id}>
                    <td className="p-2.5 font-medium whitespace-nowrap">{r.name}</td>
                    {(['animals', 'breeding', 'care', 'feed', 'sales', 'costs', 'settings'] as const).map((m) => (
                      <td key={m} className="p-2.5 text-[var(--text-muted)]">
                        {PERMISSIONS_MATRIX[r.id][m].length > 0 ? PERMISSIONS_MATRIX[r.id][m].join(', ') : '—'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'backup' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="space-y-3">
            <h3 className="font-serif text-base font-semibold">JSON Backup &amp; Validated Restore</h3>
            <p className="text-xs text-[var(--text-muted)]">
              Export all records, settings, and history as a JSON snapshot. Restoring validates schema integrity and relationships before overwriting local storage.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={handleDownloadBackup}><Download className="h-3.5 w-3.5" /> Export JSON Backup</Button>
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm font-medium cursor-pointer hover:bg-[var(--bg-muted)]">
                <Upload className="h-3.5 w-3.5" /> Restore JSON Backup
                <input type="file" accept=".json" onChange={handleRestoreFile} className="hidden" />
              </label>
            </div>
          </Card>

          <Card className="space-y-3 border-[var(--status-danger)]/40">
            <h3 className="font-serif text-base font-semibold text-[var(--status-danger)]">Reset Demo Data</h3>
            <p className="text-xs text-[var(--text-muted)]">
              This will permanently clear all local browser edits and restore the original synthetic seed dataset for LEO GoatHerd.
            </p>
            <Button variant="danger" onClick={() => setResetOpen(true)}>
              <RotateCcw className="h-3.5 w-3.5" /> Reset to Initial Seed
            </Button>
          </Card>

          <Card className="md:col-span-2 bg-[var(--bg-muted)]/40">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)] mb-1">Local-Data &amp; Privacy Notice</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              LEO GoatHerd stores all data strictly inside your browser&apos;s LocalStorage. No backend server, external database, analytics tracker, or authentication service is connected. Do not enter real personal information, sensitive documents, or production financial credentials.
            </p>
          </Card>
        </div>
      )}

      {tab === 'audit' && (
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[var(--bg-muted)]/70 border-b border-[var(--border-subtle)] text-left uppercase tracking-wide text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Module</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {auditLog.slice(0, 60).map((a) => (
                  <tr key={a.id} className="hover:bg-[var(--bg-muted)]/30">
                    <td className="px-4 py-2.5 font-mono whitespace-nowrap">{formatDateTime(a.timestamp)}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{a.actorName}</td>
                    <td className="px-4 py-2.5"><Badge tone="olive">{a.module}</Badge></td>
                    <td className="px-4 py-2.5 font-mono">{a.action}</td>
                    <td className="px-4 py-2.5">{a.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={resetDemoData}
        title="Reset all demo data?"
        description="All local changes, added animals, breeding logs, stock transactions, and settings will be replaced with the original fictional seed data."
        confirmLabel="Yes, Reset Data"
        danger
      />
    </div>
  );
};
