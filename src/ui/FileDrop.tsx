import { FileUp, X } from "lucide-react";
import { forwardRef, useId, useRef, useState, type ReactNode } from "react";
import { formatBytes } from "../catalog/render";
import { Button, IconButton } from "./Button";
import { useT } from "../i18n/I18n";

export interface FilePickerProps {
  /** File types the picker offers, as for `<input accept>`. */
  accept?: string;
  /** Allow choosing more than one file. */
  multiple?: boolean;
  /** Called with the files chosen in the system dialog. */
  onFiles: (files: FileList | null) => void;
}

/**
 * The system file picker, with no look of its own: open it from your own button with `ref.current?.click()`. FileDrop
 * uses it; use it for an Upload button beside a field.
 */
export const FilePicker = /* @__PURE__ */ forwardRef<HTMLInputElement, FilePickerProps>(function FilePicker({ accept, multiple, onFiles }, ref) {
  return (
    <input
      ref={ref}
      type="file"
      multiple={multiple}
      accept={accept}
      hidden
      tabIndex={-1}
      onChange={(e) => {
        onFiles(e.target.files);
        e.target.value = "";
      }}
    />
  );
});

export interface FileDropProps {
  /** The files chosen so far, listed with remove buttons. */
  files: File[];
  /** Called with the new list after a drop, a pick or a removal. */
  onChange: (files: File[]) => void;
  /** File types the picker offers, as for `<input accept>`, e.g. ".zip,.parquet,.tif". Dropped files are filtered too. */
  accept?: string;
  /** Allow several files. Default true. */
  multiple?: boolean;
  /** Largest file in bytes; bigger ones are refused with a message. */
  maxSize?: number;
  /** Text under the button, e.g. which formats work. */
  hint?: ReactNode;
  /** Per-file extra, e.g. a ProgressBar while it uploads. */
  renderFileStatus?: (file: File) => ReactNode;
  /** Turn off adding and removing, e.g. while uploading. */
  disabled?: boolean;
  /** Accessible name of the list of chosen files. Default "Chosen files". */
  listLabel?: string;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/** Whether a file matches an accept string (extensions like ".zip", MIME types like "image/png" or "image/*"). */
export function acceptsFile(file: Pick<File, "name" | "type">, accept: string | undefined): boolean {
  if (!accept?.trim()) return true;
  const name = file.name.toLowerCase();
  const type = (file.type || "").toLowerCase();
  return accept
    .split(",")
    .map((a) => a.trim().toLowerCase())
    .filter(Boolean)
    .some((a) => (a.startsWith(".") ? name.endsWith(a) : a.endsWith("/*") ? type.startsWith(a.slice(0, -1)) : type === a));
}

/**
 * Drag files here, or choose them with a button that works from the keyboard. Lists what was chosen with sizes and a
 * remove button each. A file with the same name replaces the earlier one.
 */
export function FileDrop({
  files,
  onChange,
  accept,
  multiple = true,
  maxSize,
  hint,
  renderFileStatus,
  disabled,
  listLabel: listLabelGiven,
  className,
}: FileDropProps) {
  const t = useT();
  const listLabel = listLabelGiven ?? t("file.chosen");
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const hintId = useId();
  const problemId = useId();

  const add = (list: FileList | null) => {
    if (!list || disabled) return;
    const incoming = Array.from(list);
    const wrongType = incoming.filter((f) => !acceptsFile(f, accept));
    const tooBig = maxSize ? incoming.filter((f) => f.size > maxSize) : [];
    const ok = incoming.filter((f) => !wrongType.includes(f) && !tooBig.includes(f));
    const notes: string[] = [];
    if (wrongType.length) notes.push(t("file.wrongType", { names: names(wrongType), count: wrongType.length }));
    if (tooBig.length) notes.push(t("file.tooBig", { names: names(tooBig), count: tooBig.length, size: formatBytes(maxSize) }));
    if (!multiple && ok.length > 1) notes.push(t("file.chooseOne"));
    setProblem(notes.length ? notes.join(" ") : null);
    if (!ok.length) return;
    if (!multiple) {
      onChange([ok[0]!]);
      return;
    }
    const byName = new Map(files.map((f) => [f.name, f]));
    for (const f of ok) byName.set(f.name, f);
    onChange([...byName.values()]);
  };

  return (
    <div className={["rgl-filedrop", className].filter(Boolean).join(" ")}>
      <div
        className={`rgl-filedrop__zone${over ? " rgl-filedrop__zone--over" : ""}${disabled ? " rgl-filedrop__zone--disabled" : ""}`}
        onDragOver={(e) => {
          if (disabled) return;
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          add(e.dataTransfer.files);
        }}
      >
        <FileUp size={28} aria-hidden="true" className="rgl-filedrop__icon" />
        <p className="rgl-filedrop__text">{multiple ? t("file.dragMany") : t("file.dragOne")}</p>
        <Button
          disabled={disabled}
          aria-describedby={[hint ? hintId : "", problem ? problemId : ""].filter(Boolean).join(" ") || undefined}
          onClick={() => input.current?.click()}
        >
          {multiple ? t("file.chooseMany") : t("file.chooseA")}
        </Button>
        <FilePicker ref={input} multiple={multiple} accept={accept} onFiles={add} />
        {hint ? (
          <p id={hintId} className="rgl-filedrop__hint">
            {hint}
          </p>
        ) : null}
      </div>
      <p id={problemId} className="rgl-filedrop__problem" role="status">
        {problem}
      </p>
      {files.length ? (
        <ul className="rgl-filedrop__files" aria-label={listLabel}>
          {files.map((f) => {
            const status = renderFileStatus?.(f);
            return (
              <li key={f.name} className="rgl-filedrop__file">
                <span className="rgl-filedrop__name">{f.name}</span>
                <span className="rgl-filedrop__size">{formatBytes(f.size)}</span>
                {status !== undefined && status !== null && status !== false ? <span className="rgl-filedrop__status">{status}</span> : null}
                <IconButton
                  label={t("chip.remove", { name: f.name })}
                  icon={<X size={16} aria-hidden="true" />}
                  disabled={disabled}
                  onClick={() => onChange(files.filter((x) => x !== f))}
                />
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

function names(files: File[]): string {
  const list = files.slice(0, 3).map((f) => f.name);
  return files.length > 3 ? `${list.join(", ")} and ${files.length - 3} more` : list.join(" and ");
}
