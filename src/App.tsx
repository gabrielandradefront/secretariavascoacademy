import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AcademyData,
  ActiveTab,
  BirthdayArtConfig,
  COMMON_TEMPLATE_VARIABLES,
  Category,
  ChampionshipAthleteUpdate,
  CustomMessageTemplate,
  DEFAULT_TEMPLATES,
  DOCUMENT_ITEMS,
  DocumentKey,
  DocumentValidityMap,
  EnrollmentChecklistKey,
  JerseyOrigin,
  NexoNewStudentDocMode,
  Student,
  StudentCategory,
  TrialClass,
  TrialStatus,
  UniformOrder,
  UniformOrderStatus,
  UniformPrefill,
  VALIDITY_DOCUMENT_KEYS,
  ValidityDocumentKey,
  createAllDocumentsCompleted,
  createEmptyChecklist,
  createEmptyDocuments,
} from './types/academy';
import {
  academyRepository,
  downloadBackupFile,
  hydrateData,
  isCloudPayloadEmpty,
} from './services/repository';
import {
  SUPABASE_ROW_ID,
  SUPABASE_TABLE,
  SyncStatus,
  getSupabaseClient,
} from './services/supabaseClient';
import {
  addMonthsIso,
  evaluateChampionshipEligibility,
  generateId,
  getChecklistProgress,
  getDocumentValidityInfo,
  getReferenceYear,
  getTodayIso,
  isValidityDocumentKey,
} from './utils/category';
import {
  NexoImportPreview,
  applyMergedNexoImport,
  applyMergedNexoStaffImport,
} from './utils/nexoImport';
import {
  buildCategoryTransitionMessage,
  buildWhatsAppUrl,
  copyToClipboard,
  getBirthdaysForMonth,
} from './utils/templates';
import { Header } from './components/Header';
import { TabTrialsEnrollments } from './components/TabTrialsEnrollments';
import { TabUniforms } from './components/TabUniforms';
import { TabJerseysChampionship } from './components/TabJerseysChampionship';
import { TabNexoSettings } from './components/TabNexoSettings';
import { DeskNotesDrawer } from './components/DeskNotesDrawer';
import { ExecutiveKpis, KpiShortcut } from './components/ExecutiveKpis';
import { Toast, ToastAction, ToastMessage } from './components/Toast';

