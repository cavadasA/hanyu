import { beforeEach, describe, expect, it, vi } from 'vitest';

const settingsMock = vi.hoisted(() => ({
  getSettings: vi.fn(),
  updateSettings: vi.fn(),
}));
vi.mock('./settings', () => settingsMock);

import {
  acknowledgeLevelUp,
  addLevelDeck,
  getLevelMastery,
  getLevelOverview,
  promoteIfReady,
  resolveNewPerDay,
  setCurrentLevel,
} from './level';

type Mastery = {
  level: number;
  total_words: number;
  settled_words: number;
  introduced_words: number;
  total_grammar: number;
  seen_grammar: number;
};

function mastery(level: number, overrides: Partial<Mastery> = {}): Mastery {
  const totals: Record<number, [number, number]> = { 1: [300, 49], 2: [203, 59], 3: [506, 57] };
  const [words, grammar] = totals[level] ?? [0, 0];
  return { level, total_words: words, settled_words: 0, introduced_words: 0, total_grammar: grammar, seen_grammar: 0, ...overrides };
}

function clientWith(handlers: Record<string, (args: any) => { data: unknown; error: unknown }>) {
  const rpc = vi.fn((name: string, args?: unknown) => {
    const handler = handlers[name];
    return Promise.resolve(handler ? handler(args) : { data: null, error: { code: 'PGRST202', message: 'missing' } });
  });
  return { client: { rpc } as never, rpc };
}

const ready1 = mastery(1, { settled_words: 240, seen_grammar: 49, introduced_words: 280 });

beforeEach(() => {
  settingsMock.getSettings.mockReset();
  settingsMock.updateSettings.mockReset();
  settingsMock.updateSettings.mockResolvedValue({});
});

describe('getLevelMastery', () => {
  it('pide los niveles y normaliza los números', async () => {
    const { client, rpc } = clientWith({
      level_mastery: () => ({ data: [{ ...mastery(1), settled_words: '12' }], error: null }),
    });
    const result = await getLevelMastery([1], client);
    expect(rpc).toHaveBeenCalledWith('level_mastery', { p_levels: [1] });
    expect(result[0].settled_words).toBe(12);
  });

  it('con error lanza', async () => {
    const { client } = clientWith({ level_mastery: () => ({ data: null, error: { message: 'x' } }) });
    await expect(getLevelMastery([1], client)).rejects.toBeTruthy();
  });
});

