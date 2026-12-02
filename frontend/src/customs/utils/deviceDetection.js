import { useEffect, useState } from "react";

const MOBILE_UA_REGEX =
  /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i;

/**
 * Detecta se o acesso atual vem de um dispositivo móvel (celular / smartphone).
 * Combina User-Agent, User-Agent Client Hints e media query de toque + largura.
 */
export function isMobileDevice() {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }

  if (navigator.userAgentData && typeof navigator.userAgentData.mobile === "boolean") {
    if (navigator.userAgentData.mobile) return true;
  }

  if (MOBILE_UA_REGEX.test(navigator.userAgent || "")) {
    return true;
  }

  const hasCoarsePointer =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches;
  const maxTouchPoints = navigator.maxTouchPoints || 0;
  const smallestSide = Math.min(window.innerWidth, window.innerHeight);

  return (hasCoarsePointer || maxTouchPoints > 0) && smallestSide <= 900;
}

export function isVotePathname() {
  if (typeof window === "undefined") return false;
  const path = window.location.pathname.replace(/\/+$/, "").toLowerCase();
  return path === "/votar" || path === "/mobile";
}

export function hasMobilePreviewParam() {
  if (typeof window === "undefined") return false;
  const params = new URLSearchParams(window.location.search);
  return params.get("preview") === "mobile";
}

export function getMobileVoteUrl() {
  if (typeof window === "undefined") return "/votar";
  return `${window.location.origin}/votar`;
}

/**
 * Hook reativo que identifica o dispositivo (celular vs desktop/TV) e a rota atual.
 */
export function useDeviceContext() {
  const [context, setContext] = useState(() => ({
    isMobile: isMobileDevice(),
    isVoteRoute: isVotePathname(),
    isPreviewParam: hasMobilePreviewParam(),
  }));

  useEffect(() => {
    const update = () => {
      setContext({
        isMobile: isMobileDevice(),
        isVoteRoute: isVotePathname(),
        isPreviewParam: hasMobilePreviewParam(),
      });
    };

    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    window.addEventListener("popstate", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
      window.removeEventListener("popstate", update);
    };
  }, []);

  return context;
}
