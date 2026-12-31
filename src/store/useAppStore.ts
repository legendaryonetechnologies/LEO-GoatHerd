import { create } from 'zustand';
import type {
  Animal,
  AppSettings,
  AuditEntry,
  Branch,
  BreedingRecord,
  CareRecord,
  CommunicationDraft,
  CostEntry,
  DatabaseState,
  FeedItem,
  FeedTransaction,
  Herd,
  InvoiceLineItem,
  ModuleKey,
  RoleId,
  SaleTransferRecord,
  ToastMessage,
} from '@/types/domain';
import { dataRepository } from '@/data/repository';
import { getRoleActorLabel } from '@/lib/permissions';
import {
  generateId,
  nextRefCode,
  nowISO,
  roundMoney,
  todayISO,
} from '@/lib/utils';
import {
  validateAnimalsForSale,
  validateAnimalUniqueTag,
  validateFeedIssueStock,
  validateFollowUpSequence,
} from '@/lib/validators';

interface ActionResult<T = void> {
  ok: boolean;
  error?: string;
  data?: T;
}

interface AppStore extends DatabaseState {
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;

  // Session & View
  setActiveRole: (role: RoleId) => void;
  setActiveBranchId: (branchId: string) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  toggleTheme: () => void;
  toggleSidebar: () => void;

  // Branches
  addBranch: (input: Omit<Branch, 'id'>) => ActionResult<Branch>;
  updateBranch: (id: string, patch: Partial<Branch>) => ActionResult;

  // Herds
  addHerd: (input: Omit<Herd, 'id' | 'createdAt' | 'updatedAt'>) => ActionResult<Herd>;
  updateHerd: (id: string, patch: Partial<Herd>) => ActionResult;

  // Module 01: Animals
  addAnimal: (input: Omit<Animal, 'id' | 'refCode' | 'createdAt' | 'updatedAt'>) => ActionResult<Animal>;
  updateAnimal: (id: string, patch: Partial<Animal>) => ActionResult;
  archiveAnimal: (id: string, restore?: boolean) => ActionResult;
  bulkImportAnimals: (rows: Array<Omit<Animal, 'id' | 'refCode' | 'createdAt' | 'updatedAt'>>) => ActionResult<{ added: number; skipped: number }>;

  // Module 02: Breeding
  addBreeding: (input: Omit<BreedingRecord, 'id' | 'refCode' | 'createdAt' | 'updatedAt' | 'newbornIds'> & { createNewborns?: Array<{ tagId: string; sex: 'Male' | 'Female'; nameAlias?: string; weightKgEntered?: number }> }) => ActionResult<BreedingRecord>;
  updateBreeding: (id: string, patch: Partial<BreedingRecord>) => ActionResult;
  reviewBreeding: (id: string) => ActionResult;

  // Module 03: Care
  addCare: (input: Omit<CareRecord, 'id' | 'refCode' | 'createdAt' | 'updatedAt'>) => ActionResult<CareRecord>;
  updateCare: (id: string, patch: Partial<CareRecord>) => ActionResult;
  reviewCare: (id: string, status: CareRecord['reviewStatus']) => ActionResult;
  archiveCare: (id: string, restore?: boolean) => ActionResult;

  // Module 04: Feed & Supplies
  addFeedItem: (input: Omit<FeedItem, 'id' | 'refCode' | 'status' | 'createdAt' | 'updatedAt'>) => ActionResult<FeedItem>;
  updateFeedItem: (id: string, patch: Partial<FeedItem>) => ActionResult;
  postFeedTransaction: (input: {
    feedItemId: string;
    txType: 'Receive' | 'Issue' | 'Adjustment';
    quantity: number;
    herdId?: string;
    txDate: string;
    referenceLot: string;
    unitCostSnapshot?: number;
    notes?: string;
    createCostEntry?: boolean;
  }) => ActionResult<FeedTransaction>;
  reverseFeedTransaction: (txId: string, reason: string) => ActionResult;

  // Module 05: Transfers & Sales
  createSaleTransfer: (input: {
    branchId: string;
    movementType: SaleTransferRecord['movementType'];
    animalIds: string[];
    targetBranchId?: string;
    targetHerdId?: string;
    movementDate: string;
    buyerAlias: string;
    agreedRate: number;
    discountAmount: number;
    taxLabel: string;
    taxPercent: number;
    extraCharges: number;
    depositAmount: number;
    paidAmount: number;
    handoverNote?: string;
    notes?: string;
    lineItems: InvoiceLineItem[];
    postImmediately?: boolean;
  }) => ActionResult<SaleTransferRecord>;
  approveAndPostSale: (id: string) => ActionResult;
  recordSalePayment: (id: string, additionalAmount: number) => ActionResult;
  reverseSaleTransfer: (id: string, reason: string) => ActionResult;
  markHandover: (id: string, status: SaleTransferRecord['handoverStatus'], note?: string) => ActionResult;

  // Module 06: Costs & Reports Ledger
  addCostEntry: (input: Omit<CostEntry, 'id' | 'refCode' | 'amount' | 'createdAt' | 'updatedAt'>) => ActionResult<CostEntry>;
  updateCostEntry: (id: string, patch: Partial<CostEntry>) => ActionResult;
  voidCostEntry: (id: string, reason: string) => ActionResult;

  // Communications
  addCommunication: (input: Omit<CommunicationDraft, 'id' | 'refCode' | 'createdAt' | 'updatedAt'>) => ActionResult<CommunicationDraft>;
  updateCommunication: (id: string, patch: Partial<CommunicationDraft>) => ActionResult;
  deleteCommunication: (id: string) => ActionResult;

  // Backup / Restore / Reset
  restoreFromBackup: (rawJson: string) => ActionResult;
  resetDemoData: () => void;
}

function computeFeedStatus(item: Pick<FeedItem, 'currentStock' | 'reorderLevel' | 'expiryDate' | 'status'>): FeedItem['status'] {
  if (item.status === 'Archived') return 'Archived';
  if (item.expiryDate && item.expiryDate < todayISO()) return 'Expired';
  if (item.currentStock <= 0) return 'Out of Stock';
  if (item.currentStock <= item.reorderLevel) return 'Low Stock';
  return 'In Stock';
}

