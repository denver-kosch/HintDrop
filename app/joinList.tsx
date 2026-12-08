import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { usePendingInvite } from '@/components/pendingInvite';
import ScreenHeading from '@/components/screenHeading';
import { useAppNavigation } from '@/hooks/appNav';
import { useProfile, useToken } from '@/hooks/storeHooks';
import apiCall from '@/services/apiCall';
import { readInviteLink } from '@/services/inviteLinks';
import { useLoginStyles } from '@/styles';

export default function JoinListPage() {
    const styles = useLoginStyles();
    const navigation = useAppNavigation();
    const { token: invite, setToken } = usePendingInvite();
    const signedIn = useToken();
    const { username } = useProfile();
    const [link, setLink] = useState('');
    const [error, setError] = useState('');
    const [joining, setJoining] = useState(false);

    const useLink = (value: string) => {
        const token = readInviteLink(value);
        if (!token) {
            setError('That does not look like a Kindwink invite link.');
            return;
        }
        setError('');
        setToken(token);
        setLink('');
    };

    const pasteLink = async () => {
        try {
            useLink(await Clipboard.getStringAsync());
        } catch {
            setError('Paste the invite link into the field above.');
        }
    };

    const cancel = () => {
        setToken(null);
        if (navigation.canGoBack()) navigation.goBack();
        else navigation.replace('Main', { screen: 'List' });
    };

    const join = async () => {
        if (!invite || !signedIn || joining) return;
        setJoining(true);
        setError('');
        try {
            const { listId } = await apiCall<{ listId: number }>('invites/accept', { body: { token: invite }, method: 'POST' });
            setToken(null);
            navigation.reset({ index: 1, routes: [{ name: 'Main', params: { screen: 'List' } }, { name: 'ListDetail', params: { id: listId } }] });
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not accept this invite. Try again.');
        } finally {
            setJoining(false);
        }
    };

    return (
        <SafeAreaView style={styles.safeArea}>
            <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
                    <View style={styles.authStack}>
                        <ScreenHeading title="Join a list" glyph="share"
                            subtitle={invite ? "You've been invited to view a wishlist." : 'Open or paste a Kindwink invite link.'} />
                        <View style={styles.form}>
                            {!invite ? (
                                <>
                                    <Text style={styles.text}>Invite link</Text>
                                    <TextInput accessibilityLabel="Invite link" style={styles.input} placeholder="https://…" placeholderTextColor={styles.placeholder.color} value={link}
                                        onChangeText={value => { setLink(value); setError(''); }}
                                        autoCapitalize="none" autoCorrect={false} keyboardType="url" />
                                    <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={() => useLink(link)}>
                                        <Text style={styles.buttonText}>Continue</Text>
                                    </TouchableOpacity>
                                    {Platform.OS !== 'web' ? (
                                        <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} onPress={pasteLink}>
                                            <Text style={styles.secondaryButtonText}>Paste from clipboard</Text>
                                        </TouchableOpacity>
                                    ) : null}
                                </>
                            ) : signedIn ? (
                                <>
                                    {username ? <Text style={styles.text}>Joining as @{username}</Text> : null}
                                    <TouchableOpacity accessibilityRole="button" style={styles.button} disabled={joining} onPress={join}>
                                        <Text style={styles.buttonText}>{joining ? 'Joining…' : 'Accept invite'}</Text>
                                    </TouchableOpacity>
                                </>
                            ) : (
                                <>
                                    <Text style={styles.text}>Sign in to accept. Your invite will still be here afterward.</Text>
                                    <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={() => navigation.navigate('GuideLogin')}>
                                        <Text style={styles.buttonText}>Sign in</Text>
                                    </TouchableOpacity>
                                </>
                            )}
                            {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
                            <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} onPress={cancel} disabled={joining}>
                                <Text style={styles.secondaryButtonText}>Cancel</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}
