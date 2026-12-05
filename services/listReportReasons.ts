export const listReportReasons = {
    unmarked_adult: 'Adult content without an 18+ warning',
    unsafe: 'Harmful or inappropriate content',
    spam: 'Spam, scam, or suspicious links',
    other: 'Something else',
};

export type ListReportReason = keyof typeof listReportReasons;
