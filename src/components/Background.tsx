export function Background() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="grid-lines absolute inset-0" />
      <div className="absolute -left-40 top-0 h-[520px] w-[520px] animate-drift rounded-full bg-ember/20 blur-[140px]" />
      <div className="absolute -right-32 top-40 h-[560px] w-[560px] animate-drift rounded-full bg-violet/20 blur-[150px]" style={{ animationDelay: '-9s' }} />
      <div className="absolute bottom-0 left-1/3 h-[380px] w-[380px] animate-drift rounded-full bg-mint/10 blur-[130px]" style={{ animationDelay: '-15s' }} />
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-ink to-transparent" />
    </div>
  );
}
