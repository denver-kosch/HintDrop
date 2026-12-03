import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Keyboard, Pressable, Text, TextInput, TouchableOpacity, View } from 'react-native';
import ListModalFrame from '@/components/modals/listModalFrame';
import apiCall from '@/services/apiCall';
import { useListModalStyles } from '@/styles';
import type { ShareListModalProps } from '@/types';

type Recipient = { username: string; profilePic?: string };
type SearchState = { query: string; users: Recipient[]; error?: string };
type Member = { id: number; username: string; role: 'viewer' | 'editor' };

const ShareListModal = ({ onClose, list }: ShareListModalProps) => {
    const styles = useListModalStyles();
    const [search, setSearch] = useState('');
    const [result, setResult] = useState<SearchState>();
    const [retry, setRetry] = useState(0);
    const [selected, setSelected] = useState<Recipient>();
    const [sharedWith, setSharedWith] = useState('');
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
                if (!controller.signal.aborted) setMembersError('Couldn’t load who has access.');
            });
        return () => controller.abort();
    }, [list.id, membersRefresh]);

    useEffect(() => {
        if (!allowed || !query || selected || sharedWith || removeTarget) return;
        const controller = new AbortController();
        const timer = setTimeout(async () => {
            try {
                const { users } = await apiCall<{ users: Recipient[] }>('users/find', { body: { query }, signal: controller.signal });
                if (!controller.signal.aborted) setResult({ query, users });
            } catch {
                if (!controller.signal.aborted) setResult({ query, users: [], error: 'Couldn’t search for users. Try again.' });
            }
        }, 300);
        return () => { clearTimeout(timer); controller.abort(); };
    }, [allowed, query, retry, selected, sharedWith, removeTarget]);

    const close = () => {
        if (!submitting.current) onClose();
    };

    const share = async () => {
        if (!allowed || !selected || submitting.current) return;
        submitting.current = true;
        setSharing(true);
        setError('');
        try {
            await apiCall(`lists/${list.id}/share`, { method: 'POST', body: { username: selected.username, role: 'viewer' } });
            setSharedWith(selected.username);
            setMembers(undefined);
            setMembersError('');
            setMembersRefresh(value => value + 1);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Couldn’t share this list. Try again.');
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
            setRemoveError(err instanceof Error ? err.message : 'Couldn’t remove access. Try again.');
        } finally {
            submitting.current = false;
            setRemoving(false);
        }
    };

    const current = result?.query === query ? result : undefined;
    const avatar = (user: Recipient) => (
        <View style={styles.recipientAvatar}>
            <Text style={styles.recipientInitial}>{user.username[0]?.toUpperCase()}</Text>
            {user.profilePic ? <Image source={{ uri: user.profilePic }} style={styles.recipientPhoto} /> : null}
        </View>
    );

    return (
        <ListModalFrame title="Share list" glyph="share" subtitle={list.name} onClose={close}>
            {removeTarget ? (
                <>
                    <View style={styles.recipientInfo}>
                        <Text style={styles.label}>Remove access for @{removeTarget.username}?</Text>
                        <Text style={styles.hint}>They’ll no longer be able to open this list or its gifts.</Text>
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
            ) : (
                <>
                    {(!selected && (!query || !allowed)) || sharedWith ? (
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
                            ) : members.length === 0 ? <Text style={styles.hint}>This list hasn’t been shared with anyone.</Text> : (
                                members.map(member => (
                                    <View key={member.id} style={styles.recipientRow}>
                                        {avatar(member)}
                                        <View style={styles.memberIdentity}>
                                            <Text style={styles.label}>@{member.username}</Text>
                                            <Text style={styles.hint}>{member.role === 'editor' ? 'Can edit' : 'Can view'}</Text>
                                        </View>
                                        <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Remove access for @${member.username}`}
                                            style={styles.memberRemove}
                                            onPress={() => {
                                                setRemoveError('');
                                                setRemovedName('');
                                                setRemoveTarget(member);
                                                if (sharedWith === member.username) {
                                                    setSharedWith('');
                                                    setSelected(undefined);
                                                    setSearch('');
                                                    setResult(undefined);
                                                }
                                            }}>
                                            <Text style={styles.dialogDangerText}>Remove</Text>
                                        </TouchableOpacity>
                                    </View>
                                ))
                            )}
                        </View>
                    ) : null}
                    {!allowed ? (
                        <View style={styles.recipientInfo}>
                            <Text style={styles.label}>New shares are off</Text>
                            <Text style={styles.hint}>Turn on “Allow new shares” in Edit list before sharing with someone new.</Text>
                        </View>
                    ) : sharedWith ? (
                        <View style={styles.recipientInfo} accessibilityLiveRegion="polite">
                            <Text style={styles.label}>List shared</Text>
                            <Text style={styles.hint}>@{sharedWith} can now view this list.</Text>
                        </View>
                    ) : selected ? (
                        <>
                            <View style={styles.recipientInfo}>
                                <Text style={styles.label}>Share with</Text>
                                <View style={styles.recipientIdentity}>
                                    {avatar(selected)}
                                    <Text style={styles.recipientUsername}>@{selected.username}</Text>
                                </View>
                                <Text style={styles.hint}>They’ll be able to view this list.</Text>
                            </View>
                            <TouchableOpacity accessibilityRole="button" disabled={sharing}
                                accessibilityState={{ disabled: sharing }} style={[styles.secondaryButton, sharing && styles.disabled]}
                                onPress={() => { setSelected(undefined); setError(''); }}>
                                <Text style={styles.secondaryButtonText}>Choose someone else</Text>
                            </TouchableOpacity>
                        </>
                    ) : (
                        <>
                            <View style={styles.dialogField}>
                                <Text style={styles.label}>Recipient username</Text>
                                <TextInput
                                    style={styles.input} placeholder="Search by username" placeholderTextColor={styles.placeholder.color}
                                    accessibilityLabel="Recipient username" autoCapitalize="none" autoCorrect={false} returnKeyType="search"
                                    value={search} onChangeText={value => {
                                        if (value.trim().toLowerCase() !== query) setResult(undefined);
                                        setSearch(value);
                                    }}
                                />
                            </View>
                            {!query ? <Text style={styles.hint}>Type a username to find someone.</Text> : !current ? (
                                <View style={styles.recipientIdentity} accessibilityLiveRegion="polite">
                                    <ActivityIndicator color={styles.recipientAccent.color} />
                                    <Text style={styles.hint}>Searching…</Text>
                                </View>
                            ) : current.error ? (
                                <View style={styles.actions}>
                                    <Text accessibilityRole="alert" style={styles.errorText}>{current.error}</Text>
                                    <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton}
                                        onPress={() => { setResult(undefined); setRetry(value => value + 1); }}>
                                        <Text style={styles.secondaryButtonText}>Try again</Text>
                                    </TouchableOpacity>
                                </View>
                            ) : current.users.length === 0 ? (
                                <Text style={styles.hint} accessibilityLiveRegion="polite">No matching usernames.</Text>
                            ) : (
                                <View style={styles.recipientResults}>
                                    {current.users.map(user => {
                                        const alreadyShared = members?.some(member => member.username === user.username);
                                        return (
                                            <Pressable key={user.username} accessibilityRole="button" accessibilityLabel={`Select @${user.username}`}
                                                accessibilityState={{ disabled: alreadyShared }} disabled={alreadyShared}
                                                style={({ pressed }) => [styles.recipientRow, pressed && styles.disabled]}
                                                onPress={() => { Keyboard.dismiss(); setSelected(user); }}>
                                                {avatar(user)}
                                                <Text style={styles.recipientUsername}>@{user.username}</Text>
                                                <Text style={alreadyShared ? styles.hint : styles.recipientAccent}>{alreadyShared ? 'Has access' : 'Select'}</Text>
                                            </Pressable>
                                        );
                                    })}
                                </View>
                            )}
                        </>
                    )}
                    {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
                    <View style={styles.actions}>
                        {allowed && !sharedWith ? (
                            <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: !selected || sharing, busy: sharing }}
                                disabled={!selected || sharing} style={[styles.dialogButton, (!selected || sharing) && styles.disabled]} onPress={share}>
                                <Text style={styles.buttonText}>{sharing ? 'Sharing…' : 'Share list'}</Text>
                            </TouchableOpacity>
                        ) : null}
                        <TouchableOpacity accessibilityRole="button" disabled={sharing} accessibilityState={{ disabled: sharing }}
                            onPress={close} style={[sharedWith ? styles.dialogButton : styles.secondaryButton, sharing && styles.disabled]}>
                            <Text style={sharedWith ? styles.buttonText : styles.secondaryButtonText}>{sharedWith ? 'Done' : allowed ? 'Cancel' : 'Close'}</Text>
                        </TouchableOpacity>
                    </View>
                </>
            )}
        </ListModalFrame>
    );
};

export default ShareListModal;
