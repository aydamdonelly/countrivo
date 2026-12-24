import type { Metadata } from 'next';
import { QuizHub } from '@/features/seo/quiz-hub';
import { buildTopicMetadata } from '@/lib/seo/page-metadata';

// A batch whose publishAfter day arrives joins the hub on the next daily regeneration.
export const revalidate = 86400;

export const metadata: Metadata = buildTopicMetadata({
  path: '/quiz',
  locale: 'de',
  title: 'Geografie-Quiz: Flaggen, Hauptstädte und Länder | Countrivo',
  description: 'Kostenlose Geografie-Quiz nach Kontinent: Flaggen, Hauptstädte und Länder auf der Karte für Europa, Afrika, Asien, Amerika, Ozeanien und die Welt. Ohne Konto.',
  ogTitle: 'Geografie-Quiz: Flaggen, Hauptstädte und Karten nach Kontinent',
});

export default function GermanQuizHubPage() {
  return <QuizHub locale="de" />;
}
