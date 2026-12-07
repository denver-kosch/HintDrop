import { useState } from 'react';
import { Image, type ImageStyle, type StyleProp } from 'react-native';
import { profilePhotoUrl } from '@/services/serverEndpoint';

export default function AvatarPhoto({ path, style, accessibilityLabel }: {
    path?: string | null;
    style: StyleProp<ImageStyle>;
    accessibilityLabel?: string;
}) {
    const [failedUri, setFailedUri] = useState<string>();
    // Let the text underneath show through when an older backend sends the default image.
    if (!path || /\/placeholder\.png(?:[?#]|$)/.test(path)) return null;
    const uri = profilePhotoUrl(path);
    if (uri === failedUri) return null;
    return <Image key={uri} source={{ uri }} style={style} resizeMode="cover"
        accessibilityLabel={accessibilityLabel} onError={() => setFailedUri(uri)} />;
}
