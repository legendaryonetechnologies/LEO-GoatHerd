import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Download,
  Upload,
  LayoutGrid,
  List,
  Archive,
  RotateCcw,
  Edit2,
  Eye,
  GitBranch,
  Copy,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { hasPermission } from '@/lib/permissions';
import type { Animal, AnimalStatus, Herd, SexType, SpeciesType } from '@/types/domain';
import { animalSchema } from '@/lib/validators';
import { exportToCSV, exportToExcel, parseSpreadsheetFile } from '@/lib/exporters';
import { formatDate, formatINR, todayISO } from '@/lib/utils';
import {
  Badge,
  Button,
  Card,
  Drawer,
  EmptyState,
  FormField,
  Modal,
  PageHeader,
  Tabs,
  statusTone,
} from '@/components/ui/Primitives';

interface AnimalFormState {
  tagId: string;
  nameAlias: string;
  species: SpeciesType;
  breedLabel: string;
  sex: SexType;
  birthDate: string;
  enteredAgeLabel: string;
  weightKgEntered: string;
  herdId: string;
  branchId: string;
  sireId: string;
  damId: string;
  parentRefText: string;
  locationLabel: string;
  originType: Animal['originType'];
  acquisitionCost: string;
  status: AnimalStatus;
  notes: string;
}

const emptyAnimalForm = (branchId: string, herdId: string): AnimalFormState => ({
  tagId: '',
  nameAlias: '',
  species: 'Goat',
  breedLabel: 'Tellicherry (Malabari)',
  sex: 'Female',
  birthDate: '',
  enteredAgeLabel: '1 yr',
  weightKgEntered: '',
  herdId,
  branchId,
  sireId: '',
  damId: '',
  parentRefText: '',
  locationLabel: 'East Pen A1',
  originType: 'Purchased',
  acquisitionCost: '',
  status: 'Active',
  notes: '',
});

