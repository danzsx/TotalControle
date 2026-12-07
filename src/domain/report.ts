import { ORIGINS } from './constants';
import { formatMinutes } from './explain';
import {
  calculateContentMetrics,
  calculateDisciplineMetrics,
  calculateGlobalMetrics,
  flattenContents,
  getReviewSuggestions,
} from './mastery';
import {
  bestStreakDays,
  currentStreakDays,
  cycleProgress,
  errorOriginDistribution,
  generateUserInsights,
  localDateKey,
  sessionOriginBreakdown,
  timeOfDayDistribution,
  weeklySummary,
} from './stats';
import { daysUntilIsoDate, formatDateTimeBR, formatIsoDateBR, formatToDDMMYYYY } from './text';
import type {
  ContentNode,
  CycleSettings,
  CycleState,
  Discipline,
  ErrorOrigin,
  ErrorRecord,
  Exam,
  SeparatedMetrics,
  SessionRecord,
} from './types';

export type ReportPeriod = '7d' | '30d' | '90d' | 'all';

export interface ReportOptions {
  includeAiPrompt: boolean;
  includeMissingContents: boolean;
  includeCriticalErrors: boolean;
  includeDailyBreakdown: boolean;
}

export const DEFAULT_REPORT_OPTIONS: ReportOptions = {
  includeAiPrompt: true,
  includeMissingContents: true,
  includeCriticalErrors: true,
  includeDailyBreakdown: true,
};

export interface PeriodBucketRow {
  key: string;
  label: string;
  minutes: number;
  sessionsCount: number;
  activeDays: number;
}

export interface TopicStudyRow {
  disciplineId: string;
  disciplineName: string;
  contentId: string;
  contentTitle: string;
  moduleTitle: string;
  editalRef?: string;
  status: ContentNode['status'];
  markedForReview: boolean;
  periodMinutes: number;
  totalMinutes: number;
  exercisesDone: number;
  exercisesCorrect: number;
  performance: number | null;
  mastery: number;
  completion: number;
  difficulty: 1 | 2 | 3 | 4;
  lastStudiedAt: string | null;
  openErrors: number;
}

export interface DisciplineReportRow {
  discipline: Discipline;
  periodMinutes: number;
  totalMinutes: number;
  periodSharePercent: number;
  totalSharePercent: number;
  sessionsInPeriod: number;
  metrics: SeparatedMetrics;
  completedTopics: TopicStudyRow[];
  inProgressOrReviewTopics: TopicStudyRow[];
  missingTopics: TopicStudyRow[];
}

export interface CriticalErrorSummary {
  id: string;
  disciplineName: string;
  contentTitle: string;
  originLabel: string;
  description: string;
  prevention: string;
  registrationDate: string;
}

export interface StudyReportData {
  generatedAtIso: string;
  generatedAtLabel: string;
  userName: string;
  scopeLabel: string;
  examDescription: string;
  examTargetDate: string | null;
  examTargetDateLabel: string | null;
  daysToExam: number | null;
  period: ReportPeriod;
  periodLabel: string;
  weeklyGoalMinutes: number;
  thisWeekMinutes: number;
  lastWeekMinutes: number;
  weeklyDeltaPercent: number | null;
  weeklyGoalPercent: number | null;
  periodTotalMinutes: number;
  allTimeTotalMinutes: number;
  periodSessionsCount: number;
  avgSessionMinutes: number;
  avgPerActiveDayMinutes: number;
  activeDaysInPeriod: number;
  streakDays: number;
  bestStreakDays: number;
  cycleInfo: {
    hasCycle: boolean;
    cycleNumber: number;
    completedCycles: number;
    doneBlocks: number;
    totalBlocks: number;
    percent: number;
    cycleMinutes: number;
    sessionMinutes: number;
  };
  globalMetrics: SeparatedMetrics;
  byDay: PeriodBucketRow[];
  byWeek: PeriodBucketRow[];
  byMonth: PeriodBucketRow[];
  timeOfDay: ReturnType<typeof timeOfDayDistribution>;
  originBreakdown: ReturnType<typeof sessionOriginBreakdown>;
  disciplines: DisciplineReportRow[];
  topTopics: TopicStudyRow[];
  reviewSuggestions: Array<{
    disciplineName: string;
    contentTitle: string;
    reason: string;
    urgency: 'alta' | 'suave';
  }>;
  errorOrigins: Array<{ origin: ErrorOrigin; label: string; count: number; percent: number }>;
  criticalErrors: CriticalErrorSummary[];
  insights: Array<{ tag: string; title: string; description: string }>;
}

const PERIOD_LABELS: Record<ReportPeriod, string> = {
  '7d': 'Últimos 7 dias',
  '30d': 'Últimos 30 dias',
  '90d': 'Últimos 90 dias',
  all: 'Todo o histórico',
};

const MONTH_NAMES_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

const DIFFICULTY_LABELS: Record<Discipline['difficulty'], string> = {
  easy: 'Fácil',
  medium: 'Média',
  hard: 'Difícil',
};

function formatDateKeyBR(dateKey: string): string {
  const [y, m, d] = dateKey.split('-');
  if (!y || !m || !d) return dateKey;
  return `${d}/${m}/${y}`;
}

function formatShortDateKeyBR(dateKey: string): string {
  const [, m, d] = dateKey.split('-');
  if (!m || !d) return dateKey;
  return `${d}/${m}`;
}

function getMondayKey(dateKey: string): { mondayKey: string; sundayKey: string } {
  const dt = new Date(`${dateKey}T12:00:00`);
  if (Number.isNaN(dt.getTime())) {
    return { mondayKey: dateKey, sundayKey: dateKey };
  }
  const mondayOffset = (dt.getDay() + 6) % 7;
  const monday = new Date(dt);
  monday.setDate(dt.getDate() - mondayOffset);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return {
    mondayKey: localDateKey(monday),
    sundayKey: localDateKey(sunday),
  };
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-');
  const idx = Number(m) - 1;
  if (!y || Number.isNaN(idx) || idx < 0 || idx > 11) return monthKey;
  return `${MONTH_NAMES_PT[idx]}/${y}`;
}

function formatHoursDecimal(minutes: number): string {
  const h = minutes / 60;
  return `${h.toFixed(1).replace('.', ',')}h`;
}

