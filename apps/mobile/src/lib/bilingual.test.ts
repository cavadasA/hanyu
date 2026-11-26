import { bilingualLabel } from './bilingual';

describe('bilingualLabel', () => {
  it('une el título chino y el español', () => {
    expect(bilingualLabel('离合词', 'Verbos separables')).toBe('离合词 · Verbos separables');
  });

  it('sin título en español, deja sólo el chino', () => {
    expect(bilingualLabel('离合词', null)).toBe('离合词');
    expect(bilingualLabel('离合词', undefined)).toBe('离合词');
    expect(bilingualLabel('离合词', '  ')).toBe('离合词');
  });
});
