import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  Upload,
  Trash2,
  Calendar,
  ArrowRight,
  X,
  Lock,
  Unlock,
  Settings,
  AlertTriangle,
  Cloud,
  Save,
  RefreshCw,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronUp,
  Copy,
  Home,
  Users,
  Shirt,
  Trophy,
  Cake,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
} from 'lucide-react';
import { ActiveTab } from '../types/academy';
import {
  SyncStatus,
  clearSupabaseConfig,
  getEffectiveSupabaseConfig,
  hasEnvSupabaseConfig,
  readStoredSupabaseConfig,
  saveSupabaseConfig,
} from '../services/supabaseClient';
import { MONTH_NAMES_PT, isLastFiveDaysOfMonth } from '../utils/category';
import { copyToClipboard } from '../utils/templates';

const SIDEBAR_STORAGE_KEY = 'vasco_bangu_sidebar_collapsed';

export const PAGE_HEADERS: Record<
  ActiveTab,
  { title: string; subtitle: string }
> = {
  home: {
    title: 'Início',
    subtitle: 'Resumo operacional da secretaria',
  },
  trials: {
    title: 'Matrículas & Docs',
    subtitle: 'Aulas experimentais, checklist obrigatório e controle de validade de exames',
  },
  uniforms: {
    title: 'Uniformes',
    subtitle: 'Fila da quinta-feira, pedidos individuais e status de retirada',
  },
  jerseys: {
    title: 'Camisas & Campeonatos',
    subtitle: 'Mapa de numeração por categoria, semáforo de competições e radar de transição',
  },
  nexo: {
    title: 'Aniversariantes & Mensagens',
    subtitle: 'Importação NexoControl, aniversariantes do mês, arte automática e modelos WhatsApp',
  },
};

interface HeaderProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  hasDemoData: boolean;
  studentsCount: number;
  onExportBackup: () => void;
  onRestoreBackup: (file: File) => void;
  onClearDemoData: () => void;
  onResetStudentsBase: () => void;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  syncError: string | null;
  onSupabaseConfigChanged: () => void;
  onForceSync: () => void;
  readOnly: boolean;
  onToggleReadOnly: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
  tabCounts: {
    trialsPending: number;
    uniformsThursday: number;
    jerseysBlocked: number;
    birthdaysCount: number;
  };
}

interface TopStatusBannersProps {
  readOnly: boolean;
  onToggleReadOnly: () => void;
  onOpenBirthdays: () => void;
}

const NAV_ITEMS: {
  id: ActiveTab;
  label: string;
  executiveLabel?: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'home', label: 'Início', icon: Home },
  {
    id: 'trials',
    label: 'Matrículas & Docs',
    executiveLabel: 'Matrículas & Docs',
    icon: Users,
  },
  { id: 'uniforms', label: 'Uniformes', icon: Shirt },
  { id: 'jerseys', label: 'Camisas & Campeonatos', icon: Trophy },
  {
    id: 'nexo',
    label: 'Aniversariantes & Mensagens',
    executiveLabel: 'Aniversariantes',
    icon: Cake,
  },
];

function MalteseCrossIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M28 28 L21 10 L32 16 L43 10 L36 28 L54 21 L48 32 L54 43 L36 36 L43 54 L32 48 L21 54 L28 36 L10 43 L16 32 L10 21 Z"
        fill="#C8102E"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const SUPABASE_SQL_SNIPPET = `CREATE TABLE IF NOT EXISTS public.secretaria_estado (
  id TEXT PRIMARY KEY,
  dados JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Habilita leitura/escrita pela chave anon (ajuste políticas RLS conforme sua necessidade)
ALTER TABLE public.secretaria_estado ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Acesso painel secretaria" ON public.secretaria_estado;
CREATE POLICY "Acesso painel secretaria"
  ON public.secretaria_estado
  FOR ALL
  TO anon, authenticated
  USING (id = 'vasco_bangu_oficial')
  WITH CHECK (id = 'vasco_bangu_oficial');

-- Habilita atualização em tempo real (Realtime)
ALTER PUBLICATION supabase_realtime ADD TABLE public.secretaria_estado;`;

