import { ApiError } from "./functions.js";

const cleanName = value => {
    if (typeof value !== "string") return null;
    const name = value.trim().normalize("NFC");
    return name && name.length <= 80 && !/[\u0000-\u001f\u007f]/.test(name) ? name : null;
};

export const signupNames = (input, strict = false) => {
    const first_name = cleanName(input?.first_name);
    const last_name = cleanName(input?.last_name);
    if (strict && ["first_name", "last_name"].some(key => {
        const value = input?.[key];
        return value !== undefined && (typeof value !== "string" || (value.trim() && !cleanName(value)));
    })) {
        throw new ApiError(400, "Use up to 80 characters for each name.");
    }
    return { first_name, last_name };
};

// For other people's avatars, send initials instead of full names.
export const nameInitials = ({ first_name, last_name }) =>
    [first_name, last_name].map(name => Array.from(name?.trim().normalize("NFC") ?? "")[0] ?? "")
        .join("").toUpperCase() || null;

export const withNameInitials = ({ first_name, last_name, ...profile }) =>
    ({ ...profile, initials: nameInitials({ first_name, last_name }) });
