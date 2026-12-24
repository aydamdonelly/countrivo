"use client";

import { useState } from 'react';
import type { FeedbackBoardReply } from '@/lib/feedback-board';
import { SiteFeedback } from '@/ui/site-feedback';
import { FeedbackFeed } from './feedback-feed';
import './feedback-board.css';

/** The feedback page: what people wrote comes first, and the way to write sits beside the heading. */
export function FeedbackBoard({ initial }: { initial: FeedbackBoardReply }) {
  const [refreshKey, setRefreshKey] = useState(0);
  return <div className="community-feedback">
    <FeedbackFeed initial={initial} refreshKey={refreshKey} action={<SiteFeedback board onSubmitted={() => setRefreshKey(value => value + 1)}/>}/>
  </div>;
}
