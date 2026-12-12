import type { Meta, StoryObj } from "@storybook/react-vite";
import { CatalogExplorerApp, type ViewerTool } from "../../src";
import { CATALOG_URL } from "../catalog";
import { hidden, storyArg } from "./controls";

/** The tool panels the viewer offers, in their default order. */
const VIEWER_TOOLS: ViewerTool[] = ["catalog", "legend", "layers", "details", "filter", "downloads", "bookmarks", "basemap", "measure"];

type Args = Parameters<typeof CatalogExplorerApp>[0] & { exportButton: boolean; shareButton: boolean; topBar: boolean };

const meta = {
  title: "Playground/CatalogExplorerApp",
  component: CatalogExplorerApp,
  tags: ["autodocs"],
  parameters: { layout: "fullscreen" },
  args: {
    catalogUrl: CATALOG_URL,
    title: "County explorer",
    tools: [...VIEWER_TOOLS],
    initialVisible: ["boundaries/us-counties"],
    hoverInfo: true,
    exportButton: true,
    shareButton: false,
    topBar: false,
  },
  argTypes: {
    title: { control: "text" },
    tools: { control: "check", options: [...VIEWER_TOOLS] },
    initialVisible: {
      control: "check",
      options: ["boundaries/us-counties", "reference/natural-earth-countries", "reference/natural-earth-populated-places", "boundaries/boston-open-space"],
    },
    hoverInfo: { control: "boolean" },
    exportButton: storyArg("Export button in the header (`headerActions.export`).", "boolean"),
    shareButton: storyArg("Share button in the header (`headerActions.share`).", "boolean"),
    topBar: storyArg("Use the site's full-width top bar with tabs (`links`) instead of the compact app header.", "boolean"),
    catalogUrl: hidden,
    syncUrl: hidden,
    extraTools: hidden,
    onMapSaved: hidden,
    portal: hidden,
    auth: hidden,
    headerActions: hidden,
    links: hidden,
  },
  render: ({ exportButton, shareButton, topBar, ...args }) => (
    <CatalogExplorerApp
      // The app reads its start-up settings once; remount when they change.
      key={[args.tools?.join(), args.initialVisible?.join(), topBar].join("|")}
      {...args}
      catalogUrl={CATALOG_URL}
      syncUrl={false}
      headerActions={{ export: exportButton, share: shareButton }}
      links={
        topBar
          ? [
              { label: "Catalog", href: "#catalog" },
              { label: "Map", href: "#map", current: true },
            ]
          : undefined
      }
    />
  ),
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The whole map viewer. Choose its tool panels, header buttons and starting layers; try it at phone size from the toolbar. */
export const Playground: Story = {};
