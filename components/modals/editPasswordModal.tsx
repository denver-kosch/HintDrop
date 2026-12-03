import ListModalFrame from '@/components/modals/listModalFrame';
import apiCall from "@/services/apiCall";
import { useModalStyles } from "@/styles";
import { PasswordModalProps } from "@/types";
import { useEffect, useState } from "react";
import { View, Text, TextInput, TouchableOpacity, Alert } from "react-native";


const PasswordModal: React.FC<PasswordModalProps> = ({ visible, onClose }) => {
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [passwordsMatch, setPasswordsMatch] = useState(true);
    const styles = useModalStyles();

    const wipeModal = () => {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        onClose();
    }

    const handleChangePassword = async () => {
        if (!passwordsMatch) {
            Alert.alert("Password Change Failed", "New passwords do not match.");
            return;
        }
        await apiCall('users/me/password', { body: { currentPassword: currentPassword.trim(), newPassword: newPassword.trim() }, method: 'PATCH' })
            .then(() => {
                Alert.alert("Password Changed", "Your password was changed successfully.");
                wipeModal();
            }).catch(err => {
                console.error("Password change error:", err);
                Alert.alert("Password Change Failed", err.message || "Failed to change password. Please try again.");

            });
    };

    useEffect(() => {
        setPasswordsMatch(newPassword === confirmPassword);
    }, [newPassword, confirmPassword]);

    return (
        <ListModalFrame visible={visible} title="Change password" glyph="lock" onClose={wipeModal}>
            <View style={styles.dialogLabeledField}>
                <Text style={styles.label}>Current password</Text>
                <TextInput style={styles.input} accessibilityLabel="Current password" secureTextEntry
                    value={currentPassword} onChangeText={setCurrentPassword} />
            </View>
            <View style={styles.dialogLabeledField}>
                <Text style={styles.label}>New password</Text>
                <TextInput style={styles.input} accessibilityLabel="New password" secureTextEntry
                    value={newPassword} onChangeText={setNewPassword} />
            </View>
            <View style={styles.dialogLabeledField}>
                <Text style={styles.label}>Confirm new password</Text>
                <TextInput style={styles.input} accessibilityLabel="Confirm new password" secureTextEntry
                    value={confirmPassword} onChangeText={setConfirmPassword} />
            </View>
            {!passwordsMatch && <Text style={[styles.status, styles.invalid]}>Confirm Password Doesn't Match</Text>}
            <TouchableOpacity accessibilityRole="button" onPress={handleChangePassword} style={styles.button}><Text style={styles.buttonText}>Change Password</Text></TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" onPress={wipeModal} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>Cancel</Text></TouchableOpacity>
        </ListModalFrame>
    )
};

export default PasswordModal;