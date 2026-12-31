import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bot, Send, ArrowRight, ShieldAlert, Sparkles } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { queryLocalAssistant, SUGGESTED_QUESTIONS, type AssistantResponse } from '@/lib/assistant';
import { Badge, Button, Card, PageHeader } from '@/components/ui/Primitives';

export const AssistantPage: React.FC = () => {
  const navigate = useNavigate();
  const state = useAppStore();
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<AssistantResponse[]>([
    queryLocalAssistant('How many active animals do we have by species?', state, state.activeBranchId),
  ]);

  const ask = (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    const res = queryLocalAssistant(trimmed, state, state.activeBranchId);
    setHistory((prev) => [res, ...prev]);
    setInput('');
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Simulated Local Assistant"
        description="Rule-based local record query helper — no external AI, no API calls, no medical/breeding/tax advice."
        actions={<Badge tone="warning">Simulated local assistant — no external AI</Badge>}
      />

      <Card className="space-y-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(input);
          }}
          className="flex gap-2"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about your stored records (e.g., overdue care, low stock feed, pending sales)..."
            className="input-field flex-1"
          />
          <Button type="submit">
            <Send className="h-4 w-4" /> Ask
          </Button>
        </form>
        <div className="flex flex-wrap gap-1.5">
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => ask(q)}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3 py-1 text-xs text-[var(--text-secondary)] hover:border-[var(--accent-olive)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Sparkles className="h-3 w-3 text-[var(--accent-tan)]" />
              {q}
            </button>
          ))}
        </div>
      </Card>

      <div className="space-y-4">
        {history.map((item, idx) => (
          <Card key={idx} className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                {item.abstained ? (
                  <ShieldAlert className="h-4 w-4 text-[var(--status-warning)] shrink-0" />
                ) : (
                  <Bot className="h-4 w-4 text-[var(--accent-olive)] shrink-0" />
                )}
                <span>{item.query}</span>
              </div>
              <Badge tone={item.abstained ? 'warning' : 'olive'}>{item.appliedFilter}</Badge>
            </div>
            <p className="text-sm text-[var(--text-secondary)]">{item.summary}</p>
            {item.metrics && item.metrics.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {item.metrics.map((m) => (
                  <div key={m.label} className="rounded-lg bg-[var(--bg-muted)]/50 p-2.5 border border-[var(--border-subtle)]">
                    <div className="text-[10px] uppercase tracking-wide text-[var(--text-muted)]">{m.label}</div>
                    <div className="font-serif text-lg font-semibold mt-0.5">{m.value}</div>
                  </div>
                ))}
              </div>
            )}
            {item.links && item.links.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]">
                <div className="text-[11px] font-medium text-[var(--text-muted)]">Matching local records:</div>
                {item.links.map((lk, li) => (
                  <button
                    key={li}
                    type="button"
                    onClick={() => navigate(lk.to)}
                    className="w-full flex items-center justify-between rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs hover:border-[var(--accent-olive)] cursor-pointer text-left"
                  >
                    <div>
                      <span className="font-medium">{lk.label}</span>
                      {lk.meta && <span className="ml-2 text-[var(--text-muted)]">{lk.meta}</span>}
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-[var(--accent-olive)]" />
                  </button>
                ))}
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
};
