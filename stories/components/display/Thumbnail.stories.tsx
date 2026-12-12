import type { Meta, StoryObj } from "@storybook/react-vite";
import { Group, Thumbnail } from "../../../src";
import wind from "../../assets/gallery/wind.jpg";

// Thumbnail has no size of its own: the class you give it sizes the image and the placeholder alike.
const CSS =
  ".story-thumb { display: block; inline-size: 200px; aspect-ratio: 16 / 10; object-fit: cover; border-radius: var(--rgl-radius); background: var(--rgl-surface); border: 1px solid var(--rgl-border); }";

const meta = {
  title: "Components/Data display/Thumbnail",
  component: Thumbnail,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
  args: { src: wind, className: "story-thumb" },
  render: (args) => (
    <>
      <style>{CSS}</style>
      <Thumbnail {...args} />
    </>
  ),
} satisfies Meta<typeof Thumbnail>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/**
 * An image, no image, and an image that fails to load: the last two show the same placeholder, never a broken image.
 * The class you pass sizes all three.
 */
export const Fallbacks: Story = {
  render: () => (
    <Group gap="md">
      <style>{CSS}</style>
      {[wind, null, "missing-thumbnail.png"].map((src, i) => (
        <Thumbnail key={i} src={src} className="story-thumb" />
      ))}
    </Group>
  ),
};
