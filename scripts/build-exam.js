// Construye las formas del simulacro (Plan 12) y emite server/db/seeds/exam-forms.json,
// que build-supabase-seed vuelca en la tabla exam_form. Por cada forma:
//   - valida sus grupos con validateExamForm (estructura, vocabulario, bancos, 书写);
//   - valida el manifiesto de sus imágenes (content/images/exam/hsk<n>/<forma>/);
//   - exige su audio en media-index.json y construye la línea de tiempo de 听力;
//   - dibuja los caracteres incompletos de 书写 1.
// Entre formas, ninguna pregunta puede repetirse. Con cualquier issue, la build falla:
// una parte sin contenido no se sirve a medias.
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateExamForm } from '../packages/domain/src/exam/validate.ts';
import { buildListeningTimeline } from '../packages/domain/src/exam/timeline.ts';
import { incompleteCharacterSvg } from '../packages/domain/src/exam/components.ts';
import { validateImageManifest } from '../packages/domain/src/media/manifest.ts';
import { loadDictionary } from './build-readings.js';
import { examAudioExpectations, examOwner } from './lib/exam-audio.js';
import {
  examDir as defaultExamDir,
  listExamForms,
  listExamLevels,
  loadExamForm,
  loadExamInstructions,
  loadExamStructure,
  seedDir,
} from './lib/exam.js';
import { fileSha256, storagePathFor } from './lib/media.js';

const rootDir = dirname(dirname(fileURLToPath(import.meta.url)));
export const defaultImagesDir = join(rootDir, 'content', 'images');
export const defaultOutFile = join(seedDir, 'exam-forms.json');

const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
const joinZh = lines => lines.map(line => line.zh).join('/');

/**
 * Una firma por pregunta: lo que se oye o se lee, sin las opciones, con el tipo de parte.
 * Sin nivel: la misma pregunta tampoco se repite entre el simulacro de un nivel y el de otro.
 */
export function questionSignatures(group) {
  const tag = group.kind;
  return group.items.map(item => {
    switch (group.kind) {
      case 'image_triple': return `${tag}|${joinZh(item.audio)}`;
      case 'image_match': return `${tag}|${item.audio ? joinZh(item.audio) : item.text.zh}`;
      case 'audio_choice':
        return `${tag}|${joinZh([...(item.audio ?? group.audio ?? []), ...(item.question ? [item.question] : [])])}`;
      case 'bank_match':
      case 'bank_fill': return `${tag}|${item.text.zh}`;
      case 'passage_choice': return `${tag}|${(item.passage ?? group.passage).zh}/${item.question.zh}`;
      case 'component': return `${tag}|${item.word.zh}#${item.target_index}`;
      case 'handwrite': return `${tag}|${item.sentence.zh}`;
      case 'sentence': return `${tag}|${item.word.zh}`;
      default: throw new Error(`Tipo de parte desconocido en ${group.part}: ${group.kind}`);
    }
  });
}

/** SVG del carácter incompleto de cada pregunta de 书写 1 (y de su ejemplo): `<slug>:<índice>`. */
export function characterImages(form, decomposition) {
  const images = {};
  for (const group of form.groups.filter(entry => entry.kind === 'component')) {
    const entries = [
      ...(group.example ? [['example', group.example]] : []),
      ...group.items.map((item, index) => [String(index), item]),
    ];
    for (const [id, entry] of entries) {
      const target = Array.from(entry.word.zh)[entry.target_index];
      const data = decomposition[target];
      if (!data) throw new Error(`${group.slug}: sin datos de trazos para ${target}`);
      images[`${group.slug}:${id}`] = incompleteCharacterSvg(target, group.bank[entry.answer], data.strokes, data);
    }
  }
  return images;
}

function loadImageManifest(imagesDir, owner) {
  const dir = join(imagesDir, owner);
  const path = join(dir, 'manifest.json');
  return existsSync(path) ? { dir, manifest: readJson(path) } : { dir, manifest: { owner, images: [] } };
}

