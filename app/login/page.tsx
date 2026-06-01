import { AvatarApp } from '../../components/AvatarApp';

export default function LoginPage() {
  return (
    <AvatarApp
      initialRoute="onboarding"
      initialOnboardingLogin={true}
    />
  );
}
