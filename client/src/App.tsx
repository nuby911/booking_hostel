import { Navigate, Route, Routes } from "react-router-dom";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { GuestLayout } from "@/components/layout/GuestLayout";
import { ProtectedRoute } from "@/components/common/ProtectedRoute";
import { AdminDashboardPage } from "@/pages/admin/AdminDashboardPage";
import { AdminRoomsPage } from "@/pages/admin/AdminRoomsPage";
import { AdminFacilitiesPage } from "@/pages/admin/AdminFacilitiesPage";
import { AdminReservationsPage } from "@/pages/admin/AdminReservationsPage";
import { AdminPaymentsPage } from "@/pages/admin/AdminPaymentsPage";
import { AdminReviewsPage } from "@/pages/admin/AdminReviewsPage";
import { AdminFaqsPage } from "@/pages/admin/AdminFaqsPage";
import { AdminReportsPage } from "@/pages/admin/AdminReportsPage";
import { AdminSettingsPage } from "@/pages/admin/AdminSettingsPage";
import { AdminEnterprisePage } from "@/pages/admin/AdminEnterprisePage";
import { HomePage } from "@/pages/guest/HomePage";
import { RoomsPage } from "@/pages/guest/RoomsPage";
import { RoomDetailPage } from "@/pages/guest/RoomDetailPage";
import { AboutPage } from "@/pages/guest/AboutPage";
import { CheckoutPage } from "@/pages/guest/CheckoutPage";
import { MyReservationsPage } from "@/pages/guest/MyReservationsPage";
import { InvoicePage } from "@/pages/guest/InvoicePage";
import { ProfilePage } from "@/pages/guest/ProfilePage";
import { LoginPage } from "@/pages/auth/LoginPage";
import { RegisterPage } from "@/pages/auth/RegisterPage";
import { ForgotPasswordPage } from "@/pages/auth/ForgotPasswordPage";
import { ResetPasswordPage } from "@/pages/auth/ResetPasswordPage";

export function App() {
  return (
    <Routes>
      <Route element={<ProtectedRoute roles={["admin"]} />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminDashboardPage />} />
          <Route path="rooms" element={<AdminRoomsPage />} />
          <Route path="facilities" element={<AdminFacilitiesPage />} />
          <Route path="reservations" element={<AdminReservationsPage />} />
          <Route path="payments" element={<AdminPaymentsPage />} />
          <Route path="reviews" element={<AdminReviewsPage />} />
          <Route path="faqs" element={<AdminFaqsPage />} />
          <Route path="reports" element={<AdminReportsPage />} />
          <Route path="settings" element={<AdminSettingsPage />} />
          <Route path="enterprise" element={<AdminEnterprisePage />} />
        </Route>
      </Route>

      <Route element={<GuestLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/rooms" element={<RoomsPage />} />
        <Route path="/rooms/:id" element={<RoomDetailPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route element={<ProtectedRoute />}>
          <Route path="/checkout/:bookingCode" element={<CheckoutPage />} />
          <Route path="/my-reservations" element={<MyReservationsPage />} />
          <Route path="/invoice/:bookingCode" element={<InvoicePage />} />
          <Route path="/profile" element={<ProfilePage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default App;
