import { getCollection } from 'astro:content';
import { getImage } from 'astro:assets';

export async function GET() {
  const entries = await getCollection('soaps');
  const visible = entries
    .filter((s) => s.data.status !== 'hidden')
    .sort((a, b) => a.data.order - b.data.order);
  const soaps = await Promise.all(
    visible.map(async (s) => {
      const img = await getImage({ src: s.data.photos[0], width: 128, height: 160 });
      return {
        slug: s.id,
        name: s.data.name,
        price: s.data.price,
        currency: s.data.currency,
        status: s.data.status,
        thumb: img.src,
        scent: s.data.scentNotes.join(' \u00b7 '),
      };
    }),
  );
  return new Response(JSON.stringify({ soaps }), {
    headers: { 'Content-Type': 'application/json' },
  });
}
