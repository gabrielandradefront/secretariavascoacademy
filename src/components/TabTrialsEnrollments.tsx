import React, { useMemo, useState } from 'react';
import {
  Copy,
  UserPlus,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Search,
  Shirt,
  Trash2,
  FileText,
  Plus,
  Link as LinkIcon,
  Calendar,
} from 'lucide-react';
import {
  AcademySettings,
  CATEGORIES,
  Category,
  DOCUMENT_ITEMS,
  DocumentKey,
  EnrollmentChecklistKey,
  Student,
  TRIAL_STATUSES,
  TrialClass,
  TrialStatus,
  UniformPrefill,
} from '../types/academy';
import {
  calculateCategory,
  formatDateBR,
  getChecklistProgress,
  getMissingDocuments,
} from '../utils/category';
import { copyToClipboard, renderTemplate } from '../utils/templates';

interface TabTrialsEnrollmentsProps {
  trials: TrialClass[];
  students: Student[];
  settings: AcademySettings;
  readOnly: boolean;
  onAddTrial: (trial: Omit<TrialClass, 'id' | 'createdAt' | 'status'>) => void;
  onUpdateTrialStatus: (id: string, status: TrialStatus) => void;
  onDeleteTrial: (id: string) => void;
  onConvertTrialToEnrollment: (trialId: string) => Student | null;
  onAddDirectStudent: (data: {
    name: string;
    birthDate: string;
    category: Category;
    guardianName: string;
    whatsapp: string;
    classesSchedule: string;
  }) => Student;
  onToggleChecklist: (studentId: string, key: EnrollmentChecklistKey) => void;
  onToggleDocument: (studentId: string, docKey: DocumentKey) => void;
  onMarkStudentDocsOk: (studentId: string) => void;
  onMarkAllDocsOk: (studentIds: string[]) => void;
  onDeleteStudent: (studentId: string) => void;
  onOpenUniformForStudent: (prefill: UniformPrefill) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function TabTrialsEnrollments({
  trials,
  students,
  settings,
  readOnly,
  onAddTrial,
  onUpdateTrialStatus,
  onDeleteTrial,
  onConvertTrialToEnrollment,
  onAddDirectStudent,
  onToggleChecklist,
  onToggleDocument,
  onMarkStudentDocsOk,
  onMarkAllDocsOk,
  onDeleteStudent,
  onOpenUniformForStudent,
  onNotify,
}: TabTrialsEnrollmentsProps) {
  // Formulário rápido de Aula Experimental
  const [trialName, setTrialName] = useState('');
  const [trialBirthDate, setTrialBirthDate] = useState('');
  const [trialGuardian, setTrialGuardian] = useState('');
  const [trialWhatsapp, setTrialWhatsapp] = useState('');
  const [trialDate, setTrialDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [trialTime, setTrialTime] = useState('18:00');
  const [trialFilter, setTrialFilter] = useState<TrialStatus | 'Todos'>('Todos');

  // Formulário opcional de Matrícula Direta
  const [showDirectForm, setShowDirectForm] = useState(false);
  const [directName, setDirectName] = useState('');
  const [directBirthDate, setDirectBirthDate] = useState('');
  const [directGuardian, setDirectGuardian] = useState('');
  const [directWhatsapp, setDirectWhatsapp] = useState('');
  const [directSchedule, setDirectSchedule] = useState('');

  // Filtros e expansão dos cards de Matrícula
  const [studentSearch, setStudentSearch] = useState('');
  const [studentCategoryFilter, setStudentCategoryFilter] = useState<Category | 'Todas'>('Todas');
  const [studentStatusFilter, setStudentStatusFilter] = useState<'all' | 'pending' | 'complete'>('all');
  const [expandedDocs, setExpandedDocs] = useState<Record<string, boolean>>({});
  const [highlightedStudentId, setHighlightedStudentId] = useState<string | null>(null);
  const [confirmDeleteStudentId, setConfirmDeleteStudentId] = useState<string | null>(null);

  const computedTrialCategory: Category | null = trialBirthDate
    ? calculateCategory(trialBirthDate)
    : null;

  const computedDirectCategory: Category | null = directBirthDate
    ? calculateCategory(directBirthDate)
    : null;

  const handleTrialSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    if (!trialName.trim() || !trialBirthDate || !trialGuardian.trim()) {
      onNotify('error', 'Preencha nome do aluno, data de nascimento e responsável.');
      return;
    }

    const category = calculateCategory(trialBirthDate);
    onAddTrial({
      studentName: trialName.trim(),
      birthDate: trialBirthDate,
      category,
      guardianName: trialGuardian.trim(),
      whatsapp: trialWhatsapp.trim(),
      scheduledDate: trialDate,
      scheduledTime: trialTime,
    });

    setTrialName('');
    setTrialBirthDate('');
    setTrialGuardian('');
    setTrialWhatsapp('');
    onNotify('success', `Aula experimental agendada (${category}).`);
  };

  const handleDirectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    if (!directName.trim() || !directBirthDate || !directGuardian.trim()) {
      onNotify('error', 'Preencha nome, data de nascimento e responsável para matricular.');
      return;
    }

    const created = onAddDirectStudent({
      name: directName.trim(),
      birthDate: directBirthDate,
      category: calculateCategory(directBirthDate),
      guardianName: directGuardian.trim(),
      whatsapp: directWhatsapp.trim(),
      classesSchedule: directSchedule.trim(),
    });

    setDirectName('');
    setDirectBirthDate('');
    setDirectGuardian('');
    setDirectWhatsapp('');
    setDirectSchedule('');
    setShowDirectForm(false);
    setHighlightedStudentId(created.id);
    onNotify('success', `Matrícula de ${created.name} iniciada no checklist.`);
  };

