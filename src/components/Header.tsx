import type { ReactNode } from "react";

type HeaderProps = {
  left: ReactNode;
  right?: ReactNode;
};

export function Header({ left, right }: HeaderProps) {
  const hasRight = right != null && typeof right !== "boolean";

  return (
    <header
      className="
        sticky top-0 z-20 flex min-h-16 bg-[#000710] shadow-[0_1px_#031324,0_8px_20px_#00071073]
        max-sm:has-[nav]:mb-10.5
        [--edge:clamp(1rem,2.4vw,2.5rem)] [--slope:3rem] [--strip:7px] [--rim:#2fa2cb]
        [--band:linear-gradient(180deg,#00121d,#04202f_55%,#03202f)]
        [@media(max-width:32rem)]:[--slope:1.5rem] [@media(max-width:32rem)]:[--edge:.75rem]
      "
    >
      <div
        className={`
          @container relative isolate flex min-w-0 flex-1 items-center px-[var(--edge)] py-2
          before:absolute before:inset-0 before:-z-1 before:bg-(--rim)
          after:absolute after:inset-0 after:-z-1 after:bg-(image:--band)
          ${hasRight ? `
            pr-[calc(var(--slope)+.5rem)]
            [&::before,&::after]:[clip-path:polygon(0_0,100%_0,100%_var(--strip),var(--corner)_var(--strip),calc(var(--corner)-var(--slope))_100%,0_100%)]
            before:-right-px before:-bottom-[1.5px] before:[--strip:8.5px] before:[--corner:calc(100%-.4px)]
            after:-right-px after:[--corner:calc(100%-1px)]
          ` : "before:-bottom-0.5"}
        `}
      >
        {left}
      </div>
      {hasRight && (
        <div
          className="
            flex items-center gap-[clamp(.75rem,1.8vw,1.75rem)]
            pt-[calc(.5rem+var(--strip))] pr-[var(--edge)] pb-2 pl-3
            bg-[linear-gradient(transparent_var(--strip),var(--rim)_var(--strip)_8px,#18546e_8px_9px,#000710_9px),var(--band)]
            [@media(max-width:32rem)]:gap-2 [@media(max-width:32rem)]:pl-1
          "
        >
          {right}
        </div>
      )}
    </header>
  );
}
