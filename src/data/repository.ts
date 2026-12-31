import type { DatabaseState } from '@/types/domain';
import { createSeedData, SCHEMA_VERSION } from '@/data/seed';

export const STORAGE_KEY = 'leo_goatherd_db_v1';

/**
 * Central repository contract.
 * A future production backend (REST/GraphQL/SQL) can implement this interface
 * without redesigning the UI or domain logic layers.
 * Note: Current LocalStorage implementation is for frontend demonstration only
 * and does not provide production-grade security or multi-user concurrency.
 */
export interface IDataRepository {
  load(): DatabaseState;
  save(state: DatabaseState): void;
  reset(): DatabaseState;
  exportJSON(state: DatabaseState): string;
  validateAndParseBackup(rawJson: string): { ok: true; data: DatabaseState } | { ok: false; error: string };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function validateDatabaseIntegrity(raw: unknown): { ok: true; data: DatabaseState } | { ok: false; error: string } {
  if (!isObject(raw)) {
    return { ok: false, error: 'Backup file must be a JSON object.' };
  }
  const requiredArrays = [
    'branches',
    'herds',
    'animals',
    'breedingRecords',
    'careRecords',
    'feedItems',
    'feedTransactions',
    'salesTransfers',
    'costEntries',
    'communications',
    'auditLog',
  ];
  for (const key of requiredArrays) {
    if (!Array.isArray(raw[key])) {
      return { ok: false, error: `Backup is missing valid "${key}" collection.` };
    }
  }
  if (!isObject(raw.settings)) {
    return { ok: false, error: 'Backup is missing valid "settings" object.' };
  }

  const state = raw as unknown as DatabaseState;
  if (typeof state.schemaVersion !== 'number') {
    return { ok: false, error: 'Backup is missing numeric schemaVersion.' };
  }

  // Referential integrity checks
  const branchIds = new Set(state.branches.map((b) => b.id));
  const herdIds = new Set(state.herds.map((h) => h.id));
  const animalIds = new Set(state.animals.map((a) => a.id));
  const feedIds = new Set(state.feedItems.map((f) => f.id));

  for (const h of state.herds) {
    if (!branchIds.has(h.branchId)) {
      return { ok: false, error: `Herd "${h.code}" references unknown branchId "${h.branchId}".` };
    }
  }
  for (const a of state.animals) {
    if (!branchIds.has(a.branchId)) {
      return { ok: false, error: `Animal "${a.tagId}" references unknown branchId "${a.branchId}".` };
    }
    if (!herdIds.has(a.herdId)) {
      return { ok: false, error: `Animal "${a.tagId}" references unknown herdId "${a.herdId}".` };
    }
  }
  for (const tx of state.feedTransactions) {
    if (!feedIds.has(tx.feedItemId)) {
      return { ok: false, error: `Feed transaction "${tx.refCode}" references unknown feedItemId "${tx.feedItemId}".` };
    }
  }
  for (const c of state.careRecords) {
    if (!animalIds.has(c.animalId)) {
      return { ok: false, error: `Care record "${c.refCode}" references unknown animalId "${c.animalId}".` };
    }
  }

  // Ensure schema version normalized
  state.schemaVersion = SCHEMA_VERSION;
  return { ok: true, data: state };
}

class LocalStorageRepository implements IDataRepository {
  load(): DatabaseState {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seed = createSeedData();
        this.save(seed);
        return seed;
      }
      const parsed = JSON.parse(raw);
      const validated = validateDatabaseIntegrity(parsed);
      if (validated.ok) {
        return validated.data;
      }
      console.warn('Corrupt local database detected; initializing fresh seed.', validated.error);
      const seed = createSeedData();
      this.save(seed);
      return seed;
    } catch {
      const seed = createSeedData();
      return seed;
    }
  }

  save(state: DatabaseState): void {
    try {
      const payload = {
        ...state,
        lastUpdated: new Date().toISOString(),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (err) {
      console.error('Failed to persist state to localStorage', err);
    }
  }

  reset(): DatabaseState {
    const seed = createSeedData();
    this.save(seed);
    return seed;
  }

  exportJSON(state: DatabaseState): string {
    return JSON.stringify(
      {
        exportedBy: 'LEO GoatHerd (Powered by Legendary One)',
        exportedAt: new Date().toISOString(),
        ...state,
      },
      null,
      2
    );
  }

  validateAndParseBackup(rawJson: string): { ok: true; data: DatabaseState } | { ok: false; error: string } {
    try {
      const parsed = JSON.parse(rawJson);
      return validateDatabaseIntegrity(parsed);
    } catch {
      return { ok: false, error: 'Invalid JSON syntax. Please select a valid LEO GoatHerd backup file.' };
    }
  }
}

export const dataRepository: IDataRepository = new LocalStorageRepository();
