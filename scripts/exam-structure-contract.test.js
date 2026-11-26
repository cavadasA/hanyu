// Contrato de server/db/seeds/exam/hsk<n>/structure.json: la estructura de cada nivel
// con formato 3.0, transcrita de su muestra oficial (docs/hsk/hsk<n>-3.0-estructura.md).
// Todo lo que viene después (validadores, línea de tiempo de 听力, resultado, fases de la
// app) lee estos números; si un fichero se aparta de su muestra, falla aquí.
import { loadExamStructure, listExamLevels } from './lib/exam.js';

const ANSWER_KINDS = new Set(['image', 'text', 'bank', 'handwrite', 'sentence']);
const PART_KINDS = new Set([
  'image_triple', 'image_match', 'audio_choice', 'bank_match', 'bank_fill',
  'passage_choice', 'component', 'handwrite', 'sentence',
]);

// La portada de cada muestra: secciones, preguntas por parte y minutos.
const COVER = {
  1: {
    parts: { listening: [5, 5, 5, 5], reading: [5, 5, 5, 5] },
    minutes: { listening: 12, reading: 20 },
    answer_sheet: 3,
    total: 40,
    printed_pinyin: true,
    kinds: ['image_triple', 'audio_choice', 'image_match', 'audio_choice', 'image_match', 'bank_match', 'bank_fill', 'passage_choice'],
  },
  2: {
    parts: { listening: [5, 10, 10], reading: [5, 5, 10, 5], writing: [5, 5] },
    minutes: { listening: 17, reading: 25, writing: 10 },
    answer_sheet: 3,
    total: 60,
    printed_pinyin: true,
    kinds: ['image_triple', 'image_match', 'audio_choice', 'image_match', 'bank_fill', 'bank_match', 'passage_choice', 'component', 'handwrite'],
  },
  3: {
    parts: { listening: [10, 10, 10], reading: [10, 10, 10], writing: [5, 5] },
    minutes: { listening: 23, reading: 30, writing: 20 },
    answer_sheet: 5,
    total: 83,
    printed_pinyin: false,
    kinds: ['image_match', 'audio_choice', 'audio_choice', 'bank_match', 'bank_fill', 'passage_choice', 'handwrite', 'sentence'],
  },
};

describe('estructura del examen por nivel (formato 3.0)', () => {
  it('hay estructura para HSK 1, 2 y 3, y para ningún otro nivel sin su portada aquí', () => {
    expect(listExamLevels()).toEqual([1, 2, 3]);
  });

  describe.each([1, 2, 3])('HSK %i', (level) => {
    const exam = loadExamStructure(level);
    const cover = COVER[level];
    const allParts = exam.sections.flatMap((entry) => entry.parts);

    it('declara su nivel y el pinyin impreso de la muestra', () => {
      expect(exam.hsk_level).toBe(level);
      expect(exam.format_version).toBe('3.0');
      expect(exam.printed_pinyin).toBe(cover.printed_pinyin);
    });

    it('tiene las secciones y las partes de la portada', () => {
      expect(exam.sections.map((entry) => entry.code)).toEqual(Object.keys(cover.parts));
      for (const entry of exam.sections) {
        expect(entry.parts.map((part) => part.question_count)).toEqual(cover.parts[entry.code]);
        expect(entry.parts.map((part) => part.code)).toEqual(entry.parts.map((_, index) => String(index + 1)));
        expect(entry.minutes).toBe(cover.minutes[entry.code]);
      }
    });

    it('suma los minutos de la portada', () => {
      const minutes = exam.sections.reduce((count, entry) => count + entry.minutes, 0);
      expect(exam.answer_sheet_minutes).toBe(cover.answer_sheet);
      expect(minutes + exam.answer_sheet_minutes + exam.personal_info_minutes).toBe(exam.total_minutes);
      expect(exam.total_minutes).toBe(cover.total);
    });

    it('no publica escala oficial mientras CTI no la dé', () => {
      expect(exam.official_scale).toBeNull();
    });

    it('cada parte tiene un tipo conocido, el de la muestra', () => {
      expect(allParts.map((part) => part.kind)).toEqual(cover.kinds);
      for (const part of allParts) expect(PART_KINDS.has(part.kind)).toBe(true);
    });

    it('cada grupo tiene opciones de sobra para sus preguntas', () => {
      for (const part of allParts) {
        expect(part.group_shapes.length).toBeGreaterThan(0);
        for (const shape of part.group_shapes) {
          expect(shape.options - shape.example_uses).toBeGreaterThanOrEqual(shape.questions);
          if (shape.shared_stimulus) expect(['audio_choice', 'passage_choice']).toContain(part.kind);
        }
        const grouped = part.group_shapes.reduce((count, shape) => count + shape.questions, 0);
        expect(grouped).toBe(part.question_count);
      }
    });

    it('ninguna parte se responde con ✓/✗, y ninguna conserva our_type', () => {
      for (const part of allParts) {
        expect(ANSWER_KINDS.has(part.answer_kind)).toBe(true);
        expect(part).not.toHaveProperty('our_type');
      }
    });

    it('cada parte de 听力 declara cuántas veces suena, las pausas medidas y un tope de audio', () => {
      const listening = exam.sections.find((entry) => entry.code === 'listening');
      expect(listening.max_audio_ms).toBeGreaterThan(listening.measured_audio_ms);
      expect(listening.max_audio_ms - listening.measured_audio_ms).toBeLessThan(60_000);
      for (const part of listening.parts) {
        expect(part.plays).toBe(2);
        expect(part.pause_between_plays_ms).toBeGreaterThan(0);
        expect(part.pause_after_item_ms).toBeGreaterThan(part.pause_between_plays_ms);
        expect(part.instruction_ms).toBeGreaterThan(0);
      }
    });
  });
});
