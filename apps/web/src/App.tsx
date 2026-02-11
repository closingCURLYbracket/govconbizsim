import { BrowserRouter, Routes, Route, Navigate } from "react-router";
import { AuthProvider } from "@/contexts/AuthContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import AppShell from "@/components/AppShell";
import LoginPage from "@/pages/LoginPage";
import DashboardPage from "@/pages/DashboardPage";
import OrganizationPage from "@/pages/org/OrganizationPage";
import DivisionDetailPage from "@/pages/org/DivisionDetailPage";
import BusinessUnitDetailPage from "@/pages/org/BusinessUnitDetailPage";
import NewDivisionPage from "@/pages/org/NewDivisionPage";
import NewBusinessUnitPage from "@/pages/org/NewBusinessUnitPage";

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<ProtectedRoute />}>
            <Route element={<AppShell />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/org" element={<OrganizationPage />} />
              <Route path="/org/divisions/new" element={<NewDivisionPage />} />
              <Route path="/org/divisions/:id" element={<DivisionDetailPage />} />
              <Route path="/org/divisions/:id/units/new" element={<NewBusinessUnitPage />} />
              <Route path="/org/units/:id" element={<BusinessUnitDetailPage />} />
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
            </Route>
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
