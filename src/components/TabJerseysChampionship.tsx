import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Search,
  Hash,
  X,
  Trophy,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  CATEGORIES,
  Category,
  JERSEY_ORIGINS,
  JerseyOrigin,
  Student,
} from '../types/academy';
import {
  evaluateChampionshipEligibility,
  getCategoryYearRangeLabel,
  getReferenceYear,
} from '../utils/category';
import { SubTransitionRadar } from './SubTransitionRadar';

interface TabJerseysChampionshipProps {
  students: Student[];
  readOnly: boolean;
  onAssignJersey: (
    studentId: string,
    jerseyNumber: number | null,
    origin: JerseyOrigin | null,
  ) => void;
  onToggleChampionshipField: (
    studentId: string,
    field: 'uniformUpdated' | 'registeredOnSite',
  ) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function TabJerseysChampionship({
  students,
  readOnly,
  onAssignJersey,
  onToggleChampionshipField,
  onNotify,
}: TabJerseysChampionshipProps) {
  const refYear = getReferenceYear();

  // Mapa de numeração
  const [selectedCategory, setSelectedCategory] = useState<Category>('Sub 11');
  const [assignStudentId, setAssignStudentId] = useState<string>('');
  const [assignNumber, setAssignNumber] = useState<string>('');
  const [assignOrigin, setAssignOrigin] = useState<JerseyOrigin>('Kit Jogo');

  // Semáforo de campeonato (retrátil + paginado)
  const CHAMP_PAGE_SIZE = 10;
  const [isChampOpen, setIsChampOpen] = useState(false);
  const [champCategoryFilter, setChampCategoryFilter] = useState<Category | 'Todas'>('Todas');
  const [champEligibilityFilter, setChampEligibilityFilter] = useState<'all' | 'eligible' | 'blocked'>('all');
  const [champSearch, setChampSearch] = useState('');
  const [champPage, setChampPage] = useState(1);

  const activeStudents = useMemo(
    () => students.filter((s) => s.nexoStatus === 'Ativo'),
    [students],
  );

  const categoryStudents = useMemo(
    () =>
      activeStudents
        .filter((s) => s.category === selectedCategory)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [activeStudents, selectedCategory],
  );

  const numberedInCategory = useMemo(
    () =>
      categoryStudents
        .filter((s) => s.jerseyNumber !== null)
        .sort((a, b) => (a.jerseyNumber ?? 0) - (b.jerseyNumber ?? 0)),
    [categoryStudents],
  );

  // Contagem por categoria para os botões de filtro
  const countByCategory = useMemo(() => {
    const counts = {} as Record<Category, number>;
    for (const cat of CATEGORIES) {
      counts[cat] = activeStudents.filter(
        (s) => s.category === cat && s.jerseyNumber !== null,
      ).length;
    }
    return counts;
  }, [activeStudents]);

  // Trava em tempo real contra duplicidade na mesma categoria
  const duplicateHolder = useMemo(() => {
    const parsed = Number(assignNumber);
    if (!Number.isInteger(parsed) || parsed <= 0) return null;
    return (
      categoryStudents.find(
        (s) => s.jerseyNumber === parsed && s.id !== assignStudentId,
      ) ?? null
    );
  }, [assignNumber, categoryStudents, assignStudentId]);

  const handleAssignSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    if (!assignStudentId) {
      onNotify('error', 'Selecione um atleta da categoria.');
      return;
    }
    const parsed = Number(assignNumber);
    if (!Number.isInteger(parsed) || parsed <= 0 || parsed > 99) {
      onNotify('error', 'Digite um número de camisa entre 1 e 99.');
      return;
    }
    if (duplicateHolder) {
      onNotify(
        'error',
        `Número ${parsed} já pertence a ${duplicateHolder.name} na categoria ${selectedCategory}.`,
      );
      return;
    }

    onAssignJersey(assignStudentId, parsed, assignOrigin);
    const stu = categoryStudents.find((s) => s.id === assignStudentId);
    setAssignStudentId('');
    setAssignNumber('');
    onNotify(
      'success',
      `Camisa Nº ${parsed} (${assignOrigin}) atribuída a ${stu?.name ?? 'atleta'} (${selectedCategory}).`,
    );
  };

