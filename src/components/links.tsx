import { RiCupFill, RiGithubFill } from "@remixicon/react";
import { InfoDialog } from "@/components/info-dialog";
import { ORIGINAL, THIS_VERSION } from "@/lib/credits";

const LINKS = [
  {
    label: "Source code of this version on GitHub",
    href: THIS_VERSION.source,
    icon: RiGithubFill,
  },
  {
    label: `Support ${ORIGINAL.author}, who made the original Fortnite Chest Counter: buy them a coffee`,
    href: ORIGINAL.coffee,
    icon: RiCupFill,
  },
];

// The source of this version and the original author's coffee link, at the right end of the top bar.
export function Links() {
  return (
    <nav
      aria-label="Source code and credits"
      className="flex gap-1"
    >
      <InfoDialog />
      {LINKS.map(({ label, href, icon: Icon }) => (
        <a
          key={href}
          href={href}
          target="_blank"
          rel="noreferrer"
          aria-label={label}
          title={label}
          className="rounded-md p-1.5 text-white/70 transition-colors hover:bg-white/10 hover:text-white focus-visible:text-primary focus-visible:outline-none"
        >
          <Icon className="size-5" />
        </a>
      ))}
    </nav>
  );
}