/** Caracteres de escritura (书写字) que una forma de nivel `level` puede pedir a mano. */
function loadHandwriting() {
  const characters = readJson(join(seedDir, 'hsk-characters.json'));
  return level => new Set(
    characters.filter(entry => entry.handwriting && entry.hsk_level <= level).map(entry => entry.hanzi),
  );
}

function loadMediaIndex() {
  const path = join(seedDir, 'media-index.json');
  return existsSync(path) ? readJson(path) : {};
}

export async function buildExam({
  examDir = defaultExamDir,
  levels = listExamLevels(examDir),
  imagesDir = defaultImagesDir,
  mediaIndex = loadMediaIndex(),
  structureFor = level => loadExamStructure(level, examDir),
  dictionary = loadDictionary(),
  handwritingFor = loadHandwriting(),
  decomposition = readJson(join(seedDir, 'hanzi-decomposition.json')),
} = {}) {
  const forms = [];
  const issues = [];
  const seen = new Map();

  for (const [level, code] of levels.flatMap(level => listExamForms(level, examDir).map(code => [level, code]))) {
    const report = issue => issues.push({ form: code, level, ...issue });
    const form = loadExamForm(level, code, examDir);
    const owner = examOwner(level, code);
    const structure = structureFor(level);

    const { dir, manifest } = loadImageManifest(imagesDir, owner);
    const fileSize = file => (existsSync(join(dir, file)) ? statSync(join(dir, file)).size : null);
    validateImageManifest(manifest, { fileSize }).forEach(report);

    validateExamForm(form, {
      dictionary,
      handwriting: handwritingFor(level),
      decomposition,
      structure,
      images: new Set(manifest.images.map(image => image.key)),
    }).forEach(report);

    for (const group of form.groups) {
      questionSignatures(group).forEach((signature, question_index) => {
        const first = seen.get(signature);
        if (first) report({ kind: 'question_repeated', group: group.slug, question_index, detail: first });
        else seen.set(signature, `${code}:${group.slug}`);
      });
    }

    const audio = mediaIndex[owner];
    const expected = examAudioExpectations(form, loadExamInstructions(level, examDir), structure).expectedKeys;
    const missing = expected.filter(key => !audio?.[key]);
    if (missing.length > 0) {
      report({ kind: 'audio_missing', detail: `${missing.length} clips de ${owner}` });
      continue;
    }

    let timeline;
    try {
      timeline = buildListeningTimeline(
        form.groups,
        structure,
        Object.fromEntries(expected.map(key => [key, audio[key].duration_ms])),
      );
    } catch (error) {
      report({ kind: 'timeline_invalid', detail: error.message });
      continue;
    }

    const images = Object.fromEntries(manifest.images
      .filter(image => fileSize(image.file) !== null)
      .map(image => [image.key, { path: storagePathFor(fileSha256(join(dir, image.file)), image.file) }]));

    forms.push({
      hsk_level: level,
      code,
      content: form,
      timeline,
      media: {
        audio: Object.fromEntries(expected.map(key => [key, audio[key]])),
        images,
        characters: characterImages(form, decomposition),
      },
    });
  }

  return { forms, issues };
}

if (process.argv[1] && process.argv[1].endsWith('build-exam.js')) {
  const { forms, issues } = await buildExam();
  for (const issue of issues) {
    const where = [`HSK ${issue.level}`, issue.form, issue.group, issue.question_index].filter(part => part !== undefined).join(' ');
    console.error(`${where}: ${issue.kind}${issue.key ? ` (${issue.key})` : ''}${issue.detail ? ` — ${issue.detail}` : ''}`);
  }
  if (issues.length > 0) {
    console.error(`\n${issues.length} problemas en el simulacro`);
    process.exit(1);
  }
  writeFileSync(defaultOutFile, `${JSON.stringify(forms)}\n`);
  console.log(`${forms.length} formas → ${defaultOutFile}`);
}