  // Semáforo de Campeonatos (Copa Vasco / Competições)
  const eligibilityRows = useMemo(() => {
    const normalize = (val: string) =>
      val
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
    const q = normalize(champSearch);
    return activeStudents
      .map((student) => ({
        student,
        evalResult: evaluateChampionshipEligibility(student),
      }))
      .filter(({ student, evalResult }) => {
        if (champCategoryFilter !== 'Todas' && student.category !== champCategoryFilter) {
          return false;
        }
        if (champEligibilityFilter === 'eligible' && !evalResult.eligible) {
          return false;
        }
        if (champEligibilityFilter === 'blocked' && evalResult.eligible) {
          return false;
        }
        if (q) {
          const hay = normalize(
            `${student.name} ${student.category} ${student.jerseyNumber ?? ''}`,
          );
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.evalResult.eligible !== b.evalResult.eligible) {
          return a.evalResult.eligible ? -1 : 1;
        }
        return a.student.name.localeCompare(b.student.name);
      });
  }, [activeStudents, champCategoryFilter, champEligibilityFilter, champSearch]);

  const totalChampPages = Math.max(1, Math.ceil(eligibilityRows.length / CHAMP_PAGE_SIZE));
  const currentChampPage = Math.min(champPage, totalChampPages);
  const champStartIndex = (currentChampPage - 1) * CHAMP_PAGE_SIZE;
  const paginatedEligibilityRows = useMemo(
    () => eligibilityRows.slice(champStartIndex, champStartIndex + CHAMP_PAGE_SIZE),
    [eligibilityRows, champStartIndex],
  );

  const champStats = useMemo(() => {
    let eligible = 0;
    let blocked = 0;
    let registeredOnSite = 0;
    for (const stu of activeStudents) {
      if (stu.championship.registeredOnSite) registeredOnSite++;
      if (evaluateChampionshipEligibility(stu).eligible) eligible++;
      else blocked++;
    }
    return {
      total: activeStudents.length,
      registeredOnSite,
      eligible,
      blocked,
    };
  }, [activeStudents]);

