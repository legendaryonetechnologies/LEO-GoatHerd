import type { DatabaseState } from '@/types/domain';
import { daysUntil, formatINR } from '@/lib/utils';

export interface AssistantResponse {
  query: string;
  summary: string;
  appliedFilter: string;
  metrics?: Array<{ label: string; value: string }>;
  links?: Array<{ label: string; to: string; meta?: string }>;
  abstained?: boolean;
}

export const SUGGESTED_QUESTIONS = [
  'How many active animals do we have by species?',
  'Which care follow-up dates are overdue or pending review?',
  'Which feed items are low stock or expired?',
  'Show pending sales approvals and unpaid balances.',
  'Summarize recorded breeding and birth events.',
  'Give me a cost vs sale receipt summary.',
];

export function queryLocalAssistant(question: string, db: DatabaseState, branchId: string): AssistantResponse {
  const q = question.trim().toLowerCase();
  const branchName = branchId === 'ALL'
    ? 'All Branches'
    : db.branches.find((b) => b.id === branchId)?.name ?? branchId;
  const inBranch = (bId: string) => branchId === 'ALL' || bId === branchId;

  const animals = db.animals.filter((a) => inBranch(a.branchId) && a.status !== 'Archived');
  const care = db.careRecords.filter((c) => inBranch(c.branchId) && !c.archivedAt);
  const feed = db.feedItems.filter((f) => inBranch(f.branchId) && f.status !== 'Archived');
  const sales = db.salesTransfers.filter((s) => inBranch(s.branchId));
  const breeding = db.breedingRecords.filter((b) => inBranch(b.branchId) && b.status !== 'Archived');
  const costs = db.costEntries.filter((c) => inBranch(c.branchId) && c.status !== 'Voided');

  const sym = db.settings.currencySymbol;

  if (!q) {
    return {
      query: question,
      appliedFilter: `Scope: ${branchName}`,
      summary: 'Enter a question about your animals, breeding records, care follow-ups, feed stock, sales, or costs.',
      abstained: true,
    };
  }

  // Abstain cleanly on medical/veterinary/diagnosis/recommendation prompts
  if (/(diagnos|medicine|dose|dosage|treat|cure|disease|prescri|recommend breed|what should i feed|feeding plan|predict|profit forecast|tax advice)/.test(q)) {
    return {
      query: question,
      appliedFilter: `Scope: ${branchName} · Safety/Scope Boundary`,
      summary:
        'I cannot answer this request. LEO GoatHerd is a record-only management demo and does not provide veterinary diagnosis, medicine dosage, breeding strategy, feeding recommendations, tax advice, or predictions.',
      abstained: true,
    };
  }

  // Overdue / care
  if (/(care|vaccin|overdue|follow|review)/.test(q)) {
    const overdue = care.filter((c) => {
      const d = daysUntil(c.followUpDate);
      return d !== null && d < 0 && c.reviewStatus !== 'Completed';
    });
    const pending = care.filter((c) => c.reviewStatus === 'Pending Review' || c.reviewStatus === 'Flagged');
    return {
      query: question,
      appliedFilter: `Scope: ${branchName} · Module: Care & Vaccination Register`,
      summary: `Found ${overdue.length} overdue follow-up care record(s) and ${pending.length} record(s) pending review or flagged across ${care.length} active entries.`,
      metrics: [
        { label: 'Total Care Logs', value: String(care.length) },
        { label: 'Overdue Follow-ups', value: String(overdue.length) },
        { label: 'Pending / Flagged', value: String(pending.length) },
      ],
      links: [...overdue, ...pending.filter((p) => !overdue.some((o) => o.id === p.id))]
        .slice(0, 6)
        .map((c) => {
          const anm = db.animals.find((a) => a.id === c.animalId);
          return {
            label: `${c.refCode} · ${c.careLabel} (${anm?.tagId ?? c.animalId})`,
            to: '/care',
            meta: `${c.reviewStatus}${c.followUpDate ? ` · Follow-up: ${c.followUpDate}` : ''}`,
          };
        }),
    };
  }

  // Feed / stock / expired / low
  if (/(feed|stock|low|expir|fodder|sku|supply|supplies)/.test(q)) {
    const low = feed.filter((f) => f.status === 'Low Stock' || f.status === 'Out of Stock');
    const expired = feed.filter((f) => f.status === 'Expired');
    const stockVal = feed.reduce((sum, f) => sum + f.currentStock * f.unitCost, 0);
    return {
      query: question,
      appliedFilter: `Scope: ${branchName} · Module: Feed & Supplies`,
      summary: `Out of ${feed.length} active feed/supply SKUs, ${low.length} are low/out of stock and ${expired.length} are marked expired. Estimated on-hand value: ${formatINR(stockVal, sym)}.`,
      metrics: [
        { label: 'Active SKUs', value: String(feed.length) },
        { label: 'Low / Out of Stock', value: String(low.length) },
        { label: 'Expired', value: String(expired.length) },
        { label: 'On-hand Value', value: formatINR(stockVal, sym) },
      ],
      links: [...low, ...expired].map((f) => ({
        label: `${f.sku} · ${f.name}`,
        to: '/feed',
        meta: `${f.currentStock} ${f.unit} (Reorder: ${f.reorderLevel}) · ${f.status}`,
      })),
    };
  }

  // Sales / pending / invoice / balance / unpaid
  if (/(sale|invoice|transfer|pending|approval|unpaid|balance|payment|buyer)/.test(q)) {
    const pending = sales.filter((s) => s.status === 'Pending Approval' || s.status === 'Draft');
    const postedSales = sales.filter((s) => s.movementType === 'Sale' && s.status === 'Posted');
    const totalSales = postedSales.reduce((acc, s) => acc + s.totalAmount, 0);
    const totalOutstanding = postedSales.reduce((acc, s) => acc + Math.max(0, s.totalAmount - s.paidAmount), 0);
    return {
      query: question,
      appliedFilter: `Scope: ${branchName} · Module: Transfers & Sales`,
      summary: `Found ${pending.length} pending approval/draft movement(s) and ${postedSales.length} posted sale(s) totaling ${formatINR(totalSales, sym)}, with ${formatINR(totalOutstanding, sym)} outstanding.`,
      metrics: [
        { label: 'Pending Approval', value: String(pending.length) },
        { label: 'Posted Sales', value: String(postedSales.length) },
        { label: 'Posted Value', value: formatINR(totalSales, sym) },
        { label: 'Outstanding', value: formatINR(totalOutstanding, sym) },
      ],
      links: [
        ...pending.map((s) => ({
          label: `${s.refCode} · ${s.buyerAlias}`,
          to: '/sales',
          meta: `${s.status} · ${formatINR(s.totalAmount, sym)}`,
        })),
        ...postedSales
          .filter((s) => s.totalAmount > s.paidAmount)
          .map((s) => ({
            label: `${s.invoiceRef ?? s.refCode} · ${s.buyerAlias}`,
            to: '/sales',
            meta: `Balance: ${formatINR(s.totalAmount - s.paidAmount, sym)}`,
          })),
      ].slice(0, 6),
    };
  }

  // Breeding / birth / pregnant / newborn
  if (/(breed|birth|pregnan|twin|kid|lamb|newborn|parent)/.test(q)) {
    const births = breeding.filter((b) => b.outcome === 'Live Birth' || b.outcome === 'Twin Birth');
    const reportedPreg = animals.filter((a) => a.status === 'Pregnant (Reported)');
    const newbornsLinked = breeding.reduce((sum, b) => sum + b.newbornIds.length, 0);
    return {
      query: question,
      appliedFilter: `Scope: ${branchName} · Module: Breeding & Birth Records`,
      summary: `There are ${breeding.length} active breeding records, including ${births.length} birth event(s) with ${newbornsLinked} linked newborn animal profile(s). ${reportedPreg.length} animal(s) currently show status "Pregnant (Reported)".`,
      metrics: [
        { label: 'Breeding Records', value: String(breeding.length) },
        { label: 'Birth Events', value: String(births.length) },
        { label: 'Linked Newborns', value: String(newbornsLinked) },
        { label: 'Reported Pregnant', value: String(reportedPreg.length) },
      ],
      links: breeding.slice(0, 5).map((b) => ({
        label: `${b.refCode} · ${b.outcome}`,
        to: '/breeding',
        meta: `${b.eventDate} · ${b.status}`,
      })),
    };
  }

  // Costs / expense / receipt / ledger
  if (/(cost|expense|labour|labor|receipt|spend|financial|ledger|money|inr)/.test(q)) {
    const expenses = costs.filter((c) => c.direction === 'Expense');
    const receipts = costs.filter((c) => c.direction === 'Receipt');
    const totalExp = expenses.reduce((s, c) => s + c.amount, 0);
    const totalRec = receipts.reduce((s, c) => s + c.amount, 0);
    const net = totalRec - totalExp;
    return {
      query: question,
      appliedFilter: `Scope: ${branchName} · Module: Costs & Reports`,
      summary: `Recorded expenses total ${formatINR(totalExp, sym)} across ${expenses.length} entry(s); recorded receipts total ${formatINR(totalRec, sym)} across ${receipts.length} entry(s). Net recorded balance: ${formatINR(net, sym)}.`,
      metrics: [
        { label: 'Expenses', value: formatINR(totalExp, sym) },
        { label: 'Receipts', value: formatINR(totalRec, sym) },
        { label: 'Net Balance', value: formatINR(net, sym) },
        { label: 'Ledger Entries', value: String(costs.length) },
      ],
      links: [{ label: 'Open Costs & Reports Ledger', to: '/costs', meta: `${costs.length} active entries` }],
    };
  }

  // Animals / herd / count / goat / sheep
  if (/(animal|herd|goat|sheep|count|active|sold|registry|tag|male|female)/.test(q)) {
    const active = animals.filter((a) => a.status === 'Active' || a.status === 'Pregnant (Reported)');
    const goats = active.filter((a) => a.species === 'Goat').length;
    const sheep = active.filter((a) => a.species === 'Sheep').length;
    const sold = animals.filter((a) => a.status === 'Sold').length;
    const deceased = animals.filter((a) => a.status === 'Deceased').length;
    return {
      query: question,
      appliedFilter: `Scope: ${branchName} · Module: Animal & Herd Registry`,
      summary: `You have ${active.length} active animal(s) on farm (${goats} Goat, ${sheep} Sheep). Additionally: ${sold} Sold and ${deceased} Deceased recorded in the registry.`,
      metrics: [
        { label: 'Active Animals', value: String(active.length) },
        { label: 'Goats (Active)', value: String(goats) },
        { label: 'Sheep (Active)', value: String(sheep) },
        { label: 'Sold', value: String(sold) },
      ],
      links: [
        { label: 'Open Animal & Herd Registry', to: '/animals', meta: `${animals.length} total non-archived` },
      ],
    };
  }

  return {
    query: question,
    appliedFilter: `Scope: ${branchName} · Unmatched query`,
    summary:
      'No matching rule or keyword found for that question in the simulated local assistant. Try asking about active animals, breeding/birth records, overdue care follow-ups, low-stock feed, pending sales, or cost receipts.',
    abstained: true,
  };
}
