import type { ReactElement } from "react";
import { PanelBox } from "../layout/Panel";
import { Stack } from "../ui/Stack";
import { EmbedButton } from "./EmbedButton";
import { ExportImage } from "./ExportImage";
import { ShareButton } from "./ShareLink";

export interface SharePanelProps {
  /** Offer "Copy link to this view". Pair it with `<UrlStateSync />`, so the link restores the view. Default true. */
  link?: boolean;
  /** The address the link button copies. Default: the page's own, as it is when the button is pressed. */
  linkUrl?: () => string;
  /** Offer "Download map image". Default true. */
  image?: boolean;
  /** Your embed page (an `EmbedMapApp`): adds "Embed", with code for other sites. */
  embedUrl?: string;
  /** Extra class names on the outer element, for your own styles. */
  className?: string;
}

/**
 * The ways to pass a map on, in one tool panel: copy a link to this view, download it as an image, and get code to
 * embed it. It sits with the map's other tools (an action bar, a phone's More sheet), so the header stays clear.
 */
export function SharePanel({ link = true, linkUrl, image = true, embedUrl, className }: SharePanelProps): ReactElement {
  return (
    <PanelBox className={["rgl-share", className].filter(Boolean).join(" ")}>
      <Stack gap="sm">
        {link ? <ShareButton url={linkUrl} /> : null}
        {image ? <ExportImage /> : null}
        {embedUrl ? <EmbedButton embedUrl={embedUrl} /> : null}
      </Stack>
    </PanelBox>
  );
}
