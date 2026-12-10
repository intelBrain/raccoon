import Link from "next/link";
import { Logo } from "./ui";
import { AccountMenu, AccountNavLinks } from "./account-menu";

export function Nav() {
  return (
    <header className="site-header sticky top-0 z-20 backdrop-blur">
      <div className="header-shell mx-auto flex w-full max-w-7xl items-center justify-between gap-2 px-4 py-2.5 sm:gap-3 sm:py-3">
        <Logo />
        <nav className="site-nav hidden items-center gap-5 text-sm md:flex">
          <Link className="site-nav-link" href="/jobs">Jobs</Link>
          <Link className="site-nav-link" href="/projects">Projects</Link>
          <Link className="site-nav-link" href="/pricing">Pricing</Link>
          <AccountNavLinks />
        </nav>
        <AccountMenu />
      </div>
    </header>
  );
}
