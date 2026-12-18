import type { ReactElement, ReactNode } from "react";
import { PageHeader } from "../layout/PageHeader";
import { Tabs, type TabItem } from "../layout/Tabs";
import { MembersTable } from "./members";
import { AccessSettings } from "./access";
import { ActivityLog } from "./activity";
import { CatalogPanel } from "./catalogPanel";
import { RolesPanel } from "./roles";
import type { BasemapOption } from "../tools/BasemapGallery";
import { usePortal } from "./PortalContext";
import { SiteSettings } from "./site";
import type { HomeContent, Privilege } from "./types";
import { useT } from "../i18n/I18n";
import { textIn, type LocalText } from "../i18n/core";

/** One more section of the Organization page, after Members and Site: an install receipt, billing, and so on. */
export interface OrganizationSection {
  id: string;
  /** The tab's text: one string, or one per interface language (`{ en: "Deployment", de: "Installation" }`). */
  label: LocalText;
  content: ReactNode;
  /** Show the section only to people with this privilege, e.g. "portal:configure" for an administrators' page. */
  privilege?: Privilege;
}

export interface OrganizationPageProps {
  /** The page's heading. Default "Organization". */
  title?: string;
  /** More sections, as tabs after the built-in ones. */
  sections?: OrganizationSection[];
  /** What Home says until an administrator writes their own (CatalogPortalApp `homeDefaults`), for the Home page preview. */
  homeDefaults?: HomeContent;
  /**
   * Offer joining by email domain on Access. Turn it off when the sign-in provider can't let new people sign up.
   * Default true.
   */
  domainJoin?: boolean;
  /** The basemaps the map viewer offers, for Site > Maps. */
  basemaps?: BasemapOption[];
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/**
 * The Organization page: its heading, like Groups and My content, then a row of section tabs that has room for more:
 * People (Members, Roles, Access), then the site (Site, Status), then Activity, then yours. Each built-in section
 * shows only to people who may use it and only when the adapter offers what it needs.
 */
export function OrganizationPage({
  title: titleProp,
  sections = [],
  homeDefaults,
  domainJoin = true,
  basemaps,
  className,
}: OrganizationPageProps): ReactElement | null {
  const t = useT();
  const title = titleProp ?? t("site.organization");
  const { can, adapter } = usePortal();
  const admin = can("portal:configure");
  const tabs: TabItem[] = [
    ...(can("members:view") ? [{ id: "members", label: t("portal.organization.members"), content: <MembersTable headingLevel={2} /> }] : []),
    ...(admin ? [{ id: "roles", label: t("portal.roles.roles"), content: <RolesPanel headingLevel={2} /> }] : []),
    ...(admin && adapter.getSettings
      ? [{ id: "access", label: t("portal.access.access"), content: <AccessSettings headingLevel={2} domainJoin={domainJoin} /> }]
      : []),
    ...(admin
      ? [
          {
            id: "site",
            label: t("app.site"),
            content: <SiteSettings headingLevel={2} homeDefaults={homeDefaults} basemaps={basemaps} />,
          },
        ]
      : []),
    ...(admin && (adapter.usage || adapter.catalogHealth)
      ? [{ id: "catalog", label: t("portal.members.status"), content: <CatalogPanel headingLevel={2} /> }]
      : []),
    ...(admin && adapter.listActivity ? [{ id: "activity", label: t("portal.activity.activity"), content: <ActivityLog headingLevel={2} /> }] : []),
    ...sections.filter((s) => !s.privilege || can(s.privilege)).map(({ id, label, content }) => ({ id, label: textIn(label, t.locale ?? "en"), content })),
  ];
  if (!tabs.length) return null;
  return (
    <div className={["rgl-org", className].filter(Boolean).join(" ")}>
      <PageHeader title={title} />
      {tabs.length > 1 ? <Tabs label={t("portal.organization.organizationSections")} tabs={tabs} className="rgl-org__tabs" /> : tabs[0]!.content}
    </div>
  );
}
