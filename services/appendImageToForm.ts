import { File } from 'expo-file-system';
import type { ImagePickerAsset } from 'expo-image-picker';
import { Platform } from 'react-native';

export async function appendImageToForm(form: FormData, image: ImagePickerAsset) {
    if (Platform.OS !== 'web') {
        form.append('image', new File(image.uri));
        return;
    }

    if (image.file) {
        form.append('image', image.file);
        return;
    }

    const response = await fetch(image.uri);
    form.append('image', await response.blob(), image.fileName || 'photo');
}