  return (
    <div className="space-y-8">
      {/* SEÇÃO 1: MAPA DE NUMERAÇÃO POR CATEGORIA */}
      <section className="rounded-lg border border-[#e2e8f0] bg-white">
        <div className="border-b border-[#e2e8f0] px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                1. Mapa de Numeração por Categoria
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Trava ativa contra duplicidade: o sistema impede dois atletas com o mesmo número dentro da mesma categoria.
              </p>
            </div>
            <span className="text-xs text-slate-500 tabular-nums">
              {selectedCategory} · Nascidos em {getCategoryYearRangeLabel(selectedCategory, refYear)}
            </span>
          </div>

          {/* Seletor de categoria Sub 05 a Sub 17 */}
          <div className="mt-4 flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => {
              const active = selectedCategory === cat;
              const count = countByCategory[cat];
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat);
                    setAssignStudentId('');
                    setAssignNumber('');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[#111827] bg-[#111827] text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  <span>{cat}</span>
                  <span
                    className={`tabular-nums ${
                      active ? 'text-red-300' : 'text-slate-400'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Formulário de atribuição com validação instantânea (oculto no Modo Coordenação) */}
        {!readOnly && (
        <form
          onSubmit={handleAssignSubmit}
          className="border-b border-[#e2e8f0] bg-[#f8fafc] px-5 py-4 space-y-3"
        >
          <fieldset disabled={readOnly} className="space-y-3 disabled:opacity-65">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <label className="block text-xs font-medium text-slate-600">
                Atleta da {selectedCategory} *
              </label>
              <select
                value={assignStudentId}
                onChange={(e) => {
                  const id = e.target.value;
                  setAssignStudentId(id);
                  const stu = categoryStudents.find((s) => s.id === id);
                  if (stu?.jerseyNumber) {
                    setAssignNumber(String(stu.jerseyNumber));
                    if (stu.jerseyOrigin) setAssignOrigin(stu.jerseyOrigin);
                  } else {
                    setAssignNumber('');
                  }
                }}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#b91c1c] focus:outline-none focus:ring-1 focus:ring-[#b91c1c]"
              >
                <option value="">
                  {categoryStudents.length === 0
                    ? `Nenhum aluno ativo na ${selectedCategory}`
                    : 'Selecione o atleta...'}
                </option>
                {categoryStudents.map((stu) => (
                  <option key={stu.id} value={stu.id}>
                    {stu.name}
                    {stu.jerseyNumber ? ` (atual Nº ${stu.jerseyNumber})` : ' (sem número)'}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-600">
                Nº da Camisa *
              </label>
              <input
                type="number"
                min={1}
                max={99}
                value={assignNumber}
                onChange={(e) => setAssignNumber(e.target.value)}
                placeholder="1 a 99"
                className={`mt-1 w-full rounded-md border px-3 py-2 text-sm tabular-nums focus:outline-none focus:ring-1 ${
                  duplicateHolder
                    ? 'border-red-500 bg-red-50 text-red-900 focus:border-red-600 focus:ring-red-600'
                    : 'border-slate-300 bg-white text-slate-900 focus:border-[#b91c1c] focus:ring-[#b91c1c]'
                }`}
              />
            </div>

            <div className="lg:col-span-3">
              <label className="block text-xs font-medium text-slate-600">
                Origem da Camisa *
              </label>
              <select
                value={assignOrigin}
                onChange={(e) => setAssignOrigin(e.target.value as JerseyOrigin)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#b91c1c] focus:outline-none focus:ring-1 focus:ring-[#b91c1c]"
              >
                {JERSEY_ORIGINS.map((orig) => (
                  <option key={orig} value={orig}>
                    {orig}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end lg:col-span-2">
              <button
                type="submit"
                disabled={Boolean(duplicateHolder) || !assignStudentId || readOnly}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[#b91c1c] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#991b1b] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
              >
                <Hash className="h-4 w-4" />
                <span>Salvar Nº</span>
              </button>
            </div>
          </div>

          {duplicateHolder && (
            <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-800">
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
              <span>
                <strong>Número já ocupado na {selectedCategory}:</strong> a camisa{' '}
                <strong className="tabular-nums">Nº {assignNumber}</strong> já está
                vinculada a <strong>{duplicateHolder.name}</strong> ({duplicateHolder.jerseyOrigin ?? 'Sem origem'}).
              </span>
            </div>
          )}
          </fieldset>
        </form>
        )}

        {/* Grade de números atribuídos na categoria */}
        <div className="p-5">
          {numberedInCategory.length === 0 ? (
            <div className="py-6 text-center text-sm text-slate-500">
              Nenhuma camisa numerada registrada na categoria{' '}
              <strong>{selectedCategory}</strong>.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {numberedInCategory.map((stu) => (
                <div
                  key={stu.id}
                  className="flex items-center justify-between gap-3 rounded-md border border-slate-200 bg-white px-3.5 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#111827] text-base font-bold tabular-nums text-white">
                      {String(stu.jerseyNumber).padStart(2, '0')}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-slate-900">
                        {stu.name}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        Origem:{' '}
                        <span className="font-medium text-slate-700">
                          {stu.jerseyOrigin ?? 'Kit Jogo'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => {
                        onAssignJersey(stu.id, null, null);
                        onNotify(
                          'info',
                          `Número ${stu.jerseyNumber} liberado na categoria ${selectedCategory}.`,
                        );
                      }}
                      title="Liberar número"
                      aria-label={`Liberar camisa ${stu.jerseyNumber} de ${stu.name}`}
                      className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-red-600"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* SEÇÃO 2: SEMÁFORO DE CAMPEONATO (RETRÁTIL E PAGINADO) */}
      <section className="rounded-lg border border-[#e2e8f0] bg-white">
        <div
          role="button"
          tabIndex={0}
          aria-expanded={isChampOpen}
          onClick={() => setIsChampOpen((v) => !v)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setIsChampOpen((v) => !v);
            }
          }}
          className="flex cursor-pointer flex-wrap items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-slate-50/70"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <Trophy className="mt-0.5 h-5 w-5 shrink-0 text-[#b91c1c]" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  2. Semáforo de Campeonatos (Copa Vasco / Competições)
                </h2>
                <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-slate-700">
                  {champStats.registeredOnSite} inscritos no site · {champStats.total} atletas
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-emerald-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                  {champStats.eligible} liberado{champStats.eligible === 1 ? '' : 's'}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                    champStats.blocked > 0
                      ? 'border-amber-200 bg-amber-50 text-amber-800'
                      : 'border-slate-200 bg-slate-50 text-slate-500'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      champStats.blocked > 0 ? 'bg-red-600' : 'bg-slate-400'
                    }`}
                  />
                  {champStats.blocked} pendência{champStats.blocked === 1 ? '' : 's'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Cruza automaticamente Uniforme Atualizado + Nº da Camisa + Documentação (Eletro, Atestado e RG) + Inscrição no Site.
              </p>
            </div>
          </div>

          <span
            aria-hidden="true"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-500"
          >
            {isChampOpen ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </span>
        </div>

        {isChampOpen && (
          <div className="border-t border-[#e2e8f0]">
            {/* Filtros do Semáforo */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] bg-[#f8fafc] px-5 py-3">
              <div className="relative min-w-[220px] flex-1 max-w-sm">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={champSearch}
                  onChange={(e) => {
                    setChampSearch(e.target.value);
                    setChampPage(1);
                  }}
                  placeholder="Buscar atleta ou número..."
                  className="w-full rounded-md border border-slate-300 bg-white py-1.5 pr-8 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#b91c1c] focus:outline-none focus:ring-1 focus:ring-[#b91c1c]"
                />
                {champSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setChampSearch('');
                      setChampPage(1);
                    }}
                    title="Limpar busca"
                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filtrar campeonato por categoria"
                  value={champCategoryFilter}
                  onChange={(e) => {
                    setChampCategoryFilter(e.target.value as Category | 'Todas');
                    setChampPage(1);
                  }}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                >
                  <option value="Todas">Todas as categorias</option>
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-1 rounded-md bg-slate-200/70 p-0.5">
                  {(
                    [
                      { id: 'all', label: 'Todos' },
                      { id: 'eligible', label: 'Aptos' },
                      { id: 'blocked', label: 'Bloqueados' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setChampEligibilityFilter(tab.id);
                        setChampPage(1);
                      }}
                      className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        champEligibilityFilter === tab.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Tabela Semáforo */}
            <div className="overflow-x-auto">
              {eligibilityRows.length === 0 ? (
                <div className="px-5 py-10 text-center text-sm text-slate-500">
                  Nenhum atleta ativo encontrado para os filtros selecionados.
                </div>
              ) : (
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#e2e8f0] text-xs font-medium text-slate-500">
                      <th className="px-5 py-3">Atleta</th>
                      <th className="px-4 py-3">Uniforme Atualizado</th>
                      <th className="px-4 py-3">Nº Camisa</th>
                      <th className="px-4 py-3">Eletro + Atestado + RG</th>
                      <th className="px-4 py-3">Inscrito no Site</th>
                      <th className="px-5 py-3">Situação na Competição</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedEligibilityRows.map(({ student, evalResult }) => (
                  <tr
                    key={student.id}
                    className="transition-colors hover:bg-slate-50/70"
                  >
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-slate-900">
                        {student.name}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        {student.category}
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      {readOnly ? (
                        <span
                          className={`inline-block rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                            evalResult.uniformOk
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-slate-200 bg-slate-50 text-slate-600'
                          }`}
                        >
                          {evalResult.uniformOk ? 'Sim' : 'Não'}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onToggleChampionshipField(student.id, 'uniformUpdated')
                          }
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                            evalResult.uniformOk
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                              : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {evalResult.uniformOk ? 'Sim' : 'Não'}
                        </button>
                      )}
                    </td>

                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {evalResult.jerseyOk ? (
                        <span className="text-xs font-semibold text-slate-900 tabular-nums">
                          Nº {String(student.jerseyNumber).padStart(2, '0')}
                          {student.jerseyOrigin && (
                            <span className="font-normal text-slate-500">
                              {' '}
                              · {student.jerseyOrigin}
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-red-700">
                          Sem número
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3.5">
                      {evalResult.docsOk ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>3/3 entregues</span>
                        </span>
                      ) : (
                        <div className="text-xs text-red-700">
                          Pendência:{' '}
                          {[
                            !student.documents.eletrocardiograma && 'Eletro',
                            !student.documents.atestadoMedico
                              ? 'Atestado'
                              : evalResult.blockers.includes('Atestado Médico (vencido)')
                                ? 'Atestado vencido'
                                : null,
                            !student.documents.rgAluno && 'RG',
                          ]
                            .filter(Boolean)
                            .join(', ')}
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3.5">
                      {readOnly ? (
                        <span
                          className={`inline-block rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                            evalResult.siteOk
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-slate-200 bg-slate-50 text-slate-600'
                          }`}
                        >
                          {evalResult.siteOk ? 'Inscrito' : 'Pendente'}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onToggleChampionshipField(student.id, 'registeredOnSite')
                          }
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                            evalResult.siteOk
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                              : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {evalResult.siteOk ? 'Inscrito' : 'Pendente'}
                        </button>
                      )}
                    </td>

                    <td className="px-5 py-3.5">
                      {evalResult.eligible ? (
                        <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 whitespace-nowrap">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          <span>APTO PARA JOGAR</span>
                        </span>
                      ) : (
                        <div className="inline-flex items-start gap-1.5 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs text-red-800">
                          <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                          <span>
                            <strong>Bloqueado:</strong>{' '}
                            {evalResult.blockers.join(' · ')}
                          </span>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

            {/* Paginação automática acima de 10 itens */}
            {eligibilityRows.length > CHAMP_PAGE_SIZE && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e2e8f0] bg-[#f8fafc] px-5 py-3 text-xs text-slate-600">
                <div className="tabular-nums">
                  Exibindo{' '}
                  <strong className="text-slate-900">
                    {champStartIndex + 1}–{Math.min(champStartIndex + CHAMP_PAGE_SIZE, eligibilityRows.length)}
                  </strong>{' '}
                  de <strong className="text-slate-900">{eligibilityRows.length}</strong> atleta
                  {eligibilityRows.length === 1 ? '' : 's'}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={currentChampPage <= 1}
                    onClick={() => setChampPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>Anterior</span>
                  </button>

                  <span className="px-1.5 font-medium text-slate-700 tabular-nums">
                    Página {currentChampPage} de {totalChampPages}
                  </span>

                  <button
                    type="button"
                    disabled={currentChampPage >= totalChampPages}
                    onClick={() => setChampPage((p) => Math.min(totalChampPages, p + 1))}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <span>Próxima</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* SEÇÃO 3: RADAR DE TRANSIÇÃO DE CATEGORIA (SUB) RETRÁTIL E COM BUSCA */}
      <SubTransitionRadar
        students={students}
        sectionTitlePrefix="3. "
        onNotify={onNotify}
      />
    </div>
  );
}
