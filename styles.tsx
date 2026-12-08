import { useMemo } from 'react';
import { ColorSchemeName, ImageStyle, StyleSheet, TextStyle, ViewStyle } from 'react-native';
import { EdgeInsets, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColorScheme } from '@/hooks/useColorScheme';

/**
 * Kindwink theme
 *
 * Note: React Native StyleSheet cannot create real gradients.
 * Use DROPLET_GRADIENT with expo-linear-gradient in components:
 *
 * <LinearGradient
 *   colors={DROPLET_GRADIENT.colors}
 *   start={DROPLET_GRADIENT.start}
 *   end={DROPLET_GRADIENT.end}
 *   style={...}
 * />
 */

export const COLORS = {
	void: '#151834',
	jet: '#202445',
	onyx: '#2A2F55',
	graphite: '#42496C',
	dimGray: '#666673',

	white: '#FBFAFF',
	offWhite: '#F7F5FB',
	muted: '#C4C8DE',

	crayolaBlue: '#584CC4',
	actionBlue: '#4F46B8',
	accentInk: '#40378D',
	glowBlue: '#A9B6FF',
	aqua: '#C6CEFF',
	lavender: '#B6A6F2',
	softLavender: '#E9E3FA',

	cornsilk: '#FFF9EE',
	umber: '#7F675B',

	danger: '#FF5C7A',
	success: '#41D39E',
} as const;

export const SPACING = {
	xs: 4,
	sm: 8,
	md: 12,
	lg: 16,
	xl: 20,
	xxl: 28,
	xxxl: 40,
} as const;

export const RADIUS = {
	sm: 8,
	md: 12,
	lg: 16,
	xl: 24,
	round: 999,
} as const;

export const DROPLET_GRADIENT = {
	colors: [COLORS.aqua, COLORS.glowBlue, COLORS.crayolaBlue, COLORS.lavender] as const,
	start: { x: 0.5, y: 1 },
	end: { x: 0.5, y: 0 },
} as const;

export const APP_BACKGROUND_GRADIENT = {
	colors: [COLORS.void, COLORS.jet, COLORS.onyx] as const,
	start: { x: 0, y: 0 },
	end: { x: 1, y: 1 },
} as const;

const getTheme = (colorScheme: ColorSchemeName) => {
	const isDark = colorScheme !== 'light';

	return {
		isDark,
		text: isDark ? COLORS.white : '#151518',
		mutedText: isDark ? COLORS.muted : '#50546A',
		background: isDark ? COLORS.void : COLORS.offWhite,
		surface: isDark ? COLORS.jet : '#FFFFFF',
		elevatedSurface: isDark ? COLORS.onyx : COLORS.cornsilk,
		border: isDark ? COLORS.graphite : '#DAD8E5',
		accent: COLORS.crayolaBlue,
		accentGlow: COLORS.glowBlue,
		inputBackground: isDark ? COLORS.onyx : '#FFFFFF',
		placeholder: isDark ? '#A0A4B1' : '#656877',
		danger: COLORS.danger,
		blueMark: isDark ? '#343B70' : '#E8E7FC',
		blueTile: isDark ? '#292D51' : '#EFEEFC',
		violetTile: isDark ? '#352C52' : '#F0EAFF',
		violetInk: isDark ? '#D7C9FF' : '#513B87',
		blueBorder: isDark ? '#4F588D' : '#C8C9EE',
		dangerInk: isDark ? COLORS.danger : '#9E2144',
	} as const;
};

const withSafeBottom = (insets: EdgeInsets, minimum: number = SPACING.xl) => Math.max(insets.bottom, minimum);

