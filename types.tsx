import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { UserState } from "./store";
import { ListDetailStylesProps, ListStylesProps, LoginStylesProps, ProfileStylesProps } from "./styles";

export type RootStackParamList = {
    Main: { screen: "Home" | "List" | "Profile" | "Login" };
    Login: undefined;
    ListDetail: { id: number; guide?: 'make' | 'shop' };
    CreateList: { productUrl?: string; guided?: boolean } | undefined;
    GettingStarted: { task?: 'make' | 'shop' } | undefined;
    GuideLogin: undefined;
    JoinList: undefined;
    ListRequests: undefined;
    CommunityGuidelines: undefined;
    EditProfile: undefined;
    Register: undefined;
    GiftDetail: { id: number; guided?: boolean };
    Reservations: undefined;
    AddGift: { listId: number; productUrl?: string; returnToList?: boolean; guided?: boolean; editGift?: never }
        | { editGift: Gift; listId?: never; productUrl?: never; returnToList?: never; guided?: never };
};

export type LoginPageProps = {
    styles: LoginStylesProps;
    onSignedIn: () => void;
};

export type RegisterPageProps = LoginPageProps & {
  setIsLogin: React.Dispatch<React.SetStateAction<boolean>>;
};

export type GiftRowProps = {
    gift: Gift;
    styles: ListDetailStylesProps;
    navigation: NativeStackNavigationProp<RootStackParamList>;
};

export type ListOptionProps = {
    option: {
        name: string, 
        fn: () => void
    },
    styles:ListDetailStylesProps
};

export type ListPreviewProps = {
    styles: ListStylesProps;
    list: List;
    shared: boolean;
    navigation: NativeStackNavigationProp<RootStackParamList>;
};

export type ListBlockProps = {
    styles: ListStylesProps;
    title: string;
    lists: List[];
    shared: boolean;
    navigation: NativeStackNavigationProp<RootStackParamList>;
    fetchLists: () => Promise<void>;
};

export type ProfileSettingsRowProps = {
    styles: ProfileStylesProps;
    settings: {
        label: string;
        onPress: () => void;
    }[];
};

export type AuthState = {
    auth: {
        token: string | null;
    }
};

export type AuthResponse = {
	success: boolean;
	token: string;
	profile: {
		username: string;
		first_name: string;
		last_name: string;
		phone_num: string;
		email: string;
		profilePic: string;
		notifications_enabled: boolean;
	};
};

export type ModalProps = {
    visible: boolean;
    onClose: () => void;
};

export type EditProfileModalProps = ModalProps & {
    profile: UserState;
    fetchProfile: () => void;
};

export type NotificationsModalProps = ModalProps;

export type ShareListModalProps = {
    onClose: () => void;
    list: List;
};

export type PasswordModalProps = ModalProps;

export type EditListModalProps = {
    list: List;
    onClose: () => void;
    onSaved: (changes: Partial<Pick<List, 'name' | 'description' | 'is_shareable' | 'adult_by_owner'>>) => void;
};

export type PFPModalProps = ModalProps & {
    fetchProfile: () => void;
};

export type UserProfile = {
    first_name?: string;
    last_name?: string;
    phone_num?: string;
    username?: string;
    profilePic?: string | null;
    email?: string;
    notifications_enabled?: boolean;
};

export type List = {
    id: number;
    name?: string;
    description?: string;
    is_shareable?: boolean;
    is_adult?: boolean;
    is_closed?: boolean;
    adult_by_owner?: boolean;
    adult_by_staff?: boolean;
    owner?: string | null;
    ownerProfilePic?: string | null;
    ownerInitials?: string | null;
    gift_count?: number;
    role?: string;
    pinned_at?: string | null;
};

export type GiftReservation = 'available' | 'mine' | 'taken';

export type ReservationStatus = {
    reservation: GiftReservation;
    availableQuantity?: number;
    reservedQuantity?: number;
    purchased?: boolean;
};

export type ReservedGift = {
    id: number;
    name: string;
    list_name: string;
    price: string | number | null;
    reservedQuantity?: number;
    purchased: boolean;
};

export type GiftPriority = 'low' | 'medium' | 'high';

export type Gift = {
    id: number;
    name?: string;
    description?: string;
    price?: number;
    url?: string;
    image_url?: string;
    has_image?: boolean;
    quantity?: number;
    priority?: GiftPriority | null;
    reservation?: GiftReservation;
    availableQuantity?: number;
    reservedQuantity?: number;
    purchased?: boolean;
};