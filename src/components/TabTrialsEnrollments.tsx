import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  CalendarPlus,
  ClipboardPaste,
  Sparkles,
  AlertCircle,
  Clock,
  MessageCircle,
  RotateCcw,
  Users,
  X,
} from 'lucide-react';
import {
  AcademySettings,
  Category,
  DOCUMENT_ITEMS,
  DocumentKey,
  EnrollmentChecklistKey,
  STUDENT_CATEGORIES,
  Student,
  StudentCategory,
  TRIAL_STATUSES,
  TrialClass,
  TrialStatus,
  UniformPrefill,
  VALIDITY_DOCUMENT_KEYS,
  ValidityDocumentKey,
  getStudentGroupLink,
} from '../types/academy';
import {
  DocumentValidityState,
  buildGoogleCalendarTrialUrl,
  calculateCategory,
  formatDateBR,
  getChecklistProgress,
  getDocumentValidityInfo,
  getMissingDocuments,
  hasExpiringOrExpiredExam,
  isValidityDocumentKey,
  parseTrialWhatsAppText,
} from '../utils/category';
import {
  buildTrialMissedRescheduleMessage,
  buildWhatsAppUrl,
  copyToClipboard,
  renderTemplate,
} from '../utils/templates';

export interface TrialsNavRequest {
  nonce: number;
  filter?: 'all' | 'pending' | 'complete' | 'expiring' | 'pending_exams';
  focusTrialForm?: boolean;
}

interface TabTrialsEnrollmentsProps {
  trials: TrialClass[];
  students: Student[];
  settings: AcademySettings;
  readOnly: boolean;
  navRequest?: TrialsNavRequest | null;
  onAddTrial: (trial: Omit<TrialClass, 'id' | 'createdAt' | 'status'>) => void;
  onUpdateTrialStatus: (id: string, status: TrialStatus) => void;
  onDeleteTrial: (id: string) => void;
  onConvertTrialToEnrollment: (trialId: string) => Student | null;
  onAddDirectStudent: (data: {
    name: string;
    birthDate: string;
    category: StudentCategory;
    guardianName: string;
    whatsapp: string;
    classesSchedule: string;
  }) => Student;
  onToggleChecklist: (studentId: string, key: EnrollmentChecklistKey) => void;
  onToggleDocument: (studentId: string, docKey: DocumentKey) => void;
  onUpdateDocumentIssuedDate: (
    studentId: string,
    docKey: ValidityDocumentKey,
    issuedAt: string,
  ) => void;
  onMarkStudentDocsOk: (studentId: string) => void;
  onMarkAllDocsOk: (studentIds: string[]) => void;
  onResetDocsBatch: (studentIds: string[], scope: 'exams_only' | 'all_docs') => void;
  onUpdateStudentCategory: (studentId: string, category: StudentCategory) => void;
  onDeleteStudent: (studentId: string) => void;
  onOpenUniformForStudent: (prefill: UniformPrefill) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

function getValidityBadgeClass(state: DocumentValidityState): string {
  switch (state) {
    case 'valid':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'expiring':
      return 'border-amber-300 bg-amber-50 text-amber-800';
    case 'expired':
      return 'border-red-300 bg-red-50 text-red-800';
    case 'no_date':
      return 'border-slate-300 bg-slate-100 text-slate-600';
    default:
      return 'border-slate-200 bg-slate-50 text-slate-500';
  }
}

export function TabTrialsEnrollments({
  trials,
  students,
  settings,
  readOnly,
  navRequest,
  onAddTrial,
  onUpdateTrialStatus,
  onDeleteTrial,
  onConvertTrialToEnrollment,
  onAddDirectStudent,
  onToggleChecklist,
  onToggleDocument,
  onUpdateDocumentIssuedDate,
  onMarkStudentDocsOk,
  onMarkAllDocsOk,
  onResetDocsBatch,
  onUpdateStudentCategory,
  onDeleteStudent,
  onOpenUniformForStudent,
  onNotify,
}: TabTrialsEnrollmentsProps) {
  // Formulário rápido de Aula Experimental
  const [trialEntryMode, setTrialEntryMode] = useState<'manual' | 'whatsapp'>('manual');
  const [trialWhatsappRawText, setTrialWhatsappRawText] = useState('');
  const [trialExtractNotice, setTrialExtractNotice] = useState<{
    fields: string[];
  } | null>(null);
  const [trialName, setTrialName] = useState('');
  const [trialBirthDate, setTrialBirthDate] = useState('');
  const [trialCategory, setTrialCategory] = useState<StudentCategory>('Sub 11');
  const [trialCategoryManual, setTrialCategoryManual] = useState(false);
  const [trialGuardian, setTrialGuardian] = useState('');
  const [trialWhatsapp, setTrialWhatsapp] = useState('');
  const [trialDate, setTrialDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [trialTime, setTrialTime] = useState('18:00');
  const [trialNotes, setTrialNotes] = useState('');
  const [trialFilter, setTrialFilter] = useState<TrialStatus | 'Todos'>('Todos');
  const [lastCreatedTrial, setLastCreatedTrial] = useState<{
    studentName: string;
    category: StudentCategory;
    guardianName: string;
    whatsapp: string;
    scheduledDate: string;
    scheduledTime: string;
    notes?: string;
  } | null>(null);

  // Formulário opcional de Matrícula Direta
  const [showDirectForm, setShowDirectForm] = useState(false);
  const [directName, setDirectName] = useState('');
  const [directBirthDate, setDirectBirthDate] = useState('');
  const [directCategory, setDirectCategory] = useState<StudentCategory>('Sub 11');
  const [directCategoryManual, setDirectCategoryManual] = useState(false);
  const [directGuardian, setDirectGuardian] = useState('');
  const [directWhatsapp, setDirectWhatsapp] = useState('');
  const [directSchedule, setDirectSchedule] = useState('');

  // Filtros e expansão dos cards de Matrícula
  const [studentSearch, setStudentSearch] = useState('');
  const [studentCategoryFilter, setStudentCategoryFilter] = useState<StudentCategory | 'Todas'>('Todas');
  const [studentStatusFilter, setStudentStatusFilter] = useState<
    'all' | 'pending' | 'complete' | 'expiring' | 'pending_exams'
  >('all');
  const [expandedDocs, setExpandedDocs] = useState<Record<string, boolean>>({});
  const [highlightedStudentId, setHighlightedStudentId] = useState<string | null>(null);
  const [confirmDeleteStudentId, setConfirmDeleteStudentId] = useState<string | null>(null);
  const [showResetBatchMenu, setShowResetBatchMenu] = useState(false);
  const resetBatchMenuRef = useRef<HTMLDivElement | null>(null);
  const trialNameInputRef = useRef<HTMLInputElement | null>(null);
  const dateInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    if (!navRequest) return;
    if (navRequest.filter) {
      setStudentStatusFilter(navRequest.filter);
      setStudentCategoryFilter('Todas');
      setStudentSearch('');
    }
    if (navRequest.focusTrialForm && !readOnly) {
      setTrialEntryMode('manual');
      window.setTimeout(() => {
        trialNameInputRef.current?.focus();
      }, 180);
    }
  }, [navRequest, readOnly]);

