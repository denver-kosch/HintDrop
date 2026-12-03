import ScreenHeading from '@/components/screenHeading';
import { Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppNavigation } from '@/hooks/appNav';
import { useNotFoundStyles } from '@/styles';


export default function NotFoundScreen() {
  const navigation = useAppNavigation();
  const styles = useNotFoundStyles();

  return (
    <>
      <SafeAreaView style={[styles.safeArea, styles.container]} edges={['top', 'bottom']}>
        <View style={styles.recoveryCard}>
          <ScreenHeading title="Page not found" glyph="drop" subtitle="This screen isn’t available. Your lists are still on Home." />
          <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate("Main", { screen: "Home" })} style={styles.button}>
            <Text style={styles.buttonText}>Back to Home</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </>
  );
}

