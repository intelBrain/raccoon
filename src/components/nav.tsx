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
  return (
    <header className="site-header sticky top-0 z-20 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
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
            <span className="inline-flex max-w-36 items-center gap-1 truncate text-sm font-medium text-slate-600 dark:text-slate-300">
              <span className="truncate">{firstName}</span>
              {user.role === "admin" ? (
                <AdminGoldBadge size="sm" />
              ) : showVerified ? (
                <VerifiedBadge
                  size="sm"
                  variant={user.role === "employer" ? "employer" : "seeker"}
                  label={user.role === "employer" ? "Verified employer" : "Verified job seeker"}
                />
              ) : null}
            </span>
          ) : null}
          <details className="relative" data-navigation-menu>
            <summary
              className="nav-menu-trigger flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-full transition focus-visible:outline-2 focus-visible:outline-offset-2 [&::-webkit-details-marker]:hidden"
              aria-label="Toggle navigation menu"
              title="Menu"
            >
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-5 w-5">
                <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </summary>
            <div className="nav-menu-panel absolute right-0 top-full z-30 mt-3 grid w-[min(21rem,calc(100vw-2rem))] origin-top-right gap-3 rounded-2xl p-3 shadow-xl animate-[nav-menu-drop_180ms_ease-out]">
              <div className="nav-menu-header">
                <span className="nav-menu-eyebrow">RACCOON MENU</span>
                <span className="nav-menu-title">{user ? `${firstName}'s workspace` : "Make your next move"}</span>
              </div>
              <nav className="nav-menu-section" aria-label="Main menu">
                <p className="nav-menu-label">Explore</p>
                <Link className="nav-menu-item" href="/jobs">
                  <span>Browse jobs</span><span aria-hidden="true">↗</span>
                </Link>
                <Link className="nav-menu-item" href="/projects">
                  <span>Browse projects</span><span aria-hidden="true">↗</span>
                </Link>
                <Link className="nav-menu-item" href="/pricing">
                  <span>Pricing</span><span aria-hidden="true">↗</span>
                </Link>
                {user ? (
                  <Link className="nav-menu-item" href={home}>
                    <span>Dashboard</span><span aria-hidden="true">↗</span>
                  </Link>
                ) : null}
                {user?.role === "admin" ? (
                  <Link className="nav-menu-item" href="/admin/departments">
                    <span>Departments</span><span aria-hidden="true">↗</span>
                  </Link>
                ) : null}
                {isPlatformAdmin(user) ? (
                  <Link className="nav-menu-item" href="/admin/password">
                    <span>Account security</span><span aria-hidden="true">↗</span>
                  </Link>
                ) : null}
              </nav>
              <div className="nav-menu-divider" />
              <section className="nav-menu-section" aria-label="Appearance settings">
                <p className="nav-menu-label">Appearance</p>
                <ThemeToggle />
              </section>
              <div className="nav-menu-divider" />
              {user ? (
                <div className="nav-menu-section">
                  <form action="/api/auth/logout" method="post">
                    <button className="nav-menu-item nav-menu-signout" type="submit">Sign out</button>
                  </form>
                </div>
              ) : (
                <div className="nav-menu-section">
                  <Link className="nav-menu-item" href="/login">Sign in</Link>
                  <Link className="nav-menu-item nav-menu-primary create-account-cta" href="/register">Create account <span aria-hidden="true">→</span></Link>
                  <ShareLinkButton />
                </div>
              )}
            </div>
          </details>
          <CloseNavigationMenuOnClick />
        </div>
      </div>
    </header>
  );
}
