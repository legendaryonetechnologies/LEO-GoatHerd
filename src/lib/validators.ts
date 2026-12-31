import { z } from 'zod';
import type { Animal, FeedItem, SaleTransferRecord } from '@/types/domain';

export const animalSchema = z.object({
  tagId: z.string().trim().min(2, 'Tag ID is required (min 2 chars)').max(40),
  nameAlias: z.string().trim().max(60).optional(),
  species: z.enum(['Goat', 'Sheep']),
  breedLabel: z.string().trim().min(2, 'Species/breed label is required').max(60),
  sex: z.enum(['Male', 'Female']),
  birthDate: z.string().optional(),
  enteredAgeLabel: z.string().trim().min(1, 'Age or birth date label is required').max(40),
  weightKgEntered: z.number().min(0, 'Weight cannot be negative').max(250, 'Weight seems too high').optional(),
  herdId: z.string().min(1, 'Herd is required'),
  branchId: z.string().min(1, 'Branch is required'),
  sireId: z.string().optional(),
  damId: z.string().optional(),
  parentRefText: z.string().max(80).optional(),
  locationLabel: z.string().trim().min(1, 'Location is required').max(60),
  originType: z.enum(['Born on Farm', 'Purchased', 'Transferred In', 'Opening Stock']),
  acquisitionCost: z.number().min(0, 'Cost cannot be negative').optional(),
  status: z.enum(['Active', 'Pregnant (Reported)', 'Sold', 'Transferred', 'Deceased', 'Archived']),
  notes: z.string().max(500).optional(),
});

export const breedingSchema = z.object({
  branchId: z.string().min(1, 'Branch is required'),
  herdId: z.string().min(1, 'Herd is required'),
  damId: z.string().min(1, 'Primary animal (Dam) is required'),
  sireId: z.string().optional(),
  eventDate: z.string().min(1, 'Event date is required'),
  outcome: z.enum([
    'Paired / Recorded',
    'Reported Pregnant',
    'Live Birth',
    'Twin Birth',
    'No Birth Recorded',
    'Loss Recorded',
    'Pending Review',
  ]),
  birthRecordRef: z.string().max(40).optional(),
  newbornTagsText: z.string().max(120).optional(),
  supervisorAlias: z.string().trim().min(2, 'Supervisor is required').max(60),
  status: z.enum(['Draft', 'Recorded', 'Reviewed', 'Archived']),
  notes: z.string().max(500).optional(),
});

export const careSchema = z.object({
  branchId: z.string().min(1, 'Branch is required'),
  animalId: z.string().min(1, 'Animal is required'),
  careLabel: z.string().trim().min(2, 'Care/vaccine label is required').max(80),
  category: z.enum(['Vaccination Log', 'General Care', 'Hoof / Grooming', 'Observation', 'Weighing Note']),
  eventDate: z.string().min(1, 'Event date is required'),
  providerAlias: z.string().trim().min(2, 'Provider alias is required').max(60),
  followUpDate: z.string().optional(),
  notes: z.string().max(600).optional(),
  reviewStatus: z.enum(['Pending Review', 'Reviewed', 'Flagged', 'Completed']),
});

export const feedItemSchema = z.object({
  sku: z.string().trim().min(2, 'SKU is required').max(30),
  name: z.string().trim().min(2, 'Item name is required').max(80),
  category: z.enum(['Dry Fodder', 'Concentrate', 'Green Fodder', 'Mineral Block', 'Barn Supply']),
  branchId: z.string().min(1, 'Branch is required'),
  receivedLot: z.string().trim().min(2, 'Received lot is required').max(40),
  unit: z.enum(['kg', 'bag (50 kg)', 'bale', 'litre', 'pack']),
  currentStock: z.number().min(0, 'Stock cannot be negative'),
  reorderLevel: z.number().min(0, 'Reorder level cannot be negative'),
  unitCost: z.number().min(0, 'Unit cost cannot be negative'),
  supplierAlias: z.string().trim().min(2, 'Supplier alias is required').max(60),
  expiryDate: z.string().optional(),
  notes: z.string().max(400).optional(),
});

