
import Link from "next/link";
import { ChevronRightIcon } from "@/components/Icons";

type Category = {
  title: string;
  slug: string;
  items: Array<{ title: string; slug: string; section?: string }>;
};

type Props = {
  categories: Category[];
  onClose: () => void;
};

function TreatmentCategory({
  category,
  onClose,
}: {
  category: Category;
  onClose: () => void;
}) {
  return (
    <div className="min-w-0">
      <h3 className="font-seasons mb-4 text-[22px] font-bold leading-[1.2] text-[#4C5534] sm:mb-5 sm:text-[25px]">
        <Link href={`/treatments/${category.slug}`} onClick={onClose} className="transition-opacity hover:opacity-70">{category.title}</Link>
      </h3>

      <ul className="space-y-3">
        {category.items.map((item, index) => (
          <li key={item.slug}>
            {item.section && item.section !== category.items[index - 1]?.section && (
              <h4 className="mb-2 mt-4 font-montserrat text-[12px] font-bold uppercase tracking-[0.08em] text-[#2F422F]">
                {item.section}
              </h4>
            )}
            <Link
              href={`/treatments/${category.slug}/${item.slug}`}
              onClick={onClose}
              className="font-montserrat group inline-flex items-center gap-2 text-[14px] leading-6 text-[#4C5534] transition-colors duration-200 hover:text-[#2F422F]"
            >
              <span>{item.title}</span>
              <ChevronRightIcon className="h-4 w-4 opacity-0 transition-all duration-200 group-hover:translate-x-1 group-hover:opacity-100" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function TreatmentsMegaMenu({
  categories,
  onClose,
}: Props) {
  return (
    <div
      id="treatments-mega-menu"
      className="w-full border-t border-[#E9E6DE] bg-[#FFFCF3] shadow-[0_16px_30px_rgba(0,0,0,0.10)]"
    >
      <div className="scrollbar-hidden mx-auto max-h-[calc(100dvh-82px)] max-w-[1440px] touch-pan-y overscroll-contain overflow-y-auto px-5 py-6 sm:px-8 sm:py-8 lg:px-14 lg:py-10">

        {/* Responsive treatment categories */}
        <div className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:hidden">
          {categories.map((category) => (
            <TreatmentCategory
              key={category.title}
              category={category}
              onClose={onClose}
            />
          ))}
        </div>

        {/* Distribute the four columns with equal gaps and balanced outer edges. */}
        <div className="hidden gap-6 lg:flex lg:justify-between">
          {categories.map((category) => (
            <TreatmentCategory
              key={category.title}
              category={category}
              onClose={onClose}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