const createBaseStyles = (colorScheme: ColorSchemeName, insets: EdgeInsets) => {
	const theme = getTheme(colorScheme);

	return StyleSheet.create({
		safeArea: {
			flex: 1,
			backgroundColor: theme.background,
		} satisfies ViewStyle,
		screen: {
			flex: 1,
			width: '100%',
			backgroundColor: theme.background,
		} satisfies ViewStyle,
		container: {
			flex: 1,
			width: '100%',
			alignItems: 'center',
			justifyContent: 'center',
			backgroundColor: theme.background,
			paddingHorizontal: SPACING.xl,
			paddingBottom: withSafeBottom(insets),
		} satisfies ViewStyle,
		scrollView: {
			flex: 1,
			width: '100%',
			backgroundColor: theme.background,
		} satisfies ViewStyle,
		scrollContent: {
			flexGrow: 1,
			width: '100%',
			paddingHorizontal: SPACING.xl,
			paddingTop: SPACING.xl,
			paddingBottom: withSafeBottom(insets),
		} satisfies ViewStyle,
		centeredScrollContent: {
			flexGrow: 1,
			width: '100%',
			alignItems: 'center',
			justifyContent: 'center',
			paddingHorizontal: SPACING.xl,
			paddingVertical: SPACING.xl,
			paddingBottom: withSafeBottom(insets),
		} satisfies ViewStyle,
		header: {
			width: '100%',
			color: theme.text,
			fontSize: 40,
			fontWeight: 'bold',
			textAlign: 'left',
			marginBottom: SPACING.xl,
		} satisfies TextStyle,
		centeredHeader: {
			width: '100%',
			color: theme.text,
			fontSize: 40,
			fontWeight: 'bold',
			textAlign: 'center',
			marginBottom: SPACING.xl,
		} satisfies TextStyle,
		text: {
			color: theme.text,
			fontSize: 16,
		} satisfies TextStyle,
		mutedText: {
			color: theme.mutedText,
			fontSize: 16,
		} satisfies TextStyle,
		errorText: {
			color: theme.danger,
			fontSize: 14,
			marginBottom: SPACING.lg,
			textAlign: 'center',
		} satisfies TextStyle,
		field: {
			width: '100%',
			marginBottom: SPACING.md,
		} satisfies ViewStyle,
		input: {
			width: '100%',
			minHeight: 44,
			borderColor: theme.border,
			borderWidth: 1,
			borderRadius: RADIUS.md,
			paddingHorizontal: SPACING.md,
			color: theme.text,
			backgroundColor: theme.inputBackground,
		} satisfies TextStyle,
		card: {
			backgroundColor: theme.surface,
			borderColor: theme.border,
			borderWidth: 1,
			borderRadius: RADIUS.lg,
			shadowOpacity: theme.isDark ? 0.14 : 0.07,
			shadowRadius: 12,
			shadowOffset: { width: 0, height: 4 },
			elevation: 3,
		} satisfies ViewStyle,
		button: {
			minHeight: 44,
			backgroundColor: theme.accent,
			paddingVertical: SPACING.md,
			paddingHorizontal: SPACING.lg,
			borderRadius: RADIUS.md,
			alignItems: 'center',
			justifyContent: 'center',
			shadowOpacity: theme.isDark ? 0.45 : 0.18,
			shadowRadius: 16,
			shadowOffset: { width: 0, height: 0 },
			elevation: 8,
		} satisfies ViewStyle,
		buttonText: {
			color: COLORS.white,
			textAlign: 'center',
			fontWeight: '700',
			fontSize: 16,
		} satisfies TextStyle,
		secondaryButton: {
			minHeight: 44,
			backgroundColor: theme.elevatedSurface,
			borderColor: theme.border,
			borderWidth: 1,
			paddingVertical: SPACING.md,
			paddingHorizontal: SPACING.lg,
			borderRadius: RADIUS.md,
			alignItems: 'center',
			justifyContent: 'center',
		} satisfies ViewStyle,
		secondaryButtonText: {
			color: theme.text,
			textAlign: 'center',
			fontWeight: '600',
			fontSize: 16,
		} satisfies TextStyle,
		divider: {
			width: '100%',
			height: 1,
			backgroundColor: theme.border,
		} satisfies ViewStyle,
	});
};

const createScreenHeadingStyles = (colorScheme: ColorSchemeName) => {
	const theme = getTheme(colorScheme);
	return StyleSheet.create({
		heading: { flexDirection: 'row', alignItems: 'flex-start', width: '100%', gap: SPACING.md },
		mark: { width: 46, height: 46, borderRadius: RADIUS.md, justifyContent: 'center', alignItems: 'center',
			backgroundColor: theme.blueMark } satisfies ViewStyle,
		compactMark: { width: 38, height: 38 },
		violetMark: { backgroundColor: theme.violetTile },
		brandMark: { backgroundColor: COLORS.void },
		blueInk: { color: theme.isDark ? COLORS.aqua : COLORS.accentInk },
		violetInk: { color: theme.violetInk },
		copy: { flex: 1, minWidth: 0, gap: SPACING.xs, alignSelf: 'center' },
		title: { color: theme.text, fontSize: 32, lineHeight: 38, fontWeight: '700' },
		compactTitle: { fontSize: 24, lineHeight: 30 },
		subtitle: { color: theme.mutedText, fontSize: 14, lineHeight: 20 },
	});
};

const createNotFoundStyles = (colorScheme: ColorSchemeName, insets: EdgeInsets) => {
	const base = createBaseStyles(colorScheme, insets);
	
	return StyleSheet.create({
		text: base.text,
		header: base.header,
		safeArea: base.safeArea,
		container: {
			flex: 1,
			alignItems: 'center',
			justifyContent: 'center',
			padding: SPACING.xl,
		},
		recoveryCard: { ...base.card, width: '100%', maxWidth: 420, padding: SPACING.xl, gap: SPACING.lg },
		title: {
			...base.text,
			fontSize: 20,
			fontWeight: 'bold',
		},
		button: { ...base.button, backgroundColor: COLORS.actionBlue },
		buttonText: base.buttonText
	})
};

