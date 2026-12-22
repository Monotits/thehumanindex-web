import { renderCompareCard } from '@/lib/share/compareCard';

// Cached for a day (ISR), like the country image: rendered on first request only.
export const revalidate = 86400;
export const alt = 'The Human Index — two countries compared';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function CompareOGImage({ params }: { params: Promise<{ pair: string }> }) {
  const { pair } = await params;
  return renderCompareCard(pair);
}
