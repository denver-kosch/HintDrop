import AvatarPhoto from '@/components/avatarPhoto';
import { Alert, Text, View, TouchableOpacity, ActivityIndicator, ScrollView, Platform } from 'react-native';
import ScreenHeading from '@/components/screenHeading';
import { ForwardIcon, HintGlyph, type HintGlyphName } from '@/hooks/icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useProfileStyles } from '@/styles';
import { useCallback, useState } from 'react';
import apiCall from '@/services/apiCall';
import PFPModal from '../components/modals/editPfpModal';
import EditProfileModal from '../components/modals/editProfileModal';
import NotificationsModal from '@/components/modals/notificationsModal';
import PasswordModal from '@/components/modals/editPasswordModal';
import EmailPasswordModal from '@/components/modals/emailPasswordModal';
import DeleteAccountModal from '@/components/modals/deleteAccountModal';
import FeedbackModal from '@/components/modals/feedbackModal';
import BlockedUsersModal from '@/components/modals/blockedUsersModal';
import WhatsChangedModal from '@/components/modals/whatsChangedModal';
import { currentVersion } from '@/services/releaseNotes';
import { applyProfile, logout as lo } from '@/services/storeFuncs';
import { useProfile, useToken } from '@/hooks/storeHooks';
import { useAppNavigation } from '@/hooks/appNav';
import { supabase } from '@/services/supabaseClient';

