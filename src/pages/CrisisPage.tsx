import { useState, useEffect, useCallback, useRef } from "react";
import { motion } from "framer-motion";
import { HelpCircle, Search, X } from "lucide-react";
import api from "../services/api";
import { LandingHeader } from "../components/landing/LandingHeader";
import { LandingFooter } from "../components/landing/LandingFooter";
import { CountrySelect } from "../components/crisis/CountrySelect";
import { HotlineCard } from "../components/crisis/HotlineCard";
import type { CrisisHotline } from "../components/crisis/hotlines";
import { FALLBACK_HOTLINES } from "../components/crisis/fallbackHotlines";
import { guessCountryFromDevice } from "../components/crisis/defaultCountry";
import { UnlistedCountryNotice } from "../components/crisis/UnlistedCountryNotice";
import { Input } from "../components/ui/Field";
import { IconButton } from "../components/ui/Button";
import { SkeletonCard } from "../components/ui/Skeleton";
import { EmptyState } from "../components/ui/EmptyState";
import { PresenceSwap } from "../components/ui/PresenceSwap";
import { scrollToElement } from "../lib/a11y";
import { usePageMeta, PAGE_META } from "../lib/pageMeta";

export function CrisisPage() {
  usePageMeta(PAGE_META.crisis);
  const [hotlines, setHotlines] = useState<CrisisHotline[]>([]);
  const [loading, setLoading] = useState(true);
  // True when the API failed or returned nothing and the bundled list is shown.
  const [usingFallback, setUsingFallback] = useState(false);
  
  // Dropdown combobox state
  const [selectedCountry, setSelectedCountry] = useState(() => guessCountryFromDevice([]).country);
  // Once the student picks a country themselves, a reload of the list must not move them.
  const pickedByUser = useRef(false);
  
  // Hotline search filter state
  const [hotlineSearchQuery, setHotlineSearchQuery] = useState("");

  const fetchHotlines = useCallback(async () => {
    try {
      setLoading(true);
      const response = await api.get("/students/hotlines");
      const list: CrisisHotline[] = response.data.hotlines || [];
      if (list.length > 0) {
        setHotlines(list);
        setUsingFallback(false);
      } else {
        setHotlines(FALLBACK_HOTLINES);
        setUsingFallback(true);
      }
    } catch (err) {
      console.error("Failed to fetch hotlines:", err);
      setHotlines(FALLBACK_HOTLINES);
      setUsingFallback(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHotlines();
  }, [fetchHotlines]);

  // Update default selected country once data is loaded
  useEffect(() => {
    if (hotlines.length > 0 && !pickedByUser.current) {
      const unique = Array.from(new Set(hotlines.map(h => h.country))).filter(Boolean).sort();
      setSelectedCountry(guessCountryFromDevice(unique).country);
    }
  }, [hotlines]);

  // Extract unique countries sorted
  const availableCountries = Array.from(
    new Set(hotlines.map((h) => h.country))
  ).filter(Boolean).sort();
  // The selected country stays selectable even when it has no helplines (an unlisted device country).
  const selectOptions = availableCountries.includes(selectedCountry)
    ? availableCountries
    : [...availableCountries, selectedCountry].sort();
  const selectedIsListed = availableCountries.includes(selectedCountry);
  const pickCountry = (country: string) => {
    pickedByUser.current = true;
    setSelectedCountry(country);
    setHotlineSearchQuery("");
  };

  // Filter hotlines for the selected country and hotlines search query
  const filteredHotlines = hotlines.filter((h) => {
    const matchesCountry = h.country === selectedCountry;
    if (!matchesCountry) return false;

    const q = hotlineSearchQuery.toLowerCase();
    return (
      !q ||
      h.name.toLowerCase().includes(q) ||
      h.description.toLowerCase().includes(q) ||
      h.category.toLowerCase().includes(q)
    );
  });

  const handleShowHelplines = () => {
    const el = document.getElementById("helplines-heading");
    if (el) {
      scrollToElement(el, { block: "start" });
      el.focus();
    }
  };

  const listStatus = loading
    ? "Loading helplines…"
    : !selectedIsListed
      ? `No listed helplines for ${selectedCountry}. Emergency number and an international directory are shown.`
      : `${filteredHotlines.length} helplines in ${selectedCountry}`;

  return (
    <div className="min-h-screen bg-paper text-ink-900 font-sans selection:bg-rose/20 selection:text-ink relative overflow-x-hidden flex flex-col justify-between">
      <div>
        {/* Header Layout */}
        <LandingHeader onCrisisClick={handleShowHelplines} />

        {/* Main Content Area */}
        <main className="mx-auto max-w-4xl px-6 py-16 relative z-10 flex-1" id="main-content" tabIndex={-1}>
          {/* Header Introduction */}
          <div className="text-center max-w-2xl mx-auto mb-10 animate-fade-in">
            <span className="text-2xs font-bold text-coral-700 uppercase tracking-widest block mb-3">
              Immediate Support
            </span>
            <h1 className="text-3xl sm:text-5xl font-display text-ink-900 tracking-tight font-medium mb-4">
              Get help now
            </h1>
            <p className="text-ink-600 text-sm sm:text-base leading-relaxed">
              If things feel overwhelming right now, you don't have to carry it alone. 
              These are free, confidential resources with real people trained to support you.
            </p>
          </div>

          {/* Controls Bar: Country Selector & Hotline Search */}
          <div className="max-w-3xl mx-auto mb-16">
            <div className="flex flex-col gap-6">
              {/* Searchable Country Selector Dropdown */}
              <CountrySelect
                countries={selectOptions}
                value={selectedCountry}
                onChange={pickCountry}
              />

              {/* Hotline search input (nothing to search in a country without entries) */}
              <div className={selectedIsListed || loading ? "w-full" : "hidden"}>
                <Input
                  label={`Search helplines in ${selectedCountry}`}
                  className="text-base"
                  icon={<Search className="w-4 h-4 text-ink-600" />}
                  trailing={
                    hotlineSearchQuery ? (
                      <IconButton
                        label="Clear search"
                        size="sm"
                        icon={<X className="w-3.5 h-3.5" />}
                        onClick={() => setHotlineSearchQuery("")}
                      />
                    ) : undefined
                  }
                  value={hotlineSearchQuery}
                  onChange={(e) => setHotlineSearchQuery(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* Polite live region for screen reader announcements */}
          <p role="status" aria-live="polite" className="sr-only">
            {listStatus}
          </p>

          {/* Helplines Container */}
          <div id="helplines" className="space-y-6">
            <h2 id="helplines-heading" tabIndex={-1} className="text-xl sm:text-2xl font-display font-bold text-ink-900">
              Helplines in {selectedCountry}
            </h2>

            {usingFallback && !loading && (
              <div className="rounded-2xl border border-ink-200/70 bg-paper-2 p-4 text-sm text-ink-700 leading-relaxed">
                We couldn't load the full list, so this is a short one saved on your device.
                If you are in immediate danger, call your local emergency number now.{" "}
                {/* 44 px tall to the touch without changing the line: 10 px of
                    padding above and below, cancelled by the same negative
                    margin, so the line, the box and the helplines do not move. */}
                <button
                  type="button"
                  onClick={fetchHotlines}
                  className="inline-block -my-2.5 py-2.5 font-semibold underline hover:text-ink-900"
                >
                  Try the full list again
                </button>
              </div>
            )}

            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6" aria-busy="true">
                <SkeletonCard />
                <SkeletonCard />
                <SkeletonCard />
                <SkeletonCard />
              </div>
            ) : filteredHotlines.length > 0 ? (
              <PresenceSwap>
                <motion.div
                  key={selectedCountry}
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -15 }}
                  transition={{ duration: 0.25 }}
                  className="grid grid-cols-1 md:grid-cols-2 gap-6"
                >
                  {filteredHotlines.map((hotline) => (
                    <HotlineCard key={hotline.id} hotline={hotline} />
                  ))}
                </motion.div>
              </PresenceSwap>
            ) : hotlineSearchQuery ? (
              <EmptyState
                icon={<HelpCircle className="w-6 h-6 text-ink-600" />}
                title={`No helplines match "${hotlineSearchQuery}"`}
                action={{
                  label: "Clear search",
                  onClick: () => setHotlineSearchQuery(""),
                }}
              />
            ) : (
              <UnlistedCountryNotice
                country={selectedCountry}
                alternatives={availableCountries.slice(0, 8)}
                onPick={pickCountry}
              />
            )}
          </div>
        </main>
      </div>

      {/* Footer Layout */}
      <LandingFooter onCrisisClick={handleShowHelplines} />
    </div>
  );
}
