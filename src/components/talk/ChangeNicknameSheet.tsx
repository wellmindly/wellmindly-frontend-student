import { useId, useState } from "react";
import type { FormEvent } from "react";
import { Button, Input, Sheet } from "../ui";

const NICKNAME_MAX = 24;

interface ChangeNicknameSheetProps {
  open: boolean;
  onClose: () => void;
  current: string;
  saving: boolean;
  /** The server's reason, shown as it was sent (rules, taken, too many changes). */
  error: string;
  onSave: (nickname: string) => void;
}

/** Change the nickname other students see. The avatar is fixed. */
export function ChangeNicknameSheet({ open, onClose, current, saving, error, onSave }: ChangeNicknameSheetProps) {
  const formId = useId();
  const [value, setValue] = useState(current);

  const unchanged = value.trim() === current.trim();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!value.trim() || unchanged || saving) return;
    onSave(value.trim());
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Change your nickname"
      size="sm"
      footer={
        <Button
          type="submit"
          form={formId}
          fullWidth
          loading={saving}
          loadingLabel="Saving..."
          disabled={!value.trim() || unchanged}
        >
          Save nickname
        </Button>
      }
    >
      <form id={formId} onSubmit={submit} className="space-y-3 text-left">
        <Input
          label="Your nickname"
          hint="Don't use your real name or email. Your old nickname is replaced on your earlier notes and replies too."
          value={value}
          onChange={(e) => setValue(e.target.value)}
          maxLength={NICKNAME_MAX}
          autoComplete="off"
          required
          error={error || null}
        />
      </form>
    </Sheet>
  );
}
