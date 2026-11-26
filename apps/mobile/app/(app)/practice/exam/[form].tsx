import { Redirect, useLocalSearchParams } from 'expo-router';

// El simulacro vive en /exam/[form], fuera de las pestañas (P4). Esta ruta
// queda para que no se rompan los enlaces ni los deep links antiguos.
export default function OldExamRoute() {
  const { form } = useLocalSearchParams<{ form?: string }>();
  return <Redirect href={`/exam/${form || 'next'}`} />;
}
