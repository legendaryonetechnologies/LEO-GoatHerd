import React, { useMemo, useState } from 'react';
import { Plus, Search, ArrowDownToLine, ArrowUpFromLine, Undo2, Download } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { hasPermission } from '@/lib/permissions';
import type { FeedItem, FeedUnit } from '@/types/domain';
import { exportToCSV } from '@/lib/exporters';
import { formatDate, formatINR, todayISO } from '@/lib/utils';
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

export const FeedPage: React.FC = () => {
  const {
    feedItems,
    feedTransactions,
    herds,
    branches,
    activeBranchId,
    activeRole,
    settings,
    addFeedItem,
    postFeedTransaction,
    reverseFeedTransaction,
  } = useAppStore();

  const canCreate = hasPermission(activeRole, 'feed', 'create');
  const canReview = hasPermission(activeRole, 'feed', 'review');
  const canExport = hasPermission(activeRole, 'feed', 'export');

  const [tab, setTab] = useState<'inventory' | 'ledger'>('inventory');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [skuModalOpen, setSkuModalOpen] = useState(false);
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txError, setTxError] = useState('');
  const [skuError, setSkuError] = useState('');

  const [skuForm, setSkuForm] = useState({
    sku: '',
    name: '',
    category: 'Dry Fodder' as FeedItem['category'],
    branchId: activeBranchId === 'ALL' ? branches[0]?.id ?? 'BR-ERD' : activeBranchId,
    receivedLot: '',
    unit: 'bag (50 kg)' as FeedUnit,
    currentStock: 0,
    reorderLevel: 5,
    unitCost: 0,
    supplierAlias: '',
    expiryDate: '',
    notes: '',
  });

  const [txForm, setTxForm] = useState({
    feedItemId: '',
    txType: 'Issue' as 'Receive' | 'Issue' | 'Adjustment',
    quantity: 1,
    herdId: '',
    txDate: todayISO(),
    referenceLot: '',
    unitCostSnapshot: '',
    notes: '',
    createCostEntry: true,
  });

  const inBranch = (bId: string) => activeBranchId === 'ALL' || bId === activeBranchId;
  const sym = settings.currencySymbol;

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return feedItems.filter((f) => {
      if (!inBranch(f.branchId)) return false;
      if (statusFilter !== 'ALL' && f.status !== statusFilter) return false;
      if (q) {
        const hit =
          f.sku.toLowerCase().includes(q) ||
          f.name.toLowerCase().includes(q) ||
          f.receivedLot.toLowerCase().includes(q) ||
          f.supplierAlias.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [feedItems, activeBranchId, statusFilter, search]);

  const filteredTx = useMemo(() => {
    const q = search.trim().toLowerCase();
    return feedTransactions.filter((t) => {
      if (!inBranch(t.branchId)) return false;
      if (q) {
        const item = feedItems.find((f) => f.id === t.feedItemId);
        const hit =
          t.refCode.toLowerCase().includes(q) ||
          t.referenceLot.toLowerCase().includes(q) ||
          (item?.sku ?? '').toLowerCase().includes(q) ||
          (item?.name ?? '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [feedTransactions, feedItems, activeBranchId, search]);

  const openTx = (item?: FeedItem, type: 'Receive' | 'Issue' = 'Issue') => {
    const target = item ?? feedItems[0];
    setTxForm({
      feedItemId: target?.id ?? '',
      txType: type,
      quantity: 1,
      herdId: herds.find((h) => h.branchId === target?.branchId)?.id ?? '',
      txDate: todayISO(),
      referenceLot: target?.receivedLot ?? '',
      unitCostSnapshot: target ? String(target.unitCost) : '',
      notes: '',
      createCostEntry: type === 'Receive',
    });
    setTxError('');
    setTxModalOpen(true);
  };

  const handleSaveSku = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addFeedItem({
      ...skuForm,
      currentStock: Number(skuForm.currentStock),
      reorderLevel: Number(skuForm.reorderLevel),
      unitCost: Number(skuForm.unitCost),
      expiryDate: skuForm.expiryDate || undefined,
      notes: skuForm.notes || undefined,
    });
    if (!res.ok) {
      setSkuError(res.error ?? 'Could not add SKU.');
      return;
    }
    setSkuModalOpen(false);
    setSkuError('');
  };

  const handlePostTx = (e: React.FormEvent) => {
    e.preventDefault();
    const res = postFeedTransaction({
      feedItemId: txForm.feedItemId,
      txType: txForm.txType,
      quantity: Number(txForm.quantity),
      herdId: txForm.herdId || undefined,
      txDate: txForm.txDate,
      referenceLot: txForm.referenceLot,
      unitCostSnapshot: txForm.unitCostSnapshot === '' ? undefined : Number(txForm.unitCostSnapshot),
      notes: txForm.notes || undefined,
      createCostEntry: txForm.createCostEntry,
    });
    if (!res.ok) {
      setTxError(res.error ?? 'Could not post transaction.');
      return;
    }
    setTxModalOpen(false);
  };

  const handleExport = () => {
    exportToCSV(
      `LEO-GoatHerd-Feed-${todayISO()}.csv`,
      ['SKU', 'Name', 'Category', 'Lot', 'Unit', 'Current Stock', 'Reorder Level', 'Unit Cost', 'Expiry', 'Status'],
      filteredItems.map((f) => [
        f.sku,
        f.name,
        f.category,
        f.receivedLot,
        f.unit,
        f.currentStock,
        f.reorderLevel,
        f.unitCost,
        f.expiryDate ?? '',
        f.status,
      ])
    );
  };

  const selectedTxItem = feedItems.find((f) => f.id === txForm.feedItemId);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Feed & Supplies"
        description="Manual stock tracking, lot receipts, herd feed issues, and reconciliation ledger. Prevents negative stock."
        actions={
          <>
            {canExport && (
              <Button variant="outline" size="sm" onClick={handleExport}>
                <Download className="h-3.5 w-3.5" /> CSV
              </Button>
            )}
            {canCreate && (
              <>
                <Button variant="secondary" size="sm" onClick={() => openTx(undefined, 'Receive')}>
                  <ArrowDownToLine className="h-3.5 w-3.5" /> Receive Lot
                </Button>
                <Button variant="tan" size="sm" onClick={() => openTx(undefined, 'Issue')}>
                  <ArrowUpFromLine className="h-3.5 w-3.5" /> Issue Feed
                </Button>
                <Button size="sm" onClick={() => { setSkuError(''); setSkuModalOpen(true); }}>
                  <Plus className="h-3.5 w-3.5" /> Add SKU
                </Button>
              </>
            )}
          </>
        }
      />

      <Tabs
        tabs={[
          { id: 'inventory', label: 'Stock Inventory', count: filteredItems.length },
          { id: 'ledger', label: 'Movement Ledger', count: filteredTx.length },
        ]}
        active={tab}
        onChange={(id) => setTab(id as 'inventory' | 'ledger')}
      />

      <Card className="p-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="relative sm:col-span-2">
            <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SKU, item name, lot, supplier..."
              className="input-field pl-9"
            />
          </div>
          {tab === 'inventory' && (
            <select className="input-field" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ALL">All Statuses</option>
              <option value="In Stock">In Stock</option>
              <option value="Low Stock">Low Stock</option>
              <option value="Out of Stock">Out of Stock</option>
              <option value="Expired">Expired</option>
            </select>
          )}
        </div>
      </Card>

      {tab === 'inventory' ? (
        filteredItems.length === 0 ? (
          <EmptyState title="No feed items found" description="Add a new SKU or adjust your filters." />
        ) : (
          <Card className="p-0 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[var(--bg-muted)]/70 border-b border-[var(--border-subtle)] text-left text-xs uppercase tracking-wide text-[var(--text-muted)]">
                  <tr>
                    <th className="px-4 py-3">SKU / Item</th>
                    <th className="px-4 py-3">Received Lot</th>
                    <th className="px-4 py-3">Stock / Unit</th>
                    <th className="px-4 py-3">Unit Cost</th>
                    <th className="px-4 py-3">Expiry</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {filteredItems.map((f) => (
                    <tr key={f.id} className="hover:bg-[var(--bg-muted)]/35">
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs font-semibold text-[var(--accent-olive)]">{f.sku}</div>
                        <div className="text-xs font-medium">{f.name}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">{f.category}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{f.receivedLot}</td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-mono font-semibold">{f.currentStock} {f.unit}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">Reorder: {f.reorderLevel}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{formatINR(f.unitCost, sym)}</td>
                      <td className="px-4 py-3 font-mono text-xs">{f.expiryDate ? formatDate(f.expiryDate, settings.dateFormat) : '—'}</td>
                      <td className="px-4 py-3"><Badge tone={statusTone(f.status)}>{f.status}</Badge></td>
                      <td className="px-4 py-3 text-right">
                        {canCreate && (
                          <div className="flex justify-end gap-1">
                            <Button variant="ghost" size="sm" onClick={() => openTx(f, 'Issue')}>Issue</Button>
                            <Button variant="ghost" size="sm" onClick={() => openTx(f, 'Receive')}>Receive</Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )
      ) : (
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[var(--bg-muted)]/70 border-b border-[var(--border-subtle)] text-left text-xs uppercase tracking-wide text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3">Ref</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">SKU / Lot</th>
                  <th className="px-4 py-3">Qty &amp; Value</th>
                  <th className="px-4 py-3">Herd</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filteredTx.map((t) => {
                  const item = feedItems.find((f) => f.id === t.feedItemId);
                  const herd = herds.find((h) => h.id === t.herdId);
                  const isReversed = feedTransactions.some((x) => x.reversedTxId === t.id);
                  return (
                    <tr key={t.id} className="hover:bg-[var(--bg-muted)]/35">
                      <td className="px-4 py-3 font-mono text-xs font-semibold">{t.refCode}</td>
                      <td className="px-4 py-3 font-mono text-xs">{formatDate(t.txDate, settings.dateFormat)}</td>
                      <td className="px-4 py-3">
                        <Badge tone={t.txType === 'Issue' ? 'warning' : t.txType === 'Reversal' ? 'danger' : 'success'}>
                          {t.txType}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-medium">{item?.name ?? t.feedItemId}</div>
                        <div className="font-mono text-[11px] text-[var(--text-muted)]">{t.referenceLot}</div>
                      </td>
                      <td className="px-4 py-3 text-xs font-mono">
                        <div>{t.quantity} {t.unit}</div>
                        <div className="text-[var(--text-muted)]">{formatINR(t.totalCost, sym)}</div>
                      </td>
                      <td className="px-4 py-3 text-xs">{herd?.name ?? '—'}</td>
                      <td className="px-4 py-3 text-right">
                        {canReview && t.txType !== 'Reversal' && !isReversed && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => reverseFeedTransaction(t.id, 'Manual ledger reversal')}
                          >
                            <Undo2 className="h-3.5 w-3.5" /> Reverse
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

      {/* Stock Transaction Modal */}
      <Modal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        title={txForm.txType === 'Receive' ? 'Receive Feed Lot' : 'Issue Feed from Stock'}
        subtitle="Atomic stock update with ledger audit entry and negative-stock protection."
      >
        <form onSubmit={handlePostTx} className="space-y-3.5">
          {txError && (
            <div className="rounded-lg bg-[var(--status-danger-soft)] text-[var(--status-danger)] px-3 py-2 text-xs font-medium">
              {txError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Transaction Type" required>
              <select className="input-field" value={txForm.txType} onChange={(e) => setTxForm({ ...txForm, txType: e.target.value as 'Receive' | 'Issue' | 'Adjustment' })}>
                <option value="Issue">Issue to Herd</option>
                <option value="Receive">Receive Lot</option>
                <option value="Adjustment">Adjustment (Set Qty)</option>
              </select>
            </FormField>
            <FormField label="Feed SKU" required>
              <select className="input-field" value={txForm.feedItemId} onChange={(e) => {
                const it = feedItems.find((f) => f.id === e.target.value);
                setTxForm({ ...txForm, feedItemId: e.target.value, referenceLot: it?.receivedLot ?? '', unitCostSnapshot: it ? String(it.unitCost) : '' });
              }} required>
                <option value="">Select SKU...</option>
                {feedItems.map((f) => (
                  <option key={f.id} value={f.id}>{f.sku} · {f.name} ({f.currentStock} {f.unit})</option>
                ))}
              </select>
            </FormField>
            <FormField label={`Quantity (${selectedTxItem?.unit ?? 'unit'})`} required>
              <input type="number" step="0.01" min="0.01" className="input-field" value={txForm.quantity} onChange={(e) => setTxForm({ ...txForm, quantity: Number(e.target.value) })} required />
            </FormField>
            <FormField label="Date" required>
              <input type="date" className="input-field" value={txForm.txDate} onChange={(e) => setTxForm({ ...txForm, txDate: e.target.value })} required />
            </FormField>
            <FormField label="Lot Reference" required>
              <input className="input-field font-mono" value={txForm.referenceLot} onChange={(e) => setTxForm({ ...txForm, referenceLot: e.target.value })} required />
            </FormField>
            {txForm.txType === 'Issue' ? (
              <FormField label="Issued to Herd">
                <select className="input-field" value={txForm.herdId} onChange={(e) => setTxForm({ ...txForm, herdId: e.target.value })}>
                  <option value="">General Farm Use</option>
                  {herds.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                </select>
              </FormField>
            ) : (
              <FormField label={`Unit Cost (${sym})`}>
                <input type="number" min="0" step="0.01" className="input-field" value={txForm.unitCostSnapshot} onChange={(e) => setTxForm({ ...txForm, unitCostSnapshot: e.target.value })} />
              </FormField>
            )}
          </div>
          {txForm.txType === 'Receive' && (
            <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <input type="checkbox" checked={txForm.createCostEntry} onChange={(e) => setTxForm({ ...txForm, createCostEntry: e.target.checked })} />
              Also post corresponding Feed Purchase expense in Costs &amp; Ledger
            </label>
          )}
          <FormField label="Notes">
            <input className="input-field" value={txForm.notes} onChange={(e) => setTxForm({ ...txForm, notes: e.target.value })} />
          </FormField>
          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button variant="outline" onClick={() => setTxModalOpen(false)}>Cancel</Button>
            <Button type="submit">Post Transaction</Button>
          </div>
        </form>
      </Modal>

      {/* Add SKU Modal */}
      <Modal open={skuModalOpen} onClose={() => setSkuModalOpen(false)} title="Add Feed / Supply SKU" size="lg">
        <form onSubmit={handleSaveSku} className="space-y-3.5">
          {skuError && (
            <div className="rounded-lg bg-[var(--status-danger-soft)] text-[var(--status-danger)] px-3 py-2 text-xs font-medium">
              {skuError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="SKU" required>
              <input className="input-field font-mono" value={skuForm.sku} onChange={(e) => setSkuForm({ ...skuForm, sku: e.target.value })} placeholder="e.g., FD-BRN-50" required />
            </FormField>
            <FormField label="Item Name" required>
              <input className="input-field" value={skuForm.name} onChange={(e) => setSkuForm({ ...skuForm, name: e.target.value })} placeholder="e.g., Wheat Bran" required />
            </FormField>
            <FormField label="Category">
              <select className="input-field" value={skuForm.category} onChange={(e) => setSkuForm({ ...skuForm, category: e.target.value as FeedItem['category'] })}>
                <option value="Dry Fodder">Dry Fodder</option>
                <option value="Concentrate">Concentrate</option>
                <option value="Green Fodder">Green Fodder</option>
                <option value="Mineral Block">Mineral Block</option>
                <option value="Barn Supply">Barn Supply</option>
              </select>
            </FormField>
            <FormField label="Branch">
              <select className="input-field" value={skuForm.branchId} onChange={(e) => setSkuForm({ ...skuForm, branchId: e.target.value })}>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </FormField>
            <FormField label="Received Lot" required>
              <input className="input-field font-mono" value={skuForm.receivedLot} onChange={(e) => setSkuForm({ ...skuForm, receivedLot: e.target.value })} placeholder="LOT-2026-01" required />
            </FormField>
            <FormField label="Unit">
              <select className="input-field" value={skuForm.unit} onChange={(e) => setSkuForm({ ...skuForm, unit: e.target.value as FeedUnit })}>
                <option value="kg">kg</option>
                <option value="bag (50 kg)">bag (50 kg)</option>
                <option value="bale">bale</option>
                <option value="litre">litre</option>
                <option value="pack">pack</option>
              </select>
            </FormField>
            <FormField label="Opening Stock">
              <input type="number" min="0" step="0.01" className="input-field" value={skuForm.currentStock} onChange={(e) => setSkuForm({ ...skuForm, currentStock: Number(e.target.value) })} />
            </FormField>
            <FormField label="Reorder Level">
              <input type="number" min="0" step="0.01" className="input-field" value={skuForm.reorderLevel} onChange={(e) => setSkuForm({ ...skuForm, reorderLevel: Number(e.target.value) })} />
            </FormField>
            <FormField label={`Unit Cost (${sym})`}>
              <input type="number" min="0" step="0.01" className="input-field" value={skuForm.unitCost} onChange={(e) => setSkuForm({ ...skuForm, unitCost: Number(e.target.value) })} />
            </FormField>
            <FormField label="Supplier Alias" required>
              <input className="input-field" value={skuForm.supplierAlias} onChange={(e) => setSkuForm({ ...skuForm, supplierAlias: e.target.value })} required />
            </FormField>
            <FormField label="Expiry Date (optional)">
              <input type="date" className="input-field" value={skuForm.expiryDate} onChange={(e) => setSkuForm({ ...skuForm, expiryDate: e.target.value })} />
            </FormField>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button variant="outline" onClick={() => setSkuModalOpen(false)}>Cancel</Button>
            <Button type="submit">Add Feed SKU</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
