"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { DASHBOARD_LINKS } from "@/lib/constants";

export function SidebarNav() {
  const pathname = usePathname();

  return (
    <nav className="space-y-3">
      {DASHBOARD_LINKS.map((item) => {
        const isActive =
          !item.disabled &&
          (item.href === "/" ? pathname === "/" : pathname.startsWith(item.href));

        if (item.disabled) {
          return (
            <div
              key={item.label}
              className="rounded-2xl border border-white/10 bg-white/5 px-4 py-4 opacity-60"
            >
              <p className="text-sm font-semibold text-white">{item.label}</p>
              <p className="mt-1 text-xs text-slate-400">{item.description}</p>
            </div>
          );
        }

        return (
          <Link
            key={item.href}
            href={item.href}
            className={`block rounded-2xl border px-4 py-4 transition ${
              isActive
                ? "border-cyan-400/60 bg-cyan-400/10 text-white"
                : "border-white/10 bg-white/5 text-slate-300 hover:border-white/20 hover:bg-white/10"
            }`}
          >
            <p className="text-sm font-semibold">{item.label}</p>
            <p className="mt-1 text-xs text-slate-400">{item.description}</p>
          </Link>
        );
      })}
    </nav>
  );
}
