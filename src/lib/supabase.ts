import { createClient } from '@supabase/supabase-js'
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
export const configured = !!url && !!key && /^https?:\/\//.test(url)
export const supabase = createClient(configured ? url! : 'https://placeholder.supabase.co', configured ? key! : 'placeholder')
export const LINKS = {
  whatsapp: import.meta.env.VITE_WHATSAPP_URL, linkedin: import.meta.env.VITE_LINKEDIN_URL, instagram: import.meta.env.VITE_INSTAGRAM_URL,
}
