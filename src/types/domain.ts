export type RoleId =
  | 'super_admin'
  | 'business_admin'
  | 'farm_owner'
  | 'herd_supervisor'
  | 'livestock_recorder'
  | 'stock_clerk'
  | 'sales_user'
  | 'employee';

export interface RoleDefinition {
  id: RoleId;
  name: string;
  description: string;
  badgeColor: 'olive' | 'tan' | 'info' | 'neutral';
}

export type PermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'approve'
  | 'review'
  | 'archive'
  | 'export'
  | 'configure';

export type ModuleKey =
  | 'dashboard'
  | 'animals'
  | 'breeding'
  | 'care'
  | 'feed'
  | 'sales'
  | 'costs'
  | 'reports'
  | 'assistant'
  | 'communications'
  | 'settings';

export interface Branch {
  id: string;
  code: string;
  name: string;
  locationLabel: string;
  managerAlias: string;
  capacity: number;
  active: boolean;
  notes?: string;
}

export interface Herd {
  id: string;
  code: string;
  name: string;
  branchId: string;
  speciesGroup: 'Goat' | 'Sheep' | 'Mixed';
  locationLabel: string;
  supervisorAlias: string;
  targetCapacity: number;
  status: 'Active' | 'Resting' | 'Quarantine' | 'Archived';
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type AnimalStatus = 'Active' | 'Pregnant (Reported)' | 'Sold' | 'Transferred' | 'Deceased' | 'Archived';
export type SpeciesType = 'Goat' | 'Sheep';
export type SexType = 'Male' | 'Female';

export interface Animal {
  id: string;
  refCode: string; // e.g., ANM-2026-001
  tagId: string; // Unique physical ear tag e.g., TN-ERD-101
  nameAlias?: string;
  species: SpeciesType;
  breedLabel: string; // User-entered free text label (no recommendation)
  sex: SexType;
  birthDate?: string; // ISO date if entered
  enteredAgeLabel: string; // e.g., "14 months"
  weightKgEntered?: number; // Optional recorded measurement
  herdId: string;
  branchId: string;
  sireId?: string; // Parent animal ID when known
  damId?: string; // Parent animal ID when known
  parentRefText?: string; // Fallback free text if outside herd
  locationLabel: string;
  originType: 'Born on Farm' | 'Purchased' | 'Transferred In' | 'Opening Stock';
  acquisitionCost?: number;
  status: AnimalStatus;
  notes?: string;
  archivedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type BreedingOutcome =
  | 'Paired / Recorded'
  | 'Reported Pregnant'
  | 'Live Birth'
  | 'Twin Birth'
  | 'No Birth Recorded'
  | 'Loss Recorded'
  | 'Pending Review';

export interface BreedingRecord {
  id: string;
  refCode: string; // e.g., BRD-2026-001
  branchId: string;
  herdId: string;
  damId: string;
  sireId?: string;
  eventDate: string;
  outcome: BreedingOutcome;
  birthRecordRef?: string;
  newbornIds: string[]; // Linked animal IDs
  newbornTagsText?: string;
  supervisorAlias: string;
  status: 'Draft' | 'Recorded' | 'Reviewed' | 'Archived';
  notes?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CareRecord {
  id: string;
  refCode: string; // e.g., CAR-2026-001
  branchId: string;
  animalId: string; // Linked animal ID
  herdId: string;
  careLabel: string; // User-entered label e.g., "Deworming Entry", "FMD Vaccine Log"
  category: 'Vaccination Log' | 'General Care' | 'Hoof / Grooming' | 'Observation' | 'Weighing Note';
  eventDate: string;
  providerAlias: string;
  followUpDate?: string; // Manually entered staff date (no schedule recommendation)
  notes?: string;
  reviewStatus: 'Pending Review' | 'Reviewed' | 'Flagged' | 'Completed';
  reviewedBy?: string;
  reviewedAt?: string;
  archivedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type FeedUnit = 'kg' | 'bag (50 kg)' | 'bale' | 'litre' | 'pack';

export interface FeedItem {
  id: string;
  refCode: string; // e.g., FDS-001
  sku: string;
  name: string;
  category: 'Dry Fodder' | 'Concentrate' | 'Green Fodder' | 'Mineral Block' | 'Barn Supply';
  branchId: string;
  receivedLot: string;
  unit: FeedUnit;
  currentStock: number;
  reorderLevel: number;
  unitCost: number; // INR per unit
  supplierAlias: string;
  expiryDate?: string;
  status: 'In Stock' | 'Low Stock' | 'Out of Stock' | 'Expired' | 'Archived';
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FeedTransaction {
  id: string;
  refCode: string; // e.g., FTX-2026-001
  branchId: string;
  feedItemId: string;
  txType: 'Receive' | 'Issue' | 'Adjustment' | 'Reversal';
  quantity: number; // Positive value; direction inferred from txType
  unit: FeedUnit;
  unitCostSnapshot: number;
  totalCost: number;
  herdId?: string;
  txDate: string;
  referenceLot: string;
  recordedBy: string;
  notes?: string;
  reversedTxId?: string;
  createdAt: string;
}

export type MovementType = 'Sale' | 'Transfer Out' | 'Death / Loss' | 'Birth Entry';
export type MovementStatus = 'Draft' | 'Pending Approval' | 'Posted' | 'Reversed' | 'Cancelled';

export interface InvoiceLineItem {
  id: string;
  description: string;
  animalId?: string;
  quantity: number;
  unitRate: number;
  discount: number;
  taxPercent: number;
  lineTotal: number;
}

export interface SaleTransferRecord {
  id: string;
  refCode: string; // e.g., MOV-2026-001
  branchId: string;
  movementType: MovementType;
  animalIds: string[]; // Linked animals
  targetBranchId?: string; // For Transfer Out
  targetHerdId?: string; // For Transfer Out
  movementDate: string;
  buyerAlias: string; // Buyer or receiving unit alias
  agreedRate: number; // Subtotal INR
  discountAmount: number;
  taxLabel: string; // e.g., "GST (Demo)"
  taxPercent: number;
  taxAmount: number;
  extraCharges: number;
  totalAmount: number;
  depositAmount: number;
  paidAmount: number;
  invoiceRef?: string;
  paymentStatus: 'Unpaid' | 'Partially Paid' | 'Paid' | 'Not Applicable' | 'Reversed';
  handoverStatus: 'Pending' | 'Handed Over' | 'Cancelled';
  handoverNote?: string;
  status: MovementStatus;
  lineItems: InvoiceLineItem[];
  approvedBy?: string;
  approvedAt?: string;
  reversalReason?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type CostCategory =
  | 'Feed Purchase'
  | 'Labour'
  | 'Shed & Maintenance'
  | 'Transport'
  | 'Utilities'
  | 'Care / Service Fee'
  | 'Animal Purchase'
  | 'Sale Receipt'
  | 'Other';

export interface CostEntry {
  id: string;
  refCode: string; // e.g., CST-2026-001
  branchId: string;
  herdId?: string;
  animalId?: string;
  period: string; // YYYY-MM
  entryDate: string;
  direction: 'Expense' | 'Receipt';
  category: CostCategory;
  description: string;
  feedCostComponent: number;
  labourComponent: number;
  otherComponent: number;
  amount: number; // Total
  paidAmount: number;
  partyAlias: string;
  linkedSaleId?: string;
  linkedFeedTxId?: string;
  status: 'Draft' | 'Posted' | 'Voided';
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CommunicationDraft {
  id: string;
  refCode: string;
  branchId: string;
  channel: 'WhatsApp Demo' | 'Local Reminder';
  recipientAlias: string;
  eventType: 'Care Follow-up' | 'Invoice / Sale' | 'Feed Low Stock' | 'Breeding Update' | 'General Note';
  relatedRef?: string;
  message: string;
  status: 'Draft' | 'Reviewed' | 'Copied / Simulated';
  createdAt: string;
  updatedAt: string;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  actorRole: RoleId;
  actorName: string;
  branchId: string;
  module: ModuleKey;
  action: string;
  entityRef?: string;
  summary: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  description?: string;
}

export interface AppSettings {
  companyName: string;
  productName: string;
  tagline: string;
  gstinPlaceholder: string;
  defaultTaxLabel: string;
  defaultTaxPercent: number;
  currencySymbol: string;
  currencyCode: string;
  dateFormat: 'dd MMM yyyy' | 'yyyy-MM-dd' | 'dd/MM/yyyy';
  theme: 'light' | 'dark';
  sidebarCollapsed: boolean;
  defaultBranchId: string; // 'ALL' or branch id
  numberingPrefix: {
    animal: string;
    breeding: string;
    care: string;
    feed: string;
    sale: string;
    invoice: string;
    cost: string;
  };
  workingHoursLabel: string;
  contactPlaceholder: string;
  invoiceFooterNote: string;
  whatsappFooterNote: string;
  breedLabels: string[];
  careLabels: string[];
  locationLabels: string[];
}

export interface DatabaseState {
  schemaVersion: number;
  lastUpdated: string;
  activeRole: RoleId;
  activeBranchId: string; // 'ALL' or specific branch id
  settings: AppSettings;
  branches: Branch[];
  herds: Herd[];
  animals: Animal[];
  breedingRecords: BreedingRecord[];
  careRecords: CareRecord[];
  feedItems: FeedItem[];
  feedTransactions: FeedTransaction[];
  salesTransfers: SaleTransferRecord[];
  costEntries: CostEntry[];
  communications: CommunicationDraft[];
  auditLog: AuditEntry[];
}
