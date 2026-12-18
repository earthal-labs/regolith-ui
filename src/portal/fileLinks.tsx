import { Link2 } from "lucide-react";
import { useState, type ReactElement } from "react";
import { downloadableAssets } from "../catalog/render";
import type { PortolanAsset, PortolanCollection } from "../catalog/types";
import { useItems } from "../context/PortolanContext";
import { Notice } from "../layout/feedback";
import { Button } from "../ui/Button";
import { CopyField } from "../ui/CopyField";
import { Dialog } from "../ui/Dialog";
import { FormActions } from "../ui/FormActions";
import { Select } from "../ui/Select";
import { useT } from "../i18n/I18n";
import { usePortal, usePortalQuery } from "./PortalContext";
import type { FileLinks } from "./types";

export interface FileLinksDialogProps {
  /** Show the dialog. */
  open: boolean;
  /** Called when the dialog asks to close. */
  onClose: () => void;
  /** The collection whose files get links. */
  collection: PortolanCollection;
}

/** How long a link lasts, in days. A week at the most: a link can't be taken back. */
const DAYS = [1, 7];
/** Most item files listed, like the downloads panel. */
const MAX_ITEMS = 25;

/** A file's address with the signature added, for a tool that can't sign in (desktop GIS, a script). */
export function signedFileUrl(href: string, links: FileLinks): string {
  return `${href}${href.includes("?") ? "&" : "?"}${links.query}`;
}

/**
 * Links for desktop tools: for a dataset whose files need sign-in (ItemSharing.protectFiles), makes signed links to
 * each of its files that work without signing in until they run out. Needs the adapter's fileLinks.
 */
export function FileLinksDialog({ open, onClose, collection }: FileLinksDialogProps): ReactElement {
  const t = useT();
  const { adapter } = usePortal();
  const [days, setDays] = useState(1);
  const [links, setLinks] = useState<FileLinks | null>(null);
  const [error, setError] = useState("");
  const { items } = useItems(open && collection.itemLinks.length ? collection.id : undefined);
  const files: PortolanAsset[] = [...downloadableAssets(collection), ...items.slice(0, MAX_ITEMS).flatMap((item) => downloadableAssets(item))];
  const close = () => {
    setLinks(null);
    setError("");
    onClose();
  };
  const make = async () => {
    if (!adapter.fileLinks) return;
    setError("");
    try {
      setLinks(await adapter.fileLinks(collection.id, days));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      throw e;
    }
  };
  const until = links ? new Date(links.expires).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "";
  return (
    <Dialog
      open={open}
      onClose={close}
      heading={t("portal.fileLinks.heading", { name: collection.title ?? collection.id })}
      footer={
        links ? (
          <Button variant="primary" onClick={close}>
            {t("portal.fileLinks.done")}
          </Button>
        ) : (
          <FormActions onCancel={close} onSave={make} saveLabel={t("portal.fileLinks.make")} disabled={!files.length} />
        )
      }
    >
      {links ? (
        <>
          <Notice kind="warning">{t("portal.fileLinks.anyoneUntil", { until })}</Notice>
          <div className="rgl-filelinks">
            {files.map((f) => (
              <CopyField key={f.href} label={f.title ?? f.key} value={signedFileUrl(f.href, links)} />
            ))}
          </div>
        </>
      ) : (
        <>
          <p>{t("portal.fileLinks.intro")}</p>
          {files.length ? null : <Notice kind="info">{t("portal.fileLinks.noFiles")}</Notice>}
          <Select
            label={t("portal.fileLinks.lastFor")}
            value={String(days)}
            onChange={(v) => setDays(Number(v))}
            options={DAYS.map((d) => ({ value: String(d), label: t("portal.fileLinks.days", { days: d }) }))}
          />
          {error ? <Notice kind="error">{error}</Notice> : null}
        </>
      )}
    </Dialog>
  );
}

/**
 * The item page's "Links for desktop tools" button: only when the backend can sign links and the dataset's files are
 * protected (and done moving). Public files need no signed link.
 */
export function FileLinksAction({ collection }: { collection: PortolanCollection }): ReactElement | null {
  const t = useT();
  const { adapter, self } = usePortal();
  const sharing = usePortalQuery((a) => (self && a.fileLinks ? a.getSharing(collection.id) : Promise.resolve(null)), [collection.id, self?.id]);
  const [open, setOpen] = useState(false);
  if (!adapter.fileLinks || !sharing.data?.protectFiles || sharing.data.filesMoving) return null;
  return (
    <>
      <Button onClick={() => setOpen(true)} icon={<Link2 size={16} aria-hidden="true" />}>
        {t("portal.fileLinks.button")}
      </Button>
      <FileLinksDialog open={open} onClose={() => setOpen(false)} collection={collection} />
    </>
  );
}
