import { notFound } from 'next/navigation';
import { noticesVisible } from '@/content/generated/notices.json';
import { pageMetadata } from '@/lib/metadata';
import { Policy } from '@/components/sections/policy';

export const generateMetadata = () => (noticesVisible ? pageMetadata('Privacy') : notFound());
export default function Page() {
  if (!noticesVisible) notFound();
  return <Policy section="Privacy" />;
}
