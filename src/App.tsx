import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AcademyData,
  ActiveTab,
  Category,
  DocumentKey,
  EnrollmentChecklistKey,
  JerseyOrigin,
  MessageTemplateKey,
  Student,
  TrialClass,
  TrialStatus,
  UniformOrder,
  UniformOrderStatus,
  UniformPrefill,
  createEmptyChecklist,
  createEmptyDocuments,
} from './types/academy';
import { academyRepository, downloadBackupFile } from './services/repository';
import {
  evaluateChampionshipEligibility,
  generateId,
  getChecklistProgress,
  getReferenceYear,
} from './utils/category';
import {
  NexoImportPreview,
  applyMergedNexoImport,
} from './utils/nexoImport';
import { getBirthdaysForMonth } from './utils/templates';
import { Header } from './components/Header';
import { TabTrialsEnrollments } from './components/TabTrialsEnrollments';
import { TabUniforms } from './components/TabUniforms';
import { TabJerseysChampionship } from './components/TabJerseysChampionship';
import { TabNexoSettings } from './components/TabNexoSettings';
import { DeskNotesDrawer } from './components/DeskNotesDrawer';
import { Toast, ToastMessage } from './components/Toast';

export default function App() {
  const [data, setData] = useState<AcademyData>(() => academyRepository.load());
  const [activeTab, setActiveTab] = useState<ActiveTab>('trials');
  const [uniformPrefill, setUniformPrefill] = useState<UniformPrefill | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Salvamento automático imediato no localStorage a cada alteração
  useEffect(() => {
    academyRepository.save(data);
  }, [data]);

  const notify = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: generateId('toast'), type, text });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3600);
  }, []);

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

  const handleOpenBirthdays = () => {
    setActiveTab('nexo');
    window.setTimeout(() => {
      const el = document.getElementById('aniversariantes-section');
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  // --- Handlers Aba 1: Experimentais & Matrículas ---
  const handleAddTrial = (
    trial: Omit<TrialClass, 'id' | 'createdAt' | 'status'>,
  ) => {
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
    setData((prev) => ({
      ...prev,
      trials: prev.trials.map((t) => (t.id === id ? { ...t, status } : t)),
    }));
  };

  const handleDeleteTrial = (id: string) => {
    setData((prev) => ({
      ...prev,
      trials: prev.trials.filter((t) => t.id !== id),
    }));
    notify('info', 'Agendamento experimental removido.');
  };

  const handleConvertTrialToEnrollment = (trialId: string): Student | null => {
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
    category: Category;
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
      students: [newStudent, ...prev.students],
    }));

    return newStudent;
  };

  const handleToggleChecklist = (
    studentId: string,
    key: EnrollmentChecklistKey,
  ) => {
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
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      students: prev.students.map((s) =>
        s.id === studentId
          ? {
              ...s,
              documents: { ...s.documents, [docKey]: !s.documents[docKey] },
              updatedAt: now,
            }
          : s,
      ),
    }));
  };

  const handleDeleteStudent = (studentId: string) => {
    setData((prev) => ({
      ...prev,
      students: prev.students.filter((s) => s.id !== studentId),
    }));
    notify('info', 'Aluno removido da lista.');
  };

  const handleOpenUniformForStudent = (prefill: UniformPrefill) => {
    setUniformPrefill(prefill);
    setActiveTab('uniforms');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // --- Handlers Aba 2: Uniformes ---
  const handleAddUniformOrder = (
    orderInput: Omit<UniformOrder, 'id' | 'createdAt' | 'updatedAt' | 'status'>,
  ) => {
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
      // Sincroniza checklist de uniforme e número da camisa (se Kit Jogo / Goleiro) no aluno vinculado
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
          jerseyNumber: shouldSetJersey ? (orderInput.shirtNumber ?? s.jerseyNumber) : s.jerseyNumber,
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
    const now = new Date().toISOString();
    setData((prev) => {
      const targetOrder = prev.uniformOrders.find((o) => o.id === id);
      const updatedOrders = prev.uniformOrders.map((o) =>
        o.id === id ? { ...o, status, updatedAt: now } : o,
      );

      // Se entregue, marca automaticamente uniforme atualizado no Semáforo de Campeonatos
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
    setData((prev) => ({
      ...prev,
      uniformOrders: prev.uniformOrders.filter((o) => o.id !== id),
    }));
    notify('info', 'Pedido de uniforme removido.');
  };

  const handleMarkThursdayBatchOrdered = (): number => {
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

  // --- Handlers Aba 4: NexoControl & Configurações ---
  const handleConfirmNexoImport = (preview: NexoImportPreview) => {
    setData((prev) => ({
      ...prev,
      students: applyMergedNexoImport(prev.students, preview),
    }));
    notify(
      'success',
      `Importação concluída: ${preview.toCreate.length} novo(s) e ${preview.toMerge.length} mesclado(s) mantendo checklists.`,
    );
  };

  const handleUpdateGroupLink = (category: Category, url: string) => {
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

  const handleUpdateTemplate = (key: MessageTemplateKey, value: string) => {
    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        templates: {
          ...prev.settings.templates,
          [key]: value,
        },
      },
    }));
  };

  // --- Handlers Recados do Balcão ---
  const handleAddNote = (text: string) => {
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
    setData((prev) => ({
      ...prev,
      deskNotes: prev.deskNotes.map((n) =>
        n.id === id ? { ...n, done: !n.done } : n,
      ),
    }));
  };

  const handleDeleteNote = (id: string) => {
    setData((prev) => ({
      ...prev,
      deskNotes: prev.deskNotes.filter((n) => n.id !== id),
    }));
  };

  const handleClearDoneNotes = () => {
    setData((prev) => ({
      ...prev,
      deskNotes: prev.deskNotes.filter((n) => !n.done),
    }));
  };

  return (
    <div className="min-h-screen bg-[#f4f6f9] pb-28 text-slate-900">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        hasDemoData={hasDemoData}
        onExportBackup={handleExportBackup}
        onRestoreBackup={handleRestoreBackup}
        onClearDemoData={handleClearDemoData}
        onOpenBirthdays={handleOpenBirthdays}
        tabCounts={tabCounts}
      />

      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
        {activeTab === 'trials' && (
          <TabTrialsEnrollments
            trials={data.trials}
            students={data.students}
            settings={data.settings}
            onAddTrial={handleAddTrial}
            onUpdateTrialStatus={handleUpdateTrialStatus}
            onDeleteTrial={handleDeleteTrial}
            onConvertTrialToEnrollment={handleConvertTrialToEnrollment}
            onAddDirectStudent={handleAddDirectStudent}
            onToggleChecklist={handleToggleChecklist}
            onToggleDocument={handleToggleDocument}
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
            onAssignJersey={handleAssignJersey}
            onToggleChampionshipField={handleToggleChampionshipField}
            onNotify={notify}
          />
        )}

        {activeTab === 'nexo' && (
          <TabNexoSettings
            students={data.students}
            settings={data.settings}
            onConfirmNexoImport={handleConfirmNexoImport}
            onUpdateGroupLink={handleUpdateGroupLink}
            onUpdateTemplate={handleUpdateTemplate}
            onNotify={notify}
          />
        )}
      </main>

      <DeskNotesDrawer
        notes={data.deskNotes}
        onAddNote={handleAddNote}
        onToggleNote={handleToggleNote}
        onDeleteNote={handleDeleteNote}
        onClearDone={handleClearDoneNotes}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
