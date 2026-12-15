import React, { useMemo, useRef, useState } from 'react';
import {
  Upload,
  Copy,
  Cake,
  ArrowRightLeft,
  Save,
  RotateCcw,
  FileSpreadsheet,
  CheckCircle2,
  Download,
  Cloud,
  RefreshCw,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  AcademySettings,
  BirthdayArtConfig,
  CATEGORIES,
  Category,
  DEFAULT_TEMPLATES,
  MessageTemplateKey,
  NexoNewStudentDocMode,
  Student,
} from '../types/academy';
import {
  SyncStatus,
  clearSupabaseConfig,
  getEffectiveSupabaseConfig,
  hasEnvSupabaseConfig,
  readStoredSupabaseConfig,
  saveSupabaseConfig,
} from '../services/supabaseClient';
import {
  MONTH_NAMES_PT,
  getReferenceYear,
  getSubTransitions,
  isLastFiveDaysOfMonth,
} from '../utils/category';
import {
  NexoImportPreview,
  downloadSampleNexoCsv,
  parseNexoControlFile,
} from '../utils/nexoImport';
import {
  buildBirthdayCopyText,
  buildTransitionCopyText,
  copyToClipboard,
  getBirthdaysForMonth,
} from '../utils/templates';
import { BirthdayArtGenerator } from './BirthdayArtGenerator';

