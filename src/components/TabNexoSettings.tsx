import React, { useMemo, useRef, useState } from 'react';
import {
  Upload,
  Copy,
  Cake,
  Save,
  RotateCcw,
  FileSpreadsheet,
  CheckCircle2,
  Download,
  X,
} from 'lucide-react';
import {
  AcademySettings,
  BirthdayArtConfig,
  CATEGORIES,
  Category,
  DEFAULT_TEMPLATES,
  DOCUMENT_ITEMS,
  MessageTemplateKey,
  NexoNewStudentDocMode,
  Student,
} from '../types/academy';
import {
  MONTH_NAMES_PT,
  getReferenceYear,
  isLastFiveDaysOfMonth,
} from '../utils/category';
import {
  NexoImportPreview,
  downloadSampleNexoCsv,
  parseNexoControlFile,
} from '../utils/nexoImport';
import {
  buildBirthdayCopyText,
  copyToClipboard,
  getBirthdaysForMonth,
} from '../utils/templates';
import { BirthdayArtGenerator } from './BirthdayArtGenerator';
import { SubTransitionRadar } from './SubTransitionRadar';

interface TabNexoSettingsProps {
  students: Student[];
  settings: AcademySettings;
  readOnly: boolean;
  onConfirmNexoImport: (
    preview: NexoImportPreview,
    newStudentDocMode: NexoNewStudentDocMode,
  ) => void;
  onUpdateGeneralGroupLink: (url: string) => void;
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
    variables: ['{ALUNO}', '{RESPONSAVEL}', '{CATEGORIA}', '{DATA}', '{HORARIO}', '{LINK_GRUPO}'],
  },
  {
    key: 'welcome',
    title: 'Boas-vindas da Matrícula',
    variables: ['{ALUNO}', '{RESPONSAVEL}', '{CATEGORIA}', '{LINK_GRUPO}'],
  },
  {
    key: 'uniformArrived',
    title: 'Aviso de Uniforme Chegou',
    variables: ['{ALUNO}', '{RESPONSAVEL}', '{CATEGORIA}', '{ITEM}', '{TAMANHO}', '{LINK_GRUPO}'],
  },
  {
    key: 'documentReminder',
    title: 'Cobrança de Documentos Pendentes',
    variables: ['{ALUNO}', '{RESPONSAVEL}', '{CATEGORIA}', '{PENDENCIAS}', '{LINK_GRUPO}'],
  },
];

