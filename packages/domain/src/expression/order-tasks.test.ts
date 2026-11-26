import { describe, expect, it } from 'vitest';
import { orderCommunicativeTasks } from './order-tasks';

const task = (slug: string, hsk_level: number) => ({ slug, hsk_level });
const tasks = [task('1-a', 1), task('2-a', 2), task('3-a', 3), task('1-b', 1), task('3-b', 3), task('2-b', 2)];
const levels = (list: Array<{ hsk_level: number }>) => list.map((item) => item.hsk_level);

describe('orderCommunicativeTasks', () => {
  it('sirve primero las del nivel actual y después las inferiores, de mayor a menor', () => {
    expect(levels(orderCommunicativeTasks(tasks, 3))).toEqual([3, 3, 2, 2, 1, 1]);
  });

  it('nunca sirve una tarea de nivel superior al actual', () => {
    expect(levels(orderCommunicativeTasks(tasks, 1))).toEqual([1, 1]);
  });

  it('sin tareas del nivel actual, empieza por las del nivel anterior', () => {
    const withoutThree = tasks.filter((item) => item.hsk_level !== 3);
    expect(orderCommunicativeTasks(withoutThree, 3)[0].hsk_level).toBe(2);
  });

  it('baraja dentro de cada nivel con el azar que recibe', () => {
    const first = orderCommunicativeTasks(tasks, 3, () => 0).map((item) => item.slug);
    const last = orderCommunicativeTasks(tasks, 3, () => 0.999).map((item) => item.slug);
    expect(first).toEqual(['3-b', '3-a', '2-b', '2-a', '1-b', '1-a']);
    expect(last).toEqual(['3-a', '3-b', '2-a', '2-b', '1-a', '1-b']);
  });

  it('no modifica la lista que recibe', () => {
    const copy = [...tasks];
    orderCommunicativeTasks(tasks, 3);
    expect(tasks).toEqual(copy);
  });
});
