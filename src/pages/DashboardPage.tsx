import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  Tag,
  HeartHandshake,
  Stethoscope,
  Wheat,
  ArrowLeftRight,
  Wallet,
  AlertTriangle,
  ArrowRight,
  Plus,
  Bot,
  Clock,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { Badge, Button, Card, PageHeader, StatCard, statusTone } from '@/components/ui/Primitives';
import { daysUntil, formatDate, formatINR } from '@/lib/utils';

const CHART_COLORS = ['#5B673D', '#B38A58', '#3F5D73', '#A63D34', '#7C8B52', '#8A7E6B'];

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    animals,
    herds,
    branches,
    breedingRecords,
    careRecords,
    feedItems,
    feedTransactions,
    salesTransfers,
    costEntries,
    auditLog,
    activeBranchId,
    settings,
  } = useAppStore();

  const inBranch = (bId: string) => activeBranchId === 'ALL' || bId === activeBranchId;
  const sym = settings.currencySymbol;
  const activeBranchName =
    activeBranchId === 'ALL'
      ? 'All Branches'
      : branches.find((b) => b.id === activeBranchId)?.name ?? activeBranchId;

  const metrics = useMemo(() => {
    const scAnimals = animals.filter((a) => inBranch(a.branchId) && a.status !== 'Archived');
    const activeAnimals = scAnimals.filter((a) => a.status === 'Active' || a.status === 'Pregnant (Reported)');
    const goats = activeAnimals.filter((a) => a.species === 'Goat').length;
    const sheep = activeAnimals.filter((a) => a.species === 'Sheep').length;
    const sold = scAnimals.filter((a) => a.status === 'Sold').length;
    const scHerds = herds.filter((h) => inBranch(h.branchId) && h.status !== 'Archived');

    const scBreeding = breedingRecords.filter((b) => inBranch(b.branchId) && b.status !== 'Archived');
    const births = scBreeding.filter((b) => b.outcome === 'Live Birth' || b.outcome === 'Twin Birth').length;
    const newborns = scBreeding.reduce((acc, b) => acc + b.newbornIds.length, 0);

    const scCare = careRecords.filter((c) => inBranch(c.branchId) && !c.archivedAt);
    const overdueCare = scCare.filter((c) => {
      const d = daysUntil(c.followUpDate);
      return d !== null && d < 0 && c.reviewStatus !== 'Completed';
    });
    const pendingCare = scCare.filter((c) => c.reviewStatus === 'Pending Review' || c.reviewStatus === 'Flagged');

    const scFeed = feedItems.filter((f) => inBranch(f.branchId) && f.status !== 'Archived');
    const lowStockFeed = scFeed.filter((f) => f.status === 'Low Stock' || f.status === 'Out of Stock' || f.status === 'Expired');
    const feedIssues = feedTransactions.filter((t) => inBranch(t.branchId) && t.txType === 'Issue');
    const feedIssuedCost = feedIssues.reduce((s, t) => s + t.totalCost, 0);

    const scSales = salesTransfers.filter((s) => inBranch(s.branchId));
    const postedSales = scSales.filter((s) => s.movementType === 'Sale' && s.status === 'Posted');
    const pendingSales = scSales.filter((s) => s.status === 'Pending Approval' || s.status === 'Draft');
    const totalSalesVal = postedSales.reduce((s, x) => s + x.totalAmount, 0);
    const totalReceivables = postedSales.reduce((s, x) => s + Math.max(0, x.totalAmount - x.paidAmount), 0);

    const scCosts = costEntries.filter((c) => inBranch(c.branchId) && c.status !== 'Voided');
    const totalExpenses = scCosts.filter((c) => c.direction === 'Expense').reduce((s, c) => s + c.amount, 0);
    const totalReceipts = scCosts.filter((c) => c.direction === 'Receipt').reduce((s, c) => s + c.amount, 0);

    const byHerd = scHerds.map((h) => ({
      name: h.code.replace('H-', ''),
      fullName: h.name,
      active: activeAnimals.filter((a) => a.herdId === h.id).length,
      capacity: h.targetCapacity,
    }));

    const statusCounts: Record<string, number> = {};
    scAnimals.forEach((a) => {
      statusCounts[a.status] = (statusCounts[a.status] ?? 0) + 1;
    });
    const statusPie = Object.entries(statusCounts).map(([name, value]) => ({ name, value }));

    const costBreakdown = [
      { label: 'Feed Cost', value: scCosts.filter((c) => c.direction === 'Expense').reduce((s, c) => s + c.feedCostComponent, 0) },
      { label: 'Labour', value: scCosts.filter((c) => c.direction === 'Expense').reduce((s, c) => s + c.labourComponent, 0) },
      { label: 'Other Exp.', value: scCosts.filter((c) => c.direction === 'Expense').reduce((s, c) => s + c.otherComponent, 0) },
      { label: 'Sale Receipts', value: totalReceipts },
    ];

    // Unified herd event timeline from real stored records
    const timeline = [
      ...scBreeding.map((b) => ({
        id: b.id,
        date: b.eventDate,
        type: 'Breeding',
        title: `${b.refCode} · ${b.outcome}`,
        detail: `${animals.find((a) => a.id === b.damId)?.tagId ?? b.damId}${b.newbornTagsText ? ` → ${b.newbornTagsText}` : ''}`,
        status: b.status,
        to: '/breeding',
      })),
      ...scCare.map((c) => ({
        id: c.id,
        date: c.eventDate,
        type: 'Care',
        title: `${c.refCode} · ${c.careLabel}`,
        detail: `${animals.find((a) => a.id === c.animalId)?.tagId ?? c.animalId} · ${c.providerAlias}`,
        status: c.reviewStatus,
        to: '/care',
      })),
      ...feedIssues.map((t) => ({
        id: t.id,
        date: t.txDate,
        type: 'Feed Issue',
        title: `${t.refCode} · Issued ${t.quantity} ${t.unit}`,
        detail: `${feedItems.find((f) => f.id === t.feedItemId)?.name ?? t.feedItemId}`,
        status: 'Posted',
        to: '/feed',
      })),
      ...scSales.map((s) => ({
        id: s.id,
        date: s.movementDate,
        type: s.movementType,
        title: `${s.refCode} · ${s.buyerAlias}`,
        detail: s.totalAmount > 0 ? `${formatINR(s.totalAmount, sym)} · ${s.animalIds.length} animal(s)` : `${s.animalIds.length} animal(s)`,
        status: s.status,
        to: '/sales',
      })),
    ]
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .slice(0, 8);

    return {
      activeCount: activeAnimals.length,
      goats,
      sheep,
      sold,
      herdCount: scHerds.length,
      births,
      newborns,
      overdueCare,
      pendingCare,
      lowStockFeed,
      feedIssueCount: feedIssues.length,
      feedIssuedCost,
      pendingSales,
      totalSalesVal,
      totalReceivables,
      totalExpenses,
      totalReceipts,
      byHerd,
      statusPie,
      costBreakdown,
      timeline,
    };
  }, [animals, herds, breedingRecords, careRecords, feedItems, feedTransactions, salesTransfers, costEntries, activeBranchId, sym]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Farm Operations Dashboard"
        description={`Live summary derived from stored local records · Scope: ${activeBranchName}`}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => navigate('/assistant')}>
              <Bot className="h-3.5 w-3.5" /> Local Assistant
            </Button>
            <Button variant="secondary" size="sm" onClick={() => navigate('/sales')}>
              <ArrowLeftRight className="h-3.5 w-3.5" /> Record Sale / Transfer
            </Button>
            <Button size="sm" onClick={() => navigate('/animals')}>
              <Plus className="h-3.5 w-3.5" /> Register Animal
            </Button>
          </>
        }
      />

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <StatCard
          label="Active Animals"
          value={metrics.activeCount}
          subtext={`${metrics.goats} Goat · ${metrics.sheep} Sheep · ${metrics.herdCount} Herds`}
          icon={<Tag className="h-4 w-4" />}
          tone="olive"
          onClick={() => navigate('/animals')}
        />
        <StatCard
          label="Births Recorded"
          value={metrics.births}
          subtext={`${metrics.newborns} linked newborn(s)`}
          icon={<HeartHandshake className="h-4 w-4" />}
          tone="tan"
          onClick={() => navigate('/breeding')}
        />
        <StatCard
          label="Overdue Care"
          value={metrics.overdueCare.length}
          subtext={`${metrics.pendingCare.length} pending review`}
          icon={<Stethoscope className="h-4 w-4" />}
          tone={metrics.overdueCare.length > 0 ? 'danger' : 'success'}
          onClick={() => navigate('/care')}
        />
        <StatCard
          label="Feed Alerts"
          value={metrics.lowStockFeed.length}
          subtext={`${metrics.feedIssueCount} issue logs (${formatINR(metrics.feedIssuedCost, sym)})`}
          icon={<Wheat className="h-4 w-4" />}
          tone={metrics.lowStockFeed.length > 0 ? 'warning' : 'success'}
          onClick={() => navigate('/feed')}
        />
        <StatCard
          label="Posted Sales"
          value={formatINR(metrics.totalSalesVal, sym)}
          subtext={`${metrics.pendingSales.length} pending · ${formatINR(metrics.totalReceivables, sym)} due`}
          icon={<ArrowLeftRight className="h-4 w-4" />}
          tone="info"
          onClick={() => navigate('/sales')}
        />
        <StatCard
          label="Recorded Expenses"
          value={formatINR(metrics.totalExpenses, sym)}
          subtext={`Receipts: ${formatINR(metrics.totalReceipts, sym)}`}
          icon={<Wallet className="h-4 w-4" />}
          tone="tan"
          onClick={() => navigate('/costs')}
        />
      </div>

      {/* Actionable Operational Queue */}
      <Card>
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-[var(--accent-tan)]" />
            <h2 className="font-serif text-base font-semibold">Operational Queue &amp; Exceptions</h2>
          </div>
          <span className="text-xs text-[var(--text-muted)]">Click any item to review</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => navigate('/care')}
            className="text-left rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-3 hover:border-[var(--accent-olive)] transition cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">Care Follow-ups</span>
              <Badge tone={metrics.overdueCare.length > 0 ? 'danger' : 'success'}>
                {metrics.overdueCare.length} overdue
              </Badge>
            </div>
            <p className="mt-1.5 text-xs text-[var(--text-muted)]">
              {metrics.overdueCare.length > 0
                ? `${metrics.overdueCare[0].refCode} (${metrics.overdueCare[0].careLabel}) passed entered follow-up date.`
                : 'No overdue follow-up care entries in current scope.'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => navigate('/feed')}
            className="text-left rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-3 hover:border-[var(--accent-olive)] transition cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">Feed &amp; Stock Alerts</span>
              <Badge tone={metrics.lowStockFeed.length > 0 ? 'warning' : 'success'}>
                {metrics.lowStockFeed.length} alert(s)
              </Badge>
            </div>
            <p className="mt-1.5 text-xs text-[var(--text-muted)]">
              {metrics.lowStockFeed.length > 0
                ? metrics.lowStockFeed.map((f) => `${f.sku} (${f.status})`).slice(0, 2).join(', ')
                : 'All active feed lots are above reorder threshold.'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => navigate('/sales')}
            className="text-left rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-3 hover:border-[var(--accent-olive)] transition cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">Pending Sales Approvals</span>
              <Badge tone={metrics.pendingSales.length > 0 ? 'warning' : 'success'}>
                {metrics.pendingSales.length} pending
              </Badge>
            </div>
            <p className="mt-1.5 text-xs text-[var(--text-muted)]">
              {metrics.pendingSales.length > 0
                ? `${metrics.pendingSales[0].refCode} awaiting owner approval (${metrics.pendingSales[0].buyerAlias}).`
                : 'No pending transfer or sale drafts waiting.'}
            </p>
          </button>
        </div>
      </Card>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="font-serif text-base font-semibold">Active Animals by Herd Group</h2>
              <p className="text-xs text-[var(--text-muted)]">Current recorded headcount vs pen target capacity</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/animals')}>
              Registry <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.byHerd} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="active" name="Active Headcount" fill="#5B673D" radius={[4, 4, 0, 0]} />
                <Bar dataKey="capacity" name="Target Capacity" fill="#DDD4C2" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <div className="mb-3">
            <h2 className="font-serif text-base font-semibold">Registry Status Mix</h2>
            <p className="text-xs text-[var(--text-muted)]">Non-archived animal records</p>
          </div>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={metrics.statusPie} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={2}>
                  {metrics.statusPie.map((_, idx) => (
                    <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap gap-2 mt-2">
            {metrics.statusPie.map((s, idx) => (
              <span key={s.name} className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }} />
                {s.name}: <strong>{s.value}</strong>
              </span>
            ))}
          </div>
        </Card>
      </div>

      {/* Herd Event Timeline + Costs Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-[var(--accent-olive)]" />
              <h2 className="font-serif text-base font-semibold">Herd Event Timeline</h2>
            </div>
            <span className="text-xs text-[var(--text-muted)]">Latest cross-module entries</span>
          </div>
          <div className="relative pl-4 border-l-2 border-[var(--border-subtle)] space-y-3">
            {metrics.timeline.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-4">No recorded events in current branch scope.</p>
            ) : (
              metrics.timeline.map((ev) => (
                <button
                  key={`${ev.type}-${ev.id}`}
                  type="button"
                  onClick={() => navigate(ev.to)}
                  className="relative w-full text-left rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 p-3 hover:border-[var(--accent-olive)] transition cursor-pointer"
                >
                  <span className="absolute -left-[23px] top-4 h-3 w-3 rounded-full border-2 border-[var(--bg-surface)] bg-[var(--accent-olive)]" />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-[var(--text-primary)]">{ev.title}</div>
                    <div className="flex items-center gap-1.5">
                      <Badge tone="tan">{ev.type}</Badge>
                      <Badge tone={statusTone(ev.status)}>{ev.status}</Badge>
                    </div>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                    <span>{ev.detail}</span>
                    <span className="font-mono">{formatDate(ev.date, settings.dateFormat)}</span>
                  </div>
                </button>
              ))
            )}
          </div>
        </Card>

        <Card className="flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="font-serif text-base font-semibold">Cost vs Receipts</h2>
              <p className="text-xs text-[var(--text-muted)]">Non-voided ledger totals ({settings.currencyCode})</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/costs')}>
              Ledger
            </Button>
          </div>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.costBreakdown} margin={{ top: 6, right: 8, left: -10, bottom: 2 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--text-muted)' }} />
                <YAxis tick={{ fontSize: 10, fill: 'var(--text-muted)' }} />
                <Tooltip
                  formatter={(v: number) => formatINR(v, sym)}
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="value" fill="#B38A58" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-auto pt-3 border-t border-[var(--border-subtle)] space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Recent audit entries</span>
              <span className="font-mono font-medium">{auditLog.length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Recorded net balance</span>
              <span className="font-mono font-semibold text-[var(--text-primary)]">
                {formatINR(metrics.totalReceipts - metrics.totalExpenses, sym)}
              </span>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
};
