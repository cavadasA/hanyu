// 造句 (HSK 3, 书写 2): escribir una frase con una palabra dada. En el examen real la corrige
// un examinador y la muestra da solo «参考答案». El simulacro la corrige con esta regla, que
// es explícita y la misma en el servidor (exam_sentence_ok, migración 2026112710):
//   - la frase contiene la palabra;
//   - tiene al menos tres caracteres chinos más que ella;
//   - acaba en 。, ！ o ？;
//   - solo lleva caracteres chinos, cifras y puntuación china.
// Las comprobaciones se hacen sobre la frase sin espacios al principio ni al final.

export type ExamSentenceIssue = 'not_chinese' | 'word_missing' | 'too_short' | 'no_final_punctuation';

const HAN = /\p{Script=Han}/u;
const ALLOWED = /^[\p{Script=Han}0-9，。！？、：；“”‘’（）《》…—]*$/u;
const FINAL = /[。！？]$/u;
export const SENTENCE_EXTRA_CHARACTERS = 3;

const hanCount = (text: string) => Array.from(text).filter(char => HAN.test(char)).length;

export function examSentenceIssues(sentence: string, word: string): ExamSentenceIssue[] {
  const text = sentence.trim();
  const issues: ExamSentenceIssue[] = [];
  if (!ALLOWED.test(text)) issues.push('not_chinese');
  if (!text.includes(word)) issues.push('word_missing');
  if (hanCount(text) < hanCount(word) + SENTENCE_EXTRA_CHARACTERS) issues.push('too_short');
  if (!FINAL.test(text)) issues.push('no_final_punctuation');
  return issues;
}
