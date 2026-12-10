import { toJpeg } from "@/lib/client-image";
import { Bytes } from "@/lib/bytes";
import type { Attachment } from "@/lib/types";

const MAX_BYTES = 4 * 1024 * 1024;
export const ATTACHMENT_ACCEPT = "image/*,.pdf,.doc,.docx";

/** The documents a full incident report asks for. `field` is the file input's name. */
export const INCIDENT_DOCS = [
  { field: "doc_ob", kind: "OB (occurrence book) extract" },
  { field: "doc_witness", kind: "Witness statement" },
  { field: "doc_photo", kind: "Photo" },
  { field: "doc_medical", kind: "Medical report" },
  { field: "doc_police", kind: "Police or authority report" },
  { field: "doc_other", kind: "Other document" },
] as const;

const DOCS: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

/**
 * Turns the files of one input into attachments. Photos are redrawn as JPEG (smaller, no
 * location data); otherwise only PDF and Word files, whose type is set from a fixed list.
 */
export async function readAttachments(formData: FormData, field: string, kind: string, addedById: string): Promise<{ files: Attachment[]; error?: string }> {
  const files: Attachment[] = [];
  for (const file of formData.getAll(field)) {
    if (!(file instanceof File) || file.size === 0) continue;
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    let mimeType = DOCS[ext];
    let source: File = file;
    if (!mimeType) {
      try {
        source = await toJpeg(file, { maxEdge: 1800, name: file.name });
      } catch {
        return { files, error: `${file.name} can't be added. Use a photo, PDF or Word file.` };
      }
      mimeType = "image/jpeg";
    }
    if (source.size > MAX_BYTES) return { files, error: `${file.name} is larger than 4 MB.` };
    files.push({
      id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      kind,
      fileName: file.name,
      mimeType,
      sizeBytes: source.size,
      dataUrl: `data:${mimeType};base64,${Bytes.from(await source.arrayBuffer()).toString("base64")}`,
      addedById,
      addedAt: new Date().toISOString(),
    });
  }
  return { files };
}
