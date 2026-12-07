import { Text, TextInput, View } from 'react-native';
import type { LoginPageProps } from '@/types';

export default function SignupNameFields({ styles, firstName, lastName, setFirstName, setLastName, disabled = false }: {
    styles: LoginPageProps['styles'];
    firstName: string;
    lastName: string;
    setFirstName: (name: string) => void;
    setLastName: (name: string) => void;
    disabled?: boolean;
}) {
    return (
        <>
            <View style={styles.field}>
                <Text style={styles.text}>First name</Text>
                <TextInput accessibilityLabel="First name" style={styles.input} value={firstName} onChangeText={setFirstName}
                    autoComplete="given-name" autoCapitalize="words" maxLength={80} editable={!disabled} />
            </View>
            <View style={styles.field}>
                <Text style={styles.text}>Last name (optional)</Text>
                <TextInput accessibilityLabel="Last name (optional)" style={styles.input} value={lastName} onChangeText={setLastName}
                    autoComplete="family-name" autoCapitalize="words" maxLength={80} editable={!disabled} />
            </View>
        </>
    );
}
