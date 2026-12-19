import { useState, useEffect, useMemo, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { CalendarDays, Clock, ShieldCheck, Sparkles } from "lucide-react";
import type { Counselor, Slot, SlotOption, SlotUnavailableReason, BookedSession } from "./types";
import { CounselorRow } from "./CounselorRow";
import { DateStrip } from "./DateStrip";
import { SlotGrid } from "./SlotGrid";
import { nextOpenDay, useRangeAvailability } from "./rangeAvailability";
import { BookingBar } from "./BookingBar";
import { ConfirmBookingSheet } from "./ConfirmBookingSheet";
import { MySessionsList } from "./MySessionsList";
import { CounselorBioModal } from "./CounselorBioModal";
import { BookingSuccessModal } from "./BookingSuccessModal";
import { SessionFeedbackModal } from "./SessionFeedbackModal";
import { EligibilityModal } from "./EligibilityModal";
import { localDayKey, utcDatesForLocalDay, zoneLabel } from "./time";
import { ConfirmSheet, SegmentedControl, Skeleton } from "../ui";
import { isCancelledSession, isUpcomingSession, pickNextSession } from "./upcoming";
import { useScrollTopOnChange } from "../../lib/a11y";
import { dayKey } from "../../lib/format";
import { useAuth } from "../../context/AuthContext";
import api, { apiErrorMessage } from "../../services/api";
import { trackEvent } from "../../lib/analytics";
import { noteServerTime, serverNow } from "../../lib/serverClock";
import { rememberNextSession } from "../../lib/nextSessionHint";

/* ============================================================================
   CounselorBookingView
   ----------------------------------------------------------------------------
   One screen, top to bottom, in the order a student decides:

     Who?   a row of faces, "Any" first and selected
     When?  a day, then a time - in the student's own time zone
     Book   a bar pinned above the nav, then one confirmation sheet

   Slots are still pooled across counselors, so with Any selected the student
   sees the real shape of the day, and the confirmation names who takes it.
   What goes to the API is unchanged: the server's own UTC start and end times.
   ========================================================================= */

const DAYS_AHEAD = 14;

export function CounselorBookingView() {
  const { user } = useAuth();
  const isUniversityStudent = Boolean(user?.universityId || user?.universityVerified);
  const [showEligibilityModal, setShowEligibilityModal] = useState(false);

  const [searchParams] = useSearchParams();
  /** Set when the student came from a coach card on the landing page. */
  const requestedCounselorId = searchParams.get("counselor");

  const [activeTab, setActiveTabState] = useState<"book" | "my-sessions">("book");
  /** The student chose a tab themselves, so the default must not override it. */
  const chose = useRef(false);
  /** The first look at their sessions has finished: the opening tab is settled. */
  const [tabSettled, setTabSettled] = useState(false);
  const setActiveTab = (tab: "book" | "my-sessions") => {
    chose.current = true;
    setActiveTabState(tab);
    // Opening My sessions always shows the list as it is now.
    if (tab === "my-sessions") void fetchMySessions();
  };

  const [counselors, setCounselors] = useState<Counselor[]>([]);
  const [loadingCounselors, setLoadingCounselors] = useState(true);
  /** The counselor the student narrowed to. Null means "anyone". */
  const [counselorFilter, setCounselorFilter] = useState<string | null>(null);

  const [selectedDate, setSelectedDate] = useState<string>(dayKey(new Date()));
  const [rawSlots, setRawSlots] = useState<Slot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  /**
   * Bumped whenever a booking or cancellation changes who is free. The slot
   * list is otherwise fetched once per date, so a student who booked 08:00 and
   * came back to the Book tab still saw 08:00 offered - and could try to book
   * the slot they had just taken.
   */
  const [slotsVersion, setSlotsVersion] = useState(0);
  const refreshSlots = () => setSlotsVersion((v) => v + 1);
  const [slotsError, setSlotsError] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<SlotOption | null>(null);

  /** Set when the student picks someone other than the default in the confirm sheet. */
  const [pickedCounselorId, setPickedCounselorId] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [detailCounselor, setDetailCounselor] = useState<Counselor | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [bookingSuccess, setBookingSuccess] = useState<any | null>(null);
  const [bookingError, setBookingError] = useState<string | null>(null);

  const [mySessions, setMySessions] = useState<BookedSession[]>([]);
  const [loadingMySessions, setLoadingMySessions] = useState(false);
  const [mySessionsError, setMySessionsError] = useState(false);

  const [activeFeedbackSession, setActiveFeedbackSession] = useState<BookedSession | null>(null);
  const [rating, setRating] = useState<number | null>(null);
  const [comments, setComments] = useState("");
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const [cancelTarget, setCancelTarget] = useState<BookedSession | null>(null);
  const [cancellingSession, setCancellingSession] = useState(false);
  const [cancelStatusMessage, setCancelStatusMessage] = useState<string | null>(null);

  // Moving between tabs is a navigation, so start at the top of it.
  useScrollTopOnChange(activeTab);

  const handleCloseFeedback = () => {
    setActiveFeedbackSession(null);
    setRating(null);
    setComments("");
    setFeedbackError(null);
  };

  /* ----------------------------------------------------------------- data */

  const tz = useMemo(() => zoneLabel(), []);

  useEffect(() => {
    api
      .get("/v1/students/counselors")
      .then((res) => {
        if (!res.data.success) return;
        const list: Counselor[] = res.data.data;
        setCounselors(list);
        // Honour a coach deep link only if that coach is really in the
        // directory - a stale id should show everyone, never nobody.
        if (requestedCounselorId && list.some((c) => c.id === requestedCounselorId)) {
          setCounselorFilter(requestedCounselorId);
        }
      })
      .catch((err) => console.error("Failed to load counselors:", err))
      .finally(() => setLoadingCounselors(false));
  }, [requestedCounselorId]);

  // One request per UTC date the chosen local day touches (one for most zones,
  // two for the rest), never per counselor: the response already carries every
  // counselor's slots, and the filter is a view over that same payload.
  useEffect(() => {
    // Not eligible: no slots are offered, so don't fetch them.
    if (!isUniversityStudent) return;
    let cancelled = false;
    setLoadingSlots(true);
    setSlotsError(false);

    Promise.all(
      utcDatesForLocalDay(selectedDate).map((date) =>
        api.get(`/v1/students/counselors/slots?date=${date}`),
      ),
    )
      .then((responses) => {
        if (cancelled) return;
        const flat: Slot[] = [];
        responses.forEach((res) => {
          const groups = Array.isArray(res.data?.data) ? res.data.data : [];
          groups.forEach((entry: any) => {
            (entry.slots || []).forEach((s: any) => {
              // The server answers per UTC day; keep only what falls on the
              // day the student is looking at.
              if (localDayKey(s.startTime) !== selectedDate) return;
              flat.push({ ...s, counselorId: s.counselorId || entry.id || entry.counselorId });
            });
          });
        });
        setRawSlots(flat);
      })
      .catch((err) => {
        console.error("Failed to fetch slots:", err);
        if (!cancelled) {
          setRawSlots([]);
          setSlotsError(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSlots(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedDate, slotsVersion, isUniversityStudent]);

  const fetchMySessions = () => {
    setLoadingMySessions(true);
    setMySessionsError(false);
    return api
      .get("/v1/students/sessions/me")
      .then((res) => {
        noteServerTime(res.data?.meta);
        if (res.data.success) {
          setMySessions(res.data.data);
          // So Home holds the right space for its Next session card next time.
          if (Array.isArray(res.data.data)) {
            rememberNextSession(pickNextSession(res.data.data, serverNow()) !== null);
          }
          return res.data.data as BookedSession[];
        }
        setMySessionsError(true);
        return null;
      })
      // A failed load used to fall through to "No session bookings found",
      // telling a student with a session tomorrow that they had none.
      .catch(() => {
        setMySessionsError(true);
        return null;
      })
      .finally(() => setLoadingMySessions(false));
  };

  // Open on My sessions when something is booked, on Book when nothing is. A
  // coach deep link means they came to book, so it stays on Book.
  useEffect(() => {
    let cancelled = false;
    fetchMySessions().then((list) => {
      if (cancelled) return;
      const now = serverNow();
      if (!chose.current && !requestedCounselorId && list?.some((s) => isUpcomingSession(s, now))) {
        setActiveTabState("my-sessions");
      }
      setTabSettled(true);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const days = useMemo(() => {
    const out = [];
    const today = new Date();
    for (let i = 0; i < DAYS_AHEAD; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      const weekday = d.toLocaleDateString("en-US", { weekday: "short" });
      const fullDate = d.toLocaleDateString("en-US", {
        weekday: "long",
        day: "numeric",
        month: "long",
      });
      out.push({
        iso: dayKey(d),
        dayName: i === 0 ? "Today" : weekday,
        dayNum: String(d.getDate()),
        fullLabel: i === 0 ? `Today, ${fullDate}` : fullDate,
      });
    }
    return out;
  }, []);
  const selectedMonth = new Date(`${selectedDate}T00:00:00`).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  /**
   * Collapse the per-counselor slots into one chip per start time. A time with
   * nobody free is kept (with an empty id list) so the day still reads as a
   * shape rather than as an arbitrary list of survivors.
   *
   * The server says *why* each counselor cannot take a time, so the collapsed
   * chip keeps that too: "already gone by" is unanimous when it applies (the
   * clock is the same for every counselor), a booking is not.
   */
  const slotOptions = useMemo<SlotOption[]>(() => {
    const relevant = counselorFilter
      ? rawSlots.filter((s) => s.counselorId === counselorFilter)
      : rawSlots;

    const byStart = new Map<string, SlotOption>();
    const reasonsByStart = new Map<string, Array<SlotUnavailableReason | undefined>>();

    relevant.forEach((s) => {
      const reasons = reasonsByStart.get(s.startTime);
      if (reasons) reasons.push(s.reason);
      else reasonsByStart.set(s.startTime, [s.reason]);

      const existing = byStart.get(s.startTime);
      if (!existing) {
        byStart.set(s.startTime, {
          startTime: s.startTime,
          endTime: s.endTime,
          counselorIds: s.isAvailable ? [s.counselorId] : [],
        });
        return;
      }
      if (s.isAvailable && !existing.counselorIds.includes(s.counselorId)) {
        existing.counselorIds.push(s.counselorId);
      }
    });

    return Array.from(byStart.values())
      .map((slot) => {
        if (slot.counselorIds.length > 0) return slot;
        const reasons = reasonsByStart.get(slot.startTime) ?? [];
        const unavailableReason: SlotUnavailableReason = reasons.every(
          (r) => r === "SLOT_IN_THE_PAST",
        )
          ? "SLOT_IN_THE_PAST"
          : reasons.includes("SLOT_ALREADY_BOOKED")
            ? "SLOT_ALREADY_BOOKED"
            : "BLOCKED_BY_COUNSELOR";
        return { ...slot, unavailableReason };
      })
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  }, [rawSlots, counselorFilter]);

  /* The chosen day has nothing free: look across the whole visible range, so the
     empty state can point at the next free date, or say plainly that there is
     nothing for two weeks instead of leaving a blank grid to click through. */
  const dayIsos = useMemo(() => days.map((d) => d.iso), [days]);
  const dayHasNothing =
    isUniversityStudent && !loadingSlots && !slotsError && !slotOptions.some((s) => s.counselorIds.length > 0);
  const range = useRangeAvailability(dayIsos, dayHasNothing, slotsVersion);
  const pickDate = (d: string) => {
    setSelectedDate(d);
    setSelectedSlot(null);
    setPickedCounselorId(null);
    setBookingError(null);
  };
  const nextDay = range.avail ? nextOpenDay(range.avail, dayIsos, selectedDate, counselorFilter) : null;
  const anyoneInRange = range.avail ? [...range.avail.values()].some((set) => set.size > 0) : false;

  // A slot chosen before a filter change or a refresh can stop being bookable.
  // Drop it rather than letting the student submit something the server will reject.
  useEffect(() => {
    if (!selectedSlot) return;
    const current = slotOptions.find((s) => s.startTime === selectedSlot.startTime);
    if (!current || current.counselorIds.length === 0) {
      setSelectedSlot(null);
      setPickedCounselorId(null);
      setConfirmOpen(false);
    } else if (current !== selectedSlot) {
      // Same time, different set of free counselors - refresh so the bar sees it.
      setSelectedSlot(current);
    }
  }, [slotOptions, selectedSlot]);

  /** Counselors free at the chosen time, in directory order. */
  const freeCounselors = useMemo(() => {
    if (!selectedSlot) return [];
    const known = counselors.filter((c) => selectedSlot.counselorIds.includes(c.id));
    // The directory may have failed to load; the slot still names who is free.
    if (known.length === 0 && counselors.length === 0) {
      return selectedSlot.counselorIds.map<Counselor>((id) => ({
        id,
        userId: id,
        name: "A counselor",
        credentials: "",
        specializations: [],
        bio: "",
        avatarUrl: "",
        averageRating: null,
        totalReviews: 0,
      }));
    }
    return known;
  }, [counselors, selectedSlot]);

  /** Who takes the booking: the student's pick in the sheet, else the first free counselor. */
  const bookingCounselor =
    freeCounselors.find((c) => c.id === pickedCounselorId) ?? freeCounselors[0] ?? null;

  const filteredCounselor = counselors.find((c) => c.id === counselorFilter) ?? null;
  const slotDuration = (() => {
    const first = slotOptions.find((s) => s.counselorIds.length > 0);
    if (!first) return null;
    const mins = Math.round((new Date(first.endTime).getTime() - new Date(first.startTime).getTime()) / 60000);
    return mins > 0 ? mins : null;
  })();

  /* -------------------------------------------------------------- actions */

  const handleBook = () => {
    if (!isUniversityStudent) {
      trackEvent("booking_intercepted_non_uni", {
        counselor_name: bookingCounselor?.name,
        counselor_id: bookingCounselor?.id,
      });
      setShowEligibilityModal(true);
      return;
    }
    setBookingError(null);
    setConfirmOpen(true);
  };

  const handleConfirmBooking = async () => {
    if (!bookingCounselor || !selectedSlot) {
      setBookingError("Pick a time first.");
      return;
    }

    setSubmitting(true);
    setBookingError(null);

    try {
      const res = await api.post("/v1/students/sessions/book", {
        counselorId: bookingCounselor.id,
        startTime: selectedSlot.startTime,
        endTime: selectedSlot.endTime,
      });

      if (res.data.success) {
        trackEvent("session_booked_successfully", {
          counselor_id: bookingCounselor.id,
        });
        setConfirmOpen(false);
        setBookingSuccess(res.data.data);
        refreshSlots();
      } else {
        setBookingError("We could not confirm that booking. Please try another time.");
      }
    } catch (err: any) {
      trackEvent("session_booking_failed", {});
      setBookingError(apiErrorMessage(err, "Failed to book session. Please try another slot."));
      // The usual failure is that someone else took the time first, so show
      // the day as it is now rather than as it was when the page loaded.
      refreshSlots();
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitFeedback = async () => {
    if (!activeFeedbackSession) return;
    if (rating === null) {
      setFeedbackError("Please tell us how the session was.");
      return;
    }

    setSubmittingFeedback(true);
    setFeedbackError(null);

    try {
      await api.post(`/v1/students/sessions/${activeFeedbackSession.id}/feedback`, {
        rating,
        comments,
      });
      handleCloseFeedback();
      fetchMySessions();
    } catch (err: any) {
      setFeedbackError(apiErrorMessage(err, "Failed to submit feedback. Please try again."));
    } finally {
      setSubmittingFeedback(false);
    }
  };

  const confirmCancel = async () => {
    if (!cancelTarget) return;
    setCancellingSession(true);
    setCancelStatusMessage(null);

    try {
      await api.post(`/v1/students/sessions/${cancelTarget.id}/cancel`, {});
      setCancelTarget(null);
      setCancelStatusMessage("That session is cancelled. The slot is free again.");
      fetchMySessions();
      refreshSlots();
    } catch (err: any) {
      if (err.response?.data?.error?.code === "CANCELLATION_RESTRICTED") {
        setCancelStatusMessage(
          "That session starts too soon to cancel online. Please contact us instead.",
        );
      } else {
        setCancelStatusMessage("We couldn't cancel that session. Please try again in a moment.");
      }
      setCancelTarget(null);
    } finally {
      setCancellingSession(false);
    }
  };

  // Cancelled sessions stay in the list (as history) but are not counted.
  const activeSessionCount = mySessions.filter((s) => !isCancelledSession(s)).length;

  /* --------------------------------------------------------------- render */

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-xl font-semibold text-ink-900 sm:text-2xl">Sessions</h2>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-sage-200 bg-sage-50 px-3 py-1.5 text-2xs font-bold text-sage-700">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap">Private</span>
        </span>
      </div>

      <SegmentedControl<"book" | "my-sessions">
        label="Booking sections"
        className="w-full"
        value={activeTab}
        onChange={setActiveTab}
        options={[
          { value: "book", label: "Book", icon: <CalendarDays /> },
          {
            value: "my-sessions",
            label: "My sessions",
            icon: <Clock />,
            count: activeSessionCount > 0 ? activeSessionCount : undefined,
          },
        ]}
      />

      {!tabSettled ? (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-24 rounded-3xl" />
          <Skeleton className="h-48 rounded-3xl" />
        </div>
      ) : activeTab === "book" ? (
        <div className="space-y-4">
          {!isUniversityStudent && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-2xl border border-plum-200 bg-plum-50/90 p-3 text-xs"
            >
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-plum-600" aria-hidden="true" />
              <div className="flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-plum-900">University students only for now</span>
                  <span className="rounded-full border border-gold-200 bg-gold-100 px-2 py-0.5 text-2xs font-bold text-gold-900">
                    Coming to all students soon
                  </span>
                </div>
                <p className="text-2xs sm:text-xs text-plum-700 leading-relaxed">
                  1-on-1 human counseling is currently reserved for university students. If you aren't enrolled yet, your turn is coming soon!
                </p>
                <button
                  type="button"
                  onClick={() => setShowEligibilityModal(true)}
                  className="inline-flex items-center gap-1 font-bold text-plum-900 underline hover:text-plum-800 cursor-pointer pt-0.5 text-2xs sm:text-xs bg-transparent border-none p-0"
                >
                  <span>Sign up for the newsletter to get the FIRST scoop</span>
                  <span aria-hidden="true">&rarr;</span>
                </button>
              </div>
            </div>
          )}

          {isUniversityStudent && (
            <section className="space-y-3 rounded-3xl border border-ink-200/80 bg-card p-3 shadow-sm sm:p-4">
              <div className="space-y-1.5">
                <CounselorRow
                  counselors={counselors}
                  selectedId={counselorFilter}
                  loading={loadingCounselors}
                  onSelect={(id) => {
                    setCounselorFilter(id);
                    setBookingError(null);
                  }}
                />
                {filteredCounselor && (
                  <p className="flex items-center justify-between gap-2 px-1 text-xs text-ink-600">
                    <span className="min-w-0 truncate">
                      <span className="font-semibold text-ink-800">{filteredCounselor.name}</span>
                      {filteredCounselor.credentials ? ` · ${filteredCounselor.credentials}` : ""}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDetailCounselor(filteredCounselor)}
                      className="min-h-11 shrink-0 cursor-pointer border-none bg-transparent px-1 text-xs font-bold text-plum-700 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400"
                    >
                      About
                    </button>
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <p className="px-1 text-2xs font-bold uppercase tracking-wide text-ink-500">
                  {selectedMonth}
                </p>
                <DateStrip days={days} selectedDate={selectedDate} onSelectDate={pickDate} />
              </div>

              <p className="px-1 text-2xs text-ink-500">
                Times in {tz}
                {slotDuration ? ` · ${slotDuration} min each` : ""}
                {!loadingSlots && !slotsError && slotOptions.length > 0
                  ? ` · ${slotOptions.filter((s) => s.counselorIds.length > 0).length} open`
                  : ""}
              </p>

              <SlotGrid
                loading={loadingSlots}
                error={slotsError}
                onRetry={refreshSlots}
                slots={slotOptions}
                selectedSlot={selectedSlot}
                onSelectSlot={(slot) => {
                  setSelectedSlot(slot);
                  setPickedCounselorId(null);
                  setBookingError(null);
                }}
                filtered={counselorFilter !== null}
                emptyRange={{
                  checking: range.checking,
                  rangeDays: DAYS_AHEAD,
                  counselorName: filteredCounselor?.name ?? null,
                  nextDay: nextDay
                    ? {
                        label: days.find((d) => d.iso === nextDay)?.fullLabel ?? nextDay,
                        onGo: () => pickDate(nextDay),
                      }
                    : null,
                  rangeEmpty: !!range.avail && !nextDay,
                  onAnyCounselor:
                    counselorFilter !== null && anyoneInRange ? () => setCounselorFilter(null) : undefined,
                }}
              />
            </section>
          )}

          {/* A failed booking whose time has since gone sends the student back
              here; without this the reason vanished with the sheet. */}
          {bookingError && !confirmOpen && (
            <p
              role="alert"
              className="rounded-2xl border border-coral-200 bg-coral-50 p-3 text-xs text-coral-800"
            >
              {bookingError}
            </p>
          )}

          {isUniversityStudent && selectedSlot && (
            <BookingBar
              slot={selectedSlot}
              counselorName={bookingCounselor?.name ?? null}
              freeCount={freeCounselors.length}
              anyCounselor={counselorFilter === null && pickedCounselorId === null}
              onBook={handleBook}
            />
          )}
        </div>
      ) : (
        <MySessionsList
          loadingMySessions={loadingMySessions}
          loadError={mySessionsError}
          onRetry={fetchMySessions}
          mySessions={mySessions}
          onOpenFeedback={(session) => {
            setActiveFeedbackSession(session);
            setRating(null);
            setComments("");
            setFeedbackError(null);
          }}
          onOpenCancel={(session) => {
            setCancelTarget(session);
            setCancelStatusMessage(null);
          }}
          cancelStatusMessage={cancelStatusMessage}
          onBook={() => setActiveTab("book")}
        />
      )}

      <ConfirmBookingSheet
        open={confirmOpen}
        slot={selectedSlot}
        freeCounselors={freeCounselors}
        counselorId={bookingCounselor?.id ?? null}
        onChooseCounselor={setPickedCounselorId}
        error={bookingError}
        submitting={submitting}
        onConfirm={handleConfirmBooking}
        onClose={() => setConfirmOpen(false)}
      />

      <CounselorBioModal
        counselor={detailCounselor}
        selected={!!detailCounselor && counselorFilter === detailCounselor.id}
        onClose={() => setDetailCounselor(null)}
        onSelect={(counselor) => {
          setCounselorFilter(counselor.id);
          setBookingError(null);
        }}
      />

      <BookingSuccessModal
        bookingSuccess={bookingSuccess}
        counselors={counselors}
        selectedCounselor={bookingCounselor}
        onClose={() => {
          setBookingSuccess(null);
          setSelectedSlot(null);
          setPickedCounselorId(null);
          setActiveTab("my-sessions");
        }}
      />

      <SessionFeedbackModal
        activeFeedbackSession={activeFeedbackSession}
        rating={rating}
        setRating={setRating}
        comments={comments}
        setComments={setComments}
        feedbackError={feedbackError}
        setFeedbackError={setFeedbackError}
        submittingFeedback={submittingFeedback}
        onClose={handleCloseFeedback}
        onSubmit={handleSubmitFeedback}
      />

      <ConfirmSheet
        open={cancelTarget !== null}
        onClose={() => setCancelTarget(null)}
        onConfirm={confirmCancel}
        title="Cancel this session?"
        description="Your counselor will be told the slot is free again. You can book another time whenever you're ready, and nothing about this goes on your record."
        confirmLabel="Cancel session"
        cancelLabel="Keep session"
        destructive
        loading={cancellingSession}
      />

      <EligibilityModal
        open={showEligibilityModal}
        onClose={() => setShowEligibilityModal(false)}
      />
    </div>
  );
}
