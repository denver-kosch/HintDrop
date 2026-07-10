import { useState } from "react";
import * as ImagePicker from "expo-image-picker";
import { View, Text, KeyboardAvoidingView, TextInput, TouchableOpacity, Image, Alert } from "react-native";
import { useAddGiftStyles } from '@/styles';
import { SafeAreaView } from "react-native-safe-area-context";
import apiCall from "@/services/apiCall";
import { useAppNavigation } from "@/hooks/appNav";


const AddGiftPage = ({ route }: any) => {
    const { listId } = route.params;
    const navigation = useAppNavigation();
    const styles = useAddGiftStyles();
    const [giftName, setGiftName] = useState("");
    const [description, setDescription] = useState("");
    const [quantity, setQuantity] = useState("1");
    const [price, setPrice] = useState<string>("");
    const [url, setUrl] = useState("");
    const [image, setImage] = useState<any>(null);

    const pickImage = async () => {
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: "images",
            allowsEditing: true,
            quality: 1
        });

        if (result.canceled) return;
        const selectedImage = result.assets[0];
        setImage(selectedImage);
    };

    const sanitizeQuantityInput = (text: string) => {
        const digits = text.replace(/\D/g, '');
        const formattedQuantity = digits ? Number(digits).toLocaleString('en-US') : '';
        setQuantity(formattedQuantity ? formattedQuantity : "1");
    };

    const sanitizePriceInput = (text: string) => {
        let cleaned = text.replace(/[^\d.]/g, '');
        const parts = cleaned.split('.');
        if (parts.length > 2) cleaned = `${parts[0]}.${parts.slice(1).join('')}`;
        const [whole, decimal] = cleaned.split('.');
        const cleanedWhole = Number(whole).toLocaleString('en-US')
        cleaned = decimal !== undefined ? `${cleanedWhole}.${decimal.slice(0, 2)}` : cleanedWhole;
        setPrice(cleaned);
    };

    const submitGift = async () => {
        const formData = new FormData();
        if (image) formData.append('image', { uri: image.uri, type: 'image/png' } as any);
        formData.append('name', giftName);
        if (description) formData.append('description', description);
        formData.append('quantity', quantity);
        if (price) formData.append('price', price);
        if (url) formData.append('url', url);

        await apiCall(`/lists/${listId}/gifts`, { body: formData, method: 'POST' })
        .then(() => navigation.goBack())
        .catch(error => {
            console.error(error);
            Alert.alert("Failed to add", error.message ?? "Failed to add gift");
        })
    };
    
    return(
        <SafeAreaView style={styles.safeArea}>
            <KeyboardAvoidingView style={styles.container}>
                <Text style={styles.header}>Add a Gift</Text>
                <View style={styles.form}>
                    <View style={styles.field}>
                        <Text style={styles.text}>Gift Name:</Text>
                        <TextInput
                            style={styles.input}
                            value={giftName}
                            onChangeText={text => setGiftName(text)}
                            autoCapitalize="none"
                        />
                    </View>
                    <View style={styles.field}>
                        <Text style={styles.text}>Description:</Text>
                        <TextInput
                            style={styles.input}
                            value={description}
                            onChangeText={text => setDescription(text)}
                            autoCapitalize="none"
                            multiline={true}
                        />
                    </View>
                    <View style={styles.field}>
                        <View style={{flexDirection: 'row', width: '100%', justifyContent: 'center', alignItems: 'center'}}>
                            <Text style={[styles.text, {marginRight: 7}]}>Quantity:</Text>
                            <TextInput
                                style={[styles.input, {width: "20%"}]}
                                value={quantity}
                                onChangeText={text => sanitizeQuantityInput(text)}
                                autoCapitalize="none"
                            />
                        </View>
                    </View>
                    <View style={styles.field}>
                        <View style={{flexDirection: 'row', width: '100%', justifyContent: 'center', alignItems: 'center'}}>
                            <Text style={[styles.text, {marginRight: 7}]}>Price:</Text>
                            <TextInput
                                style={[styles.input, {width: "30%"}]}
                                value={price ? `$${price}` : ""}
                                onChangeText={text => sanitizePriceInput(text)}
                                autoCapitalize="none"
                            />
                        </View>
                    </View>
                    <View style={styles.field}>
                        <Text style={styles.text}>Link:</Text>
                        <TextInput
                            style={styles.input}
                            value={url}
                            onChangeText={text => setUrl(text)}
                            autoCapitalize="none"
                        />
                    </View>
                    <View style={styles.imageRow}>
                        <TouchableOpacity onPress={pickImage}>
                            <View style={styles.button}>
                                <Text style={styles.buttonText}>Upload Image</Text>
                            </View>
                        </TouchableOpacity>
                        {image &&
                        <Image source={{ uri: image.uri }} style={styles.giftImage} />
                        }
                    </View>
                    <TouchableOpacity onPress={submitGift}>
                        <View style={styles.button}>
                            <Text style={styles.buttonText}>Add Gift</Text>
                        </View>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => navigation.goBack()}>
                        <View style={styles.button}>
                            <Text style={styles.buttonText}>Cancel</Text>
                        </View>
                    </TouchableOpacity>
                </View>


                
            </KeyboardAvoidingView>
        </SafeAreaView>
    )
};

export default AddGiftPage;