export interface BuildReportInput {
  userName: string;
  scopeLabel: string;
  exam: Exam | null;
  period: ReportPeriod;
  disciplines: Discipline[];
  sessions: SessionRecord[];
  errors: ErrorRecord[];
  cycleState: CycleState;
  cycleSettings: CycleSettings;
  weeklyGoalMinutes: number;
  now?: number;
}

export function buildStudyReportData(input: BuildReportInput): StudyReportData {
  const now = input.now ?? Date.now();
  const activeDisciplines = input.disciplines.filter((d) => !d.deletedAt);
  const activeErrors = input.errors.filter((e) => !e.deletedAt);

  const daysCount =
    input.period === '7d'
      ? 7
      : input.period === '30d'
        ? 30
        : input.period === '90d'
          ? 90
          : null;
  const cutoffMs = daysCount !== null ? now - (daysCount - 1) * 86_400_000 : 0;

  const validAllSessions = input.sessions.filter((s) => s.studiedMinutes > 0);
  const periodSessions = validAllSessions.filter((s) => {
    if (daysCount === null) return true;
    const t = new Date(s.endedAt).getTime();
    return Number.isFinite(t) && t >= cutoffMs;
  });

  const periodTotalMinutes = periodSessions.reduce((acc, s) => acc + s.studiedMinutes, 0);
  const allTimeTotalMinutes = validAllSessions.reduce((acc, s) => acc + s.studiedMinutes, 0);
  const periodSessionsCount = periodSessions.length;
  const avgSessionMinutes =
    periodSessionsCount > 0 ? Math.round(periodTotalMinutes / periodSessionsCount) : 0;

  // Agregação por dia, semana e mês (dentro do período selecionado)
  const dayMap = new Map<string, { minutes: number; sessionsCount: number }>();
  const weekMap = new Map<
    string,
    { sundayKey: string; minutes: number; sessionsCount: number; days: Set<string> }
  >();
  const monthMap = new Map<
    string,
    { minutes: number; sessionsCount: number; days: Set<string> }
  >();

  for (const s of periodSessions) {
    const dk = localDateKey(s.endedAt);
    if (!dk) continue;

    const dEntry = dayMap.get(dk) ?? { minutes: 0, sessionsCount: 0 };
    dEntry.minutes += s.studiedMinutes;
    dEntry.sessionsCount += 1;
    dayMap.set(dk, dEntry);

    const { mondayKey, sundayKey } = getMondayKey(dk);
    const wEntry = weekMap.get(mondayKey) ?? {
      sundayKey,
      minutes: 0,
      sessionsCount: 0,
      days: new Set<string>(),
    };
    wEntry.minutes += s.studiedMinutes;
    wEntry.sessionsCount += 1;
    wEntry.days.add(dk);
    weekMap.set(mondayKey, wEntry);

    const mk = dk.slice(0, 7);
    const mEntry = monthMap.get(mk) ?? {
      minutes: 0,
      sessionsCount: 0,
      days: new Set<string>(),
    };
    mEntry.minutes += s.studiedMinutes;
    mEntry.sessionsCount += 1;
    mEntry.days.add(dk);
    monthMap.set(mk, mEntry);
  }

  const byDay: PeriodBucketRow[] = Array.from(dayMap.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([key, val]) => ({
      key,
      label: formatDateKeyBR(key),
      minutes: val.minutes,
      sessionsCount: val.sessionsCount,
      activeDays: 1,
    }));

  const byWeek: PeriodBucketRow[] = Array.from(weekMap.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([mondayKey, val]) => ({
      key: mondayKey,
      label: `${formatShortDateKeyBR(mondayKey)} a ${formatShortDateKeyBR(val.sundayKey)}`,
      minutes: val.minutes,
      sessionsCount: val.sessionsCount,
      activeDays: val.days.size,
    }));

  const byMonth: PeriodBucketRow[] = Array.from(monthMap.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([monthKey, val]) => ({
      key: monthKey,
      label: formatMonthLabel(monthKey),
      minutes: val.minutes,
      sessionsCount: val.sessionsCount,
      activeDays: val.days.size,
    }));

  const activeDaysInPeriod = dayMap.size;
  const avgPerActiveDayMinutes =
    activeDaysInPeriod > 0 ? Math.round(periodTotalMinutes / activeDaysInPeriod) : 0;

  // Mapas auxiliares de sessões por disciplina e por conteúdo
  const periodMinutesByDisc = new Map<string, number>();
  const periodSessionsByDisc = new Map<string, number>();
  const periodMinutesByContent = new Map<string, number>();
  for (const s of periodSessions) {
    periodMinutesByDisc.set(
      s.disciplineId,
      (periodMinutesByDisc.get(s.disciplineId) ?? 0) + s.studiedMinutes,
    );
    periodSessionsByDisc.set(
      s.disciplineId,
      (periodSessionsByDisc.get(s.disciplineId) ?? 0) + 1,
    );
    if (s.contentId) {
      periodMinutesByContent.set(
        s.contentId,
        (periodMinutesByContent.get(s.contentId) ?? 0) + s.studiedMinutes,
      );
    }
  }

  const allSessionsByContent = new Map<string, SessionRecord[]>();
  for (const s of validAllSessions) {
    if (!s.contentId) continue;
    const arr = allSessionsByContent.get(s.contentId);
    if (arr) arr.push(s);
    else allSessionsByContent.set(s.contentId, [s]);
  }

  const errorsByContent = new Map<string, ErrorRecord[]>();
  for (const e of activeErrors) {
    const arr = errorsByContent.get(e.contentId);
    if (arr) arr.push(e);
    else errorsByContent.set(e.contentId, [e]);
  }

  const allTopics: TopicStudyRow[] = [];
  const disciplineRowsRaw = activeDisciplines.map((d) => {
    const metrics = calculateDisciplineMetrics(d, validAllSessions, activeErrors);
    const periodMinutes = periodMinutesByDisc.get(d.id) ?? 0;
    const sessionsInPeriod = periodSessionsByDisc.get(d.id) ?? 0;

    const completedTopics: TopicStudyRow[] = [];
    const inProgressOrReviewTopics: TopicStudyRow[] = [];
    const missingTopics: TopicStudyRow[] = [];

    for (const level of d.levels) {
      for (const mod of level.modules) {
        for (const c of mod.contents) {
          if (c.deletedAt) continue;
          const cm = calculateContentMetrics({
            node: c,
            sessions: allSessionsByContent.get(c.id) ?? [],
            errors: errorsByContent.get(c.id) ?? [],
          });
          const topicRow: TopicStudyRow = {
            disciplineId: d.id,
            disciplineName: d.name,
            contentId: c.id,
            contentTitle: c.title,
            moduleTitle: mod.title,
            editalRef: c.editalRef,
            status: c.status,
            markedForReview: c.markedForReview,
            periodMinutes: periodMinutesByContent.get(c.id) ?? 0,
            totalMinutes: cm.studiedMinutes,
            exercisesDone: c.exercisesDone,
            exercisesCorrect: c.exercisesCorrect,
            performance: cm.performance,
            mastery: cm.mastery,
            completion: cm.completion,
            difficulty: c.difficulty,
            lastStudiedAt: c.lastStudiedAt,
            openErrors: cm.openErrors,
          };
          allTopics.push(topicRow);

          if (c.status === 'concluido' && !c.markedForReview) {
            completedTopics.push(topicRow);
          } else if (
            c.status === 'em_andamento' ||
            c.status === 'revisao' ||
            c.markedForReview
          ) {
            inProgressOrReviewTopics.push(topicRow);
          } else {
            missingTopics.push(topicRow);
          }
        }
      }
    }

    return {
      discipline: d,
      periodMinutes,
      totalMinutes: metrics.totalStudiedMinutes,
      sessionsInPeriod,
      metrics,
      completedTopics,
      inProgressOrReviewTopics,
      missingTopics,
    };
  });

  const sumDiscPeriod = disciplineRowsRaw.reduce((acc, r) => acc + r.periodMinutes, 0);
  const sumDiscTotal = disciplineRowsRaw.reduce((acc, r) => acc + r.totalMinutes, 0);

  const disciplines: DisciplineReportRow[] = disciplineRowsRaw
    .map((r) => ({
      ...r,
      periodSharePercent:
        sumDiscPeriod > 0 ? Math.round((r.periodMinutes / sumDiscPeriod) * 100) : 0,
      totalSharePercent:
        sumDiscTotal > 0 ? Math.round((r.totalMinutes / sumDiscTotal) * 100) : 0,
    }))
    .sort(
      (a, b) =>
        b.periodMinutes - a.periodMinutes ||
        b.totalMinutes - a.totalMinutes ||
        b.metrics.mastery - a.metrics.mastery,
    );

  const topTopics = [...allTopics]
    .filter((t) => t.periodMinutes > 0 || t.totalMinutes > 0)
    .sort(
      (a, b) =>
        b.periodMinutes - a.periodMinutes ||
        b.totalMinutes - a.totalMinutes ||
        b.exercisesDone - a.exercisesDone,
    )
    .slice(0, 20);

  // Lookups para erros críticos
  const discNameMap = new Map<string, string>();
  const contentTitleMap = new Map<string, string>();
  for (const d of activeDisciplines) {
    discNameMap.set(d.id, d.name);
    for (const c of flattenContents(d)) {
      contentTitleMap.set(c.id, c.title);
    }
  }

  const criticalErrors: CriticalErrorSummary[] = activeErrors
    .filter((e) => e.priority === 'alta')
    .slice(0, 25)
    .map((e) => ({
      id: e.id,
      disciplineName: discNameMap.get(e.disciplineId) ?? 'Disciplina',
      contentTitle: contentTitleMap.get(e.contentId) ?? 'Tópico',
      originLabel: ORIGINS[e.origin]?.label ?? e.origin,
      description: e.description.trim(),
      prevention: e.prevention.trim(),
      registrationDate: e.registrationDate,
    }));

  const errorOrigins = errorOriginDistribution(activeErrors).map((item) => ({
    ...item,
    label: ORIGINS[item.origin]?.label ?? item.origin,
  }));

  const reviewSuggestions = getReviewSuggestions(activeDisciplines, activeErrors, now)
    .slice(0, 20)
    .map((s) => ({
      disciplineName: s.discipline.name,
      contentTitle: s.content.title,
      reason: s.reason,
      urgency: s.urgency,
    }));

  const globalMetrics = calculateGlobalMetrics(
    activeDisciplines,
    validAllSessions,
    activeErrors,
  );
  const week = weeklySummary(validAllSessions, now);
  const cycleProg = cycleProgress(input.cycleState);
  const insights = generateUserInsights(
    activeDisciplines,
    validAllSessions,
    activeErrors,
    now,
  ).map((i) => ({ tag: i.tag, title: i.title, description: i.description }));

  const examTargetDate = input.exam?.targetDate ?? null;
  const daysToExam = examTargetDate ? daysUntilIsoDate(examTargetDate, now) : null;
  const generatedAtIso = new Date(now).toISOString();

  return {
    generatedAtIso,
    generatedAtLabel: formatDateTimeBR(generatedAtIso),
    userName: input.userName.trim() || 'Estudante',
    scopeLabel: input.scopeLabel,
    examDescription: input.exam?.description?.trim() ?? '',
    examTargetDate,
    examTargetDateLabel: examTargetDate ? formatIsoDateBR(examTargetDate) : null,
    daysToExam,
    period: input.period,
    periodLabel: PERIOD_LABELS[input.period],
    weeklyGoalMinutes: input.weeklyGoalMinutes,
    thisWeekMinutes: week.thisWeekMinutes,
    lastWeekMinutes: week.lastWeekMinutes,
    weeklyDeltaPercent: week.deltaPercent,
    weeklyGoalPercent:
      input.weeklyGoalMinutes > 0
        ? Math.round((week.thisWeekMinutes / input.weeklyGoalMinutes) * 100)
        : null,
    periodTotalMinutes,
    allTimeTotalMinutes,
    periodSessionsCount,
    avgSessionMinutes,
    avgPerActiveDayMinutes,
    activeDaysInPeriod,
    streakDays: currentStreakDays(validAllSessions, now),
    bestStreakDays: bestStreakDays(validAllSessions),
    cycleInfo: {
      hasCycle: cycleProg.total > 0,
      cycleNumber: input.cycleState.cycleNumber,
      completedCycles: input.cycleState.completedCycles,
      doneBlocks: cycleProg.done,
      totalBlocks: cycleProg.total,
      percent: cycleProg.percent,
      cycleMinutes: input.cycleSettings.cycleMinutes,
      sessionMinutes: input.cycleSettings.sessionMinutes,
    },
    globalMetrics,
    byDay,
    byWeek,
    byMonth,
    timeOfDay: timeOfDayDistribution(periodSessions),
    originBreakdown: sessionOriginBreakdown(periodSessions),
    disciplines,
    topTopics,
    reviewSuggestions,
    errorOrigins,
    criticalErrors,
    insights,
  };
}

