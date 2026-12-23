import {
  AcademyData,
  CATEGORIES,
  Category,
  CustomMessageTemplate,
  DEFAULT_BIRTHDAY_ART_CONFIG,
  DEFAULT_GENERAL_GROUP_LINK,
  DEFAULT_GROUP_LINKS,
  DEFAULT_TEMPLATES,
  DeskNote,
  DeskNotePriority,
  DocumentChecklist,
  DocumentKey,
  DocumentValidityMap,
  JERSEY_ORIGINS,
  JerseyOrigin,
  LOOSE_PIECES,
  LoosePieceType,
  MessageTemplates,
  STAFF_BIRTHDAY_GROUP,
  STUDENT_CATEGORIES,
  StaffMember,
  Student,
  StudentCategory,
  TRIAL_STATUSES,
  TrialClass,
  TrialStatus,
  UNIFORM_MODALITIES,
  UNIFORM_ORDER_STATUSES,
  UNIFORM_SIZES,
  UniformModality,
  UniformOrder,
  UniformOrderStatus,
  UniformSize,
  VALIDITY_DOCUMENT_KEYS,
  buildDefaultMessageTemplates,
} from '../types/academy';
import { addMonthsIso } from '../utils/category';
import { createSeedData } from '../data/seedData';

const STORAGE_KEY = 'vasco_academy_bangu_panel_v1';
const MAX_BACKUP_JSON_CHARS = 10 * 1024 * 1024;
const MAX_BG_DATA_URL_CHARS = 2_500_000;
const SAFE_RASTER_DATA_URL_RE =
  /^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;
const FORBIDDEN_RECORD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function sanitizeBackgroundDataUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_BG_DATA_URL_CHARS) return null;
  return SAFE_RASTER_DATA_URL_RE.test(trimmed) ? trimmed : null;
}

function sanitizeStudentCategory(
  raw: unknown,
  fallback: StudentCategory = 'Sub 09',
): StudentCategory {
  return typeof raw === 'string' &&
    (STUDENT_CATEGORIES as readonly string[]).includes(raw)
    ? (raw as StudentCategory)
    : fallback;
}

function sanitizeUniformSize(raw: unknown): UniformSize | '' {
  return typeof raw === 'string' &&
    (UNIFORM_SIZES as readonly string[]).includes(raw)
    ? (raw as UniformSize)
    : '';
}

function sanitizeHiddenByMonth(raw: unknown): Record<string, string[]> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const result: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (FORBIDDEN_RECORD_KEYS.has(key) || !/^(?:[0-9]|1[01])$/.test(key)) continue;
    if (Array.isArray(value)) {
      result[key] = value.filter((item): item is string => typeof item === 'string');
    }
  }
  return result;
}

function sanitizeGroupLinks(raw: unknown): Record<Category, string> {
  const result = { ...DEFAULT_GROUP_LINKS };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return result;
  }
  const obj = raw as Record<string, unknown>;
  for (const cat of CATEGORIES) {
    if (Object.prototype.hasOwnProperty.call(obj, cat) && typeof obj[cat] === 'string') {
      result[cat] = obj[cat] as string;
    }
  }
  return result;
}

function sanitizeTemplates(raw: unknown): MessageTemplates {
  const obj =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  return {
    welcome: typeof obj.welcome === 'string' ? obj.welcome : DEFAULT_TEMPLATES.welcome,
    trialConfirmation:
      typeof obj.trialConfirmation === 'string'
        ? obj.trialConfirmation
        : DEFAULT_TEMPLATES.trialConfirmation,
    uniformArrived:
      typeof obj.uniformArrived === 'string'
        ? obj.uniformArrived
        : DEFAULT_TEMPLATES.uniformArrived,
    documentReminder:
      typeof obj.documentReminder === 'string'
        ? obj.documentReminder
        : DEFAULT_TEMPLATES.documentReminder,
  };
}

/**
 * Interface modular de repositório pronta para futura sincronização com Supabase.
 * A UI consome apenas este contrato, permitindo trocar LocalStorage por Supabase
 * sem alterar os componentes das 4 abas.
 */
export interface AcademyRepository {
  load(): AcademyData;
  save(data: AcademyData): void;
  exportJson(data: AcademyData): string;
  parseBackupJson(jsonText: string): AcademyData;
}

