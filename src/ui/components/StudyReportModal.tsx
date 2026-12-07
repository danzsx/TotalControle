import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  FileDown,
  FileText,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '../../application/AppContext';
import { formatMinutes } from '../../domain/explain';
import {
  buildReportFilename,
  buildReportPrintHtml,
  buildStudyReportData,
  DEFAULT_REPORT_OPTIONS,
  formatReportAsTxt,
  formatReportForAI,
  type ReportOptions,
  type ReportPeriod,
} from '../../domain/report';
import {
  exportReportPdfFile,
  exportReportTxtFile,
} from '../../infra/desktop/bridge';
import { Modal } from './ui/Modal';

interface StudyReportModalProps {
  open: boolean;
  onClose: () => void;
  initialScope?: 'exam' | 'all';
  initialPeriod?: ReportPeriod;
}

const PERIOD_OPTIONS: Array<{ id: ReportPeriod; label: string }> = [
  { id: '7d', label: '7 dias' },
  { id: '30d', label: '30 dias' },
  { id: '90d', label: '90 dias' },
  { id: 'all', label: 'Tudo' },
];

export const StudyReportModal: React.FC<StudyReportModalProps> = ({
  open,
  onClose,
  initialScope = 'exam',
  initialPeriod = '30d',
}) => {
  const {
    meta,
    activeExam,
    exams,
    disciplines,
    sessions,
    errors,
    allDisciplines,
    allSessions,
    allErrors,
    cycleState,
    cycleSettings,
    totalCompletedCycles,
    weeklyGoalMinutes,
    notify,
  } = useApp();

  const [scope, setScope] = useState<'exam' | 'all'>(initialScope);
  const [period, setPeriod] = useState<ReportPeriod>(initialPeriod);
  const [options, setOptions] = useState<ReportOptions>(DEFAULT_REPORT_OPTIONS);
  const [previewTab, setPreviewTab] = useState<'ai' | 'visual'>('ai');
  const [copied, setCopied] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingTxt, setExportingTxt] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (open) {
      setScope(initialScope);
      setPeriod(initialPeriod);
      setCopied(false);
    }
  }, [open, initialScope, initialPeriod]);

  const report = useMemo(() => {
    if (!open) return null;
    const scopedDisciplines = scope === 'exam' ? disciplines : allDisciplines;
    const scopedSessions = scope === 'exam' ? sessions : allSessions;
    const scopedErrors = scope === 'exam' ? errors : allErrors;
    const effectiveCycleState =
      scope === 'exam'
        ? cycleState
        : { ...cycleState, completedCycles: totalCompletedCycles };

    return buildStudyReportData({
      userName: meta.userName,
      scopeLabel:
        scope === 'exam'
          ? (activeExam?.name ?? 'Concurso ativo')
          : 'Todos os concursos',
      exam: scope === 'exam' ? activeExam : null,
      period,
      disciplines: scopedDisciplines,
      sessions: scopedSessions,
      errors: scopedErrors,
      cycleState: effectiveCycleState,
      cycleSettings,
      weeklyGoalMinutes,
    });
  }, [
    open,
    scope,
    period,
    meta.userName,
    activeExam,
    disciplines,
    sessions,
    errors,
    allDisciplines,
    allSessions,
    allErrors,
    cycleState,
    cycleSettings,
    totalCompletedCycles,
    weeklyGoalMinutes,
  ]);

  const aiText = useMemo(
    () => (report ? formatReportForAI(report, options) : ''),
    [report, options],
  );

  const wordCount = useMemo(() => {
    const trimmed = aiText.trim();
    if (!trimmed) return 0;
    return trimmed.split(/\s+/).length;
  }, [aiText]);

  const handleCopyForAi = async () => {
    if (!aiText) return;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(aiText);
      } else if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.select();
        document.execCommand('copy');
      }
      setCopied(true);
      notify('Resumo copiado! Agora é só abrir sua IA e colar (Ctrl+V).', 'success');
      window.setTimeout(() => setCopied(false), 3000);
    } catch {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.select();
        document.execCommand('copy');
        setCopied(true);
        notify('Resumo copiado para a área de transferência.', 'success');
        window.setTimeout(() => setCopied(false), 3000);
      } else {
        notify('Não foi possível copiar automaticamente. Selecione o texto abaixo e use Ctrl+C.', 'warning');
      }
    }
  };

  const handleExportTxt = async () => {
    if (!report) return;
    setExportingTxt(true);
    try {
      const content = formatReportAsTxt(report, options);
      const filename = buildReportFilename(report.scopeLabel, 'txt');
      const res = await exportReportTxtFile(filename, content);
      if (res.saved) {
        notify('Relatório em TXT salvo com sucesso.', 'success');
      }
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Erro ao exportar relatório em TXT.',
        'error',
      );
    } finally {
      setExportingTxt(false);
    }
  };

  const handleExportPdf = async () => {
    if (!report) return;
    setExportingPdf(true);
    try {
      const html = buildReportPrintHtml(report, options);
      const filename = buildReportFilename(report.scopeLabel, 'pdf');
      const res = await exportReportPdfFile(filename, html);
      if (res.saved) {
        notify(
          res.method === 'desktop-pdf'
            ? 'Relatório em PDF gerado e salvo com sucesso.'
            : 'Janela de impressão aberta — selecione "Salvar como PDF".',
          'success',
        );
      }
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Erro ao gerar relatório em PDF.',
        'error',
      );
    } finally {
      setExportingPdf(false);
    }
  };

  const toggleOption = (key: keyof ReportOptions) => {
    setOptions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  if (!open || !report) return null;

  const missingTotal = Math.max(
    0,
    report.globalMetrics.totalContents - report.globalMetrics.completedCount,
  );

  return (
    <Modal open={open} onClose={onClose} ariaLabel="Gerar relatório de estudos">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-[28px] bg-white border border-[#EAE9E4] shadow-[0_24px_60px_rgba(17,24,39,0.16)] overflow-hidden">
        {/* Cabeçalho */}
        <div className="px-6 py-5 border-b border-[#EAE9E4] flex items-start justify-between gap-4 bg-[#FAFAF8]">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white border border-[#EAE9E4] text-[11px] font-medium text-[#4B5563] mb-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#7C3AED]" />
              Relatório Inteligente · PDF, TXT &amp; IA
            </div>
            <h3 className="font-display text-xl font-bold text-[#111827] leading-tight">
              Exportar Relatório de Estudos
            </h3>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Gere um PDF completo, baixe em TXT ou copie o resumo estruturado com 1 clique para colar direto na sua IA.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar relatório"
            className="p-2 rounded-xl text-[#6B7280] hover:text-[#111827] hover:bg-[#F3F4F6] transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Barra de Filtros e Opções */}
        <div className="px-6 py-3.5 border-b border-[#EAE9E4] bg-white space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {exams.length > 1 && (
                <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F3F4F6]">
                  <button
                    type="button"
                    onClick={() => setScope('exam')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                      scope === 'exam'
                        ? 'bg-white text-[#111827] shadow-xs'
                        : 'text-[#6B7280] hover:text-[#111827]'
                    }`}
                  >
                    {activeExam?.name ?? 'Concurso ativo'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setScope('all')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                      scope === 'all'
                        ? 'bg-white text-[#111827] shadow-xs'
                        : 'text-[#6B7280] hover:text-[#111827]'
                    }`}
                  >
                    Todos os concursos
                  </button>
                </div>
              )}

              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F3F4F6]">
                {PERIOD_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPeriod(opt.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                      period === opt.id
                        ? 'bg-[#111827] text-white shadow-xs'
                        : 'text-[#6B7280] hover:text-[#111827]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Botões de ação principais */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyForAi}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold shadow-sm transition cursor-pointer ${
                  copied
                    ? 'bg-[#059669] text-white'
                    : 'bg-[#111827] hover:bg-[#1F2937] text-white'
                }`}
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Copiado para IA!
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copiar para IA (Ctrl+C)
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleExportPdf}
                disabled={exportingPdf}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] border border-[#BFDBFE] transition cursor-pointer disabled:opacity-60"
              >
                <FileDown className="w-3.5 h-3.5" />
                {exportingPdf ? 'Gerando PDF...' : 'Baixar PDF'}
              </button>

              <button
                type="button"
                onClick={handleExportTxt}
                disabled={exportingTxt}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#111827] border border-[#E5E7EB] transition cursor-pointer disabled:opacity-60"
              >
                <FileText className="w-3.5 h-3.5" />
                {exportingTxt ? 'Salvando...' : 'Baixar TXT'}
              </button>
            </div>
          </div>

          {/* Checkboxes de personalização */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#4B5563]">
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={options.includeAiPrompt}
                onChange={() => toggleOption('includeAiPrompt')}
                className="rounded border-[#D1D5DB] accent-[#111827]"
              />
              Incluir prompt pronto para a IA
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={options.includeMissingContents}
                onChange={() => toggleOption('includeMissingContents')}
                className="rounded border-[#D1D5DB] accent-[#111827]"
              />
              Listar conteúdos faltantes
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={options.includeCriticalErrors}
                onChange={() => toggleOption('includeCriticalErrors')}
                className="rounded border-[#D1D5DB] accent-[#111827]"
              />
              Erros críticos em aberto
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={options.includeDailyBreakdown}
                onChange={() => toggleOption('includeDailyBreakdown')}
                className="rounded border-[#D1D5DB] accent-[#111827]"
              />
              Detalhamento por dia
            </label>
          </div>
        </div>

        {/* Abas de pré-visualização */}
        <div className="px-6 pt-3 flex items-center justify-between gap-3 border-b border-[#EAE9E4] bg-[#FAFAF8]">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPreviewTab('ai')}
              className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition cursor-pointer ${
                previewTab === 'ai'
                  ? 'border-[#111827] text-[#111827]'
                  : 'border-transparent text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              Resumo para IA (Ctrl+C)
            </button>
            <button
              type="button"
              onClick={() => setPreviewTab('visual')}
              className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition cursor-pointer ${
                previewTab === 'visual'
                  ? 'border-[#111827] text-[#111827]'
                  : 'border-transparent text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              Prévia Estruturada (PDF)
            </button>
          </div>
          <span className="text-[11px] text-[#6B7280] tabular-nums pb-1">
            {wordCount} palavras · {aiText.length} caracteres
          </span>
        </div>

        {/* Corpo rolável */}
        <div className="flex-1 overflow-y-auto p-6 bg-[#F7F7F5]">
          {previewTab === 'ai' ? (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4B5563]">
                <span>
                  Clique em <strong>Copiar para IA</strong> acima ou selecione o texto abaixo e cole no ChatGPT, Claude ou Gemini.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    textareaRef.current?.focus();
                    textareaRef.current?.select();
                  }}
                  className="text-[#1D4ED8] hover:underline font-medium cursor-pointer"
                >
                  Selecionar tudo
                </button>
              </div>
              <textarea
                ref={textareaRef}
                readOnly
                value={aiText}
                rows={18}
                aria-label="Resumo do relatório pronto para copiar"
                className="w-full rounded-2xl bg-white border border-[#EAE9E4] p-4 font-mono text-[12px] leading-relaxed text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#111827]/15 resize-y"
              />
            </div>
          ) : (
            <div className="space-y-4">
              {/* KPIs rápidos */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="rounded-2xl bg-white border border-[#EAE9E4] p-3.5">
                  <div className="text-[10.5px] uppercase tracking-wider font-semibold text-[#6B7280]">
                    Horas ({report.periodLabel})
                  </div>
                  <div className="font-display text-xl font-bold text-[#111827] mt-1 tabular-nums">
                    {formatMinutes(report.periodTotalMinutes)}
                  </div>
                  <div className="text-[11px] text-[#6B7280] mt-0.5">
                    {report.periodSessionsCount} sessões · {report.activeDaysInPeriod} dias
                  </div>
                </div>

                <div className="rounded-2xl bg-white border border-[#EAE9E4] p-3.5">
                  <div className="text-[10.5px] uppercase tracking-wider font-semibold text-[#6B7280]">
                    Semana Atual
                  </div>
                  <div className="font-display text-xl font-bold text-[#111827] mt-1 tabular-nums">
                    {formatMinutes(report.thisWeekMinutes)}
                  </div>
                  <div className="text-[11px] text-[#6B7280] mt-0.5">
                    Sequência: {report.streakDays}d (recorde {report.bestStreakDays}d)
                  </div>
                </div>

                <div className="rounded-2xl bg-white border border-[#EAE9E4] p-3.5">
                  <div className="text-[10.5px] uppercase tracking-wider font-semibold text-[#6B7280]">
                    Conteúdos
                  </div>
                  <div className="font-display text-xl font-bold text-[#111827] mt-1 tabular-nums">
                    {report.globalMetrics.completedCount}/{report.globalMetrics.totalContents}
                  </div>
                  <div className="text-[11px] text-[#6B7280] mt-0.5">
                    {report.globalMetrics.completion}% concluído · {missingTotal} faltantes
                  </div>
                </div>

                <div className="rounded-2xl bg-white border border-[#EAE9E4] p-3.5">
                  <div className="text-[10.5px] uppercase tracking-wider font-semibold text-[#6B7280]">
                    Questões &amp; Domínio
                  </div>
                  <div className="font-display text-xl font-bold text-[#111827] mt-1 tabular-nums">
                    {report.globalMetrics.performance !== null
                      ? `${report.globalMetrics.performance}%`
                      : '—'}
                  </div>
                  <div className="text-[11px] text-[#6B7280] mt-0.5">
                    Domínio médio: {report.globalMetrics.mastery}%
                  </div>
                </div>
              </div>

              {/* Semanas e Meses */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-2xl bg-white border border-[#EAE9E4] p-4">
                  <h4 className="font-display text-sm font-semibold text-[#111827] mb-2">
                    Horas por Mês
                  </h4>
                  {report.byMonth.length === 0 ? (
                    <p className="text-xs text-[#6B7280]">Sem registros neste período.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {report.byMonth.map((m) => (
                        <div
                          key={m.key}
                          className="flex items-center justify-between text-xs py-1 border-b border-[#F3F4F6] last:border-0"
                        >
                          <span className="font-medium text-[#111827]">{m.label}</span>
                          <span className="text-[#4B5563] tabular-nums">
                            {formatMinutes(m.minutes)} · {m.activeDays}d
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-2xl bg-white border border-[#EAE9E4] p-4">
                  <h4 className="font-display text-sm font-semibold text-[#111827] mb-2">
                    Horas por Semana
                  </h4>
                  {report.byWeek.length === 0 ? (
                    <p className="text-xs text-[#6B7280]">Sem registros neste período.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {report.byWeek.slice(0, 6).map((w) => (
                        <div
                          key={w.key}
                          className="flex items-center justify-between text-xs py-1 border-b border-[#F3F4F6] last:border-0"
                        >
                          <span className="font-medium text-[#111827]">{w.label}</span>
                          <span className="text-[#4B5563] tabular-nums">
                            {formatMinutes(w.minutes)} · {w.activeDays}d
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Matérias */}
              <div className="rounded-2xl bg-white border border-[#EAE9E4] p-4">
                <h4 className="font-display text-sm font-semibold text-[#111827] mb-2.5">
                  Matérias — Horas, Vistos e Faltantes
                </h4>
                {report.disciplines.length === 0 ? (
                  <p className="text-xs text-[#6B7280]">Nenhuma disciplina encontrada.</p>
                ) : (
                  <div className="space-y-2">
                    {report.disciplines.map((row) => (
                      <div
                        key={row.discipline.id}
                        className="rounded-xl bg-[#FAFAF9] border border-[#EAE9E4] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <div className="text-xs font-semibold text-[#111827]">
                            {row.discipline.name}
                          </div>
                          <div className="text-[11px] text-[#6B7280]">
                            {row.completedTopics.length} vistos ·{' '}
                            {row.inProgressOrReviewTopics.length} em andamento/revisão ·{' '}
                            {row.missingTopics.length} faltantes
                          </div>
                        </div>
                        <div className="text-right tabular-nums">
                          <div className="text-xs font-semibold text-[#111827]">
                            {formatMinutes(row.periodMinutes)}{' '}
                            <span className="text-[#6B7280] font-normal">
                              ({row.periodSharePercent}%)
                            </span>
                          </div>
                          <div className="text-[11px] text-[#6B7280]">
                            Domínio {row.metrics.mastery}% · Erros abertos:{' '}
                            {row.metrics.openErrorsCount}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
