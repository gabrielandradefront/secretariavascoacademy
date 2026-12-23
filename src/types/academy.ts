export type Category =
  | 'Sub 05'
  | 'Sub 07'
  | 'Sub 09'
  | 'Sub 11'
  | 'Sub 13'
  | 'Sub 15'
  | 'Sub 17';

export const CATEGORIES: Category[] = [
  'Sub 05',
  'Sub 07',
  'Sub 09',
  'Sub 11',
  'Sub 13',
  'Sub 15',
  'Sub 17',
];

export type ExtendedCategory = Category | 'Acima Sub 17';

export type StudentCategory = Category | 'Turma Mista';

export const STUDENT_CATEGORIES: StudentCategory[] = [
  ...CATEGORIES,
  'Turma Mista',
];

export type TrialStatus = 'Agendada' | 'Compareceu' | 'Faltou' | 'Matriculado';

export const TRIAL_STATUSES: TrialStatus[] = [
  'Agendada',
  'Compareceu',
  'Faltou',
  'Matriculado',
];

export type NexoStudentStatus = 'Ativo' | 'Inativo' | 'Trancado';

export type DocumentKey =
  | 'rgAluno'
  | 'certidao'
  | 'rgResp'
  | 'comprovRes'
  | 'decEscolar'
  | 'eletrocardiograma'
  | 'atestadoMedico'
  | 'contratoAssinado';

export type ValidityDocumentKey = 'atestadoMedico' | 'eletrocardiograma';

export const VALIDITY_DOCUMENT_KEYS: ValidityDocumentKey[] = [
  'atestadoMedico',
  'eletrocardiograma',
];

export interface DocumentValidityRecord {
  issuedAt: string; // YYYY-MM-DD
  expiresAt: string; // YYYY-MM-DD (+6 meses)
}

export type DocumentValidityMap = Partial<
  Record<ValidityDocumentKey, DocumentValidityRecord>
>;

export const DOCUMENT_ITEMS: {
  key: DocumentKey;
  label: string;
  shortLabel: string;
  championshipRequired?: boolean;
  hasValidity?: boolean;
}[] = [
  { key: 'rgAluno', label: 'RG do Aluno', shortLabel: 'RG Aluno', championshipRequired: true },
  { key: 'certidao', label: 'Certidão de Nascimento', shortLabel: 'Certidão' },
  { key: 'rgResp', label: 'RG do Responsável', shortLabel: 'RG Resp.' },
  { key: 'comprovRes', label: 'Comprovante de Residência', shortLabel: 'Comprov. Res.' },
  { key: 'decEscolar', label: 'Declaração Escolar', shortLabel: 'Dec. Escolar' },
  { key: 'eletrocardiograma', label: 'Eletrocardiograma (ECG)', shortLabel: 'Eletro (ECG)', championshipRequired: true, hasValidity: true },
  { key: 'atestadoMedico', label: 'Atestado Médico', shortLabel: 'Atestado Médico', championshipRequired: true, hasValidity: true },
  { key: 'contratoAssinado', label: 'Contrato Assinado', shortLabel: 'Contrato Assinado' },
];

export type EnrollmentChecklistKey =
  | 'nexoRegistered'
  | 'welcomeSent'
  | 'groupInviteSent'
  | 'uniformOrdered';

export interface EnrollmentChecklist {
  nexoRegistered: boolean;
  welcomeSent: boolean;
  groupInviteSent: boolean;
  uniformOrdered: boolean;
}

export type DocumentChecklist = Record<DocumentKey, boolean>;

export type JerseyOrigin = 'Kit Jogo' | 'Gráfica' | 'Goleiro';

export const JERSEY_ORIGINS: JerseyOrigin[] = ['Kit Jogo', 'Gráfica', 'Goleiro'];

export interface ChampionshipStatus {
  uniformUpdated: boolean;
  registeredOnSite: boolean;
  jerseySize?: UniformSize | '';
  registeredCategory?: StudentCategory;
  notes?: string;
}

export interface ChampionshipAthleteUpdate {
  jerseyNumber: number | null;
  jerseyOrigin: JerseyOrigin | null;
  jerseySize: UniformSize | '';
  registeredCategory: StudentCategory;
  notes: string;
  uniformUpdated: boolean;
  registeredOnSite: boolean;
  documents: {
    rgAluno: boolean;
    eletrocardiograma: boolean;
    atestadoMedico: boolean;
  };
  documentIssuedDates: Partial<Record<ValidityDocumentKey, string>>;
}

export interface TrialClass {
  id: string;
  studentName: string;
  birthDate: string; // YYYY-MM-DD (opcional se categoria já informada)
  category: StudentCategory;
  guardianName: string;
  whatsapp: string;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime: string; // HH:MM
  notes?: string;
  status: TrialStatus;
  convertedStudentId?: string;
  createdAt: string;
  isDemo?: boolean;
}

