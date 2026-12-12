import type { Meta, StoryObj } from "@storybook/react-vite";
import { ExternalLink, Map as MapIcon, Plus } from "lucide-react";
import { ButtonLink, buttonClassName, Group } from "../../../src";
import { iconArg } from "../../support/controls";

const meta = {
  title: "Components/Buttons/ButtonLink",
  component: ButtonLink,
  tags: ["autodocs"],
  parameters: { layout: "centered" },
  args: { children: "Open in map", href: "#map", variant: "primary", size: "md", external: false },
  argTypes: {
    children: { control: "text" },
    variant: { control: "inline-radio", options: ["secondary", "primary", "quiet", "danger"] },
    size: { control: "inline-radio", options: ["sm", "md", "lg"] },
    icon: iconArg(),
  },
} satisfies Meta<typeof ButtonLink>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A link that looks like a button, for actions that go somewhere. It keeps a link's behaviour: open in a new tab, copy the address. */
export const Playground: Story = { args: { icon: "Map" as never } };

/** `external` opens a new tab safely (`noopener noreferrer`) and tells screen readers it will. */
export const External: Story = {
  render: () => (
    <Group>
      <ButtonLink href="https://github.com/portolan-sdi/portolan-spec" external iconEnd={<ExternalLink size={14} aria-hidden="true" />}>
        Portolan spec
      </ButtonLink>
      <ButtonLink href="#add" variant="primary" icon={<Plus size={16} aria-hidden="true" />}>
        Add data
      </ButtonLink>
      <ButtonLink href="#map" variant="quiet" icon={<MapIcon size={16} aria-hidden="true" />}>
        View
      </ButtonLink>
    </Group>
  ),
};

/** For a router's own link component, take the look alone: `className={buttonClassName({ variant: "primary" })}`. */
export const RouterLink: Story = {
  render: () => (
    <a className={buttonClassName({ variant: "primary", size: "lg" })} href="#catalog">
      Browse the catalog
    </a>
  ),
};
