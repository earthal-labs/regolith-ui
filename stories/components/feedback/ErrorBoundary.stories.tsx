import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Button, ErrorBoundary, Markdown, Notice, Stack } from "../../../src";

function Fragile({ broken }: { broken: boolean }) {
  if (broken) throw new Error("This layer's file could not be read.");
  return <Markdown>The layer is drawing.</Markdown>;
}

const meta = {
  title: "Components/Feedback/ErrorBoundary",
  component: ErrorBoundary,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
} satisfies Meta<typeof ErrorBoundary>;
export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Break the part inside the boundary: only it is replaced, by the fallback, and Try again resets it. Without the boundary
 * React would blank the whole page.
 */
export const Recover: Story = {
  render: function Render() {
    const [broken, setBroken] = useState(false);
    return (
      <Stack style={{ maxInlineSize: 520 }}>
        <Markdown>The rest of the page keeps working.</Markdown>
        <ErrorBoundary
          resetKey={broken}
          fallback={(error, reset) => (
            <Notice kind="error" title="This part stopped working">
              <Stack gap="sm">
                <span>{error.message}</span>
                <span>
                  <Button
                    size="sm"
                    onClick={() => {
                      setBroken(false);
                      reset();
                    }}
                  >
                    Try again
                  </Button>
                </span>
              </Stack>
            </Notice>
          )}
        >
          <Fragile broken={broken} />
        </ErrorBoundary>
        <span>
          <Button onClick={() => setBroken(true)} disabled={broken}>
            Break it
          </Button>
        </span>
      </Stack>
    );
  },
};
