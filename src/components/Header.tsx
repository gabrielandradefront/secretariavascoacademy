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
} from 'lucide-react';
import { ActiveTab } from '../types/academy';
import { SyncStatus } from '../services/supabaseClient';
import { MONTH_NAMES_PT, isLastFiveDaysOfMonth } from '../utils/category';

interface HeaderProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  hasDemoData: boolean;
  studentsCount: number;
  onExportBackup: () => void;
  onRestoreBackup: (file: File) => void;
  onClearDemoData: () => void;
  onResetStudentsBase: () => void;
  onOpenBirthdays: () => void;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  readOnly: boolean;
  onToggleReadOnly: () => void;
  tabCounts: {
    trialsPending: number;
    uniformsThursday: number;
    jerseysBlocked: number;
    birthdaysCount: number;
  };
}

const TABS: { id: ActiveTab; label: string }[] = [
  { id: 'trials', label: 'Experimentais & Matrículas' },
  { id: 'uniforms', label: 'Uniformes' },
  { id: 'jerseys', label: 'Camisas & Campeonatos' },
  { id: 'nexo', label: 'NexoControl & Config.' },
];

export function Header({
  activeTab,
  onTabChange,
  hasDemoData,
  studentsCount,
  onExportBackup,
  onRestoreBackup,
  onClearDemoData,
  onResetStudentsBase,
  onOpenBirthdays,
  syncStatus,
  lastSyncedAt,
  readOnly,
  onToggleReadOnly,
  tabCounts,
}: HeaderProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const [settingsMenuOpen, setSettingsMenuOpen] = useState(false);
  const [confirmClearDemo, setConfirmClearDemo] = useState(false);
  const [dismissedBirthdayAlert, setDismissedBirthdayAlert] = useState(false);

  const monthAlert = isLastFiveDaysOfMonth();
  const nextMonthName = MONTH_NAMES_PT[monthAlert.nextMonthIndex];

  useEffect(() => {
    if (!settingsMenuOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setSettingsMenuOpen(false);
        setConfirmClearDemo(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSettingsMenuOpen(false);
        setConfirmClearDemo(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [settingsMenuOpen]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onRestoreBackup(file);
      setSettingsMenuOpen(false);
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
    setSettingsMenuOpen(false);
  };

  const getTabCount = (id: ActiveTab): number | null => {
    if (id === 'trials' && tabCounts.trialsPending > 0) return tabCounts.trialsPending;
    if (id === 'uniforms' && tabCounts.uniformsThursday > 0) return tabCounts.uniformsThursday;
    if (id === 'jerseys' && tabCounts.jerseysBlocked > 0) return tabCounts.jerseysBlocked;
    return null;
  };

  const formattedSyncTime = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <div className="md:sticky md:top-0 z-30">
      {/* Filete institucional vermelho no topo */}
      <div className="h-1 w-full bg-[#b91c1c]" />

      {/* Cabeçalho principal escuro #111827 */}
      <header className="border-b border-slate-800 bg-[#111827] text-white">
        {/* Linha 1: Barra superior limpa (Marca + Status Nuvem + Engrenagem de Configurações) */}
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          {/* Marca */}
          <div className="flex items-center gap-3 shrink-0">
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-[#b91c1c] text-xs font-bold tracking-tight text-white"
              aria-hidden="true"
            >
              VB
            </span>
            <span className="text-base font-semibold tracking-tight text-white whitespace-nowrap">
              Vasco Academy Bangu
            </span>
          </div>

          {/* Pílula da nuvem + Botão único de Configurações */}
          <div className="flex items-center gap-2.5">
            <div
              role="status"
              aria-live="polite"
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                syncStatus === 'synced'
                  ? 'border-emerald-500/30 bg-emerald-950/50 text-emerald-200'
                  : syncStatus === 'syncing'
                    ? 'border-amber-500/30 bg-amber-950/50 text-amber-200'
                    : 'border-red-500/30 bg-red-950/40 text-red-200'
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full shrink-0 ${
                  syncStatus === 'synced'
                    ? 'bg-emerald-400'
                    : syncStatus === 'syncing'
                      ? 'bg-amber-400 animate-pulse'
                      : 'bg-red-400'
                }`}
              />
              {syncStatus === 'synced' && (
                <span>
                  Nuvem Sincronizada
                  {formattedSyncTime ? (
                    <span className="hidden sm:inline ml-1 text-emerald-300/80 tabular-nums">
                      · {formattedSyncTime}
                    </span>
                  ) : null}
                </span>
              )}
              {syncStatus === 'syncing' && <span>Sincronizando...</span>}
              {syncStatus === 'offline' && <span>Modo Offline</span>}
            </div>

            {/* Menu unificado de Configurações */}
            <div ref={menuContainerRef} className="relative">
              <button
                type="button"
                onClick={() => setSettingsMenuOpen((open) => !open)}
                aria-expanded={settingsMenuOpen}
                aria-haspopup="menu"
                aria-label="Configurações"
                title="Configurações"
                className={`relative inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  settingsMenuOpen
                    ? 'border-slate-500 bg-slate-800 text-white'
                    : readOnly
                      ? 'border-amber-400/60 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30'
                      : 'border-slate-700 bg-slate-800/70 text-slate-200 hover:border-slate-500 hover:text-white'
                }`}
              >
                <Settings className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">Configurações</span>
                {readOnly && (
                  <Lock
                    className="h-3 w-3 text-amber-300"
                    aria-label="Modo Coordenação ativo"
                  />
                )}
              </button>

              {settingsMenuOpen && (
                <div
                  role="menu"
                  aria-label="Menu de Configurações"
                  className="absolute right-0 mt-2 w-72 origin-top-right rounded-lg border border-slate-200 bg-white p-1.5 text-slate-800 shadow-xl ring-1 ring-black/5 z-50"
                >
                  <div className="border-b border-slate-100 px-3 py-2">
                    <p className="text-xs font-semibold text-slate-900">
                      Configurações & Manutenção
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Acesso rápido da secretaria e backup local
                    </p>
                  </div>

                  <div className="py-1 space-y-0.5">
                    {/* 1. Alternador Modo Coordenação */}
                    <button
                      type="button"
                      role="menuitemcheckbox"
                      aria-checked={readOnly}
                      onClick={() => {
                        onToggleReadOnly();
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-xs transition-colors ${
                        readOnly
                          ? 'bg-amber-50 text-amber-900 hover:bg-amber-100'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="flex items-center gap-2 font-medium">
                        {readOnly ? (
                          <Lock className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                        ) : (
                          <Unlock className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                        )}
                        <span>Modo Coordenação (Somente Leitura)</span>
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          readOnly
                            ? 'bg-amber-200 text-amber-900'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {readOnly ? 'ATIVO' : 'OFF'}
                      </span>
                    </button>

                    {/* 2. Exportar .JSON */}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onExportBackup();
                        setSettingsMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100"
                    >
                      <Download className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                      <span>Exportar .JSON (Backup completo)</span>
                    </button>

                    {/* 3. Restaurar .JSON */}
                    <button
                      type="button"
                      role="menuitem"
                      disabled={readOnly}
                      onClick={() => fileInputRef.current?.click()}
                      className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Upload className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                      <span>Restaurar .JSON</span>
                    </button>

                    {/* Limpar Dados de Exemplo (se houver) */}
                    {hasDemoData && !confirmClearDemo && (
                      <button
                        type="button"
                        role="menuitem"
                        disabled={readOnly}
                        onClick={() => setConfirmClearDemo(true)}
                        className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                        <span>Limpar Dados de Exemplo</span>
                      </button>
                    )}

                    {hasDemoData && confirmClearDemo && !readOnly && (
                      <div className="mx-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs">
                        <p className="font-medium text-slate-700">
                          Remover registros de exemplo?
                        </p>
                        <div className="mt-1.5 flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onClearDemoData();
                              setConfirmClearDemo(false);
                              setSettingsMenuOpen(false);
                            }}
                            className="rounded bg-[#b91c1c] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#991b1b]"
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
                  </div>

                  {/* 4. Zerar Base de Alunos (Alerta) */}
                  <div className="mt-1 border-t border-slate-100 pt-1.5">
                    <button
                      type="button"
                      role="menuitem"
                      disabled={readOnly}
                      onClick={handleResetBaseClick}
                      className="flex w-full items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-left text-xs font-semibold text-red-700 transition-colors hover:border-red-300 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-45"
                      title={
                        readOnly
                          ? 'Desative o Modo Coordenação para zerar a base'
                          : 'Limpa alunos, matrículas e aniversariantes mantendo configurações e arte base'
                      }
                    >
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-600" />
                      <span>Zerar Base de Alunos</span>
                    </button>
                  </div>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          </div>
        </div>

        {/* Linha 2: 4 Abas principais */}
        <div className="border-t border-slate-800/80 bg-[#0f172a]">
          <nav
            aria-label="Navegação principal"
            className="mx-auto flex max-w-[1440px] items-center gap-1 overflow-x-auto px-4 py-1.5 sm:px-6 lg:px-8"
          >
            {TABS.map((tab) => {
              const active = activeTab === tab.id;
              const count = getTabCount(tab.id);
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onTabChange(tab.id)}
                  className={`relative flex items-center gap-2 rounded-md px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
                    active
                      ? 'bg-white/10 text-white'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <span>{tab.label}</span>
                  {count !== null && (
                    <span
                      className={`text-xs tabular-nums ${
                        active ? 'text-red-300 font-semibold' : 'text-slate-400'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                  {active && (
                    <span className="absolute right-3 bottom-0 left-3 h-0.5 rounded-full bg-[#b91c1c]" />
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Faixa de aviso quando Modo Coordenação (Somente Leitura) está ativo */}
      {readOnly && (
        <div className="border-b border-amber-200 bg-amber-50">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs text-amber-950 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2">
              <Lock className="h-3.5 w-3.5 shrink-0 text-amber-700" />
              <span>
                <strong className="font-semibold">Modo Coordenação (Somente Leitura) ativo:</strong>{' '}
                consultas, filtros e cópias de listas estão liberados; criações, alterações e exclusões estão bloqueadas.
              </span>
            </div>
            <button
              type="button"
              onClick={onToggleReadOnly}
              className="rounded border border-amber-300 bg-white px-2.5 py-0.5 text-xs font-medium text-amber-900 transition-colors hover:bg-amber-100 whitespace-nowrap"
            >
              Liberar Edição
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
                <span className="tabular-nums font-semibold">
                  {monthAlert.daysRemaining === 0
                    ? '0 dias (hoje é o último dia)'
                    : `${monthAlert.daysRemaining} dia(s)`}
                </span>{' '}
                para encerrar o mês. Gere a lista de aniversariantes de{' '}
                <strong className="font-semibold">{nextMonthName}</strong> para a coordenação.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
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
