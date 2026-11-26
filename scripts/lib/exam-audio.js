// Qué audio espera una forma del simulacro: un clip por entrada de la línea de tiempo de
// 听力 (instrucciones, ejemplos e ítems). Un clip de diálogo se compone de varios
// segmentos: cada línea con la voz de su speaker y silencios entre medias. El texto que
// se oye (zh y pinyin unidos por saltos de línea) da el source_hash del manifiesto.
import { sourceHash } from '../../packages/domain/src/media/manifest.ts';
import {
  groupStartClipKey,
  itemClipKey,
  listeningClipKeys,
  listeningParts,
  sharedAudio,
  sharedIntroClipKey,
  sharedTextClipKey,
} from '../../packages/domain/src/exam/timeline.ts';

export const EXAM_VOICES = {
  F: 'zh-CN-XiaoxiaoNeural',
  M: 'zh-CN-YunxiNeural',
  /** Tercera voz, de locutor, para instrucciones y avisos. */
  instruction: 'zh-CN-YunyangNeural',
};

/** Silencio entre dos turnos de un diálogo. */
export const LINE_GAP_MS = 400;

export function examOwner(level, code) {
  return `exam/hsk${level}/${code}`;
}

function lines(audio) {
  return audio.flatMap((line, index) => [
    ...(index > 0 ? [{ silence_ms: LINE_GAP_MS }] : []),
    { zh: line.zh, pinyin: line.pinyin, voice: EXAM_VOICES[line.speaker] },
  ]);
}

const spoken = text => [{ zh: text.zh, pinyin: text.pinyin, voice: EXAM_VOICES.instruction }];

function partSpec(structure, part) {
  const section = structure.sections.find(entry => entry.code === 'listening');
  return section.parts.find(entry => entry.code === part.slice(1));
}

/** Lo que suena de una pregunta (o del ejemplo) según el tipo de la parte. */
function stimulusOf(group, entry, structure) {
  if (group.kind === 'image_triple') return lines(entry.audio);
  if (group.kind === 'image_match') return lines(entry.stimulus ?? entry.audio);
  // audio_choice: el audio y, si la parte la separa, la pregunta tras su pausa.
  const audio = entry.audio ? lines(entry.audio) : [];
  if (!entry.question) return audio;
  const question = lines([entry.question]);
  return audio.length > 0
    ? [...audio, { silence_ms: partSpec(structure, group.part).question_gap_ms }, ...question]
    : question;
}

/** Un aviso de instructions.json que falta es un error: sin él, el clip no existiría. */
function instruction(instructions, part, key, index) {
  const entry = instructions.parts?.[part]?.[key];
  const text = index === undefined ? entry : entry?.[index];
  if (!text?.zh) throw new Error(`instructions.json: falta parts.${part}.${key}${index === undefined ? '' : `[${index}]`}`);
  return spoken(text);
}

/** Segmentos de cada clip de la forma, en el orden de la línea de tiempo. */
export function examClipSpecs(form, instructions, structure) {
  const byKey = new Map([
    ['opening', spoken(instructions.opening)],
    ['closing', spoken(instructions.closing)],
  ]);
  for (const part of listeningParts(structure)) {
    byKey.set(`${part}-instruction`, instruction(instructions, part, 'instruction'));
    byKey.set(`${part}-start`, instruction(instructions, part, 'start'));
    const groups = form.groups.filter(group => group.part === part);
    const exampleGroup = groups.find(group => group.example);
    if (exampleGroup) byKey.set(`${part}-example`, stimulusOf(exampleGroup, exampleGroup.example, structure));
    let question = 0;
    let shared = 0;
    groups.forEach((group, index) => {
      if (partSpec(structure, part).group_start && index > 0) {
        byKey.set(groupStartClipKey(part, index), instruction(instructions, part, 'group_starts', index - 1));
      }
      if (sharedAudio(group)) {
        byKey.set(sharedIntroClipKey(part, shared), instruction(instructions, part, 'shared', shared));
        byKey.set(sharedTextClipKey(part, shared), lines(group.audio));
        shared += 1;
      }
      for (const item of group.items) {
        byKey.set(itemClipKey(part, question), stimulusOf(group, item, structure));
        question += 1;
      }
    });
  }
  return listeningClipKeys(form.groups, structure).map(key => ({ key, segments: byKey.get(key) }));
}

/** El texto que se oye en un clip, para el hash y para la duración plausible. */
export function clipSource(segments) {
  const said = segments.filter(segment => segment.zh !== undefined);
  // HSK 3 no lleva pinyin: el hash sale solo del texto, sin un «undefined» de relleno.
  return { zh: said.map(segment => segment.zh).join('\n'), pinyin: said.map(segment => segment.pinyin ?? '').join('\n') };
}

export function examAudioExpectations(form, instructions, structure) {
  const specs = examClipSpecs(form, instructions, structure);
  return {
    expectedKeys: specs.map(spec => spec.key),
    textByKey: Object.fromEntries(specs.map(spec => [spec.key, clipSource(spec.segments).zh])),
    sourceHashByKey: Object.fromEntries(specs.map(spec => [spec.key, sourceHash(clipSource(spec.segments))])),
  };
}
