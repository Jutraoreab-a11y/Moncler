import { createBrowserClient } from "@supabase/ssr";
import { sessionCookie } from "./session";

export const supabaseBrowser = () =>
  createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () =>
        document.cookie.split("; ").filter(Boolean).map((c) => {
          const i = c.indexOf("=");
          return { name: c.slice(0, i), value: decodeURIComponent(c.slice(i + 1)) };
        }),
      setAll: (list) =>
        list.forEach(({ name, value, options }) => {
          const o = sessionCookie(options);
          document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${o.maxAge}; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
        }),
    },
  });
