import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { ReadingToken } from '@hanyu/data';
import { tokens } from '../theme/tokens';
import { ReadingSentence, type Sentence, type SentenceDisplay } from './ReadingSentence';
import { WordSheet, type ReadingSense } from './WordSheet';

export function ReadingText({
  sentences,
  display,
  readingId,
  activeSentenceIndex = null,
  onPlaySentence,
  onPlayOne,
  onSentenceRead,
  onSentenceLayout,
}: {
  sentences?: Sentence[];
  display?: Partial<SentenceDisplay>;
  readingId: string;
  activeSentenceIndex?: number | null;
  /** Reproduce desde esa frase hasta el final. */
  onPlaySentence?: (index: number) => void;
  /** Reproduce sólo esa frase. */
  onPlayOne?: (index: number) => void;
  onSentenceRead?: (index: number) => void;
  /** Dónde queda cada frase dentro del texto: para seguir con el scroll la que suena. */
  onSentenceLayout?: (index: number, y: number, height: number) => void;
}) {
  const [selected, setSelected] = useState<{ token: ReadingToken; sentence: Sentence } | null>(null);
  // La frase mantenida pulsada: enseña su traducción y sus acciones.
  const [chosenSentence, setChosenSentence] = useState<number | null>(null);
  const displaySentences = sentences ?? [];

  return (
    <View style={styles.container}>
      {displaySentences.map((sentence, index) => (
        <View
          key={`${sentence.zh}-${index}`}
          onLayout={event => onSentenceLayout?.(index, event.nativeEvent.layout.y, event.nativeEvent.layout.height)}
        >
        <ReadingSentence
          sentence={sentence}
          display={display}
          active={activeSentenceIndex === index}
          selected={chosenSentence === index}
          onLongPress={() => {
            onSentenceRead?.(index);
            setChosenSentence(current => (current === index ? null : index));
          }}
          onListen={() => onPlayOne?.(index)}
          onPlayFrom={() => {
            setChosenSentence(null);
            onPlaySentence?.(index);
          }}
          onCloseActions={() => setChosenSentence(null)}
          testID={`sentence-${index}`}
          onSelectToken={token => setSelected({ token, sentence })}
        />
        </View>
      ))}

      {/* La ficha va en una hoja sobre el texto: en línea aparecía al final de
          la lectura y quien tocaba una palabra de arriba no veía nada. */}
      {selected ? (
        <Modal
          visible
          transparent
          animationType="slide"
          testID="word-sheet-modal"
          onRequestClose={() => setSelected(null)}
        >
          <View style={styles.overlay}>
            <Pressable
              style={styles.backdrop}
              accessibilityRole="button"
              accessibilityLabel="Cerrar la ficha de la palabra"
              onPress={() => setSelected(null)}
            />
            <ScrollView style={styles.sheet} contentContainerStyle={styles.sheetContent}>
              <WordSheet
                key={selected.token.id}
                text={selected.token.text}
                word={selected.token.word}
                senses={(selected.token.senses ?? (selected.token.word ? [selected.token.word] : [])) as ReadingSense[]}
                sentence={{ text: selected.sentence.zh, tokens: selected.sentence.tokens }}
                readingId={readingId}
                onClose={() => setSelected(null)}
              />
            </ScrollView>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: tokens.spacing.sm,
  },
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
  },
  sheet: {
    maxHeight: '70%',
  },
  sheetContent: {
    padding: tokens.spacing.md,
    paddingBottom: tokens.spacing.xl,
  },
});
