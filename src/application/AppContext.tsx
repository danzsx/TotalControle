import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { DEFAULT_EXAM_ID, SCHEMA_VERSION } from '../domain/constants';
import { evaluateAllCards } from '../domain/cards/registry';
import type { EvaluatedCard } from '../domain/cards/types';
import { computePlan } from '../domain/distribution';
import {
  instantiateParsedDiscipline,
  type ParsedDisciplineDraft,
} from '../domain/editalParser';
import {
  createCustomDiscipline,
  defaultChecklist,
  instantiateTrailTemplate,
} from '../domain/prebuiltTrails';
import { uid } from '../domain/text';
import {
  HEARTBEAT_INTERVAL_MS,
  elapsedMs,
  heartbeat,
  pauseTimer,
  resumeTimer,
} from '../domain/timer';
import type {
  ActiveSession,
  AppMeta,
  ContentNode,
  CycleBlock,
  CycleSettings,
  CycleState,
  Discipline,
  DisciplineTheme,
  Difficulty,
  ErrorOrigin,
  ErrorRecord,
  ErrorReviewEntry,
  Exam,
  NavTab,
  OperationLog,
  PriorityLevel,
  Result,
  SessionRecord,
  SessionStatus,
  StudySessionOrigin,
  TrailTemplate,
} from '../domain/types';
import {
  validateCycleSettings,
  validateDisciplineInput,
  validateErrorInput,
  validateExamInput,
} from '../domain/validation';
import { createStorageBackend, type StorageBackend } from '../infra/desktop/bridge';
import { UnifiedRepository } from '../infra/sqlite/repository';
import type { SyncStatusSummary } from '../infra/sync/syncProvider';

export interface ToastItem {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

interface AppContextValue {
  ready: boolean;
  loadError: string | null;
  persistenceError: string | null;
  retryPersist: () => Promise<void>;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  meta: AppMeta;
  exams: Exam[];
  activeExam: Exam | null;
  allDisciplines: Discipline[];
  disciplines: Discipline[];
  activeDiscipline: Discipline | null;
  cycleSettings: CycleSettings;
  cycleState: CycleState;
  totalCompletedCycles: number;
  activeSession: ActiveSession | null;
  allSessions: SessionRecord[];
  sessions: SessionRecord[];
  allErrors: ErrorRecord[];
  errors: ErrorRecord[];
  operationLogs: OperationLog[];
  syncSummary: SyncStatusSummary;
  dbLocationLabel: string;
  isDesktop: boolean;
  toasts: ToastItem[];
  dismissToast: (id: string) => void;
  notify: (message: string, tone?: ToastItem['tone']) => void;

  // Navegação contextual entre módulos
  selectedContentForDrawer: { disciplineId: string; contentId: string } | null;
  setSelectedContentForDrawer: (
    val: { disciplineId: string; contentId: string } | null,
  ) => void;
  errorPrefill: { disciplineId?: string; contentId?: string } | null;
  clearErrorPrefill: () => void;
  errorsAllDisciplines: boolean;
  setErrorsAllDisciplines: (val: boolean) => void;
  openContentInTrail: (disciplineId: string, contentId: string) => void;
  openRegisterErrorForContent: (disciplineId: string, contentId: string) => void;
  startTrailSessionForContent: (disciplineId: string, contentId: string) => Promise<void>;
  startCycleSessionForContent: (disciplineId: string, contentId: string) => Promise<void>;

  // Concursos
  selectActiveExam: (id: string) => Promise<void>;
  addExam: (input: {
    name: string;
    description?: string;
    theme?: DisciplineTheme;
    targetDate?: string | null;
  }) => Promise<Result<Exam>>;
  updateExam: (exam: Exam, summary?: string) => Promise<Result<void>>;
  deleteExam: (examId: string) => Promise<Result<void>>;

  // Disciplinas e Trilhas
  selectActiveDiscipline: (id: string) => Promise<void>;
  addDisciplineFromTemplate: (
    template: TrailTemplate,
    options?: { inCycle?: boolean; weight?: 1 | 2 | 3 | 4 | 5; difficulty?: Difficulty },
  ) => Promise<Discipline>;
  addDisciplinesFromTemplates: (
    templates: TrailTemplate[],
    options?: { inCycle?: boolean },
  ) => Promise<Discipline[]>;
  addDisciplinesFromEdital: (
    drafts: ParsedDisciplineDraft[],
    options?: { inCycle?: boolean },
  ) => Promise<Discipline[]>;
  addCustomDiscipline: (input: {
    name: string;
    description: string;
    theme: DisciplineTheme;
    weight: 1 | 2 | 3 | 4 | 5;
    difficulty: Difficulty;
    inCycle: boolean;
  }) => Promise<Result<Discipline>>;
  updateDiscipline: (discipline: Discipline, summary?: string) => Promise<void>;
  archiveDiscipline: (disciplineId: string) => Promise<void>;
  deleteDiscipline: (disciplineId: string) => Promise<void>;
  addModuleToLevel: (
    disciplineId: string,
    levelId: string,
    title: string,
  ) => Promise<void>;
  updateContentNode: (
    disciplineId: string,
    content: ContentNode,
    logSummary?: string,
  ) => Promise<void>;
  addContentToModule: (
    disciplineId: string,
    levelId: string,
    moduleId: string,
    input: { title: string; description: string; difficulty: 1 | 2 | 3 | 4; editalRef?: string },
  ) => Promise<void>;
  deleteContentNode: (disciplineId: string, content: ContentNode) => Promise<void>;

  // Ciclo de Estudos e Cronômetro
  updateCycleSettings: (settings: CycleSettings) => Promise<Result<void>>;
  jumpToCycleBlock: (blockIndex: number) => Promise<void>;
  advanceCycleBlock: () => Promise<void>;
  restartCycle: () => Promise<void>;
  startBlockSession: (
    block?: CycleBlock,
    contentId?: string | null,
    contentTitle?: string | null,
  ) => Promise<void>;
  startFreeSession: (
    disciplineId: string,
    plannedMinutes?: number,
  ) => Promise<boolean>;
  pauseActiveSession: () => Promise<void>;
  resumeActiveSession: () => Promise<void>;
  setActiveSessionNotes: (notes: string) => Promise<void>;
  discardActiveSession: () => Promise<void>;
  finishActiveSession: (overrideMinutes?: number) => Promise<void>;
  skipCurrentBlock: () => Promise<void>;
  addManualSession: (input: {
    disciplineId: string;
    studiedMinutes: number;
    endedAtIso?: string;
    notes?: string;
    contentId?: string | null;
  }) => Promise<Result<void>>;
  updateStudySession: (
    sessionId: string,
    patch: { studiedMinutes: number; notes: string },
  ) => Promise<void>;
  deleteStudySession: (sessionId: string) => Promise<void>;

  // Caderno de Erros e Revisão Ativa
  registerError: (input: {
    disciplineId: string;
    contentId: string;
    description: string;
    correction: string;
    prevention: string;
    priority: PriorityLevel;
    origin: ErrorOrigin;
    registrationDate: string;
    referenceQuestion?: ErrorRecord['referenceQuestion'];
  }) => Promise<Result<ErrorRecord>>;
  updateError: (record: ErrorRecord) => Promise<void>;
  submitErrorReview: (
    error: ErrorRecord,
    newPriority: PriorityLevel,
    action?: ErrorReviewEntry['action'],
    notes?: string,
  ) => Promise<void>;
  deleteError: (error: ErrorRecord) => Promise<void>;

  // Cartas Colecionáveis & Conquistas
  evaluatedCards: EvaluatedCard[];
  cardsEnabled: boolean;
  setCardsEnabled: (enabled: boolean) => void;

  // Aparência (Claro / Escuro)
  themeMode: 'light' | 'dark';
  setThemeMode: (mode: 'light' | 'dark') => void;
  toggleThemeMode: () => void;

