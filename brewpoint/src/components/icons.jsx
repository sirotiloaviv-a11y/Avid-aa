import {
  CakeSlice, Citrus, Coffee, Cookie, Croissant, CupSoda, Donut, EggFried, Flower2, GlassWater, Leaf, Milk, Salad, Sandwich,
} from 'lucide-react';

const Svg = ({ size = 24, strokeWidth = 2, children }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);
export const Logo = (p) => (
  <Svg {...p}>
    <path d="M4 10h13v5.500A5.500 5.500 0 0 1 11.500 21h-2A5.500 5.500 0 0 1 4 15.500z" />
    <path d="M17 11.500h1.200a2.800 2.800 0 0 1 0 5.600H17" />
    <path d="M8 7c0-1.300 1-1.300 1-2.500S8 3.300 8 2.500M12.500 7c0-1.300 1-1.300 1-2.500s-1-1.200-1-2" />
  </Svg>
);
const Espresso = (p) => (
  <Svg {...p}><path d="M7 9h8v4a4 4 0 0 1-8 0zM15 10h1.500a1.500 1.500 0 0 1 0 3.500H15M4 20h14M11 6V4" /></Svg>
);
const Mug = (p) => (
  <Svg {...p}><path d="M5 9h11v9a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3zM16 11.500h1.500a2.500 2.500 0 0 1 2.500 2.500v1a2.500 2.500 0 0 1-2.500 2.500H16M5 9c0-2 1.500-2 2-3.500C7.500 4 9 3 10.500 3S13 4 14 5.500 16 7 16 9" /></Svg>
);
const Tea = (p) => (
  <Svg {...p}><path d="M4 9h13v5a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6zM17 10.500h1a2.500 2.500 0 0 1 0 5h-1.300M10.500 9v3.500M8.800 12.500h3.400v3H8.800zM10.500 6V3" /></Svg>
);
const Frappe = (p) => (
  <Svg {...p}><path d="M6 10l1.300 10a1.200 1.200 0 0 0 1.200 1h7a1.200 1.200 0 0 0 1.200-1L18 10M4.500 10h15M6.500 10a5.500 5.500 0 0 1 11 0M12.500 4.500 13.500 2H16M7 15h10" /></Svg>
);
const Muffin = (p) => (
  <Svg {...p}><path d="M6 13l1.500 7a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1L18 13M5.500 13a3 3 0 0 1 .5-5.500 6.200 6.200 0 0 1 12 0 3 3 0 0 1 .5 5.500zM10 16.500l.5 4.500M14 16.500l-.5 4.500M12 7.500h.01M9 10h.01M15 10h.01" /></Svg>
);
const MAP = {
  espresso: Espresso, coffee: Coffee, glass: GlassWater, leaf: Leaf, mug: Mug, milk: Milk, tea: Tea, flower: Flower2, citrus: Citrus,
  frappe: Frappe, croissant: Croissant, muffin: Muffin, donut: Donut, cake: CakeSlice, cookie: Cookie, sandwich: Sandwich, salad: Salad, egg: EggFried,
};
export function ProductIcon({ name, size = 22 }) {
  const Icon = MAP[name] ?? CupSoda;
  return <Icon size={size} strokeWidth={1.6} aria-hidden="true" />;
}
