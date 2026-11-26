import type { ExerciseAnswer, ExercisePrompt } from '@hanyu/data';

export interface ExerciseRendererProps<TPrompt extends ExercisePrompt = ExercisePrompt> {
  prompt: TPrompt;
  value: ExerciseAnswer;
  disabled: boolean;
  /** Tras «Comprobar»: el ejercicio enseña qué estaba bien y qué no. */
  revealed?: boolean;
  allowHints?: boolean;
  onChange(value: ExerciseAnswer): void;
  onHintUsed?(): void | Promise<void>;
}
