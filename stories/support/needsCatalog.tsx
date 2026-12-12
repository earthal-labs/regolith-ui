import type { ReactElement, ReactNode } from "react";
import { Notice } from "../../src";
import { TS_CATALOG_URL } from "../catalog";

/** Stories that need the dated demo catalog say so instead of failing when it isn't configured. */
export const needsCatalog = (children: () => ReactNode): ReactElement =>
  TS_CATALOG_URL ? (
    <>{children()}</>
  ) : (
    <div style={{ padding: "1rem", maxWidth: "40rem" }}>
      <Notice kind="info" title="Needs a dated catalog">
        Set STORYBOOK_TS_CATALOG_URL to a Portolan catalog with time-stepped items (the gallery build makes one) to see this story.
      </Notice>
    </div>
  );
