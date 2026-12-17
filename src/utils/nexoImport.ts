import * as XLSX from 'xlsx';
import {
  CATEGORIES,
  Category,
  NexoNewStudentDocMode,
  NexoStudentStatus,
  STAFF_BIRTHDAY_GROUP,
  StaffMember,
  Student,
  createAllDocumentsCompleted,
  createEmptyChecklist,
  createEmptyDocuments,
} from '../types/academy';
import { calculateCategory, generateId } from './category';

export interface ParsedNexoRow {
  name: string;
  birthDate: string; // YYYY-MM-DD
  categoryHint?: Category;
  nexoStatus: NexoStudentStatus;
  hasStatusColumn: boolean;
  guardianName: string;
  whatsapp: string;
  classesSchedule: string;
}

export interface ParsedNexoStaffRow {
  name: string;
  birthDate: string; // YYYY-MM-DD
  roleLabel: string;
  whatsapp: string;
}

export interface NexoImportPreview {
  fileName: string;
  totalRowsRead: number;
  validRows: ParsedNexoRow[];
  toCreate: ParsedNexoRow[];
  toMerge: { incoming: ParsedNexoRow; existing: Student }[];
  toRemove: { incomingName: string; rawStatus: string; existing: Student }[];
  activeStaffRows: ParsedNexoStaffRow[];
  staffToCreate: ParsedNexoStaffRow[];
  staffToMerge: { incoming: ParsedNexoStaffRow; existing: StaffMember }[];
  staffToRemove: { incomingName: string; rawStatus: string; existing: StaffMember }[];
  invalidCount: number;
  ignoredStaffCount: number;
  ignoredInactiveCount: number;
  detectedColumns: string[];
}

const STAFF_KEYWORDS = [
  'professor',
  'professora',
  'professores',
  'prof',
  'docente',
  'treinador',
  'treinadora',
  'treinadores',
  'tecnico',
  'tecnica',
  'tecnicos',
  'coordenador',
  'coordenadora',
  'coordenadores',
  'staff',
  'funcionario',
  'funcionaria',
  'funcionarios',
  'colaborador',
  'colaboradora',
  'colaboradores',
];

const INACTIVE_KEYWORDS = [
  'desativado',
  'desativada',
  'desativados',
  'desativadas',
  'inativo',
  'inativa',
  'inativos',
  'inativas',
  'cancelado',
  'cancelada',
  'cancelados',
  'canceladas',
  'trancado',
  'trancada',
  'trancados',
  'trancadas',
  'bloqueado',
  'bloqueada',
  'bloqueados',
  'bloqueadas',
  'suspenso',
  'suspensa',
  'suspensos',
  'suspensas',
];

const STAFF_REGEX = new RegExp(
  `(?:^|[^a-z0-9])(${STAFF_KEYWORDS.join('|')})(?:$|[^a-z0-9])`,
  'i',
);

