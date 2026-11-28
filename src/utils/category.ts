import {
  Category,
  DOCUMENT_ITEMS,
  ExtendedCategory,
  Student,
} from '../types/academy';

export function getReferenceYear(): number {
  const year = new Date().getFullYear();
  return year >= 2024 ? year : 2026;
}

export function getBirthYear(birthDate: string): number | null {
  if (!birthDate) return null;
  const match = birthDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const year = Number(match[1]);
  return Number.isFinite(year) && year >= 1990 && year <= 2035 ? year : null;
}

/**
 * Regra oficial confirmada da escola (base 2026 por ano de nascimento):
 * - Sub 17: 2009/2010 (refYear - birthYear = 16 ou 17)
 * - Sub 15: 2011/2012 (14 ou 15)
 * - Sub 13: 2013/2014 (12 ou 13)
 * - Sub 11: 2015/2016 (10 ou 11)
 * - Sub 09: 2017/2018 (8 ou 9)
 * - Sub 07: 2019/2020 (6 ou 7)
 * - Sub 05: 2021/2022 ou mais novos (<= 5)
 */
export function calculateExtendedCategoryForYear(
  birthDate: string,
  refYear: number = getReferenceYear(),
): ExtendedCategory {
  const birthYear = getBirthYear(birthDate);
  if (!birthYear) return 'Sub 09';

  const ageInRefYear = refYear - birthYear;

  if (ageInRefYear <= 5) return 'Sub 05';
  if (ageInRefYear <= 7) return 'Sub 07';
  if (ageInRefYear <= 9) return 'Sub 09';
  if (ageInRefYear <= 11) return 'Sub 11';
  if (ageInRefYear <= 13) return 'Sub 13';
  if (ageInRefYear <= 15) return 'Sub 15';
  if (ageInRefYear <= 17) return 'Sub 17';
  return 'Acima Sub 17';
}

export function calculateCategory(
  birthDate: string,
  refYear: number = getReferenceYear(),
): Category {
  const ext = calculateExtendedCategoryForYear(birthDate, refYear);
  return ext === 'Acima Sub 17' ? 'Sub 17' : ext;
}

export function getCategoryYearRangeLabel(
  category: Category,
  refYear: number = getReferenceYear(),
): string {
  const offsets: Record<Category, [number, number]> = {
    'Sub 05': [5, 4],
    'Sub 07': [7, 6],
    'Sub 09': [9, 8],
    'Sub 11': [11, 10],
    'Sub 13': [13, 12],
    'Sub 15': [15, 14],
    'Sub 17': [17, 16],
  };
  const [olderOffset, youngerOffset] = offsets[category];
  return `${refYear - olderOffset}/${refYear - youngerOffset}`;
}

export interface SubTransitionInfo {
  student: Student;
  birthYear: number;
  currentCategory: ExtendedCategory;
  nextCategory: ExtendedCategory;
}

export function getSubTransitions(
  students: Student[],
  refYear: number = getReferenceYear(),
): SubTransitionInfo[] {
  const transitions: SubTransitionInfo[] = [];

  for (const student of students) {
    if (student.nexoStatus !== 'Ativo') continue;
    const birthYear = getBirthYear(student.birthDate);
    if (!birthYear) continue;

    const currentCat = calculateExtendedCategoryForYear(student.birthDate, refYear);
    const nextCat = calculateExtendedCategoryForYear(student.birthDate, refYear + 1);

    if (currentCat !== nextCat) {
      transitions.push({
        student,
        birthYear,
        currentCategory: currentCat,
        nextCategory: nextCat,
      });
    }
  }

  return transitions.sort((a, b) => a.birthYear - b.birthYear || a.student.name.localeCompare(b.student.name));
}

export function formatDateBR(isoDate: string): string {
  if (!isoDate) return '—';
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function getBirthMonthAndDay(isoDate: string): { month: number; day: number } | null {
  if (!isoDate) return null;
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  return {
    month: Number(match[2]) - 1, // 0-indexed
    day: Number(match[3]),
  };
}

export const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

export function isLastFiveDaysOfMonth(date: Date = new Date()): {
  isAlertWindow: boolean;
  daysRemaining: number;
  currentMonthIndex: number;
  nextMonthIndex: number;
} {
  const year = date.getFullYear();
  const month = date.getMonth();
  const day = date.getDate();
  const lastDayOfMonth = new Date(year, month + 1, 0).getDate();
  const daysRemaining = lastDayOfMonth - day;
  return {
    isAlertWindow: day >= lastDayOfMonth - 4,
    daysRemaining,
    currentMonthIndex: month,
    nextMonthIndex: (month + 1) % 12,
  };
}

export function getChecklistProgress(student: Student): {
  completed: number;
  total: number;
  isComplete: boolean;
} {
  const values = [
    student.checklist.nexoRegistered,
    student.checklist.welcomeSent,
    student.checklist.groupInviteSent,
    student.checklist.uniformOrdered,
  ];
  const completed = values.filter(Boolean).length;
  return {
    completed,
    total: 4,
    isComplete: completed === 4,
  };
}

export function getMissingDocuments(student: Student): string[] {
  return DOCUMENT_ITEMS.filter((doc) => !student.documents[doc.key]).map(
    (doc) => doc.label,
  );
}

export interface ChampionshipEligibilityResult {
  eligible: boolean;
  uniformOk: boolean;
  jerseyOk: boolean;
  docsOk: boolean;
  siteOk: boolean;
  blockers: string[];
}

export function evaluateChampionshipEligibility(
  student: Student,
): ChampionshipEligibilityResult {
  const uniformOk = Boolean(student.championship.uniformUpdated);
  const jerseyOk = student.jerseyNumber !== null && student.jerseyNumber > 0;
  const hasRg = Boolean(student.documents.rgAluno);
  const hasEletro = Boolean(student.documents.eletrocardiograma);
  const hasAtestado = Boolean(student.documents.atestadoMedico);
  const docsOk = hasRg && hasEletro && hasAtestado;
  const siteOk = Boolean(student.championship.registeredOnSite);

  const blockers: string[] = [];
  if (!uniformOk) blockers.push('Uniforme atualizado');
  if (!jerseyOk) blockers.push('Nº da camisa');
  if (!hasRg) blockers.push('RG do Aluno');
  if (!hasEletro) blockers.push('Eletrocardiograma');
  if (!hasAtestado) blockers.push('Atestado Médico');
  if (!siteOk) blockers.push('Inscrição no site');

  return {
    eligible: blockers.length === 0,
    uniformOk,
    jerseyOk,
    docsOk,
    siteOk,
    blockers,
  };
}

export function formatPhoneDisplay(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return phone;
}

export function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}
