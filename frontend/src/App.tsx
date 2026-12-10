import { BrowserRouter } from "react-router-dom";
import { AuthProvider } from "@/context/AuthContext";
import { PlatformAuthProvider } from "@/context/PlatformAuthContext";
import { TenantProvider } from "@/context/TenantContext";
import { AppRouter } from "@/router/AppRouter";

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <PlatformAuthProvider>
          <TenantProvider>
            <AppRouter />
          </TenantProvider>
        </PlatformAuthProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