const createAdminStyles = (colorScheme: ColorSchemeName, insets: EdgeInsets) => {
	const base = createBaseStyles(colorScheme, insets);
	const theme = getTheme(colorScheme);
	const button = { ...base.secondaryButton, alignSelf: 'flex-start', minHeight: 44,
		backgroundColor: theme.inputBackground, paddingVertical: SPACING.sm } satisfies ViewStyle;
	return StyleSheet.create({
		safeArea: base.safeArea,
		scroll: base.screen,
		content: { ...base.scrollContent, alignItems: 'center', justifyContent: 'flex-start' },
		body: { width: '100%', maxWidth: 1100, gap: SPACING.lg } satisfies ViewStyle,
		heading: { flexBasis: 260, flexGrow: 1, minWidth: 0 } satisfies ViewStyle,
		headerRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
		sectionRow: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACING.lg },
		directory: { flex: 1, minWidth: 0 } satisfies ViewStyle,
		sidebar: { width: '42%', minWidth: 0 } satisfies ViewStyle,
		card: { ...base.card, padding: SPACING.lg, gap: SPACING.md, shadowOpacity: 0, elevation: 0 },
		title: { ...base.text, fontSize: 22, fontWeight: '700' },
		text: base.text,
		strong: { ...base.text, fontWeight: '700' },
		muted: { ...base.mutedText, fontSize: 14, lineHeight: 20 },
		error: { ...base.text, color: theme.dangerInk },
		notice: { ...base.text, color: theme.isDark ? COLORS.aqua : COLORS.accentInk },
		input: { ...base.input, flexShrink: 1 },
		searchInput: { flex: 1, minWidth: 110, width: 'auto' },
		accountFilterRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: SPACING.lg },
		accountFilterGroup: { maxWidth: '100%', gap: SPACING.xs },
		controls: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm, alignItems: 'center' },
		tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm, padding: SPACING.sm, borderWidth: 1,
			borderColor: theme.border, borderRadius: RADIUS.md, backgroundColor: theme.surface },
		button,
		buttonText: { ...base.secondaryButtonText, fontSize: 14 },
		primary: { ...button, backgroundColor: COLORS.actionBlue, borderColor: COLORS.actionBlue },
		primaryText: { ...base.buttonText, fontSize: 14 },
		active: { backgroundColor: theme.blueTile, borderColor: theme.blueBorder },
		activeText: { color: theme.isDark ? COLORS.aqua : COLORS.accentInk },
		disabled: { opacity: 0.55 },
		row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center',
			gap: SPACING.sm, borderTopWidth: 1, borderColor: theme.border, paddingVertical: SPACING.sm },
		rowCopy: { flex: 1, minWidth: 0, gap: SPACING.xs },
		accountHeading: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, flexShrink: 1, minWidth: 0 },
		accountName: { flexShrink: 1 },
		accountAvatar: { width: 40, height: 40, flexShrink: 0, borderRadius: RADIUS.round, overflow: 'hidden',
			alignItems: 'center', justifyContent: 'center', backgroundColor: theme.blueTile },
		accountPhoto: { width: '100%', height: '100%' },
		accountInitials: { ...base.text, fontSize: 14, fontWeight: '700', color: theme.isDark ? COLORS.aqua : COLORS.accentInk },
		badge: { ...base.text, alignSelf: 'flex-start', borderRadius: RADIUS.round, backgroundColor: theme.blueTile,
			color: theme.isDark ? COLORS.aqua : COLORS.accentInk, paddingHorizontal: SPACING.sm, paddingVertical: SPACING.xs,
			fontSize: 12, fontWeight: '700' },
		reviewGift: { borderTopWidth: 1, borderColor: theme.border, paddingTop: SPACING.md, gap: SPACING.sm },
		reviewPhoto: { width: 180, height: 180, borderRadius: RADIUS.md, backgroundColor: theme.inputBackground },
		countButton: { flexDirection: 'row', gap: SPACING.sm },
		requestCount: { minWidth: 20, height: 20, borderRadius: RADIUS.round, paddingHorizontal: SPACING.xs,
			alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.actionBlue },
		requestCountText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
		suspendedBadge: { backgroundColor: theme.isDark ? '#3C2C20' : '#FFF1D6', color: theme.isDark ? '#FFD89A' : '#694500' },
		metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
		metric: { flexGrow: 1, flexBasis: '45%', borderRadius: RADIUS.sm, backgroundColor: theme.blueTile, padding: SPACING.sm },
		dangerPanel: { backgroundColor: theme.isDark ? '#341F2A' : '#FFF3F5', borderRadius: RADIUS.md,
			borderWidth: 1, borderColor: theme.isDark ? '#714053' : '#E6B4C2', padding: SPACING.md, gap: SPACING.sm },
		dangerText: { ...base.text, color: theme.isDark ? '#FFBBD0' : '#861B3D', fontSize: 14, lineHeight: 20 },
		dangerButton: { ...button, backgroundColor: '#A51D40', borderColor: '#A51D40' },
		dangerDisabled: { backgroundColor: theme.inputBackground, borderColor: theme.border },
		dangerDisabledText: { ...base.mutedText, fontSize: 14, fontWeight: '700' },
	});
};

const createLoginStyles = (colorScheme: ColorSchemeName, insets: EdgeInsets) => {
	const base = createBaseStyles(colorScheme, insets);

	return StyleSheet.create({
		safeArea: base.safeArea,
		container: base.screen,
		scrollContent: { ...base.scrollContent, flexGrow: 1, justifyContent: 'center', alignItems: 'center' },
		authStack: { width: '100%', maxWidth: 420, gap: SPACING.lg },
		socialButtons: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: SPACING.md },
		googleButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' } satisfies ViewStyle,
		googleButtonImage: { width: 40, height: 40 },
		form: {
			...base.card,
			width: '100%',
			maxWidth: 420,
			padding: SPACING.xl,
			gap: SPACING.md,
		} satisfies ViewStyle,
		field: { gap: SPACING.sm },
		header: base.centeredHeader,
		text: { ...base.text, fontWeight: '600' },
		input: base.input,
		button: { ...base.button, backgroundColor: COLORS.actionBlue },
		buttonText: base.buttonText,
		secondaryButton: base.secondaryButton,
		secondaryButtonText: base.secondaryButtonText,
		errorText: base.errorText,
		placeholder: { color: getTheme(colorScheme).placeholder },
	});
};

