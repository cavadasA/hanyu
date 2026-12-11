import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';
import StudyPlanScreen from './StudyPlanScreen';
import { BASE_SETTINGS, mocks, resetMocks } from '../settings/settingsTestSupport';

jest.mock('../lib/data', () => require('../settings/settingsTestSupport').dataModule);
jest.mock('expo-router', () => require('../settings/settingsTestSupport').routerModule);
jest.mock('../offline/OfflineReviewProvider', () => require('../settings/settingsTestSupport').offlineModule);
jest.mock('../theme/ThemeProvider', () => require('../settings/settingsTestSupport').themeModule);
jest.mock('../reminders/reminders', () => require('../settings/settingsTestSupport').remindersModule);

const TODAY = new Date(2026, 11, 11);
const EXAM = { ...BASE_SETTINGS, goal: 'exam', exam_level: 3 };

type AlertButton = { text?: string; onPress?: () => void };
let alerts: { title: string; message?: string; buttons: AlertButton[] }[];

async function renderPlan() {
  await act(async () => {
    await render(<StudyPlanScreen today={TODAY} />);
  });
}

async function pressAlert(label: string) {
  const button = alerts[alerts.length - 1].buttons.find((entry) => entry.text === label);
  await act(async () => {
    button?.onPress?.();
  });
}

