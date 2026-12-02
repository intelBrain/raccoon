"use client";

import { useEffect } from "react";

export function CloseNavigationMenuOnClick() {
  useEffect(() => {
    function closeMenu(event: MouseEvent) {
      const menu = document.querySelector<HTMLDetailsElement>("[data-navigation-menu]");
      const target = event.target;
      if (
        !menu?.open ||
        !(target instanceof Element) ||
        target.closest("[data-navigation-menu] > summary")
      ) {
        return;
      }
      menu.open = false;
    }

    function closeMenuOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      const menu = document.querySelector<HTMLDetailsElement>("[data-navigation-menu]");
      if (!menu?.open) return;
      menu.open = false;
      menu.querySelector<HTMLElement>("summary")?.focus();
    }

    document.addEventListener("click", closeMenu);
    document.addEventListener("keydown", closeMenuOnEscape);
    return () => {
      document.removeEventListener("click", closeMenu);
      document.removeEventListener("keydown", closeMenuOnEscape);
    };
  }, []);

  return null;
}
