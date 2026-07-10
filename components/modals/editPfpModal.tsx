import { FC, useState } from "react";
import { View, Text, Image, TouchableOpacity, Modal, Alert, Platform } from "react-native";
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
    
    return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
        <View style={styles.modalBackdrop}>
            <View style={styles.modalContent}>
                <Text style={styles.modalTitle}>Change Profile Picture</Text>

                <TouchableOpacity onPress={pickImage}>
                    {image ? <Image source={{ uri: image.uri }} style={styles.previewImage} /> :
                    <View style={styles.placeholderShape}>
                        <Text style={[styles.placeholderText, {textAlign: 'center'}]}>Tap here to Change Image</Text>
                    </View>
                    }
                </TouchableOpacity>

                <TouchableOpacity style={styles.button} onPress={submitImage}>
                <Text style={styles.buttonText}>Upload</Text>
                </TouchableOpacity>

                <TouchableOpacity onPress={onClose}>
                <Text style={styles.cancelText}>Cancel</Text>
                </TouchableOpacity>
            </View>
        </View>
    </Modal>;
};

export default PFPModal;