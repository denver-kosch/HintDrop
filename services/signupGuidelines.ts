// Kept only in the current app session, so email signup can hand off to the username screen.
let signupEmail = '';

const normalizeEmail = (email?: string) => email?.trim().toLowerCase() ?? '';

export const understoodSignupGuidelines = (email?: string) =>
    Boolean(signupEmail && signupEmail === normalizeEmail(email));

export const rememberSignupGuidelines = (email?: string) => {
    signupEmail = normalizeEmail(email);
};

export const clearSignupGuidelines = () => { signupEmail = ''; };
