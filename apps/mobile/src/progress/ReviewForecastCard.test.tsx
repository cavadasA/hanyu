import { act, render, screen, waitFor } from '@testing-library/react-native';
import { ReviewForecastCard, forecastDayName } from './ReviewForecastCard';

const mockStats = jest.fn();

jest.mock('../lib/data', () => ({
  getData: () => ({ flashcards: { getFlashcardStats: () => mockStats() } }),
}));

jest.mock('expo-router', () => {
  const React = jest.requireActual('react');
  return {
    useFocusEffect: (callback: () => void | (() => void)) => {
      React.useEffect(callback, [callback]);
    },
  };
});

// 2026-12-11 es viernes.
const WEEK = ['2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'];

async function renderCard() {
  await act(async () => {
    render(<ReviewForecastCard />);
  });
}

describe('ReviewForecastCard', () => {
  beforeEach(() => mockStats.mockReset());

  it('enseña los repasos de cada día y el más cargado', async () => {
    mockStats.mockResolvedValue({ forecast: WEEK.map((date, i) => ({ date, count: [3, 1, 0, 9, 2, 0, 0][i] })) });
    await renderCard();

    await waitFor(() => expect(screen.getByText('15 repasos en los próximos 7 días si vas al día.')).toBeTruthy());
    expect(screen.getByLabelText('hoy: 3 repasos')).toBeTruthy();
    expect(screen.getByLabelText('mañana: 1 repaso')).toBeTruthy();
    expect(screen.getByLabelText('el lunes: 9 repasos')).toBeTruthy();
    expect(screen.getByText('El día más cargado: el lunes, con 9 repasos.')).toBeTruthy();
  });

  it('sin nada programado lo dice y no busca el día más cargado', async () => {
    mockStats.mockResolvedValue({ forecast: WEEK.map((date) => ({ date, count: 0 })) });
    await renderCard();

    await waitFor(() => expect(screen.getByText('No tienes repasos programados para los próximos 7 días.')).toBeTruthy());
    expect(screen.queryByText(/más cargado/)).toBeNull();
  });

  it('si no se puede cargar, no enseña nada', async () => {
    mockStats.mockRejectedValue(new Error('sin red'));
    await renderCard();
    expect(screen.queryByText('Repasos de la semana')).toBeNull();
  });

  it('nombra los días como se dicen', () => {
    expect(forecastDayName({ date: '2026-12-11', count: 0 }, 0)).toBe('hoy');
    expect(forecastDayName({ date: '2026-12-12', count: 0 }, 1)).toBe('mañana');
    expect(forecastDayName({ date: '2026-12-16', count: 0 }, 5)).toBe('el miércoles');
  });
});
