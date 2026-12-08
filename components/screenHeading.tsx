import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import KindwinkMark from '@/components/kindwinkMark';
import { HintGlyph, type HintGlyphName } from '@/hooks/icons';
import { useScreenHeadingStyles } from '@/styles';

export default function ScreenHeading({ title, subtitle, glyph, tone = 'blue', compact = false, action }: {
    title: string;
    subtitle?: string;
    glyph: HintGlyphName | 'brand';
    tone?: 'blue' | 'violet';
    compact?: boolean;
    action?: ReactNode;
}) {
    const styles = useScreenHeadingStyles();
    const violet = tone === 'violet';
    return (
        <View style={styles.heading}>
            <View style={[styles.mark, compact && styles.compactMark, violet && styles.violetMark, glyph === 'brand' && styles.brandMark]}>
                {glyph === 'brand' ? <KindwinkMark size={compact ? 28 : 38} />
                    : <HintGlyph name={glyph} color={(violet ? styles.violetInk : styles.blueInk).color} size={compact ? 19 : 23} />}
            </View>
            <View style={styles.copy}>
                <Text accessibilityRole="header" style={[styles.title, compact && styles.compactTitle]}>{title}</Text>
                {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
            </View>
            {action}
        </View>
    );
}
