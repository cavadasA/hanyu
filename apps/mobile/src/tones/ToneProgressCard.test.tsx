import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ToneProgressCard, weakestTone } from './ToneProgressCard';
import { recordToneRound } from './toneHistory';

const mockPush = jest.fn();

jest.mock('expo-router', () => {
  const React = jest.requireActual('react');
  return {
    useFocusEffect: (callback: () => void | (() => void)) => {
      React.useEffect(callback, [callback]);
    },
    useRouter: () => ({ push: mockPush }),
  };
});

const empty = { right: 0, total: 0 };

async function renderCard() {
  await act(async () => {
    render(<ToneProgressCard />);
  });
}

describe('ToneProgressCard', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    mockPush.mockReset();
  });

  it('sin rondas invita a entrenar', async () => {
    await renderCard();
    await waitFor(() => expect(screen.getByText(/Aún no has entrenado el oído/)).toBeTruthy());
    await fireEvent.press(screen.getByText('Entrenar los tonos'));
    expect(mockPush).toHaveBeenCalledWith('/tones');
  });

  it('enseña el acierto acumulado por tono y el que más cuesta', async () => {
    await recordToneRound({ 1: { right: 3, total: 3 }, 2: { right: 1, total: 2 }, 3: { right: 0, total: 2 }, 4: empty });
    await recordToneRound({ 1: { right: 1, total: 1 }, 2: { right: 1, total: 2 }, 3: { right: 1, total: 2 }, 4: empty });
    await renderCard();

    await waitFor(() => expect(screen.getByText('Acierto en tus 2 rondas del entrenador')).toBeTruthy());
    expect(screen.getByLabelText('1.er tono: 100 %')).toBeTruthy();
    expect(screen.getByLabelText('2.º tono: 50 %')).toBeTruthy();
    expect(screen.getByLabelText('3.er tono: 25 %')).toBeTruthy();
    expect(screen.getByLabelText('4.º tono: sin datos')).toBeTruthy();
    expect(screen.getByText('El que más te cuesta: el 3.er tono.')).toBeTruthy();

    fireEvent.press(screen.getByText('Entrenar el 3.er tono'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/tones', params: { focus: '3' } });
  });

  it('si todo está al 100 % no hay tono más flojo', () => {
    expect(weakestTone({ rounds: 1, rate: { 1: 100, 2: 100 } })).toBeNull();
    expect(weakestTone({ rounds: 1, rate: { 1: 80, 4: 40 } })).toBe(4);
  });
});
