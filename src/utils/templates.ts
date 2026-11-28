import {
  Student,
  UniformOrder,
} from '../types/academy';
import {
  MONTH_NAMES_PT,
  SubTransitionInfo,
  getBirthMonthAndDay,
  getBirthYear,
} from './category';

export interface TemplateVariables {
  ALUNO?: string;
  RESPONSAVEL?: string;
  CATEGORIA?: string;
  LINK_GRUPO?: string;
  DATA?: string;
  HORARIO?: string;
  ITEM?: string;
  TAMANHO?: string;
  PENDENCIAS?: string;
}

export function renderTemplate(
  template: string,
  variables: TemplateVariables,
): string {
  let output = template;
  const entries = Object.entries(variables) as [keyof TemplateVariables, string | undefined][];
  for (const [key, value] of entries) {
    const safeValue = value ?? '';
    output = output.split(`{${key}}`).join(safeValue);
  }
  return output;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function formatUniformItemLabel(order: UniformOrder): string {
  if (order.modality === 'Peça Avulsa' && order.loosePiece) {
    return `Peça Avulsa (${order.loosePiece})`;
  }
  if ((order.modality === 'Kit Jogo' || order.modality === 'Goleiro') && order.shirtNumber) {
    return `${order.modality} Nº ${order.shirtNumber}`;
  }
  return order.modality;
}

export interface ThursdayBatchGroup {
  key: string;
  count: number;
  label: string;
  modality: string;
  size: string;
  shirtNumber?: number | null;
  students: string[];
}

export function groupThursdayOrders(orders: UniformOrder[]): ThursdayBatchGroup[] {
  const queueOrders = orders.filter((o) => o.status === 'Fila Quinta');
  const map = new Map<string, ThursdayBatchGroup>();

  for (const order of queueOrders) {
    const itemBase =
      order.modality === 'Peça Avulsa' && order.loosePiece
        ? `Peça Avulsa (${order.loosePiece})`
        : order.modality;

    const hasNumber =
      (order.modality === 'Kit Jogo' || order.modality === 'Goleiro') &&
      order.shirtNumber !== null &&
      order.shirtNumber !== undefined;

    const numberPart = hasNumber ? ` - Nº ${order.shirtNumber}` : '';
    const sizePrefix =
      order.size === 'P' || order.size === 'M' || order.size === 'G' || order.size === 'GG'
        ? `Tam ${order.size}`
        : order.size;

    const key = `${itemBase}__${order.size}__${hasNumber ? order.shirtNumber : ''}`;
    const existing = map.get(key);

    if (existing) {
      existing.count += 1;
      existing.students.push(order.studentName);
      existing.label = `${existing.count}x ${itemBase} - ${sizePrefix}${numberPart}`;
    } else {
      map.set(key, {
        key,
        count: 1,
        label: `1x ${itemBase} - ${sizePrefix}${numberPart}`,
        modality: itemBase,
        size: order.size,
        shirtNumber: hasNumber ? order.shirtNumber : null,
        students: [order.studentName],
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => a.modality.localeCompare(b.modality) || a.size.localeCompare(b.size));
}

export function buildThursdaySupplierText(orders: UniformOrder[]): string {
  const groups = groupThursdayOrders(orders);
  if (groups.length === 0) return '';

  const totalPieces = groups.reduce((acc, g) => acc + g.count, 0);
  const todayStr = new Date().toLocaleDateString('pt-BR');

  const lines = [
    `PEDIDO DE UNIFORMES — VASCO ACADEMY BANGU (${todayStr})`,
    `Total de itens no lote: ${totalPieces}`,
    '',
    ...groups.map((g) => `• ${g.label}`),
  ];

  const numberedOrders = orders.filter(
    (o) =>
      o.status === 'Fila Quinta' &&
      (o.modality === 'Kit Jogo' || o.modality === 'Goleiro') &&
      o.shirtNumber,
  );

  if (numberedOrders.length > 0) {
    lines.push('');
    lines.push('Detalhamento de camisas numeradas:');
    for (const o of numberedOrders) {
      lines.push(`- ${o.studentName} (${o.category}): ${o.modality} | Tam. ${o.size} | Nº ${o.shirtNumber}`);
    }
  }

  return lines.join('\n');
}

export interface BirthdayEntry {
  student: Student;
  day: number;
  turningAge: number | null;
}

export function getBirthdaysForMonth(
  students: Student[],
  monthIndex: number,
  refYear: number,
): BirthdayEntry[] {
  const entries: BirthdayEntry[] = [];

  for (const student of students) {
    if (student.nexoStatus !== 'Ativo') continue;
    const md = getBirthMonthAndDay(student.birthDate);
    if (!md || md.month !== monthIndex) continue;

    const birthYear = getBirthYear(student.birthDate);
    entries.push({
      student,
      day: md.day,
      turningAge: birthYear ? refYear - birthYear : null,
    });
  }

  return entries.sort((a, b) => a.day - b.day || a.student.name.localeCompare(b.student.name));
}

export function buildBirthdayCopyText(
  entries: BirthdayEntry[],
  monthIndex: number,
): string {
  const monthName = MONTH_NAMES_PT[monthIndex] ?? '';
  const monthNum = String(monthIndex + 1).padStart(2, '0');

  if (entries.length === 0) {
    return `Aniversariantes de ${monthName} — Vasco Academy Bangu\nNenhum aluno ativo faz aniversário neste mês.`;
  }

  const lines = [
    `ANIVERSARIANTES DE ${monthName.toUpperCase()} — VASCO ACADEMY BANGU`,
    '',
    ...entries.map((entry) => {
      const dayStr = String(entry.day).padStart(2, '0');
      const ageStr = entry.turningAge !== null ? ` (${entry.turningAge} anos)` : '';
      return `• ${dayStr}/${monthNum} — ${entry.student.name} (${entry.student.category})${ageStr}`;
    }),
    '',
    'Parabéns aos nossos atletas! 💢⚽',
  ];

  return lines.join('\n');
}

export function buildTransitionCopyText(
  transitions: SubTransitionInfo[],
  nextYear: number,
): string {
  if (transitions.length === 0) return '';

  const lines = [
    `RADAR DE TRANSIÇÃO DE CATEGORIA (${nextYear}) — VASCO ACADEMY BANGU`,
    '',
    ...transitions.map(
      (t) =>
        `• ${t.student.name} (Nasc. ${t.birthYear}): ${t.currentCategory} → ${t.nextCategory}`,
    ),
  ];

  return lines.join('\n');
}
