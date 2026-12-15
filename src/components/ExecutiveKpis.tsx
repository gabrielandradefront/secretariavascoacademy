import { Users, CalendarClock, ShieldAlert, ShoppingBag } from 'lucide-react';
import { Student, TrialClass, UniformOrder } from '../types/academy';
import {
  evaluateChampionshipEligibility,
  getMissingDocuments,
  hasExpiringOrExpiredExam,
} from '../utils/category';

interface ExecutiveKpisProps {
  students: Student[];
  trials: TrialClass[];
  uniformOrders: UniformOrder[];
}

export function ExecutiveKpis({
  students,
  trials,
  uniformOrders,
}: ExecutiveKpisProps) {
  const activeStudents = students.filter((s) => s.nexoStatus === 'Ativo');
  const activeTrials = trials.filter(
    (t) => t.status === 'Agendada' || t.status === 'Compareceu',
  );
  const alertsCount = activeStudents.filter(
    (s) => getMissingDocuments(s).length > 0 || hasExpiringOrExpiredExam(s),
  ).length;
  const openUniforms = uniformOrders.filter((u) => u.status !== 'Entregue').length;
  const blockedChampionship = activeStudents.filter(
    (s) => !evaluateChampionshipEligibility(s).eligible,
  ).length;

  return (
    <section
      aria-label="Indicadores executivos da coordenação"
      className="mb-6 grid grid-cols-2 gap-3.5 lg:grid-cols-4"
    >
      <div className="rounded-lg border border-[#e2e8f0] bg-white px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">Alunos Ativos</span>
          <Users className="h-4 w-4 text-slate-400" />
        </div>
        <p className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">
          {activeStudents.length}
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
          {students.length} registro(s) no painel
        </p>
      </div>

      <div className="rounded-lg border border-[#e2e8f0] bg-white px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">Experimentais</span>
          <CalendarClock className="h-4 w-4 text-slate-400" />
        </div>
        <p className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">
          {activeTrials.length}
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500">
          Agendadas ou aguardando retorno
        </p>
      </div>

      <div className="rounded-lg border border-[#e2e8f0] bg-white px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">
            Alertas Médicos / Docs
          </span>
          <ShieldAlert
            className={`h-4 w-4 ${
              alertsCount > 0 ? 'text-[#b91c1c]' : 'text-emerald-600'
            }`}
          />
        </div>
        <p
          className={`mt-1.5 text-2xl font-semibold tabular-nums ${
            alertsCount > 0 ? 'text-[#b91c1c]' : 'text-emerald-700'
          }`}
        >
          {alertsCount}
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500">
          Exame vencido/a vencer ou pendência
        </p>
      </div>

      <div className="rounded-lg border border-[#e2e8f0] bg-white px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">
            Uniformes & Campeonatos
          </span>
          <ShoppingBag className="h-4 w-4 text-slate-400" />
        </div>
        <p className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">
          {openUniforms}
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
          Uniforme(s) em aberto · {blockedChampionship} bloqueado(s) p/ jogos
        </p>
      </div>
    </section>
  );
}
