import React, { useEffect, useMemo, useState } from 'react';
import {
  Copy,
  CheckCheck,
  Plus,
  Search,
  AlertTriangle,
  Trash2,
  PackageCheck,
  Shirt,
  X,
} from 'lucide-react';
import {
  AcademySettings,
  LOOSE_PIECES,
  LoosePieceType,
  PaymentStatus,
  STUDENT_CATEGORIES,
  Student,
  StudentCategory,
  UNIFORM_MODALITIES,
  UNIFORM_ORDER_STATUSES,
  UNIFORM_SIZES,
  UniformModality,
  UniformOrder,
  UniformOrderStatus,
  UniformPrefill,
  UniformSize,
  getStudentGroupLink,
} from '../types/academy';
import {
  buildThursdaySupplierText,
  copyToClipboard,
  formatUniformItemLabel,
  groupThursdayOrders,
  renderTemplate,
} from '../utils/templates';

interface TabUniformsProps {
  orders: UniformOrder[];
  students: Student[];
  settings: AcademySettings;
  prefill: UniformPrefill | null;
  readOnly: boolean;
  onClearPrefill: () => void;
  onAddOrder: (
    order: Omit<UniformOrder, 'id' | 'createdAt' | 'updatedAt' | 'status'>,
  ) => void;
  onUpdateOrderStatus: (id: string, status: UniformOrderStatus) => void;
  onTogglePaymentStatus: (id: string) => void;
  onDeleteOrder: (id: string) => void;
  onMarkThursdayBatchOrdered: () => number;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function TabUniforms({
  orders,
  students,
  settings,
  prefill,
  readOnly,
  onClearPrefill,
  onAddOrder,
  onUpdateOrderStatus,
  onTogglePaymentStatus,
  onDeleteOrder,
  onMarkThursdayBatchOrdered,
  onNotify,
}: TabUniformsProps) {
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [studentName, setStudentName] = useState('');
  const [category, setCategory] = useState<StudentCategory>('Sub 11');
  const [guardianName, setGuardianName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('Pago');
  const [modality, setModality] = useState<UniformModality>('Kit Linha');
  const [loosePiece, setLoosePiece] = useState<LoosePieceType>('Blusa');
  const [size, setSize] = useState<UniformSize>('10 Anos');
  const [shirtNumber, setShirtNumber] = useState<string>('');

  const [statusFilter, setStatusFilter] = useState<UniformOrderStatus | 'Todos'>('Todos');
  const [paymentFilter, setPaymentFilter] = useState<PaymentStatus | 'Todos'>('Todos');
  const [search, setSearch] = useState('');
  const [confirmBatchMove, setConfirmBatchMove] = useState(false);

  // Preenche formulário quando vem do atalho da Aba 1
  useEffect(() => {
    if (!prefill) return;
    setSelectedStudentId(prefill.studentId);
    setStudentName(prefill.studentName);
    setCategory(prefill.category);
    setGuardianName(prefill.guardianName);
    setWhatsapp(prefill.whatsapp);
    setModality('Kit Linha');
    setShirtNumber('');
  }, [prefill]);

  const requiresShirtNumber = modality === 'Kit Jogo' || modality === 'Goleiro';

  // Validação em tempo real contra duplicidade de número na mesma categoria
  const duplicateOwner = useMemo(() => {
    if (!requiresShirtNumber) return null;
    const parsedNum = Number(shirtNumber);
    if (!Number.isInteger(parsedNum) || parsedNum <= 0) return null;

    const matchStudent = students.find(
      (s) =>
        s.category === category &&
        s.jerseyNumber === parsedNum &&
        s.id !== selectedStudentId &&
        s.name.toLowerCase() !== studentName.trim().toLowerCase(),
    );
    if (matchStudent) return matchStudent.name;

    const matchOrder = orders.find(
      (o) =>
        o.category === category &&
        (o.modality === 'Kit Jogo' || o.modality === 'Goleiro') &&
        o.shirtNumber === parsedNum &&
        o.studentId !== selectedStudentId &&
        o.studentName.toLowerCase() !== studentName.trim().toLowerCase(),
    );
    return matchOrder ? matchOrder.studentName : null;
  }, [requiresShirtNumber, shirtNumber, category, students, orders, selectedStudentId, studentName]);

  const handleSelectExistingStudent = (id: string) => {
    setSelectedStudentId(id);
    if (!id) return;
    const found = students.find((s) => s.id === id);
    if (found) {
      setStudentName(found.name);
      setCategory(found.category);
      setGuardianName(found.guardianName);
      setWhatsapp(found.whatsapp);
      if (found.jerseyNumber) {
        setShirtNumber(String(found.jerseyNumber));
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    if (!studentName.trim()) {
      onNotify('error', 'Informe o nome do aluno.');
      return;
    }

    let parsedNumber: number | null = null;
    if (requiresShirtNumber) {
      parsedNumber = Number(shirtNumber);
      if (!Number.isInteger(parsedNumber) || parsedNumber <= 0 || parsedNumber > 99) {
        onNotify('error', 'Informe um número de camisa válido (1 a 99) para Kit Jogo ou Goleiro.');
        return;
      }
      if (duplicateOwner) {
        onNotify(
          'error',
          `Número ${parsedNumber} já está em uso por ${duplicateOwner} na categoria ${category}.`,
        );
        return;
      }
    }

    onAddOrder({
      studentId: selectedStudentId || undefined,
      studentName: studentName.trim(),
      category,
      guardianName: guardianName.trim() || 'Responsável',
      whatsapp: whatsapp.trim(),
      paymentStatus,
      modality,
      loosePiece: modality === 'Peça Avulsa' ? loosePiece : undefined,
      size,
      shirtNumber: parsedNumber,
    });

    setSelectedStudentId('');
    setStudentName('');
    setGuardianName('');
    setWhatsapp('');
    setShirtNumber('');
    setModality('Kit Linha');
    onClearPrefill();
    onNotify('success', 'Pedido adicionado à Fila Quinta com sucesso.');
  };

  const thursdayGroups = useMemo(() => groupThursdayOrders(orders), [orders]);
  const thursdayCount = useMemo(
    () => orders.filter((o) => o.status === 'Fila Quinta').length,
    [orders],
  );
  const arrivedCount = useMemo(
    () => orders.filter((o) => o.status === 'Chegou').length,
    [orders],
  );

  const handleCopySupplierList = async () => {
    const text = buildThursdaySupplierText(orders);
    if (!text) {
      onNotify('info', 'Não há itens na Fila Quinta para copiar.');
      return;
    }
    const ok = await copyToClipboard(text);
    if (ok) {
      onNotify('success', 'Lista agrupada da quinta-feira copiada para o fornecedor.');
    }
  };

  const handleConfirmBatchOrdered = () => {
    const moved = onMarkThursdayBatchOrdered();
    setConfirmBatchMove(false);
    if (moved > 0) {
      onNotify('success', `${moved} pedido(s) movidos para "Pedido Feito".`);
    }
  };

  const handleCopyArrivalMessage = async (order: UniformOrder) => {
    const groupLink = getStudentGroupLink(settings, order.category);
    const message = renderTemplate(settings.templates.uniformArrived, {
      ALUNO: order.studentName,
      RESPONSAVEL: order.guardianName,
      CATEGORIA: order.category,
      ITEM: formatUniformItemLabel(order),
      TAMANHO: order.size,
      LINK_GRUPO: groupLink,
    });
    const ok = await copyToClipboard(message);
    if (ok) {
      onNotify('success', `Aviso de chegada para ${order.studentName} copiado para colar no WhatsApp.`);
    }
  };

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'Todos' && o.status !== statusFilter) return false;
      if (paymentFilter !== 'Todos' && o.paymentStatus !== paymentFilter) return false;
      if (q) {
        const hay = `${o.studentName} ${o.guardianName} ${o.category} ${o.modality} ${o.size} ${o.shirtNumber ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, statusFilter, paymentFilter, search]);

  const executiveSummaryGroups = useMemo(() => {
    const openOrders = orders.filter((o) => o.status !== 'Entregue');
    const map = new Map<
      string,
      {
        key: string;
        itemLabel: string;
        size: string;
        total: number;
        filaQuinta: number;
        pedidoFeito: number;
        chegou: number;
      }
    >();

    for (const order of openOrders) {
      const itemLabel =
        order.modality === 'Peça Avulsa' && order.loosePiece
          ? `Peça Avulsa (${order.loosePiece})`
          : order.modality;
      const key = `${itemLabel}__${order.size}`;
      const existing = map.get(key) ?? {
        key,
        itemLabel,
        size: order.size,
        total: 0,
        filaQuinta: 0,
        pedidoFeito: 0,
        chegou: 0,
      };
      existing.total += 1;
      if (order.status === 'Fila Quinta') existing.filaQuinta += 1;
      else if (order.status === 'Pedido Feito') existing.pedidoFeito += 1;
      else if (order.status === 'Chegou') existing.chegou += 1;
      map.set(key, existing);
    }

    return Array.from(map.values()).sort(
      (a, b) => b.total - a.total || a.itemLabel.localeCompare(b.itemLabel),
    );
  }, [orders]);

  if (readOnly) {
    const openOrdersCount = orders.filter((o) => o.status !== 'Entregue').length;
    const executiveOrders = filteredOrders.filter((o) =>
      statusFilter === 'Todos' ? o.status !== 'Entregue' : true,
    );

    return (
      <div className="space-y-8">
        {/* 1. Resumo Consolidado por Item e Tamanho */}
        <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
            <div className="border-l-4 border-[#0F172A] pl-3">
              <div className="flex items-center gap-2">
                <Shirt className="h-4 w-4 shrink-0 text-slate-600" />
                <h2 className="text-lg font-bold tracking-tight text-slate-900">
                  1. Resumo Consolidado de Uniformes em Aberto
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                {openOrdersCount} pedido(s) aguardando envio, fornecedor ou retirada · {arrivedCount} pronto(s) para entrega
              </p>
            </div>
          </div>

          <div className="px-5 py-4">
            {executiveSummaryGroups.length === 0 ? (
              <p className="text-sm text-slate-500">
                Nenhum pedido de uniforme em aberto no momento.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {executiveSummaryGroups.map((group) => (
                  <div
                    key={group.key}
                    className="rounded-md border border-slate-200 bg-slate-50/80 px-3.5 py-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {group.itemLabel}
                      </span>
                      <span className="rounded bg-[#0F172A] px-2 py-0.5 text-xs font-bold tabular-nums text-white">
                        {group.total}x
                      </span>
                    </div>
                    <div className="mt-1 text-xs font-medium text-slate-700">
                      Tam. {group.size}
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-2 text-[11px] tabular-nums text-slate-500">
                      {group.filaQuinta > 0 && <span>{group.filaQuinta} Fila Quinta</span>}
                      {group.pedidoFeito > 0 && <span>{group.pedidoFeito} Pedido Feito</span>}
                      {group.chegou > 0 && (
                        <span className="font-medium text-red-700">{group.chegou} Chegou</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 2. Lista de Pedidos em Andamento (Somente Leitura) */}
        <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
            <div className="border-l-4 border-[#C8102E] pl-3">
              <div className="flex items-center gap-2">
                <PackageCheck className="h-4 w-4 shrink-0 text-[#C8102E]" />
                <h2 className="text-lg font-bold tracking-tight text-slate-900">
                  2. Pedidos em Andamento
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Acompanhamento de pagamento e entrega dos uniformes solicitados.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[200px]">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar aluno ou tamanho..."
                  className="w-full rounded-md border border-slate-300 bg-white py-1.5 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#C8102E] focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1 rounded-md bg-slate-100 p-0.5">
                {(['Todos', ...UNIFORM_ORDER_STATUSES] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      statusFilter === st
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {st === 'Todos' ? 'Em aberto' : st}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            {executiveOrders.length === 0 ? (
              <div className="px-5 py-10 text-center text-sm text-slate-500">
                Nenhum pedido encontrado para este filtro.
              </div>
            ) : (
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="px-5 py-3">Aluno & Categoria</th>
                    <th className="px-4 py-3">Item & Tamanho</th>
                    <th className="px-4 py-3">Pagamento</th>
                    <th className="px-5 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {executiveOrders.map((order) => (
                    <tr key={order.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3">
                        <div className="font-medium text-slate-900">{order.studentName}</div>
                        <div className="mt-0.5 text-xs text-slate-500">{order.category}</div>
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        <span className="font-medium text-slate-800">
                          {formatUniformItemLabel(order)}
                        </span>
                        <span className="text-xs text-slate-500"> · Tam. {order.size}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-md border px-2.5 py-0.5 text-xs font-medium ${
                            order.paymentStatus === 'Pago'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-amber-200 bg-amber-50 text-amber-800'
                          }`}
                        >
                          {order.paymentStatus}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <span
                          className={`inline-block rounded-md border px-2.5 py-0.5 text-xs font-medium ${
                            order.status === 'Chegou'
                              ? 'border-red-300 bg-red-50 text-red-900'
                              : order.status === 'Entregue'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : order.status === 'Pedido Feito'
                                  ? 'border-blue-200 bg-blue-50 text-blue-800'
                                  : 'border-slate-200 bg-slate-50 text-slate-700'
                          }`}
                        >
                          {order.status}
                        </span>
                      </td>
                    </tr>
                  ))}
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
      {/* GERADOR DE PEDIDO DA QUINTA-FEIRA */}
      <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="border-l-4 border-[#C8102E] pl-3">
            <div className="flex items-center gap-2">
              <PackageCheck className="h-4 w-4 shrink-0 text-[#C8102E]" />
              <h2 className="text-lg font-bold tracking-tight text-slate-900">
                Gerador de Pedido da Quinta-Feira
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {thursdayCount} item(ns) aguardando na Fila Quinta · {arrivedCount} pronto(s) para retirada
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={thursdayCount === 0}
              onClick={handleCopySupplierList}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition-colors hover:border-slate-400 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
            >
              <Copy className="h-3.5 w-3.5 text-slate-500" />
              <span>Copiar Lista para Fornecedor</span>
            </button>

