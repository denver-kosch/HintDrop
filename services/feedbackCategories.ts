export const feedbackCategories = {
    bug: 'Bug',
    suggestion: 'Suggestion',
    confusing: 'Something confusing',
};

export type FeedbackCategory = keyof typeof feedbackCategories;
