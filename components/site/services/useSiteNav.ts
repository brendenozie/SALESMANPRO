'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { signOut, useSession } from 'next-auth/react';
import { useBookingSite } from './useBookingSite';

/** What both booking themes' headers need: where links go, who is signed in, and whether the page has scrolled. */
export function useSiteNav() {
  const site = useBookingSite();
  const pathname = usePathname() || '/';
  const { data: session } = useSession();
  const user = session?.user as { name?: string | null; image?: string | null; role?: string } | undefined;
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => setMenu(false), [pathname]);

  const isHome = /^\/(site\/[^/]+\/?)?$/.test(pathname);
  const active = (name: string) => new RegExp(`/bookings/${name}(/|$)`).test(pathname);
  return {
    ...site,
    user,
    scrolled,
    menu,
    setMenu,
    isHome,
    active,
    home: site.url('/'),
    account: { label: user ? 'My bookings' : 'Find my booking', href: user ? site.page('profile') : site.page('trackorder') },
    signIn: site.page('profile'),
    leave: () => signOut({ redirect: true, callbackUrl: `/logout?returnTo=${encodeURIComponent(window.location.origin)}` }),
  };
}
