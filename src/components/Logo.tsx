export function Logo() {
  return (
    <h1
      className="
        w-full max-w-[166px] text-center font-sans text-[min(5.1cqi,8.5px)]
        leading-[1.1] font-bold tracking-[.02em] whitespace-nowrap text-[#82d9fa] uppercase
      "
    >
      <img src={import.meta.env.BASE_URL+"gtnp.svg"} alt="" width="166" height="40" className="w-full" />
      <span className="@max-[155px]:sr-only">
        Galactic Trade Network <span className="text-[#70e4bd]">Profit</span>
      </span>
    </h1>
  );
}

