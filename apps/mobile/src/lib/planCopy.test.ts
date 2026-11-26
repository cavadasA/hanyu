import { reasonToText, unavailableToText } from './planCopy';

describe('planCopy', () => {
  it('traduce una razón de refuerzo con su cantidad', () => {
    expect(reasonToText({ kind: 'reinforces_targets', count: 6 })).toBe(
      'Refuerza 6 palabras que estás aprendiendo',
    );
  });

  it('traduce un hueco de lecturas como información visible', () => {
    expect(unavailableToText('no_content', 'reading')).toBe(
      'Todavía no hay lecturas disponibles',
    );
  });

  // P7: sin lectura ideal el plan propone una con ayuda; sólo se queda sin
  // lectura cuando ya las has leído todas.
  it('dice que ya has leído todas cuando no queda ninguna lectura por proponer', () => {
    expect(unavailableToText('no_suitable_content', 'reading')).toBe(
      'Ya has leído todas las lecturas de tu nivel',
    );
  });

  it('no promete una selección manual de unidad ni pide una acción imposible', () => {
    expect(unavailableToText('unit_unavailable', 'new_items')).toBe(
      'No hay una unidad disponible para introducir palabras nuevas ahora',
    );
    expect(unavailableToText('no_exam_date', 'exam')).toBe(
      'Añade una fecha de examen en tu perfil para activar este formato',
    );
  });

  it('sin mazo indica dónde añadir uno en vez de dar el cupo por agotado', () => {
    expect(unavailableToText('no_deck', 'new_items')).toBe(
      'Añade un mazo en Biblioteca → Mazos para empezar',
    );
    expect(unavailableToText('no_new_words', 'new_items')).toBe(
      'No quedan palabras nuevas en tus mazos activos',
    );
  });

  it('explica la lectura con ayuda', () => {
    expect(reasonToText({ kind: 'with_help', ratio: 0.4 }))
      .toBe('Con el pinyin activado para ayudarte: conoces el 40 % de las palabras');
  });
});
