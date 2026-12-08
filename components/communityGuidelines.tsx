import { Modal, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CollectionBack, CollectionButton } from '@/components/collectionControls';
import ScreenHeading from '@/components/screenHeading';
import { useListStyles } from '@/styles';

const guidelines = [
    {
        title: 'Keep sharing respectful',
        details: [
            'Only share lists with people you mean to invite. Don\'t send spam, mislead people with scam links, harass or threaten anyone, or try to get around a block.',
            'Share photos and personal information only when you have permission. Mark lists with adult items 18+, and don\'t send them to minors. The warning asks recipients to confirm their age; it doesn\'t verify their age.',
        ],
    },
    {
        title: 'Report a list or a sender',
        details: [
            'Use Report list on a shared list if it contains harmful content, spam, or adult items without a warning. Use Report sender on an unwanted list request. You don\'t have to accept the request to report it.',
            'You can also decline a request, block a sender, or leave a shared list without filing a report. Staff review reports privately. A report doesn\'t automatically close a list or suspend an account.',
        ],
    },
    {
        title: 'What staff can do',
        details: [
            'Staff can dismiss a list report, add an 18+ warning, or close a harmful list. Closing hides the list from the people it was shared with without deleting it.',
            'Staff can suspend accounts for serious or repeated abuse. Suspension blocks access to Kindwink; it is not the same as deleting the account.',
        ],
    },
    {
        title: 'Appeal a closed list',
        details: [
            'If it\'s your list, open it and choose Appeal closure. You can remove problematic gifts first and explain what you changed, or tell staff why you think the closure was a mistake.',
            'Staff can reopen the list or keep it closed. Look under Reports and appeals on Home for updates on list reports and appeals. The in-app appeal is for closed lists, not account suspensions.',
        ],
    },
];

export function Guidelines({ onBack, onUnderstand }: { onBack?: () => void; onUnderstand?: () => void }) {
    const styles = useListStyles();

    return (
        <SafeAreaView style={styles.safeArea} edges={['top']}>
            <ScrollView style={styles.container} contentContainerStyle={[styles.content, styles.stack]}>
                <View style={styles.actions}>
                    {onBack ? <CollectionBack label="Back" styles={styles} onPress={onBack} /> : null}
                    <ScreenHeading title="Community guidelines" glyph="list"
                        subtitle="How to share safely and what happens when something is reported." />
                </View>
                {guidelines.map(section => (
                    <View key={section.title} style={styles.card}>
                        <Text accessibilityRole="header" style={styles.cardTitle}>{section.title}</Text>
                        {section.details.map(detail => <Text key={detail} style={styles.muted}>{detail}</Text>)}
                    </View>
                ))}
                {onUnderstand ? <CollectionButton label="I understand" tone="primary" styles={styles} onPress={onUnderstand} /> : null}
            </ScrollView>
        </SafeAreaView>
    );
}

export function SignupGuidelines({ onUnderstand, onDismiss }: { onUnderstand: () => void; onDismiss: () => void }) {
    return (
        <Modal animationType="slide" onRequestClose={onDismiss}>
            <Guidelines onUnderstand={onUnderstand} />
        </Modal>
    );
}
