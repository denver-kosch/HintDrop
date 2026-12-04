import { profilePhotoUrl } from '@/services/serverEndpoint';
import { Alert, Text, View, Image, TouchableOpacity, ActivityIndicator, ScrollView } from 'react-native';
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
				return;
			}
			lo();
			setOwnedListsCount(0);
			setSharedListsCount(0);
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
	];
	if (!supabase) settings.push({ label: 'Change password', glyph: 'lock', onPress: () => setPasswordModalVisible(true) });
	const displayName = [profile.first_name, profile.last_name].filter(Boolean).join(' ');
	const initials = ([profile.first_name?.[0], profile.last_name?.[0]].filter(Boolean).join('') || profile.username?.slice(0, 2) || '?').toUpperCase();
	

	return (
		<SafeAreaView style={styles.safeArea} edges={['top']}>
			<ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
				<View style={styles.profileStack}>
					<ScreenHeading title="Profile" glyph="user" />
					<View style={styles.profileHero}>
						<View style={styles.profileIdentity}>
							<View style={styles.avatarShell}>
								<Text style={styles.avatarInitials} accessible={false}>{initials}</Text>
								{profile.profilePic ? <Image source={{ uri: profilePhotoUrl(profile.profilePic) }} style={styles.profilePic} resizeMode="cover" accessibilityLabel="Profile photo" /> : null}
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
					</View>
					<TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} onPress={logout}>
						<Text style={styles.signOutText}>Log out</Text>
					</TouchableOpacity>
				</View>
				<PFPModal visible={pfpMdalVisible} onClose={() => setPfpModalVisible(false)} fetchProfile={fetchProfile} />
				<EditProfileModal visible={editModalVisible} onClose={() => setEditModalVisible(false)} profile={profile} fetchProfile={fetchProfile} />
				<NotificationsModal visible={notificationsModalVisible} onClose={() => setNotificationsModalVisible(false)} />
				<PasswordModal visible={passwordModalVisible} onClose={() => setPasswordModalVisible(false)} />
			</ScrollView>
		</SafeAreaView>
	);
};

export default ProfilePage;
