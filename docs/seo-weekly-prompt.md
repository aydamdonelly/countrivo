Wöchentlicher SEO- und Reichweiten-Lauf für Countrivo. Lies zuerst CLAUDE.md, AGENTS.md, reports/2026-11-25/seo/openseo-methods.md und den neuesten Bericht unter reports/*/seo-weekly.md. Dann:

1. Search Console: python3 scripts/search-console-report.py --days 28 plus eigene API-Abfragen. Striking Distance (Position 5 bis 20 nach Impressionen), größte Gewinner und Verlierer gegen die Vorwoche, Kannibalisierung.
2. Rank-Log: 15 bis 20 Zielanfragen (geography games, flag quiz, guess the flag, world map quiz, guess the country, games like worldle, geowordle, country draft, capital quiz und die besten Striking-Distance-Anfragen) fortschreiben.
3. KI-Sichtbarkeit: 10 bis 20 neutrale Prompts prüfen (Websuche und Chrome-Extension auf dem M1 Max in Perplexity, ChatGPT, Gemini). Wird Countrivo erwähnt oder zitiert, welche Seiten werden zitiert?
4. Indexierung: URL-Inspection für neue und wichtige Seiten, IndexNow für Änderungen, bis zu 10 Indexierungsanträge in der Search Console.
5. Daraus 1 bis 3 Verbesserungen umsetzen (Titel, Kurzantworten, interne Links, strukturierte Daten, Inhalte), alle Checks laufen lassen, Screenshots ansehen, deployen, live prüfen, committen und pushen.
6. Link-Prospecting: neue relevante Ziele mit Quell-URL und Entwürfe nach reports/<heute>/outreach/, nichts senden.
7. Bericht reports/<heute>/seo-weekly.md im OpenSEO-Format: Urteil in einem Satz, 1 bis 3 Maßnahmen mit Belegen, Rank- und KI-Log, was sonst geprüft wurde.
