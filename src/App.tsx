import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AppShell, AccessDenied } from '@/components/layout/AppShell';
import { useAppStore } from '@/store/useAppStore';
import { canAccessModule } from '@/lib/permissions';
import type { ModuleKey } from '@/types/domain';
import { DashboardPage } from '@/pages/DashboardPage';
import { AnimalsPage } from '@/pages/AnimalsPage';
import { BreedingPage } from '@/pages/BreedingPage';
import { CarePage } from '@/pages/CarePage';
import { FeedPage } from '@/pages/FeedPage';
import { SalesPage } from '@/pages/SalesPage';
import { CostsPage } from '@/pages/CostsPage';
import { ReportsPage } from '@/pages/ReportsPage';
import { AssistantPage } from '@/pages/AssistantPage';
import { CommunicationsPage } from '@/pages/CommunicationsPage';
import { SettingsPage } from '@/pages/SettingsPage';

const Guard: React.FC<{ module: ModuleKey; label: string; children: React.ReactNode }> = ({
  module,
  label,
  children,
}) => {
  const activeRole = useAppStore((s) => s.activeRole);
  if (!canAccessModule(activeRole, module)) {
    return <AccessDenied moduleLabel={label} />;
  }
  return <>{children}</>;
};

export default function App() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/animals" element={<Guard module="animals" label="Animal & Herd Registry"><AnimalsPage /></Guard>} />
        <Route path="/breeding" element={<Guard module="breeding" label="Breeding & Birth Records"><BreedingPage /></Guard>} />
        <Route path="/care" element={<Guard module="care" label="Care & Vaccination Register"><CarePage /></Guard>} />
        <Route path="/feed" element={<Guard module="feed" label="Feed & Supplies"><FeedPage /></Guard>} />
        <Route path="/sales" element={<Guard module="sales" label="Transfers & Sales"><SalesPage /></Guard>} />
        <Route path="/costs" element={<Guard module="costs" label="Costs & Ledger"><CostsPage /></Guard>} />
        <Route path="/reports" element={<Guard module="reports" label="Report Centre"><ReportsPage /></Guard>} />
        <Route path="/assistant" element={<Guard module="assistant" label="Local Assistant"><AssistantPage /></Guard>} />
        <Route path="/communications" element={<Guard module="communications" label="Communications"><CommunicationsPage /></Guard>} />
        <Route path="/settings" element={<Guard module="settings" label="Settings & Backup"><SettingsPage /></Guard>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}
