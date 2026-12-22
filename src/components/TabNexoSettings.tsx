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
  Plus,
  Pencil,
  Trash2,
  Check,
  MessageCircle,
} from 'lucide-react';
import {
  AcademySettings,
  BirthdayArtConfig,
  CATEGORIES,
  COMMON_TEMPLATE_VARIABLES,
  Category,
  CustomMessageTemplate,
  DEFAULT_TEMPLATES,
  DOCUMENT_ITEMS,
  NexoNewStudentDocMode,
  StaffMember,
  Student,
} from '../types/academy';
import {
  MONTH_NAMES_PT,
  getDaysUntilBirthday,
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
  buildBirthdayWishMessage,
  buildWhatsAppUrl,
  copyToClipboard,
  getBirthdaysForMonth,
} from '../utils/templates';
import { BirthdayArtGenerator } from './BirthdayArtGenerator';

interface TabNexoSettingsProps {
  students: Student[];
  staffMembers: StaffMember[];
  settings: AcademySettings;
  readOnly: boolean;
  onConfirmNexoImport: (
    preview: NexoImportPreview,
    newStudentDocMode: NexoNewStudentDocMode,
  ) => void;
  onUpdateGeneralGroupLink: (url: string) => void;
  onUpdateGroupLink: (category: Category, url: string) => void;
  onAddMessageTemplate: (title: string, body: string) => void;
  onUpdateMessageTemplate: (id: string, title: string, body: string) => void;
  onDeleteMessageTemplate: (id: string) => void;
  onRestoreBuiltInTemplate: (id: string) => void;
  onUpdateBirthdayArt: (patch: Partial<BirthdayArtConfig>) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function TabNexoSettings({
  students,
  staffMembers,
  settings,
  readOnly,
  onConfirmNexoImport,
  onUpdateGeneralGroupLink,
  onUpdateGroupLink,
  onAddMessageTemplate,
  onUpdateMessageTemplate,
  onDeleteMessageTemplate,
  onRestoreBuiltInTemplate,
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
    staffBirthdaysCount: number;
    ignoredInactiveCount: number;
    removedPanelCount: number;
  } | null>(null);

  // Estado CRUD de modelos de mensagem WhatsApp
  const [showNewTemplateForm, setShowNewTemplateForm] = useState(false);
  const [newTemplateTitle, setNewTemplateTitle] = useState('');
  const [newTemplateBody, setNewTemplateBody] = useState('');
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [editTemplateTitle, setEditTemplateTitle] = useState('');
  const [editTemplateBody, setEditTemplateBody] = useState('');
  const [confirmDeleteTemplateId, setConfirmDeleteTemplateId] = useState<string | null>(null);

  const handleFileSelected = async (file: File) => {
    if (readOnly) return;
    setIsParsing(true);
    setImportError(null);
    setLastImportSummary(null);
    try {
      const preview = await parseNexoControlFile(file, students, staffMembers);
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
      staffBirthdaysCount:
        importPreview.staffToCreate.length + importPreview.staffToMerge.length,
      ignoredInactiveCount: importPreview.ignoredInactiveCount,
      removedPanelCount: importPreview.toRemove.length,
    });
    setImportPreview(null);
  };

  // Aniversariantes do mês selecionado (alunos + comissão técnica) + ocultação pontual da lista/arte
  const rawBirthdays = useMemo(
    () => getBirthdaysForMonth(students, selectedMonth, refYear, staffMembers),
    [students, staffMembers, selectedMonth, refYear],
  );
  const hiddenIdsForMonth = useMemo(
    () => settings.birthdayArt.hiddenByMonth?.[String(selectedMonth)] ?? [],
    [settings.birthdayArt.hiddenByMonth, selectedMonth],
  );
  const birthdays = useMemo(() => {
    if (hiddenIdsForMonth.length === 0) return rawBirthdays;
    const hiddenSet = new Set(hiddenIdsForMonth);
    return rawBirthdays.filter((entry) => !hiddenSet.has(entry.id));
  }, [rawBirthdays, hiddenIdsForMonth]);
  const hiddenCountInMonth = rawBirthdays.length - birthdays.length;

