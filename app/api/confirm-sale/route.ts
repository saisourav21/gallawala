import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

export async function POST(req: Request) {
  if (!supabase) return NextResponse.json({ error: 'Supabase is not configured' }, { status: 503 });
  const session = await getServerSession(authOptions);
  const owner = (session?.user as any)?.id;
  if (!owner) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const { items } = await req.json();
  if (!Array.isArray(items) || !items.length || items.length > 100) return NextResponse.json({ error: 'Invalid bill' }, { status: 400 });
  const { data: shop } = await supabase.from('shops').select('id').eq('owner_user_id', owner).single();
  if (!shop) return NextResponse.json({ error: 'Shop not found' }, { status: 404 });
  const { data, error } = await supabase.rpc('confirm_sale', { p_shop_id: shop.id, p_items: items });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, data });
}