const INACTIVE_REGEX = new RegExp(
  `(?:^|[^a-z0-9])(${INACTIVE_KEYWORDS.join('|')})(?:$|[^a-z0-9])`,
  'i',
);

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function normalizeHeader(value: string): string {
  return normalizeText(value)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function normalizePersonName(name: string): string {
  return normalizeText(name)
    .replace(/\s+/g, ' ')
    .trim();
}

function isStaffRow(row: unknown[]): boolean {
  return row.some((cell) => {
    const raw = String(cell ?? '').trim();
    if (!raw) return false;
    return STAFF_REGEX.test(normalizeText(raw));
  });
}

function findInactiveTermInRow(row: unknown[]): string | null {
  for (const cell of row) {
    const raw = String(cell ?? '').trim();
    if (!raw) continue;
    const match = normalizeText(raw).match(INACTIVE_REGEX);
    if (match) {
      return raw;
    }
  }
  return null;
}

function parseCategoryHint(raw: unknown): Category | undefined {
  const norm = normalizeText(String(raw ?? '')).replace(/[^a-z0-9]/g, '');
  if (!norm) return undefined;
  for (const cat of CATEGORIES) {
    const catNorm = cat.toLowerCase().replace(/\s+/g, '');
    if (norm.includes(catNorm)) return cat;
    const digits = cat.replace(/\D/g, '');
    const shortDigits = String(Number(digits));
    if (norm === `sub${shortDigits}` || norm === `sub0${shortDigits}`) {
      return cat;
    }
  }
  return undefined;
}

function parseNexoDate(raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') return '';

  if (typeof raw === 'number' && raw > 10000 && raw < 90000) {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      const y = String(parsed.y).padStart(4, '0');
      const m = String(parsed.m).padStart(2, '0');
      const d = String(parsed.d).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
  }

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const d = String(raw.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  const str = String(raw).trim();
  // DD/MM/YYYY or DD-MM-YYYY
  const brMatch = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (brMatch) {
    const day = brMatch[1].padStart(2, '0');
    const month = brMatch[2].padStart(2, '0');
    let year = brMatch[3];
    if (year.length === 2) {
      year = Number(year) > 30 ? `19${year}` : `20${year}`;
    }
    return `${year}-${month}-${day}`;
  }

  // YYYY-MM-DD
  const isoMatch = str.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }

  return '';
}

function parseNexoStatus(raw: unknown): NexoStudentStatus {
  const str = normalizeHeader(String(raw ?? ''));
  if (
    str.includes('inativ') ||
    str.includes('desativ') ||
    str.includes('cancel') ||
    str.includes('desist') ||
    str.includes('bloquead')
  ) {
    return 'Inativo';
  }
  if (str.includes('tranc') || str.includes('paus') || str.includes('susp')) {
    return 'Trancado';
  }
  return 'Ativo';
}

function parseCsvText(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/)[0] ?? '';
  const semicolonCount = (firstLine.match(/;/g) ?? []).length;
  const commaCount = (firstLine.match(/,/g) ?? []).length;
  const delimiter = semicolonCount >= commaCount ? ';' : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i++;
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell.length > 0)) {
      rows.push(row);
    }
  }

  return rows;
}

function findColumnIndex(headers: string[], candidates: string[]): number {
  const normalizedHeaders = headers.map(normalizeHeader);
  for (const candidate of candidates) {
    const idx = normalizedHeaders.findIndex((h) => h === candidate);
    if (idx !== -1) return idx;
  }
  for (const candidate of candidates) {
    const idx = normalizedHeaders.findIndex((h) => h.includes(candidate));
    if (idx !== -1) return idx;
  }
  return -1;
}

function findMatchingStudent(
  existingStudents: Student[],
  name: string,
  birthDate: string,
): Student | undefined {
  const normName = normalizePersonName(name);
  const exactMatch = birthDate
    ? existingStudents.find(
        (st) =>
          normalizePersonName(st.name) === normName &&
          st.birthDate === birthDate,
      )
    : undefined;
  return (
    exactMatch ??
    existingStudents.find((st) => normalizePersonName(st.name) === normName)
  );
}

function findMatchingStaff(
  existingStaff: StaffMember[],
  name: string,
  birthDate: string,
): StaffMember | undefined {
  const normName = normalizePersonName(name);
  const exactMatch = birthDate
    ? existingStaff.find(
        (st) =>
          normalizePersonName(st.name) === normName &&
          st.birthDate === birthDate,
      )
    : undefined;
  return (
    exactMatch ??
    existingStaff.find((st) => normalizePersonName(st.name) === normName)
  );
}

const MAX_IMPORT_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_IMPORT_ROWS = 20_000;
const ALLOWED_IMPORT_EXTENSIONS = ['.csv', '.txt', '.xlsx', '.xls'];

