"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  ReactNode,
} from "react";
import ProgressBar from "@badrap/bar-of-progress";
import { useSession } from "next-auth/react";
import { useTheme } from "next-themes";
import { Router } from "next/router";
import { toast } from "react-hot-toast";
import { tracker } from "@/lib/analytics/tracker";
import { InteractionEventType, InteractionChannel } from "@/lib/analytics/types";

const StateContext = createContext<AppContextType | undefined>(undefined);

interface CartItem {
  id: string;
  title?: string | null;
  name?: string | null;
  finalPrice: number;
  quantity: number;
  selectedOptions?: Record<string, string> | null;
  [key: string]: any; 
}

interface ClickState {
  chat: boolean;
  cart: boolean;
  userProfile: boolean;
  notification: boolean;
}

interface AppContextType {
  user: any;
  cart: CartItem[];
  addToCart: (product: CartItem) => void;
  removeFromCart: (target: string | CartItem, selectedOptions?: any) => void;
  decreaseQuantity: (target: string | CartItem, selectedOptions?: any) => void;
  clearCart: (saveBackup?: boolean) => void;
  restoreCart: (items?: CartItem[]) => void;

  currentColor: string;
  isDarkMode: boolean;
  activeMenu: boolean;
  screenSize: number | undefined;

  setScreenSize: (size: number | undefined) => void;
  handleClick: (clicked: keyof ClickState) => void;

  isClicked: ClickState;
  initialState: ClickState;

  setIsClicked: (value: ClickState) => void;
  setActiveMenu: (value: boolean) => void;
  setCurrentColor: (value: string) => void;
  setIsDarkMode: (value: boolean) => void;
  setMode: (mode: string) => void;
  setColor: (color: string) => void;

  themeSettings: boolean;
  setThemeSettings: (value: boolean) => void;

  isLoading: boolean;
  cartSubtotal: number;
  totalPrice: number; // Added to match consumer expectations in your custom templates

  isOpen: boolean;
  setIsOpen: (value: boolean) => void;

  onClose: boolean;
  setOnClose: (value: boolean) => void;

  onUpdate: any;
  setOnUpdate: (value: any) => void;

  isCartOpen: boolean;
  setIsCartOpen: (value: boolean) => void;
}

const initialState: ClickState = {
  chat: false,
  cart: false,
  userProfile: false,
  notification: false,
};

const progress = new ProgressBar({
  size: 4,
  color: "orange",
  className: "z-50",
  delay: 80,
});

interface ProviderProps {
  children: ReactNode;
}

