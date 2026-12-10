import { useContext } from "react";
import {
  PlatformAuthContext,
  type PlatformAuthContextValue,
} from "@/context/PlatformAuthContext";

export function usePlatformAuth(): PlatformAuthContextValue {
  const context = useContext(PlatformAuthContext);

  if (!context) {
    throw new Error("usePlatformAuth debe usarse dentro de PlatformAuthProvider.");
  }

  return context;
}
