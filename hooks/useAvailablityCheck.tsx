import { useState, useEffect } from "react";
import apiCall from "../services/apiCall";

export type FieldStatus = "idle" | "available" | "taken" | "invalid" | "checking";

type UseFieldAvailabilityOptions = {
	field: "email" | "username";
    currentValue?: string;
    minLength?: number;
    delay?: number;

};

const useAvailabilityCheck = (value: string, {field, currentValue, minLength = 5, delay = 400}: UseFieldAvailabilityOptions) : [availability: FieldStatus, isFieldValid: boolean] => {
    const [availabilityStatus, setStatus] = useState<FieldStatus>("idle");

    useEffect(() => {
		const cleanValue = value.toLocaleLowerCase().trim();

		if (!cleanValue || cleanValue === currentValue) {
			setStatus("idle");
			return;
		}

		const controller = new AbortController();

		const timeout = setTimeout(async () => {
			const isUsernameValid = field === "username" && cleanValue.length >= minLength && /^[a-zA-Z0-9_]+$/.test(cleanValue);

			const isEmailValid = field === "email" && /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(cleanValue);

			if ((field === "username" && !isUsernameValid) || (field === "email" && !isEmailValid)) {
				setStatus("invalid");
				return;
			}

			setStatus("checking");

			try {
				const body = field === "email" ? { email: cleanValue } : { username: cleanValue }
				const response = await apiCall<{ success: boolean; available: boolean; }>("users/check-keys", { method: "POST", body, signal: controller.signal});
				if (!response?.success) {
					setStatus("idle");
					return;
				}
				setStatus(response.available ? "available" : "taken");
			} catch (err) {
				if (err instanceof Error && err.name === "AbortError") return;
            	setStatus("idle");
			}
		}, delay);
		return () => {
			clearTimeout(timeout);
			controller.abort();
		}
	}, [value, field, currentValue, minLength, delay]);
	return [availabilityStatus, availabilityStatus === "available" || value.trim() === currentValue ];
};

export default useAvailabilityCheck;