function makeAudit(
  state: DatabaseState,
  branchId: string,
  module: ModuleKey,
  action: string,
  summary: string,
  entityRef?: string
): AuditEntry {
  return {
    id: generateId('AUD'),
    timestamp: nowISO(),
    actorRole: state.activeRole,
    actorName: getRoleActorLabel(state.activeRole),
    branchId,
    module,
    action,
    entityRef,
    summary,
  };
}

function persist(next: DatabaseState): DatabaseState {
  const stamped = { ...next, lastUpdated: nowISO() };
  dataRepository.save(stamped);
  return stamped;
}

function extractDb(s: AppStore): DatabaseState {
  return {
    schemaVersion: s.schemaVersion,
    lastUpdated: s.lastUpdated,
    activeRole: s.activeRole,
    activeBranchId: s.activeBranchId,
    settings: s.settings,
    branches: s.branches,
    herds: s.herds,
    animals: s.animals,
    breedingRecords: s.breedingRecords,
    careRecords: s.careRecords,
    feedItems: s.feedItems,
    feedTransactions: s.feedTransactions,
    salesTransfers: s.salesTransfers,
    costEntries: s.costEntries,
    communications: s.communications,
    auditLog: s.auditLog,
  };
}

const initialDb = dataRepository.load();

export const useAppStore = create<AppStore>((set, get) => ({
  ...initialDb,
  toasts: [],

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  pushToast: (toast) => {
    const id = generateId('TST');
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...toast, id }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 4000);
  },

  setActiveRole: (role) => {
    set((s) => {
      const db = extractDb(s);
      const next = persist({
        ...db,
        activeRole: role,
        auditLog: [makeAudit(db, db.activeBranchId, 'settings', 'SWITCH_ROLE', `Switched demo role to ${role}.`), ...db.auditLog].slice(0, 200),
      });
      return next;
    });
    get().pushToast({ type: 'info', title: 'Demo role switched', description: getRoleActorLabel(role) });
  },

  setActiveBranchId: (branchId) => {
    set((s) => persist({ ...extractDb(s), activeBranchId: branchId }));
  },

  updateSettings: (patch) => {
    set((s) => {
      const db = extractDb(s);
      const nextSettings = { ...db.settings, ...patch };
      const next = persist({
        ...db,
        settings: nextSettings,
        auditLog: [makeAudit(db, db.activeBranchId, 'settings', 'UPDATE_SETTINGS', 'Updated application settings.'), ...db.auditLog].slice(0, 200),
      });
      return next;
    });
    get().pushToast({ type: 'success', title: 'Settings saved locally' });
  },

  toggleTheme: () => {
    const current = get().settings.theme;
    const nextTheme = current === 'dark' ? 'light' : 'dark';
    set((s) => persist({ ...extractDb(s), settings: { ...s.settings, theme: nextTheme } }));
  },

  toggleSidebar: () => {
    set((s) => persist({ ...extractDb(s), settings: { ...s.settings, sidebarCollapsed: !s.settings.sidebarCollapsed } }));
  },

  addBranch: (input) => {
    const db = extractDb(get());
    if (db.branches.some((b) => b.code.toLowerCase() === input.code.trim().toLowerCase())) {
      return { ok: false, error: `Branch code "${input.code}" already exists.` };
    }
    const branch: Branch = { ...input, id: generateId('BR') };
    set(persist({
      ...db,
      branches: [...db.branches, branch],
      auditLog: [makeAudit(db, branch.id, 'settings', 'CREATE_BRANCH', `Added branch ${branch.name} (${branch.code}).`, branch.code), ...db.auditLog].slice(0, 200),
    }));
    get().pushToast({ type: 'success', title: 'Branch added', description: branch.name });
    return { ok: true, data: branch };
  },

  updateBranch: (id, patch) => {
    const db = extractDb(get());
    set(persist({
      ...db,
      branches: db.branches.map((b) => (b.id === id ? { ...b, ...patch } : b)),
      auditLog: [makeAudit(db, id, 'settings', 'UPDATE_BRANCH', `Updated branch ${id}.`), ...db.auditLog].slice(0, 200),
    }));
    get().pushToast({ type: 'success', title: 'Branch updated' });
    return { ok: true };
  },

  addHerd: (input) => {
    const db = extractDb(get());
    if (db.herds.some((h) => h.code.toLowerCase() === input.code.trim().toLowerCase())) {
      return { ok: false, error: `Herd code "${input.code}" already exists.` };
    }
    const ts = nowISO();
    const herd: Herd = { ...input, id: generateId('HRD'), createdAt: ts, updatedAt: ts };
    set(persist({
      ...db,
      herds: [herd, ...db.herds],
      auditLog: [makeAudit(db, herd.branchId, 'animals', 'CREATE_HERD', `Created herd group ${herd.name}.`, herd.code), ...db.auditLog].slice(0, 200),
    }));
    get().pushToast({ type: 'success', title: 'Herd created', description: herd.name });
    return { ok: true, data: herd };
  },

  updateHerd: (id, patch) => {
    const db = extractDb(get());
    const target = db.herds.find((h) => h.id === id);
    if (!target) return { ok: false, error: 'Herd not found.' };
    set(persist({
      ...db,
      herds: db.herds.map((h) => (h.id === id ? { ...h, ...patch, updatedAt: nowISO() } : h)),
      auditLog: [makeAudit(db, target.branchId, 'animals', 'UPDATE_HERD', `Updated herd ${target.name}.`, target.code), ...db.auditLog].slice(0, 200),
    }));
    get().pushToast({ type: 'success', title: 'Herd updated' });
    return { ok: true };
  },

  addAnimal: (input) => {
    const db = extractDb(get());
    const tagErr = validateAnimalUniqueTag(input.tagId, db.animals);
    if (tagErr) return { ok: false, error: tagErr };
    const year = new Date().getFullYear().toString();
    const refCode = nextRefCode(db.settings.numberingPrefix.animal, db.animals.map((a) => a.refCode), year);
    const ts = nowISO();
    const animal: Animal = {
      ...input,
      id: generateId('ANM'),
      refCode,
      createdAt: ts,
      updatedAt: ts,
    };
    set(persist({
      ...db,
      animals: [animal, ...db.animals],
      auditLog: [makeAudit(db, animal.branchId, 'animals', 'CREATE_ANIMAL', `Registered ${animal.tagId} (${animal.breedLabel}).`, animal.refCode), ...db.auditLog].slice(0, 200),
    }));
    get().pushToast({ type: 'success', title: 'Animal registered', description: `${animal.tagId} · ${animal.refCode}` });
    return { ok: true, data: animal };
  },

  updateAnimal: (id, patch) => {
    const db = extractDb(get());
    const existing = db.animals.find((a) => a.id === id);
    if (!existing) return { ok: false, error: 'Animal not found.' };
    if (patch.tagId) {
      const tagErr = validateAnimalUniqueTag(patch.tagId, db.animals, id);
      if (tagErr) return { ok: false, error: tagErr };
    }
    const updated: Animal = { ...existing, ...patch, updatedAt: nowISO() };
    set(persist({
      ...db,
      animals: db.animals.map((a) => (a.id === id ? updated : a)),
      auditLog: [makeAudit(db, updated.branchId, 'animals', 'UPDATE_ANIMAL', `Updated animal ${updated.tagId}.`, updated.refCode), ...db.auditLog].slice(0, 200),
    }));
    get().pushToast({ type: 'success', title: 'Animal profile updated', description: updated.tagId });
    return { ok: true };
  },

  archiveAnimal: (id, restore = false) => {
    const db = extractDb(get());
    const existing = db.animals.find((a) => a.id === id);
    if (!existing) return { ok: false, error: 'Animal not found.' };
    const nextStatus = restore ? 'Active' : 'Archived';
    set(persist({
      ...db,
      animals: db.animals.map((a) =>
        a.id === id
          ? { ...a, status: nextStatus, archivedAt: restore ? undefined : nowISO(), updatedAt: nowISO() }
          : a
      ),
      auditLog: [makeAudit(db, existing.branchId, 'animals', restore ? 'RESTORE_ANIMAL' : 'ARCHIVE_ANIMAL', `${restore ? 'Restored' : 'Archived'} ${existing.tagId}.`, existing.refCode), ...db.auditLog].slice(0, 200),
    }));
    get().pushToast({ type: 'info', title: restore ? 'Animal restored' : 'Animal archived', description: existing.tagId });
    return { ok: true };
  },

  bulkImportAnimals: (rows) => {
    const db = extractDb(get());
    let added = 0;
    let skipped = 0;
    const newAnimals: Animal[] = [...db.animals];
    const year = new Date().getFullYear().toString();
    const ts = nowISO();

    for (const row of rows) {
      if (validateAnimalUniqueTag(row.tagId, newAnimals)) {
        skipped++;
        continue;
      }
      const refCode = nextRefCode(db.settings.numberingPrefix.animal, newAnimals.map((a) => a.refCode), year);
      newAnimals.unshift({
        ...row,
        id: generateId('ANM'),
        refCode,
        createdAt: ts,
        updatedAt: ts,
      });
      added++;
    }
    if (added > 0) {
      set(persist({
        ...db,
        animals: newAnimals,
        auditLog: [makeAudit(db, db.activeBranchId, 'animals', 'IMPORT_ANIMALS', `Imported ${added} animals via CSV/Excel (${skipped} skipped).`), ...db.auditLog].slice(0, 200),
      }));
    }
    get().pushToast({ type: added > 0 ? 'success' : 'warning', title: 'Import complete', description: `${added} added, ${skipped} skipped.` });
    return { ok: true, data: { added, skipped } };
  },

  addBreeding: (input) => {
    const db = extractDb(get());
    const dam = db.animals.find((a) => a.id === input.damId);
    if (!dam) return { ok: false, error: 'Selected dam animal not found.' };
    if (dam.status === 'Sold' || dam.status === 'Deceased') {
      return { ok: false, error: `Cannot log breeding event for ${dam.tagId} (${dam.status}).` };
    }
    if (input.sireId) {
      const sire = db.animals.find((a) => a.id === input.sireId);
      if (!sire) return { ok: false, error: 'Selected sire animal not found.' };
      if (sire.id === dam.id) return { ok: false, error: 'Sire and dam cannot be the same animal.' };
    }

    const year = new Date().getFullYear().toString();
    const refCode = nextRefCode(db.settings.numberingPrefix.breeding, db.breedingRecords.map((b) => b.refCode), year);
    const ts = nowISO();

    let animals = [...db.animals];
    const newbornIds: string[] = [];
    const createdTags: string[] = [];

    // Atomically create newborn animal profiles if provided
    if (input.createNewborns && input.createNewborns.length > 0) {
      for (const nb of input.createNewborns) {
        if (!nb.tagId.trim()) continue;
        const dup = validateAnimalUniqueTag(nb.tagId, animals);
        if (dup) return { ok: false, error: dup };
        const aRef = nextRefCode(db.settings.numberingPrefix.animal, animals.map((a) => a.refCode), year);
        const newborn: Animal = {
          id: generateId('ANM'),
          refCode: aRef,
          tagId: nb.tagId.trim(),
          nameAlias: nb.nameAlias?.trim() || undefined,
          species: dam.species,
          breedLabel: dam.breedLabel,
          sex: nb.sex,
          birthDate: input.eventDate,
          enteredAgeLabel: 'Newborn',
          weightKgEntered: nb.weightKgEntered,
          herdId: input.herdId,
          branchId: input.branchId,
          sireId: input.sireId || undefined,
          damId: dam.id,
          locationLabel: dam.locationLabel,
          originType: 'Born on Farm',
          status: 'Active',
          notes: `Auto-linked from breeding/birth record ${refCode}.`,
          createdAt: ts,
          updatedAt: ts,
        };
        animals.unshift(newborn);
        newbornIds.push(newborn.id);
        createdTags.push(newborn.tagId);
      }
    }

    // Update dam status if reported pregnant
    if (input.outcome === 'Reported Pregnant') {
      animals = animals.map((a) => (a.id === dam.id ? { ...a, status: 'Pregnant (Reported)', updatedAt: ts } : a));
    } else if ((input.outcome === 'Live Birth' || input.outcome === 'Twin Birth') && dam.status === 'Pregnant (Reported)') {
      animals = animals.map((a) => (a.id === dam.id ? { ...a, status: 'Active', updatedAt: ts } : a));
    }

    const { createNewborns: _, ...rest } = input;
    const record: BreedingRecord = {
      ...rest,
      id: generateId('BRD'),
      refCode,
      newbornIds,
      newbornTagsText: createdTags.length > 0 ? createdTags.join(', ') : input.newbornTagsText,
      createdAt: ts,
      updatedAt: ts,
    };

    const salesTransfers = [...db.salesTransfers];
    if (newbornIds.length > 0) {
      const mRef = nextRefCode(db.settings.numberingPrefix.sale, salesTransfers.map((m) => m.refCode), year);
      salesTransfers.unshift({
        id: generateId('MOV'),
        refCode: mRef,
        branchId: input.branchId,
        movementType: 'Birth Entry',
        animalIds: newbornIds,
        movementDate: input.eventDate,
        buyerAlias: `Internal Birth Intake (${refCode})`,
        agreedRate: 0,
        discountAmount: 0,
        taxLabel: 'N/A',
        taxPercent: 0,
        taxAmount: 0,
        extraCharges: 0,
        totalAmount: 0,
        depositAmount: 0,
        paidAmount: 0,
        paymentStatus: 'Not Applicable',
        handoverStatus: 'Handed Over',
        status: 'Posted',
        lineItems: [],
        approvedBy: getRoleActorLabel(db.activeRole),
        approvedAt: ts,
        notes: `Linked birth intake from ${refCode}.`,
        createdAt: ts,
        updatedAt: ts,
      });
    }

    set(persist({
      ...db,
      animals,
      salesTransfers,
      breedingRecords: [record, ...db.breedingRecords],
      auditLog: [makeAudit(db, record.branchId, 'breeding', 'CREATE_BREEDING', `Logged ${record.outcome} for ${dam.tagId}${createdTags.length ? ` (${createdTags.length} newborn linked)` : ''}.`, record.refCode), ...db.auditLog].slice(0, 200),
    }));
    get().pushToast({
      type: 'success',
      title: 'Breeding record saved',
      description: createdTags.length ? `${refCode} + ${createdTags.length} newborn profile(s)` : refCode,
    });
    return { ok: true, data: record };
  },

  updateBreeding: (id, patch) => {
    const db = extractDb(get());
    const target = db.breedingRecords.find((b) => b.id === id);
    if (!target) return { ok: false, error: 'Breeding record not found.' };
    set(persist({
      ...db,
      breedingRecords: db.breedingRecords.map((b) => (b.id === id ? { ...b, ...patch, updatedAt: nowISO() } : b)),
      auditLog: [makeAudit(db, target.branchId, 'breeding', 'UPDATE_BREEDING', `Updated breeding record ${target.refCode}.`, target.refCode), ...db.auditLog].slice(0, 200),
    }));
    get().pushToast({ type: 'success', title: 'Breeding record updated' });
    return { ok: true };
  },

  reviewBreeding: (id) => {
    const db = extractDb(get());
    const target = db.breedingRecords.find((b) => b.id === id);
    if (!target) return { ok: false, error: 'Breeding record not found.' };
    set(persist({
      ...db,
      breedingRecords: db.breedingRecords.map((b) =>
        b.id === id
          ? { ...b, status: 'Reviewed', reviewedBy: getRoleActorLabel(db.activeRole), reviewedAt: todayISO(), updatedAt: nowISO() }
          : b
      ),
      auditLog: [makeAudit(db, target.branchId, 'breeding', 'REVIEW_BREEDING', `Reviewed ${target.refCode}.`, target.refCode), ...db.auditLog].slice(0, 200),
    }));
    get().pushToast({ type: 'success', title: 'Marked reviewed', description: target.refCode });
    return { ok: true };
  },

  addCare: (input) => {
    const db = extractDb(get());
    const seqErr = validateFollowUpSequence(input.eventDate, input.followUpDate);
    if (seqErr) return { ok: false, error: seqErr };
    const animal = db.animals.find((a) => a.id === input.animalId);
    if (!animal) return { ok: false, error: 'Linked animal not found.' };
    const year = new Date().getFullYear().toString();
    const refCode = nextRefCode(db.settings.numberingPrefix.care, db.careRecords.map((c) => c.refCode), year);
    const ts = nowISO();
    const record: CareRecord = {
      ...input,
      id: generateId('CAR'),
      refCode,
      createdAt: ts,
      updatedAt: ts,
    };
    set(persist({
      ...db,
      careRecords: [record, ...db.careRecords],
      auditLog: [makeAudit(db, record.branchId, 'care', 'CREATE_CARE', `Logged "${record.careLabel}" for ${animal.tagId}.`, record.refCode), ...db.auditLog].slice(0, 200),
    }));
    get().pushToast({ type: 'success', title: 'Care entry recorded', description: `${record.refCode} · ${animal.tagId}` });
    return { ok: true, data: record };
  },

  updateCare: (id, patch) => {
    const db = extractDb(get());
    const target = db.careRecords.find((c) => c.id === id);
    if (!target) return { ok: false, error: 'Care record not found.' };
    const seqErr = validateFollowUpSequence(
      patch.eventDate ?? target.eventDate,
      patch.followUpDate ?? target.followUpDate
    );
    if (seqErr) return { ok: false, error: seqErr };
    set(persist({
      ...db,
      careRecords: db.careRecords.map((c) => (c.id === id ? { ...c, ...patch, updatedAt: nowISO() } : c)),
      auditLog: [makeAudit(db, target.branchId, 'care', 'UPDATE_CARE', `Updated care record ${target.refCode}.`, target.refCode), ...db.auditLog].slice(0, 200),
    }));
    get().pushToast({ type: 'success', title: 'Care entry updated' });
    return { ok: true };
  },

  reviewCare: (id, status) => {
    const db = extractDb(get());
    const target = db.careRecords.find((c) => c.id === id);
    if (!target) return { ok: false, error: 'Care record not found.' };
    set(persist({
      ...db,
      careRecords: db.careRecords.map((c) =>
        c.id === id
          ? {
              ...c,
              reviewStatus: status,
              reviewedBy: getRoleActorLabel(db.activeRole),
              reviewedAt: todayISO(),
              updatedAt: nowISO(),
            }
          : c
      ),
      auditLog: [makeAudit(db, target.branchId, 'care', 'REVIEW_CARE', `Set ${target.refCode} status to ${status}.`, target.refCode), ...db.auditLog].slice(0, 200),
    }));
    get().pushToast({ type: 'success', title: `Care marked ${status}`, description: target.refCode });
    return { ok: true };
  },

  archiveCare: (id, restore = false) => {
    const db = extractDb(get());
    const target = db.careRecords.find((c) => c.id === id);
    if (!target) return { ok: false, error: 'Care record not found.' };
    set(persist({
      ...db,
      careRecords: db.careRecords.map((c) =>
        c.id === id ? { ...c, archivedAt: restore ? undefined : nowISO(), updatedAt: nowISO() } : c
      ),
      auditLog: [makeAudit(db, target.branchId, 'care', restore ? 'RESTORE_CARE' : 'ARCHIVE_CARE', `${restore ? 'Restored' : 'Archived'} ${target.refCode}.`, target.refCode), ...db.auditLog].slice(0, 200),
    }));
    return { ok: true };
  },

  addFeedItem: (input) => {
    const db = extractDb(get());
    if (db.feedItems.some((f) => f.sku.toLowerCase() === input.sku.trim().toLowerCase() && f.branchId === input.branchId)) {
      return { ok: false, error: `SKU "${input.sku}" already exists in this branch.` };
    }
    const refCode = nextRefCode(db.settings.numberingPrefix.feed, db.feedItems.map((f) => f.refCode));
    const ts = nowISO();
    const status = computeFeedStatus({ ...input, status: 'In Stock' });
    const item: FeedItem = {
      ...input,
      id: generateId('FDS'),
      refCode,
      status,
      createdAt: ts,
      updatedAt: ts,
    };
    const year = new Date().getFullYear().toString();
    const txList = [...db.feedTransactions];
    if (item.currentStock > 0) {
      txList.unshift({
        id: generateId('FTX'),
        refCode: nextRefCode('FTX', txList.map((t) => t.refCode), year),
        branchId: item.branchId,
        feedItemId: item.id,
        txType: 'Receive',
        quantity: item.currentStock,
        unit: item.unit,
        unitCostSnapshot: item.unitCost,
        totalCost: roundMoney(item.currentStock * item.unitCost),
        txDate: todayISO(),
        referenceLot: item.receivedLot,
        recordedBy: getRoleActorLabel(db.activeRole),
        notes: 'Opening lot receipt on item creation.',
        createdAt: ts,
      });
    }
    set(persist({
      ...db,
      feedItems: [item, ...db.feedItems],
      feedTransactions: txList,
      auditLog: [makeAudit(db, item.branchId, 'feed', 'CREATE_FEED_ITEM', `Added feed SKU ${item.sku} (${item.name}).`, item.refCode), ...db.auditLog].slice(0, 200),
    }));
    get().pushToast({ type: 'success', title: 'Feed item added', description: `${item.sku} · ${item.name}` });
    return { ok: true, data: item };
  },

  updateFeedItem: (id, patch) => {
    const db = extractDb(get());
    const target = db.feedItems.find((f) => f.id === id);
    if (!target) return { ok: false, error: 'Feed item not found.' };
    const merged = { ...target, ...patch };
    merged.status = computeFeedStatus(merged);
    merged.updatedAt = nowISO();
    set(persist({
      ...db,
      feedItems: db.feedItems.map((f) => (f.id === id ? merged : f)),
      auditLog: [makeAudit(db, target.branchId, 'feed', 'UPDATE_FEED_ITEM', `Updated feed SKU ${target.sku}.`, target.refCode), ...db.auditLog].slice(0, 200),
    }));
    get().pushToast({ type: 'success', title: 'Feed SKU updated' });
    return { ok: true };
  },

  postFeedTransaction: (input) => {
    const db = extractDb(get());
    const item = db.feedItems.find((f) => f.id === input.feedItemId);
    if (!item) return { ok: false, error: 'Feed item not found.' };
    if (input.quantity <= 0) return { ok: false, error: 'Quantity must be positive.' };

    let nextStock = item.currentStock;
    if (input.txType === 'Issue') {
      const err = validateFeedIssueStock(item, input.quantity);
      if (err) return { ok: false, error: err };
      nextStock = roundMoney(item.currentStock - input.quantity);
    } else if (input.txType === 'Receive') {
      nextStock = roundMoney(item.currentStock + input.quantity);
    } else {
      // Adjustment sets positive stock addition/correction safely
      nextStock = roundMoney(Math.max(0, input.quantity));
    }

    const unitCost = input.unitCostSnapshot ?? item.unitCost;
    const totalCost = roundMoney(input.quantity * unitCost);
    const year = new Date().getFullYear().toString();
    const ts = nowISO();
    const tx: FeedTransaction = {
      id: generateId('FTX'),
      refCode: nextRefCode('FTX', db.feedTransactions.map((t) => t.refCode), year),
      branchId: item.branchId,
      feedItemId: item.id,
      txType: input.txType,
      quantity: input.quantity,
      unit: item.unit,
      unitCostSnapshot: unitCost,
      totalCost,
      herdId: input.herdId,
      txDate: input.txDate,
      referenceLot: input.referenceLot,
      recordedBy: getRoleActorLabel(db.activeRole),
      notes: input.notes,
      createdAt: ts,
    };

    const updatedItem: FeedItem = {
      ...item,
      currentStock: nextStock,
      receivedLot: input.txType === 'Receive' ? input.referenceLot : item.receivedLot,
      unitCost: input.txType === 'Receive' ? unitCost : item.unitCost,
      updatedAt: ts,
    };
    updatedItem.status = computeFeedStatus(updatedItem);

    let costEntries = [...db.costEntries];
    if (input.createCostEntry && input.txType === 'Receive' && totalCost > 0) {
      costEntries.unshift({
        id: generateId('CST'),
        refCode: nextRefCode(db.settings.numberingPrefix.cost, costEntries.map((c) => c.refCode), year),
        branchId: item.branchId,
        period: input.txDate.slice(0, 7),
        entryDate: input.txDate,
        direction: 'Expense',
        category: 'Feed Purchase',
        description: `${item.name} Lot ${input.referenceLot} (${input.quantity} ${item.unit})`,
        feedCostComponent: totalCost,
        labourComponent: 0,
        otherComponent: 0,
        amount: totalCost,
        paidAmount: totalCost,
        partyAlias: item.supplierAlias,
        linkedFeedTxId: tx.id,
        status: 'Posted',
        createdAt: ts,
        updatedAt: ts,
      });
    }

    set(persist({
      ...db,
      feedItems: db.feedItems.map((f) => (f.id === item.id ? updatedItem : f)),
      feedTransactions: [tx, ...db.feedTransactions],
      costEntries,
      auditLog: [makeAudit(db, item.branchId, 'feed', `FEED_${input.txType.toUpperCase()}`, `${input.txType} ${input.quantity} ${item.unit} of ${item.sku}.`, tx.refCode), ...db.auditLog].slice(0, 200),
    }));
    get().pushToast({
      type: 'success',
      title: `Feed ${input.txType} posted`,
      description: `${item.sku}: new stock ${nextStock} ${item.unit}`,
    });
    return { ok: true, data: tx };
  },

  reverseFeedTransaction: (txId, reason) => {
    const db = extractDb(get());
    const orig = db.feedTransactions.find((t) => t.id === txId);
    if (!orig) return { ok: false, error: 'Transaction not found.' };
    if (orig.txType === 'Reversal') return { ok: false, error: 'Cannot reverse a reversal entry.' };
    if (db.feedTransactions.some((t) => t.reversedTxId === txId)) {
      return { ok: false, error: 'Transaction has already been reversed.' };
    }
    const item = db.feedItems.find((f) => f.id === orig.feedItemId);
    if (!item) return { ok: false, error: 'Linked feed item not found.' };

    const delta = orig.txType === 'Issue' ? orig.quantity : -orig.quantity;
    if (item.currentStock + delta < 0) {
      return { ok: false, error: 'Reversal would create negative stock.' };
    }
    const nextStock = roundMoney(item.currentStock + delta);
    const year = new Date().getFullYear().toString();
    const ts = nowISO();
    const rev: FeedTransaction = {
      id: generateId('FTX'),
      refCode: nextRefCode('FTX', db.feedTransactions.map((t) => t.refCode), year),
      branchId: item.branchId,
      feedItemId: item.id,
      txType: 'Reversal',
      quantity: orig.quantity,
      unit: orig.unit,
      unitCostSnapshot: orig.unitCostSnapshot,
      totalCost: orig.totalCost,
      herdId: orig.herdId,
      txDate: todayISO(),
      referenceLot: orig.referenceLot,
      recordedBy: getRoleActorLabel(db.activeRole),
      notes: `Reversal of ${orig.refCode}: ${reason}`,
      reversedTxId: orig.id,
      createdAt: ts,
    };
    const updatedItem = { ...item, currentStock: nextStock, updatedAt: ts };
    updatedItem.status = computeFeedStatus(updatedItem);

    set(persist({
      ...db,
      feedItems: db.feedItems.map((f) => (f.id === item.id ? updatedItem : f)),
      feedTransactions: [rev, ...db.feedTransactions],
      auditLog: [makeAudit(db, item.branchId, 'feed', 'REVERSE_FEED_TX', `Reversed ${orig.refCode}: ${reason}`, rev.refCode), ...db.auditLog].slice(0, 200),
    }));
    get().pushToast({ type: 'warning', title: 'Transaction reversed', description: rev.refCode });
    return { ok: true };
  },

  createSaleTransfer: (input) => {
    const db = extractDb(get());
    if (input.movementType === 'Sale' || input.movementType === 'Transfer Out' || input.movementType === 'Death / Loss') {
      const allocErr = validateAnimalsForSale(input.animalIds, db.animals, db.salesTransfers);
      if (allocErr) return { ok: false, error: allocErr };
    }
    if (input.movementType === 'Transfer Out' && !input.targetBranchId) {
      return { ok: false, error: 'Destination branch is required for Transfer Out.' };
    }

    const subtotal = roundMoney(input.agreedRate);
    const discount = roundMoney(Math.max(0, input.discountAmount));
    const taxable = Math.max(0, subtotal - discount);
    const taxAmount = input.movementType === 'Sale' ? roundMoney((taxable * Math.max(0, input.taxPercent)) / 100) : 0;
    const extra = roundMoney(Math.max(0, input.extraCharges));
    const totalAmount = input.movementType === 'Sale' ? roundMoney(taxable + taxAmount + extra) : 0;
    const paidAmount = input.movementType === 'Sale' ? roundMoney(Math.min(totalAmount, Math.max(0, input.paidAmount))) : 0;

    const year = new Date().getFullYear().toString();
    const refCode = nextRefCode(db.settings.numberingPrefix.sale, db.salesTransfers.map((s) => s.refCode), year);
    const invoiceRef =
      input.movementType === 'Sale'
        ? nextRefCode(db.settings.numberingPrefix.invoice, db.salesTransfers.map((s) => s.invoiceRef || '').filter(Boolean))
        : undefined;

    const ts = nowISO();
    const status: SaleTransferRecord['status'] = input.postImmediately ? 'Posted' : 'Pending Approval';
    const paymentStatus: SaleTransferRecord['paymentStatus'] =
      input.movementType !== 'Sale'
        ? 'Not Applicable'
        : paidAmount >= totalAmount && totalAmount > 0
          ? 'Paid'
          : paidAmount > 0
            ? 'Partially Paid'
            : 'Unpaid';

    const rec: SaleTransferRecord = {
      id: generateId('MOV'),
      refCode,
      branchId: input.branchId,
      movementType: input.movementType,
      animalIds: input.animalIds,
      targetBranchId: input.targetBranchId,
      targetHerdId: input.targetHerdId,
      movementDate: input.movementDate,
      buyerAlias: input.buyerAlias,
      agreedRate: subtotal,
      discountAmount: discount,
      taxLabel: input.taxLabel,
      taxPercent: input.taxPercent,
      taxAmount,
      extraCharges: extra,
      totalAmount,
      depositAmount: roundMoney(input.depositAmount),
      paidAmount,
      invoiceRef,
      paymentStatus,
      handoverStatus: input.postImmediately ? 'Handed Over' : 'Pending',
      handoverNote: input.handoverNote,
      status,
      lineItems: input.lineItems,
      approvedBy: input.postImmediately ? getRoleActorLabel(db.activeRole) : undefined,
      approvedAt: input.postImmediately ? ts : undefined,
      notes: input.notes,
      createdAt: ts,
      updatedAt: ts,
    };

    let animals = [...db.animals];
    let costEntries = [...db.costEntries];

    if (input.postImmediately) {
      animals = applyMovementToAnimals(animals, rec, ts);
      if (rec.movementType === 'Sale' && rec.totalAmount > 0) {
        costEntries.unshift(buildSaleReceiptEntry(rec, db, year, ts));
      }
    }

    set(persist({
      ...db,
      animals,
      costEntries,
      salesTransfers: [rec, ...db.salesTransfers],
      auditLog: [makeAudit(db, rec.branchId, 'sales', input.postImmediately ? 'POST_MOVEMENT' : 'CREATE_MOVEMENT_PENDING', `${rec.movementType} ${rec.refCode} (${rec.animalIds.length} animal(s)).`, rec.refCode), ...db.auditLog].slice(0, 200),
    }));
    get().pushToast({
      type: 'success',
      title: input.postImmediately ? `${rec.movementType} posted` : 'Submitted for approval',
      description: rec.invoiceRef ? `${rec.refCode} · ${rec.invoiceRef}` : rec.refCode,
    });
    return { ok: true, data: rec };
  },

  approveAndPostSale: (id) => {
    const db = extractDb(get());
    const rec = db.salesTransfers.find((s) => s.id === id);
    if (!rec) return { ok: false, error: 'Record not found.' };
    if (rec.status === 'Posted') return { ok: false, error: 'Record is already posted.' };
    if (rec.status === 'Reversed' || rec.status === 'Cancelled') {
      return { ok: false, error: 'Cannot post a reversed or cancelled record.' };
    }
    const ts = nowISO();
    const posted: SaleTransferRecord = {
      ...rec,
      status: 'Posted',
      handoverStatus: rec.movementType === 'Death / Loss' ? 'Cancelled' : 'Handed Over',
      approvedBy: getRoleActorLabel(db.activeRole),
      approvedAt: ts,
      updatedAt: ts,
    };
    const animals = applyMovementToAnimals(db.animals, posted, ts);
    const year = new Date().getFullYear().toString();
    const costEntries = [...db.costEntries];
    if (posted.movementType === 'Sale' && posted.totalAmount > 0 && !costEntries.some((c) => c.linkedSaleId === posted.id)) {
      costEntries.unshift(buildSaleReceiptEntry(posted, db, year, ts));
    }

    set(persist({
      ...db,
      animals,
      costEntries,
      salesTransfers: db.salesTransfers.map((s) => (s.id === id ? posted : s)),
      auditLog: [makeAudit(db, posted.branchId, 'sales', 'APPROVE_MOVEMENT', `Approved & posted ${posted.refCode}.`, posted.refCode), ...db.auditLog].slice(0, 200),
    }));
    get().pushToast({ type: 'success', title: 'Approved & posted', description: posted.refCode });
    return { ok: true };
  },

  recordSalePayment: (id, additionalAmount) => {
    const db = extractDb(get());
    const rec = db.salesTransfers.find((s) => s.id === id);
    if (!rec) return { ok: false, error: 'Sale record not found.' };
    if (additionalAmount <= 0) return { ok: false, error: 'Payment amount must be greater than zero.' };
    const nextPaid = roundMoney(Math.min(rec.totalAmount, rec.paidAmount + additionalAmount));
    const paymentStatus: SaleTransferRecord['paymentStatus'] = nextPaid >= rec.totalAmount ? 'Paid' : 'Partially Paid';

    const updatedRec = { ...rec, paidAmount: nextPaid, paymentStatus, updatedAt: nowISO() };
    const costEntries = db.costEntries.map((c) =>
      c.linkedSaleId === id ? { ...c, paidAmount: nextPaid, updatedAt: nowISO() } : c
    );

    set(persist({
      ...db,
      costEntries,
      salesTransfers: db.salesTransfers.map((s) => (s.id === id ? updatedRec : s)),
      auditLog: [makeAudit(db, rec.branchId, 'sales', 'RECORD_PAYMENT', `Recorded payment of ${db.settings.currencySymbol}${additionalAmount} on ${rec.refCode}.`, rec.refCode), ...db.auditLog].slice(0, 200),
    }));
    get().pushToast({ type: 'success', title: 'Payment recorded', description: `${rec.refCode} · ${paymentStatus}` });
    return { ok: true };
  },

  reverseSaleTransfer: (id, reason) => {
    const db = extractDb(get());
    const rec = db.salesTransfers.find((s) => s.id === id);
    if (!rec) return { ok: false, error: 'Record not found.' };
    if (rec.status === 'Reversed') return { ok: false, error: 'Already reversed.' };
    const ts = nowISO();

    // Restore animal status when reversing a posted sale/death
    const animals = db.animals.map((a) => {
      if (!rec.animalIds.includes(a.id)) return a;
      if (rec.movementType === 'Sale' || rec.movementType === 'Death / Loss') {
        return { ...a, status: 'Active' as const, updatedAt: ts };
      }
      if (rec.movementType === 'Transfer Out') {
        return { ...a, branchId: rec.branchId, status: 'Active' as const, updatedAt: ts };
      }
      return a;
    });

    const costEntries = db.costEntries.map((c) =>
      c.linkedSaleId === id ? { ...c, status: 'Voided' as const, notes: `Voided on reversal of ${rec.refCode}: ${reason}`, updatedAt: ts } : c
    );

    set(persist({
      ...db,
      animals,
      costEntries,
      salesTransfers: db.salesTransfers.map((s) =>
        s.id === id
          ? {
              ...s,
              status: 'Reversed',
              paymentStatus: s.movementType === 'Sale' ? 'Reversed' : 'Not Applicable',
              handoverStatus: 'Cancelled',
              reversalReason: reason,
              updatedAt: ts,
            }
          : s
      ),
      auditLog: [makeAudit(db, rec.branchId, 'sales', 'REVERSE_MOVEMENT', `Reversed ${rec.refCode}: ${reason}`, rec.refCode), ...db.auditLog].slice(0, 200),
    }));
    get().pushToast({ type: 'warning', title: 'Movement reversed', description: `${rec.refCode} reversed and animal(s) restored.` });
    return { ok: true };
  },

  markHandover: (id, status, note) => {
    const db = extractDb(get());
    const rec = db.salesTransfers.find((s) => s.id === id);
    if (!rec) return { ok: false, error: 'Record not found.' };
    set(persist({
      ...db,
      salesTransfers: db.salesTransfers.map((s) =>
        s.id === id ? { ...s, handoverStatus: status, handoverNote: note ?? s.handoverNote, updatedAt: nowISO() } : s
      ),
    }));
    get().pushToast({ type: 'info', title: `Handover updated: ${status}` });
    return { ok: true };
  },

  addCostEntry: (input) => {
    const db = extractDb(get());
    const amount = roundMoney(input.feedCostComponent + input.labourComponent + input.otherComponent);
    if (amount <= 0) return { ok: false, error: 'Total cost/receipt amount must be greater than zero.' };
    const year = new Date().getFullYear().toString();
    const refCode = nextRefCode(db.settings.numberingPrefix.cost, db.costEntries.map((c) => c.refCode), year);
    const ts = nowISO();
    const entry: CostEntry = {
      ...input,
      id: generateId('CST'),
      refCode,
      amount,
      paidAmount: roundMoney(Math.min(amount, Math.max(0, input.paidAmount))),
      createdAt: ts,
      updatedAt: ts,
    };
    set(persist({
      ...db,
      costEntries: [entry, ...db.costEntries],
      auditLog: [makeAudit(db, entry.branchId, 'costs', 'CREATE_COST', `Logged ${entry.direction}: ${entry.description} (${db.settings.currencySymbol}${entry.amount}).`, entry.refCode), ...db.auditLog].slice(0, 200),
    }));
    get().pushToast({ type: 'success', title: `${entry.direction} recorded`, description: entry.refCode });
    return { ok: true, data: entry };
  },

  updateCostEntry: (id, patch) => {
    const db = extractDb(get());
    const target = db.costEntries.find((c) => c.id === id);
    if (!target) return { ok: false, error: 'Entry not found.' };
    const merged = { ...target, ...patch, updatedAt: nowISO() };
    merged.amount = roundMoney(merged.feedCostComponent + merged.labourComponent + merged.otherComponent);
    merged.paidAmount = roundMoney(Math.min(merged.amount, Math.max(0, merged.paidAmount)));
    set(persist({
      ...db,
      costEntries: db.costEntries.map((c) => (c.id === id ? merged : c)),
    }));
    get().pushToast({ type: 'success', title: 'Ledger entry updated' });
    return { ok: true };
  },

  voidCostEntry: (id, reason) => {
    const db = extractDb(get());
    const target = db.costEntries.find((c) => c.id === id);
    if (!target) return { ok: false, error: 'Entry not found.' };
    set(persist({
      ...db,
      costEntries: db.costEntries.map((c) =>
        c.id === id ? { ...c, status: 'Voided', notes: `${c.notes ? c.notes + ' | ' : ''}Voided: ${reason}`, updatedAt: nowISO() } : c
      ),
      auditLog: [makeAudit(db, target.branchId, 'costs', 'VOID_COST', `Voided ${target.refCode}: ${reason}`, target.refCode), ...db.auditLog].slice(0, 200),
    }));
    get().pushToast({ type: 'warning', title: 'Entry voided', description: target.refCode });
    return { ok: true };
  },

  addCommunication: (input) => {
    const db = extractDb(get());
    const year = new Date().getFullYear().toString();
    const refCode = nextRefCode('COM', db.communications.map((c) => c.refCode), year);
    const ts = nowISO();
    const draft: CommunicationDraft = { ...input, id: generateId('COM'), refCode, createdAt: ts, updatedAt: ts };
    set(persist({
      ...db,
      communications: [draft, ...db.communications],
      auditLog: [makeAudit(db, draft.branchId, 'communications', 'CREATE_DRAFT', `Created local ${draft.channel} draft for ${draft.recipientAlias}.`, draft.refCode), ...db.auditLog].slice(0, 200),
    }));
    get().pushToast({ type: 'success', title: 'Local draft saved', description: draft.refCode });
    return { ok: true, data: draft };
  },

  updateCommunication: (id, patch) => {
    const db = extractDb(get());
    set(persist({
      ...db,
      communications: db.communications.map((c) => (c.id === id ? { ...c, ...patch, updatedAt: nowISO() } : c)),
    }));
    get().pushToast({ type: 'success', title: 'Draft updated' });
    return { ok: true };
  },

  deleteCommunication: (id) => {
    const db = extractDb(get());
    set(persist({ ...db, communications: db.communications.filter((c) => c.id !== id) }));
    get().pushToast({ type: 'info', title: 'Draft deleted' });
    return { ok: true };
  },

  restoreFromBackup: (rawJson) => {
    const res = dataRepository.validateAndParseBackup(rawJson);
    if (!res.ok) {
      get().pushToast({ type: 'error', title: 'Restore failed', description: res.error });
      return { ok: false, error: res.error };
    }
    const next = persist(res.data);
    set(next);
    get().pushToast({ type: 'success', title: 'Backup restored successfully', description: 'All validated records loaded.' });
    return { ok: true };
  },

  resetDemoData: () => {
    const seed = dataRepository.reset();
    set(seed);
    get().pushToast({ type: 'info', title: 'Demo data reset', description: 'Restored initial fictional seed dataset.' });
  },
}));