export const ContextProvider = ({ children }: ProviderProps) => {
  const { data: session } = useSession();
  const [user, setUser] = useState<any>(null);

  const [screenSize, setScreenSize] = useState<number | undefined>(undefined);
  const [currentColor, setCurrentColor] = useState<string>("#03C9D7");

  // Single source of truth for dark mode: next-themes. It injects a blocking
  // script that applies the `dark` class on <html> before first paint, so the
  // page no longer flashes light and then switches after hydration.
  const { resolvedTheme, setTheme } = useTheme();
  const isDarkMode = resolvedTheme === "dark";
  const setIsDarkMode = (value: boolean) => {
    setTheme(value ? "dark" : "light");
    try {
      // Keep the legacy key in sync for any older readers.
      localStorage.setItem("themeMode", value ? "Dark" : "Light");
    } catch {}
  };

  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);
  const [themeSettings, setThemeSettings] = useState<boolean>(false);

  const [activeMenu, setActiveMenu] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return JSON.parse(localStorage.getItem("activeMenu") || "true");
    }
    return true;
  });

  const [isClicked, setIsClicked] = useState<ClickState>(initialState);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const [cart, setCart] = useState<CartItem[]>(() => {
    if (typeof window !== "undefined") {
      try {
        return JSON.parse(localStorage.getItem("cart") || "[]");
      } catch {
        return [];
      }
    }
    return [];
  });

  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [onClose, setOnClose] = useState<boolean>(false);
  const [onUpdate, setOnUpdate] = useState<any>(null);

  useEffect(() => {
    setUser(session?.user || null);
  }, [session]);

  // Router loading indicator
  useEffect(() => {
    const start = () => setIsLoading(true);
    const end = () => setIsLoading(false);

    Router.events.on("routeChangeStart", start);
    Router.events.on("routeChangeComplete", end);
    Router.events.on("routeChangeError", end);

    return () => {
      Router.events.off("routeChangeStart", start);
      Router.events.off("routeChangeComplete", end);
      Router.events.off("routeChangeError", end);
    };
  }, []);

  // Persist cart + menu
  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem("cart", JSON.stringify(cart));
      localStorage.setItem("activeMenu", JSON.stringify(activeMenu));
    }
  }, [cart, activeMenu]);

  // Mirror the theme onto <body> for legacy selectors (e.g. `body.dark`).
  // The authoritative `dark` class lives on <html>, set pre-paint by next-themes.
  useEffect(() => {
    if (isDarkMode) document.body.classList.add("dark");
    else document.body.classList.remove("dark");
  }, [isDarkMode]);

  // Deterministic identifier string to safely evaluate multi-variant & package line equality
  const getLineHash = (item: CartItem) => {
    const baseParts = [item.id];
    if (item.itemType === "PACKAGE" || item.storePackageId) {
      baseParts.push(`pkg:${item.storePackageId || item.id}`);
      if (item.tierId) baseParts.push(`tier:${item.tierId}`);
      if (Array.isArray(item.selectedAddons) && item.selectedAddons.length > 0) {
        const addonHash = [...item.selectedAddons]
          .sort((a: any, b: any) => String(a.addonId).localeCompare(String(b.addonId)))
          .map((a: any) => `${a.addonId}x${a.quantity || 1}`)
          .join(",");
        baseParts.push(`addons:${addonHash}`);
      }
      if (item.bookingDate) baseParts.push(`date:${item.bookingDate}`);
      if (item.timeSlot) baseParts.push(`slot:${item.timeSlot}`);
    }
    if (item.selectedOptions && typeof item.selectedOptions === "object") {
      const sortedOptionsHash = Object.entries(item.selectedOptions)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k}:${v}`)
        .join("|");
      if (sortedOptionsHash) baseParts.push(sortedOptionsHash);
    }
    return baseParts.join("-");
  };

  // CART FUNCTIONS
  const addToCart = (product: CartItem) => {
    if (!product || !product.id) {
      try {
        tracker.track({
          eventType: InteractionEventType.PRODUCT_ADD_TO_CART_ATTEMPT,
          channel: InteractionChannel.STORE,
          metadata: { error: "Missing product identifier" },
        });
      } catch {}
      return;
    }

    setCart((prevCart) => {
      const targetHash = getLineHash(product);
      const exists = prevCart.find((item) => getLineHash(item) === targetHash);

      try {
        tracker.track({
          eventType: InteractionEventType.PRODUCT_ADD_TO_CART,
          marketplaceListingId: product.marketplaceListingId || product.id,
          productId: product.productId || undefined,
          companyId: product.companyId,
          channel: (product.channel as any) || InteractionChannel.STORE,
          sourceSection: product.sourceSection || "cart",
          metadata: {
            title: product.title || product.name,
            price: product.finalPrice || product.sellingPrice || product.price,
            quantity: product.quantity || 1,
            selectedOptions: product.selectedOptions,
            isExisting: Boolean(exists),
            success: true,
          },
        });
      } catch {}

      if (exists) {
        toast.success("Increased quantity!");
        return prevCart.map((item) =>
          getLineHash(item) === targetHash
            ? { ...item, quantity: item.quantity + (product.quantity || 1) }
            : item
        );
      }

      toast.success("Added to cart!");
      return [...prevCart, { ...product, quantity: product.quantity || 1 }];
    });
  };

  const removeFromCart = (target: string | CartItem, selectedOptions?: any) => {
    try {
      const targetId = typeof target === "string" ? target : target.id;
      const targetCompId = typeof target !== "string" ? target.companyId : undefined;
      tracker.track({
        eventType: InteractionEventType.PRODUCT_REMOVE_FROM_CART,
        marketplaceListingId: targetId,
        companyId: targetCompId,
        channel: InteractionChannel.STORE,
        sourceSection: "cart",
      });
    } catch {}

    setCart((prev) => {
      if (typeof target === "string") {
        if (selectedOptions && Object.keys(selectedOptions).length > 0) {
          const targetHash = getLineHash({ id: target, selectedOptions } as CartItem);
          return prev.filter((item) => getLineHash(item) !== targetHash && item.id !== target);
        }
        return prev.filter((item) => item.id !== target && item.cartItemId !== target);
      }
      const targetHash = getLineHash(target);
      return prev.filter((item) => getLineHash(item) !== targetHash);
    });
    toast.error("Removed from cart!");
  };

  const decreaseQuantity = (target: string | CartItem, selectedOptions?: any) => {
    try {
      const targetId = typeof target === "string" ? target : target.id;
      const targetCompId = typeof target !== "string" ? target.companyId : undefined;
      tracker.track({
        eventType: InteractionEventType.CART_QUANTITY_CHANGE,
        marketplaceListingId: targetId,
        companyId: targetCompId,
        channel: InteractionChannel.STORE,
        sourceSection: "cart",
        metadata: { action: "decrease" },
      });
    } catch {}

    setCart((prev) => {
      if (typeof target === "string") {
        if (selectedOptions && Object.keys(selectedOptions).length > 0) {
          const targetHash = getLineHash({ id: target, selectedOptions } as CartItem);
          return prev.map((item) =>
            getLineHash(item) === targetHash
              ? { ...item, quantity: Math.max(item.quantity - 1, 1) }
              : item
          );
        }
        return prev.map((item) =>
          item.id === target || item.cartItemId === target
            ? { ...item, quantity: Math.max(item.quantity - 1, 1) }
            : item
        );
      }
      
      const targetHash = getLineHash(target);
      return prev.map((item) =>
        getLineHash(item) === targetHash
          ? { ...item, quantity: Math.max(item.quantity - 1, 1) }
          : item
      );
    });
    toast("Decreased quantity.", { icon: "ℹ️" });
  };

  const clearCart = (saveBackup = true) => {
    if (saveBackup && cart.length > 0 && typeof window !== "undefined") {
      try {
        localStorage.setItem("salesman_last_checkout_cart", JSON.stringify(cart));
      } catch {
        // ignore storage errors
      }
    }
    setCart([]);
    toast("Cart cleared.", { icon: "ℹ️" });
  };

  const restoreCart = (items?: CartItem[]) => {
    if (items && Array.isArray(items) && items.length > 0) {
      setCart(items);
      setIsCartOpen(true);
      toast.success("Cart restored!");
      return;
    }
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("salesman_last_checkout_cart");
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setCart(parsed);
            setIsCartOpen(true);
            toast.success("Cart restored!");
            return;
          }
        }
      } catch {
        // ignore storage errors
      }
    }
    toast.error("No previous cart items found to restore.");
  };

  // THEME CONTROLS
  const setMode = (mode: string) => {
    setIsDarkMode(mode === "Dark");
  };

  const setColor = (color: string) => {
    setCurrentColor(color);
    localStorage.setItem("colorMode", color);
  };

  const handleClick = (clicked: keyof ClickState) =>
    setIsClicked({ ...initialState, [clicked]: true });

  const cartSubtotal = useMemo(
    () => cart.reduce((total, item) => total + item.finalPrice * item.quantity, 0),
    [cart]
  );

  const value: AppContextType = {
    user,
    cart,
    addToCart,
    removeFromCart,
    decreaseQuantity,
    clearCart,
    restoreCart,

    currentColor,
    isDarkMode,
    activeMenu,
    screenSize,

    setScreenSize,
    handleClick,

    isClicked,
    initialState,
    setIsClicked,
    setActiveMenu,
    setCurrentColor,
    setIsDarkMode,
    setMode,
    setColor,

    themeSettings,
    setThemeSettings,

    isLoading,
    cartSubtotal,
    totalPrice: cartSubtotal, // Maps explicitly to both tracking naming schemas smoothly

    isOpen,
    setIsOpen,

    onClose,
    setOnClose,

    onUpdate,
    setOnUpdate,

    isCartOpen,
    setIsCartOpen,
  };

  return (
    <StateContext.Provider value={value}>
      {children}
    </StateContext.Provider>
  );
};

const defaultStateContext: AppContextType = {
  user: null,
  cart: [],
  addToCart: () => {},
  removeFromCart: () => {},
  decreaseQuantity: () => {},
  clearCart: () => {},
  restoreCart: () => {},
  currentColor: "#F43F5E",
  isDarkMode: false,
  activeMenu: false,
  screenSize: undefined,
  setScreenSize: () => {},
  handleClick: () => {},
  isClicked: { chat: false, cart: false, userProfile: false, notification: false },
  initialState: { chat: false, cart: false, userProfile: false, notification: false },
  setIsClicked: () => {},
  setActiveMenu: () => {},
  setCurrentColor: () => {},
  setIsDarkMode: () => {},
  setMode: () => {},
  setColor: () => {},
  themeSettings: null,
  setThemeSettings: () => {},
  isLoading: false,
  cartSubtotal: 0,
  totalPrice: 0,
  isOpen: false,
  setIsOpen: () => {},
  onClose: () => {},
  setOnClose: () => {},
  onUpdate: () => {},
  setOnUpdate: () => {},
  isCartOpen: false,
  setIsCartOpen: () => {},
};

export const useStateContext = () => {
  const context = useContext(StateContext);
  if (!context) {
    return defaultStateContext;
  }
  return context;
};