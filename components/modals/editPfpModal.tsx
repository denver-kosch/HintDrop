import ListModalFrame from '@/components/modals/listModalFrame';
import { FC, useState } from "react";
import { View, Text, Image, TouchableOpacity, Alert, Platform } from "react-native";
import * as ImagePicker from "expo-image-picker";
import apiCall from "@/services/apiCall";
import { useModalStyles } from "@/styles";
import { PFPModalProps } from "@/types";


const PFPModal: FC<PFPModalProps> = ({ visible, onClose, fetchProfile }) => {
    const styles = useModalStyles();
    const [image, setImage] = useState<any>(null);

    const updateProfilePic = async (imageToUpload: any) => {
        if (!imageToUpload) return;
        const formData = new FormData();
        if (Platform.OS === 'web') {
            const response = await fetch(imageToUpload.uri);
            const blob = await response.blob();
            formData.append('image', blob, 'profile-picture.png');
        } else formData.append('image', { uri: imageToUpload.uri, name: 'profile-picture.png', type: 'image/png' } as any);
        
        await apiCall('users/me/profile-picture', { body: formData, method: 'PATCH' })
            .then(() => {
                fetchProfile();
                onClose();
            })
            .catch(err => {
                console.error("Failed to update profile picture:", err);
                Alert.alert('Update Failed', "Failed to update profile picture. Please try again.");
            });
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
    
    const submitImage = async () => {
        onClose;
        await updateProfilePic(image);
        setImage(null);
    };
    
    return (
        <ListModalFrame visible={visible} title="Change profile photo" glyph="image" subtitle="Choose a photo from your library." onClose={onClose}>
            <View style={styles.photoPicker}>
                {image ? <Image source={{ uri: image.uri }} style={styles.previewImage} accessibilityLabel="Selected profile photo" /> : null}
                <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} onPress={pickImage}>
                    <Text style={styles.secondaryButtonText}>{image ? 'Choose a different photo' : 'Choose photo'}</Text>
                </TouchableOpacity>
            </View>
            <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: !image }} disabled={!image}
                style={[styles.button, !image && styles.disabledButton]} onPress={submitImage}>
                <Text style={styles.buttonText}>Upload</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} onPress={onClose}>
                <Text style={styles.secondaryButtonText}>Cancel</Text>
            </TouchableOpacity>
        </ListModalFrame>
    );
};

export default PFPModal;