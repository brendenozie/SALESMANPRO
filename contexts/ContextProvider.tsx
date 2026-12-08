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
import {
  extractCleanEntityId,
  normalizeSelectionInputToKeyMap,
  buildDeterministicCartLineId,
} from "@/lib/products/variant-engine";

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
  updateCartQuantity: (target: string | CartItem, newQuantity: number, selectedOptions?: any) => void;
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
        const parsed = JSON.parse(localStorage.getItem("cart") || "[]");
        if (!Array.isArray(parsed)) return [];
        return parsed.map((rawItem: any) => {
          if (!rawItem || typeof rawItem !== "object") return rawItem;
          const cleanId = extractCleanEntityId(
            rawItem.baseProductId || rawItem.marketplaceListingId || rawItem.id
          ) || rawItem.id;
          const normalizedMap = normalizeSelectionInputToKeyMap(
            rawItem.selectedAttributes ?? rawItem.selectedOptions ?? rawItem.selectedOption
          );
          const hasOpts = Object.keys(normalizedMap).length > 0;
          return {
            ...rawItem,
            id: cleanId,
            marketplaceListingId: rawItem.marketplaceListingId
              ? extractCleanEntityId(rawItem.marketplaceListingId) || rawItem.marketplaceListingId
              : cleanId,
            baseProductId: rawItem.baseProductId || cleanId,
            selectedOptions: hasOpts ? normalizedMap : rawItem.selectedOptions,
            selectedAttributes: hasOpts ? normalizedMap : rawItem.selectedAttributes,
            cartItemId:
              rawItem.cartItemId ||
              buildDeterministicCartLineId(cleanId, normalizedMap),
          };
        });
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
    const cleanId =
      extractCleanEntityId(item.baseProductId || item.marketplaceListingId || item.id) ||
      String(item.id || "");
    const baseParts = [cleanId];
    if (item.itemType === "PACKAGE" || item.storePackageId) {
      baseParts.push(`pkg:${item.storePackageId || cleanId}`);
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
    } else {
      const normalizedOpts = normalizeSelectionInputToKeyMap(
        item.selectedAttributes ?? item.selectedOptions ?? item.selectedOption
      );
      const sortedOptionsHash = Object.entries(normalizedOpts)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k.toLowerCase()}:${String(v).toLowerCase()}`)
        .join("|");
      if (sortedOptionsHash) {
        baseParts.push(sortedOptionsHash);
      } else if (item.variantId) {
        baseParts.push(`v:${item.variantId}`);
      }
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

    const cleanId =
      extractCleanEntityId(product.baseProductId || product.marketplaceListingId || product.id) ||
      product.id;
    const normalizedOpts = normalizeSelectionInputToKeyMap(
      product.selectedAttributes ?? product.selectedOptions ?? product.selectedOption
    );
    const hasNormalizedOpts = Object.keys(normalizedOpts).length > 0;
    const normalizedProduct: CartItem = {
      ...product,
      id: cleanId,
      marketplaceListingId: product.marketplaceListingId
        ? extractCleanEntityId(product.marketplaceListingId) || product.marketplaceListingId
        : cleanId,
      baseProductId: product.baseProductId || cleanId,
      selectedOptions: hasNormalizedOpts ? normalizedOpts : product.selectedOptions,
      selectedAttributes: hasNormalizedOpts ? normalizedOpts : product.selectedAttributes,
      cartItemId:
        product.cartItemId ||
        buildDeterministicCartLineId(cleanId, normalizedOpts),
    };

    const stockCap =
      typeof normalizedProduct.maxQuantity === "number" && normalizedProduct.maxQuantity > 0
        ? normalizedProduct.maxQuantity
        : null;

    setCart((prevCart) => {
      const targetHash = getLineHash(normalizedProduct);
      const exists = prevCart.find((item) => getLineHash(item) === targetHash);
      const addQty = Math.max(1, Number(normalizedProduct.quantity) || 1);

      try {
        tracker.track({
          eventType: InteractionEventType.PRODUCT_ADD_TO_CART,
          marketplaceListingId: normalizedProduct.marketplaceListingId || normalizedProduct.id,
          productId: normalizedProduct.productId || undefined,
          companyId: normalizedProduct.companyId,
          channel: (normalizedProduct.channel as any) || InteractionChannel.STORE,
          sourceSection: normalizedProduct.sourceSection || "cart",
          metadata: {
            title: normalizedProduct.title || normalizedProduct.name,
            price: normalizedProduct.finalPrice || normalizedProduct.sellingPrice || normalizedProduct.price,
            quantity: addQty,
            selectedOptions: normalizedProduct.selectedOptions,
            variantId: normalizedProduct.variantId,
            isExisting: Boolean(exists),
            success: true,
          },
        });
      } catch {}

      if (exists) {
        const nextQty = exists.quantity + addQty;
        if (stockCap !== null && nextQty > stockCap) {
          toast.error(`Only ${stockCap} unit(s) available for this configuration.`);
          return prevCart.map((item) =>
            getLineHash(item) === targetHash
              ? { ...item, quantity: stockCap, maxQuantity: stockCap }
              : item
          );
        }
        toast.success("Increased quantity!");
        return prevCart.map((item) =>
          getLineHash(item) === targetHash
            ? {
                ...item,
                finalPrice: normalizedProduct.finalPrice ?? item.finalPrice,
                sellingPrice: normalizedProduct.sellingPrice ?? item.sellingPrice,
                maxQuantity: stockCap ?? item.maxQuantity,
                quantity: nextQty,
              }
            : item
        );
      }

      const initialQty = stockCap !== null ? Math.min(addQty, stockCap) : addQty;
      toast.success("Added to cart!");
      return [...prevCart, { ...normalizedProduct, quantity: initialQty }];
    });
  };

  const updateCartQuantity = (target: string | CartItem, newQuantity: number, selectedOptions?: any) => {
    const qty = Math.floor(Number(newQuantity) || 0);
    if (qty <= 0) {
      removeFromCart(target, selectedOptions);
      return;
    }

    setCart((prev) =>
      prev.map((item) => {
        const matches =
          typeof target === "string"
            ? selectedOptions && Object.keys(selectedOptions).length > 0
              ? getLineHash(item) === getLineHash({ id: target, selectedOptions } as CartItem)
              : item.cartItemId === target || item.variantId === target || item.id === target || getLineHash(item) === target
            : getLineHash(item) === getLineHash(target);

        if (!matches) return item;
        const cap =
          typeof item.maxQuantity === "number" && item.maxQuantity > 0 ? item.maxQuantity : null;
        const clampedQty = cap !== null ? Math.min(qty, cap) : qty;
        if (cap !== null && qty > cap) {
          toast.error(`Maximum available stock is ${cap}.`);
        }
        return { ...item, quantity: clampedQty };
      })
    );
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
          return prev.filter((item) => getLineHash(item) !== targetHash);
        }
        return prev.filter(
          (item) =>
            item.cartItemId !== target &&
            item.variantId !== target &&
            item.id !== target &&
            getLineHash(item) !== target
        );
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
          item.cartItemId === target ||
          item.variantId === target ||
          item.id === target ||
          getLineHash(item) === target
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
    updateCartQuantity,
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
  updateCartQuantity: () => {},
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