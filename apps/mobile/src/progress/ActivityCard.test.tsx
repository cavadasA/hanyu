import { act, render, screen, waitFor } from '@testing-library/react-native';
import { ActivityCard, statsDate } from './ActivityCard';

const mockGetDashboard = jest.fn();

jest.mock('../lib/data', () => ({
  getData: () => ({ stats: { getDashboard: () => mockGetDashboard() } }),
}));

jest.mock('expo-router', () => {
  const React = jest.requireActual('react');
  return { useFocusEffect: (callback: () => void) => React.useEffect(callback, [callback]) };
});

// Jueves 10 de diciembre de 2026, por la tarde.
const NOW = new Date(2026, 11, 10, 18, 30);

async function renderCard() {
  await act(async () => {
    render(<ActivityCard now={NOW} />);
  });
}

describe('ActivityCard', () => {
  beforeEach(() => mockGetDashboard.mockReset());

  it('cuenta los días en UTC, como los guarda el servidor', () => {
    // En España ya es 6 de enero (00:59 o 01:59), pero el servidor aún apunta en el 5.
    expect(statsDate(new Date(Date.UTC(2026, 0, 5, 23, 59)))).toBe('2026-01-05');
  });

  it('enseña las 12 semanas, los días con estudio y la semana frente a la anterior', async () => {
    mockGetDashboard.mockResolvedValue({
      heatmap: [
        { date: '2026-12-08', activity: 12 },
        { date: '2026-12-10', activity: 30 },
        { date: '2026-12-01', activity: 5 },
      ],
    });
    await renderCard();

    await waitFor(() => expect(screen.getByText('Constancia')).toBeTruthy());
    expect(screen.getByText('3 días con estudio en las últimas 12 semanas')).toBeTruthy();
    expect(
      screen.getByText('Esta semana: 2 días de estudio y 42 actividades. La anterior: 1 día y 5.'),
    ).toBeTruthy();
    expect(screen.getByTestId('activity-2026-12-10')).toBeTruthy();
    expect(screen.getByTestId('activity-2026-09-21')).toBeTruthy();
  });

  it('sin semana anterior no compara', async () => {
    mockGetDashboard.mockResolvedValue({ heatmap: [{ date: '2026-12-10', activity: 1 }] });
    await renderCard();
    await waitFor(() =>
      expect(screen.getByText('Esta semana: 1 día de estudio y 1 actividad.')).toBeTruthy(),
    );
  });

  it('si no se puede cargar, no ocupa sitio', async () => {
    mockGetDashboard.mockRejectedValue(new Error('offline'));
    await renderCard();
    expect(screen.queryByText('Constancia')).toBeNull();
  });
});