export function isCloudPayloadEmpty(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return true;
  }
  const obj = raw as Record<string, unknown>;
  const keys = Object.keys(obj);
  if (keys.length === 0) return true;

  const hasKnownSection =
    Array.isArray(obj.trials) ||
    Array.isArray(obj.students) ||
    Array.isArray(obj.staffMembers) ||
    Array.isArray(obj.uniformOrders) ||
    Array.isArray(obj.deskNotes) ||
    (obj.settings !== undefined && obj.settings !== null && typeof obj.settings === 'object');

  return !hasKnownSection;
}

function normalizeStudent(raw: unknown): Student | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const student = raw as Partial<Student>;
  if (typeof student.id !== 'string' || !student.id.trim()) return null;
  if (typeof student.name !== 'string' || !student.name.trim()) return null;

  const rawDocs =
    student.documents && typeof student.documents === 'object'
      ? (student.documents as Partial<Record<DocumentKey, boolean>>)
      : {};

  const documents: DocumentChecklist = {
    rgAluno: Boolean(rawDocs.rgAluno),
    certidao: Boolean(rawDocs.certidao),
    rgResp: Boolean(rawDocs.rgResp),
    comprovRes: Boolean(rawDocs.comprovRes),
    decEscolar: Boolean(rawDocs.decEscolar),
    eletrocardiograma: Boolean(rawDocs.eletrocardiograma),
    atestadoMedico: Boolean(rawDocs.atestadoMedico),
    contratoAssinado: Boolean(rawDocs.contratoAssinado),
  };

  const rawValidity =
    student.documentValidity && typeof student.documentValidity === 'object'
      ? student.documentValidity
      : {};
  const documentValidity: DocumentValidityMap = {};
  for (const key of VALIDITY_DOCUMENT_KEYS) {
    const rec = rawValidity[key];
    if (
      rec &&
      typeof rec === 'object' &&
      typeof rec.issuedAt === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(rec.issuedAt)
    ) {
      documentValidity[key] = {
        issuedAt: rec.issuedAt,
        expiresAt:
          typeof rec.expiresAt === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(rec.expiresAt)
            ? rec.expiresAt
            : addMonthsIso(rec.issuedAt, 6),
      };
    }
  }

  const rawChecklist =
    student.checklist && typeof student.checklist === 'object'
      ? student.checklist
      : ({} as Partial<Student['checklist']>);
  const rawChamp =
    student.championship && typeof student.championship === 'object'
      ? student.championship
      : ({} as Partial<Student['championship']>);

  const jerseySize = sanitizeUniformSize(rawChamp.jerseySize);
  const registeredCategory =
    rawChamp.registeredCategory &&
    (STUDENT_CATEGORIES as readonly string[]).includes(rawChamp.registeredCategory)
      ? rawChamp.registeredCategory
      : undefined;

  const jerseyNumber =
    typeof student.jerseyNumber === 'number' &&
    Number.isInteger(student.jerseyNumber) &&
    student.jerseyNumber >= 1 &&
    student.jerseyNumber <= 99
      ? student.jerseyNumber
      : null;

  const jerseyOrigin: JerseyOrigin | null =
    typeof student.jerseyOrigin === 'string' &&
    (JERSEY_ORIGINS as readonly string[]).includes(student.jerseyOrigin)
      ? (student.jerseyOrigin as JerseyOrigin)
      : null;

  const now = new Date().toISOString();

  return {
    id: student.id.trim(),
    name: student.name.trim(),
    birthDate: typeof student.birthDate === 'string' ? student.birthDate : '',
    category: sanitizeStudentCategory(student.category),
    guardianName: typeof student.guardianName === 'string' ? student.guardianName : '',
    whatsapp: typeof student.whatsapp === 'string' ? student.whatsapp : '',
    nexoStatus:
      student.nexoStatus === 'Inativo' || student.nexoStatus === 'Trancado'
        ? student.nexoStatus
        : 'Ativo',
    classesSchedule:
      typeof student.classesSchedule === 'string' ? student.classesSchedule : '',
    checklist: {
      nexoRegistered: Boolean(rawChecklist.nexoRegistered),
      welcomeSent: Boolean(rawChecklist.welcomeSent),
      groupInviteSent: Boolean(rawChecklist.groupInviteSent),
      uniformOrdered: Boolean(rawChecklist.uniformOrdered),
    },
    documents,
    documentValidity,
    championship: {
      uniformUpdated: Boolean(rawChamp.uniformUpdated),
      registeredOnSite: Boolean(rawChamp.registeredOnSite),
      ...(jerseySize ? { jerseySize } : {}),
      ...(registeredCategory ? { registeredCategory } : {}),
      ...(typeof rawChamp.notes === 'string' && rawChamp.notes.trim()
        ? { notes: rawChamp.notes.trim() }
        : {}),
    },
    jerseyNumber,
    jerseyOrigin,
    createdAt: typeof student.createdAt === 'string' ? student.createdAt : now,
    updatedAt: typeof student.updatedAt === 'string' ? student.updatedAt : now,
    ...(typeof student.isDemo === 'boolean' ? { isDemo: student.isDemo } : {}),
  };
}