  const handleCopyTrialConfirmation = async (trial: TrialClass) => {
    const message = renderTemplate(settings.templates.trialConfirmation, {
      ALUNO: trial.studentName,
      RESPONSAVEL: trial.guardianName,
      CATEGORIA: trial.category,
      DATA: formatDateBR(trial.scheduledDate),
      HORARIO: trial.scheduledTime || 'a combinar',
    });
    const ok = await copyToClipboard(message);
    if (ok) {
      onNotify('success', `Confirmação de ${trial.studentName} copiada para colar no WhatsApp.`);
    } else {
      onNotify('error', 'Não foi possível copiar automaticamente.');
    }
  };

  const handleConvert = (trial: TrialClass) => {
    const created = onConvertTrialToEnrollment(trial.id);
    if (created) {
      setHighlightedStudentId(created.id);
      setStudentStatusFilter('all');
      setStudentCategoryFilter('Todas');
      onNotify(
        'success',
        `${trial.studentName} convertido em matrícula. Complete os 4 marcos abaixo.`,
      );
      window.setTimeout(() => {
        const el = document.getElementById(`student-card-${created.id}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 120);
    }
  };

  const handleCopyWelcome = async (student: Student) => {
    const groupLink = settings.groupLinks[student.category] || '';
    const message = renderTemplate(settings.templates.welcome, {
      ALUNO: student.name,
      RESPONSAVEL: student.guardianName,
      CATEGORIA: student.category,
      LINK_GRUPO: groupLink,
    });
    const ok = await copyToClipboard(message);
    if (ok) {
      onNotify('success', `Boas-vindas de ${student.name} copiadas para colar no WhatsApp.`);
    } else {
      onNotify('error', 'Não foi possível copiar a mensagem.');
    }
  };

  const handleCopyGroupLink = async (student: Student) => {
    const link = settings.groupLinks[student.category];
    if (!link) {
      onNotify('error', `Link do grupo ${student.category} não configurado na Aba 4.`);
      return;
    }
    const ok = await copyToClipboard(
      `Olá, ${student.guardianName}! Segue o link do grupo oficial da categoria ${student.category} (Vasco Academy Bangu) para o aluno ${student.name}: ${link}`,
    );
    if (ok) {
      onNotify('success', `Convite do grupo ${student.category} copiado para colar no WhatsApp.`);
    }
  };

  const handleCopyMissingDocs = async (student: Student) => {
    const missing = getMissingDocuments(student);
    if (missing.length === 0) {
      onNotify('info', `Dossiê de ${student.name} já está completo.`);
      return;
    }

    const pendingList = missing.map((item) => `• ${item}`).join('\n');
    const message = renderTemplate(settings.templates.documentReminder, {
      ALUNO: student.name,
      RESPONSAVEL: student.guardianName,
      CATEGORIA: student.category,
      PENDENCIAS: pendingList,
    });

    const ok = await copyToClipboard(message);
    if (ok) {
      onNotify(
        'success',
        `Cobrança com ${missing.length} documento(s) pendente(s) copiada para o WhatsApp.`,
      );
    }
  };

  const filteredTrials = useMemo(() => {
    return trials
      .filter((t) => (trialFilter === 'Todos' ? true : t.status === trialFilter))
      .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  }, [trials, trialFilter]);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return students.filter((s) => {
      if (studentCategoryFilter !== 'Todas' && s.category !== studentCategoryFilter) {
        return false;
      }
      const prog = getChecklistProgress(s);
      if (studentStatusFilter === 'pending' && prog.isComplete) return false;
      if (studentStatusFilter === 'complete' && !prog.isComplete) return false;

      if (q) {
        const hay = `${s.name} ${s.guardianName} ${s.whatsapp} ${s.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [students, studentSearch, studentCategoryFilter, studentStatusFilter]);

  const filteredStudentsPendingDocsIds = useMemo(
    () =>
      filteredStudents
        .filter((s) => getMissingDocuments(s).length > 0)
        .map((s) => s.id),
    [filteredStudents],
  );

  const summaryStats = useMemo(() => {
    const activeTrials = trials.filter((t) => t.status === 'Agendada' || t.status === 'Compareceu').length;
    const pendingChecklists = students.filter((s) => !getChecklistProgress(s).isComplete).length;
    const completedChecklists = students.length - pendingChecklists;
    const docsIncomplete = students.filter((s) => getMissingDocuments(s).length > 0).length;
    return { activeTrials, pendingChecklists, completedChecklists, docsIncomplete };
  }, [trials, students]);

  return (
    <div className="space-y-8">
      {/* Faixa compacta de resumo operacional */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-lg border border-[#e2e8f0] bg-white px-4 py-3.5">
          <p className="text-xs font-medium text-slate-500">Experimentais ativas</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">
            {summaryStats.activeTrials}
          </p>
        </div>
        <div className="rounded-lg border border-[#e2e8f0] bg-white px-4 py-3.5">
          <p className="text-xs font-medium text-slate-500">Matrículas em andamento</p>
          <p className="mt-1 text-2xl font-semibold text-amber-700 tabular-nums">
            {summaryStats.pendingChecklists}
          </p>
        </div>
        <div className="rounded-lg border border-[#e2e8f0] bg-white px-4 py-3.5">
          <p className="text-xs font-medium text-slate-500">Matrículas concluídas (4/4)</p>
          <p className="mt-1 text-2xl font-semibold text-emerald-700 tabular-nums">
            {summaryStats.completedChecklists}
          </p>
        </div>
        <div className="rounded-lg border border-[#e2e8f0] bg-white px-4 py-3.5">
          <p className="text-xs font-medium text-slate-500">Dossiês com pendência</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">
            {summaryStats.docsIncomplete}
          </p>
        </div>
      </div>

      {/* SEÇÃO 1: AGENDAMENTO DE AULAS EXPERIMENTAIS */}
      <section className="rounded-lg border border-[#e2e8f0] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              1. Agendamento de Aulas Experimentais
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              A categoria é calculada automaticamente pelo ano de nascimento (tabela 2026: Sub 05 a Sub 17).
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-md bg-slate-100 p-0.5">
            {(['Todos', ...TRIAL_STATUSES] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setTrialFilter(status)}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  trialFilter === status
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        {/* Formulário rápido */}
        <form
          onSubmit={handleTrialSubmit}
          className="border-b border-[#e2e8f0] bg-[#f8fafc] px-5 py-4"
        >
          <fieldset disabled={readOnly} className="disabled:opacity-65">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
            <div className="lg:col-span-3">
              <label className="block text-xs font-medium text-slate-600">
                Nome do Aluno *
              </label>
              <input
                type="text"
                required
                value={trialName}
                onChange={(e) => setTrialName(e.target.value)}
                placeholder="Nome completo"
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#b91c1c] focus:outline-none focus:ring-1 focus:ring-[#b91c1c]"
              />
            </div>

            <div className="lg:col-span-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-slate-600">
                  Nascimento *
                </label>
                {computedTrialCategory && (
                  <span className="text-xs font-semibold text-[#b91c1c]">
                    {computedTrialCategory}
                  </span>
                )}
              </div>
              <input
                type="date"
                required
                value={trialBirthDate}
                onChange={(e) => setTrialBirthDate(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-[#b91c1c] focus:outline-none focus:ring-1 focus:ring-[#b91c1c]"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-600">
                Responsável *
              </label>
              <input
                type="text"
                required
                value={trialGuardian}
                onChange={(e) => setTrialGuardian(e.target.value)}
                placeholder="Nome do responsável"
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#b91c1c] focus:outline-none focus:ring-1 focus:ring-[#b91c1c]"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-600">
                WhatsApp
              </label>
              <input
                type="text"
                value={trialWhatsapp}
                onChange={(e) => setTrialWhatsapp(e.target.value)}
                placeholder="(21) 99999-9999"
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 placeholder:text-slate-400 focus:border-[#b91c1c] focus:outline-none focus:ring-1 focus:ring-[#b91c1c]"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-600">
                Data / Horário
              </label>
              <div className="mt-1 flex gap-1.5">
                <input
                  type="date"
                  value={trialDate}
                  onChange={(e) => setTrialDate(e.target.value)}
                  className="w-full min-w-0 rounded-md border border-slate-300 bg-white px-2 py-2 text-xs tabular-nums text-slate-900 focus:border-[#b91c1c] focus:outline-none focus:ring-1 focus:ring-[#b91c1c]"
                />
                <input
                  type="time"
                  value={trialTime}
                  onChange={(e) => setTrialTime(e.target.value)}
                  className="w-24 shrink-0 rounded-md border border-slate-300 bg-white px-2 py-2 text-xs tabular-nums text-slate-900 focus:border-[#b91c1c] focus:outline-none focus:ring-1 focus:ring-[#b91c1c]"
                />
              </div>
            </div>

            <div className="flex items-end lg:col-span-1">
              <button
                type="submit"
                disabled={readOnly}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[#b91c1c] px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-[#991b1b] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
              >
                <Plus className="h-4 w-4 shrink-0" />
                <span>Agendar</span>
              </button>
            </div>
          </div>
          </fieldset>
        </form>

        {/* Lista de aulas experimentais */}
        <div className="overflow-x-auto">
          {filteredTrials.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-slate-500">
              Nenhuma aula experimental encontrada para o filtro selecionado.
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#e2e8f0] text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">Aluno & Categoria</th>
                  <th className="px-4 py-3">Responsável / WhatsApp</th>
                  <th className="px-4 py-3">Aula</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTrials.map((trial) => {
                  const isEnrolled = trial.status === 'Matriculado';
                  return (
                    <tr
                      key={trial.id}
                      className="transition-colors hover:bg-slate-50/70"
                    >
                      <td className="px-5 py-3.5">
                        <div className="font-medium text-slate-900">
                          {trial.studentName}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                          <span className="font-medium text-slate-700">{trial.category}</span>
                          <span aria-hidden="true"> · </span>
                          <span>Nasc. {formatDateBR(trial.birthDate)}</span>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="text-slate-800">{trial.guardianName}</div>
                        <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                          {trial.whatsapp || 'Sem WhatsApp'}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 text-xs text-slate-700 tabular-nums">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          <span>
                            {formatDateBR(trial.scheduledDate)} às {trial.scheduledTime || '—'}
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <select
                          aria-label={`Status experimental de ${trial.studentName}`}
                          disabled={readOnly}
                          value={trial.status}
                          onChange={(e) =>
                            onUpdateTrialStatus(trial.id, e.target.value as TrialStatus)
                          }
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-[#b91c1c] disabled:cursor-not-allowed disabled:opacity-70 ${
                            trial.status === 'Matriculado'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : trial.status === 'Compareceu'
                                ? 'border-blue-200 bg-blue-50 text-blue-800'
                                : trial.status === 'Faltou'
                                  ? 'border-red-200 bg-red-50 text-red-800'
                                  : 'border-slate-300 bg-white text-slate-700'
                          }`}
                        >
                          {TRIAL_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => handleCopyTrialConfirmation(trial)}
                            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 whitespace-nowrap"
                            title="Copiar mensagem de confirmação para colar no WhatsApp"
                          >
                            <Copy className="h-3.5 w-3.5 text-slate-500" />
                            <span>Copiar Confirmação</span>
                          </button>

                          {!isEnrolled ? (
                            <button
                              type="button"
                              disabled={readOnly}
                              onClick={() => handleConvert(trial)}
                              className="inline-flex items-center gap-1.5 rounded-md bg-[#111827] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
                            >
                              <UserPlus className="h-3.5 w-3.5" />
                              <span>Converter em Matrícula</span>
                            </button>
                          ) : (
                            <span className="text-xs font-medium text-emerald-700 whitespace-nowrap px-2">
                              Já matriculado
                            </span>
                          )}

                          {!readOnly && (
                            <button
                              type="button"
                              onClick={() => onDeleteTrial(trial.id)}
                              aria-label={`Remover experimental de ${trial.studentName}`}
                              className="rounded p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* SEÇÃO 2: CHECKLIST OBRIGATÓRIO DE NOVA MATRÍCULA (TRAVA DE CONCLUSÃO) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              2. Checklist Obrigatório de Matrícula & Dossiê de Documentos
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              O aluno só muda para o status Concluído quando os 4 marcos obrigatórios da secretaria estiverem marcados.
            </p>
          </div>

          {!readOnly && (
            <button
              type="button"
              onClick={() => setShowDirectForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition-colors hover:border-slate-400 hover:bg-slate-50 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 text-[#b91c1c]" />
              <span>{showDirectForm ? 'Fechar Cadastro Direto' : 'Nova Matrícula Direta'}</span>
            </button>
          )}
        </div>

        {/* Formulário opcional de matrícula direta */}
        {showDirectForm && !readOnly && (
          <form
            onSubmit={handleDirectSubmit}
            className="rounded-lg border border-[#e2e8f0] bg-white p-5"
          >
            <div className="mb-3 text-sm font-semibold text-slate-900">
              Cadastrar Matrícula Direta (sem aula experimental prévia)
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
              <div className="lg:col-span-3">
                <label className="block text-xs font-medium text-slate-600">
                  Nome do Aluno *
                </label>
                <input
                  type="text"
                  required
                  value={directName}
                  onChange={(e) => setDirectName(e.target.value)}
                  placeholder="Nome completo"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-[#b91c1c] focus:outline-none focus:ring-1 focus:ring-[#b91c1c]"
                />
              </div>

              <div className="lg:col-span-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-slate-600">
                    Nascimento *
                  </label>
                  {computedDirectCategory && (
                    <span className="text-xs font-semibold text-[#b91c1c]">
                      {computedDirectCategory}
                    </span>
                  )}
                </div>
                <input
                  type="date"
                  required
                  value={directBirthDate}
                  onChange={(e) => setDirectBirthDate(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-[#b91c1c] focus:outline-none focus:ring-1 focus:ring-[#b91c1c]"
                />
              </div>

              <div className="lg:col-span-2">
                <label className="block text-xs font-medium text-slate-600">
                  Responsável *
                </label>
                <input
                  type="text"
                  required
                  value={directGuardian}
                  onChange={(e) => setDirectGuardian(e.target.value)}
                  placeholder="Nome do responsável"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-[#b91c1c] focus:outline-none focus:ring-1 focus:ring-[#b91c1c]"
                />
              </div>

              <div className="lg:col-span-2">
                <label className="block text-xs font-medium text-slate-600">
                  WhatsApp
                </label>
                <input
                  type="text"
                  value={directWhatsapp}
                  onChange={(e) => setDirectWhatsapp(e.target.value)}
                  placeholder="(21) 99999-9999"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-[#b91c1c] focus:outline-none focus:ring-1 focus:ring-[#b91c1c]"
                />
              </div>

              <div className="lg:col-span-2">
                <label className="block text-xs font-medium text-slate-600">
                  Turma / Horário
                </label>
                <input
                  type="text"
                  value={directSchedule}
                  onChange={(e) => setDirectSchedule(e.target.value)}
                  placeholder="Ex.: Ter/Qui 18h"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-[#b91c1c] focus:outline-none focus:ring-1 focus:ring-[#b91c1c]"
                />
              </div>

              <div className="flex items-end lg:col-span-1">
                <button
                  type="submit"
                  className="w-full rounded-md bg-[#b91c1c] px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-[#991b1b] whitespace-nowrap"
                >
                  Salvar
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Barra de busca e filtros */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e2e8f0] bg-white px-4 py-3">
          <div className="relative min-w-[220px] flex-1 max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              placeholder="Buscar aluno, responsável ou WhatsApp..."
              className="w-full rounded-md border border-slate-300 bg-white py-1.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#b91c1c] focus:outline-none focus:ring-1 focus:ring-[#b91c1c]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filtrar por categoria"
              value={studentCategoryFilter}
              onChange={(e) =>
                setStudentCategoryFilter(e.target.value as Category | 'Todas')
              }
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-[#b91c1c] focus:outline-none"
            >
              <option value="Todas">Todas as categorias</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1 rounded-md bg-slate-100 p-0.5">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'pending', label: 'Pendentes' },
                  { id: 'complete', label: 'Concluídos' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStudentStatusFilter(tab.id)}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    studentStatusFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {!readOnly && filteredStudentsPendingDocsIds.length > 0 && (
              <button
                type="button"
                onClick={() => onMarkAllDocsOk(filteredStudentsPendingDocsIds)}
                className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-800 transition-colors hover:border-emerald-300 hover:bg-emerald-100 whitespace-nowrap"
                title="Marcar todos os 8 documentos como entregues para os alunos exibidos"
              >
                <CheckCheck className="h-3.5 w-3.5 text-emerald-700" />
                <span>
                  Marcar todos como Docs OK ({filteredStudentsPendingDocsIds.length})
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Lista de cards de alunos matriculados */}
        {filteredStudents.length === 0 ? (
          <div className="rounded-lg border border-[#e2e8f0] bg-white px-6 py-12 text-center text-sm text-slate-500">
            Nenhum aluno matriculado corresponde aos filtros atuais.
          </div>
        ) : (
          <div className="space-y-4">
            {filteredStudents.map((student) => {
              const progress = getChecklistProgress(student);
              const progressPct = (progress.completed / progress.total) * 100;
              const missingDocs = getMissingDocuments(student);
              const deliveredDocsCount = DOCUMENT_ITEMS.length - missingDocs.length;
              const isDocsOpen = Boolean(expandedDocs[student.id]);
              const isHighlighted = highlightedStudentId === student.id;

              return (
                <article
                  key={student.id}
                  id={`student-card-${student.id}`}
                  className={`rounded-lg border bg-white transition-colors ${
                    isHighlighted
                      ? 'border-[#b91c1c] ring-1 ring-[#b91c1c]/20'
                      : 'border-[#e2e8f0]'
                  }`}
                >
                  {/* Cabeçalho do card */}
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="text-base font-semibold text-slate-900">
                          {student.name}
                        </h3>
                        <span
                          className={`text-xs font-semibold ${
                            progress.isComplete ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {progress.isComplete
                            ? 'Concluído (4/4)'
                            : `Em andamento (${progress.completed}/4)`}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums">
                        <span className="font-medium text-slate-700">{student.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>Nasc. {formatDateBR(student.birthDate)}</span>
                        <span aria-hidden="true">·</span>
                        <span>Resp.: {student.guardianName}</span>
                        {student.whatsapp && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{student.whatsapp}</span>
                          </>
                        )}
                        {student.classesSchedule && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{student.classesSchedule}</span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Barra de progresso e exclusão segura */}
                    <div className="flex items-center gap-4 shrink-0">
                      <div className="w-36">
                        <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                          <span>Checklist</span>
                          <span className="font-semibold text-slate-700">
                            {progress.completed}/{progress.total}
                          </span>
                        </div>
                        <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full transition-all duration-200 ${
                              progress.isComplete ? 'bg-emerald-600' : 'bg-[#b91c1c]'
                            }`}
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      </div>

                      {!readOnly && confirmDeleteStudentId === student.id ? (
                        <div className="flex items-center gap-1 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteStudent(student.id);
                              setConfirmDeleteStudentId(null);
                            }}
                            className="rounded bg-red-600 px-2 py-1 font-medium text-white hover:bg-red-700"
                          >
                            Excluir
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteStudentId(null)}
                            className="rounded px-2 py-1 text-slate-500 hover:bg-slate-100"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : !readOnly ? (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteStudentId(student.id)}
                          aria-label={`Excluir matrícula de ${student.name}`}
                          className="rounded p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {/* Os 4 Marcos Obrigatórios */}
                  <div className="grid grid-cols-1 gap-2.5 px-5 py-4 md:grid-cols-2">
                    {/* Marco 1: NexoControl */}
                    <div className="flex items-center justify-between gap-3 rounded-md border border-slate-200/80 bg-[#f8fafc] px-3.5 py-2.5">
                      <label
                        className={`flex items-center gap-2.5 text-sm text-slate-800 ${
                          readOnly ? 'cursor-not-allowed opacity-80' : 'cursor-pointer'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={readOnly}
                          checked={student.checklist.nexoRegistered}
                          onChange={() =>
                            onToggleChecklist(student.id, 'nexoRegistered')
                          }
                          className="h-4 w-4 rounded border-slate-300 accent-[#111827] disabled:cursor-not-allowed"
                        />
                        <span
                          className={
                            student.checklist.nexoRegistered
                              ? 'text-slate-500 line-through'
                              : 'font-medium text-slate-800'
                          }
                        >
                          Cadastrado no NexoControl
                        </span>
                      </label>
                      <span className="text-xs text-slate-400 whitespace-nowrap">
                        {student.nexoStatus}
                      </span>
                    </div>

                    {/* Marco 2: Boas-vindas enviadas */}
                    <div className="flex items-center justify-between gap-3 rounded-md border border-slate-200/80 bg-[#f8fafc] px-3.5 py-2.5">
                      <label
                        className={`flex items-center gap-2.5 text-sm text-slate-800 ${
                          readOnly ? 'cursor-not-allowed opacity-80' : 'cursor-pointer'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={readOnly}
                          checked={student.checklist.welcomeSent}
                          onChange={() =>
                            onToggleChecklist(student.id, 'welcomeSent')
                          }
                          className="h-4 w-4 rounded border-slate-300 accent-[#111827] disabled:cursor-not-allowed"
                        />
                        <span
                          className={
                            student.checklist.welcomeSent
                              ? 'text-slate-500 line-through'
                              : 'font-medium text-slate-800'
                          }
                        >
                          Boas-vindas enviadas
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() => handleCopyWelcome(student)}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        <Copy className="h-3 w-3 text-slate-500" />
                        <span>Copiar Boas-vindas</span>
                      </button>
                    </div>

                    {/* Marco 3: Convite do grupo enviado */}
                    <div className="flex items-center justify-between gap-3 rounded-md border border-slate-200/80 bg-[#f8fafc] px-3.5 py-2.5">
                      <label
                        className={`flex items-center gap-2.5 text-sm text-slate-800 ${
                          readOnly ? 'cursor-not-allowed opacity-80' : 'cursor-pointer'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={readOnly}
                          checked={student.checklist.groupInviteSent}
                          onChange={() =>
                            onToggleChecklist(student.id, 'groupInviteSent')
                          }
                          className="h-4 w-4 rounded border-slate-300 accent-[#111827] disabled:cursor-not-allowed"
                        />
                        <span
                          className={
                            student.checklist.groupInviteSent
                              ? 'text-slate-500 line-through'
                              : 'font-medium text-slate-800'
                          }
                        >
                          Convite do grupo enviado
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() => handleCopyGroupLink(student)}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        <LinkIcon className="h-3 w-3 text-slate-500" />
                        <span>Link {student.category}</span>
                      </button>
                    </div>

                    {/* Marco 4: Pedido de uniforme registrado */}
                    <div className="flex items-center justify-between gap-3 rounded-md border border-slate-200/80 bg-[#f8fafc] px-3.5 py-2.5">
                      <label
                        className={`flex items-center gap-2.5 text-sm text-slate-800 ${
                          readOnly ? 'cursor-not-allowed opacity-80' : 'cursor-pointer'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={readOnly}
                          checked={student.checklist.uniformOrdered}
                          onChange={() =>
                            onToggleChecklist(student.id, 'uniformOrdered')
                          }
                          className="h-4 w-4 rounded border-slate-300 accent-[#111827] disabled:cursor-not-allowed"
                        />
                        <span
                          className={
                            student.checklist.uniformOrdered
                              ? 'text-slate-500 line-through'
                              : 'font-medium text-slate-800'
                          }
                        >
                          Pedido de uniforme registrado
                        </span>
                      </label>
                      <button
                        type="button"
                        disabled={readOnly}
                        onClick={() =>
                          onOpenUniformForStudent({
                            studentId: student.id,
                            studentName: student.name,
                            category: student.category,
                            guardianName: student.guardianName,
                            whatsapp: student.whatsapp,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-[#b91c1c] hover:text-[#b91c1c] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
                      >
                        <Shirt className="h-3 w-3" />
                        <span>Registrar na Aba 2</span>
                      </button>
                    </div>
                  </div>

                  {/* Barra expansível do Dossiê de Documentos & Exames */}
                  <div className="border-t border-slate-100 px-5 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedDocs((prev) => ({
                            ...prev,
                            [student.id]: !prev[student.id],
                          }))
                        }
                        className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 transition-colors hover:text-slate-950"
                      >
                        <FileText className="h-3.5 w-3.5 text-slate-400" />
                        <span>Dossiê de Documentos & Exames</span>
                        <span
                          className={`tabular-nums font-semibold ${
                            missingDocs.length === 0
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          ({deliveredDocsCount}/{DOCUMENT_ITEMS.length} entregues)
                        </span>
                        {isDocsOpen ? (
                          <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                        )}
                      </button>

                      {missingDocs.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-2">
                          {!readOnly && (
                            <button
                              type="button"
                              onClick={() => onMarkStudentDocsOk(student.id)}
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 transition-colors hover:border-emerald-300 hover:bg-emerald-100 whitespace-nowrap"
                              title="Marcar todos os 8 documentos deste aluno como entregues"
                            >
                              <Check className="h-3 w-3 text-emerald-700" />
                              <span>Marcar Docs OK</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleCopyMissingDocs(student)}
                            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 whitespace-nowrap"
                          >
                            <Copy className="h-3 w-3 text-slate-500" />
                            <span>
                              Copiar Cobrança ({missingDocs.length} pendente
                              {missingDocs.length > 1 ? 's' : ''})
                            </span>
                          </button>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                          <Check className="h-3.5 w-3.5" />
                          <span>Dossiê completo</span>
                        </span>
                      )}
                    </div>

                    {isDocsOpen && (
                      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 sm:grid-cols-4">
                        {DOCUMENT_ITEMS.map((doc) => {
                          const checked = student.documents[doc.key];
                          return (
                            <label
                              key={doc.key}
                              className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs transition-colors ${
                                readOnly ? 'cursor-not-allowed opacity-80' : 'cursor-pointer'
                              } ${
                                checked
                                  ? 'border-emerald-200 bg-emerald-50/50 text-emerald-900'
                                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <input
                                type="checkbox"
                                disabled={readOnly}
                                checked={checked}
                                onChange={() =>
                                  onToggleDocument(student.id, doc.key)
                                }
                                className="h-3.5 w-3.5 rounded border-slate-300 accent-emerald-700 disabled:cursor-not-allowed"
                              />
                              <span className="truncate font-medium">
                                {doc.shortLabel}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
