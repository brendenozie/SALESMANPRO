// File: contexts/StoreContext.tsx
'use client';

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useMemo,
  ReactNode,
  Dispatch,
  SetStateAction,
} from 'react';
import { StoreForm } from '../types/typings'; // Ensure StoreForm is correctly imported
import { buildTenantUrl } from '@/lib/tenant/tenant-router';

//
// 1. Define the shape of what our context will provide.
//
export interface StoreRbacState {
  permissions: string[];
  isCompanyOwner: boolean;
  isSuperAdmin: boolean;
  isStaff: boolean;
  roleName: string | null;
  accessScope: string;
  assignedLocationIds: string[];
}

interface StoreContextType {
  // The full StoreForm fetched from Prisma → passed in from StoreLayout
  storeFormData: StoreForm | null;

  // Setter so that pages/children can enrich or update storeFormData
  setStoreFormData: Dispatch<SetStateAction<StoreForm | null>>;

  // The ID of the service the user clicked “Learn More” on.
  // Components can read this if they need to prefill a contact form, etc.
  inquiryServiceId: string | number | null;

  // Setter so that any child can call setInquiryServiceId(...)
  setInquiryServiceId: Dispatch<SetStateAction<string | number | null>>;

  // Add the userRole to the context type
  userRole: string;
  
  userId: string;

  // Tenant-aware URL builder
  buildUrl: (path: string, query?: Record<string, any> | string) => string;

  // Non-destructive component overrides
  componentOverrides?: Record<string, any>;

  // Centralized RBAC state for permission-aware UI rendering
  rbac?: StoreRbacState;
  hasPermission: (permission: string) => boolean;
}

//
// 2. Create a context with that type. We start it as null, and will throw
//    if someone tries to use it outside of a Provider.
//
const defaultStoreContext: StoreContextType = {
  storeFormData: null,
  setStoreFormData: () => {},
  inquiryServiceId: null,
  setInquiryServiceId: () => {},
  userRole: '',
  userId: '',
  buildUrl: (path: string) => path,
  componentOverrides: {},
  rbac: undefined,
  hasPermission: () => false,
};

const StoreContext = createContext<StoreContextType | null>(null);

//
// 3. A “safe” hook to read our context value.
//
export function useStoreContext(): StoreContextType {
  const context = useContext(StoreContext);
  return context || defaultStoreContext;
}

//
// 4. (Optional) If you prefer a “useStore” alias, you can keep it too.
//
export const useStore = useStoreContext;

//
// 5. The Provider component. It expects the `initialStore` (a StoreForm object)
//    and `userRole`, then sets up local state for storeFormData & inquiryServiceId.
//
interface StoreContextProviderProps {
  children: ReactNode;
  initialStore: StoreForm | null; // The initial store data, can be null if not available
  userRole: string; // New prop for the user's role
  userId: string; // New prop for the user's ID
  componentOverrides?: Record<string, any>;
  rbac?: StoreRbacState;
}

export function StoreContextProvider({
  children,
  initialStore,
  userRole, // Destructure userRole from props
  userId, // New prop for the user's ID
  componentOverrides = {},
  rbac,
}: StoreContextProviderProps) {
  const [storeFormData, setStoreFormData] = useState<StoreForm | null>(initialStore);
  const [inquiryServiceId, setInquiryServiceId] = useState<string | number | null>(null);
  const prevStoreRef = useRef<StoreForm | null>(null);

  useEffect(() => {
    if (initialStore && initialStore !== prevStoreRef.current) {
      prevStoreRef.current = initialStore;
      setStoreFormData((prev) => {
        if (
          prev &&
          prev.name === initialStore.name &&
          prev.description === initialStore.description &&
          prev.logoUrl === initialStore.logoUrl &&
          prev.bannerUrl === initialStore.bannerUrl &&
          (prev as any).websiteConfig === (initialStore as any).websiteConfig &&
          (prev as any).componentOverrides === (initialStore as any).componentOverrides &&
          prev.heroSlides === initialStore.heroSlides &&
          (prev as any).sections === (initialStore as any).sections
        ) {
          return prev;
        }
        return prev ? { ...prev, ...initialStore } : initialStore;
      });
    }
  }, [initialStore]);

  const buildUrl = useMemo(() => {
    const slug = storeFormData?.slug || 'store';
    return (path: string, query?: Record<string, any> | string) =>
      buildTenantUrl({ slug, path, query });
  }, [storeFormData?.slug]);

  const permissionSet = useMemo(
    () => new Set(rbac?.permissions || []),
    [rbac?.permissions],
  );

  const hasPermission = useMemo(() => {
    return (permission: string) => {
      if (!rbac) return true; // Legacy fallback when provider does not pass rbac
      if (rbac.isSuperAdmin || rbac.isCompanyOwner) return true;
      return permissionSet.has(permission);
    };
  }, [rbac, permissionSet]);

  // Memoize context value to prevent unnecessary re-rendering across storefront tree
  const value = useMemo<StoreContextType>(
    () => ({
      storeFormData,
      setStoreFormData,
      inquiryServiceId,
      setInquiryServiceId,
      userRole,
      userId,
      buildUrl,
      componentOverrides,
      rbac,
      hasPermission,
    }),
    [storeFormData, inquiryServiceId, userRole, userId, buildUrl, componentOverrides, rbac, hasPermission],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

/**
 * ⚡ StoreDataSync Helper
 * Allows Server-Rendered pages (like page.tsx) to seamlessly enrich StoreContext
 * with deep page data without forcing client waterfalls or unnecessary re-renders.
 */
export function StoreDataSync({ data }: { data: StoreForm | null }) {
  const { setStoreFormData } = useStoreContext();
  const prevDataRef = useRef<StoreForm | null>(null);

  useEffect(() => {
    if (data && data !== prevDataRef.current) {
      prevDataRef.current = data;
      setStoreFormData((prev) => {
        if (
          prev &&
          prev.name === data.name &&
          prev.description === data.description &&
          (prev as any).componentOverrides === (data as any).componentOverrides &&
          (prev as any).sections === (data as any).sections &&
          prev.heroSlides === data.heroSlides &&
          prev.promotions === data.promotions &&
          prev.testimonials === data.testimonials
        ) {
          return prev;
        }
        return prev ? { ...prev, ...data } : data;
      });
    }
  }, [data, setStoreFormData]);

  return null;
}