function normalizeTrial(raw: unknown): TrialClass | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const trial = raw as Partial<TrialClass>;
  if (typeof trial.id !== 'string' || !trial.id.trim()) return null;
  if (typeof trial.studentName !== 'string' || !trial.studentName.trim()) return null;

  const status: TrialStatus =
    typeof trial.status === 'string' &&
    (TRIAL_STATUSES as readonly string[]).includes(trial.status)
      ? (trial.status as TrialStatus)
      : 'Agendada';

  return {
    id: trial.id.trim(),
    studentName: trial.studentName.trim(),
    birthDate: typeof trial.birthDate === 'string' ? trial.birthDate : '',
    category: sanitizeStudentCategory(trial.category),
    guardianName: typeof trial.guardianName === 'string' ? trial.guardianName : '',
    whatsapp: typeof trial.whatsapp === 'string' ? trial.whatsapp : '',
    scheduledDate: typeof trial.scheduledDate === 'string' ? trial.scheduledDate : '',
    scheduledTime: typeof trial.scheduledTime === 'string' ? trial.scheduledTime : '',
    ...(typeof trial.notes === 'string' && trial.notes.trim()
      ? { notes: trial.notes.trim() }
      : {}),
    status,
    ...(typeof trial.convertedStudentId === 'string' && trial.convertedStudentId.trim()
      ? { convertedStudentId: trial.convertedStudentId.trim() }
      : {}),
    createdAt:
      typeof trial.createdAt === 'string' ? trial.createdAt : new Date().toISOString(),
    ...(typeof trial.isDemo === 'boolean' ? { isDemo: trial.isDemo } : {}),
  };
}

function normalizeUniformOrder(raw: unknown): UniformOrder | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const order = raw as Partial<UniformOrder>;
  if (typeof order.id !== 'string' || !order.id.trim()) return null;
  if (typeof order.studentName !== 'string' || !order.studentName.trim()) return null;

  const modality: UniformModality =
    typeof order.modality === 'string' &&
    (UNIFORM_MODALITIES as readonly string[]).includes(order.modality)
      ? (order.modality as UniformModality)
      : 'Kit Linha';

  const loosePiece: LoosePieceType | undefined =
    typeof order.loosePiece === 'string' &&
    (LOOSE_PIECES as readonly string[]).includes(order.loosePiece)
      ? (order.loosePiece as LoosePieceType)
      : undefined;

  const size: UniformSize =
    typeof order.size === 'string' &&
    (UNIFORM_SIZES as readonly string[]).includes(order.size)
      ? (order.size as UniformSize)
      : '10 Anos';

  const status: UniformOrderStatus =
    typeof order.status === 'string' &&
    (UNIFORM_ORDER_STATUSES as readonly string[]).includes(order.status)
      ? (order.status as UniformOrderStatus)
      : 'Fila Quinta';

  const shirtNumber =
    typeof order.shirtNumber === 'number' &&
    Number.isInteger(order.shirtNumber) &&
    order.shirtNumber >= 1 &&
    order.shirtNumber <= 99
      ? order.shirtNumber
      : null;

  const now = new Date().toISOString();

  return {
    id: order.id.trim(),
    ...(typeof order.studentId === 'string' && order.studentId.trim()
      ? { studentId: order.studentId.trim() }
      : {}),
    studentName: order.studentName.trim(),
    category: sanitizeStudentCategory(order.category),
    guardianName: typeof order.guardianName === 'string' ? order.guardianName : '',
    whatsapp: typeof order.whatsapp === 'string' ? order.whatsapp : '',
    paymentStatus: order.paymentStatus === 'Pendente' ? 'Pendente' : 'Pago',
    modality,
    ...(loosePiece ? { loosePiece } : {}),
    size,
    ...(shirtNumber !== null ? { shirtNumber } : {}),
    status,
    ...(typeof order.notes === 'string' && order.notes.trim()
      ? { notes: order.notes.trim() }
      : {}),
    createdAt: typeof order.createdAt === 'string' ? order.createdAt : now,
    updatedAt: typeof order.updatedAt === 'string' ? order.updatedAt : now,
    ...(typeof order.isDemo === 'boolean' ? { isDemo: order.isDemo } : {}),
  };
}

