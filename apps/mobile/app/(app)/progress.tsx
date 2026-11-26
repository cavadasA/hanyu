import { Redirect } from 'expo-router';

// Progreso vive en /you/progress (P3). Esta ruta queda por los deep links antiguos.
export default function OldProgressRoute() {
  return <Redirect href="/you/progress" withAnchor />;
}
