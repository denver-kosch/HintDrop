import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { CollectionBack, CollectionButton, CollectionRow, formatGiftPrice } from '@/components/collectionControls';
import ScreenHeading from '@/components/screenHeading';
import { useAppNavigation } from '@/hooks/appNav';
import { useToken } from '@/hooks/storeHooks';
import apiCall from '@/services/apiCall';
import { useListStyles } from '@/styles';
import type { ReservedGift } from '@/types';

const ReservationsPage = () => {
    const token = useToken();
    const styles = useListStyles();
    const navigation = useAppNavigation();
    const [gifts, setGifts] = useState<ReservedGift[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [retry, setRetry] = useState(0);

    useFocusEffect(useCallback(() => {
        setGifts([]);
        setError('');
        setLoading(Boolean(token));
        if (!token) return;

        const controller = new AbortController();
        apiCall<{ gifts: ReservedGift[] }>('gifts/reservations', { signal: controller.signal })
            .then(result => { if (!controller.signal.aborted) setGifts(result.gifts); })
            .catch(() => { if (!controller.signal.aborted) setError("Couldn't load your reservations."); })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [token, retry]));

    const renderEmpty = () => {
        if (!token) return <View style={styles.card}><Text style={styles.muted}>Log in to see your reservations.</Text></View>;
        if (loading) return <ActivityIndicator color={styles.accent.color} accessibilityLabel="Loading reservations" />;
        if (error) return (
            <View style={styles.card}>
                <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text>
                <CollectionButton label="Try again" styles={styles} onPress={() => setRetry(value => value + 1)} />
            </View>
        );
        return (
            <View style={styles.card}>
                <Text style={styles.cardTitle}>No reserved gifts yet</Text>
                <Text style={styles.muted}>Gifts you reserve on lists shared with you will show up here.</Text>
            </View>
        );
    };

    return (
        <SafeAreaView style={styles.safeArea} edges={['top']}>
            <FlatList
                style={styles.container}
                contentContainerStyle={styles.content}
                data={token && !loading && !error ? gifts : []}
                keyExtractor={gift => String(gift.id)}
                ListHeaderComponent={
                    <View style={styles.intro}>
                        <CollectionBack label="Home" styles={styles} onPress={() => navigation.goBack()} />
                        <ScreenHeading title="Your reservations" glyph="bookmark" subtitle="The gifts you've reserved across shared lists." />
                    </View>
                }
                ListEmptyComponent={renderEmpty()}
                renderItem={({ item: gift }) => (
                    <CollectionRow title={gift.name} subtitle={gift.list_name} caption={formatGiftPrice(gift.price)}
                        styles={styles} onPress={() => navigation.navigate('GiftDetail', { id: gift.id })} />
                )}
            />
        </SafeAreaView>
    );
};

export default ReservationsPage;
