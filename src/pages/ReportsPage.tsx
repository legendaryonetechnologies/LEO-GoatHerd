import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { Download, FileText, Printer } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { exportToCSV, exportToExcel, exportToPDF } from '@/lib/exporters';
import { formatINR, todayISO } from '@/lib/utils';
import { Badge, Button, Card, PageHeader, Tabs, statusTone } from '@/components/ui/Primitives';

export const ReportsPage: React.FC = () => {
  const {
    animals,
    herds,
    branches,
    careRecords,
    feedItems,
    salesTransfers,
    costEntries,
    activeBranchId,
    settings,
  } = useAppStore();

  const [reportTab, setReportTab] = useState<'registry' | 'sales' | 'feed' | 'care' | 'costs'>('registry');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const inBranch = (bId: string) => activeBranchId === 'ALL' || bId === activeBranchId;
  const inRange = (d?: string) => {
    if (!d) return true;
    if (dateFrom && d < dateFrom) return false;
    if (dateTo && d > dateTo) return false;
    return true;
  };
  const sym = settings.currencySymbol;
  const branchLabel = activeBranchId === 'ALL' ? 'All Branches' : branches.find((b) => b.id === activeBranchId)?.name ?? activeBranchId;

  const reportData = useMemo(() => {
    if (reportTab === 'registry') {
      const rows = animals.filter((a) => inBranch(a.branchId) && a.status !== 'Archived');
      const headers = ['Ref', 'Tag ID', 'Species', 'Breed Label', 'Sex', 'Herd', 'Location', 'Status'];
      const matrix = rows.map((a) => [
        a.refCode,
        a.tagId,
        a.species,
        a.breedLabel,
        a.sex,
        herds.find((h) => h.id === a.herdId)?.name ?? a.herdId,
        a.locationLabel,
        a.status,
      ]);
      const byBreed: Record<string, number> = {};
      rows.forEach((a) => { byBreed[a.breedLabel] = (byBreed[a.breedLabel] ?? 0) + 1; });
      const chart = Object.entries(byBreed).map(([name, value]) => ({ name, value }));
      return { title: 'Animal Registry Report', headers, matrix, chart, totalLabel: `${rows.length} animal(s)` };
    }
    if (reportTab === 'sales') {
      const rows = salesTransfers.filter((s) => inBranch(s.branchId) && inRange(s.movementDate));
      const headers = ['Ref', 'Invoice', 'Type', 'Date', 'Buyer/Party', 'Total (INR)', 'Paid (INR)', 'Status'];
      const matrix = rows.map((s) => [
        s.refCode,
        s.invoiceRef ?? '—',
        s.movementType,
        s.movementDate,
        s.buyerAlias,
        s.totalAmount,
        s.paidAmount,
        s.status,
      ]);
      const chart = rows
        .filter((r) => r.movementType === 'Sale')
        .map((r) => ({ name: r.invoiceRef ?? r.refCode, value: r.totalAmount }));
      const sum = rows.filter((r) => r.movementType === 'Sale' && r.status === 'Posted').reduce((a, b) => a + b.totalAmount, 0);
      return { title: 'Transfers & Sales Report', headers, matrix, chart, totalLabel: `Posted sales: ${formatINR(sum, sym)}` };
    }
    if (reportTab === 'feed') {
      const rows = feedItems.filter((f) => inBranch(f.branchId) && f.status !== 'Archived');
      const headers = ['SKU', 'Item', 'Category', 'Lot', 'Stock', 'Unit', 'Unit Cost', 'Est. Value', 'Status'];
      const matrix = rows.map((f) => [
        f.sku,
        f.name,
        f.category,
        f.receivedLot,
        f.currentStock,
        f.unit,
        f.unitCost,
        Math.round(f.currentStock * f.unitCost),
        f.status,
      ]);
      const chart = rows.map((f) => ({ name: f.sku, value: Math.round(f.currentStock * f.unitCost) }));
      const val = rows.reduce((a, f) => a + f.currentStock * f.unitCost, 0);
      return { title: 'Feed & Supplies Valuation', headers, matrix, chart, totalLabel: `Est. stock value: ${formatINR(val, sym)}` };
    }
    if (reportTab === 'care') {
      const rows = careRecords.filter((c) => inBranch(c.branchId) && !c.archivedAt && inRange(c.eventDate));
      const headers = ['Ref', 'Animal', 'Care Label', 'Event Date', 'Follow-up Date', 'Provider', 'Review'];
      const matrix = rows.map((c) => [
        c.refCode,
        animals.find((a) => a.id === c.animalId)?.tagId ?? c.animalId,
        c.careLabel,
        c.eventDate,
        c.followUpDate ?? '—',
        c.providerAlias,
        c.reviewStatus,
      ]);
      const byStatus: Record<string, number> = {};
      rows.forEach((c) => { byStatus[c.reviewStatus] = (byStatus[c.reviewStatus] ?? 0) + 1; });
      const chart = Object.entries(byStatus).map(([name, value]) => ({ name, value }));
      return { title: 'Care & Vaccination Summary', headers, matrix, chart, totalLabel: `${rows.length} care log(s)` };
    }
    const rows = costEntries.filter((c) => inBranch(c.branchId) && inRange(c.entryDate) && c.status !== 'Voided');
    const headers = ['Ref', 'Date', 'Period', 'Direction', 'Category', 'Description', 'Amount (INR)', 'Paid (INR)', 'Status'];
    const matrix = rows.map((c) => [
      c.refCode,
      c.entryDate,
      c.period,
      c.direction,
      c.category,
      c.description,
      c.amount,
      c.paidAmount,
      c.status,
    ]);
    const byCat: Record<string, number> = {};
    rows.forEach((c) => { byCat[c.category] = (byCat[c.category] ?? 0) + c.amount; });
    const chart = Object.entries(byCat).map(([name, value]) => ({ name, value }));
    const exp = rows.filter((c) => c.direction === 'Expense').reduce((s, c) => s + c.amount, 0);
    return { title: 'Costs & Receipts Summary', headers, matrix, chart, totalLabel: `Total expenses: ${formatINR(exp, sym)}` };
  }, [reportTab, animals, herds, careRecords, feedItems, salesTransfers, costEntries, activeBranchId, dateFrom, dateTo, sym]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Report Centre"
        description={`Export figures always match the exact filtered rows shown below · Scope: ${branchLabel}`}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => exportToCSV(`LEO-GoatHerd-${reportTab}-${todayISO()}.csv`, reportData.headers, reportData.matrix)}
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => exportToExcel(`LEO-GoatHerd-${reportTab}-${todayISO()}.xlsx`, reportData.title, reportData.headers, reportData.matrix)}
            >
              <Download className="h-3.5 w-3.5" /> Excel
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                exportToPDF({
                  filename: `LEO-GoatHerd-${reportTab}-${todayISO()}.pdf`,
                  title: reportData.title,
                  subtitle: `Scope: ${branchLabel} · ${reportData.totalLabel}`,
                  companyName: settings.companyName,
                  headers: reportData.headers,
                  rows: reportData.matrix,
                })
              }
            >
              <FileText className="h-3.5 w-3.5" /> PDF
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <Tabs
          tabs={[
            { id: 'registry', label: 'Registry' },
            { id: 'sales', label: 'Sales & Transfers' },
            { id: 'feed', label: 'Feed Stock' },
            { id: 'care', label: 'Care Register' },
            { id: 'costs', label: 'Costs & Receipts' },
          ]}
          active={reportTab}
          onChange={(id) => setReportTab(id as typeof reportTab)}
        />
        <div className="flex items-center gap-2">
          <input type="date" className="input-field w-36 text-xs" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} aria-label="From date" />
          <span className="text-xs text-[var(--text-muted)]">to</span>
          <input type="date" className="input-field w-36 text-xs" value={dateTo} onChange={(e) => setDateTo(e.target.value)} aria-label="To date" />
        </div>
      </div>

      <Card>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-serif text-base font-semibold">{reportData.title}</h2>
          <Badge tone="olive">{reportData.totalLabel}</Badge>
        </div>
        {reportData.chart.length > 0 && (
          <div className="h-56 mb-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={reportData.chart} margin={{ top: 6, right: 12, left: -10, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: 'var(--text-muted)' }} />
                <YAxis tick={{ fontSize: 10, fill: 'var(--text-muted)' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="value" fill="#5B673D" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
        <div className="overflow-x-auto border border-[var(--border-subtle)] rounded-lg">
          <table className="w-full text-xs">
            <thead className="bg-[var(--bg-muted)]/70 border-b border-[var(--border-subtle)] text-left uppercase tracking-wide text-[var(--text-muted)]">
              <tr>
                {reportData.headers.map((h) => (
                  <th key={h} className="px-3 py-2.5 whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {reportData.matrix.map((row, idx) => (
                <tr key={idx} className="hover:bg-[var(--bg-muted)]/30">
                  {row.map((cell, ci) => (
                    <td key={ci} className="px-3 py-2 whitespace-nowrap">
                      {ci === row.length - 1 ? <Badge tone={statusTone(String(cell))}>{String(cell)}</Badge> : String(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};
