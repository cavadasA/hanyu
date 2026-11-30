import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

/**
 * Cómo quiere leer cada persona: se guarda en el dispositivo y vale para todas
 * las lecturas. Antes cada lectura empezaba con el pinyin oculto y a 1×, y los
 * botones para cambiarlo ocupaban media pantalla encima del texto.
 */
export type PinyinMode = 'off' | 'new' | 'all';
export type TranslationMode = 'tap' | 'always';
export type ReaderRate = 0.5 | 0.75 | 1 | 1.25;

export interface ReaderSettings {
  /** «new»: pinyin sólo sobre las palabras que aún no conoces. */
  pinyin: PinyinMode;
  translation: TranslationMode;
  rate: ReaderRate;
  /** Multiplica el tamaño del chino: de 0.85 a 1.3. */
  textScale: number;
  /** Rojo para la palabra objetivo y ámbar para las que estás aprendiendo. */
  colorize: boolean;
}

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  pinyin: 'off',
  translation: 'tap',
  rate: 1,
  textScale: 1,
  colorize: true,
};

export const READER_RATES: ReaderRate[] = [0.5, 0.75, 1, 1.25];
export const TEXT_SCALES = [0.85, 1, 1.15, 1.3];

const KEY = 'hanyu.reader.settings.v1';

/** Lo guardado, saneado: un valor que no es válido vuelve a su valor por defecto. */
export function parseReaderSettings(raw: string | null): ReaderSettings {
  let stored: Partial<ReaderSettings> = {};
  try {
    stored = raw ? JSON.parse(raw) : {};
  } catch {
    stored = {};
  }
  const pick = <T,>(value: unknown, allowed: readonly T[], fallback: T): T =>
    allowed.includes(value as T) ? (value as T) : fallback;
  return {
    pinyin: pick(stored.pinyin, ['off', 'new', 'all'] as const, DEFAULT_READER_SETTINGS.pinyin),
    translation: pick(stored.translation, ['tap', 'always'] as const, DEFAULT_READER_SETTINGS.translation),
    rate: pick(stored.rate, READER_RATES, DEFAULT_READER_SETTINGS.rate),
    textScale: pick(stored.textScale, TEXT_SCALES, DEFAULT_READER_SETTINGS.textScale),
    colorize: typeof stored.colorize === 'boolean' ? stored.colorize : DEFAULT_READER_SETTINGS.colorize,
  };
}

export async function loadReaderSettings(): Promise<ReaderSettings> {
  try {
    return parseReaderSettings(await AsyncStorage.getItem(KEY));
  } catch {
    return DEFAULT_READER_SETTINGS;
  }
}

export async function saveReaderSettings(settings: ReaderSettings): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Sin almacenamiento, el ajuste dura lo que dure la pantalla.
  }
}

/** La velocidad en español: «0,75×». */
export function formatRate(rate: ReaderRate): string {
  return `${String(rate).replace('.', ',')}×`;
}

/** La velocidad siguiente, para el botón de la barra de audio (da la vuelta). */
export function nextRate(rate: ReaderRate): ReaderRate {
  const index = READER_RATES.indexOf(rate);
  return READER_RATES[(index + 1) % READER_RATES.length];
}

export function useReaderSettings(initial?: Partial<ReaderSettings>) {
  const [settings, setSettings] = useState<ReaderSettings>({ ...DEFAULT_READER_SETTINGS, ...initial });

  useEffect(() => {
    let active = true;
    void loadReaderSettings().then(stored => {
      // Lo que pide la ruta (p. ej. pinyin en una lectura con ayuda) manda sobre lo guardado.
      if (active) setSettings({ ...stored, ...initial });
    });
    return () => {
      active = false;
    };
    // `initial` sólo cuenta al abrir la lectura.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const update = useCallback((patch: Partial<ReaderSettings>) => {
    setSettings(current => {
      const next = { ...current, ...patch };
      void saveReaderSettings(next);
      return next;
    });
  }, []);

  return [settings, update] as const;
}
