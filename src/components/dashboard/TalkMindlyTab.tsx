import React, { useState, useEffect, useRef } from "react";
import { TalkTabSkeleton } from "../talk/TalkSkeletons";
import { ErrorState, useOptionalToast } from "../ui";
import api, { apiErrorMessage } from "../../services/api";
import { SLOW_REQUEST_TIMEOUT_MS } from "../../services/requestTimeouts";
import type { TalkRoom, TalkNote, TalkProfile } from "../talk/types";
import { ADJECTIVES } from "../talk/types";
import { TalkOnboardingScreen } from "../talk/TalkOnboarding";
import { TalkRoomList } from "../talk/TalkRoomList";
import { forgetRoom, leaveRoom, recallLastRoom, recallRoom, rememberRoom, takePendingNote } from "../talk/roomMemory";
import { TalkNoteBoard } from "../talk/TalkNoteBoard";
import { DropNoteSheet } from "../talk/DropNoteSheet";
import { RepliesDrawer } from "../talk/RepliesDrawer";
import { useInnerBack } from "../../lib/innerBack";
import { ChangeNicknameSheet } from "../talk/ChangeNicknameSheet";
import { HiddenPeopleSheet } from "../talk/HiddenPeopleSheet";
import { CrisisModal, TalkAlertDialog } from "../talk/TalkDialogs";
import { trackEvent } from "../../lib/analytics";
import { readDraft, writeDraft } from "../../lib/drafts";
import { SESSION_ENDED_SEND_MESSAGE, isSessionEndedError } from "../../lib/sessionExpiry";
import type { TalkActivity } from "../../hooks/useTalkActivity";
import type { TalkActivityItem } from "../../lib/talkActivity";

/** Newest reply on a note the student wrote, by server time; that is what "seen up to" means. */
function newestReplyAt(note: TalkNote): string | undefined {
  let newest: string | undefined;
  for (const r of note.replies) {
    if (!r.isMine && (!newest || Date.parse(r.createdAt) > Date.parse(newest))) newest = r.createdAt;
  }
  return newest;
}

const NOTES_PAGE_SIZE = 30;

/** The note as it looks after this student taps `type`: on becomes off and the other way round. */
function toggleReaction(note: TalkNote, type: string): TalkNote {
  const existingIdx = note.reactions.findIndex((r) => r.isMine && r.type === type);
  const reactions = [...note.reactions];
  let meTooCount = note.meTooCount;
  if (existingIdx >= 0) {
    reactions.splice(existingIdx, 1);
    if (type === "METOO") meTooCount = Math.max(0, meTooCount - 1);
  } else {
    reactions.push({ id: "temp-" + Date.now(), isMine: true, type });
    if (type === "METOO") meTooCount += 1;
  }
  return { ...note, reactions, meTooCount };
}

/** Shown once a report is accepted and the server has hidden the note for the reporter. */
export const REPORTED_NOTE_HIDDEN = "Thanks. We've hidden this note for you while a moderator looks at it.";
/** The same, for a reply. */
export const REPORTED_REPLY_HIDDEN = "Thanks. We've hidden this reply for you while a moderator looks at it.";
export const HIDE_PERSON_CONFIRM = "You won't see their notes or replies. They won't be told.";
export const HIDDEN_PERSON_TOAST = "Done. You won't see their notes or replies. You can undo this from Hidden people.";

