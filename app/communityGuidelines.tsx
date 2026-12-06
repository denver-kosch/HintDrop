import { Guidelines } from '@/components/communityGuidelines';
import { useAppNavigation } from '@/hooks/appNav';

export default function CommunityGuidelinesPage() {
    const navigation = useAppNavigation();
    return <Guidelines onBack={() => navigation.goBack()} />;
}
