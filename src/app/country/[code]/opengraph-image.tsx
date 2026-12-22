import { renderCountryCard } from '@/lib/share/countryCard';
import { renderStructuralCard } from '@/lib/share/structuralCard';
import { isFullIndexCountry } from '@/lib/history/universe';

// Cached for a day (ISR): crawlers re-fetch OG images constantly and each
// uncached render cost Active CPU on the Hobby plan.
export const revalidate = 86400;
export const alt = 'The Human Index — country stress ranking';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

// Same design as the shareable story/square cards (lib/share/countryCard).
export default async function CountryOGImage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return isFullIndexCountry(code) ? renderCountryCard(code, 'og') : renderStructuralCard(code);
}
