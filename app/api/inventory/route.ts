import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
export async function PUT(req: Request) {
  const session = await getServerSession(authOptions); const owner = (session?.user as any)?.id;
  if (!owner) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  if (!supabase) return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  const { item_name, stock_quantity, price } = await req.json();
  if (typeof item_name !== 'string' || !item_name.trim() || !Number.isFinite(Number(stock_quantity)) || Number(stock_quantity) < 0 || !Number.isFinite(Number(price)) || Number(price) < 0) return NextResponse.json({ error: 'Invalid inventory item' }, { status: 400 });
  const { data: shop } = await supabase.from('shops').select('id').eq('owner_user_id', owner).single();
  if (!shop) return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
  const { error } = await supabase.from('inventory').upsert({ shop_id: shop.id, item_name: item_name.trim(), stock_quantity: Number(stock_quantity), price: Number(price) }, { onConflict: 'shop_id,item_name' });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