const createProfileStyles = (colorScheme: ColorSchemeName, insets: EdgeInsets) => {
	const base = createBaseStyles(colorScheme, insets);
	const theme = getTheme(colorScheme);
	const tint = theme.blueTile;
	const accent = theme.isDark ? COLORS.aqua : COLORS.accentInk;

	return StyleSheet.create({
		safeArea: base.safeArea,
		scrollView: base.scrollView,
		scrollContent: { ...base.scrollContent, alignItems: 'center' },
		profileStack: { width: '100%', maxWidth: 520, gap: SPACING.lg },
		loadingContainer: base.container,
		profileAccent: { color: accent },
		profileHero: { ...base.card, gap: SPACING.md, borderRadius: RADIUS.xl, padding: SPACING.lg,
			backgroundColor: theme.isDark ? '#252A50' : '#EEEDFA', borderColor: theme.blueBorder } satisfies ViewStyle,
		profileIdentity: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
		profileIdentityCopy: { flex: 1, minWidth: 0, gap: SPACING.xs },
		avatarShell: { width: 72, height: 72, borderRadius: RADIUS.round, overflow: 'hidden', alignItems: 'center', justifyContent: 'center',
			backgroundColor: theme.isDark ? '#343B70' : '#E2E3FA' } satisfies ViewStyle,
		avatarInitials: { color: accent, fontSize: 22, fontWeight: '700' },
		profilePic: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' } satisfies ImageStyle,
		profileName: { ...base.text, fontSize: 21, fontWeight: '700' },
		profileHandle: { ...base.mutedText, fontSize: 14 },
		statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
		statItem: { flexGrow: 1, flexBasis: 104, minHeight: 68, borderRadius: RADIUS.md, padding: SPACING.md,
			backgroundColor: theme.isDark ? '#30365D' : '#FBFAFF', gap: SPACING.xs } satisfies ViewStyle,
		sharedStat: { backgroundColor: theme.violetTile },
		statNumber: { ...base.text, fontWeight: '700', fontSize: 22 },
		secondaryButton: base.secondaryButton,
		secondaryButtonText: base.secondaryButtonText,
		settingsContainer: { ...base.card, padding: SPACING.lg, gap: SPACING.sm } satisfies ViewStyle,
		settingsHeading: { ...base.text, fontWeight: '700', fontSize: 19, marginBottom: SPACING.xs },
		settingsRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', borderRadius: RADIUS.md, padding: SPACING.sm,
			gap: SPACING.md, borderColor: theme.border, borderWidth: 1 } satisfies ViewStyle,
		settingsIcon: { width: 32, height: 32, borderRadius: RADIUS.sm, backgroundColor: tint, alignItems: 'center', justifyContent: 'center' } satisfies ViewStyle,
		settingsText: { ...base.text, flex: 1, fontWeight: '600' },
		deleteAccountText: { ...base.secondaryButtonText, color: theme.dangerInk },
	});
};