export function TalkMindlyTab({ activity }: { activity?: TalkActivity } = {}) {
  const toaster = useOptionalToast();
  const [profile, setProfile] = useState<TalkProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [profileLoadFailed, setProfileLoadFailed] = useState(false);
  /* Read once: the last room this session, pinned as "Continue" on the list. Updated
     when the student goes back to the list or the room turns out to be gone. */
  const [lastRoomId, setLastRoomId] = useState<string | null>(() => recallLastRoom());
  const [activeScreen, setActiveScreen] = useState<
    "onboarding" | "room-list" | "room-detail"
  >("room-list");

  // Profile Form states
  const [avatarInput, setAvatarInput] = useState("panda");
  const [nicknameInput, setNicknameInput] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [nicknameSheetOpen, setNicknameSheetOpen] = useState(false);
  const [hiddenPeopleOpen, setHiddenPeopleOpen] = useState(false);
  // A new key per opening gives the sheet fresh state (as for the nickname sheet).
  const [hiddenPeopleKey, setHiddenPeopleKey] = useState(0);
  const [nicknameError, setNicknameError] = useState("");
  // New instance each time it opens, so the field starts from the current nickname.
  const [nicknameSheetKey, setNicknameSheetKey] = useState(0);

  // Rooms and Note Wall States
  const [rooms, setRooms] = useState<TalkRoom[]>([]);
  const [selectedRoom, setSelectedRoom] = useState<TalkRoom | null>(null);
  // Late responses (the post-drop re-poll, a slow notes fetch) check this so a
  // board the student has already left can't overwrite the one they're on.
  const currentRoomIdRef = useRef<string | null>(null);
  // A note the student chose from "New replies on your notes": once its room's notes
  // load, its replies open and it counts as seen.
  const pendingNoteRef = useRef<string | null>(null);
  useEffect(() => {
    currentRoomIdRef.current = selectedRoom?.id ?? null;
  }, [selectedRoom]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [roomsError, setRoomsError] = useState(false);
  const [notes, setNotes] = useState<TalkNote[]>([]);
  const [loadingNotes, setLoadingNotes] = useState(false);
  const [notesError, setNotesError] = useState(false);
  // The notes route pages with ?page=&limit=. A full page means there may be older notes.
  const [hasOlderNotes, setHasOlderNotes] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [olderError, setOlderError] = useState(false);
  const notesPageRef = useRef({ page: 1, size: NOTES_PAGE_SIZE });
  // Bumped whenever the first page is (re)loaded, so a slow "older" response for a previous sort or room is dropped.
  const notesGenRef = useRef(0);
  // Reactions being saved, as "noteId:type". A second tap on one waits for the first to land.
  const reactingRef = useRef<Set<string>>(new Set());
  const [sortOrder, setSortOrder] = useState<"recent" | "interactive">("recent");

  // Post / Drop Note State
  const [isDropNoteOpen, setIsDropNoteOpen] = useState(false);
  // Unsent note and reply start from drafts kept in memory across a forced sign-out (lib/drafts.ts).
  const [noteContent, setNoteContent] = useState(() => readDraft("talk-note"));
  const [submittingNote, setSubmittingNote] = useState(false);
  const [profanityWarning, setProfanityWarning] = useState(false);
  const [replyProfanityWarning, setReplyProfanityWarning] = useState(false);

  // Selected Note / Replies Drawer State
  const [selectedNote, setSelectedNote] = useState<TalkNote | null>(null);
  const [replyContent, setReplyContent] = useState(() => readDraft("talk-reply"));
  useEffect(() => writeDraft("talk-note", noteContent), [noteContent]);
  useEffect(() => writeDraft("talk-reply", replyContent), [replyContent]);
  const [submittingReply, setSubmittingReply] = useState(false);

  // Crisis alert and Confirmation states
  const [isCrisisModalOpen, setIsCrisisModalOpen] = useState(false);
  const [crisisAlertMessage, setCrisisAlertMessage] = useState("");
  const [customAlert, setCustomAlert] = useState<{
    show: boolean;
    type: "confirm-delete" | "confirm-delete-reply" | "confirm-report" | "confirm-report-reply" | "confirm-hide-note" | "confirm-hide-reply" | "error" | "info" | "session-ended";
    targetId?: string;
    message: string;
  }>({ show: false, type: "info", message: "" });

  // 1. Initial Load: Fetch Profile
  useEffect(() => {
    fetchProfile();
  }, []);

  const fetchProfile = async () => {
    try {
      setLoadingProfile(true);
      setProfileLoadFailed(false);
      const response = await api.get("/talk/profile");
      // GET /talk/profile responds with the profile fields at the top level, not
      // wrapped in { profile }. Reading only the wrapped shape meant `prof` was
      // always undefined: nothing was stored, and because `activeScreen` is
      // initialised to "room-list" the student landed on a room list whose
      // fetchRooms() had never run - an empty board with no failed request behind it.
      const prof: TalkProfile | null = response.data?.profile ?? response.data ?? null;
      if (prof) {
        setProfile(prof);

        // One onboarding screen covers the rules and, if it is not set yet, the
        // identity. Anyone with both already goes straight to the room list.
        if (!prof.talkTermsAccepted || !prof.talkNickname) {
          setActiveScreen("onboarding");
          if (!prof.talkNickname) rollRandomIdentity();
        } else {
          setActiveScreen("room-list");
          fetchRooms();
        }
      } else {
        setActiveScreen("onboarding");
        rollRandomIdentity();
      }
    } catch (err) {
      console.error("Failed to load talk profile:", err);
      // Only a definite "no profile yet" (404) continues to onboarding. Anything
      // else - offline, 5xx, 403, 408, 429 - says nothing about whether the
      // student has a profile, and dropping a returning student on the terms
      // screen made them think their nickname was gone.
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 404) {
        setActiveScreen("onboarding");
        rollRandomIdentity();
      } else setProfileLoadFailed(true);
    } finally {
      setLoadingProfile(false);
    }
  };

  const fetchRooms = async () => {
    try {
      setLoadingRooms(true);
      setRoomsError(false);
      const response = await api.get("/talk/rooms");
      // The route returns a bare array; tolerate a wrapped shape rather than handing a
      // non-array to the list, which would throw on .map instead of showing a state.
      const roomList: TalkRoom[] = Array.isArray(response.data)
        ? response.data
        : response.data?.rooms || [];
      setRooms(roomList);
      // Coming back from another tab: reopen the room they were in, if it still exists.
      const savedId = recallRoom();
      const saved = savedId && !currentRoomIdRef.current ? roomList.find((r) => r.id === savedId) : null;
      const pendingNote = takePendingNote();
      if (saved && pendingNote) pendingNoteRef.current = pendingNote;
      if (saved) handleSelectRoom(saved);
      else if (savedId && !roomList.some((r) => r.id === savedId)) {
        forgetRoom();
        setLastRoomId(null);
      }
    } catch (err) {
      console.error("Failed to load rooms:", err);
      setRooms([]);
      setRoomsError(true);
    } finally {
      setLoadingRooms(false);
    }
  };

  const handleSelectRoom = (room: TalkRoom) => {
    // The effect below loads the notes; calling fetchNotes here as well sent
    // two identical requests per room open, racing each other into state.
    setNotes([]);
    setSelectedRoom(room);
    setActiveScreen("room-detail");
    rememberRoom(room.id, room.name);
  };

  // Opening a note marks it seen, but only the author's own notes carry the signal.
  const markNoteSeen = (note: TalkNote) => {
    if (note.isMine) activity?.markSeen(note.id, newestReplyAt(note));
  };

  const openActivityNote = (item: TalkActivityItem) => {
    if (selectedRoom?.id === item.roomId) {
      // Already on that board: no room change to trigger a load, so open it from here.
      const here = notes.find((n) => n.id === item.noteId);
      if (here) {
        setSelectedNote(here);
        markNoteSeen(here);
        return;
      }
      pendingNoteRef.current = item.noteId;
      void fetchNotes(item.roomId);
      return;
    }
    pendingNoteRef.current = item.noteId;
    handleSelectRoom(
      rooms.find((r) => r.id === item.roomId) ?? { id: item.roomId, name: item.roomName, description: "" },
    );
  };

  const resetPaging = (list: unknown[], size: number) => {
    notesGenRef.current += 1;
    notesPageRef.current = { page: 1, size };
    setHasOlderNotes(list.length >= size);
    setOlderError(false);
  };

  const fetchOlderNotes = async () => {
    const room = selectedRoom;
    if (!room || loadingOlder) return;
    const gen = notesGenRef.current;
    const { page, size } = notesPageRef.current;
    setLoadingOlder(true);
    setOlderError(false);
    try {
      const response = await api.get(
        `/talk/rooms/${room.id}/notes?sort=${sortOrder}&limit=${size}&page=${page + 1}`,
      );
      const list: TalkNote[] = Array.isArray(response.data) ? response.data : response.data?.notes || [];
      if (gen !== notesGenRef.current || currentRoomIdRef.current !== room.id) return;
      notesPageRef.current = { page: page + 1, size };
      setNotes((prev) => {
        const have = new Set(prev.map((n) => n.id));
        return [...prev, ...list.filter((n) => !have.has(n.id))];
      });
      setHasOlderNotes(list.length >= size);
    } catch (err) {
      console.error("Failed to load older notes:", err);
      if (gen === notesGenRef.current) setOlderError(true);
    } finally {
      setLoadingOlder(false);
    }
  };

  const fetchNotes = async (roomId: string) => {
    try {
      setLoadingNotes(true);
      setNotesError(false);
      // A note picked from the reply list may sit past the first page, so ask for the most the API gives.
      const limit = pendingNoteRef.current ? "&limit=100" : "";
      const response = await api.get(`/talk/rooms/${roomId}/notes?sort=${sortOrder}${limit}`);
      const list = Array.isArray(response.data) ? response.data : (response.data?.notes || []);
      if (currentRoomIdRef.current === roomId) {
        setNotes(list);
        resetPaging(list, pendingNoteRef.current ? 100 : NOTES_PAGE_SIZE);
        const wanted = pendingNoteRef.current;
        if (wanted) {
          pendingNoteRef.current = null;
          const note = (list as TalkNote[]).find((n) => n.id === wanted);
          if (note) {
            setSelectedNote(note);
            markNoteSeen(note);
          } else {
            setCustomAlert({
              show: true,
              type: "info",
              message: "We couldn't find that note in this room. It may have been removed.",
            });
          }
        }
      }
    } catch (err) {
      console.error("Failed to load notes:", err);
      if (currentRoomIdRef.current === roomId) setNotesError(true);
    } finally {
      setLoadingNotes(false);
    }
  };

  // 2. Fetch Notes when Room or Sort order changes
  useEffect(() => {
    if (selectedRoom) {
      fetchNotes(selectedRoom.id);
    }
  }, [selectedRoom, sortOrder]);

  // Random generator for identity profile
  const rollRandomIdentity = () => {
    const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
    const noun = ["Panda", "Fox", "Owl", "Koala", "Rabbit", "Tiger", "Bear", "Lion", "Cat", "Frog"][
      Math.floor(Math.random() * 10)
    ];
    setNicknameInput(`${adj} ${noun}`);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    // Someone who already has a nickname and avatar only owes the rules; those two
    // are set once on the server, so the request carries the acceptance alone.
    const needsIdentity = !profile?.talkNickname;
    if (needsIdentity && !nicknameInput.trim()) return;

    try {
      setSavingProfile(true);
      setProfileError("");
      // The route reads nickname/avatar/bio/acceptTerms. Posting talkNickname &co.
      // sent it four fields it ignores, so the save was accepted as a no-op and the
      // student never got past onboarding.
      const response = await api.post(
        "/talk/profile",
        needsIdentity
          ? { nickname: nicknameInput.trim(), avatar: avatarInput, acceptTerms: true }
          : { acceptTerms: true },
      );

      const saved: TalkProfile | null = response.data?.profile ?? response.data ?? null;
      if (saved) {
        // Onboarding is done once the server has the acceptance. The screen
        // leaves straight after, so this fires once per completion.
        trackEvent("onboarding_completed", { feature_id: "talkmindly" });
        setProfile(saved);
        setActiveScreen("room-list");
        fetchRooms();
      }
    } catch (err: any) {
      console.error("Failed to save talk profile:", err);
      setProfileError(apiErrorMessage(err, "Nickname might already be in use. Try rolling another."));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangeNickname = async (nickname: string) => {
    setSavingProfile(true);
    setNicknameError("");
    try {
      const response = await api.post("/talk/profile", { nickname });
      const saved: TalkProfile | null = response.data?.profile ?? response.data ?? null;
      if (saved) setProfile((prev) => ({ ...(prev as TalkProfile), ...saved }));
      setNicknameSheetOpen(false);
    } catch (err) {
      console.error("Failed to change nickname:", err);
      setNicknameError(apiErrorMessage(err, "We couldn't save that nickname. Please try again."));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleDropNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoom || !noteContent.trim()) return;

    // No client-side word check: the server runs crisis detection before its
    // civility filter, so a note that swears AND says the writer wants to die
    // reaches the crisis path. Blocking here would hide it from that path.
    setProfanityWarning(false);

    try {
      setSubmittingNote(true);
      const room = selectedRoom;
      const response = await api.post(`/talk/rooms/${room.id}/notes`, {
        content: noteContent.trim(),
      }, { timeout: SLOW_REQUEST_TIMEOUT_MS });

      trackEvent("talk_note_posted");
      const { isCrisis, message } = response.data || {};

      if (isCrisis) {
        setCrisisAlertMessage(message || "");
        setIsCrisisModalOpen(true);
      }

      setNoteContent("");
      setIsDropNoteOpen(false);
      const fresh = await api.get(`/talk/rooms/${room.id}/notes?sort=${sortOrder}`);
      const freshNotes = Array.isArray(fresh.data) ? fresh.data : (fresh.data?.notes || []);
      setNotes(freshNotes);
      resetPaging(freshNotes, NOTES_PAGE_SIZE);

      setTimeout(async () => {
        try {
          const polled = await api.get(`/talk/rooms/${room.id}/notes?sort=${sortOrder}`);
          const polledNotes = Array.isArray(polled.data) ? polled.data : (polled.data?.notes || []);
          if (polledNotes.length > 0 && currentRoomIdRef.current === room.id) {
            setNotes(polledNotes);
            resetPaging(polledNotes, NOTES_PAGE_SIZE);
          }
        } catch (e) {
          console.error("Post-drop note poll failed:", e);
        }
      }, 3000);
    } catch (err: any) {
      console.error("Failed to drop note:", err);
      // apiErrorMessage, not data.error directly: the v1 error shape is an
      // object, and rendering it as the alert text crashed the whole tab.
      if (err?.response?.data?.isCrisis) {
        // Support comes first: close the sheet (the typed note stays in state, so
        // nothing is lost if they reopen it) and show only the support modal, with
        // no generic error alert stacked over its buttons.
        setIsDropNoteOpen(false);
        setCrisisAlertMessage(
          err.response.data.reason ||
            "We detected content that indicates you might be going through a crisis. Please reach out to our emergency support resources immediately."
        );
        setIsCrisisModalOpen(true);
      } else {
        if (isSessionEndedError(err)) {
          // The text stays in the field (and as a draft); a retry would only fail again.
          setCustomAlert({ show: true, type: "session-ended", message: SESSION_ENDED_SEND_MESSAGE });
          return;
        }
        const errMsg = apiErrorMessage(err, "Failed to post note.");
        if (err?.response?.status === 400 && /friendly/i.test(errMsg)) setProfanityWarning(true);
        setCustomAlert({
          show: true,
          type: "error",
          message: errMsg,
        });
      }
    } finally {
      setSubmittingNote(false);
    }
  };

  const handlePostReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedNote || !selectedRoom || !replyContent.trim()) return;

    // See handleDropNote: the server decides, crisis first.
    setReplyProfanityWarning(false);

    try {
      setSubmittingReply(true);
      const response = await api.post(`/talk/notes/${selectedNote.id}/replies`, {
        content: replyContent.trim(),
      }, { timeout: SLOW_REQUEST_TIMEOUT_MS });

      const { reply, isCrisis, message } = response.data || {};

      if (isCrisis) {
        // Close the drawer so only the support modal is on screen.
        setSelectedNote(null);
        setCrisisAlertMessage(message || "");
        setIsCrisisModalOpen(true);
      }

      if (reply) {
        setSelectedNote((prev) =>
          prev
            ? {
                ...prev,
                replies: [...prev.replies, reply],
              }
            : null
        );
      }

      setReplyContent("");
      const fresh = await api.get(`/talk/rooms/${selectedRoom.id}/notes?sort=${sortOrder}`);
      const freshNotes = Array.isArray(fresh.data) ? fresh.data : fresh.data?.notes || [];
      setNotes(freshNotes);
      resetPaging(freshNotes, NOTES_PAGE_SIZE);
    } catch (err: any) {
      console.error("Failed to post reply:", err);
      if (err?.response?.data?.isCrisis) {
        // Support comes first: close the reply drawer (the typed reply stays in state, so
        // nothing is lost if they reopen the note) and show only the support modal, with
        // no generic error alert stacked over its buttons.
        setSelectedNote(null);
        setCrisisAlertMessage(
          err.response.data.reason ||
            "We detected content that indicates you might be going through a crisis. Please reach out to our emergency support resources immediately."
        );
        setIsCrisisModalOpen(true);
      } else {
        if (isSessionEndedError(err)) {
          // The text stays in the field (and as a draft); a retry would only fail again.
          setCustomAlert({ show: true, type: "session-ended", message: SESSION_ENDED_SEND_MESSAGE });
          return;
        }
        const errMsg = apiErrorMessage(err, "Failed to post reply.");
        if (err?.response?.status === 400 && /friendly/i.test(errMsg)) setReplyProfanityWarning(true);
        setCustomAlert({
          show: true,
          type: "error",
          message: errMsg,
        });
      }
    } finally {
      setSubmittingReply(false);
    }
  };

  const handleReact = async (noteId: string, type: string) => {
    // One request per reaction at a time. The route toggles, so two quick taps would
    // send add-then-remove (or the reverse) and the count on screen could end up
    // different from what the server holds.
    const key = `${noteId}:${type}`;
    if (reactingRef.current.has(key)) return;
    reactingRef.current.add(key);

    // The route answers { status: "added" | "removed" } and sends no reaction list back,
    // so this optimistic update is the only version of the count on screen. Keep the
    // pre-toggle notes and restore them if the write fails, rather than showing a
    // reaction the server never stored.
    const snapshot = notes;

    setNotes((prevNotes) => prevNotes.map((note) => (note.id === noteId ? toggleReaction(note, type) : note)));

    try {
      const response = await api.post(`/talk/notes/${noteId}/react`, { type });
      // The server's answer is the truth: if the screen disagrees (the same reaction
      // was toggled elsewhere), flip it back into line.
      const status = response?.data?.status;
      if (status === "added" || status === "removed") {
        setNotes((prevNotes) =>
          prevNotes.map((note) => {
            if (note.id !== noteId) return note;
            const mine = note.reactions.some((r) => r.isMine && r.type === type);
            return mine === (status === "added") ? note : toggleReaction(note, type);
          }),
        );
      }
    } catch (err) {
      console.error("Failed to send reaction:", err);
      setNotes((prevNotes) => {
        // Put back only this note's reactions; other notes may have moved on meanwhile.
        const before = snapshot.find((n) => n.id === noteId);
        return before
          ? prevNotes.map((n) =>
              n.id === noteId ? { ...n, reactions: before.reactions, meTooCount: before.meTooCount } : n,
            )
          : prevNotes;
      });
      showActionError(err, "We couldn't save that reaction. Please try again.");
    } finally {
      reactingRef.current.delete(key);
    }
  };

  // Report, delete and react used to fail with only a console line, so the
  // student believed a report had been filed when it never reached anyone.
  const showActionError = (err: unknown, fallback: string) => {
    setCustomAlert({ show: true, type: "error", message: apiErrorMessage(err, fallback) });
  };

  const executeReportNote = async (noteId: string) => {
    try {
      const res = await api.post(`/talk/notes/${noteId}/report`);
      // Newer servers hide a reported note from the reporter at once.
      if (res?.data?.hiddenForYou === true) {
        setNotes((prev) => prev.filter((n) => n.id !== noteId));
        // Without a word the note just vanished and the student could not tell
        // whether the report went through. Only said when the server hid it.
        toaster?.toast(REPORTED_NOTE_HIDDEN, { tone: "success" });
      } else {
        setNotes((prev) =>
          prev.map((n) =>
            n.id === noteId ? { ...n, status: "FLAGGED", moderationReason: "Under user review" } : n
          )
        );
      }
    } catch (err) {
      console.error("Failed to report note:", err);
      showActionError(err, "We couldn't send that report. Please try again.");
    }
  };

  const executeReportReply = async (replyId: string) => {
    try {
      const res = await api.post(`/talk/replies/${encodeURIComponent(replyId)}/report`);
      // The server hides a reported reply (for everyone, pending review). Only
      // then does it leave the thread and the student hear that it worked.
      if (res?.data?.hiddenForYou === true) {
        const drop = (n: TalkNote) => ({ ...n, replies: n.replies.filter((r) => r.id !== replyId) });
        setSelectedNote((prev) => (prev ? drop(prev) : prev));
        setNotes((prev) => prev.map((n) => (n.replies.some((r) => r.id === replyId) ? drop(n) : n)));
        toaster?.toast(REPORTED_REPLY_HIDDEN, { tone: "success" });
      }
    } catch (err) {
      console.error("Failed to report reply:", err);
      showActionError(err, "We couldn't send that report. Please try again.");
    }
  };

  // Hide a person: the server resolves the post to its author (clients never
  // get user ids) and leaves their notes and replies out of this student's feed
  // from the next load. On screen, their posts are matched by the nickname the
  // clicked post shows: nicknames are unique and kept in step on every post
  // (backend talk.ts). Not by the block's stored nickname, which is a copy from
  // when the block was first made and may since belong to someone else.
  const executeHideAuthor = async (target: { noteId: string } | { replyId: string }) => {
    const hiddenNoteId = "noteId" in target ? target.noteId : null;
    const hiddenReplyId = "replyId" in target ? target.replyId : null;
    const pool = selectedNote ? [selectedNote, ...notes] : notes;
    const clicked = hiddenNoteId
      ? pool.find((n) => n.id === hiddenNoteId)
      : pool.flatMap((n) => n.replies).find((r) => r.id === hiddenReplyId);
    try {
      const res = await api.post("/talk/blocks", target);
      if (!res?.data?.block) return;
      const nickname = clicked?.nickname;
      const theirs = (p: { id: string; nickname: string; isMine?: boolean }) =>
        p.id === hiddenNoteId || p.id === hiddenReplyId || (!!nickname && !p.isMine && p.nickname === nickname);
      const strip = (n: TalkNote) => ({ ...n, replies: n.replies.filter((r) => !theirs(r)) });
      setNotes((prev) => prev.filter((n) => !theirs(n)).map(strip));
      setSelectedNote((prev) => (!prev || theirs(prev) ? null : strip(prev)));
      toaster?.toast(HIDDEN_PERSON_TOAST, { tone: "success" });
    } catch (err) {
      console.error("Failed to hide person:", err);
      showActionError(err, "We couldn't hide this person's notes. Please try again.");
    }
  };

  const executeDeleteNote = async (noteId: string) => {
    try {
      await api.delete(`/talk/notes/${noteId}`);
      setNotes((prev) => prev.filter((n) => n.id !== noteId));
      if (selectedNote?.id === noteId) setSelectedNote(null);
    } catch (err) {
      console.error("Failed to delete note:", err);
      showActionError(err, "We couldn't delete that note. Please try again.");
    }
  };

  const executeDeleteReply = async (replyId: string) => {
    try {
      await api.delete(`/talk/replies/${replyId}`);
      if (selectedNote) {
        setSelectedNote({
          ...selectedNote,
          replies: selectedNote.replies.filter((r) => r.id !== replyId),
        });
      }
      setNotes((prev) =>
        prev.map((n) =>
          n.id === selectedNote?.id
            ? { ...n, replies: n.replies.filter((r) => r.id !== replyId) }
            : n
        )
      );
    } catch (err) {
      console.error("Failed to delete reply:", err);
      showActionError(err, "We couldn't delete that reply. Please try again.");
    }
  };

  const backToRooms = () => {
    leaveRoom();
    setLastRoomId(recallLastRoom());
    setSelectedRoom(null);
    setActiveScreen("room-list");
  };

  // Back (browser or Android) in an open room returns to the room list. Open
  // sheets inside the room close first, before this is asked.
  useInnerBack(() => {
    backToRooms();
    return true;
  }, activeScreen === "room-detail");

  if (loadingProfile) {
    return (
      <TalkTabSkeleton />
    );
  }

  if (profileLoadFailed) {
    return (
      <ErrorState
        title="We couldn't load TalkMindly"
        description="Your nickname and notes are safe. Check your connection and try again."
        onRetry={fetchProfile}
      />
    );
  }

  if (activeScreen === "onboarding") {
    return (
      <TalkOnboardingScreen
        needsIdentity={!profile?.talkNickname}
        avatarInput={avatarInput}
        setAvatarInput={setAvatarInput}
        nicknameInput={nicknameInput}
        setNicknameInput={setNicknameInput}
        profileError={profileError}
        savingProfile={savingProfile}
        onSubmit={handleSaveProfile}
        onRollRandomIdentity={rollRandomIdentity}
      />
    );
  }

  if (activeScreen === "room-list") {
    return (
      <>
      <TalkRoomList
        profile={profile}
        onChangeNickname={() => {
          setNicknameError("");
          setNicknameSheetKey((k) => k + 1);
          setNicknameSheetOpen(true);
        }}
        onOpenHiddenPeople={() => {
          setHiddenPeopleKey((k) => k + 1);
          setHiddenPeopleOpen(true);
        }}
        rooms={rooms}
        loadingRooms={loadingRooms}
        roomsError={roomsError}
        onRetryRooms={fetchRooms}
        onSelectRoom={handleSelectRoom}
        lastRoomId={lastRoomId}
        activity={activity?.items}
        onOpenActivity={openActivityNote}
      />
      <ChangeNicknameSheet
        key={nicknameSheetKey}
        open={nicknameSheetOpen}
        onClose={() => setNicknameSheetOpen(false)}
        current={profile?.talkNickname || ""}
        saving={savingProfile}
        error={nicknameError}
        onSave={handleChangeNickname}
      />
      <HiddenPeopleSheet key={hiddenPeopleKey} open={hiddenPeopleOpen} onClose={() => setHiddenPeopleOpen(false)} />
      </>
    );
  }

  return (
    <>
      <TalkNoteBoard
        selectedRoom={selectedRoom}
        onBackToRooms={backToRooms}
        sortOrder={sortOrder}
        setSortOrder={setSortOrder}
        loadingNotes={loadingNotes}
        notesError={notesError}
        onRetryNotes={() => selectedRoom && fetchNotes(selectedRoom.id)}
        notes={notes}
        hasOlderNotes={hasOlderNotes}
        loadingOlder={loadingOlder}
        olderError={olderError}
        onLoadOlder={fetchOlderNotes}
        onReact={handleReact}
        activity={activity?.items}
        onOpenActivity={openActivityNote}
        onSelectNote={(note) => {
          setSelectedNote(note);
          markNoteSeen(note);
        }}
        onOpenDropNote={() => setIsDropNoteOpen(true)}
        onRequestHideAuthorOfNote={(noteId) =>
          setCustomAlert({ show: true, type: "confirm-hide-note", targetId: noteId, message: HIDE_PERSON_CONFIRM })
        }
        onRequestReportNote={(noteId) =>
          setCustomAlert({
            show: true,
            type: "confirm-report",
            targetId: noteId,
            message: "Report this peer note for safety or toxicity review?",
          })
        }
        onRequestDeleteNote={(noteId) =>
          setCustomAlert({
            show: true,
            type: "confirm-delete",
            targetId: noteId,
            // Not "permanently": a note flagged for safety is kept for the team for up
            // to 90 days (backend #65), and the student may not know it was flagged.
            message:
              "Delete this note? It will be removed from TalkMindly. If it was flagged for safety, our safety team can still see it for up to 90 days, then it is removed.",
          })
        }
      />

      <DropNoteSheet
        isOpen={isDropNoteOpen}
        onClose={() => setIsDropNoteOpen(false)}
        noteContent={noteContent}
        setNoteContent={setNoteContent}
        profanityWarning={profanityWarning}
        submittingNote={submittingNote}
        profile={profile}
        onDropNote={handleDropNote}
      />

      <RepliesDrawer
        selectedNote={selectedNote}
        onClose={() => setSelectedNote(null)}
        replyContent={replyContent}
        setReplyContent={setReplyContent}
        replyProfanityWarning={replyProfanityWarning}
        submittingReply={submittingReply}
        profile={profile}
        onPostReply={handlePostReply}
        onRequestDeleteReply={(replyId) =>
          setCustomAlert({
            show: true,
            type: "confirm-delete-reply",
            targetId: replyId,
            message: "Are you sure you want to permanently delete this reply?",
          })
        }
        onRequestHideAuthorOfReply={(replyId) =>
          setCustomAlert({ show: true, type: "confirm-hide-reply", targetId: replyId, message: HIDE_PERSON_CONFIRM })
        }
        onRequestReportReply={(replyId) =>
          setCustomAlert({
            show: true,
            type: "confirm-report-reply",
            targetId: replyId,
            message: "Report this peer reply for safety or toxicity review?",
          })
        }
      />

      <CrisisModal
        isOpen={isCrisisModalOpen}
        onClose={() => setIsCrisisModalOpen(false)}
        crisisAlertMessage={crisisAlertMessage}
      />

      <TalkAlertDialog
        customAlert={customAlert}
        onClose={() => setCustomAlert({ show: false, type: "error", message: "" })}
        onConfirm={() => {
          const targetId = customAlert.targetId || "";
          setCustomAlert({ show: false, type: "error", message: "" });
          if (customAlert.type === "confirm-report") {
            executeReportNote(targetId);
          } else if (customAlert.type === "confirm-delete") {
            executeDeleteNote(targetId);
          } else if (customAlert.type === "confirm-delete-reply") {
            executeDeleteReply(targetId);
          } else if (customAlert.type === "confirm-report-reply") {
            executeReportReply(targetId);
          } else if (customAlert.type === "confirm-hide-note") {
            executeHideAuthor({ noteId: targetId });
          } else if (customAlert.type === "confirm-hide-reply") {
            executeHideAuthor({ replyId: targetId });
          }
        }}
      />
    </>
  );
}
