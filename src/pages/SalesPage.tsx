import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  CheckCircle2,
  Printer,
  Undo2,
  Download,
  IndianRupee,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { hasPermission } from '@/lib/permissions';
import type { MovementType, SaleTransferRecord } from '@/types/domain';
import { exportToCSV } from '@/lib/exporters';
import { formatDate, formatINR, roundMoney, todayISO } from '@/lib/utils';
import {
  Badge,
  BrandLogo,
  Button,
  Card,
  EmptyState,
  FormField,
  Modal,
  PageHeader,
  Tabs,
  statusTone,
} from '@/components/ui/Primitives';

export const SalesPage: React.FC = () => {
  const {
    salesTransfers,
    animals,
    branches,
    herds,
    activeBranchId,
    activeRole,
    settings,
    createSaleTransfer,
    approveAndPostSale,
    recordSalePayment,
    reverseSaleTransfer,
  } = useAppStore();

  const canCreate = hasPermission(activeRole, 'sales', 'create');
  const canApprove = hasPermission(activeRole, 'sales', 'approve');
  const canExport = hasPermission(activeRole, 'sales', 'export');

  const [tab, setTab] = useState<'table' | 'pipeline'>('table');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [formError, setFormError] = useState('');
  const [invoiceDoc, setInvoiceDoc] = useState<SaleTransferRecord | null>(null);
  const [payModal, setPayModal] = useState<SaleTransferRecord | null>(null);
  const [payAmount, setPayAmount] = useState('');

  const defaultBranch = activeBranchId === 'ALL' ? branches[0]?.id ?? 'BR-ERD' : activeBranchId;
  const [form, setForm] = useState({
    branchId: defaultBranch,
    movementType: 'Sale' as MovementType,
    selectedAnimalIds: [] as string[],
    targetBranchId: branches[1]?.id ?? '',
    targetHerdId: '',
    movementDate: todayISO(),
    buyerAlias: '',
    agreedRate: 0,
    discountAmount: 0,
    taxLabel: settings.defaultTaxLabel,
    taxPercent: settings.defaultTaxPercent,
    extraCharges: 0,
    depositAmount: 0,
    paidAmount: 0,
    handoverNote: '',
    notes: '',
    postImmediately: false,
  });

  const inBranch = (bId: string) => activeBranchId === 'ALL' || bId === activeBranchId;
  const sym = settings.currencySymbol;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return salesTransfers.filter((s) => {
      if (!inBranch(s.branchId)) return false;
      if (typeFilter !== 'ALL' && s.movementType !== typeFilter) return false;
      if (q) {
        const hit =
          s.refCode.toLowerCase().includes(q) ||
          (s.invoiceRef ?? '').toLowerCase().includes(q) ||
          s.buyerAlias.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [salesTransfers, activeBranchId, typeFilter, search]);

  const availableAnimals = useMemo(
    () =>
      animals.filter(
        (a) =>
          (a.status === 'Active' || a.status === 'Pregnant (Reported)') &&
          !salesTransfers.some(
            (s) =>
              s.movementType === 'Sale' &&
              (s.status === 'Draft' || s.status === 'Pending Approval' || s.status === 'Posted') &&
              s.animalIds.includes(a.id)
          )
      ),
    [animals, salesTransfers]
  );

  const taxable = Math.max(0, roundMoney(form.agreedRate - form.discountAmount));
  const taxPreview = form.movementType === 'Sale' ? roundMoney((taxable * form.taxPercent) / 100) : 0;
  const totalPreview = form.movementType === 'Sale' ? roundMoney(taxable + taxPreview + form.extraCharges) : 0;

  const toggleAnimal = (id: string) => {
    setForm((f) => ({
      ...f,
      selectedAnimalIds: f.selectedAnimalIds.includes(id)
        ? f.selectedAnimalIds.filter((x) => x !== id)
        : [...f.selectedAnimalIds, id],
    }));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (form.selectedAnimalIds.length === 0) {
      setFormError('Select at least one available animal.');
      return;
    }
    const lineItems =
      form.movementType === 'Sale'
        ? form.selectedAnimalIds.map((id) => {
            const anm = animals.find((a) => a.id === id);
            const perUnit = roundMoney(form.agreedRate / form.selectedAnimalIds.length);
            return {
              id: `LI-${id}`,
              description: `${anm?.tagId ?? id} · ${anm?.breedLabel ?? ''} (${anm?.sex ?? ''})`,
              animalId: id,
              quantity: 1,
              unitRate: perUnit,
              discount: roundMoney(form.discountAmount / form.selectedAnimalIds.length),
              taxPercent: form.taxPercent,
              lineTotal: roundMoney(perUnit - form.discountAmount / form.selectedAnimalIds.length),
            };
          })
        : [];

    const res = createSaleTransfer({
      branchId: form.branchId,
      movementType: form.movementType,
      animalIds: form.selectedAnimalIds,
      targetBranchId: form.movementType === 'Transfer Out' ? form.targetBranchId : undefined,
      targetHerdId: form.movementType === 'Transfer Out' ? form.targetHerdId || undefined : undefined,
      movementDate: form.movementDate,
      buyerAlias: form.buyerAlias.trim() || (form.movementType === 'Death / Loss' ? 'Population Loss Entry' : 'Internal Transfer'),
      agreedRate: Number(form.agreedRate),
      discountAmount: Number(form.discountAmount),
      taxLabel: form.taxLabel,
      taxPercent: Number(form.taxPercent),
      extraCharges: Number(form.extraCharges),
      depositAmount: Number(form.depositAmount),
      paidAmount: Number(form.paidAmount),
      handoverNote: form.handoverNote || undefined,
      notes: form.notes || undefined,
      lineItems,
      postImmediately: canApprove && form.postImmediately,
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Failed to save movement.');
      return;
    }
    setModalOpen(false);
    setFormError('');
  };

  const handleExport = () => {
    exportToCSV(
      `LEO-GoatHerd-Sales-${todayISO()}.csv`,
      ['Ref', 'Type', 'Date', 'Buyer/Party', 'Animal Count', 'Invoice', 'Total', 'Paid', 'Balance', 'Payment Status', 'Status'],
      filtered.map((s) => [
        s.refCode,
        s.movementType,
        s.movementDate,
        s.buyerAlias,
        s.animalIds.length,
        s.invoiceRef ?? '',
        s.totalAmount,
        s.paidAmount,
        Math.max(0, s.totalAmount - s.paidAmount),
        s.paymentStatus,
        s.status,
      ])
    );
  };

  const openPayment = (rec: SaleTransferRecord) => {
    setPayModal(rec);
    setPayAmount(String(Math.max(0, roundMoney(rec.totalAmount - rec.paidAmount))));
  };

  const pipelineCols: Array<{ key: SaleTransferRecord['status']; label: string }> = [
    { key: 'Draft', label: 'Draft' },
    { key: 'Pending Approval', label: 'Pending Approval' },
    { key: 'Posted', label: 'Posted' },
    { key: 'Reversed', label: 'Reversed / Cancelled' },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Transfers & Sales"
        description="Track sales, internal transfers, births, and deaths. Prevents sold animals from being allocated again."
        actions={
          <>
            {canExport && (
              <Button variant="outline" size="sm" onClick={handleExport}>
                <Download className="h-3.5 w-3.5" /> CSV
              </Button>
            )}
            {canCreate && (
              <Button size="sm" onClick={() => {
                setForm({
                  ...form,
                  branchId: activeBranchId === 'ALL' ? branches[0]?.id ?? 'BR-ERD' : activeBranchId,
                  selectedAnimalIds: [],
                  buyerAlias: '',
                  agreedRate: 0,
                  discountAmount: 0,
                  extraCharges: 0,
                  depositAmount: 0,
                  paidAmount: 0,
                });
                setFormError('');
                setModalOpen(true);
              }}>
                <Plus className="h-3.5 w-3.5" /> Record Movement
              </Button>
            )}
          </>
        }
      />

      <Tabs
        tabs={[
          { id: 'table', label: 'Movements & Invoices', count: filtered.length },
          { id: 'pipeline', label: 'Approval Pipeline', count: filtered.filter((f) => f.status === 'Pending Approval').length },
        ]}
        active={tab}
        onChange={(id) => setTab(id as 'table' | 'pipeline')}
      />

      <Card className="p-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="relative sm:col-span-2">
            <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search movement ref, invoice, buyer alias..."
              className="input-field pl-9"
            />
          </div>
          <select className="input-field" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="ALL">All Movement Types</option>
            <option value="Sale">Sale</option>
            <option value="Transfer Out">Transfer Out</option>
            <option value="Birth Entry">Birth Entry</option>
            <option value="Death / Loss">Death / Loss</option>
          </select>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState title="No movements found" description="Create a sale, transfer, or loss entry to populate the register." />
      ) : tab === 'table' ? (
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[var(--bg-muted)]/70 border-b border-[var(--border-subtle)] text-left text-xs uppercase tracking-wide text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3">Ref / Invoice</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Animal(s)</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Buyer / Party</th>
                  <th className="px-4 py-3">Amount &amp; Paid</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filtered.map((s) => {
                  const balance = Math.max(0, roundMoney(s.totalAmount - s.paidAmount));
                  return (
                    <tr key={s.id} className="hover:bg-[var(--bg-muted)]/35">
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs font-semibold text-[var(--accent-olive)]">{s.refCode}</div>
                        {s.invoiceRef && <div className="font-mono text-[11px] text-[var(--text-muted)]">{s.invoiceRef}</div>}
                      </td>
                      <td className="px-4 py-3"><Badge tone="tan">{s.movementType}</Badge></td>
                      <td className="px-4 py-3 text-xs font-mono">
                        {s.animalIds.map((id) => animals.find((a) => a.id === id)?.tagId ?? id).join(', ')}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{formatDate(s.movementDate, settings.dateFormat)}</td>
                      <td className="px-4 py-3 text-xs">{s.buyerAlias}</td>
                      <td className="px-4 py-3 text-xs font-mono">
                        {s.movementType === 'Sale' ? (
                          <>
                            <div className="font-semibold">{formatINR(s.totalAmount, sym)}</div>
                            <div className="text-[11px] text-[var(--text-muted)]">
                              Paid: {formatINR(s.paidAmount, sym)}{balance > 0 ? ` · Due: ${formatINR(balance, sym)}` : ''}
                            </div>
                          </>
                        ) : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1 items-start">
                          <Badge tone={statusTone(s.status)}>{s.status}</Badge>
                          {s.movementType === 'Sale' && <Badge tone={statusTone(s.paymentStatus)}>{s.paymentStatus}</Badge>}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          {canApprove && s.status === 'Pending Approval' && (
                            <Button variant="ghost" size="sm" onClick={() => approveAndPostSale(s.id)} title="Approve & post">
                              <CheckCircle2 className="h-3.5 w-3.5 text-[var(--status-success)]" /> Approve
                            </Button>
                          )}
                          {s.movementType === 'Sale' && s.status === 'Posted' && balance > 0 && canCreate && (
                            <Button variant="ghost" size="sm" onClick={() => openPayment(s)} title="Record payment">
                              <IndianRupee className="h-3.5 w-3.5" /> Pay
                            </Button>
                          )}
                          {s.movementType === 'Sale' && (
                            <Button variant="ghost" size="icon" onClick={() => setInvoiceDoc(s)} title="View / print demo invoice">
                              <Printer className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          {canApprove && s.status === 'Posted' && s.movementType !== 'Birth Entry' && (
                            <Button variant="ghost" size="icon" onClick={() => reverseSaleTransfer(s.id, 'Manual reversal by admin')} title="Reverse movement">
                              <Undo2 className="h-3.5 w-3.5 text-[var(--status-danger)]" />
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
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {pipelineCols.map((col) => {
            const colItems = filtered.filter((s) =>
              col.key === 'Reversed' ? s.status === 'Reversed' || s.status === 'Cancelled' : s.status === col.key
            );
            return (
              <div key={col.key} className="rounded-xl bg-[var(--bg-muted)]/60 p-3 space-y-2.5 border border-[var(--border-subtle)]">
                <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
                  <span>{col.label}</span>
                  <Badge tone="neutral">{colItems.length}</Badge>
                </div>
                {colItems.length === 0 ? (
                  <p className="text-[11px] text-[var(--text-muted)] py-4 text-center">Empty</p>
                ) : (
                  colItems.map((s) => (
                    <Card key={s.id} className="p-3 space-y-1.5">
                      <div className="flex justify-between items-center">
                        <span className="font-mono text-xs font-semibold text-[var(--accent-olive)]">{s.refCode}</span>
                        <Badge tone="tan">{s.movementType}</Badge>
                      </div>
                      <div className="text-xs font-medium">{s.buyerAlias}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {s.animalIds.length} animal(s) · {formatINR(s.totalAmount, sym)}
                      </div>
                      {canApprove && s.status === 'Pending Approval' && (
                        <Button variant="primary" size="sm" className="w-full mt-1" onClick={() => approveAndPostSale(s.id)}>
                          Approve &amp; Post
                        </Button>
                      )}
                    </Card>
                  ))
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create Sale / Transfer Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Sale, Transfer, or Loss"
        subtitle="Sold or deceased animals are automatically excluded to prevent double allocation."
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-lg bg-[var(--status-danger-soft)] text-[var(--status-danger)] px-3 py-2 text-xs font-medium">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Movement Type" required>
              <select className="input-field" value={form.movementType} onChange={(e) => setForm({ ...form, movementType: e.target.value as MovementType })}>
                <option value="Sale">Sale</option>
                <option value="Transfer Out">Transfer Out</option>
                <option value="Death / Loss">Death / Loss</option>
              </select>
            </FormField>
            <FormField label="Movement Date" required>
              <input type="date" className="input-field" value={form.movementDate} onChange={(e) => setForm({ ...form, movementDate: e.target.value })} required />
            </FormField>
            <FormField label="Source Branch" required>
              <select className="input-field" value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </FormField>
            <FormField label={form.movementType === 'Sale' ? 'Buyer Alias' : 'Receiving Party / Reason'} required>
              <input className="input-field" value={form.buyerAlias} onChange={(e) => setForm({ ...form, buyerAlias: e.target.value })} placeholder="e.g., Erode Traders (Demo)" required />
            </FormField>
          </div>

          {form.movementType === 'Transfer Out' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField label="Destination Branch" required>
                <select className="input-field" value={form.targetBranchId} onChange={(e) => setForm({ ...form, targetBranchId: e.target.value })}>
                  {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </FormField>
              <FormField label="Destination Herd (optional)">
                <select className="input-field" value={form.targetHerdId} onChange={(e) => setForm({ ...form, targetHerdId: e.target.value })}>
                  <option value="">Keep current herd</option>
                  {herds.filter((h) => h.branchId === form.targetBranchId).map((h) => (
                    <option key={h.id} value={h.id}>{h.name}</option>
                  ))}
                </select>
              </FormField>
            </div>
          )}

          <div>
            <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Select Eligible Animals ({form.selectedAnimalIds.length} selected) *
            </span>
            <div className="max-h-36 overflow-y-auto rounded-lg border border-[var(--border-subtle)] p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {availableAnimals.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] p-2">No eligible unallocated animals available.</p>
              ) : (
                availableAnimals.map((a) => {
                  const checked = form.selectedAnimalIds.includes(a.id);
                  return (
                    <label
                      key={a.id}
                      className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs cursor-pointer ${
                        checked ? 'border-[var(--accent-olive)] bg-[var(--accent-olive-soft)]' : 'border-[var(--border-subtle)]'
                      }`}
                    >
                      <input type="checkbox" checked={checked} onChange={() => toggleAnimal(a.id)} />
                      <span className="font-mono font-semibold">{a.tagId}</span>
                      <span className="truncate text-[var(--text-muted)]">{a.breedLabel}</span>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          {form.movementType === 'Sale' && (
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)]/35 p-3 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <FormField label={`Agreed Subtotal (${sym})`}>
                  <input type="number" min="0" className="input-field" value={form.agreedRate} onChange={(e) => setForm({ ...form, agreedRate: Number(e.target.value) })} />
                </FormField>
                <FormField label={`Discount (${sym})`}>
                  <input type="number" min="0" className="input-field" value={form.discountAmount} onChange={(e) => setForm({ ...form, discountAmount: Number(e.target.value) })} />
                </FormField>
                <FormField label={`${form.taxLabel} (%)`}>
                  <input type="number" min="0" max="50" step="0.5" className="input-field" value={form.taxPercent} onChange={(e) => setForm({ ...form, taxPercent: Number(e.target.value) })} />
                </FormField>
                <FormField label={`Extra Charges (${sym})`}>
                  <input type="number" min="0" className="input-field" value={form.extraCharges} onChange={(e) => setForm({ ...form, extraCharges: Number(e.target.value) })} />
                </FormField>
                <FormField label={`Deposit (${sym})`}>
                  <input type="number" min="0" className="input-field" value={form.depositAmount} onChange={(e) => setForm({ ...form, depositAmount: Number(e.target.value) })} />
                </FormField>
                <FormField label={`Paid Now (${sym})`}>
                  <input type="number" min="0" className="input-field" value={form.paidAmount} onChange={(e) => setForm({ ...form, paidAmount: Number(e.target.value) })} />
                </FormField>
                <div className="col-span-2 flex flex-col justify-end text-right text-xs">
                  <span className="text-[var(--text-muted)]">Tax: {formatINR(taxPreview, sym)}</span>
                  <span className="font-serif text-lg font-semibold">Total: {formatINR(totalPreview, sym)}</span>
                </div>
              </div>
            </div>
          )}

          {canApprove && (
            <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <input type="checkbox" checked={form.postImmediately} onChange={(e) => setForm({ ...form, postImmediately: e.target.checked })} />
              Approve &amp; post immediately (updates animal status and creates ledger receipt)
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">{canApprove && form.postImmediately ? 'Post Movement' : 'Submit for Approval'}</Button>
          </div>
        </form>
      </Modal>

      {/* Payment Modal */}
      <Modal
        open={!!payModal}
        onClose={() => setPayModal(null)}
        title={`Record Payment · ${payModal?.invoiceRef ?? payModal?.refCode}`}
        size="sm"
      >
        {payModal && (
          <div className="space-y-3">
            <div className="text-xs space-y-1 bg-[var(--bg-muted)]/40 rounded-lg p-3 font-mono">
              <div className="flex justify-between"><span>Total:</span><strong>{formatINR(payModal.totalAmount, sym)}</strong></div>
              <div className="flex justify-between"><span>Already Paid:</span><span>{formatINR(payModal.paidAmount, sym)}</span></div>
              <div className="flex justify-between"><span>Remaining:</span><strong>{formatINR(Math.max(0, payModal.totalAmount - payModal.paidAmount), sym)}</strong></div>
            </div>
            <FormField label={`Payment Amount (${sym})`}>
              <input type="number" min="1" step="0.01" className="input-field" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
            </FormField>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setPayModal(null)}>Cancel</Button>
              <Button onClick={() => {
                recordSalePayment(payModal.id, Number(payAmount));
                setPayModal(null);
              }}>Record Payment</Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Printable Demo Invoice Modal */}
      <Modal
        open={!!invoiceDoc}
        onClose={() => setInvoiceDoc(null)}
        title={`Demo Invoice · ${invoiceDoc?.invoiceRef ?? invoiceDoc?.refCode}`}
        subtitle="Synthetic demo document — not a valid legal tax invoice."
        size="lg"
      >
        {invoiceDoc && (
          <div className="space-y-4 text-sm">
            <div className="flex items-start justify-between border-b border-[var(--border-subtle)] pb-4">
              <div className="flex items-center gap-3">
                <BrandLogo size="md" />
                <div>
                  <h3 className="font-serif text-lg font-semibold">{settings.companyName}</h3>
                  <p className="text-xs text-[var(--text-muted)]">GSTIN: {settings.gstinPlaceholder}</p>
                  <p className="text-xs text-[var(--text-muted)]">{settings.contactPlaceholder}</p>
                </div>
              </div>
              <div className="text-right font-mono text-xs">
                <div className="font-bold text-sm text-[var(--accent-olive)]">{invoiceDoc.invoiceRef ?? invoiceDoc.refCode}</div>
                <div>Date: {formatDate(invoiceDoc.movementDate, settings.dateFormat)}</div>
                <div className="mt-1"><Badge tone="warning">DEMO INVOICE</Badge></div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div><span className="text-[var(--text-muted)] block">Buyer Alias</span><strong>{invoiceDoc.buyerAlias}</strong></div>
              <div className="text-right"><span className="text-[var(--text-muted)] block">Payment Status</span><strong>{invoiceDoc.paymentStatus}</strong></div>
            </div>

            <table className="w-full text-xs border border-[var(--border-subtle)]">
              <thead className="bg-[var(--bg-muted)]">
                <tr>
                  <th className="p-2 text-left">Description</th>
                  <th className="p-2 text-right">Qty</th>
                  <th className="p-2 text-right">Rate</th>
                  <th className="p-2 text-right">Discount</th>
                  <th className="p-2 text-right">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {(invoiceDoc.lineItems.length > 0 ? invoiceDoc.lineItems : [{ id: '1', description: `${invoiceDoc.animalIds.length} animal(s) — ${invoiceDoc.refCode}`, quantity: 1, unitRate: invoiceDoc.agreedRate, discount: invoiceDoc.discountAmount, taxPercent: invoiceDoc.taxPercent, lineTotal: invoiceDoc.agreedRate - invoiceDoc.discountAmount }]).map((li) => (
                  <tr key={li.id}>
                    <td className="p-2">{li.description}</td>
                    <td className="p-2 text-right font-mono">{li.quantity}</td>
                    <td className="p-2 text-right font-mono">{formatINR(li.unitRate, sym)}</td>
                    <td className="p-2 text-right font-mono">{formatINR(li.discount, sym)}</td>
                    <td className="p-2 text-right font-mono">{formatINR(li.lineTotal, sym)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex justify-end">
              <div className="w-64 text-xs space-y-1 font-mono">
                <div className="flex justify-between"><span>{invoiceDoc.taxLabel} ({invoiceDoc.taxPercent}%):</span><span>{formatINR(invoiceDoc.taxAmount, sym)}</span></div>
                <div className="flex justify-between"><span>Extra Charges:</span><span>{formatINR(invoiceDoc.extraCharges, sym)}</span></div>
                <div className="flex justify-between border-t border-[var(--border-subtle)] pt-1 font-bold text-sm"><span>Total:</span><span>{formatINR(invoiceDoc.totalAmount, sym)}</span></div>
                <div className="flex justify-between text-[var(--status-success)]"><span>Paid:</span><span>{formatINR(invoiceDoc.paidAmount, sym)}</span></div>
                <div className="flex justify-between text-[var(--status-danger)]"><span>Balance:</span><span>{formatINR(Math.max(0, invoiceDoc.totalAmount - invoiceDoc.paidAmount), sym)}</span></div>
              </div>
            </div>

            <p className="text-[11px] text-[var(--text-muted)] border-t border-[var(--border-subtle)] pt-3">
              {settings.invoiceFooterNote} · Powered by Legendary One.
            </p>
            <div className="flex justify-end gap-2 no-print">
              <Button variant="outline" onClick={() => setInvoiceDoc(null)}>Close</Button>
              <Button onClick={() => window.print()}><Printer className="h-3.5 w-3.5" /> Print Invoice</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
