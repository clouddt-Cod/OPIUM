import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronUp, Repeat, Star } from 'lucide-react';
import { libraryStore } from '@/data/libraryStore';
import type { Film, ShelfStatus, WatchFormat } from '@/data/types';
import {
  autoClassifyFilm,
  HttpMetadataAdapter,
  NotesImporter,
  type ParsedNoteLine,
  type TmdbCandidate,
} from '@/lib/notesImporter';

export interface LogOverlayProps {
  onClose: () => void;
  onAddedFilm: (filmId: string) => void;
}

const FORMATS: WatchFormat[] = ['Streaming', 'Home Media', 'Cinema', 'Festival'];

export function LogOverlay({ onClose, onAddedFilm }: LogOverlayProps) {
  const [notesDraft, setNotesDraft] = useState('');
  const [reviewQueue, setReviewQueue] = useState<ParsedNoteLine[]>([]);
  const [isMatching, setIsMatching] = useState(false);
  const [notesFeedback, setNotesFeedback] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [suggestions, setSuggestions] = useState<TmdbCandidate[]>([]);
  const [selectedCandidate, setSelectedCandidate] = useState<TmdbCandidate | null>(null);
  const [year, setYear] = useState('');
  const [director, setDirector] = useState('');
  const [language, setLanguage] = useState('');
  const [franchise, setFranchise] = useState('');
  const [actorsText, setActorsText] = useState('');
  const [devotional, setDevotional] = useState(false);
  const [showManualTags, setShowManualTags] = useState(false);
  const [status, setStatus] = useState<ShelfStatus>('watched');
  const [format, setFormat] = useState<WatchFormat>('Streaming');
  const [watchedDate, setWatchedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [watchedWith, setWatchedWith] = useState('');
  const [rating, setRating] = useState(4.5);
  const [privateNote, setPrivateNote] = useState('');
  const [existingMatch, setExistingMatch] = useState<Film | undefined>(undefined);
  const [quickFeedback, setQuickFeedback] = useState<string | null>(null);
  const [tmdbStatus, setTmdbStatus] = useState<'ok' | 'unconfigured' | 'error'>('ok');

  const adapter = useMemo(() => new HttpMetadataAdapter(), []);
  const importer = useMemo(() => new NotesImporter(adapter), [adapter]);

  useEffect(() => {
    let active = true;
    const query = title.trim();
    if (query.length < 2) {
      setSuggestions([]);
      setExistingMatch(undefined);
      return;
    }

    const timer = window.setTimeout(async () => {
      const [match, candidates] = await Promise.all([
        libraryStore.findMatchingFilm(query, year ? Number.parseInt(year, 10) : undefined),
        selectedCandidate ? Promise.resolve([]) : adapter.searchTitle(query),
      ]);
      if (active) {
        setExistingMatch(match);
        setSuggestions(candidates.slice(0, 4));
        setTmdbStatus(adapter.lastStatus);
      }
    }, 220);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [title, year, adapter, selectedCandidate]);

  const handleMatchNotes = async () => {
    if (!notesDraft.trim()) return;
    setIsMatching(true);
    setNotesFeedback(null);
    try {
      const results = await importer.parseAndMatch(notesDraft, libraryStore);
      setReviewQueue(results);
    } finally {
      setIsMatching(false);
    }
  };

  const handleCommitNotes = async () => {
    const active = reviewQueue.filter((item) => !item.skipped);
    if (active.length === 0) return;
    const result = await importer.commitLines(active, libraryStore);
    setReviewQueue([]);
    setNotesDraft('');
    const parts: string[] = [];
    if (result.added > 0) {
      parts.push(`Added ${result.added} ${result.added === 1 ? 'film' : 'films'} to Watched`);
    }
    if (result.watchlistAdded > 0) {
      parts.push(`${result.watchlistAdded} to Watchlist`);
    }
    if (result.rewatches > 0) {
      parts.push(`${result.rewatches} rewatch ${result.rewatches === 1 ? 'entry' : 'entries'}`);
    }
    setNotesFeedback(parts.length > 0 ? `${parts.join(', ')}.` : 'Nothing imported.');
  };

  const handleQuickLogSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const cleanTitle = (selectedCandidate?.title ?? title).trim();
    if (!cleanTitle) return;

    const numericYear = selectedCandidate?.year ?? (year ? Number.parseInt(year, 10) : undefined);
    const parsedActors = actorsText
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    const auto = autoClassifyFilm({
      title: cleanTitle,
      genres: selectedCandidate?.genres,
      synopsis: selectedCandidate?.synopsis,
      keywords: selectedCandidate?.keywords,
      franchise: franchise.trim() || selectedCandidate?.franchise,
      devotional: devotional || selectedCandidate?.devotional,
    });
    const res = await libraryStore.addFilm({
      tmdbId: selectedCandidate?.tmdbId,
      title: cleanTitle,
      year: Number.isFinite(numericYear) ? numericYear : undefined,
      director: selectedCandidate?.director ?? (director.trim() || undefined),
      runtime: selectedCandidate?.runtime,
      posterPath: selectedCandidate?.posterPath,
      backdropPath: selectedCandidate?.backdropPath,
      genres: selectedCandidate?.genres,
      language: language.trim() || selectedCandidate?.language,
      actors: parsedActors.length > 0 ? parsedActors : selectedCandidate?.actors,
      franchise: auto.franchise,
      devotional: auto.devotional,
      synopsis: selectedCandidate?.synopsis,
      status,
      watch:
        status === 'watched'
          ? {
              watchedAt: new Date(`${watchedDate}T20:00:00.000Z`).toISOString(),
              rating: rating > 0 ? rating : undefined,
              format,
              watchedWith: watchedWith.trim() || undefined,
              privateNote: privateNote.trim() || undefined,
            }
          : undefined,
    });

    setTitle('');
    setSelectedCandidate(null);
    setYear('');
    setDirector('');
    setLanguage('');
    setFranchise('');
    setActorsText('');
    setDevotional(false);
    setWatchedWith('');
    setPrivateNote('');
    setQuickFeedback(
      res.rewatchAdded ? `Logged rewatch of ${cleanTitle}.` : `Added ${cleanTitle} to room.`,
    );
    onAddedFilm(res.filmId);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Log films"
      className="overlay-fade-in atelier-overlay fixed inset-0 z-40 overflow-y-auto px-6 py-8 md:px-12 md:py-10"
    >
      <div className="mx-auto max-w-3xl space-y-12">
        <div className="flex items-baseline justify-between gap-4">
          <div className="flex items-baseline gap-5">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[44px] items-center gap-2 text-base text-ash hover:text-ivory"
            >
              <ArrowLeft className="h-4 w-4 text-emerald" strokeWidth={1.75} aria-hidden="true" />
              <span>Back</span>
            </button>
            <h2 className="text-4xl tracking-tight text-ivory md:text-5xl">Add your movies</h2>
          </div>
        </div>

        {/* 15-second Quick-Log with live TMDB lookup */}
        <form onSubmit={handleQuickLogSubmit} className="font-ui space-y-5">
          {existingMatch ? (
            <p className="flex items-center gap-2 text-sm text-ember" role="status">
              <Repeat className="h-4 w-4" aria-hidden="true" />
              <span>Already logged. Add a rewatch?</span>
            </p>
          ) : null}

          <div className="space-y-1 border-b border-emerald/25 pb-2">
            <label htmlFor="ql-title" className="text-xs text-ash">
              Film title (searches TMDB automatically)
            </label>
            <input
              id="ql-title"
              type="text"
              required
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (selectedCandidate) {
                  setSelectedCandidate(null);
                  setYear('');
                  setDirector('');
                  setLanguage('');
                  setFranchise('');
                  setActorsText('');
                }
              }}
              placeholder="Start typing a film title..."
              className="font-display w-full bg-transparent text-3xl text-ivory placeholder:text-ash/55 focus:outline-none"
            />
          </div>

          {tmdbStatus === 'unconfigured' && title.trim().length >= 2 && suggestions.length === 0 ? (
            <p className="text-xs text-ember">
              Live TMDB search is waiting on Cloudflare&apos;s TMDB_TOKEN secret. You can still enter Year &amp; Director manually below.
            </p>
          ) : null}

          {suggestions.length > 0 && !selectedCandidate ? (
            <div className="space-y-2 border-b border-emerald/15 pb-4">
              <p className="text-xs text-ash">TMDB matches</p>
              <div className="flex flex-wrap gap-4">
                {suggestions.map((cand) => (
                  <button
                    key={`${cand.tmdbId}-${cand.title}`}
                    type="button"
                    onClick={() => {
                      setSelectedCandidate(cand);
                      setTitle(cand.title);
                      setYear(cand.year ? String(cand.year) : '');
                      setDirector(cand.director ?? '');
                      setLanguage(cand.language ?? '');
                      setFranchise(cand.franchise ?? '');
                      setActorsText((cand.actors ?? []).join(', '));
                      setSuggestions([]);
                      void adapter.fetchMovieDetails(cand.tmdbId).then((details) => {
                        if (!details) return;
                        setSelectedCandidate((prev) =>
                          prev && prev.tmdbId === cand.tmdbId ? { ...prev, ...details } : prev,
                        );
                        if (details.director) {
                          setDirector((cur) => cur || details.director || '');
                        }
                        if (details.year) {
                          setYear((cur) => cur || String(details.year));
                        }
                        if (details.language) {
                          setLanguage((cur) => cur || details.language || '');
                        }
                        if (details.franchise) {
                          setFranchise((cur) => cur || details.franchise || '');
                        }
                        if (details.actors && details.actors.length > 0) {
                          setActorsText((cur) => cur || details.actors!.join(', '));
                        }
                        if (details.devotional) {
                          setDevotional(true);
                        }
                      });
                    }}
                    className="flex items-center gap-2.5 text-left text-sm text-ivory hover:text-emerald"
                  >
                    {cand.posterPath ? (
                      <img
                        src={`/api/poster/w185/${cand.posterPath.replace(/^\//, '')}`}
                        alt=""
                        className="h-10 w-7 rounded-[2px] object-cover"
                      />
                    ) : null}
                    <span>
                      {cand.title} {cand.year ? `(${cand.year})` : ''}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="grid gap-5 sm:grid-cols-3">
            <div className="border-b border-emerald/20 pb-1.5">
              <label htmlFor="ql-status" className="block text-xs text-ash">
                Room placement
              </label>
              <select
                id="ql-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ShelfStatus)}
                className="min-h-[40px] w-full bg-transparent text-sm text-ivory focus:outline-none"
              >
                <option value="watched" className="bg-cream text-ivory">
                  Watched
                </option>
                <option value="watchlist" className="bg-cream text-ivory">
                  Watchlist
                </option>
              </select>
            </div>

            <div className="border-b border-emerald/20 pb-1.5">
              <label htmlFor="ql-year" className="block text-xs text-ash">
                Year
              </label>
              <input
                id="ql-year"
                type="number"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                placeholder="2024"
                className="min-h-[40px] w-full bg-transparent text-sm text-ivory placeholder:text-ash/55 focus:outline-none"
              />
            </div>

            <div className="border-b border-emerald/20 pb-1.5">
              <label htmlFor="ql-director" className="block text-xs text-ash">
                Director
              </label>
              <input
                id="ql-director"
                type="text"
                value={director}
                onChange={(e) => setDirector(e.target.value)}
                placeholder="Optional"
                className="min-h-[40px] w-full bg-transparent text-sm text-ivory placeholder:text-ash/55 focus:outline-none"
              />
            </div>
          </div>

          {/* Auto-detected metadata override drawer (optional; silent unless opened) */}
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setShowManualTags((prev) => !prev)}
              aria-expanded={showManualTags}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-ash underline decoration-emerald/30 underline-offset-4 transition hover:text-emerald"
            >
              <span>Auto-detected from TMDB (Language, Universe, Cast, Devotional)</span>
              {showManualTags ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>

            {showManualTags ? (
              <div className="grid gap-5 rounded-xl border border-emerald/15 bg-[#F4DFBA]/45 p-4 sm:grid-cols-4">
                <div className="border-b border-emerald/20 pb-1.5">
                  <label htmlFor="ql-language" className="block text-xs text-ash">
                    Language override
                  </label>
                  <input
                    id="ql-language"
                    type="text"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    placeholder="Auto"
                    className="min-h-[40px] w-full bg-transparent text-sm text-ivory placeholder:text-ash/55 focus:outline-none"
                  />
                </div>

                <div className="border-b border-emerald/20 pb-1.5">
                  <label htmlFor="ql-franchise" className="block text-xs text-ash">
                    Universe / Trilogy
                  </label>
                  <input
                    id="ql-franchise"
                    type="text"
                    list="ql-franchise-presets"
                    value={franchise}
                    onChange={(e) => setFranchise(e.target.value)}
                    placeholder="Auto (MCU, DC...)"
                    className="min-h-[40px] w-full bg-transparent text-sm text-ivory placeholder:text-ash/55 focus:outline-none"
                  />
                  <datalist id="ql-franchise-presets">
                    <option value="MCU" />
                    <option value="DC" />
                    <option value="The Matrix Trilogy" />
                    <option value="The Dark Knight Trilogy" />
                  </datalist>
                </div>

                <div className="border-b border-emerald/20 pb-1.5">
                  <label htmlFor="ql-actors" className="block text-xs text-ash">
                    Major actors
                  </label>
                  <input
                    id="ql-actors"
                    type="text"
                    value={actorsText}
                    onChange={(e) => setActorsText(e.target.value)}
                    placeholder="Auto from cast"
                    className="min-h-[40px] w-full bg-transparent text-sm text-ivory placeholder:text-ash/55 focus:outline-none"
                  />
                </div>

                <label className="flex cursor-pointer items-center gap-2.5 self-end pb-2.5 text-xs text-ivory">
                  <input
                    type="checkbox"
                    checked={devotional}
                    onChange={(e) => setDevotional(e.target.checked)}
                    className="h-4 w-4 accent-[#064E3B]"
                  />
                  <span>Devotional film</span>
                </label>
              </div>
            ) : null}
          </div>

          {status === 'watched' ? (
            <div className="space-y-5">
              <div className="grid gap-5 sm:grid-cols-3">
                <div className="border-b border-emerald/20 pb-1.5">
                  <label htmlFor="ql-date" className="block text-xs text-ash">
                    Date
                  </label>
                  <input
                    id="ql-date"
                    type="date"
                    value={watchedDate}
                    onChange={(e) => setWatchedDate(e.target.value)}
                    className="min-h-[40px] w-full bg-transparent text-sm text-ivory focus:outline-none"
                  />
                </div>

                <div className="border-b border-emerald/20 pb-1.5">
                  <label htmlFor="ql-format" className="block text-xs text-ash">
                    Format
                  </label>
                  <select
                    id="ql-format"
                    value={format}
                    onChange={(e) => setFormat(e.target.value as WatchFormat)}
                    className="min-h-[40px] w-full bg-transparent text-sm text-ivory focus:outline-none"
                  >
                    {FORMATS.map((f) => (
                      <option key={f} value={f} className="bg-cream text-ivory">
                        {f}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="border-b border-emerald/20 pb-1.5">
                  <label htmlFor="ql-with" className="block text-xs text-ash">
                    Watched with
                  </label>
                  <input
                    id="ql-with"
                    type="text"
                    value={watchedWith}
                    onChange={(e) => setWatchedWith(e.target.value)}
                    placeholder="Solo or name"
                    className="min-h-[40px] w-full bg-transparent text-sm text-ivory placeholder:text-ash/55 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-1.5" role="group" aria-label="Rating">
                  {[1, 2, 3, 4, 5].map((star) => {
                    const filled = rating >= star;
                    const half = !filled && rating >= star - 0.5;
                    return (
                      <button
                        key={star}
                        type="button"
                        onClick={() =>
                          setRating(rating === star ? star - 0.5 : rating === star - 0.5 ? 0 : star)
                        }
                        aria-label={`Rate ${star} of 5`}
                        className="relative inline-flex min-h-[44px] min-w-[36px] items-center justify-center"
                      >
                        <Star
                          className={`h-5 w-5 ${filled || half ? 'text-tungsten' : 'text-ash/45'}`}
                          strokeWidth={1.5}
                          fill={filled ? 'currentColor' : 'none'}
                        />
                        {half ? (
                          <span className="pointer-events-none absolute inset-y-0 left-2 flex w-1/2 items-center overflow-hidden">
                            <Star className="h-5 w-5 shrink-0 text-tungsten" fill="currentColor" />
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                  <span className="ml-2 text-xs text-ash tabular-nums">
                    {rating > 0 ? `${rating.toFixed(1)} / 5` : 'Unrated'}
                  </span>
                </div>

                <button type="submit" className="atelier-btn font-ui text-sm font-medium">
                  {existingMatch ? 'Save rewatch' : 'Add to room'}
                </button>
              </div>

              <div className="border-b border-emerald/20 pb-1.5">
                <label htmlFor="ql-note" className="block text-xs text-ash">
                  Private screening note (never public)
                </label>
                <input
                  id="ql-note"
                  type="text"
                  value={privateNote}
                  onChange={(e) => setPrivateNote(e.target.value)}
                  placeholder="Optional memory..."
                  className="min-h-[40px] w-full bg-transparent text-sm italic text-ivory placeholder:text-ash/55 focus:outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="flex justify-end">
              <button type="submit" className="atelier-btn font-ui text-sm font-medium">
                Add to watchlist
              </button>
            </div>
          )}

          {quickFeedback ? (
            <p className="text-sm text-emerald" role="status">
              {quickFeedback}
            </p>
          ) : null}
        </form>

        {/* Apple Notes Bulk Importer */}
        <section className="space-y-4 border-t border-emerald/15 pt-8">
          <h3 className="text-2xl text-ivory">Import from Apple Notes</h3>
          <p className="font-ui text-sm text-ash">
            Paste Apple Notes lines: bullets, checkboxes (- [x] Watched, - [ ] Watchlist), Watchlist: headers, ratings (5/5, 8/10, ⭐⭐⭐⭐), and dates (2025-11-04). Full TMDB metadata is auto-fetched.
          </p>

          <textarea
            id="notes-paste-input"
            rows={5}
            value={notesDraft}
            onChange={(e) => setNotesDraft(e.target.value)}
            placeholder="- Spirited Away (2001) 5/5&#10;- Eternal Sunshine of the Spotless Mind (2004) 4.5/5"
            className="font-ui w-full rounded-[4px] border border-emerald/25 bg-floor/60 p-4 text-sm text-ivory placeholder:text-ash/60 focus:outline-none"
          />

          <div className="font-ui flex flex-wrap items-center justify-between gap-4 text-sm">
            <button
              type="button"
              disabled={!notesDraft.trim() || isMatching}
              onClick={handleMatchNotes}
              className="atelier-btn font-ui text-sm font-medium"
            >
              {isMatching ? 'Matching with TMDB…' : 'Match titles'}
            </button>

            {reviewQueue.length > 0 ? (
              <button
                type="button"
                onClick={handleCommitNotes}
                className="font-display min-h-[44px] text-xl text-emerald underline decoration-emerald underline-offset-8"
              >
                Add {reviewQueue.filter((item) => !item.skipped).length} to room
              </button>
            ) : null}
          </div>

          {notesFeedback ? (
            <p className="font-ui text-sm text-emerald" role="status">
              {notesFeedback}
            </p>
          ) : null}

          {reviewQueue.length > 0 ? (
            <div className="font-ui divide-y divide-emerald/15 text-sm">
              {reviewQueue.map((line) => (
                <div key={line.id} className="space-y-2 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <div>
                      <span className="text-ivory">
                        {line.selectedCandidate?.title ?? line.parsedTitle}
                      </span>{' '}
                      <span className="text-ash">
                        {line.selectedCandidate?.year ?? line.parsedYear ?? ''}
                      </span>
                      {line.targetStatus === 'watchlist' ? (
                        <span className="ml-2 rounded-full border border-emerald/30 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-emerald">
                          Watchlist
                        </span>
                      ) : null}
                      {line.status === 'ambiguous' ? (
                        <p className="text-xs text-tungsten">
                          Pick the TMDB match for &quot;{line.rawLine}&quot;, or skip.
                        </p>
                      ) : line.status === 'missing' ? (
                        <p className="text-xs text-ash">
                          No TMDB match for &quot;{line.rawLine}&quot;. Check title and year, or skip.
                        </p>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setReviewQueue((prev) =>
                          prev.map((item) =>
                            item.id === line.id ? { ...item, skipped: !item.skipped } : item,
                          ),
                        )
                      }
                      className="text-xs text-ash hover:text-ivory"
                    >
                      {line.skipped ? 'Restore' : 'Skip'}
                    </button>
                  </div>

                  {line.status === 'ambiguous' && line.candidates.length > 0 && !line.skipped ? (
                    <div className="flex flex-wrap gap-3 text-xs">
                      {line.candidates.map((cand) => (
                        <button
                          key={cand.tmdbId}
                          type="button"
                          onClick={() =>
                            setReviewQueue((prev) =>
                              prev.map((item) =>
                                item.id === line.id
                                  ? { ...item, selectedCandidate: cand, status: 'matched' }
                                  : item,
                              ),
                            )
                          }
                          className="text-ash underline underline-offset-4 hover:text-tungsten"
                        >
                          {cand.title} ({cand.year ?? 'Archive'})
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
