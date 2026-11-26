import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = dirname(dirname(fileURLToPath(import.meta.url)));

// grade-communicative y pronunciation-assess se escribieron pero nunca se
// desplegaban: el workflow sólo nombraba generate-exercise y tokenize-reading.
describe('workflow de despliegue de Supabase', () => {
  it('despliega cada Edge Function del repositorio', () => {
    const functionsDir = join(rootDir, 'supabase', 'functions');
    const functions = readdirSync(functionsDir).filter(
      (name) => !name.startsWith('_') && statSync(join(functionsDir, name)).isDirectory(),
    );
    const workflow = readFileSync(join(rootDir, '.github', 'workflows', 'supabase-deploy.yml'), 'utf8');

    const missing = functions.filter((name) => !workflow.includes(`supabase functions deploy ${name} `));
    expect(missing).toEqual([]);
  });
});
