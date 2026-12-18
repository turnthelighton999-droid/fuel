// Your Supabase project (for sync). The publishable key is meant to be public; row-level security keeps data private.
export const SUPABASE_URL = (globalThis as any).__TEST_SB_URL ?? '';
export const SUPABASE_KEY = (globalThis as any).__TEST_SB_KEY ?? '';
