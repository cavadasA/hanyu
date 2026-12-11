import AsyncStorage from '@react-native-async-storage/async-storage';
import { loadToneRounds, recordToneRound, roundsText, toneHistory } from './toneHistory';

const empty = { right: 0, total: 0 };

describe('histórico de tonos', () => {
  it('pasadas las 100 rondas guardadas, dice que son las últimas', () => {
    expect(roundsText(1, 'En')).toBe('En tu ronda');
    expect(roundsText(12, 'en')).toBe('en tus 12 rondas');
    expect(roundsText(100, 'en')).toBe('en tus últimas 100 rondas');
  });

  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('acumula las rondas y calcula el porcentaje por tono, redondeando hacia abajo', async () => {
    await recordToneRound({ 1: { right: 2, total: 2 }, 2: empty, 3: { right: 1, total: 3 }, 4: empty });
    const history = await recordToneRound({ 1: empty, 2: { right: 1, total: 1 }, 3: { right: 2, total: 3 }, 4: empty });

    expect(history.rounds).toBe(2);
    expect(history.rate).toEqual({ 1: 100, 2: 100, 3: 50 });
    expect(await loadToneRounds()).toHaveLength(2);
  });

  it('un almacenamiento roto cuenta como vacío', async () => {
    await AsyncStorage.setItem('hanyu.tones.history.v1', 'no es json');
    expect(await loadToneRounds()).toEqual([]);
    expect(toneHistory([])).toEqual({ rounds: 0, rate: {} });
  });
});
