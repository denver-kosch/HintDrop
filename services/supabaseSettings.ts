export const supabaseUrl = process.env.EXPO_PUBLIC_HINTDROP_SUPABASE_URL;
export const supabaseKey = process.env.EXPO_PUBLIC_HINTDROP_SUPABASE_PUBLISHABLE_KEY;
export const supabaseAuthEnabled = Boolean(supabaseUrl && supabaseKey);
