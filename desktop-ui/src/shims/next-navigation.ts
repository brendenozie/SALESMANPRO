import { useNavigate, useLocation, useParams as useRrParams, useSearchParams as useRrSearchParams } from "react-router-dom";

export function useRouter() {
  const navigate = useNavigate();
  return {
    push: (href: string) => navigate(href),
    replace: (href: string) => navigate(href, { replace: true }),
    back: () => navigate(-1),
    forward: () => navigate(1),
    refresh: () => window.location.reload(),
    prefetch: async () => { },
  };
}

export function usePathname() {
  return useLocation().pathname;
}

export function useParams() {
  return useRrParams();
}

export function useSearchParams() {
  const [params] = useRrSearchParams();
  return params;
}

export function redirect(url: string) {
  window.location.assign(url.startsWith("/") ? url : `/${url}`);
}

export function notFound() {
  throw new Error("NOT_FOUND");
}
