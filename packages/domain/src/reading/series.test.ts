import { describe, expect, it } from 'vitest';
import { validateCatalogShape, validateSeriesLevels, type SeriesDeclaration } from './series';

const tienda: SeriesDeclaration = {
  code: 'tienda',
  title: '小商店',
  topic: 'compras',
  characters: [{ name: '小林', role_es: 'estudiante' }],
  planned_episodes: 2,
  hsk_level: 2,
};

const trabajo: SeriesDeclaration = {
  code: 'oficina',
  title: '新工作',
  topic: 'trabajo',
  characters: [{ name: '王明', role_es: 'oficinista' }],
  planned_episodes: 2,
  hsk_level: 2,
};

function episode(series: string | null, series_index: number | null, topic: string, zh = '小林去商店。王明也去。') {
  return {
    slug: `${series ?? 'suelta'}-${series_index ?? 0}`,
    topic,
    series,
    series_index,
    hsk_level: 2,
    sentences: [{ zh, pinyin: '', es: '' }],
  };
}

const complete = [
  episode('tienda', 1, 'compras'),
  episode('tienda', 2, 'compras'),
  episode('oficina', 1, 'trabajo'),
  episode('oficina', 2, 'trabajo'),
];

const kinds = (issues: Array<{ kind: string }>) => issues.map(issue => issue.kind);

describe('validateCatalogShape', () => {
  it('un catálogo de dos series completas no tiene problemas', () => {
    expect(validateCatalogShape(complete, [tienda, trabajo], { topics: ['compras', 'trabajo'] })).toEqual([]);
  });

  it('series_gap: una serie con un episodio que falta lo nombra', () => {
    const series = [{ ...tienda, planned_episodes: 4 }];
    const readings = [1, 2, 4].map(index => episode('tienda', index, 'compras'));

    const issues = validateCatalogShape(readings, series, { topics: ['compras'] });

    expect(kinds(issues)).toEqual(['series_gap']);
    expect(issues[0].detail).toContain('3');
  });

  it('series_overfull: más episodios de los previstos', () => {
    const readings = [...complete, episode('tienda', 3, 'compras')];

    expect(kinds(validateCatalogShape(readings, [tienda, trabajo], { topics: ['compras', 'trabajo'] })))
      .toEqual(['series_overfull']);
  });

  it('series_unknown: una lectura de una serie no declarada', () => {
    const readings = [...complete, episode('playa', 1, 'compras')];

    expect(kinds(validateCatalogShape(readings, [tienda, trabajo], { topics: ['compras', 'trabajo'] })))
      .toEqual(['series_unknown']);
  });

  it('orphan_reading: toda lectura pertenece a una serie', () => {
    const readings = [...complete, episode(null, null, 'compras')];

    expect(kinds(validateCatalogShape(readings, [tienda, trabajo], { topics: ['compras', 'trabajo'] })))
      .toEqual(['orphan_reading']);
  });

  it('topic_mismatch: el tema de la lectura es el de su serie', () => {
    const readings = [episode('tienda', 1, 'salud'), ...complete.slice(1)];

    expect(kinds(validateCatalogShape(readings, [tienda, trabajo], { topics: ['compras', 'trabajo'] })))
      .toEqual(['topic_mismatch']);
  });

  it('topic_missing: un tema sin ninguna serie', () => {
    const readings = complete.filter(reading => reading.series === 'tienda');

    const issues = validateCatalogShape(readings, [tienda], { topics: ['compras', 'trabajo'] });

    expect(kinds(issues)).toEqual(['topic_missing']);
    expect(issues[0].detail).toBe('trabajo');
  });

  it('character_absent: un episodio sin ningún personaje de su serie', () => {
    const readings = [episode('tienda', 1, 'compras', '今天下雨。'), ...complete.slice(1)];

    const issues = validateCatalogShape(readings, [tienda, trabajo], { topics: ['compras', 'trabajo'] });

    expect(kinds(issues)).toEqual(['character_absent']);
    expect(issues[0].detail).toContain('tienda-1');
  });

  it('por defecto exige los nueve temas del maestro', () => {
    const issues = validateCatalogShape(complete, [tienda, trabajo]);

    expect(issues.filter(issue => issue.kind === 'topic_missing').map(issue => issue.detail)).toEqual([
      'vida diaria', 'estudio', 'eventos', 'lugares', 'salud', 'ocio', 'comunicación interpersonal',
    ]);
  });
});

describe('reparto de formatos', () => {
  const withFormat = (format: string, index: number) => ({
    ...episode('tienda', index, 'compras', '小林去商店。'),
    slug: `tienda-${format}-${index}`,
    format,
  });

  it('format_unbalanced si algún formato queda por debajo del 25 %', () => {
    const readings = [
      withFormat('dialogue', 1), withFormat('dialogue', 2), withFormat('dialogue', 3), withFormat('story', 4),
    ];

    const issues = validateCatalogShape(readings, [{ ...tienda, planned_episodes: 4 }], { topics: ['compras'] })
      .filter(issue => issue.kind === 'format_unbalanced');

    expect(issues).toEqual([{ kind: 'format_unbalanced', detail: 'short_text: 0 de 4 (0 %)' }]);
  });

  it('un reparto de al menos el 25 % por formato no da problemas', () => {
    const readings = [
      withFormat('dialogue', 1), withFormat('story', 2), withFormat('short_text', 3), withFormat('dialogue', 4),
    ];

    expect(validateCatalogShape(readings, [{ ...tienda, planned_episodes: 4 }], { topics: ['compras'] })
      .filter(issue => issue.kind === 'format_unbalanced')).toEqual([]);
  });
});

describe('validateSeriesLevels', () => {
  it('un catálogo en el que cada serie declara su nivel y sus lecturas lo comparten → []', () => {
    expect(validateSeriesLevels(complete, [tienda, trabajo], [1, 2, 3])).toEqual([]);
  });

  it('una serie sin hsk_level → series_level_missing: no se supone HSK 2', () => {
    const { hsk_level: _, ...sinNivel } = tienda;
    expect(validateSeriesLevels(complete, [sinNivel as SeriesDeclaration, trabajo], [1, 2, 3])).toContainEqual({
      kind: 'series_level_missing',
      detail: 'tienda',
    });
  });

  it('una serie de un nivel que no está en el sílabo → series_level_missing', () => {
    expect(validateSeriesLevels(complete, [{ ...tienda, hsk_level: 7 }, trabajo], [1, 2, 3])).toContainEqual({
      kind: 'series_level_missing',
      detail: 'tienda',
    });
  });

  it('una lectura de HSK 1 en una serie de HSK 2 → level_mismatch', () => {
    const readings = [{ ...episode('tienda', 1, 'compras'), hsk_level: 1 }];
    expect(validateSeriesLevels(readings, [tienda], [1, 2, 3])).toEqual([
      { kind: 'level_mismatch', detail: 'tienda-1: lectura HSK 1, serie HSK 2' },
    ]);
  });
});
