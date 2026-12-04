import {createNativeStackNavigator} from '@react-navigation/native-stack';
import { ActivityIndicator } from 'react-native';
import { Provider, useSelector } from 'react-redux';
import { PersistGate } from 'redux-persist/integration/react';
import { store, persistor, RootState } from '@/store';
import { StatusBar } from "expo-status-bar";
import { NavigationContainer, DarkTheme, DefaultTheme } from '@react-navigation/native';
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


const Stack = createNativeStackNavigator();
const Tabs = createBottomTabNavigator();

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
					borderTopColor: colorScheme === 'dark' ? COLORS.graphite : '#D8D8DF',
					borderTopWidth: 1,
				}
			})}
		>
			<Tabs.Screen name="Home" options={{ headerShown: false }} component={HomePage} />
			<Tabs.Screen name="List" options={{ headerShown: false }} component={ListsPage} />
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
	// { name: 'List', component: ListsPage, options: { headerShown: false } },
	{ name: 'CreateList', component: CreateList, options: { headerShown: false } },
	{ name: 'ListDetail', component: ListDetailsPage, options: { headerShown: false } },
	{ name: 'GiftDetail', component: GiftDetailsPage, options: { headerShown: false } },
	{ name: 'Reservations', component: ReservationsPage, options: { headerShown: false } },
	{ name: 'AddGift', component: AddGiftPage, options: { headerShown: false } },
	{ name: '+not-found', component: NotFoundScreen },
];


export default function RootLayout() {
	const colorScheme = useColorScheme() ?? 'dark';

	return (
		<Provider store={store}>
			<PersistGate loading={<ActivityIndicator/>} persistor={persistor}>
				<SafeAreaProvider>
					<SupabaseSessionGate>
						<NavigationContainer theme={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
							<Stack.Navigator initialRouteName='Main'>
								{Screens.map(({ name, component, options }) => (<Stack.Screen key={name} name={name} component={component} options={options} />))}
							</Stack.Navigator>
							<StatusBar style="auto" />
						</NavigationContainer>
					</SupabaseSessionGate>
				</SafeAreaProvider>
			</PersistGate>
		</Provider>
	);
};