const createCollectionStyles = (colorScheme: ColorSchemeName, insets: EdgeInsets) => {
	const base = createBaseStyles(colorScheme, insets);
	const theme = getTheme(colorScheme);
	const danger = theme.dangerInk;

	return StyleSheet.create({
		safeArea: base.safeArea,
		container: { ...base.screen, width: '100%', maxWidth: 680, alignSelf: 'center' },
		content: { paddingHorizontal: SPACING.xl, paddingTop: SPACING.xl, paddingBottom: withSafeBottom(insets, SPACING.xxl) },
		intro: { gap: SPACING.md, marginBottom: SPACING.lg },
		stack: { gap: SPACING.md },
		itemGap: { height: SPACING.md },
		toolbar: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: SPACING.sm },
		header: { ...base.header, marginBottom: 0 },
		sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.md, marginTop: SPACING.lg, marginBottom: SPACING.md },
		sectionTitle: { ...base.text, fontSize: 20, fontWeight: '700', flexShrink: 1 },
		muted: { ...base.mutedText, fontSize: 14, lineHeight: 20 },
		text: base.text,
		card: { ...base.card, padding: SPACING.lg, gap: SPACING.sm, elevation: 2, shadowOpacity: 0.05 },
		shoppingGuideCard: { backgroundColor: theme.blueTile, borderColor: theme.blueBorder, marginBottom: SPACING.md },
		shoppingGuideStep: { ...base.mutedText, color: theme.isDark ? COLORS.aqua : COLORS.accentInk, fontSize: 13, fontWeight: '700' },
		purchasedCard: { backgroundColor: theme.isDark ? '#20382D' : '#E1F5EB' },
		tappableCard: { ...base.card, minHeight: 64, padding: SPACING.lg, marginBottom: SPACING.sm, gap: SPACING.md, flexDirection: 'row', alignItems: 'center', elevation: 2, shadowOpacity: 0.05 },
		tappableCardWithActions: { ...base.card, minHeight: 64, marginBottom: SPACING.sm, paddingRight: SPACING.sm, flexDirection: 'row', alignItems: 'center', elevation: 2, shadowOpacity: 0.05 },
		rowOpenButton: { flex: 1, minWidth: 0, minHeight: 64, padding: SPACING.lg, gap: SPACING.md, flexDirection: 'row', alignItems: 'center' },
		reservationOpenButton: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
		rowActionsButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: RADIUS.md, backgroundColor: theme.violetTile },
		rowActionsText: { ...base.text, fontSize: 24, lineHeight: 30, fontWeight: '700', color: theme.violetInk },
		cardContent: { flex: 1, minWidth: 0, gap: SPACING.xs },
		personRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
		personAvatar: {
			width: 36, height: 36, borderRadius: RADIUS.round, overflow: 'hidden',
			backgroundColor: theme.violetTile, alignItems: 'center', justifyContent: 'center',
		},
		personInitial: { ...base.text, color: theme.violetInk, fontWeight: '700' },
		personPhoto: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
		cardTitle: { ...base.text, fontWeight: '700', fontSize: 17 },
		pressed: { opacity: 0.75 },
		caption: { ...base.mutedText, fontSize: 13 },
		count: { ...base.mutedText, color: theme.violetInk, fontSize: 13, fontWeight: '600', textAlign: 'center',
			borderRadius: RADIUS.round, paddingVertical: SPACING.xs, paddingHorizontal: SPACING.sm, backgroundColor: theme.violetTile },
		chevron: { color: theme.mutedText },
		accent: { color: theme.isDark ? COLORS.glowBlue : COLORS.accentInk },
		actions: { gap: SPACING.sm },
		secondaryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
		rowAction: { flexGrow: 1, flexBasis: 112, minWidth: 0 },
		button: { ...base.button, backgroundColor: COLORS.actionBlue, shadowOpacity: 0.1, elevation: 2 },
		buttonText: base.buttonText,
		secondaryButton: { ...base.secondaryButton, backgroundColor: theme.surface },
		secondaryButtonText: base.secondaryButtonText,
		buttonWithBadge: { flexDirection: 'row', gap: SPACING.xs, paddingHorizontal: SPACING.sm },
		buttonWithBadgeLabel: { flexShrink: 1 },
		buttonBadge: { minWidth: 20, borderRadius: RADIUS.round, paddingHorizontal: SPACING.xs,
			paddingVertical: 2, textAlign: 'center', color: COLORS.white, backgroundColor: COLORS.actionBlue,
			fontSize: 12, lineHeight: 16, fontWeight: '700' },
		back: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: SPACING.xs, minHeight: 44, paddingRight: SPACING.md },
		backText: { ...base.text, color: theme.isDark ? COLORS.glowBlue : COLORS.accentInk, fontWeight: '600' },
		status: { paddingVertical: SPACING.lg, alignItems: 'flex-start', gap: SPACING.sm },
		errorText: { ...base.text, color: danger, fontSize: 14 },
		dangerButton: { ...base.secondaryButton, backgroundColor: theme.surface, borderColor: danger },
		quietDanger: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingRight: SPACING.lg },
		dangerText: { ...base.secondaryButtonText, color: danger },
		footer: { gap: SPACING.md, marginTop: SPACING.lg },
		photo: { width: '100%', height: 220, borderRadius: RADIUS.lg, backgroundColor: theme.surface, marginBottom: SPACING.lg },
		metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
		metaChip: { backgroundColor: theme.inputBackground, borderRadius: RADIUS.md, paddingVertical: SPACING.sm, paddingHorizontal: SPACING.md, flexGrow: 1, flexBasis: 100, gap: SPACING.xs },
	});
};

const createHomeStyles = (colorScheme: ColorSchemeName, insets: EdgeInsets) => {
	const collection = createCollectionStyles(colorScheme, insets);
	const theme = getTheme(colorScheme);

	return StyleSheet.create({
		...collection,
		homeKeyboard: { flex: 1 },
		homeContent: { ...collection.content, gap: SPACING.xl },
		homeLinkCard: { ...collection.card, gap: SPACING.md },
		homeLinkInput: createBaseStyles(colorScheme, insets).input,
		homeLinkPlaceholder: { color: theme.mutedText },
		homeNativePaste: { height: 44, width: '100%' } satisfies ViewStyle,
		homeIntro: { gap: SPACING.xs },
		homeBrand: { ...collection.caption, color: collection.accent.color, fontWeight: '700' },
		homeHero: {
			...collection.card, padding: SPACING.xl, gap: SPACING.lg, borderRadius: RADIUS.xl,
			backgroundColor: theme.isDark ? '#252951' : '#EEEDFA',
			borderColor: theme.blueBorder,
		},
		homeHeroHeading: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
		homeHeroTitle: { ...collection.cardTitle, fontSize: 26 },
		homeHeroCopy: { ...collection.muted, color: theme.isDark ? '#D2D8F8' : '#474C72' },
		homeDropMark: {
			width: 52, height: 52, alignItems: 'center', justifyContent: 'center',
			borderRadius: RADIUS.lg, backgroundColor: COLORS.void,
			borderTopRightRadius: SPACING.xs,
		} satisfies ViewStyle,
		homeDropColor: { color: theme.isDark ? COLORS.aqua : COLORS.accentInk },
		homeSection: { gap: SPACING.sm },
		homeSectionHeading: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
		homeCount: { ...collection.caption, alignSelf: 'flex-start', color: theme.violetInk,
			backgroundColor: theme.violetTile, paddingHorizontal: SPACING.sm, paddingVertical: SPACING.xs,
			borderRadius: RADIUS.round, fontWeight: '600' },
		homeDestination: {
			flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, borderRadius: RADIUS.md,
			paddingVertical: SPACING.xs, paddingHorizontal: SPACING.md, backgroundColor: theme.isDark ? '#183957' : '#FBFAFF',
		} satisfies ViewStyle,
		homeChange: { minHeight: 44, minWidth: 48, justifyContent: 'center' },
		homeHelpRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
		homeRecent: { ...collection.tappableCard, minHeight: 100, padding: SPACING.xl, marginBottom: 0 },
		homeRecentTitle: { ...collection.cardTitle, fontSize: 22 },
		homeRecentLabel: { ...collection.caption, color: collection.accent.color, fontWeight: '600' },
	});
};

