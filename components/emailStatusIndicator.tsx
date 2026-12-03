import { Text } from "react-native";
import  { FieldStatus } from "@/hooks/useAvailablityCheck";
import { useUSIStyles } from "@/styles";

const EmailStatusIndicator = ({status}: { status: FieldStatus }) => {
	const styles = useUSIStyles();
	switch (status) {
		case "checking":
			return <Text style={styles.status}>Checking...</Text>;
		case "taken":
			return <Text style={[styles.status, styles.taken]}>Email is already in use</Text>;
		case "invalid":
			return <Text style={[styles.status, styles.invalid]}>Invalid email</Text>;
		case "unavailable":
			return <Text style={[styles.status, styles.invalid]}>Couldn’t check email availability.</Text>;
		default:
			return <Text style={styles.status}> </Text>;
	}
};

export default EmailStatusIndicator;