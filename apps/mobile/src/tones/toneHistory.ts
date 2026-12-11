import AsyncStorage from '@react-native-async-storage/async-storage';
import { TONES, type Tone, type ToneSummary } from '@hanyu/domain';

/**
 * Histórico del entrenador de tonos, en el dispositivo: los aciertos por tono de
 * cada ronda, para decir cómo va cada tono a la larga y no sólo en una ronda.
 */

const KEY = 'hanyu.tones.history.v1';
/** Rondas que se guardan: el acierto es el de las últimas. */
export const MAX_ROUNDS = 100;

/** «En tus 12 rondas», o «en tus últimas 100 rondas» cuando ya hay más de las que se guardan. */
export function roundsText(rounds: number, preposition: 'En' | 'en'): string {
  if (rounds === 1) return `${preposition} tu ronda`;
  return `${preposition} tus ${rounds >= MAX_ROUNDS ? 'últimas ' : ''}${rounds} rondas`;
}

export interface ToneRound {
  at: string;
  byTone: ToneSummary['byTone'];
}

export interface ToneHistory {
  rounds: number;
  /** Porcentaje de aciertos por tono (0–100), sólo de los tonos que han salido. */
  rate: Partial<Record<Tone, number>>;
}

/** Al salir de la cuenta (o entrar otra persona) el histórico deja de ser suyo y se borra. */
export async function clearToneHistory(): Promise<void> {
  await AsyncStorage.removeItem(KEY).catch(() => undefined);
}

export async function loadToneRounds(): Promise<ToneRound[]> {
  try {
    const parsed = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]');
    return Array.isArray(parsed) ? (parsed as ToneRound[]) : [];
  } catch {
    return [];
  }
}

/** Guarda la ronda y devuelve el histórico con ella incluida. */
export async function recordToneRound(
  byTone: ToneSummary['byTone'],
  now: Date = new Date(),
): Promise<ToneHistory> {
  const rounds = [...(await loadToneRounds()), { at: now.toISOString(), byTone }].slice(-MAX_ROUNDS);
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(rounds));
  } catch {
    // Sin histórico no se pierde la ronda: el resumen de la ronda sigue ahí.
  }
  return toneHistory(rounds);
}

export function toneHistory(rounds: readonly ToneRound[]): ToneHistory {
  const rate: Partial<Record<Tone, number>> = {};
  for (const tone of TONES) {
    let right = 0;
    let total = 0;
    for (const round of rounds) {
      right += round.byTone?.[tone]?.right ?? 0;
      total += round.byTone?.[tone]?.total ?? 0;
    }
    if (total > 0) rate[tone] = Math.floor((right / total) * 100);
  }
  return { rounds: rounds.length, rate };
}
