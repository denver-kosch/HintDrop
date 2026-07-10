import { FC, useEffect, useState } from "react";
import { ShareListModalProps } from "@/types";
import { useModalStyles } from "@/styles";
import { Modal, View, Text, TextInput, TouchableOpacity, Image, KeyboardAvoidingView } from "react-native";
import apiCall from "@/services/apiCall";



const ShareListModal: FC<ShareListModalProps>= ({ visible, onClose, listId }) => {
    const styles = useModalStyles();
    const [search, setSearch] = useState<string>("");
    const [searchResults, setSearchResults] = useState([]);

    const closeModal = () => {
        setSearch("");
        setSearchResults([]);
        onClose();
    }

    
    useEffect(() => {
        const fetchSearchResults = setTimeout(async () => {
            const cleanSearch = search.trim().toLowerCase();
            if (cleanSearch.length > 0) 
                    apiCall(`users/find?query=${encodeURIComponent(cleanSearch)}`)
                    .then((response: any) => setSearchResults(response.users))
                    .catch(error => console.error("Error fetching search results:", error));
            else setSearchResults([]);
        }, 500);
        return () => clearTimeout(fetchSearchResults);
    }, [search]);
    
    const SearchResults = () => {
        const shareList = async (username: string) => {
            await apiCall(`lists/${listId}/share`, { method: "POST", body: { username } }).catch(error => console.error("Error sharing list:", error)).finally(() => onClose());
        };

        const ResultsRow = ({ user }: { user: { username: string, profilePic: string } }) => {
            console.log("results rows: ", user);
            return (
            <TouchableOpacity onPress={() => shareList(user.username)} style={styles.resultsRow}>
                <Image source={{ uri: user.profilePic}} style={styles.resultUserPic} />
                <Text style={styles.resultUsername}>{user.username}</Text>
            </TouchableOpacity>
        )};

        return <View style={styles.searchResults}>{searchResults.map((user: any) => <ResultsRow key={user.username} user={user} />)}</View>;
    }


    return (
        <Modal visible={visible} transparent={true} animationType="slide" onRequestClose={closeModal} >
            <KeyboardAvoidingView style={styles.modalBackdrop}>
                <View style={styles.modalContent}>
                    <Text style={styles.modalTitle}>Share Your List</Text>
                    <TextInput value={search} onChangeText={setSearch} placeholder="Enter recipient's username..." style={styles.input} />
                    {search.length > 0 && <SearchResults />}

                    <TouchableOpacity onPress={closeModal}><Text>Cancel</Text></TouchableOpacity>
                </View>
            </KeyboardAvoidingView>
        </Modal>
    );
};

export default ShareListModal;