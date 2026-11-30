import './globals.css';
import type { ReactNode } from 'react';
export const metadata = {title:'Fishing Report — Tides, Fishing Times & Weather',description:'Free coastal fishing conditions and forecasts.'};
export default function Layout({children}:{children:ReactNode}) {return <html lang="en"><body>{children}</body></html>}
