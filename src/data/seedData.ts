import {
  AcademyData,
  DEFAULT_BIRTHDAY_ART_CONFIG,
  DEFAULT_GENERAL_GROUP_LINK,
  DEFAULT_GROUP_LINKS,
  DEFAULT_TEMPLATES,
  buildDefaultMessageTemplates,
} from '../types/academy';
import { addMonthsIso, calculateCategory, getTodayIso } from '../utils/category';

function offsetDaysIso(baseDate: Date, deltaDays: number): string {
  const d = new Date(baseDate.getTime() + deltaDays * 86400000);
  return getTodayIso(d);
}

export function createSeedData(): AcademyData {
  const now = new Date();
  const isoNow = now.toISOString();
  const currentMonth = String(now.getMonth() + 1).padStart(2, '0');
  const nextMonth = String(((now.getMonth() + 1) % 12) + 1).padStart(2, '0');

  const todayIso = `${now.getFullYear()}-${currentMonth}-${String(now.getDate()).padStart(2, '0')}`;
  const tomorrow = new Date(now.getTime() + 86400000);
  const tomorrowIso = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;

  // Datas de emissão de exemplo cobrindo os 3 estados (válido, a vencer <= 30d e vencido)
  const validIssued = offsetDaysIso(now, -45); // ~4.5 meses restantes
  const validEcgIssued = offsetDaysIso(now, -20);
  const expiringIssued = offsetDaysIso(now, -165); // ~18 dias restantes
  const expiredIssued = offsetDaysIso(now, -210); // vencido há ~30 dias

  // 3 alunos realistas cobrindo:
  // 1) Apto para jogar + aniversariante do mês + transição de Sub (2015: Sub 11 -> Sub 13 em 2027)
  // 2) Checklist em andamento + dossiê parcial + atestado prestes a vencer (2017: Sub 09 -> Sub 11 em 2027)
  // 3) Uniforme chegou (pronto para aviso) + atestado vencido + falta eletro/inscrição no site (2014: Sub 13)
  const stu1Birth = `2015-${currentMonth}-19`;
  const stu2Birth = `2017-${nextMonth}-07`;
  const stu3Birth = `2014-${currentMonth}-26`;

  return {
    schemaVersion: 1,
    updatedAt: isoNow,
    trials: [
      {
        id: 'tri_demo_1',
        studentName: 'Arthur Mendes Pereira',
        birthDate: '2018-05-14',
        category: calculateCategory('2018-05-14'),
        guardianName: 'Camila Mendes',
        whatsapp: '(21) 99642-1180',
        scheduledDate: tomorrowIso,
        scheduledTime: '18:00',
        status: 'Agendada',
        createdAt: isoNow,
        isDemo: true,
      },
      {
        id: 'tri_demo_2',
        studentName: 'Davi Lucca Ribeiro',
        birthDate: '2016-09-21',
        category: calculateCategory('2016-09-21'),
        guardianName: 'Rafael Ribeiro',
        whatsapp: '(21) 99805-7741',
        scheduledDate: todayIso,
        scheduledTime: '17:30',
        status: 'Compareceu',
        createdAt: isoNow,
        isDemo: true,
      },
    ],
    staffMembers: [],
    students: [
      {
        id: 'stu_demo_1',
        name: 'Miguel Henrique Souza',
        birthDate: stu1Birth,
        category: calculateCategory(stu1Birth),
        guardianName: 'Patrícia Souza',
        whatsapp: '(21) 99714-5022',
        nexoStatus: 'Ativo',
        classesSchedule: 'Ter/Qui 18h00 · Campo 1',
        checklist: {
          nexoRegistered: true,
          welcomeSent: true,
          groupInviteSent: true,
          uniformOrdered: true,
        },
        documents: {
          rgAluno: true,
          certidao: true,
          rgResp: true,
          comprovRes: true,
          decEscolar: true,
          eletrocardiograma: true,
          atestadoMedico: true,
          contratoAssinado: true,
        },
        documentValidity: {
          atestadoMedico: {
            issuedAt: validIssued,
            expiresAt: addMonthsIso(validIssued, 6),
          },
          eletrocardiograma: {
            issuedAt: validEcgIssued,
            expiresAt: addMonthsIso(validEcgIssued, 6),
          },
        },
        championship: {
          uniformUpdated: true,
          registeredOnSite: true,
        },
        jerseyNumber: 10,
        jerseyOrigin: 'Kit Jogo',
        createdAt: isoNow,
        updatedAt: isoNow,
        isDemo: true,
      },
      {
        id: 'stu_demo_2',
        name: 'Pedro Lucas Almeida',
        birthDate: stu2Birth,
        category: calculateCategory(stu2Birth),
        guardianName: 'Marcos Almeida',
        whatsapp: '(21) 99521-8834',
        nexoStatus: 'Ativo',
        classesSchedule: 'Seg/Qua 17h30 · Campo 2',
        checklist: {
          nexoRegistered: true,
          welcomeSent: true,
          groupInviteSent: false,
          uniformOrdered: false,
        },
        documents: {
          rgAluno: true,
          certidao: true,
          rgResp: true,
          comprovRes: false,
          decEscolar: false,
          eletrocardiograma: false,
          atestadoMedico: true,
          contratoAssinado: true,
        },
        documentValidity: {
          atestadoMedico: {
            issuedAt: expiringIssued,
            expiresAt: addMonthsIso(expiringIssued, 6),
          },
        },
        championship: {
          uniformUpdated: false,
          registeredOnSite: false,
        },
        jerseyNumber: 7,
        jerseyOrigin: 'Gráfica',
        createdAt: isoNow,
        updatedAt: isoNow,
        isDemo: true,
      },
      {
        id: 'stu_demo_3',
        name: 'João Vitor Cavalcante',
        birthDate: stu3Birth,
        category: calculateCategory(stu3Birth),
        guardianName: 'Fernanda Cavalcante',
        whatsapp: '(21) 99409-3318',
        nexoStatus: 'Ativo',
        classesSchedule: 'Ter/Qui 19h00 · Campo 1',
        checklist: {
          nexoRegistered: true,
          welcomeSent: true,
          groupInviteSent: true,
          uniformOrdered: true,
        },
        documents: {
          rgAluno: true,
          certidao: true,
          rgResp: true,
          comprovRes: true,
          decEscolar: true,
          eletrocardiograma: false,
          atestadoMedico: true,
          contratoAssinado: true,
        },
        documentValidity: {
          atestadoMedico: {
            issuedAt: expiredIssued,
            expiresAt: addMonthsIso(expiredIssued, 6),
          },
        },
        championship: {
          uniformUpdated: true,
          registeredOnSite: false,
        },
        jerseyNumber: 1,
        jerseyOrigin: 'Goleiro',
        createdAt: isoNow,
        updatedAt: isoNow,
        isDemo: true,
      },
    ],
    uniformOrders: [
      {
        id: 'uni_demo_1',
        studentId: 'stu_demo_2',
        studentName: 'Pedro Lucas Almeida',
        category: calculateCategory(stu2Birth),
        guardianName: 'Marcos Almeida',
        whatsapp: '(21) 99521-8834',
        paymentStatus: 'Pago',
        modality: 'Kit Linha',
        size: '10 Anos',
        shirtNumber: null,
        status: 'Fila Quinta',
        createdAt: isoNow,
        updatedAt: isoNow,
        isDemo: true,
      },
      {
        id: 'uni_demo_2',
        studentId: 'stu_demo_1',
        studentName: 'Miguel Henrique Souza',
        category: calculateCategory(stu1Birth),
        guardianName: 'Patrícia Souza',
        whatsapp: '(21) 99714-5022',
        paymentStatus: 'Pago',
        modality: 'Kit Jogo',
        size: '12 Anos',
        shirtNumber: 10,
        status: 'Fila Quinta',
        createdAt: isoNow,
        updatedAt: isoNow,
        isDemo: true,
      },
      {
        id: 'uni_demo_3',
        studentId: 'stu_demo_3',
        studentName: 'João Vitor Cavalcante',
        category: calculateCategory(stu3Birth),
        guardianName: 'Fernanda Cavalcante',
        whatsapp: '(21) 99409-3318',
        paymentStatus: 'Pago',
        modality: 'Goleiro',
        size: 'P',
        shirtNumber: 1,
        status: 'Chegou',
        createdAt: isoNow,
        updatedAt: isoNow,
        isDemo: true,
      },
    ],
    deskNotes: [
      {
        id: 'note_demo_1',
        title: 'Confirmar ECG do João Vitor',
        details: 'Falar com a mãe até sexta-feira para validar a entrega do eletrocardiograma e liberar o atleta para o campeonato.',
        priority: 'alta',
        text: 'Confirmar ECG do João Vitor',
        done: false,
        createdAt: isoNow,
        isDemo: true,
      },
      {
        id: 'note_demo_2',
        title: 'Fechar lote de uniformes de quinta',
        details: 'Enviar lista consolidada para o fornecedor antes das 16h.',
        priority: 'media',
        text: 'Fechar lote de uniformes de quinta',
        done: false,
        createdAt: isoNow,
        isDemo: true,
      },
    ],
    settings: {
      generalGroupLink: DEFAULT_GENERAL_GROUP_LINK,
      groupLinks: { ...DEFAULT_GROUP_LINKS },
      templates: { ...DEFAULT_TEMPLATES },
      messageTemplates: buildDefaultMessageTemplates(DEFAULT_TEMPLATES),
      birthdayArt: { ...DEFAULT_BIRTHDAY_ART_CONFIG },
    },
  };
}
