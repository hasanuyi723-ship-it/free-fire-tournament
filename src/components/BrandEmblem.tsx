import {useState} from 'react';
import {Shield} from 'lucide-react';
import {ASSETS} from '../assets';

interface BrandEmblemProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  dashedRing?: boolean;
  className?: string;
}

export function BrandEmblem({size = 'md', dashedRing = false, className = ''}: BrandEmblemProps) {
  const [failed, setFailed] = useState(false);

  const dims =
    size === 'sm'
      ? 'w-11 h-11'
      : size === 'xl'
        ? 'w-28 h-28'
        : size === 'lg'
          ? 'w-24 h-24'
          : 'w-16 h-16';

  return (
    <div className={`relative inline-flex items-center justify-center shrink-0 ${className}`}>
      {dashedRing && (
        <span
          aria-hidden="true"
          className="absolute -inset-2 rounded-full border-2 border-dashed border-[#ef0000]/85 pointer-events-none"
        />
      )}
      <div
        className={`relative rounded-full overflow-hidden border border-red-600/80 bg-black shadow-[0_0_26px_rgba(239,0,0,0.32)] flex items-center justify-center ${dims}`}
      >
        {!failed ? (
          <img
            src={ASSETS.emblem}
            alt="T A TOUR Official Logo"
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="flex flex-col items-center justify-center text-red-500">
            <Shield className="w-6 h-6" />
            <span className="text-[9px] font-bold tracking-wider">T A</span>
          </div>
        )}
      </div>
    </div>
  );
}
