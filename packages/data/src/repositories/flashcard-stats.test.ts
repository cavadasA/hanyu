import { describe, expect, it } from 'vitest';
import { getFlashcardStats } from './flashcards';

type Row = Record<string, unknown>;

/** Cliente mínimo: cada tabla devuelve sus filas filtradas por los `eq` encadenados. */
function statsClient(tables: Record<string, Row[]>) {
  const from = (table: string) => {
    const filters: Array<[string, unknown]> = [];
    let head = false;
    let count = false;
    const rows = () => (tables[table] ?? []).filter((row) =>
      filters.every(([key, value]) => !(key in row) || row[key] === value));
    const query: Record<string, any> = {
      select: (_columns: string, options?: { count?: string; head?: boolean }) => {
        head = Boolean(options?.head);
        count = Boolean(options?.count);
        return query;
      },
      eq: (key: string, value: unknown) => {
        filters.push([key, value]);
        return query;
      },
      maybeSingle: () => Promise.resolve({ data: rows()[0] ?? null, error: null }),
      then: (resolve: (value: unknown) => unknown) => {
        const data = rows();
        return Promise.resolve({
          data: head ? null : data,
          count: count ? data.length : null,
          error: null,
        }).then(resolve);
      },
    };
    return query;
  };

  return {
    auth: { getUser: () => Promise.resolve({ data: { user: { id: 'u1' } }, error: null }) },
    from,
  };
}

const state = (targetId: number, extra: Row = {}) => ({
  user_id: 'u1',
  target_kind: 'word',
  skill: 'recognition',
  target_id: targetId,
  fsrs_state: 'new',
  suspended: false,
  difficulty: 0,
  stability: 0,
  reps: 0,
  lapses: 0,
  learning_steps: 0,
  scheduled_days: 0,
  elapsed_days: 0,
  next_review_at: null,
  last_reviewed_at: null,
  ...extra,
});

describe('getFlashcardStats', () => {
  // Prueba integral multinivel: quien el diagnóstico ubica en HSK 3 tiene un mazo
  // de 506 tarjetas, y «Estado de las tarjetas» decía «nuevas 518» porque
  // contaba como nuevas las 18 palabras que dio por sabidas (suspendidas), 12 de
  // ellas de HSK 1 y 2 y sin tarjeta.
  it('no cuenta como nuevas las palabras suspendidas por el diagnóstico', async () => {
    const client = statsClient({
      user_settings: [{ user_id: 'u1', request_retention: 0.9 }],
      srs_cards: [{ user_id: 'u1', word_id: 1, words: { hsk_level: 3 } }, { user_id: 'u1', word_id: 2, words: { hsk_level: 3 } }],
      learner_skill_state: [
        state(1),
        state(2, { suspended: true }),
        state(3, { suspended: true }),
      ],
    });

    const stats = await getFlashcardStats(client as never);

    expect(stats.total).toBe(2);
    expect(stats.by_status).toEqual({ new: 1 });
  });
});
