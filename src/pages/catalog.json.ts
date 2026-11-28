import { getCollection } from 'astro:content';

export async function GET() {
  const entries = await getCollection('soaps');
  const soaps = entries
    .filter((s) => s.data.status !== 'hidden')
    .sort((a, b) => a.data.order - b.data.order)
    .map((s) => ({
      slug: s.id,
      name: s.data.name,
      price: s.data.price,
      currency: s.data.currency,
      status: s.data.status,
    }));
  return new Response(JSON.stringify({ soaps }), {
    headers: { 'Content-Type': 'application/json' },
  });
}
