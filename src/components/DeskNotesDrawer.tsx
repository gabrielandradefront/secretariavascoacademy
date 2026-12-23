import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { DeskNote, DeskNotePriority } from '../types/academy';

interface NoteFormPayload {
  title: string;
  details?: string;
  priority: DeskNotePriority;
}

interface DeskNotesDrawerProps {
  notes: DeskNote[];
  readOnly: boolean;
  onAddNote: (input: NoteFormPayload) => void;
  onUpdateNote: (id: string, input: NoteFormPayload) => void;
  onToggleNote: (id: string) => void;
  onDeleteNote: (id: string) => void;
  onClearDone: () => void;
}

const PRIORITY_ORDER: Record<DeskNotePriority, number> = {
  alta: 0,
  media: 1,
  baixa: 2,
};

const PRIORITY_META: Record<
  DeskNotePriority,
  {
    label: string;
    badgeClass: string;
    dotClass: string;
    accentBorder: string;
    activeBtnClass: string;
  }
> = {
  alta: {
    label: 'Alta',
    badgeClass: 'border-red-200 bg-red-50 text-[#C8102E]',
    dotClass: 'bg-[#C8102E]',
    accentBorder: 'border-l-[#C8102E]',
    activeBtnClass: 'border-[#C8102E] bg-red-50 text-[#C8102E] ring-1 ring-[#C8102E]/20',
  },
  media: {
    label: 'Média',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
    dotClass: 'bg-amber-500',
    accentBorder: 'border-l-amber-400',
    activeBtnClass: 'border-amber-400 bg-amber-50 text-amber-900 ring-1 ring-amber-400/25',
  },
  baixa: {
    label: 'Baixa',
    badgeClass: 'border-slate-200 bg-slate-100 text-slate-600',
    dotClass: 'bg-sky-500',
    accentBorder: 'border-l-sky-400',
    activeBtnClass: 'border-sky-300 bg-sky-50 text-sky-900 ring-1 ring-sky-300/30',
  },
};

function NeuralBrainIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Conexões neuronais sutis dentro do cérebro */}
      <path
        d="M14 14.5 L18 19 L14.5 24.5 M26 14.5 L22 19 L25.5 24.5 M18 19 L22 19 M16 11.5 L20 14.5 L24 11.5 M16.5 28 L20 25 L23.5 28"
        stroke="rgba(255,255,255,0.28)"
        strokeWidth="0.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Contorno minimalista dos dois hemisférios */}
      <path
        d="M19.5 10.2C18.3 8.9 15.8 8.8 14.3 10.3C12.3 10.4 10.8 12.1 10.8 14.2C9.2 15.1 8.5 17.1 9.1 18.9C8.2 20.6 8.8 22.9 10.4 24.1C10.5 26.2 12.1 27.9 14.1 28.2C15.1 30.1 17.7 30.6 19.5 29.2V10.2Z"
        stroke="#FFFFFF"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M20.5 10.2C21.7 8.9 24.2 8.8 25.7 10.3C27.7 10.4 29.2 12.1 29.2 14.2C30.8 15.1 31.5 17.1 30.9 18.9C31.8 20.6 31.2 22.9 29.6 24.1C29.5 26.2 27.9 27.9 25.9 28.2C24.9 30.1 22.3 30.6 20.5 29.2V10.2Z"
        stroke="#FFFFFF"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Neurônios / sinapses disparando alternadamente */}
      <circle
        cx="14"
        cy="14.5"
        r="2.4"
        fill="none"
        stroke="#FF4D6A"
        strokeWidth="0.9"
        className="synapse-ring"
        style={{ animationDelay: '0s' }}
      />
      <circle
        cx="14"
        cy="14.5"
        r="1.5"
        fill="#FF4D6A"
        className="synapse-node"
        style={{ animationDelay: '0s' }}
      />

      <circle
        cx="26"
        cy="14.5"
        r="2.4"
        fill="none"
        stroke="#FCD34D"
        strokeWidth="0.9"
        className="synapse-ring"
        style={{ animationDelay: '1.1s' }}
      />
      <circle
        cx="26"
        cy="14.5"
        r="1.5"
        fill="#FCD34D"
        className="synapse-node"
        style={{ animationDelay: '1.1s' }}
      />

      <circle
        cx="18"
        cy="19"
        r="1.3"
        fill="#FFFFFF"
        className="synapse-node"
        style={{ animationDelay: '0.55s' }}
      />
      <circle
        cx="22"
        cy="19"
        r="1.3"
        fill="#FF4D6A"
        className="synapse-node"
        style={{ animationDelay: '2.0s' }}
      />

      <circle
        cx="14.5"
        cy="24.5"
        r="2.2"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="0.85"
        className="synapse-ring"
        style={{ animationDelay: '1.65s' }}
      />
      <circle
        cx="14.5"
        cy="24.5"
        r="1.4"
        fill="#FFFFFF"
        className="synapse-node"
        style={{ animationDelay: '1.65s' }}
      />

      <circle
        cx="25.5"
        cy="24.5"
        r="2.2"
        fill="none"
        stroke="#FF4D6A"
        strokeWidth="0.85"
        className="synapse-ring"
        style={{ animationDelay: '2.45s' }}
      />
      <circle
        cx="25.5"
        cy="24.5"
        r="1.4"
        fill="#FF4D6A"
        className="synapse-node"
        style={{ animationDelay: '2.45s' }}
      />

      {/* Micro faíscas externas */}
      <circle
        cx="7.5"
        cy="11.5"
        r="1"
        fill="#FCD34D"
        className="synapse-node"
        style={{ animationDelay: '0.8s' }}
      />
      <circle
        cx="32.5"
        cy="11.5"
        r="1"
        fill="#FF4D6A"
        className="synapse-node"
        style={{ animationDelay: '2.2s' }}
      />
    </svg>
  );
}

