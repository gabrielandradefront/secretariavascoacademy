import {
  Category,
  DOCUMENT_ITEMS,
  DocumentKey,
  ExtendedCategory,
  Student,
  StudentCategory,
  VALIDITY_DOCUMENT_KEYS,
  ValidityDocumentKey,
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
  category: StudentCategory,
  refYear: number = getReferenceYear(),
): string {
  if (category === 'Turma Mista') {
    return 'Todas as idades (horário flexível)';
  }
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
    // Alunos já alocados na Turma Mista não disparam alerta de transição pendente
    if (student.category === 'Turma Mista') continue;
    const birthYear = getBirthYear(student.birthDate);
    if (!birthYear) continue;

    const currentCat = calculateExtendedCategoryForYear(student.birthDate, refYear);
    const nextCat = calculateExtendedCategoryForYear(student.birthDate, refYear + 1);

    // Se já foi efetivado para a categoria seguinte, não exibe mais como pendente
    if (student.category === nextCat) continue;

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

export function formatShortDayMonthBR(isoDate: string): string {
  if (!isoDate) return '—';
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}`;
}

export function getTodayIso(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addMonthsIso(isoDate: string, months: number = 6): string {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '';
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);

  const totalMonths = year * 12 + monthIndex + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = totalMonths % 12;
  const maxDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  const clampedDay = Math.min(day, maxDay);

  return `${String(targetYear).padStart(4, '0')}-${String(targetMonth + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

function diffIsoDays(fromIso: string, toIso: string): number | null {
  const m1 = fromIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const m2 = toIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m1 || !m2) return null;
  const utc1 = Date.UTC(Number(m1[1]), Number(m1[2]) - 1, Number(m1[3]));
  const utc2 = Date.UTC(Number(m2[1]), Number(m2[2]) - 1, Number(m2[3]));
  return Math.round((utc2 - utc1) / 86400000);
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

export function getDaysUntilBirthday(
  monthIndex: number,
  day: number,
  referenceDate: Date = new Date(),
): number {
  const todayYear = referenceDate.getFullYear();
  const todayMonth = referenceDate.getMonth();
  const todayDay = referenceDate.getDate();

  if (monthIndex === todayMonth) {
    if (day >= todayDay) {
      return day - todayDay;
    }
    const nextYearUtc = Date.UTC(todayYear + 1, monthIndex, day);
    const todayUtc = Date.UTC(todayYear, todayMonth, todayDay);
    return Math.round((nextYearUtc - todayUtc) / 86400000);
  }

  const targetYear = monthIndex < todayMonth ? todayYear + 1 : todayYear;
  const targetUtc = Date.UTC(targetYear, monthIndex, day);
  const todayUtc = Date.UTC(todayYear, todayMonth, todayDay);
  return Math.round((targetUtc - todayUtc) / 86400000);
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

export type DocumentValidityState =
  | 'not_delivered'
  | 'no_date'
  | 'valid'
  | 'expiring'
  | 'expired';

export interface DocumentValidityInfo {
  key: ValidityDocumentKey;
  state: DocumentValidityState;
  issuedAt: string;
  expiresAt: string;
  daysRemaining: number | null;
  badgeLabel: string;
}

export function isValidityDocumentKey(key: DocumentKey): key is ValidityDocumentKey {
  return key === 'atestadoMedico' || key === 'eletrocardiograma';
}

export function getDocumentValidityInfo(
  student: Student,
  key: ValidityDocumentKey,
  referenceDate: Date = new Date(),
): DocumentValidityInfo {
  const checked = Boolean(student.documents[key]);
  const record = student.documentValidity?.[key];
  const issuedAt = record?.issuedAt ?? '';
  const expiresAt = issuedAt
    ? record?.expiresAt || addMonthsIso(issuedAt, 6)
    : '';

  if (!checked) {
    return {
      key,
      state: 'not_delivered',
      issuedAt,
      expiresAt,
      daysRemaining: null,
      badgeLabel: 'Pendente',
    };
  }

  if (!issuedAt || !expiresAt) {
    return {
      key,
      state: 'no_date',
      issuedAt: '',
      expiresAt: '',
      daysRemaining: null,
      badgeLabel: 'Sem data',
    };
  }

  const todayIso = getTodayIso(referenceDate);
  const daysRemaining = diffIsoDays(todayIso, expiresAt);

  if (daysRemaining === null) {
    return {
      key,
      state: 'no_date',
      issuedAt: '',
      expiresAt: '',
      daysRemaining: null,
      badgeLabel: 'Sem data',
    };
  }

  const expiredLabel =
    key === 'atestadoMedico' ? 'Atestado Vencido' : 'ECG Vencido';

  if (daysRemaining < 0) {
    return {
      key,
      state: 'expired',
      issuedAt,
      expiresAt,
      daysRemaining,
      badgeLabel: expiredLabel,
    };
  }

  if (daysRemaining <= 30) {
    const label =
      daysRemaining === 0
        ? 'Vence hoje'
        : daysRemaining === 1
          ? 'Vence em 1 dia'
          : `Vence em ${daysRemaining} dias`;
    return {
      key,
      state: 'expiring',
      issuedAt,
      expiresAt,
      daysRemaining,
      badgeLabel: label,
    };
  }

  return {
    key,
    state: 'valid',
    issuedAt,
    expiresAt,
    daysRemaining,
    badgeLabel: `Válido até ${formatShortDayMonthBR(expiresAt)}`,
  };
}

export function hasExpiringOrExpiredExam(
  student: Student,
  referenceDate: Date = new Date(),
): boolean {
  return VALIDITY_DOCUMENT_KEYS.some((key) => {
    const info = getDocumentValidityInfo(student, key, referenceDate);
    return info.state === 'expired' || info.state === 'expiring';
  });
}

export function getMissingDocuments(
  student: Student,
  referenceDate: Date = new Date(),
): string[] {
  const missing: string[] = [];

  for (const doc of DOCUMENT_ITEMS) {
    if (!student.documents[doc.key]) {
      missing.push(doc.label);
      continue;
    }

    if (isValidityDocumentKey(doc.key)) {
      const info = getDocumentValidityInfo(student, doc.key, referenceDate);
      if (info.state === 'expired') {
        missing.push(`${doc.label} (vencido em ${formatDateBR(info.expiresAt)})`);
      }
    }
  }

  return missing;
}

export type ChampionshipTrafficLight = 'green' | 'yellow' | 'red';

export interface ChampionshipEligibilityResult {
  eligible: boolean;
  trafficLight: ChampionshipTrafficLight;
  uniformOk: boolean;
  jerseyOk: boolean;
  docsOk: boolean;
  siteOk: boolean;
  hasExpiredExam: boolean;
  blockers: string[];
}

export function evaluateChampionshipEligibility(
  student: Student,
): ChampionshipEligibilityResult {
  const uniformOk = Boolean(student.championship.uniformUpdated);
  const jerseyOk = student.jerseyNumber !== null && student.jerseyNumber > 0;
  const hasRg = Boolean(student.documents.rgAluno);
  const eletroInfo = getDocumentValidityInfo(student, 'eletrocardiograma');
  const atestadoInfo = getDocumentValidityInfo(student, 'atestadoMedico');
  const hasEletro =
    Boolean(student.documents.eletrocardiograma) && eletroInfo.state !== 'expired';
  const hasAtestado =
    Boolean(student.documents.atestadoMedico) && atestadoInfo.state !== 'expired';
  const docsOk = hasRg && hasEletro && hasAtestado;
  const siteOk = Boolean(student.championship.registeredOnSite);

  const hasExpiredExam =
    atestadoInfo.state === 'expired' || eletroInfo.state === 'expired';

  const blockers: string[] = [];
  if (!uniformOk) blockers.push('Uniforme atualizado');
  if (!jerseyOk) blockers.push('Nº da camisa');
  if (!hasRg) blockers.push('RG do Aluno');
  if (!hasEletro) {
    blockers.push(
      eletroInfo.state === 'expired'
        ? 'Eletrocardiograma (vencido)'
        : 'Eletrocardiograma (ECG)',
    );
  }
  if (!hasAtestado) {
    blockers.push(
      atestadoInfo.state === 'expired'
        ? 'Atestado Médico (vencido)'
        : 'Atestado Médico',
    );
  }
  if (!siteOk) blockers.push('Inscrição no site');

  let trafficLight: ChampionshipTrafficLight;
  if (blockers.length === 0) {
    trafficLight = 'green';
  } else if (
    hasExpiredExam ||
    !siteOk ||
    !jerseyOk ||
    !uniformOk ||
    (!hasRg && !student.documents.eletrocardiograma && !student.documents.atestadoMedico)
  ) {
    trafficLight = 'red';
  } else {
    trafficLight = 'yellow';
  }

  return {
    eligible: blockers.length === 0,
    trafficLight,
    uniformOk,
    jerseyOk,
    docsOk,
    siteOk,
    hasExpiredExam,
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

function formatGoogleCalendarDateTime(date: Date): string {
  const pad2 = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}` +
    `T${pad2(date.getHours())}${pad2(date.getMinutes())}00`
  );
}

export function buildGoogleCalendarTrialUrl(trial: {
  studentName: string;
  category: string;
  guardianName: string;
  whatsapp: string;
  scheduledDate: string;
  scheduledTime: string;
  notes?: string;
}): string {
  const fallbackDate = getTodayIso();
  const dateSource = /^\d{4}-\d{2}-\d{2}$/.test(trial.scheduledDate)
    ? trial.scheduledDate
    : fallbackDate;
  const [yearStr, monthStr, dayStr] = dateSource.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  const timeMatch = (trial.scheduledTime || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  const hour = timeMatch ? Math.min(23, Math.max(0, Number(timeMatch[1]))) : 18;
  const minute = timeMatch ? Math.min(59, Math.max(0, Number(timeMatch[2]))) : 0;

  const start = new Date(year, month - 1, day, hour, minute, 0);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const startStr = formatGoogleCalendarDateTime(start);
  const endStr = formatGoogleCalendarDateTime(end);

  const text = `Aula Experimental — ${trial.studentName} (${trial.category})`;
  const details = [
    `Responsável: ${trial.guardianName || 'Não informado'}`,
    `Telefone/WhatsApp: ${trial.whatsapp || 'Não informado'}`,
    `Observações: ${trial.notes?.trim() || 'Nenhuma'}`,
    '',
    'Criado pelo Painel Vasco Academy Bangu.',
  ].join('\n');
  const location = 'Vasco Academy Bangu';

  return (
    'https://calendar.google.com/calendar/render?action=TEMPLATE' +
    `&text=${encodeURIComponent(text)}` +
    `&dates=${encodeURIComponent(startStr)}/${encodeURIComponent(endStr)}` +
    `&details=${encodeURIComponent(details)}` +
    `&location=${encodeURIComponent(location)}`
  );
}

export interface ParsedTrialWhatsApp {
  studentName: string;
  birthDate: string;
  category: StudentCategory | null;
  guardianName: string;
  whatsapp: string;
  scheduledDate: string;
  scheduledTime: string;
  notes: string;
  matchedFields: string[];
}

function extractCategoryFromLine(text: string): StudentCategory | null {
  if (/\bturma\s+mista\b|\bmista\b/i.test(text)) {
    return 'Turma Mista';
  }
  const subMatch = text.match(/\bsub[\s\-_.]*0?(\d{1,2})\b/i);
  if (!subMatch) return null;
  const age = Number(subMatch[1]);
  if (age <= 5) return 'Sub 05';
  if (age <= 7) return 'Sub 07';
  if (age <= 9) return 'Sub 09';
  if (age <= 11) return 'Sub 11';
  if (age <= 13) return 'Sub 13';
  if (age <= 15) return 'Sub 15';
  if (age <= 17) return 'Sub 17';
  return 'Sub 17';
}

function extractDateFromLine(text: string, refDate: Date): string {
  if (/\bhoje\b/i.test(text)) {
    return getTodayIso(refDate);
  }
  if (/\bamanh[ãa]\b/i.test(text)) {
    return getTodayIso(new Date(refDate.getTime() + 86400000));
  }

  const fullMatch = text.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})\b/);
  if (fullMatch) {
    const day = Number(fullMatch[1]);
    const month = Number(fullMatch[2]);
    const year = Number(fullMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 1990 && year <= 2035) {
      return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  const shortMatch = text.match(/\b(\d{1,2})[\/\-](\d{1,2})\b/);
  if (shortMatch) {
    const day = Number(shortMatch[1]);
    const month = Number(shortMatch[2]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      let year = refDate.getFullYear();
      // Caso o mês já tenha passado no ano atual, assume o próximo ano
      if (month - 1 < refDate.getMonth()) {
        year += 1;
      }
      return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  return '';
}

function extractTimeFromLine(text: string): string {
  // Captura intervalos de horário (ex: 17-18H, 17h-18h, 17:30-18:30, 17h às 18h) priorizando o horário de início
  const rangeTime = text.match(
    /\b([01]?\d|2[0-3])(?:\s*(?::|h)\s*([0-5]\d)|\s*h)?\s*(?:-|–|a|às|as)\s*(?:[01]?\d|2[0-3])(?:\s*(?::|h)\s*[0-5]\d|\s*h)\b/i,
  );
  if (rangeTime) {
    const startHour = String(Number(rangeTime[1])).padStart(2, '0');
    const startMin = rangeTime[2] ? rangeTime[2] : '00';
    return `${startHour}:${startMin}`;
  }

  const fullTime = text.match(/\b([01]?\d|2[0-3])\s*(?::|h)\s*([0-5]\d)\b/i);
  if (fullTime) {
    return `${String(Number(fullTime[1])).padStart(2, '0')}:${fullTime[2]}`;
  }

  const hourOnly = text.match(/\b([01]?\d|2[0-3])\s*h(?:s|r|rs)?(?:\b|(?=\s|$|[.,;!)]))/i);
  if (hourOnly) {
    return `${String(Number(hourOnly[1])).padStart(2, '0')}:00`;
  }
  return '';
}

function extractPhoneFromLine(text: string): { formatted: string; rawMatch: string } | null {
  const match = text.match(
    /(?:\+?55\s*)?(?:\(?\d{2}\)?[\s.\-]*)?(?:9\d{4}|\d{4})[\s.\-]?\d{4}\b/,
  );
  if (!match) return null;
  const digits = match[0].replace(/\D/g, '');
  if (digits.length < 8) return null;
  return {
    formatted: formatPhoneDisplay(
      digits.length === 13 && digits.startsWith('55') ? digits.slice(2) : digits,
    ),
    rawMatch: match[0],
  };
}

export function parseTrialWhatsAppText(
  rawText: string,
  refDate: Date = new Date(),
): ParsedTrialWhatsApp {
  const sanitized = rawText
    .slice(0, 20_000)
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
    .replace(/\u00A0/g, ' ');
  const lines = sanitized.split(/\r?\n/);
  const consumed = new Set<number>();

  let studentName = '';
  let birthDate = '';
  let category: StudentCategory | null = null;
  let guardianName = '';
  let whatsapp = '';
  let scheduledDate = '';
  let scheduledTime = '';
  const explicitNotes: string[] = [];

  const cleanLine = (line: string) =>
    line
      .replace(/[*_~`]/g, '')
      .trim()
      .replace(/^[^\p{L}\p{N}(+]+/u, '')
      .trim();

  // Passo 1: identificar campos com rótulos explícitos
  lines.forEach((rawLine, idx) => {
    const line = cleanLine(rawLine);
    if (!line) {
      consumed.add(idx);
      return;
    }

    if (
      /^(?:aula\s+experimental|experimental(?:\s+agendada)?|bom\s+dia|boa\s+tarde|boa\s+noite|ol[aá]|pessoal|professores|segue\s+(?:os\s+dados|o\s+agendamento|abaixo)?)[!.:,\s]*$/iu.test(
        line,
      )
    ) {
      consumed.add(idx);
      return;
    }

    const nameMatch = line.match(
      /^(?:nome\s+(?:do\s+)?(?:aluno|atleta)|aluno|atleta|nome)\s*[:\-–]\s*(.*)$/iu,
    );
    if (nameMatch) {
      const val = nameMatch[1].trim();
      if (val && !studentName) {
        studentName = val;
      }
      consumed.add(idx);
      return;
    }

    const birthMatch = line.match(
      /^(?:data\s+de\s+nascimento|nascimento|nasc\.?|dn)\s*[:\-–]\s*(.*)$/iu,
    );
    if (birthMatch) {
      const cleanedVal = birthMatch[1].replace(/^[\s\-–—]+/, '').trim();
      const parsedBirth = extractDateFromLine(cleanedVal, refDate);
      if (parsedBirth && !birthDate) {
        birthDate = parsedBirth;
      }
      consumed.add(idx);
      return;
    }

    const catMatch = line.match(/^(?:categoria|turma|sub)\s*[:\-–]\s*(.*)$/iu);
    if (catMatch) {
      const parsedCat = extractCategoryFromLine(catMatch[1]) ?? extractCategoryFromLine(line);
      if (parsedCat && !category) {
        category = parsedCat;
      }
      consumed.add(idx);
      return;
    }

    const daysMatch = line.match(
      /^(?:dias(?:\s+e\s+hor[aá]rios?)?|dias\/hor[aá]rios?|hor[aá]rios?\s+e\s+dias)\s*[:\-–]\s*(.*)$/iu,
    );
    if (daysMatch) {
      const val = daysMatch[1].trim();
      if (val) {
        const parsedTime = extractTimeFromLine(val);
        if (parsedTime && !scheduledTime) {
          scheduledTime = parsedTime;
        }
        explicitNotes.push(`Dias: ${val}`);
      }
      consumed.add(idx);
      return;
    }

    const dateMatch = line.match(/^(?:data(?:\s+da\s+aula)?|dia)\s*[:\-–]\s*(.*)$/iu);
    if (dateMatch) {
      const val = dateMatch[1].trim();
      if (val) {
        const parsedDate = extractDateFromLine(val, refDate);
        const parsedTime = extractTimeFromLine(val);
        if (parsedDate && !scheduledDate) scheduledDate = parsedDate;
        if (parsedTime && !scheduledTime) scheduledTime = parsedTime;
      }
      consumed.add(idx);
      return;
    }

    const timeMatch = line.match(/^(?:hor[aá]rio|hora)\s*[:\-–]\s*(.*)$/iu);
    if (timeMatch) {
      const parsedTime = extractTimeFromLine(timeMatch[1]);
      if (parsedTime && !scheduledTime) {
        scheduledTime = parsedTime;
      }
      consumed.add(idx);
      return;
    }

    const guardianMatch = line.match(
      /^(?:respons[aá]vel|resp\.?|pai|m[aã]e|tutor)\s*[:\-–]\s*(.*)$/iu,
    );
    if (guardianMatch) {
      let val = guardianMatch[1].trim();
      const inlinePhone = extractPhoneFromLine(val);
      if (inlinePhone) {
        if (!whatsapp) whatsapp = inlinePhone.formatted;
        val = val
          .replace(inlinePhone.rawMatch, '')
          .replace(/[\s\-–·,/()]+$/g, '')
          .replace(/^[\s\-–·,/()]+/g, '')
          .trim();
      }
      if (val && !guardianName) guardianName = val;
      consumed.add(idx);
      return;
    }

    const phoneMatch = line.match(
      /^(?:telefone|tel\.?|whatsapp|whats|wpp|zap|contato|celular|cel\.?)\s*[:\-–]\s*(.*)$/iu,
    );
    if (phoneMatch) {
      const val = phoneMatch[1].trim();
      const extracted = extractPhoneFromLine(val);
      if (extracted && !whatsapp) {
        whatsapp = extracted.formatted;
      } else if (val && !whatsapp) {
        whatsapp = val;
      }
      consumed.add(idx);
      return;
    }

    const obsMatch = line.match(
      /^(?:observa[cç][õo]es|observa[cç][aã]o|obs\.?)\s*[:\-–]\s*(.*)$/iu,
    );
    if (obsMatch) {
      let remainingObs = obsMatch[1].trim();
      if (remainingObs) {
        const inlinePhone = extractPhoneFromLine(remainingObs);
        if (inlinePhone) {
          if (!whatsapp) whatsapp = inlinePhone.formatted;
          remainingObs = remainingObs.replace(inlinePhone.rawMatch, '').trim();
        }

        const parenMatch = remainingObs.match(/\(([^)]+)\)/);
        if (parenMatch) {
          const parenText = parenMatch[1].trim();
          const isNumericOnly = /^\d+$/.test(parenText.replace(/\D/g, '')) && !/[a-zA-ZÀ-ÿ]/.test(parenText);
          if (parenText && !isNumericOnly && !guardianName) {
            guardianName = parenText;
            remainingObs = remainingObs.replace(parenMatch[0], '').trim();
          }
        }

        const leftoverObs = remainingObs.replace(/^[\s\-–—·,.;:/]+|[\s\-–—·,.;:/]+$/g, '').trim();
        if (leftoverObs && !/^[-–—]+$/.test(leftoverObs)) {
          explicitNotes.push(leftoverObs);
        }
      }
      consumed.add(idx);
      return;
    }

    const resultMatch = line.match(/^resultado\s*[:\-–]\s*(.*)$/iu);
    if (resultMatch) {
      const val = resultMatch[1].replace(/^[\s\-–—]+|[\s\-–—]+$/g, '').trim();
      if (val) {
        explicitNotes.push(`Resultado: ${val}`);
      }
      consumed.add(idx);
    }
  });

  // Passo 2: varrer linhas não consumidas para capturar categoria, data, horário e telefone soltos
  const leftoverNotes: string[] = [];

  lines.forEach((rawLine, idx) => {
    if (consumed.has(idx)) return;
    let working = cleanLine(rawLine);
    if (!working) return;

    if (!category) {
      const inlineCat = extractCategoryFromLine(working);
      if (inlineCat) {
        category = inlineCat;
        working = working
          .replace(/\bturma\s+mista\b/gi, '')
          .replace(/\bsub[\s\-_.]*0?\d{1,2}\b/gi, '');
      }
    }

    if (!whatsapp) {
      const inlinePhone = extractPhoneFromLine(working);
      if (inlinePhone) {
        whatsapp = inlinePhone.formatted;
        working = working.replace(inlinePhone.rawMatch, '');
      }
    }

    if (!scheduledTime) {
      const inlineTime = extractTimeFromLine(working);
      if (inlineTime) {
        scheduledTime = inlineTime;
        working = working
          .replace(
            /\b([01]?\d|2[0-3])(?:\s*(?::|h)\s*([0-5]\d)|\s*h)?\s*(?:-|–|a|às|as)\s*(?:[01]?\d|2[0-3])(?:\s*(?::|h)\s*[0-5]\d|\s*h)\b/gi,
            '',
          )
          .replace(/\b([01]?\d|2[0-3])\s*(?::|h)\s*([0-5]\d)\b/gi, '')
          .replace(/\b([01]?\d|2[0-3])\s*h(?:s|r|rs)?(?:\b|(?=\s|$|[.,;!)]))/gi, '');
      }
    }

    if (!scheduledDate) {
      const inlineDate = extractDateFromLine(working, refDate);
      if (inlineDate) {
        scheduledDate = inlineDate;
        working = working
          .replace(/\b(?:hoje|amanh[ãa])\b/gi, '')
          .replace(/\b\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{4})?\b/g, '');
      }
    }

    const residual = working
      .replace(
        /\b(?:aula\s+experimental|experimental|dia|data|hor[aá]rio|hora|categoria|turma|às|as|para|no|na|em)\b/gi,
        '',
      )
      .replace(/[\s\-–—·,.:;/()]+/g, ' ')
      .trim();

    if (residual.length >= 2) {
      leftoverNotes.push(cleanLine(rawLine));
    }
  });

  if (!category && birthDate) {
    category = calculateCategory(birthDate);
  }

  const notes = [...explicitNotes, ...leftoverNotes].join(' | ').trim();

  const matchedFields: string[] = [];
  if (studentName) matchedFields.push('Aluno');
  if (category) matchedFields.push('Categoria');
  if (scheduledDate) matchedFields.push('Data');
  if (scheduledTime) matchedFields.push('Horário');
  if (guardianName) matchedFields.push('Responsável');
  if (whatsapp) matchedFields.push('WhatsApp');
  if (birthDate) matchedFields.push('Nascimento');
  if (notes) matchedFields.push('Observações');

  return {
    studentName,
    birthDate,
    category,
    guardianName,
    whatsapp,
    scheduledDate,
    scheduledTime,
    notes,
    matchedFields,
  };
}


