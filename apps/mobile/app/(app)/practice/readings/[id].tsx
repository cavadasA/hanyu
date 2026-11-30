import { Redirect, useLocalSearchParams } from 'expo-router';

/**
 * Ruta antigua del lector, dentro de las pestañas. Se conserva para los enlaces
 * que ya existían y lleva al lector a pantalla completa (`/reading/<slug>`).
 */
export default function OldReadingRoute() {
  const { id, pinyin } = useLocalSearchParams<{ id?: string; pinyin?: string }>();
  return <Redirect href={{ pathname: '/reading/[id]', params: pinyin ? { id: id ?? '', pinyin } : { id: id ?? '' } }} />;
}
