import catalogue from '@/contracts/component-images.json';

const byImage = new Map(catalogue.map((item) => [item.imageUrl, item.category]));
const byName = new Map(catalogue.map((item) => [item.name.trim().toLowerCase(), item.category]));

export function categoriesFor(item: {
  name: string;
  imageUrl?: string | null;
  extra: Record<string, string>;
}) {
  const labels = Object.entries(item.extra)
    .filter(([key]) => /^categor(y|ies)$/i.test(key.trim()))
    .flatMap(([, value]) => value.split('|'))
    .map((v) => v.trim())
    .filter(Boolean);
  if (labels.length) return Array.from(new Set(labels));
  return [
    byImage.get(item.imageUrl ?? '') ||
      byName.get(item.name.trim().toLowerCase()) ||
      'Other equipment',
  ];
}
