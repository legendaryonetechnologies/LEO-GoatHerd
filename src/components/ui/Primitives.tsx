import React, { useEffect } from 'react';
import { X, AlertCircle, CheckCircle2, Info, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';

export const BrandLogo: React.FC<{
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}> = ({ size = 'md', className }) => {
  const dim = size === 'sm' ? 'h-7 w-7' : size === 'lg' ? 'h-12 w-12' : 'h-9 w-9';
  return (
    <img
      src="/logo.png"
      alt="Legendary One"
      className={cn(dim, 'rounded-lg object-contain bg-white/90 p-0.5 shrink-0', className)}
      onError={(e) => {
        const img = e.currentTarget;
        if (!img.dataset.fallbackTried) {
          img.dataset.fallbackTried = '1';
          img.src = 'https://www.legendaryone.in/logo.png';
        }
      }}
    />
  );
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'tan';
  size?: 'sm' | 'md' | 'lg' | 'icon';
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  className,
  type = 'button',
  ...props
}) => {
  const base =
    'inline-flex items-center justify-center gap-1.5 font-medium rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-olive)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap';
  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary: 'bg-[var(--accent-olive)] text-white hover:bg-[var(--accent-olive-hover)]',
    tan: 'bg-[var(--accent-tan)] text-white hover:opacity-90',
    secondary: 'bg-[var(--bg-muted)] text-[var(--text-primary)] hover:bg-[var(--border-subtle)]',
    outline: 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-muted)]',
    ghost: 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]',
    danger: 'bg-[var(--status-danger)] text-white hover:opacity-90',
  };
  const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
    sm: 'text-xs px-2.5 py-1.5',
    md: 'text-sm px-3.5 py-2',
    lg: 'text-sm px-4 py-2.5',
    icon: 'p-2',
  };
  return <button type={type} className={cn(base, variants[variant], sizes[size], className)} {...props} />;
};

export type BadgeTone = 'olive' | 'tan' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export const Badge: React.FC<{
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
}> = ({ tone = 'neutral', children, className }) => {
  const tones: Record<BadgeTone, string> = {
    olive: 'bg-[var(--accent-olive-soft)] text-[var(--accent-olive)]',
    tan: 'bg-[var(--accent-tan-soft)] text-[var(--accent-tan)]',
    success: 'bg-[var(--status-success-soft)] text-[var(--status-success)]',
    warning: 'bg-[var(--status-warning-soft)] text-[var(--status-warning)]',
    danger: 'bg-[var(--status-danger-soft)] text-[var(--status-danger)]',
    info: 'bg-[var(--status-info-soft)] text-[var(--status-info)]',
    neutral: 'bg-[var(--bg-muted)] text-[var(--text-secondary)]',
  };
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium', tones[tone], className)}>
      {children}
    </span>
  );
};

export function statusTone(status: string): BadgeTone {
  const s = status.toLowerCase();
  if (/(active|in stock|posted|paid|reviewed|completed|live birth|twin birth|handed over)/.test(s) && !/(unpaid|partially)/.test(s)) {
    return 'success';
  }
  if (/(pending|draft|partially|low stock|reported|paired)/.test(s)) {
    return 'warning';
  }
  if (/(expired|out of stock|overdue|flagged|deceased|loss|voided|reversed|cancelled)/.test(s)) {
    return 'danger';
  }
  if (/(sold|transferred)/.test(s)) {
    return 'info';
  }
  if (/(archived)/.test(s)) {
    return 'neutral';
  }
  return 'tan';
}

export const Card: React.FC<{
  className?: string;
  children: React.ReactNode;
}> = ({ className, children }) => (
  <div className={cn('card-surface p-4 sm:p-5', className)}>{children}</div>
);