function applyMovementToAnimals(animals: Animal[], rec: SaleTransferRecord, ts: string): Animal[] {
  return animals.map((a) => {
    if (!rec.animalIds.includes(a.id)) return a;
    if (rec.movementType === 'Sale') {
      return { ...a, status: 'Sold' as const, updatedAt: ts };
    }
    if (rec.movementType === 'Death / Loss') {
      return { ...a, status: 'Deceased' as const, updatedAt: ts };
    }
    if (rec.movementType === 'Transfer Out' && rec.targetBranchId) {
      return {
        ...a,
        branchId: rec.targetBranchId,
        herdId: rec.targetHerdId || a.herdId,
        updatedAt: ts,
      };
    }
    return a;
  });
}

function buildSaleReceiptEntry(rec: SaleTransferRecord, db: DatabaseState, year: string, ts: string): CostEntry {
  return {
    id: generateId('CST'),
    refCode: nextRefCode(db.settings.numberingPrefix.cost, db.costEntries.map((c) => c.refCode), year),
    branchId: rec.branchId,
    animalId: rec.animalIds[0],
    period: rec.movementDate.slice(0, 7),
    entryDate: rec.movementDate,
    direction: 'Receipt',
    category: 'Sale Receipt',
    description: `Sale receipt ${rec.invoiceRef ?? rec.refCode} (${rec.animalIds.length} animal(s))`,
    feedCostComponent: 0,
    labourComponent: 0,
    otherComponent: rec.totalAmount,
    amount: rec.totalAmount,
    paidAmount: rec.paidAmount,
    partyAlias: rec.buyerAlias,
    linkedSaleId: rec.id,
    status: 'Posted',
    createdAt: ts,
    updatedAt: ts,
  };
}
