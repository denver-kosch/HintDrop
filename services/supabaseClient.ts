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

let recoveryClientCount = 0;

// Recovery proves email ownership without signing in the main app or storing a session.
export const createPasswordRecoveryClient = () => supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey, {
    auth: {
        storageKey: 'hintdrop-password-recovery-' + ++recoveryClientCount,
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        flowType: 'pkce',
    },
}) : null;
