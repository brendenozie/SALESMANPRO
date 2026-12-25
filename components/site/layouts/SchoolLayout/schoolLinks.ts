import { useStoreContext } from "@/contexts/StoreContext";
import { useEditableContent } from "@/contexts/EditableContentContext";

/** Where the school website's buttons lead. The section links work from every page, not only the home page. */
export function useSchoolLinks() {
  const { storeFormData } = useStoreContext();
  const { buildUrl } = useEditableContent();
  const slug = storeFormData?.slug || "";
  const home = buildUrl("/");
  return {
    home,
    section: (id: "academics" | "admissions" | "portals" | "notices") => `${home}#${id}`,
    /** Families, pupils and staff share one sign-in. Each then sees their own dashboard. */
    portal: slug ? `/signin?callbackUrl=${encodeURIComponent(`/admin/${slug}`)}` : "/signin",
    apply: buildUrl("/courses/contact", { apply: "1" }),
    contact: buildUrl("/courses/contact"),
    about: buildUrl("/courses/about"),
  };
}
