import { useAppNavigation } from "@/hooks/appNav";
import { TrashIcon } from "@/hooks/icons";
import apiCall from "@/services/apiCall";
import { COLORS, useGiftDetailStyles } from "@/styles";
import { Gift } from "@/types";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { View, Text, Image, TouchableOpacity, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";


function GiftDetailsPage({ route }: any) {
    const { id } = route.params;
    const navigation = useAppNavigation();
    const styles = useGiftDetailStyles();
    const [loading, setLoading] = useState(false);
    const [gift, setGift] = useState<Gift | null>(null);

    useFocusEffect(
        useCallback(() => {
            const getGift = async () => {
                setLoading(true);
                await apiCall(`gifts/${id}`)
                .then((res: any) => {setGift(res.gift)})
                .catch(console.error)
                .finally(() => setLoading(false));
            }
            getGift();
    }, [id]));

    const deleteGift = async (id: number) => {
        await apiCall(`gifts/${id}`, { method: "DELETE" }).catch(error => {Alert.alert('Failed to delete', error.message)});
        navigation.goBack();
    };

    if (loading) return <View><Text>Loading...</Text></View>;

    return (
        <SafeAreaView style={styles.safeArea} edges={['top']}>
            <View style={styles.container}>
                <Text style={styles.header}>{gift?.name}</Text>
                <Image source={ { uri: gift?.image_url }} resizeMode="contain" style={styles.giftImage} />

                <TouchableOpacity onPress={() => deleteGift(id)}><TrashIcon color={COLORS.onyx} size={20} /></TouchableOpacity>
            </View>
        </SafeAreaView>
    )
}

export default GiftDetailsPage;