const VALID_NOTE_PRIORITIES: readonly DeskNotePriority[] = ['alta', 'media', 'baixa'];

function normalizeDeskNote(raw: unknown): DeskNote | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const note = raw as Partial<DeskNote>;
  if (typeof note.id !== 'string' || !note.id.trim()) return null;

  const rawTitle = typeof note.title === 'string' ? note.title.trim() : '';
  const rawLegacyText = typeof note.text === 'string' ? note.text.trim() : '';
  const title = rawTitle || rawLegacyText;
  if (!title) return null;

  const details =
    typeof note.details === 'string' && note.details.trim()
      ? note.details.trim()
      : undefined;

  const priority: DeskNotePriority =
    typeof note.priority === 'string' &&
    VALID_NOTE_PRIORITIES.includes(note.priority as DeskNotePriority)
      ? (note.priority as DeskNotePriority)
      : 'media';

  return {
    id: note.id.trim(),
    title,
    ...(details ? { details } : {}),
    priority,
    text: title,
    done: Boolean(note.done),
    createdAt:
      typeof note.createdAt === 'string' ? note.createdAt : new Date().toISOString(),
    ...(typeof note.updatedAt === 'string' ? { updatedAt: note.updatedAt } : {}),
    ...(typeof note.isDemo === 'boolean' ? { isDemo: note.isDemo } : {}),
  };
}

function normalizeStaffMember(raw: unknown): StaffMember | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const staff = raw as Partial<StaffMember>;
  const id = typeof staff.id === 'string' ? staff.id.trim() : '';
  const name = typeof staff.name === 'string' ? staff.name.trim() : '';
  if (!id || !name) return null;

  return {
    id,
    name,
    birthDate: typeof staff.birthDate === 'string' ? staff.birthDate : '',
    roleLabel:
      typeof staff.roleLabel === 'string' && staff.roleLabel.trim()
        ? staff.roleLabel.trim()
        : STAFF_BIRTHDAY_GROUP,
    whatsapp: typeof staff.whatsapp === 'string' ? staff.whatsapp.trim() : '',
    nexoStatus:
      staff.nexoStatus === 'Inativo' || staff.nexoStatus === 'Trancado'
        ? staff.nexoStatus
        : 'Ativo',
    createdAt: typeof staff.createdAt === 'string' ? staff.createdAt : new Date().toISOString(),
    updatedAt: typeof staff.updatedAt === 'string' ? staff.updatedAt : new Date().toISOString(),
  };
}