export const AnimalsPage: React.FC = () => {
  const {
    animals,
    herds,
    branches,
    breedingRecords,
    careRecords,
    salesTransfers,
    activeBranchId,
    activeRole,
    settings,
    addAnimal,
    updateAnimal,
    archiveAnimal,
    addHerd,
    bulkImportAnimals,
    pushToast,
  } = useAppStore();

  const canCreate = hasPermission(activeRole, 'animals', 'create');
  const canEdit = hasPermission(activeRole, 'animals', 'edit');
  const canArchive = hasPermission(activeRole, 'animals', 'archive');
  const canExport = hasPermission(activeRole, 'animals', 'export');

  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [tab, setTab] = useState<'animals' | 'herds'>('animals');
  const [search, setSearch] = useState('');
  const [speciesFilter, setSpeciesFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('NON_ARCHIVED');
  const [herdFilter, setHerdFilter] = useState('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Animal | null>(null);
  const [form, setForm] = useState<AnimalFormState>(() =>
    emptyAnimalForm(branches[0]?.id ?? 'BR-ERD', herds[0]?.id ?? 'HRD-01')
  );
  const [formError, setFormError] = useState('');
  const [selectedAnimal, setSelectedAnimal] = useState<Animal | null>(null);

  const [herdModalOpen, setHerdModalOpen] = useState(false);
  const [herdForm, setHerdForm] = useState({
    code: '',
    name: '',
    branchId: branches[0]?.id ?? 'BR-ERD',
    speciesGroup: 'Goat' as Herd['speciesGroup'],
    locationLabel: 'East Pen A1',
    supervisorAlias: 'Muruganandam P.',
    targetCapacity: 25,
    notes: '',
  });

  const [importOpen, setImportOpen] = useState(false);
  const [importPreview, setImportPreview] = useState<Array<Record<string, string>>>([]);
  const [importHeaders, setImportHeaders] = useState<string[]>([]);
  const [importMap, setImportMap] = useState({ tagId: '', species: '', breedLabel: '', sex: '', enteredAgeLabel: '' });

  const inBranch = (bId: string) => activeBranchId === 'ALL' || bId === activeBranchId;

  const filteredHerds = useMemo(
    () => herds.filter((h) => inBranch(h.branchId)),
    [herds, activeBranchId]
  );

  const filteredAnimals = useMemo(() => {
    const q = search.trim().toLowerCase();
    return animals.filter((a) => {
      if (!inBranch(a.branchId)) return false;
      if (statusFilter === 'NON_ARCHIVED' && a.status === 'Archived') return false;
      if (statusFilter !== 'ALL' && statusFilter !== 'NON_ARCHIVED' && a.status !== statusFilter) return false;
      if (speciesFilter !== 'ALL' && a.species !== speciesFilter) return false;
      if (herdFilter !== 'ALL' && a.herdId !== herdFilter) return false;
      if (q) {
        const hit =
          a.tagId.toLowerCase().includes(q) ||
          a.refCode.toLowerCase().includes(q) ||
          (a.nameAlias ?? '').toLowerCase().includes(q) ||
          a.breedLabel.toLowerCase().includes(q) ||
          a.locationLabel.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [animals, activeBranchId, statusFilter, speciesFilter, herdFilter, search]);

  const openCreate = () => {
    const defaultBranch = activeBranchId === 'ALL' ? branches[0]?.id ?? 'BR-ERD' : activeBranchId;
    const defaultHerd = herds.find((h) => h.branchId === defaultBranch)?.id ?? herds[0]?.id ?? '';
    setEditing(null);
    setForm(emptyAnimalForm(defaultBranch, defaultHerd));
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (a: Animal) => {
    setEditing(a);
    setForm({
      tagId: a.tagId,
      nameAlias: a.nameAlias ?? '',
      species: a.species,
      breedLabel: a.breedLabel,
      sex: a.sex,
      birthDate: a.birthDate ?? '',
      enteredAgeLabel: a.enteredAgeLabel,
      weightKgEntered: a.weightKgEntered !== undefined ? String(a.weightKgEntered) : '',
      herdId: a.herdId,
      branchId: a.branchId,
      sireId: a.sireId ?? '',
      damId: a.damId ?? '',
      parentRefText: a.parentRefText ?? '',
      locationLabel: a.locationLabel,
      originType: a.originType,
      acquisitionCost: a.acquisitionCost !== undefined ? String(a.acquisitionCost) : '',
      status: a.status,
      notes: a.notes ?? '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleDuplicate = (a: Animal) => {
    setEditing(null);
    setForm({
      tagId: `${a.tagId}-COPY`,
      nameAlias: a.nameAlias ? `${a.nameAlias} (Copy)` : '',
      species: a.species,
      breedLabel: a.breedLabel,
      sex: a.sex,
      birthDate: a.birthDate ?? '',
      enteredAgeLabel: a.enteredAgeLabel,
      weightKgEntered: a.weightKgEntered !== undefined ? String(a.weightKgEntered) : '',
      herdId: a.herdId,
      branchId: a.branchId,
      sireId: a.sireId ?? '',
      damId: a.damId ?? '',
      parentRefText: a.parentRefText ?? '',
      locationLabel: a.locationLabel,
      originType: a.originType,
      acquisitionCost: a.acquisitionCost !== undefined ? String(a.acquisitionCost) : '',
      status: 'Active',
      notes: a.notes ?? '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = animalSchema.safeParse({
      ...form,
      weightKgEntered: form.weightKgEntered === '' ? undefined : Number(form.weightKgEntered),
      acquisitionCost: form.acquisitionCost === '' ? undefined : Number(form.acquisitionCost),
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid input.');
      return;
    }
    const payload = {
      ...parsed.data,
      nameAlias: parsed.data.nameAlias || undefined,
      birthDate: parsed.data.birthDate || undefined,
      sireId: parsed.data.sireId || undefined,
      damId: parsed.data.damId || undefined,
      parentRefText: parsed.data.parentRefText || undefined,
      notes: parsed.data.notes || undefined,
    };
    const res = editing ? updateAnimal(editing.id, payload) : addAnimal(payload);
    if (!res.ok) {
      setFormError(res.error ?? 'Failed to save record.');
      return;
    }
    setModalOpen(false);
  };

  const handleCreateHerd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!herdForm.code.trim() || !herdForm.name.trim()) return;
    const res = addHerd({
      code: herdForm.code.trim(),
      name: herdForm.name.trim(),
      branchId: herdForm.branchId,
      speciesGroup: herdForm.speciesGroup,
      locationLabel: herdForm.locationLabel,
      supervisorAlias: herdForm.supervisorAlias,
      targetCapacity: Number(herdForm.targetCapacity) || 20,
      status: 'Active',
      notes: herdForm.notes || undefined,
    });
    if (res.ok) {
      setHerdModalOpen(false);
      setHerdForm({ ...herdForm, code: '', name: '', notes: '' });
    } else {
      pushToast({ type: 'error', title: 'Could not create herd', description: res.error });
    }
  };

  const handleExport = (type: 'csv' | 'xlsx') => {
    const headers = ['Ref', 'Tag ID', 'Alias', 'Species', 'Breed Label', 'Sex', 'Age/Birth', 'Herd', 'Branch', 'Location', 'Status'];
    const rows = filteredAnimals.map((a) => [
      a.refCode,
      a.tagId,
      a.nameAlias ?? '',
      a.species,
      a.breedLabel,
      a.sex,
      a.birthDate ?? a.enteredAgeLabel,
      herds.find((h) => h.id === a.herdId)?.name ?? a.herdId,
      branches.find((b) => b.id === a.branchId)?.name ?? a.branchId,
      a.locationLabel,
      a.status,
    ]);
    if (type === 'csv') exportToCSV(`LEO-GoatHerd-Animals-${todayISO()}.csv`, headers, rows);
    else exportToExcel(`LEO-GoatHerd-Animals-${todayISO()}.xlsx`, 'Animals', headers, rows);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const { headers, rows } = await parseSpreadsheetFile(file);
    setImportHeaders(headers);
    setImportPreview(rows);
    const guess = (k: RegExp) => headers.find((h) => k.test(h)) ?? '';
    setImportMap({
      tagId: guess(/tag/i),
      species: guess(/species/i),
      breedLabel: guess(/breed/i),
      sex: guess(/sex|gender/i),
      enteredAgeLabel: guess(/age/i),
    });
  };

  const handleConfirmImport = () => {
    if (!importMap.tagId) {
      pushToast({ type: 'error', title: 'Map Tag ID column first' });
      return;
    }
    const defaultBranch = activeBranchId === 'ALL' ? branches[0]?.id ?? 'BR-ERD' : activeBranchId;
    const defaultHerd = herds.find((h) => h.branchId === defaultBranch)?.id ?? herds[0]?.id ?? '';
    const mapped = importPreview
      .map((r) => {
        const tagId = (r[importMap.tagId] ?? '').trim();
        if (!tagId) return null;
        const speciesRaw = (r[importMap.species] ?? '').toLowerCase();
        const sexRaw = (r[importMap.sex] ?? '').toLowerCase();
        return {
          tagId,
          species: (speciesRaw.includes('sheep') ? 'Sheep' : 'Goat') as SpeciesType,
          breedLabel: (r[importMap.breedLabel] ?? '').trim() || 'Unspecified Label',
          sex: (sexRaw.includes('m') && !sexRaw.includes('fe') ? 'Male' : 'Female') as SexType,
          enteredAgeLabel: (r[importMap.enteredAgeLabel] ?? '').trim() || 'Entered via import',
          herdId: defaultHerd,
          branchId: defaultBranch,
          locationLabel: 'East Pen A1',
          originType: 'Opening Stock' as const,
          status: 'Active' as const,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    bulkImportAnimals(mapped);
    setImportOpen(false);
    setImportPreview([]);
  };

  const findAnimalLabel = (id?: string) => {
    if (!id) return null;
    const found = animals.find((a) => a.id === id);
    return found ? `${found.tagId} (${found.nameAlias ?? found.refCode})` : id;
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Animal & Herd Registry"
        description="Individual animal profiles, ear tags, entered parentage, and herd groups. Record only — no breed selection advice."
        actions={
          <>
            {canExport && (
              <>
                <Button variant="outline" size="sm" onClick={() => handleExport('csv')}>
                  <Download className="h-3.5 w-3.5" /> CSV
                </Button>
                <Button variant="outline" size="sm" onClick={() => handleExport('xlsx')}>
                  <Download className="h-3.5 w-3.5" /> Excel
                </Button>
              </>
            )}
            {canCreate && (
              <>
                <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
                  <Upload className="h-3.5 w-3.5" /> Import
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setHerdModalOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> New Herd
                </Button>
                <Button size="sm" onClick={openCreate}>
                  <Plus className="h-3.5 w-3.5" /> Register Animal
                </Button>
              </>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          tabs={[
            { id: 'animals', label: 'Individual Animals', count: filteredAnimals.length },
            { id: 'herds', label: 'Herd Groups', count: filteredHerds.length },
          ]}
          active={tab}
          onChange={(id) => setTab(id as 'animals' | 'herds')}
        />
        {tab === 'animals' && (
          <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`p-1.5 rounded-md cursor-pointer ${viewMode === 'table' ? 'bg-[var(--bg-muted)] text-[var(--text-primary)]' : 'text-[var(--text-muted)]'}`}
              title="Table view"
            >
              <List className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`p-1.5 rounded-md cursor-pointer ${viewMode === 'cards' ? 'bg-[var(--bg-muted)] text-[var(--text-primary)]' : 'text-[var(--text-muted)]'}`}
              title="Profile card catalogue"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {tab === 'animals' ? (
        <>
          {/* Filter Bar */}
          <Card className="p-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <div className="relative lg:col-span-2">
                <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-2.5" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search tag ID, alias, breed label, location..."
                  className="input-field pl-9"
                />
              </div>
              <select className="input-field" value={speciesFilter} onChange={(e) => setSpeciesFilter(e.target.value)}>
                <option value="ALL">All Species</option>
                <option value="Goat">Goat</option>
                <option value="Sheep">Sheep</option>
              </select>
              <select className="input-field" value={herdFilter} onChange={(e) => setHerdFilter(e.target.value)}>
                <option value="ALL">All Herds</option>
                {filteredHerds.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
              <select className="input-field" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="NON_ARCHIVED">Active &amp; Historical (No Archived)</option>
                <option value="ALL">All Statuses</option>
                <option value="Active">Active</option>
                <option value="Pregnant (Reported)">Pregnant (Reported)</option>
                <option value="Sold">Sold</option>
                <option value="Transferred">Transferred</option>
                <option value="Deceased">Deceased</option>
                <option value="Archived">Archived</option>
              </select>
            </div>
          </Card>

          {filteredAnimals.length === 0 ? (
            <EmptyState
              title="No matching animals found"
              description="Adjust your search/filters or register a new fictional animal profile."
              action={canCreate ? <Button onClick={openCreate}>Register Animal</Button> : undefined}
            />
          ) : viewMode === 'cards' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {filteredAnimals.map((a) => {
                const herd = herds.find((h) => h.id === a.herdId);
                return (
                  <Card key={a.id} className="p-4 flex flex-col hover:border-[var(--accent-olive)] transition">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono text-xs text-[var(--accent-olive)] font-semibold">{a.tagId}</div>
                        <div className="font-serif text-lg font-semibold leading-tight mt-0.5">
                          {a.nameAlias || a.refCode}
                        </div>
                      </div>
                      <Badge tone={statusTone(a.status)}>{a.status}</Badge>
                    </div>
                    <div className="mt-3 space-y-1 text-xs text-[var(--text-secondary)]">
                      <div className="flex justify-between"><span className="text-[var(--text-muted)]">Species / Label</span><span>{a.species} · {a.breedLabel}</span></div>
                      <div className="flex justify-between"><span className="text-[var(--text-muted)]">Sex / Age</span><span>{a.sex} · {a.enteredAgeLabel}</span></div>
                      <div className="flex justify-between"><span className="text-[var(--text-muted)]">Herd</span><span className="truncate max-w-[140px]">{herd?.name ?? a.herdId}</span></div>
                      <div className="flex justify-between"><span className="text-[var(--text-muted)]">Location</span><span>{a.locationLabel}</span></div>
                    </div>
                    <div className="mt-auto pt-3 flex items-center justify-end gap-1 border-t border-[var(--border-subtle)]">
                      <Button variant="ghost" size="sm" onClick={() => setSelectedAnimal(a)}>
                        <Eye className="h-3.5 w-3.5" /> Profile
                      </Button>
                      {canEdit && (
                        <Button variant="ghost" size="icon" onClick={() => openEdit(a)} title="Edit">
                          <Edit2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          ) : (
            <Card className="p-0 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-[var(--bg-muted)]/70 border-b border-[var(--border-subtle)] text-left text-xs uppercase tracking-wide text-[var(--text-muted)]">
                    <tr>
                      <th className="px-4 py-3">Tag / Ref</th>
                      <th className="px-4 py-3">Species / Breed Label</th>
                      <th className="px-4 py-3">Sex</th>
                      <th className="px-4 py-3">Age / Birth</th>
                      <th className="px-4 py-3">Herd &amp; Location</th>
                      <th className="px-4 py-3">Parents</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {filteredAnimals.map((a) => {
                      const herd = herds.find((h) => h.id === a.herdId);
                      return (
                        <tr key={a.id} className="hover:bg-[var(--bg-muted)]/35 transition">
                          <td className="px-4 py-3">
                            <button type="button" onClick={() => setSelectedAnimal(a)} className="text-left cursor-pointer group">
                              <div className="font-mono text-xs font-semibold text-[var(--accent-olive)] group-hover:underline">
                                {a.tagId}
                              </div>
                              <div className="text-xs text-[var(--text-muted)]">
                                {a.nameAlias ? `${a.nameAlias} · ` : ''}{a.refCode}
                              </div>
                            </button>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-xs">{a.breedLabel}</div>
                            <div className="text-[11px] text-[var(--text-muted)]">{a.species}</div>
                          </td>
                          <td className="px-4 py-3 text-xs">{a.sex}</td>
                          <td className="px-4 py-3 text-xs">
                            <div>{a.enteredAgeLabel}</div>
                            {a.birthDate && <div className="text-[11px] text-[var(--text-muted)] font-mono">{formatDate(a.birthDate, settings.dateFormat)}</div>}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <div>{herd?.name ?? a.herdId}</div>
                            <div className="text-[11px] text-[var(--text-muted)]">{a.locationLabel}</div>
                          </td>
                          <td className="px-4 py-3 text-[11px] text-[var(--text-muted)]">
                            {a.sireId || a.damId ? (
                              <span>
                                S: {findAnimalLabel(a.sireId) ?? '—'}<br />
                                D: {findAnimalLabel(a.damId) ?? '—'}
                              </span>
                            ) : (
                              a.parentRefText || '—'
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <Badge tone={statusTone(a.status)}>{a.status}</Badge>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-1">
                              <Button variant="ghost" size="icon" onClick={() => setSelectedAnimal(a)} title="View profile">
                                <Eye className="h-3.5 w-3.5" />
                              </Button>
                              {canEdit && (
                                <Button variant="ghost" size="icon" onClick={() => openEdit(a)} title="Edit">
                                  <Edit2 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                              {canCreate && (
                                <Button variant="ghost" size="icon" onClick={() => handleDuplicate(a)} title="Duplicate">
                                  <Copy className="h-3.5 w-3.5" />
                                </Button>
                              )}
                              {canArchive && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => archiveAnimal(a.id, a.status === 'Archived')}
                                  title={a.status === 'Archived' ? 'Restore' : 'Archive'}
                                >
                                  {a.status === 'Archived' ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredHerds.map((h) => {
            const count = animals.filter((a) => a.herdId === h.id && (a.status === 'Active' || a.status === 'Pregnant (Reported)')).length;
            const pct = h.targetCapacity > 0 ? Math.min(100, Math.round((count / h.targetCapacity) * 100)) : 0;
            const branch = branches.find((b) => b.id === h.branchId);
            return (
              <Card key={h.id} className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-xs text-[var(--accent-tan)] font-semibold">{h.code}</div>
                    <h3 className="font-serif text-lg font-semibold">{h.name}</h3>
                    <p className="text-xs text-[var(--text-muted)]">{branch?.name} · {h.locationLabel}</p>
                  </div>
                  <Badge tone={statusTone(h.status)}>{h.status}</Badge>
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-[var(--text-muted)]">Occupancy</span>
                    <span className="font-mono font-medium">{count} / {h.targetCapacity} ({pct}%)</span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--bg-muted)] overflow-hidden">
                    <div className="h-full bg-[var(--accent-olive)] rounded-full transition-all" style={{ width: `${pct}%` }} />
                  </div>
                </div>
                <div className="text-xs text-[var(--text-secondary)] flex justify-between pt-2 border-t border-[var(--border-subtle)]">
                  <span>Group: {h.speciesGroup}</span>
                  <span>Supervisor: {h.supervisorAlias}</span>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Animal Profile Detail Drawer */}
      <Drawer
        open={!!selectedAnimal}
        onClose={() => setSelectedAnimal(null)}
        title={selectedAnimal ? `${selectedAnimal.tagId}${selectedAnimal.nameAlias ? ` · ${selectedAnimal.nameAlias}` : ''}` : ''}
        subtitle={selectedAnimal ? `${selectedAnimal.refCode} · ${selectedAnimal.species} · ${selectedAnimal.breedLabel}` : ''}
      >
        {selectedAnimal && (() => {
          const anmCare = careRecords.filter((c) => c.animalId === selectedAnimal.id);
          const anmBreed = breedingRecords.filter((b) => b.damId === selectedAnimal.id || b.sireId === selectedAnimal.id || b.newbornIds.includes(selectedAnimal.id));
          const anmSales = salesTransfers.filter((s) => s.animalIds.includes(selectedAnimal.id));
          const offspring = animals.filter((a) => a.damId === selectedAnimal.id || a.sireId === selectedAnimal.id);
          return (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={statusTone(selectedAnimal.status)}>{selectedAnimal.status}</Badge>
                <Badge tone="tan">{selectedAnimal.originType}</Badge>
                {selectedAnimal.weightKgEntered !== undefined && (
                  <Badge tone="neutral">{selectedAnimal.weightKgEntered} kg (entered)</Badge>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)]/35 p-3.5">
                <div><span className="text-[var(--text-muted)] block">Herd</span><strong>{herds.find((h) => h.id === selectedAnimal.herdId)?.name ?? selectedAnimal.herdId}</strong></div>
                <div><span className="text-[var(--text-muted)] block">Branch</span><strong>{branches.find((b) => b.id === selectedAnimal.branchId)?.name ?? selectedAnimal.branchId}</strong></div>
                <div><span className="text-[var(--text-muted)] block">Location</span><strong>{selectedAnimal.locationLabel}</strong></div>
                <div><span className="text-[var(--text-muted)] block">Age / Birth Date</span><strong>{selectedAnimal.enteredAgeLabel} {selectedAnimal.birthDate ? `(${formatDate(selectedAnimal.birthDate, settings.dateFormat)})` : ''}</strong></div>
                <div><span className="text-[var(--text-muted)] block">Sex</span><strong>{selectedAnimal.sex}</strong></div>
                <div><span className="text-[var(--text-muted)] block">Acquisition Cost</span><strong>{selectedAnimal.acquisitionCost ? formatINR(selectedAnimal.acquisitionCost, settings.currencySymbol) : '—'}</strong></div>
              </div>

              {/* Lineage */}
              <div>
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)] mb-2">
                  <GitBranch className="h-3.5 w-3.5" /> Recorded Lineage
                </h3>
                <div className="text-xs space-y-1.5 rounded-lg border border-[var(--border-subtle)] p-3">
                  <div><strong>Sire:</strong> {findAnimalLabel(selectedAnimal.sireId) ?? (selectedAnimal.parentRefText || 'Not recorded')}</div>
                  <div><strong>Dam:</strong> {findAnimalLabel(selectedAnimal.damId) ?? 'Not recorded'}</div>
                  <div><strong>Offspring ({offspring.length}):</strong> {offspring.length > 0 ? offspring.map((o) => o.tagId).join(', ') : 'None linked'}</div>
                </div>
              </div>

              {/* Care Logs */}
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)] mb-2">
                  Care &amp; Vaccination Logs ({anmCare.length})
                </h3>
                {anmCare.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">No care records entered yet.</p>
                ) : (
                  <div className="space-y-2">
                    {anmCare.map((c) => (
                      <div key={c.id} className="rounded-lg border border-[var(--border-subtle)] p-2.5 text-xs">
                        <div className="flex justify-between">
                          <strong>{c.careLabel}</strong>
                          <Badge tone={statusTone(c.reviewStatus)}>{c.reviewStatus}</Badge>
                        </div>
                        <div className="text-[var(--text-muted)] mt-0.5">{c.eventDate} · {c.providerAlias}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Breeding Events */}
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)] mb-2">
                  Breeding &amp; Birth History ({anmBreed.length})
                </h3>
                {anmBreed.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">No breeding events linked.</p>
                ) : (
                  <div className="space-y-2">
                    {anmBreed.map((b) => (
                      <div key={b.id} className="rounded-lg border border-[var(--border-subtle)] p-2.5 text-xs flex justify-between">
                        <div>
                          <strong>{b.refCode} · {b.outcome}</strong>
                          <div className="text-[var(--text-muted)]">{b.eventDate}</div>
                        </div>
                        <Badge tone={statusTone(b.status)}>{b.status}</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Movements */}
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)] mb-2">
                  Sales &amp; Transfer History ({anmSales.length})
                </h3>
                {anmSales.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">No movements recorded.</p>
                ) : (
                  <div className="space-y-2">
                    {anmSales.map((s) => (
                      <div key={s.id} className="rounded-lg border border-[var(--border-subtle)] p-2.5 text-xs flex justify-between">
                        <div>
                          <strong>{s.refCode} · {s.movementType}</strong>
                          <div className="text-[var(--text-muted)]">{s.buyerAlias} · {s.movementDate}</div>
                        </div>
                        <Badge tone={statusTone(s.status)}>{s.status}</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {selectedAnimal.notes && (
                <div className="rounded-lg bg-[var(--bg-muted)]/50 p-3 text-xs text-[var(--text-secondary)]">
                  <strong>Notes:</strong> {selectedAnimal.notes}
                </div>
              )}
            </div>
          );
        })()}
      </Drawer>

      {/* Create/Edit Animal Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Animal · ${editing.tagId}` : 'Register Animal Profile'}
        subtitle="Manual record entry only. No automatic breed selection or health recommendations."
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-lg bg-[var(--status-danger-soft)] text-[var(--status-danger)] px-3 py-2 text-xs font-medium">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Animal ID / Ear Tag" required>
              <input className="input-field font-mono" value={form.tagId} onChange={(e) => setForm({ ...form, tagId: e.target.value })} placeholder="e.g., TN-ERD-120" required />
            </FormField>
            <FormField label="Name / Alias (optional)">
              <input className="input-field" value={form.nameAlias} onChange={(e) => setForm({ ...form, nameAlias: e.target.value })} placeholder="e.g., Sundari" />
            </FormField>
            <FormField label="Species" required>
              <select className="input-field" value={form.species} onChange={(e) => setForm({ ...form, species: e.target.value as SpeciesType })}>
                <option value="Goat">Goat</option>
                <option value="Sheep">Sheep</option>
              </select>
            </FormField>
            <FormField label="Breed Label (entered)" required>
              <input list="breed-labels-list" className="input-field" value={form.breedLabel} onChange={(e) => setForm({ ...form, breedLabel: e.target.value })} required />
              <datalist id="breed-labels-list">
                {settings.breedLabels.map((b) => <option key={b} value={b} />)}
              </datalist>
            </FormField>
            <FormField label="Sex" required>
              <select className="input-field" value={form.sex} onChange={(e) => setForm({ ...form, sex: e.target.value as SexType })}>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
              </select>
            </FormField>
            <FormField label="Entered Age Label" required>
              <input className="input-field" value={form.enteredAgeLabel} onChange={(e) => setForm({ ...form, enteredAgeLabel: e.target.value })} placeholder="e.g., 14 months" required />
            </FormField>
            <FormField label="Birth Date (if known)">
              <input type="date" className="input-field" value={form.birthDate} onChange={(e) => setForm({ ...form, birthDate: e.target.value })} />
            </FormField>
            <FormField label="Recorded Weight (kg)">
              <input type="number" step="0.1" min="0" className="input-field" value={form.weightKgEntered} onChange={(e) => setForm({ ...form, weightKgEntered: e.target.value })} />
            </FormField>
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
            <FormField label="Location / Pen" required>
              <input list="loc-labels-list" className="input-field" value={form.locationLabel} onChange={(e) => setForm({ ...form, locationLabel: e.target.value })} required />
              <datalist id="loc-labels-list">
                {settings.locationLabels.map((l) => <option key={l} value={l} />)}
              </datalist>
            </FormField>
            <FormField label="Status" required>
              <select className="input-field" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as AnimalStatus })}>
                <option value="Active">Active</option>
                <option value="Pregnant (Reported)">Pregnant (Reported)</option>
                <option value="Sold">Sold</option>
                <option value="Transferred">Transferred</option>
                <option value="Deceased">Deceased</option>
                <option value="Archived">Archived</option>
              </select>
            </FormField>
            <FormField label="Sire ID (Parent - Male)">
              <select className="input-field" value={form.sireId} onChange={(e) => setForm({ ...form, sireId: e.target.value })}>
                <option value="">None / Unknown</option>
                {animals.filter((a) => a.sex === 'Male' && a.id !== editing?.id).map((a) => (
                  <option key={a.id} value={a.id}>{a.tagId} · {a.nameAlias ?? a.refCode}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Dam ID (Parent - Female)">
              <select className="input-field" value={form.damId} onChange={(e) => setForm({ ...form, damId: e.target.value })}>
                <option value="">None / Unknown</option>
                {animals.filter((a) => a.sex === 'Female' && a.id !== editing?.id).map((a) => (
                  <option key={a.id} value={a.id}>{a.tagId} · {a.nameAlias ?? a.refCode}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Origin Type">
              <select className="input-field" value={form.originType} onChange={(e) => setForm({ ...form, originType: e.target.value as Animal['originType'] })}>
                <option value="Purchased">Purchased</option>
                <option value="Born on Farm">Born on Farm</option>
                <option value="Transferred In">Transferred In</option>
                <option value="Opening Stock">Opening Stock</option>
              </select>
            </FormField>
            <FormField label={`Acquisition Cost (${settings.currencySymbol})`}>
              <input type="number" min="0" step="1" className="input-field" value={form.acquisitionCost} onChange={(e) => setForm({ ...form, acquisitionCost: e.target.value })} />
            </FormField>
          </div>
          <FormField label="Notes">
            <textarea rows={2} className="input-field" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </FormField>
          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">{editing ? 'Save Changes' : 'Register Animal'}</Button>
          </div>
        </form>
      </Modal>

      {/* New Herd Modal */}
      <Modal open={herdModalOpen} onClose={() => setHerdModalOpen(false)} title="Create Herd Group" size="md">
        <form onSubmit={handleCreateHerd} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Herd Code" required>
              <input className="input-field font-mono" value={herdForm.code} onChange={(e) => setHerdForm({ ...herdForm, code: e.target.value })} placeholder="e.g., H-ERD-NEW" required />
            </FormField>
            <FormField label="Herd Name" required>
              <input className="input-field" value={herdForm.name} onChange={(e) => setHerdForm({ ...herdForm, name: e.target.value })} placeholder="e.g., Erode Weaner Group" required />
            </FormField>
            <FormField label="Branch">
              <select className="input-field" value={herdForm.branchId} onChange={(e) => setHerdForm({ ...herdForm, branchId: e.target.value })}>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </FormField>
            <FormField label="Species Group">
              <select className="input-field" value={herdForm.speciesGroup} onChange={(e) => setHerdForm({ ...herdForm, speciesGroup: e.target.value as Herd['speciesGroup'] })}>
                <option value="Goat">Goat</option>
                <option value="Sheep">Sheep</option>
                <option value="Mixed">Mixed</option>
              </select>
            </FormField>
            <FormField label="Location">
              <input className="input-field" value={herdForm.locationLabel} onChange={(e) => setHerdForm({ ...herdForm, locationLabel: e.target.value })} />
            </FormField>
            <FormField label="Target Capacity">
              <input type="number" min="1" className="input-field" value={herdForm.targetCapacity} onChange={(e) => setHerdForm({ ...herdForm, targetCapacity: Number(e.target.value) })} />
            </FormField>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setHerdModalOpen(false)}>Cancel</Button>
            <Button type="submit">Create Herd</Button>
          </div>
        </form>
      </Modal>

      {/* CSV/Excel Import Modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Animals (CSV / Excel)"
        subtitle="Upload a .csv or .xlsx file, map columns, preview rows, and skip duplicate tag IDs safely."
        size="lg"
      >
        <div className="space-y-4">
          <input type="file" accept=".csv,.xlsx,.xls" onChange={handleImportFile} className="input-field" />
          {importHeaders.length > 0 && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {(['tagId', 'species', 'breedLabel', 'sex', 'enteredAgeLabel'] as const).map((field) => (
                  <FormField key={field} label={field} required={field === 'tagId'}>
                    <select
                      className="input-field"
                      value={importMap[field]}
                      onChange={(e) => setImportMap({ ...importMap, [field]: e.target.value })}
                    >
                      <option value="">-- Skip --</option>
                      {importHeaders.map((h) => <option key={h} value={h}>{h}</option>)}
                    </select>
                  </FormField>
                ))}
              </div>
              <div className="max-h-48 overflow-auto rounded-lg border border-[var(--border-subtle)]">
                <table className="w-full text-xs">
                  <thead className="bg-[var(--bg-muted)]">
                    <tr>{importHeaders.map((h) => <th key={h} className="px-2 py-1.5 text-left">{h}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {importPreview.slice(0, 6).map((row, idx) => (
                      <tr key={idx}>{importHeaders.map((h) => <td key={h} className="px-2 py-1.5">{row[h]}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex justify-between items-center pt-2">
                <span className="text-xs text-[var(--text-muted)]">{importPreview.length} row(s) detected. Duplicate tag IDs will be skipped.</span>
                <Button onClick={handleConfirmImport}>Import Valid Rows</Button>
              </div>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
};
