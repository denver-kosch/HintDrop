import { Pressable, Text, View, type ViewStyle } from 'react-native';
import AvatarPhoto from '@/components/avatarPhoto';
import { BackIcon, ForwardIcon } from '@/hooks/icons';
import type { ListStylesProps } from '@/styles';
import type { GiftPriority } from '@/types';

type ButtonProps = {
    label: string;
    accessibilityLabel?: string;
    badge?: string;
    styles: ListStylesProps;
    onPress: () => void;
    tone?: 'primary' | 'secondary' | 'danger' | 'quietDanger';
    disabled?: boolean;
    style?: ViewStyle;
};

export const CollectionButton = ({ label, accessibilityLabel, badge, styles, onPress, tone = 'secondary', disabled = false, style }: ButtonProps) => (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
        style={({ pressed }) => [
            tone === 'primary' ? styles.button : tone === 'danger' ? styles.dangerButton : tone === 'quietDanger' ? styles.quietDanger : styles.secondaryButton,
            style, badge && styles.buttonWithBadge, (pressed || disabled) && styles.pressed,
        ]}>
        <Text style={[tone === 'primary' ? styles.buttonText : tone === 'danger' || tone === 'quietDanger' ? styles.dangerText : styles.secondaryButtonText,
            badge ? styles.buttonWithBadgeLabel : undefined]}>{label}</Text>
        {badge ? <Text style={styles.buttonBadge} aria-hidden>{badge}</Text> : null}
    </Pressable>
);

export const CollectionBack = ({ label, styles, onPress }: Pick<ButtonProps, 'label' | 'styles' | 'onPress'>) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
        <BackIcon size={18} color={styles.backText.color} />
        <Text style={styles.backText}>{label}</Text>
    </Pressable>
);

type Person = { username: string; profilePic?: string | null; initials?: string | null };

export const PersonAvatar = ({ person, styles }: { person: Person; styles: ListStylesProps }) => (
    <View style={styles.personAvatar} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text style={styles.personInitial}>{person.initials || person.username[0]?.toUpperCase()}</Text>
        <AvatarPhoto path={person.profilePic} style={styles.personPhoto} />
    </View>
);

export const RowActionsButton = ({ label, styles, onPress, disabled = false }: Pick<ButtonProps, 'label' | 'styles' | 'onPress' | 'disabled'>) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
        disabled={disabled} style={({ pressed }) => [styles.rowActionsButton, (pressed || disabled) && styles.pressed]}
        onPress={onPress}>
        <Text style={styles.rowActionsText} accessible={false}>⋯</Text>
    </Pressable>
);

export const CollectionRow = ({ title, subtitle, caption, person, styles, onPress, onActions }: Pick<ButtonProps, 'styles' | 'onPress'> & {
    title: string; subtitle?: string; caption?: string; person?: Person; onActions?: () => void;
}) => {
    const row = (
        <Pressable accessibilityRole="button" onPress={onPress}
            style={({ pressed }) => [onActions ? styles.rowOpenButton : styles.tappableCard, pressed && styles.pressed]}>
            {person ? <PersonAvatar person={person} styles={styles} /> : null}
            <View style={styles.cardContent}>
                <Text style={styles.cardTitle}>{title}</Text>
                {subtitle ? <Text style={styles.muted} numberOfLines={2}>{subtitle}</Text> : null}
                {caption ? <Text style={styles.caption}>{caption}</Text> : null}
            </View>
            <ForwardIcon size={18} color={styles.chevron.color} />
        </Pressable>
    );
    return onActions ? (
        <View style={styles.tappableCardWithActions}>
            {row}
            <RowActionsButton label={`More actions for ${title}`} styles={styles} onPress={onActions} />
        </View>
    ) : row;
};

export const PRIORITY_LABELS: Record<GiftPriority, string> = { low: 'Like', medium: 'Want', high: 'NEED' };
export const formatGiftPrice = (value?: number | string | null) => {
    if (value == null || value === '') return undefined;
    const amount = Number(value);
    return Number.isFinite(amount) ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount) : undefined;
};
