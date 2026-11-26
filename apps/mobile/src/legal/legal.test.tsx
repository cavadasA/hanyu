import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen } from '@testing-library/react-native';
import { LEGAL_TEXTS } from './texts';
import { LegalScreen } from './LegalScreen';

const docs = join(__dirname, '..', '..', '..', '..', 'docs', 'legal');

// La fuente de los textos legales es docs/legal/*.md; la app lleva una copia
// que tiene que coincidir. Si cambias uno, cambia el otro.
describe('textos legales', () => {
  it.each(['privacidad', 'terminos'] as const)('%s coincide con docs/legal', (doc) => {
    expect(LEGAL_TEXTS[doc]).toBe(readFileSync(join(docs, `${doc}.md`), 'utf8'));
  });

  it.each(['privacidad', 'terminos'] as const)('%s lleva marcadores y la nota de revisión, sin datos reales', (doc) => {
    expect(LEGAL_TEXTS[doc]).toContain('[RESPONSABLE]');
    expect(LEGAL_TEXTS[doc]).toContain('[CORREO DE CONTACTO]');
    expect(LEGAL_TEXTS[doc]).toContain('debe revisarlo un profesional antes de publicar');
    expect(LEGAL_TEXTS[doc]).not.toMatch(/@(?!ejemplo)[a-z0-9-]+\.[a-z]/i);
  });

  it('LegalScreen pinta títulos, viñetas y párrafos', async () => {
    await render(<LegalScreen doc="privacidad" />);

    expect(screen.getByText('Política de privacidad')).toBeTruthy();
    expect(screen.getByText('Quién trata tus datos')).toBeTruthy();
    expect(screen.getByText(/No usamos publicidad/)).toBeTruthy();
  });
});
