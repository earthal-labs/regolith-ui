import type { ReactElement, ReactNode } from "react";
import { PageHeader } from "../layout/PageHeader";
import { Tabs, type TabItem } from "../layout/Tabs";
import { FeaturedEditor } from "./featured";
import { MembersTable } from "./members";
import { usePortal } from "./PortalContext";
import { SiteEditor } from "./site";
import type { HomeContent, Privilege } from "./types";

/** One more section of the Organization page, after Members and Site: an install receipt, billing, and so on. */
export interface OrganizationSection {
  id: string;
  label: string;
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
  className?: string;
}

/**
 * The Organization page: its heading, like Groups and My content, then a row of section tabs that has room for more
 * (Members, Site with its Home page, then yours). Each built-in section shows only to people who may use it.
 */
export function OrganizationPage({ title = "Organization", sections = [], homeDefaults, className }: OrganizationPageProps): ReactElement | null {
  const { can } = usePortal();
  const tabs: TabItem[] = [
    ...(can("members:view") ? [{ id: "members", label: "Members", content: <MembersTable headingLevel={2} /> }] : []),
    ...(can("portal:configure")
      ? [
          {
            id: "site",
            label: "Site",
            content: (
              <div className="rgl-org__site">
                <SiteEditor headingLevel={2} />
                <FeaturedEditor headingLevel={2} homeDefaults={homeDefaults} />
              </div>
            ),
          },
        ]
      : []),
    ...sections.filter((s) => !s.privilege || can(s.privilege)).map(({ id, label, content }) => ({ id, label, content })),
  ];
  if (!tabs.length) return null;
  return (
    <div className={["rgl-org", className].filter(Boolean).join(" ")}>
      <PageHeader title={title} />
      {tabs.length > 1 ? <Tabs label="Organization sections" tabs={tabs} className="rgl-org__tabs" /> : tabs[0]!.content}
    </div>
  );
}