  useEffect(() => {
    if (!showResetBatchMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        resetBatchMenuRef.current &&
        !resetBatchMenuRef.current.contains(e.target as Node)
      ) {
        setShowResetBatchMenu(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowResetBatchMenu(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [showResetBatchMenu]);

  const focusValidityDateInput = (studentId: string, docKey: ValidityDocumentKey) => {
    setExpandedDocs((prev) => ({ ...prev, [studentId]: true }));
    window.setTimeout(() => {
      const input = dateInputRefs.current[`${studentId}:${docKey}`];
      if (input) {
        input.focus();
        if (typeof input.showPicker === 'function') {
          try {
            input.showPicker();
          } catch {
            // Navegadores que bloqueiam showPicker sem gesto direto mantêm o foco no campo
          }
        }
      }
    }, 60);
  };

  const computedTrialCategory: StudentCategory =
    trialBirthDate && !trialCategoryManual
      ? calculateCategory(trialBirthDate)
      : trialCategory;

  const computedDirectCategory: Category | null = directBirthDate
    ? calculateCategory(directBirthDate)
    : null;

  const handleExtractWhatsAppTrial = () => {
    if (readOnly) return;
    if (!trialWhatsappRawText.trim()) {
      onNotify('info', 'Cole a mensagem do WhatsApp antes de extrair.');
      return;
    }

    const parsed = parseTrialWhatsAppText(trialWhatsappRawText);
    if (parsed.matchedFields.length === 0) {
      onNotify(
        'info',
        'Não foi possível identificar campos automáticos. Ajuste o texto ou preencha manualmente.',
      );
      return;
    }

    setTrialName(parsed.studentName);
    setTrialBirthDate(parsed.birthDate);
    if (parsed.category) {
      setTrialCategory(parsed.category);
      setTrialCategoryManual(true);
    } else if (parsed.birthDate) {
      setTrialCategory(calculateCategory(parsed.birthDate));
      setTrialCategoryManual(false);
    }
    setTrialGuardian(parsed.guardianName);
    setTrialWhatsapp(parsed.whatsapp);
    if (parsed.scheduledDate) {
      setTrialDate(parsed.scheduledDate);
    }
    if (parsed.scheduledTime) {
      setTrialTime(parsed.scheduledTime);
    }
    setTrialNotes(parsed.notes);
    setTrialExtractNotice({ fields: parsed.matchedFields });
    setTrialEntryMode('manual');
    onNotify('success', 'Dados extraídos! Confira os campos e clique em Agendar.');
  };

  const handleTrialSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    if (!trialName.trim()) {
      onNotify('error', 'Preencha pelo menos o nome do aluno.');
      return;
    }

    const category = computedTrialCategory;
    const trimmedNotes = trialNotes.trim();
    const createdTrialPayload = {
      studentName: trialName.trim(),
      birthDate: trialBirthDate,
      category,
      guardianName: trialGuardian.trim(),
      whatsapp: trialWhatsapp.trim(),
      scheduledDate: trialDate,
      scheduledTime: trialTime,
      ...(trimmedNotes ? { notes: trimmedNotes } : {}),
    };
    onAddTrial(createdTrialPayload);
    setLastCreatedTrial({
      studentName: createdTrialPayload.studentName,
      category: createdTrialPayload.category,
      guardianName: createdTrialPayload.guardianName,
      whatsapp: createdTrialPayload.whatsapp,
      scheduledDate: createdTrialPayload.scheduledDate,
      scheduledTime: createdTrialPayload.scheduledTime,
      notes: createdTrialPayload.notes,
    });

    setTrialName('');
    setTrialBirthDate('');
    setTrialCategory('Sub 11');
    setTrialCategoryManual(false);
    setTrialGuardian('');
    setTrialWhatsapp('');
    setTrialNotes('');
    setTrialWhatsappRawText('');
    setTrialExtractNotice(null);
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
      category: directCategoryManual
        ? directCategory
        : calculateCategory(directBirthDate),
      guardianName: directGuardian.trim(),
      whatsapp: directWhatsapp.trim(),
      classesSchedule: directSchedule.trim(),
    });

    setDirectName('');
    setDirectBirthDate('');
    setDirectCategory('Sub 11');
    setDirectCategoryManual(false);
    setDirectGuardian('');
    setDirectWhatsapp('');
    setDirectSchedule('');
    setShowDirectForm(false);
    setHighlightedStudentId(created.id);
    onNotify('success', `Matrícula de ${created.name} iniciada no checklist.`);
  };

  const handleCopyTrialConfirmation = async (trial: TrialClass) => {
    const groupLink =
      settings.generalGroupLink?.trim() || getStudentGroupLink(settings, trial.category);
    const message = renderTemplate(settings.templates.trialConfirmation, {
      ALUNO: trial.studentName,
      RESPONSAVEL: trial.guardianName || 'Responsável',
      CATEGORIA: trial.category,
      DATA: formatDateBR(trial.scheduledDate),
      HORARIO: trial.scheduledTime || 'a combinar',
      LINK_GRUPO: groupLink,
    });
    const ok = await copyToClipboard(message);
    if (ok) {
      onNotify('success', `Confirmação de ${trial.studentName} copiada para colar no WhatsApp.`);
    } else {
      onNotify('error', 'Não foi possível copiar automaticamente.');
    }
  };

  const handleCopyMissedTrialMessage = async (trial: TrialClass) => {
    const message = buildTrialMissedRescheduleMessage(trial);
    const ok = await copyToClipboard(message);
    if (ok) {
      onNotify(
        'info',
        `Sem telefone cadastrado — mensagem de falta/reagendamento de ${trial.studentName} copiada para colar no WhatsApp.`,
      );
    } else {
      onNotify('error', 'Não foi possível copiar a mensagem automaticamente.');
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
    const groupLink = getStudentGroupLink(settings, student.category);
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
    const link = getStudentGroupLink(settings, student.category);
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
    const groupLink =
      settings.generalGroupLink?.trim() || getStudentGroupLink(settings, student.category);
    const message = renderTemplate(settings.templates.documentReminder, {
      ALUNO: student.name,
      RESPONSAVEL: student.guardianName,
      CATEGORIA: student.category,
      PENDENCIAS: pendingList,
      LINK_GRUPO: groupLink,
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

  const examsAttentionCount = useMemo(
    () => students.filter((s) => hasExpiringOrExpiredExam(s)).length,
    [students],
  );

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    const list = students.filter((s) => {
      if (studentCategoryFilter !== 'Todas' && s.category !== studentCategoryFilter) {
        return false;
      }
      const prog = getChecklistProgress(s);
      if (studentStatusFilter === 'pending' && prog.isComplete) return false;
      if (studentStatusFilter === 'complete' && !prog.isComplete) return false;
      if (studentStatusFilter === 'expiring' && !hasExpiringOrExpiredExam(s)) {
        return false;
      }
      if (studentStatusFilter === 'pending_exams') {
        const hasPendingExam =
          s.nexoStatus === 'Ativo' &&
          VALIDITY_DOCUMENT_KEYS.some(
            (key) => !s.documents[key] || getDocumentValidityInfo(s, key).state === 'expired',
          );
        if (!hasPendingExam) return false;
      }

      if (q) {
        const hay = `${s.name} ${s.guardianName} ${s.whatsapp} ${s.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (studentStatusFilter === 'expiring') {
      const getMinDays = (s: Student) => {
        const vals = VALIDITY_DOCUMENT_KEYS.map((k) => getDocumentValidityInfo(s, k).daysRemaining)
          .filter((d): d is number => d !== null);
        return vals.length > 0 ? Math.min(...vals) : 9999;
      };
      return [...list].sort((a, b) => getMinDays(a) - getMinDays(b));
    }

    return list;
  }, [students, studentSearch, studentCategoryFilter, studentStatusFilter]);

  const filteredStudentsPendingDocsIds = useMemo(
    () =>
      filteredStudents
        .filter((s) => getMissingDocuments(s).length > 0)
        .map((s) => s.id),
    [filteredStudents],
  );

  const allActiveStudentIds = useMemo(
    () => students.filter((s) => s.nexoStatus === 'Ativo').map((s) => s.id),
    [students],
  );

  const batchResetTargetIds = useMemo(() => {
    const filteredActive = filteredStudents
      .filter((s) => s.nexoStatus === 'Ativo')
      .map((s) => s.id);
    if (filteredActive.length > 0) return filteredActive;
    return allActiveStudentIds;
  }, [filteredStudents, allActiveStudentIds]);

  const handleBatchResetClick = (scope: 'exams_only' | 'all_docs') => {
    setShowResetBatchMenu(false);
    if (readOnly) return;
    if (batchResetTargetIds.length === 0) {
      onNotify('info', 'Nenhum aluno ativo encontrado para alterar documentos.');
      return;
    }

    const confirmMessage =
      scope === 'exams_only'
        ? `Desmarcar APENAS os Exames Médicos (Atestado Médico e Eletrocardiograma (ECG), limpando datas de emissão) para ${batchResetTargetIds.length} aluno(s) ativo(s)?\n\nNenhum cadastro de aluno, categoria, telefone, uniforme ou campeonato será apagado.`
        : `Desmarcar TODOS os ${DOCUMENT_ITEMS.length} documentos e exames (e limpar datas de emissão) para ${batchResetTargetIds.length} aluno(s) ativo(s), voltando tudo para pendente?\n\nNenhum cadastro de aluno, categoria, telefone, uniforme ou campeonato será apagado.`;

    if (!window.confirm(confirmMessage)) return;
    onResetDocsBatch(batchResetTargetIds, scope);
  };

  const summaryStats = useMemo(() => {
    const activeTrials = trials.filter((t) => t.status === 'Agendada' || t.status === 'Compareceu').length;
    const pendingChecklists = students.filter((s) => !getChecklistProgress(s).isComplete).length;
    const completedChecklists = students.length - pendingChecklists;
    const docsIncomplete = students.filter((s) => getMissingDocuments(s).length > 0).length;
    return { activeTrials, pendingChecklists, completedChecklists, docsIncomplete };
  }, [trials, students]);

  // Visão Executiva Enxuta para o Modo Coordenação (Somente Leitura)
  const executiveActiveStudents = useMemo(
    () => students.filter((s) => s.nexoStatus === 'Ativo'),
    [students],
  );

  const executiveAlertCount = useMemo(
    () =>
      executiveActiveStudents.filter(
        (s) => getMissingDocuments(s).length > 0 || hasExpiringOrExpiredExam(s),
      ).length,
    [executiveActiveStudents],
  );

  const executiveFilteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return executiveActiveStudents
      .filter((s) => {
        if (studentCategoryFilter !== 'Todas' && s.category !== studentCategoryFilter) {
          return false;
        }
        if (studentStatusFilter === 'expiring') {
          const hasAlert =
            getMissingDocuments(s).length > 0 || hasExpiringOrExpiredExam(s);
          if (!hasAlert) return false;
        }
        if (q) {
          const hay = `${s.name} ${s.category}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [
    executiveActiveStudents,
    studentSearch,
    studentCategoryFilter,
    studentStatusFilter,
  ]);

  if (readOnly) {
    const getExecutiveStatusBadges = (student: Student) => {
      const badges: { label: string; className: string }[] = [];
      const atestadoInfo = getDocumentValidityInfo(student, 'atestadoMedico');
      const eletroInfo = getDocumentValidityInfo(student, 'eletrocardiograma');
      const missingDocs = getMissingDocuments(student);
      const progress = getChecklistProgress(student);

      if (atestadoInfo.state === 'expired') {
        badges.push({
          label: 'Atestado Vencido',
          className: 'border-red-300 bg-red-50 text-red-800',
        });
      } else if (atestadoInfo.state === 'expiring') {
        badges.push({
          label: `Atestado ${atestadoInfo.badgeLabel.toLowerCase()}`,
          className: 'border-amber-300 bg-amber-50 text-amber-800',
        });
      }

      if (eletroInfo.state === 'expired') {
        badges.push({
          label: 'ECG Vencido',
          className: 'border-red-300 bg-red-50 text-red-800',
        });
      } else if (eletroInfo.state === 'expiring') {
        badges.push({
          label: `ECG ${eletroInfo.badgeLabel.toLowerCase()}`,
          className: 'border-amber-300 bg-amber-50 text-amber-800',
        });
      }

      const nonExpiredMissing = missingDocs.filter((m) => !m.includes('vencido'));
      if (nonExpiredMissing.length > 0) {
        badges.push({
          label: `Pendência Doc (${nonExpiredMissing.length})`,
          className: 'border-amber-200 bg-amber-50 text-amber-800',
        });
      }

      if (badges.length === 0 && !progress.isComplete) {
        badges.push({
          label: `Matrícula ${progress.completed}/${progress.total}`,
          className: 'border-slate-200 bg-slate-50 text-slate-700',
        });
      }

      if (badges.length === 0) {
        const validParts: string[] = [];
        if (atestadoInfo.state === 'valid') {
          validParts.push(`Atestado até ${atestadoInfo.badgeLabel.replace('Válido até ', '')}`);
        }
        if (eletroInfo.state === 'valid') {
          validParts.push(`ECG até ${eletroInfo.badgeLabel.replace('Válido até ', '')}`);
        }
        badges.push({
          label: validParts.length > 0 ? `Em dia · ${validParts.join(' · ')}` : 'Em dia',
          className: 'border-emerald-200 bg-emerald-50 text-emerald-800',
        });
      }

      return badges;
    };

    return (
      <div className="space-y-8">
        {/* 1. Experimentais (Visualização Executiva) */}
        <section
          id="experimentais-section"
          className="scroll-mt-24 rounded-xl border border-slate-200 bg-white shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
            <div className="border-l-4 border-[#0F172A] pl-3">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 shrink-0 text-slate-600" />
                <h2 className="text-lg font-bold tracking-tight text-slate-900">
                  1. Aulas Experimentais
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Acompanhamento de agendas e conversões em matrícula.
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
                  {status === 'Faltou' ? 'Faltou / Reagendar' : status}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            {filteredTrials.length === 0 ? (
              <div className="px-5 py-8 text-center text-sm text-slate-500">
                Nenhuma aula experimental encontrada para o filtro selecionado.
              </div>
            ) : (
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="px-5 py-3">Aluno</th>
                    <th className="px-4 py-3">Categoria</th>
                    <th className="px-4 py-3">Data / Horário</th>
                    <th className="px-5 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTrials.map((trial) => (
                    <tr key={trial.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3 font-medium text-slate-900">
                        {trial.studentName}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-700">
                        {trial.category}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDateBR(trial.scheduledDate)} às {trial.scheduledTime || '—'}
                      </td>
                      <td className="px-5 py-3">
                        <span
                          className={`inline-block rounded-md border px-2.5 py-0.5 text-xs font-medium ${
                            trial.status === 'Matriculado'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : trial.status === 'Compareceu'
                                ? 'border-blue-200 bg-blue-50 text-blue-800'
                                : trial.status === 'Faltou'
                                  ? 'border-red-200 bg-red-50 text-red-800'
                                  : 'border-slate-200 bg-slate-50 text-slate-700'
                          }`}
                        >
                          {trial.status === 'Faltou' ? 'Faltou / Reagendar' : trial.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* 2. Alunos Ativos — Visão Executiva */}
        <section
          id="matriculas-section"
          className="scroll-mt-24 rounded-xl border border-slate-200 bg-white shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
            <div className="border-l-4 border-[#C8102E] pl-3">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 shrink-0 text-[#C8102E]" />
                <h2 className="text-lg font-bold tracking-tight text-slate-900">
                  2. Alunos Ativos — Situação Cadastral &amp; Médica
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                {executiveActiveStudents.length} aluno(s) ativo(s) · {executiveAlertCount} com alerta médico ou pendência documental
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-5 py-3">
            <div className="relative min-w-[220px] flex-1 max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="Buscar aluno ou categoria..."
                className="w-full rounded-md border border-slate-300 bg-white py-1.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filtrar por categoria"
                value={studentCategoryFilter}
                onChange={(e) =>
                  setStudentCategoryFilter(e.target.value as StudentCategory | 'Todas')
                }
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
              >
                <option value="Todas">Todas as categorias</option>
                {STUDENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() =>
                  setStudentStatusFilter((prev) =>
                    prev === 'expiring' ? 'all' : 'expiring',
                  )
                }
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  studentStatusFilter === 'expiring'
                    ? 'border-[#C8102E] bg-red-50 text-[#C8102E]'
                    : executiveAlertCount > 0
                      ? 'border-amber-200 bg-amber-50/70 text-amber-800 hover:border-amber-300'
                      : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>Alertas (Exames / Pendências)</span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[11px] font-semibold tabular-nums leading-none ${
                    studentStatusFilter === 'expiring'
                      ? 'bg-[#C8102E] text-white'
                      : executiveAlertCount > 0
                        ? 'bg-amber-200/80 text-amber-900'
                        : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {executiveAlertCount}
                </span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            {executiveFilteredStudents.length === 0 ? (
              <div className="px-5 py-10 text-center text-sm text-slate-500">
                Nenhum aluno ativo encontrado para os filtros atuais.
              </div>
            ) : (
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="px-5 py-3">Atleta</th>
                    <th className="px-4 py-3">Sub</th>
                    <th className="px-5 py-3">Status Resumido</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {executiveFilteredStudents.map((student) => {
                    const badges = getExecutiveStatusBadges(student);
                    return (
                      <tr key={student.id} className="hover:bg-slate-50">
                        <td className="px-5 py-3 font-medium text-slate-900">
                          {student.name}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold text-slate-700 whitespace-nowrap">
                          {student.category === 'Turma Mista' ? (
                            <span className="inline-block rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-800">
                              Turma Mista
                            </span>
                          ) : (
                            student.category
                          )}
                        </td>
                        <td className="px-5 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            {badges.map((b, idx) => (
                              <span
                                key={idx}
                                className={`inline-block rounded border px-2 py-0.5 text-xs font-medium ${b.className}`}
                              >
                                {b.label}
                              </span>
                            ))}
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
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* SEÇÃO 1: AGENDAMENTO DE AULAS EXPERIMENTAIS */}
      <section
        id="experimentais-section"
        className="scroll-mt-24 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div className="border-l-4 border-[#0F172A] pl-3">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 shrink-0 text-slate-600" />
              <h2 className="text-lg font-bold tracking-tight text-slate-900">
                1. Agendamento de Aulas Experimentais
              </h2>
            </div>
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
                {status === 'Faltou' ? 'Faltou / Reagendar' : status}
              </button>
            ))}
          </div>
        </div>

        {/* Formulário rápido (Manual ou Colar do WhatsApp) */}
        <form
          onSubmit={handleTrialSubmit}
          className="border-b border-slate-200 bg-slate-50/80 px-5 py-4"
        >
          <fieldset disabled={readOnly} className="disabled:opacity-65">
            {/* Alternador de Entrada */}
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center rounded-md border border-slate-200 bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setTrialEntryMode('manual')}
                  className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    trialEntryMode === 'manual'
                      ? 'bg-[#0F172A] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Preenchimento Manual</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTrialEntryMode('whatsapp')}
                  className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    trialEntryMode === 'whatsapp'
                      ? 'bg-[#C8102E] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  <span>Colar do WhatsApp</span>
                </button>
              </div>
              <span className="text-[11px] text-slate-500">
                {trialEntryMode === 'whatsapp'
                  ? 'Cole a mensagem enviada no grupo dos professores para preencher o formulário.'
                  : 'Confira ou ajuste os campos antes de salvar o agendamento.'}
              </span>
            </div>

            {trialEntryMode === 'whatsapp' ? (
              <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3.5">
                <textarea
                  rows={4}
                  value={trialWhatsappRawText}
                  onChange={(e) => setTrialWhatsappRawText(e.target.value)}
                  placeholder="Cole aqui a mensagem que você envia no grupo dos professores..."
                  className="w-full rounded-md border border-slate-300 bg-slate-50/80 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#C8102E] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] text-slate-500">
                    Reconhece automaticamente: <strong>Aluno/Nome</strong>, <strong>Data/Dia</strong> (ex: 18/12, hoje, amanhã), <strong>Horário</strong> (18h, 18:30), <strong>Categoria/Sub</strong>, <strong>Resp/Tel</strong> e <strong>Observações</strong>.
                  </p>
                  <div className="flex items-center gap-2">
                    {trialWhatsappRawText.trim() && (
                      <button
                        type="button"
                        onClick={() => setTrialWhatsappRawText('')}
                        className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                      >
                        Limpar
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleExtractWhatsAppTrial}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#C8102E] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#A50D25] whitespace-nowrap"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Extrair e Preencher</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div>
                {trialExtractNotice && (
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-blue-200 bg-blue-50/90 px-3 py-2 text-xs text-blue-900">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-blue-700" />
                      <span>
                        <strong>Dados extraídos!</strong> Confira ou complete os campos ({trialExtractNotice.fields.join(', ')}) e clique em <strong>Salvar / Agendar</strong>.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTrialExtractNotice(null)}
                      aria-label="Fechar aviso de extração"
                      className="rounded p-0.5 text-blue-700 hover:bg-blue-100"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
                  <div className="lg:col-span-3">
                    <label className="block text-xs font-medium text-slate-600">
                      Nome do Aluno *
                    </label>
                    <input
                      ref={trialNameInputRef}
                      type="text"
                      required
                      value={trialName}
                      onChange={(e) => setTrialName(e.target.value)}
                      placeholder="Nome completo"
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
                    />
                  </div>

                  <div className="lg:col-span-2">
                    <label className="block text-xs font-medium text-slate-600">
                      Nascimento
                    </label>
                    <input
                      type="date"
                      value={trialBirthDate}
                      onChange={(e) => {
                        const val = e.target.value;
                        setTrialBirthDate(val);
                        if (val && !trialCategoryManual) {
                          setTrialCategory(calculateCategory(val));
                        }
                      }}
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
                    />
                  </div>

                  <div className="lg:col-span-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-medium text-slate-600">
                        Categoria / Sub
                      </label>
                      {trialBirthDate && !trialCategoryManual && (
                        <span className="text-[11px] font-medium text-[#C8102E]">
                          Auto
                        </span>
                      )}
                    </div>
                    <select
                      aria-label="Categoria da aula experimental"
                      value={computedTrialCategory}
                      onChange={(e) => {
                        setTrialCategory(e.target.value as StudentCategory);
                        setTrialCategoryManual(true);
                      }}
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
                    >
                      {STUDENT_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="lg:col-span-3">
                    <label className="block text-xs font-medium text-slate-600">
                      Responsável
                    </label>
                    <input
                      type="text"
                      value={trialGuardian}
                      onChange={(e) => setTrialGuardian(e.target.value)}
                      placeholder="Nome do responsável"
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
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
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 placeholder:text-slate-400 focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
                    />
                  </div>

                  <div className="lg:col-span-3">
                    <label className="block text-xs font-medium text-slate-600">
                      Data / Horário
                    </label>
                    <div className="mt-1 flex gap-1.5">
                      <input
                        type="date"
                        value={trialDate}
                        onChange={(e) => setTrialDate(e.target.value)}
                        className="w-full min-w-0 rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs tabular-nums text-slate-900 focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
                      />
                      <input
                        type="time"
                        value={trialTime}
                        onChange={(e) => setTrialTime(e.target.value)}
                        className="w-24 shrink-0 rounded-md border border-slate-300 bg-white px-2 py-2 text-xs tabular-nums text-slate-900 focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
                      />
                    </div>
                  </div>

                  <div className="lg:col-span-7">
                    <label className="block text-xs font-medium text-slate-600">
                      Observações
                    </label>
                    <input
                      type="text"
                      value={trialNotes}
                      onChange={(e) => setTrialNotes(e.target.value)}
                      placeholder="Ex.: Vai jogar na linha, trazendo chuteira, primeira vez..."
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
                    />
                  </div>

                  <div className="flex items-end lg:col-span-2">
                    <button
                      type="submit"
                      disabled={readOnly}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[#C8102E] px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-[#A50D25] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
                    >
                      <Plus className="h-4 w-4 shrink-0" />
                      <span>Agendar</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </fieldset>

          {!readOnly && lastCreatedTrial && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-xs text-emerald-900">
              <div className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                <span>
                  Experimental de <strong>{lastCreatedTrial.studentName}</strong> ({lastCreatedTrial.category}) agendada para{' '}
                  <strong className="tabular-nums">
                    {formatDateBR(lastCreatedTrial.scheduledDate)} às {lastCreatedTrial.scheduledTime || '18:00'}
                  </strong>.
                </span>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={buildGoogleCalendarTrialUrl(lastCreatedTrial)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 whitespace-nowrap"
                >
                  <CalendarPlus className="h-3.5 w-3.5 text-emerald-700" />
                  <span>Abrir no Google Agenda para criar alerta</span>
                </a>
                <button
                  type="button"
                  onClick={() => setLastCreatedTrial(null)}
                  aria-label="Fechar aviso"
                  className="rounded p-1 text-emerald-700 hover:bg-emerald-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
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
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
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
                  const isMissed = trial.status === 'Faltou';
                  const missedWaUrl = isMissed
                    ? buildWhatsAppUrl(
                        trial.whatsapp,
                        buildTrialMissedRescheduleMessage(trial),
                      )
                    : null;
                  return (
                    <tr
                      key={trial.id}
                      className="transition-colors hover:bg-slate-50"
                    >
                      <td className="px-5 py-3.5">
                        <div className="font-medium text-slate-900">
                          {trial.studentName}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                          <span className="font-medium text-slate-700">{trial.category}</span>
                          {trial.birthDate && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span>Nasc. {formatDateBR(trial.birthDate)}</span>
                            </>
                          )}
                        </div>
                        {trial.notes && (
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            Obs.: {trial.notes}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="text-slate-800">
                          {trial.guardianName || 'Responsável não informado'}
                        </div>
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
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-[#C8102E] disabled:cursor-not-allowed disabled:opacity-70 ${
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
                              {st === 'Faltou' ? 'Faltou / Reagendar' : st}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-2">
                          {isMissed &&
                            (missedWaUrl ? (
                              <a
                                href={missedWaUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Enviar mensagem de falta/reagendamento"
                                aria-label={`Enviar mensagem de falta/reagendamento no WhatsApp para ${trial.studentName}`}
                                className="inline-flex items-center justify-center rounded-md border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700 transition-colors hover:border-emerald-300 hover:bg-emerald-100"
                              >
                                <MessageCircle className="h-4 w-4" />
                              </a>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleCopyMissedTrialMessage(trial)}
                                title="Enviar mensagem de falta/reagendamento (sem telefone — copiar texto)"
                                aria-label={`Copiar mensagem de falta/reagendamento para ${trial.studentName}`}
                                className="inline-flex items-center justify-center rounded-md border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700 transition-colors hover:border-emerald-300 hover:bg-emerald-100"
                              >
                                <MessageCircle className="h-4 w-4" />
                              </button>
                            ))}

                          {!readOnly && (
                            <a
                              href={buildGoogleCalendarTrialUrl(trial)}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Agendar alerta no Google Agenda"
                              aria-label={`Agendar alerta no Google Agenda para ${trial.studentName}`}
                              className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white p-1.5 text-slate-600 transition-colors hover:border-[#C8102E]/40 hover:bg-red-50 hover:text-[#C8102E]"
                            >
                              <CalendarPlus className="h-4 w-4" />
                            </a>
                          )}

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
                              className="inline-flex items-center gap-1.5 rounded-md bg-[#0F172A] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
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
      <section id="matriculas-section" className="scroll-mt-24 space-y-4">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-3">
          <div className="border-l-4 border-[#C8102E] pl-3">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 shrink-0 text-[#C8102E]" />
              <h2 className="text-lg font-bold tracking-tight text-slate-900">
                2. Checklist Obrigatório de Matrícula &amp; Dossiê de Documentos
              </h2>
            </div>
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
              <Plus className="h-3.5 w-3.5 text-[#C8102E]" />
              <span>{showDirectForm ? 'Fechar Cadastro Direto' : 'Nova Matrícula Direta'}</span>
            </button>
          )}
        </div>

        {/* Formulário opcional de matrícula direta */}
        {showDirectForm && !readOnly && (
          <form
            onSubmit={handleDirectSubmit}
            className="rounded-xl border border-slate-200 bg-white shadow-sm p-5"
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
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
                />
              </div>

              <div className="lg:col-span-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-slate-600">
                    Nascimento *
                  </label>
                  {computedDirectCategory && (
                    <span className="text-[11px] font-semibold text-[#C8102E]">
                      {computedDirectCategory}
                    </span>
                  )}
                </div>
                <input
                  type="date"
                  required
                  value={directBirthDate}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDirectBirthDate(val);
                    if (val && !directCategoryManual) {
                      setDirectCategory(calculateCategory(val));
                    }
                  }}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
                />
              </div>

              <div className="lg:col-span-2">
                <label className="block text-xs font-medium text-slate-600">
                  Categoria / Turma
                </label>
                <select
                  value={directCategory}
                  onChange={(e) => {
                    setDirectCategory(e.target.value as StudentCategory);
                    setDirectCategoryManual(true);
                  }}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
                >
                  {STUDENT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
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
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
                />
              </div>

              <div className="lg:col-span-1">
                <label className="block text-xs font-medium text-slate-600">
                  WhatsApp
                </label>
                <input
                  type="text"
                  value={directWhatsapp}
                  onChange={(e) => setDirectWhatsapp(e.target.value)}
                  placeholder="(21) 99999-9999"
                  className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm tabular-nums focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
                />
              </div>

              <div className="lg:col-span-1">
                <label className="block text-xs font-medium text-slate-600">
                  Turma / Hor.
                </label>
                <input
                  type="text"
                  value={directSchedule}
                  onChange={(e) => setDirectSchedule(e.target.value)}
                  placeholder="Ter/Qui 18h"
                  className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
                />
              </div>

              <div className="flex items-end lg:col-span-1">
                <button
                  type="submit"
                  className="w-full rounded-md bg-[#C8102E] px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-[#A50D25] whitespace-nowrap"
                >
                  Salvar
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Barra de busca e filtros */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white shadow-sm px-4 py-3">
          <div className="relative min-w-[220px] flex-1 max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              placeholder="Buscar aluno, responsável ou WhatsApp..."
              className="w-full rounded-md border border-slate-300 bg-white py-1.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filtrar por categoria"
              value={studentCategoryFilter}
              onChange={(e) =>
                setStudentCategoryFilter(e.target.value as StudentCategory | 'Todas')
              }
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-[#C8102E] focus:outline-none"
            >
              <option value="Todas">Todas as categorias</option>
              {STUDENT_CATEGORIES.map((cat) => (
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

            <button
              type="button"
              onClick={() =>
                setStudentStatusFilter((prev) =>
                  prev === 'expiring' ? 'all' : 'expiring',
                )
              }
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                studentStatusFilter === 'expiring'
                  ? 'border-[#C8102E] bg-red-50 text-[#C8102E]'
                  : examsAttentionCount > 0
                    ? 'border-amber-200 bg-amber-50/70 text-amber-800 hover:border-amber-300 hover:bg-amber-50'
                    : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
              }`}
              title="Filtrar alunos com Atestado Médico ou Eletrocardiograma (ECG) vencido ou vencendo em até 30 dias"
            >
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>Exames Vencidos / A Vencer</span>
              <span
                className={`rounded px-1.5 py-0.5 text-[11px] font-semibold tabular-nums leading-none ${
                  studentStatusFilter === 'expiring'
                    ? 'bg-[#C8102E] text-white'
                    : examsAttentionCount > 0
                      ? 'bg-amber-200/80 text-amber-900'
                      : 'bg-slate-100 text-slate-600'
                }`}
              >
                {examsAttentionCount}
              </span>
            </button>

            {studentStatusFilter === 'pending_exams' && (
              <button
                type="button"
                onClick={() => setStudentStatusFilter('all')}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#C8102E] bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-[#C8102E] transition-colors hover:bg-red-100 whitespace-nowrap"
                title="Exibindo alunos ativos com Atestado Médico ou ECG pendente ou vencido. Clique para limpar filtro."
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>Pendências de Exames (Atestado / ECG)</span>
                <X className="h-3.5 w-3.5 shrink-0" />
              </button>
            )}
          </div>

          {/* Barra discreta de ações em lote (sempre visível para a secretaria) */}
          {!readOnly && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 bg-slate-50/80 -mx-4 mt-3 -mb-3 px-4 py-2.5 rounded-b-lg">
              <div className="text-xs text-slate-500 tabular-nums">
                <strong className="font-semibold text-slate-700">Ações em lote (Docs &amp; Exames):</strong>{' '}
                {filteredStudentsPendingDocsIds.length > 0
                  ? `${filteredStudentsPendingDocsIds.length} pendente(s) nos filtros atuais`
                  : 'Todos os exibidos estão com dossiê OK'}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={filteredStudentsPendingDocsIds.length === 0}
                  onClick={() => onMarkAllDocsOk(filteredStudentsPendingDocsIds)}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    filteredStudentsPendingDocsIds.length > 0
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:border-emerald-300 hover:bg-emerald-100'
                      : 'border-slate-200 bg-white text-slate-400 cursor-not-allowed'
                  }`}
                  title={
                    filteredStudentsPendingDocsIds.length > 0
                      ? `Marcar todos os ${DOCUMENT_ITEMS.length} documentos como entregues para os alunos exibidos`
                      : 'Todos os alunos exibidos já estão com documentos marcados como OK'
                  }
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  <span>
                    {filteredStudentsPendingDocsIds.length > 0
                      ? `Marcar todos como Docs OK (${filteredStudentsPendingDocsIds.length})`
                      : 'Todos com Docs OK'}
                  </span>
                </button>

                <div ref={resetBatchMenuRef} className="relative">
                  <button
                    type="button"
                    disabled={batchResetTargetIds.length === 0}
                    onClick={() => setShowResetBatchMenu((v) => !v)}
                    aria-expanded={showResetBatchMenu}
                    aria-haspopup="menu"
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
                    title="Reverter marcação em lote de documentos ou exames sem apagar os alunos"
                  >
                    <RotateCcw className="h-3.5 w-3.5 text-slate-500" />
                    <span>Desmarcar Todos como Pendentes</span>
                    <ChevronDown className="h-3 w-3 text-slate-400" />
                  </button>

                  {showResetBatchMenu && (
                    <div
                      role="menu"
                      className="absolute right-0 z-30 mt-1.5 w-80 rounded-lg border border-slate-200 bg-white p-1.5 shadow-lg"
                    >
                      <div className="px-2.5 py-1.5 text-[11px] font-medium text-slate-500">
                        Escolha o que deseja resetar ({batchResetTargetIds.length} aluno
                        {batchResetTargetIds.length === 1 ? '' : 's'} ativo
                        {batchResetTargetIds.length === 1 ? '' : 's'}):
                      </div>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleBatchResetClick('exams_only')}
                        className="w-full rounded-md px-2.5 py-2 text-left transition-colors hover:bg-amber-50"
                      >
                        <div className="text-xs font-semibold text-slate-900">
                          Apenas Exames Médicos (Atestado e ECG)
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          Desmarca Atestado Médico e Eletrocardiograma (ECG) e limpa as datas de emissão. Mantém os demais documentos.
                        </div>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleBatchResetClick('all_docs')}
                        className="mt-1 w-full rounded-md px-2.5 py-2 text-left transition-colors hover:bg-red-50"
                      >
                        <div className="text-xs font-semibold text-red-800">
                          Todos os Documentos e Exames ({DOCUMENT_ITEMS.length} itens)
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          Reverte todo o checklist de documentos para pendente sem apagar nenhum aluno.
                        </div>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Lista de cards de alunos matriculados */}
        {filteredStudents.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm px-6 py-12 text-center text-sm text-slate-500">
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
                      ? 'border-[#C8102E] ring-1 ring-[#C8102E]/20'
                      : 'border-slate-200'
                  }`}
                >
                  {/* Cabeçalho do card */}
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="text-base font-semibold text-slate-900">
                          {student.name}
                        </h3>
                        {student.category === 'Turma Mista' && (
                          <span className="inline-flex items-center rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-800 whitespace-nowrap">
                            Turma Mista
                          </span>
                        )}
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
                        {readOnly ? (
                          <span className="font-medium text-slate-700">{student.category}</span>
                        ) : (
                          <select
                            aria-label={`Alterar categoria de ${student.name}`}
                            value={student.category}
                            onChange={(e) =>
                              onUpdateStudentCategory(
                                student.id,
                                e.target.value as StudentCategory,
                              )
                            }
                            className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-xs font-medium text-slate-700 hover:border-slate-300 focus:border-[#C8102E] focus:outline-none"
                          >
                            {STUDENT_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                        )}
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
                              progress.isComplete ? 'bg-emerald-600' : 'bg-[#C8102E]'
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
                    <div className="flex items-center justify-between gap-3 rounded-md border border-slate-200/80 bg-slate-50/80 px-3.5 py-2.5">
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
                          className="h-4 w-4 rounded border-slate-300 accent-[#0F172A] disabled:cursor-not-allowed"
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
                    <div className="flex items-center justify-between gap-3 rounded-md border border-slate-200/80 bg-slate-50/80 px-3.5 py-2.5">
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
                          className="h-4 w-4 rounded border-slate-300 accent-[#0F172A] disabled:cursor-not-allowed"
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
                    <div className="flex items-center justify-between gap-3 rounded-md border border-slate-200/80 bg-slate-50/80 px-3.5 py-2.5">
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
                          className="h-4 w-4 rounded border-slate-300 accent-[#0F172A] disabled:cursor-not-allowed"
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
                    <div className="flex items-center justify-between gap-3 rounded-md border border-slate-200/80 bg-slate-50/80 px-3.5 py-2.5">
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
                          className="h-4 w-4 rounded border-slate-300 accent-[#0F172A] disabled:cursor-not-allowed"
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
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-[#C8102E] hover:text-[#C8102E] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
                      >
                        <Shirt className="h-3 w-3" />
                        <span>Registrar na Aba 2</span>
                      </button>
                    </div>
                  </div>

                  {/* Barra expansível do Dossiê de Documentos & Exames */}
                  <div className="border-t border-slate-100 px-5 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2.5">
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

                        {/* Etiquetas de validade visíveis direto na linha do aluno */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          {VALIDITY_DOCUMENT_KEYS.map((vKey) => {
                            const info = getDocumentValidityInfo(student, vKey);
                            if (info.state === 'not_delivered') return null;
                            const shortName = vKey === 'atestadoMedico' ? 'Atestado' : 'ECG';
                            const labelText =
                              info.state === 'expired'
                                ? info.badgeLabel
                                : `${shortName}: ${info.badgeLabel}`;

                            return (
                              <button
                                key={vKey}
                                type="button"
                                onClick={() => focusValidityDateInput(student.id, vKey)}
                                title={
                                  info.state === 'no_date'
                                    ? `Clique para informar a data de emissão de ${shortName}`
                                    : `Emissão: ${formatDateBR(info.issuedAt)} · Vencimento: ${formatDateBR(info.expiresAt)} (clique para editar)`
                                }
                                className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium transition-opacity hover:opacity-85 ${getValidityBadgeClass(
                                  info.state,
                                )}`}
                              >
                                <Clock className="h-3 w-3 shrink-0" />
                                <span>{labelText}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {missingDocs.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-2">
                          {!readOnly && (
                            <button
                              type="button"
                              onClick={() => onMarkStudentDocsOk(student.id)}
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 transition-colors hover:border-emerald-300 hover:bg-emerald-100 whitespace-nowrap"
                              title={`Marcar todos os ${DOCUMENT_ITEMS.length} documentos deste aluno como entregues`}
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
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                            <Check className="h-3.5 w-3.5" />
                            <span>Dossiê completo</span>
                          </span>
                          {!readOnly && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedDocs((prev) => ({
                                  ...prev,
                                  [student.id]: !prev[student.id],
                                }))
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 whitespace-nowrap"
                              title="Abrir checklist para desmarcar documentos ou exames manualmente"
                            >
                              <RotateCcw className="h-3 w-3 text-slate-500" />
                              <span>{isDocsOpen ? 'Ocultar Docs' : 'Editar / Desmarcar'}</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {isDocsOpen && (
                      <div className="mt-3 space-y-2.5 border-t border-slate-100 pt-3">
                        {/* Documentos padrão */}
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                          {DOCUMENT_ITEMS.filter((doc) => !doc.hasValidity).map((doc) => {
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

                        {/* Exames com controle de validade de 6 meses (Atestado Médico & Eletrocardiograma) */}
                        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                          {DOCUMENT_ITEMS.filter((doc) => doc.hasValidity).map((doc) => {
                            if (!isValidityDocumentKey(doc.key)) return null;
                            const vKey = doc.key;
                            const checked = student.documents[vKey];
                            const info = getDocumentValidityInfo(student, vKey);
                            const isExpired = info.state === 'expired';

                            return (
                              <div
                                key={vKey}
                                className={`rounded-md border p-3 text-xs transition-colors ${
                                  isExpired
                                    ? 'border-red-200 bg-red-50/40'
                                    : checked
                                      ? info.state === 'expiring'
                                        ? 'border-amber-200 bg-amber-50/40'
                                        : 'border-emerald-200 bg-emerald-50/40'
                                      : 'border-slate-200 bg-white'
                                }`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <label
                                    className={`inline-flex items-center gap-2 font-semibold ${
                                      readOnly ? 'cursor-not-allowed opacity-80' : 'cursor-pointer'
                                    } ${
                                      isExpired
                                        ? 'text-red-900'
                                        : checked
                                          ? 'text-slate-900'
                                          : 'text-slate-700'
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      disabled={readOnly}
                                      checked={checked}
                                      onChange={() => onToggleDocument(student.id, vKey)}
                                      className="h-3.5 w-3.5 rounded border-slate-300 accent-emerald-700 disabled:cursor-not-allowed"
                                    />
                                    <span>{doc.label}</span>
                                  </label>

                                  {info.state === 'no_date' ? (
                                    <button
                                      type="button"
                                      onClick={() => focusValidityDateInput(student.id, vKey)}
                                      className="rounded border border-slate-300 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:border-slate-400 hover:bg-slate-200/70"
                                      title="Clique para informar a data de emissão"
                                    >
                                      Sem data
                                    </button>
                                  ) : (
                                    <span
                                      className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${getValidityBadgeClass(
                                        info.state,
                                      )}`}
                                    >
                                      {info.badgeLabel}
                                    </span>
                                  )}
                                </div>

                                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2">
                                  <div className="flex items-center gap-2">
                                    <label
                                      htmlFor={`doc-date-${student.id}-${vKey}`}
                                      className="text-[11px] font-medium text-slate-600 whitespace-nowrap"
                                    >
                                      Emissão:
                                    </label>
                                    <input
                                      id={`doc-date-${student.id}-${vKey}`}
                                      ref={(el) => {
                                        dateInputRefs.current[`${student.id}:${vKey}`] = el;
                                      }}
                                      type="date"
                                      disabled={readOnly}
                                      value={info.issuedAt}
                                      onChange={(e) =>
                                        onUpdateDocumentIssuedDate(
                                          student.id,
                                          vKey,
                                          e.target.value,
                                        )
                                      }
                                      className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] tabular-nums text-slate-800 focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E] disabled:cursor-not-allowed disabled:opacity-60"
                                    />
                                    {!readOnly && info.issuedAt && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onUpdateDocumentIssuedDate(student.id, vKey, '')
                                        }
                                        title="Limpar data de emissão"
                                        className="rounded p-0.5 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
                                      >
                                        <X className="h-3 w-3" />
                                      </button>
                                    )}
                                  </div>

                                  <div className="text-[11px] tabular-nums text-slate-500">
                                    {info.expiresAt ? (
                                      <span>
                                        {info.state === 'expired' ? 'Venceu em ' : 'Validade (+6m): '}
                                        <strong
                                          className={
                                            info.state === 'expired'
                                              ? 'text-red-700'
                                              : info.state === 'expiring'
                                                ? 'text-amber-800'
                                                : 'text-slate-700'
                                          }
                                        >
                                          {formatDateBR(info.expiresAt)}
                                        </strong>
                                      </span>
                                    ) : checked ? (
                                      <span>Informe a emissão para calcular +6 meses</span>
                                    ) : (
                                      <span>Validade automática de 6 meses</span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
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
