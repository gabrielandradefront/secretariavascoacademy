import {
  AcademyData,
  DEFAULT_BIRTHDAY_ART_CONFIG,
  DEFAULT_GROUP_LINKS,
  DEFAULT_TEMPLATES,
} from '../types/academy';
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
    Array.isArray(obj.uniformOrders) ||
    Array.isArray(obj.deskNotes) ||
    (obj.settings !== undefined && obj.settings !== null && typeof obj.settings === 'object');

  return !hasKnownSection;
}

export function hydrateData(raw: Partial<AcademyData> | null | undefined): AcademyData {
  if (!raw || typeof raw !== 'object') {
    return createSeedData();
  }

  return {
    schemaVersion: typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 1,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
    trials: Array.isArray(raw.trials) ? raw.trials : [],
    students: Array.isArray(raw.students) ? raw.students : [],
    uniformOrders: Array.isArray(raw.uniformOrders) ? raw.uniformOrders : [],
    deskNotes: Array.isArray(raw.deskNotes) ? raw.deskNotes : [],
    settings: {
      groupLinks: {
        ...DEFAULT_GROUP_LINKS,
        ...(raw.settings?.groupLinks ?? {}),
      },
      templates: {
        ...DEFAULT_TEMPLATES,
        ...(raw.settings?.templates ?? {}),
      },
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
