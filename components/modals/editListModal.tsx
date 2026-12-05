import { useRef, useState } from 'react';
import { Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import ListModalFrame from '@/components/modals/listModalFrame';
import apiCall from '@/services/apiCall';
import { useListModalStyles } from '@/styles';
import type { EditListModalProps, List } from '@/types';

const EditListModal = ({ list, onClose, onSaved }: EditListModalProps) => {
    const styles = useListModalStyles();
    const [name, setName] = useState(list.name ?? '');
    const [description, setDescription] = useState(list.description ?? '');
    const [adult, setAdult] = useState(list.adult_by_owner === true);
    const [shareable, setShareable] = useState(list.is_shareable === true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const submitting = useRef(false);

    const changes: Partial<Pick<List, 'name' | 'description' | 'is_shareable' | 'adult_by_owner'>> = {};
    if (name.trim() !== (list.name ?? '').trim()) changes.name = name.trim();
    if (description.trim() !== (list.description ?? '').trim()) changes.description = description.trim();
    if (shareable !== (list.is_shareable === true)) changes.is_shareable = shareable;
    if (adult !== (list.adult_by_owner === true)) changes.adult_by_owner = adult;
    const canSave = Boolean(name.trim()) && Object.keys(changes).length > 0 && !saving;

    const cancel = () => {
        if (!submitting.current) onClose();
    };

    const save = async () => {
        if (!canSave || submitting.current) return;
        submitting.current = true;
        setSaving(true);
        setError('');

        const { is_shareable, ...fields } = changes;
        try {
            await apiCall(`lists/${list.id}`, {
                method: 'PATCH',
                body: { ...fields, ...(is_shareable !== undefined ? { isShareable: is_shareable } : {}) },
            });
            onSaved(changes);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't save your changes. Try again.");
        } finally {
            submitting.current = false;
            setSaving(false);
        }
    };

    return (
        <ListModalFrame title="Edit list" glyph="pencil" subtitle="Update the list name, description, or sharing setting." onClose={cancel}>
            <View style={styles.dialogField}>
                <Text style={styles.label}>List name</Text>
                <TextInput
                    style={styles.input} placeholder="e.g., Birthday wishlist" placeholderTextColor={styles.placeholder.color}
                    accessibilityLabel="List name" maxLength={255} value={name} onChangeText={setName} editable={!saving}
                />
            </View>
            <View style={styles.dialogField}>
                <Text style={styles.label}>Description (optional)</Text>
                <TextInput
                    style={[styles.input, styles.multiline]} placeholder="What's this list for?" placeholderTextColor={styles.placeholder.color}
                    accessibilityLabel="Description (optional)" value={description} onChangeText={setDescription} multiline editable={!saving}
                />
            </View>
            <View style={styles.dialogPrivacy}>
                <View style={styles.privacyText}>
                    <Text style={styles.label}>Allow new shares</Text>
                    <Text style={styles.hint}>Changing this won't remove anyone who already has access.</Text>
                </View>
                <Switch
                    accessibilityLabel="Allow new shares" value={shareable} onValueChange={setShareable} disabled={saving}
                    trackColor={{ false: styles.switchTrack.backgroundColor, true: styles.switchTrack.color }}
                    thumbColor={styles.switchThumb.color}
                />
            </View>

            <View style={styles.dialogPrivacy}>
                <View style={styles.privacyText}>
                    <Text style={styles.label}>Mark list 18+</Text>
                    <Text style={styles.hint}>{list.adult_by_staff
                        ? 'Staff also marked this list 18+. Turning off your flag will not remove theirs.'
                        : 'Shared recipients must confirm they are 18 or older before seeing the list.'}</Text>
                </View>
                <Switch accessibilityLabel="Mark list 18+" value={adult} onValueChange={setAdult} disabled={saving}
                    trackColor={{ false: styles.switchTrack.backgroundColor, true: styles.switchTrack.color }} />
            </View>

            {error ? <Text style={styles.errorText} accessibilityRole="alert">{error}</Text> : null}
            <View style={styles.actions}>
                <TouchableOpacity
                    style={[styles.dialogButton, !canSave && styles.disabled]} accessibilityRole="button"
                    accessibilityState={{ disabled: !canSave, busy: saving }} disabled={!canSave} onPress={save}
                >
                    <Text style={styles.buttonText}>{saving ? 'Saving…' : 'Save changes'}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.secondaryButton, saving && styles.disabled]} accessibilityRole="button"
                    accessibilityState={{ disabled: saving }} disabled={saving} onPress={cancel}
                >
                    <Text style={styles.secondaryButtonText}>Cancel</Text>
                </TouchableOpacity>
            </View>
        </ListModalFrame>
    );
};

export default EditListModal;
