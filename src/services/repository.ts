import {
  AcademyData,
  CustomMessageTemplate,
  DEFAULT_BIRTHDAY_ART_CONFIG,
  DEFAULT_GENERAL_GROUP_LINK,
  DEFAULT_GROUP_LINKS,
  DEFAULT_TEMPLATES,
  DocumentChecklist,
  DocumentKey,
  DocumentValidityMap,
  STAFF_BIRTHDAY_GROUP,
  StaffMember,
  Student,
  VALIDITY_DOCUMENT_KEYS,
  buildDefaultMessageTemplates,
} from '../types/academy';
import { addMonthsIso } from '../utils/category';
import { createSeedData } from '../data/seedData';

const STORAGE_KEY = 'vasco_academy_bangu_panel_v1';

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

function normalizeStudent(student: Student): Student {
  const rawDocs = (student.documents ?? {}) as Partial<Record<DocumentKey, boolean>>;
  const hadAllLegacyDocs =
    Boolean(rawDocs.rgAluno) &&
    Boolean(rawDocs.certidao) &&
    Boolean(rawDocs.rgResp) &&
    Boolean(rawDocs.comprovRes) &&
    Boolean(rawDocs.decEscolar) &&
    Boolean(rawDocs.eletrocardiograma) &&
    Boolean(rawDocs.atestadoMedico) &&
    Boolean(rawDocs.contratoAssinado);

  const documents: DocumentChecklist = {
    rgAluno: Boolean(rawDocs.rgAluno),
    certidao: Boolean(rawDocs.certidao),
    rgResp: Boolean(rawDocs.rgResp),
    comprovRes: Boolean(rawDocs.comprovRes),
    decEscolar: Boolean(rawDocs.decEscolar),
    eletrocardiograma: Boolean(rawDocs.eletrocardiograma),
    atestadoMedico: Boolean(rawDocs.atestadoMedico),
    laudo: typeof rawDocs.laudo === 'boolean' ? rawDocs.laudo : hadAllLegacyDocs,
    contratoAssinado: Boolean(rawDocs.contratoAssinado),
  };

  const rawValidity = student.documentValidity ?? {};
  const documentValidity: DocumentValidityMap = {};
  for (const key of VALIDITY_DOCUMENT_KEYS) {
    const rec = rawValidity[key];
    if (
      rec &&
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

  return {
    ...student,
    documents,
    documentValidity,
    championship: {
      uniformUpdated: Boolean(student.championship?.uniformUpdated),
      registeredOnSite: Boolean(student.championship?.registeredOnSite),
      ...(student.championship?.jerseySize
        ? { jerseySize: student.championship.jerseySize }
        : {}),
      ...(student.championship?.registeredCategory
        ? { registeredCategory: student.championship.registeredCategory }
        : {}),
      ...(typeof student.championship?.notes === 'string' &&
      student.championship.notes.trim()
        ? { notes: student.championship.notes.trim() }
        : {}),
    },
  };
}

function normalizeStaffMember(staff: StaffMember): StaffMember {
  return {
    id: String(staff.id ?? ''),
    name: String(staff.name ?? '').trim(),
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
  if (!raw || typeof raw !== 'object') {
    return createSeedData();
  }

  const mergedTemplates = {
    ...DEFAULT_TEMPLATES,
    ...(raw.settings?.templates ?? {}),
  };

  let messageTemplates: CustomMessageTemplate[];
  if (Array.isArray(raw.settings?.messageTemplates)) {
    messageTemplates = raw.settings.messageTemplates
      .filter((t) => t && typeof t === 'object' && typeof t.id === 'string')
      .map((t) => ({
        id: t.id,
        title: typeof t.title === 'string' ? t.title : 'Modelo sem título',
        body: typeof t.body === 'string' ? t.body : '',
        ...(t.builtInKey ? { builtInKey: t.builtInKey } : {}),
        ...(Array.isArray(t.variables) ? { variables: t.variables } : {}),
      }));
  } else {
    messageTemplates = buildDefaultMessageTemplates(mergedTemplates);
  }

  return {
    schemaVersion: typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 1,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
    trials: Array.isArray(raw.trials) ? raw.trials : [],
    students: Array.isArray(raw.students) ? raw.students.map(normalizeStudent) : [],
    staffMembers: Array.isArray(raw.staffMembers)
      ? raw.staffMembers.map(normalizeStaffMember).filter((s) => s.id && s.name)
      : [],
    uniformOrders: Array.isArray(raw.uniformOrders) ? raw.uniformOrders : [],
    deskNotes: Array.isArray(raw.deskNotes) ? raw.deskNotes : [],
    settings: {
      generalGroupLink:
        typeof raw.settings?.generalGroupLink === 'string'
          ? raw.settings.generalGroupLink
          : DEFAULT_GENERAL_GROUP_LINK,
      groupLinks: {
        ...DEFAULT_GROUP_LINKS,
        ...(raw.settings?.groupLinks ?? {}),
      },
      templates: mergedTemplates,
      messageTemplates,
      birthdayArt: {
        ...DEFAULT_BIRTHDAY_ART_CONFIG,
        ...(raw.settings?.birthdayArt ?? {}),
        showMonthName:
          typeof raw.settings?.birthdayArt?.showMonthName === 'boolean'
            ? raw.settings.birthdayArt.showMonthName
            : DEFAULT_BIRTHDAY_ART_CONFIG.showMonthName,
        hiddenByMonth:
          raw.settings?.birthdayArt?.hiddenByMonth &&
          typeof raw.settings.birthdayArt.hiddenByMonth === 'object' &&
          !Array.isArray(raw.settings.birthdayArt.hiddenByMonth)
            ? raw.settings.birthdayArt.hiddenByMonth
            : {},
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
    const parsed = JSON.parse(jsonText) as Partial<AcademyData>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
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