  // Ordenação visual no balcão: "Hoje! 🎂" -> "Esta Semana" (próximos 7 dias) -> demais dias
  const displayBirthdays = useMemo(() => {
    return birthdays
      .map((entry) => {
        const daysUntil = getDaysUntilBirthday(selectedMonth, entry.day);
        const bucket =
          daysUntil === 0 ? 0 : daysUntil >= 1 && daysUntil <= 7 ? 1 : 2;
        return { entry, daysUntil, bucket };
      })
      .sort((a, b) => {
        if (a.bucket !== b.bucket) return a.bucket - b.bucket;
        if (a.bucket === 1 && a.daysUntil !== b.daysUntil) {
          return a.daysUntil - b.daysUntil;
        }
        return (
          a.entry.day - b.entry.day || a.entry.name.localeCompare(b.entry.name)
        );
      });
  }, [birthdays, selectedMonth]);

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

  const appendVariableToText = (current: string, variable: string): string =>
    `${current}${current.length === 0 || current.endsWith(' ') || current.endsWith('\n') ? '' : ' '}${variable}`;

  const handleCreateTemplateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    if (!newTemplateTitle.trim()) {
      onNotify('error', 'Informe o título do modelo de mensagem.');
      return;
    }
    if (!newTemplateBody.trim()) {
      onNotify('error', 'Digite o corpo da mensagem.');
      return;
    }
    onAddMessageTemplate(newTemplateTitle, newTemplateBody);
    setNewTemplateTitle('');
    setNewTemplateBody('');
    setShowNewTemplateForm(false);
  };

  const handleStartEditTemplate = (tpl: CustomMessageTemplate) => {
    setEditingTemplateId(tpl.id);
    setEditTemplateTitle(tpl.title);
    setEditTemplateBody(tpl.body);
    setConfirmDeleteTemplateId(null);
  };

  const handleSaveEditTemplate = (id: string) => {
    if (readOnly) return;
    if (!editTemplateTitle.trim()) {
      onNotify('error', 'Informe o título do modelo de mensagem.');
      return;
    }
    if (!editTemplateBody.trim()) {
      onNotify('error', 'Digite o corpo da mensagem.');
      return;
    }
    onUpdateMessageTemplate(id, editTemplateTitle, editTemplateBody);
    setEditingTemplateId(null);
  };

  return (
    <div className="space-y-8">
      {/* 1. IMPORTADOR NEXOCONTROL (CSV / EXCEL) — oculto no Modo Coordenação */}
      {!readOnly && (
      <section
        id="importador-nexo-section"
        className="scroll-mt-24 rounded-xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div className="border-l-4 border-[#0F172A] pl-3">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 shrink-0 text-slate-600" />
              <h2 className="text-lg font-bold tracking-tight text-slate-900">
                1. Importador de Planilha do NexoControl (CSV / Excel)
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Mescla automaticamente com a base atual preservando checklists, documentos, uniformes e camisas já registrados no painel.
            </p>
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
          <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3.5">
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
                    ? 'border-[#C8102E] bg-white ring-1 ring-[#C8102E]/15'
                    : 'border-slate-200 bg-white/70 hover:bg-white'
                }`}
              >
                <input
                  type="radio"
                  name="nexo-doc-mode"
                  disabled={readOnly}
                  checked={newStudentDocMode === 'docs_ok'}
                  onChange={() => setNewStudentDocMode('docs_ok')}
                  className="mt-0.5 h-3.5 w-3.5 accent-[#C8102E]"
                />
                <div>
                  <div className="font-semibold text-slate-900">
                    Alunos já matriculados (Documentos OK)
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    Padrão para carga inicial — marca os {DOCUMENT_ITEMS.length} documentos como entregues (Atestado e ECG ficam como &quot;Sem data&quot; para ajuste retroativo).
                  </div>
                </div>
              </label>

              <label
                className={`flex items-start gap-2.5 rounded-md border px-3 py-2 text-xs transition-colors ${
                  readOnly ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'
                } ${
                  newStudentDocMode === 'docs_pending'
                    ? 'border-[#C8102E] bg-white ring-1 ring-[#C8102E]/15'
                    : 'border-slate-200 bg-white/70 hover:bg-white'
                }`}
              >
                <input
                  type="radio"
                  name="nexo-doc-mode"
                  disabled={readOnly}
                  checked={newStudentDocMode === 'docs_pending'}
                  onChange={() => setNewStudentDocMode('docs_pending')}
                  className="mt-0.5 h-3.5 w-3.5 accent-[#C8102E]"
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
            className={`flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50/80 px-6 py-8 text-center ${
              readOnly ? 'opacity-65' : ''
            }`}
          >
            <Upload className="h-6 w-6 text-slate-400" />
            <p className="mt-2 text-sm font-medium text-slate-800">
              Arraste a exportação do NexoControl (.csv, .xlsx ou .xls) ou clique para selecionar
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Colunas reconhecidas: Nome · Data de Nascimento · Status · Responsável · WhatsApp · Turmas (professores ativos vão apenas para Aniversariantes; desativados/inativos são excluídos)
            </p>
            <button
              type="button"
              disabled={isParsing || readOnly}
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-[#0F172A] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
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
                  {lastImportSummary.staffBirthdaysCount} professor(es)/equipe incluído(s) apenas nos aniversariantes ·{' '}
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
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-4 py-3">
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    Pré-visualização: {importPreview.fileName}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                    {importPreview.toCreate.length} aluno(s) novo(s) (
                    {newStudentDocMode === 'docs_ok' ? 'Docs OK' : 'Docs Pendentes'}) ·{' '}
                    {importPreview.toMerge.length} atualizado(s) preservando docs/matrícula ·{' '}
                    {importPreview.staffToCreate.length + importPreview.staffToMerge.length}{' '}
                    professor(es)/equipe nos aniversariantes (fora de matrículas) ·{' '}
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
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#C8102E] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#A50D25] disabled:cursor-not-allowed disabled:opacity-50"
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
                      <th className="px-4 py-2">Turmas / Grupo</th>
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
                    {importPreview.staffToMerge.map(({ incoming }, idx) => (
                      <tr key={`sm-${idx}`} className="bg-amber-50/40">
                        <td className="px-4 py-2 font-medium text-amber-800">Aniversariantes</td>
                        <td className="px-4 py-2 font-medium text-slate-900">{incoming.name}</td>
                        <td className="px-4 py-2 tabular-nums text-slate-600">{incoming.birthDate || '—'}</td>
                        <td className="px-4 py-2 text-slate-600">Ativo (Equipe)</td>
                        <td className="px-4 py-2 tabular-nums text-slate-600">{incoming.whatsapp || '—'}</td>
                        <td className="px-4 py-2 text-amber-800">{incoming.roleLabel}</td>
                      </tr>
                    ))}
                    {importPreview.staffToCreate.map((incoming, idx) => (
                      <tr key={`sc-${idx}`} className="bg-amber-50/40">
                        <td className="px-4 py-2 font-medium text-amber-800">Aniversariantes</td>
                        <td className="px-4 py-2 font-medium text-slate-900">{incoming.name}</td>
                        <td className="px-4 py-2 tabular-nums text-slate-600">{incoming.birthDate || '—'}</td>
                        <td className="px-4 py-2 text-slate-600">Ativo (Equipe)</td>
                        <td className="px-4 py-2 tabular-nums text-slate-600">{incoming.whatsapp || '—'}</td>
                        <td className="px-4 py-2 text-amber-800">{incoming.roleLabel}</td>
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

      {/* 2. ANIVERSARIANTES DO MÊS + ARTE AUTOMÁTICA */}
      <div id="aniversariantes-section" className="scroll-mt-24 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Aniversariantes do mês */}
        <section className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
            <div className="border-l-4 border-[#C8102E] pl-3">
              <div className="flex items-center gap-2">
                <Cake className="h-4 w-4 shrink-0 text-[#C8102E]" />
                <h2 className="text-lg font-bold tracking-tight text-slate-900">
                  {readOnly ? 'Aniversariantes do Mês' : '2. Aniversariantes do Mês'}
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Alunos ativos e comissão técnica ordenados por dia.
              </p>
            </div>

            <select
              aria-label="Selecionar mês de aniversariantes"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-[#C8102E] focus:outline-none"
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
                  {hiddenCountInMonth} aniversariante(s) ocultado(s) da lista e da arte deste mês.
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
                    Nenhum aniversariante ativo em{' '}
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
              <ul className="max-h-72 overflow-y-auto divide-y divide-slate-100 rounded-md border border-slate-200">
                {displayBirthdays.map(({ entry, bucket }) => {
                  const isToday = bucket === 0;
                  const isThisWeek = bucket === 1;
                  const wishMsg = buildBirthdayWishMessage(entry);
                  const waUrl = buildWhatsAppUrl(entry.whatsapp, wishMsg);

                  return (
                    <li
                      key={entry.id}
                      className={`flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm transition-colors ${
                        isToday
                          ? 'bg-emerald-50/80'
                          : isThisWeek
                            ? 'bg-amber-50/45'
                            : ''
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-slate-900 tabular-nums">
                            {String(entry.day).padStart(2, '0')}/
                            {String(selectedMonth + 1).padStart(2, '0')}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="font-medium text-slate-800 truncate">
                            {entry.name}
                          </span>
                          {isToday && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 whitespace-nowrap">
                              <Cake className="h-3 w-3" />
                              <span>Hoje!</span>
                            </span>
                          )}
                          {isThisWeek && (
                            <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-100/80 px-2 py-0.5 text-[11px] font-semibold text-amber-900 whitespace-nowrap">
                              Esta Semana
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {entry.isStaff ? (
                          <span className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 whitespace-nowrap">
                            {entry.categoryLabel}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
                            {entry.categoryLabel}
                            {entry.turningAge !== null ? ` · ${entry.turningAge} anos` : ''}
                          </span>
                        )}

                        {waUrl ? (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Enviar parabéns no WhatsApp"
                            aria-label={`Enviar parabéns no WhatsApp para ${entry.name}`}
                            className="inline-flex items-center justify-center rounded-md border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700 transition-colors hover:bg-emerald-600 hover:text-white"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await copyToClipboard(wishMsg);
                              if (ok) {
                                onNotify(
                                  'info',
                                  `Sem telefone cadastrado — parabéns de ${entry.name} copiado para colar no WhatsApp.`,
                                );
                              }
                            }}
                            title="Sem telefone cadastrado — copiar mensagem de parabéns para WhatsApp"
                            aria-label={`Copiar mensagem de parabéns para ${entry.name}`}
                            className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white p-1.5 text-slate-400 transition-colors hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-700"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                          </button>
                        )}

                        {!readOnly && (
                          <button
                            type="button"
                            onClick={() =>
                              handleHideBirthdayStudent(entry.id, entry.name)
                            }
                            title="Remover pontualmente da lista e da arte deste mês"
                            aria-label={`Remover ${entry.name} da lista de aniversariantes`}
                            className="rounded p-1 text-slate-400 transition-colors hover:bg-red-50 hover:text-[#C8102E]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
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
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#0F172A] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copiar Lista</span>
                </button>
              </div>
              <pre className="max-h-44 overflow-y-auto whitespace-pre-wrap rounded-md border border-slate-200 bg-slate-50/80 p-3 font-sans text-xs leading-relaxed text-slate-700">
                {birthdayText}
              </pre>
            </div>
          </div>
        </section>

        {/* Prévia automática da Arte de Aniversariantes */}
        <div id="arte-aniversariantes-section" className="scroll-mt-24 lg:col-span-7">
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

      {/* 3. BIBLIOTECA EDITÁVEL DE LINKS DE GRUPOS E MENSAGENS — oculta no Modo Coordenação */}
      {!readOnly && (
      <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-6 py-4">
          <div className="border-l-4 border-[#0F172A] pl-3">
            <div className="flex items-center gap-2">
              <MessageCircle className="h-4 w-4 shrink-0 text-slate-600" />
              <h2 className="text-lg font-bold tracking-tight text-slate-900">
                3. Biblioteca Editável de Links de Grupos &amp; Mensagens Padrão
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Todas as alterações são salvas automaticamente e aplicadas imediatamente nos botões de cópia das Abas 1 e 2.
            </p>
          </div>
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
            <div className="mt-4 rounded-md border border-slate-200 bg-slate-50/80 p-3">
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
                  className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E] disabled:cursor-not-allowed disabled:bg-slate-100"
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
                      className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E] disabled:cursor-not-allowed disabled:bg-slate-100"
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

          {/* Templates de mensagens (CRUD completo) */}
          <div className="p-5 lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Textos Padrão para WhatsApp
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Adicione, edite ou exclua modelos. As variáveis são preenchidas nos envios automáticos.
                </p>
              </div>
              <button
                type="button"
                disabled={readOnly}
                onClick={() => {
                  setShowNewTemplateForm((v) => !v);
                  setEditingTemplateId(null);
                  setConfirmDeleteTemplateId(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0F172A] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>+ Novo Texto Padrão</span>
              </button>
            </div>

            {/* Formulário de criação de novo modelo */}
            {showNewTemplateForm && (
              <form
                onSubmit={handleCreateTemplateSubmit}
                className="rounded-lg border border-slate-300 bg-slate-50/80 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900">
                    Novo Modelo de Mensagem
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowNewTemplateForm(false)}
                    className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                    aria-label="Fechar novo modelo"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div>
                  <label
                    htmlFor="new-tpl-title"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Título do Modelo *
                  </label>
                  <input
                    id="new-tpl-title"
                    type="text"
                    value={newTemplateTitle}
                    onChange={(e) => setNewTemplateTitle(e.target.value)}
                    placeholder="Ex.: Aviso de Chuva / Treino Confirmado"
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="new-tpl-body"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Corpo da Mensagem *
                  </label>
                  <textarea
                    id="new-tpl-body"
                    rows={3}
                    value={newTemplateBody}
                    onChange={(e) => setNewTemplateBody(e.target.value)}
                    placeholder="Olá, {RESPONSAVEL}! ..."
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                  <span>Inserir variável:</span>
                  {COMMON_TEMPLATE_VARIABLES.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() =>
                        setNewTemplateBody((curr) => appendVariableToText(curr, v))
                      }
                      className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[11px] text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100"
                      title={`Inserir ${v}`}
                    >
                      {v}
                    </button>
                  ))}
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowNewTemplateForm(false);
                      setNewTemplateTitle('');
                      setNewTemplateBody('');
                    }}
                    className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#C8102E] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#A50D25]"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>Salvar Modelo</span>
                  </button>
                </div>
              </form>
            )}

            {/* Lista de modelos existentes */}
            {settings.messageTemplates.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/80 px-4 py-6 text-center text-xs text-slate-500">
                Nenhum texto padrão cadastrado. Clique em <strong>+ Novo Texto Padrão</strong> para criar um modelo.
              </div>
            ) : (
              <div className="space-y-3">
                {settings.messageTemplates.map((tpl) => {
                  const isEditing = editingTemplateId === tpl.id;
                  const isConfirmingDelete = confirmDeleteTemplateId === tpl.id;
                  const variables =
                    tpl.variables && tpl.variables.length > 0
                      ? tpl.variables
                      : [...COMMON_TEMPLATE_VARIABLES];
                  const isModifiedBuiltIn =
                    Boolean(tpl.builtInKey) &&
                    tpl.body !== DEFAULT_TEMPLATES[tpl.builtInKey!];

                  return (
                    <div
                      key={tpl.id}
                      className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2.5"
                    >
                      {isEditing ? (
                        <div className="space-y-3">
                          <div>
                            <label
                              htmlFor={`edit-title-${tpl.id}`}
                              className="block text-[11px] font-semibold text-slate-700"
                            >
                              Título do Modelo
                            </label>
                            <input
                              id={`edit-title-${tpl.id}`}
                              type="text"
                              value={editTemplateTitle}
                              onChange={(e) => setEditTemplateTitle(e.target.value)}
                              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor={`edit-body-${tpl.id}`}
                              className="block text-[11px] font-semibold text-slate-700"
                            >
                              Corpo da Mensagem
                            </label>
                            <textarea
                              id={`edit-body-${tpl.id}`}
                              rows={3}
                              value={editTemplateBody}
                              onChange={(e) => setEditTemplateBody(e.target.value)}
                              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs leading-relaxed text-slate-900 focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
                            />
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                            <span>Variáveis:</span>
                            {variables.map((v) => (
                              <button
                                key={v}
                                type="button"
                                onClick={() =>
                                  setEditTemplateBody((curr) =>
                                    appendVariableToText(curr, v),
                                  )
                                }
                                className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100"
                                title={`Inserir ${v} no final do texto`}
                              >
                                {v}
                              </button>
                            ))}
                          </div>

                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingTemplateId(null)}
                              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveEditTemplate(tpl.id)}
                              className="inline-flex items-center gap-1 rounded-md bg-[#C8102E] px-3 py-1 text-xs font-medium text-white hover:bg-[#A50D25]"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Salvar Alterações</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <span className="text-xs font-semibold text-slate-900">
                                {tpl.title}
                              </span>
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                  tpl.builtInKey
                                    ? 'bg-slate-100 text-slate-600'
                                    : 'bg-red-50 text-[#C8102E]'
                                }`}
                              >
                                {tpl.builtInKey ? 'Integrado' : 'Personalizado'}
                              </span>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {isModifiedBuiltIn && (
                                <button
                                  type="button"
                                  onClick={() => onRestoreBuiltInTemplate(tpl.id)}
                                  title="Restaurar texto original"
                                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
                                >
                                  <RotateCcw className="h-3 w-3" />
                                  <span className="hidden sm:inline">Restaurar</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={async () => {
                                  const ok = await copyToClipboard(tpl.body);
                                  if (ok) {
                                    onNotify('success', `Modelo "${tpl.title}" copiado.`);
                                  }
                                }}
                                title="Copiar texto do modelo"
                                className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-50"
                              >
                                <Copy className="h-3 w-3 text-slate-500" />
                                <span>Copiar</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleStartEditTemplate(tpl)}
                                title="Editar modelo"
                                aria-label={`Editar modelo ${tpl.title}`}
                                className="rounded p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>

                              {!isConfirmingDelete ? (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteTemplateId(tpl.id)}
                                  title="Excluir modelo"
                                  aria-label={`Excluir modelo ${tpl.title}`}
                                  className="rounded p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-[#C8102E]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              ) : (
                                <div className="flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-0.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onDeleteMessageTemplate(tpl.id);
                                      setConfirmDeleteTemplateId(null);
                                    }}
                                    className="text-[11px] font-semibold text-red-700 hover:underline"
                                  >
                                    Excluir
                                  </button>
                                  <span className="text-red-300">·</span>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteTemplateId(null)}
                                    className="text-[11px] font-medium text-slate-600 hover:underline"
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="whitespace-pre-wrap rounded-md border border-slate-100 bg-slate-50/80 px-3 py-2 text-xs leading-relaxed text-slate-700">
                            {tpl.body}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                            <span>Variáveis:</span>
                            {variables.map((v) => (
                              <code
                                key={v}
                                className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600"
                              >
                                {v}
                              </code>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>
      )}
    </div>
  );
}
