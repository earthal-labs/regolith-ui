import { useEffect, useState, type ReactElement } from "react";
import { Notice } from "../layout/feedback";
import { FormActions } from "../ui/FormActions";
import { FormSections, type FormSection } from "../ui/FormSections";
import { SegmentedControl } from "../ui/SegmentedControl";
import { Skeleton } from "../ui/Skeleton";
import { TextField } from "../ui/TextField";
import { RoleSelect } from "./members";
import { usePortal, usePortalQuery } from "./PortalContext";
import { accessLabel } from "./privileges";
import type { Access, OrganizationSettings } from "./types";
import { useT } from "../i18n/I18n";

export interface AccessSettingsProps {
  /**
   * Offer joining by email domain. Turn it off when the sign-in provider can't let new people sign up (they could never
   * reach the portal to join). Default true.
   */
  domainJoin?: boolean;
  /** Offer a default licence for new datasets. Default true. */
  licence?: boolean;
  /** Heading level for its title (2 to 6), to fit the outline of the page around it. */
  headingLevel?: 2 | 3;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

const DOMAIN_SPLIT = /[\s,;]+/;

/**
 * Organization > Access (needs "portal:configure" and the adapter's getSettings): who may join, the role new members
 * start with, and how new content starts out. One form, one Save.
 */
export function AccessSettings({ domainJoin = true, licence = true, headingLevel = 2, className }: AccessSettingsProps): ReactElement | null {
  const t = useT();
  const { adapter, can, roles, changed } = usePortal();
  const saved = usePortalQuery((a) => (a.getSettings ? a.getSettings() : Promise.resolve({} as OrganizationSettings)), []);
  const [draft, setDraft] = useState<OrganizationSettings>({});
  const [domains, setDomains] = useState("");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!saved.data) return;
    setDraft(saved.data);
    setDomains((saved.data.joinDomains ?? []).join(", "));
    setOpen(!!saved.data.joinDomains?.length);
  }, [saved.data]);
  if (!adapter.getSettings || !adapter.setSettings || !can("portal:configure")) return null;
  const cls = ["rgl-sitesettings rgl-access", className].filter(Boolean).join(" ");
  if (!saved.data)
    return (
      <div className={cls} aria-busy="true">
        <Skeleton shape="rect" height="12rem" />
      </div>
    );

  const list = open
    ? domains
        .split(DOMAIN_SPLIT)
        .map((d) => d.trim().toLowerCase().replace(/^@/, ""))
        .filter(Boolean)
    : [];
  const next: OrganizationSettings = {
    ...draft,
    joinDomains: list.length ? list : undefined,
  };
  const clean = (s: OrganizationSettings) => JSON.stringify(Object.fromEntries(Object.entries(s).filter(([, v]) => v !== undefined && v !== "")));
  const dirty = clean(next) !== clean(saved.data);
  const domainsBad = open && (!list.length || list.some((d) => !/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(d)));
  const licenceBad = !!draft.defaultLicense?.trim() && !/^[A-Za-z0-9.+-]{1,64}$/.test(draft.defaultLicense.trim());
  const role = draft.defaultRole ?? "viewer";
  const roleTitle = roles.find((r) => r.id === role)?.title ?? role;
  const access: Access = draft.defaultAccess ?? "private";
  const sub = Math.min(headingLevel + 1, 4) as 3 | 4;

  const sections: FormSection[] = [
    ...(domainJoin
      ? [
          {
            id: "join",
            title: t("portal.access.joining"),
            preview: list.length
              ? list.length === 1
                ? t("portal.access.invitationOrDomain", { domain: list[0]! })
                : t("portal.access.invitationOrDomains", { n: list.length })
              : t("portal.access.invitationOnly"),
            invalid: domainsBad,
            children: (
              <div className="rgl-sitesettings__grid">
                <SegmentedControl
                  label={t("portal.access.whoCanJoin")}
                  options={[
                    { value: "invite", label: t("portal.access.invitationOnly") },
                    { value: "domain", label: t("portal.access.emailDomainToo") },
                  ]}
                  value={open ? "domain" : "invite"}
                  onChange={(v) => setOpen(v === "domain")}
                />
                {open ? (
                  <TextField
                    label={t("portal.access.emailDomains")}
                    value={domains}
                    onChange={setDomains}
                    placeholder="example.gov"
                    autoComplete="off"
                    status={domainsBad && domains.trim() ? "invalid" : "idle"}
                    message={domainsBad && domains.trim() ? t("portal.access.useDomainsLikeExample") : undefined}
                  />
                ) : null}
              </div>
            ),
          },
        ]
      : []),
    {
      id: "role",
      title: t("portal.access.newMembers"),
      preview: roleTitle,
      children: (
        <RoleSelect
          label={t("portal.access.startingRole")}
          value={role}
          onChange={(defaultRole) => setDraft((d) => ({ ...d, defaultRole }))}
          roles={roles.filter((r) => !list.length || !r.privileges.includes("members:manage"))}
        />
      ),
    },
    {
      id: "content",
      title: t("portal.access.newContent"),
      preview: [accessLabel(access, "item", t), licence ? draft.defaultLicense : ""].filter(Boolean).join(" · "),
      invalid: licenceBad,
      children: (
        <div className="rgl-sitesettings__grid">
          <SegmentedControl
            label={t("portal.access.sharedWith")}
            options={(["private", "org", "public"] as Access[]).map((value) => ({ value, label: accessLabel(value, "item", t) }))}
            value={access}
            onChange={(defaultAccess) => setDraft((d) => ({ ...d, defaultAccess }))}
          />
          {licence ? (
            <TextField
              label={t("info.licence")}
              value={draft.defaultLicense ?? ""}
              onChange={(defaultLicense) => setDraft((d) => ({ ...d, defaultLicense: defaultLicense || undefined }))}
              placeholder="CC-BY-4.0" // i18n: a licence id
              status={licenceBad ? "invalid" : "idle"}
              message={licenceBad ? t("portal.access.useALicenceId") : undefined}
            />
          ) : null}
        </div>
      ),
    },
  ];
  const H = `h${headingLevel}` as "h2" | "h3";
  return (
    <div className={cls}>
      <H className="rgl-visually-hidden">{t("portal.access.access")}</H>
      <FormSections sections={sections} headingLevel={sub} />
      {error ? <Notice kind="error">{error}</Notice> : null}
      <FormActions
        className="rgl-sitesettings__actions"
        onCancel={() => {
          setDraft(saved.data!);
          setDomains((saved.data!.joinDomains ?? []).join(", "));
          setOpen(!!saved.data!.joinDomains?.length);
        }}
        cancelDisabled={!dirty}
        disabled={!dirty || domainsBad || licenceBad}
        onSave={async () => {
          setError(null);
          try {
            await adapter.setSettings!({ ...next, defaultLicense: next.defaultLicense?.trim() || undefined });
            saved.reload();
            changed();
          } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
            throw e;
          }
        }}
      />
    </div>
  );
}