export async function parseNexoControlFile(
  file: File,
  existingStudents: Student[],
  existingStaff: StaffMember[] = [],
): Promise<NexoImportPreview> {
  const lowerName = file.name.toLowerCase();
  if (!ALLOWED_IMPORT_EXTENSIONS.some((ext) => lowerName.endsWith(ext))) {
    throw new Error('Formato não suportado. Selecione um arquivo .csv, .txt, .xlsx ou .xls.');
  }
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    throw new Error('Arquivo muito grande (limite máximo de 10 MB para importação).');
  }

  let matrix: unknown[][] = [];

  if (lowerName.endsWith('.csv') || lowerName.endsWith('.txt')) {
    const buffer = await file.arrayBuffer();
    let text = new TextDecoder('utf-8').decode(buffer);
    if (text.includes('\uFFFD')) {
      text = new TextDecoder('iso-8859-1').decode(buffer);
    }
    matrix = parseCsvText(text);
  } else {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, {
      type: 'array',
      cellDates: false,
      cellFormula: false,
      cellHTML: false,
      cellStyles: false,
      cellNF: false,
    });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      throw new Error('Planilha sem abas legíveis.');
    }
    const sheet = workbook.Sheets[firstSheetName];
    matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
  }

  const nonEmptyRows = matrix.filter(
    (row) => Array.isArray(row) && row.some((cell) => String(cell ?? '').trim() !== ''),
  );

  if (nonEmptyRows.length > MAX_IMPORT_ROWS) {
    throw new Error(`Planilha excede o limite de ${MAX_IMPORT_ROWS} linhas.`);
  }

  if (nonEmptyRows.length < 2) {
    throw new Error('O arquivo precisa conter linha de cabeçalho e ao menos 1 aluno.');
  }

  const headers = nonEmptyRows[0].map((cell) => String(cell ?? '').trim());
  const dataRows = nonEmptyRows.slice(1);

  const nameIdx = findColumnIndex(headers, [
    'nome',
    'nome do aluno',
    'aluno',
    'atleta',
    'nome completo',
  ]);
  const birthIdx = findColumnIndex(headers, [
    'data de nascimento',
    'nascimento',
    'data nasc',
    'dt nascimento',
    'dt nasc',
  ]);
  const categoryIdx = findColumnIndex(headers, [
    'categoria',
    'sub',
  ]);
  const statusIdx = findColumnIndex(headers, [
    'status do aluno',
    'situacao do aluno',
    'status',
    'situacao',
    'estado',
    'matricula',
  ]);
  const guardianIdx = findColumnIndex(headers, [
    'nome do responsavel',
    'responsavel',
    'nome responsavel',
    'pai mae',
    'filiacao',
  ]);
  const whatsappIdx = findColumnIndex(headers, [
    'whatsapp responsavel',
    'whatsapp',
    'telefone responsavel',
    'celular responsavel',
    'telefone',
    'celular',
  ]);
  const scheduleIdx = findColumnIndex(headers, [
    'turmas e horarios',
    'turmas',
    'horarios',
    'turma',
    'horario',
  ]);

  if (nameIdx === -1) {
    throw new Error(
      'Coluna "Nome" não encontrada na planilha. Verifique se o arquivo é a exportação padrão do NexoControl.',
    );
  }

  const validRows: ParsedNexoRow[] = [];
  const activeStaffRows: ParsedNexoStaffRow[] = [];
  const toRemove: { incomingName: string; rawStatus: string; existing: Student }[] = [];
  const staffToRemove: { incomingName: string; rawStatus: string; existing: StaffMember }[] = [];
  const removalSeenIds = new Set<string>();
  const staffRemovalSeenIds = new Set<string>();
  let invalidCount = 0;
  let ignoredStaffCount = 0;
  let ignoredInactiveCount = 0;

  for (const row of dataRows) {
    const name = String(row[nameIdx] ?? '').trim();
    const birthDate = birthIdx !== -1 ? parseNexoDate(row[birthIdx]) : '';
    const inactiveMatch = findInactiveTermInRow(row);
    const parsedStatus = statusIdx !== -1 ? parseNexoStatus(row[statusIdx]) : 'Ativo';
    const isInactive = inactiveMatch !== null || parsedStatus !== 'Ativo';

    // 1. Professores / equipe: nunca entram em Matrículas/Docs, mas os ativos são capturados para Aniversariantes
    if (isStaffRow(row)) {
      if (!name) {
        invalidCount++;
        continue;
      }

      ignoredStaffCount++;

      if (isInactive) {
        ignoredInactiveCount++;
        const existingStaffMatch = findMatchingStaff(existingStaff, name, birthDate);
        if (existingStaffMatch && !staffRemovalSeenIds.has(existingStaffMatch.id)) {
          staffRemovalSeenIds.add(existingStaffMatch.id);
          staffToRemove.push({
            incomingName: name,
            rawStatus:
              (statusIdx !== -1 ? String(row[statusIdx] ?? '').trim() : '') ||
              inactiveMatch ||
              parsedStatus,
            existing: existingStaffMatch,
          });
        }
        continue;
      }

      const staffWhatsapp = whatsappIdx !== -1 ? String(row[whatsappIdx] ?? '').trim() : '';
      activeStaffRows.push({
        name,
        birthDate,
        roleLabel: STAFF_BIRTHDAY_GROUP,
        whatsapp: staffWhatsapp,
      });
      continue;
    }

    if (!name) {
      invalidCount++;
      continue;
    }

    // 2. Filtrar alunos desativados / inativos / cancelados / trancados / bloqueados / suspensos
    if (isInactive) {
      ignoredInactiveCount++;
      // Sincronização de desativados: se já estava no painel, marca para exclusão automática
      const existingMatch = findMatchingStudent(existingStudents, name, birthDate);
      if (existingMatch && !removalSeenIds.has(existingMatch.id)) {
        removalSeenIds.add(existingMatch.id);
        toRemove.push({
          incomingName: name,
          rawStatus:
            (statusIdx !== -1 ? String(row[statusIdx] ?? '').trim() : '') ||
            inactiveMatch ||
            parsedStatus,
          existing: existingMatch,
        });
      }
      continue;
    }

    const categoryHint =
      categoryIdx !== -1
        ? parseCategoryHint(row[categoryIdx])
        : scheduleIdx !== -1
          ? parseCategoryHint(row[scheduleIdx])
          : undefined;
    const guardianName = guardianIdx !== -1 ? String(row[guardianIdx] ?? '').trim() : '';
    const whatsapp = whatsappIdx !== -1 ? String(row[whatsappIdx] ?? '').trim() : '';
    const classesSchedule = scheduleIdx !== -1 ? String(row[scheduleIdx] ?? '').trim() : '';

    validRows.push({
      name,
      birthDate,
      categoryHint,
      nexoStatus: 'Ativo',
      hasStatusColumn: statusIdx !== -1,
      guardianName,
      whatsapp,
      classesSchedule,
    });
  }

  const toCreate: ParsedNexoRow[] = [];
  const toMerge: { incoming: ParsedNexoRow; existing: Student }[] = [];

  for (const incoming of validRows) {
    const match = findMatchingStudent(existingStudents, incoming.name, incoming.birthDate);
    if (match && !removalSeenIds.has(match.id)) {
      toMerge.push({ incoming, existing: match });
    } else if (!match) {
      toCreate.push(incoming);
    }
  }

  const staffToCreate: ParsedNexoStaffRow[] = [];
  const staffToMerge: { incoming: ParsedNexoStaffRow; existing: StaffMember }[] = [];

  for (const incomingStaff of activeStaffRows) {
    const match = findMatchingStaff(existingStaff, incomingStaff.name, incomingStaff.birthDate);
    if (match && !staffRemovalSeenIds.has(match.id)) {
      staffToMerge.push({ incoming: incomingStaff, existing: match });
    } else if (!match) {
      staffToCreate.push(incomingStaff);
    }
  }

  const detectedColumns = [
    nameIdx !== -1 ? `Nome (${headers[nameIdx]})` : null,
    birthIdx !== -1 ? `Nascimento (${headers[birthIdx]})` : null,
    categoryIdx !== -1 ? `Categoria (${headers[categoryIdx]})` : null,
    statusIdx !== -1 ? `Status (${headers[statusIdx]})` : null,
    guardianIdx !== -1 ? `Responsável (${headers[guardianIdx]})` : null,
    whatsappIdx !== -1 ? `WhatsApp (${headers[whatsappIdx]})` : null,
    scheduleIdx !== -1 ? `Turmas (${headers[scheduleIdx]})` : null,
  ].filter(Boolean) as string[];

  return {
    fileName: file.name,
    totalRowsRead: dataRows.length,
    validRows,
    toCreate,
    toMerge,
    toRemove,
    activeStaffRows,
    staffToCreate,
    staffToMerge,
    staffToRemove,
    invalidCount,
    ignoredStaffCount,
    ignoredInactiveCount,
    detectedColumns,
  };
}

