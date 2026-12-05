import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { CollectionBack, CollectionButton, formatGiftPrice } from '@/components/collectionControls';
import ScreenHeading from '@/components/screenHeading';
import { useAppNavigation } from '@/hooks/appNav';
import { useToken } from '@/hooks/storeHooks';
import { ForwardIcon } from '@/hooks/icons';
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
    const [savingId, setSavingId] = useState<number | null>(null);
    const saving = useRef(false);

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

    const changePurchase = async (gift: ReservedGift) => {
        if (saving.current) return;
        saving.current = true;
        setSavingId(gift.id);
        try {
            const { purchased } = await apiCall<{ purchased: boolean }>(`gifts/${gift.id}/purchase`, {
                method: 'PATCH', body: { purchased: !gift.purchased },
            });
            setGifts(current => current.map(item => item.id === gift.id ? { ...item, purchased } : item));
        } catch (error) {
            Alert.alert('Could not update purchase', error instanceof Error ? error.message : 'Try again in a moment.');
        } finally {
            saving.current = false;
            setSavingId(null);
        }
    };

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
                        <CollectionBack label="Back" styles={styles} onPress={() => navigation.goBack()} />
                        <ScreenHeading title="Your reservations" glyph="bookmark" subtitle="Keep track of the gifts you still need to buy." />
                    </View>
                }
                ListEmptyComponent={renderEmpty()}
                ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
                renderItem={({ item: gift }) => (
                    <View style={[styles.card, gift.purchased && styles.purchasedCard]}>
                        <Pressable accessibilityRole="button" disabled={savingId !== null}
                            style={({ pressed }) => [styles.secondaryRow, { alignItems: 'center', minHeight: 44 }, pressed && styles.pressed]}
                            onPress={() => navigation.navigate('GiftDetail', { id: gift.id })}>
                            <View style={styles.cardContent}>
                                <Text style={styles.cardTitle}>{gift.name}</Text>
                                <Text style={styles.muted}>{gift.list_name}</Text>
                                <Text style={styles.caption}>
                                    {[gift.purchased ? 'Purchased' : 'To buy', formatGiftPrice(gift.price)].filter(Boolean).join(' · ')}
                                </Text>
                            </View>
                            <ForwardIcon size={18} color={styles.chevron.color} />
                        </Pressable>
                        <CollectionButton
                            label={savingId === gift.id ? 'Saving…' : gift.purchased ? 'Mark as not purchased' : 'Mark as purchased'}
                            tone={gift.purchased ? 'secondary' : 'primary'}
                            styles={styles} disabled={savingId !== null} onPress={() => changePurchase(gift)} />
                    </View>
                )}
            />
        </SafeAreaView>
    );
};

export default ReservationsPage;