describe('promoteIfReady', () => {
  it('sube y devuelve el nivel nuevo', async () => {
    const { client, rpc } = clientWith({
      promote_level: () => ({ data: [{ promoted: true, current_level: 2, deck_id: 'd2' }], error: null }),
    });
    const result = await promoteIfReady(1, [ready1, mastery(2)], client);
    expect(rpc).toHaveBeenCalledWith('promote_level', { p_from: 1 });
    expect(result).toEqual({ promoted: true, current_level: 2 });
  });

  it('no sube si el siguiente nivel no tiene palabras', async () => {
    const { client, rpc } = clientWith({});
    const ready3 = mastery(3, { settled_words: 506, seen_grammar: 57 });
    expect(await promoteIfReady(3, [ready3, mastery(4)], client)).toEqual({ promoted: false, current_level: 3 });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('si promote_level falla no sube y no lanza', async () => {
    const { client } = clientWith({ promote_level: () => ({ data: null, error: { message: 'x' } }) });
    expect(await promoteIfReady(1, [ready1, mastery(2)], client)).toEqual({ promoted: false, current_level: 1 });
  });

  it('si otra carga ya subió, se queda con el nivel de la base', async () => {
    const { client } = clientWith({
      promote_level: () => ({ data: [{ promoted: false, current_level: 2, deck_id: null }], error: null }),
    });
    expect(await promoteIfReady(1, [ready1, mastery(2)], client)).toEqual({ promoted: false, current_level: 2 });
  });
});

describe('resolveNewPerDay', () => {
  it('con examen de nivel superior y fecha devuelve el ritmo acelerado', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-27T10:00:00Z'));
    settingsMock.getSettings.mockResolvedValue({
      current_level: 2, goal: 'exam', exam_level: 3, exam_date: '2026-12-19', new_cards_per_day: 10,
    });
    const { client, rpc } = clientWith({
      level_mastery: () => ({
        data: [mastery(2, { introduced_words: 203 }), mastery(3, { introduced_words: 206 })],
        error: null,
      }),
    });
    expect(await resolveNewPerDay(client)).toBe(20);
    expect(rpc).toHaveBeenCalledWith('level_mastery', { p_levels: [2, 3] });
    vi.useRealTimers();
  });

  it('sin examen, null', async () => {
    settingsMock.getSettings.mockResolvedValue({ current_level: 1, goal: 'learn', exam_level: null, exam_date: null, new_cards_per_day: 10 });
    const { client, rpc } = clientWith({});
    expect(await resolveNewPerDay(client)).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('si algo falla, null', async () => {
    settingsMock.getSettings.mockRejectedValue(new Error('sin red'));
    const { client } = clientWith({});
    expect(await resolveNewPerDay(client)).toBeNull();
  });
});

describe('mazos y nivel', () => {
  it('addLevelDeck llama a add_level_deck', async () => {
    const { client, rpc } = clientWith({
      add_level_deck: () => ({ data: [{ deck_id: 'd2', created: true }], error: null }),
    });
    expect(await addLevelDeck(2, client)).toEqual({ deck_id: 'd2', created: true });
    expect(rpc).toHaveBeenCalledWith('add_level_deck', { p_level: 2 });
  });

  it('setCurrentLevel guarda el nivel, apaga el aviso y añade el mazo', async () => {
    const { client, rpc } = clientWith({
      add_level_deck: () => ({ data: [{ deck_id: 'd3', created: true }], error: null }),
    });
    await setCurrentLevel(3, client);
    expect(settingsMock.updateSettings).toHaveBeenCalledWith({ current_level: 3, level_up_pending: false }, client);
    expect(rpc).toHaveBeenCalledWith('add_level_deck', { p_level: 3 });
  });

  it('acknowledgeLevelUp apaga el aviso', async () => {
    const { client } = clientWith({});
    await acknowledgeLevelUp(client);
    expect(settingsMock.updateSettings).toHaveBeenCalledWith({ level_up_pending: false }, client);
  });
});

describe('getLevelOverview', () => {
  it('estado del nivel, mazo siguiente y preparación del examen', async () => {
    settingsMock.getSettings.mockResolvedValue({
      current_level: 1, goal: 'exam', exam_level: 3, exam_date: '2026-12-19', new_cards_per_day: 10,
    });
    const { client, rpc } = clientWith({
      level_mastery: () => ({
        data: [mastery(1, { settled_words: 120, seen_grammar: 20 }), mastery(2, { settled_words: 50 }), mastery(3)],
        error: null,
      }),
      study_deck_levels: () => ({ data: [{ hsk_level: 1 }], error: null }),
    });
    const overview = await getLevelOverview(client);
    expect(rpc).toHaveBeenCalledWith('level_mastery', { p_levels: [1, 2, 3] });
    expect(overview.current_level).toBe(1);
    expect(overview.mastery.settled_words).toBe(120);
    expect(overview.status).toMatchObject({ ready: false, words_needed: 120, grammar_needed: 29 });
    expect(overview.next_level).toBe(2);
    expect(overview.next_deck_added).toBe(false);
    expect(overview.exam).toMatchObject({ exam_level: 3, exam_date: '2026-12-19', settled_words: 170, total_words: 1009, percent: 16 }); // 170 de 1009 es el 16,8 %: hacia abajo.
  });

  it('en el último nivel con contenido no hay siguiente; sin examen no hay preparación', async () => {
    settingsMock.getSettings.mockResolvedValue({ current_level: 3, goal: 'learn', exam_level: null, exam_date: null, new_cards_per_day: 10 });
    const { client } = clientWith({
      level_mastery: () => ({ data: [mastery(1), mastery(2), mastery(3), mastery(4)], error: null }),
      study_deck_levels: () => ({ data: [{ hsk_level: 3 }], error: null }),
    });
    const overview = await getLevelOverview(client);
    expect(overview.next_level).toBeNull();
    expect(overview.next_deck_added).toBe(false);
    expect(overview.exam).toBeNull();
  });

  it('con el mazo siguiente ya añadido lo dice', async () => {
    settingsMock.getSettings.mockResolvedValue({ current_level: 1, goal: 'learn', exam_level: null, exam_date: null, new_cards_per_day: 10 });
    const { client } = clientWith({
      level_mastery: () => ({ data: [mastery(1), mastery(2)], error: null }),
      study_deck_levels: () => ({ data: [{ hsk_level: 1 }, { hsk_level: 2 }], error: null }),
    });
    expect((await getLevelOverview(client)).next_deck_added).toBe(true);
  });
});