/**
 * Mescla os dados importados do NexoControl:
 * - Alunos desativados encontrados no painel: removidos automaticamente da lista ativa.
 * - Alunos ativos já existentes: preserva checklist de matrícula, dossiê de documentos,
 *   numeração de camisas e elegibilidade locais, atualizando apenas dados cadastrais.
 * - Alunos ativos novos: aplica o modo de documentos escolhido ('docs_ok' ou 'docs_pending').
 */
export function applyMergedNexoImport(
  existingStudents: Student[],
  preview: NexoImportPreview,
  newStudentDocMode: NexoNewStudentDocMode = 'docs_ok',
): Student[] {
  const now = new Date().toISOString();
  const removeIds = new Set(preview.toRemove.map((r) => r.existing.id));
  const updatedList = existingStudents.filter((s) => !removeIds.has(s.id));

  for (const { incoming, existing } of preview.toMerge) {
    const idx = updatedList.findIndex((s) => s.id === existing.id);
    if (idx === -1) continue;
    const current = updatedList[idx];
    const resolvedBirthDate = incoming.birthDate || current.birthDate;
    const resolvedCategory =
      current.category === 'Turma Mista'
        ? 'Turma Mista'
        : resolvedBirthDate
          ? calculateCategory(resolvedBirthDate)
          : incoming.categoryHint ?? current.category;

    updatedList[idx] = {
      ...current,
      name: incoming.name,
      birthDate: resolvedBirthDate,
      category: resolvedCategory,
      nexoStatus: 'Ativo',
      guardianName: incoming.guardianName || current.guardianName,
      whatsapp: incoming.whatsapp || current.whatsapp,
      classesSchedule: incoming.classesSchedule || current.classesSchedule,
      // Preserva integralmente checklist de matrícula, dossiê de documentos e validades já marcados
      checklist: { ...current.checklist },
      documents: { ...current.documents },
      documentValidity: { ...(current.documentValidity ?? {}) },
      updatedAt: now,
    };
  }

  for (const incoming of preview.toCreate) {
    const checklist = createEmptyChecklist();
    checklist.nexoRegistered = true;

    const documents =
      newStudentDocMode === 'docs_ok'
        ? createAllDocumentsCompleted()
        : createEmptyDocuments();

    const resolvedCategory = incoming.birthDate
      ? calculateCategory(incoming.birthDate)
      : incoming.categoryHint ?? 'Sub 09';

    updatedList.push({
      id: generateId('stu'),
      name: incoming.name,
      birthDate: incoming.birthDate,
      category: resolvedCategory,
      guardianName: incoming.guardianName || 'Responsável (NexoControl)',
      whatsapp: incoming.whatsapp,
      nexoStatus: 'Ativo',
      classesSchedule: incoming.classesSchedule,
      checklist,
      documents,
      documentValidity: {},
      championship: {
        uniformUpdated: false,
        registeredOnSite: false,
      },
      jerseyNumber: null,
      jerseyOrigin: null,
      createdAt: now,
      updatedAt: now,
      isDemo: false,
    });
  }

  return updatedList;
}

