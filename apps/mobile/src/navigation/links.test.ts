import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

// P3: al mover el simulacro y Progreso, ningún enlace interno puede quedar
// apuntando a una ruta que ya no existe. Este test saca de src/ y app/ cada
// enlace literal (push, replace, openInTab, href, Redirect) y comprueba que
// casa con un fichero de app/. ${…} vale por un segmento dinámico.
const root = join(__dirname, '..', '..');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'node_modules' ? [] : files(path);
    return /\.(tsx?|jsx?)$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });
}

/** app/(app)/library/decks/[id].tsx → ['library', 'decks', '[id]'] */
function routeOf(path: string): string[] | null {
  const segments = relative(join(root, 'app'), path).replace(/\.(tsx?|jsx?)$/, '').split('/');
  if (segments[segments.length - 1] === '_layout') return null;
  return segments.filter((segment) => !/^\(.*\)$/.test(segment) && segment !== 'index');
}

const routes = files(join(root, 'app')).map(routeOf).filter((route): route is string[] => route !== null);

function resolves(link: string): boolean {
  const parts = link.split(/[?#]/)[0].split('/').filter(Boolean);
  return routes.some(
    (route) =>
      route.length === parts.length &&
      route.every((segment, index) => segment.startsWith('[') || segment === parts[index] || parts[index] === ':dyn'),
  );
}

const LINK = /(?:push|replace|openInTab|navigate)\(\s*[`'"](\/[^`'"]*)[`'"]|href=\{?\s*[`'"](\/[^`'"]*)[`'"]|pathname:\s*[`'"](\/[^`'"]*)[`'"]/g;

describe('enlaces internos', () => {
  const links = [...files(join(root, 'src')), ...files(join(root, 'app'))].flatMap((path) =>
    [...readFileSync(path, 'utf8').matchAll(LINK)].map((match) => ({
      path: relative(root, path),
      link: (match[1] ?? match[2] ?? match[3]).replace(/\$\{[^}]*\}/g, ':dyn'),
    })),
  );

  it('encuentra los enlaces', () => {
    expect(links.length).toBeGreaterThan(20);
  });

  it('cada enlace casa con una ruta de app/', () => {
    expect(links.filter(({ link }) => !resolves(link))).toEqual([]);
  });

  it('Hoy y Tú enlazan Progreso dentro de Tú', () => {
    expect(links.some(({ link }) => link === '/you/progress')).toBe(true);
    expect(links.some(({ link }) => link === '/progress')).toBe(false);
  });
});