export function TopStatusBanners({
  readOnly,
  onToggleReadOnly,
  onOpenBirthdays,
}: TopStatusBannersProps) {
  const [dismissedBirthdayAlert, setDismissedBirthdayAlert] = useState(false);
  const monthAlert = isLastFiveDaysOfMonth();
  const nextMonthName = MONTH_NAMES_PT[monthAlert.nextMonthIndex];

  if (!readOnly && (!monthAlert.isAlertWindow || dismissedBirthdayAlert)) {
    return null;
  }

  return (
    <div className="w-full">
      {/* Faixa de aviso quando Modo Coordenação (Visão Executiva) está ativo */}
      {readOnly && (
        <div className="border-b border-amber-200 bg-amber-50">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs text-amber-950 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2">
              <Lock className="h-3.5 w-3.5 shrink-0 text-amber-700" />
              <span>
                <strong className="font-semibold">
                  Modo Coordenação — Visualização Executiva:
                </strong>{' '}
                painel simplificado em somente leitura para acompanhamento gerencial.
              </span>
            </div>
            <button
              type="button"
              onClick={onToggleReadOnly}
              className="rounded border border-amber-300 bg-white px-2.5 py-1 text-xs font-medium text-amber-900 transition-colors hover:bg-amber-100 whitespace-nowrap"
            >
              Voltar ao Modo Operacional
            </button>
          </div>
        </div>
      )}

      {/* Alerta automático nos últimos 5 dias de cada mês */}
      {monthAlert.isAlertWindow && !dismissedBirthdayAlert && (
        <div className="border-b border-amber-200 bg-amber-50">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2 text-xs text-amber-950 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 shrink-0 text-amber-700" />
              <span>
                <strong className="font-semibold">Fechamento do mês:</strong> faltam{' '}
                <span className="font-semibold tabular-nums">
                  {monthAlert.daysRemaining === 0
                    ? '0 dias (hoje é o último dia)'
                    : `${monthAlert.daysRemaining} dia(s)`}
                </span>{' '}
                para encerrar o mês. Gere a lista de aniversariantes de{' '}
                <strong className="font-semibold">{nextMonthName}</strong> para a coordenação.
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={onOpenBirthdays}
                className="inline-flex items-center gap-1 rounded bg-amber-900 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-amber-950 whitespace-nowrap"
              >
                <span>Gerar Aniversariantes</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setDismissedBirthdayAlert(true)}
                aria-label="Dispensar lembrete"
                className="rounded p-1 text-amber-700 hover:bg-amber-100 hover:text-amber-900"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function Header({
  activeTab,
  onTabChange,
  hasDemoData,
  studentsCount,
  onExportBackup,
  onRestoreBackup,
  onClearDemoData,
  onResetStudentsBase,
  syncStatus,
  lastSyncedAt,
  syncError,
  onSupabaseConfigChanged,
  onForceSync,
  readOnly,
  onToggleReadOnly,
  onNotify,
  tabCounts,
}: HeaderProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [confirmClearDemo, setConfirmClearDemo] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  // Estado local do bloco Conexão Nuvem / Supabase (dentro do modal de Configurações)
  const effectiveCfg = getEffectiveSupabaseConfig();
  const storedCfg = readStoredSupabaseConfig();
  const envConfigured = hasEnvSupabaseConfig();
  const [supabaseUrlInput, setSupabaseUrlInput] = useState<string>(
    () => storedCfg.url || effectiveCfg.url || '',
  );
  const [supabaseKeyInput, setSupabaseKeyInput] = useState<string>(
    () => storedCfg.anonKey || effectiveCfg.anonKey || '',
  );
  const [showAnonKey, setShowAnonKey] = useState(false);
  const [showSqlHelp, setShowSqlHelp] = useState(false);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    if (!settingsModalOpen && !mobileMenuOpen) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (settingsModalOpen) {
          setSettingsModalOpen(false);
          setConfirmClearDemo(false);
        } else {
          setMobileMenuOpen(false);
        }
      }
    };

    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('keydown', handleEscape);
    };
  }, [settingsModalOpen, mobileMenuOpen]);

  const handleOpenSettingsModal = () => {
    const nextStored = readStoredSupabaseConfig();
    const nextEffective = getEffectiveSupabaseConfig();
    setSupabaseUrlInput(nextStored.url || nextEffective.url || '');
    setSupabaseKeyInput(nextStored.anonKey || nextEffective.anonKey || '');
    setConfirmClearDemo(false);
    setMobileMenuOpen(false);
    setSettingsModalOpen(true);
  };

  const handleNavClick = (tab: ActiveTab) => {
    onTabChange(tab);
    setMobileMenuOpen(false);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onRestoreBackup(file);
      setSettingsModalOpen(false);
    }
    e.target.value = '';
  };

  const handleResetBaseClick = () => {
    if (readOnly) return;
    const firstConfirm = window.confirm(
      `Deseja zerar toda a base atual de alunos (${studentsCount} registro(s)), matrículas e aniversariantes? Esta ação não pode ser desfeita.`,
    );
    if (!firstConfirm) return;

    const secondConfirm = window.confirm(
      'CONFIRMAÇÃO FINAL: Todos os alunos, checklists de matrícula e documentos serão removidos (suas configurações e arte base serão mantidas) e sincronizados com o Supabase. Confirmar limpeza?',
    );
    if (!secondConfirm) return;

    onResetStudentsBase();
    setSettingsModalOpen(false);
  };

  const handleSaveSupabase = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    const url = supabaseUrlInput.trim();
    const key = supabaseKeyInput.trim();
    if (!url || !key) {
      onNotify('error', 'Informe a URL do projeto e a Anon Key do Supabase.');
      return;
    }
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        throw new Error('Protocolo inválido');
      }
    } catch {
      onNotify('error', 'URL do Supabase inválida. Ex.: https://xyz.supabase.co');
      return;
    }

    saveSupabaseConfig(url, key);
    onSupabaseConfigChanged();
    onNotify('success', 'Credenciais do Supabase salvas localmente. Conectando...');
  };

  const handleClearLocalSupabase = () => {
    if (readOnly) return;
    clearSupabaseConfig();
    const nextCfg = getEffectiveSupabaseConfig();
    setSupabaseUrlInput(nextCfg.url || '');
    setSupabaseKeyInput(nextCfg.anonKey || '');
    onSupabaseConfigChanged();
    onNotify(
      'info',
      envConfigured
        ? 'Configuração local removida; usando variáveis de ambiente.'
        : 'Configuração local removida; operando em Modo Offline.',
    );
  };

  const getTabCount = (id: ActiveTab): number | null => {
    if (id === 'trials' && tabCounts.trialsPending > 0) return tabCounts.trialsPending;
    if (id === 'uniforms' && tabCounts.uniformsThursday > 0) return tabCounts.uniformsThursday;
    if (id === 'jerseys' && tabCounts.jerseysBlocked > 0) return tabCounts.jerseysBlocked;
    if (id === 'nexo' && tabCounts.birthdaysCount > 0) return tabCounts.birthdaysCount;
    return null;
  };

  const formattedSyncTime = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  const syncLabel =
    syncStatus === 'synced'
      ? 'Sincronizado'
      : syncStatus === 'syncing'
        ? 'Salvando...'
        : 'Offline';

  const syncTooltip =
    syncStatus === 'synced' && formattedSyncTime
      ? `Sincronizado · última atualização às ${formattedSyncTime}`
      : syncError
        ? `${syncLabel} · ${syncError}`
        : syncLabel;

  const renderSidebarFooter = (isCompact: boolean) => (
    <div className="border-t border-white/10 p-2.5 space-y-1.5">
      {/* Status de sincronização Supabase */}
      <div
        role="status"
        aria-live="polite"
        title={syncTooltip}
        className={`flex items-center rounded-lg border text-[11px] font-medium ${
          isCompact ? 'justify-center p-2' : 'gap-2 px-2.5 py-2'
        } ${
          syncStatus === 'synced'
            ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
            : syncStatus === 'syncing'
              ? 'border-amber-500/25 bg-amber-500/10 text-amber-300'
              : 'border-red-500/25 bg-red-500/10 text-red-300'
        }`}
      >
        <span
          aria-hidden="true"
          className={`h-2 w-2 shrink-0 rounded-full ${
            syncStatus === 'synced'
              ? 'bg-emerald-400'
              : syncStatus === 'syncing'
                ? 'bg-amber-400 animate-pulse'
                : 'bg-red-400'
          }`}
        />
        {!isCompact && <span className="truncate">{syncLabel}</span>}
      </div>

      {/* Selo Modo Coordenação quando ativo */}
      {readOnly && (
        <div
          title="Modo Coordenação (Somente Leitura)"
          className={`flex items-center rounded-lg border border-amber-400/35 bg-amber-500/15 text-[11px] font-semibold text-amber-200 ${
            isCompact ? 'justify-center p-2' : 'gap-2 px-2.5 py-2'
          }`}
        >
          <Lock className="h-3.5 w-3.5 shrink-0" />
          {!isCompact && <span className="truncate">Modo Coordenação</span>}
        </div>
      )}

      {/* Botão Configurações */}
      <button
        type="button"
        onClick={handleOpenSettingsModal}
        aria-expanded={settingsModalOpen}
        aria-haspopup="dialog"
        aria-label="Configurações"
        title="Configurações"
        className={`flex w-full items-center rounded-lg border text-xs font-medium transition-colors ${
          isCompact ? 'justify-center p-2.5' : 'gap-2.5 px-2.5 py-2'
        } ${
          settingsModalOpen
            ? 'border-slate-500 bg-slate-800 text-white'
            : 'border-white/10 bg-white/5 text-slate-200 hover:border-white/20 hover:bg-white/10 hover:text-white'
        }`}
      >
        <Settings className="h-4 w-4 shrink-0" />
        {!isCompact && <span className="truncate">Configurações</span>}
      </button>
    </div>
  );

  const renderNavItems = (isCompact: boolean) => (
    <nav aria-label="Navegação principal" className="flex-1 space-y-1 overflow-y-auto px-2.5 py-3">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = activeTab === item.id;
        const count = getTabCount(item.id);
        const displayLabel =
          readOnly && item.executiveLabel ? item.executiveLabel : item.label;

        return (
          <button
            key={item.id}
            type="button"
            onClick={() => handleNavClick(item.id)}
            title={isCompact ? displayLabel : undefined}
            aria-current={active ? 'page' : undefined}
            className={`group relative flex w-full items-center rounded-lg text-[13px] font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
              isCompact ? 'justify-center p-2.5' : 'gap-2.5 px-3 py-2.5 text-left'
            } ${
              active
                ? 'bg-white/12 text-white shadow-xs'
                : 'text-slate-300 hover:bg-white/6 hover:text-white'
            }`}
          >
            {active && (
              <span
                aria-hidden="true"
                className="absolute top-1.5 bottom-1.5 left-0 w-[3px] rounded-r bg-[#C8102E]"
              />
            )}
            <Icon
              className={`h-4 w-4 shrink-0 transition-colors ${
                active ? 'text-[#FF4D6A]' : 'text-slate-400 group-hover:text-white'
              }`}
            />
            {!isCompact && (
              <>
                <span className="min-w-0 flex-1 truncate">{displayLabel}</span>
                {count !== null && (
                  <span
                    className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums ${
                      active
                        ? 'bg-[#C8102E] text-white'
                        : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </>
            )}
          </button>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* Barra superior compacta exclusiva para Mobile / Tablet (< lg) */}
      <header className="sticky top-0 z-30 lg:hidden">
        <div className="h-[3px] w-full bg-[#C8102E]" />
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 bg-[#0F172A] px-4 py-2.5 text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu de navegação"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-slate-200 hover:bg-white/10 hover:text-white"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('home')}
              className="flex items-center gap-2 min-w-0 text-left"
            >
              <MalteseCrossIcon className="h-6 w-6 shrink-0" />
              <div className="min-w-0 leading-tight">
                <span className="block truncate text-sm font-bold tracking-tight text-white">
                  Vasco Academy
                </span>
                <span className="block truncate text-[10px] font-medium text-slate-400">
                  {PAGE_HEADERS[activeTab].title}
                </span>
              </div>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              role="status"
              aria-label={syncLabel}
              title={syncTooltip}
              className={`h-2.5 w-2.5 rounded-full ${
                syncStatus === 'synced'
                  ? 'bg-emerald-400'
                  : syncStatus === 'syncing'
                    ? 'bg-amber-400 animate-pulse'
                    : 'bg-red-400'
              }`}
            />
            <button
              type="button"
              onClick={handleOpenSettingsModal}
              aria-label="Configurações"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-slate-200 hover:bg-white/10 hover:text-white"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Drawer deslizante no Mobile / Tablet */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu de navegação"
        >
          <div
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex h-full w-[264px] max-w-[85vw] flex-col bg-[#0F172A] text-white shadow-2xl">
            <div className="h-[3px] w-full bg-[#C8102E]" />
            <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/5 ring-1 ring-white/10">
                  <MalteseCrossIcon className="h-6 w-6" />
                </div>
                <div className="min-w-0 leading-tight">
                  <span className="block truncate text-sm font-bold tracking-tight text-white">
                    Vasco Academy
                  </span>
                  <span className="block truncate text-[11px] font-medium text-slate-400">
                    Bangu
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fechar menu"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {renderNavItems(false)}
            {renderSidebarFooter(false)}
          </aside>
        </div>
      )}

      {/* Sidebar fixa/recolhível à esquerda no Desktop (lg+) */}
      <aside
        className={`hidden lg:flex lg:flex-col h-screen sticky top-0 z-30 shrink-0 border-r border-slate-800/90 bg-[#0F172A] text-white transition-[width] duration-200 ease-in-out ${
          collapsed ? 'w-[68px]' : 'w-[240px]'
        }`}
      >
        <div className="h-[3px] w-full shrink-0 bg-[#C8102E]" />

        {/* Cabeçalho da Sidebar: Marca + Botão de recolher/expandir */}
        <div
          className={`flex shrink-0 border-b border-white/10 ${
            collapsed
              ? 'flex-col items-center gap-2 px-2 py-3'
              : 'items-center justify-between gap-2 px-3.5 py-3.5'
          }`}
        >
          <button
            type="button"
            onClick={() => handleNavClick('home')}
            title={collapsed ? 'Vasco Academy Bangu — Início' : undefined}
            className="flex min-w-0 items-center gap-2.5 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/5 ring-1 ring-white/10">
              <MalteseCrossIcon className="h-6 w-6" />
            </div>
            {!collapsed && (
              <div className="min-w-0 leading-tight">
                <span className="block truncate text-sm font-bold tracking-tight text-white">
                  Vasco Academy
                </span>
                <span className="block truncate text-[11px] font-medium text-slate-400">
                  Bangu
                </span>
              </div>
            )}
          </button>

          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
            title={collapsed ? 'Expandir menu' : 'Recolher menu'}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        {renderNavItems(collapsed)}
        {renderSidebarFooter(collapsed)}
      </aside>

      {/* Modal unificado de Configurações (Administração + Backup + Conexão Supabase) */}
      {settingsModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="settings-modal-title"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 transition-opacity"
            onClick={() => {
              setSettingsModalOpen(false);
              setConfirmClearDemo(false);
            }}
            aria-hidden="true"
          />

          <div className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-2xl">
            {/* Cabeçalho do Modal */}
            <div className="flex items-center justify-between border-b border-slate-200 bg-[#0F172A] px-5 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <Settings className="h-4 w-4 text-red-400" />
                <div>
                  <h2 id="settings-modal-title" className="text-sm font-semibold">
                    Configurações do Painel
                  </h2>
                  <p className="text-[11px] text-slate-300">
                    {readOnly
                      ? 'Visualização executiva da coordenação e exportação de backup'
                      : 'Controle de acesso, backup JSON, limpeza da base e conexão Supabase'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSettingsModalOpen(false);
                  setConfirmClearDemo(false);
                }}
                aria-label="Fechar configurações"
                className="rounded-md p-1.5 text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Corpo rolável */}
            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {/* Seção 1: Administração & Backup */}
              <section className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Administração & Backup
                </h3>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {/* 1. Alternador Modo Coordenação */}
                  <button
                    type="button"
                    onClick={onToggleReadOnly}
                    aria-pressed={readOnly}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-left text-xs transition-colors sm:col-span-2 ${
                      readOnly
                        ? 'border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100'
                        : 'border-slate-200 bg-slate-50/80 text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      {readOnly ? (
                        <Lock className="h-4 w-4 text-amber-700 shrink-0" />
                      ) : (
                        <Unlock className="h-4 w-4 text-slate-500 shrink-0" />
                      )}
                      <span>Modo Coordenação (Somente Leitura)</span>
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                        readOnly
                          ? 'bg-amber-200 text-amber-900'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {readOnly ? 'ATIVO' : 'DESATIVADO'}
                    </span>
                  </button>

                  {/* 2. Exportar .JSON */}
                  <button
                    type="button"
                    onClick={() => {
                      onExportBackup();
                      setSettingsModalOpen(false);
                    }}
                    className={`flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-left text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 ${
                      readOnly ? 'sm:col-span-2' : ''
                    }`}
                  >
                    <Download className="h-4 w-4 text-slate-500 shrink-0" />
                    <span>Exportar .JSON (Backup completo)</span>
                  </button>

                  {/* Opções operacionais e destrutivas ocultas no Modo Coordenação */}
                  {!readOnly && (
                    <>
                      {/* 3. Restaurar .JSON */}
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-left text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50"
                      >
                        <Upload className="h-4 w-4 text-slate-500 shrink-0" />
                        <span>Restaurar .JSON</span>
                      </button>

                      {/* Limpar Dados de Exemplo (se houver) */}
                      {hasDemoData && !confirmClearDemo && (
                        <button
                          type="button"
                          onClick={() => setConfirmClearDemo(true)}
                          className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-left text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 sm:col-span-2"
                        >
                          <Trash2 className="h-4 w-4 text-slate-500 shrink-0" />
                          <span>Limpar Dados de Exemplo</span>
                        </button>
                      )}

                      {hasDemoData && confirmClearDemo && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs sm:col-span-2">
                          <span className="font-medium text-slate-700">
                            Remover registros fictícios iniciais?
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onClearDemoData();
                                setConfirmClearDemo(false);
                                setSettingsModalOpen(false);
                              }}
                              className="rounded bg-[#C8102E] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#A50D25]"
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmClearDemo(false)}
                              className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      )}

                      {/* 4. Zerar Base de Alunos */}
                      <button
                        type="button"
                        onClick={handleResetBaseClick}
                        className="flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-left text-xs font-semibold text-red-700 transition-colors hover:border-red-300 hover:bg-red-100 sm:col-span-2"
                        title="Limpa alunos, matrículas e aniversariantes mantendo configurações e arte base"
                      >
                        <span className="flex items-center gap-2">
                          <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                          <span>Zerar Base de Alunos</span>
                        </span>
                        <span className="text-[11px] font-normal text-red-600 tabular-nums">
                          {studentsCount} aluno(s) cadastrado(s)
                        </span>
                      </button>
                    </>
                  )}
                </div>
              </section>

              {/* Seção 2: Conexão Nuvem / Supabase (oculta no Modo Coordenação) */}
              {!readOnly && (
                <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5">
                    <div className="flex items-start gap-2.5">
                      <Cloud className="mt-0.5 h-4 w-4 shrink-0 text-slate-600" />
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900">
                          Conexão Nuvem / Supabase
                        </h3>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Tabela <code className="font-mono text-slate-700">secretaria_estado</code> · registro{' '}
                          <code className="font-mono text-slate-700">vasco_bangu_oficial</code>
                        </p>
                      </div>
                    </div>

                    <span
                      className={`text-[11px] font-medium ${
                        syncStatus === 'synced'
                          ? 'text-emerald-700'
                          : syncStatus === 'syncing'
                            ? 'text-amber-700'
                            : 'text-red-700'
                      }`}
                    >
                      {syncStatus === 'synced' &&
                        `Conectado (${
                          effectiveCfg.source === 'env'
                            ? 'variáveis de ambiente'
                            : 'configuração local'
                        })${
                          lastSyncedAt
                            ? ` · ${new Date(lastSyncedAt).toLocaleTimeString('pt-BR', {
                                hour: '2-digit',
                                minute: '2-digit',
                                second: '2-digit',
                              })}`
                            : ''
                        }`}
                      {syncStatus === 'syncing' && 'Salvando alterações no Supabase...'}
                      {syncStatus === 'offline' &&
                        (effectiveCfg.source === 'none'
                          ? 'Não configurado — Modo Offline'
                          : 'Modo Offline (falha de conexão ou tabela pendente)')}
                    </span>
                  </div>

                  <form onSubmit={handleSaveSupabase} className="p-4 space-y-3.5">
                    {syncError && (
                      <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                        <strong>Detalhe da última tentativa:</strong> {syncError}
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="supabase-url-input"
                          className="block text-xs font-medium text-slate-600"
                        >
                          URL do Projeto Supabase (VITE_SUPABASE_URL)
                        </label>
                        <input
                          id="supabase-url-input"
                          type="url"
                          disabled={readOnly}
                          value={supabaseUrlInput}
                          onChange={(e) => setSupabaseUrlInput(e.target.value)}
                          placeholder="https://seu-projeto.supabase.co"
                          className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E] disabled:cursor-not-allowed disabled:bg-slate-100"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="supabase-key-input"
                          className="block text-xs font-medium text-slate-600"
                        >
                          Chave Pública Anon (VITE_SUPABASE_ANON_KEY)
                        </label>
                        <div className="mt-1 flex gap-1.5">
                          <input
                            id="supabase-key-input"
                            type={showAnonKey ? 'text' : 'password'}
                            disabled={readOnly}
                            value={supabaseKeyInput}
                            onChange={(e) => setSupabaseKeyInput(e.target.value)}
                            placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6..."
                            className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E] disabled:cursor-not-allowed disabled:bg-slate-100"
                          />
                          <button
                            type="button"
                            onClick={() => setShowAnonKey((v) => !v)}
                            aria-label={showAnonKey ? 'Ocultar chave' : 'Mostrar chave'}
                            className="rounded-md border border-slate-300 bg-white px-2.5 text-slate-600 transition-colors hover:bg-slate-50"
                          >
                            {showAnonKey ? (
                              <EyeOff className="h-4 w-4" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="submit"
                          disabled={readOnly}
                          className="inline-flex items-center gap-1.5 rounded-md bg-[#0F172A] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
                        >
                          <Save className="h-3.5 w-3.5" />
                          <span>Salvar e Conectar</span>
                        </button>

                        {effectiveCfg.source !== 'none' && (
                          <button
                            type="button"
                            onClick={onForceSync}
                            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 whitespace-nowrap"
                          >
                            <RefreshCw className="h-3.5 w-3.5 text-slate-500" />
                            <span>Sincronizar Agora</span>
                          </button>
                        )}

                        {(storedCfg.url || storedCfg.anonKey) && !readOnly && (
                          <button
                            type="button"
                            onClick={handleClearLocalSupabase}
                            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-red-300 hover:text-red-700 whitespace-nowrap"
                          >
                            {envConfigured ? 'Usar Variáveis de Ambiente' : 'Desconectar'}
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowSqlHelp((v) => !v)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 transition-colors hover:text-slate-900"
                      >
                        <span>SQL da tabela secretaria_estado</span>
                        {showSqlHelp ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>

                    {showSqlHelp && (
                      <div className="rounded-md border border-slate-200 bg-slate-50/80 p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-slate-700">
                            Execute uma única vez no SQL Editor do seu projeto Supabase:
                          </span>
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await copyToClipboard(SUPABASE_SQL_SNIPPET);
                              if (ok) {
                                onNotify('success', 'SQL copiado para a área de transferência.');
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Copy className="h-3 w-3" />
                            <span>Copiar SQL</span>
                          </button>
                        </div>
                        <pre className="overflow-x-auto rounded border border-slate-200 bg-white p-2.5 font-mono text-[11px] leading-relaxed text-slate-800">
                          {SUPABASE_SQL_SNIPPET}
                        </pre>
                      </div>
                    )}
                  </form>
                </section>
              )}
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>
      )}
    </>
  );
}