const createListStyles = createCollectionStyles;

const createEntryFormStyles = (colorScheme: ColorSchemeName, insets: EdgeInsets) => {
	const base = createBaseStyles(colorScheme, insets);
	const theme = getTheme(colorScheme);

	return StyleSheet.create({
		safeArea: base.safeArea,
		screen: base.screen,
		scrollContent: { ...base.scrollContent, alignItems: 'center' },
		intro: { width: '100%', maxWidth: 460, gap: SPACING.sm, marginBottom: SPACING.lg },
		header: { ...base.header, marginBottom: 0 },
		hint: { ...base.mutedText, fontSize: 14, lineHeight: 20 },
		form: { ...base.card, width: '100%', maxWidth: 460, padding: SPACING.lg, gap: SPACING.lg },
		field: { flex: 1, minWidth: 0, gap: SPACING.sm },
		label: { ...base.text, fontWeight: '600' },
		input: base.input,
		placeholder: { color: theme.mutedText },
		multiline: { minHeight: 96, paddingTop: SPACING.md, paddingBottom: SPACING.md, textAlignVertical: 'top' },
		row: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.md },
		numberField: { minWidth: 104 },
		quantityField: { flexGrow: 1.35, minWidth: 142 },
		stepper: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs },
		stepInput: { flex: 1, minWidth: 0, width: 'auto', paddingHorizontal: SPACING.xs, textAlign: 'center' },
		stepButton: { ...base.secondaryButton, width: 44, height: 44, paddingHorizontal: 0, paddingVertical: 0 },
		privacy: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
		privacyText: { flex: 1, gap: SPACING.xs },
		switchTrack: { backgroundColor: theme.border, color: theme.accent },
		switchThumb: { color: COLORS.white },
		segmentTrack: { flexDirection: 'row', backgroundColor: theme.inputBackground, borderRadius: RADIUS.md, overflow: 'hidden' },
		segment: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', padding: SPACING.sm },
		segmentPill: { position: 'absolute', top: 0, bottom: 0, left: 0, borderRadius: RADIUS.md, backgroundColor: theme.elevatedSurface, borderColor: theme.accent, borderWidth: 2 },
		preview: { width: '100%', height: 144, borderRadius: RADIUS.md, backgroundColor: theme.inputBackground },
		actions: { gap: SPACING.sm },
		button: base.button,
		buttonText: base.buttonText,
		secondaryButton: base.secondaryButton,
		secondaryButtonText: base.secondaryButtonText,
		disabled: { opacity: 0.55 },
		errorText: { ...base.errorText, marginBottom: 0, textAlign: 'left', color: theme.dangerInk },
	});
};

const createCreateListStyles = (colorScheme: ColorSchemeName, insets: EdgeInsets) => {
	const form = createEntryFormStyles(colorScheme, insets);
	const theme = getTheme(colorScheme);
	return StyleSheet.create({
		...form,
		field: { minWidth: 0, gap: SPACING.sm },
		multiline: { ...form.multiline, minHeight: 80 },
		options: { gap: SPACING.sm },
		button: { ...form.button, backgroundColor: COLORS.actionBlue },
		privacy: { ...form.privacy, padding: SPACING.md, borderRadius: RADIUS.md,
			backgroundColor: theme.blueTile } satisfies ViewStyle,
	});
};

