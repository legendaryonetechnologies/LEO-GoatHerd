import React, { useMemo, useState } from 'react';
import { Plus, Search, CheckCircle2, Download, GitBranch, Trash2 } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { hasPermission } from '@/lib/permissions';
import type { BreedingOutcome, BreedingRecord } from '@/types/domain';
import { exportToCSV } from '@/lib/exporters';
import { formatDate, todayISO } from '@/lib/utils';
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

const OUTCOMES: BreedingOutcome[] = [
  'Paired / Recorded',
  'Reported Pregnant',
  'Live Birth',
  'Twin Birth',
  'No Birth Recorded',
  'Loss Recorded',
  'Pending Review',
];

export const BreedingPage: React.FC = () => {
  const {
    breedingRecords,
    animals,
    herds,
    branches,
    activeBranchId,
    activeRole,
    settings,
    addBreeding,
    reviewBreeding,
  } = useAppStore();

  const canCreate = hasPermission(activeRole, 'breeding', 'create');
  const canReview = hasPermission(activeRole, 'breeding', 'review');
  const canExport = hasPermission(activeRole, 'breeding', 'export');

  const [tab, setTab] = useState<'table' | 'lineage'>('table');
  const [search, setSearch] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [formError, setFormError] = useState('');

  const defaultBranch = activeBranchId === 'ALL' ? branches[0]?.id ?? 'BR-ERD' : activeBranchId;
  const [form, setForm] = useState({
    branchId: defaultBranch,
    herdId: herds.find((h) => h.branchId === defaultBranch)?.id ?? herds[0]?.id ?? '',
    damId: '',
    sireId: '',
    eventDate: todayISO(),
    outcome: 'Paired / Recorded' as BreedingOutcome,
    birthRecordRef: '',
    supervisorAlias: 'Muruganandam P.',
    status: 'Recorded' as BreedingRecord['status'],
    notes: '',
  });
  const [newborns, setNewborns] = useState<Array<{ tagId: string; sex: 'Male' | 'Female'; nameAlias: string; weightKgEntered: string }>>([]);

  const inBranch = (bId: string) => activeBranchId === 'ALL' || bId === activeBranchId;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return breedingRecords.filter((b) => {
      if (!inBranch(b.branchId)) return false;
      if (outcomeFilter !== 'ALL' && b.outcome !== outcomeFilter) return false;
      if (q) {
        const dam = animals.find((a) => a.id === b.damId);
        const sire = animals.find((a) => a.id === b.sireId);
        const hit =
          b.refCode.toLowerCase().includes(q) ||
          b.outcome.toLowerCase().includes(q) ||
          b.supervisorAlias.toLowerCase().includes(q) ||
          (dam?.tagId ?? '').toLowerCase().includes(q) ||
          (sire?.tagId ?? '').toLowerCase().includes(q) ||
          (b.newbornTagsText ?? '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [breedingRecords, animals, activeBranchId, outcomeFilter, search]);

  const animalLabel = (id?: string) => {
    if (!id) return '—';
    const a = animals.find((x) => x.id === id);
    return a ? `${a.tagId}${a.nameAlias ? ` (${a.nameAlias})` : ''}` : id;
  };

  const openModal = () => {
    const bId = activeBranchId === 'ALL' ? branches[0]?.id ?? 'BR-ERD' : activeBranchId;
    setForm({
      branchId: bId,
      herdId: herds.find((h) => h.branchId === bId)?.id ?? herds[0]?.id ?? '',
      damId: '',
      sireId: '',
      eventDate: todayISO(),
      outcome: 'Paired / Recorded',
      birthRecordRef: '',
      supervisorAlias: 'Muruganandam P.',
      status: 'Recorded',
      notes: '',
    });
    setNewborns([]);
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.damId) {
      setFormError('Select a primary female animal (Dam).');
      return;
    }
    const validNewborns = newborns
      .filter((n) => n.tagId.trim() !== '')
      .map((n) => ({
        tagId: n.tagId.trim(),
        sex: n.sex,
        nameAlias: n.nameAlias.trim() || undefined,
        weightKgEntered: n.weightKgEntered === '' ? undefined : Number(n.weightKgEntered),
      }));

    const res = addBreeding({
      branchId: form.branchId,
      herdId: form.herdId,
      damId: form.damId,
      sireId: form.sireId || undefined,
      eventDate: form.eventDate,
      outcome: form.outcome,
      birthRecordRef: form.birthRecordRef || undefined,
      newbornTagsText: validNewborns.map((n) => n.tagId).join(', ') || undefined,
      supervisorAlias: form.supervisorAlias,
      status: form.status,
      notes: form.notes || undefined,
      createNewborns: validNewborns,
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Could not save breeding record.');
      return;
    }
    setModalOpen(false);
  };

  const handleExport = () => {
    exportToCSV(
      `LEO-GoatHerd-Breeding-${todayISO()}.csv`,
      ['Ref', 'Date', 'Dam', 'Sire', 'Outcome', 'Birth Ref', 'Newborns', 'Supervisor', 'Status'],
      filtered.map((b) => [
        b.refCode,
        b.eventDate,
        animalLabel(b.damId),
        animalLabel(b.sireId),
        b.outcome,
        b.birthRecordRef ?? '',
        b.newbornTagsText ?? '',
        b.supervisorAlias,
        b.status,
      ])
    );
  };

  const eligibleDams = animals.filter((a) => a.sex === 'Female' && a.status !== 'Sold' && a.status !== 'Deceased' && a.status !== 'Archived');
  const eligibleSires = animals.filter((a) => a.sex === 'Male' && a.status !== 'Sold' && a.status !== 'Deceased' && a.status !== 'Archived');

  return (
    <div className="space-y-5">
      <PageHeader
        title="Breeding & Birth Records"
        description="Document staff-entered events and link parentage. No breeding strategy, pregnancy advice, or predictions."
        actions={
          <>
            {canExport && (
              <Button variant="outline" size="sm" onClick={handleExport}>
                <Download className="h-3.5 w-3.5" /> CSV
              </Button>
            )}
            {canCreate && (
              <Button size="sm" onClick={openModal}>
                <Plus className="h-3.5 w-3.5" /> Log Breeding / Birth
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          tabs={[
            { id: 'table', label: 'Event Log', count: filtered.length },
            { id: 'lineage', label: 'Parentage Lineage View', count: filtered.filter((b) => b.newbornIds.length > 0).length },
          ]}
          active={tab}
          onChange={(id) => setTab(id as 'table' | 'lineage')}
        />
      </div>

      <Card className="p-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="relative sm:col-span-2">
            <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ref code, animal tag, supervisor, newborn tags..."
              className="input-field pl-9"
            />
          </div>
          <select className="input-field" value={outcomeFilter} onChange={(e) => setOutcomeFilter(e.target.value)}>
            <option value="ALL">All Outcomes</option>
            {OUTCOMES.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState title="No breeding records found" description="Adjust filters or record a new breeding/birth event." />
      ) : tab === 'table' ? (
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[var(--bg-muted)]/70 border-b border-[var(--border-subtle)] text-left text-xs uppercase tracking-wide text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3">Ref</th>
                  <th className="px-4 py-3">Dam &amp; Sire</th>
                  <th className="px-4 py-3">Event Date</th>
                  <th className="px-4 py-3">Entered Outcome</th>
                  <th className="px-4 py-3">Birth Ref / Newborns</th>
                  <th className="px-4 py-3">Supervisor</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filtered.map((b) => (
                  <tr key={b.id} className="hover:bg-[var(--bg-muted)]/35">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-[var(--accent-olive)]">{b.refCode}</td>
                    <td className="px-4 py-3 text-xs">
                      <div><strong>D:</strong> {animalLabel(b.damId)}</div>
                      <div className="text-[var(--text-muted)]"><strong>S:</strong> {animalLabel(b.sireId)}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{formatDate(b.eventDate, settings.dateFormat)}</td>
                    <td className="px-4 py-3"><Badge tone={statusTone(b.outcome)}>{b.outcome}</Badge></td>
                    <td className="px-4 py-3 text-xs">
                      <div>{b.birthRecordRef || '—'}</div>
                      {b.newbornTagsText && <div className="font-mono text-[11px] text-[var(--accent-tan)]">{b.newbornTagsText}</div>}
                    </td>
                    <td className="px-4 py-3 text-xs">{b.supervisorAlias}</td>
                    <td className="px-4 py-3"><Badge tone={statusTone(b.status)}>{b.status}</Badge></td>
                    <td className="px-4 py-3 text-right">
                      {canReview && b.status !== 'Reviewed' && b.status !== 'Archived' && (
                        <Button variant="ghost" size="sm" onClick={() => reviewBreeding(b.id)}>
                          <CheckCircle2 className="h-3.5 w-3.5" /> Review
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered
            .filter((b) => b.newbornIds.length > 0 || b.outcome === 'Live Birth' || b.outcome === 'Twin Birth')
            .map((b) => (
              <Card key={b.id} className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <GitBranch className="h-4 w-4 text-[var(--accent-olive)]" />
                    <span className="font-mono text-xs font-semibold">{b.refCode}</span>
                  </div>
                  <Badge tone={statusTone(b.outcome)}>{b.outcome}</Badge>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs bg-[var(--bg-muted)]/40 rounded-lg p-3">
                  <div><span className="text-[var(--text-muted)] block">Dam</span><strong>{animalLabel(b.damId)}</strong></div>
                  <div><span className="text-[var(--text-muted)] block">Sire</span><strong>{animalLabel(b.sireId)}</strong></div>
                </div>
                <div className="text-xs">
                  <span className="text-[var(--text-muted)] block mb-1">Linked Newborns ({b.newbornIds.length}):</span>
                  <div className="flex flex-wrap gap-1.5">
                    {b.newbornIds.map((nid) => (
                      <Badge key={nid} tone="olive">{animalLabel(nid)}</Badge>
                    ))}
                  </div>
                </div>
                <div className="text-[11px] text-[var(--text-muted)] flex justify-between pt-2 border-t border-[var(--border-subtle)]">
                  <span>{formatDate(b.eventDate, settings.dateFormat)}</span>
                  <span>Supervisor: {b.supervisorAlias}</span>
                </div>
              </Card>
            ))}
        </div>
      )}

      {/* Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Log Breeding or Birth Event"
        subtitle="Record-only entry. Optionally create and link newborn animal profiles atomically."
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-lg bg-[var(--status-danger-soft)] text-[var(--status-danger)] px-3 py-2 text-xs font-medium">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Branch" required>
              <select className="input-field" value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </FormField>
            <FormField label="Herd" required>
              <select className="input-field" value={form.herdId} onChange={(e) => setForm({ ...form, herdId: e.target.value })}>
                {herds.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
              </select>
            </FormField>
            <FormField label="Primary Animal (Dam / Female)" required>
              <select className="input-field" value={form.damId} onChange={(e) => setForm({ ...form, damId: e.target.value })} required>
                <option value="">Select Dam...</option>
                {eligibleDams.map((a) => <option key={a.id} value={a.id}>{a.tagId} · {a.nameAlias ?? a.refCode}</option>)}
              </select>
            </FormField>
            <FormField label="Sire (Male, optional)">
              <select className="input-field" value={form.sireId} onChange={(e) => setForm({ ...form, sireId: e.target.value })}>
                <option value="">Unknown / External</option>
                {eligibleSires.map((a) => <option key={a.id} value={a.id}>{a.tagId} · {a.nameAlias ?? a.refCode}</option>)}
              </select>
            </FormField>
            <FormField label="Recorded Event Date" required>
              <input type="date" className="input-field" value={form.eventDate} onChange={(e) => setForm({ ...form, eventDate: e.target.value })} required />
            </FormField>
            <FormField label="Entered Outcome" required>
              <select className="input-field" value={form.outcome} onChange={(e) => setForm({ ...form, outcome: e.target.value as BreedingOutcome })}>
                {OUTCOMES.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </FormField>
            <FormField label="Birth Record Ref (optional)">
              <input className="input-field font-mono" value={form.birthRecordRef} onChange={(e) => setForm({ ...form, birthRecordRef: e.target.value })} placeholder="e.g., BIRTH-ERD-055" />
            </FormField>
            <FormField label="Supervisor Alias" required>
              <input className="input-field" value={form.supervisorAlias} onChange={(e) => setForm({ ...form, supervisorAlias: e.target.value })} required />
            </FormField>
          </div>

          {(form.outcome === 'Live Birth' || form.outcome === 'Twin Birth') && (
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)]/35 p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Create &amp; Link Newborn Profile(s)</span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setNewborns([...newborns, { tagId: '', sex: 'Female', nameAlias: '', weightKgEntered: '' }])}
                >
                  <Plus className="h-3 w-3" /> Add Newborn
                </Button>
              </div>
              {newborns.map((nb, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    className="input-field col-span-4 font-mono text-xs"
                    placeholder="New Tag ID*"
                    value={nb.tagId}
                    onChange={(e) => setNewborns(newborns.map((x, i) => (i === idx ? { ...x, tagId: e.target.value } : x)))}
                  />
                  <select
                    className="input-field col-span-3 text-xs"
                    value={nb.sex}
                    onChange={(e) => setNewborns(newborns.map((x, i) => (i === idx ? { ...x, sex: e.target.value as 'Male' | 'Female' } : x)))}
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                  </select>
                  <input
                    className="input-field col-span-2 text-xs"
                    placeholder="Alias"
                    value={nb.nameAlias}
                    onChange={(e) => setNewborns(newborns.map((x, i) => (i === idx ? { ...x, nameAlias: e.target.value } : x)))}
                  />
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    className="input-field col-span-2 text-xs"
                    placeholder="kg"
                    value={nb.weightKgEntered}
                    onChange={(e) => setNewborns(newborns.map((x, i) => (i === idx ? { ...x, weightKgEntered: e.target.value } : x)))}
                  />
                  <button
                    type="button"
                    className="col-span-1 text-[var(--status-danger)] flex justify-center cursor-pointer"
                    onClick={() => setNewborns(newborns.filter((_, i) => i !== idx))}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <FormField label="Notes">
            <textarea rows={2} className="input-field" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </FormField>
          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">Save Breeding Record</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
