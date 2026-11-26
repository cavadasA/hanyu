import { entryRedirect } from './entry';

describe('entryRedirect', () => {
  it('una instalación nueva sin sesión ve la bienvenida, no «Hola de nuevo»', () => {
    expect(entryRedirect({ session: false, knownDevice: false, onboarded: null })).toBe('/welcome');
  });

  it('quien ya tuvo cuenta en el dispositivo vuelve a «Hola de nuevo»', () => {
    expect(entryRedirect({ session: false, knownDevice: true, onboarded: null })).toBe('/sign-in');
  });

  it('con sesión y sin onboarding, al onboarding', () => {
    expect(entryRedirect({ session: true, knownDevice: true, onboarded: false })).toBe('/onboarding');
  });

  it('con el onboarding hecho, o sin poder saberlo (sin red), deja pasar', () => {
    expect(entryRedirect({ session: true, knownDevice: true, onboarded: true })).toBeNull();
    expect(entryRedirect({ session: true, knownDevice: false, onboarded: null })).toBeNull();
  });
});
