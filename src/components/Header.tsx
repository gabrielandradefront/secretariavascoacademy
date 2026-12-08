import React, { useRef, useState } from 'react';
import {
  Download,
  Upload,
  Trash2,
  Calendar,
  ArrowRight,
  X,
  Lock,
  Unlock,
} from 'lucide-react';
import { ActiveTab } from '../types/academy';
import { SyncStatus } from '../services/supabaseClient';
import { MONTH_NAMES_PT, isLastFiveDaysOfMonth } from '../utils/category';

interface HeaderProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  hasDemoData: boolean;
  onExportBackup: () => void;
  onRestoreBackup: (file: File) => void;
  onClearDemoData: () => void;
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
  onExportBackup,
  onRestoreBackup,
  onClearDemoData,
  onOpenBirthdays,
  syncStatus,
  lastSyncedAt,
  readOnly,
  onToggleReadOnly,
  tabCounts,
}: HeaderProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmClearDemo, setConfirmClearDemo] = useState(false);
  const [dismissedBirthdayAlert, setDismissedBirthdayAlert] = useState(false);

  const monthAlert = isLastFiveDaysOfMonth();
  const nextMonthName = MONTH_NAMES_PT[monthAlert.nextMonthIndex];

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onRestoreBackup(file);
    }
    e.target.value = '';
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
        {/* Linha 1: Marca + Status Nuvem + Modo Coordenação + Backup */}
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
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

          {/* Controles de Status Nuvem, Modo Coordenação e Backup */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Pílula discreta de status da nuvem */}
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
                    <span className="ml-1 text-emerald-300/80 tabular-nums">
                      · {formattedSyncTime}
                    </span>
                  ) : null}
                </span>
              )}
              {syncStatus === 'syncing' && <span>Sincronizando...</span>}
              {syncStatus === 'offline' && <span>Modo Offline (Salvo localmente)</span>}
            </div>

            {/* Alternador Modo Coordenação (Somente Leitura) */}
            <button
              type="button"
              onClick={onToggleReadOnly}
              aria-pressed={readOnly}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                readOnly
                  ? 'border-amber-400/60 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30'
                  : 'border-slate-700 bg-slate-800/70 text-slate-200 hover:border-slate-500 hover:text-white'
              }`}
              title="Bloqueia edições acidentais para consulta pela coordenação"
            >
              {readOnly ? (
                <Lock className="h-3.5 w-3.5 text-amber-300" />
              ) : (
                <Unlock className="h-3.5 w-3.5 text-slate-400" />
              )}
              <span>Modo Coordenação (Somente Leitura)</span>
            </button>

            {/* Limpar Dados Exemplo */}
            {hasDemoData && !confirmClearDemo && (
              <button
                type="button"
                disabled={readOnly}
                onClick={() => setConfirmClearDemo(true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-red-500/60 hover:text-white disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
                title={
                  readOnly
                    ? 'Desative o Modo Coordenação para limpar exemplos'
                    : 'Remover registros fictícios iniciais'
                }
              >
                <Trash2 className="h-3.5 w-3.5 text-slate-400" />
                <span className="hidden sm:inline">Limpar Exemplo</span>
              </button>
            )}

            {hasDemoData && confirmClearDemo && !readOnly && (
              <div className="flex items-center gap-1.5 rounded-md border border-red-500/50 bg-red-950/80 px-2.5 py-1 text-xs">
                <span className="text-red-100 whitespace-nowrap">Limpar exemplos?</span>
                <button
                  type="button"
                  onClick={() => {
                    onClearDemoData();
                    setConfirmClearDemo(false);
                  }}
                  className="rounded bg-[#b91c1c] px-2 py-0.5 font-medium text-white hover:bg-red-700 whitespace-nowrap"
                >
                  Sim
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearDemo(false)}
                  className="rounded px-1.5 py-0.5 text-slate-300 hover:text-white whitespace-nowrap"
                >
                  Não
                </button>
              </div>
            )}

            {/* Exportar e Restaurar JSON */}
            <button
              type="button"
              onClick={onExportBackup}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-transparent px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 hover:text-white whitespace-nowrap shrink-0"
              title="Exportar backup completo (.JSON)"
            >
              <Download className="h-3.5 w-3.5 text-slate-400" />
              <span className="hidden sm:inline">Exportar .JSON</span>
            </button>

            <button
              type="button"
              disabled={readOnly}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#b91c1c] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#991b1b] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
              title={
                readOnly
                  ? 'Desative o Modo Coordenação para restaurar backup'
                  : 'Restaurar backup (.JSON)'
              }
            >
              <Upload className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Restaurar .JSON</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="hidden"
            />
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
