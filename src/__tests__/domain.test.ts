import { describe, expect, it } from 'vitest';
import { createSeedData } from '@/data/seed';
import { validateDatabaseIntegrity } from '@/data/repository';
import {
  validateAnimalsForSale,
  validateAnimalUniqueTag,
  validateFeedIssueStock,
  validateFollowUpSequence,
} from '@/lib/validators';
import { queryLocalAssistant } from '@/lib/assistant';
import { hasPermission } from '@/lib/permissions';
import { roundMoney } from '@/lib/utils';

describe('LEO GoatHerd domain validation', () => {
  const seed = createSeedData();

  it('rejects duplicate animal tag IDs', () => {
    const err = validateAnimalUniqueTag('TN-ERD-101', seed.animals);
    expect(err).toContain('already assigned');
    const ok = validateAnimalUniqueTag('TN-ERD-999', seed.animals);
    expect(ok).toBeNull();
  });

  it('enforces care follow-up date sequence', () => {
    expect(validateFollowUpSequence('2026-10-10', '2026-10-05')).not.toBeNull();
    expect(validateFollowUpSequence('2026-10-10', '2026-10-15')).toBeNull();
    expect(validateFollowUpSequence('2026-10-10', undefined)).toBeNull();
  });

  it('prevents issuing more feed than available stock', () => {
    const hay = seed.feedItems.find((f) => f.sku === 'FD-HAY-BL')!;
    expect(validateFeedIssueStock(hay, hay.currentStock + 1)).toContain('Insufficient stock');
    expect(validateFeedIssueStock(hay, 1)).toBeNull();
    expect(validateFeedIssueStock(hay, 0)).not.toBeNull();
  });

  it('prevents selling already sold or deceased animals', () => {
    const soldAnimal = seed.animals.find((a) => a.status === 'Sold')!;
    const deceasedAnimal = seed.animals.find((a) => a.status === 'Deceased')!;
    expect(validateAnimalsForSale([soldAnimal.id], seed.animals, seed.salesTransfers)).toContain('already marked Sold');
    expect(validateAnimalsForSale([deceasedAnimal.id], seed.animals, seed.salesTransfers)).toContain('Deceased');
  });

  it('prevents double-allocating an animal in a pending sale', () => {
    const pendingSale = seed.salesTransfers.find((s) => s.status === 'Pending Approval')!;
    const animalId = pendingSale.animalIds[0];
    expect(validateAnimalsForSale([animalId], seed.animals, seed.salesTransfers)).toContain('already allocated');
    expect(validateAnimalsForSale([animalId], seed.animals, seed.salesTransfers, pendingSale.id)).toBeNull();
  });

  it('validates JSON backup integrity safely', () => {
    expect(validateDatabaseIntegrity(seed).ok).toBe(true);
    expect(validateDatabaseIntegrity({}).ok).toBe(false);
    const broken = {
      ...seed,
      animals: [{ ...seed.animals[0], branchId: 'UNKNOWN-BRANCH' }],
    };
    const res = validateDatabaseIntegrity(broken);
    expect(res.ok).toBe(false);
  });

  it('grounds local assistant in stored data and abstains on medical advice', () => {
    const res = queryLocalAssistant('How many active animals?', seed, 'ALL');
    expect(res.abstained).toBeFalsy();
    expect(res.metrics?.[0]?.label).toBe('Active Animals');

    const abst = queryLocalAssistant('What medicine dosage should I prescribe?', seed, 'ALL');
    expect(abst.abstained).toBe(true);
  });

  it('enforces demo role permissions matrix', () => {
    expect(hasPermission('super_admin', 'settings', 'configure')).toBe(true);
    expect(hasPermission('stock_clerk', 'feed', 'create')).toBe(true);
    expect(hasPermission('stock_clerk', 'breeding', 'create')).toBe(false);
    expect(hasPermission('employee', 'costs', 'view')).toBe(false);
  });

  it('rounds currency safely to 2 decimals', () => {
    expect(roundMoney(10.005)).toBe(10.01);
    expect(roundMoney(19500 * 0.18)).toBe(3510);
  });
});
