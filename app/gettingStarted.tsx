import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRoute, type RouteProp } from '@react-navigation/native';
import { CollectionBack, CollectionButton, CollectionRow } from '@/components/collectionControls';
import ScreenHeading from '@/components/screenHeading';
import ShoppingGuideStep from '@/components/shoppingGuideStep';
import { useAppNavigation } from '@/hooks/appNav';
import { useProfile, useToken } from '@/hooks/storeHooks';
import apiCall from '@/services/apiCall';
import { useListStyles } from '@/styles';
import type { List, RootStackParamList } from '@/types';

const GettingStartedPage = () => {
    const task = useRoute<RouteProp<RootStackParamList, 'GettingStarted'>>().params?.task;
    const navigation = useAppNavigation();
    const styles = useListStyles();
    const token = useToken();
    const { username } = useProfile();
    const [sharedLists, setSharedLists] = useState<List[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [retry, setRetry] = useState(0);

    useFocusEffect(useCallback(() => {
        if (task !== 'shop' || !token) return;

        const controller = new AbortController();
        setLoading(true);
        setError('');
        apiCall<{ lists: { shared: List[] } }>('lists', { signal: controller.signal })
            .then(result => { if (!controller.signal.aborted) setSharedLists(result.lists.shared); })
            .catch(() => { if (!controller.signal.aborted) setError("Couldn't load the lists shared with you."); })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [task, token, retry]));

    const startList = () => navigation.navigate('CreateList', { guided: true });
    const reloadLists = () => setRetry(value => value + 1);

    const renderStep = () => {
        if (!task) return (
            <>
                <CollectionRow title="Make a gift list" subtitle="Add gift ideas and share them when you're ready." styles={styles}
                    onPress={() => token ? startList() : navigation.push('GettingStarted', { task: 'make' })} />
                <CollectionRow title="Find a gift for someone" subtitle="Open their list and reserve a gift." styles={styles}
                    onPress={() => navigation.push('GettingStarted', { task: 'shop' })} />
            </>
        );
        if (!token) return (
            <View style={styles.card}>
                <Text style={styles.muted}>Log in or create an account to continue. This guide will be here when you're done.</Text>
                <CollectionButton label="Log in or create an account" tone="primary" styles={styles}
                    onPress={() => navigation.navigate('GuideLogin')} />
            </View>
        );
        if (task === 'make') return (
            <View style={styles.card}>
                <Text style={styles.muted}>Start with a name for your list. You can add your first gift on the next screen.</Text>
                <CollectionButton label="Create a list" tone="primary" styles={styles} onPress={startList} />
            </View>
        );
        if (loading) return <ActivityIndicator color={styles.accent.color} accessibilityLabel="Loading shared lists" />;
        if (error) return (
            <View style={styles.card}>
                <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text>
                <CollectionButton label="Try again" styles={styles} onPress={reloadLists} />
            </View>
        );
        if (!sharedLists.length) return (
            <ShoppingGuideStep step={1} title="No lists shared with you yet" styles={styles}>
                <Text style={styles.muted}>Ask the person to share their list with your Kindwink username{username ? ': ' : '.'}
                    {username ? <Text selectable style={styles.cardTitle}>@{username}</Text> : null}
                </Text>
                <Text style={styles.muted}>If someone sent you an invite link, open it to join their list.</Text>
                <CollectionButton label="Check again" styles={styles} onPress={reloadLists} />
            </ShoppingGuideStep>
        );
        return null;
    };

    const title = task === 'make' ? 'Make a gift list' : task === 'shop' ? 'Find a gift for someone' : 'Help me get started';
    const subtitle = !task ? 'What are you here to do?' : undefined;

    return (
        <SafeAreaView style={styles.safeArea} edges={['top']}>
            <FlatList
                style={styles.container}
                contentContainerStyle={styles.content}
                data={task === 'shop' && token && !loading && !error ? sharedLists : []}
                keyExtractor={list => String(list.id)}
                ListHeaderComponent={
                    <>
                        <View style={styles.intro}>
                            <CollectionBack label="Back" styles={styles} onPress={() => navigation.goBack()} />
                            <ScreenHeading title={title} subtitle={subtitle} glyph={task === 'shop' ? 'box' : 'list'} />
                        </View>
                        {task === 'shop' && token && !loading && !error && sharedLists.length > 0 ? (
                            <ShoppingGuideStep step={1} title="Choose their list" styles={styles}>
                                <Text style={styles.muted}>Tap the list shared by the person you're shopping for.</Text>
                            </ShoppingGuideStep>
                        ) : null}
                    </>
                }
                ListEmptyComponent={renderStep() ?? undefined}
                renderItem={({ item: list }) => (
                    <CollectionRow title={list.name || 'Untitled list'} subtitle={list.description}
                        caption={list.owner ? `Shared by @${list.owner}` : undefined} styles={styles}
                        onPress={() => navigation.push('ListDetail', { id: list.id, guide: 'shop' })} />
                )}
            />
        </SafeAreaView>
    );
};

export default GettingStartedPage;
