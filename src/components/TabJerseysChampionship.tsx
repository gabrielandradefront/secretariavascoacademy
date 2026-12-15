import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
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
  Pencil,
  FileHeart,
} from 'lucide-react';
import {
  ChampionshipAthleteUpdate,
  JERSEY_ORIGINS,
  JerseyOrigin,
  STUDENT_CATEGORIES,
  Student,
  StudentCategory,
  UNIFORM_SIZES,
  UniformOrder,
  UniformSize,
  ValidityDocumentKey,
} from '../types/academy';
import {
  addMonthsIso,
  evaluateChampionshipEligibility,
  formatShortDayMonthBR,
  getCategoryYearRangeLabel,
  getDocumentValidityInfo,
  getReferenceYear,
  getTodayIso,
} from '../utils/category';
import { SubTransitionRadar } from './SubTransitionRadar';

interface TabJerseysChampionshipProps {
  students: Student[];
  uniformOrders: UniformOrder[];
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
  onUpdateChampionshipAthlete: (
    studentId: string,
    update: ChampionshipAthleteUpdate,
  ) => void;
  onMoveStudentCategory: (studentId: string, newCategory: StudentCategory) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

function getEffectiveChampCategory(student: Student): StudentCategory {
  return student.championship.registeredCategory || student.category;
}

export function TabJerseysChampionship({
  students,
  uniformOrders,
  readOnly,
  onAssignJersey,
  onToggleChampionshipField,
  onUpdateChampionshipAthlete,
  onMoveStudentCategory,
  onNotify,
}: TabJerseysChampionshipProps) {
  const refYear = getReferenceYear();

  // Mapa de numeração
  const [selectedCategory, setSelectedCategory] = useState<StudentCategory>('Sub 11');
  const [assignStudentId, setAssignStudentId] = useState<string>('');
  const [assignNumber, setAssignNumber] = useState<string>('');
  const [assignOrigin, setAssignOrigin] = useState<JerseyOrigin>('Kit Jogo');

  // Semáforo de campeonato (retrátil + paginado)
  const CHAMP_PAGE_SIZE = 10;
  const [isChampOpen, setIsChampOpen] = useState(false);
  const [champCategoryFilter, setChampCategoryFilter] = useState<StudentCategory | 'Todas'>('Todas');
  const [champEligibilityFilter, setChampEligibilityFilter] = useState<
    'all' | 'green' | 'yellow' | 'red'
  >('all');
  const [champSearch, setChampSearch] = useState('');
  const [champPage, setChampPage] = useState(1);

  // Edição rápida inline do número da camisa no Semáforo
  const [inlineJerseyId, setInlineJerseyId] = useState<string | null>(null);
  const [inlineJerseyNumber, setInlineJerseyNumber] = useState<string>('');
  const [inlineJerseyOrigin, setInlineJerseyOrigin] = useState<JerseyOrigin>('Kit Jogo');

  // Modal completo de edição do atleta no campeonato
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [editCategory, setEditCategory] = useState<StudentCategory>('Sub 11');
  const [editJerseyNumber, setEditJerseyNumber] = useState<string>('');
  const [editJerseyOrigin, setEditJerseyOrigin] = useState<JerseyOrigin>('Kit Jogo');
  const [editJerseySize, setEditJerseySize] = useState<UniformSize | ''>('');
  const [editNotes, setEditNotes] = useState<string>('');
  const [editUniformUpdated, setEditUniformUpdated] = useState<boolean>(false);
  const [editRegisteredOnSite, setEditRegisteredOnSite] = useState<boolean>(false);
  const [editDocs, setEditDocs] = useState({
    rgAluno: false,
    eletrocardiograma: false,
    atestadoMedico: false,
    laudo: false,
  });
  const [editIssuedDates, setEditIssuedDates] = useState<{
    atestadoMedico: string;
    laudo: string;
  }>({
    atestadoMedico: '',
    laudo: '',
  });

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
    const counts = {} as Record<StudentCategory, number>;
    for (const cat of STUDENT_CATEGORIES) {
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

  // Helper para checar duplicidade de camisa em qualquer categoria alvo
  const findJerseyConflict = (
    targetStudentId: string,
    targetCategory: StudentCategory,
    rawNumber: string,
  ): Student | null => {
    const trimmed = rawNumber.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    if (!Number.isInteger(parsed) || parsed <= 0) return null;

    return (
      activeStudents.find((s) => {
        if (s.id === targetStudentId) return false;
        if (s.jerseyNumber !== parsed) return false;
        const sEffectiveCat = getEffectiveChampCategory(s);
        return sEffectiveCat === targetCategory || s.category === targetCategory;
      }) ?? null
    );
  };

  // Inline jersey quick edit handlers
  const startInlineJerseyEdit = (student: Student) => {
    if (readOnly) return;
    setInlineJerseyId(student.id);
    setInlineJerseyNumber(student.jerseyNumber ? String(student.jerseyNumber) : '');
    setInlineJerseyOrigin(student.jerseyOrigin ?? 'Kit Jogo');
  };

  const inlineEditingStudent = useMemo(
    () => activeStudents.find((s) => s.id === inlineJerseyId) ?? null,
    [activeStudents, inlineJerseyId],
  );

  const inlineJerseyConflict = useMemo(() => {
    if (!inlineEditingStudent) return null;
    return findJerseyConflict(
      inlineEditingStudent.id,
      getEffectiveChampCategory(inlineEditingStudent),
      inlineJerseyNumber,
    );
  }, [inlineEditingStudent, inlineJerseyNumber, activeStudents]);

  const handleSaveInlineJersey = (student: Student) => {
    if (readOnly) return;
    const trimmed = inlineJerseyNumber.trim();
    if (!trimmed) {
      onAssignJersey(student.id, null, null);
      setInlineJerseyId(null);
      onNotify('info', `Número liberado para ${student.name}.`);
      return;
    }

    const parsed = Number(trimmed);
    if (!Number.isInteger(parsed) || parsed <= 0 || parsed > 99) {
      onNotify('error', 'Informe um número de camisa entre 1 e 99 (ou deixe vazio).');
      return;
    }

    const effectiveCat = getEffectiveChampCategory(student);
    const conflict = findJerseyConflict(student.id, effectiveCat, trimmed);
    if (conflict) {
      onNotify(
        'error',
        `Camisa Nº ${parsed} já está em uso por ${conflict.name} na categoria ${effectiveCat}.`,
      );
      return;
    }

    onAssignJersey(student.id, parsed, inlineJerseyOrigin);
    setInlineJerseyId(null);
    onNotify(
      'success',
      `Camisa Nº ${parsed} (${inlineJerseyOrigin}) salva para ${student.name}.`,
    );
  };

  // Modal de edição completa do atleta
  const editingStudent = useMemo(
    () => students.find((s) => s.id === editingStudentId) ?? null,
    [students, editingStudentId],
  );

  const openEditModal = (student: Student) => {
    if (readOnly) return;
    const latestOrder = uniformOrders.find(
      (o) =>
        o.studentId === student.id ||
        o.studentName.toLowerCase() === student.name.toLowerCase(),
    );

    setEditingStudentId(student.id);
    setEditCategory(getEffectiveChampCategory(student));
    setEditJerseyNumber(student.jerseyNumber ? String(student.jerseyNumber) : '');
    setEditJerseyOrigin(student.jerseyOrigin ?? 'Kit Jogo');
    setEditJerseySize(student.championship.jerseySize ?? latestOrder?.size ?? '');
    setEditNotes(student.championship.notes ?? '');
    setEditUniformUpdated(Boolean(student.championship.uniformUpdated));
    setEditRegisteredOnSite(Boolean(student.championship.registeredOnSite));
    setEditDocs({
      rgAluno: Boolean(student.documents.rgAluno),
      eletrocardiograma: Boolean(student.documents.eletrocardiograma),
      atestadoMedico: Boolean(student.documents.atestadoMedico),
      laudo: Boolean(student.documents.laudo),
    });
    setEditIssuedDates({
      atestadoMedico: student.documentValidity?.atestadoMedico?.issuedAt ?? '',
      laudo: student.documentValidity?.laudo?.issuedAt ?? '',
    });
  };

  useEffect(() => {
    if (!editingStudentId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEditingStudentId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingStudentId]);

  const editJerseyConflict = useMemo(() => {
    if (!editingStudent) return null;
    return findJerseyConflict(editingStudent.id, editCategory, editJerseyNumber);
  }, [editingStudent, editCategory, editJerseyNumber, activeStudents]);

  const editPreviewEval = useMemo(() => {
    if (!editingStudent) return null;
    const parsedNum = editJerseyNumber.trim() ? Number(editJerseyNumber.trim()) : null;
    const validNum =
      parsedNum !== null && Number.isInteger(parsedNum) && parsedNum > 0 && parsedNum <= 99
        ? parsedNum
        : null;

    const previewValidity = { ...(editingStudent.documentValidity ?? {}) };
    for (const key of ['atestadoMedico', 'laudo'] as ValidityDocumentKey[]) {
      const d = editIssuedDates[key].trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
        previewValidity[key] = { issuedAt: d, expiresAt: addMonthsIso(d, 6) };
      } else {
        delete previewValidity[key];
      }
    }

    const simulatedStudent: Student = {
      ...editingStudent,
      jerseyNumber: validNum,
      jerseyOrigin: validNum ? editJerseyOrigin : null,
      documents: {
        ...editingStudent.documents,
        ...editDocs,
      },
      documentValidity: previewValidity,
      championship: {
        ...editingStudent.championship,
        uniformUpdated: editUniformUpdated,
        registeredOnSite: editRegisteredOnSite,
        jerseySize: editJerseySize,
        registeredCategory: editCategory,
        notes: editNotes,
      },
    };
    return {
      evalResult: evaluateChampionshipEligibility(simulatedStudent),
      atestadoInfo: getDocumentValidityInfo(simulatedStudent, 'atestadoMedico'),
      laudoInfo: getDocumentValidityInfo(simulatedStudent, 'laudo'),
    };
  }, [
    editingStudent,
    editJerseyNumber,
    editJerseyOrigin,
    editDocs,
    editIssuedDates,
    editUniformUpdated,
    editRegisteredOnSite,
    editJerseySize,
    editCategory,
    editNotes,
  ]);

  const handleToggleEditValidityDoc = (key: ValidityDocumentKey) => {
    setEditDocs((prev) => {
      const nextChecked = !prev[key];
      if (nextChecked) {
        setEditIssuedDates((dates) =>
          dates[key] ? dates : { ...dates, [key]: getTodayIso() },
        );
      }
      return { ...prev, [key]: nextChecked };
    });
  };

  const handleSaveEditModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || !editingStudent) return;

    const trimmedNum = editJerseyNumber.trim();
    let parsedNum: number | null = null;
    if (trimmedNum) {
      parsedNum = Number(trimmedNum);
      if (!Number.isInteger(parsedNum) || parsedNum <= 0 || parsedNum > 99) {
        onNotify('error', 'Informe um número de camisa válido entre 1 e 99 (ou deixe vazio).');
        return;
      }
      if (editJerseyConflict) {
        onNotify(
          'error',
          `Número ${parsedNum} já está em uso por ${editJerseyConflict.name} na categoria ${editCategory}.`,
        );
        return;
      }
    }

    onUpdateChampionshipAthlete(editingStudent.id, {
      jerseyNumber: parsedNum,
      jerseyOrigin: parsedNum ? editJerseyOrigin : null,
      jerseySize: editJerseySize,
      registeredCategory: editCategory,
      notes: editNotes.trim(),
      uniformUpdated: editUniformUpdated,
      registeredOnSite: editRegisteredOnSite,
      documents: editDocs,
      documentIssuedDates: {
        atestadoMedico: editIssuedDates.atestadoMedico.trim(),
        laudo: editIssuedDates.laudo.trim(),
      },
    });
    setEditingStudentId(null);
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
        effectiveCategory: getEffectiveChampCategory(student),
        evalResult: evaluateChampionshipEligibility(student),
      }))
      .filter(({ student, effectiveCategory, evalResult }) => {
        if (champCategoryFilter !== 'Todas' && effectiveCategory !== champCategoryFilter) {
          return false;
        }
        if (champEligibilityFilter !== 'all' && evalResult.trafficLight !== champEligibilityFilter) {
          return false;
        }
        if (q) {
          const hay = normalize(
            `${student.name} ${student.category} ${effectiveCategory} ${student.jerseyNumber ?? ''} ${student.championship.notes ?? ''}`,
          );
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const order: Record<'green' | 'yellow' | 'red', number> = {
          green: 0,
          yellow: 1,
          red: 2,
        };
        if (order[a.evalResult.trafficLight] !== order[b.evalResult.trafficLight]) {
          return order[a.evalResult.trafficLight] - order[b.evalResult.trafficLight];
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
    let green = 0;
    let yellow = 0;
    let red = 0;
    let registeredOnSite = 0;
    for (const stu of activeStudents) {
      if (stu.championship.registeredOnSite) registeredOnSite++;
      const res = evaluateChampionshipEligibility(stu);
      if (res.trafficLight === 'green') green++;
      else if (res.trafficLight === 'yellow') yellow++;
      else red++;
    }
    return {
      total: activeStudents.length,
      registeredOnSite,
      green,
      yellow,
      red,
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
              {selectedCategory} ·{' '}
              {selectedCategory === 'Turma Mista'
                ? getCategoryYearRangeLabel(selectedCategory, refYear)
                : `Nascidos em ${getCategoryYearRangeLabel(selectedCategory, refYear)}`}
            </span>
          </div>

          {/* Seletor de categoria Sub 05 a Sub 17 + Turma Mista */}
          <div className="mt-4 flex flex-wrap gap-1.5">
            {STUDENT_CATEGORIES.map((cat) => {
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
                  className="flex items-center justify-between gap-2.5 rounded-md border border-slate-200 bg-white px-3.5 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#111827] text-base font-bold tabular-nums text-white">
                      {String(stu.jerseyNumber).padStart(2, '0')}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-slate-900">
                        {stu.name}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 truncate">
                        {stu.jerseyOrigin ?? 'Kit Jogo'}
                        {stu.championship.jerseySize
                          ? ` · Tam. ${stu.championship.jerseySize}`
                          : ''}
                      </div>
                    </div>
                  </div>

                  {!readOnly && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(stu)}
                        title="Editar camisa, tamanho e exames"
                        aria-label={`Editar ${stu.name}`}
                        className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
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
                    </div>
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
                  {champStats.green} verde{champStats.green === 1 ? '' : 's'}
                </span>
                {champStats.yellow > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-amber-800">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                    {champStats.yellow} amarelo{champStats.yellow === 1 ? '' : 's'}
                  </span>
                )}
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                    champStats.red > 0
                      ? 'border-red-200 bg-red-50 text-red-800'
                      : 'border-slate-200 bg-slate-50 text-slate-500'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      champStats.red > 0 ? 'bg-red-600' : 'bg-slate-400'
                    }`}
                  />
                  {champStats.red} vermelho{champStats.red === 1 ? '' : 's'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Cruza automaticamente Uniforme + Nº da Camisa + Exames/Docs (Eletro, Atestado, Laudo e RG) + Inscrição no Site. Clique no número da camisa ou no lápis para editar.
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
                  placeholder="Buscar atleta, número ou observação..."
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
                    setChampCategoryFilter(e.target.value as StudentCategory | 'Todas');
                    setChampPage(1);
                  }}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                >
                  <option value="Todas">Todas as categorias</option>
                  {STUDENT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-1 rounded-md bg-slate-200/70 p-0.5">
                  {(
                    [
                      { id: 'all', label: 'Todos' },
                      { id: 'green', label: 'Verdes' },
                      { id: 'yellow', label: 'Amarelos' },
                      { id: 'red', label: 'Vermelhos' },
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
                      <th className="px-4 py-3">Uniforme</th>
                      <th className="px-4 py-3">Nº Camisa</th>
                      <th className="px-4 py-3">Exames + RG</th>
                      <th className="px-4 py-3">Inscrito no Site</th>
                      <th className="px-4 py-3">Semáforo</th>
                      {!readOnly && <th className="px-5 py-3 text-right">Editar</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedEligibilityRows.map(({ student, effectiveCategory, evalResult }) => {
                      const isInlineEditing = inlineJerseyId === student.id;
                      const laudoInfo = getDocumentValidityInfo(student, 'laudo');

                      return (
                        <tr
                          key={student.id}
                          className="transition-colors hover:bg-slate-50/70"
                        >
                          <td className="px-5 py-3.5">
                            <div className="font-medium text-slate-900">
                              {student.name}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                              <span className="font-medium text-slate-700">
                                {effectiveCategory}
                              </span>
                              {student.championship.registeredCategory &&
                                student.championship.registeredCategory !== student.category && (
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                                    Cadastro: {student.category}
                                  </span>
                                )}
                              {student.championship.jerseySize && (
                                <span>· Tam. {student.championship.jerseySize}</span>
                              )}
                            </div>
                            {student.championship.notes && (
                              <div className="mt-1 text-[11px] text-slate-500 italic">
                                Obs.: {student.championship.notes}
                              </div>
                            )}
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

                          {/* Nº da Camisa (com edição rápida inline ao clicar) */}
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            {isInlineEditing && !readOnly ? (
                              <div className="space-y-1">
                                <div className="flex items-center gap-1">
                                  <input
                                    type="number"
                                    min={1}
                                    max={99}
                                    autoFocus
                                    value={inlineJerseyNumber}
                                    onChange={(e) => setInlineJerseyNumber(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleSaveInlineJersey(student);
                                      } else if (e.key === 'Escape') {
                                        setInlineJerseyId(null);
                                      }
                                    }}
                                    placeholder="Nº"
                                    className={`w-14 rounded border px-1.5 py-1 text-xs tabular-nums focus:outline-none ${
                                      inlineJerseyConflict
                                        ? 'border-red-500 bg-red-50 text-red-900'
                                        : 'border-slate-300 bg-white text-slate-900 focus:border-[#b91c1c]'
                                    }`}
                                  />
                                  <select
                                    aria-label="Origem da camisa"
                                    value={inlineJerseyOrigin}
                                    onChange={(e) =>
                                      setInlineJerseyOrigin(e.target.value as JerseyOrigin)
                                    }
                                    className="rounded border border-slate-300 bg-white px-1.5 py-1 text-xs text-slate-700 focus:border-[#b91c1c] focus:outline-none"
                                  >
                                    {JERSEY_ORIGINS.map((orig) => (
                                      <option key={orig} value={orig}>
                                        {orig}
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    disabled={Boolean(inlineJerseyConflict)}
                                    onClick={() => handleSaveInlineJersey(student)}
                                    title="Salvar número"
                                    className="rounded bg-[#b91c1c] p-1 text-white hover:bg-[#991b1b] disabled:cursor-not-allowed disabled:opacity-45"
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setInlineJerseyId(null)}
                                    title="Cancelar"
                                    className="rounded border border-slate-200 bg-white p-1 text-slate-500 hover:bg-slate-100"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                                {inlineJerseyConflict && (
                                  <div className="text-[11px] font-medium text-red-700">
                                    Já em uso por {inlineJerseyConflict.name} ({effectiveCategory})
                                  </div>
                                )}
                              </div>
                            ) : readOnly ? (
                              evalResult.jerseyOk ? (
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
                              )
                            ) : (
                              <button
                                type="button"
                                onClick={() => startInlineJerseyEdit(student)}
                                title="Clique para alterar o número da camisa rapidamente"
                                className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-xs transition-colors ${
                                  evalResult.jerseyOk
                                    ? 'border-slate-200 bg-slate-50 font-semibold text-slate-900 hover:border-slate-300 hover:bg-slate-100'
                                    : 'border-red-200 bg-red-50/70 font-medium text-red-700 hover:bg-red-100'
                                }`}
                              >
                                <span className="tabular-nums">
                                  {evalResult.jerseyOk
                                    ? `Nº ${String(student.jerseyNumber).padStart(2, '0')}`
                                    : 'Sem número'}
                                </span>
                                {evalResult.jerseyOk && student.jerseyOrigin && (
                                  <span className="font-normal text-slate-500">
                                    · {student.jerseyOrigin}
                                  </span>
                                )}
                              </button>
                            )}
                          </td>

                          {/* Exames + RG */}
                          <td className="px-4 py-3.5">
                            {evalResult.docsOk ? (
                              <div className="space-y-0.5">
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>3/3 obrigatórios</span>
                                </span>
                                {student.documents.laudo && (
                                  <div className="text-[11px] text-slate-500">
                                    + Laudo{' '}
                                    {laudoInfo.expiresAt
                                      ? `(até ${formatShortDayMonthBR(laudoInfo.expiresAt)})`
                                      : '(entregue)'}
                                  </div>
                                )}
                              </div>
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
                                  laudoInfo.state === 'expired' ? 'Laudo vencido' : null,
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

                          {/* Semáforo 3 cores */}
                          <td className="px-4 py-3.5">
                            {evalResult.trafficLight === 'green' ? (
                              <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 whitespace-nowrap">
                                <span className="h-2 w-2 rounded-full bg-emerald-600" />
                                <span>Verde · APTO</span>
                              </span>
                            ) : evalResult.trafficLight === 'yellow' ? (
                              <div className="inline-flex items-start gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs text-amber-900">
                                <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-amber-500" />
                                <span>
                                  <strong>Amarelo:</strong> Falta{' '}
                                  {evalResult.blockers.join(' · ')}
                                </span>
                              </div>
                            ) : (
                              <div className="inline-flex items-start gap-1.5 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs text-red-800">
                                <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                                <span>
                                  <strong>Vermelho:</strong>{' '}
                                  {evalResult.blockers.join(' · ')}
                                </span>
                              </div>
                            )}
                          </td>

                          {!readOnly && (
                            <td className="px-5 py-3.5 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openEditModal(student)}
                                title="Editar número, tamanho, categoria, observações e exames"
                                aria-label={`Editar registro de ${student.name} no campeonato`}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50"
                              >
                                <Pencil className="h-3.5 w-3.5 text-slate-500" />
                                <span>Editar</span>
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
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
        readOnly={readOnly}
        sectionTitlePrefix="3. "
        onMoveStudentCategory={onMoveStudentCategory}
        onNotify={onNotify}
      />

      {/* MODAL DE EDIÇÃO DO ATLETA NO CAMPEONATO (oculto no Modo Coordenação) */}
      {!readOnly && editingStudent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setEditingStudentId(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="champ-edit-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
          >
            {/* Cabeçalho do modal */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div>
                <h3
                  id="champ-edit-modal-title"
                  className="text-base font-semibold text-slate-900"
                >
                  Editar Atleta no Campeonato — {editingStudent.name}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Alterações nos exames médicos e documentos são sincronizadas automaticamente com o cadastro da Aba 1.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingStudentId(null)}
                aria-label="Fechar edição"
                className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveEditModal}
              className="flex-1 overflow-y-auto px-5 py-4 space-y-5"
            >
              {/* Bloco 1: Camisa, Categoria Inscrita, Tamanho e Observações */}
              <div className="space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Dados de Camisa &amp; Inscrição
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-4">
                    <label className="block text-xs font-medium text-slate-700">
                      Categoria Inscrita
                    </label>
                    <select
                      value={editCategory}
                      onChange={(e) =>
                        setEditCategory(e.target.value as StudentCategory)
                      }
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-[#b91c1c] focus:outline-none focus:ring-1 focus:ring-[#b91c1c]"
                    >
                      {STUDENT_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700">
                      Nº Camisa
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={editJerseyNumber}
                      onChange={(e) => setEditJerseyNumber(e.target.value)}
                      placeholder="1–99"
                      className={`mt-1 w-full rounded-md border px-2.5 py-2 text-sm tabular-nums focus:outline-none focus:ring-1 ${
                        editJerseyConflict
                          ? 'border-red-500 bg-red-50 text-red-900 focus:border-red-600 focus:ring-red-600'
                          : 'border-slate-300 bg-white text-slate-900 focus:border-[#b91c1c] focus:ring-[#b91c1c]'
                      }`}
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-xs font-medium text-slate-700">
                      Origem
                    </label>
                    <select
                      value={editJerseyOrigin}
                      onChange={(e) =>
                        setEditJerseyOrigin(e.target.value as JerseyOrigin)
                      }
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-[#b91c1c] focus:outline-none focus:ring-1 focus:ring-[#b91c1c]"
                    >
                      {JERSEY_ORIGINS.map((orig) => (
                        <option key={orig} value={orig}>
                          {orig}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-xs font-medium text-slate-700">
                      Tamanho da Camisa
                    </label>
                    <select
                      value={editJerseySize}
                      onChange={(e) =>
                        setEditJerseySize(e.target.value as UniformSize | '')
                      }
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-[#b91c1c] focus:outline-none focus:ring-1 focus:ring-[#b91c1c]"
                    >
                      <option value="">Não informado</option>
                      {UNIFORM_SIZES.map((sz) => (
                        <option key={sz} value={sz}>
                          {sz}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {editJerseyConflict && (
                  <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                    <span>
                      <strong>Número em uso na {editCategory}:</strong> a camisa{' '}
                      <strong className="tabular-nums">Nº {editJerseyNumber}</strong> já pertence a{' '}
                      <strong>{editJerseyConflict.name}</strong>.
                    </span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Observações do Campeonato
                  </label>
                  <input
                    type="text"
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Ex.: Camisa reserva, aguardando retorno médico, joga Sub acima..."
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#b91c1c] focus:outline-none focus:ring-1 focus:ring-[#b91c1c]"
                  />
                </div>
              </div>

              {/* Bloco 2: Checklist Editável de Exames & Documentos */}
              <div className="space-y-3 border-t border-slate-100 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <FileHeart className="h-3.5 w-3.5 text-[#b91c1c]" />
                    <span>Exames &amp; Documentos Exigidos no Campeonato</span>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    Sincronizado com a Aba 1
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {/* Eletrocardiograma (ECG) */}
                  <label className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-[#f8fafc] px-3 py-2.5 text-sm cursor-pointer hover:bg-slate-50">
                    <span className="flex items-center gap-2.5 font-medium text-slate-800">
                      <input
                        type="checkbox"
                        checked={editDocs.eletrocardiograma}
                        onChange={() =>
                          setEditDocs((d) => ({
                            ...d,
                            eletrocardiograma: !d.eletrocardiograma,
                          }))
                        }
                        className="h-4 w-4 rounded accent-[#b91c1c]"
                      />
                      <span>Eletrocardiograma (ECG)</span>
                    </span>
                    <span
                      className={`text-[11px] font-semibold ${
                        editDocs.eletrocardiograma ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {editDocs.eletrocardiograma ? 'Entregue' : 'Pendente'}
                    </span>
                  </label>

                  {/* RG do Aluno */}
                  <label className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-[#f8fafc] px-3 py-2.5 text-sm cursor-pointer hover:bg-slate-50">
                    <span className="flex items-center gap-2.5 font-medium text-slate-800">
                      <input
                        type="checkbox"
                        checked={editDocs.rgAluno}
                        onChange={() =>
                          setEditDocs((d) => ({ ...d, rgAluno: !d.rgAluno }))
                        }
                        className="h-4 w-4 rounded accent-[#b91c1c]"
                      />
                      <span>RG do Aluno</span>
                    </span>
                    <span
                      className={`text-[11px] font-semibold ${
                        editDocs.rgAluno ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {editDocs.rgAluno ? 'Entregue' : 'Pendente'}
                    </span>
                  </label>

                  {/* Atestado Médico + Data de Emissão */}
                  <div className="rounded-md border border-slate-200 bg-[#f8fafc] px-3 py-2.5 space-y-2">
                    <label className="flex items-center justify-between gap-2 text-sm cursor-pointer">
                      <span className="flex items-center gap-2.5 font-medium text-slate-800">
                        <input
                          type="checkbox"
                          checked={editDocs.atestadoMedico}
                          onChange={() => handleToggleEditValidityDoc('atestadoMedico')}
                          className="h-4 w-4 rounded accent-[#b91c1c]"
                        />
                        <span>Atestado Médico</span>
                      </span>
                      {editPreviewEval && (
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                            editPreviewEval.atestadoInfo.state === 'valid'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : editPreviewEval.atestadoInfo.state === 'expiring'
                                ? 'border-amber-300 bg-amber-50 text-amber-800'
                                : editPreviewEval.atestadoInfo.state === 'expired'
                                  ? 'border-red-300 bg-red-50 text-red-800'
                                  : 'border-slate-200 bg-white text-slate-600'
                          }`}
                        >
                          {editPreviewEval.atestadoInfo.badgeLabel}
                        </span>
                      )}
                    </label>
                    {editDocs.atestadoMedico && (
                      <div className="flex items-center justify-between gap-2 pl-6">
                        <span className="text-[11px] text-slate-500">Emissão:</span>
                        <input
                          type="date"
                          value={editIssuedDates.atestadoMedico}
                          onChange={(e) =>
                            setEditIssuedDates((prev) => ({
                              ...prev,
                              atestadoMedico: e.target.value,
                            }))
                          }
                          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs tabular-nums text-slate-800 focus:border-[#b91c1c] focus:outline-none"
                        />
                      </div>
                    )}
                  </div>

                  {/* Laudo Cardiológico + Data de Emissão */}
                  <div className="rounded-md border border-slate-200 bg-[#f8fafc] px-3 py-2.5 space-y-2">
                    <label className="flex items-center justify-between gap-2 text-sm cursor-pointer">
                      <span className="flex items-center gap-2.5 font-medium text-slate-800">
                        <input
                          type="checkbox"
                          checked={editDocs.laudo}
                          onChange={() => handleToggleEditValidityDoc('laudo')}
                          className="h-4 w-4 rounded accent-[#b91c1c]"
                        />
                        <span>Laudo Cardiológico</span>
                      </span>
                      {editPreviewEval && (
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                            editPreviewEval.laudoInfo.state === 'valid'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : editPreviewEval.laudoInfo.state === 'expiring'
                                ? 'border-amber-300 bg-amber-50 text-amber-800'
                                : editPreviewEval.laudoInfo.state === 'expired'
                                  ? 'border-red-300 bg-red-50 text-red-800'
                                  : 'border-slate-200 bg-white text-slate-600'
                          }`}
                        >
                          {editDocs.laudo
                            ? editPreviewEval.laudoInfo.badgeLabel
                            : 'Opcional / N/A'}
                        </span>
                      )}
                    </label>
                    {editDocs.laudo && (
                      <div className="flex items-center justify-between gap-2 pl-6">
                        <span className="text-[11px] text-slate-500">Emissão:</span>
                        <input
                          type="date"
                          value={editIssuedDates.laudo}
                          onChange={(e) =>
                            setEditIssuedDates((prev) => ({
                              ...prev,
                              laudo: e.target.value,
                            }))
                          }
                          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs tabular-nums text-slate-800 focus:border-[#b91c1c] focus:outline-none"
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Bloco 3: Requisitos Administrativos + Prévia do Semáforo */}
              <div className="space-y-3 border-t border-slate-100 pt-4">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <label className="flex items-center gap-2.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 cursor-pointer hover:bg-slate-50">
                    <input
                      type="checkbox"
                      checked={editUniformUpdated}
                      onChange={(e) => setEditUniformUpdated(e.target.checked)}
                      className="h-4 w-4 rounded accent-[#b91c1c]"
                    />
                    <span>Uniforme Atualizado</span>
                  </label>
                  <label className="flex items-center gap-2.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 cursor-pointer hover:bg-slate-50">
                    <input
                      type="checkbox"
                      checked={editRegisteredOnSite}
                      onChange={(e) => setEditRegisteredOnSite(e.target.checked)}
                      className="h-4 w-4 rounded accent-[#b91c1c]"
                    />
                    <span>Inscrito no Site da Competição</span>
                  </label>
                </div>

                {editPreviewEval && (
                  <div
                    className={`flex items-center gap-2 rounded-md border px-3.5 py-2.5 text-xs font-medium ${
                      editPreviewEval.evalResult.trafficLight === 'green'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : editPreviewEval.evalResult.trafficLight === 'yellow'
                          ? 'border-amber-300 bg-amber-50 text-amber-900'
                          : 'border-red-200 bg-red-50 text-red-900'
                    }`}
                  >
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                        editPreviewEval.evalResult.trafficLight === 'green'
                          ? 'bg-emerald-600'
                          : editPreviewEval.evalResult.trafficLight === 'yellow'
                            ? 'bg-amber-500'
                            : 'bg-red-600'
                      }`}
                    />
                    <span>
                      <strong>Semáforo previsto:</strong>{' '}
                      {editPreviewEval.evalResult.trafficLight === 'green'
                        ? 'Verde — Liberado (APTO PARA JOGAR)'
                        : editPreviewEval.evalResult.trafficLight === 'yellow'
                          ? `Amarelo — Falta ${editPreviewEval.evalResult.blockers.join(', ')}`
                          : `Vermelho — Bloqueado (${editPreviewEval.evalResult.blockers.join(', ')})`}
                    </span>
                  </div>
                )}
              </div>

              {/* Rodapé */}
              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setEditingStudentId(null)}
                  className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={Boolean(editJerseyConflict)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#b91c1c] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#991b1b] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Salvar Alterações</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
