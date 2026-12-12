import type { Meta, StoryObj } from "@storybook/react-vite";
import { Upload } from "lucide-react";
import { useRef, useState } from "react";
import { Button, FileDrop, FilePicker, Group, InputMessage } from "../../../src";

const meta = {
  title: "Components/Inputs/FileDrop",
  component: FileDrop,
  tags: ["autodocs"],
  parameters: { layout: "padded" },
} satisfies Meta<typeof FileDrop>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Drop files or choose them; wrong types and files over `maxSize` are refused with a reason. Each chosen file can be removed. */
export const Playground: Story = {
  args: { files: [], onChange: () => {} },
  render: function Render() {
    const [files, setFiles] = useState<File[]>([new File(["x"], "counties.parquet")]);
    return (
      <div style={{ maxInlineSize: 520 }}>
        <FileDrop
          files={files}
          onChange={setFiles}
          accept=".geojson,.csv,.parquet,.tif"
          maxSize={50 * 1024 * 1024}
          hint="GeoJSON, CSV, GeoParquet or GeoTIFF, up to 50 MB"
        />
      </div>
    );
  },
};

/** `FilePicker` is the system file dialog with no look of its own: open it from your own button, such as an Upload button beside a field. */
export const PickerButton: Story = {
  args: { files: [], onChange: () => {} },
  render: function Render() {
    const picker = useRef<HTMLInputElement>(null);
    const [name, setName] = useState<string | null>(null);
    return (
      <Group gap="sm">
        <Button icon={<Upload size={16} aria-hidden="true" />} onClick={() => picker.current?.click()}>
          Upload a logo
        </Button>
        <FilePicker ref={picker} accept="image/png,image/svg+xml" onFiles={(files) => setName(files?.[0]?.name ?? null)} />
        <InputMessage>{name ?? "No file chosen"}</InputMessage>
      </Group>
    );
  },
};
