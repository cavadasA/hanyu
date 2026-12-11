import { act, fireEvent, render, screen } from '@testing-library/react-native';
import YouScreen from './YouScreen';
import { BASE_SETTINGS, mocks, resetMocks } from '../settings/settingsTestSupport';

jest.mock('../lib/data', () => require('../settings/settingsTestSupport').dataModule);
jest.mock('expo-router', () => require('../settings/settingsTestSupport').routerModule);
jest.mock('../offline/OfflineReviewProvider', () => require('../settings/settingsTestSupport').offlineModule);
jest.mock('../session/SessionProvider', () => require('../settings/settingsTestSupport').sessionModule);
jest.mock('../theme/ThemeProvider', () => require('../settings/settingsTestSupport').themeModule);

async function renderYou() {
  await act(async () => {
    await render(<YouScreen />);
  });
}

// Tú responde «¿cómo voy?» y «¿qué estoy preparando?». La configuración vive en
// Ajustes (⚙) y la de las tarjetas en Repasos.
describe('YouScreen', () => {
  beforeEach(resetMocks);

  it('el engranaje de la cabecera abre Ajustes', async () => {
    await renderYou();
    await fireEvent.press(screen.getByRole('button', { name: 'Ajustes' }));
    expect(mocks.push).toHaveBeenLastCalledWith('/you/settings');
  });

  it('la portada no es un panel de ajustes: ni tarjetas, ni tema, ni correo', async () => {
    await renderYou();
    expect(screen.queryByText(/Tarjetas nuevas al día/)).toBeNull();
    expect(screen.queryByText('Oscuro')).toBeNull();
    expect(screen.queryByText('learner@example.com')).toBeNull();
    expect(screen.queryByText('Eliminar cuenta')).toBeNull();
  });

  describe('Tu progreso', () => {
    it('muestra las palabras dominadas con el nivel y los aciertos', async () => {
      await renderYou();
      expect(screen.getByText('47')).toBeTruthy();
      expect(screen.getByText('palabras dominadas')).toBeTruthy();
      expect(screen.getByText('HSK 2 · 82% de aciertos')).toBeTruthy();
    });

    it('sin aciertos todavía, solo el nivel', async () => {
      mocks.getDashboard.mockResolvedValue({ cards: { by_status: { mastered: 12 } }, exercise_stats: { accuracy: null } });
      await renderYou();
      expect(screen.getByText('12')).toBeTruthy();
      expect(screen.getByText('HSK 2')).toBeTruthy();
    });

    it('si el resumen no carga, enseña un guion y el plan sigue ahí', async () => {
      mocks.getDashboard.mockRejectedValue(new Error('Network error'));
      await renderYou();
      expect(screen.getByText('—')).toBeTruthy();
      expect(screen.getByText('Estudias HSK 2')).toBeTruthy();
    });

    // P3 y UX-09: Progreso vive dentro de Tú y se llama igual que en Hoy.
    it('«Ver progreso» abre Progreso dentro de Tú', async () => {
      await renderYou();
      await fireEvent.press(screen.getByRole('button', { name: 'Ver progreso' }));
      expect(mocks.push).toHaveBeenLastCalledWith('/you/progress');
    });

    it('el primer día invita a ver el punto de partida', async () => {
      mocks.getDashboard.mockResolvedValue({ cards: { by_status: {} }, exercise_stats: { accuracy: null } });
      await renderYou();
      await fireEvent.press(screen.getByRole('button', { name: 'Ver tu punto de partida' }));
      expect(mocks.push).toHaveBeenLastCalledWith('/you/progress');
    });
  });

  describe('Plan de estudio', () => {
    it('para aprender: el nivel de estudio y «Aprender a mi ritmo»', async () => {
      await renderYou();
      expect(screen.getByText('Estudias HSK 2')).toBeTruthy();
      expect(screen.getByText('Aprender a mi ritmo')).toBeTruthy();
    });

    it('con examen: el nivel del examen y su fecha, en español', async () => {
      mocks.getSettings.mockResolvedValue({ ...BASE_SETTINGS, goal: 'exam', exam_level: 3, exam_date: '2026-12-19' });
      await renderYou();
      expect(screen.getByText('Estudias HSK 2')).toBeTruthy();
      expect(screen.getByText('Preparas el HSK 3 · 19 de diciembre de 2026')).toBeTruthy();
    });

    it('con examen sin fecha lo dice', async () => {
      mocks.getSettings.mockResolvedValue({ ...BASE_SETTINGS, goal: 'exam', exam_level: 3, exam_date: null });
      await renderYou();
      expect(screen.getByText('Preparas el HSK 3 · Sin fecha')).toBeTruthy();
    });

    it('«Editar plan» abre el plan de estudio', async () => {
      await renderYou();
      await fireEvent.press(screen.getByRole('button', { name: 'Editar plan' }));
      expect(mocks.push).toHaveBeenLastCalledWith('/you/plan');
    });
  });
});
