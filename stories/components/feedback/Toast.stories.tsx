import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button, Group, ToastProvider, useToast } from "../../../src";
import { storyArg } from "../../support/controls";

interface Args {
  placement: "bottom" | "bottom-end" | "top-end";
  max: number;
  kind: "info" | "success" | "warning" | "error";
  title: string;
  message: string;
  withAction: boolean;
  duration: number;
}

function ShowToast(args: Args) {
  const toast = useToast();
  return (
    <Button
      variant="primary"
      onClick={() =>
        toast.show({
          kind: args.kind,
          title: args.title,
          message: args.message || undefined,
          action: args.withAction ? { label: "Refresh", onClick: () => undefined } : undefined,
          duration: args.duration,
        })
      }
    >
      Show a toast
    </Button>
  );
}

const meta = {
  title: "Components/Feedback/Toast",
  component: ToastProvider,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: {
    placement: "bottom",
    max: 3,
    kind: "success",
    title: "Layer published",
    message: "Air temperature is live on the map.",
    withAction: false,
    duration: 6000,
  },
  argTypes: {
    placement: { control: "inline-radio", options: ["bottom", "bottom-end", "top-end"], description: "Where toasts stack (ToastProvider)." },
    max: { control: { type: "range", min: 1, max: 5 }, description: "Most toasts shown at once; the oldest goes first (ToastProvider)." },
    kind: storyArg("The toast's kind.", { type: "inline-radio" }),
    title: storyArg("The toast's title.", "text"),
    message: storyArg("A second line.", "text"),
    withAction: storyArg("Add an action link.", "boolean"),
    duration: storyArg("Milliseconds before it goes. 0 keeps it until closed.", { type: "range", min: 0, max: 15000, step: 500 }),
  },
  render: (args) => (
    <ToastProvider placement={args.placement} max={args.max}>
      <ShowToast {...args} />
    </ToastProvider>
  ),
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Press the button to show a toast with the settings below; press it again to stack them. */
export const Playground: Story = { argTypes: { kind: { options: ["info", "success", "warning", "error"] } } };

function KindButtons() {
  const toast = useToast();
  return (
    <Group>
      <Button onClick={() => toast.success("Layer published", "Air temperature is live on the map.")}>Success</Button>
      <Button onClick={() => toast.info("New data", "The 12:00 forecast has loaded.")}>Info</Button>
      <Button onClick={() => toast.warning("Large download", "This file is 2.4 GB.")}>Warning</Button>
      <Button onClick={() => toast.error("Couldn't save", "The catalog didn't answer. Try again.")}>Error</Button>
      <Button onClick={() => toast.show({ kind: "info", title: "Layer removed", action: { label: "Undo", onClick: () => toast.success("Layer restored") } })}>
        With an action
      </Button>
    </Group>
  );
}

/** `useToast()` from inside a `ToastProvider`: they slide in, close themselves (errors stay), and pause on hover and focus. */
export const Kinds: Story = {
  render: () => (
    <ToastProvider>
      <KindButtons />
    </ToastProvider>
  ),
};