export default function App() {
  const [data, setData] = useState<AcademyData>(() => academyRepository.load());
  const [activeTab, setActiveTab] = useState<ActiveTab>('trials');
  const [uniformPrefill, setUniformPrefill] = useState<UniformPrefill | null>(null);
  const [readOnly, setReadOnly] = useState<boolean>(false);

  // Estado de sincronização Supabase
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() =>
    getSupabaseClient() ? 'syncing' : 'offline',
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [configRevision, setConfigRevision] = useState<number>(0);

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Refs de controle para evitar loop infinito entre Realtime e Upsert
  const hasMountedRef = useRef<boolean>(false);
  const isRemoteUpdateRef = useRef<boolean>(false);
  const debounceTimerRef = useRef<number | null>(null);
  const latestDataRef = useRef<AcademyData>(data);
  const lastSelfWriteUpdatedAtRef = useRef<string | null>(null);

  const notify = useCallback(
    (type: 'success' | 'error' | 'info', text: string, action?: ToastAction) => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({ id: generateId('toast'), type, text, action });
      toastTimerRef.current = window.setTimeout(
        () => {
          setToast(null);
        },
        action ? 8000 : 3600,
      );
    },
    [],
  );

  // 1. Bootstrap inicial da nuvem + inscrição Realtime (postgres_changes UPDATE)
  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) {
      setSyncStatus('offline');
      setSyncError(null);
      return;
    }

    let cancelled = false;

    async function bootstrapCloud() {
      if (!client) return;
      setSyncStatus('syncing');
      setSyncError(null);

      try {
        const { data: row, error } = await client
          .from(SUPABASE_TABLE)
          .select('id, dados, updated_at')
          .eq('id', SUPABASE_ROW_ID)
          .maybeSingle();

        if (cancelled) return;

        if (error) {
          setSyncStatus('offline');
          setSyncError(error.message);
          return;
        }

        if (!row || isCloudPayloadEmpty(row.dados)) {
          // Nuvem ainda vazia ({}): inicializa subindo os dados atuais do navegador
          const now = new Date().toISOString();
          const initialPayload: AcademyData = {
            ...latestDataRef.current,
            updatedAt: now,
          };
          lastSelfWriteUpdatedAtRef.current = now;

          const { error: upsertError } = await client
            .from(SUPABASE_TABLE)
            .upsert(
              {
                id: SUPABASE_ROW_ID,
                dados: initialPayload,
                updated_at: now,
              },
              { onConflict: 'id' },
            );

          if (cancelled) return;

          if (upsertError) {
            setSyncStatus('offline');
            setSyncError(upsertError.message);
          } else {
            setSyncStatus('synced');
            setLastSyncedAt(now);
            setSyncError(null);
          }
        } else {
          // Nuvem possui dados válidos: carrega no painel e atualiza cache local
          const hydrated = hydrateData(row.dados as Partial<AcademyData>);
          isRemoteUpdateRef.current = true;
          academyRepository.save(hydrated);
          setData(hydrated);
          setSyncStatus('synced');
          setLastSyncedAt(
            typeof row.updated_at === 'string'
              ? row.updated_at
              : new Date().toISOString(),
          );
          setSyncError(null);
        }
      } catch (err) {
        if (cancelled) return;
        setSyncStatus('offline');
        setSyncError(
          err instanceof Error ? err.message : 'Erro ao conectar com o Supabase.',
        );
      }
    }

    void bootstrapCloud();

    const channel = client
      .channel(`secretaria_estado_${SUPABASE_ROW_ID}_${configRevision}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: SUPABASE_TABLE,
          filter: `id=eq.${SUPABASE_ROW_ID}`,
        },
        (payload) => {
          if (cancelled) return;
          const record = payload.new as { dados?: unknown; updated_at?: string } | null;
          const nextDados = record?.dados;
          if (isCloudPayloadEmpty(nextDados)) return;

          const incomingObj = nextDados as Partial<AcademyData>;
          if (
            incomingObj.updatedAt &&
            lastSelfWriteUpdatedAtRef.current &&
            incomingObj.updatedAt === lastSelfWriteUpdatedAtRef.current
          ) {
            // Eco da própria gravação local — evita reprocessamento desnecessário
            setSyncStatus('synced');
            setLastSyncedAt(new Date().toISOString());
            return;
          }

          if (debounceTimerRef.current) {
            window.clearTimeout(debounceTimerRef.current);
            debounceTimerRef.current = null;
          }

          const hydrated = hydrateData(incomingObj);
          isRemoteUpdateRef.current = true;
          academyRepository.save(hydrated);
          setData(hydrated);
          setSyncStatus('synced');
          setLastSyncedAt(
            typeof record?.updated_at === 'string'
              ? record.updated_at
              : new Date().toISOString(),
          );
          setSyncError(null);
        },
      )
      .subscribe();

    return () => {
      cancelled = true;
      void client.removeChannel(channel);
    };
  }, [configRevision]);

  // 2. Salvamento imediato em localStorage + upsert com debounce de 600ms para o Supabase
  useEffect(() => {
    latestDataRef.current = data;
    academyRepository.save(data);

    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }

    if (isRemoteUpdateRef.current) {
      isRemoteUpdateRef.current = false;
      return;
    }

    const client = getSupabaseClient();
    if (!client) {
      setSyncStatus('offline');
      return;
    }

    setSyncStatus('syncing');
    if (debounceTimerRef.current) {
      window.clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = window.setTimeout(async () => {
      const writeStamp = new Date().toISOString();
      const payload: AcademyData = {
        ...latestDataRef.current,
        updatedAt: writeStamp,
      };
      lastSelfWriteUpdatedAtRef.current = writeStamp;

      try {
        const { error } = await client
          .from(SUPABASE_TABLE)
          .upsert(
            {
              id: SUPABASE_ROW_ID,
              dados: payload,
              updated_at: writeStamp,
            },
            { onConflict: 'id' },
          );

        if (error) {
          setSyncStatus('offline');
          setSyncError(error.message);
        } else {
          setSyncStatus('synced');
          setLastSyncedAt(writeStamp);
          setSyncError(null);
        }
      } catch (err) {
        setSyncStatus('offline');
        setSyncError(
          err instanceof Error ? err.message : 'Falha ao sincronizar alteração.',
        );
      }
    }, 600);
  }, [data]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const guardReadOnly = useCallback((): boolean => {
    if (!readOnly) return false;
    notify('info', 'Modo Coordenação (Somente Leitura) ativo: edições bloqueadas.');
    return true;
  }, [readOnly, notify]);

  const hasDemoData = useMemo(
    () =>
      data.trials.some((t) => t.isDemo) ||
      data.students.some((s) => s.isDemo) ||
      data.uniformOrders.some((u) => u.isDemo) ||
      data.deskNotes.some((n) => n.isDemo),
    [data],
  );

  // Contadores discretos para as abas do cabeçalho
  const tabCounts = useMemo(() => {
    const trialsPending =
      data.trials.filter((t) => t.status === 'Agendada' || t.status === 'Compareceu')
        .length +
      data.students.filter((s) => !getChecklistProgress(s).isComplete).length;
    const uniformsThursday = data.uniformOrders.filter(
      (u) => u.status === 'Fila Quinta',
    ).length;
    const jerseysBlocked = data.students.filter(
      (s) => s.nexoStatus === 'Ativo' && !evaluateChampionshipEligibility(s).eligible,
    ).length;
    const birthdaysCount = getBirthdaysForMonth(
      data.students,
      new Date().getMonth(),
      getReferenceYear(),
      data.staffMembers,
    ).length;

    return {
      trialsPending,
      uniformsThursday,
      jerseysBlocked,
      birthdaysCount,
    };
  }, [data]);

  // --- Backup JSON & Limpeza de Dados de Exemplo ---
  const handleExportBackup = () => {
    downloadBackupFile(data);
    notify('success', 'Backup .JSON exportado com sucesso.');
  };

  const handleRestoreBackup = (file: File) => {
    if (guardReadOnly()) return;
    if (file.size > 10 * 1024 * 1024) {
      notify('error', 'O arquivo de backup excede o limite máximo de 10 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result ?? '');
        const restored = academyRepository.parseBackupJson(text);
        setData(restored);
        notify(
          'success',
          `Backup restaurado: ${restored.students.length} aluno(s), ${restored.uniformOrders.length} pedido(s).`,
        );
      } catch (err) {
        notify(
          'error',
          err instanceof Error ? err.message : 'Erro ao restaurar arquivo JSON.',
        );
      }
    };
    reader.readAsText(file);
  };

  const handleClearDemoData = () => {
    if (guardReadOnly()) return;
    setData((prev) => ({
      ...prev,
      trials: prev.trials.filter((t) => !t.isDemo),
      students: prev.students.filter((s) => !s.isDemo),
      uniformOrders: prev.uniformOrders.filter((u) => !u.isDemo),
      deskNotes: prev.deskNotes.filter((n) => !n.isDemo),
    }));
    notify(
      'success',
      'Dados de exemplo removidos. Links de grupos e templates foram mantidos.',
    );
  };

  const handleResetStudentsBase = () => {
    if (guardReadOnly()) return;
    setData((prev) => ({
      ...prev,
      students: [],
      staffMembers: [],
      updatedAt: new Date().toISOString(),
    }));
    notify(
      'success',
      'Base de alunos, matrículas e aniversariantes zerada. Configurações e arte base mantidas.',
    );
  };

  const handleOpenBirthdays = () => {
    setActiveTab('nexo');
    window.setTimeout(() => {
      const el = document.getElementById('aniversariantes-section');
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  const handleKpiNavigate = (target: KpiShortcut) => {
    if (target === 'birthdays') {
      handleOpenBirthdays();
      return;
    }
    setActiveTab('trials');
    const targetId =
      target === 'trials' ? 'experimentais-section' : 'matriculas-section';
    window.setTimeout(() => {
      const el = document.getElementById(targetId);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  // --- Handlers Aba 1: Experimentais & Matrículas ---
  const handleAddTrial = (
    trial: Omit<TrialClass, 'id' | 'createdAt' | 'status'>,
  ) => {
    if (guardReadOnly()) return;
    const newTrial: TrialClass = {
      ...trial,
      id: generateId('tri'),
      status: 'Agendada',
      createdAt: new Date().toISOString(),
      isDemo: false,
    };
    setData((prev) => ({
      ...prev,
      trials: [newTrial, ...prev.trials],
    }));
  };

  const handleUpdateTrialStatus = (id: string, status: TrialStatus) => {
    if (guardReadOnly()) return;
    setData((prev) => ({
      ...prev,
      trials: prev.trials.map((t) => (t.id === id ? { ...t, status } : t)),
    }));
  };

  const handleDeleteTrial = (id: string) => {
    if (guardReadOnly()) return;
    setData((prev) => ({
      ...prev,
      trials: prev.trials.filter((t) => t.id !== id),
    }));
    notify('info', 'Agendamento experimental removido.');
  };

  const handleConvertTrialToEnrollment = (trialId: string): Student | null => {
    if (guardReadOnly()) return null;
    const trial = data.trials.find((t) => t.id === trialId);
    if (!trial) return null;

    const now = new Date().toISOString();
    const newStudent: Student = {
      id: generateId('stu'),
      name: trial.studentName,
      birthDate: trial.birthDate,
      category: trial.category,
      guardianName: trial.guardianName,
      whatsapp: trial.whatsapp,
      nexoStatus: 'Ativo',
      classesSchedule: '',
      checklist: createEmptyChecklist(),
      documents: createEmptyDocuments(),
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
    };

    setData((prev) => ({
      ...prev,
      trials: prev.trials.map((t) =>
        t.id === trialId
          ? { ...t, status: 'Matriculado', convertedStudentId: newStudent.id }
          : t,
      ),
      students: [newStudent, ...prev.students],
    }));

    return newStudent;
  };

  const handleAddDirectStudent = (input: {
    name: string;
    birthDate: string;
    category: StudentCategory;
    guardianName: string;
    whatsapp: string;
    classesSchedule: string;
  }): Student => {
    const now = new Date().toISOString();
    const newStudent: Student = {
      id: generateId('stu'),
      name: input.name,
      birthDate: input.birthDate,
      category: input.category,
      guardianName: input.guardianName,
      whatsapp: input.whatsapp,
      nexoStatus: 'Ativo',
      classesSchedule: input.classesSchedule,
      checklist: createEmptyChecklist(),
      documents: createEmptyDocuments(),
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
    };

    if (!readOnly) {
      setData((prev) => ({
        ...prev,
        students: [newStudent, ...prev.students],
      }));
    }

    return newStudent;
  };

  const handleMoveStudentCategory = (
    studentId: string,
    newCategory: StudentCategory,
    options?: { showWhatsAppPrompt?: boolean },
  ) => {
    if (guardReadOnly()) return;
    const targetStudent = data.students.find((s) => s.id === studentId);
    if (!targetStudent || targetStudent.category === newCategory) return;

    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      students: prev.students.map((s) =>
        s.id === studentId
          ? { ...s, category: newCategory, updatedAt: now }
          : s,
      ),
    }));

    const showWhatsAppPrompt = options?.showWhatsAppPrompt ?? true;
    if (showWhatsAppPrompt) {
      const msg = buildCategoryTransitionMessage(targetStudent, newCategory);
      const waUrl = buildWhatsAppUrl(targetStudent.whatsapp, msg);
      notify('success', `${targetStudent.name} movido para ${newCategory}.`, {
        label: 'Avisar Responsável no WhatsApp',
        href: waUrl ?? undefined,
        onClick: waUrl
          ? undefined
          : async () => {
              const ok = await copyToClipboard(msg);
              if (ok) {
                notify(
                  'info',
                  `Sem telefone cadastrado — aviso de ${targetStudent.name} copiado para colar no WhatsApp.`,
                );
              }
            },
      });
    } else {
      notify('success', `${targetStudent.name} atualizado para ${newCategory}.`);
    }
  };

  const handleToggleChecklist = (
    studentId: string,
    key: EnrollmentChecklistKey,
  ) => {
    if (guardReadOnly()) return;
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      students: prev.students.map((s) =>
        s.id === studentId
          ? {
              ...s,
              checklist: { ...s.checklist, [key]: !s.checklist[key] },
              updatedAt: now,
            }
          : s,
      ),
    }));
  };

  const handleToggleDocument = (studentId: string, docKey: DocumentKey) => {
    if (guardReadOnly()) return;
    const now = new Date().toISOString();
    const todayIso = getTodayIso();

    setData((prev) => ({
      ...prev,
      students: prev.students.map((s) => {
        if (s.id !== studentId) return s;
        const nextChecked = !s.documents[docKey];
        let nextValidity: DocumentValidityMap | undefined = s.documentValidity;

        if (nextChecked && isValidityDocumentKey(docKey)) {
          const existingIssued = s.documentValidity?.[docKey]?.issuedAt;
          if (!existingIssued) {
            nextValidity = {
              ...(s.documentValidity ?? {}),
              [docKey]: {
                issuedAt: todayIso,
                expiresAt: addMonthsIso(todayIso, 6),
              },
            };
          }
        } else if (!nextChecked && isValidityDocumentKey(docKey) && s.documentValidity?.[docKey]) {
          const updatedValidity = { ...(s.documentValidity ?? {}) };
          delete updatedValidity[docKey];
          nextValidity = updatedValidity;
        }

        return {
          ...s,
          documents: { ...s.documents, [docKey]: nextChecked },
          documentValidity: nextValidity,
          updatedAt: now,
        };
      }),
    }));
  };

  const handleUpdateDocumentIssuedDate = (
    studentId: string,
    docKey: ValidityDocumentKey,
    issuedAt: string,
  ) => {
    if (guardReadOnly()) return;
    const now = new Date().toISOString();
    const trimmed = issuedAt.trim();

    setData((prev) => ({
      ...prev,
      students: prev.students.map((s) => {
        if (s.id !== studentId) return s;
        const nextValidity: DocumentValidityMap = { ...(s.documentValidity ?? {}) };

        if (!trimmed) {
          delete nextValidity[docKey];
          return {
            ...s,
            documentValidity: nextValidity,
            updatedAt: now,
          };
        }

        if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
          return s;
        }

        nextValidity[docKey] = {
          issuedAt: trimmed,
          expiresAt: addMonthsIso(trimmed, 6),
        };

        return {
          ...s,
          documents: { ...s.documents, [docKey]: true },
          documentValidity: nextValidity,
          updatedAt: now,
        };
      }),
    }));
  };

  const clearExpiredValidityForDocsOk = (student: Student): DocumentValidityMap => {
    const next: DocumentValidityMap = { ...(student.documentValidity ?? {}) };
    for (const key of VALIDITY_DOCUMENT_KEYS) {
      if (getDocumentValidityInfo(student, key).state === 'expired') {
        delete next[key];
      }
    }
    return next;
  };

  const handleMarkStudentDocsOk = (studentId: string) => {
    if (guardReadOnly()) return;
    const now = new Date().toISOString();
    const target = data.students.find((s) => s.id === studentId);
    setData((prev) => ({
      ...prev,
      students: prev.students.map((s) =>
        s.id === studentId
          ? {
              ...s,
              documents: createAllDocumentsCompleted(),
              documentValidity: clearExpiredValidityForDocsOk(s),
              updatedAt: now,
            }
          : s,
      ),
    }));
    if (target) {
      notify(
        'success',
        `Todos os ${DOCUMENT_ITEMS.length} documentos de ${target.name} marcados como OK.`,
      );
    }
  };

  const handleMarkAllDocsOk = (studentIds: string[]) => {
    if (guardReadOnly()) return;
    if (studentIds.length === 0) return;
    const targetSet = new Set(studentIds);
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      students: prev.students.map((s) =>
        targetSet.has(s.id)
          ? {
              ...s,
              documents: createAllDocumentsCompleted(),
              documentValidity: clearExpiredValidityForDocsOk(s),
              updatedAt: now,
            }
          : s,
      ),
    }));
    notify(
      'success',
      `Documentação regularizada (${DOCUMENT_ITEMS.length}/${DOCUMENT_ITEMS.length} OK) para ${studentIds.length} aluno(s).`,
    );
  };

  const handleResetDocsBatch = (
    studentIds: string[],
    scope: 'exams_only' | 'all_docs',
  ) => {
    if (guardReadOnly()) return;
    if (studentIds.length === 0) return;
    const targetSet = new Set(studentIds);
    const now = new Date().toISOString();

    setData((prev) => ({
      ...prev,
      students: prev.students.map((s) => {
        if (!targetSet.has(s.id)) return s;

        if (scope === 'exams_only') {
          const nextValidity: DocumentValidityMap = { ...(s.documentValidity ?? {}) };
          delete nextValidity.atestadoMedico;
          delete nextValidity.eletrocardiograma;
          return {
            ...s,
            documents: {
              ...s.documents,
              atestadoMedico: false,
              eletrocardiograma: false,
            },
            documentValidity: nextValidity,
            updatedAt: now,
          };
        }

        return {
          ...s,
          documents: createEmptyDocuments(),
          documentValidity: {},
          updatedAt: now,
        };
      }),
    }));

    notify(
      'info',
      scope === 'exams_only'
        ? `Exames médicos (Atestado e ECG) desmarcados para ${studentIds.length} aluno(s) ativo(s).`
        : `Todos os ${DOCUMENT_ITEMS.length} documentos e exames desmarcados como pendentes para ${studentIds.length} aluno(s) ativo(s).`,
    );
  };

  const handleDeleteStudent = (studentId: string) => {
    if (guardReadOnly()) return;
    setData((prev) => ({
      ...prev,
      students: prev.students.filter((s) => s.id !== studentId),
    }));
    notify('info', 'Aluno removido da lista.');
  };

  const handleOpenUniformForStudent = (prefill: UniformPrefill) => {
    if (guardReadOnly()) return;
    setUniformPrefill(prefill);
    setActiveTab('uniforms');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // --- Handlers Aba 2: Uniformes ---
  const handleAddUniformOrder = (
    orderInput: Omit<UniformOrder, 'id' | 'createdAt' | 'updatedAt' | 'status'>,
  ) => {
    if (guardReadOnly()) return;
    const now = new Date().toISOString();
    const newOrder: UniformOrder = {
      ...orderInput,
      id: generateId('uni'),
      status: 'Fila Quinta',
      createdAt: now,
      updatedAt: now,
      isDemo: false,
    };

    setData((prev) => {
      const updatedStudents = prev.students.map((s) => {
        const isLinked =
          (orderInput.studentId && s.id === orderInput.studentId) ||
          s.name.toLowerCase() === orderInput.studentName.toLowerCase();
        if (!isLinked) return s;

        const shouldSetJersey =
          (orderInput.modality === 'Kit Jogo' || orderInput.modality === 'Goleiro') &&
          orderInput.shirtNumber;

        return {
          ...s,
          checklist: {
            ...s.checklist,
            uniformOrdered: true,
          },
          jerseyNumber: shouldSetJersey
            ? (orderInput.shirtNumber ?? s.jerseyNumber)
            : s.jerseyNumber,
          jerseyOrigin: shouldSetJersey
            ? (orderInput.modality as JerseyOrigin)
            : s.jerseyOrigin,
          updatedAt: now,
        };
      });

      return {
        ...prev,
        students: updatedStudents,
        uniformOrders: [newOrder, ...prev.uniformOrders],
      };
    });
  };

  const handleUpdateOrderStatus = (id: string, status: UniformOrderStatus) => {
    if (guardReadOnly()) return;
    const now = new Date().toISOString();
    setData((prev) => {
      const targetOrder = prev.uniformOrders.find((o) => o.id === id);
      const updatedOrders = prev.uniformOrders.map((o) =>
        o.id === id ? { ...o, status, updatedAt: now } : o,
      );

      const updatedStudents =
        status === 'Entregue' && targetOrder
          ? prev.students.map((s) => {
              const match =
                (targetOrder.studentId && s.id === targetOrder.studentId) ||
                s.name.toLowerCase() === targetOrder.studentName.toLowerCase();
              if (!match) return s;
              return {
                ...s,
                championship: { ...s.championship, uniformUpdated: true },
                updatedAt: now,
              };
            })
          : prev.students;

      return {
        ...prev,
        uniformOrders: updatedOrders,
        students: updatedStudents,
      };
    });
  };

  const handleTogglePaymentStatus = (id: string) => {
    if (guardReadOnly()) return;
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      uniformOrders: prev.uniformOrders.map((o) =>
        o.id === id
          ? {
              ...o,
              paymentStatus: o.paymentStatus === 'Pago' ? 'Pendente' : 'Pago',
              updatedAt: now,
            }
          : o,
      ),
    }));
  };

  const handleDeleteOrder = (id: string) => {
    if (guardReadOnly()) return;
    setData((prev) => ({
      ...prev,
      uniformOrders: prev.uniformOrders.filter((o) => o.id !== id),
    }));
    notify('info', 'Pedido de uniforme removido.');
  };

  const handleMarkThursdayBatchOrdered = (): number => {
    if (guardReadOnly()) return 0;
    const count = data.uniformOrders.filter((o) => o.status === 'Fila Quinta').length;
    if (count === 0) return 0;
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      uniformOrders: prev.uniformOrders.map((o) =>
        o.status === 'Fila Quinta'
          ? { ...o, status: 'Pedido Feito', updatedAt: now }
          : o,
      ),
    }));
    return count;
  };

  // --- Handlers Aba 3: Camisas & Campeonatos ---
  const handleAssignJersey = (
    studentId: string,
    jerseyNumber: number | null,
    origin: JerseyOrigin | null,
  ) => {
    if (guardReadOnly()) return;
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      students: prev.students.map((s) =>
        s.id === studentId
          ? {
              ...s,
              jerseyNumber,
              jerseyOrigin: jerseyNumber ? origin : null,
              updatedAt: now,
            }
          : s,
      ),
    }));
  };

  const handleToggleChampionshipField = (
    studentId: string,
    field: 'uniformUpdated' | 'registeredOnSite',
  ) => {
    if (guardReadOnly()) return;
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      students: prev.students.map((s) =>
        s.id === studentId
          ? {
              ...s,
              championship: {
                ...s.championship,
                [field]: !s.championship[field],
              },
              updatedAt: now,
            }
          : s,
      ),
    }));
  };

  const handleUpdateChampionshipAthlete = (
    studentId: string,
    update: ChampionshipAthleteUpdate,
  ) => {
    if (guardReadOnly()) return;
    const target = data.students.find((s) => s.id === studentId);
    if (!target) return;

    const normalizeName = (val: string) =>
      val
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
    const targetNormName = normalizeName(target.name);
    const now = new Date().toISOString();
    const todayIso = getTodayIso();

    setData((prev) => ({
      ...prev,
      students: prev.students.map((s) => {
        const isPrimary = s.id === studentId;
        const isSameLinkedName = normalizeName(s.name) === targetNormName;
        if (!isPrimary && !isSameLinkedName) return s;

        const nextDocuments = {
          ...s.documents,
          rgAluno: update.documents.rgAluno,
          eletrocardiograma: update.documents.eletrocardiograma,
          atestadoMedico: update.documents.atestadoMedico,
        };

        const nextValidity: DocumentValidityMap = {
          ...(s.documentValidity ?? {}),
        };

        for (const key of VALIDITY_DOCUMENT_KEYS) {
          const rawDate = (update.documentIssuedDates[key] ?? '').trim();
          const isDocChecked = update.documents[key];
          if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
            nextValidity[key] = {
              issuedAt: rawDate,
              expiresAt: addMonthsIso(rawDate, 6),
            };
          } else if (isDocChecked && !s.documents[key] && !nextValidity[key]?.issuedAt) {
            nextValidity[key] = {
              issuedAt: todayIso,
              expiresAt: addMonthsIso(todayIso, 6),
            };
          } else if (!rawDate && s.documentValidity?.[key]) {
            delete nextValidity[key];
          }
        }

        if (!isPrimary) {
          // Sincroniza documentos/exames para eventuais vínculos pelo mesmo nome na Aba 1
          return {
            ...s,
            documents: nextDocuments,
            documentValidity: nextValidity,
            updatedAt: now,
          };
        }

        const trimmedNotes = update.notes.trim();
        return {
          ...s,
          jerseyNumber: update.jerseyNumber,
          jerseyOrigin: update.jerseyNumber ? update.jerseyOrigin : null,
          documents: nextDocuments,
          documentValidity: nextValidity,
          championship: {
            ...s.championship,
            uniformUpdated: update.uniformUpdated,
            registeredOnSite: update.registeredOnSite,
            ...(update.jerseySize ? { jerseySize: update.jerseySize } : { jerseySize: '' }),
            registeredCategory: update.registeredCategory,
            notes: trimmedNotes,
          },
          updatedAt: now,
        };
      }),
    }));

    notify(
      'success',
      `Dados do campeonato e exames de ${target.name} atualizados (sincronizado com a Aba 1).`,
    );
  };

  // --- Handlers Aba 4: NexoControl & Configurações ---
  const handleConfirmNexoImport = (
    preview: NexoImportPreview,
    newStudentDocMode: NexoNewStudentDocMode,
  ) => {
    if (guardReadOnly()) return;
    setData((prev) => ({
      ...prev,
      students: applyMergedNexoImport(prev.students, preview, newStudentDocMode),
      staffMembers: applyMergedNexoStaffImport(prev.staffMembers, preview),
    }));
    const totalImported = preview.toCreate.length + preview.toMerge.length;
    const totalStaffBirthday = preview.staffToCreate.length + preview.staffToMerge.length;
    notify(
      'success',
      `Importação concluída: ${totalImported} aluno(s) ativo(s), ${totalStaffBirthday} professor(es)/equipe incluído(s) nos aniversariantes (fora de matrículas) e ${preview.ignoredInactiveCount} desativado(s) excluído(s).`,
    );
  };

  const handleUpdateGeneralGroupLink = (url: string) => {
    if (guardReadOnly()) return;
    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        generalGroupLink: url,
      },
    }));
  };

  const handleUpdateGroupLink = (category: Category, url: string) => {
    if (guardReadOnly()) return;
    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        groupLinks: {
          ...prev.settings.groupLinks,
          [category]: url,
        },
      },
    }));
  };

  const handleAddMessageTemplate = (title: string, body: string) => {
    if (guardReadOnly()) return;
    const newTpl: CustomMessageTemplate = {
      id: generateId('tpl'),
      title: title.trim(),
      body,
      variables: [...COMMON_TEMPLATE_VARIABLES],
    };
    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        messageTemplates: [...prev.settings.messageTemplates, newTpl],
      },
    }));
    notify('success', `Modelo "${newTpl.title}" adicionado.`);
  };

  const handleUpdateMessageTemplate = (
    id: string,
    title: string,
    body: string,
  ) => {
    if (guardReadOnly()) return;
    setData((prev) => {
      let nextBuiltInTemplates = prev.settings.templates;
      const nextList = prev.settings.messageTemplates.map((tpl) => {
        if (tpl.id !== id) return tpl;
        if (tpl.builtInKey) {
          nextBuiltInTemplates = {
            ...nextBuiltInTemplates,
            [tpl.builtInKey]: body,
          };
        }
        return {
          ...tpl,
          title: title.trim() || tpl.title,
          body,
        };
      });

      return {
        ...prev,
        settings: {
          ...prev.settings,
          templates: nextBuiltInTemplates,
          messageTemplates: nextList,
        },
      };
    });
    notify('success', 'Texto padrão atualizado.');
  };

  const handleDeleteMessageTemplate = (id: string) => {
    if (guardReadOnly()) return;
    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        messageTemplates: prev.settings.messageTemplates.filter((t) => t.id !== id),
      },
    }));
    notify('info', 'Modelo de mensagem excluído.');
  };

  const handleRestoreBuiltInTemplate = (id: string) => {
    if (guardReadOnly()) return;
    setData((prev) => {
      let nextBuiltInTemplates = prev.settings.templates;
      const nextList = prev.settings.messageTemplates.map((tpl) => {
        if (tpl.id !== id || !tpl.builtInKey) return tpl;
        const defaultBody = DEFAULT_TEMPLATES[tpl.builtInKey];
        nextBuiltInTemplates = {
          ...nextBuiltInTemplates,
          [tpl.builtInKey]: defaultBody,
        };
        return {
          ...tpl,
          body: defaultBody,
        };
      });

      return {
        ...prev,
        settings: {
          ...prev.settings,
          templates: nextBuiltInTemplates,
          messageTemplates: nextList,
        },
      };
    });
    notify('info', 'Texto padrão original restaurado.');
  };

  const handleUpdateBirthdayArt = (patch: Partial<BirthdayArtConfig>) => {
    if (guardReadOnly()) return;
    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        birthdayArt: {
          ...prev.settings.birthdayArt,
          ...patch,
        },
      },
    }));
  };

  // --- Handlers Recados do Balcão ---
  const handleAddNote = (text: string) => {
    if (guardReadOnly()) return;
    setData((prev) => ({
      ...prev,
      deskNotes: [
        {
          id: generateId('note'),
          text,
          done: false,
          createdAt: new Date().toISOString(),
          isDemo: false,
        },
        ...prev.deskNotes,
      ],
    }));
  };

  const handleToggleNote = (id: string) => {
    if (guardReadOnly()) return;
    setData((prev) => ({
      ...prev,
      deskNotes: prev.deskNotes.map((n) =>
        n.id === id ? { ...n, done: !n.done } : n,
      ),
    }));
  };

  const handleDeleteNote = (id: string) => {
    if (guardReadOnly()) return;
    setData((prev) => ({
      ...prev,
      deskNotes: prev.deskNotes.filter((n) => n.id !== id),
    }));
  };

  const handleClearDoneNotes = () => {
    if (guardReadOnly()) return;
    setData((prev) => ({
      ...prev,
      deskNotes: prev.deskNotes.filter((n) => !n.done),
    }));
  };

  const handleToggleReadOnly = () => {
    setReadOnly((prev) => {
      const next = !prev;
      notify(
        'info',
        next
          ? 'Modo Coordenação (Somente Leitura) ativado.'
          : 'Modo de edição da secretaria reativado.',
      );
      return next;
    });
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-28 text-slate-900">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        hasDemoData={hasDemoData}
        studentsCount={data.students.length}
        onExportBackup={handleExportBackup}
        onRestoreBackup={handleRestoreBackup}
        onClearDemoData={handleClearDemoData}
        onResetStudentsBase={handleResetStudentsBase}
        onOpenBirthdays={handleOpenBirthdays}
        syncStatus={syncStatus}
        lastSyncedAt={lastSyncedAt}
        syncError={syncError}
        onSupabaseConfigChanged={() => setConfigRevision((r) => r + 1)}
        onForceSync={() => setConfigRevision((r) => r + 1)}
        readOnly={readOnly}
        onToggleReadOnly={handleToggleReadOnly}
        onNotify={notify}
        tabCounts={tabCounts}
      />

      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
        <ExecutiveKpis
          students={data.students}
          staffMembers={data.staffMembers}
          trials={data.trials}
          onNavigate={handleKpiNavigate}
        />

        {activeTab === 'trials' && (
          <TabTrialsEnrollments
            trials={data.trials}
            students={data.students}
            settings={data.settings}
            readOnly={readOnly}
            onAddTrial={handleAddTrial}
            onUpdateTrialStatus={handleUpdateTrialStatus}
            onDeleteTrial={handleDeleteTrial}
            onConvertTrialToEnrollment={handleConvertTrialToEnrollment}
            onAddDirectStudent={handleAddDirectStudent}
            onToggleChecklist={handleToggleChecklist}
            onToggleDocument={handleToggleDocument}
            onUpdateDocumentIssuedDate={handleUpdateDocumentIssuedDate}
            onMarkStudentDocsOk={handleMarkStudentDocsOk}
            onMarkAllDocsOk={handleMarkAllDocsOk}
            onResetDocsBatch={handleResetDocsBatch}
            onUpdateStudentCategory={(studentId, category) =>
              handleMoveStudentCategory(studentId, category, { showWhatsAppPrompt: true })
            }
            onDeleteStudent={handleDeleteStudent}
            onOpenUniformForStudent={handleOpenUniformForStudent}
            onNotify={notify}
          />
        )}

        {activeTab === 'uniforms' && (
          <TabUniforms
            orders={data.uniformOrders}
            students={data.students}
            settings={data.settings}
            prefill={uniformPrefill}
            readOnly={readOnly}
            onClearPrefill={() => setUniformPrefill(null)}
            onAddOrder={handleAddUniformOrder}
            onUpdateOrderStatus={handleUpdateOrderStatus}
            onTogglePaymentStatus={handleTogglePaymentStatus}
            onDeleteOrder={handleDeleteOrder}
            onMarkThursdayBatchOrdered={handleMarkThursdayBatchOrdered}
            onNotify={notify}
          />
        )}

        {activeTab === 'jerseys' && (
          <TabJerseysChampionship
            students={data.students}
            uniformOrders={data.uniformOrders}
            readOnly={readOnly}
            onAssignJersey={handleAssignJersey}
            onToggleChampionshipField={handleToggleChampionshipField}
            onUpdateChampionshipAthlete={handleUpdateChampionshipAthlete}
            onMoveStudentCategory={(studentId, newCategory) =>
              handleMoveStudentCategory(studentId, newCategory, { showWhatsAppPrompt: true })
            }
            onNotify={notify}
          />
        )}

        {activeTab === 'nexo' && (
          <TabNexoSettings
            students={data.students}
            staffMembers={data.staffMembers}
            settings={data.settings}
            readOnly={readOnly}
            onConfirmNexoImport={handleConfirmNexoImport}
            onUpdateGeneralGroupLink={handleUpdateGeneralGroupLink}
            onUpdateGroupLink={handleUpdateGroupLink}
            onAddMessageTemplate={handleAddMessageTemplate}
            onUpdateMessageTemplate={handleUpdateMessageTemplate}
            onDeleteMessageTemplate={handleDeleteMessageTemplate}
            onRestoreBuiltInTemplate={handleRestoreBuiltInTemplate}
            onUpdateBirthdayArt={handleUpdateBirthdayArt}
            onNotify={notify}
          />
        )}
      </main>

      {!readOnly && (
        <DeskNotesDrawer
          notes={data.deskNotes}
          readOnly={readOnly}
          onAddNote={handleAddNote}
          onToggleNote={handleToggleNote}
          onDeleteNote={handleDeleteNote}
          onClearDone={handleClearDoneNotes}
        />
      )}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