export function applyMergedNexoStaffImport(
  existingStaff: StaffMember[],
  preview: NexoImportPreview,
): StaffMember[] {
  const now = new Date().toISOString();
  const removeIds = new Set(preview.staffToRemove.map((r) => r.existing.id));
  const updatedList = existingStaff.filter((s) => !removeIds.has(s.id));

  for (const { incoming, existing } of preview.staffToMerge) {
    const idx = updatedList.findIndex((s) => s.id === existing.id);
    if (idx === -1) continue;
    const current = updatedList[idx];
    updatedList[idx] = {
      ...current,
      name: incoming.name,
      birthDate: incoming.birthDate || current.birthDate,
      roleLabel: incoming.roleLabel || STAFF_BIRTHDAY_GROUP,
      whatsapp: incoming.whatsapp || current.whatsapp || '',
      nexoStatus: 'Ativo',
      updatedAt: now,
    };
  }

  for (const incoming of preview.staffToCreate) {
    updatedList.push({
      id: generateId('stf'),
      name: incoming.name,
      birthDate: incoming.birthDate,
      roleLabel: incoming.roleLabel || STAFF_BIRTHDAY_GROUP,
      whatsapp: incoming.whatsapp,
      nexoStatus: 'Ativo',
      createdAt: now,
      updatedAt: now,
    });
  }

  return updatedList;
}

export function downloadSampleNexoCsv(): void {
  const now = new Date();
  const currentMonth = String(now.getMonth() + 1).padStart(2, '0');
  const csvContent = [
    'Nome;Data de Nascimento;Status do Aluno;WhatsApp Responsável;Turmas e Horários',
    `Bernardo Costa Lima;14/${currentMonth}/2015;Ativo;(21) 99812-3401;Ter/Qui 17h30 - Sub 11`,
    'Enzo Gabriel Ferreira;22/04/2017;Ativo;(21) 99744-8820;Seg/Qua 18h30 - Sub 09',
    'Caio Henrique Oliveira;09/08/2013;Ativo;(21) 99610-5519;Ter/Qui 19h00 - Sub 13',
    `Prof. Ricardo Almeida;19/${currentMonth}/1988;Ativo;;Professor - Comissão Técnica`,
  ].join('\n');

  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'modelo_exportacao_nexocontrol.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
