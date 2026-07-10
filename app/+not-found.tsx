import { Text, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack } from 'expo-router';
import { useAppNavigation } from '@/hooks/appNav';
import { useNotFoundStyles } from '@/styles';


export default function NotFoundScreen() {
  const navigation = useAppNavigation();
  const styles = useNotFoundStyles();

  return (
    <>
      <Stack.Screen options={{ title: 'Oops!' }} />
      <SafeAreaView style={[styles.safeArea, styles.container]} edges={['top', 'bottom']}>
        <Text style={styles.title}>This screen doesn't exist.</Text>
        <TouchableOpacity onPress={() => navigation.navigate("Main", { screen: "Home" })} style={styles.button}>
          <Text style={styles.buttonText}>Go to home screen!</Text>
        </TouchableOpacity>
      </SafeAreaView>
    </>
  );
}

