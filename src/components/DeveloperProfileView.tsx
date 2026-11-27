import {ArrowLeft, BadgeCheck, Code2} from 'lucide-react';
import {BrandEmblem} from './BrandEmblem';

interface DeveloperProfileViewProps {
  onBack: () => void;
}

export function DeveloperProfileView({onBack}: DeveloperProfileViewProps) {
  const stack = ['React', 'TypeScript', 'Node.js', 'Express', 'Tailwind CSS'];

  return (
    <div className="pb-24 lg:pb-12 max-w-xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to profile"
          className="min-w-[44px] min-h-[44px] rounded-xl bg-[#0e0e12] border border-zinc-800 hover:border-[#ef0000] flex items-center justify-center text-white cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="font-display text-xl font-bold text-white">Developer Profile</h2>
      </div>

      <div className="flex flex-col items-center text-center space-y-4 pt-2">
        <BrandEmblem size="xl" dashedRing />

        <div className="flex items-center gap-2 pt-2">
          <h3 className="font-display text-2xl font-extrabold tracking-widest text-white">
            T A <span className="text-[#ef0000]">DEV</span>
          </h3>
          <BadgeCheck className="w-6 h-6 text-[#ef0000]" />
        </div>

        <p className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#09090b] border border-red-900/70 text-xs font-semibold text-zinc-200">
          <Code2 className="w-3.5 h-3.5 text-[#ef0000]" />
          <span>Full Stack Tournament Engineer</span>
        </p>
      </div>

      {/* 3 Stats */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-[#09090b] border border-zinc-800 rounded-2xl p-4 text-center">
          <p className="font-display text-2xl font-extrabold text-[#ef0000]">5+</p>
          <p className="text-xs text-zinc-400 mt-1">Years Exp</p>
        </div>
        <div className="bg-[#09090b] border border-zinc-800 rounded-2xl p-4 text-center">
          <p className="font-display text-2xl font-extrabold text-[#ef0000]">4+</p>
          <p className="text-xs text-zinc-400 mt-1">Apps Built</p>
        </div>
        <div className="bg-[#09090b] border border-zinc-800 rounded-2xl p-4 text-center">
          <p className="font-display text-2xl font-extrabold text-[#ef0000]">100%</p>
          <p className="text-xs text-zinc-400 mt-1">Delivered</p>
        </div>
      </div>

      {/* Tech Stack */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {stack.map((item) => (
          <span
            key={item}
            className="px-3.5 py-1.5 rounded-full bg-[#09090b] border border-red-900/60 text-xs font-semibold text-zinc-200"
          >
            {item}
          </span>
        ))}
      </div>

      {/* Bengali Bio Card */}
      <div className="bg-[#09090b] border border-red-950/80 rounded-2xl p-5 space-y-3 text-sm sm:text-base text-zinc-200 leading-relaxed">
        <p className="font-bold text-white">হ্যালো! 👋</p>
        <p>
          আমি একজন প্রফেশনাল সফটওয়্যার ডেভেলপার, এবং আমি বিশেষভাবে টুর্নামেন্ট পরিচালনার জন্য
          কাস্টম অ্যাপ তৈরি করি। T A TOUR অ্যাপটি দ্রুতগতির আর্কিটেকচার, রিয়েল-টাইম স্লট ও
          অটোমেটেড ওয়ালেট অভিজ্ঞতা নিশ্চিত করতে ডিজাইন করা হয়েছে।
        </p>
      </div>
    </div>
  );
}
