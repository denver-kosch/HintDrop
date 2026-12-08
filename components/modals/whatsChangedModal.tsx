import { Text, TouchableOpacity, View } from 'react-native';
import ListModalFrame from '@/components/modals/listModalFrame';
import { currentVersion, releaseNotes } from '@/services/releaseNotes';
import { useListModalStyles } from '@/styles';

export default function WhatsChangedModal({ onClose }: { onClose: () => void }) {
    const styles = useListModalStyles();

    return (
        <ListModalFrame title="What's changed" subtitle={'Current version: ' + currentVersion} glyph="list" onClose={onClose}>
            {releaseNotes.map(({ version, changes }) => (
                <View key={version} style={styles.dialogField}>
                    <Text accessibilityRole="header" style={styles.label}>{version}</Text>
                    {changes.map(change => <Text key={change} style={styles.hint}>• {change}</Text>)}
                </View>
            ))}
            <TouchableOpacity accessibilityRole="button" style={styles.dialogButton} onPress={onClose}>
                <Text style={styles.buttonText}>Done</Text>
            </TouchableOpacity>
        </ListModalFrame>
    );
}
