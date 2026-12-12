import type { Meta, StoryObj } from "@storybook/react-vite";
import { useArgs } from "storybook/preview-api";
import { fn } from "storybook/test";
import { Pagination } from "../../../src";
import { Frame, frameWidthArg, hidden } from "../../support/controls";

type Args = Parameters<typeof Pagination>[0] & { width: number };

const meta = {
  title: "Components/Navigation/Pagination",
  component: Pagination,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: { page: 1, pages: 12, label: "Pages", width: 0, onPage: fn() },
  argTypes: {
    page: { control: { type: "number", min: 1 } },
    pages: { control: { type: "range", min: 1, max: 60 } },
    width: frameWidthArg,
    onPage: hidden,
  },
  render: function Render({ width, ...args }) {
    const [, update] = useArgs();
    return (
      <Frame width={width}>
        <Pagination {...args} page={Math.min(args.page, args.pages)} onPage={(page) => update({ page })} />
      </Frame>
    );
  },
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Many pages collapse to the first, the last and the ones around the current page. Narrow the frame to see it fit. */
export const Playground: Story = {};
