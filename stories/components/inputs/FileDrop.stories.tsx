import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { FileDrop } from "../../../src";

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
