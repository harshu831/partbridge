import {createClient} from '@supabase/supabase-js'
export const sb = createClient(import.meta.env.VITE_SUPABASE_URL ?? '', import.meta.env.VITE_SUPABASE_ANON_KEY ?? '')
export const q = async (p: any) => { const {data, error, count} = await p; if (error) throw error; return count ?? data }
