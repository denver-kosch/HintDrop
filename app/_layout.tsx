import { useEffect } from 'react';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import { ActivityIndicator, Platform } from 'react-native';
import { Provider, useSelector } from 'react-redux';
import { PersistGate } from 'redux-persist/integration/react';
import { store, persistor, RootState } from '@/store';
import { StatusBar } from "expo-status-bar";
import { NavigationContainer, DarkTheme, DefaultTheme, createNavigationContainerRef } from '@react-navigation/native';
import { useColorScheme } from '@/hooks/useColorScheme';
import HomePage from "./index";
import NotFoundScreen from './+not-found';
import ListsPage from './lists';
import ProfilePage from './profile';
import LoginPage from './login';
import GettingStartedPage from './gettingStarted';
import CreateList from './createList';
import ListDetailsPage from './listDetails';
import GiftDetailsPage from './giftDetails';
import ReservationsPage from './reservations';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { HomeIcon, ListIcon, ProfileIcon } from '@/hooks/icons';
import { COLORS } from '../styles';
import AddGiftPage from './addGiftToList';
import SupabaseSessionGate from '@/components/supabaseSessionGate';
import PendingInviteProvider, { usePendingInvite } from '@/components/pendingInvite';
import { isAdminPath } from '@/services/adminPath';
import { isInvitePath } from '@/services/inviteLinks';
import AdminDashboard from './adminDashboard';
import JoinListPage from './joinList';
import ListRequestsPage from './listRequests';
import CommunityGuidelinesPage from './communityGuidelines';
import type { RootStackParamList } from '@/types';


const Stack = createNativeStackNavigator();
const Tabs = createBottomTabNavigator();
const navigationRef = createNavigationContainerRef<RootStackParamList>();

const TabNavigator = () => {
	const colorScheme = useColorScheme() ?? 'dark';
	const token = useSelector((state: RootState) => state.auth.token);

	return (

		<Tabs.Navigator
			screenOptions={({ route }) => ({
				tabBarIcon: ({ color, size }) => {
					switch (route.name) {
						case 'Home': return <HomeIcon color={color} size={size} />;
						case 'List': return <ListIcon color={color} size={size} />;
						case 'Profile': return <ProfileIcon color={color} size={size} />;
					}
				},
				tabBarActiveTintColor: colorScheme === 'dark' ? COLORS.aqua : COLORS.accentInk,
				tabBarLabelStyle: { fontWeight: '600' },
				tabBarInactiveTintColor: colorScheme === 'dark' ? COLORS.muted : COLORS.dimGray,
				tabBarStyle: {
					backgroundColor: colorScheme === 'dark' ? COLORS.void : COLORS.offWhite,
					borderTopColor: colorScheme === 'dark' ? COLORS.graphite : '#DAD8E5',
					borderTopWidth: 1,
				}
			})}
		>
			<Tabs.Screen name="Home" options={{ headerShown: false }} component={HomePage} />
			<Tabs.Screen name="List" options={{ headerShown: false, tabBarLabel: 'Lists' }} component={ListsPage} />
			<Tabs.Screen
				name="Profile"
				options={{
					headerShown: false,
					tabBarLabel: token ? 'Profile' : 'Login', // Change label dynamically
				}}
				component={token ? ProfilePage : LoginPage} // Change component dynamically
			/>
		</Tabs.Navigator>
	);
};

const Screens = [
	{ name: 'Main', component: TabNavigator, options: { headerShown: false } },
	{ name: 'GettingStarted', component: GettingStartedPage, options: { headerShown: false } },
	{ name: 'GuideLogin', component: LoginPage, options: { headerShown: false } },
	{ name: 'AdminDashboard', component: AdminDashboard, options: { headerShown: false } },
	{ name: 'JoinList', component: JoinListPage, options: { headerShown: false } },
	{ name: 'ListRequests', component: ListRequestsPage, options: { headerShown: false } },
	{ name: 'CommunityGuidelines', component: CommunityGuidelinesPage, options: { headerShown: false } },
	// { name: 'List', component: ListsPage, options: { headerShown: false } },
	{ name: 'CreateList', component: CreateList, options: { headerShown: false } },
	{ name: 'ListDetail', component: ListDetailsPage, options: { headerShown: false } },
	{ name: 'GiftDetail', component: GiftDetailsPage, options: { headerShown: false } },
	{ name: 'Reservations', component: ReservationsPage, options: { headerShown: false } },
	{ name: 'AddGift', component: AddGiftPage, options: { headerShown: false } },
	{ name: '+not-found', component: NotFoundScreen },
];


const AppNavigation = () => {
	const colorScheme = useColorScheme() ?? 'dark';
	const { token: invite } = usePendingInvite();
	const openedAdminPage = Platform.OS === 'web' && typeof window !== 'undefined'
	    && isAdminPath(window.location.pathname);
	const openedInvitePage = typeof window !== 'undefined' && isInvitePath(window.location?.pathname ?? '');

	useEffect(() => {
	    if (!openedAdminPage && invite && navigationRef.isReady() && navigationRef.getCurrentRoute()?.name !== 'JoinList') {
	        navigationRef.navigate('JoinList');
	    }
	}, [invite, openedAdminPage]);

	return (
	    <NavigationContainer ref={navigationRef} theme={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
	        <Stack.Navigator initialRouteName={openedAdminPage ? 'AdminDashboard' : invite || openedInvitePage ? 'JoinList' : 'Main'}>
	            {Screens.map(({ name, component, options }) => (<Stack.Screen key={name} name={name} component={component} options={options} />))}
	        </Stack.Navigator>
	        <StatusBar style="auto" />
	    </NavigationContainer>
	);
};

export default function RootLayout() {
	return (
		<Provider store={store}>
			<PersistGate loading={<ActivityIndicator/>} persistor={persistor}>
				<SafeAreaProvider>
					<PendingInviteProvider>
						<SupabaseSessionGate>
							<AppNavigation />
						</SupabaseSessionGate>
					</PendingInviteProvider>
				</SafeAreaProvider>
			</PersistGate>
		</Provider>
	);
};