export interface Student {
  id: string;
  name: string;
  birthDate: string; // YYYY-MM-DD
  category: StudentCategory;
  guardianName: string;
  whatsapp: string;
  nexoStatus: NexoStudentStatus;
  classesSchedule: string;
  checklist: EnrollmentChecklist;
  documents: DocumentChecklist;
  documentValidity?: DocumentValidityMap;
  championship: ChampionshipStatus;
  jerseyNumber: number | null;
  jerseyOrigin: JerseyOrigin | null;
  createdAt: string;
  updatedAt: string;
  isDemo?: boolean;
}

export type UniformModality = 'Kit Linha' | 'Kit Jogo' | 'Goleiro' | 'Peça Avulsa';

export const UNIFORM_MODALITIES: UniformModality[] = [
  'Kit Linha',
  'Kit Jogo',
  'Goleiro',
  'Peça Avulsa',
];

export type LoosePieceType = 'Blusa' | 'Short' | 'Meião';

export const LOOSE_PIECES: LoosePieceType[] = ['Blusa', 'Short', 'Meião'];

export type UniformSize =
  | '4 Anos'
  | '6 Anos'
  | '8 Anos'
  | '10 Anos'
  | '12 Anos'
  | '14 Anos'
  | 'P'
  | 'M'
  | 'G'
  | 'GG';

export const UNIFORM_SIZES: UniformSize[] = [
  '4 Anos',
  '6 Anos',
  '8 Anos',
  '10 Anos',
  '12 Anos',
  '14 Anos',
  'P',
  'M',
  'G',
  'GG',
];

export type PaymentStatus = 'Pago' | 'Pendente';

export type UniformOrderStatus = 'Fila Quinta' | 'Pedido Feito' | 'Chegou' | 'Entregue';

export const UNIFORM_ORDER_STATUSES: UniformOrderStatus[] = [
  'Fila Quinta',
  'Pedido Feito',
  'Chegou',
  'Entregue',
];

export interface UniformOrder {
  id: string;
  studentId?: string;
  studentName: string;
  category: StudentCategory;
  guardianName: string;
  whatsapp: string;
  paymentStatus: PaymentStatus;
  modality: UniformModality;
  loosePiece?: LoosePieceType;
  size: UniformSize;
  shirtNumber?: number | null;
  status: UniformOrderStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  isDemo?: boolean;
}

export type DeskNotePriority = 'alta' | 'media' | 'baixa';

export interface DeskNote {
  id: string;
  title: string;
  details?: string;
  priority: DeskNotePriority;
  text?: string;
  done: boolean;
  createdAt: string;
  updatedAt?: string;
  isDemo?: boolean;
}

export interface StaffMember {
  id: string;
  name: string;
  birthDate: string; // YYYY-MM-DD
  roleLabel: string;
  whatsapp?: string;
  nexoStatus: NexoStudentStatus;
  createdAt: string;
  updatedAt: string;
}

export const STAFF_BIRTHDAY_GROUP = 'Comissão Técnica / Professores';

export type MessageTemplateKey =
  | 'welcome'
  | 'trialConfirmation'
  | 'uniformArrived'
  | 'documentReminder';

export interface MessageTemplates {
  welcome: string;
  trialConfirmation: string;
  uniformArrived: string;
  documentReminder: string;
}

export interface CustomMessageTemplate {
  id: string;
  title: string;
  body: string;
  builtInKey?: MessageTemplateKey;
  variables?: string[];
}

export interface BirthdayArtConfig {
  backgroundDataUrl: string | null;
  namesYPercent: number;
  fontSize: number;
  monthYPercent: number;
  showMonthName: boolean;
  hiddenByMonth: Record<string, string[]>;
}

export interface AcademySettings {
  generalGroupLink: string;
  groupLinks: Record<Category, string>;
  templates: MessageTemplates;
  messageTemplates: CustomMessageTemplate[];
  birthdayArt: BirthdayArtConfig;
}

export interface AcademyData {
  schemaVersion: number;
  updatedAt: string;
  lastUpdatedBy?: string;
  lastUpdatedAt?: number;
  trials: TrialClass[];
  students: Student[];
  staffMembers: StaffMember[];
  uniformOrders: UniformOrder[];
  deskNotes: DeskNote[];
  settings: AcademySettings;
}

export type ActiveTab = 'home' | 'trials' | 'uniforms' | 'jerseys' | 'nexo';

export interface UniformPrefill {
  studentId: string;
  studentName: string;
  category: StudentCategory;
  guardianName: string;
  whatsapp: string;
}

export function getStudentGroupLink(
  settings: AcademySettings,
  category: StudentCategory,
): string {
  if (category === 'Turma Mista') {
    return settings.generalGroupLink?.trim() || '';
  }
  return (
    settings.groupLinks[category]?.trim() ||
    settings.generalGroupLink?.trim() ||
    ''
  );
}

export const DEFAULT_GENERAL_GROUP_LINK = '';

