import { describe, expect, it } from 'vitest';
import { getActiveStudyDaysCount } from '../domain/cards/metrics';
import {
  ALL_CARDS,
  CARD_THEMES,
  evaluateAllCards,
  evaluateCardAchievement,
  getCardTheme,
  getCardsByTheme,
} from '../domain/cards/registry';
import type { AchievementContext } from '../domain/cards/types';
import type { CycleState, Discipline, ErrorRecord, SessionRecord } from '../domain/types';

function makeEmptyContext(): AchievementContext {
  const cycleState: CycleState = {
    plan: null,
    position: 0,
    cycleNumber: 1,
    completedCycles: 0,
  };
  return {
    exams: [],
    disciplines: [],
    sessions: [],
    errors: [],
    cycleState,
    operationLogs: [],
  };
}

describe('Catálogo Modular de Cartas & Conquistas', () => {
  it('registra o tema bíblico com 16 cartas únicas e categorias válidas', () => {
    const biblical = getCardTheme('biblico');
    expect(biblical).toBeDefined();
    expect(biblical?.categories.map((c) => c.id)).toEqual([
      'personagens',
      'historias',
      'milagres',
    ]);

    const cards = getCardsByTheme('biblico');
    expect(cards.length).toBe(16);
    expect(CARD_THEMES.length).toBeGreaterThanOrEqual(1);

    const ids = new Set(ALL_CARDS.map((c) => c.id));
    expect(ids.size).toBe(ALL_CARDS.length);

    const validCategories = new Set(biblical!.categories.map((c) => c.id));
    for (const card of cards) {
      expect(validCategories.has(card.categoryId)).toBe(true);
      expect(card.imageUrl).toMatch(/^\.\/cards\/biblical\/.+\.jpg$/);
    }
  });

  it('registra o tema xadrez com 16 cartas, categorias válidas e apenas Magnus Carlsen e Bobby Fischer como lendárias', () => {
    const chess = getCardTheme('xadrez');
    expect(chess).toBeDefined();
    expect(chess?.categories.map((c) => c.id)).toEqual([
      'pecas',
      'jogadores',
      'aberturas',
    ]);

    const cards = getCardsByTheme('xadrez');
    expect(cards.length).toBe(16);
    expect(CARD_THEMES.length).toBeGreaterThanOrEqual(2);

    const validCategories = new Set(chess!.categories.map((c) => c.id));
    for (const card of cards) {
      expect(validCategories.has(card.categoryId)).toBe(true);
      expect(card.imageUrl).toMatch(/^\.\/cards\/chess\/.+\.jpg$/);
    }

    const legendaries = cards.filter((c) => c.rarity === 'lendaria').map((c) => c.name);
    expect(legendaries).toEqual(['Magnus Carlsen', 'Bobby Fischer']);

    expect(cards.filter((c) => c.categoryId === 'pecas').length).toBe(6);
    expect(cards.filter((c) => c.categoryId === 'jogadores').length).toBe(6);
    expect(cards.filter((c) => c.categoryId === 'aberturas').length).toBe(4);
  });

  it('desbloqueia O Peão no início e desbloqueia Magnus Carlsen e Bobby Fischer ao atingir suas conquistas', () => {
    const emptyCtx = makeEmptyContext();
    const initialEval = evaluateAllCards(emptyCtx, {});

    const pawn = initialEval.find((i) => i.card.id === 'chess-pawn');
    const magnus = initialEval.find((i) => i.card.id === 'chess-magnus-carlsen');
    const fischer = initialEval.find((i) => i.card.id === 'chess-bobby-fischer');

    expect(pawn?.evaluation.unlocked).toBe(true);
    expect(magnus?.evaluation.unlocked).toBe(false);
    expect(fischer?.evaluation.unlocked).toBe(false);

    const richCtx: AchievementContext = {
      ...emptyCtx,
      sessions: [
        {
          id: 's-600',
          origin: 'ciclo',
          disciplineId: 'd-1',
          disciplineName: 'Matemática',
          disciplineTheme: 'sky',
          contentId: null,
          contentTitle: null,
          cycleNumber: 1,
          blockIndex: 0,
          startedAt: '2026-11-01T08:00:00Z',
          endedAt: '2026-11-01T18:00:00Z',
          plannedMinutes: 600,
          studiedMinutes: 600,
          status: 'completed',
          notes: '',
          createdAt: '2026-11-01T08:00:00Z',
          updatedAt: '2026-11-01T18:00:00Z',
          syncStatus: 'pending',
        },
      ],
      disciplines: [
        {
          id: 'd-1',
          levels: [
            {
              id: 'l-1',
              modules: [
                {
                  id: 'm-1',
                  contents: [
                    {
                      id: 'c-1',
                      status: 'concluido',
                      exercisesDone: 120,
                      exercisesCorrect: 100,
                      reviewCount: 5,
                    },
                  ],
                },
              ],
            },
          ],
        } as unknown as Discipline,
      ],
    };

    const magnusCard = ALL_CARDS.find((c) => c.id === 'chess-magnus-carlsen')!;
    const fischerCard = ALL_CARDS.find((c) => c.id === 'chess-bobby-fischer')!;

    expect(evaluateCardAchievement(magnusCard, richCtx).unlocked).toBe(true);
    expect(evaluateCardAchievement(fischerCard, richCtx).unlocked).toBe(true);
  });

  it('desbloqueia Caminhando Sobre as Águas com 180 minutos mesmo sem ciclo concluído e preserva conquistas já desbloqueadas', () => {
    const emptyCtx = makeEmptyContext();
    const walkingWater = ALL_CARDS.find((c) => c.id === 'bib-walking-water')!;
    const ctx180: AchievementContext = {
      ...emptyCtx,
      sessions: [
        {
          id: 's-180',
          origin: 'trilha',
          disciplineId: 'd-1',
          disciplineName: 'TI',
          disciplineTheme: 'sky',
          contentId: null,
          contentTitle: null,
          cycleNumber: 0,
          blockIndex: -1,
          startedAt: '2026-11-01T10:00:00Z',
          endedAt: '2026-11-01T13:00:00Z',
          plannedMinutes: 180,
          studiedMinutes: 180,
          status: 'completed',
          notes: '',
          createdAt: '2026-11-01T10:00:00Z',
          updatedAt: '2026-11-01T13:00:00Z',
          syncStatus: 'pending',
        },
      ],
    };

    const eval180 = evaluateCardAchievement(walkingWater, ctx180);
    expect(eval180.current).toBe(180);
    expect(eval180.unlocked).toBe(true);

    // Uma vez registrada no mapa de desbloqueio, a carta permanece desbloqueada
    const evaluatedWithMap = evaluateAllCards(emptyCtx, {
      'bib-walking-water': '2026-11-01T13:00:00Z',
    });
    const preserved = evaluatedWithMap.find((i) => i.card.id === 'bib-walking-water')!;
    expect(preserved.evaluation.unlocked).toBe(true);
    expect(preserved.unlockedAt).toBe('2026-11-01T13:00:00Z');
  });

  it('mantém cartas avançadas bloqueadas com progresso inicial e desbloqueia quando conquistas são atingidas', () => {
    const emptyCtx = makeEmptyContext();
    const initialEval = evaluateAllCards(emptyCtx, {});

    const moses = initialEval.find((i) => i.card.id === 'bib-moses');
    const storm = initialEval.find((i) => i.card.id === 'bib-storm-galilee');
    expect(moses?.evaluation.unlocked).toBe(true);
    expect(storm?.evaluation.unlocked).toBe(false);
    expect(storm?.evaluation.current).toBe(0);
    expect(storm?.evaluation.target).toBe(3);

    const sessions: SessionRecord[] = [1, 2, 3].map((n) => ({
      id: `s-${n}`,
      origin: 'ciclo',
      disciplineId: 'd-1',
      disciplineName: 'Direito',
      disciplineTheme: 'sky',
      contentId: null,
      contentTitle: null,
      cycleNumber: 1,
      blockIndex: n - 1,
      startedAt: `2026-11-0${n}T10:00:00Z`,
      endedAt: `2026-11-0${n}T11:00:00Z`,
      plannedMinutes: 60,
      studiedMinutes: 60,
      status: 'completed',
      notes: '',
      createdAt: `2026-11-0${n}T10:00:00Z`,
      updatedAt: `2026-11-0${n}T11:00:00Z`,
      syncStatus: 'pending',
    }));

    const richCtx: AchievementContext = {
      ...emptyCtx,
      sessions,
      disciplines: [
        { id: 'd-1', levels: [] } as unknown as Discipline,
        { id: 'd-2', levels: [] } as unknown as Discipline,
      ],
      errors: [{ priority: 'superado', reviewHistory: [] } as unknown as ErrorRecord],
    };

    const stormCard = ALL_CARDS.find((c) => c.id === 'bib-storm-galilee')!;
    const danielCard = ALL_CARDS.find((c) => c.id === 'bib-daniel-lions')!;
    const noahCard = ALL_CARDS.find((c) => c.id === 'bib-noah-ark')!;

    expect(evaluateCardAchievement(stormCard, richCtx).unlocked).toBe(true);
    expect(evaluateCardAchievement(danielCard, richCtx).unlocked).toBe(true);
    expect(evaluateCardAchievement(noahCard, richCtx).unlocked).toBe(true);
  });

  it('ignora blocos pulados (0 min) na contagem de dias ativos das cartas', () => {
    const emptyCtx = makeEmptyContext();
    const skippedSession: SessionRecord = {
      id: 's-skip',
      origin: 'ciclo',
      disciplineId: 'd-1',
      disciplineName: 'Direito',
      disciplineTheme: 'sky',
      contentId: null,
      contentTitle: null,
      cycleNumber: 1,
      blockIndex: 0,
      startedAt: '2026-11-10T10:00:00Z',
      endedAt: '2026-11-10T10:00:00Z',
      plannedMinutes: 50,
      studiedMinutes: 0,
      status: 'skipped',
      notes: 'Bloco pulado',
      createdAt: '2026-11-10T10:00:00Z',
      updatedAt: '2026-11-10T10:00:00Z',
      syncStatus: 'pending',
    };
    const realSession: SessionRecord = {
      ...skippedSession,
      id: 's-real',
      studiedMinutes: 45,
      status: 'completed',
      startedAt: '2026-11-11T10:00:00Z',
      endedAt: '2026-11-11T10:45:00Z',
    };

    expect(
      getActiveStudyDaysCount({ ...emptyCtx, sessions: [skippedSession, realSession] }),
    ).toBe(1);
  });
});