  // Configurações & Backup
  weeklyGoalMinutes: number;
  setWeeklyGoalMinutes: (minutes: number) => Promise<void>;
  updateUserName: (name: string) => Promise<void>;
  exportJsonBackup: () => Promise<void>;
  exportSqliteBackup: () => Promise<void>;
  restoreBackupJson: (
    rawJson: string,
    mode: 'replace' | 'merge',
  ) => Promise<Result<{ importedDisciplines: number; importedErrors: number; importedSessions: number }>>;
  restoreBackupSqlite: (bytes: Uint8Array) => Promise<Result<void>>;
  revealDataFolder: () => Promise<void>;
  resetAllData: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);
const TimerContext = createContext<number>(0);

export function useSessionTimer(): number {
  return useContext(TimerContext);
}

/**
 * Provider isolado para o tick de 500ms do cronômetro:
 * evita que a atualização de `elapsedSessionMs` re-renderize o AppProvider
 * e toda a árvore de consumidores de `useApp()`.
 */
const SessionTimerProvider: React.FC<{
  activeSession: ActiveSession | null;
  children: React.ReactNode;
}> = ({ activeSession, children }) => {
  const sessionRef = useRef<ActiveSession | null>(activeSession);
  sessionRef.current = activeSession;
  const [elapsedSessionMs, setElapsedSessionMs] = useState(() =>
    activeSession ? elapsedMs(activeSession, Date.now()) : 0,
  );

  const sessionId = activeSession?.id ?? null;
  const sessionStatus = activeSession?.status ?? null;
  const accumulatedMs = activeSession?.accumulatedMs ?? 0;
  const lastResumedAt = activeSession?.lastResumedAt ?? null;

  useEffect(() => {
    const sess = sessionRef.current;
    if (!sess) {
      setElapsedSessionMs(0);
      return;
    }
    setElapsedSessionMs(elapsedMs(sess, Date.now()));
    if (sess.status !== 'running') return;
    const interval = setInterval(() => {
      const current = sessionRef.current;
      if (current) {
        setElapsedSessionMs(elapsedMs(current, Date.now()));
      }
    }, 500);
    return () => clearInterval(interval);
  }, [sessionId, sessionStatus, accumulatedMs, lastResumedAt]);

  return (
    <TimerContext.Provider value={elapsedSessionMs}>
      {children}
    </TimerContext.Provider>
  );
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const repoRef = useRef<UnifiedRepository | null>(null);
  const backendRef = useRef<StorageBackend | null>(null);

  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [persistenceError, setPersistenceError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');

  const [meta, setMeta] = useState<AppMeta>({
    schemaVersion: SCHEMA_VERSION,
    deviceId: '',
    userName: 'Estudante',
    activeExamId: null,
    activeDisciplineId: null,
    lastSyncAt: null,
  });
  const [exams, setExams] = useState<Exam[]>([]);
  const [examCycles, setExamCycles] = useState<
    Record<string, { cycleSettings: CycleSettings; cycleState: CycleState }>
  >({});
  const [allDisciplines, setAllDisciplines] = useState<Discipline[]>([]);
  const [cycleSettings, setCycleSettings] = useState<CycleSettings>({
    cycleMinutes: 600,
    sessionMinutes: 50,
    minBlockMinutes: 25,
  });
  const [cycleState, setCycleState] = useState<CycleState>({
    plan: null,
    position: 0,
    cycleNumber: 1,
    completedCycles: 0,
  });
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null);
  const activeSessionRef = useRef<ActiveSession | null>(null);
  activeSessionRef.current = activeSession;
  const notesSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const persistenceErrorRef = useRef<string | null>(null);
  persistenceErrorRef.current = persistenceError;
  const [allSessions, setAllSessions] = useState<SessionRecord[]>([]);
  const [allErrors, setAllErrors] = useState<ErrorRecord[]>([]);
  const [allOperationLogs, setAllOperationLogs] = useState<OperationLog[]>([]);
  const [disciplineExamMap, setDisciplineExamMap] = useState<Record<string, string>>({});
  const [weeklyGoalMinutes, setWeeklyGoalMinutesState] = useState<number>(0);
  const [syncSummary, setSyncSummary] = useState<SyncStatusSummary>({
    mode: 'offline',
    pendingChanges: 0,
    lastSyncAt: null,
  });
  const [dbLocationLabel, setDbLocationLabel] = useState('');
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [unlockedCardsMap, setUnlockedCardsMap] = useState<Record<string, string>>({});
  const [cardsEnabled, setCardsEnabledState] = useState<boolean>(() => {
    try {
      return localStorage.getItem('total_controle_cards_enabled') !== 'false';
    } catch {
      return true;
    }
  });

  const [themeMode, setThemeModeState] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('total_controle_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('dark', themeMode === 'dark');
  }, [themeMode]);

