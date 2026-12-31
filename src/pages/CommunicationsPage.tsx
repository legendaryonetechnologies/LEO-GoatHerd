import React, { useState } from 'react';
import { Plus, Copy, CheckCircle2, Trash2, MessageSquare } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import type { CommunicationDraft } from '@/types/domain';
import { formatDate } from '@/lib/utils';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FormField,
  Modal,
  PageHeader,
  statusTone,
} from '@/components/ui/Primitives';

export const CommunicationsPage: React.FC = () => {
  const {
    communications,
    branches,
    activeBranchId,
    settings,
    addCommunication,
    updateCommunication,
    deleteCommunication,
    pushToast,
  } = useAppStore();

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    branchId: activeBranchId === 'ALL' ? branches[0]?.id ?? 'BR-ERD' : activeBranchId,
    channel: 'WhatsApp Demo' as CommunicationDraft['channel'],
    recipientAlias: '',
    eventType: 'Care Follow-up' as CommunicationDraft['eventType'],
    relatedRef: '',
    message: '',
  });

  const filtered = communications.filter((c) => activeBranchId === 'ALL' || c.branchId === activeBranchId);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.recipientAlias.trim() || !form.message.trim()) return;
    addCommunication({
      branchId: form.branchId,
      channel: form.channel,
      recipientAlias: form.recipientAlias.trim(),
      eventType: form.eventType,
      relatedRef: form.relatedRef.trim() || undefined,
      message: form.message.trim(),
      status: 'Draft',
    });
    setModalOpen(false);
    setForm({ ...form, recipientAlias: '', relatedRef: '', message: '' });
  };

  const handleCopy = (draft: CommunicationDraft) => {
    navigator.clipboard?.writeText(draft.message).catch(() => undefined);
    updateCommunication(draft.id, { status: 'Copied / Simulated' });
    pushToast({
      type: 'info',
      title: 'Draft copied locally (Simulated)',
      description: 'No external WhatsApp message was sent.',
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Local Communications & Reminders"
        description="WhatsApp notification demo draft preview using fictional recipient aliases. No external messages are sent."
        actions={
          <Button size="sm" onClick={() => setModalOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> New Draft
          </Button>
        }
      />

      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--accent-tan-soft)] px-4 py-2.5 text-xs text-[var(--text-secondary)]">
        <strong>WhatsApp notification demo:</strong> {settings.whatsappFooterNote}
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={<MessageSquare className="h-6 w-6" />} title="No local drafts" description="Create a reminder or demo notification draft." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((c) => (
            <Card key={c.id} className="flex flex-col space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-xs text-[var(--accent-olive)] font-semibold">{c.refCode} · {c.channel}</div>
                  <h3 className="font-semibold text-sm mt-0.5">{c.recipientAlias}</h3>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {c.eventType}{c.relatedRef ? ` · Ref: ${c.relatedRef}` : ''} · {formatDate(c.createdAt.slice(0, 10), settings.dateFormat)}
                  </div>
                </div>
                <Badge tone={statusTone(c.status)}>{c.status}</Badge>
              </div>
              <div className="rounded-lg bg-[var(--bg-muted)]/60 p-3 text-xs text-[var(--text-primary)] whitespace-pre-wrap border border-[var(--border-subtle)]">
                {c.message}
              </div>
              <div className="mt-auto flex items-center justify-between pt-2 border-t border-[var(--border-subtle)]">
                <Button variant="ghost" size="sm" onClick={() => deleteCommunication(c.id)}>
                  <Trash2 className="h-3.5 w-3.5 text-[var(--status-danger)]" /> Delete
                </Button>
                <div className="flex gap-1.5">
                  {c.status === 'Draft' && (
                    <Button variant="outline" size="sm" onClick={() => updateCommunication(c.id, { status: 'Reviewed' })}>
                      <CheckCircle2 className="h-3.5 w-3.5" /> Review
                    </Button>
                  )}
                  <Button size="sm" onClick={() => handleCopy(c)}>
                    <Copy className="h-3.5 w-3.5" /> Copy (Simulated)
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Local Notification Draft" size="md">
        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Channel">
              <select className="input-field" value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value as CommunicationDraft['channel'] })}>
                <option value="WhatsApp Demo">WhatsApp Demo</option>
                <option value="Local Reminder">Local Reminder</option>
              </select>
            </FormField>
            <FormField label="Event Type">
              <select className="input-field" value={form.eventType} onChange={(e) => setForm({ ...form, eventType: e.target.value as CommunicationDraft['eventType'] })}>
                <option value="Care Follow-up">Care Follow-up</option>
                <option value="Invoice / Sale">Invoice / Sale</option>
                <option value="Feed Low Stock">Feed Low Stock</option>
                <option value="Breeding Update">Breeding Update</option>
                <option value="General Note">General Note</option>
              </select>
            </FormField>
            <FormField label="Recipient Alias (Fictional)" required>
              <input className="input-field" value={form.recipientAlias} onChange={(e) => setForm({ ...form, recipientAlias: e.target.value })} placeholder="e.g., Buyer Alias #12" required />
            </FormField>
            <FormField label="Related Record Ref">
              <input className="input-field font-mono" value={form.relatedRef} onChange={(e) => setForm({ ...form, relatedRef: e.target.value })} placeholder="e.g., INV-DEMO-002" />
            </FormField>
          </div>
          <FormField label="Message Draft" required>
            <textarea rows={4} className="input-field" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="Write the local message draft..." required />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">Save Draft</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
