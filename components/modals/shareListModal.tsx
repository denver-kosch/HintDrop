import { profilePhotoUrl } from '@/services/serverEndpoint';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Keyboard, Pressable, Text, TextInput, TouchableOpacity, View } from 'react-native';
import ListModalFrame from '@/components/modals/listModalFrame';
import InviteLinksCard from '@/components/modals/inviteLinksCard';
import ExportWishlist from '@/components/modals/exportWishlist';
import apiCall from '@/services/apiCall';
import { useListModalStyles } from '@/styles';
import type { ShareListModalProps } from '@/types';

type Recipient = { username: string; profilePic?: string | null };
type SearchState = { query: string; users: Recipient[]; error?: string };
type Member = Recipient & { id: number; role: 'viewer' | 'editor' };

const ShareListModal = ({ onClose, list }: ShareListModalProps) => {
    const styles = useListModalStyles();
    const [search, setSearch] = useState('');
    const [exporting, setExporting] = useState(false);
    const [result, setResult] = useState<SearchState>();
    const [retry, setRetry] = useState(0);
    const [selected, setSelected] = useState<Recipient>();
    const [requestedFor, setRequestedFor] = useState('');
    const [sharing, setSharing] = useState(false);
    const [error, setError] = useState('');
    const [members, setMembers] = useState<Member[]>();
    const [membersError, setMembersError] = useState('');
    const [membersRefresh, setMembersRefresh] = useState(0);
    const [removeTarget, setRemoveTarget] = useState<Member>();
    const [removing, setRemoving] = useState(false);
    const [removeError, setRemoveError] = useState('');
    const [removedName, setRemovedName] = useState('');
    const submitting = useRef(false);
    const query = search.trim().toLowerCase();
    const allowed = list.is_shareable === true;

    useEffect(() => {
        const controller = new AbortController();
        apiCall<{ members: Member[] }>(`lists/${list.id}/members`, { signal: controller.signal })
            .then(result => {
                if (!controller.signal.aborted) {
                    setMembers(result.members);
                    setMembersError('');
                }
            })
            .catch(() => {
                if (!controller.signal.aborted) setMembersError("Couldn't load who has access.");
            });
        return () => controller.abort();
    }, [list.id, membersRefresh]);

    useEffect(() => {
        if (!allowed || !query || selected || requestedFor || removeTarget) return;
        const controller = new AbortController();
        const timer = setTimeout(async () => {
            try {
                const { users } = await apiCall<{ users: Recipient[] }>('users/find', { body: { query }, signal: controller.signal });
                if (!controller.signal.aborted) setResult({ query, users });
            } catch {
                if (!controller.signal.aborted) setResult({ query, users: [], error: "Couldn't search for users. Try again." });
            }
        }, 300);
        return () => { clearTimeout(timer); controller.abort(); };
    }, [allowed, query, retry, selected, requestedFor, removeTarget]);

    const close = () => {
        if (!submitting.current) onClose();
    };

    const share = async () => {
        if (!allowed || !selected || submitting.current) return;
        submitting.current = true;
        setSharing(true);
        setError('');
        try {
            await apiCall(`lists/${list.id}/share-requests`, { method: 'POST', body: { username: selected.username, role: 'viewer' } });
            setRequestedFor(selected.username);
            setMembers(undefined);
            setMembersError('');
            setMembersRefresh(value => value + 1);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't share this list. Try again.");
        } finally {
            submitting.current = false;
            setSharing(false);
        }
    };

    const removeAccess = async () => {
        if (!removeTarget || submitting.current) return;
        submitting.current = true;
        setRemoving(true);
        setRemoveError('');
        try {
            await apiCall(`lists/${list.id}/members/${removeTarget.id}`, { method: 'DELETE' });
            setMembers(currentMembers => currentMembers?.filter(member => member.id !== removeTarget.id));
            setRemovedName(removeTarget.username);
            setRemoveTarget(undefined);
        } catch (err) {
            setRemoveError(err instanceof Error ? err.message : "Couldn't remove access. Try again.");
        } finally {
            submitting.current = false;
            setRemoving(false);
        }
    };

    const searchResult = result?.query === query ? result : undefined;
    const avatar = (user: Recipient) => (
        <View style={styles.recipientAvatar}>
            <Text style={styles.recipientInitial}>{user.username[0]?.toUpperCase()}</Text>
            {user.profilePic ? <Image source={{ uri: profilePhotoUrl(user.profilePic) }} style={styles.recipientPhoto} /> : null}
        </View>
    );

    const startRemoving = (member: Member) => {
        setRemoveError('');
        setRemovedName('');
        setRemoveTarget(member);

        if (requestedFor === member.username) {
            setRequestedFor('');
            setSelected(undefined);
            setSearch('');
            setResult(undefined);
        }
    };

    const changeSearch = (value: string) => {
        if (value.trim().toLowerCase() !== query) setResult(undefined);
        setSearch(value);
    };

    const renderRemoveConfirmation = () => {
        if (!removeTarget) return null;
        return (
            <>
                <View style={styles.recipientInfo}>
                    <Text style={styles.label}>Remove access for @{removeTarget.username}?</Text>
                    <Text style={styles.hint}>They'll no longer be able to open this list or its gifts.</Text>
                </View>
                {removeError ? <Text accessibilityRole="alert" style={styles.errorText}>{removeError}</Text> : null}
                <View style={styles.actions}>
                    <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: removing, busy: removing }}
                        disabled={removing} style={[styles.dialogDangerButton, removing && styles.disabled]} onPress={removeAccess}>
                        <Text style={styles.dialogDangerText}>{removing ? 'Removing…' : 'Remove access'}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity accessibilityRole="button" disabled={removing} accessibilityState={{ disabled: removing }}
                        style={[styles.secondaryButton, removing && styles.disabled]} onPress={() => setRemoveTarget(undefined)}>
                        <Text style={styles.secondaryButtonText}>Keep access</Text>
                    </TouchableOpacity>
                </View>
            </>
        );
    };

    const renderPeopleWithAccess = () => (
        <View style={styles.recipientResults}>
            <Text style={styles.label} accessibilityRole="header">People with access</Text>
            {removedName ? <Text style={styles.hint} accessibilityLiveRegion="polite">Removed access for @{removedName}.</Text> : null}
            {membersError ? (
                <View style={styles.actions}>
                    <Text accessibilityRole="alert" style={styles.errorText}>{membersError}</Text>
                    <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton}
                        onPress={() => { setMembersError(''); setMembersRefresh(value => value + 1); }}>
                        <Text style={styles.secondaryButtonText}>Retry loading access</Text>
                    </TouchableOpacity>
                </View>
            ) : !members ? (
                <View style={styles.recipientIdentity} accessibilityLiveRegion="polite">
                    <ActivityIndicator color={styles.recipientAccent.color} />
                    <Text style={styles.hint}>Loading access…</Text>
                </View>
            ) : members.length === 0 ? <Text style={styles.hint}>No one else has access yet.</Text> : (
                members.map(member => (
                    <View key={member.id} style={styles.recipientRow}>
                        {avatar(member)}
                        <View style={styles.memberIdentity}>
                            <Text style={styles.label}>@{member.username}</Text>
                            <Text style={styles.hint}>{member.role === 'editor' ? 'Can edit' : 'Can view'}</Text>
                        </View>
                        <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Remove access for @${member.username}`}
                            style={styles.memberRemove}
                            onPress={() => startRemoving(member)}>
                            <Text style={styles.dialogDangerText}>Remove</Text>
                        </TouchableOpacity>
                    </View>
                ))
            )}
        </View>
    );

    const retrySearch = () => {
        setResult(undefined);
        setRetry(value => value + 1);
    };

    const selectRecipient = (user: Recipient) => {
        Keyboard.dismiss();
        setSelected(user);
    };

    const renderRecipient = (user: Recipient) => {
        const alreadyShared = members?.some(member => member.username === user.username);
        return (
            <Pressable key={user.username} accessibilityRole="button" accessibilityLabel={`Select @${user.username}`}
                accessibilityState={{ disabled: alreadyShared }} disabled={alreadyShared}
                style={({ pressed }) => [styles.recipientRow, pressed && styles.disabled]}
                onPress={() => selectRecipient(user)}>
                {avatar(user)}
                <Text style={styles.recipientUsername}>@{user.username}</Text>
                <Text style={alreadyShared ? styles.hint : styles.recipientAccent}>{alreadyShared ? 'Has access' : 'Select'}</Text>
            </Pressable>
        );
    };

    const renderSearchResults = () => {
        if (!query) return <Text style={styles.hint}>Type a username to find someone.</Text>;
        if (!searchResult) return (
            <View style={styles.recipientIdentity} accessibilityLiveRegion="polite">
                <ActivityIndicator color={styles.recipientAccent.color} />
                <Text style={styles.hint}>Searching…</Text>
            </View>
        );
        if (searchResult.error) return (
            <View style={styles.actions}>
                <Text accessibilityRole="alert" style={styles.errorText}>{searchResult.error}</Text>
                <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} onPress={retrySearch}>
                    <Text style={styles.secondaryButtonText}>Try again</Text>
                </TouchableOpacity>
            </View>
        );
        if (searchResult.users.length === 0) {
            return <Text style={styles.hint} accessibilityLiveRegion="polite">No matching usernames.</Text>;
        }
        return (
            <View style={styles.recipientResults}>
                {searchResult.users.map(renderRecipient)}
            </View>
        );
    };

    const renderSharing = () => {
        if (!allowed) return (
            <View style={styles.recipientInfo}>
                <Text style={styles.label}>New shares are off</Text>
                <Text style={styles.hint}>Turn on “Allow new shares” in Edit list before sharing with someone new.</Text>
            </View>
        );
        if (requestedFor) return (
            <View style={styles.recipientInfo} accessibilityLiveRegion="polite">
                <Text style={styles.label}>Request sent</Text>
                <Text style={styles.hint}>@{requestedFor} won't see this list unless they accept.</Text>
            </View>
        );
        if (selected) return (
            <>
                <View style={styles.recipientInfo}>
                    <Text style={styles.label}>Share with</Text>
                    <View style={styles.recipientIdentity}>
                        {avatar(selected)}
                        <Text style={styles.recipientUsername}>@{selected.username}</Text>
                    </View>
                    <Text style={styles.hint}>They can accept or decline in List Requests.</Text>
                </View>
                <TouchableOpacity accessibilityRole="button" disabled={sharing}
                    accessibilityState={{ disabled: sharing }} style={[styles.secondaryButton, sharing && styles.disabled]}
                    onPress={() => { setSelected(undefined); setError(''); }}>
                    <Text style={styles.secondaryButtonText}>Choose someone else</Text>
                </TouchableOpacity>
            </>
        );
        return (
            <>
                <View style={styles.dialogField}>
                    <Text style={styles.label}>Recipient username</Text>
                    <TextInput
                        style={styles.input} placeholder="Search by username" placeholderTextColor={styles.placeholder.color}
                        accessibilityLabel="Recipient username" autoCapitalize="none" autoCorrect={false} returnKeyType="search"
                        value={search} onChangeText={changeSearch}
                    />
                </View>
                {renderSearchResults()}
            </>
        );
    };

    const showPeopleWithAccess = Boolean(requestedFor) || (!selected && (!query || !allowed));
    return (
        <ListModalFrame title={exporting ? 'Export wishlist' : 'Share list'} glyph="share" subtitle={list.name} onClose={close}>
            {exporting ? <ExportWishlist listId={list.id} onBack={() => setExporting(false)} /> : <>
                {!removeTarget && !selected && !query ? (
                    <View style={styles.recipientInfo}>
                        <Text accessibilityRole="header" style={styles.label}>Send to someone without HintDrop</Text>
                        <Text style={styles.hint}>Send the wishlist as text. They won't need an invite, an account, or an iPhone.</Text>
                        <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} onPress={() => setExporting(true)}>
                            <Text style={styles.secondaryButtonText}>Export wishlist</Text>
                        </TouchableOpacity>
                    </View>
                ) : null}
                {list.is_adult ? <View style={styles.dialogPrivacy}>
                    <Text style={styles.hint}>18+ list. Only share it with adults. Recipients must confirm their age before seeing it.</Text>
                </View> : null}
                {removeTarget ? renderRemoveConfirmation() : (
                    <>
                        {showPeopleWithAccess ? renderPeopleWithAccess() : null}
                        {!selected && !query ? <InviteLinksCard listId={list.id} allowed={allowed} /> : null}
                        {renderSharing()}
                        {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
                        <View style={styles.actions}>
                            {allowed && !requestedFor ? (
                                <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: !selected || sharing, busy: sharing }}
                                    disabled={!selected || sharing} style={[styles.dialogButton, (!selected || sharing) && styles.disabled]} onPress={share}>
                                    <Text style={styles.buttonText}>{sharing ? 'Sending…' : 'Send request'}</Text>
                                </TouchableOpacity>
                            ) : null}
                            <TouchableOpacity accessibilityRole="button" disabled={sharing} accessibilityState={{ disabled: sharing }}
                                onPress={close} style={[requestedFor ? styles.dialogButton : styles.secondaryButton, sharing && styles.disabled]}>
                                <Text style={requestedFor ? styles.buttonText : styles.secondaryButtonText}>{requestedFor ? 'Done' : allowed ? 'Cancel' : 'Close'}</Text>
                            </TouchableOpacity>
                        </View>
                    </>
                )}
            </>}
        </ListModalFrame>
    );
};

export default ShareListModal;