  const setThemeMode = useCallback((mode: 'light' | 'dark') => {
    setThemeModeState(mode);
    try {
      localStorage.setItem('total_controle_theme', mode);
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, []);

  const toggleThemeMode = useCallback(() => {
    setThemeModeState((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem('total_controle_theme', next);
      } catch {
        // Ignore storage errors in restricted environments
      }
      return next;
    });
  }, []);

  const setCardsEnabled = useCallback(
    (enabled: boolean) => {
      setCardsEnabledState(enabled);
      try {
        localStorage.setItem('total_controle_cards_enabled', String(enabled));
      } catch {
        // Ignore storage errors in restricted environments
      }
      void repoRef.current?.setCardsEnabled(enabled).catch((err) => {
        const msg =
          err instanceof Error
            ? err.message
            : 'Falha ao salvar preferência de cartas em disco.';
        setPersistenceError(msg);
      });
      if (!enabled) {
        setActiveTab((prev) => (prev === 'cards' ? 'dashboard' : prev));
      }
    },
    [],
  );
  const cardsInitializedRef = useRef(false);

  const [selectedContentForDrawer, setSelectedContentForDrawer] = useState<{
    disciplineId: string;
    contentId: string;
  } | null>(null);
  const [errorPrefill, setErrorPrefill] = useState<{
    disciplineId?: string;
    contentId?: string;
  } | null>(null);
  const [errorsAllDisciplines, setErrorsAllDisciplines] = useState(false);

  const notify = useCallback(
    (message: string, tone: ToastItem['tone'] = 'info') => {
      const id = uid('toast');
      setToasts((prev) => [...prev, { id, message, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4000);
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const runPersisted = useCallback(
    async <T,>(fn: () => Promise<T>, errorLabel = 'Falha ao salvar alterações em disco.'): Promise<T | undefined> => {
      try {
        const result = await fn();
        setPersistenceError(null);
        return result;
      } catch (err) {
        const msg = err instanceof Error ? err.message : errorLabel;
        setPersistenceError(msg);
        notify(`${errorLabel} (${msg})`, 'error');
        return undefined;
      }
    },
    [notify],
  );

  const retryPersist = useCallback(async () => {
    const repo = repoRef.current;
    if (!repo) return;
    try {
      await repo.persist();
      setPersistenceError(null);
      notify('Alterações salvas com sucesso no banco local.', 'success');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Ainda não foi possível gravar em disco.';
      setPersistenceError(msg);
      notify(msg, 'error');
    }
  }, [notify]);

  const syncFromRepo = useCallback(() => {
    const repo = repoRef.current;
    if (!repo) return;
    const loaded = repo.loadAll();
    setMeta(loaded.meta);
    setExams(loaded.exams);
    setExamCycles(loaded.examCycles);
    setAllDisciplines(loaded.disciplines);
    setCycleSettings(loaded.cycleSettings);
    setCycleState(loaded.cycleState);
    setActiveSession(loaded.activeSession);
    setAllSessions(loaded.sessions);
    setAllErrors(loaded.errors);
    setAllOperationLogs(loaded.operationLogs);
    setDisciplineExamMap(loaded.disciplineExamMap);
    setSyncSummary(loaded.syncSummary);
    setUnlockedCardsMap(repo.getUnlockedCardsMap());
    setWeeklyGoalMinutesState(repo.getWeeklyGoalMinutes());
    if (repo.hasCardsEnabledMeta()) {
      setCardsEnabledState(repo.getCardsEnabled());
    }
    if (loaded.needsPersist) {
      void repo.persist().catch((err) => {
        const msg = err instanceof Error ? err.message : 'Falha ao gravar atualização em disco.';
        setPersistenceError(msg);
      });
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const backend = createStorageBackend();
        backendRef.current = backend;
        const repo = await UnifiedRepository.open(backend);
        if (!mounted) return;
        repoRef.current = repo;
        const loaded = repo.loadAll();
        setMeta(loaded.meta);
        setExams(loaded.exams);
        setExamCycles(loaded.examCycles);
        setAllDisciplines(loaded.disciplines);
        setCycleSettings(loaded.cycleSettings);
        setCycleState(loaded.cycleState);
        setActiveSession(loaded.activeSession);
        setAllSessions(loaded.sessions);
        setAllErrors(loaded.errors);
        setAllOperationLogs(loaded.operationLogs);
        setDisciplineExamMap(loaded.disciplineExamMap);
        setSyncSummary(loaded.syncSummary);
        setUnlockedCardsMap(repo.getUnlockedCardsMap());
        setWeeklyGoalMinutesState(repo.getWeeklyGoalMinutes());
        if (repo.hasCardsEnabledMeta()) {
          setCardsEnabledState(repo.getCardsEnabled());
        } else {
          // Migração única da preferência do localStorage para a tabela meta do SQLite
          let legacyEnabled = true;
          try {
            legacyEnabled =
              localStorage.getItem('total_controle_cards_enabled') !== 'false';
          } catch {
            legacyEnabled = true;
          }
          setCardsEnabledState(legacyEnabled);
          await repo.setCardsEnabled(legacyEnabled).catch(() => undefined);
        }
        if (loaded.needsPersist) {
          await repo.persist().catch((err) => {
            const msg = err instanceof Error ? err.message : 'Falha ao gravar estado recuperado em disco.';
            setPersistenceError(msg);
          });
        }
        setDbLocationLabel(await backend.getLocationLabel());
        if (repo.recoveryNotice) {
          notify(repo.recoveryNotice, 'warning');
        }
        if (loaded.sessionRestore?.recovered) {
          notify(
            'Sessão em andamento foi pausada automaticamente após o encerramento do aplicativo.',
            'warning',
          );
        }
        setReady(true);
      } catch (err) {
        if (!mounted) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Não foi possível inicializar o banco de dados local.',
        );
      }
    })();
    return () => {
      mounted = false;
    };
  }, [notify]);

  // Heartbeat a cada 15s para recuperação em caso de queda (sem recriar intervalos nem re-renderizar)
  const activeSessionId = activeSession?.id ?? null;
  const activeSessionStatus = activeSession?.status ?? null;

  useEffect(() => {
    if (!activeSessionId || activeSessionStatus !== 'running') return;
    const interval = setInterval(() => {
      const repo = repoRef.current;
      const current = activeSessionRef.current;
      if (!repo || !current || current.status !== 'running') return;
      const beaten = heartbeat(current, Date.now());
      activeSessionRef.current = beaten;
      void repo.saveActiveSession(beaten).catch((err) => {
        const msg = err instanceof Error ? err.message : 'Não foi possível gravar o progresso da sessão em disco.';
        setPersistenceError(msg);
        notify('Não foi possível gravar o progresso da sessão em disco.', 'error');
      });
    }, HEARTBEAT_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [activeSessionId, activeSessionStatus, notify]);

  // Flush de notas/sessão e proteção ao fechar janela com erro de persistência pendente
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      const repo = repoRef.current;
      const current = activeSessionRef.current;
      if (notesSaveTimerRef.current) {
        clearTimeout(notesSaveTimerRef.current);
        notesSaveTimerRef.current = null;
        if (repo && current) {
          void repo.saveActiveSession(
            current.status === 'running' ? heartbeat(current, Date.now()) : current,
          );
        }
      } else if (repo && current && current.status === 'running') {
        void repo.saveActiveSession(heartbeat(current, Date.now()));
      }
      if (persistenceErrorRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (notesSaveTimerRef.current) {
        clearTimeout(notesSaveTimerRef.current);
      }
    };
  }, []);

  const activeExam = useMemo(() => {
    if (exams.length === 0) return null;
    return exams.find((e) => e.id === meta.activeExamId) ?? exams[0];
  }, [exams, meta.activeExamId]);

  const disciplines = useMemo(() => {
    if (!activeExam) return allDisciplines;
    return allDisciplines.filter((d) => d.examId === activeExam.id);
  }, [allDisciplines, activeExam]);

  const activeExamDisciplineIds = useMemo(
    () => new Set(disciplines.map((d) => d.id)),
    [disciplines],
  );

  const sessions = useMemo(
    () =>
      allSessions.filter((s) => {
        if (activeExamDisciplineIds.has(s.disciplineId)) return true;
        if (!activeExam) return true;
        return disciplineExamMap[s.disciplineId] === activeExam.id;
      }),
    [allSessions, activeExamDisciplineIds, activeExam, disciplineExamMap],
  );

  const errors = useMemo(
    () => allErrors.filter((e) => activeExamDisciplineIds.has(e.disciplineId)),
    [allErrors, activeExamDisciplineIds],
  );

  const operationLogs = useMemo(
    () =>
      allOperationLogs.filter(
        (l) => !l.disciplineId || activeExamDisciplineIds.has(l.disciplineId),
      ),
    [allOperationLogs, activeExamDisciplineIds],
  );

  const activeDiscipline = useMemo(() => {
    if (disciplines.length === 0) return null;
    return (
      disciplines.find((d) => d.id === meta.activeDisciplineId) ?? disciplines[0]
    );
  }, [disciplines, meta.activeDisciplineId]);

  const selectActiveExam = useCallback(
    async (id: string) => {
      if (id === activeExam?.id) return;
      setSelectedContentForDrawer(null);
      setErrorsAllDisciplines(false);
      await repoRef.current?.setActiveExamId(id);
      syncFromRepo();
    },
    [activeExam?.id, syncFromRepo],
  );

  const addExam = useCallback(
    async (input: {
      name: string;
      description?: string;
      theme?: DisciplineTheme;
      targetDate?: string | null;
    }): Promise<Result<Exam>> => {
      const check = validateExamInput({ name: input.name });
      if (!check.ok) return check;
      const now = new Date().toISOString();
      const exam: Exam = {
        id: uid('exam'),
        name: input.name.trim(),
        description: input.description?.trim() ?? '',
        theme: input.theme ?? 'sky',
        targetDate: input.targetDate ?? null,
        sortOrder: exams.length,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        syncStatus: 'pending',
      };
      await repoRef.current?.saveExam(exam, `Concurso "${exam.name}" criado.`);
      await repoRef.current?.setActiveExamId(exam.id);
      setSelectedContentForDrawer(null);
      setErrorsAllDisciplines(false);
      syncFromRepo();
      notify(`Concurso "${exam.name}" criado.`, 'success');
      return { ok: true, value: exam };
    },
    [exams.length, notify, syncFromRepo],
  );

  const updateExam = useCallback(
    async (exam: Exam, summary?: string): Promise<Result<void>> => {
      const check = validateExamInput({ name: exam.name });
      if (!check.ok) return check;
      await repoRef.current?.saveExam(
        { ...exam, name: exam.name.trim(), description: exam.description.trim() },
        summary,
      );
      syncFromRepo();
      notify('Concurso atualizado.', 'success');
      return { ok: true, value: undefined };
    },
    [notify, syncFromRepo],
  );

  const deleteExam = useCallback(
    async (examId: string): Promise<Result<void>> => {
      if (exams.length <= 1) {
        return {
          ok: false,
          error: 'É necessário manter pelo menos um concurso ativo.',
        };
      }
      const target = exams.find((e) => e.id === examId);
      if (!target) return { ok: false, error: 'Concurso não encontrado.' };
      if (
        activeSession &&
        allDisciplines.some(
          (d) => d.id === activeSession.disciplineId && d.examId === examId,
        )
      ) {
        await repoRef.current?.saveActiveSession(null);
      }
      await repoRef.current?.deleteExam(examId, target.name);
      if (meta.activeExamId === examId) {
        const nextExam = exams.find((e) => e.id !== examId);
        await repoRef.current?.setActiveExamId(nextExam?.id ?? null);
      }
      setSelectedContentForDrawer(null);
      syncFromRepo();
      notify(`Concurso "${target.name}" removido.`, 'info');
      return { ok: true, value: undefined };
    },
    [activeSession, allDisciplines, exams, meta.activeExamId, notify, syncFromRepo],
  );

  const clearErrorPrefill = useCallback(() => setErrorPrefill(null), []);

  const openContentInTrail = useCallback(
    async (disciplineId: string, contentId: string) => {
      const targetDisc = allDisciplines.find((d) => d.id === disciplineId);
      if (targetDisc && targetDisc.examId !== activeExam?.id) {
        await repoRef.current?.setActiveExamId(targetDisc.examId);
      }
      await repoRef.current?.setActiveDisciplineId(disciplineId);
      syncFromRepo();
      setSelectedContentForDrawer({ disciplineId, contentId });
      setActiveTab('trails');
    },
    [activeExam?.id, allDisciplines, syncFromRepo],
  );

  const openRegisterErrorForContent = useCallback(
    async (disciplineId: string, contentId: string) => {
      setErrorsAllDisciplines(false);
      const targetDisc = allDisciplines.find((d) => d.id === disciplineId);
      if (targetDisc && targetDisc.examId !== activeExam?.id) {
        await repoRef.current?.setActiveExamId(targetDisc.examId);
      }
      await repoRef.current?.setActiveDisciplineId(disciplineId);
      syncFromRepo();
      setErrorPrefill({ disciplineId, contentId });
      setActiveTab('errors');
    },
    [activeExam?.id, allDisciplines, syncFromRepo],
  );

  const selectActiveDiscipline = useCallback(
    async (id: string) => {
      await repoRef.current?.setActiveDisciplineId(id);
      syncFromRepo();
    },
    [syncFromRepo],
  );

  const addDisciplineFromTemplate = useCallback(
    async (
      template: TrailTemplate,
      options?: { inCycle?: boolean; weight?: 1 | 2 | 3 | 4 | 5; difficulty?: Difficulty },
    ) => {
      const repo = repoRef.current!;
      const disc = instantiateTrailTemplate(template, {
        examId: activeExam?.id ?? DEFAULT_EXAM_ID,
        sortOrder: disciplines.length,
        inCycle: options?.inCycle ?? false,
        weight: options?.weight ?? 3,
        difficulty: options?.difficulty ?? 'medium',
      });
      await repo.saveDiscipline(disc, `Trilha "${disc.name}" adicionada.`);
      await repo.setActiveDisciplineId(disc.id);
      syncFromRepo();
      notify(`Trilha "${disc.name}" adicionada.`, 'success');
      return disc;
    },
    [activeExam?.id, disciplines.length, notify, syncFromRepo],
  );

  const addDisciplinesFromTemplates = useCallback(
    async (
      templates: TrailTemplate[],
      options?: { inCycle?: boolean },
    ) => {
      const repo = repoRef.current!;
      const currentCount = disciplines.length;
      const createdList: Discipline[] = templates.map((tpl, i) =>
        instantiateTrailTemplate(tpl, {
          examId: activeExam?.id ?? DEFAULT_EXAM_ID,
          sortOrder: currentCount + i,
          inCycle: options?.inCycle ?? false,
        }),
      );

      await runPersisted(
        async () => {
          await repo.saveDisciplinesBatch(createdList, {
            activeDisciplineId: createdList[0]?.id ?? null,
            summaryBuilder: (d) => `Trilha "${d.name}" adicionada.`,
          });
          syncFromRepo();
          notify(`${createdList.length} trilhas adicionadas com sucesso!`, 'success');
        },
        'Falha ao salvar trilhas do catálogo.',
      );
      return createdList;
    },
    [activeExam?.id, disciplines.length, notify, runPersisted, syncFromRepo],
  );

  const addDisciplinesFromEdital = useCallback(
    async (
      drafts: ParsedDisciplineDraft[],
      options?: { inCycle?: boolean },
    ) => {
      const repo = repoRef.current!;
      const selected = drafts.filter((d) => d.selected && d.name.trim().length > 0);
      const currentCount = disciplines.length;
      const createdList: Discipline[] = selected.map((draft, i) =>
        instantiateParsedDiscipline(draft, {
          examId: activeExam?.id ?? DEFAULT_EXAM_ID,
          sortOrder: currentCount + i,
          inCycle: options?.inCycle ?? false,
        }),
      );

      await runPersisted(
        async () => {
          await repo.saveDisciplinesBatch(createdList, {
            activeDisciplineId: createdList[0]?.id ?? null,
            summaryBuilder: (d) => `Trilha "${d.name}" gerada via edital.`,
          });
          syncFromRepo();
          if (createdList.length > 0) {
            notify(
              `${createdList.length} trilha${createdList.length === 1 ? '' : 's'} gerada${createdList.length === 1 ? '' : 's'} a partir do edital!`,
              'success',
            );
          }
        },
        'Falha ao salvar trilhas geradas do edital.',
      );
      return createdList;
    },
    [activeExam?.id, disciplines.length, notify, runPersisted, syncFromRepo],
  );

  const addCustomDiscipline = useCallback(
    async (input: {
      name: string;
      description: string;
      theme: DisciplineTheme;
      weight: 1 | 2 | 3 | 4 | 5;
      difficulty: Difficulty;
      inCycle: boolean;
    }): Promise<Result<Discipline>> => {
      const check = validateDisciplineInput({
        name: input.name,
        weight: input.weight,
      });
      if (!check.ok) return check;
      const repo = repoRef.current!;
      const disc = createCustomDiscipline({
        ...input,
        examId: activeExam?.id ?? DEFAULT_EXAM_ID,
        sortOrder: disciplines.length,
      });
      await repo.saveDiscipline(disc, `Disciplina "${disc.name}" criada.`);
      await repo.setActiveDisciplineId(disc.id);
      syncFromRepo();
      notify(`Disciplina "${disc.name}" criada.`, 'success');
      return { ok: true, value: disc };
    },
    [activeExam?.id, disciplines.length, notify, syncFromRepo],
  );

  const updateDiscipline = useCallback(
    async (discipline: Discipline, summary?: string) => {
      await runPersisted(
        async () => {
          await repoRef.current?.saveDiscipline(discipline, summary);
          syncFromRepo();
        },
        'Falha ao salvar alterações da disciplina.',
      );
    },
    [runPersisted, syncFromRepo],
  );

  const archiveDiscipline = useCallback(
    async (disciplineId: string) => {
      const target =
        disciplines.find((d) => d.id === disciplineId) ??
        allDisciplines.find((d) => d.id === disciplineId);
      if (!target) return;
      await runPersisted(
        async () => {
          if (activeSession?.disciplineId === disciplineId) {
            await repoRef.current?.saveActiveSession(null);
          }
          await repoRef.current?.archiveDiscipline(disciplineId, target.name);
          syncFromRepo();
          notify(
            `Disciplina "${target.name}" arquivada. Suas horas e sequência foram preservadas.`,
            'info',
          );
        },
        'Falha ao arquivar disciplina.',
      );
    },
    [activeSession?.disciplineId, allDisciplines, disciplines, notify, runPersisted, syncFromRepo],
  );

  const deleteDiscipline = useCallback(
    async (disciplineId: string) => {
      const target =
        disciplines.find((d) => d.id === disciplineId) ??
        allDisciplines.find((d) => d.id === disciplineId);
      if (!target) return;
      await runPersisted(
        async () => {
          if (activeSession?.disciplineId === disciplineId) {
            await repoRef.current?.saveActiveSession(null);
          }
          await repoRef.current?.deleteDiscipline(disciplineId, target.name);
          syncFromRepo();
          notify(`Disciplina "${target.name}" removida.`, 'info');
        },
        'Falha ao remover disciplina.',
      );
    },
    [activeSession?.disciplineId, allDisciplines, disciplines, notify, runPersisted, syncFromRepo],
  );

  const addModuleToLevel = useCallback(
    async (disciplineId: string, levelId: string, title: string) => {
      const trimmed = title.trim();
      if (!trimmed) return;
      const disc = disciplines.find((d) => d.id === disciplineId);
      if (!disc) return;
      const updatedDisc: Discipline = {
        ...disc,
        levels: disc.levels.map((lvl) =>
          lvl.id === levelId
            ? {
                ...lvl,
                modules: [
                  ...lvl.modules,
                  {
                    id: uid('mod'),
                    levelId,
                    disciplineId,
                    title: trimmed,
                    sortOrder: lvl.modules.length,
                    contents: [],
                  },
                ],
              }
            : lvl,
        ),
      };
      await runPersisted(
        async () => {
          await repoRef.current?.saveDiscipline(
            updatedDisc,
            `Módulo "${trimmed}" adicionado em ${disc.name}.`,
          );
          syncFromRepo();
          notify(`Módulo "${trimmed}" adicionado.`, 'success');
        },
        'Falha ao adicionar módulo.',
      );
    },
    [disciplines, notify, runPersisted, syncFromRepo],
  );

  const updateContentNode = useCallback(
    async (_disciplineId: string, content: ContentNode, logSummary?: string) => {
      await runPersisted(
        async () => {
          await repoRef.current?.saveContentNode(content, logSummary);
          syncFromRepo();
        },
        'Falha ao salvar alterações do conteúdo.',
      );
    },
    [runPersisted, syncFromRepo],
  );

  const addContentToModule = useCallback(
    async (
      disciplineId: string,
      levelId: string,
      moduleId: string,
      input: {
        title: string;
        description: string;
        difficulty: 1 | 2 | 3 | 4;
        editalRef?: string;
      },
    ) => {
      const disc = disciplines.find((d) => d.id === disciplineId);
      if (!disc) return;
      const now = new Date().toISOString();
      const mod = disc.levels
        .find((l) => l.id === levelId)
        ?.modules.find((m) => m.id === moduleId);
      const newNode: ContentNode = {
        id: uid('cnt'),
        disciplineId,
        levelId,
        moduleId,
        title: input.title.trim(),
        description: input.description.trim(),
        editalRef: input.editalRef?.trim() || undefined,
        sortOrder: mod ? mod.contents.length : 0,
        status: 'nao_iniciado',
        checklist: defaultChecklist(),
        completedAt: null,
        exercisesDone: 0,
        exercisesCorrect: 0,
        difficulty: input.difficulty,
        markedForReview: false,
        reviewCount: 0,
        lastStudiedAt: null,
        notes: '',
        difficulties: '',
        history: [],
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        syncStatus: 'pending',
      };
      await repoRef.current?.saveContentNode(
        newNode,
        `Conteúdo "${newNode.title}" adicionado em ${disc.name}.`,
      );
      syncFromRepo();
      notify(`Conteúdo "${newNode.title}" adicionado.`, 'success');
    },
    [disciplines, notify, syncFromRepo],
  );

  const deleteContentNode = useCallback(
    async (_disciplineId: string, content: ContentNode) => {
      await runPersisted(
        async () => {
          const current = activeSessionRef.current;
          if (current?.contentId === content.id) {
            const detached: ActiveSession = {
              ...current,
              contentId: null,
              contentTitle: null,
            };
            activeSessionRef.current = detached;
            await repoRef.current?.saveActiveSession(detached);
          }
          await repoRef.current?.deleteContentNode(content);
          syncFromRepo();
          notify(`Conteúdo "${content.title}" removido.`, 'info');
        },
        'Falha ao remover conteúdo.',
      );
    },
    [notify, runPersisted, syncFromRepo],
  );

  const updateCycleSettings = useCallback(
    async (settings: CycleSettings): Promise<Result<void>> => {
      const check = validateCycleSettings(settings);
      if (!check.ok) return check;
      await repoRef.current?.updateCycleSettings(settings);
      syncFromRepo();
      notify('Configurações do ciclo atualizadas.', 'success');
      return { ok: true, value: undefined };
    },
    [notify, syncFromRepo],
  );

  const jumpToCycleBlock = useCallback(
    async (blockIndex: number) => {
      const blocks = cycleState.plan?.blocks ?? [];
      if (blockIndex < 0 || blockIndex >= blocks.length) return;
      await repoRef.current?.saveCycleState({
        ...cycleState,
        position: blockIndex,
      });
      syncFromRepo();
    },
    [cycleState, syncFromRepo],
  );

  const advanceCycleState = useCallback(
    (state: CycleState): CycleState => {
      const total = state.plan?.blocks.length ?? 0;
      if (total === 0) return state;
      const nextPos = state.position + 1;
      if (nextPos >= total) {
        return {
          ...state,
          position: 0,
          cycleNumber: state.cycleNumber + 1,
          completedCycles: state.completedCycles + 1,
        };
      }
      return { ...state, position: nextPos };
    },
    [],
  );

  const advanceCycleBlock = useCallback(async () => {
    const next = advanceCycleState(cycleState);
    await repoRef.current?.saveCycleState(next);
    syncFromRepo();
  }, [advanceCycleState, cycleState, syncFromRepo]);

  const restartCycle = useCallback(async () => {
    const plan = computePlan(disciplines, cycleSettings);
    await repoRef.current?.saveCycleState(
      {
        ...cycleState,
        plan,
        position: 0,
      },
      `Ciclo #${cycleState.cycleNumber} reiniciado para o bloco 1.`,
    );
    syncFromRepo();
    notify('Ciclo reposicionado no primeiro bloco.', 'info');
  }, [cycleSettings, cycleState, disciplines, notify, syncFromRepo]);

  const startBlockSession = useCallback(
    async (
      blockArg?: CycleBlock,
      contentId: string | null = null,
      contentTitle: string | null = null,
    ) => {
      if (activeSession) {
        notify('Já existe uma sessão em andamento.', 'warning');
        return;
      }
      const blocks = cycleState.plan?.blocks ?? [];
      const block = blockArg ?? blocks[cycleState.position];
      if (!block) {
        notify('Adicione disciplinas ao ciclo antes de iniciar.', 'warning');
        return;
      }
      const nowMs = Date.now();
      const session: ActiveSession = {
        id: uid('sess'),
        origin: 'ciclo',
        disciplineId: block.disciplineId,
        disciplineName: block.disciplineName,
        contentId,
        contentTitle,
        blockIndex: block.index,
        cycleNumber: cycleState.cycleNumber,
        plannedMinutes: block.plannedMinutes,
        status: 'running',
        startedAt: new Date(nowMs).toISOString(),
        accumulatedMs: 0,
        lastResumedAt: nowMs,
        lastHeartbeatAt: nowMs,
        notes: '',
      };
      await repoRef.current?.saveActiveSession(session);
      syncFromRepo();
    },
    [activeSession, cycleState, notify, syncFromRepo],
  );

  const startFreeSession = useCallback(
    async (disciplineId: string, plannedMinutesArg?: number): Promise<boolean> => {
      if (activeSession) {
        notify(
          'Finalize ou descarte a sessão atual antes de iniciar outra.',
          'warning',
        );
        return false;
      }
      const disc =
        disciplines.find((d) => d.id === disciplineId) ??
        allDisciplines.find((d) => d.id === disciplineId);
      if (!disc) return false;
      const defaultMinutes =
        disc.sessionMinutesOverride ?? cycleSettings.sessionMinutes;
      const plannedMinutes =
        plannedMinutesArg !== undefined && Number.isFinite(plannedMinutesArg)
          ? Math.max(1, Math.min(360, Math.round(plannedMinutesArg)))
          : defaultMinutes;
      const nowMs = Date.now();
      const session: ActiveSession = {
        id: uid('sess'),
        origin: 'livre',
        disciplineId: disc.id,
        disciplineName: disc.name,
        contentId: null,
        contentTitle: null,
        blockIndex: -1,
        cycleNumber: 0,
        plannedMinutes,
        status: 'running',
        startedAt: new Date(nowMs).toISOString(),
        accumulatedMs: 0,
        lastResumedAt: nowMs,
        lastHeartbeatAt: nowMs,
        notes: '',
      };
      await repoRef.current?.saveActiveSession(session);
      syncFromRepo();
      notify(`Estudo livre iniciado em "${disc.name}".`, 'info');
      return true;
    },
    [
      activeSession,
      allDisciplines,
      cycleSettings.sessionMinutes,
      disciplines,
      notify,
      syncFromRepo,
    ],
  );

  const startTrailSessionForContent = useCallback(
    async (disciplineId: string, contentId: string) => {
      if (activeSession) {
        notify(
          'Finalize ou descarte a sessão atual antes de iniciar outra.',
          'warning',
        );
        return;
      }
      const disc = disciplines.find((d) => d.id === disciplineId);
      if (!disc) return;
      let contentTitle: string | null = null;
      for (const l of disc.levels) {
        for (const m of l.modules) {
          const found = m.contents.find((c) => c.id === contentId);
          if (found) contentTitle = found.title;
        }
      }
      const nowMs = Date.now();
      const session: ActiveSession = {
        id: uid('sess'),
        origin: 'trilha',
        disciplineId: disc.id,
        disciplineName: disc.name,
        contentId,
        contentTitle,
        blockIndex: -1,
        cycleNumber: 0,
        plannedMinutes: disc.sessionMinutesOverride ?? cycleSettings.sessionMinutes,
        status: 'running',
        startedAt: new Date(nowMs).toISOString(),
        accumulatedMs: 0,
        lastResumedAt: nowMs,
        lastHeartbeatAt: nowMs,
        notes: '',
      };
      await repoRef.current?.saveActiveSession(session);
      syncFromRepo();
      notify(`Sessão iniciada em "${contentTitle ?? disc.name}".`, 'info');
    },
    [activeSession, cycleSettings.sessionMinutes, disciplines, notify, syncFromRepo],
  );

  const startCycleSessionForContent = useCallback(
    async (disciplineId: string, contentId: string) => {
      const disc = disciplines.find((d) => d.id === disciplineId);
      if (!disc) return;
      let contentTitle: string | null = null;
      for (const l of disc.levels) {
        for (const m of l.modules) {
          const found = m.contents.find((c) => c.id === contentId);
          if (found) contentTitle = found.title;
        }
      }
      setActiveTab('cycle');
      if (activeSession) {
        notify(
          'Finalize ou descarte a sessão atual antes de iniciar outra.',
          'warning',
        );
        return;
      }
      const allBlocks = cycleState.plan?.blocks ?? [];
      const matchingBlock =
        allBlocks
          .slice(cycleState.position)
          .find((b) => b.disciplineId === disciplineId) ??
        allBlocks.find((b) => b.disciplineId === disciplineId);
      if (!matchingBlock) {
        notify(
          'Esta disciplina não está incluída no ciclo de estudos. Iniciando sessão pela Trilha.',
          'info',
        );
        await startTrailSessionForContent(disciplineId, contentId);
        setActiveTab('trails');
        return;
      }
      await startBlockSession(matchingBlock, contentId, contentTitle);
    },
    [
      activeSession,
      cycleState.plan,
      cycleState.position,
      disciplines,
      notify,
      startBlockSession,
      startTrailSessionForContent,
    ],
  );

  const pauseActiveSession = useCallback(async () => {
    if (!activeSession) return;
    const paused = pauseTimer(activeSession, Date.now());
    await repoRef.current?.saveActiveSession(paused);
    syncFromRepo();
  }, [activeSession, syncFromRepo]);

  const resumeActiveSession = useCallback(async () => {
    if (!activeSession) return;
    const resumed = resumeTimer(activeSession, Date.now());
    await repoRef.current?.saveActiveSession(resumed);
    syncFromRepo();
  }, [activeSession, syncFromRepo]);

  const setActiveSessionNotes = useCallback(
    async (notes: string) => {
      const current = activeSessionRef.current;
      if (!current) return;
      const next = { ...current, notes };
      activeSessionRef.current = next;
      setActiveSession(next);
      if (notesSaveTimerRef.current) {
        clearTimeout(notesSaveTimerRef.current);
      }
      notesSaveTimerRef.current = setTimeout(() => {
        const latest = activeSessionRef.current;
        if (latest) {
          void repoRef.current?.saveActiveSession(latest).catch((err) => {
            const msg =
              err instanceof Error
                ? err.message
                : 'Falha ao salvar anotações da sessão em disco.';
            setPersistenceError(msg);
            notify('Falha ao salvar anotações da sessão em disco.', 'error');
          });
        }
      }, 500);
    },
    [notify],
  );

  const discardActiveSession = useCallback(async () => {
    if (notesSaveTimerRef.current) {
      clearTimeout(notesSaveTimerRef.current);
      notesSaveTimerRef.current = null;
    }
    const isDetached =
      activeSession?.origin === 'trilha' || activeSession?.origin === 'livre';
    await repoRef.current?.saveActiveSession(null);
    syncFromRepo();
    notify(
      isDetached
        ? 'Sessão descartada.'
        : 'Sessão descartada sem alterar o ciclo.',
      'info',
    );
  }, [activeSession?.origin, notify, syncFromRepo]);

  const finishActiveSession = useCallback(
    async (overrideMinutes?: number) => {
      const session = activeSessionRef.current;
      if (!session) return;
      if (notesSaveTimerRef.current) {
        clearTimeout(notesSaveTimerRef.current);
        notesSaveTimerRef.current = null;
      }
      const origin: StudySessionOrigin =
        session.origin === 'trilha' || session.origin === 'livre'
          ? session.origin
          : 'ciclo';
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const rawMinutes = Math.round(elapsedMs(session, nowMs) / 60_000);
      const studiedMinutes =
        overrideMinutes !== undefined && Number.isFinite(overrideMinutes)
          ? Math.max(0, Math.min(1440, Math.round(overrideMinutes)))
          : Math.max(1, rawMinutes);

      const disc = allDisciplines.find((d) => d.id === session.disciplineId);
      const status: SessionStatus =
        studiedMinutes <= 0
          ? 'skipped'
          : studiedMinutes >= session.plannedMinutes * 0.8
            ? 'completed'
            : 'partial';

      const record: SessionRecord = {
        id: session.id,
        origin,
        disciplineId: session.disciplineId,
        disciplineName: session.disciplineName,
        disciplineTheme: disc?.theme ?? 'sky',
        contentId: session.contentId,
        contentTitle: session.contentTitle,
        cycleNumber: session.cycleNumber,
        blockIndex: session.blockIndex,
        startedAt: session.startedAt,
        endedAt: nowIso,
        plannedMinutes: session.plannedMinutes,
        studiedMinutes,
        status,
        notes: session.notes,
        createdAt: nowIso,
        updatedAt: nowIso,
        syncStatus: 'pending',
      };

      let linkedContent: ContentNode | null = null;
      if (disc && session.contentId) {
        for (const l of disc.levels) {
          for (const m of l.modules) {
            const found = m.contents.find(
              (c) => c.id === session.contentId,
            );
            if (found) linkedContent = found;
          }
        }
      }

      const targetExamId = disc?.examId ?? activeExam?.id;
      const targetCycleState =
        (targetExamId ? examCycles[targetExamId]?.cycleState : undefined) ??
        cycleState;
      const shouldAdvanceCycle =
        origin === 'ciclo' && session.blockIndex === targetCycleState.position;
      const nextCycleState = shouldAdvanceCycle
        ? advanceCycleState(targetCycleState)
        : null;
      await runPersisted(
        async () => {
          await repoRef.current?.finishStudySession({
            record,
            nextCycleState,
            linkedContent,
            examId: targetExamId,
          });
          syncFromRepo();
          notify('Sessão registrada no histórico.', 'success');
        },
        'Falha ao registrar sessão de estudo em disco.',
      );
    },
    [
      activeExam?.id,
      advanceCycleState,
      allDisciplines,
      cycleState,
      examCycles,
      notify,
      runPersisted,
      syncFromRepo,
    ],
  );

  const skipCurrentBlock = useCallback(async () => {
    if (activeSessionRef.current) {
      notify(
        'Finalize ou descarte a sessão em andamento antes de pular o bloco.',
        'warning',
      );
      return;
    }
    const blocks = cycleState.plan?.blocks ?? [];
    const block = blocks[cycleState.position];
    if (!block) return;
    const nowIso = new Date().toISOString();
    const record: SessionRecord = {
      id: uid('sess'),
      origin: 'ciclo',
      disciplineId: block.disciplineId,
      disciplineName: block.disciplineName,
      disciplineTheme: block.theme,
      contentId: null,
      contentTitle: null,
      cycleNumber: cycleState.cycleNumber,
      blockIndex: block.index,
      startedAt: nowIso,
      endedAt: nowIso,
      plannedMinutes: block.plannedMinutes,
      studiedMinutes: 0,
      status: 'skipped',
      notes: 'Bloco pulado',
      createdAt: nowIso,
      updatedAt: nowIso,
      syncStatus: 'pending',
    };
    const nextCycleState = advanceCycleState(cycleState);
    await runPersisted(
      async () => {
        await repoRef.current?.finishStudySession({
          record,
          nextCycleState,
          linkedContent: null,
          examId: activeExam?.id,
        });
        syncFromRepo();
        notify(`Bloco de ${block.disciplineName} pulado.`, 'info');
      },
      'Falha ao pular bloco do ciclo.',
    );
  }, [activeExam?.id, advanceCycleState, cycleState, notify, runPersisted, syncFromRepo]);

  const addManualSession = useCallback(
    async (input: {
      disciplineId: string;
      studiedMinutes: number;
      endedAtIso?: string;
      notes?: string;
      contentId?: string | null;
    }): Promise<Result<void>> => {
      const disc =
        disciplines.find((d) => d.id === input.disciplineId) ??
        allDisciplines.find((d) => d.id === input.disciplineId);
      if (!disc) return { ok: false, error: 'Selecione uma disciplina válida.' };
      if (!Number.isFinite(input.studiedMinutes) || input.studiedMinutes < 1 || input.studiedMinutes > 1440) {
        return { ok: false, error: 'Informe um tempo entre 1 e 1440 minutos.' };
      }
      const minutes = Math.round(input.studiedMinutes);
      const endDate = input.endedAtIso ? new Date(input.endedAtIso) : new Date();
      const validEnd = Number.isNaN(endDate.getTime()) ? new Date() : endDate;
      const startDate = new Date(validEnd.getTime() - minutes * 60_000);
      const nowIso = new Date().toISOString();

      let linkedContent: ContentNode | null = null;
      if (input.contentId) {
        for (const l of disc.levels) {
          for (const m of l.modules) {
            const found = m.contents.find((c) => c.id === input.contentId);
            if (found) linkedContent = found;
          }
        }
      }

      const record: SessionRecord = {
        id: uid('sess'),
        origin: linkedContent ? 'trilha' : 'livre',
        disciplineId: disc.id,
        disciplineName: disc.name,
        disciplineTheme: disc.theme,
        contentId: linkedContent?.id ?? null,
        contentTitle: linkedContent?.title ?? null,
        cycleNumber: 0,
        blockIndex: -1,
        startedAt: startDate.toISOString(),
        endedAt: validEnd.toISOString(),
        plannedMinutes: minutes,
        studiedMinutes: minutes,
        status: 'completed',
        notes: input.notes?.trim() ?? '',
        createdAt: nowIso,
        updatedAt: nowIso,
        syncStatus: 'pending',
      };

      const saved = await runPersisted(
        async () => {
          await repoRef.current?.finishStudySession({
            record,
            nextCycleState: null,
            linkedContent,
            examId: disc.examId,
          });
          syncFromRepo();
          notify(`Sessão manual de ${minutes} min registrada.`, 'success');
          return true;
        },
        'Falha ao registrar sessão manual.',
      );
      return saved
        ? { ok: true, value: undefined }
        : { ok: false, error: 'Não foi possível salvar a sessão manual.' };
    },
    [allDisciplines, disciplines, notify, runPersisted, syncFromRepo],
  );

  const updateStudySession = useCallback(
    async (sessionId: string, patch: { studiedMinutes: number; notes: string }) => {
      await runPersisted(
        async () => {
          await repoRef.current?.updateStudySession(sessionId, patch);
          syncFromRepo();
          notify('Sessão atualizada.', 'success');
        },
        'Falha ao atualizar sessão.',
      );
    },
    [notify, runPersisted, syncFromRepo],
  );

  const deleteStudySession = useCallback(
    async (sessionId: string) => {
      await runPersisted(
        async () => {
          await repoRef.current?.deleteStudySession(sessionId);
          syncFromRepo();
          notify('Sessão removida do histórico.', 'info');
        },
        'Falha ao remover sessão.',
      );
    },
    [notify, runPersisted, syncFromRepo],
  );

  const setWeeklyGoalMinutes = useCallback(
    async (minutes: number) => {
      await runPersisted(
        async () => {
          await repoRef.current?.setWeeklyGoalMinutes(minutes);
          setWeeklyGoalMinutesState(repoRef.current?.getWeeklyGoalMinutes() ?? 0);
          notify(
            minutes > 0
              ? 'Meta semanal de estudos atualizada.'
              : 'Meta semanal desativada.',
            'success',
          );
        },
        'Falha ao salvar meta semanal.',
      );
    },
    [notify, runPersisted],
  );

  const registerError = useCallback(
    async (input: {
      disciplineId: string;
      contentId: string;
      description: string;
      correction: string;
      prevention: string;
      priority: PriorityLevel;
      origin: ErrorOrigin;
      registrationDate: string;
      referenceQuestion?: ErrorRecord['referenceQuestion'];
    }): Promise<Result<ErrorRecord>> => {
      const check = validateErrorInput(input);
      if (!check.ok) return check;
      const res = await runPersisted(
        () => repoRef.current!.addErrorRecord(input),
        'Falha ao registrar erro no caderno.',
      );
      if (!res) {
        return { ok: false, error: 'Não foi possível salvar o erro em disco.' };
      }
      if (res.ok) {
        syncFromRepo();
        notify('Erro registrado no caderno.', 'success');
      }
      return res;
    },
    [notify, runPersisted, syncFromRepo],
  );

  const updateError = useCallback(
    async (record: ErrorRecord) => {
      await runPersisted(
        async () => {
          await repoRef.current?.updateErrorRecord(record);
          syncFromRepo();
          notify('Registro de erro atualizado.', 'success');
        },
        'Falha ao atualizar registro de erro.',
      );
    },
    [notify, runPersisted, syncFromRepo],
  );

  const submitErrorReview = useCallback(
    async (
      error: ErrorRecord,
      newPriority: PriorityLevel,
      action: ErrorReviewEntry['action'] = 'revisao_2_ciclo',
      notes?: string,
    ) => {
      await runPersisted(
        async () => {
          await repoRef.current?.submitErrorReview({
            error,
            newPriority,
            action,
            notes,
          });
          syncFromRepo();
          notify('Revisão registrada.', 'success');
        },
        'Falha ao registrar revisão.',
      );
    },
    [notify, runPersisted, syncFromRepo],
  );

  const deleteError = useCallback(
    async (error: ErrorRecord) => {
      await runPersisted(
        async () => {
          await repoRef.current?.deleteErrorRecord(error);
          syncFromRepo();
          notify('Erro removido do caderno.', 'info');
        },
        'Falha ao remover registro de erro.',
      );
    },
    [notify, runPersisted, syncFromRepo],
  );

  const updateUserName = useCallback(
    async (name: string) => {
      await runPersisted(
        async () => {
          await repoRef.current?.updateUserName(name);
          syncFromRepo();
          notify('Perfil atualizado.', 'success');
        },
        'Falha ao atualizar perfil.',
      );
    },
    [notify, runPersisted, syncFromRepo],
  );

  const exportJsonBackup = useCallback(async () => {
    const repo = repoRef.current;
    const backend = backendRef.current;
    if (!repo || !backend) return;
    try {
      const payload = repo.createBackupPayload();
      const dateStamp = new Date().toISOString().slice(0, 10);
      const saved = await backend.exportText(
        `totalcontrole-backup-${dateStamp}.json`,
        JSON.stringify(payload, null, 2),
      );
      if (saved) notify('Backup JSON exportado com sucesso.', 'success');
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Erro ao exportar backup JSON.',
        'error',
      );
    }
  }, [notify]);

  const totalCompletedCycles = useMemo(() => {
    const sum = Object.values(examCycles).reduce(
      (acc, item) => acc + (item.cycleState.completedCycles ?? 0),
      0,
    );
    return Math.max(sum, cycleState.completedCycles);
  }, [examCycles, cycleState.completedCycles]);

  const evaluatedCards = useMemo(
    () =>
      evaluateAllCards(
        {
          exams,
          disciplines: allDisciplines,
          sessions: allSessions,
          errors: allErrors,
          cycleState: {
            ...cycleState,
            completedCycles: totalCompletedCycles,
          },
          operationLogs: allOperationLogs,
        },
        unlockedCardsMap,
      ),
    [
      exams,
      allDisciplines,
      allSessions,
      allErrors,
      cycleState,
      totalCompletedCycles,
      allOperationLogs,
      unlockedCardsMap,
    ],
  );

  useEffect(() => {
    if (!ready) return;
    const newlyUnlocked = evaluatedCards.filter(
      (item) => item.evaluation.unlocked && !unlockedCardsMap[item.card.id],
    );
    if (newlyUnlocked.length > 0) {
      const now = new Date().toISOString();
      const nextMap = { ...unlockedCardsMap };
      for (const item of newlyUnlocked) {
        nextMap[item.card.id] = now;
      }
      setUnlockedCardsMap(nextMap);
      void repoRef.current?.saveUnlockedCardsMap(nextMap);
      if (cardsInitializedRef.current) {
        for (const item of newlyUnlocked) {
          notify(`Nova carta desbloqueada: ${item.card.name}!`, 'success');
        }
      }
    }
    cardsInitializedRef.current = true;
  }, [ready, evaluatedCards, unlockedCardsMap, notify]);

  const exportSqliteBackup = useCallback(async () => {
    const repo = repoRef.current;
    const backend = backendRef.current;
    if (!repo || !backend) return;
    try {
      const bytes = repo.exportSqliteBytes();
      const dateStamp = new Date().toISOString().slice(0, 10);
      const saved = await backend.exportBinary(
        `totalcontrole-db-${dateStamp}.sqlite`,
        bytes,
      );
      if (saved) notify('Banco SQLite exportado com sucesso.', 'success');
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Erro ao exportar banco SQLite.',
        'error',
      );
    }
  }, [notify]);

