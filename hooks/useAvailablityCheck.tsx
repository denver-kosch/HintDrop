import { useState, useEffect } from "react";
import apiCall from "../services/apiCall";

export type FieldStatus = "idle" | "available" | "taken" | "invalid" | "checking" | "tooShort" | "invalidCharacters" | "unavailable";
type UsernameIssue = "tooShort" | "invalidCharacters";

type UseFieldAvailabilityOptions = {
    field: "email" | "username";
    currentValue?: string;
    minLength?: number;
    delay?: number;
};

export const USERNAME_MIN_LENGTH = 5;

export const getUsernameIssue = (value: string, minLength = USERNAME_MIN_LENGTH): UsernameIssue | undefined => {
    const cleanValue = value.trim();
    if (cleanValue.length < minLength) return "tooShort";
    if (!/^[a-zA-Z0-9_]+$/.test(cleanValue)) return "invalidCharacters";
};

export const getUsernameMessage = (status: FieldStatus, minLength = USERNAME_MIN_LENGTH) => {
    switch (status) {
        case "tooShort": return `Username must be at least ${minLength} characters.`;
        case "invalidCharacters": return "Use only letters, numbers, and underscores.";
        case "taken": return "That username is already taken.";
        case "checking": return "Checking username availability…";
        case "unavailable": return "Couldn’t check username availability. Try changing the username or try again later.";
    }
};

const normalize = (value: string) => value.trim().toLowerCase();

const useAvailabilityCheck = (value: string, { field, currentValue, minLength = USERNAME_MIN_LENGTH, delay = 400 }: UseFieldAvailabilityOptions):
    [availability: FieldStatus, isFieldValid: boolean] => {
    const cleanValue = normalize(value);
    const unchanged = Boolean(cleanValue) && currentValue !== undefined && cleanValue === normalize(currentValue);
    const [checked, setChecked] = useState<{ value: string; field: typeof field; status: FieldStatus }>();

    useEffect(() => {
        setChecked(undefined);
        if (!cleanValue || unchanged) return;

        const controller = new AbortController();
        const update = (status: FieldStatus) => {
            if (!controller.signal.aborted) setChecked({ value: cleanValue, field, status });
        };
        const timeout = setTimeout(async () => {
            const issue = field === "username"
                ? getUsernameIssue(cleanValue, minLength)
                : /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(cleanValue) ? undefined : "invalid";

            if (issue) {
                update(issue);
                return;
            }

            update("checking");
            try {
                const response = await apiCall<{ success: boolean; available: boolean }>("users/check-keys", {
                    method: "POST", body: { [field]: cleanValue }, signal: controller.signal,
                });
                update(response.success ? (response.available ? "available" : "taken") : "unavailable");
            } catch {
                update("unavailable");
            }
        }, delay);
        return () => {
            clearTimeout(timeout);
            controller.abort();
        };
    }, [cleanValue, field, unchanged, minLength, delay]);

    const status = !cleanValue || unchanged || checked?.value !== cleanValue || checked.field !== field ? "idle" : checked.status;
    return [status, unchanged || status === "available"];
};

export default useAvailabilityCheck;
