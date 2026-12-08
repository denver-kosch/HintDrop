import { Image } from 'react-native';

export default function KindwinkMark({ size = 30 }: { size?: number }) {
    return <Image accessible={false} resizeMode="contain" source={require('@/assets/images/kindwink-mark.png')}
        style={{ width: size, height: size }} />;
}
