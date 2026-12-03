import { useEffect, useRef, useState } from 'react';
import { Platform, Text, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { CollectionButton } from '@/components/collectionControls';
import { useHomeStyles } from '@/styles';
import { MAX_PRODUCT_LINK_LENGTH, normalizeProductLink } from '@/services/productLink';

export default function ProductLinkCapture({ destination, onContinue, onCancel }: {
    destination?: string;
    onContinue: (url: string) => void;
    onCancel: () => void;
}) {
    const styles = useHomeStyles();
    const [value, setValue] = useState('');
    const [error, setError] = useState('');
    const readRevision = useRef(0);
    const active = useRef(true);
    useEffect(() => {
        active.current = true;
        return () => { active.current = false; readRevision.current++; };
    }, []);
    const update = (text: string) => {
        readRevision.current++;
        setValue(text);
        setError('');
    };

    const acceptPaste = (text: string) => {
        const url = normalizeProductLink(text);
        if (!url) {
            setError(text.trim() ? 'The clipboard doesn’t contain a valid product link.' : 'Copy a product link first.');
            return;
        }
        update(url);
    };
    const readClipboard = async () => {
        const attempt = ++readRevision.current;
        try {
            const text = await Clipboard.getStringAsync();
            if (active.current && attempt === readRevision.current) acceptPaste(text);
        } catch {
            if (active.current && attempt === readRevision.current) setError('Couldn’t paste. Try pasting directly into the link field.');
        }
    };

    const continueToGift = () => {
        const url = normalizeProductLink(value);
        if (!url) {
            setError('Enter a valid product link beginning with https:// or http://.');
            return;
        }
        active.current = false;
        onContinue(url);
    };
    const cancel = () => {
        active.current = false;
        onCancel();
    };

    return (
        <View style={styles.homeLinkCard}>
            <Text accessibilityRole="header" style={styles.cardTitle}>Paste a product link</Text>
            <Text style={styles.muted}>{destination ? `Adding to ${destination}. You’ll review the gift before saving.`
                : 'Create your first list, then finish adding this gift.'}</Text>
            <TextInput accessibilityLabel="Product link" autoCapitalize="none" autoCorrect={false} keyboardType="url"
                style={styles.homeLinkInput} placeholder="https://…" placeholderTextColor={styles.homeLinkPlaceholder.color}
                value={value} onChangeText={update} maxLength={MAX_PRODUCT_LINK_LENGTH} />
            {Platform.OS === 'ios' && Clipboard.isPasteButtonAvailable ? (
                <Clipboard.ClipboardPasteButton
                    accessibilityLabel="Paste from clipboard"
                    acceptedContentTypes={['url', 'plain-text']}
                    cornerStyle="medium"
                    backgroundColor={styles.button.backgroundColor}
                    foregroundColor={styles.buttonText.color}
                    style={styles.homeNativePaste}
                    onPress={payload => { if (payload.type === 'text' && typeof payload.text === 'string') acceptPaste(payload.text); }}
                />
            ) : Platform.OS === 'android' ? (
                <CollectionButton label="Paste from clipboard" styles={styles} onPress={() => { void readClipboard(); }} />
            ) : null}
            {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
            <CollectionButton label={destination ? 'Continue to gift' : 'Create list and continue'} tone="primary"
                styles={styles} disabled={!value.trim()} onPress={continueToGift} />
            <CollectionButton label="Cancel" styles={styles} onPress={cancel} />
        </View>
    );
}