export const StatCard: React.FC<{
  label: string;
  value: string | number;
  subtext?: string;
  icon?: React.ReactNode;
  tone?: BadgeTone;
  onClick?: () => void;
}> = ({ label, value, subtext, icon, tone = 'olive', onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={cn(
      'card-surface p-4 text-left transition-all w-full',
      onClick && 'hover:border-[var(--accent-olive)] hover:shadow-sm cursor-pointer'
    )}
  >
    <div className="flex items-start justify-between gap-2">
      <span className="text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">{label}</span>
      {icon && (
        <span
          className={cn(
            'rounded-lg p-1.5',
            tone === 'olive' && 'bg-[var(--accent-olive-soft)] text-[var(--accent-olive)]',
            tone === 'tan' && 'bg-[var(--accent-tan-soft)] text-[var(--accent-tan)]',
            tone === 'success' && 'bg-[var(--status-success-soft)] text-[var(--status-success)]',
            tone === 'warning' && 'bg-[var(--status-warning-soft)] text-[var(--status-warning)]',
            tone === 'danger' && 'bg-[var(--status-danger-soft)] text-[var(--status-danger)]',
            tone === 'info' && 'bg-[var(--status-info-soft)] text-[var(--status-info)]',
            tone === 'neutral' && 'bg-[var(--bg-muted)] text-[var(--text-secondary)]'
          )}
        >
          {icon}
        </span>
      )}
    </div>
    <div className="mt-2 font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
      {value}
    </div>
    {subtext && <p className="mt-1 text-xs text-[var(--text-muted)]">{subtext}</p>}
  </button>
);

export const FormField: React.FC<{
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}> = ({ label, required, error, hint, children, className }) => (
  <label className={cn('block space-y-1', className)}>
    <span className="block text-xs font-medium text-[var(--text-secondary)]">
      {label} {required && <span className="text-[var(--status-danger)]">*</span>}
    </span>
    {children}
    {hint && !error && <span className="block text-[11px] text-[var(--text-muted)]">{hint}</span>}
    {error && <span className="block text-[11px] font-medium text-[var(--status-danger)]">{error}</span>}
  </label>
);

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, size = 'md', children }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  const maxW =
    size === 'sm' ? 'max-w-md' : size === 'lg' ? 'max-w-3xl' : size === 'xl' ? 'max-w-5xl' : 'max-w-xl';
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/50 backdrop-blur-[1px] no-print" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          'w-full max-h-[92vh] flex flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl',
          maxW
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] px-5 py-3.5">
          <div>
            <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">{title}</h2>
            {subtitle && <p className="text-xs text-[var(--text-muted)] mt-0.5">{subtitle}</p>}
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close modal">
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="overflow-y-auto px-5 py-4 flex-1">{children}</div>
      </div>
    </div>
  );
};

export const Drawer: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, children }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45 no-print" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-xl h-full flex flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div>
            <h2 className="font-serif text-xl font-semibold text-[var(--text-primary)]">{title}</h2>
            {subtitle && <p className="text-xs text-[var(--text-muted)] mt-0.5">{subtitle}</p>}
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close panel">
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
};

export const Tabs: React.FC<{
  tabs: Array<{ id: string; label: string; count?: number }>;
  active: string;
  onChange: (id: string) => void;
  className?: string;
}> = ({ tabs, active, onChange, className }) => (
  <div className={cn('inline-flex items-center gap-1 rounded-lg bg-[var(--bg-muted)] p-1 overflow-x-auto max-w-full', className)}>
    {tabs.map((tab) => (
      <button
        key={tab.id}
        type="button"
        onClick={() => onChange(tab.id)}
        className={cn(
          'px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer',
          active === tab.id
            ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
        )}
      >
        {tab.label}
        {tab.count !== undefined && (
          <span className="ml-1.5 rounded-full bg-[var(--bg-muted)] px-1.5 py-0.5 text-[10px] font-mono">
            {tab.count}
          </span>
        )}
      </button>
    ))}
  </div>
);

export const EmptyState: React.FC<{
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-muted)]/40 px-6 py-12 text-center">
    {icon && <div className="mb-3 rounded-full bg-[var(--bg-muted)] p-3 text-[var(--text-muted)]">{icon}</div>}
    <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
    {description && <p className="mt-1 max-w-md text-xs text-[var(--text-muted)]">{description}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const ConfirmDialog: React.FC<{
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
}> = ({ open, onClose, onConfirm, title, description, confirmLabel = 'Confirm', danger }) => (
  <Modal open={open} onClose={onClose} title={title} size="sm">
    <p className="text-sm text-[var(--text-secondary)]">{description}</p>
    <div className="mt-5 flex justify-end gap-2">
      <Button variant="outline" onClick={onClose}>
        Cancel
      </Button>
      <Button
        variant={danger ? 'danger' : 'primary'}
        onClick={() => {
          onConfirm();
          onClose();
        }}
      >
        {confirmLabel}
      </Button>
    </div>
  </Modal>
);

export const PageHeader: React.FC<{
  title: string;
  description?: string;
  actions?: React.ReactNode;
}> = ({ title, description, actions }) => (
  <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between mb-5">
    <div>
      <h1 className="font-serif text-2xl sm:text-[26px] font-semibold tracking-tight text-[var(--text-primary)]">
        {title}
      </h1>
      {description && <p className="mt-0.5 text-sm text-[var(--text-muted)]">{description}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2 no-print">{actions}</div>}
  </div>
);

export const ToastContainer: React.FC<{
  toasts: Array<{ id: string; type: 'success' | 'error' | 'warning' | 'info'; title: string; description?: string }>;
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 w-[calc(100%-2rem)] max-w-sm no-print">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-3 shadow-lg"
        >
          {t.type === 'success' && <CheckCircle2 className="h-4 w-4 text-[var(--status-success)] shrink-0 mt-0.5" />}
          {t.type === 'error' && <AlertCircle className="h-4 w-4 text-[var(--status-danger)] shrink-0 mt-0.5" />}
          {t.type === 'warning' && <AlertTriangle className="h-4 w-4 text-[var(--status-warning)] shrink-0 mt-0.5" />}
          {t.type === 'info' && <Info className="h-4 w-4 text-[var(--status-info)] shrink-0 mt-0.5" />}
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-[var(--text-primary)]">{t.title}</p>
            {t.description && <p className="text-xs text-[var(--text-muted)] mt-0.5">{t.description}</p>}
          </div>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