export function hydrateData(raw: Partial<AcademyData> | null | undefined): AcademyData {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createSeedData();
  }

  const mergedTemplates = sanitizeTemplates(raw.settings?.templates);

  let messageTemplates: CustomMessageTemplate[];
  if (Array.isArray(raw.settings?.messageTemplates)) {
    messageTemplates = raw.settings.messageTemplates
      .filter((t) => t && typeof t === 'object' && typeof t.id === 'string')
      .map((t) => ({
        id: t.id,
        title: typeof t.title === 'string' ? t.title : 'Modelo sem título',
        body: typeof t.body === 'string' ? t.body : '',
        ...(t.builtInKey === 'welcome' ||
        t.builtInKey === 'trialConfirmation' ||
        t.builtInKey === 'uniformArrived' ||
        t.builtInKey === 'documentReminder'
          ? { builtInKey: t.builtInKey }
          : {}),
        ...(Array.isArray(t.variables)
          ? {
              variables: t.variables.filter(
                (v): v is string => typeof v === 'string',
              ),
            }
          : {}),
      }));
  } else {
    messageTemplates = buildDefaultMessageTemplates(mergedTemplates);
  }

  const rawArt =
    raw.settings?.birthdayArt &&
    typeof raw.settings.birthdayArt === 'object' &&
    !Array.isArray(raw.settings.birthdayArt)
      ? raw.settings.birthdayArt
      : undefined;

  return {
    schemaVersion: typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 1,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
    ...(typeof raw.lastUpdatedBy === 'string'
      ? { lastUpdatedBy: raw.lastUpdatedBy }
      : {}),
    ...(typeof raw.lastUpdatedAt === 'number' && Number.isFinite(raw.lastUpdatedAt)
      ? { lastUpdatedAt: raw.lastUpdatedAt }
      : {}),
    trials: Array.isArray(raw.trials)
      ? raw.trials.map(normalizeTrial).filter((t): t is TrialClass => t !== null)
      : [],
    students: Array.isArray(raw.students)
      ? raw.students.map(normalizeStudent).filter((s): s is Student => s !== null)
      : [],
    staffMembers: Array.isArray(raw.staffMembers)
      ? raw.staffMembers
          .map(normalizeStaffMember)
          .filter((s): s is StaffMember => s !== null)
      : [],
    uniformOrders: Array.isArray(raw.uniformOrders)
      ? raw.uniformOrders
          .map(normalizeUniformOrder)
          .filter((u): u is UniformOrder => u !== null)
      : [],
    deskNotes: Array.isArray(raw.deskNotes)
      ? raw.deskNotes.map(normalizeDeskNote).filter((n): n is DeskNote => n !== null)
      : [],
    settings: {
      generalGroupLink:
        typeof raw.settings?.generalGroupLink === 'string'
          ? raw.settings.generalGroupLink
          : DEFAULT_GENERAL_GROUP_LINK,
      groupLinks: sanitizeGroupLinks(raw.settings?.groupLinks),
      templates: mergedTemplates,
      messageTemplates,
      birthdayArt: {
        backgroundDataUrl: sanitizeBackgroundDataUrl(rawArt?.backgroundDataUrl),
        namesYPercent: clampNumber(
          rawArt?.namesYPercent,
          18,
          75,
          DEFAULT_BIRTHDAY_ART_CONFIG.namesYPercent,
        ),
        fontSize: clampNumber(
          rawArt?.fontSize,
          18,
          44,
          DEFAULT_BIRTHDAY_ART_CONFIG.fontSize,
        ),
        monthYPercent: clampNumber(
          rawArt?.monthYPercent,
          5,
          45,
          DEFAULT_BIRTHDAY_ART_CONFIG.monthYPercent,
        ),
        showMonthName:
          typeof rawArt?.showMonthName === 'boolean'
            ? rawArt.showMonthName
            : DEFAULT_BIRTHDAY_ART_CONFIG.showMonthName,
        hiddenByMonth: sanitizeHiddenByMonth(rawArt?.hiddenByMonth),
      },
    },
  };
}

export class LocalStorageAcademyRepository implements AcademyRepository {
  load(): AcademyData {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (!stored) {
        const seed = createSeedData();
        this.save(seed);
        return seed;
      }
      const parsed = JSON.parse(stored) as Partial<AcademyData>;
      return hydrateData(parsed);
    } catch {
      const seed = createSeedData();
      this.save(seed);
      return seed;
    }
  }

  save(data: AcademyData): void {
    try {
      const payload: AcademyData = {
        ...data,
        updatedAt: new Date().toISOString(),
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (error) {
      console.error('Falha ao salvar dados no localStorage:', error);
    }
  }

  exportJson(data: AcademyData): string {
    return JSON.stringify(
      {
        ...data,
        exportedAt: new Date().toISOString(),
        source: 'Vasco Academy Bangu — Painel Operacional',
      },
      null,
      2,
    );
  }

  parseBackupJson(jsonText: string): AcademyData {
    if (jsonText.length > MAX_BACKUP_JSON_CHARS) {
      throw new Error('O arquivo JSON excede o limite máximo de 10 MB.');
    }
    const parsed = JSON.parse(jsonText) as Partial<AcademyData>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      Array.isArray(parsed) ||
      (!Array.isArray(parsed.students) &&
        !Array.isArray(parsed.trials) &&
        !Array.isArray(parsed.uniformOrders))
    ) {
      throw new Error('Arquivo JSON inválido ou incompatível com o backup do painel.');
    }
    return hydrateData(parsed);
  }
}

export const academyRepository: AcademyRepository = new LocalStorageAcademyRepository();

export function downloadBackupFile(data: AcademyData): void {
  const json = academyRepository.exportJson(data);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const dateTag = new Date().toISOString().slice(0, 10);
  const a = document.createElement('a');
  a.href = url;
  a.download = `backup-vasco-academy-bangu-${dateTag}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
