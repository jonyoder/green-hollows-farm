import shipping from '../data/shipping.json';

export function GET() {
  return new Response(JSON.stringify(shipping), {
    headers: { 'Content-Type': 'application/json' },
  });
}
