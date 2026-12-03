import ScreenHeading from '@/components/screenHeading';
import { useCallback, useState } from 'react';
import { ActivityIndicator, SectionList, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { CollectionButton, CollectionRow } from '@/components/collectionControls';
import { useAppNavigation } from '@/hooks/appNav';
import { useToken } from '@/hooks/storeHooks';
import apiCall from '@/services/apiCall';
import { useListStyles } from '@/styles';
import type { List } from '@/types';

type Lists = { owned: List[]; shared: List[] };
const EMPTY_LISTS: Lists = { owned: [], shared: [] };

const ListsPage = () => {
    const token = useToken();
    const styles = useListStyles();
    const navigation = useAppNavigation();
    const [lists, setLists] = useState<Lists>(EMPTY_LISTS);
    const [loading, setLoading] = useState(Boolean(token));
    const [error, setError] = useState('');
    const [retry, setRetry] = useState(0);

    useFocusEffect(useCallback(() => {
        if (!token) {
            setLists(EMPTY_LISTS);
            setLoading(false);
            setError('');
            return;
        }
        const controller = new AbortController();
        setLoading(true);
        setError('');
        apiCall<{ lists: Lists }>('lists', { signal: controller.signal })
            .then(result => { if (!controller.signal.aborted) setLists(result.lists); })
            .catch(() => { if (!controller.signal.aborted) setError('Couldn’t load your lists.'); })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [token, retry]));

    const sections = !token || loading || error ? [] : [
        { key: 'owned', title: 'Your lists', data: lists.owned, empty: 'No lists yet. Create one to start adding gifts.' },
        { key: 'shared', title: 'Shared with you', data: lists.shared, empty: 'Lists other people share with you will appear here.' },
    ];

    return (
        <SafeAreaView style={styles.safeArea} edges={['top']}>
            <SectionList
                style={styles.container}
                contentContainerStyle={styles.content}
                sections={sections}
                stickySectionHeadersEnabled={false}
                keyExtractor={list => String(list.id)}
                ListHeaderComponent={
                    <View style={styles.intro}>
                        <ScreenHeading title="Lists" glyph="list" subtitle="Your wishlists and the ones shared with you." />
                        {token ? <CollectionButton label="+ New list" styles={styles} tone="primary" onPress={() => navigation.navigate('CreateList')} /> : null}
                        {!token ? (
                            <View style={styles.card}>
                                <Text style={styles.muted}>Log in to create and view your lists.</Text>
                                <CollectionButton label="Log in" styles={styles} onPress={() => navigation.navigate('Main', { screen: 'Profile' })} />
                            </View>
                        ) : loading ? <ActivityIndicator color={styles.accent.color} accessibilityLabel="Loading lists" /> : error ? (
                            <View style={styles.card}>
                                <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text>
                                <CollectionButton label="Try again" styles={styles} onPress={() => setRetry(value => value + 1)} />
                            </View>
                        ) : null}
                    </View>
                }
                renderSectionHeader={({ section }) => (
                    <View style={styles.sectionHeader}>
                        <Text accessibilityRole="header" style={styles.sectionTitle}>{section.title}</Text>
                        <Text style={styles.count}>{section.data.length}</Text>
                    </View>
                )}
                renderItem={({ item, section }) => (
                    <CollectionRow title={item.name || 'Untitled list'} subtitle={item.description}
                        caption={section.key === 'shared' && item.owner ? `By ${item.owner}` : undefined}
                        styles={styles} onPress={() => navigation.navigate('ListDetail', { id: item.id })} />
                )}
                renderSectionFooter={({ section }) => section.data.length === 0 ? (
                    <View style={styles.card}><Text style={styles.muted}>{section.empty}</Text></View>
                ) : null}
            />
        </SafeAreaView>
    );
};

export default ListsPage;