            {!confirmBatchMove ? (
              <button
                type="button"
                disabled={thursdayCount === 0 || readOnly}
                onClick={() => setConfirmBatchMove(true)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#C8102E] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#A50D25] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>Marcar Lote como Pedido Feito</span>
              </button>
            ) : (
              <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-900">
                <span>Mover {thursdayCount} item(ns) para Pedido Feito?</span>
                <button
                  type="button"
                  onClick={handleConfirmBatchOrdered}
                  className="rounded bg-[#C8102E] px-2.5 py-1 font-medium text-white hover:bg-[#A50D25]"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmBatchMove(false)}
                  className="rounded px-2 py-1 text-slate-600 hover:bg-red-100"
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="px-5 py-4">
          {thursdayGroups.length === 0 ? (
            <p className="text-sm text-slate-500">
              Nenhum uniforme pendente na <strong>Fila Quinta</strong> no momento.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {thursdayGroups.map((group) => (
                <div
                  key={group.key}
                  className="rounded-md border border-slate-200 bg-slate-50/80 px-3.5 py-2.5"
                >
                  <div className="text-sm font-semibold text-slate-900 tabular-nums">
                    {group.label}
                  </div>
                  <div className="mt-0.5 truncate text-xs text-slate-500">
                    {group.students.join(', ')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* FORMULÁRIO DE CADASTRO DE PEDIDO */}
      <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div className="border-l-4 border-[#0F172A] pl-3">
            <div className="flex items-center gap-2">
              <Shirt className="h-4 w-4 shrink-0 text-slate-600" />
              <h2 className="text-lg font-bold tracking-tight text-slate-900">
                Novo Pedido de Uniforme
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Pedidos novos entram automaticamente na Fila Quinta. Kit Jogo e Goleiro exigem número validado na categoria.
            </p>
          </div>
          {prefill && (
            <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-900">
              <span>
                Atalho da matrícula: <strong>{prefill.studentName}</strong>
              </span>
              <button
                type="button"
                onClick={onClearPrefill}
                aria-label="Limpar pré-preenchimento"
                className="rounded p-0.5 text-red-700 hover:bg-red-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <fieldset disabled={readOnly} className="space-y-4 disabled:opacity-65">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-12">
            {/* Seleção rápida de aluno matriculado */}
            <div className="lg:col-span-3">
              <label className="block text-xs font-medium text-slate-600">
                Puxar Aluno Matriculado (opcional)
              </label>
              <select
                value={selectedStudentId}
                onChange={(e) => handleSelectExistingStudent(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
              >
                <option value="">Selecionar da base...</option>
                {students.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name} ({st.category})
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-3">
              <label className="block text-xs font-medium text-slate-600">
                Nome do Aluno *
              </label>
              <input
                type="text"
                required
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="Nome completo"
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-600">
                Categoria *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as StudentCategory)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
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
                Responsável
              </label>
              <input
                type="text"
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
                placeholder="Nome do responsável"
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-600">
                WhatsApp
              </label>
              <input
                type="text"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="(21) 99999-9999"
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-12">
            <div className="lg:col-span-3">
              <label className="block text-xs font-medium text-slate-600">
                Modalidade *
              </label>
              <select
                value={modality}
                onChange={(e) => setModality(e.target.value as UniformModality)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
              >
                {UNIFORM_MODALITIES.map((mod) => (
                  <option key={mod} value={mod}>
                    {mod}
                  </option>
                ))}
              </select>
            </div>

            {modality === 'Peça Avulsa' && (
              <div className="lg:col-span-2">
                <label className="block text-xs font-medium text-slate-600">
                  Peça *
                </label>
                <select
                  value={loosePiece}
                  onChange={(e) => setLoosePiece(e.target.value as LoosePieceType)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
                >
                  {LOOSE_PIECES.map((piece) => (
                    <option key={piece} value={piece}>
                      {piece}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-600">
                Tamanho (Grade Híbrida) *
              </label>
              <select
                value={size}
                onChange={(e) => setSize(e.target.value as UniformSize)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
              >
                {UNIFORM_SIZES.map((sz) => (
                  <option key={sz} value={sz}>
                    {sz}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-600">
                Pagamento
              </label>
              <select
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
              >
                <option value="Pago">Pago</option>
                <option value="Pendente">Pendente</option>
              </select>
            </div>

            {requiresShirtNumber && (
              <div className="lg:col-span-2">
                <label className="block text-xs font-medium text-slate-600">
                  Nº da Camisa *
                </label>
                <input
                  type="number"
                  min={1}
                  max={99}
                  required
                  value={shirtNumber}
                  onChange={(e) => setShirtNumber(e.target.value)}
                  placeholder="Ex.: 10"
                  className={`mt-1 w-full rounded-md border px-3 py-2 text-sm tabular-nums focus:outline-none focus:ring-1 ${
                    duplicateOwner
                      ? 'border-red-500 bg-red-50 text-red-900 focus:border-red-600 focus:ring-red-600'
                      : 'border-slate-300 bg-white text-slate-900 focus:border-[#C8102E] focus:ring-[#C8102E]'
                  }`}
                />
              </div>
            )}

            <div className="flex items-end lg:col-span-3">
              <button
                type="submit"
                disabled={Boolean(duplicateOwner) || readOnly}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[#0F172A] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                <span>Adicionar à Fila Quinta</span>
              </button>
            </div>
          </div>

          {duplicateOwner && (
            <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-800">
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
              <span>
                <strong>Duplicidade bloqueada:</strong> o número{' '}
                <span className="tabular-nums font-semibold">{shirtNumber}</span> já está
                ocupado por <strong>{duplicateOwner}</strong> na categoria{' '}
                <strong>{category}</strong>. Escolha outro número.
              </span>
            </div>
          )}
          </fieldset>
        </form>
      </section>

      {/* LISTA DE PEDIDOS E FLUXO DE STATUS */}
      <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar aluno, tamanho, número..."
              className="w-full rounded-md border border-slate-300 bg-white py-1.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#C8102E] focus:outline-none focus:ring-1 focus:ring-[#C8102E]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filtrar por pagamento"
              value={paymentFilter}
              onChange={(e) =>
                setPaymentFilter(e.target.value as PaymentStatus | 'Todos')
              }
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
            >
              <option value="Todos">Pagamento: Todos</option>
              <option value="Pago">Pago</option>
              <option value="Pendente">Pendente</option>
            </select>

            <div className="flex items-center gap-1 rounded-md bg-slate-100 p-0.5">
              {(['Todos', ...UNIFORM_ORDER_STATUSES] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    statusFilter === st
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          {filteredOrders.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-slate-500">
              Nenhum pedido de uniforme encontrado para este filtro.
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">Aluno & Categoria</th>
                  <th className="px-4 py-3">Item & Tamanho</th>
                  <th className="px-4 py-3">Pagamento</th>
                  <th className="px-4 py-3">Fluxo de Status</th>
                  <th className="px-5 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.map((order) => (
                  <tr
                    key={order.id}
                    className="transition-colors hover:bg-slate-50"
                  >
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-slate-900">
                        {order.studentName}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                        <span className="font-medium text-slate-700">
                          {order.category}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>{order.guardianName}</span>
                        {order.whatsapp && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span>{order.whatsapp}</span>
                          </>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="font-medium text-slate-800 tabular-nums">
                        {formatUniformItemLabel(order)}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        Tam. {order.size}
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        disabled={readOnly}
                        onClick={() => onTogglePaymentStatus(order.id)}
                        className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-70 whitespace-nowrap ${
                          order.paymentStatus === 'Pago'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                        }`}
                        title={
                          readOnly
                            ? 'Modo Coordenação ativo (somente leitura)'
                            : 'Clique para alternar Pago / Pendente'
                        }
                      >
                        {order.paymentStatus}
                      </button>
                    </td>

                    <td className="px-4 py-3.5">
                      <select
                        aria-label={`Status do uniforme de ${order.studentName}`}
                        disabled={readOnly}
                        value={order.status}
                        onChange={(e) =>
                          onUpdateOrderStatus(
                            order.id,
                            e.target.value as UniformOrderStatus,
                          )
                        }
                        className={`rounded-md border px-2.5 py-1 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-[#C8102E] disabled:cursor-not-allowed disabled:opacity-70 ${
                          order.status === 'Chegou'
                            ? 'border-red-300 bg-red-50 text-red-900'
                            : order.status === 'Entregue'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : order.status === 'Pedido Feito'
                                ? 'border-blue-200 bg-blue-50 text-blue-800'
                                : 'border-slate-300 bg-white text-slate-800'
                        }`}
                      >
                        {UNIFORM_ORDER_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-2">
                        {order.status === 'Chegou' && (
                          <button
                            type="button"
                            onClick={() => handleCopyArrivalMessage(order)}
                            className="inline-flex items-center gap-1.5 rounded-md bg-[#C8102E] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#A50D25] whitespace-nowrap"
                          >
                            <PackageCheck className="h-3.5 w-3.5" />
                            <span>Copiar Aviso de Chegada</span>
                          </button>
                        )}

                        {!readOnly && (
                          <button
                            type="button"
                            onClick={() => onDeleteOrder(order.id)}
                            aria-label={`Remover pedido de ${order.studentName}`}
                            className="rounded p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
