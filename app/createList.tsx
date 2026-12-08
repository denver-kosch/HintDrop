import ScreenHeading from '@/components/screenHeading';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useCreateListStyles } from '@/styles';
import apiCall from '@/services/apiCall';
import { useAppNavigation } from '@/hooks/appNav';
import { useRoute, type RouteProp } from '@react-navigation/native';
import type { RootStackParamList } from '@/types';

type NewListResponse = {
    success: boolean;
    listId: number;
};

const CreateList = () => {
    const styles = useCreateListStyles();
    const navigation = useAppNavigation();
    const { productUrl, guided } = useRoute<RouteProp<RootStackParamList, 'CreateList'>>().params ?? {};
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [adult, setAdult] = useState(false);
    const [shareable, setShareable] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const submitting = useRef(false);
    const canSubmit = Boolean(name.trim()) && !saving;

    const createList = async () => {
        if (!canSubmit || submitting.current) return;
        submitting.current = true;
        setSaving(true);
        setError('');
        try {
            const { listId } = await apiCall<NewListResponse>('lists', {
                body: { name: name.trim(), description: description.trim(), is_shareable: shareable, adult_by_owner: adult },
                method: 'POST',
            });
            if (productUrl) navigation.replace('AddGift', { listId, productUrl, returnToList: true });
            else navigation.replace('ListDetail', { id: listId, guide: guided ? 'make' : undefined });
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not create the list. Try again.');
        } finally {
            submitting.current = false;
            setSaving(false);
        }
    };

    return (
        <SafeAreaView style={styles.safeArea}>
            <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
                    <View style={styles.intro}>
                        <ScreenHeading title="Create a list" glyph="list" subtitle={guided
                            ? 'Give your list a name, like Birthday wishes. Then tap Create list.'
                            : productUrl ? 'Your link will be ready to add after you create this list.' : 'Start with a name. You can add gifts right after.'} />
                    </View>
                    <View style={styles.form}>
                        <View style={styles.field}>
                            <Text style={styles.label}>List name</Text>
                            <TextInput
                                style={styles.input} placeholder="e.g., Birthday wishlist" placeholderTextColor={styles.placeholder.color}
                                accessibilityLabel="List name" maxLength={255} value={name} onChangeText={setName} editable={!saving}
                            />
                        </View>
                        <View style={styles.field}>
                            <Text style={styles.label}>Description (optional)</Text>
                            <TextInput
                                style={[styles.input, styles.multiline]} placeholder="What's this list for?" placeholderTextColor={styles.placeholder.color}
                                accessibilityLabel="Description (optional)" value={description} onChangeText={setDescription} multiline editable={!saving}
                            />
                        </View>
                        <View style={styles.options}>
                            <View style={styles.privacy}>
                                <View style={styles.privacyText}>
                                    <Text style={styles.label}>Allow sharing later</Text>
                                    <Text style={styles.hint}>{guided
                                        ? 'Keep the list private until you choose who to share it with.'
                                        : shareable ? 'No one gets access until you share it.' : 'Only you can see this list.'}</Text>
                                </View>
                                <Switch
                                    accessibilityLabel="Allow sharing later" value={shareable} onValueChange={setShareable} disabled={saving}
                                    trackColor={{ false: styles.switchTrack.backgroundColor, true: styles.switchTrack.color }}
                                    thumbColor={styles.switchThumb.color}
                                />
                            </View>
                            <View style={styles.privacy}>
                                <View style={styles.privacyText}>
                                    <Text style={styles.label}>Mark list 18+</Text>
                                    <Text style={styles.hint}>People you share with must confirm they are 18 or older.</Text>
                                </View>
                                <Switch accessibilityLabel="Mark list 18+" value={adult} onValueChange={setAdult} disabled={saving}
                                    trackColor={{ false: styles.switchTrack.backgroundColor, true: styles.switchTrack.color }} />
                            </View>
                        </View>
                        {error ? <Text style={styles.errorText} accessibilityRole="alert">{error}</Text> : null}
                        <View style={styles.actions}>
                            <TouchableOpacity
                                style={[styles.button, !canSubmit && styles.disabled]} accessibilityRole="button"
                                accessibilityState={{ disabled: !canSubmit, busy: saving }} disabled={!canSubmit} onPress={createList}
                            >
                                <Text style={styles.buttonText}>{saving ? 'Creating…' : 'Create list'}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.secondaryButton} accessibilityRole="button" disabled={saving}
                                onPress={() => navigation.goBack()}
                            >
                                <Text style={styles.secondaryButtonText}>Cancel</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
};

export default CreateList;
