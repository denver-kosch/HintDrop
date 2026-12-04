import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { createClient } from '@supabase/supabase-js';
import { supabaseKey, supabaseUrl } from './supabaseSettings';

export const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey, {
    auth: {
        storage: AsyncStorage,
        persistSession: true,
        autoRefreshToken: Platform.OS === 'web',
        detectSessionInUrl: false,
        flowType: 'pkce',
    },
}) : null;
