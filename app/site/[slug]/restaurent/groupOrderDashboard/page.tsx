import { redirect } from "next/navigation";

/** Group ordering was only ever a mock-up. Old links go to the menu. */
export default function GroupOrderPage() {
  redirect("/restaurent/products");
}
