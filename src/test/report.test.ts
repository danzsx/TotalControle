import { describe, expect, it } from 'vitest';
import {
  buildReportFilename,
  buildReportPrintHtml,
  buildStudyReportData,
  DEFAULT_REPORT_OPTIONS,
  formatReportAsTxt,
  formatReportForAI,
} from '../domain/report';
import type {
  CycleSettings,
  CycleState,
  Discipline,
  ErrorRecord,
  Exam,
  SessionRecord,
} from '../domain/types';

const NOW = new Date('2026-12-07T15:00:00.000Z').getTime();

function makeFixture() {
  const exam: Exam = {
    id: 'exam_1',
    name: 'Auditor Fiscal',
    description: 'Edital principal',
    theme: 'sky',
    targetDate: '2027-01-15',
    sortOrder: 0,
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    deletedAt: null,
    syncStatus: 'pending',
  };

  const disciplines: Discipline[] = [
    {
      id: 'disc_dir',
      examId: 'exam_1',
      name: 'Direito Constitucional',
      description: '',
      theme: 'sky',
      icon: 'scale',
      sortOrder: 0,
      inCycle: true,
      weight: 5,
      difficulty: 'hard',
      sessionMinutesOverride: null,
      adjustment: 1,
      createdAt: '2026-01-01T10:00:00.000Z',
      updatedAt: '2026-01-01T10:00:00.000Z',
      deletedAt: null,
      syncStatus: 'pending',
      levels: [
        {
          id: 'lvl_1',
          disciplineId: 'disc_dir',
          title: 'Fundamentos',
          subtitle: '',
          landscapeName: 'Vale',
          sortOrder: 0,
          modules: [
            {
              id: 'mod_1',
              levelId: 'lvl_1',
              disciplineId: 'disc_dir',
              title: 'Princípios',
              sortOrder: 0,
              contents: [
                {
                  id: 'cnt_1',
                  disciplineId: 'disc_dir',
                  levelId: 'lvl_1',
                  moduleId: 'mod_1',
                  title: 'Direitos Fundamentais',
                  description: '',
                  sortOrder: 0,
                  status: 'concluido',
                  checklist: [{ id: 'ck1', label: 'Teoria', done: true }],
                  completedAt: '2026-12-02T12:00:00.000Z',
                  exercisesDone: 20,
                  exercisesCorrect: 16,
                  difficulty: 3,
                  markedForReview: false,
                  reviewCount: 1,
                  lastStudiedAt: '2026-12-06T12:00:00.000Z',
                  notes: '',
                  difficulties: '',
                  history: [],
                  createdAt: '2026-01-01T10:00:00.000Z',
                  updatedAt: '2026-12-06T12:00:00.000Z',
                  deletedAt: null,
                  syncStatus: 'pending',
                },
                {
                  id: 'cnt_2',
                  disciplineId: 'disc_dir',
                  levelId: 'lvl_1',
                  moduleId: 'mod_1',
                  title: 'Controle de Constitucionalidade',
                  description: '',
                  editalRef: '2.1',
                  sortOrder: 1,
                  status: 'nao_iniciado',
                  checklist: [{ id: 'ck2', label: 'Teoria', done: false }],
                  completedAt: null,
                  exercisesDone: 0,
                  exercisesCorrect: 0,
                  difficulty: 4,
                  markedForReview: false,
                  reviewCount: 0,
                  lastStudiedAt: null,
                  notes: '',
                  difficulties: '',
                  history: [],
                  createdAt: '2026-01-01T10:00:00.000Z',
                  updatedAt: '2026-01-01T10:00:00.000Z',
                  deletedAt: null,
                  syncStatus: 'pending',
                },
                {
                  id: 'cnt_3',
                  disciplineId: 'disc_dir',
                  levelId: 'lvl_1',
                  moduleId: 'mod_1',
                  title: 'Organização do Estado',
                  description: '',
                  sortOrder: 2,
                  status: 'em_andamento',
                  checklist: [
                    { id: 'ck3', label: 'Teoria', done: true },
                    { id: 'ck4', label: 'Questões', done: false },
                  ],
                  completedAt: null,
                  exercisesDone: 5,
                  exercisesCorrect: 3,
                  difficulty: 2,
                  markedForReview: true,
                  reviewCount: 0,
                  lastStudiedAt: '2026-12-05T12:00:00.000Z',
                  notes: '',
                  difficulties: '',
                  history: [],
                  createdAt: '2026-01-01T10:00:00.000Z',
                  updatedAt: '2026-12-05T12:00:00.000Z',
                  deletedAt: null,
                  syncStatus: 'pending',
                },
              ],
            },
          ],
        },
      ],
    },
  ];

  const sessions: SessionRecord[] = [
    {
      id: 'sess_1',
      origin: 'ciclo',
      disciplineId: 'disc_dir',
      disciplineName: 'Direito Constitucional',
      disciplineTheme: 'sky',
      contentId: 'cnt_1',
      contentTitle: 'Direitos Fundamentais',
      cycleNumber: 1,
      blockIndex: 0,
      startedAt: '2026-12-06T09:00:00.000Z',
      endedAt: '2026-12-06T10:00:00.000Z',
      plannedMinutes: 60,
      studiedMinutes: 60,
      status: 'completed',
      notes: '',
      createdAt: '2026-12-06T10:00:00.000Z',
      updatedAt: '2026-12-06T10:00:00.000Z',
      syncStatus: 'pending',
    },
    {
      id: 'sess_2',
      origin: 'trilha',
      disciplineId: 'disc_dir',
      disciplineName: 'Direito Constitucional',
      disciplineTheme: 'sky',
      contentId: 'cnt_3',
      contentTitle: 'Organização do Estado',
      cycleNumber: 1,
      blockIndex: 1,
      startedAt: '2026-11-28T14:00:00.000Z',
      endedAt: '2026-11-28T14:45:00.000Z',
      plannedMinutes: 45,
      studiedMinutes: 45,
      status: 'completed',
      notes: '',
      createdAt: '2026-11-28T14:45:00.000Z',
      updatedAt: '2026-11-28T14:45:00.000Z',
      syncStatus: 'pending',
    },
  ];

  const errors: ErrorRecord[] = [
    {
      id: 'err_1',
      disciplineId: 'disc_dir',
      contentId: 'cnt_1',
      description: 'Confundi remédios constitucionais <habeas data>',
      correction: 'Habeas data é para informações pessoais',
      prevention: 'Revisar tabela comparativa',
      priority: 'alta',
      origin: 'confusao',
      registrationDate: '06/12/2026',
      overcomeAt: null,
      reviewHistory: [],
      createdAt: '2026-12-06T11:00:00.000Z',
      updatedAt: '2026-12-06T11:00:00.000Z',
      deletedAt: null,
      syncStatus: 'pending',
    },
  ];

  const cycleState: CycleState = {
    plan: null,
    position: 0,
    cycleNumber: 1,
    completedCycles: 1,
  };

  const cycleSettings: CycleSettings = {
    cycleMinutes: 600,
    sessionMinutes: 60,
    minBlockMinutes: 30,
  };

  return { exam, disciplines, sessions, errors, cycleState, cycleSettings };
}

