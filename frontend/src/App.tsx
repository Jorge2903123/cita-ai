import { BrowserRouter } from "react-router-dom";
import { ApiFaultSimulator } from "@/components/feedback/ApiFaultSimulator";
import { AuthProvider } from "@/context/AuthContext";
import { TenantProvider } from "@/context/TenantContext";
import { AppRouter } from "@/router/AppRouter";

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <TenantProvider>
          <AppRouter />
          <ApiFaultSimulator />
        </TenantProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}