export function TabNexoSettings({
  students,
  settings,
  readOnly,
  onConfirmNexoImport,
  onUpdateGeneralGroupLink,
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

  // Aniversariantes do mês selecionado + ocultação pontual da lista/arte
  const rawBirthdays = useMemo(
    () => getBirthdaysForMonth(students, selectedMonth, refYear),
    [students, selectedMonth, refYear],
  );
  const hiddenIdsForMonth = useMemo(
    () => settings.birthdayArt.hiddenByMonth?.[String(selectedMonth)] ?? [],
    [settings.birthdayArt.hiddenByMonth, selectedMonth],
  );
  const birthdays = useMemo(() => {
    if (hiddenIdsForMonth.length === 0) return rawBirthdays;
    const hiddenSet = new Set(hiddenIdsForMonth);
    return rawBirthdays.filter((entry) => !hiddenSet.has(entry.student.id));
  }, [rawBirthdays, hiddenIdsForMonth]);
  const hiddenCountInMonth = rawBirthdays.length - birthdays.length;

  const birthdayText = useMemo(
    () => buildBirthdayCopyText(birthdays, selectedMonth),
    [birthdays, selectedMonth],
  );

  const handleHideBirthdayStudent = (studentId: string, studentName: string) => {
    if (readOnly) return;
    const monthKey = String(selectedMonth);
    const currentHidden = settings.birthdayArt.hiddenByMonth ?? {};
    const existingList = currentHidden[monthKey] ?? [];
    if (existingList.includes(studentId)) return;

    onUpdateBirthdayArt({
      hiddenByMonth: {
        ...currentHidden,
        [monthKey]: [...existingList, studentId],
      },
    });
    onNotify(
      'info',
      `${studentName} removido da lista e da arte de ${MONTH_NAMES_PT[selectedMonth]}.`,
    );
  };

  const handleRestoreMonthBirthdays = () => {
    if (readOnly) return;
    const monthKey = String(selectedMonth);
    const nextHidden = { ...(settings.birthdayArt.hiddenByMonth ?? {}) };
    delete nextHidden[monthKey];
    onUpdateBirthdayArt({ hiddenByMonth: nextHidden });
    onNotify(
      'success',
      `Lista completa de aniversariantes de ${MONTH_NAMES_PT[selectedMonth]} restaurada.`,
    );
  };

  const handleCopyBirthdays = async () => {
    const ok = await copyToClipboard(birthdayText);
    if (ok) {
      onNotify(
        'success',
        `Lista de aniversariantes de ${MONTH_NAMES_PT[selectedMonth]} copiada.`,
      );
    }
  };

  return (
    <div className="space-y-8">
      {/* 1. IMPORTADOR NEXOCONTROL (CSV / EXCEL) — oculto no Modo Coordenação */}
      {!readOnly && (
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
                    Padrão para carga inicial — marca os {DOCUMENT_ITEMS.length} documentos como entregues (Atestado e Laudo ficam como &quot;Sem data&quot; para ajuste retroativo).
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
      )}

      {/* No Modo Coordenação, prioriza Radar de Transição de Sub no topo */}
      {readOnly && (
        <SubTransitionRadar
          students={students}
          sectionTitlePrefix="1. "
          onNotify={onNotify}
        />
      )}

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
            {hiddenCountInMonth > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <span className="tabular-nums">
                  {hiddenCountInMonth} aluno(s) ocultado(s) da lista e da arte deste mês.
                </span>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={handleRestoreMonthBirthdays}
                    className="inline-flex items-center gap-1 rounded border border-amber-300 bg-white px-2 py-0.5 text-[11px] font-medium text-amber-900 transition-colors hover:bg-amber-100 whitespace-nowrap"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Restaurar lista do mês</span>
                  </button>
                )}
              </div>
            )}

            {birthdays.length === 0 ? (
              <p className="text-sm text-slate-500">
                {rawBirthdays.length === 0 ? (
                  <>
                    Nenhum aluno ativo faz aniversário em{' '}
                    <strong>{MONTH_NAMES_PT[selectedMonth]}</strong>.
                  </>
                ) : (
                  <>
                    Todos os aniversariantes de{' '}
                    <strong>{MONTH_NAMES_PT[selectedMonth]}</strong> foram ocultados da lista.
                  </>
                )}
              </p>
            ) : (
              <ul className="max-h-64 overflow-y-auto divide-y divide-slate-100 rounded-md border border-slate-200">
                {birthdays.map((entry) => (
                  <li
                    key={entry.student.id}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {String(entry.day).padStart(2, '0')}/
                        {String(selectedMonth + 1).padStart(2, '0')}
                      </span>
                      <span className="mx-2 text-slate-300">·</span>
                      <span className="font-medium text-slate-800">
                        {entry.student.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {entry.student.category}
                        {entry.turningAge !== null ? ` · ${entry.turningAge} anos` : ''}
                      </span>
                      {!readOnly && (
                        <button
                          type="button"
                          onClick={() =>
                            handleHideBirthdayStudent(
                              entry.student.id,
                              entry.student.name,
                            )
                          }
                          title="Remover pontualmente da lista e da arte deste mês"
                          aria-label={`Remover ${entry.student.name} da lista de aniversariantes`}
                          className="rounded p-1 text-slate-400 transition-colors hover:bg-red-50 hover:text-[#b91c1c]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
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

      {/* 3. RADAR DE TRANSIÇÃO DE SUB (modo operacional) */}
      {!readOnly && (
        <SubTransitionRadar
          students={students}
          sectionTitlePrefix="3. "
          onNotify={onNotify}
        />
      )}

      {/* 4. BIBLIOTECA EDITÁVEL DE LINKS DE GRUPOS E MENSAGENS — oculta no Modo Coordenação */}
      {!readOnly && (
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
          {/* Links dos grupos WhatsApp por categoria + Grupo Geral */}
          <div className="p-5 lg:col-span-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Links de Convite dos Grupos
              </h3>
              <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
                <Save className="h-3.5 w-3.5" />
                <span>Salvamento automático</span>
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Usado automaticamente na variável <code className="font-mono text-slate-700">{'{LINK_GRUPO}'}</code> e nos botões de convite.
            </p>

            {/* Link do Grupo Geral da Escolinha */}
            <div className="mt-4 rounded-md border border-slate-200 bg-[#f8fafc] p-3">
              <label
                htmlFor="group-link-general"
                className="block text-xs font-semibold text-slate-800"
              >
                Link do Grupo Geral da Escolinha
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  id="group-link-general"
                  type="url"
                  disabled={readOnly}
                  value={settings.generalGroupLink ?? ''}
                  onChange={(e) => onUpdateGeneralGroupLink(e.target.value)}
                  placeholder="https://chat.whatsapp.com/..."
                  className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#b91c1c] focus:outline-none focus:ring-1 focus:ring-[#b91c1c] disabled:cursor-not-allowed disabled:bg-slate-100"
                />
                <button
                  type="button"
                  disabled={!settings.generalGroupLink?.trim()}
                  onClick={async () => {
                    const link = settings.generalGroupLink?.trim();
                    if (!link) return;
                    const ok = await copyToClipboard(link);
                    if (ok) {
                      onNotify('success', 'Link do Grupo Geral da Escolinha copiado.');
                    }
                  }}
                  title="Copiar Link do Grupo Geral da Escolinha"
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
                >
                  <Copy className="h-3 w-3 text-slate-500" />
                  <span>Copiar</span>
                </button>
              </div>
            </div>

            {/* Links por categoria (Sub 05 a Sub 17) */}
            <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-4">
              {CATEGORIES.map((cat) => {
                const catLink = settings.groupLinks[cat] ?? '';
                return (
                  <div key={cat} className="flex items-center gap-2.5">
                    <label
                      htmlFor={`group-link-${cat}`}
                      className="w-14 shrink-0 text-xs font-semibold text-slate-700"
                    >
                      {cat}
                    </label>
                    <input
                      id={`group-link-${cat}`}
                      type="url"
                      disabled={readOnly}
                      value={catLink}
                      onChange={(e) => onUpdateGroupLink(cat, e.target.value)}
                      placeholder="https://chat.whatsapp.com/..."
                      className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#b91c1c] focus:outline-none focus:ring-1 focus:ring-[#b91c1c] disabled:cursor-not-allowed disabled:bg-slate-100"
                    />
                    <button
                      type="button"
                      disabled={!catLink.trim()}
                      onClick={async () => {
                        const trimmed = catLink.trim();
                        if (!trimmed) return;
                        const ok = await copyToClipboard(trimmed);
                        if (ok) {
                          onNotify('success', `Link do grupo ${cat} copiado.`);
                        }
                      }}
                      title={`Copiar link do grupo ${cat}`}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
                    >
                      <Copy className="h-3 w-3 text-slate-500" />
                      <span>Copiar</span>
                    </button>
                  </div>
                );
              })}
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
      )}
    </div>
  );
}
