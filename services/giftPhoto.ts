import apiCall from './apiCall';

export const getGiftPhoto = async (id: number, signal: AbortSignal) => {
    const photo = await apiCall<Blob>(`gifts/${id}/photo`, { responseType: 'blob', signal });
    if (signal.aborted) return;
    return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === 'string') resolve(reader.result);
            else reject(new Error('Could not read the gift photo.'));
        };
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(photo);
    });
};
