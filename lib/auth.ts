import type { NextAuthOptions } from 'next-auth';
import GoogleProvider from 'next-auth/providers/google';
import { SupabaseAdapter } from '@next-auth/supabase-adapter';

export const authOptions: NextAuthOptions = {
  ...(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? { adapter: SupabaseAdapter({ url: process.env.NEXT_PUBLIC_SUPABASE_URL, secret: process.env.SUPABASE_SERVICE_ROLE_KEY }), session: { strategy: 'database' as const } } : { session: { strategy: 'jwt' as const } }),
  providers: process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET ? [GoogleProvider({ clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET })] : [],
  callbacks: {
    async session({ session, user }) { if (session.user && user) (session.user as any).id = user.id; return session; },
  },
};
