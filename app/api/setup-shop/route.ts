import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  const owner = (session?.user as any)?.id;
  if (!owner) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  if (!supabase) return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  const { shop_name, inventory = [] } = await req.json();
  if (typeof shop_name !== 'string' || !shop_name.trim()) return NextResponse.json({ error: 'Shop name is required' }, { status: 400 });
  const { data: shop, error } = await supabase.from('shops').upsert({ owner_user_id: owner, shop_name: shop_name.trim() }, { onConflict: 'owner_user_id' }).select('id').single();
  if (error || !shop) return NextResponse.json({ error: error?.message || 'Could not save shop' }, { status: 500 });
  if (Array.isArray(inventory) && inventory.length) {
    const rows = inventory.filter((x: any) => typeof x.name === 'string' && x.name.trim()).map((x: any) => ({ shop_id: shop.id, item_name: x.name.trim(), stock_quantity: Number(x.stock) || 0, price: Number(x.price) || 0 }));
    const result = await supabase.from('inventory').upsert(rows, { onConflict: 'shop_id,item_name' });
    if (result.error) return NextResponse.json({ error: result.error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
