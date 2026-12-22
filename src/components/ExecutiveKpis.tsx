import { useState } from 'react';
import {
  Users,
  AlertTriangle,
  CalendarPlus,
  Cake,
  ChevronDown,
  ChevronUp,
  ArrowUpRight,
} from 'lucide-react';
import { StaffMember, Student, TrialClass } from '../types/academy';
import { getDocumentValidityInfo, getReferenceYear } from '../utils/category';
import { getBirthdaysForMonth } from '../utils/templates';

export type KpiShortcut = 'students' | 'exams' | 'trials' | 'birthdays';

interface ExecutiveKpisProps {
  students: Student[];
  staffMembers: StaffMember[];
  trials: TrialClass[];
  onNavigate?: (target: KpiShortcut) => void;
}

const KPI_COLLAPSED_KEY = 'vasco_academy_bangu_kpis_collapsed_v1';

export function ExecutiveKpis({
  students,
  staffMembers,
  trials,
  onNavigate,
}: ExecutiveKpisProps) {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(KPI_COLLAPSED_KEY) === '1';
    } catch {
      return false;
    }
  });

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(KPI_COLLAPSED_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const activeStudents = students.filter((s) => s.nexoStatus === 'Ativo');
  const pendingExamsCount = activeStudents.filter((s) => {
    const atestado = getDocumentValidityInfo(s, 'atestadoMedico');
    const ecg = getDocumentValidityInfo(s, 'eletrocardiograma');
    return (
      !s.documents.atestadoMedico ||
      !s.documents.eletrocardiograma ||
      atestado.state === 'expired' ||
      ecg.state === 'expired'
    );
  }).length;
  const scheduledTrialsCount = trials.filter((t) => t.status === 'Agendada').length;
  const currentMonthIndex = new Date().getMonth();
  const birthdaysThisMonthCount = getBirthdaysForMonth(
    students,
    currentMonthIndex,
    getReferenceYear(),
    staffMembers,
  ).length;

  const cards: {
    id: KpiShortcut;
    label: string;
    value: number;
    helper: string;
    icon: typeof Users;
    tone: 'neutral' | 'danger' | 'accent';
  }[] = [
    {
      id: 'students',
      label: 'Alunos Ativos',
      value: activeStudents.length,
      helper: `${students.length} registro(s) no painel`,
      icon: Users,
      tone: 'neutral',
    },
    {
      id: 'exams',
      label: 'Pendências de Exames',
      value: pendingExamsCount,
      helper: 'Atestado ou ECG vencidos/faltando',
      icon: AlertTriangle,
      tone: pendingExamsCount > 0 ? 'danger' : 'neutral',
    },
    {
      id: 'trials',
      label: 'Experimentais Agendadas',
      value: scheduledTrialsCount,
      helper: 'Aulas futuras no calendário',
      icon: CalendarPlus,
      tone: 'accent',
    },
    {
      id: 'birthdays',
      label: 'Aniversariantes do Mês',
      value: birthdaysThisMonthCount,
      helper: 'Atletas e comissão técnica',
      icon: Cake,
      tone: 'neutral',
    },
  ];

  return (
    <section aria-label="Resumo operacional" className="mb-6">
      {collapsed ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-sm">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
            {cards.map((card) => (
              <button
                key={card.id}
                type="button"
                onClick={() => onNavigate?.(card.id)}
                className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 transition-colors hover:bg-slate-50 hover:text-slate-900"
              >
                <span className="font-medium text-slate-500">{card.label}:</span>
                <span
                  className={`font-bold tabular-nums ${
                    card.tone === 'danger' ? 'text-[#C8102E]' : 'text-slate-900'
                  }`}
                >
                  {card.value}
                </span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={toggleCollapsed}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <span>Expandir resumo</span>
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {cards.map((card) => {
              const Icon = card.icon;
              const isDanger = card.tone === 'danger';
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => onNavigate?.(card.id)}
                  className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm transition-all duration-150 hover:border-slate-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8102E]/40"
                >
                  <div className="flex w-full items-start justify-between gap-3">
                    <span className="text-xs font-semibold text-slate-500">
                      {card.label}
                    </span>
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                        isDanger
                          ? 'border-red-100 bg-red-50 text-[#C8102E]'
                          : 'border-slate-200/80 bg-slate-50 text-slate-600'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                  </div>

                  <div className="mt-3 flex items-end justify-between gap-2">
                    <div>
                      <p
                        className={`text-3xl font-bold tracking-tight tabular-nums ${
                          isDanger ? 'text-[#C8102E]' : 'text-[#0F172A]'
                        }`}
                      >
                        {card.value}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">{card.helper}</p>
                    </div>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-300 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-slate-600" />
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={toggleCollapsed}
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            >
              <span>Recolher resumo</span>
              <ChevronUp className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
