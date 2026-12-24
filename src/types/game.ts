type GameMode = "daily" | "practice" | "archive" | "custom";

type GameTier = "main" | "drill";

export interface GameMeta {
  slug: string;
  title: string;
  shortDescription: string;
  description: string;
  difficulty: "easy" | "medium" | "hard";
  estimatedTime: string;
  category: "quiz" | "ranking" | "strategy" | "speed" | "knowledge";
  tier: GameTier;
  isNew: boolean;
  isFlagship: boolean;
  availableModes: GameMode[];
  route: string;
  /** Announced on the site, not playable yet. */
  comingSoon?: boolean;
}
