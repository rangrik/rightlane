import { mount } from "svelte";
import App from "$app/rightlane-prototype/PrototypeApp.svelte";

// Outside the app there is no native theme: follow the host page's theme,
// or the system's when the host sets none.
const root = document.documentElement;
// No native window material here: use the opaque tier's own ground.
root.setAttribute("data-material", "none");
function follow() {
  const set = root.getAttribute("data-theme");
  if (set === "light" || set === "dark") return;
  root.setAttribute(
    "data-theme",
    matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark",
  );
}
follow();
new MutationObserver(follow).observe(root, { attributes: true, attributeFilter: ["data-theme"] });

const target = document.getElementById("root");
if (target instanceof HTMLElement) mount(App, { target });
