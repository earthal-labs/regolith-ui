import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { BulkInviteDialog, Button, Can, GroupMembers, GroupsBrowser, MembersTable, Notice, type PortalGroup } from "../../src";
import { Frame, usePortalDemo } from "../support/portalDemo";

const meta = { title: "Portal/Members and groups", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/**
 * The Groups page: My groups or all groups, search, and Create group for roles that may. Switch to the
 * Viewer: "Board drafts" (members only) disappears entirely, and so does the Create button.
 */
export const Groups: Story = {
  render: function Render() {
    const portal = usePortalDemo();
    const [open, setOpen] = useState<PortalGroup | null>(null);
    return (
      <Frame portal={portal}>
        {open ? (
          <div style={{ display: "grid", gap: 16 }}>
            <Button style={{ justifySelf: "start" }} onClick={() => setOpen(null)}>
              Back to groups
            </Button>
            <h2 style={{ margin: 0 }}>{open.title}</h2>
            <GroupMembers groupId={open.id} />
          </div>
        ) : (
          <GroupsBrowser onOpenGroup={setOpen} />
        )}
      </Frame>
    );
  },
};

/** A group's members. Owners and managers add people, make managers and remove; members can leave; open groups can be joined. */
export const GroupMembersList: Story = {
  name: "Group members",
  render: function Render() {
    const portal = usePortalDemo();
    return (
      <Frame portal={portal}>
        <div style={{ maxWidth: 560 }}>
          <GroupMembers groupId="planning" />
        </div>
      </Frame>
    );
  },
};

/** The organization's members. Administrators see emails, change roles, invite, disable and remove; others see names and roles. */
export const Members: Story = {
  render: function Render() {
    const portal = usePortalDemo();
    return (
      <Frame portal={portal}>
        <MembersTable />
        <Can privilege="members:view" fallback={<Notice>Sign in to see the organization's members.</Notice>} />
      </Frame>
    );
  },
};

/** Invite many people from a CSV file: a template, a check of every row before sending, then what happened. */
export const InviteFromCsv: Story = {
  render: function Render() {
    const portal = usePortalDemo();
    const [open, setOpen] = useState(true);
    return (
      <Frame portal={portal}>
        <Button style={{ justifySelf: "start" }} onClick={() => setOpen(true)}>
          Invite from CSV
        </Button>
        <BulkInviteDialog open={open} onClose={() => setOpen(false)} />
      </Frame>
    );
  },
};