const createListModalStyles = (colorScheme: ColorSchemeName, insets: EdgeInsets) => {
	const form = createEntryFormStyles(colorScheme, insets);
	const theme = getTheme(colorScheme);
	const shade = theme.isDark ? 'rgba(0, 0, 0, 0.72)' : 'rgba(16, 16, 20, 0.56)';

	return StyleSheet.create({
		...form,
		dialogBackdrop: {
			flex: 1,
			justifyContent: 'center',
			alignItems: 'center',
			backgroundColor: shade,
			paddingHorizontal: SPACING.lg,
			paddingTop: Math.max(insets.top, SPACING.lg),
			paddingBottom: Math.max(insets.bottom, SPACING.lg),
		} satisfies ViewStyle,
		dialogCard: { ...form.form, maxHeight: '100%', flexShrink: 1, padding: 0, gap: 0, borderRadius: RADIUS.xl } satisfies ViewStyle,
		dialogScroll: { flexGrow: 0, flexShrink: 1 } satisfies ViewStyle,
		dialogContent: { padding: SPACING.lg, gap: SPACING.lg },
		dialogField: { gap: SPACING.sm },
		dialogPrivacy: {
			...form.privacy,
			borderWidth: 1,
			borderColor: theme.border,
			borderRadius: RADIUS.md,
			padding: SPACING.md,
		} satisfies ViewStyle,
		dialogButton: { ...form.button, backgroundColor: COLORS.actionBlue },
		recipientInfo: { gap: SPACING.md, padding: SPACING.md, borderWidth: 1, borderColor: theme.border, borderRadius: RADIUS.md },
		recipientIdentity: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
		recipientResults: { gap: SPACING.sm },
		reportSelection: { backgroundColor: theme.elevatedSurface, borderColor: theme.accent },
		recipientRow: {
			flexDirection: 'row',
			alignItems: 'center',
			minHeight: 52,
			gap: SPACING.md,
			padding: SPACING.sm,
			borderWidth: 1,
			borderColor: theme.border,
			borderRadius: RADIUS.md,
		} satisfies ViewStyle,
		recipientAvatar: {
			width: 36, height: 36, borderRadius: RADIUS.round, overflow: 'hidden',
			backgroundColor: theme.elevatedSurface, alignItems: 'center', justifyContent: 'center',
		} satisfies ViewStyle,
		recipientPhoto: { position: 'absolute', top: 0, left: 0, width: 36, height: 36, borderRadius: RADIUS.round } satisfies ImageStyle,
		memberIdentity: { flex: 1, minWidth: 0, gap: SPACING.xs },
		memberRemove: { minHeight: 44, paddingHorizontal: SPACING.sm, justifyContent: 'center' },
		dialogDangerButton: { ...form.secondaryButton, borderColor: theme.dangerInk },
		dialogDangerText: { ...form.secondaryButtonText, color: theme.dangerInk, fontSize: 14 },
		recipientInitial: { ...form.label, fontSize: 14 },
		recipientUsername: { ...form.label, flex: 1, minWidth: 0 },
		recipientAccent: { ...form.label, fontSize: 14, color: theme.isDark ? COLORS.glowBlue : COLORS.accentInk },
	});
};

const createListDetailStyles = (colorScheme: ColorSchemeName, insets: EdgeInsets) => ({
	...createCollectionStyles(colorScheme, insets),
	...StyleSheet.create({
		guideCard: { marginBottom: SPACING.md },
	}),
});

const createModalStyles = (colorScheme: ColorSchemeName, insets: EdgeInsets) => {
	const form = createEntryFormStyles(colorScheme, insets);
	const theme = getTheme(colorScheme);
	return StyleSheet.create({
		...form,
		button: { ...form.button, backgroundColor: COLORS.actionBlue },
		disabledButton: { opacity: 0.55 },
		dialogLabeledField: { gap: SPACING.sm },
		status: { color: theme.mutedText, fontSize: 14 },
		invalid: { ...form.errorText },
		previewImage: { width: 104, height: 104, borderRadius: RADIUS.round, alignSelf: 'center' } satisfies ImageStyle,
		photoPicker: { padding: SPACING.md, gap: SPACING.md, borderRadius: RADIUS.md,
			backgroundColor: theme.blueTile } satisfies ViewStyle,
		toggleCard: { ...form.privacy, borderRadius: RADIUS.md, padding: SPACING.md,
			backgroundColor: theme.blueTile } satisfies ViewStyle,
		toggleCopy: form.privacyText,
	});
};

const createUSIStyles = (colorScheme: ColorSchemeName, insets: EdgeInsets) => {
	const base = createBaseStyles(colorScheme, insets); 
	const theme = getTheme(colorScheme);
		
	return StyleSheet.create({
		status: {
			color: theme.mutedText,
			fontSize: 14,
			marginTop: SPACING.xs,
			alignSelf: 'flex-start',
		} satisfies TextStyle,
		available: {
			color: theme.accent,
		} satisfies TextStyle,
		taken: {
			color: theme.danger,
		} satisfies TextStyle,
		invalid: {
			color: theme.danger,
		} satisfies TextStyle,
	});
};

const createGiftDetailStyles = (colorScheme: ColorSchemeName, insets: EdgeInsets) => {
	const collection = createCollectionStyles(colorScheme, insets);
	const theme = getTheme(colorScheme);
	return StyleSheet.create({
		...collection,
		giftToolbar: { ...collection.toolbar, marginBottom: SPACING.sm },
		giftSummary: { ...collection.card, gap: SPACING.md },
		giftTitle: { ...collection.text, fontSize: 22, lineHeight: 28, fontWeight: '700' },
		giftTitleCompact: { fontSize: 19, lineHeight: 25 },
		giftTitleSmall: { fontSize: 17, lineHeight: 23 },
		giftTitleToggle: { alignSelf: 'flex-start', minHeight: 44, marginTop: -SPACING.sm, justifyContent: 'center' },
		giftPhotoFrame: {
			...collection.photo, height: 180, marginBottom: 0, borderRadius: RADIUS.md,
			backgroundColor: theme.inputBackground, alignItems: 'center', justifyContent: 'center',
			gap: SPACING.sm, overflow: 'hidden',
		} satisfies ViewStyle,
		giftPhoto: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
		giftPhotoHidden: { opacity: 0 },
		giftMetaTile: { ...collection.metaChip, flexBasis: 68, minWidth: 0, backgroundColor: theme.blueTile },
		giftMetaValue: { ...collection.cardTitle, fontSize: 15 },
		giftPriorityTile: { backgroundColor: theme.violetTile },
		reservationCard: {
			...collection.card, gap: SPACING.md,
			backgroundColor: theme.isDark ? '#252A50' : '#EFEEFC', borderColor: theme.blueBorder,
		},
		reservationMine: { backgroundColor: theme.isDark ? '#1B3834' : '#E4F6ED', borderColor: theme.isDark ? '#3C665C' : '#97C7B4' },
		reservationTaken: { backgroundColor: theme.isDark ? '#322B46' : '#F0EAFF', borderColor: theme.isDark ? '#5F527A' : '#C6B9E4' },
		reservationHeading: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
		reservationTitle: { ...collection.cardTitle, flex: 1 },
		reservationQuantity: {
			...collection.cardTitle, minWidth: 66, padding: SPACING.sm, textAlign: 'center',
			borderWidth: 1, borderColor: theme.blueBorder, borderRadius: RADIUS.md,
			backgroundColor: theme.blueTile,
		},
		reservationAvailableIcon: { color: theme.isDark ? COLORS.aqua : COLORS.accentInk },
		reservationMineIcon: { color: theme.isDark ? '#80E2B6' : '#176450' },
		reservationTakenIcon: { color: theme.violetInk },
	});
};

