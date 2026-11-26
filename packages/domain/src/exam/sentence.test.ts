import { examSentenceIssues } from './sentence.ts';

describe('examSentenceIssues (造句, HSK 3 书写 2)', () => {
  it('una frase completa con la palabra no tiene issues', () => {
    expect(examSentenceIssues('我已经吃饱了。', '饱')).toEqual([]);
    expect(examSentenceIssues('  他们下个月结婚！ ', '结婚')).toEqual([]);
    expect(examSentenceIssues('你明天几点去爬山？', '爬')).toEqual([]);
  });

  it('sin la palabra → word_missing', () => {
    expect(examSentenceIssues('我很饿了。', '饱')).toEqual(['word_missing']);
  });

  it('menos de tres caracteres más que la palabra → too_short', () => {
    expect(examSentenceIssues('我饱了。', '饱')).toEqual(['too_short']);
    expect(examSentenceIssues('他们结婚了。', '结婚')).toEqual([]);
    expect(examSentenceIssues('他结婚了。', '结婚')).toEqual(['too_short']);
  });

  it('sin 。！？ al final → no_final_punctuation', () => {
    expect(examSentenceIssues('我已经吃饱了', '饱')).toEqual(['no_final_punctuation']);
    expect(examSentenceIssues('我已经吃饱了，', '饱')).toEqual(['no_final_punctuation']);
  });

  it('letras latinas o puntuación occidental → not_chinese; las cifras valen', () => {
    expect(examSentenceIssues('我已经吃bao了。', '吃')).toContain('not_chinese');
    expect(examSentenceIssues('我已经吃饱了.', '饱')).toEqual(['not_chinese', 'no_final_punctuation']);
    expect(examSentenceIssues('我8点已经吃饱了。', '饱')).toEqual([]);
  });

  it('vacía → todo lo que falta', () => {
    expect(examSentenceIssues('', '饱')).toEqual(['word_missing', 'too_short', 'no_final_punctuation']);
  });
});
