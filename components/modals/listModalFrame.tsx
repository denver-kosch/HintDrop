import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, Text, View } from 'react-native';
import { useListModalStyles } from '@/styles';

type ListModalFrameProps = {
    title: string;
    subtitle?: string;
    onClose: () => void;
    children: ReactNode;
};

const ListModalFrame = ({ title, subtitle, onClose, children }: ListModalFrameProps) => {
    const styles = useListModalStyles();

    return (
        <Modal visible transparent animationType="fade" onRequestClose={onClose}>
            <KeyboardAvoidingView style={styles.dialogBackdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                <View style={styles.dialogCard} accessibilityViewIsModal>
                    <ScrollView style={styles.dialogScroll} contentContainerStyle={styles.dialogContent} keyboardShouldPersistTaps="handled">
                        <View style={styles.dialogIntro}>
                            <Text style={styles.dialogTitle} accessibilityRole="header">{title}</Text>
                            {subtitle ? <Text style={styles.hint}>{subtitle}</Text> : null}
                        </View>
                        {children}
                    </ScrollView>
                </View>
            </KeyboardAvoidingView>
        </Modal>
    );
};

export default ListModalFrame;
