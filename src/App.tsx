import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import {
  buildDestinationSearch,
  isEditableTarget,
  isPublicReadOnly,
  parseDestination,
  type Destination,
} from '@/lib/navigation';
import { ScreeningRoomScene } from '@/components/Scene/ScreeningRoomScene';
import { OpeningCurtain } from '@/components/Scene/OpeningCurtain';
import { IndexOverlay } from '@/components/Scene/IndexOverlay';
import { JournalOverlay } from '@/components/Scene/JournalOverlay';
import { LogOverlay } from '@/components/Scene/LogOverlay';
import { AccountOverlay } from '@/components/Scene/AccountOverlay';

const ArchiveOverlay = lazy(() =>
  import('@/components/Scene/ArchiveOverlay').then((mod) => ({ default: mod.ArchiveOverlay })),
);

export interface AppProps {
  initialSearch?: string;
}

export function App({ initialSearch }: AppProps) {
  const [search, setSearch] = useState<string>(() =>
    initialSearch !== undefined ? initialSearch : window.location.search,
  );
  const [focusFilmId, setFocusFilmId] = useState<string | null>(null);
  const [showAccount, setShowAccount] = useState(false);

  const isReadOnly = isPublicReadOnly(search);
  const activeLayer = parseDestination(search, isReadOnly);

  useEffect(() => {
    const handlePopState = () => {
      setSearch(window.location.search);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const selectLayer = useCallback(
    (layer: Destination) => {
      const safeLayer: Destination = isReadOnly && layer === 'log' ? 'room' : layer;
      const nextSearch = buildDestinationSearch(search, safeLayer);
      const apply = () => {
        setSearch(nextSearch);
        const nextUrl = `${window.location.pathname}${nextSearch}${window.location.hash}`;
        window.history.pushState(null, '', nextUrl);
      };
      const docWithTransition = document as Document & {
        startViewTransition?: (cb: () => void) => unknown;
      };
      if (typeof docWithTransition.startViewTransition === 'function') {
        try {
          docWithTransition.startViewTransition(apply);
          return;
        } catch {
          // Fall back silently
        }
      }
      apply();
    },
    [isReadOnly, search],
  );

  // Global keyboard shortcuts: Esc closes overlays, L opens Log, / or Ctrl/Cmd+K opens Index
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        selectLayer(activeLayer === 'index' ? 'room' : 'index');
        return;
      }

      if (event.key === 'Escape' && showAccount) {
        event.preventDefault();
        setShowAccount(false);
        return;
      }

      if (event.key === 'Escape' && activeLayer !== 'room') {
        event.preventDefault();
        selectLayer('room');
        return;
      }

      if (event.metaKey || event.ctrlKey || event.altKey || isEditableTarget(event.target)) {
        return;
      }

      if (event.key.toLowerCase() === 'l' && !isReadOnly) {
        event.preventDefault();
        selectLayer('log');
      } else if (event.key === '/') {
        event.preventDefault();
        selectLayer('index');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeLayer, isReadOnly, selectLayer, showAccount]);

  const handleJumpToFilm = useCallback(
    (filmId: string) => {
      setFocusFilmId(filmId);
      selectLayer('room');
    },
    [selectLayer],
  );

  return (
    <>
      <OpeningCurtain enabled={activeLayer === 'room'} />
      <ScreeningRoomScene
        isReadOnly={isReadOnly}
        activeLayer={activeLayer}
        onSelectLayer={selectLayer}
        onOpenAccount={() => setShowAccount(true)}
        focusFilmId={focusFilmId}
        onClearFocusFilm={() => setFocusFilmId(null)}
      />

      {activeLayer === 'index' ? (
        <IndexOverlay onClose={() => selectLayer('room')} onSelectFilm={handleJumpToFilm} />
      ) : null}

      {activeLayer === 'journal' ? (
        <JournalOverlay
          isReadOnly={isReadOnly}
          onClose={() => selectLayer('room')}
          onSelectFilm={handleJumpToFilm}
          onOpenLog={() => selectLayer('log')}
        />
      ) : null}

      {activeLayer === 'log' && !isReadOnly ? (
        <LogOverlay onClose={() => selectLayer('room')} onAddedFilm={handleJumpToFilm} />
      ) : null}

      {activeLayer === 'archive' ? (
        <Suspense
          fallback={
            <div
              role="status"
              className="fixed inset-0 z-40 flex items-center justify-center bg-void/95 text-xl text-ash"
            >
              Opening archive…
            </div>
          }
        >
          <ArchiveOverlay
            isReadOnly={isReadOnly}
            onClose={() => selectLayer('room')}
            onOpenAccount={() => setShowAccount(true)}
          />
        </Suspense>
      ) : null}

      {showAccount && !isReadOnly ? (
        <AccountOverlay onClose={() => setShowAccount(false)} />
      ) : null}
    </>
  );
}

export default App;
