import React, { useEffect, useRef, useState } from 'react';
import {
  CloudOff,
  Database,
  Download,
  FolderOpen,
  Moon,
  RotateCcw,
  Sparkles,
  Sun,
  Upload,
} from 'lucide-react';
import { useApp } from '../../application/AppContext';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PageHeader } from '../components/ui/PageHeader';

export const SettingsView: React.FC = () => {
  const {
    meta,
    dbLocationLabel,
    isDesktop,
    syncSummary,
    updateUserName,
    exportJsonBackup,
    exportSqliteBackup,
    restoreBackupJson,
    restoreBackupSqlite,
    revealDataFolder,
    resetAllData,
    cardsEnabled,
    setCardsEnabled,
    themeMode,
    setThemeMode,
    weeklyGoalMinutes,
    setWeeklyGoalMinutes,
    notify,
  } = useApp();

  const [nameInput, setNameInput] = useState(meta.userName);
  const [weeklyGoalHoursInput, setWeeklyGoalHoursInput] = useState(
    weeklyGoalMinutes > 0 ? String(Math.round((weeklyGoalMinutes / 60) * 10) / 10) : '',
  );
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [confirmReset, setConfirmReset] = useState(false);
  const [pendingReplaceJson, setPendingReplaceJson] = useState<string | null>(null);
  const [pendingSqliteBytes, setPendingSqliteBytes] = useState<Uint8Array | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sqliteInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setNameInput(meta.userName);
  }, [meta.userName]);

  useEffect(() => {
    setWeeklyGoalHoursInput(
      weeklyGoalMinutes > 0 ? String(Math.round((weeklyGoalMinutes / 60) * 10) / 10) : '',
    );
  }, [weeklyGoalMinutes]);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    e.target.value = '';
    if (restoreMode === 'replace') {
      setPendingReplaceJson(text);
      return;
    }
    const res = await restoreBackupJson(text, 'merge');
    if (!res.ok) {
      notify(res.error, 'error');
    }
  };

  const handleImportSqlite = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    e.target.value = '';
    setPendingSqliteBytes(new Uint8Array(buf));
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto pt-1">
      <PageHeader
        badge="Configurações"
        badgeDotClassName="bg-[#10B981]"
        title="Perfil, Banco Local, Backup e Sincronização"
        subtitle="Gerencie suas preferências, arquivos locais e cópias de segurança."
      />

      {/* Perfil */}
      <section className="rounded-[26px] surface-card p-6 space-y-3">
        <h3 className="font-display text-base font-semibold text-[#111827]">
          Perfil de Estudo
        </h3>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await updateUserName(nameInput);
          }}
          className="flex flex-wrap gap-3"
        >
          <input
            type="text"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder="Seu nome"
            className="flex-1 min-w-52 px-3.5 py-2 rounded-xl text-sm input-ambient"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-[#111827] hover:bg-[#1F2937] text-white text-sm font-medium shadow-sm transition cursor-pointer"
          >
            Salvar nome
          </button>
        </form>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const raw = weeklyGoalHoursInput.trim();
            if (!raw) {
              await setWeeklyGoalMinutes(0);
              return;
            }
            const hours = Number(raw.replace(',', '.'));
            if (!Number.isFinite(hours) || hours < 0 || hours > 120) {
              notify('Informe uma meta semanal entre 0 e 120 horas.', 'warning');
              return;
            }
            await setWeeklyGoalMinutes(Math.round(hours * 60));
          }}
          className="pt-3 border-t border-[#F3F4F6] flex flex-wrap items-end gap-3"
        >
          <div className="flex-1 min-w-52">
            <label className="block text-xs font-medium text-[#4B5563] mb-1">
              Meta semanal de estudo (horas, opcional)
            </label>
            <input
              type="number"
              min={0}
              max={120}
              step={0.5}
              value={weeklyGoalHoursInput}
              onChange={(e) => setWeeklyGoalHoursInput(e.target.value)}
              placeholder="Ex.: 15 (deixe vazio para desativar)"
              className="w-full px-3.5 py-2 rounded-xl text-sm tabular-nums input-ambient"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#111827] text-sm font-medium transition cursor-pointer"
          >
            Salvar meta
          </button>
        </form>
      </section>

      {/* Preferências de Interface */}
      <section className="rounded-[26px] surface-card p-6 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-start gap-2.5">
            {themeMode === 'dark' ? (
              <Moon className="w-5 h-5 text-[#94A3B8] mt-0.5 shrink-0" />
            ) : (
              <Sun className="w-5 h-5 text-[#D97706] mt-0.5 shrink-0" />
            )}
            <div>
              <h3 className="font-display text-base font-semibold text-[#111827]">
                Aparência
              </h3>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Escolha entre o modo claro luminoso ou o modo escuro sóbrio para sessões longas.
              </p>
            </div>
          </div>
          <div className="inline-flex items-center gap-1 p-1 rounded-xl surface-inset shrink-0">
            <button
              type="button"
              onClick={() => setThemeMode('light')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                themeMode === 'light'
                  ? 'bg-[#111827] text-white shadow-xs'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              Claro
            </button>
            <button
              type="button"
              onClick={() => setThemeMode('dark')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                themeMode === 'dark'
                  ? 'bg-[#111827] text-white shadow-xs'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              Escuro
            </button>
          </div>
        </div>

        <div className="pt-4 border-t border-[#F3F4F6] flex items-center justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <Sparkles className="w-5 h-5 text-[#7C3AED] mt-0.5 shrink-0" />
            <div>
              <h3 className="font-display text-base font-semibold text-[#111827]">
                Cartas Colecionáveis
              </h3>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Exibir cartas colecionáveis 3D no painel inicial e o catálogo na barra lateral.
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={cardsEnabled}
            aria-label="Ativar ou desativar cartas colecionáveis"
            onClick={() => setCardsEnabled(!cardsEnabled)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-[#111827]/35 focus-visible:ring-offset-2 ${
              cardsEnabled ? 'bg-[#111827]' : 'bg-[#D1D5DB]'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                cardsEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </section>

      {/* Banco SQLite Compartilhado */}
      <section className="rounded-[26px] surface-card p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Database className="w-5 h-5 text-[#38BDF8]" />
            <div>
              <h3 className="font-display text-base font-semibold text-[#111827]">
                Banco de Dados Compartilhado (SQLite Offline)
              </h3>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Todos os módulos compartilham o mesmo arquivo relacional com rotação automática de backup.
              </p>
            </div>
          </div>
          {isDesktop && (
            <button
              type="button"
              onClick={revealDataFolder}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F3F4F6] text-xs font-medium text-[#111827] hover:bg-[#E5E7EB] transition cursor-pointer shrink-0"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Abrir pasta
            </button>
          )}
        </div>

        <div className="p-3.5 rounded-2xl surface-inset font-mono text-xs text-[#4B5563] break-all">
          {dbLocationLabel || 'Carregando caminho...'}
        </div>
      </section>

      {/* Backup e Restauração */}
      <section className="rounded-[26px] surface-card p-6 space-y-4">
        <h3 className="font-display text-base font-semibold text-[#111827]">
          Backup e Restauração
        </h3>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={exportJsonBackup}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#111827] hover:bg-[#1F2937] text-white text-sm font-medium shadow-sm transition cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Exportar Backup (.json)
          </button>
          <button
            type="button"
            onClick={exportSqliteBackup}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F3F4F6] text-[#111827] text-sm font-medium hover:bg-[#E5E7EB] transition cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Exportar Banco (.sqlite)
          </button>
        </div>

        <div className="pt-4 border-t border-[#F3F4F6] flex flex-wrap items-center gap-3">
          <select
            value={restoreMode}
            onChange={(e) =>
              setRestoreMode(e.target.value as 'merge' | 'replace')
            }
            className="px-3 py-2 rounded-xl border border-[#EAE9E4] text-sm bg-white text-[#111827]"
          >
            <option value="merge">Mesclar com dados atuais</option>
            <option value="replace">Substituir tudo pelo backup</option>
          </select>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#EAE9E4] bg-white text-sm font-medium text-[#111827] hover:bg-[#FAFAF9] shadow-[0_2px_8px_rgba(17,24,39,0.03)] transition cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            Importar Backup (.json)
          </button>

          <input
            ref={sqliteInputRef}
            type="file"
            accept=".sqlite,.db,application/x-sqlite3"
            onChange={handleImportSqlite}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => sqliteInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#EAE9E4] bg-white text-sm font-medium text-[#111827] hover:bg-[#FAFAF9] shadow-[0_2px_8px_rgba(17,24,39,0.03)] transition cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            Restaurar Banco (.sqlite)
          </button>
        </div>
      </section>

      {/* Arquitetura preparada para nuvem */}
      <section className="rounded-[26px] surface-card p-6 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CloudOff className="w-4 h-4 text-[#6B7280]" />
            <h3 className="font-display text-base font-semibold text-[#111827]">
              Sincronização em Nuvem (Preparada)
            </h3>
          </div>
          <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#F3F4F6] text-[#4B5563] font-medium">
            Modo 100% Offline
          </span>
        </div>
        <p className="text-xs text-[#6B7280] leading-relaxed">
          Dispositivo ID <span className="font-mono text-[#111827]">{meta.deviceId}</span> ·{' '}
          {syncSummary.pendingChanges} alterações locais registradas na fila{' '}
          <span className="font-mono text-[#111827]">sync_outbox</span> para futura sincronização incremental.
        </p>
      </section>

      {/* Reset */}
      <section className="rounded-[26px] bg-white/95 border border-[#FECACA] shadow-[0_8px_30px_rgba(220,38,38,0.04)] p-6 flex items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-base font-semibold text-[#B91C1C]">
            Restaurar estado inicial
          </h3>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Apaga todas as sessões, erros e trilhas personalizadas, retornando ao padrão inicial.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setConfirmReset(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FEF2F2] text-[#DC2626] text-sm font-medium hover:bg-[#FEE2E2] transition cursor-pointer shrink-0"
        >
          <RotateCcw className="w-4 h-4" />
          Restaurar padrão
        </button>
      </section>

      <ConfirmDialog
        open={confirmReset}
        title="Restaurar estado inicial"
        message="Esta ação removerá permanentemente todas as trilhas, sessões e erros salvos neste dispositivo. Exporte um backup antes de continuar."
        confirmLabel="Sim, restaurar"
        danger
        onCancel={() => setConfirmReset(false)}
        onConfirm={async () => {
          await resetAllData();
          setConfirmReset(false);
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingReplaceJson)}
        title="Substituir todos os dados pelo backup?"
        message="O modo 'Substituir tudo' apaga todos os concursos, trilhas, sessões e erros atuais antes de importar o arquivo selecionado. Deseja continuar?"
        confirmLabel="Substituir tudo"
        danger
        onCancel={() => setPendingReplaceJson(null)}
        onConfirm={async () => {
          if (pendingReplaceJson) {
            const res = await restoreBackupJson(pendingReplaceJson, 'replace');
            if (!res.ok) notify(res.error, 'error');
          }
          setPendingReplaceJson(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingSqliteBytes)}
        title="Restaurar banco SQLite completo?"
        message="Esta operação substitui integralmente o banco local atual pelo arquivo .sqlite selecionado. Exporte um backup antes se desejar preservar o estado atual."
        confirmLabel="Restaurar banco"
        danger
        onCancel={() => setPendingSqliteBytes(null)}
        onConfirm={async () => {
          if (pendingSqliteBytes) {
            const res = await restoreBackupSqlite(pendingSqliteBytes);
            if (!res.ok) notify(res.error, 'error');
          }
          setPendingSqliteBytes(null);
        }}
      />
    </div>
  );
};