// ============================================================================
// Formatação para IA (Ctrl+C facilitado)
// ============================================================================

export function formatReportForAI(
  report: StudyReportData,
  options: ReportOptions = DEFAULT_REPORT_OPTIONS,
): string {
  const lines: string[] = [];

  if (options.includeAiPrompt) {
    lines.push(
      'Atue como um mentor especialista em preparação para concursos e gestão estratégica de estudos.',
    );
    lines.push(
      'Analise meu relatório de desempenho abaixo (extraído do TotalControle) e me entregue:',
    );
    lines.push('1. Diagnóstico objetivo dos meus pontos fortes e principais gargalos.');
    lines.push('2. Prioridades imediatas: o que revisar primeiro e quais conteúdos faltantes atacar.');
    lines.push('3. Recomendações de ajuste na distribuição de horas por matéria e ritmo semanal.');
    lines.push('4. Um plano de ação prático para os próximos 7 dias.');
    lines.push('');
    lines.push('---');
    lines.push('');
  }

  lines.push(`# RELATÓRIO DE ESTUDOS — TOTALCONTROLE`);
  lines.push(`- Estudante: ${report.userName}`);
  lines.push(`- Escopo / Objetivo: ${report.scopeLabel}`);
  if (report.examTargetDateLabel) {
    const countdown =
      report.daysToExam === null
        ? ''
        : report.daysToExam > 0
          ? ` (faltam ${report.daysToExam} dias)`
          : report.daysToExam === 0
            ? ' (HOJE)'
            : ` (ocorreu há ${Math.abs(report.daysToExam)} dias)`;
    lines.push(`- Data-alvo da prova: ${report.examTargetDateLabel}${countdown}`);
  }
  lines.push(`- Período analisado: ${report.periodLabel}`);
  lines.push(`- Gerado em: ${report.generatedAtLabel}`);
  lines.push('');

  // Contexto do Edital Atual
  lines.push('## CONTEXTO DO EDITAL ATUAL');
  lines.push(`- Concurso / Objetivo: ${report.scopeLabel}`);
  if (report.examDescription) {
    lines.push(`- Descrição do edital: ${report.examDescription}`);
  }
  if (report.examTargetDateLabel) {
    const countdown =
      report.daysToExam === null
        ? ''
        : report.daysToExam > 0
          ? ` (faltam ${report.daysToExam} dias)`
          : report.daysToExam === 0
            ? ' (HOJE)'
            : ` (ocorreu há ${Math.abs(report.daysToExam)} dias)`;
    lines.push(`- Data da prova: ${report.examTargetDateLabel}${countdown}`);
  } else {
    lines.push('- Data da prova: Não definida');
  }
  lines.push(
    `- Total de disciplinas: ${report.disciplines.length} | Total de tópicos no edital: ${report.globalMetrics.totalContents}`,
  );
  if (report.disciplines.some((d) => d.metrics.totalContents > 0)) {
    lines.push('- Tópicos do edital por matéria:');
    for (const row of report.disciplines) {
      const allTopics = [
        ...row.completedTopics,
        ...row.inProgressOrReviewTopics,
        ...row.missingTopics,
      ];
      if (allTopics.length === 0) continue;
      const formattedTopics = allTopics
        .map((t) => {
          const ref = t.editalRef ? `${t.editalRef} ` : '';
          return `${ref}${t.contentTitle}`;
        })
        .join('; ');
      lines.push(`  - ${row.discipline.name} (${allTopics.length} tópicos): ${formattedTopics}`);
    }
  }
  lines.push('');

  // 1. Resumo Executivo
  lines.push('## 1. RESUMO EXECUTIVO');
  lines.push(
    `- Horas no período (${report.periodLabel}): ${formatMinutes(report.periodTotalMinutes)} (${formatHoursDecimal(report.periodTotalMinutes)}) em ${report.periodSessionsCount} sessões`,
  );
  lines.push(
    `- Horas acumuladas (histórico total): ${formatMinutes(report.allTimeTotalMinutes)} (${formatHoursDecimal(report.allTimeTotalMinutes)})`,
  );
  lines.push(
    `- Semana atual: ${formatMinutes(report.thisWeekMinutes)} (semana anterior: ${formatMinutes(report.lastWeekMinutes)}${report.weeklyDeltaPercent !== null ? `, variação ${report.weeklyDeltaPercent >= 0 ? '+' : ''}${report.weeklyDeltaPercent}%` : ''})`,
  );
  if (report.weeklyGoalMinutes > 0 && report.weeklyGoalPercent !== null) {
    lines.push(
      `- Meta semanal: ${formatMinutes(report.weeklyGoalMinutes)} (${report.weeklyGoalPercent}% atingido nesta semana)`,
    );
  }
  lines.push(
    `- Consistência: ${report.activeDaysInPeriod} dias ativos no período | Média por dia ativo: ${formatMinutes(report.avgPerActiveDayMinutes)} | Média por sessão: ${formatMinutes(report.avgSessionMinutes)}`,
  );
  lines.push(
    `- Sequência (streak): ${report.streakDays} dias atuais | Recorde: ${report.bestStreakDays} dias`,
  );
  lines.push(
    `- Progresso nos conteúdos: ${report.globalMetrics.completedCount}/${report.globalMetrics.totalContents} concluídos (${report.globalMetrics.completion}%) | ${report.globalMetrics.inProgressCount} em andamento | ${report.globalMetrics.reviewCount} em revisão | ${Math.max(0, report.globalMetrics.totalContents - report.globalMetrics.completedCount)} faltantes`,
  );
  lines.push(
    `- Questões: ${report.globalMetrics.exercisesCorrect}/${report.globalMetrics.exercisesDone} acertos (${report.globalMetrics.performance !== null ? `${report.globalMetrics.performance}%` : 'sem questões registradas'}) | Domínio real médio: ${report.globalMetrics.mastery}%`,
  );
  lines.push(
    `- Caderno de Erros: ${report.globalMetrics.openErrorsCount} abertos | ${report.globalMetrics.overcomeErrorsCount} superados`,
  );
  if (report.cycleInfo.hasCycle) {
    lines.push(
      `- Ciclo de Estudos: Ciclo #${report.cycleInfo.cycleNumber} (${report.cycleInfo.doneBlocks}/${report.cycleInfo.totalBlocks} blocos, ${report.cycleInfo.percent}%) | Ciclos concluídos: ${report.cycleInfo.completedCycles}`,
    );
  }
  lines.push('');

  // 2. Horas por Período (Mês, Semana, Dia, Turno)
  lines.push('## 2. HORAS ESTUDADAS POR PERÍODO');

  if (report.byMonth.length > 0) {
    lines.push('### Por Mês');
    for (const m of report.byMonth) {
      lines.push(
        `- ${m.label}: ${formatMinutes(m.minutes)} (${m.sessionsCount} sessões, ${m.activeDays} dias ativos)`,
      );
    }
    lines.push('');
  }

  if (report.byWeek.length > 0) {
    lines.push('### Por Semana (Seg–Dom)');
    for (const w of report.byWeek.slice(0, 12)) {
      lines.push(
        `- Semana ${w.label}: ${formatMinutes(w.minutes)} (${w.sessionsCount} sessões, ${w.activeDays} dias ativos)`,
      );
    }
    lines.push('');
  }

  if (options.includeDailyBreakdown && report.byDay.length > 0) {
    lines.push('### Por Dia (dias com estudo no período)');
    const maxDays = report.period === '7d' ? 7 : 31;
    for (const d of report.byDay.slice(0, maxDays)) {
      lines.push(`- ${d.label}: ${formatMinutes(d.minutes)} (${d.sessionsCount} sessões)`);
    }
    if (report.byDay.length > maxDays) {
      lines.push(`- ... e mais ${report.byDay.length - maxDays} dias anteriores com registro.`);
    }
    lines.push('');
  }

  if (report.timeOfDay.peakBucket) {
    lines.push('### Distribuição por Turno');
    const parts = report.timeOfDay.buckets
      .filter((b) => b.minutes > 0)
      .map((b) => `${b.label} (${b.rangeLabel}): ${formatMinutes(b.minutes)} (${b.percent}%)`);
    lines.push(`- ${parts.join(' | ')}`);
    lines.push(
      `- Origem das sessões: Ciclo ${report.originBreakdown.cyclePercent}% (${formatMinutes(report.originBreakdown.cycleMinutes)}) | Trilha ${report.originBreakdown.trailPercent}% (${formatMinutes(report.originBreakdown.trailMinutes)}) | Livre ${report.originBreakdown.freePercent}% (${formatMinutes(report.originBreakdown.freeMinutes)})`,
    );
    lines.push('');
  }

  // 3. Horas e Desempenho por Matéria
  lines.push('## 3. HORAS E DESEMPENHO POR MATÉRIA');
  if (report.disciplines.length === 0) {
    lines.push('- Nenhuma disciplina cadastrada neste escopo.');
  } else {
    for (const row of report.disciplines) {
      const perfStr =
        row.metrics.performance !== null
          ? `${row.metrics.performance}% (${row.metrics.exercisesCorrect}/${row.metrics.exercisesDone})`
          : 'sem questões';
      const missingCount = row.missingTopics.length;
      lines.push(
        `- **${row.discipline.name}** [Peso ${row.discipline.weight}, Dif. ${DIFFICULTY_LABELS[row.discipline.difficulty]}]: ${formatMinutes(row.periodMinutes)} no período (${row.periodSharePercent}%) | ${formatMinutes(row.totalMinutes)} total | Conclusão ${row.metrics.completion}% | Questões: ${perfStr} | Domínio: ${row.metrics.mastery}% | Conteúdos: ${row.completedTopics.length} vistos, ${row.inProgressOrReviewTopics.length} em andamento/revisão, ${missingCount} faltantes | Erros abertos: ${row.metrics.openErrorsCount}`,
      );
    }
  }
  lines.push('');

  // 4. Horas por Tópico (mais estudados)
  if (report.topTopics.length > 0) {
    lines.push('## 4. TÓPICOS COM TEMPO REGISTRADO');
    for (const t of report.topTopics.slice(0, 15)) {
      const perfStr =
        t.performance !== null
          ? ` | Questões: ${t.performance}% (${t.exercisesCorrect}/${t.exercisesDone})`
          : '';
      lines.push(
        `- [${t.disciplineName}] ${t.contentTitle}: ${formatMinutes(t.periodMinutes)} no período (${formatMinutes(t.totalMinutes)} total) | Domínio ${t.mastery}%${perfStr}`,
      );
    }
    lines.push('');
  }

  // 5. Conteúdos Vistos vs Faltantes por Matéria
  lines.push('## 5. CONTEÚDOS VISTOS, EM ANDAMENTO E FALTANTES');
  for (const row of report.disciplines) {
    const total = row.metrics.totalContents;
    if (total === 0) continue;
    lines.push(`### ${row.discipline.name} (${row.completedTopics.length}/${total} concluídos)`);
    if (row.completedTopics.length > 0) {
      lines.push(
        `- Vistos/Concluídos (${row.completedTopics.length}): ${row.completedTopics
          .map((t) => {
            const extra: string[] = [];
            if (t.totalMinutes > 0) extra.push(formatMinutes(t.totalMinutes));
            if (t.performance !== null) extra.push(`${t.performance}%`);
            return extra.length > 0 ? `${t.contentTitle} (${extra.join(', ')})` : t.contentTitle;
          })
          .join('; ')}`,
      );
    } else {
      lines.push('- Vistos/Concluídos: nenhum ainda.');
    }

    if (row.inProgressOrReviewTopics.length > 0) {
      lines.push(
        `- Em andamento / Revisão (${row.inProgressOrReviewTopics.length}): ${row.inProgressOrReviewTopics
          .map((t) => {
            const tag =
              t.status === 'revisao' || t.markedForReview ? 'revisão' : `${t.completion}%`;
            return `${t.contentTitle} (${tag})`;
          })
          .join('; ')}`,
      );
    }

    if (options.includeMissingContents) {
      if (row.missingTopics.length > 0) {
        lines.push(
          `- Faltantes (${row.missingTopics.length}): ${row.missingTopics
            .map((t) => (t.editalRef ? `${t.editalRef} ${t.contentTitle}` : t.contentTitle))
            .join('; ')}`,
        );
      } else {
        lines.push('- Faltantes: nenhum (100% iniciado/concluído).');
      }
    } else {
      lines.push(`- Faltantes: ${row.missingTopics.length} tópicos não iniciados.`);
    }
    lines.push('');
  }

  // 6. Revisões Pendentes & Caderno de Erros
  lines.push('## 6. PONTOS DE ATENÇÃO, REVISÕES E ERROS');
  if (report.reviewSuggestions.length > 0) {
    lines.push('### Revisões Recomendadas');
    for (const r of report.reviewSuggestions.slice(0, 12)) {
      lines.push(
        `- [${r.urgency === 'alta' ? 'PRIORIDADE ALTA' : 'REFORÇO'}] ${r.disciplineName} › ${r.contentTitle} — ${r.reason}`,
      );
    }
  } else {
    lines.push('- Nenhuma revisão urgente pendente no momento.');
  }

  if (report.errorOrigins.length > 0) {
    lines.push(
      `- Origem dos erros: ${report.errorOrigins
        .map((o) => `${o.label}: ${o.count} (${o.percent}%)`)
        .join(' | ')}`,
    );
  }

  if (options.includeCriticalErrors && report.criticalErrors.length > 0) {
    lines.push('### Erros Críticos em Aberto');
    for (const e of report.criticalErrors.slice(0, 15)) {
      lines.push(
        `- [${e.disciplineName} › ${e.contentTitle}] (${e.originLabel}, ${e.registrationDate}): ${e.description}`,
      );
    }
  }

  if (report.insights.length > 0) {
    lines.push('');
    lines.push('### Observações Automáticas do Sistema');
    for (const ins of report.insights) {
      lines.push(`- (${ins.tag}) ${ins.title}: ${ins.description}`);
    }
  }

  return lines.join('\n').trim() + '\n';
}