  const restoreBackupJson = useCallback(
    async (rawJson: string, mode: 'replace' | 'merge') => {
      const res = await repoRef.current!.restoreFromBackup(rawJson, mode);
      if (res.ok) {
        syncFromRepo();
        notify(
          `Backup restaurado: ${res.value.importedDisciplines} disciplina(s), ${res.value.importedSessions} sessão(ões), ${res.value.importedErrors} erro(s).`,
          'success',
        );
      }
      return res;
    },
    [notify, syncFromRepo],
  );

  const restoreBackupSqlite = useCallback(
    async (bytes: Uint8Array) => {
      const res = await repoRef.current!.restoreFromSqliteBytes(bytes);
      if (res.ok) {
        syncFromRepo();
        notify('Banco SQLite restaurado com sucesso.', 'success');
      }
      return res;
    },
    [notify, syncFromRepo],
  );

  const revealDataFolder = useCallback(async () => {
    await backendRef.current?.revealFolder();
  }, []);

  const resetAllData = useCallback(async () => {
    if (notesSaveTimerRef.current) {
      clearTimeout(notesSaveTimerRef.current);
      notesSaveTimerRef.current = null;
    }
    await runPersisted(
      async () => {
        await repoRef.current?.resetAll();
        syncFromRepo();
        notify('Dados restaurados para o estado inicial.', 'info');
      },
      'Falha ao restaurar estado inicial.',
    );
  }, [notify, runPersisted, syncFromRepo]);

