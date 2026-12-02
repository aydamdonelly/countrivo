import { buildStreakShareText, isStreakMilestone } from '@/lib/share';
import { Flame } from './flame';
import { ShareButton } from './share-button';
import './streak-badge.css';

export interface StreakBadgeProps {
  /** This browser's current daily streak, counting today. */
  days: number;
  source: 'home' | 'result';
  className?: string;
}

/**
 * A quiet milestone line at 7, 14, 30, every 50 and every 365 days of the device streak, with an
 * optional text share (tertiary, never the view's primary). Renders nothing between milestones.
 * The fade-in runs only without a reduced-motion preference.
 */
export function StreakBadge({ days, source, className }: StreakBadgeProps) {
  if (!isStreakMilestone(days)) return null;
  return <div className={className ? `streak-badge ${className}` : 'streak-badge'}>
    <span className="streak-badge-mark" aria-hidden="true"><Flame size={18} /><b className="num">{days}</b></span>
    <span className="streak-badge-copy"><b>{days}-day streak</b><small>{days} days in a row with a daily game</small></span>
    <ShareButton variant="tertiary" label="Share streak" kind="streak" text={buildStreakShareText(days)} source={source} className="streak-badge-share" />
  </div>;
}
