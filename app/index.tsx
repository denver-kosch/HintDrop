import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { CollectionButton, CollectionRow } from '@/components/collectionControls';
import ListModalFrame from '@/components/modals/listModalFrame';
import ProductLinkCapture from '@/components/productLinkCapture';
import ReportUpdates from '@/components/reportUpdates';
import { supabase } from '@/services/supabaseClient';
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
const EMPTY_LISTS: HomeList[] = [];
const HELP_HIDDEN_KEY = 'hintdrop.homeHelpHidden';
const timestamp = (date?: string | null) => (date ? Date.parse(date) || 0 : 0);
const lastEditedAt = (list: HomeList) => Math.max(timestamp(list.updated_at), timestamp(list.last_gift_added_at));
const listName = (list: HomeList) => list.name || 'Untitled list';
const listCaption = (list: HomeList, isOwned: boolean) => {
    const caption = isOwned ? 'Your list' : list.owner ? `Shared by @${list.owner}` : 'Shared with you';
    return list.is_closed ? 'Closed · ' + caption : list.is_adult ? '18+ · ' + caption : caption;
};
const giftCountLabel = (count?: number) => count === undefined ? undefined : `${count} ${count === 1 ? 'gift' : 'gifts'}`;

export default function HomePage() {
    const token = useToken();
    const { first_name } = useProfile();
    const navigation = useAppNavigation();
    const styles = useHomeStyles();
    const [result, setResult] = useState<HomeResult>();
    const [retry, setRetry] = useState(0);
    const [choice, setChoice] = useState<{ token: string; id: number }>();
    const [choosing, setChoosing] = useState(false);
    const [capturing, setCapturing] = useState(false);
    const [showHelp, setShowHelp] = useState(false);

    useEffect(() => {
        let active = true;
        AsyncStorage.getItem(HELP_HIDDEN_KEY)
            .then(hidden => { if (active) setShowHelp(hidden !== 'yes'); })
            .catch(() => { if (active) setShowHelp(true); });
        return () => { active = false; };
    }, []);

    const hideHelp = () => {
        setShowHelp(false);
        void AsyncStorage.setItem(HELP_HIDDEN_KEY, 'yes').catch(() => {});
    };

    useFocusEffect(useCallback(() => {
        if (!token) {
            setResult(undefined);
            setChoice(undefined);
            setChoosing(false);
            setCapturing(false);
            return;
        }
        const controller = new AbortController();
        apiCall<{ lists: HomeLists }>('lists', { body: { include: 'home' }, signal: controller.signal })
            .then(data => { if (!controller.signal.aborted) setResult({ token, lists: data.lists }); })
            .catch(() => { if (!controller.signal.aborted) setResult({ token, error: true }); });
        return () => controller.abort();
    }, [token, retry]));

    const current = result?.token === token ? result : undefined;
    const ownedLists = current?.lists?.owned ?? EMPTY_LISTS;
    const sharedLists = current?.lists?.shared ?? EMPTY_LISTS;
    const ownedIds = new Set(ownedLists.map(list => list.id));
    const allLists = [...ownedLists, ...sharedLists];
    const recentList = allLists.filter(list => timestamp(list.membership?.last_opened_at) > 0)
        .sort((a, b) => timestamp(b.membership?.last_opened_at) - timestamp(a.membership?.last_opened_at))[0];
    const pinnedLists = allLists.filter(list => timestamp(list.membership?.pinned_at) > 0)
        .sort((a, b) => timestamp(b.membership?.pinned_at) - timestamp(a.membership?.pinned_at)).slice(0, 2);
    const giftLists = ownedLists.filter(list => !list.is_closed).sort((a, b) => lastEditedAt(b) - lastEditedAt(a) || listName(a).localeCompare(listName(b)));
    const destination = (choice?.token === token ? giftLists.find(list => list.id === choice?.id) : undefined) ?? giftLists[0];
    const open = (list: HomeList) => navigation.navigate('ListDetail', { id: list.id });
    const continueWithLink = (productUrl: string) => {
        setCapturing(false);
        if (destination) navigation.navigate('AddGift', { listId: destination.id, productUrl });
        else navigation.navigate('CreateList', { productUrl });
    };

    const renderQuickAdd = () => (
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
                            <Text style={styles.cardTitle} numberOfLines={2}>{listName(destination)}</Text>
                        </View>
                        {giftLists.length > 1 ? (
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
    );

    const renderRecentList = () => {
        if (!recentList) return null;
        const countLabel = giftCountLabel(recentList.gift_count);
        return (
            <View style={styles.homeSection}>
                <Text accessibilityRole="header" style={styles.sectionTitle}>Pick up where you left off</Text>
                <Pressable accessibilityRole="button" style={({ pressed }) => [styles.homeRecent, pressed && styles.pressed]}
                    onPress={() => open(recentList)}>
                    <View style={styles.cardContent}>
                        <Text style={styles.homeRecentLabel}>{listCaption(recentList, ownedIds.has(recentList.id))}</Text>
                        <Text style={styles.homeRecentTitle} numberOfLines={2}>{listName(recentList)}</Text>
                        {countLabel ? <Text style={styles.homeCount}>{countLabel}</Text> : null}
                    </View>
                    <ForwardIcon size={18} color={styles.chevron.color} />
                </Pressable>
            </View>
        );
    };

    const renderPinnedLists = () => {
        if (!pinnedLists.length) return null;
        return (
            <View style={styles.homeSection}>
                <View style={styles.homeSectionHeading}>
                    <HintGlyph name="bookmark" color={styles.homeDropColor.color} size={17} />
                    <Text accessibilityRole="header" style={styles.sectionTitle}>Pinned lists</Text>
                </View>
                {pinnedLists.map(list => <CollectionRow key={list.id} title={listName(list)} caption={listCaption(list, ownedIds.has(list.id))}
                    styles={styles} onPress={() => open(list)} />)}
            </View>
        );
    };

    const renderContent = () => {
        if (!token) return (
            <View style={styles.homeHero}>
                <View style={styles.homeHeroHeading}>
                    <View style={styles.homeDropMark}><HintGlyph name="drop" color={styles.homeDropColor.color} size={26} /></View>
                    <Text style={[styles.homeHeroTitle, styles.cardContent]}>Good gifts start with a hint.</Text>
                </View>
                <Text style={styles.homeHeroCopy}>Log in to make a list and save ideas as they come to you.</Text>
                <CollectionButton label="Log in" tone="primary" styles={styles} onPress={() => navigation.navigate('Main', { screen: 'Profile' })} />
            </View>
        );
        if (!current) return <ActivityIndicator accessibilityLabel="Loading Home" color={styles.accent.color} />;
        if (current.error) return (
            <View style={styles.card}>
                <Text accessibilityRole="alert" style={styles.errorText}>Couldn't load your lists.</Text>
                <CollectionButton label="Try again" styles={styles} onPress={() => { setResult(undefined); setRetry(value => value + 1); }} />
            </View>
        );
        return (
            <>
                {renderQuickAdd()}
                {capturing ? <ProductLinkCapture destination={destination ? listName(destination) : undefined}
                    onContinue={continueWithLink} onCancel={() => setCapturing(false)} /> : (
                    <CollectionButton label="Paste a product link" styles={styles} onPress={() => setCapturing(true)} />
                )}
            </>
        );
    };

    return (
        <SafeAreaView style={styles.safeArea} edges={['top']}>
            <KeyboardAvoidingView style={styles.homeKeyboard} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                <ScrollView style={styles.container} contentContainerStyle={styles.homeContent} keyboardShouldPersistTaps="handled">
                    <View style={styles.homeIntro}>
                        <Text style={styles.homeBrand}>HintDrop</Text>
                        <Text accessibilityRole="header" style={styles.header}>{token && first_name ? `Hi, ${first_name}` : 'Home'}</Text>
                    </View>

                    {token && supabase ? <ReportUpdates /> : null}
                    {renderContent()}
                    {showHelp ? (
                        <View style={styles.homeHelpRow}>
                            <Pressable accessibilityRole="button" style={styles.homeChange}
                                onPress={() => navigation.navigate('GettingStarted')}>
                                <Text style={styles.backText}>Need help?</Text>
                            </Pressable>
                            <Pressable accessibilityRole="button" accessibilityLabel="Hide help link on Home"
                                style={styles.homeChange} onPress={hideHelp}>
                                <Text style={styles.caption}>Hide</Text>
                            </Pressable>
                        </View>
                    ) : null}
                    {token ? (
                        <CollectionRow title="Your reservations" subtitle="See the gifts you've reserved."
                            styles={styles} onPress={() => navigation.navigate('Reservations')} />
                    ) : null}
                    {renderRecentList()}
                    {renderPinnedLists()}
                </ScrollView>
            </KeyboardAvoidingView>
            {token && choosing && destination && giftLists.length > 1 ? (
                <ListModalFrame title="Choose a list" subtitle="Where should your next gift idea go?" onClose={() => setChoosing(false)}>
                    {giftLists.map(list => (
                        <CollectionRow key={list.id} title={listName(list)} caption={list.id === destination.id ? 'Current destination' : undefined}
                            styles={styles} onPress={() => { setChoice({ token, id: list.id }); setChoosing(false); }} />
                    ))}
                    <CollectionButton label="Cancel" styles={styles} onPress={() => setChoosing(false)} />
                </ListModalFrame>
            ) : null}
        </SafeAreaView>
    );
}
