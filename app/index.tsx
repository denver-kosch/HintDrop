import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { CollectionButton, CollectionRow } from '@/components/collectionControls';
import ListModalFrame from '@/components/modals/listModalFrame';
import { useAppNavigation } from '@/hooks/appNav';
import { ForwardIcon, HintGlyph } from '@/hooks/icons';
import { useProfile, useToken } from '@/hooks/storeHooks';
import apiCall from '@/services/apiCall';
import { useHomeStyles } from '@/styles';
import type { List } from '@/types';

type HomeList = List & {
    updated_at?: string;
    last_gift_added_at?: string | null;
    gift_count?: number;
    membership?: { last_opened_at?: string | null; pinned_at?: string | null };
};

type HomeLists = { owned: HomeList[]; shared: HomeList[] };
type HomeResult = { token: string; lists?: HomeLists; error?: boolean };
const EMPTY: HomeList[] = [];
const time = (date?: string | null) => (date ? Date.parse(date) || 0 : 0);
const edited = (list: HomeList) => Math.max(time(list.updated_at), time(list.last_gift_added_at));
const title = (list: HomeList) => list.name || 'Untitled list';
const ownership = (list: HomeList, isOwned: boolean) =>
    isOwned ? 'Your list' : list.owner ? `Shared by @${list.owner}` : 'Shared with you';
const giftCount = (count?: number) => count === undefined ? undefined : `${count} ${count === 1 ? 'gift' : 'gifts'}`;

