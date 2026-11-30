import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  const { text, inventory } = await req.json();
  if (!process.env.GROQ_API_KEY) return NextResponse.json({ error: 'Groq is not configured' }, { status: 503 });
  const inventoryNames = Array.isArray(inventory) ? inventory.filter((name: unknown): name is string => typeof name === 'string').slice(0, 100) : [];
  try {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST', headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'openai/gpt-oss-120b', temperature: 0, response_format: { type: 'json_object' }, messages: [
        { role: 'system', content: `Read the complete transcript of a kirana shopkeeper/customer conversation. Return only JSON: {"intent":"inquiry"|"purchase"|"none","items":[{"item":string,"quantity":number,"unit":string,"price":number}]}. Extract every distinct item the customer clearly agrees to buy now, using the surrounding conversation to resolve references like "that one" only when the item is unambiguous. Do not include items that were only asked about or rejected. A spoken amount of money (₹50, fifty rupees, pachaas rupaye, Hindi/Odia equivalents) is a PRICE, never a quantity or pieces count. Quantity counts only explicitly stated product units; if the buyer gives no quantity, use 1. For "50 rupees per kilo", set quantity to the spoken kilos (or 1 if omitted), unit to "kg", and price to 50 per kg. Use the spoken price when provided; use 0 only when no price is stated. Match product names spoken in Hindi, Odia, English, or transliteration to the closest item in the supplied inventory when it is clearly the same product; return the exact inventory item name in that case. If it is not in inventory, retain the spoken product name. Do not invent a product name. If no clear purchase is present, return intent "inquiry" or "none" and an empty items array. Shop inventory names: ${JSON.stringify(inventoryNames)}.` },
        { role: 'user', content: String(text).slice(0, 8000) },
      ] })
    });
    if (!response.ok) return NextResponse.json({ error: 'Could not interpret utterance' }, { status: 502 });
    const result = await response.json();
    const parsed = JSON.parse(result.choices?.[0]?.message?.content || '{}');
    if (!['inquiry', 'purchase', 'none'].includes(parsed.intent)) return NextResponse.json({ ignored: true });
    const sourceItems = Array.isArray(parsed.items) ? parsed.items : (parsed.item ? [parsed] : []);
    const items = sourceItems.filter((item: any) => typeof item?.item === 'string' && item.item.trim() && Number.isFinite(Number(item.quantity)) && Number(item.quantity) > 0 && Number.isFinite(Number(item.price)) && Number(item.price) >= 0).map((item: any) => ({ item: item.item.trim(), quantity: Number(item.quantity), unit: typeof item.unit === 'string' ? item.unit : '', price: Number(item.price) }));
    return NextResponse.json({ intent: items.length ? 'purchase' : parsed.intent, items });
  } catch { return NextResponse.json({ ignored: true }); }
}
