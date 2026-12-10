import { ATTACHMENT_ACCEPT } from "@/lib/attachments";
import { FileLink } from "@/components/file-links";
import { IconFileText, IconTrash } from "@/components/ui/icons";
import { getUser } from "@/lib/db";
import { shortDateTime } from "@/lib/format";
import type { Attachment } from "@/lib/types";

export function FileField({ name, label, required }: { name: string; label: string; required?: boolean }) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block font-medium">{label}</span>
      <input
        type="file"
        name={name}
        multiple
        required={required}
        accept={ATTACHMENT_ACCEPT}
        className="block w-full rounded-xl border border-border bg-surface p-2 text-sm file:mr-3 file:min-h-9 file:rounded-lg file:border-0 file:bg-surface-muted file:px-3 file:font-semibold file:text-foreground"
      />
    </label>
  );
}

const size = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export function AttachmentList({ files, onRemove }: { files: Attachment[]; onRemove?: (id: string) => void }) {
  return (
    <ul className="divide-y divide-border">
      {files.map((f) => (
        <li key={f.id} className="flex items-center gap-3 py-3">
          <IconFileText width={20} height={20} className="shrink-0 text-brand" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">{f.kind}</span>
            <span className="block truncate text-[13px] text-body">
              {f.fileName} · {size(f.sizeBytes)} · {getUser(f.addedById)?.firstName}, {shortDateTime(f.addedAt)}
            </span>
          </span>
          <FileLink dataUrl={f.dataUrl} download={/word/.test(f.mimeType) ? f.fileName : undefined} className="min-h-11 px-2 text-sm font-semibold text-brand hover:underline print:hidden">
            Open
          </FileLink>
          {onRemove && (
            <button type="button" onClick={() => onRemove(f.id)} aria-label={`Remove ${f.fileName}`} className="flex h-11 w-9 items-center justify-center text-body hover:text-critical print:hidden">
              <IconTrash width={17} height={17} />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
