import { currentUser } from "@/lib/auth";
import { Logo } from "./ui";
import { AdminGoldBadge, VerifiedBadge } from "./verified-badge";
import { CloseNavigationMenuOnClick } from "./close-navigation-menu";
import { ShareLinkButton } from "./share-link-button";
import { ThemeToggle } from "./theme-toggle";
import { isAccountVerified } from "@/lib/verification";
import { isPlatformAdmin } from "@/lib/auth";
import Link from "next/link";

export async function Nav() {
  const user = await currentUser();
  const home =
    user?.role === "admin"
      ? isPlatformAdmin(user)
        ? "/admin"
        : user.department
          ? `/admin/departments/${user.department}`
          : "/admin/departments"
      : user?.role === "employer"
        ? "/employer"
        : user
          ? "/seeker"
          : "/";
  const firstName = user?.name.trim().split(/\s+/)[0] || "Account";
  const showVerified = isAccountVerified(user);
  const businessHref = user?.role === "employer" ? "/employer" : "/register?role=employer";
  const talentHref = user?.role === "seeker" ? "/seeker" : "/register?role=seeker";
  return (
    <header className="site-header sticky top-0 z-20 backdrop-blur">
      <div className="header-shell mx-auto flex w-full max-w-7xl items-center justify-between gap-2 px-4 py-2.5 sm:gap-3 sm:py-3">
        <Logo />
        <nav className="site-nav hidden items-center gap-5 text-sm md:flex">
          <Link className="site-nav-link" href="/jobs">Jobs</Link>
          <Link className="site-nav-link" href="/projects">Projects</Link>
          <Link className="site-nav-link" href="/pricing">Pricing</Link>
          {user ? <Link className="site-nav-link" href={home}>Dashboard</Link> : null}
          {user?.role === "admin" ? <Link className="site-nav-link" href="/admin/departments">Departments</Link> : null}
        </nav>
        <div className="flex items-center gap-2">
          {user ? (
            <span className="hidden max-w-36 items-center gap-1 truncate text-sm font-medium text-slate-600 sm:inline-flex dark:text-slate-300">
              <span className="truncate">{firstName}</span>
              {user.role === "admin" ? (
                <AdminGoldBadge size="sm" />
              ) : showVerified ? (
                <VerifiedBadge
                  size="sm"
                  variant={user.role === "employer" ? "employer" : "seeker"}
                  label={user.role === "employer" ? "Verified business" : "Verified talent"}
                />
              ) : null}
            </span>
          ) : null}
          <details className="relative" data-navigation-menu>
            <summary
              className="nav-menu-trigger flex cursor-pointer list-none items-center justify-center [&::-webkit-details-marker]:hidden"
              aria-label="Open menu"
              title="Menu"
            >
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-4 w-4">
                <path d="M5 8h14M5 12h14M5 16h14" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
              </svg>
            </summary>
            <div className="nav-menu-panel z-30 grid origin-top-right animate-[nav-menu-drop_160ms_ease-out]">
              <nav className="nav-menu-section" aria-label="Shortcuts">
                <Link className="nav-menu-item" href={businessHref}>Business</Link>
                <Link className="nav-menu-item" href={talentHref}>Talent</Link>
                <Link className="nav-menu-item" href="/jobs">Jobs</Link>
                <Link className="nav-menu-item" href="/projects">Projects</Link>
                <Link className="nav-menu-item" href="/pricing">Pricing</Link>
                {user ? <Link className="nav-menu-item" href={home}>Dashboard</Link> : <Link className="nav-menu-item" href="/login">Sign in</Link>}
                {user?.role === "admin" ? <Link className="nav-menu-item" href="/admin/departments">Departments</Link> : null}
                {isPlatformAdmin(user) ? <Link className="nav-menu-item" href="/admin/password">Account security</Link> : null}
              </nav>
              <div className="nav-menu-foot">
                <span>Theme</span>
                <ThemeToggle />
              </div>
              {user ? (
                <form action="/api/auth/logout" method="post">
                  <button className="nav-menu-item" type="submit">Sign out</button>
                </form>
              ) : (
                <>
                  <Link className="nav-menu-item nav-menu-primary create-account-cta" href="/register">Create account</Link>
                  <ShareLinkButton />
                </>
              )}
            </div>
          </details>
          <CloseNavigationMenuOnClick />
        </div>
      </div>
    </header>
  );
}