const ProfilePage = () => {
	const navigation = useAppNavigation();
	const token = useToken();
	const styles = useProfileStyles();
	const profile = useProfile();
	const [pfpMdalVisible, setPfpModalVisible] = useState(false);
	const [editModalVisible, setEditModalVisible] = useState(false);
	const [loading, setLoading] = useState(true);
	const [ownedListsCount, setOwnedListsCount] = useState(0);
	const [sharedListsCount, setSharedListsCount] = useState(0);
	const [notificationsModalVisible, setNotificationsModalVisible] = useState(false);
	const [passwordModalVisible, setPasswordModalVisible] = useState(false);
	const [deleteAccountVisible, setDeleteAccountVisible] = useState(false);
	const [blockedUsersVisible, setBlockedUsersVisible] = useState(false);
	const [feedbackVisible, setFeedbackVisible] = useState(false);
	const [whatsChangedVisible, setWhatsChangedVisible] = useState(false);
	const [canDeleteAccount, setCanDeleteAccount] = useState(false);
	

	const logout = async () => {
		if (supabase) {
			const { error } = await supabase.auth.signOut({ scope: 'local' });
			if (error) { Alert.alert('Could not log out', error.message); return; }
		}
		lo();
		navigation.navigate("Main", { screen: "Home" });
	};
	
	const fetchProfile = async () => {
		setLoading(true);
		await apiCall<any>('users/me')
			.then(response => {
				applyProfile(response.userData);
				setOwnedListsCount(response.ownedListsCount);
				setSharedListsCount(response.sharedListsCount);
			}).catch(err => console.error("Error fetching profile data:", err))
			.finally(() => setLoading(false));
	};

	useFocusEffect(
		useCallback(() => {
			if (token) {
				fetchProfile();
				if (supabase) {
					const controller = new AbortController();
					apiCall<{ available: boolean }>('users/me/deletion', { signal: controller.signal })
						.then(({ available }) => { if (!controller.signal.aborted) setCanDeleteAccount(available); })
						.catch(() => { if (!controller.signal.aborted) setCanDeleteAccount(false); });
					return () => controller.abort();
				}
				return;
			}
			lo();
			setOwnedListsCount(0);
			setSharedListsCount(0);
			setCanDeleteAccount(false);
			navigation.navigate("Main", { screen: "Home" });
		}, [token, navigation])
	);

	if (loading) return (
		<SafeAreaView style={styles.safeArea} edges={['top']}>
			<View style={styles.loadingContainer}>
				<ActivityIndicator color={styles.profileAccent.color} accessibilityLabel="Loading profile" />
			</View>
		</SafeAreaView>
	);

	const settings: { label: string; glyph: HintGlyphName; onPress: () => void }[] = [
		{ label: 'Edit profile', glyph: 'pencil', onPress: () => setEditModalVisible(true) },
		{ label: 'Notification settings', glyph: 'bell', onPress: () => setNotificationsModalVisible(true) },
		{ label: 'Blocked users', glyph: 'lock', onPress: () => setBlockedUsersVisible(true) },
	];
	if (supabase) settings.push(
		{ label: 'Email password', glyph: 'lock', onPress: () => setPasswordModalVisible(true) },
	);
	else settings.push({ label: 'Change password', glyph: 'lock', onPress: () => setPasswordModalVisible(true) });
	const displayName = [profile.first_name, profile.last_name].filter(Boolean).join(' ');
	const initials = ([profile.first_name, profile.last_name].map(name => Array.from(name?.trim().normalize('NFC') ?? '')[0] ?? '').join('') || profile.username?.slice(0, 2) || '?').toUpperCase();
	

	return (
		<SafeAreaView style={styles.safeArea} edges={['top']}>
			<ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
				<View style={styles.profileStack}>
					<ScreenHeading title="Profile" glyph="user" />
					<View style={styles.profileHero}>
						<View style={styles.profileIdentity}>
							<View style={styles.avatarShell}>
								<Text style={styles.avatarInitials} accessible={false}>{initials}</Text>
								<AvatarPhoto path={profile.profilePic} style={styles.profilePic} accessibilityLabel="Profile photo" />
							</View>
							<View style={styles.profileIdentityCopy}>
								<Text style={styles.profileName}>{displayName || (profile.username ? `@${profile.username}` : 'Your profile')}</Text>
								{displayName && profile.username ? <Text style={styles.profileHandle}>@{profile.username}</Text> : null}
							</View>
						</View>
						<TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} onPress={() => setPfpModalVisible(true)}>
							<Text style={styles.secondaryButtonText}>Change photo</Text>
						</TouchableOpacity>
						<View style={styles.statsRow}>
							<TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate("Main", { screen: "List" })} style={styles.statItem}>
								<Text style={styles.statNumber}>{ownedListsCount}</Text><Text style={styles.profileHandle}>Your lists</Text>
							</TouchableOpacity>
							<TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate("Main", { screen: "List" })} style={[styles.statItem, styles.sharedStat]}>
								<Text style={styles.statNumber}>{sharedListsCount}</Text><Text style={styles.profileHandle}>Shared with you</Text>
							</TouchableOpacity>
						</View>
					</View>
					<View style={styles.settingsContainer}>
						<Text style={styles.settingsHeading} accessibilityRole="header">Account settings</Text>
						{settings.map(({label, glyph, onPress}) => (
							<TouchableOpacity key={label} accessibilityRole="button" style={styles.settingsRow} onPress={onPress}>
								<View style={styles.settingsIcon}><HintGlyph name={glyph} color={styles.profileAccent.color} size={17} /></View>
								<Text style={styles.settingsText}>{label}</Text>
								<ForwardIcon color={styles.profileHandle.color} size={17} />
							</TouchableOpacity>
						))}
					</View>
					<View style={styles.settingsContainer}>
						<Text style={styles.settingsHeading} accessibilityRole="header">Help</Text>
						<TouchableOpacity accessibilityRole="button" style={styles.settingsRow}
							onPress={() => navigation.navigate('GettingStarted')}>
							<View style={styles.settingsIcon}><HintGlyph name="list" color={styles.profileAccent.color} size={17} /></View>
							<Text style={styles.settingsText}>Help me get started</Text>
							<ForwardIcon color={styles.profileHandle.color} size={17} />
						</TouchableOpacity>
						<TouchableOpacity accessibilityRole="button" style={styles.settingsRow} onPress={() => navigation.navigate('CommunityGuidelines')}>
							<View style={styles.settingsIcon}><HintGlyph name="check" color={styles.profileAccent.color} size={17} /></View>
							<Text style={styles.settingsText}>Community guidelines</Text>
							<ForwardIcon color={styles.profileHandle.color} size={17} />
						</TouchableOpacity>
						{Platform.OS === 'web' && process.env.EXPO_PUBLIC_HINTDROP_WEB_BETA === '1' ? (
							<TouchableOpacity accessibilityRole="link" style={styles.settingsRow}
								onPress={() => window.open('/privacy/', '_blank', 'noopener,noreferrer')}>
								<View style={styles.settingsIcon}><HintGlyph name="list" color={styles.profileAccent.color} size={17} /></View>
								<Text style={styles.settingsText}>Privacy notice</Text>
								<ForwardIcon color={styles.profileHandle.color} size={17} />
							</TouchableOpacity>
						) : null}
						<TouchableOpacity accessibilityRole="button" style={styles.settingsRow} onPress={() => setFeedbackVisible(true)}>
							<View style={styles.settingsIcon}><HintGlyph name="pencil" color={styles.profileAccent.color} size={17} /></View>
							<Text style={styles.settingsText}>Send feedback</Text>
							<ForwardIcon color={styles.profileHandle.color} size={17} />
						</TouchableOpacity>
					</View>
					<View style={styles.settingsContainer}>
						<Text style={styles.settingsHeading} accessibilityRole="header">About Kindwink</Text>
						<TouchableOpacity accessibilityRole="button" style={styles.settingsRow} onPress={() => setWhatsChangedVisible(true)}>
							<View style={styles.settingsIcon}><HintGlyph name="list" color={styles.profileAccent.color} size={17} /></View>
							<View style={styles.profileIdentityCopy}>
								<Text style={styles.settingsText}>What's changed</Text>
								<Text style={styles.profileHandle}>{currentVersion}</Text>
							</View>
							<ForwardIcon color={styles.profileHandle.color} size={17} />
						</TouchableOpacity>
					</View>
					<View style={styles.settingsContainer}>
						<Text style={styles.settingsHeading} accessibilityRole="header">Account actions</Text>
						<TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} onPress={logout}>
							<Text style={styles.secondaryButtonText}>Log out</Text>
						</TouchableOpacity>
						{canDeleteAccount && profile.username ? (
							<TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} onPress={() => setDeleteAccountVisible(true)}>
								<Text style={styles.deleteAccountText}>Delete account</Text>
							</TouchableOpacity>
						) : null}
					</View>
				</View>
				<PFPModal visible={pfpMdalVisible} onClose={() => setPfpModalVisible(false)} fetchProfile={fetchProfile} />
				<EditProfileModal visible={editModalVisible} onClose={() => setEditModalVisible(false)} profile={profile} fetchProfile={fetchProfile} />
				<NotificationsModal visible={notificationsModalVisible} onClose={() => setNotificationsModalVisible(false)} />
				{passwordModalVisible && (supabase ? <EmailPasswordModal onClose={() => setPasswordModalVisible(false)} />
					: <PasswordModal visible onClose={() => setPasswordModalVisible(false)} />)}
				{feedbackVisible ? <FeedbackModal onClose={() => setFeedbackVisible(false)} /> : null}
				{whatsChangedVisible ? <WhatsChangedModal onClose={() => setWhatsChangedVisible(false)} /> : null}
				{blockedUsersVisible ? <BlockedUsersModal onClose={() => setBlockedUsersVisible(false)} /> : null}
				{deleteAccountVisible && profile.username ? <DeleteAccountModal username={profile.username}
					onClose={() => setDeleteAccountVisible(false)} onDeleted={() => {
						setDeleteAccountVisible(false);
						lo();
						void supabase?.auth.signOut({ scope: 'local' });
						navigation.navigate('Main', { screen: 'Home' });
					}} /> : null}
			</ScrollView>
		</SafeAreaView>
	);
};

export default ProfilePage;