describe('StudyPlanScreen', () => {
  beforeEach(() => {
    resetMocks();
    alerts = [];
    jest.spyOn(Alert, 'alert').mockImplementation((title, message, buttons) => {
      alerts.push({ title, message, buttons: (buttons ?? []) as AlertButton[] });
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Nivel de estudio', () => {
    // Plan 16: sólo los niveles con contenido.
    it('ofrece HSK 1, 2 y 3', async () => {
      await renderPlan();
      expect(screen.getByText('Nivel de estudio')).toBeTruthy();
      expect(screen.getByRole('button', { name: '1' })).toBeTruthy();
      expect(screen.getByRole('button', { name: '3' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: '4' })).toBeNull();
    });

    it('subir de nivel pide confirmación, explica los mazos y lo guarda con su mazo', async () => {
      mocks.setCurrentLevel.mockResolvedValue(undefined);
      await renderPlan();
      await fireEvent.press(screen.getByRole('button', { name: '3' }));

      expect(mocks.setCurrentLevel).not.toHaveBeenCalled();
      expect(alerts[0].title).toBe('¿Pasar a HSK 3?');
      expect(alerts[0].message).toContain('Si no tienes el mazo de HSK 3, se añade');
      expect(alerts[0].message).toContain('tus otros mazos siguen activos');

      await pressAlert('Cambiar a HSK 3');
      expect(mocks.setCurrentLevel).toHaveBeenCalledWith(3);
    });

    it('bajar de nivel avisa de que no se borra nada, y «Cancelar» no cambia nada', async () => {
      await renderPlan();
      await fireEvent.press(screen.getByRole('button', { name: '1' }));

      expect(alerts[0].title).toBe('¿Volver a HSK 1?');
      expect(alerts[0].message).toContain('No se borra nada');
      await pressAlert('Cancelar');
      expect(mocks.setCurrentLevel).not.toHaveBeenCalled();
    });
  });

  // «Objetivo» y «Examen objetivo» uno debajo del otro se confundían.
  describe('Meta', () => {
    it('se llama «Meta» y, para aprender, no enseña el examen', async () => {
      await renderPlan();
      expect(screen.getByText('Meta')).toBeTruthy();
      expect(screen.queryByText('Objetivo')).toBeNull();
      expect(screen.getByRole('button', { name: 'Aprender a mi ritmo' })).toBeTruthy();
      expect(screen.queryByText('Examen objetivo')).toBeNull();
      expect(screen.queryByText('Fecha del examen')).toBeNull();
    });

    it('pasar a examen guarda la meta con el nivel actual y enseña el examen', async () => {
      mocks.updateSettings.mockResolvedValue({ ...BASE_SETTINGS, goal: 'exam', exam_level: 2 });
      await renderPlan();
      await fireEvent.press(screen.getByRole('button', { name: 'Aprobar un examen' }));

      expect(mocks.updateSettings).toHaveBeenCalledWith({ goal: 'exam', exam_level: 2 });
      expect(screen.getByText('Examen objetivo')).toBeTruthy();
      expect(screen.getByText('Fecha del examen')).toBeTruthy();
    });

    it('con examen, elegir el nivel del examen lo guarda', async () => {
      mocks.getSettings.mockResolvedValue(EXAM);
      mocks.updateSettings.mockResolvedValue({ ...EXAM, exam_level: 1 });
      await renderPlan();
      await fireEvent.press(screen.getByRole('button', { name: 'HSK 1' }));
      expect(mocks.updateSettings).toHaveBeenCalledWith({ exam_level: 1 });
    });

    it('volver a aprender con fecha pide confirmación y quita el examen', async () => {
      mocks.getSettings.mockResolvedValue({ ...EXAM, exam_date: '2026-12-19' });
      mocks.updateSettings.mockResolvedValue({ ...BASE_SETTINGS });
      await renderPlan();
      await fireEvent.press(screen.getByRole('button', { name: 'Aprender a mi ritmo' }));

      expect(mocks.updateSettings).not.toHaveBeenCalled();
      expect(alerts[0].title).toBe('¿Dejar de preparar el examen?');
      expect(alerts[0].message).toContain('19 de diciembre de 2026');
      await pressAlert('Dejar el examen');
      expect(mocks.updateSettings).toHaveBeenCalledWith({ goal: 'learn', exam_level: null, exam_date: null });
    });

    it('volver a aprender sin fecha no pregunta', async () => {
      mocks.getSettings.mockResolvedValue(EXAM);
      mocks.updateSettings.mockResolvedValue({ ...BASE_SETTINGS });
      await renderPlan();
      await fireEvent.press(screen.getByRole('button', { name: 'Aprender a mi ritmo' }));
      expect(alerts).toHaveLength(0);
      expect(mocks.updateSettings).toHaveBeenCalledWith({ goal: 'learn', exam_level: null, exam_date: null });
    });
  });

  // La misma fecha se ponía con un calendario en el onboarding y tecleando AAAA-MM-DD aquí.
  describe('Fecha del examen', () => {
    it('sin fecha lo dice, y no hay que teclear AAAA-MM-DD', async () => {
      mocks.getSettings.mockResolvedValue(EXAM);
      await renderPlan();
      expect(screen.getByText('Sin fecha')).toBeTruthy();
      expect(screen.queryByText('AAAA-MM-DD')).toBeNull();
      expect(screen.queryByLabelText('19 de diciembre de 2026')).toBeNull();
    });

    it('se elige en el calendario y se guarda al tocar el día', async () => {
      mocks.getSettings.mockResolvedValue(EXAM);
      mocks.updateSettings.mockResolvedValue({ ...EXAM, exam_date: '2026-12-19' });
      await renderPlan();

      await fireEvent.press(screen.getByRole('button', { name: 'Elegir la fecha del examen' }));
      await fireEvent.press(screen.getByLabelText('19 de diciembre de 2026'));

      expect(mocks.updateSettings).toHaveBeenCalledWith({ exam_date: '2026-12-19' });
      expect(screen.getByText('19 de diciembre de 2026')).toBeTruthy();
      expect(screen.queryByLabelText('Mes siguiente')).toBeNull();
    });

    it('«Quitar la fecha» deja el examen sin fecha', async () => {
      mocks.getSettings.mockResolvedValue({ ...EXAM, exam_date: '2026-12-19' });
      mocks.updateSettings.mockResolvedValue({ ...EXAM, exam_date: null });
      await renderPlan();
      await fireEvent.press(screen.getByRole('button', { name: 'Quitar la fecha' }));
      expect(mocks.updateSettings).toHaveBeenCalledWith({ exam_date: null });
      expect(screen.getByText('Sin fecha')).toBeTruthy();
    });
  });

  describe('Recordatorio diario', () => {
    it('enseña «Desactivado» y abre el mismo editor que Ajustes', async () => {
      await renderPlan();
      expect(screen.getByText('Desactivado')).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: 'Recordatorio diario' }));
      expect(mocks.push).toHaveBeenLastCalledWith('/you/settings');
    });

    it('activado, enseña la hora guardada', async () => {
      mocks.loadReminderPrefs.mockResolvedValue({ enabled: true, time: '21:30' });
      await renderPlan();
      expect(screen.getByText('21:30')).toBeTruthy();
    });
  });

  it('si guardar falla, lo dice y deshace el cambio', async () => {
    mocks.updateSettings.mockRejectedValue({ message: 'Failed to save settings' });
    await renderPlan();
    await fireEvent.press(screen.getByRole('button', { name: 'Aprobar un examen' }));
    expect(screen.getByText('Failed to save settings')).toBeTruthy();
    expect(screen.queryByText('Examen objetivo')).toBeNull();
  });
});
