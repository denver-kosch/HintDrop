import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import type { ListStylesProps } from '@/styles';

export default function ShoppingGuideStep({ step, title, children, styles }: {
    step: 1 | 2 | 3;
    title: string;
    children: ReactNode;
    styles: ListStylesProps;
}) {
    return (
        <View style={[styles.card, styles.shoppingGuideCard]}>
            <Text style={styles.shoppingGuideStep}>Step {step} of 3</Text>
            <Text accessibilityRole="header" style={styles.cardTitle}>{title}</Text>
            {children}
        </View>
    );
}
