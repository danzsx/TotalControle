import { localDateKey } from '../stats';
import type { Discipline } from '../types';
import type { AchievementContext } from './types';

export function getAllContents(disciplines: Discipline[]) {
  return disciplines.flatMap((d) =>
    d.levels.flatMap((l) =>
      l.modules.flatMap((m) => m.contents.filter((c) => !c.deletedAt)),
    ),
  );
}

export function getTotalStudiedMinutes(ctx: AchievementContext): number {
  return ctx.sessions.reduce((acc, s) => acc + Math.max(0, s.studiedMinutes), 0);
}

export function getCompletedContentsCount(ctx: AchievementContext): number {
  return getAllContents(ctx.disciplines).filter((c) => c.status === 'concluido').length;
}

export function getTotalExercisesDone(ctx: AchievementContext): number {
  return getAllContents(ctx.disciplines).reduce((acc, c) => acc + c.exercisesDone, 0);
}

export function getTotalExercisesCorrect(ctx: AchievementContext): number {
  return getAllContents(ctx.disciplines).reduce((acc, c) => acc + c.exercisesCorrect, 0);
}

export function getOvercomeErrorsCount(ctx: AchievementContext): number {
  return ctx.errors.filter((e) => !e.deletedAt && e.priority === 'superado').length;
}

export function getActiveStudyDaysCount(ctx: AchievementContext): number {
  const days = new Set<string>();
  for (const s of ctx.sessions) {
    if (s.studiedMinutes > 0 && s.endedAt) {
      const dt = new Date(s.endedAt);
      if (!Number.isNaN(dt.getTime())) {
        days.add(localDateKey(dt));
      }
    }
  }
  return days.size;
}

export function getTotalReviewsCount(ctx: AchievementContext): number {
  const contentReviews = getAllContents(ctx.disciplines).reduce(
    (acc, c) => acc + c.reviewCount,
    0,
  );
  const errorReviews = ctx.errors
    .filter((e) => !e.deletedAt)
    .reduce((acc, e) => acc + e.reviewHistory.length, 0);
  return contentReviews + errorReviews;
}
