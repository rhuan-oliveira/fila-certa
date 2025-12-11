// src/supabaseClient.ts
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn("Supabase URL or Anon Key is not set in environment variables.");
  // Handle this case appropriately, e.g., throw an error or use default values.
  // For now, we'll just log a warning and let createClient potentially fail or warn.
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey)