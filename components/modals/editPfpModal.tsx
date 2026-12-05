import ListModalFrame from '@/components/modals/listModalFrame';
import { FC, useState } from "react";
import { View, Text, Image, TouchableOpacity, Alert } from "react-native";
import * as ImagePicker from "expo-image-picker";
import apiCall from "@/services/apiCall";
import { appendImageToForm } from "@/services/appendImageToForm";
import { useModalStyles } from "@/styles";
import { PFPModalProps } from "@/types";


const PFPModal: FC<PFPModalProps> = ({ visible, onClose, fetchProfile }) => {
    const styles = useModalStyles();
    const [image, setImage] = useState<ImagePicker.ImagePickerAsset | null>(null);
    const [uploading, setUploading] = useState(false);

    const submitImage = async () => {
        if (!image || uploading) return;
        setUploading(true);
        try {
            const formData = new FormData();
            await appendImageToForm(formData, image);
            await apiCall('users/me/profile-picture', { body: formData, method: 'PATCH' });
            setImage(null);
            fetchProfile();
            onClose();
        } catch (err) {
            console.error("Failed to update profile picture:", err);
            Alert.alert('Update Failed', "Failed to update profile picture. Please try again.");
        } finally {
            setUploading(false);
        }
    };

    const pickImage = async () => {
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: "images",
            allowsEditing: true,
            quality: 1,
            aspect: [1, 1]
        });

        if (result.canceled) return;
        const selectedImage = result.assets[0];
        setImage(selectedImage);
    };
    
    return (
        <ListModalFrame visible={visible} title="Change profile photo" glyph="image" subtitle="Choose a photo from your library." onClose={onClose}>
            <View style={styles.photoPicker}>
                {image ? <Image source={{ uri: image.uri }} style={styles.previewImage} accessibilityLabel="Selected profile photo" /> : null}
                <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} disabled={uploading} onPress={pickImage}>
                    <Text style={styles.secondaryButtonText}>{image ? 'Choose a different photo' : 'Choose photo'}</Text>
                </TouchableOpacity>
            </View>
            <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: !image || uploading, busy: uploading }} disabled={!image || uploading}
                style={[styles.button, (!image || uploading) && styles.disabledButton]} onPress={submitImage}>
                <Text style={styles.buttonText}>{uploading ? 'Uploading...' : 'Upload'}</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} onPress={onClose}>
                <Text style={styles.secondaryButtonText}>Cancel</Text>
            </TouchableOpacity>
        </ListModalFrame>
    );
};

export default PFPModal;