export const feedTxSchema = z.object({
  feedItemId: z.string().min(1, 'Feed SKU is required'),
  txType: z.enum(['Receive', 'Issue', 'Adjustment']),
  quantity: z.number().positive('Quantity must be greater than 0'),
  herdId: z.string().optional(),
  txDate: z.string().min(1, 'Date is required'),
  referenceLot: z.string().trim().min(1, 'Lot reference is required').max(40),
  notes: z.string().max(300).optional(),
});

export const costSchema = z.object({
  branchId: z.string().min(1, 'Branch is required'),
  herdId: z.string().optional(),
  animalId: z.string().optional(),
  period: z.string().regex(/^\d{4}-\d{2}$/, 'Period must be YYYY-MM'),
  entryDate: z.string().min(1, 'Date is required'),
  direction: z.enum(['Expense', 'Receipt']),
  category: z.enum([
    'Feed Purchase',
    'Labour',
    'Shed & Maintenance',
    'Transport',
    'Utilities',
    'Care / Service Fee',
    'Animal Purchase',
    'Sale Receipt',
    'Other',
  ]),
  description: z.string().trim().min(2, 'Description is required').max(120),
  feedCostComponent: z.number().min(0),
  labourComponent: z.number().min(0),
  otherComponent: z.number().min(0),
  paidAmount: z.number().min(0),
  partyAlias: z.string().trim().min(2, 'Party alias is required').max(60),
  notes: z.string().max(400).optional(),
});

export function validateAnimalUniqueTag(
  tagId: string,
  animals: Animal[],
  excludeId?: string
): string | null {
  const normalized = tagId.trim().toLowerCase();
  const conflict = animals.find(
    (a) => a.id !== excludeId && a.tagId.trim().toLowerCase() === normalized
  );
  return conflict ? `Tag ID "${tagId}" is already assigned to ${conflict.refCode}.` : null;
}

export function validateFollowUpSequence(eventDate: string, followUpDate?: string): string | null {
  if (!followUpDate) return null;
  if (followUpDate < eventDate) {
    return 'Follow-up date cannot be earlier than the event date.';
  }
  return null;
}

export function validateFeedIssueStock(item: FeedItem, quantity: number): string | null {
  if (quantity <= 0) return 'Quantity must be greater than zero.';
  if (quantity > item.currentStock) {
    return `Insufficient stock. Available: ${item.currentStock} ${item.unit}, requested: ${quantity} ${item.unit}.`;
  }
  return null;
}

export function validateAnimalsForSale(
  animalIds: string[],
  animals: Animal[],
  existingSales: SaleTransferRecord[],
  excludeSaleId?: string
): string | null {
  if (animalIds.length === 0) return 'Select at least one animal.';
  const uniqueIds = new Set(animalIds);
  if (uniqueIds.size !== animalIds.length) return 'Duplicate animals selected in the same entry.';

  for (const id of animalIds) {
    const animal = animals.find((a) => a.id === id);
    if (!animal) return `Animal ID "${id}" not found.`;
    if (animal.status === 'Sold') {
      return `${animal.tagId} (${animal.refCode}) is already marked Sold and cannot be allocated again.`;
    }
    if (animal.status === 'Deceased') {
      return `${animal.tagId} (${animal.refCode}) is recorded Deceased and cannot be moved or sold.`;
    }
    if (animal.status === 'Archived') {
      return `${animal.tagId} (${animal.refCode}) is archived.`;
    }

    const activeSale = existingSales.find(
      (s) =>
        s.id !== excludeSaleId &&
        s.movementType === 'Sale' &&
        (s.status === 'Draft' || s.status === 'Pending Approval' || s.status === 'Posted') &&
        s.animalIds.includes(id)
    );
    if (activeSale) {
      return `${animal.tagId} is already allocated in ${activeSale.refCode} (${activeSale.status}).`;
    }
  }
  return null;
}
