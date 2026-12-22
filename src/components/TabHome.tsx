import { useMemo } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Cake,
  Calendar,
  CalendarPlus,
  FileSpreadsheet,
  Image as ImageIcon,
  MessageCircle,
  Plus,
  ShieldCheck,
  Trophy,
  Users,
} from 'lucide-react';
import {
  AcademySettings,
  StaffMember,
  Student,
  TrialClass,
  VALIDITY_DOCUMENT_KEYS,
  getStudentGroupLink,
} from '../types/academy';
import {
  buildGoogleCalendarTrialUrl,
  formatDateBR,
  getDaysUntilBirthday,
  getDocumentValidityInfo,
  getReferenceYear,
  getTodayIso,
} from '../utils/category';
import {
  buildWhatsAppUrl,
  copyToClipboard,
  getBirthdaysForMonth,
  renderTemplate,
} from '../utils/templates';

export type HomeShortcut =
  | 'students'
  | 'pending_exams'
  | 'trials'
  | 'new_trial'
  | 'birthdays'
  | 'import_nexo'
  | 'birthday_art'
  | 'jerseys'
  | 'uniforms';

interface TabHomeProps {
  students: Student[];
  staffMembers: StaffMember[];
  trials: TrialClass[];
  settings: AcademySettings;
  readOnly: boolean;
  onNavigate: (target: HomeShortcut) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

function getGreetingDateLabel(): string {
  const formatted = new Date().toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function TabHome({
  students,
  staffMembers,
  trials,
  settings,
  readOnly,
  onNavigate,
  onNotify,
}: TabHomeProps) {
  const todayIso = getTodayIso();
  const dateLabel = useMemo(() => getGreetingDateLabel(), []);

  const stats = useMemo(() => {
    const activeStudents = students.filter((s) => s.nexoStatus === 'Ativo');

    let pendingExamsCount = 0;
    let expiredExamsCount = 0;
    let missingExamsCount = 0;

    for (const student of activeStudents) {
      let hasExpired = false;
      let hasMissing = false;
      for (const key of VALIDITY_DOCUMENT_KEYS) {
        if (!student.documents[key]) {
          hasMissing = true;
        } else if (getDocumentValidityInfo(student, key).state === 'expired') {
          hasExpired = true;
        }
      }
      if (hasExpired || hasMissing) {
        pendingExamsCount += 1;
        if (hasExpired) expiredExamsCount += 1;
        if (hasMissing) missingExamsCount += 1;
      }
    }

    const scheduledTrials = trials.filter((t) => t.status === 'Agendada');
    const todayTrialsCount = scheduledTrials.filter(
      (t) => t.scheduledDate === todayIso,
    ).length;

    const currentMonth = new Date().getMonth();
    const monthBirthdays = getBirthdaysForMonth(
      students,
      currentMonth,
      getReferenceYear(),
      staffMembers,
    );
    let birthdaysToday = 0;
    let birthdaysThisWeek = 0;
    for (const entry of monthBirthdays) {
      const daysUntil = getDaysUntilBirthday(currentMonth, entry.day);
      if (daysUntil === 0) birthdaysToday += 1;
      else if (daysUntil !== null && daysUntil > 0 && daysUntil <= 7) {
        birthdaysThisWeek += 1;
      }
    }

    return {
      activeStudentsCount: activeStudents.length,
      pendingExamsCount,
      expiredExamsCount,
      missingExamsCount,
      scheduledTrialsCount: scheduledTrials.length,
      todayTrialsCount,
      birthdaysMonthCount: monthBirthdays.length,
      birthdaysToday,
      birthdaysThisWeek,
    };
  }, [students, staffMembers, trials, todayIso]);

  const upcomingTrials = useMemo(() => {
    return trials
      .filter((t) => t.status === 'Agendada')
      .sort((a, b) => {
        const cmpDate = (a.scheduledDate || '9999-12-31').localeCompare(
          b.scheduledDate || '9999-12-31',
        );
        if (cmpDate !== 0) return cmpDate;
        return (a.scheduledTime || '23:59').localeCompare(b.scheduledTime || '23:59');
      })
      .slice(0, 3);
  }, [trials]);

  const handleTrialWhatsAppClick = async (trial: TrialClass) => {
    const groupLink = getStudentGroupLink(settings, trial.category);
    const message = renderTemplate(settings.templates.trialConfirmation, {
      ALUNO: trial.studentName,
      RESPONSAVEL: trial.guardianName || 'responsável',
      CATEGORIA: trial.category,
      DATA: formatDateBR(trial.scheduledDate),
      HORARIO: trial.scheduledTime || 'a combinar',
      LINK_GRUPO: groupLink,
    });
    const url = buildWhatsAppUrl(trial.whatsapp, message);
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    const copied = await copyToClipboard(message);
    if (copied) {
      onNotify(
        'info',
        `Sem telefone cadastrado — confirmação de ${trial.studentName} copiada para o WhatsApp.`,
      );
    }
  };

  return (
    <div className="space-y-8">
      {/* Saudação curta + data de hoje */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Secretaria — Vasco Academy Bangu
          </h1>
          <p className="mt-1 flex items-center gap-2 text-sm text-slate-500">
            <Calendar className="h-4 w-4 text-slate-400" />
            <span>{dateLabel}</span>
          </p>
        </div>

        <p className="text-xs font-medium text-slate-500">
          {readOnly
            ? 'Visão executiva consolidada em somente leitura.'
            : 'Resumo operacional do dia e atalhos rápidos.'}
        </p>
      </header>

      {/* 4 KPIs clicáveis */}
      <section aria-label="Indicadores principais">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {/* 1. Alunos Ativos */}
          <button
            type="button"
            onClick={() => onNavigate('students')}
            className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm transition-all duration-150 hover:border-slate-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8102E]"
          >
            <div className="flex w-full items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Alunos Ativos
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-[#0F172A] transition-colors group-hover:bg-[#0F172A] group-hover:text-white">
                <Users className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-3 text-3xl font-bold tracking-tight tabular-nums text-slate-900">
              {stats.activeStudentsCount}
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
              <span>Abrir Matrículas &amp; Docs</span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-700" />
            </div>
          </button>

          {/* 2. Pendências de Exames (Atestado e ECG vencidos ou faltantes) */}
          <button
            type="button"
            onClick={() => onNavigate('pending_exams')}
            className={`group flex flex-col justify-between rounded-xl border p-5 text-left shadow-sm transition-all duration-150 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8102E] ${
              stats.pendingExamsCount > 0
                ? 'border-red-200 bg-white hover:border-[#C8102E]'
                : 'border-emerald-200 bg-white hover:border-emerald-300'
            }`}
          >
            <div className="flex w-full items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Pendências de Exames
              </span>
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                  stats.pendingExamsCount > 0
                    ? 'bg-red-50 text-[#C8102E] group-hover:bg-[#C8102E] group-hover:text-white'
                    : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                {stats.pendingExamsCount > 0 ? (
                  <AlertCircle className="h-4 w-4" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
              </span>
            </div>
            <div
              className={`mt-3 text-3xl font-bold tracking-tight tabular-nums ${
                stats.pendingExamsCount > 0 ? 'text-[#C8102E]' : 'text-emerald-700'
              }`}
            >
              {stats.pendingExamsCount}
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-500">
              <span className="truncate tabular-nums">
                {stats.pendingExamsCount === 0
                  ? 'Atestado e ECG em dia'
                  : `${stats.expiredExamsCount} vencido(s) · ${stats.missingExamsCount} faltante(s)`}
              </span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[#C8102E]" />
            </div>
          </button>

          {/* 3. Aulas Experimentais */}
          <button
            type="button"
            onClick={() => onNavigate('trials')}
            className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm transition-all duration-150 hover:border-slate-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8102E]"
          >
            <div className="flex w-full items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Aulas Experimentais
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-[#0F172A] transition-colors group-hover:bg-[#0F172A] group-hover:text-white">
                <Calendar className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-3 text-3xl font-bold tracking-tight tabular-nums text-slate-900">
              {stats.scheduledTrialsCount}
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-500">
              <span className="truncate tabular-nums">
                {stats.todayTrialsCount > 0
                  ? `${stats.todayTrialsCount} agendada(s) para hoje`
                  : 'Agendadas no funil'}
              </span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-700" />
            </div>
          </button>

          {/* 4. Aniversariantes do Mês */}
          <button
            type="button"
            onClick={() => onNavigate('birthdays')}
            className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm transition-all duration-150 hover:border-slate-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8102E]"
          >
            <div className="flex w-full items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Aniversariantes do Mês
              </span>
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                  stats.birthdaysToday > 0
                    ? 'bg-red-50 text-[#C8102E] group-hover:bg-[#C8102E] group-hover:text-white'
                    : 'bg-slate-100 text-[#0F172A] group-hover:bg-[#0F172A] group-hover:text-white'
                }`}
              >
                <Cake className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-3 text-3xl font-bold tracking-tight tabular-nums text-slate-900">
              {stats.birthdaysMonthCount}
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-500">
              <span className="truncate tabular-nums">
                {stats.birthdaysToday > 0 || stats.birthdaysThisWeek > 0 ? (
                  <>
                    <strong className={stats.birthdaysToday > 0 ? 'text-[#C8102E]' : 'text-slate-700'}>
                      {stats.birthdaysToday} hoje
                    </strong>{' '}
                    · {stats.birthdaysThisWeek} esta semana
                  </>
                ) : (
                  'Nenhum nos próximos 7 dias'
                )}
              </span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-700" />
            </div>
          </button>
        </div>
      </section>

      {/* 2 colunas compactas */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Coluna 1: Próximas Aulas Experimentais */}
        <section className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2.5 border-l-4 border-[#0F172A] pl-3">
              <Calendar className="h-4 w-4 shrink-0 text-slate-600" />
              <h2 className="text-lg font-bold tracking-tight text-slate-900">
                Próximas Aulas Experimentais
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('trials')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 transition-colors hover:text-[#C8102E] whitespace-nowrap"
            >
              <span>Ver todas</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {upcomingTrials.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center">
              <Calendar className="h-6 w-6 text-slate-400" />
              <p className="mt-2 text-sm font-medium text-slate-700">
                Nenhuma aula experimental agendada
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Novos agendamentos aparecerão aqui com atalhos para Agenda e WhatsApp.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {upcomingTrials.map((trial) => {
                const isToday = trial.scheduledDate === todayIso;
                const isPast = trial.scheduledDate < todayIso;
                const calendarUrl = buildGoogleCalendarTrialUrl(trial);

                return (
                  <li
                    key={trial.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold text-slate-900">
                          {trial.studentName}
                        </span>
                        <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                          {trial.category}
                        </span>
                        {isToday && (
                          <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                            Hoje
                          </span>
                        )}
                        {isPast && (
                          <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800">
                            Atrasada
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                        {formatDateBR(trial.scheduledDate)}
                        {trial.scheduledTime ? ` às ${trial.scheduledTime}` : ''}
                        {trial.guardianName ? ` · Resp.: ${trial.guardianName}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={calendarUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Agendar alerta no Google Agenda"
                        aria-label={`Agendar ${trial.studentName} no Google Agenda`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
                      >
                        <CalendarPlus className="h-4 w-4" />
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleTrialWhatsAppClick(trial)}
                        title={
                          trial.whatsapp
                            ? 'Enviar confirmação no WhatsApp'
                            : 'Copiar mensagem de confirmação para o WhatsApp'
                        }
                        aria-label={`Contato WhatsApp de ${trial.studentName}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-emerald-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50"
                      >
                        <MessageCircle className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Coluna 2: Ações Rápidas */}
        <section className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2.5 border-l-4 border-[#C8102E] pl-3">
              <Plus className="h-4 w-4 shrink-0 text-[#C8102E]" />
              <h2 className="text-lg font-bold tracking-tight text-slate-900">
                Ações Rápidas
              </h2>
            </div>
          </div>

          <div className="flex flex-1 flex-col justify-center gap-2.5">
            {!readOnly && (
              <button
                type="button"
                onClick={() => onNavigate('new_trial')}
                className="group flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3 text-left transition-all hover:border-[#C8102E]/40 hover:bg-red-50/40"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#C8102E] text-white">
                    <Plus className="h-4 w-4" />
                  </span>
                  <div>
                    <span className="block text-sm font-semibold text-slate-900">
                      + Nova Experimental
                    </span>
                    <span className="block text-xs text-slate-500">
                      Agendamento manual ou colado do WhatsApp
                    </span>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[#C8102E]" />
              </button>
            )}

            {!readOnly && (
              <button
                type="button"
                onClick={() => onNavigate('import_nexo')}
                className="group flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-left transition-all hover:border-slate-300 hover:bg-slate-50"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[#0F172A]">
                    <FileSpreadsheet className="h-4 w-4" />
                  </span>
                  <div>
                    <span className="block text-sm font-semibold text-slate-900">
                      Importar NexoControl
                    </span>
                    <span className="block text-xs text-slate-500">
                      Atualizar base por planilha CSV ou Excel sem perder checklists
                    </span>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-700" />
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate('birthday_art')}
              className="group flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-left transition-all hover:border-slate-300 hover:bg-slate-50"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[#0F172A]">
                  <ImageIcon className="h-4 w-4" />
                </span>
                <div>
                  <span className="block text-sm font-semibold text-slate-900">
                    Gerar Arte do Mês
                  </span>
                  <span className="block text-xs text-slate-500">
                    Montar e baixar o pôster de aniversariantes pronto
                  </span>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-700" />
            </button>

            {readOnly && (
              <button
                type="button"
                onClick={() => onNavigate('jerseys')}
                className="group flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-left transition-all hover:border-slate-300 hover:bg-slate-50"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[#0F172A]">
                    <Trophy className="h-4 w-4" />
                  </span>
                  <div>
                    <span className="block text-sm font-semibold text-slate-900">
                      Semáforo de Campeonatos
                    </span>
                    <span className="block text-xs text-slate-500">
                      Consultar situação de numeração, exames e inscrições
                    </span>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-700" />
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