export default function HomePage() {
    const token = useToken();
    const { first_name } = useProfile();
    const navigation = useAppNavigation();
    const styles = useHomeStyles();
    const [result, setResult] = useState<HomeResult>();
    const [retry, setRetry] = useState(0);
    const [choice, setChoice] = useState<{ token: string; id: number }>();
    const [choosing, setChoosing] = useState(false);

    useFocusEffect(useCallback(() => {
        if (!token) {
            setResult(undefined);
            setChoice(undefined);
            setChoosing(false);
            return;
        }
        const controller = new AbortController();
        apiCall<{ lists: HomeLists }>('lists', { body: { include: 'home' }, signal: controller.signal })
            .then(data => { if (!controller.signal.aborted) setResult({ token, lists: data.lists }); })
            .catch(() => { if (!controller.signal.aborted) setResult({ token, error: true }); });
        return () => controller.abort();
    }, [token, retry]));

    const current = result?.token === token ? result : undefined;
    const owned = current?.lists?.owned ?? EMPTY;
    const shared = current?.lists?.shared ?? EMPTY;
    const ownedIds = new Set(owned.map(list => list.id));
    const all = [...owned, ...shared];
    const recent = all.filter(list => time(list.membership?.last_opened_at) > 0)
        .sort((a, b) => time(b.membership?.last_opened_at) - time(a.membership?.last_opened_at))[0];
    const pinned = all.filter(list => time(list.membership?.pinned_at) > 0)
        .sort((a, b) => time(b.membership?.pinned_at) - time(a.membership?.pinned_at)).slice(0, 2);
    const destinations = [...owned].sort((a, b) => edited(b) - edited(a) || title(a).localeCompare(title(b)));
    const destination = (choice?.token === token ? destinations.find(list => list.id === choice?.id) : undefined) ?? destinations[0];
    const open = (list: HomeList) => navigation.navigate('ListDetail', { id: list.id });

    return (
        <SafeAreaView style={styles.safeArea} edges={['top']}>
            <ScrollView style={styles.container} contentContainerStyle={styles.homeContent}>
                <View style={styles.homeIntro}>
                    <Text style={styles.homeBrand}>HintDrop</Text>
                    <Text accessibilityRole="header" style={styles.header}>{token && first_name ? `Hi, ${first_name}` : 'Home'}</Text>
                </View>

                {!token ? (
                    <View style={styles.homeHero}>
                        <View style={styles.homeHeroHeading}>
                            <View style={styles.homeDropMark}><HintGlyph name="drop" color={styles.homeDropColor.color} size={26} /></View>
                            <Text style={[styles.homeHeroTitle, styles.cardContent]}>Good gifts start with a hint.</Text>
                        </View>
                        <Text style={styles.homeHeroCopy}>Log in to make a list and save ideas as they come to you.</Text>
                        <CollectionButton label="Log in" tone="primary" styles={styles} onPress={() => navigation.navigate('Main', { screen: 'Profile' })} />
                    </View>
                ) : !current ? (
                    <ActivityIndicator accessibilityLabel="Loading Home" color={styles.accent.color} />
                ) : current.error ? (
                    <View style={styles.card}>
                        <Text accessibilityRole="alert" style={styles.errorText}>Couldn’t load your lists.</Text>
                        <CollectionButton label="Try again" styles={styles} onPress={() => { setResult(undefined); setRetry(value => value + 1); }} />
                    </View>
                ) : (
                    <>
                        <View style={styles.homeHero}>
                            <View style={styles.homeHeroHeading}>
                                <View style={styles.homeDropMark}><HintGlyph name="drop" color={styles.homeDropColor.color} size={26} /></View>
                                <View style={styles.cardContent}>
                                    <Text accessibilityRole="header" style={styles.homeHeroTitle}>Drop a hint</Text>
                                    <Text style={styles.homeHeroCopy}>{destination ? 'Save a gift idea before you forget it.' : 'Give your gift ideas a place to live.'}</Text>
                                </View>
                            </View>
                            {destination ? (
                                <>
                                    <View style={styles.homeDestination}>
                                        <View style={styles.cardContent}>
                                            <Text style={styles.caption}>Adding to</Text>
                                            <Text style={styles.cardTitle} numberOfLines={2}>{title(destination)}</Text>
                                        </View>
                                        {destinations.length > 1 ? (
                                            <Pressable accessibilityRole="button" accessibilityLabel="Change destination list"
                                                style={({ pressed }) => [styles.homeChange, pressed && styles.pressed]} onPress={() => setChoosing(true)}>
                                                <Text style={styles.backText}>Change</Text>
                                            </Pressable>
                                        ) : null}
                                    </View>
                                    <CollectionButton label="+ Add gift" styles={styles} tone="primary"
                                        onPress={() => navigation.navigate('AddGift', { listId: destination.id })} />
                                </>
                            ) : <CollectionButton label="Create your first list" styles={styles} tone="primary" onPress={() => navigation.navigate('CreateList')} />}
                        </View>

                        {recent ? (
                            <View style={styles.homeSection}>
                                <Text accessibilityRole="header" style={styles.sectionTitle}>Pick up where you left off</Text>
                                <Pressable accessibilityRole="button" style={({ pressed }) => [styles.homeRecent, pressed && styles.pressed]}
                                    onPress={() => open(recent)}>
                                    <View style={styles.cardContent}>
                                        <Text style={styles.homeRecentLabel}>{ownership(recent, ownedIds.has(recent.id))}</Text>
                                        <Text style={styles.homeRecentTitle} numberOfLines={2}>{title(recent)}</Text>
                                        {giftCount(recent.gift_count) ? <Text style={styles.homeCount}>{giftCount(recent.gift_count)}</Text> : null}
                                    </View>
                                    <ForwardIcon size={18} color={styles.chevron.color} />
                                </Pressable>
                            </View>
                        ) : null}

                        {pinned.length ? (
                            <View style={styles.homeSection}>
                                <View style={styles.homeSectionHeading}>
                                    <HintGlyph name="bookmark" color={styles.homeDropColor.color} size={17} />
                                    <Text accessibilityRole="header" style={styles.sectionTitle}>Pinned lists</Text>
                                </View>
                                {pinned.map(list => <CollectionRow key={list.id} title={title(list)} caption={ownership(list, ownedIds.has(list.id))}
                                    styles={styles} onPress={() => open(list)} />)}
                            </View>
                        ) : null}
                    </>
                )}
            </ScrollView>
            {token && choosing && destination && destinations.length > 1 ? (
                <ListModalFrame title="Choose a list" subtitle="Where should your next gift idea go?" onClose={() => setChoosing(false)}>
                    {destinations.map(list => (
                        <CollectionRow key={list.id} title={title(list)} caption={list.id === destination.id ? 'Current destination' : undefined}
                            styles={styles} onPress={() => { setChoice({ token, id: list.id }); setChoosing(false); }} />
                    ))}
                    <CollectionButton label="Cancel" styles={styles} onPress={() => setChoosing(false)} />
                </ListModalFrame>
            ) : null}
        </SafeAreaView>
    );
}
