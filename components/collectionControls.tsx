import { Pressable, Text, View, type ViewStyle } from 'react-native';
import { BackIcon, ForwardIcon } from '@/hooks/icons';
import type { ListStylesProps } from '@/styles';
import type { GiftPriority } from '@/types';

type ButtonProps = {
    label: string;
    styles: ListStylesProps;
    onPress: () => void;
    tone?: 'primary' | 'secondary' | 'danger' | 'quietDanger';
    disabled?: boolean;
    style?: ViewStyle;
};

export const CollectionButton = ({ label, styles, onPress, tone = 'secondary', disabled = false, style }: ButtonProps) => (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
        style={({ pressed }) => [
            tone === 'primary' ? styles.button : tone === 'danger' ? styles.dangerButton : tone === 'quietDanger' ? styles.quietDanger : styles.secondaryButton,
            style, (pressed || disabled) && styles.pressed,
        ]}>
        <Text style={tone === 'primary' ? styles.buttonText : tone === 'danger' || tone === 'quietDanger' ? styles.dangerText : styles.secondaryButtonText}>{label}</Text>
    </Pressable>
);

export const CollectionBack = ({ label, styles, onPress }: Pick<ButtonProps, 'label' | 'styles' | 'onPress'>) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
        <BackIcon size={18} color={styles.backText.color} />
        <Text style={styles.backText}>{label}</Text>
    </Pressable>
);

export const CollectionRow = ({ title, subtitle, caption, styles, onPress }: Pick<ButtonProps, 'styles' | 'onPress'> & {
    title: string; subtitle?: string; caption?: string;
}) => (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.tappableCard, pressed && styles.pressed]}>
        <View style={styles.cardContent}>
            <Text style={styles.cardTitle}>{title}</Text>
            {subtitle ? <Text style={styles.muted} numberOfLines={2}>{subtitle}</Text> : null}
            {caption ? <Text style={styles.caption}>{caption}</Text> : null}
        </View>
        <ForwardIcon size={18} color={styles.chevron.color} />
    </Pressable>
);

export const PRIORITY_LABELS: Record<GiftPriority, string> = { low: 'Like', medium: 'Want', high: 'NEED' };
export const formatGiftPrice = (value?: number | string | null) => {
    if (value == null || value === '') return undefined;
    const amount = Number(value);
    return Number.isFinite(amount) ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount) : undefined;
};
