import ListModalFrame from '@/components/modals/listModalFrame';
import { View, Text, TextInput, TouchableOpacity, Alert } from "react-native";
import { useState } from "react";
import apiCall from "@/services/apiCall";
import { useModalStyles } from "@/styles";
import { EditProfileModalProps } from "@/types";
import UsernameStatusIndicator from "@/components/UsernameStatusIndicator";
import useAvailabilityCheck, { getUsernameIssue, getUsernameMessage } from "@/hooks/useAvailablityCheck";



const EditProfileModal: React.FC<EditProfileModalProps> = ({ visible, onClose, profile, fetchProfile }) => {
    const [first_name, setFirst_name] = useState(profile?.first_name || '');
    const [last_name, setLast_name] = useState(profile?.last_name || '');
    const [phone_num, setPhone_num] = useState(profile?.phone_num || '');
    const [username, setUsername] = useState(profile?.username || '');
    const [usernameStatus, isUsernameValid] = useAvailabilityCheck(username, {field: 'username', currentValue: profile?.username ?? undefined});
    
    const styles = useModalStyles();

    const handleSave = async () => {
        if (!isUsernameValid) {
            Alert.alert("Check username", getUsernameMessage(getUsernameIssue(username) ?? usernameStatus) ?? "Please wait for the availability check.");
            return;
        }
        const cleanUsername = username.trim().toLowerCase();
        const changedUsername = cleanUsername !== profile.username?.trim().toLowerCase();
        await apiCall('users/me', {
            body: { first_name, last_name, phone_num, ...(changedUsername ? { username: cleanUsername } : {}) },
            method: 'PATCH',
        })
            .then(() => {
                fetchProfile();
                onClose();
            })
            .catch(err => {
                console.error("Failed to update profile:", err);
                alert(err.message || "An error occurred while updating your profile.");
            });
    };

    const trimAndSet = (un: string) => setUsername(un.trim().toLocaleLowerCase());

    const wipeModal = () => {
        setFirst_name(profile?.first_name || '');
        setLast_name(profile?.last_name || '');
        setPhone_num(profile?.phone_num || '');
        setUsername(profile?.username || '');
        onClose();
    }

    return (
        <ListModalFrame visible={visible} title="Edit profile" glyph="pencil" onClose={wipeModal}>
            <View style={styles.dialogLabeledField}>
                <Text style={styles.label}>First name</Text>
                <TextInput accessibilityLabel="First name" value={first_name} onChangeText={setFirst_name} style={styles.input} />
            </View>
            <View style={styles.dialogLabeledField}>
                <Text style={styles.label}>Last name</Text>
                <TextInput accessibilityLabel="Last name" value={last_name} onChangeText={setLast_name} style={styles.input} />
            </View>
            <View style={styles.dialogLabeledField}>
                <Text style={styles.label}>Phone number</Text>
                <TextInput accessibilityLabel="Phone number" value={phone_num} onChangeText={setPhone_num} style={styles.input} />
            </View>
            <View style={styles.dialogLabeledField}>
                <Text style={styles.label}>Username</Text>
                <TextInput accessibilityLabel="Username" value={username} onChangeText={trimAndSet} style={styles.input}
                    autoCapitalize="none" autoCorrect={false} />
                <UsernameStatusIndicator status={usernameStatus} />
            </View>
            <TouchableOpacity accessibilityRole="button" onPress={handleSave} style={styles.button}>
                <Text style={styles.buttonText}>Save</Text>
            </TouchableOpacity>

            <TouchableOpacity accessibilityRole="button" onPress={wipeModal} style={styles.secondaryButton}>
                <Text style={styles.secondaryButtonText}>Cancel</Text>
            </TouchableOpacity>
        </ListModalFrame>
    );
}

export default EditProfileModal;