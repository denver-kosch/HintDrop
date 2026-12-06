import ListModalFrame from '@/components/modals/listModalFrame';
import { useNotificationsEnabled } from "@/hooks/storeHooks";
import apiCall from "@/services/apiCall";
import { applyProfile } from "@/services/storeFuncs";
import { useModalStyles } from "@/styles";
import { NotificationsModalProps } from "@/types";
import { View, Text, Switch, TouchableOpacity, Alert } from "react-native";


const NotificationsModal: React.FC<NotificationsModalProps> = ({ visible, onClose }) => {
    const styles = useModalStyles();
	const notifications_enabled = useNotificationsEnabled() ?? false;


	const changeEnabled = async (value: boolean) => {
		await apiCall<{ success: boolean, user: { notifications_enabled: boolean } }>('users/me', { body: { notifications_enabled: value }, method: 'PATCH' })
			.then(response => applyProfile({ notifications_enabled: response.user.notifications_enabled }))
			.catch(err => {
				console.error("Error updating notification settings:", err.message || err);
				Alert.alert('Update Failed', "An error occurred while updating notification settings. Please try again.");
			});
	};

	
	return (
		<ListModalFrame visible={visible} title="Notification settings" glyph="bell" onClose={onClose}>
			<View style={styles.toggleCard}>
				<View style={styles.toggleCopy}>
					<Text style={styles.label}>Allow notifications (WIP)</Text>
					<Text style={styles.hint}>{notifications_enabled ? 'Notifications are on.' : 'Notifications are off.'}</Text>
				</View>
				<Switch accessibilityLabel="Allow notifications" value={notifications_enabled} onValueChange={changeEnabled}
					trackColor={{ false: styles.switchTrack.backgroundColor, true: styles.switchTrack.color }} />
			</View>
			<TouchableOpacity accessibilityRole="button" onPress={onClose} style={styles.secondaryButton}>
				<Text style={styles.secondaryButtonText}>Done</Text>
			</TouchableOpacity>
		</ListModalFrame>
	);
}

export default NotificationsModal;