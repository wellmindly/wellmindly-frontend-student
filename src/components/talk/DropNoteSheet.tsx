import React, { useId, useLayoutEffect, useRef } from "react";
import { Send } from "lucide-react";
import { Button, Sheet, Textarea } from "../ui";
import type { TalkProfile } from "./types";
import { getAvatarEmoji } from "./types";

interface DropNoteSheetProps {
  isOpen: boolean;
  onClose: () => void;
  noteContent: string;
  setNoteContent: (content: string) => void;
  profanityWarning: boolean;
  submittingNote: boolean;
  profile: TalkProfile | null;
  onDropNote: (e: React.FormEvent) => void;
}

export function DropNoteSheet({
  isOpen,
  onClose,
  noteContent,
  setNoteContent,
  profanityWarning,
  submittingNote,
  profile,
  onDropNote,
}: DropNoteSheetProps) {
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = fieldRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [noteContent, isOpen]);

  const formId = useId();

  return (
    <Sheet
      open={isOpen}
      onClose={onClose}
      title="Write a note"
      size="sm"
      footer={
        <Button
          type="submit"
          form={formId}
          fullWidth
          loading={submittingNote}
          loadingLabel="Posting your note…"
          disabled={!noteContent.trim()}
          leadingIcon={<Send className="w-4 h-4" />}
        >
          Post note
        </Button>
      }
    >
      <form id={formId} onSubmit={onDropNote} className="space-y-4 text-left">
        <Textarea
          label="Your note"
          hideLabel
          value={noteContent}
          onChange={(e) => setNoteContent(e.target.value)}
          ref={fieldRef}
          rows={3}
          placeholder="What's on your mind? Keep it short and kind."
          // Grows with the note instead of showing a desktop resize grip; the
          // placeholder stays in the UI font, only the note itself is in Lora.
          className="max-h-72 resize-none overflow-y-auto placeholder:font-sans"
          maxLength={280}
          reflective
          required
          error={profanityWarning ? "Please keep words friendly" : null}
        />
        <p className="text-xs text-ink-500">
          Posts are checked automatically, including by an AI service, to keep this space safe.
        </p>

        <div className="flex items-center gap-3 bg-paper-2 p-3.5 border border-ink-200/70 rounded-2xl">
          <span className="text-2xl">{getAvatarEmoji(profile?.talkAvatar || "panda")}</span>
          <div>
            <div className="text-2xs text-ink-500 uppercase font-bold">Posting as</div>
            <div className="text-xs font-bold text-ink-900">{profile?.talkNickname}</div>
          </div>
        </div>
      </form>
    </Sheet>
  );
}