const createAddGiftStyles = (colorScheme: ColorSchemeName, insets: EdgeInsets) => {
	const form = createEntryFormStyles(colorScheme, insets);
	const theme = getTheme(colorScheme);
	return StyleSheet.create({
		...form,
		form: { ...form.form, gap: SPACING.md },
		field: { minWidth: 0, gap: SPACING.xs },
		quantityField: { flexBasis: 142, flexGrow: 1.35, minWidth: 142 },
		numberField: { flexBasis: 90, flexGrow: 1, minWidth: 90 },
		linkRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: SPACING.sm },
		linkInput: { flexGrow: 1, flexBasis: 130, minWidth: 0, width: 'auto' },
		lookupButton: { ...form.secondaryButton, paddingHorizontal: SPACING.md },
		segmentTrack: { ...form.segmentTrack, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border },
		multiline: { ...form.multiline, minHeight: 74 },
		preview: { ...form.preview, width: 64, height: 64 },
		photoRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: SPACING.sm },
		photoActions: { flexGrow: 1, flexBasis: 130, minWidth: 0 },
		quietButton: { minHeight: 44, minWidth: 68, alignItems: 'center', justifyContent: 'center', paddingHorizontal: SPACING.sm },
		submitRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: SPACING.sm },
		submitButton: { flexGrow: 1, flexBasis: 150, width: 'auto' },
		button: { ...form.button, backgroundColor: COLORS.actionBlue },
		segmentPill: {
			...form.segmentPill, backgroundColor: theme.isDark ? '#353C75' : '#E8E7FC',
			borderColor: theme.isDark ? '#A5AFFF' : '#A8AFE6',
		},
		selectedPriority: { ...form.secondaryButtonText, color: theme.isDark ? '#E2E5FF' : '#3D377E', fontWeight: '700' },
	});
};

const useThemedStyles = <T,>( createStyles: (colorScheme: ColorSchemeName, insets: EdgeInsets) => T ) => {
	const colorScheme = useColorScheme() ?? 'dark';
	const insets = useSafeAreaInsets();

	return useMemo(
		() => createStyles(colorScheme, insets),
		[colorScheme, insets.bottom, insets.left, insets.right, insets.top, createStyles],
	);
};

export const useScreenHeadingStyles = () => useThemedStyles(createScreenHeadingStyles);
export const useNotFoundStyles = () => useThemedStyles(createNotFoundStyles);
export const useHomeStyles = () => useThemedStyles(createHomeStyles);
export const useAdminStyles = () => useThemedStyles(createAdminStyles);
export const useLoginStyles = () => useThemedStyles(createLoginStyles);
export const useProfileStyles = () => useThemedStyles(createProfileStyles);
export const useListStyles = () => useThemedStyles(createListStyles);
export const useCreateListStyles = () => useThemedStyles(createCreateListStyles);
export const useListModalStyles = () => useThemedStyles(createListModalStyles);
export const useListDetailStyles = () => useThemedStyles(createListDetailStyles);
export const useModalStyles = () => useThemedStyles(createModalStyles);
export const useUSIStyles = () => useThemedStyles(createUSIStyles);
export const useGiftDetailStyles = () => useThemedStyles(createGiftDetailStyles);
export const useAddGiftStyles = () => useThemedStyles(createAddGiftStyles);

export type NotFoundStylesProps = ReturnType<typeof useNotFoundStyles>;
export type HomeStylesProps = ReturnType<typeof useHomeStyles>;
export type LoginStylesProps = ReturnType<typeof useLoginStyles>;
export type ProfileStylesProps = ReturnType<typeof useProfileStyles>;
export type ListStylesProps = ReturnType<typeof useListStyles>;
export type CreateListStylesProps = ReturnType<typeof useCreateListStyles>;
export type ListDetailStylesProps = ReturnType<typeof useListDetailStyles>;
export type ModalStylesProps = ReturnType<typeof useModalStyles>;
export type USIStylesProps = ReturnType<typeof useUSIStyles>;
export type GiftDetailStylesProps = ReturnType<typeof useGiftDetailStyles>;
export type AddGiftStylesProps = ReturnType<typeof useAddGiftStyles>;


export type AppTheme = ReturnType<typeof getTheme>;
export type BaseStyles = ReturnType<typeof createBaseStyles>;
