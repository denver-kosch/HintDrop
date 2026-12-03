import { Text } from "react-native";
import { getUsernameMessage, type FieldStatus } from "@/hooks/useAvailablityCheck";
import { useUSIStyles } from "@/styles";

const UsernameStatusIndicator = ({status}: { status: FieldStatus }) => {
	const styles = useUSIStyles();
	switch (status) {
		case "available":
			return <Text accessibilityLiveRegion="polite" style={[styles.status, styles.available]}>Username is available</Text>;
		case "tooShort":
		case "invalidCharacters":
		case "taken":
		case "unavailable":
			return <Text accessibilityLiveRegion="polite" style={[styles.status, styles.invalid]}>{getUsernameMessage(status)}</Text>;
		case "checking":
			return <Text accessibilityLiveRegion="polite" style={styles.status}>{getUsernameMessage(status)}</Text>;
		default:
			return null;
	}
};

export default UsernameStatusIndicator;