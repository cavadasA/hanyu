import { fireEvent, render, screen } from '@testing-library/react-native';
import { CalendarPicker } from './CalendarPicker';

// La fecha del examen se escribía a mano como «AAAA-MM-DD». Sin dependencias
// nativas nuevas (obligarían a regenerar ios/), un calendario en JS.
const today = new Date(2026, 10, 26);

describe('CalendarPicker', () => {
  it('abre en el mes de hoy, con la semana empezando en lunes', async () => {
    await render(<CalendarPicker value={null} onChange={jest.fn()} today={today} />);

    expect(screen.getByText('noviembre de 2026')).toBeTruthy();
    expect(screen.getAllByText(/^[LMXJVSD]$/).map((node) => node.props.children)).toEqual(['L', 'M', 'X', 'J', 'V', 'S', 'D']);
  });

  it('elige un día y lo devuelve como AAAA-MM-DD', async () => {
    const onChange = jest.fn();
    await render(<CalendarPicker value={null} onChange={onChange} today={today} />);

    await fireEvent.press(screen.getByRole('button', { name: '30 de noviembre de 2026' }));
    expect(onChange).toHaveBeenCalledWith('2026-11-30');
  });

  it('no deja elegir días pasados', async () => {
    const onChange = jest.fn();
    await render(<CalendarPicker value={null} onChange={onChange} today={today} />);

    const past = screen.getByRole('button', { name: '25 de noviembre de 2026' });
    expect(past.props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(past);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('pasa al mes siguiente y abre en el mes de la fecha elegida', async () => {
    await render(<CalendarPicker value={null} onChange={jest.fn()} today={today} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Mes siguiente' }));
    expect(screen.getByText('diciembre de 2026')).toBeTruthy();

    await render(<CalendarPicker value="2027-01-17" onChange={jest.fn()} today={today} />);
    expect(screen.getByText('enero de 2027')).toBeTruthy();
    expect(screen.getByRole('button', { name: '17 de enero de 2027' }).props.accessibilityState.selected).toBe(true);
  });
});
