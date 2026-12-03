import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, View } from 'react-native';
import ScreenHeading from '@/components/screenHeading';
import type { HintGlyphName } from '@/hooks/icons';
import { useListModalStyles } from '@/styles';

type ListModalFrameProps = {
    title: string;
    subtitle?: string;
    glyph?: HintGlyphName;
    visible?: boolean;
    onClose: () => void;
    children: ReactNode;
};

const ListModalFrame = ({ title, subtitle, glyph = 'list', visible = true, onClose, children }: ListModalFrameProps) => {
    const styles = useListModalStyles();

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <KeyboardAvoidingView style={styles.dialogBackdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                <View style={styles.dialogCard} accessibilityViewIsModal>
                    <ScrollView style={styles.dialogScroll} contentContainerStyle={styles.dialogContent} keyboardShouldPersistTaps="handled">
                        <ScreenHeading compact title={title} subtitle={subtitle} glyph={glyph} tone={glyph === 'share' ? 'violet' : 'blue'} />
                        {children}
                    </ScrollView>
                </View>
            </KeyboardAvoidingView>
        </Modal>
    );
};

export default ListModalFrame;
