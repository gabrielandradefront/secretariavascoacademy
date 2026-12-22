import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Copy,
  Search,
  Users,
} from 'lucide-react';
import { Student, StudentCategory } from '../types/academy';
import { getReferenceYear, getSubTransitions } from '../utils/category';
import { buildTransitionCopyText, copyToClipboard } from '../utils/templates';

interface SubTransitionRadarProps {
  students: Student[];
  readOnly?: boolean;
  sectionTitlePrefix?: string;
  onMoveStudentCategory?: (studentId: string, newCategory: StudentCategory) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function SubTransitionRadar({
  students,
  readOnly = false,
  sectionTitlePrefix = '',
  onMoveStudentCategory,
  onNotify,
}: SubTransitionRadarProps) {
  const refYear = getReferenceYear();
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const transitions = useMemo(
    () => getSubTransitions(students, refYear),
    [students, refYear],
  );

  const filteredTransitions = useMemo(() => {
    const q = normalizeSearch(searchQuery);
    if (!q) return transitions;
    return transitions.filter((t) => {
      const hay = normalizeSearch(
        `${t.student.name} ${t.birthYear} ${t.currentCategory} ${t.nextCategory}`,
      );
      return hay.includes(q);
    });
  }, [transitions, searchQuery]);

  const handleCopyTransitions = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const listToCopy = filteredTransitions.length > 0 ? filteredTransitions : transitions;
    const text = buildTransitionCopyText(listToCopy, refYear + 1);
    if (!text) {
      onNotify('info', 'Nenhum atleta em transição de categoria para copiar.');
      return;
    }
    const ok = await copyToClipboard(text);
    if (ok) {
      onNotify('success', `Radar de transição de Sub (${refYear + 1}) copiado.`);
    }
  };

  const canAct = !readOnly && Boolean(onMoveStudentCategory);

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      {/* Cabeçalho clicável retrátil */}
      <div
        role="button"
        tabIndex={0}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setIsOpen((v) => !v);
          }
        }}
        className="flex cursor-pointer flex-wrap items-center justify-between gap-3 bg-slate-100/80 px-6 py-4 transition-colors hover:bg-slate-100"
      >
        <div className="flex items-center gap-3 min-w-0 border-l-4 border-[#0F172A] pl-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-2xs">
            <ArrowRightLeft className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg font-bold tracking-tight text-slate-900">
                {sectionTitlePrefix}Radar de Transição de Categoria (Sub) ({refYear} → {refYear + 1})
              </h2>
              <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-semibold tabular-nums text-slate-700">
                {transitions.length}{' '}
                {transitions.length === 1 ? 'atleta' : 'atletas'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Atletas ativos que mudam de categoria na virada de ano pelo ano de nascimento.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {transitions.length > 0 && (
            <button
              type="button"
              onClick={handleCopyTransitions}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 whitespace-nowrap"
            >
              <Copy className="h-3.5 w-3.5 text-slate-500" />
              <span>Copiar Radar</span>
            </button>
          )}
          <span
            aria-hidden="true"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500"
          >
            {isOpen ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </span>
        </div>
      </div>

      {isOpen && (
        <div className="border-t border-slate-200">
          {/* Barra de pesquisa inline */}
          <div className="border-b border-slate-200 bg-slate-50/80 px-5 py-3">
            <div className="relative max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por nome do atleta, ano de nascimento ou categoria (ex.: Sub 11)..."
                className="w-full rounded-md border border-slate-300 bg-white py-1.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
              />
            </div>
          </div>

          <div className="p-5">
            {transitions.length === 0 ? (
              <p className="text-sm text-slate-500">
                Nenhum aluno ativo cadastrado muda de categoria em {refYear + 1}.
              </p>
            ) : filteredTransitions.length === 0 ? (
              <p className="text-sm text-slate-500">
                Nenhum atleta encontrado para &quot;{searchQuery}&quot;.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                      <th className="py-2 pr-3">Aluno</th>
                      <th className="px-3 py-2">Ano Nasc.</th>
                      <th className="px-3 py-2">Transição</th>
                      {canAct && <th className="py-2 pl-3 text-right">Ação Rápida</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTransitions.map((t) => (
                      <tr key={t.student.id} className="hover:bg-slate-50/60">
                        <td className="py-2.5 pr-3 font-medium text-slate-900">
                          {t.student.name}
                        </td>
                        <td className="px-3 py-2.5 text-xs tabular-nums text-slate-500">
                          {t.birthYear}
                        </td>
                        <td className="px-3 py-2.5 text-xs font-semibold whitespace-nowrap">
                          <span className="text-slate-600">{t.currentCategory}</span>
                          <span className="mx-1.5 text-slate-400">→</span>
                          <span className="text-[#C8102E]">{t.nextCategory}</span>
                        </td>
                        {canAct && (
                          <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              {t.nextCategory !== 'Acima Sub 17' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onMoveStudentCategory?.(
                                      t.student.id,
                                      t.nextCategory as StudentCategory,
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-md border border-[#C8102E]/30 bg-red-50 px-2.5 py-1 text-xs font-medium text-[#C8102E] transition-colors hover:border-[#C8102E] hover:bg-[#C8102E] hover:text-white"
                                >
                                  <ArrowUpRight className="h-3.5 w-3.5" />
                                  <span>Mover p/ {t.nextCategory}</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  onMoveStudentCategory?.(t.student.id, 'Turma Mista')
                                }
                                title="Mover atleta para Turma Mista (horário flexível)"
                                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-100"
                              >
                                <Users className="h-3.5 w-3.5 text-slate-500" />
                                <span>Turma Mista</span>
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