  const isDesktop = backendRef.current?.isDesktop ?? false;

  const value: AppContextValue = useMemo(
    () => ({
      ready,
      loadError,
      persistenceError,
      retryPersist,
      activeTab,
      setActiveTab,
      meta,
      exams,
      activeExam,
      allDisciplines,
      disciplines,
      activeDiscipline,
      cycleSettings,
      cycleState,
      totalCompletedCycles,
      activeSession,
      allSessions,
      sessions,
      allErrors,
      errors,
      operationLogs,
      syncSummary,
      dbLocationLabel,
      isDesktop,
      toasts,
      dismissToast,
      notify,
      selectedContentForDrawer,
      setSelectedContentForDrawer,
      errorPrefill,
      clearErrorPrefill,
      errorsAllDisciplines,
      setErrorsAllDisciplines,
      openContentInTrail,
      openRegisterErrorForContent,
      startTrailSessionForContent,
      startCycleSessionForContent,
      selectActiveExam,
      addExam,
      updateExam,
      deleteExam,
      selectActiveDiscipline,
      addDisciplineFromTemplate,
      addDisciplinesFromTemplates,
      addDisciplinesFromEdital,
      addCustomDiscipline,
      updateDiscipline,
      archiveDiscipline,
      deleteDiscipline,
      addModuleToLevel,
      updateContentNode,
      addContentToModule,
      deleteContentNode,
      updateCycleSettings,
      jumpToCycleBlock,
      advanceCycleBlock,
      restartCycle,
      startBlockSession,
      startFreeSession,
      pauseActiveSession,
      resumeActiveSession,
      setActiveSessionNotes,
      discardActiveSession,
      finishActiveSession,
      skipCurrentBlock,
      addManualSession,
      updateStudySession,
      deleteStudySession,
      registerError,
      updateError,
      submitErrorReview,
      deleteError,
      evaluatedCards,
      cardsEnabled,
      setCardsEnabled,
      themeMode,
      setThemeMode,
      toggleThemeMode,
      weeklyGoalMinutes,
      setWeeklyGoalMinutes,
      updateUserName,
      exportJsonBackup,
      exportSqliteBackup,
      restoreBackupJson,
      restoreBackupSqlite,
      revealDataFolder,
      resetAllData,
    }),
    [
      ready,
      loadError,
      persistenceError,
      retryPersist,
      activeTab,
      meta,
      exams,
      activeExam,
      allDisciplines,
      disciplines,
      activeDiscipline,
      cycleSettings,
      cycleState,
      totalCompletedCycles,
      activeSession,
      allSessions,
      sessions,
      allErrors,
      errors,
      operationLogs,
      syncSummary,
      dbLocationLabel,
      isDesktop,
      toasts,
      dismissToast,
      notify,
      selectedContentForDrawer,
      errorPrefill,
      clearErrorPrefill,
      errorsAllDisciplines,
      openContentInTrail,
      openRegisterErrorForContent,
      startTrailSessionForContent,
      startCycleSessionForContent,
      selectActiveExam,
      addExam,
      updateExam,
      deleteExam,
      selectActiveDiscipline,
      addDisciplineFromTemplate,
      addDisciplinesFromTemplates,
      addDisciplinesFromEdital,
      addCustomDiscipline,
      updateDiscipline,
      archiveDiscipline,
      deleteDiscipline,
      addModuleToLevel,
      updateContentNode,
      addContentToModule,
      deleteContentNode,
      updateCycleSettings,
      jumpToCycleBlock,
      advanceCycleBlock,
      restartCycle,
      startBlockSession,
      startFreeSession,
      pauseActiveSession,
      resumeActiveSession,
      setActiveSessionNotes,
      discardActiveSession,
      finishActiveSession,
      skipCurrentBlock,
      addManualSession,
      updateStudySession,
      deleteStudySession,
      registerError,
      updateError,
      submitErrorReview,
      deleteError,
      evaluatedCards,
      cardsEnabled,
      setCardsEnabled,
      themeMode,
      setThemeMode,
      toggleThemeMode,
      weeklyGoalMinutes,
      setWeeklyGoalMinutes,
      updateUserName,
      exportJsonBackup,
      exportSqliteBackup,
      restoreBackupJson,
      restoreBackupSqlite,
      revealDataFolder,
      resetAllData,
    ],
  );

  return (
    <AppContext.Provider value={value}>
      <SessionTimerProvider activeSession={activeSession}>
        {children}
      </SessionTimerProvider>
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp deve ser usado dentro de AppProvider');
  return ctx;
}

