import { Route, Routes } from 'react-router-dom';
import { LoginPage } from '@/features/auth/LoginPage';
import { SignupPage } from '@/features/auth/SignupPage';
import { VerifyPage } from '@/features/auth/VerifyPage';
import { ResetPage } from '@/features/auth/ResetPage';
import { WelcomePage } from '@/features/family/WelcomePage';
import { JoinPage } from '@/features/family/JoinPage';
import { PlaceholderHome } from '@/features/family/PlaceholderHome';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/verify" element={<VerifyPage />} />
      <Route path="/reset" element={<ResetPage />} />
      <Route path="/welcome" element={<WelcomePage />} />
      <Route path="/join/:code" element={<JoinPage />} />
      <Route path="*" element={<PlaceholderHome />} />
    </Routes>
  );
}