// ============================================================================
// Formatação em TXT limpo para download
// ============================================================================

export function formatReportAsTxt(
  report: StudyReportData,
  options: ReportOptions = DEFAULT_REPORT_OPTIONS,
): string {
  const hr = '='.repeat(76);
  const sub = '-'.repeat(76);
  const body = formatReportForAI(report, options)
    .replace(/^# /gm, '')
    .replace(/^## /gm, `\n${sub}\n`)
    .replace(/^### /gm, '\n> ')
    .replace(/\*\*(.*?)\*\*/g, '$1');

  return `${hr}\nTOTALCONTROLE — RELATÓRIO DE ESTUDOS\n${hr}\n\n${body}\n${hr}\nExportado em ${report.generatedAtLabel}\n`;
}

// ============================================================================
// Geração de HTML estruturado para PDF (Electron printToPDF / window.print)
// ============================================================================

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildReportPrintHtml(
  report: StudyReportData,
  options: ReportOptions = DEFAULT_REPORT_OPTIONS,
): string {
  const missingTotal = Math.max(
    0,
    report.globalMetrics.totalContents - report.globalMetrics.completedCount,
  );

  const monthRowsHtml =
    report.byMonth.length > 0
      ? report.byMonth
          .map(
            (m) => `
          <tr>
            <td><strong>${escapeHtml(m.label)}</strong></td>
            <td class="num">${escapeHtml(formatMinutes(m.minutes))}</td>
            <td class="num">${m.sessionsCount}</td>
            <td class="num">${m.activeDays}</td>
          </tr>`,
          )
          .join('')
      : `<tr><td colspan="4" class="muted">Sem sessões registradas neste período.</td></tr>`;

  const weekRowsHtml =
    report.byWeek.length > 0
      ? report.byWeek
          .slice(0, 12)
          .map(
            (w) => `
          <tr>
            <td><strong>${escapeHtml(w.label)}</strong></td>
            <td class="num">${escapeHtml(formatMinutes(w.minutes))}</td>
            <td class="num">${w.sessionsCount}</td>
            <td class="num">${w.activeDays}</td>
          </tr>`,
          )
          .join('')
      : `<tr><td colspan="4" class="muted">Sem sessões registradas neste período.</td></tr>`;

  const dayRowsHtml =
    options.includeDailyBreakdown && report.byDay.length > 0
      ? `
      <section class="section">
        <h2>Detalhamento Diário (Dias com Estudo)</h2>
        <table>
          <thead>
            <tr>
              <th>Data</th>
              <th class="num">Tempo Estudado</th>
              <th class="num">Sessões</th>
            </tr>
          </thead>
          <tbody>
            ${report.byDay
              .slice(0, 31)
              .map(
                (d) => `
              <tr>
                <td>${escapeHtml(d.label)}</td>
                <td class="num">${escapeHtml(formatMinutes(d.minutes))}</td>
                <td class="num">${d.sessionsCount}</td>
              </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </section>`
      : '';

  const disciplineRowsHtml =
    report.disciplines.length > 0
      ? report.disciplines
          .map((row) => {
            const perf =
              row.metrics.performance !== null
                ? `${row.metrics.performance}% (${row.metrics.exercisesCorrect}/${row.metrics.exercisesDone})`
                : '—';
            return `
          <tr>
            <td>
              <strong>${escapeHtml(row.discipline.name)}</strong>
              <div class="subline">Peso ${row.discipline.weight} · Dif. ${escapeHtml(DIFFICULTY_LABELS[row.discipline.difficulty])}</div>
            </td>
            <td class="num"><strong>${escapeHtml(formatMinutes(row.periodMinutes))}</strong><div class="subline">${row.periodSharePercent}%</div></td>
            <td class="num">${escapeHtml(formatMinutes(row.totalMinutes))}</td>
            <td class="num">${row.metrics.completion}%<div class="bar"><span style="width:${row.metrics.completion}%"></span></div></td>
            <td class="num">${escapeHtml(perf)}</td>
            <td class="num"><strong>${row.metrics.mastery}%</strong></td>
            <td class="num">${row.completedTopics.length}/${row.metrics.totalContents}</td>
            <td class="num">${row.metrics.openErrorsCount}</td>
          </tr>`;
          })
          .join('')
      : `<tr><td colspan="8" class="muted">Nenhuma disciplina cadastrada neste escopo.</td></tr>`;

  const topTopicsHtml =
    report.topTopics.length > 0
      ? `
      <section class="section">
        <h2>Horas por Tópico (Top Tópicos Estudados)</h2>
        <table>
          <thead>
            <tr>
              <th>Matéria</th>
              <th>Tópico</th>
              <th class="num">No Período</th>
              <th class="num">Total</th>
              <th class="num">Questões</th>
              <th class="num">Domínio</th>
            </tr>
          </thead>
          <tbody>
            ${report.topTopics
              .slice(0, 15)
              .map(
                (t) => `
              <tr>
                <td>${escapeHtml(t.disciplineName)}</td>
                <td>${escapeHtml(t.contentTitle)}</td>
                <td class="num">${escapeHtml(formatMinutes(t.periodMinutes))}</td>
                <td class="num">${escapeHtml(formatMinutes(t.totalMinutes))}</td>
                <td class="num">${t.performance !== null ? `${t.performance}% (${t.exercisesCorrect}/${t.exercisesDone})` : '—'}</td>
                <td class="num">${t.mastery}%</td>
              </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </section>`
      : '';

  const contentsByDisciplineHtml = report.disciplines
    .filter((r) => r.metrics.totalContents > 0)
    .map((row) => {
      const seenHtml =
        row.completedTopics.length > 0
          ? `<div class="tag-list">${row.completedTopics
              .map((t) => `<span class="tag tag-done">✓ ${escapeHtml(t.contentTitle)}</span>`)
              .join('')}</div>`
          : `<p class="muted">Nenhum conteúdo concluído ainda.</p>`;

      const progressHtml =
        row.inProgressOrReviewTopics.length > 0
          ? `<div class="group-label">Em andamento / Revisão (${row.inProgressOrReviewTopics.length})</div>
             <div class="tag-list">${row.inProgressOrReviewTopics
               .map(
                 (t) =>
                   `<span class="tag tag-progress">◐ ${escapeHtml(t.contentTitle)} (${t.status === 'revisao' || t.markedForReview ? 'revisão' : `${t.completion}%`})</span>`,
               )
               .join('')}</div>`
          : '';

      const missingHtml = options.includeMissingContents
        ? row.missingTopics.length > 0
          ? `<div class="group-label">Faltantes (${row.missingTopics.length})</div>
             <div class="tag-list">${row.missingTopics
               .map((t) => `<span class="tag tag-missing">○ ${escapeHtml(t.contentTitle)}</span>`)
               .join('')}</div>`
          : `<div class="group-label">Faltantes: 0 (todos os tópicos iniciados ou concluídos)</div>`
        : `<div class="group-label">Faltantes: ${row.missingTopics.length} tópicos não iniciados</div>`;

      return `
        <div class="disc-card">
          <div class="disc-header">
            <strong>${escapeHtml(row.discipline.name)}</strong>
            <span>${row.completedTopics.length}/${row.metrics.totalContents} concluídos · Domínio ${row.metrics.mastery}%</span>
          </div>
          <div class="group-label">Vistos / Concluídos (${row.completedTopics.length})</div>
          ${seenHtml}
          ${progressHtml}
          ${missingHtml}
        </div>`;
    })
    .join('');

  const reviewsHtml =
    report.reviewSuggestions.length > 0
      ? `<ul class="bullet-list">${report.reviewSuggestions
          .slice(0, 12)
          .map(
            (r) =>
              `<li><span class="pill ${r.urgency === 'alta' ? 'pill-high' : 'pill-soft'}">${r.urgency === 'alta' ? 'Alta' : 'Reforço'}</span> <strong>${escapeHtml(r.disciplineName)} › ${escapeHtml(r.contentTitle)}</strong> — ${escapeHtml(r.reason)}</li>`,
          )
          .join('')}</ul>`
      : `<p class="muted">Nenhuma revisão urgente pendente.</p>`;

  const criticalErrorsHtml =
    options.includeCriticalErrors && report.criticalErrors.length > 0
      ? `
      <section class="section">
        <h2>Erros Críticos em Aberto (${report.criticalErrors.length})</h2>
        <table>
          <thead>
            <tr>
              <th>Matéria / Tópico</th>
              <th>Origem</th>
              <th>Descrição</th>
              <th>Data</th>
            </tr>
          </thead>
          <tbody>
            ${report.criticalErrors
              .slice(0, 15)
              .map(
                (e) => `
              <tr>
                <td><strong>${escapeHtml(e.disciplineName)}</strong><div class="subline">${escapeHtml(e.contentTitle)}</div></td>
                <td>${escapeHtml(e.originLabel)}</td>
                <td>${escapeHtml(e.description)}</td>
                <td class="num">${escapeHtml(e.registrationDate)}</td>
              </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </section>`
      : '';

  const examBadge = report.examTargetDateLabel
    ? ` · Prova: ${escapeHtml(report.examTargetDateLabel)}${
        report.daysToExam !== null && report.daysToExam >= 0
          ? ` (${report.daysToExam}d restantes)`
          : ''
      }`
    : '';

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Relatório de Estudos — ${escapeHtml(report.scopeLabel)}</title>
  <style>
    @page { size: A4; margin: 14mm 12mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, Arial, sans-serif;
      color: #111827;
      background: #FFFFFF;
      margin: 0;
      padding: 0;
      font-size: 11px;
      line-height: 1.45;
    }
    .header {
      border-bottom: 2px solid #111827;
      padding-bottom: 10px;
      margin-bottom: 14px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 12px;
    }
    .brand {
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.12em;
      color: #4B5563;
      font-weight: 700;
    }
    h1 {
      margin: 2px 0 3px;
      font-size: 20px;
      line-height: 1.2;
      color: #111827;
    }
    .meta {
      font-size: 10.5px;
      color: #4B5563;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
      margin-bottom: 14px;
    }
    .kpi {
      border: 1px solid #E5E7EB;
      border-radius: 10px;
      padding: 9px 10px;
      background: #F9FAFB;
    }
    .kpi-label {
      font-size: 9.5px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #6B7280;
      font-weight: 600;
    }
    .kpi-value {
      font-size: 16px;
      font-weight: 700;
      color: #111827;
      margin-top: 2px;
    }
    .kpi-sub {
      font-size: 9.5px;
      color: #6B7280;
      margin-top: 2px;
    }
    .section {
      margin-bottom: 14px;
      page-break-inside: avoid;
    }
    .section-flow {
      margin-bottom: 14px;
    }
    h2 {
      font-size: 13px;
      margin: 0 0 7px;
      padding-bottom: 4px;
      border-bottom: 1px solid #E5E7EB;
      color: #111827;
    }
    .two-col {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 10.5px;
    }
    th, td {
      border-bottom: 1px solid #E5E7EB;
      padding: 5px 6px;
      text-align: left;
      vertical-align: top;
    }
    th {
      background: #F3F4F6;
      font-weight: 600;
      color: #374151;
      font-size: 9.5px;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }
    .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .subline { font-size: 9px; color: #6B7280; }
    .muted { color: #6B7280; font-style: italic; margin: 4px 0; }
    .bar {
      width: 48px;
      height: 4px;
      background: #E5E7EB;
      border-radius: 999px;
      overflow: hidden;
      margin-left: auto;
      margin-top: 2px;
    }
    .bar span {
      display: block;
      height: 100%;
      background: #1D4ED8;
    }
    .disc-card {
      border: 1px solid #E5E7EB;
      border-radius: 10px;
      padding: 8px 10px;
      margin-bottom: 8px;
      page-break-inside: avoid;
    }
    .disc-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 5px;
      font-size: 11px;
    }
    .disc-header span { font-size: 10px; color: #4B5563; }
    .group-label {
      font-size: 9.5px;
      font-weight: 600;
      color: #4B5563;
      margin: 5px 0 3px;
    }
    .tag-list {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
    .tag {
      display: inline-block;
      padding: 2px 6px;
      border-radius: 6px;
      font-size: 9.5px;
      border: 1px solid #E5E7EB;
    }
    .tag-done { background: #ECFDF5; color: #065F46; border-color: #A7F3D0; }
    .tag-progress { background: #EFF6FF; color: #1E40AF; border-color: #BFDBFE; }
    .tag-missing { background: #F9FAFB; color: #4B5563; border-color: #E5E7EB; }
    .bullet-list { margin: 4px 0 0 16px; padding: 0; }
    .bullet-list li { margin-bottom: 4px; }
    .pill {
      display: inline-block;
      padding: 1px 5px;
      border-radius: 4px;
      font-size: 9px;
      font-weight: 700;
      text-transform: uppercase;
      margin-right: 4px;
    }
    .pill-high { background: #FEE2E2; color: #991B1B; }
    .pill-soft { background: #FEF3C7; color: #92400E; }
    .footer {
      margin-top: 16px;
      padding-top: 8px;
      border-top: 1px solid #E5E7EB;
      font-size: 9.5px;
      color: #6B7280;
      display: flex;
      justify-content: space-between;
    }
  </style>
</head>
<body>
  <header class="header">
    <div>
      <div class="brand">TotalControle · Relatório de Desempenho</div>
      <h1>${escapeHtml(report.scopeLabel)}</h1>
      <div class="meta">Estudante: <strong>${escapeHtml(report.userName)}</strong> · Período: <strong>${escapeHtml(report.periodLabel)}</strong>${examBadge}</div>
    </div>
    <div class="meta" style="text-align:right">
      <div>Gerado em ${escapeHtml(report.generatedAtLabel)}</div>
      <div>Histórico acumulado: ${escapeHtml(formatMinutes(report.allTimeTotalMinutes))}</div>
    </div>
  </header>

  <section class="kpi-grid">
    <div class="kpi">
      <div class="kpi-label">Horas no Período</div>
      <div class="kpi-value">${escapeHtml(formatMinutes(report.periodTotalMinutes))}</div>
      <div class="kpi-sub">${report.periodSessionsCount} sessões · ${report.activeDaysInPeriod} dias ativos</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Semana Atual</div>
      <div class="kpi-value">${escapeHtml(formatMinutes(report.thisWeekMinutes))}</div>
      <div class="kpi-sub">${report.weeklyGoalPercent !== null ? `${report.weeklyGoalPercent}% da meta (${formatMinutes(report.weeklyGoalMinutes)})` : `Sequência: ${report.streakDays}d (recorde ${report.bestStreakDays}d)`}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Conteúdos</div>
      <div class="kpi-value">${report.globalMetrics.completedCount}/${report.globalMetrics.totalContents}</div>
      <div class="kpi-sub">${report.globalMetrics.completion}% concluído · ${missingTotal} faltantes</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Questões &amp; Domínio</div>
      <div class="kpi-value">${report.globalMetrics.performance !== null ? `${report.globalMetrics.performance}%` : '—'}</div>
      <div class="kpi-sub">${report.globalMetrics.exercisesCorrect}/${report.globalMetrics.exercisesDone} acertos · Domínio ${report.globalMetrics.mastery}%</div>
    </div>
  </section>

  <section class="section two-col">
    <div>
      <h2>Horas por Mês</h2>
      <table>
        <thead>
          <tr><th>Mês</th><th class="num">Tempo</th><th class="num">Sessões</th><th class="num">Dias</th></tr>
        </thead>
        <tbody>${monthRowsHtml}</tbody>
      </table>
    </div>
    <div>
      <h2>Horas por Semana (Seg–Dom)</h2>
      <table>
        <thead>
          <tr><th>Semana</th><th class="num">Tempo</th><th class="num">Sessões</th><th class="num">Dias</th></tr>
        </thead>
        <tbody>${weekRowsHtml}</tbody>
      </table>
    </div>
  </section>

  <section class="section">
    <h2>Horas e Desempenho por Matéria</h2>
    <table>
      <thead>
        <tr>
          <th>Matéria</th>
          <th class="num">Período</th>
          <th class="num">Total</th>
          <th class="num">Conclusão</th>
          <th class="num">Questões</th>
          <th class="num">Domínio</th>
          <th class="num">Vistos</th>
          <th class="num">Erros</th>
        </tr>
      </thead>
      <tbody>${disciplineRowsHtml}</tbody>
    </table>
  </section>

  ${topTopicsHtml}
  ${dayRowsHtml}

  <section class="section-flow">
    <h2>Conteúdos Vistos e Faltantes por Matéria</h2>
    ${contentsByDisciplineHtml || '<p class="muted">Nenhum conteúdo cadastrado nas trilhas.</p>'}
  </section>

  <section class="section">
    <h2>Revisões Recomendadas</h2>
    ${reviewsHtml}
  </section>

  ${criticalErrorsHtml}

  <footer class="footer">
    <span>TotalControle — Gestão Integrada da Aprendizagem</span>
    <span>Relatório gerado em ${escapeHtml(formatToDDMMYYYY(new Date(report.generatedAtIso)))}</span>
  </footer>
</body>
</html>`;
}

export function buildReportFilename(scopeLabel: string, ext: 'pdf' | 'txt', now: number = Date.now()): string {
  const slug = scopeLabel
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32) || 'estudos';
  const d = new Date(now);
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return `relatorio-${slug}-${stamp}.${ext}`;
}
