import { RouteShell } from '@/components/layout/route-shell';
import { pageMetadata } from '@/lib/metadata';

export const generateMetadata = () => pageMetadata('NotFound');

export default function NotFound() {
  return <RouteShell section="NotFound" />;
}
