import { useState, type ReactElement } from "react";
import { PageHeader } from "../layout/PageHeader";
import { SegmentedControl } from "../ui/SegmentedControl";
import { FeaturedEditor } from "./featured";
import { MembersTable } from "./members";
import { usePortal } from "./PortalContext";

export interface OrganizationPageProps {
  /** The page's heading. Default "Organization". */
  title?: string;
  className?: string;
}

type Section = "members" | "home";

/**
 * The Organization page, laid out like Groups and My content: the heading with its main action (Invite members), then
 * one row with a toggle between Members and Home page and the search. Each half shows only to people who may use it.
 */
export function OrganizationPage({ title = "Organization", className }: OrganizationPageProps): ReactElement | null {
  const { can } = usePortal();
  const members = can("members:view");
  const configure = can("portal:configure");
  const [section, setSection] = useState<Section>(members ? "members" : "home");
  if (!members && !configure) return null;
  const shown: Section = section === "members" && !members ? "home" : section === "home" && !configure ? "members" : section;
  const toggle =
    members && configure ? (
      <SegmentedControl
        label="Show"
        hideLabel
        options={[
          { value: "members", label: "Members" },
          { value: "home", label: "Home page" },
        ]}
        value={shown}
        onChange={setSection}
      />
    ) : null;
  return (
    <div className={["rgl-org", className].filter(Boolean).join(" ")}>
      {shown === "members" ? (
        <MembersTable pageTitle={title} toolbarStart={toggle} />
      ) : (
        <section className="rgl-org__home" aria-label="Home page">
          <PageHeader title={title} />
          {toggle ? <div className="rgl-groups__toolbar">{toggle}</div> : null}
          <FeaturedEditor headingLevel={2} />
        </section>
      )}
    </div>
  );
}
