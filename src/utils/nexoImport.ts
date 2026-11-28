import * as XLSX from 'xlsx';
import {
  NexoStudentStatus,
  Student,
  createEmptyChecklist,
  createEmptyDocuments,
} from '../types/academy';
import { calculateCategory, generateId } from './category';

export interface ParsedNexoRow {
  name: string;
  birthDate: string; // YYYY-MM-DD
  nexoStatus: NexoStudentStatus;
  whatsapp: string;
  classesSchedule: string;
}

export interface NexoImportPreview {
  fileName: string;
  totalRowsRead: number;
  validRows: ParsedNexoRow[];
  toCreate: ParsedNexoRow[];
  toMerge: { incoming: ParsedNexoRow; existing: Student }[];
  invalidCount: number;
  detectedColumns: string[];
}

function normalizeHeader(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function normalizePersonName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function parseNexoDate(raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') return '';

  if (typeof raw === 'number' && raw > 10000 && raw < 90000) {
    // Excel serial date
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
  if (str.includes('inativ') || str.includes('cancel') || str.includes('desist')) {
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

export async function parseNexoControlFile(
  file: File,
  existingStudents: Student[],
): Promise<NexoImportPreview> {
  const lowerName = file.name.toLowerCase();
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
    const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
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
  const statusIdx = findColumnIndex(headers, [
    'status do aluno',
    'status',
    'situacao',
    'matricula',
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
  let invalidCount = 0;

  for (const row of dataRows) {
    const name = String(row[nameIdx] ?? '').trim();
    if (!name) {
      invalidCount++;
      continue;
    }

    const birthDate = birthIdx !== -1 ? parseNexoDate(row[birthIdx]) : '';
    const nexoStatus = statusIdx !== -1 ? parseNexoStatus(row[statusIdx]) : 'Ativo';
    const whatsapp = whatsappIdx !== -1 ? String(row[whatsappIdx] ?? '').trim() : '';
    const classesSchedule = scheduleIdx !== -1 ? String(row[scheduleIdx] ?? '').trim() : '';

    validRows.push({
      name,
      birthDate,
      nexoStatus,
      whatsapp,
      classesSchedule,
    });
  }

  const toCreate: ParsedNexoRow[] = [];
  const toMerge: { incoming: ParsedNexoRow; existing: Student }[] = [];

  for (const incoming of validRows) {
    const normName = normalizePersonName(incoming.name);
    const match = existingStudents.find((st) => {
      const sameName = normalizePersonName(st.name) === normName;
      if (!sameName) return false;
      if (incoming.birthDate && st.birthDate) {
        return incoming.birthDate === st.birthDate;
      }
      return true;
    });

    if (match) {
      toMerge.push({ incoming, existing: match });
    } else {
      toCreate.push(incoming);
    }
  }

  const detectedColumns = [
    nameIdx !== -1 ? `Nome (${headers[nameIdx]})` : null,
    birthIdx !== -1 ? `Nascimento (${headers[birthIdx]})` : null,
    statusIdx !== -1 ? `Status (${headers[statusIdx]})` : null,
    whatsappIdx !== -1 ? `WhatsApp (${headers[whatsappIdx]})` : null,
    scheduleIdx !== -1 ? `Turmas (${headers[scheduleIdx]})` : null,
  ].filter(Boolean) as string[];

  return {
    fileName: file.name,
    totalRowsRead: dataRows.length,
    validRows,
    toCreate,
    toMerge,
    invalidCount,
    detectedColumns,
  };
}

/**
 * Mescla os dados importados do NexoControl preservando todos os checklists,
 * dossiê de documentos, numeração de camisas e elegibilidade locais.
 */
export function applyMergedNexoImport(
  existingStudents: Student[],
  preview: NexoImportPreview,
): Student[] {
  const now = new Date().toISOString();
  const updatedList = [...existingStudents];

  for (const { incoming, existing } of preview.toMerge) {
    const idx = updatedList.findIndex((s) => s.id === existing.id);
    if (idx === -1) continue;
    const current = updatedList[idx];
    const resolvedBirthDate = incoming.birthDate || current.birthDate;

    updatedList[idx] = {
      ...current,
      name: incoming.name,
      birthDate: resolvedBirthDate,
      category: resolvedBirthDate ? calculateCategory(resolvedBirthDate) : current.category,
      nexoStatus: incoming.nexoStatus,
      whatsapp: incoming.whatsapp || current.whatsapp,
      classesSchedule: incoming.classesSchedule || current.classesSchedule,
      checklist: {
        ...current.checklist,
        nexoRegistered: true,
      },
      updatedAt: now,
    };
  }

  for (const incoming of preview.toCreate) {
    const checklist = createEmptyChecklist();
    checklist.nexoRegistered = true;

    updatedList.push({
      id: generateId('stu'),
      name: incoming.name,
      birthDate: incoming.birthDate,
      category: calculateCategory(incoming.birthDate),
      guardianName: 'Responsável (NexoControl)',
      whatsapp: incoming.whatsapp,
      nexoStatus: incoming.nexoStatus,
      classesSchedule: incoming.classesSchedule,
      checklist,
      documents: createEmptyDocuments(),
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

export function downloadSampleNexoCsv(): void {
  const now = new Date();
  const currentMonth = String(now.getMonth() + 1).padStart(2, '0');
  const csvContent = [
    'Nome;Data de Nascimento;Status do Aluno;WhatsApp Responsável;Turmas e Horários',
    `Bernardo Costa Lima;14/${currentMonth}/2015;Ativo;(21) 99812-3401;Ter/Qui 17h30 - Sub 11`,
    'Enzo Gabriel Ferreira;22/04/2017;Ativo;(21) 99744-8820;Seg/Qua 18h30 - Sub 09',
    'Caio Henrique Oliveira;09/08/2013;Ativo;(21) 99610-5519;Ter/Qui 19h00 - Sub 13',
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
