// packages/domain/src/expression/order-tasks.ts
//
// Qué tarea comunicativa sale primero en la sesión de expresión (Plan 19). Se
// practica el nivel en el que está el usuario; las de niveles anteriores quedan
// detrás, para cuando el nivel actual aún no tenga tareas, y las de niveles
// superiores no salen nunca.

function shuffled<T>(items: T[], random: () => number): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

export function orderCommunicativeTasks<T extends { hsk_level: number }>(
  tasks: T[],
  currentLevel: number,
  random: () => number = Math.random,
): T[] {
  const levels = [...new Set(tasks.map((task) => task.hsk_level))]
    .filter((level) => level <= currentLevel)
    .sort((left, right) => right - left);
  return levels.flatMap((level) => shuffled(tasks.filter((task) => task.hsk_level === level), random));
}
