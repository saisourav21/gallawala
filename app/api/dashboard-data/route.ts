import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
export async function GET() {
  const session = await getServerSession(authOptions); const owner = (session?.user as any)?.id;
  if (!owner) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  if (!supabase) return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  const { data: shop } = await supabase.from('shops').select('id,shop_name').eq('owner_user_id', owner).single();
  if (!shop) return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
  const [{ data: inventory }, { data: sales }] = await Promise.all([
    supabase.from('inventory').select('item_name,stock_quantity,price').eq('shop_id', shop.id).order('item_name'),
    supabase.from('sales').select('item_name,quantity,price,total,created_at').eq('shop_id', shop.id).order('created_at', { ascending: false }).limit(5000),
  ]);
  const byDay = new Map<string, { sales: number; items: number; profit: number }>();
  for (const row of sales || []) { const day = new Date(row.created_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' }); const cur = byDay.get(day) || { sales: 0, items: 0, profit: 0 }; cur.sales += Number(row.total); cur.items += Number(row.quantity); cur.profit += Number(row.total) * .12; byDay.set(day, cur); }
  const today = new Date().toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' });
  const stats = byDay.get(today) || { sales: 0, items: 0, profit: 0 };
  return NextResponse.json({ shop: shop.shop_name, inventory: (inventory || []).map(x => ({ name: x.item_name, stock: Number(x.stock_quantity), price: Number(x.price) })), stats, history: [...byDay.entries()].filter(([day]) => day !== today).slice(0, 30).map(([day, values]) => ({ day, ...values })) });
}
