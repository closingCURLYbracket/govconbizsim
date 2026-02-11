import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "./AuthContext";

export interface ImpersonatedPerson {
  person_id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  unit_id?: string | null;
  unit_name?: string | null;
}

interface ImpersonationContextType {
  impersonatedPerson: ImpersonatedPerson | null;
  impersonate: (person: ImpersonatedPerson) => void;
  clearImpersonation: () => void;
}

const ImpersonationContext = createContext<ImpersonationContextType | undefined>(
  undefined
);

export function ImpersonationProvider({ children }: { children: ReactNode }) {
  const [impersonatedPerson, setImpersonatedPerson] =
    useState<ImpersonatedPerson | null>(null);

  function impersonate(person: ImpersonatedPerson) {
    setImpersonatedPerson(person);
  }

  function clearImpersonation() {
    setImpersonatedPerson(null);
  }

  return (
    <ImpersonationContext.Provider
      value={{ impersonatedPerson, impersonate, clearImpersonation }}
    >
      {children}
    </ImpersonationContext.Provider>
  );
}

export function useImpersonation() {
  const context = useContext(ImpersonationContext);
  if (context === undefined) {
    throw new Error(
      "useImpersonation must be used within an ImpersonationProvider"
    );
  }
  return context;
}

/**
 * Returns the active person_id — either the impersonated person or
 * the real user's person record (resolved from auth email).
 */
export function useActivePersonId(): {
  personId: string | null;
  personName: string | null;
  unitId: string | null;
  unitName: string | null;
  loading: boolean;
} {
  const { user } = useAuth();
  const { impersonatedPerson } = useImpersonation();
  const [realPersonId, setRealPersonId] = useState<string | null>(null);
  const [realName, setRealName] = useState<string | null>(null);
  const [realUnitId, setRealUnitId] = useState<string | null>(null);
  const [realUnitName, setRealUnitName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (impersonatedPerson) {
      setLoading(false);
      return;
    }

    async function resolve() {
      if (!user?.email) {
        setLoading(false);
        return;
      }
      const { data } = await supabase
        .from("person")
        .select("person_id, first_name, last_name, role:role!role_id(department:department!department_id(unit_id, business_unit:business_unit!unit_id(name)))")
        .eq("email", user.email)
        .eq("is_deleted", false)
        .limit(1)
        .single();
      if (data) {
        setRealPersonId(data.person_id);
        setRealName(`${data.first_name} ${data.last_name}`);
        const role = data.role as unknown as { department: { unit_id: string; business_unit: { name: string } } } | null;
        setRealUnitId(role?.department?.unit_id ?? null);
        setRealUnitName(role?.department?.business_unit?.name ?? null);
      }
      setLoading(false);
    }
    resolve();
  }, [user, impersonatedPerson]);

  if (impersonatedPerson) {
    return {
      personId: impersonatedPerson.person_id,
      personName: `${impersonatedPerson.first_name} ${impersonatedPerson.last_name}`,
      unitId: impersonatedPerson.unit_id ?? null,
      unitName: impersonatedPerson.unit_name ?? null,
      loading: false,
    };
  }

  return { personId: realPersonId, personName: realName, unitId: realUnitId, unitName: realUnitName, loading };
}
