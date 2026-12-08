"use client";

import { XMarkIcon } from "@heroicons/react/24/outline";
import { setCookie } from "cookies-next";
import { motion, AnimatePresence, Variants } from "framer-motion";
import { useEffect, useState, ReactNode } from "react";

// --- Utility Functions ---
const storeSignupPath = (rolePath: string) => {
  setCookie("signup_path", rolePath, { maxAge: 5 * 60 });
};

const handleSignupNavigation = (role: string) => {
  storeSignupPath(role);
  window.location.href = "/register";
};

// --- Custom Hook for Responsive Breakpoint ---
const useIsMobile = (breakpoint: number = 640): boolean => {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const mediaQuery = `(max-width: ${breakpoint - 1}px)`;
    const mediaQueryList = window.matchMedia(mediaQuery);

    const handleResize = (event: MediaQueryListEvent | MediaQueryList) => {
      setIsMobile(event.matches);
    };

    handleResize(mediaQueryList);
    mediaQueryList.addEventListener("change", handleResize as any);

    return () => {
      mediaQueryList.removeEventListener("change", handleResize as any);
    };
  }, [breakpoint]);

  return isMobile;
};

// --- Modal Animations ---
const mobileVariants: Variants = {
  hidden: { y: "100%", opacity: 0 },
  visible: {
    y: 0,
    opacity: 1,
    transition: { type: "spring", damping: 25, stiffness: 250 },
  },
  exit: { y: "100%", opacity: 0 },
};

const desktopVariants: Variants = {
  hidden: { scale: 0.95, opacity: 0 },
  visible: {
    scale: 1,
    opacity: 1,
    transition: { type: "tween", duration: 0.22, ease: "easeOut" },
  },
  exit: { scale: 0.97, opacity: 0 },
};

// --- Modal Component ---
interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  showCloseButton?: boolean;
}

function Modal({
  isOpen,
  onClose,
  children,
  title,
  showCloseButton = true,
}: ModalProps) {
  const isMobile = useIsMobile(640);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-6 pointer-events-none"
        >
          {/* Background Overlay */}
          <motion.div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs pointer-events-auto"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />

          {/* Self-Contained Modal Card (Locked to sm:max-w-xl so desktop layout stays untouched) */}
          <motion.div
            variants={isMobile ? mobileVariants : desktopVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            className="
              relative z-10 pointer-events-auto
              w-full sm:w-[90vw] sm:max-w-xl
              max-h-[92dvh] sm:max-h-[88vh]
              flex flex-col
              bg-white dark:bg-gray-900
              border border-gray-200/80 dark:border-gray-800
              shadow-[0_20px_60px_-15px_rgba(0,0,0,0.35)]
              rounded-t-[28px] sm:rounded-[28px]
              overflow-hidden
            "
          >
            {/* Header Area */}
            {(title || showCloseButton) && (
              <div className="flex items-start justify-between gap-3 px-6 pt-5 pb-3 border-b border-gray-100 dark:border-gray-800 shrink-0">
                <div className="flex-1 min-w-0">
                  {title && (
                    <h2 className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white tracking-tight truncate">
                      {title}
                    </h2>
                  )}
                </div>

                {showCloseButton && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onClose();
                    }}
                    aria-label="Close modal"
                    className="
                      p-2
                      bg-gray-100 dark:bg-gray-800
                      text-gray-600 dark:text-gray-400
                      hover:text-red-600 dark:hover:text-red-400
                      hover:bg-red-50 dark:hover:bg-red-900/20
                      rounded-full transition-all duration-200 shrink-0
                    "
                  >
                    <XMarkIcon className="w-5 h-5 stroke-[2.5]" />
                  </button>
                )}
              </div>
            )}

            {/* Inner Scrollable Content */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
              {children}
              <div className="h-4 sm:h-2 w-full shrink-0" />
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export { storeSignupPath, handleSignupNavigation, useIsMobile };
export default Modal;