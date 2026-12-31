import React, { useMemo, useState } from 'react';
import { Plus, Search, Download, Ban } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { hasPermission } from '@/lib/permissions';
import type { CostCategory } from '@/types/domain';
import { exportToCSV, exportToExcel } from '@/lib/exporters';
import { currentPeriod, formatDate, formatINR, roundMoney, todayISO } from '@/lib/utils';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FormField,
  Modal,
  PageHeader,
  StatCard,
  Tabs,
  statusTone,
} from '@/components/ui/Primitives';

const COST_CATEGORIES: CostCategory[] = [
  'Feed Purchase',
  'Labour',
  'Shed & Maintenance',
  'Transport',
  'Utilities',
  'Care / Service Fee',
  'Animal Purchase',
  'Sale Receipt',
  'Other',
];

export const CostsPage: React.FC = () => {
  const {
    costEntries,
    animals,
    herds,
    branches,
    salesTransfers,
    activeBranchId,
    activeRole,
    settings,
    addCostEntry,
    voidCostEntry,
  } = useAppStore();

  const canCreate = hasPermission(activeRole, 'costs', 'create');
  const canEdit = hasPermission(activeRole, 'costs', 'edit');
  const canExport = hasPermission(activeRole, 'costs', 'export');

  const [tab, setTab] = useState<'ledger' | 'rollforward'>('ledger');
  const [search, setSearch] = useState('');
  const [dirFilter, setDirFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    branchId: activeBranchId === 'ALL' ? branches[0]?.id ?? 'BR-ERD' : activeBranchId,
    herdId: '',
    period: currentPeriod(),
    entryDate: todayISO(),
    direction: 'Expense' as 'Expense' | 'Receipt',
    category: 'Labour' as CostCategory,
    description: '',
    feedCostComponent: 0,
    labourComponent: 0,
    otherComponent: 0,
    paidAmount: 0,
    partyAlias: '',
    notes: '',
  });

  const inBranch = (bId: string) => activeBranchId === 'ALL' || bId === activeBranchId;
  const sym = settings.currencySymbol;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return costEntries.filter((c) => {
      if (!inBranch(c.branchId)) return false;
      if (dirFilter !== 'ALL' && c.direction !== dirFilter) return false;
      if (q) {
        const hit =
          c.refCode.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q) ||
          c.partyAlias.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [costEntries, activeBranchId, dirFilter, search]);

  const totals = useMemo(() => {
    const active = filtered.filter((c) => c.status !== 'Voided');
    const exp = active.filter((c) => c.direction === 'Expense').reduce((s, c) => s + c.amount, 0);
    const rec = active.filter((c) => c.direction === 'Receipt').reduce((s, c) => s + c.amount, 0);
    const feedTotal = active.filter((c) => c.direction === 'Expense').reduce((s, c) => s + c.feedCostComponent, 0);
    const labourTotal = active.filter((c) => c.direction === 'Expense').reduce((s, c) => s + c.labourComponent, 0);
    const unpaid = active.reduce((s, c) => s + Math.max(0, c.amount - c.paidAmount), 0);
    return { exp, rec, feedTotal, labourTotal, unpaid, net: rec - exp };
  }, [filtered]);

  // Population Roll-Forward derived strictly from actual records
  const rollForward = useMemo(() => {
    const scHerds = herds.filter((h) => inBranch(h.branchId) && h.status !== 'Archived');
    return scHerds.map((h) => {
      const herdAnimals = animals.filter((a) => a.herdId === h.id && a.status !== 'Archived');
      const births = herdAnimals.filter((a) => a.originType === 'Born on Farm').length;
      const purchasedOrIn = herdAnimals.filter((a) => a.originType === 'Purchased' || a.originType === 'Transferred In').length;
      const opening = herdAnimals.filter((a) => a.originType === 'Opening Stock').length;
      const sold = herdAnimals.filter((a) => a.status === 'Sold').length;
      const deceased = herdAnimals.filter((a) => a.status === 'Deceased').length;
      const closingActive = herdAnimals.filter((a) => a.status === 'Active' || a.status === 'Pregnant (Reported)').length;
      const expectedClosing = opening + purchasedOrIn + births - sold - deceased;
      return {
        herd: h,
        opening,
        purchasedOrIn,
        births,
        sold,
        deceased,
        closingActive,
        reconciled: expectedClosing === closingActive,
        expectedClosing,
      };
    });
  }, [herds, animals, salesTransfers, activeBranchId]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addCostEntry({
      branchId: form.branchId,
      herdId: form.herdId || undefined,
      period: form.period,
      entryDate: form.entryDate,
      direction: form.direction,
      category: form.category,
      description: form.description,
      feedCostComponent: Number(form.feedCostComponent),
      labourComponent: Number(form.labourComponent),
      otherComponent: Number(form.otherComponent),
      paidAmount: Number(form.paidAmount),
      partyAlias: form.partyAlias,
      status: 'Posted',
      notes: form.notes || undefined,
    });
    if (res.ok) {
      setModalOpen(false);
      setForm({ ...form, description: '', feedCostComponent: 0, labourComponent: 0, otherComponent: 0, paidAmount: 0, partyAlias: '', notes: '' });
    }
  };

  const handleExport = (type: 'csv' | 'xlsx') => {
    const headers = ['Ref', 'Date', 'Period', 'Direction', 'Category', 'Description', 'Feed Cost', 'Labour', 'Other', 'Total', 'Paid', 'Balance', 'Party', 'Status'];
    const rows = filtered.map((c) => [
      c.refCode,
      c.entryDate,
      c.period,
      c.direction,
      c.category,
      c.description,
      c.feedCostComponent,
      c.labourComponent,
      c.otherComponent,
      c.amount,
      c.paidAmount,
      Math.max(0, roundMoney(c.amount - c.paidAmount)),
      c.partyAlias,
      c.status,
    ]);
    if (type === 'csv') exportToCSV(`LEO-GoatHerd-Costs-${todayISO()}.csv`, headers, rows);
    else exportToExcel(`LEO-GoatHerd-Costs-${todayISO()}.xlsx`, 'Costs Ledger', headers, rows);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Costs & Ledger"
        description="Track feed costs, labour, sale receipts, balances, and herd population roll-forward reconciliation."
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
              <Button size="sm" onClick={() => setModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> Add Ledger Entry
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Total Expenses" value={formatINR(totals.exp, sym)} subtext={`Feed: ${formatINR(totals.feedTotal, sym)} · Labour: ${formatINR(totals.labourTotal, sym)}`} tone="warning" />
        <StatCard label="Sale Receipts" value={formatINR(totals.rec, sym)} subtext="Posted receipt entries" tone="success" />
        <StatCard label="Net Recorded" value={formatINR(totals.net, sym)} subtext="Receipts − Expenses" tone={totals.net >= 0 ? 'olive' : 'danger'} />
        <StatCard label="Unpaid Balances" value={formatINR(totals.unpaid, sym)} subtext="Across expenses & receipts" tone="tan" />
      </div>

      <Tabs
        tabs={[
          { id: 'ledger', label: 'Cost & Receipt Ledger', count: filtered.length },
          { id: 'rollforward', label: 'Population Roll-Forward', count: rollForward.length },
        ]}
        active={tab}
        onChange={(id) => setTab(id as 'ledger' | 'rollforward')}
      />

      {tab === 'ledger' ? (
        <>
          <Card className="p-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="relative sm:col-span-2">
                <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-2.5" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search ref, description, category, party..."
                  className="input-field pl-9"
                />
              </div>
              <select className="input-field" value={dirFilter} onChange={(e) => setDirFilter(e.target.value)}>
                <option value="ALL">All Directions</option>
                <option value="Expense">Expenses Only</option>
                <option value="Receipt">Receipts Only</option>
              </select>
            </div>
          </Card>

          {filtered.length === 0 ? (
            <EmptyState title="No ledger entries found" description="Add an expense or sale receipt to get started." />
          ) : (
            <Card className="p-0 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-[var(--bg-muted)]/70 border-b border-[var(--border-subtle)] text-left text-xs uppercase tracking-wide text-[var(--text-muted)]">
                    <tr>
                      <th className="px-4 py-3">Ref / Period</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Description / Party</th>
                      <th className="px-4 py-3">Feed / Labour</th>
                      <th className="px-4 py-3">Total &amp; Balance</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {filtered.map((c) => {
                      const bal = Math.max(0, roundMoney(c.amount - c.paidAmount));
                      return (
                        <tr key={c.id} className="hover:bg-[var(--bg-muted)]/35">
                          <td className="px-4 py-3">
                            <div className="font-mono text-xs font-semibold text-[var(--accent-olive)]">{c.refCode}</div>
                            <div className="text-[11px] text-[var(--text-muted)] font-mono">{c.period} · {formatDate(c.entryDate, settings.dateFormat)}</div>
                          </td>
                          <td className="px-4 py-3">
                            <Badge tone={c.direction === 'Receipt' ? 'success' : 'warning'}>{c.category}</Badge>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <div className="font-medium">{c.description}</div>
                            <div className="text-[11px] text-[var(--text-muted)]">{c.partyAlias}</div>
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-[var(--text-muted)]">
                            F: {formatINR(c.feedCostComponent, sym)}<br />
                            L: {formatINR(c.labourComponent, sym)}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs">
                            <div className="font-semibold">{formatINR(c.amount, sym)}</div>
                            <div className="text-[11px] text-[var(--text-muted)]">
                              Paid: {formatINR(c.paidAmount, sym)}{bal > 0 ? ` · Bal: ${formatINR(bal, sym)}` : ''}
                            </div>
                          </td>
                          <td className="px-4 py-3"><Badge tone={statusTone(c.status)}>{c.status}</Badge></td>
                          <td className="px-4 py-3 text-right">
                            {canEdit && c.status !== 'Voided' && (
                              <Button variant="ghost" size="icon" onClick={() => voidCostEntry(c.id, 'Manual void')} title="Void entry">
                                <Ban className="h-3.5 w-3.5 text-[var(--status-danger)]" />
                              </Button>
                            )}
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
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[var(--bg-muted)]/70 border-b border-[var(--border-subtle)] text-left text-xs uppercase tracking-wide text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3">Herd Group</th>
                  <th className="px-4 py-3 text-right">Opening</th>
                  <th className="px-4 py-3 text-right">Purchased / In</th>
                  <th className="px-4 py-3 text-right">Births</th>
                  <th className="px-4 py-3 text-right">Sold</th>
                  <th className="px-4 py-3 text-right">Deaths</th>
                  <th className="px-4 py-3 text-right">Closing Active</th>
                  <th className="px-4 py-3 text-center">Check</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] font-mono text-xs">
                {rollForward.map((r) => (
                  <tr key={r.herd.id} className="hover:bg-[var(--bg-muted)]/35">
                    <td className="px-4 py-3 font-sans">
                      <div className="font-semibold">{r.herd.name}</div>
                      <div className="text-[11px] text-[var(--text-muted)] font-mono">{r.herd.code}</div>
                    </td>
                    <td className="px-4 py-3 text-right">{r.opening}</td>
                    <td className="px-4 py-3 text-right">{r.purchasedOrIn}</td>
                    <td className="px-4 py-3 text-right text-[var(--status-success)]">+{r.births}</td>
                    <td className="px-4 py-3 text-right text-[var(--status-info)]">−{r.sold}</td>
                    <td className="px-4 py-3 text-right text-[var(--status-danger)]">−{r.deceased}</td>
                    <td className="px-4 py-3 text-right font-bold">{r.closingActive}</td>
                    <td className="px-4 py-3 text-center">
                      <Badge tone={r.reconciled ? 'success' : 'warning'}>
                        {r.reconciled ? 'Balanced' : `Diff (${r.expectedClosing})`}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Cost or Receipt Entry" size="md">
        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Direction" required>
              <select className="input-field" value={form.direction} onChange={(e) => setForm({ ...form, direction: e.target.value as 'Expense' | 'Receipt' })}>
                <option value="Expense">Expense</option>
                <option value="Receipt">Receipt</option>
              </select>
            </FormField>
            <FormField label="Category" required>
              <select className="input-field" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as CostCategory })}>
                {COST_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </FormField>
            <FormField label="Date" required>
              <input type="date" className="input-field" value={form.entryDate} onChange={(e) => setForm({ ...form, entryDate: e.target.value, period: e.target.value.slice(0, 7) })} required />
            </FormField>
            <FormField label="Period (YYYY-MM)" required>
              <input className="input-field font-mono" value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })} required />
            </FormField>
            <FormField label="Branch">
              <select className="input-field" value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </FormField>
            <FormField label="Herd (optional)">
              <select className="input-field" value={form.herdId} onChange={(e) => setForm({ ...form, herdId: e.target.value })}>
                <option value="">General Farm</option>
                {herds.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
              </select>
            </FormField>
            <FormField label="Description" required className="sm:col-span-2">
              <input className="input-field" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required />
            </FormField>
            <FormField label="Party / Vendor Alias" required className="sm:col-span-2">
              <input className="input-field" value={form.partyAlias} onChange={(e) => setForm({ ...form, partyAlias: e.target.value })} required />
            </FormField>
            <FormField label={`Feed Cost (${sym})`}>
              <input type="number" min="0" className="input-field" value={form.feedCostComponent} onChange={(e) => setForm({ ...form, feedCostComponent: Number(e.target.value) })} />
            </FormField>
            <FormField label={`Labour Cost (${sym})`}>
              <input type="number" min="0" className="input-field" value={form.labourComponent} onChange={(e) => setForm({ ...form, labourComponent: Number(e.target.value) })} />
            </FormField>
            <FormField label={`Other Amount (${sym})`}>
              <input type="number" min="0" className="input-field" value={form.otherComponent} onChange={(e) => setForm({ ...form, otherComponent: Number(e.target.value) })} />
            </FormField>
            <FormField label={`Paid Amount (${sym})`}>
              <input type="number" min="0" className="input-field" value={form.paidAmount} onChange={(e) => setForm({ ...form, paidAmount: Number(e.target.value) })} />
            </FormField>
          </div>
          <div className="flex justify-between items-center pt-2 border-t border-[var(--border-subtle)]">
            <span className="text-xs font-mono font-semibold">
              Total: {formatINR(Number(form.feedCostComponent) + Number(form.labourComponent) + Number(form.otherComponent), sym)}
            </span>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button type="submit">Save Entry</Button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
};
