import { useEffect, useState } from 'react';

interface BrandLoaderProps {
  initialMessage?: string;
  slowMessage?: string;
}

export function BrandLoader({
  initialMessage = 'Loading your science portal...',
  slowMessage = 'Connecting to database & syncing session...',
}: BrandLoaderProps) {
  const [isSlow, setIsSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setIsSlow(true), 2500);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F0EADA] px-4 text-[#302424]">
      <div className="flex w-full max-w-sm flex-col items-center rounded-2xl border border-[#E7DCCB] bg-[#FCF4EE] px-8 py-9 shadow-sm animate-fade-in">
        {/* Dual-ring Espresso & Champagne Gold spinner around Magizh Technologies logo */}
        <div className="relative flex h-24 w-24 items-center justify-center">
          <div className="absolute inset-0 rounded-full border-[3px] border-[#E7DCCB] border-t-[#302424] border-r-[#9E7B4F] animate-spin" />
          <div
            className="absolute inset-2 rounded-full border-2 border-transparent border-b-[#B79E7E] border-l-[#302424]/40 animate-spin"
            style={{ animationDirection: 'reverse', animationDuration: '1.6s' }}
          />
          <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-[#302424] p-2 shadow-sm animate-pulse">
            <img
              src="/logo.png"
              alt="Magizh Technologies"
              className="h-full w-full object-contain"
            />
          </div>
        </div>

        <h1 className="mt-5 font-heading text-lg font-bold tracking-tight text-[#302424]">
          Magizh Technologies
        </h1>
        <p className="text-xs font-semibold uppercase tracking-wider text-[#9E7B4F]">
          SSLC Science 2027
        </p>

        {/* Smooth Champagne Gold progress bar */}
        <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-[#E7DCCB]">
          <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-[#302424] via-[#9E7B4F] to-[#B79E7E] animate-progress-slide" />
        </div>

        <p className="mt-3.5 text-center text-xs font-medium text-[#433333] transition-opacity duration-300">
          {isSlow ? slowMessage : initialMessage}
        </p>
      </div>
    </div>
  );
}
