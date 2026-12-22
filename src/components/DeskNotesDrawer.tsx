import React, { useState } from 'react';
import { StickyNote, X, Plus, Trash2, Check } from 'lucide-react';
import { DeskNote } from '../types/academy';

interface DeskNotesDrawerProps {
  notes: DeskNote[];
  readOnly: boolean;
  onAddNote: (text: string) => void;
  onToggleNote: (id: string) => void;
  onDeleteNote: (id: string) => void;
  onClearDone: () => void;
}

export function DeskNotesDrawer({
  notes,
  readOnly,
  onAddNote,
  onToggleNote,
  onDeleteNote,
  onClearDone,
}: DeskNotesDrawerProps) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [filter, setFilter] = useState<'all' | 'open' | 'done'>('all');

  const openCount = notes.filter((n) => !n.done).length;
  const doneCount = notes.filter((n) => n.done).length;

  const filteredNotes = notes.filter((n) => {
    if (filter === 'open') return !n.done;
    if (filter === 'done') return n.done;
    return true;
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    const trimmed = text.trim();
    if (!trimmed) return;
    onAddNote(trimmed);
    setText('');
  };

  return (
    <>
      {/* Botão flutuante minimalista com margem inferior segura de 76px */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Recados do Balcão"
        aria-label="Recados do Balcão"
        className="fixed right-6 bottom-[76px] z-40 flex h-12 w-12 items-center justify-center rounded-xl border border-slate-700/80 bg-[#0F172A] text-white shadow-lg transition-all duration-150 hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8102E] focus-visible:ring-offset-2"
      >
        <StickyNote className="h-5 w-5 text-slate-200" />
        {openCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#C8102E] px-1 text-[11px] font-bold tabular-nums text-white ring-2 ring-white">
            {openCount}
          </span>
        )}
      </button>

      {/* Overlay + Gaveta lateral */}
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-950/35 transition-opacity"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />

          <aside
            aria-label="Notas Rápidas e Recados do Balcão"
            className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 bg-[#0F172A] px-5 py-4 text-white">
              <div>
                <h2 className="text-base font-semibold">Recados do Balcão</h2>
                <p className="mt-0.5 text-xs text-slate-300 tabular-nums">
                  {openCount} pendente(s) · {doneCount} concluído(s)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Fechar recados"
                className="rounded-md p-1.5 text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              className="border-b border-slate-200 bg-slate-50/80 p-4"
            >
              <label
                htmlFor="desk-note-input"
                className="block text-xs font-medium text-slate-600"
              >
                Nova pendência rápida do dia
              </label>
              <div className="mt-2 flex gap-2">
                <input
                  id="desk-note-input"
                  type="text"
                  disabled={readOnly}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={
                    readOnly
                      ? 'Modo Coordenação ativo (somente leitura)'
                      : 'Ex.: Pai do Lucas vai trazer RG amanhã às 18h...'
                  }
                  className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E] disabled:cursor-not-allowed disabled:bg-slate-100"
                />
                <button
                  type="submit"
                  disabled={readOnly}
                  className="inline-flex items-center gap-1 rounded-md bg-[#C8102E] px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#A50D25] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Plus className="h-4 w-4" />
                  <span>Salvar</span>
                </button>
              </div>
            </form>

            {/* Filtros */}
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5">
              <div className="flex items-center gap-1 rounded-md bg-slate-100 p-0.5">
                {(
                  [
                    { id: 'all', label: 'Todos' },
                    { id: 'open', label: 'Pendentes' },
                    { id: 'done', label: 'Concluídos' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFilter(item.id)}
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      filter === item.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {doneCount > 0 && !readOnly && (
                <button
                  type="button"
                  onClick={onClearDone}
                  className="text-xs font-medium text-slate-500 transition-colors hover:text-[#C8102E] whitespace-nowrap"
                >
                  Limpar concluídos
                </button>
              )}
            </div>

            {/* Lista de recados */}
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 px-4 py-2">
              {filteredNotes.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500">
                  Nenhum recado nesta visualização.
                </div>
              ) : (
                filteredNotes.map((note) => (
                  <div
                    key={note.id}
                    className="flex items-start gap-3 py-3"
                  >
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={() => onToggleNote(note.id)}
                      aria-label={
                        note.done ? 'Marcar como pendente' : 'Marcar como concluído'
                      }
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                        note.done
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-slate-300 bg-white hover:border-slate-400'
                      }`}
                    >
                      {note.done && <Check className="h-3.5 w-3.5" />}
                    </button>

                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm leading-snug ${
                          note.done
                            ? 'text-slate-400 line-through'
                            : 'text-slate-800'
                        }`}
                      >
                        {note.text}
                      </p>
                      <span className="mt-1 block text-xs text-slate-400 tabular-nums">
                        {new Date(note.createdAt).toLocaleDateString('pt-BR')} ·{' '}
                        {new Date(note.createdAt).toLocaleTimeString('pt-BR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => onDeleteNote(note.id)}
                        aria-label="Excluir recado"
                        className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
