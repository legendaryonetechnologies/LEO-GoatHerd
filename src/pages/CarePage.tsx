import React, { useMemo, useState } from 'react';
import { Plus, Search, CheckCircle2, Flag, Download, Calendar } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { hasPermission } from '@/lib/permissions';
import type { CareRecord } from '@/types/domain';
import { exportToCSV } from '@/lib/exporters';
import { daysUntil, formatDate, todayISO } from '@/lib/utils';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FormField,
  Modal,
  PageHeader,
  Tabs,
  statusTone,
} from '@/components/ui/Primitives';

export const CarePage: React.FC = () => {
  const {
    careRecords,
    animals,
    branches,
    activeBranchId,
    activeRole,
    settings,
    addCare,
    reviewCare,
  } = useAppStore();

  const canCreate = hasPermission(activeRole, 'care', 'create');
  const canReview = hasPermission(activeRole, 'care', 'review');
  const canExport = hasPermission(activeRole, 'care', 'export');

  const [tab, setTab] = useState<'table' | 'queue'>('table');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [formError, setFormError] = useState('');

  const [form, setForm] = useState({
    branchId: activeBranchId === 'ALL' ? branches[0]?.id ?? 'BR-ERD' : activeBranchId,
    animalId: '',
    careLabel: settings.careLabels[0] ?? 'Deworming Entry',
    category: 'General Care' as CareRecord['category'],
    eventDate: todayISO(),
    providerAlias: 'Staff Desk (Erode)',
    followUpDate: '',
    notes: '',
    reviewStatus: 'Pending Review' as CareRecord['reviewStatus'],
  });

  const inBranch = (bId: string) => activeBranchId === 'ALL' || bId === activeBranchId;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return careRecords.filter((c) => {
      if (c.archivedAt || !inBranch(c.branchId)) return false;
      if (statusFilter === 'OVERDUE') {
        const d = daysUntil(c.followUpDate);
        if (d === null || d >= 0 || c.reviewStatus === 'Completed') return false;
      } else if (statusFilter !== 'ALL' && c.reviewStatus !== statusFilter) {
        return false;
      }
      if (q) {
        const anm = animals.find((a) => a.id === c.animalId);
        const hit =
          c.refCode.toLowerCase().includes(q) ||
          c.careLabel.toLowerCase().includes(q) ||
          c.providerAlias.toLowerCase().includes(q) ||
          (anm?.tagId ?? '').toLowerCase().includes(q) ||
          (c.notes ?? '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [careRecords, animals, activeBranchId, statusFilter, search]);

  const upcomingAndOverdue = useMemo(
    () =>
      filtered
        .filter((c) => c.followUpDate)
        .sort((a, b) => ((a.followUpDate ?? '') > (b.followUpDate ?? '') ? 1 : -1)),
    [filtered]
  );

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const anm = animals.find((a) => a.id === form.animalId);
    if (!anm) {
      setFormError('Select a linked animal.');
      return;
    }
    const res = addCare({
      branchId: anm.branchId,
      animalId: anm.id,
      herdId: anm.herdId,
      careLabel: form.careLabel,
      category: form.category,
      eventDate: form.eventDate,
      providerAlias: form.providerAlias,
      followUpDate: form.followUpDate || undefined,
      notes: form.notes || undefined,
      reviewStatus: form.reviewStatus,
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Could not save care entry.');
      return;
    }
    setModalOpen(false);
    setFormError('');
  };

  const handleExport = () => {
    exportToCSV(
      `LEO-GoatHerd-Care-${todayISO()}.csv`,
      ['Ref', 'Animal Tag', 'Care Label', 'Category', 'Event Date', 'Provider', 'Follow-up Date', 'Review Status', 'Notes'],
      filtered.map((c) => [
        c.refCode,
        animals.find((a) => a.id === c.animalId)?.tagId ?? c.animalId,
        c.careLabel,
        c.category,
        c.eventDate,
        c.providerAlias,
        c.followUpDate ?? '',
        c.reviewStatus,
        c.notes ?? '',
      ])
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Care & Vaccination Register"
        description="Record-only log of staff-entered care events and manual follow-up dates. No dosage, diagnosis, or medical advice."
        actions={
          <>
            {canExport && (
              <Button variant="outline" size="sm" onClick={handleExport}>
                <Download className="h-3.5 w-3.5" /> CSV
              </Button>
            )}
            {canCreate && (
              <Button size="sm" onClick={() => { setFormError(''); setModalOpen(true); }}>
                <Plus className="h-3.5 w-3.5" /> Log Care Event
              </Button>
            )}
          </>
        }
      />

      <Tabs
        tabs={[
          { id: 'table', label: 'Care Register', count: filtered.length },
          { id: 'queue', label: 'Follow-up Schedule Queue', count: upcomingAndOverdue.length },
        ]}
        active={tab}
        onChange={(id) => setTab(id as 'table' | 'queue')}
      />

      <Card className="p-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="relative sm:col-span-2">
            <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search animal tag, care label, provider, notes..."
              className="input-field pl-9"
            />
          </div>
          <select className="input-field" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="ALL">All Review Statuses</option>
            <option value="OVERDUE">Overdue Follow-ups Only</option>
            <option value="Pending Review">Pending Review</option>
            <option value="Flagged">Flagged</option>
            <option value="Reviewed">Reviewed</option>
            <option value="Completed">Completed</option>
          </select>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState title="No care records found" description="Try changing filters or log a new staff-entered observation." />
      ) : tab === 'table' ? (
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[var(--bg-muted)]/70 border-b border-[var(--border-subtle)] text-left text-xs uppercase tracking-wide text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3">Ref</th>
                  <th className="px-4 py-3">Animal</th>
                  <th className="px-4 py-3">Care / Vaccine Label</th>
                  <th className="px-4 py-3">Event Date</th>
                  <th className="px-4 py-3">Provider Alias</th>
                  <th className="px-4 py-3">Follow-up (Entered)</th>
                  <th className="px-4 py-3">Review</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filtered.map((c) => {
                  const anm = animals.find((a) => a.id === c.animalId);
                  const dLeft = daysUntil(c.followUpDate);
                  const isOverdue = dLeft !== null && dLeft < 0 && c.reviewStatus !== 'Completed';
                  return (
                    <tr key={c.id} className="hover:bg-[var(--bg-muted)]/35">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-[var(--accent-olive)]">{c.refCode}</td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-mono font-medium">{anm?.tagId ?? c.animalId}</div>
                        <div className="text-[var(--text-muted)]">{anm?.nameAlias}</div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-medium">{c.careLabel}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">{c.category}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{formatDate(c.eventDate, settings.dateFormat)}</td>
                      <td className="px-4 py-3 text-xs">{c.providerAlias}</td>
                      <td className="px-4 py-3 text-xs">
                        {c.followUpDate ? (
                          <div className="flex flex-col gap-0.5">
                            <span className="font-mono">{formatDate(c.followUpDate, settings.dateFormat)}</span>
                            {isOverdue && <Badge tone="danger">Overdue {Math.abs(dLeft!)}d</Badge>}
                          </div>
                        ) : '—'}
                      </td>
                      <td className="px-4 py-3"><Badge tone={statusTone(c.reviewStatus)}>{c.reviewStatus}</Badge></td>
                      <td className="px-4 py-3">
                        {canReview && (
                          <div className="flex justify-end gap-1">
                            {c.reviewStatus !== 'Reviewed' && c.reviewStatus !== 'Completed' && (
                              <Button variant="ghost" size="sm" onClick={() => reviewCare(c.id, 'Reviewed')} title="Mark reviewed">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            {c.reviewStatus !== 'Completed' && (
                              <Button variant="ghost" size="sm" onClick={() => reviewCare(c.id, 'Completed')} title="Mark completed">
                                Done
                              </Button>
                            )}
                            {c.reviewStatus !== 'Flagged' && c.reviewStatus !== 'Completed' && (
                              <Button variant="ghost" size="icon" onClick={() => reviewCare(c.id, 'Flagged')} title="Flag for attention">
                                <Flag className="h-3.5 w-3.5 text-[var(--status-danger)]" />
                              </Button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {upcomingAndOverdue.map((c) => {
            const anm = animals.find((a) => a.id === c.animalId);
            const dLeft = daysUntil(c.followUpDate);
            const isOverdue = dLeft !== null && dLeft < 0 && c.reviewStatus !== 'Completed';
            return (
              <Card key={c.id} className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-mono text-[var(--accent-olive)] font-semibold">
                      <Calendar className="h-3.5 w-3.5" /> {formatDate(c.followUpDate, settings.dateFormat)}
                    </div>
                    <h3 className="font-semibold text-sm mt-1">{c.careLabel}</h3>
                    <p className="text-xs text-[var(--text-muted)]">{anm?.tagId} · {c.providerAlias}</p>
                  </div>
                  <Badge tone={isOverdue ? 'danger' : statusTone(c.reviewStatus)}>
                    {isOverdue ? `Overdue ${Math.abs(dLeft!)}d` : c.reviewStatus}
                  </Badge>
                </div>
                {c.notes && <p className="text-xs text-[var(--text-secondary)]">{c.notes}</p>}
                {canReview && c.reviewStatus !== 'Completed' && (
                  <div className="pt-2 border-t border-[var(--border-subtle)] flex justify-end gap-1">
                    <Button variant="secondary" size="sm" onClick={() => reviewCare(c.id, 'Completed')}>
                      Mark Completed
                    </Button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Log Care / Vaccination Entry"
        subtitle="Manual record only. No medicine dosage, diagnosis, or automatic schedule is generated."
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          {formError && (
            <div className="rounded-lg bg-[var(--status-danger-soft)] text-[var(--status-danger)] px-3 py-2 text-xs font-medium">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Animal" required>
              <select className="input-field" value={form.animalId} onChange={(e) => setForm({ ...form, animalId: e.target.value })} required>
                <option value="">Select Animal...</option>
                {animals.filter((a) => a.status !== 'Archived').map((a) => (
                  <option key={a.id} value={a.id}>{a.tagId} · {a.nameAlias ?? a.refCode}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Category" required>
              <select className="input-field" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as CareRecord['category'] })}>
                <option value="Vaccination Log">Vaccination Log</option>
                <option value="General Care">General Care</option>
                <option value="Hoof / Grooming">Hoof / Grooming</option>
                <option value="Observation">Observation</option>
                <option value="Weighing Note">Weighing Note</option>
              </select>
            </FormField>
            <FormField label="Care / Vaccine Label" required className="sm:col-span-2">
              <input list="care-labels-list" className="input-field" value={form.careLabel} onChange={(e) => setForm({ ...form, careLabel: e.target.value })} required />
              <datalist id="care-labels-list">
                {settings.careLabels.map((l) => <option key={l} value={l} />)}
              </datalist>
            </FormField>
            <FormField label="Event Date" required>
              <input type="date" className="input-field" value={form.eventDate} onChange={(e) => setForm({ ...form, eventDate: e.target.value })} required />
            </FormField>
            <FormField label="Manually Entered Follow-up Date">
              <input type="date" className="input-field" value={form.followUpDate} onChange={(e) => setForm({ ...form, followUpDate: e.target.value })} />
            </FormField>
            <FormField label="Provider Alias" required className="sm:col-span-2">
              <input className="input-field" value={form.providerAlias} onChange={(e) => setForm({ ...form, providerAlias: e.target.value })} required />
            </FormField>
          </div>
          <FormField label="Notes (Record-only observation)">
            <textarea rows={2} className="input-field" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </FormField>
          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">Save Care Entry</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
