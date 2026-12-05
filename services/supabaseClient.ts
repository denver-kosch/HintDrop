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

let temporaryClientCount = 0;

// Email codes and password checks never sign in the main app or persist a session.
export const createTemporaryAuthClient = () => supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey, {
    auth: {
        storageKey: 'hintdrop-temporary-auth-' + ++temporaryClientCount,
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        // The reset template contains a typed code, not a PKCE redirect link.
        flowType: 'implicit',
    },
}) : null;
