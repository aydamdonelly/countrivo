import Link from 'next/link';
import { cn } from '@/lib/utils';
import { SiteFeedback } from './site-feedback';
import './site-foot.css';

/** Three labelled columns instead of a "More" disclosure (Adam, 2 December 2026): every link is visible and readable at once. */
const COLUMNS: readonly { title: string; links: readonly { href: string; label: string }[] }[] = [
  { title: 'Play', links: [{ href: '/', label: 'Daily games' }, { href: '/practice', label: 'Practice' }, { href: '/archive', label: 'Archive' }, { href: '/leaderboard', label: 'Leaderboard' }] },
  { title: 'Explore', links: [{ href: '/countries', label: 'Countries' }, { href: '/categories', label: 'Stats' }, { href: '/lists', label: 'Lists' }, { href: '/sources', label: 'Sources' }] },
  { title: 'Countrivo', links: [{ href: '/feedback', label: 'Feedback' }, { href: '/about', label: 'About' }, { href: '/support', label: 'Support' }, { href: '/credits', label: 'Credits' }] },
];

export function SiteFoot({ className, feedback = true }: { className?: string; feedback?: boolean }) {
  return <footer className={cn('table-foot', 'site-foot', className)}>
    {feedback ? <SiteFeedback context="site" compact /> : null}
    <nav className="site-foot-columns" aria-label="Footer">
      {COLUMNS.map(column => <div className="site-foot-column" key={column.title}>
        <p className="site-foot-title">{column.title}</p>
        <ul>{column.links.map(link => <li key={link.href}><Link href={link.href}>{link.label}</Link></li>)}</ul>
      </div>)}
    </nav>
    <div className="site-foot-legal"><span>2026 Countrivo</span><Link href="/terms">Terms</Link><Link href="/privacy">Privacy</Link><Link href="/imprint">Imprint</Link></div>
  </footer>;
}
