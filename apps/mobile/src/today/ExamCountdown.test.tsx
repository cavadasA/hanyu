import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ExamCountdown } from './ExamCountdown';

const mockGetSettings = jest.fn();

jest.mock('../lib/data', () => ({
  getData: () => ({ settings: { getSettings: () => mockGetSettings() } }),
}));

const NOW = new Date(2026, 11, 10, 9, 0);

async function renderCountdown() {
  await act(async () => {
    render(<ExamCountdown now={NOW} />);
  });
}

describe('ExamCountdown', () => {
  beforeEach(() => mockGetSettings.mockReset());

  it('con objetivo de examen, dice los días que quedan', async () => {
    mockGetSettings.mockResolvedValue({ goal: 'exam', exam_date: '2027-01-16', exam_level: 2 });
    await renderCountdown();
    expect(screen.getByText('Quedan 37 días para tu examen de HSK 2.')).toBeTruthy();
  });

  it('el día antes y el mismo día', async () => {
    mockGetSettings.mockResolvedValue({ goal: 'exam', exam_date: '2026-12-11', exam_level: 1 });
    await renderCountdown();
    expect(screen.getByText('Mañana es tu examen de HSK 1.')).toBeTruthy();
  });

  it('con onPress, es un botón que lleva al plan', async () => {
    mockGetSettings.mockResolvedValue({ goal: 'exam', exam_date: '2027-01-16', exam_level: 2 });
    const onPress = jest.fn();
    await act(async () => {
      render(<ExamCountdown now={NOW} onPress={onPress} />);
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Quedan 37 días para tu examen de HSK 2. Abrir el plan de estudio' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('sin onPress, es solo texto', async () => {
    mockGetSettings.mockResolvedValue({ goal: 'exam', exam_date: '2027-01-16', exam_level: 2 });
    await renderCountdown();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('si sólo aprende, o el examen ya pasó, no dice nada', async () => {
    mockGetSettings.mockResolvedValue({ goal: 'learn', exam_date: '2027-01-16', exam_level: 2 });
    await renderCountdown();
    expect(screen.queryByText(/examen/)).toBeNull();

    mockGetSettings.mockResolvedValue({ goal: 'exam', exam_date: '2026-12-01', exam_level: 2 });
    await renderCountdown();
    expect(screen.queryByText(/examen/)).toBeNull();
  });
});