function getNoteDisplayTitle(note: DeskNote): string {
  return (note.title || note.text || '').trim() || 'Nota sem título';
}

function getNotePriority(note: DeskNote): DeskNotePriority {
  if (note.priority === 'alta' || note.priority === 'media' || note.priority === 'baixa') {
    return note.priority;
  }
  return 'media';
}

export function DeskNotesDrawer({
  notes,
  readOnly,
  onAddNote,
  onUpdateNote,
  onToggleNote,
  onDeleteNote,
  onClearDone,
}: DeskNotesDrawerProps) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [priority, setPriority] = useState<DeskNotePriority>('media');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [priorityFilter, setPriorityFilter] = useState<'all' | DeskNotePriority>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [showCompleted, setShowCompleted] = useState(false);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editingId) {
          setEditingId(null);
          setTitle('');
          setDetails('');
          setPriority('media');
        } else {
          setOpen(false);
        }
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, editingId]);

  const activeNotes = useMemo(() => notes.filter((n) => !n.done), [notes]);
  const doneNotes = useMemo(() => notes.filter((n) => n.done), [notes]);

  const hasHighPending = useMemo(
    () => activeNotes.some((n) => getNotePriority(n) === 'alta'),
    [activeNotes],
  );
  const hasMediumPending = useMemo(
    () => activeNotes.some((n) => getNotePriority(n) === 'media'),
    [activeNotes],
  );

  const activeCountByPriority = useMemo(() => {
    const counts: Record<DeskNotePriority, number> = { alta: 0, media: 0, baixa: 0 };
    for (const n of activeNotes) {
      counts[getNotePriority(n)] += 1;
    }
    return counts;
  }, [activeNotes]);

  const sortedActiveNotes = useMemo(() => {
    return activeNotes
      .filter((n) =>
        priorityFilter === 'all' ? true : getNotePriority(n) === priorityFilter,
      )
      .sort((a, b) => {
        const diff =
          PRIORITY_ORDER[getNotePriority(a)] - PRIORITY_ORDER[getNotePriority(b)];
        if (diff !== 0) return diff;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
  }, [activeNotes, priorityFilter]);

  const filteredDoneNotes = useMemo(() => {
    return doneNotes
      .filter((n) =>
        priorityFilter === 'all' ? true : getNotePriority(n) === priorityFilter,
      )
      .sort((a, b) =>
        (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''),
      );
  }, [doneNotes, priorityFilter]);

  const resetForm = () => {
    setTitle('');
    setDetails('');
    setPriority('media');
    setEditingId(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return;

    const payload: NoteFormPayload = {
      title: trimmedTitle,
      details: details.trim() || undefined,
      priority,
    };

    if (editingId) {
      onUpdateNote(editingId, payload);
    } else {
      onAddNote(payload);
    }

    resetForm();
  };

  const handleStartEdit = (note: DeskNote) => {
    if (readOnly) return;
    setEditingId(note.id);
    setTitle(getNoteDisplayTitle(note));
    setDetails(note.details || '');
    setPriority(getNotePriority(note));
    window.setTimeout(() => {
      titleInputRef.current?.focus();
    }, 40);
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const badgeColorClass = hasHighPending
    ? 'bg-[#C8102E] text-white'
    : hasMediumPending
      ? 'bg-amber-500 text-white'
      : 'bg-slate-600 text-white';

  const renderNoteCard = (note: DeskNote) => {
    const notePriority = getNotePriority(note);
    const meta = PRIORITY_META[notePriority];
    const displayTitle = getNoteDisplayTitle(note);
    const hasDetails = Boolean(note.details && note.details.trim());
    const isExpanded = Boolean(expandedIds[note.id]);
    const isBeingEdited = editingId === note.id;

    return (
      <article
        key={note.id}
        className={`rounded-lg border border-l-[3px] bg-white transition-all ${meta.accentBorder} ${
          isBeingEdited
            ? 'border-[#C8102E]/40 ring-1 ring-[#C8102E]/20'
            : 'border-slate-200 hover:border-slate-300'
        } ${note.done ? 'opacity-70' : ''}`}
      >
        <div className="flex items-start gap-2.5 px-3 py-2.5">
          <button
            type="button"
            disabled={readOnly}
            onClick={() => onToggleNote(note.id)}
            aria-label={note.done ? 'Marcar como pendente' : 'Marcar como concluída'}
            title={note.done ? 'Reabrir nota' : 'Concluir nota'}
            className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
              note.done
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-slate-300 bg-white hover:border-emerald-500'
            }`}
          >
            {note.done && <Check className="h-3 w-3" />}
          </button>

          <button
            type="button"
            onClick={() => hasDetails && toggleExpand(note.id)}
            className={`min-w-0 flex-1 text-left ${hasDetails ? 'cursor-pointer' : 'cursor-default'}`}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`text-sm font-semibold leading-snug break-words ${
                  note.done ? 'text-slate-400 line-through' : 'text-slate-900'
                }`}
              >
                {displayTitle}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide leading-none ${meta.badgeClass}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                {meta.label}
              </span>
            </div>

            {!hasDetails && (
              <span className="mt-1 block text-[11px] text-slate-400 tabular-nums">
                {new Date(note.createdAt).toLocaleDateString('pt-BR')} ·{' '}
                {new Date(note.createdAt).toLocaleTimeString('pt-BR', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            )}
          </button>

          <div className="flex shrink-0 items-center gap-0.5">
            {hasDetails && (
              <button
                type="button"
                onClick={() => toggleExpand(note.id)}
                aria-expanded={isExpanded}
                aria-label={isExpanded ? 'Recolher detalhes' : 'Expandir detalhes'}
                title={isExpanded ? 'Recolher detalhes' : 'Ver detalhes'}
                className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              >
                {isExpanded ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            )}

            {!readOnly && (
              <>
                <button
                  type="button"
                  onClick={() => handleStartEdit(note)}
                  aria-label="Editar nota"
                  title="Editar nota"
                  className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-800"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (editingId === note.id) resetForm();
                    onDeleteNote(note.id);
                  }}
                  aria-label="Excluir nota"
                  title="Excluir nota"
                  className="rounded p-1 text-slate-400 transition-colors hover:bg-red-50 hover:text-[#C8102E]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
        </div>

        {hasDetails && isExpanded && (
          <div className="border-t border-slate-100 bg-slate-50/70 px-3 py-2.5 pl-10">
            <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
              {note.details}
            </p>
            <span className="mt-1.5 block text-[11px] text-slate-400 tabular-nums">
              Criada em {new Date(note.createdAt).toLocaleDateString('pt-BR')} às{' '}
              {new Date(note.createdAt).toLocaleTimeString('pt-BR', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          </div>
        )}
      </article>
    );
  };

  return (
    <>
      {/* Botão flutuante com ícone de cérebro e sinapses animadas */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={`Notas Rápidas (${activeNotes.length} pendente${activeNotes.length === 1 ? '' : 's'})`}
        aria-label="Abrir Notas Rápidas"
        className="brain-fab-aura fixed right-5 bottom-5 z-50 flex h-14 w-14 items-center justify-center rounded-full border border-white/15 bg-[#0F172A] text-white transition-transform duration-150 hover:scale-105 hover:border-[#C8102E]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8102E] focus-visible:ring-offset-2"
      >
        <NeuralBrainIcon className="h-9 w-9" />
        {activeNotes.length > 0 && (
          <span
            className={`absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-bold tabular-nums ring-2 ring-white ${badgeColorClass}`}
          >
            {activeNotes.length}
          </span>
        )}
      </button>

      {/* Overlay + Gaveta lateral */}
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px] transition-opacity"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />

          <aside
            aria-label="Notas Rápidas"
            className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-[#F8FAFC] shadow-2xl"
          >
            {/* Cabeçalho */}
            <div className="border-b border-slate-800 bg-[#0F172A] text-white">
              <div className="h-[3px] w-full bg-[#C8102E]" />
              <div className="flex items-center justify-between px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/5 ring-1 ring-white/10">
                    <NeuralBrainIcon className="h-7 w-7" />
                  </div>
                  <div>
                    <h2 className="text-base font-semibold leading-tight">
                      Notas Rápidas
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-300 tabular-nums">
                      {activeNotes.length} pendente(s) · {doneNotes.length} concluída(s)
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Fechar notas rápidas"
                  className="rounded-md p-1.5 text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Formulário de criação / edição */}
            {!readOnly && (
              <form
                onSubmit={handleSubmit}
                className="space-y-2.5 border-b border-slate-200 bg-white p-4"
              >
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="desk-note-title-input"
                    className="text-xs font-semibold text-slate-700"
                  >
                    {editingId ? 'Editando nota' : 'Nova nota rápida'}
                  </label>
                  {editingId && (
                    <button
                      type="button"
                      onClick={resetForm}
                      className="text-[11px] font-medium text-slate-500 hover:text-slate-800"
                    >
                      Cancelar edição
                    </button>
                  )}
                </div>

                <input
                  ref={titleInputRef}
                  id="desk-note-title-input"
                  type="text"
                  required
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Título curto (ex.: Confirmar ônibus campeonato)"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
                />

                <textarea
                  rows={2}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="Detalhes, contatos, prazos ou passo a passo (opcional)..."
                  className="w-full resize-y rounded-lg border border-slate-300 bg-slate-50/70 px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#C8102E] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <div
                    className="flex items-center gap-1.5"
                    role="group"
                    aria-label="Nível de prioridade"
                  >
                    {(['alta', 'media', 'baixa'] as const).map((level) => {
                      const meta = PRIORITY_META[level];
                      const active = priority === level;
                      return (
                        <button
                          key={level}
                          type="button"
                          onClick={() => setPriority(level)}
                          aria-pressed={active}
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-all ${
                            active
                              ? meta.activeBtnClass
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                          <span>{meta.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#C8102E] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#A50D25] whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{editingId ? 'Atualizar' : 'Salvar'}</span>
                  </button>
                </div>
              </form>
            )}

            {/* Filtros de prioridade */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5">
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5">
                {(
                  [
                    { id: 'all', label: 'Todas', count: activeNotes.length },
                    { id: 'alta', label: 'Alta', count: activeCountByPriority.alta },
                    { id: 'media', label: 'Média', count: activeCountByPriority.media },
                    { id: 'baixa', label: 'Baixa', count: activeCountByPriority.baixa },
                  ] as const
                ).map((item) => {
                  const active = priorityFilter === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setPriorityFilter(item.id)}
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span>{item.label}</span>
                      {item.count > 0 && (
                        <span
                          className={`text-[10px] font-semibold tabular-nums ${
                            item.id === 'alta'
                              ? 'text-[#C8102E]'
                              : active
                                ? 'text-slate-600'
                                : 'text-slate-400'
                          }`}
                        >
                          {item.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {doneNotes.length > 0 && !readOnly && (
                <button
                  type="button"
                  onClick={onClearDone}
                  className="text-[11px] font-medium text-slate-500 transition-colors hover:text-[#C8102E] whitespace-nowrap"
                >
                  Limpar concluídas
                </button>
              )}
            </div>

            {/* Lista de notas ordenada por prioridade */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {sortedActiveNotes.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 bg-white px-4 py-8 text-center">
                  <p className="text-sm font-medium text-slate-600">
                    Nenhuma nota pendente
                    {priorityFilter !== 'all'
                      ? ` com prioridade ${PRIORITY_META[priorityFilter].label}`
                      : ''}
                    .
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Use o formulário acima para registrar lembretes rápidos do balcão.
                  </p>
                </div>
              ) : (
                sortedActiveNotes.map(renderNoteCard)
              )}

              {/* Notas concluídas recolhíveis ao final */}
              {filteredDoneNotes.length > 0 && (
                <div className="pt-3">
                  <button
                    type="button"
                    onClick={() => setShowCompleted((v) => !v)}
                    aria-expanded={showCompleted}
                    className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-100/80 px-3 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100"
                  >
                    <span>Concluídas ({filteredDoneNotes.length})</span>
                    {showCompleted ? (
                      <ChevronUp className="h-3.5 w-3.5 text-slate-500" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                    )}
                  </button>

                  {showCompleted && (
                    <div className="mt-2 space-y-2">
                      {filteredDoneNotes.map(renderNoteCard)}
                    </div>
                  )}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