interface TabNexoSettingsProps {
  students: Student[];
  settings: AcademySettings;
  readOnly: boolean;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  syncError: string | null;
  onSupabaseConfigChanged: () => void;
  onForceSync: () => void;
  onConfirmNexoImport: (
    preview: NexoImportPreview,
    newStudentDocMode: NexoNewStudentDocMode,
  ) => void;
  onUpdateGroupLink: (category: Category, url: string) => void;
  onUpdateTemplate: (key: MessageTemplateKey, value: string) => void;
  onUpdateBirthdayArt: (patch: Partial<BirthdayArtConfig>) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const TEMPLATE_META: {
  key: MessageTemplateKey;
  title: string;
  variables: string[];
}[] = [
  {
    key: 'trialConfirmation',
    title: 'Confirmação de Aula Experimental',
    variables: ['{ALUNO}', '{RESPONSAVEL}', '{CATEGORIA}', '{DATA}', '{HORARIO}'],
  },
  {
    key: 'welcome',
    title: 'Boas-vindas da Matrícula',
    variables: ['{ALUNO}', '{RESPONSAVEL}', '{CATEGORIA}', '{LINK_GRUPO}'],
  },
  {
    key: 'uniformArrived',
    title: 'Aviso de Uniforme Chegou',
    variables: ['{ALUNO}', '{RESPONSAVEL}', '{CATEGORIA}', '{ITEM}', '{TAMANHO}'],
  },
  {
    key: 'documentReminder',
    title: 'Cobrança de Documentos Pendentes',
    variables: ['{ALUNO}', '{RESPONSAVEL}', '{CATEGORIA}', '{PENDENCIAS}'],
  },
];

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

export function TabNexoSettings({
  students,
  settings,
  readOnly,
  syncStatus,
  lastSyncedAt,
  syncError,
  onSupabaseConfigChanged,
  onForceSync,
  onConfirmNexoImport,
  onUpdateGroupLink,
  onUpdateTemplate,
  onUpdateBirthdayArt,
  onNotify,
}: TabNexoSettingsProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const refYear = getReferenceYear();
  const alertWindow = isLastFiveDaysOfMonth();

  const [selectedMonth, setSelectedMonth] = useState<number>(() =>
    alertWindow.isAlertWindow ? alertWindow.nextMonthIndex : alertWindow.currentMonthIndex,
  );
  const [importPreview, setImportPreview] = useState<NexoImportPreview | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [newStudentDocMode, setNewStudentDocMode] =
    useState<NexoNewStudentDocMode>('docs_ok');
  const [lastImportSummary, setLastImportSummary] = useState<{
    importedCount: number;
    createdCount: number;
    mergedCount: number;
    ignoredStaffCount: number;
    ignoredInactiveCount: number;
    removedPanelCount: number;
  } | null>(null);

  // Estado local do bloco Conexão Nuvem / Supabase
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

  const handleFileSelected = async (file: File) => {
    if (readOnly) return;
    setIsParsing(true);
    setImportError(null);
    setLastImportSummary(null);
    try {
      const preview = await parseNexoControlFile(file, students);
      setImportPreview(preview);
    } catch (err) {
      setImportPreview(null);
      const message =
        err instanceof Error ? err.message : 'Erro ao ler a planilha.';
      setImportError(message);
      onNotify('error', message);
    } finally {
      setIsParsing(false);
    }
  };

  const handleInputFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleFileSelected(file);
    }
    e.target.value = '';
  };

  const handleApplyImport = () => {
    if (readOnly || !importPreview) return;
    onConfirmNexoImport(importPreview, newStudentDocMode);
    setLastImportSummary({
      importedCount: importPreview.toCreate.length + importPreview.toMerge.length,
      createdCount: importPreview.toCreate.length,
      mergedCount: importPreview.toMerge.length,
      ignoredStaffCount: importPreview.ignoredStaffCount,
      ignoredInactiveCount: importPreview.ignoredInactiveCount,
      removedPanelCount: importPreview.toRemove.length,
    });
    setImportPreview(null);
  };

  // Aniversariantes do mês selecionado
  const birthdays = useMemo(
    () => getBirthdaysForMonth(students, selectedMonth, refYear),
    [students, selectedMonth, refYear],
  );
  const birthdayText = useMemo(
    () => buildBirthdayCopyText(birthdays, selectedMonth),
    [birthdays, selectedMonth],
  );

  // Radar de transição de Sub
  const transitions = useMemo(
    () => getSubTransitions(students, refYear),
    [students, refYear],
  );

  const handleCopyBirthdays = async () => {
    const ok = await copyToClipboard(birthdayText);
    if (ok) {
      onNotify(
        'success',
        `Lista de aniversariantes de ${MONTH_NAMES_PT[selectedMonth]} copiada.`,
      );
    }
  };

  const handleCopyTransitions = async () => {
    const text = buildTransitionCopyText(transitions, refYear + 1);
    if (!text) {
      onNotify('info', 'Nenhum atleta em transição de categoria para copiar.');
      return;
    }
    const ok = await copyToClipboard(text);
    if (ok) {
      onNotify('success', `Radar de transição de Sub (${refYear + 1}) copiado.`);
    }
  };

  return (
    <div className="space-y-8">
      {/* 1. IMPORTADOR NEXOCONTROL (CSV / EXCEL) */}
      <section className="rounded-lg border border-[#e2e8f0] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] px-5 py-4">
          <div className="flex items-start gap-2.5">
            <FileSpreadsheet className="mt-0.5 h-5 w-5 shrink-0 text-slate-600" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                1. Importador de Planilha do NexoControl (CSV / Excel)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Mescla automaticamente com a base atual preservando checklists, documentos, uniformes e camisas já registrados no painel.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={downloadSampleNexoCsv}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-slate-500" />
            <span>Baixar CSV Modelo</span>
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Seletor rápido de status inicial de documentos para novos alunos */}
          <div className="rounded-lg border border-slate-200 bg-[#f8fafc] p-3.5">
            <div className="text-xs font-semibold text-slate-800">
              Documentos iniciais para alunos novos da planilha
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Alunos já existentes no painel sempre mantêm seus documentos e status de matrícula intactos.
            </p>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label
                className={`flex items-start gap-2.5 rounded-md border px-3 py-2 text-xs transition-colors ${
                  readOnly ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'
                } ${
                  newStudentDocMode === 'docs_ok'
                    ? 'border-[#b91c1c] bg-white ring-1 ring-[#b91c1c]/15'
                    : 'border-slate-200 bg-white/70 hover:bg-white'
                }`}
              >
                <input
                  type="radio"
                  name="nexo-doc-mode"
                  disabled={readOnly}
                  checked={newStudentDocMode === 'docs_ok'}
                  onChange={() => setNewStudentDocMode('docs_ok')}
                  className="mt-0.5 h-3.5 w-3.5 accent-[#b91c1c]"
                />
                <div>
                  <div className="font-semibold text-slate-900">
                    Alunos já matriculados (Documentos OK)
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    Padrão para carga inicial — marca os 8 documentos como entregues.
                  </div>
                </div>
              </label>

              <label
                className={`flex items-start gap-2.5 rounded-md border px-3 py-2 text-xs transition-colors ${
                  readOnly ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'
                } ${
                  newStudentDocMode === 'docs_pending'
                    ? 'border-[#b91c1c] bg-white ring-1 ring-[#b91c1c]/15'
                    : 'border-slate-200 bg-white/70 hover:bg-white'
                }`}
              >
                <input
                  type="radio"
                  name="nexo-doc-mode"
                  disabled={readOnly}
                  checked={newStudentDocMode === 'docs_pending'}
                  onChange={() => setNewStudentDocMode('docs_pending')}
                  className="mt-0.5 h-3.5 w-3.5 accent-[#b91c1c]"
                />
                <div>
                  <div className="font-semibold text-slate-900">
                    Novas matrículas (Documentos Pendentes)
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    Cria alunos novos com dossiê pendente para cobrança no balcão.
                  </div>
                </div>
              </label>
            </div>
          </div>

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (readOnly) return;
              const file = e.dataTransfer.files?.[0];
              if (file) void handleFileSelected(file);
            }}
            className={`flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-[#f8fafc] px-6 py-8 text-center ${
              readOnly ? 'opacity-65' : ''
            }`}
          >
            <Upload className="h-6 w-6 text-slate-400" />
            <p className="mt-2 text-sm font-medium text-slate-800">
              Arraste a exportação do NexoControl (.csv, .xlsx ou .xls) ou clique para selecionar
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Colunas reconhecidas: Nome · Data de Nascimento · Status · Responsável · WhatsApp · Turmas (professores, equipe e alunos desativados/inativos são filtrados automaticamente)
            </p>
            <button
              type="button"
              disabled={isParsing || readOnly}
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-[#111827] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{isParsing ? 'Lendo arquivo...' : 'Selecionar Planilha'}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              disabled={readOnly}
              accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              onChange={handleInputFileChange}
              className="hidden"
            />
          </div>

          {importError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
              {importError}
            </div>
          )}

          {lastImportSummary && !importPreview && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
              <div>
                <strong>Importação concluída:</strong>{' '}
                <span className="tabular-nums">
                  {lastImportSummary.importedCount} aluno(s) ativo(s) importado(s)/atualizado(s) (
                  {lastImportSummary.createdCount} novo(s),{' '}
                  {lastImportSummary.mergedCount} atualizado(s)) ·{' '}
                  {lastImportSummary.ignoredStaffCount} professor(es)/equipe ignorado(s) ·{' '}
                  {lastImportSummary.ignoredInactiveCount} desativado(s)/inativo(s) excluído(s)
                  {lastImportSummary.removedPanelCount > 0
                    ? ` (${lastImportSummary.removedPanelCount} removido(s) da lista do painel)`
                    : ''}
                  .
                </span>
              </div>
              <button
                type="button"
                onClick={() => setLastImportSummary(null)}
                className="font-medium text-emerald-800 hover:underline"
              >
                Fechar
              </button>
            </div>
          )}

          {importPreview && (
            <div className="rounded-lg border border-slate-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-[#f8fafc] px-4 py-3">
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    Pré-visualização: {importPreview.fileName}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                    {importPreview.toCreate.length} ativo(s) novo(s) (
                    {newStudentDocMode === 'docs_ok' ? 'Docs OK' : 'Docs Pendentes'}) ·{' '}
                    {importPreview.toMerge.length} ativo(s) atualizado(s) preservando docs/matrícula ·{' '}
                    {importPreview.ignoredStaffCount} professor(es)/equipe ignorado(s) ·{' '}
                    {importPreview.ignoredInactiveCount} desativado(s) excluído(s)
                    {importPreview.toRemove.length > 0
                      ? ` (${importPreview.toRemove.length} será(ão) removido(s) do painel)`
                      : ''}{' '}
                    · Colunas: {importPreview.detectedColumns.join(', ')}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setImportPreview(null)}
                    className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={handleApplyImport}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#b91c1c] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#991b1b] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Confirmar Importação Mesclada</span>
                  </button>
                </div>
              </div>

              <div className="max-h-56 overflow-y-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-slate-500">
                      <th className="px-4 py-2">Ação</th>
                      <th className="px-4 py-2">Nome</th>
                      <th className="px-4 py-2">Nascimento</th>
                      <th className="px-4 py-2">Status</th>
                      <th className="px-4 py-2">WhatsApp</th>
                      <th className="px-4 py-2">Turmas e Horários</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {importPreview.toRemove.map(({ existing, rawStatus }, idx) => (
                      <tr key={`r-${idx}`} className="bg-red-50/40">
                        <td className="px-4 py-2 font-medium text-red-700">Excluir do painel</td>
                        <td className="px-4 py-2 font-medium text-slate-900">{existing.name}</td>
                        <td className="px-4 py-2 tabular-nums text-slate-600">{existing.birthDate || '—'}</td>
                        <td className="px-4 py-2 text-red-700">{rawStatus}</td>
                        <td className="px-4 py-2 tabular-nums text-slate-600">{existing.whatsapp || '—'}</td>
                        <td className="px-4 py-2 text-slate-600">{existing.classesSchedule || '—'}</td>
                      </tr>
                    ))}
                    {importPreview.toMerge.map(({ incoming }, idx) => (
                      <tr key={`m-${idx}`}>
                        <td className="px-4 py-2 font-medium text-blue-700">Mesclar</td>
                        <td className="px-4 py-2 font-medium text-slate-900">{incoming.name}</td>
                        <td className="px-4 py-2 tabular-nums text-slate-600">{incoming.birthDate || '—'}</td>
                        <td className="px-4 py-2 text-slate-600">{incoming.nexoStatus}</td>
                        <td className="px-4 py-2 tabular-nums text-slate-600">{incoming.whatsapp || '—'}</td>
                        <td className="px-4 py-2 text-slate-600">{incoming.classesSchedule || '—'}</td>
                      </tr>
                    ))}
                    {importPreview.toCreate.map((incoming, idx) => (
                      <tr key={`c-${idx}`}>
                        <td className="px-4 py-2 font-medium text-emerald-700">Novo</td>
                        <td className="px-4 py-2 font-medium text-slate-900">{incoming.name}</td>
                        <td className="px-4 py-2 tabular-nums text-slate-600">{incoming.birthDate || '—'}</td>
                        <td className="px-4 py-2 text-slate-600">{incoming.nexoStatus}</td>
                        <td className="px-4 py-2 tabular-nums text-slate-600">{incoming.whatsapp || '—'}</td>
                        <td className="px-4 py-2 text-slate-600">{incoming.classesSchedule || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 2. ANIVERSARIANTES DO MÊS + ARTE AUTOMÁTICA */}
      <div id="aniversariantes-section" className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Aniversariantes do mês */}
        <section className="flex flex-col rounded-lg border border-[#e2e8f0] bg-white lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] px-5 py-4">
            <div className="flex items-start gap-2.5">
              <Cake className="mt-0.5 h-5 w-5 shrink-0 text-[#b91c1c]" />
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  2. Aniversariantes do Mês
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Alunos ativos ordenados por dia, prontos para colar no grupo.
                </p>
              </div>
            </div>

            <select
              aria-label="Selecionar mês de aniversariantes"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-[#b91c1c] focus:outline-none"
            >
              {MONTH_NAMES_PT.map((name, idx) => (
                <option key={name} value={idx}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex-1 p-5 space-y-4">
            {birthdays.length === 0 ? (
              <p className="text-sm text-slate-500">
                Nenhum aluno ativo faz aniversário em{' '}
                <strong>{MONTH_NAMES_PT[selectedMonth]}</strong>.
              </p>
            ) : (
              <ul className="max-h-64 overflow-y-auto divide-y divide-slate-100 rounded-md border border-slate-200">
                {birthdays.map((entry) => (
                  <li
                    key={entry.student.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
                  >
                    <div>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {String(entry.day).padStart(2, '0')}/
                        {String(selectedMonth + 1).padStart(2, '0')}
                      </span>
                      <span className="mx-2 text-slate-300">·</span>
                      <span className="font-medium text-slate-800">
                        {entry.student.name}
                      </span>
                    </div>
                    <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {entry.student.category}
                      {entry.turningAge !== null ? ` · ${entry.turningAge} anos` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  Bloco formatado para WhatsApp / Coordenação
                </span>
                <button
                  type="button"
                  onClick={handleCopyBirthdays}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#111827] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copiar Lista</span>
                </button>
              </div>
              <pre className="max-h-44 overflow-y-auto whitespace-pre-wrap rounded-md border border-slate-200 bg-[#f8fafc] p-3 font-sans text-xs leading-relaxed text-slate-700">
                {birthdayText}
              </pre>
            </div>
          </div>
        </section>

        {/* Prévia automática da Arte de Aniversariantes */}
        <div className="lg:col-span-7">
          <BirthdayArtGenerator
            birthdays={birthdays}
            monthIndex={selectedMonth}
            config={settings.birthdayArt}
            readOnly={readOnly}
            onUpdateConfig={onUpdateBirthdayArt}
            onNotify={onNotify}
          />
        </div>
      </div>

      {/* 3. RADAR DE TRANSIÇÃO DE SUB */}
      <section className="flex flex-col rounded-lg border border-[#e2e8f0] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] px-5 py-4">
          <div className="flex items-start gap-2.5">
            <ArrowRightLeft className="mt-0.5 h-5 w-5 shrink-0 text-slate-600" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                3. Radar de Transição de Sub ({refYear} → {refYear + 1})
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Alunos ativos que mudam de categoria na virada de ano pelo ano de nascimento.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={transitions.length === 0}
            onClick={handleCopyTransitions}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            <Copy className="h-3.5 w-3.5 text-slate-500" />
            <span>Copiar Radar</span>
          </button>
        </div>

        <div className="flex-1 p-5">
          {transitions.length === 0 ? (
            <p className="text-sm text-slate-500">
              Nenhum aluno ativo cadastrado muda de categoria em {refYear + 1}.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2 pr-3">Aluno</th>
                    <th className="px-3 py-2">Ano Nasc.</th>
                    <th className="py-2 pl-3 text-right">Transição</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transitions.map((t) => (
                    <tr key={t.student.id}>
                      <td className="py-2.5 pr-3 font-medium text-slate-900">
                        {t.student.name}
                      </td>
                      <td className="px-3 py-2.5 text-xs tabular-nums text-slate-500">
                        {t.birthYear}
                      </td>
                      <td className="py-2.5 pl-3 text-right text-xs font-semibold whitespace-nowrap">
                        <span className="text-slate-600">{t.currentCategory}</span>
                        <span className="mx-1.5 text-slate-400">→</span>
                        <span className="text-[#b91c1c]">{t.nextCategory}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* 4. BIBLIOTECA EDITÁVEL DE LINKS DE GRUPOS E MENSAGENS */}
      <section className="rounded-lg border border-[#e2e8f0] bg-white">
        <div className="border-b border-[#e2e8f0] px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            4. Biblioteca Editável de Links de Grupos & Mensagens Padrão
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Todas as alterações são salvas automaticamente e aplicadas imediatamente nos botões de cópia das Abas 1 e 2.
          </p>
        </div>

        <div className="grid grid-cols-1 divide-y divide-[#e2e8f0] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
          {/* Links dos grupos WhatsApp por categoria */}
          <div className="p-5 lg:col-span-5">
            <h3 className="text-sm font-semibold text-slate-900">
              Links de Convite dos Grupos (Sub 05 a Sub 17)
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Usado automaticamente na variável <code className="font-mono text-slate-700">{'{LINK_GRUPO}'}</code> e no botão de convite da matrícula.
            </p>

            <div className="mt-4 space-y-3">
              {CATEGORIES.map((cat) => (
                <div key={cat} className="flex items-center gap-3">
                  <label
                    htmlFor={`group-link-${cat}`}
                    className="w-16 shrink-0 text-xs font-semibold text-slate-700"
                  >
                    {cat}
                  </label>
                  <input
                    id={`group-link-${cat}`}
                    type="url"
                    disabled={readOnly}
                    value={settings.groupLinks[cat] ?? ''}
                    onChange={(e) => onUpdateGroupLink(cat, e.target.value)}
                    placeholder="https://chat.whatsapp.com/..."
                    className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#b91c1c] focus:outline-none focus:ring-1 focus:ring-[#b91c1c] disabled:cursor-not-allowed disabled:bg-slate-100"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Templates de mensagens */}
          <div className="p-5 lg:col-span-7 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Textos Padrão para WhatsApp
              </h3>
              <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
                <Save className="h-3.5 w-3.5" />
                <span>Salvamento automático</span>
              </span>
            </div>

            {TEMPLATE_META.map((item) => (
              <div key={item.key} className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor={`tpl-${item.key}`}
                    className="text-xs font-semibold text-slate-800"
                  >
                    {item.title}
                  </label>
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateTemplate(item.key, DEFAULT_TEMPLATES[item.key]);
                        onNotify('info', `Texto padrão de "${item.title}" restaurado.`);
                      }}
                      className="inline-flex items-center gap-1 text-xs text-slate-500 transition-colors hover:text-[#b91c1c]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Restaurar padrão</span>
                    </button>
                  )}
                </div>

                <textarea
                  id={`tpl-${item.key}`}
                  rows={3}
                  disabled={readOnly}
                  value={settings.templates[item.key]}
                  onChange={(e) => onUpdateTemplate(item.key, e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs leading-relaxed text-slate-900 focus:border-[#b91c1c] focus:outline-none focus:ring-1 focus:ring-[#b91c1c] disabled:cursor-not-allowed disabled:bg-slate-100"
                />

                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                  <span>Variáveis:</span>
                  {item.variables.map((v) => (
                    <button
                      key={v}
                      type="button"
                      disabled={readOnly}
                      onClick={() =>
                        onUpdateTemplate(
                          item.key,
                          `${settings.templates[item.key]}${settings.templates[item.key].endsWith(' ') ? '' : ' '}${v}`,
                        )
                      }
                      className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                      title={`Inserir ${v} no final do texto`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. CONEXÃO NUVEM / SUPABASE */}
      <section className="rounded-lg border border-[#e2e8f0] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] px-5 py-4">
          <div className="flex items-start gap-2.5">
            <Cloud className="mt-0.5 h-5 w-5 shrink-0 text-slate-600" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                5. Conexão Nuvem / Supabase
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Sincronização em tempo real na tabela <code className="font-mono text-slate-700">secretaria_estado</code> (registro <code className="font-mono text-slate-700">vasco_bangu_oficial</code>), mantendo cache local em <code className="font-mono text-slate-700">localStorage</code>.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span
              className={`font-medium ${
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
                    ? ` · Última sincronização às ${new Date(lastSyncedAt).toLocaleTimeString('pt-BR', {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}`
                    : ''
                }`}
              {syncStatus === 'syncing' && 'Sincronizando com Supabase...'}
              {syncStatus === 'offline' &&
                (effectiveCfg.source === 'none'
                  ? 'Não configurado — operando em Modo Offline'
                  : 'Modo Offline (falha de conexão ou tabela pendente)')}
            </span>
          </div>
        </div>

        <form onSubmit={handleSaveSupabase} className="p-5 space-y-4">
          {syncError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              <strong>Detalhe da última tentativa:</strong> {syncError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-5">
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
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:border-[#b91c1c] focus:outline-none focus:ring-1 focus:ring-[#b91c1c] disabled:cursor-not-allowed disabled:bg-slate-100"
              />
            </div>

            <div className="lg:col-span-7">
              <label
                htmlFor="supabase-key-input"
                className="block text-xs font-medium text-slate-600"
              >
                Chave Pública Anon (VITE_SUPABASE_ANON_KEY)
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  id="supabase-key-input"
                  type={showAnonKey ? 'text' : 'password'}
                  disabled={readOnly}
                  value={supabaseKeyInput}
                  onChange={(e) => setSupabaseKeyInput(e.target.value)}
                  placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6..."
                  className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:border-[#b91c1c] focus:outline-none focus:ring-1 focus:ring-[#b91c1c] disabled:cursor-not-allowed disabled:bg-slate-100"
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

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={readOnly}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#111827] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Salvar e Conectar</span>
              </button>

              {effectiveCfg.source !== 'none' && (
                <button
                  type="button"
                  onClick={onForceSync}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 whitespace-nowrap"
                >
                  <RefreshCw className="h-3.5 w-3.5 text-slate-500" />
                  <span>Sincronizar Agora</span>
                </button>
              )}

              {(storedCfg.url || storedCfg.anonKey) && !readOnly && (
                <button
                  type="button"
                  onClick={handleClearLocalSupabase}
                  className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:border-red-300 hover:text-red-700 whitespace-nowrap"
                >
                  {envConfigured ? 'Usar Variáveis de Ambiente' : 'Desconectar'}
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowSqlHelp((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 transition-colors hover:text-slate-900"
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
            <div className="rounded-md border border-slate-200 bg-[#f8fafc] p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-700">
                  Execute uma única vez no SQL Editor do seu projeto Supabase:
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyToClipboard(SUPABASE_SQL_SNIPPET);
                    if (ok) onNotify('success', 'SQL copiado para a área de transferência.');
                  }}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Copy className="h-3 w-3" />
                  <span>Copiar SQL</span>
                </button>
              </div>
              <pre className="overflow-x-auto rounded border border-slate-200 bg-white p-3 font-mono text-[11px] leading-relaxed text-slate-800">
                {SUPABASE_SQL_SNIPPET}
              </pre>
            </div>
          )}
        </form>
      </section>
    </div>
  );
}