export const DEFAULT_GROUP_LINKS: Record<Category, string> = {
  'Sub 05': 'https://chat.whatsapp.com/vasco-bangu-sub05',
  'Sub 07': 'https://chat.whatsapp.com/vasco-bangu-sub07',
  'Sub 09': 'https://chat.whatsapp.com/vasco-bangu-sub09',
  'Sub 11': 'https://chat.whatsapp.com/vasco-bangu-sub11',
  'Sub 13': 'https://chat.whatsapp.com/vasco-bangu-sub13',
  'Sub 15': 'https://chat.whatsapp.com/vasco-bangu-sub15',
  'Sub 17': 'https://chat.whatsapp.com/vasco-bangu-sub17',
};

export const DEFAULT_TEMPLATES: MessageTemplates = {
  trialConfirmation:
    'Olá, {RESPONSAVEL}! Confirmamos a aula experimental de {ALUNO} ({CATEGORIA}) na Vasco Academy Bangu para o dia {DATA} às {HORARIO}. Pedimos chegar com 15 minutos de antecedência, de roupa esportiva, chuteira/tênis e garrafinha de água. Qualquer dúvida, estamos à disposição!',
  welcome:
    'Seja bem-vindo(a) à família Vasco Academy Bangu, {RESPONSAVEL}! A matrícula de {ALUNO} na categoria {CATEGORIA} foi concluída com sucesso. Segue o link oficial do grupo da turma para avisos de treinos e jogos: {LINK_GRUPO}',
  uniformArrived:
    'Olá, {RESPONSAVEL}! Passando para avisar que o uniforme de {ALUNO} ({ITEM} — Tam. {TAMANHO}) já chegou na secretaria da Vasco Academy Bangu e está disponível para retirada no horário de atendimento.',
  documentReminder:
    'Olá, {RESPONSAVEL}! Tudo bem? Para manter a pasta de {ALUNO} ({CATEGORIA}) regularizada e liberada para competições na Vasco Academy Bangu, ainda precisamos dos seguintes documentos pendentes:\n{PENDENCIAS}\nPode enviar foto legível por aqui ou entregar presencialmente na secretaria. Obrigado!',
};

export const COMMON_TEMPLATE_VARIABLES = [
  '{ALUNO}',
  '{RESPONSAVEL}',
  '{CATEGORIA}',
  '{PENDENCIAS}',
  '{LINK_GRUPO}',
] as const;

export const BUILT_IN_TEMPLATE_DEFINITIONS: {
  key: MessageTemplateKey;
  title: string;
  variables: string[];
}[] = [
  {
    key: 'trialConfirmation',
    title: 'Confirmação de Aula Experimental',
    variables: ['{ALUNO}', '{RESPONSAVEL}', '{CATEGORIA}', '{DATA}', '{HORARIO}', '{LINK_GRUPO}'],
  },
  {
    key: 'welcome',
    title: 'Boas-vindas da Matrícula',
    variables: ['{ALUNO}', '{RESPONSAVEL}', '{CATEGORIA}', '{LINK_GRUPO}'],
  },
  {
    key: 'uniformArrived',
    title: 'Aviso de Uniforme Chegou',
    variables: ['{ALUNO}', '{RESPONSAVEL}', '{CATEGORIA}', '{ITEM}', '{TAMANHO}', '{LINK_GRUPO}'],
  },
  {
    key: 'documentReminder',
    title: 'Cobrança de Documentos Pendentes',
    variables: ['{ALUNO}', '{RESPONSAVEL}', '{CATEGORIA}', '{PENDENCIAS}', '{LINK_GRUPO}'],
  },
];

export function buildDefaultMessageTemplates(
  source: MessageTemplates = DEFAULT_TEMPLATES,
): CustomMessageTemplate[] {
  return BUILT_IN_TEMPLATE_DEFINITIONS.map((def) => ({
    id: `tpl_${def.key}`,
    title: def.title,
    body: source[def.key] ?? DEFAULT_TEMPLATES[def.key],
    builtInKey: def.key,
    variables: def.variables,
  }));
}

export const DEFAULT_BIRTHDAY_ART_CONFIG: BirthdayArtConfig = {
  backgroundDataUrl: null,
  namesYPercent: 34,
  fontSize: 28,
  monthYPercent: 20,
  showMonthName: true,
  hiddenByMonth: {},
};

export type NexoNewStudentDocMode = 'docs_ok' | 'docs_pending';

export function createEmptyChecklist(): EnrollmentChecklist {
  return {
    nexoRegistered: false,
    welcomeSent: false,
    groupInviteSent: false,
    uniformOrdered: false,
  };
}

export function createEmptyDocuments(): DocumentChecklist {
  return {
    rgAluno: false,
    certidao: false,
    rgResp: false,
    comprovRes: false,
    decEscolar: false,
    eletrocardiograma: false,
    atestadoMedico: false,
    contratoAssinado: false,
  };
}

export function createAllDocumentsCompleted(): DocumentChecklist {
  return {
    rgAluno: true,
    certidao: true,
    rgResp: true,
    comprovRes: true,
    decEscolar: true,
    eletrocardiograma: true,
    atestadoMedico: true,
    contratoAssinado: true,
  };
}