describe('study report generation', () => {
  it('agrega horas por dia, semana, mês, matéria, tópico e conteúdos vistos/faltantes', () => {
    const f = makeFixture();
    const report = buildStudyReportData({
      userName: 'Nathalia',
      scopeLabel: f.exam.name,
      exam: f.exam,
      period: '30d',
      disciplines: f.disciplines,
      sessions: f.sessions,
      errors: f.errors,
      cycleState: f.cycleState,
      cycleSettings: f.cycleSettings,
      weeklyGoalMinutes: 600,
      now: NOW,
    });

    expect(report.periodTotalMinutes).toBe(105);
    expect(report.byDay).toHaveLength(2);
    expect(report.byWeek).toHaveLength(2);
    expect(report.byMonth).toHaveLength(2);
    expect(report.disciplines).toHaveLength(1);
    expect(report.disciplines[0].completedTopics).toHaveLength(1);
    expect(report.disciplines[0].inProgressOrReviewTopics).toHaveLength(1);
    expect(report.disciplines[0].missingTopics).toHaveLength(1);
    expect(report.disciplines[0].missingTopics[0].contentTitle).toBe(
      'Controle de Constitucionalidade',
    );
    expect(report.topTopics[0].contentTitle).toBe('Direitos Fundamentais');
    expect(report.topTopics[0].periodMinutes).toBe(60);
    expect(report.criticalErrors).toHaveLength(1);
    expect(report.daysToExam).toBeGreaterThan(0);
  });

  it('gera resumo pronto para IA com prompt opcional, vistos e faltantes', () => {
    const f = makeFixture();
    const report = buildStudyReportData({
      userName: 'Nathalia',
      scopeLabel: f.exam.name,
      exam: f.exam,
      period: '30d',
      disciplines: f.disciplines,
      sessions: f.sessions,
      errors: f.errors,
      cycleState: f.cycleState,
      cycleSettings: f.cycleSettings,
      weeklyGoalMinutes: 600,
      now: NOW,
    });

    const withPrompt = formatReportForAI(report, DEFAULT_REPORT_OPTIONS);
    expect(withPrompt).toContain('Atue como um mentor especialista');
    expect(withPrompt).toContain('## CONTEXTO DO EDITAL ATUAL');
    expect(withPrompt).toContain('Edital principal');
    expect(withPrompt).toContain('Data da prova: 15/01/2027');
    expect(withPrompt).toContain('Direito Constitucional');
    expect(withPrompt).toContain('Direitos Fundamentais');
    expect(withPrompt).toContain('Controle de Constitucionalidade');
    expect(withPrompt).toContain('Erros Críticos em Aberto');

    const withoutPromptOrMissing = formatReportForAI(report, {
      includeAiPrompt: false,
      includeMissingContents: false,
      includeCriticalErrors: false,
      includeDailyBreakdown: false,
    });
    expect(withoutPromptOrMissing).not.toContain('Atue como um mentor especialista');
    expect(withoutPromptOrMissing).toContain('- Faltantes: 1 tópicos não iniciados.');
    expect(withoutPromptOrMissing).not.toContain('Erros Críticos em Aberto');
  });

  it('gera TXT limpo, HTML escapado para PDF e nome de arquivo seguro', () => {
    const f = makeFixture();
    const report = buildStudyReportData({
      userName: 'Nathalia <Teste>',
      scopeLabel: f.exam.name,
      exam: f.exam,
      period: 'all',
      disciplines: f.disciplines,
      sessions: f.sessions,
      errors: f.errors,
      cycleState: f.cycleState,
      cycleSettings: f.cycleSettings,
      weeklyGoalMinutes: 0,
      now: NOW,
    });

    const txt = formatReportAsTxt(report, DEFAULT_REPORT_OPTIONS);
    expect(txt).toContain('TOTALCONTROLE — RELATÓRIO DE ESTUDOS');
    expect(txt).not.toContain('**Direito Constitucional**');

    const html = buildReportPrintHtml(report, DEFAULT_REPORT_OPTIONS);
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('Nathalia &lt;Teste&gt;');
    expect(html).toContain('&lt;habeas data&gt;');
    expect(html).toContain('Controle de Constitucionalidade');

    expect(buildReportFilename('Auditor Fiscal (2026)', 'pdf', NOW)).toBe(
      'relatorio-auditor-fiscal-2026-2026-12-07.pdf',
    );
    expect(buildReportFilename('Auditor Fiscal', 'txt', NOW)).toBe(
      'relatorio-auditor-fiscal-2026-12-07.txt',
    );
  });
});
