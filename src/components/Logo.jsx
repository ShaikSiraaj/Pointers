import { cn } from "@/lib/utils";

export default function Logo({ className, withWordmark = false, wordmarkClassName }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <img
        src="/brand/pointers-mark.png"
        alt={withWordmark ? "" : "POINTERS"}
        aria-hidden={withWordmark}
        width="768"
        height="768"
        className={cn("h-9 w-9 shrink-0 rounded-lg object-cover", className)}
      />
      {withWordmark && (
        <span className={cn("font-heading text-[17px] font-semibold tracking-[0.1em]", wordmarkClassName)}>
          POINTERS
        </span>
      )}
    </span>
  );
}