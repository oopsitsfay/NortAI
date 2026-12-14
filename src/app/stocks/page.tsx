import { redirect } from "next/navigation";

// The stock token council is the home page again; old /stocks links land on it.
export default function StocksPage() {
  redirect("/#council");
}
