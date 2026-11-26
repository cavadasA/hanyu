import { describe, expect, it } from 'vitest';
import { buildSeedSql, spanishTitle } from './build-supabase-seed.js';
import { loadCommunicativeTasks } from './build-communicative.js';
import { loadExercises } from './build-exercises.js';

describe('buildSeedSql', () => {
  const { sql, counts } = buildSeedSql();

  it('siembra qué caracteres pide escribir a mano el sílabo', () => {
    expect(sql).toContain('insert into public.hsk_characters (hanzi, hsk_level, handwriting)');
    expect(sql).toContain("('学', 1, true)");
    expect(sql).toContain("('饭', 1, false)");
    expect(sql).toContain(
      'on conflict (hanzi) do update set hsk_level = excluded.hsk_level, handwriting = excluded.handwriting',
    );
  });

  it('siembra las tareas comunicativas validadas', () => {
    expect(sql).toContain(
      'insert into public.communicative_task (slug, hsk_level, situation_es, mode, intent, required_markers, min_chars, max_chars, model_answer)',
    );
    expect(sql).toContain("('2-22-rechazar-una-invitacion', 2, ");
    expect(sql).toContain("array['rechazar la invitación', 'dar un motivo', 'proponer otro día']::text[]");
    expect(sql).toContain('on conflict (slug) do update set hsk_level = excluded.hsk_level');
    // Todas las del catálogo, de todos los niveles (24 de HSK 2 y las del Plan 19).
    expect(counts.communicative_tasks).toBe(loadCommunicativeTasks().length);
    expect(counts.communicative_tasks).toBeGreaterThanOrEqual(56);
  });

  it('builds seed SQL for words, grammar, and exercises', () => {
    const generated = { sql, counts };

    expect(generated.sql).toContain('insert into public.words');
    expect(generated.sql).toContain('insert into public.hsk_characters');
    expect(generated.sql).toContain('insert into public.grammar_points');
    expect(generated.sql).toContain('insert into public.grammar_prerequisite');
    expect(generated.sql).toContain('insert into public.generated_exercises');
    expect(generated.sql).toContain('target_word_id');
    expect(generated.sql).toContain('(select w.id from public.words w');
    expect(generated.sql).toContain('w.pinyin =');
    expect(generated.sql).toContain(
      "on conflict ((prompt->>'slug')) where source_model = 'seed' and nullif(prompt->>'slug', '') is not null do update set",
    );
    expect(generated.sql).not.toContain('on conflict do update set target_word_id = excluded.target_word_id');
    expect(generated.sql).toContain('insert into public.exam_structure');
    expect(generated.sql).toContain('target_words');
    expect(generated.sql).toContain('target_grammar');
    // Cada objetivo gramatical lleva su nivel, serializado como jsonb.
    expect(generated.sql).toMatch(/'\[\{"code":"6\.4\.2","level":2\}[^']*\]'::jsonb|'\[[^']*\{"code":"6\.4\.2","level":2\}\]'::jsonb/);
    expect(generated.sql).toContain('insert into public.content_teaches');

    expect(generated.counts.words).toBeGreaterThan(0);
    expect(generated.counts.characters).toBe(655);
    expect(generated.counts.grammar_points).toBeGreaterThan(0);
    expect(generated.counts.grammar_prerequisites).toBe(13);
    expect(generated.counts.generated_exercises).toBe(loadExercises().length);
    expect(generated.counts.generated_exercises).toBeGreaterThanOrEqual(143);
    expect(generated.counts.exam_structures).toBe(3);
    expect(generated.sql).toContain('introduce la causa');
  });

  it('inserta las columnas de sentido', () => {
    expect(sql).toContain(
      'insert into public.words (hanzi, traditional, pinyin, meaning_en, meaning_es, classifier, hsk_level, pos, frequency, sense_index, variants)',
    );
  });

  it('emite las dos lecturas de 还 con glosas distintas', () => {
    const hai = sql.match(/\('还', '還', 'hái', '([^']*)'/);
    const huan = sql.match(/\('还', '還', 'huán', '([^']*)'/);

    expect(hai).not.toBeNull();
    expect(huan).not.toBeNull();
    expect(hai[1]).not.toBe(huan[1]);
  });

  it('emite la jerarquía y los ítems de gramática oficial', () => {
    expect(sql).toContain(
      'insert into public.grammar_points (hsk_level, code, "group", category, detail, title, title_es, pattern, explanation, examples, items, order_idx, markers, common_errors, see_also)',
    );
    expect(sql).toContain('markers = excluded.markers, common_errors = excluded.common_errors, see_also = excluded.see_also');
    expect(sql).toContain("'2.2.1'");
    expect(sql).toContain("array['AA、A一A、A了A、ABAB']::text[]");
  });

  it('emite marcadores, errores típicos y see_also del contenido de gramática', () => {
    expect(sql).toContain("array['因为', '所以']::text[]");
    expect(sql).toContain('"wrong":"我有头疼。"');
    expect(sql).toContain(`'[{"hsk_level":1,"code":"3.1.1"}]'::jsonb`);
  });

  it('lleva el corpus completo', () => {
    expect(counts.words).toBe(1009);
  });

  it('siembra el audio por frase de cada lectura y ya no audio_url', () => {
    const columns = sql.split('insert into public.reading (')[1].split(')')[0];

    expect(columns).toContain('audio_kind, sentence_audio');
    expect(sql).toContain('sentence_audio = excluded.sentence_audio');
    expect(sql).not.toContain('audio_url');
  });

  // P5: título en español de gramática, unidades y lecturas.
  it('siembra title_es en gramática, unidades y lecturas', () => {
    for (const table of ['grammar_points', 'unit', 'reading']) {
      const columns = sql.split(`insert into public.${table} (`)[1].split(')')[0];
      expect(columns).toContain('title_es');
    }
    expect(sql).toContain("'Palabras de lugar'");
    expect(sql).toContain("'Viene la abuela'");
    expect(sql).toContain('title_es = excluded.title_es');
  });

  it('falla si un título no tiene traducción', () => {
    expect(() => spanishTitle({ 方位名词: 'Palabras de lugar' }, '时间副词', '2:2.7.3')).toThrow(/时间副词/);
    expect(spanishTitle({ 方位名词: 'Palabras de lugar' }, '方位名词', '1:2.1.1')).toBe('Palabras de lugar');
  });

  it('siembra las unidades y sus palabras', () => {
    expect(sql).toContain('insert into public.unit (');
    expect(sql).toContain('insert into public.unit_word (');
  });

  it('resuelve las palabras de la unidad por hanzi, no por índice de fichero', () => {
    expect(sql).toMatch(/insert into public\.unit_word[\s\S]*?select[\s\S]*?from public\.words/);
    expect(sql).toContain('m.sense_index');
    expect(sql).toContain('w.sense_index = m.sense_index');
  });
});
